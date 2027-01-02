/* 공직로드 세종 — 사람. 몸·머리카락·얼굴 원본은 Higgsfield로 만들고, 뼈대 움직임·얼굴 조절·옷 색은 여기서 계산한다. */
import * as THREE from "three";
import DATA from "./bodies.js";
const V=(x,y,z)=>new THREE.Vector3(x,y,z),clamp=(v,a=0,b=1)=>v<a?a:v>b?b:v,lerp=(a,b,t)=>a+(b-a)*t,PI=Math.PI;
const BASE=new URL(".",import.meta.url).href;
async function unz(s){const b=atob(s),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);const r=new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream("deflate")));return new Uint8Array(await r.arrayBuffer());}
const tex=(n,flip)=>new Promise((ok,no)=>{new THREE.TextureLoader().load(BASE+"i/"+n,t=>{t.colorSpace=THREE.SRGBColorSpace;t.flipY=!!flip;t.anisotropy=8;ok(t);},undefined,no);});
/* 얼굴 기준점(m): 눈 높이, 코끝, 입, 턱, 정수리, 가로·세로 배율(원본 그림 px/m) */
const HD={m:{eye:1.6314,nose:1.594,mouth:1.5545,chin:1.505,top:1.75,sx:2341,sy:2470,sz:.0835,jr:.091},f:{eye:1.514,nose:1.479,mouth:1.4468,chin:1.409,top:1.63,sx:2519,sy:2720,sz:.0775,jr:.127}};
const B={};let HAIR=[],ready=false;
export async function load(onp){
  const names=[["m","m.jpg"],["f","f.jpg"]];const T=await Promise.all([tex("m.jpg"),tex("f.jpg"),tex("facesm.jpg"),tex("facesw.jpg"),tex("h0.jpg"),tex("h1.jpg")]);onp&&onp(.5);
  for(const [i,g] of["m","f"].entries()){const h=DATA[g],u=await unz(h.data),d={};let o=0;for(const [k,s,p] of h.bufs){d[k]=[o,s];o+=p;}const buf=u.buffer,N=h.n;
    const qp=new Uint16Array(buf,d.pos[0],N*3),P=new Float32Array(N*3);for(let k=0;k<N*3;k++)P[k]=qp[k]/65535*h.sc+h.min[k%3];
    const at={position:new THREE.BufferAttribute(P,3),normal:new THREE.BufferAttribute(new Int8Array(buf,d.nor[0],N*3),3,true),uv:new THREE.BufferAttribute(new Uint16Array(buf,d.uv[0],N*2),2,true),skinIndex:new THREE.BufferAttribute(new Uint8Array(buf,d.jt[0],N*4),4),skinWeight:new THREE.BufferAttribute(new Uint8Array(buf,d.wt[0],N*4),4,true)};
    const geo=k=>{const q=new THREE.BufferGeometry();for(const a in at)q.setAttribute(a,at[a]);q.setIndex(new THREE.BufferAttribute(new Uint16Array(buf,d[k][0],d[k][1]/2),1));q.boundingSphere=new THREE.Sphere(V(0,.9,0),1.3);return q;};
    /* 뼈대: 기본 자세의 모델 기준 회전·위치 */
    const nd=h.nodes,par={};nd.forEach((n,k)=>(n.children||[]).forEach(c=>par[c]=k));const W={};const wq=k=>{if(W[k])return W[k];const n=nd[k],q=new THREE.Quaternion(...(n.rotation||[0,0,0,1])),t=V(...(n.translation||[0,0,0]));if(par[k]===undefined||!nd[par[k]].rotation)return W[k]={q,t};const p=wq(par[k]);return W[k]={q:p.q.clone().multiply(q),t:t.applyQuaternion(p.q).add(p.t)};};
    const J=h.joints,bones=J.map(k=>({k,name:nd[k].name,p:J.indexOf(par[k]),t:V(...nd[k].translation),q:new THREE.Quaternion(...nd[k].rotation)}));J.forEach(wq);
    const inv=[];for(let k=0;k<J.length;k++)inv.push(new THREE.Matrix4().fromArray(h.ibm,k*16));
    const surf=(x,y)=>{let z=-1;for(let k=0;k<N;k++)if(Math.abs(P[k*3]-x)<.018&&Math.abs(P[k*3+1]-y)<.018&&P[k*3+2]>z)z=P[k*3+2];return z;},back=(x,y)=>{let z=1;for(let k=0;k<N;k++)if(Math.abs(P[k*3]-x)<.03&&Math.abs(P[k*3+1]-y)<.03&&P[k*3+2]<z)z=P[k*3+2];return z;};
    const w=n=>W[J.find(k=>nd[k].name===n)];const L=(a,b)=>w(a).t.distanceTo(w(b).t);const arm=w("LeftHand").t.clone().sub(w("LeftArm").t);
    B[g]={geo:[geo("idx"),geo("i15000"),geo("i5000")],bones,W:J.map(k=>W[k]),inv,map:T[i],face:T[2+i],surf,back,hd:HD[g],hip:w("Hips").t.clone(),aA:Math.atan2(arm.x,-arm.y),lu:L("LeftUpLeg","LeftLeg"),ll:L("LeftLeg","LeftFoot"),ank:w("LeftFoot").t.y,upy:w("LeftUpLeg").t.y,sh:w("LeftArm").t.clone(),au:L("LeftArm","LeftForeArm"),al:L("LeftForeArm","LeftHand")};onp&&onp(.7+i*.1);}
  const hb=(await unz(DATA.hair.data)).buffer;HAIR=DATA.hair.e.map(e=>{let o=e.o;const r={t:e.t};for(const g of["m","f"]){const q=new Uint16Array(hb,o,e.n*3),P=new Float32Array(e.n*3);for(let k=0;k<e.n*3;k++)P[k]=q[k]/65535*e[g][3]+e[g][k%3];r[g]=P;o+=e.n*6;}const nr=new Int8Array(hb,o,e.n*3);o+=e.n*3;o+=o%2;const uv=new Uint16Array(hb,o,e.n*2);o+=e.n*4;const ix=new Uint16Array(hb,o,e.i);
    for(const g of["m","f"]){const q=new THREE.BufferGeometry();q.setAttribute("position",new THREE.BufferAttribute(r[g],3));q.setAttribute("normal",new THREE.BufferAttribute(nr,3,true));q.setAttribute("uv",new THREE.BufferAttribute(uv,2,true));q.setIndex(new THREE.BufferAttribute(ix,1));q.computeBoundingSphere();r["g"+g]=q;}return r;});
  HAIR.map=[T[4],T[5]];ready=true;}

