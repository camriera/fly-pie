// Shared shading. One analytic sky drives the dome, the fog, the ambient light and every reflection,
// so all surfaces agree on what time it is.
const U_ = v => ({ value: v });
const MAP_SIZE = 1536;
const G = { // global uniforms shared by every material
  uTime: U_(0), uSunDir: U_(new THREE.Vector3()), uSunCol: U_(new THREE.Color()), uZen: U_(new THREE.Color()), uMid: U_(new THREE.Color()), uHor: U_(new THREE.Color()), uWarm: U_(new THREE.Color()),
  uAmb: U_(new THREE.Color()), uGnd: U_(new THREE.Color()), uLamp: U_(1), uLit: U_(.4), uSunRise: U_(0), uFog: U_(.00030), uL: U_(null), uH: U_(null), uDrone: U_(new THREE.Vector4(0, -999, 0, 0)), uCloud: U_(null), uPx: U_(1), uSig: U_(new THREE.Vector2()), uGlow: U_(new THREE.Color())
};
const GLSL_COMMON = `
precision highp float; precision highp sampler2D;
uniform float uTime,uLamp,uLit,uSunRise,uFog,uPx; uniform vec3 uSunDir,uSunCol,uZen,uMid,uHor,uWarm,uAmb,uGnd,uGlow; uniform vec4 uDrone;
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec3 h33(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*vn(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s;}
vec3 sky(vec3 d){
  float h=max(d.y,0.); vec2 a=normalize(d.xz+1e-5),s=normalize(uSunDir.xz); float az=dot(a,s)*.5+.5;
  vec3 c=mix(uHor,uMid,1.-exp(-h*7.5)); c=mix(c,uZen,smoothstep(.06,.8,h));
  c=mix(c,uWarm,az*az*az*exp(-h*6.5)*.92); c+=uGlow*exp(-h*11.);
  float sd=max(dot(d,uSunDir),0.); c+=uSunCol*(pow(sd,10.)*.05+pow(sd,120.)*.16); return c; }
`;
const GLSL_FRAG = GLSL_COMMON + `
uniform sampler2D uL,uH;
varying vec3 vW;
vec2 mapUV(vec2 p){return p/${MAP_SIZE}.+.5;}
vec3 fogged(vec3 c,vec3 w){ vec3 d=w-cameraPosition; float l=length(d); d/=l; float hh=exp(-max(w.y,0.)*.004);
  float f=1.-exp(-l*uFog*(.45+.75*hh)-pow(l*.00026,2.)); vec3 fc=sky(normalize(vec3(d.x,max(d.y,.0)*.6+.035,d.z))); return mix(c,fc,f); }
// Occlusion from the blurred height field, bounced street light from the baked light field.
float openness(vec3 w,vec3 n){ vec2 q=mapUV(w.xz+n.xz*4.); vec2 e=step(abs(q-.5),vec2(.5)); float b=mix(9.,texture2D(uH,q).r*255.,e.x*e.y); float d=max(b-w.y,0.); return 1./(1.+d*.085); }
float sunVis(vec3 w,vec3 n){ vec2 q=mapUV(w.xz+n.xz*2.6); vec2 e=step(abs(q-.5),vec2(.5)); float s=mix(10.,texture2D(uL,q).a,e.x*e.y)+uSunRise; return smoothstep(-2.2,2.2,w.y-s); }
vec3 street(vec3 w,vec3 n){ vec2 q=mapUV(w.xz+n.xz*1.6); vec2 e=step(abs(q-.5),vec2(.5)); vec3 l=texture2D(uL,q).rgb*e.x*e.y; float y=max(w.y-1.5,0.); return l*1.5*uLamp*(exp(-y*.17)+.10*exp(-y*.035))*(n.y>.5?1.:.85); }
vec3 droneLight(vec3 w,vec3 n){ vec3 d=uDrone.xyz-w; float l2=dot(d,d),l=sqrt(l2); d/=l; float c=smoothstep(.72,.96,d.y); return vec3(1.,.93,.82)*uDrone.w*c*smoothstep(0.,5.,l2)*max(dot(n,d),0.)/(1.+l2*.035); }
vec3 irradiance(vec3 w,vec3 n){ float o=openness(w,n); vec2 s=normalize(uSunDir.xz);
  vec3 e=mix(uGnd,uAmb,n.y*.5+.5)*o; e+=uWarm*.34*max(dot(n.xz,s)*.7+.3,0.)*o;
  e+=uSunCol*max(dot(n,uSunDir),0.)*sunVis(w,n); return e+street(w,n)+droneLight(w,n); }
vec3 envmap(vec3 w,vec3 r,float rough){ vec3 c=sky(normalize(vec3(r.x,abs(r.y)+rough*.2,r.z))); vec2 q=mapUV(w.xz+r.xz*26.); float b=texture2D(uH,clamp(q,0.,1.)).r*255.; float hid=smoothstep(.12+rough*.2,-.06-rough*.2,(w.y+r.y*32.-b)/40.); vec3 city=uAmb*.05+texture2D(uL,clamp(q,0.,1.)).rgb*uLamp*.22; return mix(c,city,hid*.92); }
`;
const mat = (vs, fs, o = {}) => new THREE.ShaderMaterial({ uniforms: Object.assign({}, G, o.u || {}), vertexShader: vs, fragmentShader: fs, defines: o.d || {}, ...(o.p || {}) });

