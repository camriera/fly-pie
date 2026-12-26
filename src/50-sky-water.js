// ---------- time of day: sunset -> blue hour -> night over one shift ----------
const DAY = [
  { t: 0, zen: [.10, .20, .42], mid: [.36, .44, .60], hor: [.78, .60, .50], warm: [1.65, .66, .20], amb: [.42, .47, .60], gnd: [.17, .145, .125], sun: [1.7, .78, .31], glow: [0, 0, 0], el: 4.6, lamp: .34, lit: .55, exp: 1.0 },
  { t: .3, zen: [.045, .10, .27], mid: [.15, .22, .40], hor: [.40, .335, .38], warm: [1.02, .37, .13], amb: [.20, .235, .36], gnd: [.085, .072, .072], sun: [.7, .22, .07], glow: [.015, .008, .006], el: 1.2, lamp: .72, lit: .9, exp: 1.18 },
  { t: .62, zen: [.013, .032, .105], mid: [.040, .080, .185], hor: [.115, .128, .215], warm: [.30, .125, .085], amb: [.085, .115, .20], gnd: [.042, .040, .046], sun: [.03, .01, .006], glow: [.035, .02, .018], el: -2.5, lamp: 1, lit: 1.02, exp: 1.42 },
  { t: 1, zen: [.005, .010, .034], mid: [.011, .024, .060], hor: [.034, .045, .078], warm: [.050, .042, .052], amb: [.040, .054, .100], gnd: [.021, .020, .025], sun: [0, 0, 0], glow: [.055, .032, .026], el: -6, lamp: 1.05, lit: .98, exp: 1.6 }];
const DayState = { exposure: 1, t: 0 };
function setDay(t) {
  let i = 0; while (i < DAY.length - 2 && t > DAY[i + 1].t) i++; const a = DAY[i], b = DAY[i + 1], k = clamp((t - a.t) / (b.t - a.t), 0, 1), f = n => a[n].map((v, j) => lerp(v, b[n][j], k)), g = n => lerp(a[n], b[n], k);
  G.uZen.value.setRGB(...f('zen')); G.uMid.value.setRGB(...f('mid')); G.uHor.value.setRGB(...f('hor')); G.uWarm.value.setRGB(...f('warm')); G.uAmb.value.setRGB(...f('amb')); G.uGnd.value.setRGB(...f('gnd')); G.uSunCol.value.setRGB(...f('sun')); G.uGlow.value.setRGB(...f('glow'));
  const el = g('el') * Math.PI / 180; G.uSunDir.value.set(SUN_AZ[0] * Math.cos(el), Math.sin(el), SUN_AZ[1] * Math.cos(el)); G.uLamp.value = g('lamp'); G.uLit.value = g('lit'); G.uSunRise.value = smooth(.04, .34, t) * 90; DayState.exposure = g('exp'); DayState.t = t;
}