/* ── 얼굴 값: 예전 저장 자료도 그대로 받아 채운다 ── */
const HMAP={short:0,fringe:1,buzz:2,curtain:3,bob:4,long:5,wave:6,pony:7};
const hash=s=>{let h=7;for(const c of String(s))h=(h*31+c.charCodeAt(0))%9973;return h;};
export function fill(L,g){const k=hash(JSON.stringify([L.hair,L.hc,L.skin,L.cloth,L.ht,L.wt,L.glass,g]));const F={fb:k%8,eye:(k>>1)%8,brow:(k>>2)%8,nose:(k>>3)%8,mouth:(k>>1)%8};const o={...L};for(const q in F)if(o[q]===undefined)o[q]=F[q];for(const q of["es","ex","ey","et","nw","nl","nh","mw","my","mt","fw","jw","cl","ck"])if(o[q]===undefined)o[q]=0;o.pants=o.pants||"#3b3a42";o.shirt=o.shirt||"#f4f4f2";o.pat=o.pat||0;o.lip=o.lip||"";o.card=o.card===undefined?true:o.card;return o;}
const N2=`float ph(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}float pn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(ph(i),ph(i+vec2(1,0)),f.x),mix(ph(i+vec2(0,1)),ph(i+vec2(1,1)),f.x),f.y);}`;
const UDEF=`uniform vec4 uHd,uHe,uE,uNo,uMo,uSh;uniform vec3 uJk,uPt,uSt,uSk,uHr,uLp,uSo;uniform float uPat,uHat,uBl,uFat,uBs;uniform vec4 uI;uniform float uIb;uniform sampler2D uFace;`;
const DEFORM=`
vec3 dfm(vec3 p,vec3 n,bool hair){float y=p.y;float hm=smoothstep(uHd.w-.03,uHd.w+.02,y)*(hair?1.:step(abs(p.x),.13));
 float dn=smoothstep(uHd.x-.015,uHd.z,y);dn=1.-dn;dn=smoothstep(0.,1.,(uHd.x+.005-y)/(uHd.x-uHd.z));
 p.x*=1.+uSh.x*.075*hm+(hair?0.:uSh.y*.13*dn*hm);
 if(!hair){float d1=length(vec2(abs(p.x)-.043,(y-(uHd.x-.045)))/vec2(.028,.03));p+=n*uSh.w*.0065*exp(-d1*d1)*hm;
  p.y-=uSh.z*.011*smoothstep(uHd.z+.012,uHd.w+.006,y)*0.+uSh.z*.011*smoothstep(uHd.z+.01,uHd.w,y)*0.;float cd=clamp((uHd.z-y)/(uHd.z-uHd.w),0.,1.);p.y-=uSh.z*.012*cd*hm*step(.0,p.z+.02);
  vec2 q=vec2(p.x/.021,(y-uHd.y)/.026);float gz=exp(-dot(q,q))*step(.06,p.z);p.z+=gz*uNo.z*.0085;p.x+=p.x*gz*uNo.x*.32;
  float bm=(1.-smoothstep(uHd.w-.09,uHd.w-.03,y))*smoothstep(.09,.2,y)*(1.-smoothstep(.27,.33,abs(p.x)));p+=n*uFat*bm;}
 return p;}`;
const FACEF=`
vec3 fc(float i,vec2 p,vec2 dx,vec2 dy){vec2 q=(clamp(p,vec2(-196.,-146.),vec2(196.,326.))+vec2(200.,150.))/vec2(400.,480.);vec2 uv=(vec2(mod(i,4.),floor(i/4.+.01))+q)/vec2(4.,2.);return textureGrad(uFace,uv,dx/vec2(1600.,960.),dy/vec2(1600.,960.)).rgb*2.;}
float el(vec2 p,vec2 r,float a){return 1.-smoothstep(a,1.,length(p/r));}`;
const BODYF=`
{vec3 tx=texture2D(map,vMapUv).rgb;float lm=dot(tx,vec3(.21,.72,.07));float gr=smoothstep(.28,.5,(tx.g-max(tx.r,tx.b))/max(tx.g,.004))*smoothstep(.006,.02,tx.g);float sk=smoothstep(.05,.14,tx.r-tx.b)*(1.-gr);float wh=smoothstep(.13,.28,min(tx.r,min(tx.g,tx.b)))*(1.-sk)*(1.-gr);float hd=smoothstep(uHd.w-.035,uHd.w-.02,vR.y);
 if(vR.z<.03&&vR.y>uHd.w-.46&&vR.y<uHd.w-.015&&sk<.5&&wh<.5){gr=1.;tx.g=max(tx.g,uHe.w*.82);}float sh=step(vR.y,.13)*(1.-smoothstep(.012,.03,lm));vec3 jk=uJk;
 {vec2 q=vec2(vR.x+vR.z*.6,vR.y);float w=max(fwidth(q.x)+fwidth(q.y),.0004);
  if(uPat>.5&&uPat<1.5){float a=1.-smoothstep(.0012,.0012+w,abs(mod(q.x,.062)-.031)),b=1.-smoothstep(.0012,.0012+w,abs(mod(q.y,.062)-.031));jk=mix(jk,mix(jk,vec3(.75),.13),clamp(a+b,0.,1.)*(1.-smoothstep(.006,.02,w)));}
  else if(uPat>1.5&&uPat<2.5){float a=1.-smoothstep(.001,.001+w,abs(mod(q.x,.026)-.013));jk=mix(jk,mix(jk,vec3(.8),.13),a*(1.-smoothstep(.004,.012,w)));}
  else if(uPat>2.5){float k=step(.5,fract(q.y/.024));float a=step(.5,fract(q.x/.006+(k>.5?1.:-1.)*q.y/.006));jk*=mix(1.,.78+.4*a,1.-smoothstep(.0015,.004,w));}
  jk*=.93+.14*pn(q*900.);}
 vec3 c=uPt*clamp(lm/.055,.45,1.5);c=mix(c,uSo*(.75+.5*clamp(lm/.02,0.,1.)),sh);c=mix(c,jk*clamp(tx.g/uHe.w,.45,1.45)*.82,gr);c=mix(c,uSt*clamp(lm/.93,.6,1.05),wh);
 float bl=clamp(pow(lm/.46,.55),.55,1.12);vec3 skc=uSk*bl;rgA=mix(.9,.38,sh);rgA=mix(rgA,.58,sk);
 if(hd>.5&&vR.z>.0){vec2 p=vec2(vR.x*uHe.x,(uHd.x-vR.y)*uHe.y);vec2 dx=dFdx(p),dy=dFdy(p);float s=p.x<0.?-1.:1.;
  vec3 f=fc(uIb,p,dx,dy);
  vec2 ec=vec2(s*83.,0.),q=p-ec;f=mix(f,vec3(1.),max(el(q-vec2(0.,2.),vec2(68.,32.),.62),el(q-vec2(s*3.,-52.),vec2(76.,30.),.6)));f=mix(f,vec3(1.),el(p-vec2(0.,188.),vec2(80.,40.),.6));
  /* 코 */
  {vec2 n=p-vec2(0.,30.);n.x/=1.+uNo.x*.26*smoothstep(20.,80.,n.y);n.y/=1.+uNo.y*.16;vec2 u=n+vec2(0.,30.);f=mix(f,fc(uI.z,u,dx,dy),el(u-vec2(0.,88.),vec2(66.,70.),.62));}
  /* 입 */
  {vec2 n=p-vec2(0.,188.+uMo.y*11.);n.x/=1.+uMo.x*.2;n.y/=1.+uMo.z*.34;vec2 u=n+vec2(0.,188.);vec3 m=fc(uI.w,u,dx,dy);float w=el(u-vec2(0.,188.),vec2(92.,44.),.62);float rd=smoothstep(1.10,1.32,m.r/max(m.g,.01))*w;if(uLp.r>=0.)m=mix(m,uLp/uSk*clamp(dot(m,vec3(.333))*1.5,.35,1.6),rd*.8);f=mix(f,m,w);rgA=mix(rgA,.36,rd);}
  {vec2 k=(p-vec2(s*104.,84.))/vec2(54.,40.);float w=exp(-dot(k,k)*1.25)+.35*exp(-dot((p-vec2(0.,78.))/vec2(70.,16.),(p-vec2(0.,78.))/vec2(70.,16.)));f*=mix(vec3(1.),vec3(1.10,.66,.66),clamp(w*uBs*.42,0.,.9));}
  /* 눈 */
  {vec2 n=q-vec2(s*uE.y*9.,-uE.z*9.);float t=uE.w*.17*s,cs=cos(t),sn=sin(t);n=vec2(n.x*cs+n.y*sn,-n.x*sn+n.y*cs);float z=1.+uE.x*.2;n/=vec2(mix(1.,z,.75),z);float ey=n.y;n.y=mix(n.y,clamp((n.y-9.)/(1.-.94*uBl),-26.,26.)+9.,step(.01,uBl)*step(abs(n.y-6.),30.));vec2 u=n+ec;float w=el(vec2(n.x,ey)-vec2(0.,1.),vec2(68.,31.),.66);vec3 m=fc(uI.x,u,dx,dy);f=mix(f,m,w);float dk=w*(1.-smoothstep(.08,.3,dot(m,vec3(.333))))*el(n,vec2(26.,24.),.8);rgA=mix(rgA,.09,dk);float gl=(1.-smoothstep(1.6,4.2,length(n-vec2(5.5,-5.))))+.45*(1.-smoothstep(1.,2.6,length(n-vec2(-5.,6.))));f=mix(f,vec3(1.9)/max(uSk,vec3(.25)),clamp(gl,0.,1.)*smoothstep(.25,.7,w)*(1.-smoothstep(.16,.42,dot(m,vec3(.333))))*(1.-uBl));}
  /* 눈썹 */
  {vec2 n=q-vec2(s*uE.y*6.,-uE.z*7.);vec2 u=n+ec;float w=el(n-vec2(s*3.,-52.),vec2(80.,31.),.62);vec3 m=fc(uI.y,u,dx,dy);float dk=smoothstep(.86,.35,dot(m,vec3(.333)))*w;f=mix(f,m,w);f=mix(f,uHr*1.6/uSk+.12,dk*.55);}
  float fw=(1.-smoothstep(.80,.99,length((p-vec2(0.,85.))/vec2(166.,219.))));skc=mix(skc,uSk*f,fw);}
 if(hd>.5){float sy=vR.y-(uHe.z-.047)+max(0.,.055-vR.z)*1.02;float sc=smoothstep(0.,.016,sy)*uHat*(1.-smoothstep(.078,.086,abs(vR.x))*step(vR.y,uHe.z-.095));skc=mix(skc,uHr*.6,sc*.93);}
 c=mix(c,skc,sk*(1.-gr));if(hd>.5&&vR.z>.0)c=mix(c,skc,(1.-gr)*step(uHd.w+.004,vR.y)*step(.03,vR.z));diffuseColor.rgb=c;}`;
