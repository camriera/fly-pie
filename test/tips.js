// node test/tips.js : when the tip jar shows, what it says, and when it stays quiet
const A=require('assert'),fs=require('fs'),path=require('path');const M=new Function(fs.readFileSync(path.join(__dirname,'../src/91-tips.js'),'utf8')+';return{tipLine,TIPS}')();let n=0;const t=(k,f)=>{try{f();n++}catch(e){console.log('FAIL',k,e.message);process.exitCode=1}};
const R={pizzas:8,hot:7,hits:2,km:4,streak:3,record:false},T=(s,m=12000,r={})=>M.tipLine(s,m,{...R,...r}),asks=(s,k,r)=>[...Array(k*3)].map(()=>T(s,12000,r)).filter(Boolean);
t('quiet on the first shift, however good',()=>{const s={};A.equal(T(s,30000),null);A.ok(T(s,30000))});
t('players from before the tip jar are not new',()=>A.ok(T({best:5000},9000)));
t('quiet after a poor shift',()=>{const s={shifts:5};A.equal(T(s,8999),null);A.equal(s.good,undefined)});
t('one good shift in three',()=>{const s={shifts:1};A.deepEqual([...Array(9)].map(()=>T(s)?1:0),[1,0,0,1,0,0,1,0,0])});
t('every line comes up once before any repeats, and never twice running',()=>{const all={hot:8,hits:0,km:9,streak:9,record:true};for(let q=0;q<200;q++){const s={shifts:1},k=M.TIPS.length-1,l=asks(s,k*2,all).map(x=>x[2]);A.equal(new Set(l.slice(0,k)).size,k);for(let i=1;i<l.length;i++)A.notEqual(l[i],l[i-1])}});
t('lines about the shift are only used when true',()=>{for(let q=0;q<50;q++)for(const x of asks({shifts:1},8,{}))A.ok(!['hot','clean','bumpy','far','streak','record'].includes(x[2]),x[2]);const s=asks({shifts:1},12,{hits:7}).map(x=>x[0]).join();A.ok(/7 bumps/.test(s))});
t('damaged saves do no harm',()=>{A.ok(T({shifts:1,tips:'x'}));A.ok(T({shifts:1,tips:{a:1}}));A.ok(T({shifts:1,tips:['gone',5]}))});
t('never again once they have opened it',()=>A.equal(asks({shifts:1,tipped:1},9).length,0));
console.log(n,'of 8 passed');