function buildSky(scene, renderer) {
  const W = 2048, H = 512, rt = new THREE.WebGLRenderTarget(W, H, { depthBuffer: false, type: THREE.HalfFloatType, wrapS: THREE.RepeatWrapping });
  const tri = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, uniforms: { s: { value: new THREE.Vector2(...SUN_AZ) } }, vertexShader: `varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }`, fragmentShader: GLSL_COMMON + `varying vec2 v; uniform vec2 s;
  float f6(vec2 p){float a=.5,r=0.;for(int i=0;i<7;i++){r+=a*vn(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return r;}
  float alto(vec2 p){ vec2 w=vec2(f6(p*.5+3.),f6(p*.5+11.))*1.5; float b=f6(p*.55+w); float c=f6(p*vec2(2.1,1.5)+w*1.6); return smoothstep(.44,.86,b*.72+c*.42); }
  float cirr(vec2 p){ p=mat2(.8,.6,-.6,.8)*p; vec2 w=vec2(f6(p*.4),f6(p*.4+5.)); return smoothstep(.5,.95,f6(vec2(p.x*.35,p.y*2.3)+w*1.8))*smoothstep(.35,.7,f6(p*.3+8.)); }
  void main(){ float a=v.x*6.2831853,h=v.y*v.y; vec2 d=vec2(cos(a),sin(a)); float y=h+.045; vec2 p=d*sqrt(max(1.-h*h,0.))/y; vec2 q=p*.62; float D=alto(q); vec2 S=s*.10; float l=0.; for(int i=1;i<4;i++)l+=alto(q+S*float(i)); l=exp(-l*.75); float C=cirr(p*.34); gl_FragColor=vec4(D,l,C,1.)*vec4(smoothstep(.0,.05,h),1.,smoothstep(.0,.08,h),1.); }` }));
  const c = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), s = new THREE.Scene(); tri.frustumCulled = false; s.add(tri); renderer.setRenderTarget(rt); renderer.render(s, c); renderer.setRenderTarget(null); G.uCloud.value = rt.texture;
  const m = new THREE.Mesh(new THREE.SphereGeometry(5000, 48, 24), mat(GLSL_COMMON + `varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.); gl_Position=vec4(p.xy,p.w*.999999,p.w); }`, GLSL_COMMON + `varying vec3 vD; uniform sampler2D uCloud;
  float ridge(float a,float s){ return vn(vec2(a*9.+s,s))*.6+vn(vec2(a*23.+s,s*2.))*.28+vn(vec2(a*61.+s,s*3.))*.12; }
  void main(){ vec3 d=normalize(vD); vec3 c=sky(d); float h=max(d.y,0.); float a=atan(d.z,d.x); float az=dot(normalize(d.xz),normalize(uSunDir.xz)); float dusk=clamp(1.-uLamp,0.,1.);
    // stars and a thin moon
    vec3 g=floor(d*210.); vec3 r=h33(g+7.); vec3 o=(g+.5+(r-.5)*.6)/210.; float st=step(.9955,r.x)*smoothstep(.0021,.0004,length(d-normalize(o)))*smoothstep(.05,.4,h); c+=st*(.12+.7*r.y*r.y)*smoothstep(.16,.02,uZen.b)*.6*(.75+.25*sin(uTime*3.+r.z*40.));
    vec3 md=normalize(vec3(.52,.62,.42)),mx=normalize(cross(md,vec3(0,1,0))),my=cross(mx,md); vec2 mp=vec2(dot(d,mx),dot(d,my))/.0125; float mr=length(mp); if(dot(d,md)>0.&&mr<9.){ float disc=smoothstep(1.03,.97,mr); float lim=smoothstep(-.12,.5,dot(vec3(mp,sqrt(max(0.,1.-mr*mr))),normalize(vec3(.8,-.2,.35)))); c+=disc*lim*vec3(1.,.95,.86)*(1.1-.35*vn(mp*3.))*1.3+exp(-mr*1.1)*vec3(.03,.035,.05); }
    // clouds, lit from underneath by whatever light the sky has left
    float v=sqrt(h); vec4 k=texture2D(uCloud,vec2(fract(a/6.2831853+uTime*.00008),v)); float toward=pow(az*.5+.5,2.); vec3 lit=mix(uMid*1.1+uHor*.25,uWarm*.95+uSunCol*.16,toward*.85*smoothstep(.75,.0,h)+.10)+uGlow; vec3 shd=mix(uZen,uMid,.55)*.78+uWarm*.05*toward+uGlow*.5; vec3 cc=mix(shd,lit,smoothstep(.1,.85,k.g)); c=mix(c,cc,k.r*.86); c=mix(c,mix(uMid,uWarm,toward*.7)*1.12+uGlow,k.b*.42*(1.-k.r));
    // far hills, then Fuji on the sunset side
    float am=a; float f0=atan(-.94,1.)*0.; float fa=atan(${SUN_AZ[1].toFixed(4)},${SUN_AZ[0].toFixed(4)}); float dx=a-fa; if(dx>3.14159)dx-=6.2831853; if(dx<-3.14159)dx+=6.2831853; dx+=.20; float ax=abs(dx); float fj=.098*(exp(-ax*8.6)*1.22-.10)-.002; fj=min(fj,.0935+.0016*sin(dx*210.)+.002*vn(vec2(dx*170.,1.))); fj+=.0012*vn(vec2(dx*260.,3.)); float aa=fwidth(d.y)*.8+1e-5; float fm=smoothstep(fj+aa,fj-aa,d.y);
    vec3 far=mix(uMid*.62,uHor*.8+uWarm*.10*toward,.55); float gul=vn(vec2(dx*95./(.02+ .10-d.y)*.05,2.))*.5+vn(vec2(dx*330.,d.y*24.))*.5; float sl=.0605-.017*gul+.006*sin(dx*88.); float snow=smoothstep(sl-.0025,sl+.004,d.y); vec3 fc=far*.62; fc=mix(fc,mix(uMid*.95+uWarm*.18,uMid*.55,smoothstep(-.02,.03,dx+(gul-.5)*.03)),snow*.9); fc=mix(sky(vec3(d.x,.03,d.z)),fc,smoothstep(.0,.075,d.y)*.72+.12); c=mix(c,fc,fm);
    float hl=.012+.02*ridge(a,3.)*(.5+.5*az)+.006; float hm=smoothstep(hl+aa,hl-aa,d.y); vec3 hz=sky(normalize(vec3(d.x,.035,d.z))); c=mix(c,mix(far*.55,hz,.74),hm*.9); float h2=.004+.014*ridge(a,8.); c=mix(c,mix(far*.42,hz,.86),smoothstep(h2+aa,h2-aa,d.y)); c=mix(hz,c,smoothstep(-.004,.012,d.y));
    gl_FragColor=vec4(c,1.); }`, { p: { side: THREE.BackSide, depthWrite: false } }));
  m.frustumCulled = false; m.renderOrder = 1; scene.add(m); return m;
}