const dummy=new THREE.Vector4();
function bodyMat(g){const b=B[g],m=new THREE.MeshStandardMaterial({map:b.map,roughness:.9,metalness:0,envMapIntensity:.8});const h=b.hd;
  const u=m.userData.u={uHd:{value:new THREE.Vector4(h.eye,h.nose,h.mouth,h.chin)},uHe:{value:new THREE.Vector4(h.sx,h.sy,h.top,h.jr)},uE:{value:new THREE.Vector4()},uNo:{value:new THREE.Vector4()},uMo:{value:new THREE.Vector4()},uSh:{value:new THREE.Vector4()},uJk:{value:new THREE.Color()},uPt:{value:new THREE.Color()},uSt:{value:new THREE.Color()},uSk:{value:new THREE.Color()},uHr:{value:new THREE.Color()},uLp:{value:new THREE.Color()},uSo:{value:new THREE.Color()},uPat:{value:0},uHat:{value:1},uBl:{value:0},uBs:{value:0},uFat:{value:0},uI:{value:new THREE.Vector4()},uIb:{value:0},uFace:{value:b.face}};
  m.onBeforeCompile=s=>{Object.assign(s.uniforms,u);s.vertexShader=s.vertexShader.replace("#include <common>","#include <common>\nvarying vec3 vR;"+UDEF+DEFORM).replace("#include <begin_vertex>","vR=position;vec3 transformed=dfm(position,normal,false);");
    s.fragmentShader=s.fragmentShader.replace("#include <common>","#include <common>\nvarying vec3 vR;"+UDEF+N2+FACEF+"float rgA;").replace("#include <map_fragment>","rgA=.9;"+BODYF).replace("#include <roughnessmap_fragment>","float roughnessFactor=rgA;").replace("#include <opaque_fragment>","if(!(dot(outgoingLight,vec3(1.))<400.))outgoingLight=vec3(0.);\n#include <opaque_fragment>");};
  m.customProgramCacheKey=()=>"gjr-body";return m;}
function hairMat(t,u){const m=new THREE.MeshStandardMaterial({map:HAIR.map[t],roughness:.5,side:THREE.DoubleSide,envMapIntensity:.9});m.onBeforeCompile=s=>{Object.assign(s.uniforms,u);s.vertexShader=s.vertexShader.replace("#include <common>","#include <common>\nvarying vec3 vR;"+UDEF+DEFORM).replace("#include <begin_vertex>","vR=position;vec3 transformed=dfm(position,normal,true);");
    s.fragmentShader=s.fragmentShader.replace("#include <common>","#include <common>\nvarying vec3 vR;"+UDEF+N2).replace("#include <map_fragment>",`{vec3 tx=texture2D(map,vMapUv).rgb;if(tx.r-tx.g>.09&&tx.r>.2||tx.g>.5)discard;float a=atan(vR.x,vR.z+.02);float wa=min(fwidth(a),.5),f1=1.-smoothstep(.35,1.1,wa*70.),f2=1.-smoothstep(.35,1.1,wa*170.);float st=.5+(pn(vec2(a*70.,vR.y*9.))-.5)*.62*f1+(pn(vec2(a*170.,vR.y*22.))-.5)*.42*f2;float yy=vR.y-(uHe.z-.052)+.012*sin(a*9.)+.006*sin(a*23.);float halo=exp(-yy*yy/.00032)*(.35+.9*st);diffuseColor.rgb=uHr*(.60+.66*st)*(1.+clamp(tx.g*4.,0.,.5));diffuseColor.rgb+=(uHr*1.3+vec3(.030,.027,.024))*halo;}`).replace("#include <normal_fragment_maps>","#include <normal_fragment_maps>\n{float a9=atan(vR.x,vR.z+.02);normal=normalize(normal+vec3((pn(vec2(a9*120.,vR.y*14.))-.5)*.34*(1.-smoothstep(.3,1.,min(fwidth(a9),.5)*120.)),0.,0.));}").replace("#include <opaque_fragment>","if(!(dot(outgoingLight,vec3(1.))<400.))outgoingLight=vec3(0.);\n#include <opaque_fragment>");};m.customProgramCacheKey=()=>"gjr-hair";return m;}
const std=(c,r=.6,m=0)=>new THREE.MeshStandardMaterial({color:c,roughness:r,metalness:m});
const M={};const mt=(k,...a)=>M[k]||(M[k]=std(...a));
const seg=(a,b,r,m)=>{const d=b.clone().sub(a),g=new THREE.Mesh(new THREE.CylinderGeometry(r,r,d.length(),6),m);g.position.copy(a).addScaledVector(d,.5);g.quaternion.setFromUnitVectors(V(0,1,0),d.normalize());return g;};

/* ── 한 사람 ── */
export function person(L,g,o={}){
  g=g==="m"?"m":"f";const b=B[g],G=new THREE.Group();G.g=g;const root=new THREE.Group();G.add(root);G.root=root;
  const bones=b.bones.map(x=>{const k=new THREE.Bone();k.name=x.name;k.position.copy(x.t);k.quaternion.copy(x.q);return k;});b.bones.forEach((x,i)=>{if(x.p>=0)bones[x.p].add(bones[i]);else root.add(bones[i]);});
  const mat=bodyMat(g),mesh=new THREE.SkinnedMesh(b.geo[o.lod||0],mat);mesh.boundingSphere=new THREE.Sphere(V(0,.9,0),1.4);mesh.castShadow=true;mesh.receiveShadow=true;root.add(mesh);root.updateMatrixWorld(true);mesh.bind(new THREE.Skeleton(bones,b.inv),new THREE.Matrix4());
  G.mesh=mesh;G.bn={};bones.forEach((k,i)=>G.bn[k.name]=[k,i]);G.b=b;G.u=mat.userData.u;G.fx={};G.o=o;G.t=Math.random()*9;G.bt=1+Math.random()*4;
  for(const [n,x] of[["head","Head"],["chest","Spine"]]){const [k,i]=G.bn[x],h=new THREE.Group();h.matrixAutoUpdate=false;const w=b.W[i];h.matrix.copy(new THREE.Matrix4().compose(w.t,w.q,V(1,1,1)).invert());k.add(h);G[n]=h;}
  dress(G,L);pose(G,"stand",0,0);return G;}