// ---------- the box that builds most of the city ----------
const BOX_VS = GLSL_COMMON + `
attribute vec4 aC0,aC1,aY,aCol,aEx; // corners, (y0,y1,type,seed), rgb+var, (base,lit,shop,-)
invariant gl_Position;
varying vec3 vW; varying vec2 vUV; flat varying vec3 vN,vT,vCol; flat varying vec4 vDim,vI; flat varying float vVar,vFace;
uniform float uFade;
vec2 corner(float i){return i<.5?aC0.xy:i<1.5?aC0.zw:i<2.5?aC1.xy:aC1.zw;}
void main(){
  float c=position.x,y=position.y,f=position.z; vec2 p=corner(c); float W=length(aC0.zw-aC0.xy),D=length(aC1.xy-aC0.zw);
  float Y=mix(aY.x,aY.y,y);
  if(uFade>0.){ vec2 m=(aC0.xy+aC1.xy)*.5; float d=distance(vec3(m.x,aY.x,m.y),cameraPosition),sz=max(max(W,D),aY.y-aY.x); float k=smoothstep(uFade*(.5+min(sz,8.)*.18),uFade*(.4+min(sz,8.)*.15),d); Y=mix(aY.x-.02,Y,k); if(k<=0.)p=m; }
  vW=vec3(p.x,Y,p.y);
  if(f<3.5){ vec2 a=corner(f),b=corner(mod(f+1.,4.)); vec2 d=normalize(b-a+1e-6); vN=vec3(d.y,0.,-d.x); vT=vec3(d.x,0.,d.y); float e=abs(c-f)<.5?0.:1.; vDim=vec4(length(b-a),aY.y-aEx.x,W,D); vUV=vec2(e*vDim.x,Y-aEx.x); }
  else { vN=vec3(0.,f<4.5?1.:-1.,0.); vec2 d=normalize(aC0.zw-aC0.xy+1e-6); vT=vec3(d.x,0.,d.y); float s=(c>.5&&c<2.5)?1.:0.,t=c>1.5?1.:0.; vUV=vec2(s*W,t*D); vDim=vec4(W,D,W,D); }
  vFace=f; vCol=aCol.rgb; vVar=aCol.w; vI=vec4(aY.z,aY.w,aEx.y,aEx.z);
  gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);
#ifdef PRE
  if(abs(aY.z-RAILT)<.5)gl_Position=vec4(2.,2.,2.,1.);
#endif
}`;
const BOX_FS = GLSL_FRAG + `
varying vec2 vUV; flat varying vec3 vN,vT,vCol; flat varying vec4 vDim,vI; flat varying float vVar,vFace;
float box1(float x,float a,float b,float w){ return clamp((x-a)/w+.5,0.,1.)*clamp((b-x)/w+.5,0.,1.); }
float rectM(vec2 p,vec4 r,vec2 w){ return box1(p.x,r.x,r.z,w.x)*box1(p.y,r.y,r.w,w.y); }
vec3 litter(vec3 c,vec2 p,float k,float w){ // fallen ginkgo and maple leaves
  float d=smoothstep(.42,.72,fbm(p*.10+53.))*k*1.6+k*.12; float f=1.-smoothstep(.03,.10,w); vec3 far=mix(c,vec3(.40,.24,.035),d*.42); if(f<.01)return far;
  vec3 o=c; for(int i=0;i<2;i++){ vec2 q=p*(3.6+1.3*float(i))+float(i)*7.3; vec2 id=floor(q); vec3 h=h33(vec3(id,float(i)+2.)); vec2 e=fract(q)-.3-.4*h.xy; float a=h.z*40.; e=mat2(cos(a),sin(a),-sin(a),cos(a))*e; float l=length(e*vec2(1.,1.9+h.x)); float on=step(h21(id+float(i)*31.),d*1.5); o=mix(o,mix(vec3(.55,.36,.04),vec3(.34,.09,.03),step(.72,h.y))*(.55+.6*h.x),on*smoothstep(.24,.24-w*6.-.02,l)); }
  return mix(far,o,f); }
vec3 lampCol(float r){ return r<.5?vec3(1.,.66,.36):r<.72?vec3(1.,.8,.58):r<.92?vec3(.86,.94,1.):vec3(.72,.86,1.); }
// Trace a view ray into a box room behind the glass.
float gW=.01; float st(float a,float x,float w){ return clamp((x-a)/w+.5,0.,1.); }
vec3 room(vec2 p,vec3 d,vec3 s,vec3 r,vec3 lc,float office){
  d.x+=step(abs(d.x),1e-4)*2e-4; d.y+=step(abs(d.y),1e-4)*2e-4; vec3 t=vec3(((d.x>0.?s.x:0.)-p.x)/d.x,((d.y>0.?s.y:0.)-p.y)/d.y,s.z/max(d.z,.05));
  float m=min(t.x,min(t.y,t.z)); vec3 h=vec3(p,0.)+d*m; vec3 wall=mix(vec3(.72,.66,.58),vec3(.55,.6,.64),office)*mix(.75,1.1,r.x); vec3 c;
  float fall=1.25-h.z/s.z*.55;
  if(m==t.y&&d.y>0.){ vec2 g=fract(h.xz*vec2(.55,.7)); float wy=gW*(1.+m*.12)/max(abs(d.y)/length(d),.06),wx=gW*(1.+m*.12)*(1.+abs(d.x)*2.); float pan=office*mix(st(.2,g.x,wx*.55)*st(-.8,-g.x,wx*.55)*st(.35,g.y,wy*.7)*st(-.65,-g.y,wy*.7),.18,smoothstep(.25,.8,wy*.7))+(1.-office)*smoothstep(.62+wy,.5-wy,length(h.xz-s.xz*.5)); c=wall*.75+pan*3.; }
  else if(m==t.y) c=mix(vec3(.32,.22,.14),vec3(.24,.25,.27),office)*(.7+.5*r.y);
  else if(m==t.z){ c=wall; vec2 q=h.xy/s.xy; float wb=gW*1.6/s.x; float sh=st(.12+r.y*.4,q.x,wb)*st(-.42-r.y*.4,-q.x,wb)*st(-.62*step(.35,r.z),-q.y,wb); float bk=h21(floor(vec2(h.x*9.,q.y*7.))+r.x*91.); c=mix(c,mix(vec3(.16,.1,.07),vec3(.6,.4,.3)*bk,.55),sh); }
  else { c=wall*.82; }
  // furniture and the odd person as a flat layer part-way in
  float z1=s.z*.42,tm=z1/max(d.z,.05); if(tm<m){ vec2 q=(vec3(p,0.)+d*tm).xy; float wf=gW*1.3; float tb=st(-.72,-q.y,wf)*st(.25*s.x,q.x,wf)*st(-.8*s.x,-q.x,wf); float px=s.x*(.2+.6*r.z); float man=step(.55,r.y)*max(smoothstep(.12+wf,.12-wf*.5,length(q-vec2(px,1.56))),smoothstep(.0+wf,-wf*.5,length(max(abs(q-vec2(px,.7))-vec2(.11,.6),0.))-.1)); c=mix(c,vec3(.12,.09,.08)*(1.+r.x),max(tb,man)); }
  return c*lc*fall; }
void main(){
  vec3 V=normalize(vW-cameraPosition),N=normalize(vN); float type=floor(vI.x+.5),seed=vI.y; vec3 alb=vCol,em=vec3(0.); float gloss=0.,F0=.04,rough=.6;
  vec2 fw=max(fwidth(vUV),vec2(1e-4)); gW=max(fw.x,fw.y); float side=step(vFace,3.5); vec3 vt=vec3(dot(V,vT),V.y,max(dot(V,-N),.02)); vec2 uv=vUV;
  float dirt=fbm(vW.xz*.35+vW.y*.21+seed*17.);
  bool fac=side>.5&&type>.5&&type<6.5;
  if(fac){
    float len=vDim.x,H=vDim.y; float ground=vI.w>.5?(vI.w>1.5?7.:4.):0.; vec2 cs=vec2(2.6,3.3); vec4 r=vec4(.2,.26,.8,.8); float dep=.22,office=0.,mull=0.; bool blank=false;
    float fid=vFace+floor(seed*97.)*4.;
    if(type<1.5){ cs.x=2.+vVar*1.3; r=vVar<.4?vec4(.16,.3,.84,.8):vVar<.7?vec4(.26,.12,.74,.86):vec4(.08,.34,.92,.78); blank=(vFace==1.||vFace==3.)&&h11(fid)<.45; }
    else if(type<2.5){ cs=vec2(1.7,vI.w>1.5||vDim.y>60.?4.:3.3); r=vec4(.025,.3,.975,.84); office=1.; dep=.18; }
    else if(type<3.5){ cs=vec2(1.5,vDim.y>60.?4.:3.3); r=vec4(.03,.02,.97,.985); office=1.; dep=.07; }
    else if(type<4.5){ cs=vec2(vFace==0.||vFace==2.?5.6:4.5,3.); if(vFace==0.||vFace==2.){ r=vec4(.0,.38,1.,.93); dep=1.25; } else { r=vec4(.4,.32,.6,.72); } ground=vI.w>.5?3.6:0.; }
    else if(type<5.5){ cs=vec2(3.3,2.8); r=vec4(.22,.34,.72,.8); dep=.12; }
    else { cs=vec2(6.,30.); blank=true; }
    float n=max(1.,floor(len/cs.x)); cs.x=len/n; vec2 u0=vec2(uv.x,uv.y-ground); vec2 id=floor(u0/cs),f=u0-id*cs; vec2 q=f/cs; vec2 w=fw/cs; float px=max(w.x,w.y);
    float near=1.-smoothstep(.12,.42,px);
    // ---- wall material
    float streak=vn(vec2(uv.x*1.3,uv.y*.05)+seed*31.)*vn(vec2(uv.x*5.,uv.y*.12)+seed); alb*=.86+.26*dirt; alb*=1.-.34*streak*smoothstep(-2.,-26.,uv.y-H);
    float slabl=(type<2.5||type>3.5)&&type<4.5?box1(q.y,0.,.022,w.y):0.; alb*=1.-.22*slabl*near;
    float cl=1.-smoothstep(.004,.02,max(fw.x,fw.y)); if(cl>0.&&type<5.5){ float gr=vn(uv*34.+seed*9.)*.5+vn(uv*90.)*.5; alb*=1.+cl*.20*(gr-.5); float ry=smoothstep(r.x-.02,r.x+.05,q.x)*smoothstep(r.z+.02,r.z-.05,q.x)*smoothstep(r.y-.34,r.y,q.y)*step(q.y,r.y)*(blank?0.:1.); alb*=1.-.22*ry*vn(vec2(uv.x*16.,uv.y*.7)); if(type>1.5&&type<2.5){ vec2 pj=abs(fract(uv/vec2(1.8,1.1)+vec2(0.,.3))-.5); alb*=1.-cl*.35*max(smoothstep(.494,.499,pj.x),smoothstep(.49,.498,pj.y)); } } if(type<1.5&&vVar>.35){ bool sm=vVar>.62; vec2 tl=uv*(sm?vec2(10.,20.):vec2(4.4,13.)); float tf=sm?max(fw.x*10.,fw.y*20.):max(fw.x*4.4,fw.y*13.); tl.x+=.5*mod(floor(tl.y),2.); float g=(1.-smoothstep(.3,.9,tf)); vec2 tt=fract(tl); float mj=min(min(tt.x,1.-tt.x)*(sm?1.:2.2),min(tt.y,1.-tt.y)); float gj=1.-smoothstep(.03,.03+max(tf,.05),mj); alb*=1.-g*.30*gj; alb*=1.+g*.30*(h21(floor(tl)+seed)-.5); alb+=g*(1.-gj)*envmap(vW,reflect(V,N),.25)*.05*(.4+h21(floor(tl)*1.7)); }
    if(type>5.5){ float cr=sin(uv.x*TAU/.3); float g=1.-smoothstep(.05,.2,fw.x); alb*=1.-g*.2*(cr*.5+.5); float door=rectM(vec2(q.x,uv.y),vec4(.16,.0,.84,5.),vec2(w.x,fw.y))*step(vFace,.5); float sl=smoothstep(.1,.0,abs(fract(uv.y*3.)-.5)); alb=mix(alb,alb*.55*(1.-.25*sl),door); float open=step(.55,h21(vec2(id.x,seed*91.))); em+=door*open*vec3(1.,.72,.42)*(.35+.25*smoothstep(5.,0.,uv.y))*uLamp; }
    if(type>4.5&&type<5.5){ float lap=fract(uv.y/.24); float g=1.-smoothstep(.06,.2,fw.y); alb*=1.-g*.16*smoothstep(.85,1.,lap); }
    if(uv.y>ground&&!blank&&uv.y<H-.25){
      vec3 hr=h33(vec3(id,fid)); float gx=id.x+floor(h11(id.y*1.7+fid)*9.),gl0=floor(4.+floor(seed*5.)+4.*h11(id.y+fid*.7)); float grp=office>.5?h21(vec2(floor(gx/gl0),id.y)+fid*1.7):hr.x; if(office>.5&&h11(id.y+fid*3.1)<.16)grp*=.35;
      float thr=vI.z*uLit; float on=smoothstep(thr+.02,thr-.02,grp); if(type>4.5&&hr.y>.7){ r.z=r.x; }
      vec3 lc=lampCol(office>.5?.5+.5*h11(floor(id.y/3.)+seed*57.):hr.z*1.02); float br=.55+.75*hr.y;
      vec4 rl=type>2.5&&type<3.5?vec4(r.x,.27,r.z,.90):r; float cov=mix(rectM(q,rl,w),(rl.z-rl.x)*(rl.w-rl.y),smoothstep(.55,1.05,px));
      // ---- far: energy-conserving clusters instead of shimmering dots
      float L=log2(max(px*1.5,1.)); float l0=floor(L),k=fract(L); vec2 ag=office>.5?vec2(floor(gx/gl0),id.y):id; float gb=office>.5?.22+1.15*pow(h21(ag*1.3+fid),1.6):1.; vec2 g0=floor(ag/exp2(l0)),g1=floor(ag/exp2(l0+1.)); float tn=office>.5?step(.16,h11(floor(id.y/exp2(l0))+fid*3.1)):1.; float m0=l0<.5?on:step(h21(g0+fid*1.3+l0*7.),thr),m1=step(h21(g1+fid*1.3+(l0+1.)*7.),thr); float amp=exp2(-L*.55); float e=mix(thr,mix(m0,m1,k),amp*(l0<.5?1.:office>.5?.72:1.))*mix(1.,.6+.6*tn,amp*min(l0,1.));
      vec3 farE=mix(vec3(1.,.77,.52),lampCol(office>.5?.5+.5*h11(floor(id.y/3.)+seed*57.):h21(g0+fid)),.75*amp)*e*cov*(office>.5?.40:.58)*(type>3.5&&type<4.5?.62:1.)*(office>.5?mix(.8,gb,amp)*(.75+.5*hr.y*amp):.55+.9*h21(g0*1.7+fid));
      vec3 farC=mix(alb,vec3(.03,.04,.05),cov*.9)*irradiance(vW,N); vec3 Rf=reflect(V,N); float frf=.05+.95*pow(1.-max(dot(-V,N),0.),5.); farC+=envmap(vW,Rf,.1)*cov*(frf*.8+(office>.5?.16:.03)); farC+=farE;
      vec3 nc=vec3(0.);
      if(near>.001){
        vec2 p2=f+vt.xy/vt.z*dep; vec2 q2=p2/cs; float outer=rectM(q,r,w); float inside=rectM(q2,r,w*1.2);
        vec3 wallL=alb*irradiance(vW,N); vec3 rev=alb*.55*irradiance(vW,N)*(.55+.45*step(r.w,q2.y*0.+q2.y)); 
        vec3 glass=vec3(0.); vec2 gp=p2; bool balc=type>3.5&&type<4.5&&(vFace==0.||vFace==2.);
        float frame=0.; vec4 gr=r; vec3 back=vec3(0.); float bk=0.;
        if(balc){ // look over the parapet to the flat behind the balcony
          vec2 qb=vec2(q2.x,p2.y/cs.y); float inr=step(0.,qb.x)*step(qb.x,1.); gr=vec4(.1,.02,.72,.74); bk=1.-rectM(qb,gr,w*1.2); float amb=.5+.5*smoothstep(1.,.4,qb.y); vec3 wl=alb*irradiance(vW,N)*.42*amb; if(inr<.5)wl=alb*irradiance(vW,N)*.3; back=wl+on*lc*.10*(1.-qb.y); float ac=rectM(qb,vec4(.78,.0,.95,.24),w); back=mix(back,vec3(.5)*irradiance(vW,N)*.6,ac); inside=1.; 
          float cl=step(.72,hr.z)*rectM(vec2(qb.x,qb.y),vec4(.12,.5,.6,.8),w)*step(.25,fract(qb.x*9.)); back=mix(back,mix(vec3(.6,.62,.66),vec3(.5,.25,.22),h21(vec2(floor(qb.x*9.),id.y)))*irradiance(vW,N)*.7,cl); bk=max(bk,cl); }
        vec2 gs=(gr.zw-gr.xy)*cs; vec2 gl=gp-gr.xy*cs; float pane=office>.5?(type>2.5?1.:1.):2.; float fx=gl.x/gs.x*pane; float ff=min(fract(fx),1.-fract(fx))*gs.x/pane; float fy=min(gl.y,gs.y-gl.y); float ft=office>.5?.03:.045; frame=1.-smoothstep(ft-fw.x*.7,ft+fw.x*.7,min(ff,fy));
        vec3 rs=vec3(cs.x,cs.y,type>2.5&&type<3.5?6.:4.2); vec2 rp=clamp(p2,vec2(.01),cs-.01); if(office>.5){ float gn=3.; rp.x+=mod(id.x,gn)*cs.x; rs.x=cs.x*gn; }
        vec3 rr=h33(vec3(office>.5?floor(id.x/3.):id.x,id.y,fid+9.)); vec3 inn=room(rp,vt,rs,rr,lc,office)*br;
        float cur=hr.y>.45&&office<.5?1.:0.; float open=.25+.5*hr.z; float cx=gl.x/gs.x; float fold=.72+.28*sin(gl.x*34.+sin(gl.y*1.3)*1.2)*(1.-smoothstep(.25,.9,fw.x*34.)); float cm=cur*max(step(cx,open*.5+step(.82,hr.z)),step(1.-open*.5,cx)); vec3 cc=mix(vec3(.95,.78,.55),vec3(.85,.6,.5),rr.x)*fold; inn=mix(inn,cc*lc*.62*br,cm);
        if(office>.5){ float bd=step(.5,rr.y)*step(1.-rr.z*.6,gl.y/gs.y); inn=mix(inn,vec3(.75,.78,.8)*lc*.7*(.94+(.2*(st(.22,abs(fract(gl.y*9.)-.5),fw.y*9.))-.12)*(1.-smoothstep(.15,.5,fw.y*9.))),bd*.9); }
        vec3 dk=mix(vec3(.012,.016,.022),cc*.10*irradiance(vW,N),cm); glass=mix(dk,inn*(office>.5?.58*(.4+.75*gb):.8),on);
        vec3 nn=N; nn.xz+=(h33(vec3(id,seed*9.)).xy-.5)*(office>.5?.018:.01); vec3 R=reflect(V,normalize(nn)); float fr=.045+.955*pow(1.-max(dot(-V,N),0.),5.); vec3 tint=type>2.5&&type<3.5?mix(vec3(1.),alb*3.2,.6):vec3(1.); glass+=envmap(vW,R,.03)*(fr+(office>.5?.13:.03))*tint;
        if(type>2.5&&type<3.5){ float sp=1.-smoothstep(.2,.2+w.y,q.y); glass=mix(glass,alb*.35*irradiance(vW,N)+envmap(vW,R,.06)*(fr+.1)*tint,sp*.93); }
        glass=mix(glass,(office>.5?vec3(.16,.17,.18):vec3(.42,.42,.41))*irradiance(vW,N)*.8,frame);
        if(balc)glass=mix(glass,back,bk);
        nc=mix(wallL,mix(rev,glass,inside),outer);
        if(balc){ // parapet: solid, or railing bars you can see through
          float railq=step(.5,vVar); float bars=railq*step(.42,fract(uv.x*7.)); float pv=1.-smoothstep(r.y-w.y,r.y,q.y); float top=box1(q.y,r.y-.03,r.y,w.y); vec3 see=mix(back,wallL*.3,.4); float g=1.-smoothstep(.02,.08,fw.x); vec3 pr=mix(wallL,see,railq*mix(.5,bars,g)*step(.06,q.y)*(1.-top)); nc=mix(nc,pr*(1.+top*.12),pv); float part=box1(q.x,-.01,.012,w.x)+box1(q.x,.988,1.01,w.x); nc=mix(nc,wallL*.8,clamp(part,0.,1.)*step(r.y,q.y)); }
        else if(type<2.5||type>4.5){ float sill=box1(q.y,r.y-.03,r.y,w.y)*box1(q.x,r.x-.02,r.z+.02,w.x)*step(r.x+.01,r.z); nc*=1.+.25*sill; }
      }
      if(type>4.5&&vFace==0.&&id.y<.5&&id.x==floor(n*.5)&&near>0.){ vec2 dp=vec2(f.x-cs.x*.5,uv.y); float dr=rectM(dp,vec4(-.9,.0,.9,2.15),fw),fm=dr*(1.-rectM(dp,vec4(-.82,.06,.82,2.07),fw)); float bars=mix(.35,1.-st(.12,abs(fract(dp.x*8.)-.5)*2.,fw.x*16.),1.-smoothstep(.02,.07,fw.x)); vec3 dw=mix(vec3(1.,.66,.36)*(.25+.35*seed)*uLamp+vec3(.10)*irradiance(vW,N),vec3(.10,.05,.03)*irradiance(vW,N),clamp(bars*.75+step(abs(dp.x),.04)+step(dp.y,.7),0.,1.)); nc=mix(nc,dw,dr); nc=mix(nc,vec3(.07,.045,.03)*irradiance(vW,N),fm); }
      gl_FragColor=vec4(fogged(mix(farC,nc,near),vW),1.); return;
    }
    if(uv.y<ground&&vI.w>.5){ // shopfronts and lobbies
      bool lob=vI.w>1.5; float bw=lob?4.2:3.6,bn=max(1.,floor(len/bw)); bw=len/bn; float bi=floor(uv.x/bw); vec2 p=vec2(uv.x-bi*bw,uv.y); vec3 hr=h33(vec3(floor(bi/2.),fid,3.)); float mk=floor(fract(vI.w)*64.+.5); bool front=lob||vFace==0.||(vFace==1.&&mod(floor(mk/2.),2.)>.5)||(vFace==2.&&mod(floor(mk/4.),2.)>.5)||(vFace==3.&&mod(floor(mk/8.),2.)>.5);
      float top=lob?6.2:2.95; vec4 o=vec4(.09,.12,bw-.09,top); float d2=.35; vec2 p2=p+vt.xy/vt.z*d2; float ou=rectM(p,o,fw),inn=rectM(p2,o,fw); vec3 lc=lob?vec3(1.,.82,.62):hr.y<.55?vec3(1.,.72,.42):vec3(.92,.96,1.); vec3 c;
      vec3 I=irradiance(vW,N); vec3 rm=room(clamp(p2,vec2(.01),vec2(bw-.01,top+.3)),vt,vec3(bw,top+.35,lob?9.:5.),hr,lc,lob?1.:.3)*(lob?1.05:.80);
      if(!lob){ // what a shop keeps near its window: shelves of stock, or a counter with stools and customers
        float z1=1.5; vec2 s1=p2+vt.xy/vt.z*z1; float ws=max(fw.x,fw.y)*1.5, kd=hr.x; bool ins=s1.x>0.&&s1.x<bw;
        if(kd<.45){ float fy=s1.y/.46,row=floor(fy),ry=fract(fy); float on=step(.15,s1.y)*st(-1.95,-s1.y,ws); vec2 ci=vec2(floor(s1.x/.13+row*3.3),row); float cx=fract(s1.x/.13+row*3.3); vec3 h3=h33(vec3(ci,fid)); vec3 grp=h33(vec3(floor(s1.x/.75),row,fid+4.)); vec3 it=mix(mix(vec3(.75,.72,.66),grp,.75),h3,.3); float hh=.45+.4*h3.y; float ds=1.-smoothstep(.02,.07,fw.x); vec3 bay=mix(vec3(.12)*lc,it*lc*.85,mix(.62,st(-hh-.08,-ry,ws*2.)*st(.08,ry,ws*2.)*st(.07,cx,ws*7.)*st(-.93,-cx,ws*7.),ds)); bay=mix(bay,vec3(.8,.8,.76)*lc*.9,(1.-st(.07,ry,ws*2.))*ds); float gap=st(.5*bw-.45,s1.x,ws)*st(-.5*bw-.45,-s1.x,ws); if(ins)rm=mix(rm,bay,on*(1.-gap)); }
        else if(kd<.85){ float ct=st(-1.02,-s1.y,ws); vec3 wd=mix(vec3(.30,.16,.07),vec3(.42,.26,.13),vn(s1*vec2(2.,26.))); vec2 q=vec2(mod(s1.x+fid*.37,1.25)-.62,s1.y); float ci=floor((s1.x+fid*.37)/1.25); vec3 hq=h33(vec3(ci,fid,bi)); vec2 hd=q-vec2((hq.x-.5)*.35,1.34); float bod=1.-smoothstep(.20-ws,.20+ws,length(max(abs(q-vec2((hq.x-.5)*.35,.92))-vec2(.05,.2),0.))); float per=step(.42,hq.y)*max(bod,1.-smoothstep(.115-ws,.115+ws,length(hd))); if(ins){ rm=mix(rm,wd*lc*.7,ct); rm=mix(rm,mix(vec3(.03,.035,.05),vec3(.16,.13,.10),hq.z)*lc,per); float men=st(1.75,s1.y,ws)*st(-2.3,-s1.y,ws); float mc=floor(s1.x/.24); rm=mix(rm,mix(vec3(.85,.78,.6),vec3(.8,.25,.12),step(.8,h11(mc+fid)))*lc*.8*(1.-.75*step(abs(fract(s1.x/.24)-.56),.13)*step(.25,fract(s1.y*9.+.3*h11(mc)))*(1.-smoothstep(.02,.06,fw.x))),men*st(.12,fract(s1.x/.24),ws*4.)); } }
        // posters taped to the glass
        vec2 pc=vec2(p.x/bw*4.,p.y); float pi_=floor(pc.x); vec3 ph=h33(vec3(pi_+bi*4.,fid,8.)); vec2 pq=vec2(fract(pc.x)*bw*.25,p.y)-vec2(.12,1.05+.35*ph.y); float po=step(.72,ph.x)*rectM(pq,vec4(0.,0.,.42,.58),fw); vec3 pbg=mix(vec3(.72,.66,.55),ph*ph,.65); float pln=step(.35,fract(pq.y*17.))*step(pq.x,.12+.25*h11(floor(pq.y*17.)+pi_))*step(.04,pq.x)*step(pq.y,.24); vec3 pcx=mix(pbg,vec3(.05),pln*(1.-smoothstep(.01,.04,fw.x))); pcx=mix(pcx,1.-pbg,smoothstep(.12,.11,length(pq-vec2(.21,.40)))); rm=mix(rm,pcx*(I+lc*.18),po*.95); }
      float gx=min(fract(p2.x/bw*2.),1.-fract(p2.x/bw*2.))*bw*.5; float fr=1.-smoothstep(.03,.03+fw.x,min(gx,abs(p2.y-2.15))); rm=mix(rm,vec3(.05)*I,fr);
      if(!lob&&hr.z>.45){ float nh=2.95-.75; float cl=step(nh,p.y)*step(.012,abs(fract(p.x/bw*4.)-.5)*0.+abs(fract(p.x/bw*4.)-.0)); vec3 nc=mix(vec3(.05,.09,.22),vec3(.42,.05,.04),step(.7,hr.z)); float em2=smoothstep(.2,.17,abs(length(vec2(fract(p.x/bw*4.)-.5,(p.y-nh-.36)*1.25))-.0)); nc=mix(nc,vec3(.8,.76,.68),em2); rm=mix(rm,nc*(I+lc*.35),cl); }
      c=mix(alb*.55*I,mix(alb*.3*I+lc*.05,rm,inn),ou); float shut=front?step(.93,h33(vec3(bi,fid,5.)).x):1.; vec3 sh=vec3(.42,.43,.44)*(1.-.3*smoothstep(.3,.0,abs(fract(uv.y*8.)-.5)*2.)*(1.-smoothstep(.03,.1,fw.y)))*I; if(!front){ // service side: doors, shutters, high windows, vents and meters, one to a bay
        vec3 hs=h33(vec3(bi,fid,21.)); sh=alb*(.86+.2*dirt); float gm=1.-smoothstep(.02,.09,max(fw.x,fw.y)); sh*=1.-.30*box1(p.y,-1.,.42,fw.y)-.18*box1(p.y,.42,.47,fw.y); sh*=1.-.32*vn(vec2(uv.x*2.3,uv.y*.35)+seed*7.)*smoothstep(1.7,0.,p.y); sh*=1.-.25*gm*box1(p.x,-.012,.012,fw.x); sh*=I; vec3 st_=vec3(.30,.32,.33)*mix(.45,1.15,hs.y)*I; float cx=bw*.5+(hs.z-.5)*.8;
        if(hs.x<.24){ vec2 d=p-vec2(cx-.48,.04); float fr=rectM(d,vec4(-.07,0.,1.03,2.14),fw),dr=rectM(d,vec4(0.,0.,.96,2.07),fw); vec3 dc=mix(st_,vec3(.10,.17,.16)*I*1.6,step(.6,hs.z)); dc*=1.-.3*gm*rectM(d,vec4(.14,.2,.82,.62),fw)*step(.5,fract(d.y*16.)); dc=mix(dc,vec3(.55)*I,rectM(d,vec4(.82,.95,.88,1.12),fw)); dc=mix(dc,vec3(1.,.78,.5)*.55*uLamp,rectM(d,vec4(.3,1.45,.66,1.85),fw)*step(.5,hs.y)); sh=mix(sh,alb*.35*I,fr); sh=mix(sh,dc,dr); float ly=length((p-vec2(cx,2.42))*vec2(.55,1.)); sh+=vec3(1.,.80,.52)*uLamp*(smoothstep(.07+fw.y,.07,ly)*1.8+alb*.55*exp(-ly*2.2)*step(p.y,2.5)); }
        else if(hs.x<.42){ float dr=rectM(p,vec4(.36,.0,bw-.36,2.55),fw),fr=rectM(p,vec4(.28,.0,bw-.28,2.78),fw); float sl=mix(.85,.68+.32*smoothstep(0.,.5,fract(p.y*9.)),1.-smoothstep(.03,.1,fw.y)); sh=mix(sh,st_*.6,fr); sh=mix(sh,st_*1.35*sl*(1.-.35*smoothstep(.5,0.,p.y)),dr); }
        else if(hs.x<.64){ vec4 wr=vec4(cx-.8,1.55,cx+.8,2.32); float wn=rectM(p,wr,fw),fr=rectM(p,wr+vec4(-.06,-.06,.06,.06),fw); vec3 gc=mix(vec3(.05,.06,.07)*I*2.,vec3(1.,.80,.54)*(.32+.2*vn(p*5.))*uLamp,step(.42,hs.y)); float br=1.-st(.09,abs(fract((p.x-cx)*6.)-.5),fw.x*6.); sh=mix(sh,vec3(.33)*I,fr); sh=mix(sh,mix(gc,gc*.18,br*mix(.4,1.,gm)),wn); }
        else if(hs.x<.82){ vec4 vr=vec4(cx-.55,.75,cx+.55,1.5); float vt_=rectM(p,vr,fw); sh=mix(sh,st_*mix(.6,.35+.8*step(.5,fract(p.y*14.)),gm),vt_); sh*=1.-.35*smoothstep(1.,.0,(p.y-1.5)*.9)*step(1.5,p.y)*box1(p.x,vr.x,vr.z,.3); float pp=max(box1(p.x,.42,.52,fw.x),box1(p.x,.62,.69,fw.x)); sh=mix(sh,st_*1.5*(.75+.25*sin((p.x-.42)*31.)),pp); }
        else { for(int i=0;i<3;i++){ vec2 b0=vec2(cx-.5+float(i)*.36,1.25); vec4 mr=vec4(b0,b0+vec2(.23,.34)); float mm=rectM(p,mr,fw); sh=mix(sh,st_*1.15,mm); sh=mix(sh,vec3(.02,.03,.03)+envmap(vW,reflect(V,N),.1)*.1,smoothstep(.07+fw.x,.07,length(p-b0-vec2(.115,.22)))); sh=mix(sh,st_*1.2,box1(p.x,b0.x+.10,b0.x+.13,fw.x)*step(1.59,p.y)*step(p.y,2.6+.3*float(i))); } }
        vec2 np=p-vec2(bw-.62,1.15); float no=step(.6,fract(hs.y*7.))*rectM(np,vec4(0.,0.,.3,.42),fw); sh=mix(sh,mix(vec3(.62,.6,.52),vec3(.6,.13,.09),step(.31,np.y))*I,no); } c=mix(c,sh,front?shut*ou:1.);
      vec3 R=reflect(V,N); c+=envmap(vW,R,.05)*(.04+.9*pow(1.-max(dot(-V,N),0.),5.))*ou*(1.-shut);
      float aw=smoothstep(.12,.9,max(fw.x/bw,fw.y/4.)); vec3 av=front?mix(alb*.5*I,lc*.8,.52):alb*I; gl_FragColor=vec4(fogged(mix(c,av,aw),vW),1.); return; }
    if(type<5.5){ float cap=box1(uv.y,H-.25,H+1.,fw.y); alb*=1.-.12*cap; }
  } else if(type<6.5&&vFace<4.5&&vFace>3.5&&min(vDim.x,vDim.y)>3.){ // roof membrane
    float k=h11(seed*331.); vec3 m=k<.34?vec3(.20,.27,.22):k<.72?vec3(.33,.33,.32):vec3(.42,.40,.37); float g=1.-smoothstep(.1,.5,max(fw.x,fw.y)); vec2 j=abs(fract(uv/vec2(3.))-.5); alb=m*(.68+.5*dirt); alb*=1.-.18*g*step(.485,max(j.x,j.y)); float st=fbm(uv*.22+seed*41.); alb*=1.-.4*smoothstep(.5,.72,st); gloss=.25*smoothstep(.56,.66,st); rough=.25;
  } else if(type==${T.PAVE}.||type==${T.GRAVEL}.){
    if(vFace>3.5&&type==${T.PAVE}.){ float a=.3; vec2 t=vW.xz/.6; float g=1.-smoothstep(.15,.5,max(fwidth(vW.x),fwidth(vW.z))/.6); vec2 j=fract(t); alb*=.8+.3*dirt; alb*=1.+g*.12*(h21(floor(t))-.5); alb*=1.-g*.25*(1.-step(.035,j.x)*step(.035,j.y)); float mn=min(vDim.x,vDim.y); if(mn>4.6&&mn<5.4){ float c=vDim.x<vDim.y?uv.x:uv.y,l=vDim.x<vDim.y?uv.y:uv.x,fc=vDim.x<vDim.y?fw.x:fw.y; float ln=box1(c,mn-3.05,mn-2.75,fc); alb=mix(alb,vec3(.55,.36,.04)*(.8+.3*step(.4,fract(l*3.3))),ln*.85); } gloss=.35*smoothstep(.45,.75,fbm(vW.xz*.11)); rough=.3; }
    else { alb*=.75+.3*fbm(vW.xz*1.7)+.25*g_noise(vW.xz); if(type==${T.GRAVEL}.){ float ms=smoothstep(.50,.62,fbm(vW.xz*.055+31.)+.12*vn(vW.xz*2.1)); alb=mix(alb,vec3(.085,.115,.038)*(.7+.7*vn(vW.xz*7.)),ms*.85); } }
    if(vFace>3.5)alb=litter(alb,vW.xz,type==${T.GRAVEL}.?.42:.10,fw.x);
  } else if(type==${T.GRASS}.){ float n=fbm(vW.xz*.5),m=vn(vW.xz*9.); alb*=1.5; alb*=.55+.6*n+.35*m*(1.-smoothstep(.02,.2,fw.x)); alb=mix(alb,vec3(.22,.16,.06),smoothstep(.55,.8,fbm(vW.xz*.09+9.))*.55); if(vFace>3.5)alb=litter(alb,vW.xz,.34,fw.x); }
  else if(type==${T.GLOW}.){ em=vCol*2.2*uLamp; alb=vCol*.3; }
  else if(type==${T.AC}.){ if(side>.5&&(vFace<.5||vVar>1.5||vFace==2.)){ vec2 p=uv/vDim.xy; vec2 c=vec2((p.x-.4)*vDim.x,(p.y-.5)*vDim.y); float R=min(vDim.x,vDim.y)*.42; float rr=length(c); float g=1.-smoothstep(.006,.022,fw.x); float ring=smoothstep(R,R-.02-fw.x,rr); float gr=step(.45,fract(rr*18.)); alb=mix(alb,mix(alb*.18,alb*.6,gr*g*.8+(1.-g)*.3),ring); alb*=1.-.3*box1(p.x,.84,.86,fw.x)*g; } alb*=.8+.3*dirt; }
  else if(type==${T.VEND}.){ if(vFace>.5&&vFace<3.5){ vec2 p=uv/vDim.xy; float g=1.-smoothstep(.02,.08,fw.y); alb*=1.-.5*g*rectM(p,vec4(.2,.08,.8,.3),fw/vDim.xy)*step(.5,fract(uv.y*22.)); alb=mix(alb,vec3(.75),rectM(p,vec4(0.,.62,1.,.70),fw/vDim.xy)*.8); alb*=.7; } if(vFace<.5){ vec2 p=uv/vDim.xy; float win=rectM(p,vec4(.08,.42,.92,.93),fw/vDim.xy); vec2 g=p*vec2(9.,13.); vec2 gi=floor(g),gf=fract(g); vec3 cc=.25+.75*h33(vec3(gi,seed*77.)); float can=step(.22,gf.x)*step(gf.x,.8)*step(.2,gf.y)*step(gf.y,.86)*step(.5,fract(g.y*.5)); vec3 c=mix(vec3(.95,.97,1.)*1.1,cc*.85,can*(1.-smoothstep(.02,.1,fw.x))+.3*smoothstep(.02,.1,fw.x)); em+=win*c*1.25*uLamp; alb=mix(alb,vec3(0.),win); em+=rectM(p,vec4(.62,.3,.86,.36),fw/vDim.xy)*vec3(.9,.95,1.)*uLamp; alb*=1.-.8*rectM(p,vec4(.12,.08,.88,.2),fw/vDim.xy); } gloss=.4; rough=.2; }
  else if(type==${T.RAIL}.){ if(side>.5&&vDim.x>1.){ float y=uv.y/vDim.y; float g=1.-smoothstep(.03,.12,fw.x); float bar=step(.8,fract(uv.x*5.)); float solidk=max(step(.92,y),max(bar,step(y,.12))); if(vDim.y<1.4&&mix(1.,solidk,g)<.5)discard; if(g<.5)alb*=mix(.55,1.,g*2.); } }
  else if(type==${T.CONTAINER}.){ if(side>.5){ float g=1.-smoothstep(.03,.16,fw.x); alb*=1.-g*.28*smoothstep(-.2,.6,sin(uv.x*TAU/.28)); alb*=1.-.4*box1(uv.y,-.1,.12,fw.y)-.4*box1(uv.y,vDim.y-.12,vDim.y+.1,fw.y); alb*=.7+.5*dirt; alb=mix(alb,vec3(.16,.07,.03),smoothstep(.6,.8,fbm(uv*vec2(.9,.5)+seed*50.))*.6); } }
  else { alb*=.84+.3*dirt; if(side>.5&&vDim.y>2.){ float s=vn(vec2(uv.x*2.,uv.y*.1)+seed*9.); alb*=1.-.22*s; } }
  vec3 c=alb*irradiance(vW,N)+em;
  if(gloss>0.){ vec3 R=reflect(V,N); float f=F0+(1.-F0)*pow(1.-max(dot(-V,N),0.),5.); c+=envmap(vW,R,rough)*f*gloss; }
  gl_FragColor=vec4(fogged(c,vW),1.);
}`.replace(/TAU/g, '6.2831853').replace('g_noise(vW.xz)', 'h21(floor(vW.xz*14.))*(1.-smoothstep(.02,.09,fw.x))');