// ---------- water with a true mirrored view ----------
class Mirror { // renders the scene reflected in a horizontal plane
  constructor(y) { this.y = y; this.rt = new THREE.WebGLRenderTarget(512, 512, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }); this.cam = new THREE.PerspectiveCamera(); this.M = new THREE.Matrix4(); this.hide = []; }
  resize(w, h, q) { this.rt.setSize(Math.max(64, Math.round(w * q)), Math.max(64, Math.round(h * q))); }
  render(renderer, scene, cam) {
    const m = this.cam, y = this.y; m.projectionMatrix.copy(cam.projectionMatrix); // mirror the camera through the water plane
    const F = new THREE.Matrix4().set(1, 0, 0, 0, 0, -1, 0, 2 * y, 0, 0, 1, 0, 0, 0, 0, 1), S = new THREE.Matrix4().makeScale(1, -1, 1); m.matrixAutoUpdate = false; m.matrix.copy(F).multiply(cam.matrixWorld).multiply(S); m.matrixWorld.copy(m.matrix); m.matrixWorldInverse.copy(m.matrixWorld).invert(); m.matrixWorldAutoUpdate = false;
    this.M.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(m.projectionMatrix).multiply(m.matrixWorldInverse);
    const pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), -y + .02).applyMatrix4(m.matrixWorldInverse), c = new THREE.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), P = m.projectionMatrix, e = P.elements, q = new THREE.Vector4((Math.sign(c.x) + e[8]) / e[0], (Math.sign(c.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); c.multiplyScalar(2 / c.dot(q)); e[2] = c.x; e[6] = c.y; e[10] = c.z + 1; e[14] = c.w; m.projectionMatrixInverse.copy(P).invert();
    m.layers.set(0); m.layers.enable(LAYER_SOFT); for (const h of this.hide) h.visible = false; const sw = []; for (const d of scene.userData.detail) if (d.userData.pair) { sw.push(d, d.visible); d.visible = d.userData.near ? d.userData.c.center.distanceTo(cam.position) < 330 : false; } /* trees use their light version in mirrors */ const px = G.uPx.value; G.uPx.value = 1.2; const r0 = G.uRes.value.clone(); G.uRes.value.set(this.rt.width, this.rt.height); renderer.setRenderTarget(this.rt); renderer.clear(); renderer.render(scene, m); renderer.setRenderTarget(null); G.uRes.value.copy(r0); G.uPx.value = px; for (const h of this.hide) h.visible = true; for (let i = 0; i < sw.length; i += 2) sw[i].visible = sw[i + 1];
  }
}
class Water extends Mirror {
  constructor(C, scene) {
    super(-2.5);
    const P = [], quad = (a, b, c, d) => { for (const p of [a, c, b, a, d, c]) P.push(p[0], this.y, p[1]); }, w = C.water[0], u0 = w.u0 - .5, u1 = w.u1 + .5; for (let v = w.v0; v < w.v1; v += 12) quad(warp(u0, v), warp(u1, v), warp(u1, v + 12), warp(u0, v + 12)); const canal = new THREE.Box3(); for (let i = 0; i < P.length; i += 3) canal.expandByPoint(new THREE.Vector3(P[i], -3, P[i + 2]));
    for (let u = -1100; u < 1100; u += 20) quad(warp(u, 387), warp(u + 20, 387), [warp(u + 20, 387)[0], 470], [warp(u, 387)[0], 470]); const L = warp(-1100, 387), R = warp(1100, 387); quad([L[0], 470], [R[0], 470], [R[0], 1340], [L[0], 1340]); quad([-5000, 380], [L[0], 380], [L[0], 1340], [-5000, 1340]); quad([R[0], 380], [5000, 380], [5000, 1340], [R[0], 1340]);
    this.boxes = [canal, new THREE.Box3(new THREE.Vector3(-5000, -3, 380), new THREE.Vector3(5000, -2, 1340))];
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    this.mat = mat(`uniform mat4 uTM; varying vec4 vP; varying vec3 vW; void main(){ vW=position; vP=uTM*vec4(position,1.); gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`, GLSL_FRAG + `uniform sampler2D uR; uniform float uHas; varying vec4 vP;
    vec2 gradN(vec2 p){ vec2 i=floor(p),f=fract(p),u=f*f*(3.-2.*f),du=6.*f*(1.-f); float a=h21(i),b=h21(i+vec2(1,0)),c=h21(i+vec2(0,1)),d=h21(i+vec2(1,1)); return du*vec2(mix(b-a,d-c,u.y),mix(c-a,d-b,u.x)); }
    void main(){ vec3 V=vW-cameraPosition; float D=length(V); V/=D; vec2 p=vW.xz; float bay=smoothstep(395.,430.,p.y); vec2 g=vec2(0.); float var=0.; float amp=mix(.040,.050,bay),fr=mix(.62,.24,bay); float foot=max(length(dFdx(p)),length(dFdy(p))); mat2 R2=mat2(.8,.6,-.6,.8); vec2 q=p; vec2 wind=vec2(.35,.9);
      for(int i=0;i<6;i++){ float w=1.-smoothstep(.18,.6,foot*fr); vec2 gg=gradN(q*fr+wind*uTime*(.35+.12*float(i))*sqrt(fr)*1.1+float(i)*17.)*fr*amp*2.6; g+=gg*w*1.0; var+=(1.-w)*amp*amp*fr*fr*4.; q=R2*q; wind=R2*wind; fr*=1.93; amp*=.56; }
      float gust=.55+.9*smoothstep(.3,.7,vn(p*.012+uTime*.015)); g*=gust; vec3 N=normalize(vec3(-g.x,1.,-g.y)); float sl=sqrt(dot(g,g)*.35+var*2.2); float ndv=clamp(max(dot(-V,N),0.)*.55+max(-V.y,0.)*.45+sl*.34,.02,1.); float F=.03+.97*pow(1.-ndv,4.2); vec2 s=vP.xy/vP.w; vec2 off=vec2(N.x*.55,N.z*.55)*vec2(1.,1.4)/(1.+D*.012); 
      float rough=clamp(sqrt(var)*7.,0.,1.); vec3 rf=vec3(0.); float tw=0.; for(int i=-2;i<=2;i++){ float k=float(i); float w=exp(-k*k*.4); rf+=textureLod(uR,clamp(s+off+vec2(0.,k*.012*(rough+.15)+.008*rough),.002,.998),rough*2.4+1.5).rgb*w; tw+=w; } rf/=tw; if(uHas<.5)rf=envmap(vW,reflect(V,N),.2);
      vec3 deep=(vec3(.022,.052,.060)*(uAmb*2.6+uGnd)+texture2D(uL,clamp(mapUV(p),0.,1.)).rgb*uLamp*.012*step(max(abs(p.x),abs(p.y)),760.)); vec3 H=normalize(uSunDir-V); float spec=pow(max(dot(N,H),0.),mix(420.,60.,rough)); vec3 c=mix(deep,rf,F)+uSunCol*spec*.8*step(0.,uSunDir.y+.05); gl_FragColor=vec4(fogged(c,vW),1.); }`, { u: { uR: U_(this.rt.texture), uTM: U_(this.M), uHas: U_(1) } });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 3; scene.add(this.mesh); this.hide = [this.mesh]; this.fr = new THREE.Frustum(); this.pm = new THREE.Matrix4();
  }
  update(renderer, scene, cam) {
    this.fr.setFromProjectionMatrix(this.pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); if (this.boxes.some(b => this.fr.intersectsBox(b))) this.render(renderer, scene, cam);
  }
}