export function dress(G,L0){const g=G.g,b=G.b,L=fill(L0,g),u=G.u,h=b.hd,o=G.o;G.L=L;
  u.uSk.value.set(L.skin);u.uHr.value.set(L.hc);u.uJk.value.set(L.cloth);u.uPt.value.set(L.pants);u.uSt.value.set(L.shirt);u.uPat.value=+L.pat;u.uSo.value.set(L.shoe||"#26231f");u.uBs.value=+L.bsh||0;if(L.lip)u.uLp.value.set(L.lip);else u.uLp.value.setRGB(-1,0,0);
  u.uIb.value=L.fb;u.uI.value.set(L.eye,L.brow,L.nose,L.mouth);u.uE.value.set(L.es,L.ex,L.ey,L.et);u.uNo.value.set(L.nw,L.nl,L.nh,0);u.uMo.value.set(L.mw,L.my,L.mt,0);u.uSh.value.set(L.fw,L.jw,L.cl,L.ck);
  const bmi=(L.wt||62)/Math.pow((L.ht||170)/100,2);u.uFat.value=clamp((bmi-(g==="m"?22:20.2))*.0042,-.008,.045);
  G.scale.setScalar((L.ht||170)/(g==="m"?175:163));
  const hi=HMAP[L.hair]===undefined?0:HMAP[L.hair];if(G.hi!==hi){G.hi=hi;if(G.hm)G.head.remove(G.hm);const H=HAIR[hi];G.hm=new THREE.Mesh(H["g"+g],hairMat(H.t,u));G.hm.castShadow=true;G.head.add(G.hm);}
  if(G.gl)G.head.remove(G.gl),G.gl=null;const gk=L.glass===true?1:+L.glass||0;if(gk){const q=new THREE.Group(),m=gk===3?mt("gm","#b99a5a",.3,.9):mt("gb","#1c1d20",.35,.2),z=b.surf(0,h.eye)+.012,ex=.0345*(g==="m"?1.03:.96),r=gk===2?.0205:.0225;
    for(const s of[-1,1]){let e;if(gk===2){const sp=new THREE.Shape();const w=.0265,hh=.0185,c=.007;sp.moveTo(-w+c,-hh);sp.lineTo(w-c,-hh);sp.quadraticCurveTo(w,-hh,w,-hh+c);sp.lineTo(w,hh-c);sp.quadraticCurveTo(w,hh,w-c,hh);sp.lineTo(-w+c,hh);sp.quadraticCurveTo(-w,hh,-w,hh-c);sp.lineTo(-w,-hh+c);sp.quadraticCurveTo(-w,-hh,-w+c,-hh);const p=sp.getPoints(5).map(v=>V(v.x,v.y,0));e=new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p,true),40,.0017,6,true),m);}else e=new THREE.Mesh(new THREE.TorusGeometry(r,gk===3?.0009:.0016,8,36),m);e.position.set(s*ex,h.eye-.003,z-.004);e.rotation.y=s*.12;q.add(e);
      q.add(seg(V(s*(ex+r+.002),h.eye+.002,z-.007),V(s*.083,h.eye+.004,z-.06),.0014,m),seg(V(s*.083,h.eye+.004,z-.06),V(s*.084,h.eye-.004,z-.115),.0014,m));}
    q.add(seg(V(-ex+r,h.eye,z-.001),V(ex-r,h.eye,z-.001),.0014,m));G.gl=q;G.head.add(q);}
  if(G.ac)G.head.remove(G.ac),G.ac=null;const ak=+L.acc||0;if(ak){const q=new THREE.Group(),f9=g==="f",ty=h.top-.004,ad=(m,x,y,z,rx=0,ry=0,rz=0)=>{const e=new THREE.Mesh(m[0],m[1]);e.position.set(x,y,z);e.rotation.set(rx,ry,rz);e.castShadow=true;q.add(e);return e;},ey=h.eye;
    if(ak===1)for(const s of[-1,1]){ad([new THREE.SphereGeometry(.0042,10,8),mt("er","#e9e4da",.15,.3)],s*.0815,ey-.052,-.012);ad([new THREE.TorusGeometry(.0068,.0011,6,18),mt("eg","#c9a14a",.25,.95)],s*.0820,ey-.063,-.012,0,1.57,0);}
    else if(ak===2){const a=mt("hpA","#e8ebee",.35,.2),b9=mt("hpB","#33383f",.7),r=.098;const e=ad([new THREE.TorusGeometry(r,.0075,10,30,Math.PI),a],0,ey+.022,-.012);e.scale.y=(h.top+.016-ey-.022)/r;for(const s of[-1,1]){ad([new THREE.CylinderGeometry(.031,.031,.020,22),a],s*.101,ey-.006,-.012,0,0,1.57);ad([new THREE.CylinderGeometry(.027,.031,.014,22),b9],s*.088,ey-.006,-.012,0,0,1.57*s);}}
    else if(ak===3){for(let i=0;i<2;i++)ad([new THREE.BoxGeometry(.040,.0055,.004),mt("hc"+i,i?"#e0a63a":"#d8574b",.35,.2)],.056,ey+.072-i*.012,.060,-.45,.62,-.30);}
    else if(ak===4){const P=[],N=14,M9=9,ix=[];for(let j=0;j<=M9;j++)for(let i=0;i<=N;i++){const u9=i/N*2-1,x=u9*.0635,t=j/M9,y=lerp(h.nose+.018,h.chin-.012,t)-.010*Math.pow(Math.abs(i/N*2-1),2)*(t<.5?1:-1),zf=Math.max(b.surf(0,lerp(h.nose+.012,h.chin-.004,t)),b.surf(0,h.mouth)-.002)+.009+.005*Math.sin(t*PI),z=lerp(zf,.030,Math.pow(Math.abs(u9),2.3));P.push(x,y,z);}for(let j=0;j<M9;j++)for(let i=0;i<N;i++){const a=j*(N+1)+i;ix.push(a,a+N+1,a+1,a+1,a+N+1,a+N+2);}const gg=new THREE.BufferGeometry();gg.setAttribute("position",new THREE.Float32BufferAttribute(P,3));gg.setIndex(ix);gg.computeVertexNormals();const mm=mt("mk9","#f4f6f7",.9);mm.side=THREE.DoubleSide;const e=new THREE.Mesh(gg,mm);e.castShadow=true;q.add(e);for(const s of[-1,1])for(const d of[0,1])q.add(seg(V(s*.0630,lerp(h.nose+.008,h.chin+.004,d),.031),V(s*.083,ey-.018-d*.02,-.014),.0012,mm));}
    else if(ak===5){const a=mt("bd","#b9452f",.75),r=.1035;const e=ad([new THREE.TorusGeometry(r,.0062,8,34,Math.PI),a],0,ey+.030,.010,-.24,0,0);e.scale.set(1,(h.top+.026-ey-.030)/r,1.9);}
    G.ac=q;G.head.add(q);}
  hand(G,L.prop);
  if(G.ex){G.chest.remove(G.ex);G.ex=null;}const E=new THREE.Group();G.ex=E;G.chest.add(E);
  if(L.card&&!o.nocard){const ln=mt("ln"+(L.lan||""),L.lan||"#1c5fb8",.8),y0=h.chin-.05,yc=h.chin-(g==="m"?.355:.34),zc=b.surf(0,yc)+.008;for(const s of[-1,1]){const P=[];for(let i=0;i<=6;i++){const t=i/6,x=s*lerp(g==="m"?.078:.07,.012,Math.pow(t,.8)),y=lerp(y0-.015,yc+.05,t);P.push(V(x,y,Math.max(b.surf(x,y),lerp(.0,zc,t))+.004));}const e=new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P),18,.0032,5),ln);E.add(e);}
    const cd=new THREE.Mesh(new THREE.BoxGeometry(.058,.086,.003),mt("cd","#fbfbfb",.35));cd.position.set(0,yc,zc);const cp=new THREE.Mesh(new THREE.PlaneGeometry(.022,.028),mt("cp","#8aa0b8",.6));cp.position.set(0,yc+.012,zc+.002);const cs=new THREE.Mesh(new THREE.PlaneGeometry(.05,.012),mt("ln","#1c5fb8",.8));cs.position.set(0,yc-.03,zc+.002);E.add(cd,cp,cs);}
  if(o.bag){const y=h.chin-.30,z=b.back(0,y)-.055,m=mt("bg"+(o.bag===true?1:o.bag),o.bag===true?"#2b2f36":o.bag,.85);const q=new THREE.Mesh(new THREE.BoxGeometry(.27,.36,.12,1,1,1),m);q.position.set(0,y,z);q.castShadow=true;const p=new THREE.Mesh(new THREE.BoxGeometry(.2,.17,.04),m);p.position.set(0,y-.07,z-.075);E.add(q,p);}
}
const NEW={inspect:1,rake:1,write:1,give:1,bow:1,nod:1,think:1,cheer:1,point:1,old:1};
/* 늘 들고 다니는 물건 */
export function hand(G,k){k=+k||0;if((G.hk||0)===k)return;if(G.hp9){G.hp9.parent&&G.hp9.parent.remove(G.hp9);G.hp9=null;}G.hk=k;if(!k)return;const b=G.b,s=k===3?1:-1,[bn,i]=G.bn[s>0?"LeftHand":"RightHand"],w=b.W[i],h=new THREE.Group();h.matrixAutoUpdate=false;h.matrix.copy(new THREE.Matrix4().compose(w.t,w.q,V(1,1,1)).invert()).multiply(new THREE.Matrix4().makeTranslation(w.t.x,w.t.y,w.t.z)).multiply(new THREE.Matrix4().makeRotationZ(s*b.aA));bn.add(h);G.hp9=h;const ad=(ge,m,x,y,z,rx=0,ry=0,rz=0)=>{const e=new THREE.Mesh(ge,m);e.position.set(x,y,z);e.rotation.set(rx,ry,rz);e.castShadow=true;h.add(e);return e;},B3=(a,c,d)=>new THREE.BoxGeometry(a,c,d),C3=(a,c,d,n=18)=>new THREE.CylinderGeometry(a,c,d,n);
  if(k===1){const t=.34;ad(C3(.036,.027,.10),gm("cf1","#f5f2ea",.6),.012,-.085,.045,-t);ad(C3(.0375,.0375,.010),gm("cf2","#3a2b22",.5),.012,-.036,.0285,-t);ad(C3(.0345,.0300,.042),gm("cf3","#a7774c",.9),.012,-.088,.046,-t);}
  else if(k===2){ad(B3(.018,.24,.32),gm("fl1","#274e83",.75),.030,-.175,.02);ad(B3(.014,.225,.300),gm("fl2","#f4f2ec",.9),.030,-.165,.024);ad(B3(.0195,.05,.09),gm("fl3","#f0ead8",.9),.030,-.14,.02);}
  else if(k===3){ad(C3(.004,.004,.84,8),gm("um1","#26282c",.5),-.01,-.33,.02,.10);ad(C3(.030,.008,.56,14),gm("um2","#27466e",.8),-.01,-.43,.01,.10);ad(new THREE.TorusGeometry(.030,.007,8,18,Math.PI),gm("um3","#6a4327",.6),-.01,.085,.032,0,1.57,0);}
  else if(k===4){ad(B3(.072,.145,.0085),gm("ph1","#1c1f24",.25,.3),.015,-.10,.045,-.25);ad(B3(.066,.137,.001),new THREE.MeshStandardMaterial({color:"#8fc2f2",emissive:"#4f8fc8",emissiveIntensity:.5}),.015,-.099,.0498,-.25);}
  else if(k===5){ad(B3(.115,.072,.042),gm("cm1","#23262a",.6),.02,-.10,.05);ad(C3(.027,.029,.045,22),gm("cm2","#15171a",.3,.3),.02,-.102,.090,1.57);ad(C3(.019,.019,.046,18),gm("cm3","#39506e",.05,.4),.02,-.102,.0905,1.57);ad(B3(.117,.014,.043),gm("cm4","#b9bdc1",.3,.6),.02,-.068,.05);}
  else if(k===6){for(let i=0;i<7;i++){const a=i*.9,r=i?.030:0;ad(new THREE.SphereGeometry(.021,10,8),gm("fw"+i%3,["#e7859b","#f4d06a","#f6f3ee"][i%3],.8),.02+Math.cos(a)*r,.035+(i%2)*.012,.045+Math.sin(a)*r);}ad(C3(.052,.014,.16,14),gm("fw9","#e9dfcc",.85),.02,-.065,.045);}}