// ---------- roads ----------
const ROAD_VS = GLSL_COMMON + `uniform mat4 uTM2; varying vec4 vP; attribute vec4 aR; attribute vec2 aK; varying vec3 vW; varying vec4 vR; varying vec2 vK; void main(){ vW=position; vR=aR; vK=aK; vP=uTM2*vec4(position,1.); gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`;
const ROAD_FS = GLSL_FRAG + `
varying vec4 vR,vP; varying vec2 vK; uniform sampler2D uR2; uniform float uWet; // vR: along, across from centre, length, width. vK: kind
float ln(float x,float c,float hw,float w){ return clamp((hw-abs(x-c))/w+.5,0.,1.)*min(1.,2.*hw/w+.0); }
void main(){
  float a=vR.x,c=vR.y,L=vR.z,W=vR.w,k=floor(vK.x+.5); float fa=max(fwidth(a),1e-4),fc=max(fwidth(c),1e-4); vec3 V=normalize(vW-cameraPosition),N=vec3(0,1,0);
  float n=fbm(vW.xz*.23),g=1.-smoothstep(.01,.06,fc); vec3 alb=vec3(.085,.088,.095)*(.72+.55*n); alb*=1.+g*.55*(h21(floor(vW.xz*46.))-.5);
  float patchy=smoothstep(.62,.64,vn(floor(vW.xz*.16)+3.))*step(.3,fract(a*.03)); alb*=1.-.09*patchy;
  float crack=smoothstep(.012+fc,.0,abs(fbm(vW.xz*.4+7.)-.5)*.6); alb*=1.-.35*crack*g;
  float wear=.62+.38*smoothstep(.3,.62,fbm(vW.xz*1.3)); vec3 white=vec3(.62,.62,.58)*wear; float m=0.; float y=0.;
  float e=min(a,L-a);
  if(k<1.5||k==4.){ // avenue: four lanes, centre line, stop line, zebra
    float dz=step(.5,vK.y)>0.?1.:1.; float zeb=ln(e,3.6,1.9,fa)*step(fract(c/.9),.5)*step(abs(c),W*.5-.6); float zf=smoothstep(.25,.9,fc/.9); zeb=mix(zeb,ln(e,3.6,1.9,fa)*.5*step(abs(c),W*.5-.6),zf); m=max(m,zeb*vK.y);
    float far=step(8.4,e); m=max(m,ln(e,7.6,.22,fa)*step(0.,(a<L*.5?1.:-1.)*c)*vK.y*step(abs(c),W*.5-.8)); if(W>18.){ y=max(y,(ln(c,.22,.075,fc)+ln(c,-.22,.075,fc))*far); m=max(m,ln(abs(c),W*.25+.2,.07,fc)*far*mix(step(fract(a/9.),.55),.55,smoothstep(.3,1.,fa/9.))); }
    m=max(m,ln(abs(c),W*.5-.75,.075,fc)*far); }
  else if(k<2.5){ // plain crossing, or the scramble with its diagonals
    if(vK.y>.5){ vec2 p=vec2(a-L*.5,c); vec2 h=vec2(L,W)*.5; vec2 d=normalize(h); for(int i=0;i<2;i++){ vec2 q=vec2(dot(p,d),dot(p,vec2(-d.y,d.x))); float b=box1x(abs(q.y),2.6,fc)*step(fract(q.x/.95),.5); m=max(m,mix(b,box1x(abs(q.y),2.6,fc)*.5,smoothstep(.25,.9,fc/.95))); d.y=-d.y; } } }
  else if(k<3.5){ // alley: worn edge lines, and a stop mark
    m=max(m,ln(abs(c),W*.5-.7,.06,fc)*step(4.8,W)*.8); m=max(m,ln(e,1.6,.15,fa)*step(abs(c),W*.5-.8)*.9); }
  else { vec2 j=fract(vW.xz/1.2); float gg=1.-smoothstep(.1,.5,fc); alb=vec3(.30,.28,.25)*(.75+.4*n)*(1.-gg*.25*(1.-step(.03,j.x)*step(.03,j.y))); }
  alb=mix(alb,white,clamp(m,0.,1.)*(1.-.75*(1.-wear))); alb=mix(alb,vec3(.62,.36,.04)*wear,clamp(y,0.,1.));
  vec2 mh=vec2(mod(a,37.)-18.,abs(c)-W*.12); float mr=length(mh); if(k<3.5&&mr<.36){ alb*=mix(.7,.5+.5*step(.5,fract(mr*12.)),g); }
  // rain from earlier: damp sheen plus standing puddles
  float pud=smoothstep(.56,.66,fbm(vW.xz*.075+19.))*(k<3.5?1.:.4); float damp=.32+.3*n; float wet=max(damp*.55,pud);
  alb*=1.-.42*wet; vec3 R=reflect(V,N); R.xz+=(vec2(vn(vW.xz*3.),vn(vW.xz*3.+9.))-.5)*mix(.18,.02,pud); float fr=.03+.97*pow(1.-max(-V.y,0.),5.); vec3 I=irradiance(vW,N);
  vec3 col=alb*I+envmap(vW,normalize(R),mix(.35,.03,pud))*fr*wet*.9*openness(vW,N);
  // lamps smear along the view direction on wet asphalt
  vec2 d=normalize(V.xz); vec3 sm=vec3(0.); for(int i=1;i<5;i++){ float s=float(i)*4.5; sm+=texture2D(uL,clamp(mapUV(vW.xz+d*s),0.,1.)).rgb/float(i+1); } { vec3 sk=sm*uLamp*.075*wet*(.3+fr*7.); sk/=1.+2.2*max(sk.r,max(sk.g,sk.b)); col+=sk; }
  if(uWet>.01){ vec2 s=vP.xy/vP.w; float jx=(vn(vW.xz*7.)-.5)*mix(.016,.004,pud),jy=(vn(vW.xz*2.3+4.)-.5)*mix(.05,.008,pud); vec3 rf=vec3(0.); float tw=0.; float sp=mix(.075,.010,pud),lod=mix(4.2,1.3,pud); for(int i=-3;i<=3;i++){ float q=float(i); float w=exp(-q*q*.22); rf+=textureLod(uR2,clamp(s+vec2(jx,jy+q*sp*.5),.004,.996),lod).rgb*w; tw+=w; } rf/=tw; float gz=pow(1.-max(-V.y,0.),3.); col+=min(rf,vec3(3.))*uWet*mix(.10+.44*gz,.17+.72*gz,pud)*(.5+.5*damp)*(1.-.35*clamp(m,0.,1.)); }
  gl_FragColor=vec4(fogged(col,vW),1.);
}`.replace('void main(){', 'float box1x(float x,float h,float w){return clamp((h-x)/w+.5,0.,1.);}\nvoid main(){');