// ---------- bloom, tone curve, grain ----------
class Post {
  constructor(r) {
    this.r = r; this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.sc = new THREE.Scene(); this.q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.q.frustumCulled = false; this.sc.add(this.q); this.mips = [];
    const V = `varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }`, mk = (f, u, o = {}) => new THREE.ShaderMaterial({ vertexShader: V, fragmentShader: `precision highp float; varying vec2 v; ` + f, uniforms: u, depthTest: false, depthWrite: false, ...o });
    this.down = mk(`uniform sampler2D t; uniform vec2 px; uniform float first,day; vec3 s(float x,float y){ return min(texture2D(t,v+vec2(x,y)*px).rgb,vec3(24.)); } float k(vec3 c){ return first>.5?1./(1.+max(c.r,max(c.g,c.b))):1.; }
      void main(){ vec3 a=s(-2.,2.),b=s(0.,2.),c=s(2.,2.),d=s(-2.,0.),e=s(0.,0.),f=s(2.,0.),g=s(-2.,-2.),h=s(0.,-2.),i=s(2.,-2.),j=s(-1.,1.),l=s(1.,1.),m=s(-1.,-1.),n=s(1.,-1.); vec3 A=(j+l+m+n)*.25,B=(a+b+d+e)*.25,C=(b+c+e+f)*.25,D=(d+e+g+h)*.25,E=(e+f+h+i)*.25; float wa=.5*k(A),wb=.125*k(B),wc=.125*k(C),wd=.125*k(D),we=.125*k(E); vec3 o=(A*wa+B*wb+C*wc+D*wd+E*we)/(wa+wb+wc+wd+we); if(first>.5){ float l=max(o.r,max(o.g,o.b)); o*=smoothstep(.55+day*1.5,1.9+day*3.2,l); } gl_FragColor=vec4(o,1.); }`, { t: U_(null), px: U_(new THREE.Vector2()), first: U_(0), day: U_(0) });
    this.up = mk(`uniform sampler2D t; uniform vec2 px; uniform float k; void main(){ vec3 o=vec3(0.); for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){ float w=(x==0?2.:1.)*(y==0?2.:1.); o+=texture2D(t,v+vec2(x,y)*px).rgb*w; } gl_FragColor=vec4(o/16.*k,1.); }`, { t: U_(null), px: U_(new THREE.Vector2()), k: U_(1) }, { blending: THREE.AdditiveBlending, transparent: true });
    this.out = mk(`uniform sampler2D t,b; uniform float ex,time,hurt,boost,jam; uniform vec2 px; float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      vec3 curve(vec3 x){ x=max(vec3(0.),x); vec3 a=x*(x*2.51+.03),c=x*(x*2.43+.59)+.14; return clamp(a/c,0.,1.); }
      void main(){ vec2 u=v,c=v-.5; float r2=dot(c,c); if(jam>0.){ float l=floor(v.y*90.); u.x+=(h(vec2(l,floor(time*18.)))-.5)*.02*jam*step(.72,h(vec2(l*3.1,floor(time*9.)))); } float ca=(.0010+.004*boost+.006*hurt)*r2*2.; vec3 s=vec3(texture2D(t,u+c*ca).r,texture2D(t,u).g,texture2D(t,u-c*ca).b); if(boost>.01){ vec3 bl=s; for(int i=1;i<6;i++)bl+=texture2D(t,u-c*r2*float(i)*.028*boost).rgb; s=mix(s,bl/6.,smoothstep(.06,.3,r2)*boost); }
      s+=texture2D(b,u).rgb*.62; s*=ex; s*=1.-r2*.52; float l=dot(s,vec3(.2126,.7152,.0722)); s=mix(vec3(l),s,1.07); vec3 m=curve(s*.62); m=mix(m,mix(curve(vec3(l*.62)),m,.9),.35); m=pow(m,vec3(1./2.2)); m=mix(m,m*m*(3.-2.*m),.12); m+=(h(v*vec2(1913.,1171.)+fract(time)*61.)-.5)*.014; m=mix(m,vec3(.75,.05,.04),hurt*r2*1.1); gl_FragColor=vec4(m,1.); }`, { t: U_(null), b: U_(null), ex: U_(1), time: G.uTime, hurt: U_(0), boost: U_(0), jam: U_(0), px: U_(new THREE.Vector2()) });
  }
  resize(w, h, samples) { this.rt?.dispose(); this.mips.forEach(m => m.dispose()); const o = { type: THREE.HalfFloatType, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter }; this.rt = new THREE.WebGLRenderTarget(w, h, { ...o, samples }); this.mips = []; for (let i = 0; i < 6; i++) { w = Math.max(2, w >> 1); h = Math.max(2, h >> 1); this.mips.push(new THREE.WebGLRenderTarget(w, h, { ...o, depthBuffer: false })); } }
  pass(m, to) { this.q.material = m; this.r.setRenderTarget(to); this.r.render(this.sc, this.cam); }
  render() { const r = this.r, ac = r.autoClear; r.autoClear = false; let src = this.rt; this.mips.forEach((m, i) => { this.down.uniforms.t.value = src.texture; this.down.uniforms.px.value.set(1 / src.width, 1 / src.height); this.down.uniforms.first.value = i ? 0 : 1; this.down.uniforms.day.value = clamp((1 - G.uLamp.value) * 1.5, 0, 1); this.pass(this.down, m); src = m; }); for (let i = 5; i > 0; i--) { const s = this.mips[i]; this.up.uniforms.t.value = s.texture; this.up.uniforms.px.value.set(1 / s.width, 1 / s.height); this.up.uniforms.k.value = .78; this.pass(this.up, this.mips[i - 1]); } this.out.uniforms.t.value = this.rt.texture; this.out.uniforms.b.value = this.mips[0].texture; this.out.uniforms.ex.value = DayState.exposure; this.out.uniforms.px.value.set(1 / this.rt.width, 1 / this.rt.height); this.pass(this.out, null); r.autoClear = ac; }
}