/* 손에 드는 물건: 팔을 내린 자세를 기준으로 붙인다 */
const GM={};const gm=(k,c,r=.7,m=0)=>GM[k]||(GM[k]=new THREE.MeshStandardMaterial({color:c,roughness:r,metalness:m}));
export function grip(G,k){if((G.gk||null)===(k||null))return;for(const o of G.gp||[])o.parent&&o.parent.remove(o);G.gp=[];G.gk=k||null;if(G.hp9)G.hp9.visible=!k;if(!k)return;const b=G.b,hold=s=>{const [bn,i]=G.bn[s>0?"LeftHand":"RightHand"],w=b.W[i],h=new THREE.Group();h.matrixAutoUpdate=false;h.matrix.copy(new THREE.Matrix4().compose(w.t,w.q,V(1,1,1)).invert()).multiply(new THREE.Matrix4().makeTranslation(w.t.x,w.t.y,w.t.z)).multiply(new THREE.Matrix4().makeRotationZ(s*b.aA));bn.add(h);G.gp.push(h);return h;},bx=(h,m,w,y,d,px,py,pz,rx=0,rz=0)=>{const q=new THREE.Mesh(new THREE.BoxGeometry(w,y,d),m);q.position.set(px,py,pz);q.rotation.set(rx,0,rz);q.castShadow=true;h.add(q);return q;};
  if(k==="pad"){const h=hold(1);bx(h,gm("pd","#7a5230",.7),.215,.30,.008,-.02,-.14,.045);bx(h,gm("pp","#fbfaf6",.9),.195,.265,.004,-.02,-.15,.051);bx(h,gm("pc","#aab0b5",.35,.7),.08,.03,.014,-.02,-.005,.054);for(let i=0;i<6;i++)bx(h,gm("pl","#8f99a5",.9),.14,.004,.001,-.03,-.07-i*.03,.0535);const r=hold(-1),q=bx(r,gm("pn","#1c3f8f",.4),.009,.14,.009,.01,-.10,.035,.75);q.castShadow=false;}
  else if(k==="doc"){const h=hold(-1);bx(h,gm("dc","#d9b77c",.85),.245,.34,.014,.06,-.16,.04);bx(h,gm("ds","#c8161d",.7),.06,.06,.003,.10,-.24,.049);bx(h,gm("dl","#3a3f46",.9),.12,.008,.002,.03,-.11,.049);bx(h,gm("dl","#3a3f46",.9),.12,.008,.002,.03,-.13,.049);}
  else if(k==="rake"){const h=hold(-1),g=new THREE.Group();g.position.set(0,-.07,.02);g.rotation.x=.30;h.add(g);const p=new THREE.Mesh(new THREE.CylinderGeometry(.014,.016,1.62,8),gm("rs","#b98c56",.7));p.position.y=-.42;p.castShadow=true;g.add(p);bx(g,gm("rh","#2d6f4a",.55),.46,.05,.035,0,-1.22,.01);for(let i=0;i<9;i++)bx(g,gm("rh","#2d6f4a",.55),.012,.13,.012,-.2+i*.05,-1.30,-.03,.45);}}