// ---------- everything modelled from triangles: landmarks, cars, people, props ----------
const SOLID_VS = GLSL_COMMON + `
attribute vec3 color; attribute vec4 aM; varying vec3 vW,vN,vCol; varying vec4 vM; varying vec2 vUV2;
#ifdef INST
attribute vec4 aI; varying vec4 vI;
#endif
#ifdef PEOPLE
varying vec3 vR; flat varying vec4 vG; // resting position; top, bottom, bare below, pattern
#endif
#ifdef SWAY
uniform float uWalk;
#endif
void main(){
  vec3 p=position,n=normal; vCol=color; vM=aM; vUV2=uv; mat4 m=modelMatrix;
#ifdef INST
  m=modelMatrix*instanceMatrix; vI=aI;
  #ifdef PEOPLE
    // aM.z is a joint weight, aM.w a limb. Joints turn by weighted angles, so cloth bends instead of tearing.
    float k0=fract(aI.w*13.71),k1=fract(aI.w*29.3),k2=fract(aI.w*53.9),L=floor(aM.w+.5),W=aM.z,mv=min(aI.z,1.),ph=aI.w*40.+uTime*aI.z*7.,phone=step(mv,.01)*step(.62,k1)*step(aI.y,.5);
    #define H(K) fract(aI.w*K)
    float kid=step(H(43.1),.07),fem=step(.5,H(71.3)),old=(1.-kid)*step(.89,fract(aI.x*17.3)),man=(1.-fem)*(1.-kid),fat=(H(61.7)*2.-1.),hat=step(H(97.1),.15),lng=(1.-hat)*step(k0,mix(.05,.62,fem)),bald=man*step(H(31.7),mix(.08,.6,old)),beard=man*step(H(83.9),.2);
    fat=mix(mix(fat,fat*abs(fat),.35),fat*.4,kid);
    vR=p; float th=H(67.1),bh=H(53.3),top=0.; ${WEAR.adult.map((v, i) => i < 7 ? `if(th>=mix(${v.toFixed(3)},${WEAR.kid[i].toFixed(3)},kid))top=${i + 1}.;` : '').join(' ')}
    #define TOP(A) step(abs(top-A),.1)
    // bottoms: 0 trousers, 1 slim, 2 wide, 3 shorts, 4 knee skirt, 5 long skirt
    float bot=bh<.34?1.:bh>.86?2.:0.; if(kid>.5)bot=fem>.5?(bh<.45?4.:bh<.7?3.:0.):(bh<.55?3.:0.); else if(fem>.5){ if(bh<.24&&top!=1.)bot=4.; else if(bh<.40)bot=5.; else if(bh<.58)bot=2.; } else if(top==3.&&bh<.6)bot=3.; if(top==6.&&bot==2.)bot=0.;
    float skirt=step(3.5,bot),bare=bot==3.?mix(.52,.60,kid):skirt>.5?.88:-1.; vG=vec4(top,bot,bare,H(87.7));
    if((L>3.5&&L<7.5)||L>8.5&&L<12.5||L>13.5){ float on=L>14.5?(L<15.5?TOP(0.)+TOP(1.)+TOP(5.):L<16.5?TOP(2.):L<17.5?skirt:L<18.5?TOP(6.):L<19.5?(TOP(0.)+TOP(1.)+TOP(4.)+TOP(5.))*step(H(73.7),.22):L<20.5?TOP(1.)*step(H(79.1),.4):L<21.5?TOP(7.):TOP(6.)*man):L<4.5?lng:L<5.5?TOP(1.):L<6.5?step(k2,mix(.2,.6,kid)):L<7.5?step(.72,k2)*(1.-phone)*(1.-kid):L<9.5?phone:L<10.5?fem*(1.-lng)*(1.-hat)*step(H(29.9),.6):L<11.5?step(H(37.3),mix(.24,.6,old)):L<12.5?hat:hat*step(.4,H(19.7)); if(on<.5){ p=vec3(0.,1.,0.); W=0.; } }
    { // fit: collars tuck away, sleeves and hems shorten, padding fills out
      float kd=vM.y,arm=(L>2.5&&L<3.5||L>7.5&&L<8.5)?W:0.,sg=sign(p.x);
      if(kd==9.&&L<8.5&&L!=5.&&top!=0.&&top!=1.&&top!=5.){ float c_=smoothstep(1.392,1.418,p.y); p.xz=mix(p.xz,vec2(0.,-.012)+(p.xz-vec2(0.,-.012))*.42,c_); }
      if(kd==9.&&top==3.&&arm>.5){ float u=clamp((1.346-p.y)/.251,0.,1.),v=clamp((1.095-p.y)/.223,0.,1.); vec2 a_=vec2(sg*(.176+.076*u+.012*v),-.010-.004*u+.044*v); p.xz=mix(p.xz,a_+(p.xz-a_)*.70,smoothstep(1.172,1.158,p.y)); }
      if(kd==10.&&L<2.5){ vec2 a_=vec2(sg*mix(.094,.082,clamp((p.y-.08)/.6,0.,1.)),.0); float w_=bot==1.?.90:bot==2.?1.24:1.; float lo=smoothstep(.80,.62,p.y); w_=mix(1.,w_,lo); if(bare>0.)w_=mix(1.12,.70,smoothstep(bare+.008,bare-.008,p.y))*(skirt>.5&&p.y>.6?.90:1.); if(p.y<.86)p.xz=a_+(p.xz-a_)*w_; }
      if(top==5.&&(kd==9.&&L<8.5||L==6.&&kd<.5||L==15.)){ float q=pow(abs(sin(p.y*41.9)),.55)*smoothstep(1.42,1.36,p.y); p+=n*(L==6.?.016:L==15.?.0185:.004+.014*q); }
      if(L==17.){ float t=(.955-p.y)/.455; p.y=.955-t*(bot==5.?.72:kid>.5?.36:.455); p.xz*=mix(.84,1.,smoothstep(.835,.755,p.y)); p.xz*=1.+t*(bot==5.?.04:.02); }
      if(kd<.5&&(L==1.||L==2.)&&p.y<.18&&vCol.r<.1){ float q=H(33.7); vCol=q<.40?vCol:q<.62?vec3(.55,.54,.52):q<.76?vec3(.16,.075,.035):q<.86?vec3(.40,.04,.035):q<.93?vec3(.05,.10,.26):vec3(.12,.13,.13); if(top==6.)vCol=vec3(.024,.020,.018); }
    }
    { // build: everything here is a smooth function of position, so clothes, straps and arms move with the body
      float ax=abs(p.x),adult=1.-kid,torso=1.-(L>2.5&&L<3.5||L>6.5&&L<9.5?W:0.),low=smoothstep(.08,.5,p.y)*smoothstep(1.47,1.38,p.y);
      float sx=1.+low*(fat*(.125+.12*exp(-pow((p.y-1.)/.17,2.)))+smoothstep(1.10,1.32,p.y)*mix(-.055,.075+.11*(H(47.9)-.5),man)*mix(1.,.4,kid)-fem*adult*.085*exp(-pow((p.y-1.08)/.10,2.))+fem*adult*.05*exp(-pow((p.y-.86)/.13,2.)));
      float belly=max(fat,0.)*adult*.150+old*.015,by=(p.y-.985)/.17,bu=fem*adult*.020,cy=(p.y-1.225)/.06,fr=smoothstep(.02,.11,p.z)*torso*step(p.y,1.45);
      float bz=belly*exp(-by*by),cz=bu*exp(-cy*cy)*smoothstep(.17,.09,ax); p.x*=sx; n.x/=sx; p.z*=1.+low*fat*.19; p.z+=fr*(bz+cz); n.y+=n.z*fr*(bz*2.*by/.17+cz*2.*cy/.06)*.8; n=normalize(n);
      p.x*=1.+smoothstep(1.38,1.42,p.y)*smoothstep(1.52,1.47,p.y)*(fat*.10+mix(-.07,.07,man)); 
      if(p.y>1.44&&(L<.5||L==4.||L>9.5&&L<14.5)||L==4.){ // head and face
        float f1=H(101.3)*2.-1.,f2=H(113.9)*2.-1.,f3=H(127.1)*2.-1.,f4=H(139.7)*2.-1.,f5=H(149.3)*2.-1.,f6=H(163.3)*2.-1.,f7=H(89.3)*2.-1.; ax=abs(p.x); float sg=sign(p.x),hy=p.y,k=vM.y,face=smoothstep(.02,.07,p.z);
        float up=smoothstep(1.44,1.50,hy),jaw=smoothstep(1.595,1.52,hy)*up;
        if(L>12.5&&L<13.5){ vec3 c=vec3(0.,1.64,-.012); p=c+(p-c)*(1.+.045*f7*smoothstep(1.62,1.70,hy)-.07*hat*smoothstep(1.655,1.685,hy)-bald*.25*smoothstep(1.625,1.655,hy+max(p.z,0.)*.5)); }
        if(L==4.&&hy<1.55)p.y=1.55-(1.55-hy)*mix(.34,1.08,H(41.3));
        if(k>12.5||(k>11.5&&L<.5)||k<.5){ // features, on skin, eyes, brows and glasses
          float e=length(vec2(ax-.031,hy-1.6)),eye=smoothstep(.034,.014,e)*face; p.y+=(hy-1.6)*eye*(f6*.24-old*.18+kid*.22); p.x+=sg*eye*((ax-.031)*(.10*f2+kid*.12)); p.y+=eye*(ax-.031)*(f7*.22-old*.12);
          p.x+=sg*f5*.0032*smoothstep(.040,.010,abs(hy-1.608))*face*smoothstep(.004,.02,ax);
          float nb=smoothstep(.030,.004,ax)*smoothstep(.082,.096,p.z)*smoothstep(1.545,1.565,hy)*smoothstep(1.622,1.59,hy); p.z+=nb*(f2*.0085+man*.003-kid*.007); p.y+=nb*(f3*.0055+kid*.004-old*.003); p.x*=1.+nb*(f4*.34+man*.10-fem*.08);
          float mo=smoothstep(.022,.006,abs(hy-1.534))*smoothstep(.055,.03,ax)*face; p.x*=1.+mo*(f3*.16-kid*.10); p.y+=mo*((hy-1.534)*(f5*.45+fem*.25-man*.15-old*.25)+f1*.003+ax*ax*f6*2.2);
          p.z+=smoothstep(1.522,1.502,hy)*up*face*(f4*.007+man*.004-kid*.004); p.z+=man*.0035*smoothstep(.012,.0,abs(hy-1.626))*face; p.y-=man*.002*smoothstep(.010,.0,abs(hy-1.6245))*face*step(11.5,k)*step(k,12.5);
          float ch=smoothstep(.040,.010,length(vec2(ax-.045,hy-1.556)))*face; p.x+=sg*ch*(.0055*f6+.008*max(fat,0.)+.006*kid-old*.004); p.z+=ch*(.003*fat+.004*kid-old*.004); p.z+=smoothstep(.028,.006,abs(hy-1.488))*face*max(fat,0.)*.016;
        }
        float wide=jaw*(f1*.085+mix(-.055,.055,man)+fat*.07-old*.02)+up*f4*.022; p.x*=1.+wide*(k>11.5&&k<12.5?.5:1.); p.y-=jaw*(f7*.0085+man*.004-kid*.010);
        if(k>12.5){ // painted and slightly raised: beard, stubble, age lines
          float bd=max(smoothstep(1.552,1.538,hy)*smoothstep(.0,.03,p.z+.012)*smoothstep(1.468,1.482,hy),smoothstep(.052,.062,ax)*smoothstep(1.634,1.618,hy)*smoothstep(-.004,.012,p.z)*smoothstep(1.468,1.482,hy)); bd=max(bd,smoothstep(.034,.026,ax)*smoothstep(1.561,1.555,hy)*smoothstep(1.541,1.546,hy)*face); float lp=smoothstep(.027,.020,ax)*smoothstep(.0125,.0085,abs(hy-1.534))*face; bd*=1.-lp;
          if(beard>.5){ vM.y=mix(13.,12.,clamp(bd*1.05,0.,1.)); p+=n*bd*.0055; } else vCol*=1.-man*bd*.30*step(H(23.9),.55); vCol=mix(vCol,vec3(.48,.40,.37),lp*(1.-fem)*.75);
          vCol*=1.-old*.22*max(smoothstep(.007,.002,abs(ax-.026-(1.565-hy)*.45))*smoothstep(1.53,1.54,hy)*smoothstep(1.572,1.56,hy),smoothstep(.0045,.0015,abs(fract(hy*62.)-.5)/62.)*smoothstep(1.636,1.642,hy)*.7)*face;
        }
      }
    }
    if(L>6.5&&L<7.5||L>8.5&&L<9.5)L=3.; if(L==5.||L==17.){ float t=clamp((.95-p.y)/.45,0.,1.6); p.z*=1.+mv*abs(sin(ph))*t*(L==5.?.55:.34); p.x*=1.+.03*t*sin(ph*2.)*mv; } if(L>9.5)L=0.; float stride=bot==5.?.55:bot==4.?.72:1.;
    #define TURN(A,Y,Z) { float c_=cos(A),s_=sin(A); vec2 q_=p.yz-vec2(Y,Z); p.yz=vec2(Y,Z)+vec2(q_.x*c_-q_.y*s_,q_.x*s_+q_.y*c_); n.yz=vec2(n.y*c_-n.z*s_,n.y*s_+n.z*c_); }
    if(L>.5&&L<2.5){ float s=L<1.5?1.:-1.; float b=max(0.,-cos(ph)*s)*.95*stride*mv*smoothstep(.56,.40,p.y)*W; TURN(b,.47,.0) float an=sin(ph)*s*.52*stride*mv*W; TURN(an,.88,0.) }
    else if(L>2.5&&(L<3.5||L>7.5)){ float s=L<3.5?-1.:1.; float up=L<3.5&&aI.y>.5?1.:0.; float el=smoothstep(1.17,1.02,p.y)*W; float hold=L<3.5?phone:0.; TURN(-el*mix(mix(.16+.12*k2,.42,mv),1.75,hold),1.095,-.014) float an=sin(ph)*s*.42*mv*W-hold*.30*W; if(up<.5)TURN(an,1.345,-.01) else { float A=(2.45+.22*sin(uTime*7.+aI.w*9.))*W,c_=cos(A),s_=sin(A); vec2 q_=p.xy-vec2(.178,1.345); p.xy=vec2(.178,1.345)+vec2(q_.x*c_-q_.y*s_,q_.x*s_+q_.y*c_); n.xy=vec2(n.x*c_-n.y*s_,n.x*s_+n.y*c_); } }
    else { float hd=smoothstep(1.43,1.53,p.y)*((k2-.5)*.9*(1.-mv)+.10*sin(uTime*.45+aI.w*50.)),c_=cos(hd),s_=sin(hd); p.xz=vec2(p.x*c_+p.z*s_,-p.x*s_+p.z*c_); n.xz=vec2(n.x*c_+n.z*s_,-n.x*s_+n.z*c_); if(phone>.5&&p.y>1.40){ float A=.30*smoothstep(1.42,1.54,p.y); TURN(A,1.47,-.01) } }
    p.y+=abs(cos(ph))*.03*mv; { float s=mix(mix(.955,1.055,H(7.77))*mix(.945,1.01,man),mix(.68,.84,H(7.77)),kid),hh=smoothstep(1.43,1.50,p.y); p.z+=old*.075*pow(smoothstep(.95,1.55,p.y),2.); // older people stoop
      p.y=(p.y-smoothstep(.0,.88,p.y)*.88*.045*(H(59.3)*2.-1.)); vec2 hc=vec2(1.47-.0,-.01); if(L<.5||L==4.){ float hs=mix(1.,1.16,kid)*mix(1.02,.975,fem*(1.-kid)); p.y=mix(p.y,hc.x+(p.y-hc.x)*hs,hh); p.x*=mix(1.,hs,hh); p.z=mix(p.z,hc.y+(p.z-hc.y)*hs,hh); } p*=s; p.xz*=mix(1.,1.06,kid); }
  #endif
#endif
  vec4 w=m*vec4(p,1.); vW=w.xyz; vN=normalize(mat3(m)*n); gl_Position=projectionMatrix*viewMatrix*w;
}`;
// Who someone is, worked out from their two seeds. JS and GLSL share these numbers: traits() below picks seeds for named customers.
const TRAIT = { fem: 71.3, kid: 43.1, fat: 61.7, bald: 31.7, beard: 83.9, hat: 97.1, glasses: 37.3, grey: 17.3, long: 13.71, top: 67.1, tint: 37.7 };
function traits(x, w) { const f = k => (w * TRAIT[k]) % 1, kid = f('kid') < .07, top = TOPS[WEAR[kid ? 'kid' : 'adult'].findIndex(v => f('top') < v)], tint = Math.floor((x * TRAIT.tint) % 1 * 6), fem = f('fem') > .5, grey = !kid && (x * TRAIT.grey) % 1 > .89, man = !fem && !kid, hat = f('hat') < .15; return { top, tint, kid, fem, grey, hat, fat: f('fat') * 2 - 1, bald: man && f('bald') < (grey ? .6 : .08), beard: man && f('beard') < .2, glasses: f('glasses') < (grey ? .6 : .24), long: !hat && f('long') < (fem ? .62 : .05) }; }
function castPerson(want, rnd) { for (let i = 0; i < 200000; i++) { const x = rnd(), w = rnd(), t = traits(x, w); if (Object.entries(want).every(([k, v]) => k === 'fat' ? t.fat > v[0] && t.fat < v[1] : t[k] === v)) return [x, w]; } return [rnd(), rnd()]; }
const SOLID_FS = GLSL_FRAG + `
varying vec3 vN,vCol; varying vec4 vM; varying vec2 vUV2; uniform vec2 uSig;
#ifdef INST
varying vec4 vI;
#endif
#ifdef PEOPLE
varying vec3 vR; flat varying vec4 vG;
const vec3 CLOTH[48]=vec3[48](${CLOTH.flat().map(c => `vec3(${c.map(v => v.toFixed(3))})`).join(',')});
float band(float x,float w,float f){ return smoothstep(-f,f,w-abs(x)); }
#endif
void main(){ // aM: emissive, material kind, param, limb id
  vec3 V=normalize(vW-cameraPosition),N=normalize(vN); if(!gl_FrontFacing)N=-N; vec3 alb=vCol; float k=floor(vM.y+.5); float gl=0.,ro=.4,sss=0.; vec3 em=vec3(0.);
#ifdef INST
  #ifdef TINT
    if(k>8.5&&k<9.5){ alb=vI.x<0.?alb:h33(vec3(floor(vI.x*991.),2.,5.)); alb=mix(vec3(dot(alb,vec3(.33))),alb,.45)*.5; float r=fract(vI.x*7.3); alb=r<.3?vec3(.62,.63,.62):r<.5?vec3(.03,.032,.036):r<.62?vec3(.03,.05,.13):r<.72?vec3(.3,.02,.02):r<.84?vec3(.28,.29,.3):alb; gl=.9; ro=.08; }
    #ifdef PEOPLE
    if(k>8.5){
      float r=fract(vI.x*37.7),r2=fract(vI.x*91.3),r3=fract(vI.x*61.3),r4=fract(vI.x*17.3),tp=vG.x,pt=vG.w,y=vR.y,kid=step(fract(vI.w*43.1),.07),ax=abs(vR.x),fw=max(fwidth(y),fwidth(vR.x))*.8+1e-5,far=smoothstep(.006,.02,fw); bool arm=vM.z>.5&&ax>.17; vec3 mul=vCol*2.; if(kid>.5)r4*=.6;
      bool sock=false,tights=false,boot=false; if(k==9.&&arm&&y<(tp==3.?1.165:.85))k=13.; if(k==10.&&vM.w<2.5&&y<vG.z){ float q=fract(vI.w*21.7); boot=vG.y>3.5&&q>.62&&y<.37; tights=vG.y>3.5&&q<.62&&kid<.5; sock=!boot&&!tights&&y<mix(.17,.34,kid); k=boot||tights||sock?15.:13.; }
      if(k==9.){ int ci=int(tp)*6+int(min(r*6.,5.)); alb=CLOTH[ci]; vec3 b2=CLOTH[int(tp)*6+int(mod(floor(r*6.)+1.+floor(r2*4.),6.))],wt=vec3(.55,.54,.50); if(dot(b2-alb,b2-alb)<.012)b2=alb.g>.2?vec3(.03,.032,.04):wt; float fr=step(.02,vR.z);
        if(tp==0.){ if(pt<.30)alb=mix(alb,b2,smoothstep(-fw,fw,y-1.235+ax*.10)); else if(pt<.42&&!arm)alb=mix(alb,wt,band(y-1.17,.012,fw)); else if(pt<.52&&arm)alb=b2; }
        else if(tp==1.){ if(pt<.28){ vec2 g=abs(fract(vec2(vR.x+vR.z*.6,y)/.075)-.5); float q=band(g.x-.0,.10,fw/.075)+band(g.y,.10,fw/.075); alb*=1.-.30*q*(1.-far); } }
        else if(tp==2.){ if(pt<.38){ float q=band(vR.x,.075,fw)*band(y-1.205,.034,fw)*fr; q*=step(.22,abs(fract(vR.x*38.+floor(y*46.)*.37)-.5)*2.)*step(.25,fract(y*46.)); alb=mix(alb,alb.g>.2?vec3(.05,.05,.07):wt,q*(1.-far*.5)); } else if(pt<.58&&arm)alb=b2; }
        else if(tp==3.){ if(pt<.38){ alb=mix(alb,b2,band(abs(fract(y*17.)-.5),.17,fw*17.)*(1.-far)+.34*far); } else if(pt<.78){ float d=length(vec2(vR.x,y-1.215)); float q=pt<.56?band(d,.062,fw)*(1.-band(d-.040,.008,fw)):band(vR.x,.058,fw)*band(y-1.21,.046,fw)*(1.-band(y-1.205-vR.x*.8,.010,fw)); alb=mix(alb,b2,q*fr); } }
        else if(tp==4.){ if(pt<.32)alb=mix(alb,b2,band(abs(fract(y*8.5)-.5),.24,fw*8.5)); else if(pt<.55){ float u=(arm?vR.z:vR.x)*26.,q=band(y-1.225+(abs(fract(u)-.5)-.25)*.045,.011,fw)+band(y-1.272,.005,fw)+band(y-1.178,.005,fw)+band(y-1.25,.006,fw)*band(abs(fract(u+.5)-.5),.16,fw*26.); alb=mix(alb,wt,clamp(q,0.,1.)*(1.-far*.6)); } float ks=1.-smoothstep(.002,.005,fw); alb*=1.-ks*.26*smoothstep(.1,.5,abs(fract((arm?vR.z:vR.x)*95.)-.5)); if(y<.835||y>1.385)alb*=.86; }
        else if(tp==5.){ if(pt<.24&&arm)alb=b2; float q=abs(fract(y*13.337)-.5)*2.; alb*=mix(1.-.42*smoothstep(.72,1.,q),.92,far); gl=.35; ro=.35; }
        else if(tp==7.){ if(pt<.66){ vec2 u=vec2(arm?vR.z:vR.x,y)/.058; vec2 g=abs(fract(u)-.5),h=abs(fract(u+.27)-.5); float f=fw/.058; vec3 dkc=alb*.16; alb=mix(alb,dkc,.5*(band(g.x,.17,f)+band(g.y,.17,f))*(1.-far)+.3*far); alb=mix(alb,wt,.5*max(band(h.x,.028,f),band(h.y,.028,f))*(1.-far)); } else if(pt<.82)alb=mix(alb,wt,.6*band(abs(fract(vR.x*42.)-.5),.10,fw*42.)*(1.-far)); }
      }
      else if(k==10.){ alb=r2<.24?vec3(.02,.021,.026):r2<.46?vec3(.035,.055,.115):r2<.58?vec3(.10,.15,.24):r2<.70?vec3(.24,.185,.115):r2<.80?vec3(.10,.10,.105):r2<.90?vec3(.075,.085,.05):vec3(.42,.39,.33); if(tp==6.)alb=CLOTH[36+int(min(r*6.,5.))]; else if(vG.y>3.5){ alb=r2<.2?vec3(.02,.02,.024):r2<.36?vec3(.16,.03,.035):r2<.52?vec3(.40,.34,.25):r2<.66?vec3(.03,.045,.10):r2<.8?vec3(.09,.12,.07):vec3(.30,.16,.07); if(r3<.3){ vec2 g=abs(fract(vec2(atan(vR.x,vR.z)*3.2,y*13.))-.5); alb=mix(alb,vec3(.5,.47,.4),.4*(band(g.x,.05,fw*13.)+band(g.y,.05,fw*13.))*(1.-far)); } } else if(r2>.24&&r2<.58)alb*=1.+.5*smoothstep(.09,.0,length(vec2(ax-.088,(y-.55)*.35)))*step(0.,vR.z); }
      else if(k==11.){ alb=kid>.5?(r3<.35?vec3(.34,.025,.03):r3<.6?vec3(.02,.02,.024):r3<.8?vec3(.17,.075,.035):vec3(.16,.30,.42)):r3<.4?vec3(.03,.03,.035):r3<.6?vec3(.30,.22,.12):r3<.8?vec3(.06,.12,.16):vec3(.45,.10,.05); if(kid>.5)gl=.4; }
      else if(k==12.){ alb=r4<.60?vec3(.012,.010,.009):r4<.82?vec3(.05,.026,.013):r4<.89?vec3(.12,.065,.03):vec3(.20,.195,.19); gl=.16; }
      else if(k==13.){ alb=mix(vec3(.62,.42,.30),vec3(.34,.20,.13),fract(vI.x*53.1)*fract(vI.x*11.9)); sss=1.; }
      else if(k==14.){ alb=r3<.2?vec3(.38,.03,.035):r3<.4?vec3(.05,.10,.26):r3<.55?vec3(.50,.45,.36):r3<.7?vec3(.45,.27,.05):r3<.85?vec3(.05,.15,.10):vec3(.17,.17,.18); if(tp==6.)alb=mix(alb,alb*.45,step(.5,fract((vR.x+vR.y)*46.))*(1.-far)); else { alb=mix(alb,alb.g>.2?vec3(.25,.05,.04):vec3(.5,.47,.4),r2<.4?band(abs(fract(y*22.)-.5),.10,fw*22.)*(1.-far):0.); alb*=.86+.14*sin(y*210.+sin(atan(vR.x,vR.z)*3.)*2.)*(1.-far); } }
      else { alb=boot?(r3<.5?vec3(.022,.019,.018):vec3(.12,.055,.028)):tights?vec3(.022,.021,.024):vec3(.50,.49,.47); if(boot)gl=.35; }
      alb*=mul; if(k<11.5||k==14.){ float wv=1.-smoothstep(.0015,.006,fw); alb*=1.+wv*.20*(h21(floor(vec2(vR.x+vR.z,y)*420.))-.5); alb+=.05*alb*pow(1.-abs(dot(V,N)),3.)*6.; }
    }
    #endif
  #endif
#endif
  if(k==1.){ vec2 u=vUV2/vec2(.27,.3); float f=max(fwidth(u.x),fwidth(u.y)); float g=1.-smoothstep(.25,.8,f); float wv=sin(u.x*6.2831)*.5+.5; float st=fract(u.y); alb*=mix(.82,(.55+.5*wv)*(.62+.38*smoothstep(0.,.35,st)),g); alb*=.85+.35*fbm(vW.xz*.7); gl=.5; ro=.35; }
  else if(k==2.){ gl=2.6; ro=.03; alb*=.35; } // glass
  else if(k==3.){ gl=.5; ro=.25; } // painted metal
  else if(k==4.){ vec2 u=fract(vUV2); vec2 w4=fwidth(vUV2); float a4=clamp((.38-abs(u.x-.5))/max(w4.x,1e-4)+.5,0.,1.)*clamp((.34-abs(u.y-.52))/max(w4.y,1e-4)+.5,0.,1.); a4=mix(a4,.5,smoothstep(.5,1.1,max(w4.x,w4.y))); em=vCol*(vM.x>0.?vM.x:1.)*uLamp*a4; alb=vec3(.1); } // window strip
  if(k==6.){ float p=vM.z*6.2831; float w=.5+.5*sin(p*3.-uTime*1.3); vec3 a=mix(vec3(.1,.55,1.),vec3(.95,.25,.6),.5+.5*sin(uTime*.23+p)); em=mix(a,vec3(.8,.95,1.),w*w*.5)*vM.x*uLamp*(.45+.9*w); alb=vec3(.05); }
#ifdef INST
  else if(k==7.){ float st=vI.x<.5?uSig.x:uSig.y; em=vCol*(abs(st-vM.z)<.5?3.4:.03); alb=vec3(.02); }
#endif
  else if(k==8.){ float c=abs(dot(N,normalize(vec3(V.x,0.,V.z)))); float rib=mix(1.,.62+.38*smoothstep(.0,.25,abs(fract(vW.y*17.)-.5)),1.-smoothstep(.15,.5,fwidth(vW.y)*17.)); em=(vec3(.62,.035,.008)+vec3(.75,.24,.03)*c*c*c)*rib*mix(.35,1.,uLamp)*vM.x; alb=vec3(.3,.02,.01); }
  else if(vM.x>0.&&k!=4.)em+=vCol*vM.x*(k==5.?1.:uLamp);
  vec3 c=alb*irradiance(vW,N)*step(vM.x,4.)+em; if(sss>0.)c+=alb*vec3(.17,.07,.045)*irradiance(vW,normalize(N+vec3(0.,.8,0.))); if(gl>0.){ vec3 R=reflect(V,N); float f=.04+.96*pow(1.-max(dot(-V,N),0.),5.); c+=envmap(vW,R,ro)*f*gl; }
  gl_FragColor=vec4(fogged(c,vW),1.);
}`;