/* ── 자세 ── */
const Q=new THREE.Quaternion(),Ea=new THREE.Euler(),Wi=new THREE.Quaternion();
function rot(G,n,x,y=0,z=0,ord="XYZ"){const [k,i]=G.bn[n],b=G.b,w=b.W[i].q,p=b.bones[i].p;Q.setFromEuler(Ea.set(x,y,z,ord));if(p>=0)k.quaternion.copy(Wi.copy(b.W[p].q).invert()).multiply(Q).multiply(w);else k.quaternion.copy(Q).multiply(w);}
const bump=(p,c,w)=>{let d=p-c;d=Math.atan2(Math.sin(d),Math.cos(d));return Math.exp(-(d/w)*(d/w));};
const sm=t=>{t=clamp(t);return t*t*(3-2*t);};
/* 속도에 맞는 한 걸음 주기의 길이(왼발에서 다음 왼발까지, 미터) */
export const stride=v=>v<2.7?lerp(.72,2.0,clamp((v-.3)/2.4)):lerp(2.0,3.7,clamp((v-2.7)/5));
export const phase=(v,dt)=>v*dt*PI*2/stride(v);
export function pose(G,k,t=0,a=1,o={}){const kk=k==="walk"||k==="jump"?k:k+(o.seat||""),F=G.bn;if(G.pk!==kk){if(G.pk!==undefined){G.sn=G.sn||{};for(const n in F){const q=F[n][0].quaternion;(G.sn[n]||(G.sn[n]=new THREE.Quaternion())).copy(q);}G.sh=(G.sh||new THREE.Vector3()).copy(F.Hips[0].position);G.st=G.t;}G.pk=kk;}pose0(G,k,t,a,o);const e=G.st===undefined?1:(G.t-G.st)/(k==="jump"?.12:.26);if(e<1&&e>=0){const w=sm(e);for(const n in F){const q=F[n][0].quaternion;_q2.copy(q);q.copy(G.sn[n]).slerp(_q2,w);}F.Hips[0].position.lerpVectors(G.sh,_v2.copy(F.Hips[0].position),w);}}
const _q2=new THREE.Quaternion(),_v2=new THREE.Vector3();
function pose0(G,k,t=0,a=1,o={}){const b=G.b,hy=b.hip.y,F=G.bn;const hp=F.Hips[0].position;const br=Math.sin(G.t*1.5)*.012;let lk=o.look||0,nod=o.nod||0;const A=(s,x,out,el,y=0,hz=0)=>{const n=s>0?"Left":"Right";rot(G,n+"Arm",x,y*s,s*(-b.aA+out),"XZY");rot(G,n+"ForeArm",el,0,hz*s);rot(G,n+"Hand",o.hand||0,0,0);};const Lg=(s,x,kn,an,out=0)=>{const n=s>0?"Left":"Right";rot(G,n+"UpLeg",x,0,s*out);rot(G,n+"Leg",kn);rot(G,n+"Foot",an);};
  rot(G,"LeftShoulder",0);rot(G,"RightShoulder",0);
  if(k==="walk"){const v=o.v===undefined?1.25:o.v,sl=stride(v)/G.scale.y,run=clamp((v-2.7)/1.3),am=clamp(v/.7),TP=PI*2,u0=((t/TP)%1+1)%1,st=lerp(.61,.36,run),S=sl*st,drop=b.hip.y-b.upy;if(!b.sg){const w=n=>b.W[F[n][1]].t,A1=w("LeftUpLeg"),B1=w("LeftLeg"),C1=w("LeftFoot");b.sg=[Math.atan2(B1.z-A1.z,A1.y-B1.y),Math.atan2(C1.z-B1.z,B1.y-C1.y),Math.hypot(B1.z-A1.z,A1.y-B1.y),Math.hypot(C1.z-B1.z,B1.y-C1.y),A1.y,C1.y];}const [a1,a2,ls,lk2,uy,fy]=b.sg;
    const bob=lerp(-Math.cos(u0*TP*2)*.015,Math.cos(u0*TP*2+.6)*.034,run)*am,hyy=hy-lerp(.034,.075,run)*am+bob,H0=uy+(hyy-b.hip.y);
    for(const [s,of] of[[1,0],[-1,.5]]){const u=(u0+of)%1;let z,h=0,fp;if(u<st){const q=u/st;z=S*(lerp(.44,.36,run)-q);fp=q<.16?lerp(-.32,0,q/.16)*(1-run*.9):q>.62?sm((q-.62)/.38)*lerp(.62,.80,run):0;}else{const q=(u-st)/(1-st),e=q*q*(3-2*q),z0=S*(lerp(.44,.36,run)-1),z1=S*lerp(.44,.36,run);z=lerp(z0,z1,lerp(q,e,.75));h=(Math.sin(Math.pow(q,.8)*PI)*lerp(.075,.26,run)+(1-q)*q*.12)*am;fp=q<.35?lerp(lerp(.62,.80,run),.25,q/.35):lerp(.25,-.32*(1-run*.8),sm((q-.35)/.65));}
      fp*=am;const lu=ls,ll=lk2,ah=fy+h+(fp>0?.135*Math.sin(fp):.05*Math.sin(-fp));let dy=H0-ah,r=Math.hypot(z,dy);const mx=(lu+ll)*.9985;if(r>mx)r=mx;const cb=clamp((lu*lu+ll*ll-r*r)/(2*lu*ll),-1,1),kn=PI-Math.acos(cb),al=Math.acos(clamp((lu*lu+r*r-ll*ll)/(2*lu*r),-1,1)),fw=Math.atan2(z,dy)+al,x=a1-fw,X=a2-(fw-kn);Lg(s,x,X-x,clamp(fp-X,-1.2,1.2),.012);
      const ph=(u+.02)*TP,sw=Math.cos(ph)*lerp(.36,.72,run)*am;A(s,sw+.03,lerp(.075,.13,run),-lerp(.24,1.42,run)-Math.max(0,-sw)*lerp(.45,.25,run),0,-lerp(.04,.22,run));}
    const p=u0*TP;hp.set(b.hip.x-Math.sin(p)*.014*am,hyy,b.hip.z);rot(G,"Hips",.015+run*.10,-Math.cos(p)*.085*am,Math.sin(p)*.030*am);rot(G,"Spine02",.015+run*.05,Math.cos(p)*.05*am,-Math.sin(p)*.012);rot(G,"Spine01",0,Math.cos(p)*.07*am,-Math.sin(p)*.012);rot(G,"Spine",br,Math.cos(p)*.05*am,0);rot(G,"neck",0,-Math.cos(p)*.05*am,0);rot(G,"Head",-run*.12+nod,lk,0);if(o.old){rot(G,"Spine02",.20,Math.cos(p)*.04*am,-Math.sin(p)*.02);rot(G,"Spine01",.16,Math.cos(p)*.05*am,-Math.sin(p)*.02);rot(G,"neck",-.16,0,0);rot(G,"Head",-.06,lk+Math.sin(G.t*.7)*.12,0);}}
  else if(k==="bike"){const sc=G.scale.y;if(!b.sg){pose0(G,"walk",0,0,{});}const [a1,a2,ls,lk2,uy,fy]=b.sg,sy=1.005/sc,hz=-.215/sc;hp.set(b.hip.x,sy,b.hip.z+hz);rot(G,"Hips",0,0,0);const H0=uy+(sy-b.hip.y);
    for(const s of[1,-1]){const py=(.29+.165*s*Math.cos(t))/sc,pz=(.165*s*Math.sin(t)+.0)/sc-b.hip.z-hz+.035,q=Math.sin(t)*s,fp=.16-.16*q;let dy=H0-(py+fy+.02),z=pz-.06,r=Math.hypot(z,dy);const mx=(ls+lk2)*.998;if(r>mx)r=mx;const cb=clamp((ls*ls+lk2*lk2-r*r)/(2*ls*lk2),-1,1),kn=PI-Math.acos(cb),al=Math.acos(clamp((ls*ls+r*r-lk2*lk2)/(2*ls*r),-1,1)),fw=Math.atan2(z,dy)+al,x=a1-fw,X=a2-(fw-kn);Lg(s,x,X-x,clamp(fp-X,-1.2,1.2),.02);}
    rot(G,"Spine02",.16);rot(G,"Spine01",.10);rot(G,"Spine",.06+br);rot(G,"neck",-.10,lk*.4);rot(G,"Head",-.12+nod,lk*.6);A(1,-.98,.06,-.34,0,-.10);A(-1,-.98,.06,-.34,0,-.10);}
  else if(k==="jump"){const u=clamp(.5+t*.5),dn=1-u;hp.set(b.hip.x,hy-.03*dn,b.hip.z);rot(G,"Hips",.10,0,0);rot(G,"Spine02",.08);rot(G,"Spine01",.04);rot(G,"Spine",br);rot(G,"neck",0);rot(G,"Head",-.10+nod,lk,0);Lg(1,lerp(-.42,-1.05,u),lerp(.35,1.35,u),lerp(.05,.35,u),.05);Lg(-1,lerp(-.12,.18,u),lerp(.30,.95,u),lerp(.1,.45,u),.05);A(1,lerp(-.25,-1.15,u),.22,-.75);A(-1,lerp(-.2,-.95,u),.26,-.7);}
  else if(k==="sit"||k==="type"||k==="talk"||k==="bus"){const seat=o.seat||.50,sc=G.scale.y;hp.set(b.hip.x,(seat+.10)/sc,b.hip.z);const lean=k==="type"?.10:k==="bus"?-.10:-.04;rot(G,"Hips",0);rot(G,"Spine02",lean);rot(G,"Spine01",.02);rot(G,"Spine",br+.03);rot(G,"neck",.05,lk*.4);rot(G,"Head",(k==="type"?.12:0)+nod,lk*.6);
    const th=clamp(((seat+.10)/sc-(b.hip.y-b.upy)-(b.ll+b.ank))/b.lu,-.5,.5);const up=-(PI/2)+Math.asin(th);Lg(1,up,-up-.02+.05,.0,.10);Lg(-1,up,-up+.02,.0,.10);
    if(k==="type"){const f=Math.sin(G.t*9)*.02;A(1,-.62+f,.10,-1.02-f,0,-.52);A(-1,-.62-f,.10,-1.02+f,0,-.52);}else if(k==="talk"){const w=Math.sin(G.t*2.2);A(1,-.45,.12,-.95,0,-.35);A(-1,-.62-.16*w,.16,-1.25-.25*w,0,-.15);}else{A(1,-.42,.10,-.72,0,-.5);A(-1,-.42,.10,-.72,0,-.5);}}
  else{const w=Math.sin(G.t*.6)*.012;hp.set(b.hip.x+w,hy,b.hip.z);rot(G,"Hips",0,0,0);rot(G,"Spine02",0,0,-w*.8);rot(G,"Spine01",0,0,-w*.8);rot(G,"Spine",br,0,0);rot(G,"neck",0,lk*.4);rot(G,"Head",nod,lk*.6+Math.sin(G.t*.37)*.05,0);Lg(1,-.015,.03,-.015,.03-w);Lg(-1,.0,.03,-.03,.03+w);
    if(k==="wave"){A(1,.04,.12,-.18);const n="Right";rot(G,n+"Arm",-.5,0,b.aA-2.35,"XZY");rot(G,n+"ForeArm",0,0,-.55+Math.sin(G.t*7)*.32);rot(G,n+"Hand",0);}
    else if(k==="hold"){A(1,-.32,.10,-1.35,0,-.55);A(-1,-.38,.12,-1.30,0,-.5);}
    else if(k==="talk2"){const q=Math.sin(G.t*2.1);A(1,.02,.13,-.2);A(-1,-.34-.14*q,.18,-1.25-.28*q,0,-.12);}
    else if(NEW[k]){const T2=G.t,e=sm(t/.42),sq=(d,z1,z2,hz=0)=>{if(!b.sg){pose0(G,"walk",0,0,{});}const [a1,a2,ls,lk2,uy,fy]=b.sg;hp.set(b.hip.x,hy-d,b.hip.z+hz);rot(G,"Hips",0,0,0);const H0=uy-d;for(const s of[1,-1]){const z=(s>0?z1:z2)-hz,fp=s<0&&d>.2?.62*clamp(d/.36):0,ah=fy+(fp>0?.135*Math.sin(fp):0);let dy=H0-ah,r=Math.hypot(z,dy);const mx=(ls+lk2)*.998;if(r>mx)r=mx;const cb=clamp((ls*ls+lk2*lk2-r*r)/(2*ls*lk2),-1,1),kn=PI-Math.acos(cb),al=Math.acos(clamp((ls*ls+r*r-lk2*lk2)/(2*ls*r),-1,1)),fw=Math.atan2(z,dy)+al,x=a1-fw,X=a2-(fw-kn);Lg(s,x,X-x,clamp(fp-X,-1.2,1.2),.07);}};const sp=(a,c,n=0,h=0)=>{rot(G,"Spine02",a*.55,0,0);rot(G,"Spine01",a*.45,0,0);rot(G,"Spine",br+c,0,0);rot(G,"neck",n,lk*.4,0);rot(G,"Head",h+nod,lk*.6,0);};
      if(k==="inspect"){sq(.40*e,.16*e,-.20*e,-.03*e);sp(.50*e,.10*e,-.10*e,(.10+.06*Math.sin(T2*1.7))*e);rot(G,"Head",.10*e,Math.sin(T2*1.1)*.22*e,0);A(1,-.95*e,.10,-.42*e);A(-1,(-1.18+.10*Math.sin(T2*3.1))*e,.05,(-.30-.16*Math.sin(T2*3.1+.8))*e,.12*e);}
      else if(k==="rake"){const q=Math.sin(T2*4.2);sq(.10*e+.02*q,.20*e,-.14*e);sp((.46+.09*q)*e,.08*e,-.12*e,.12*e);rot(G,"Hips",0,.10*q*e,0);A(1,(-1.02-.24*q)*e,.0,(-.42+.26*q)*e,0,-.30*e);A(-1,(-.70-.24*q)*e,.04,(-.62+.26*q)*e,0,-.22*e);}
      else if(k==="write"){sp(.05*e,.02,.06*e,.30*e);A(1,-.40*e,.03,-1.40*e-.16*(1-e),0,-.52*e);A(-1,-.46*e+.012*Math.sin(T2*13),.03,(-1.42+.03*Math.sin(T2*17))*e,0,(-.60+.06*Math.sin(T2*9))*e);}
      else if(k==="give"){const g2=t<.55?sm(t/.55):t>1.5?1-sm((t-1.5)/.5):1;sp(.20*g2,.05*g2,0,.08*g2);A(1,-.98*g2,.02,-.46*g2-.12,0,-.16*g2);A(-1,-.98*g2,.02,-.46*g2-.12,0,-.16*g2);}
      else if(k==="bow"){const g2=t<.5?sm(t/.5):t>1.05?1-sm((t-1.05)/.55):1;sp(.62*g2,.16*g2,.06*g2,.16*g2);A(1,-.30*g2,.03,-.26*g2-.08,0,-.20*g2);A(-1,-.30*g2,.03,-.26*g2-.08,0,-.20*g2);}
      else if(k==="nod"){const q=Math.max(0,Math.sin(T2*2.6));sp(.05*e,.02,.04,.03+.13*q*e);A(1,-.34*e,.0,-.98*e-.1,0,-.62*e);A(-1,-.36*e,.0,-1.00*e-.1,0,-.62*e);}
      else if(k==="think"){sp(.03,.02,.04,.10*e);rot(G,"Head",.10*e,-.16*e+Math.sin(T2*.8)*.06,.07*e);A(1,-.30*e,.02,-1.42*e,0,-.78*e);A(-1,-.62*e,.06,(-2.12+.03*Math.sin(T2*2))*e,0,-.42*e);}
      else if(k==="cheer"){const q=Math.abs(Math.sin(t*5.2))*Math.max(0,1-t/2.2);hp.y=hy+.035*q;sp(-.06*e,-.02,0,-.14*e);A(-1,(-2.62+.16*q)*e,.16,(-.62-.5*q)*e);A(1,-.42*e,.14,(-1.55-.3*q)*e,0,-.2*e);}
      else if(k==="point"){sp(.02,.02,0,0);A(1,.02,.07,-.16);A(-1,-1.42*e,.05,-.08*e-.04);}
      else if(k==="old"){sq(.045,.06,-.05);sp(.34,.06,-.16,-.04+Math.sin(T2*.6)*.04);A(1,-.16+.02*Math.sin(T2*3.3),.05,-.52);A(-1,-.10,.05,-.44+.03*Math.sin(T2*2.9));}}
    else if(k==="phone"){A(1,.0,.12,-.2);A(-1,-.5,.34,-2.25,0,-.5);}
    else{A(1,.02,.07,-.16+br);A(-1,.0,.07,-.2-br);}}
}
export function idle(G,dt){G.t+=dt;G.bt-=dt;if(G.bt<0)G.bt=2.4+Math.random()*3.4;G.u.uBl.value=G.bt<.16?Math.sin(G.bt/.16*PI):0;}
/* ── 증명사진 ── */
let FR=null;const cache=new Map();
export function portrait(R,L,g,tight){const key=JSON.stringify([L,g,tight]);if(cache.has(key))return cache.get(key);
  if(!FR){const s=new THREE.Scene();s.background=new THREE.Color("#aebfce");s.add(new THREE.HemisphereLight("#eef3fa","#8d8378",1.5));const k=new THREE.DirectionalLight("#fff0de",2.5);k.position.set(1.6,2.4,3);s.add(k);const r=new THREE.DirectionalLight("#cfe0ff",1.8);r.position.set(-2.2,2,-1.6);s.add(r);FR={s,c:new THREE.PerspectiveCamera(20,.8,.1,20)};}
  const p=person(L,g,{lod:0}),h=p.scale.y,hd=p.b.hd;pose(p,"stand",0,0,{});p.rotation.y=.26;FR.s.add(p);const y=(hd.eye-.055)*h;p.rotation.y=tight?.12:.26;const yy=tight?(hd.eye-.03)*h:y;FR.c.position.set(0,yy+.03,tight?.88:1.62);FR.c.lookAt(0,yy-(tight?0:.012),0);
  const W=300,H=375,cv=document.createElement("canvas");cv.width=W;cv.height=H;const pr=R.getPixelRatio(),vp=R.getViewport(dummy).clone(),ex=R.toneMappingExposure,old=R.getRenderTarget(),sh=R.shadowMap.enabled;R.setRenderTarget(null);R.toneMappingExposure=1;R.shadowMap.autoUpdate=false;R.setViewport(0,0,W/pr,H/pr);R.setScissor(0,0,W/pr,H/pr);R.setScissorTest(true);R.render(FR.s,FR.c);
  const D=R.domElement;cv.getContext("2d").drawImage(D,0,D.height-H,W,H,0,0,W,H);R.setScissorTest(false);R.setViewport(vp);R.toneMappingExposure=ex;R.setRenderTarget(old);R.shadowMap.autoUpdate=true;FR.s.remove(p);p.mesh.skeleton.dispose();const u=cv.toDataURL("image/jpeg",.9);cache.set(key,u);if(cache.size>90)cache.delete(cache.keys().next().value);return u;}
export const isReady=()=>ready;

/* ── 캐릭터 카드에 넣을 그림: 앞, 비스듬히, 뒤, 얼굴 ── */
export function shots(R,L,g,bg="#232a35"){const s=new THREE.Scene();s.background=new THREE.Color(bg);s.add(new THREE.HemisphereLight("#eef3fa","#4c4a4a",1.25));const k=new THREE.DirectionalLight("#fff1e0",2.7);k.position.set(1.7,2.6,3);s.add(k);for(const x of[-2.4,2.4]){const r=new THREE.DirectionalLight(x<0?"#9fc4ff":"#ffd9b0",2.2);r.position.set(x,2.2,-2.2);s.add(r);}
  const q=person(L,g,{lod:0}),h=q.scale.y,hd=q.b.hd;s.add(q);const c=new THREE.PerspectiveCamera(20,1,.1,30),D=R.domElement,pr=R.getPixelRatio(),vp=R.getViewport(dummy).clone(),ex=R.toneMappingExposure,old=R.getRenderTarget(),out=[];R.setRenderTarget(null);R.toneMappingExposure=1;R.shadowMap.autoUpdate=false;R.setScissorTest(true);
  for(const [ry,W,H,t] of[[.22,380,860,0],[1.25,300,860,0],[Math.PI,300,860,0],[.16,1000,1000,1]]){const z=Math.min(1,D.width/W,D.height/H),w=Math.floor(W*z),y=Math.floor(H*z);q.rotation.y=ry;pose(q,"stand",0,0,{});c.aspect=W/H;if(t){c.fov=20;q.updateMatrixWorld(true);const hn=q.bn.Head||q.bn.head,hx=hn?new THREE.Vector3().setFromMatrixPosition(hn[0].matrixWorld).x+.012:0;c.position.set(hx,(hd.eye-.055)*h,1.1);c.lookAt(hx,(hd.eye-.055)*h,0);}else{c.fov=20;c.position.set(0,.93*h+.02,5.55*h);c.lookAt(0,.865*h,0);}c.updateProjectionMatrix();R.setViewport(0,0,w/pr,y/pr);R.setScissor(0,0,w/pr,y/pr);R.render(s,c);const v=document.createElement("canvas");v.width=w;v.height=y;v.getContext("2d").drawImage(D,0,D.height-y,w,y,0,0,w,y);out.push(v);}
  R.setScissorTest(false);R.setViewport(vp);R.toneMappingExposure=ex;R.setRenderTarget(old);R.shadowMap.autoUpdate=true;q.mesh.skeleton.dispose();return out;}
