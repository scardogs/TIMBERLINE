// Every surface is generated on the GPU at load: albedo + height, then normal + roughness + cavity.
import * as THREE from 'three';
const TILE = /* glsl */`
precision highp float; varying vec2 vUv; uniform int kind; uniform float px; uniform sampler2D src;
float h1(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 h2(vec2 p){return vec2(h1(p+7.3),h1(p+91.7));}
float tn(vec2 p,vec2 per){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);
 return mix(mix(h1(mod(i,per)),h1(mod(i+vec2(1,0),per)),f.x),mix(h1(mod(i+vec2(0,1),per)),h1(mod(i+vec2(1,1),per)),f.x),f.y);}
float tf(vec2 uv,vec2 per,int o){float a=.5,s=0.,w=0.;for(int i=0;i<8;i++){if(i>=o)break;s+=a*tn(uv*per+float(i)*per*3.,per);w+=a;per*=2.;a*=.52;}return s/w;}
float tr(vec2 uv,vec2 per,int o){float a=.5,s=0.,w=0.;for(int i=0;i<8;i++){if(i>=o)break;float n=1.-abs(tn(uv*per,per)*2.-1.);s+=a*n*n;w+=a;per*=2.;a*=.5;}return s/w;}
vec3 vor(vec2 uv,float per){vec2 p=uv*per,i=floor(p),f=fract(p);float a=9.,b=9.;float id=0.;
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),c=mod(i+g,per);vec2 o=g+.15+.7*h2(c)-f;float d=length(o);if(d<a){b=a;a=d;id=h1(c+3.1);}else if(d<b)b=d;}
 return vec3(a,b-a,id);}
void stones(vec2 uv,float per,float amt,vec3 tint,inout vec3 col,inout float h,inout float st){
 vec2 w=uv+(vec2(tn(uv*per*2.,vec2(per*2.)),tn(uv*per*2.+per,vec2(per*2.)))-.5)*.35/per;
 vec3 v=vor(w,per);float r=mix(.16,.44,fract(v.z*17.));if(v.z>amt)return;float m=smoothstep(r,r*.78,v.x);
 float dome=sqrt(max(0.,1.-v.x*v.x/(r*r)));float g=tf(uv,vec2(64.),4);
 col=mix(col,tint*(.55+.7*fract(v.z*53.))*(.6+.8*g),m);h=mix(h,h*.4+.3+dome*.42*r*2.+g*.08,m);st=max(st,m);}
`;
const ALBEDO = TILE + /* glsl */`
void needles(vec2 uv,float per,float len,float wd,float seed,inout vec3 col,inout float h,float lvl){
 vec2 p=uv*per,i=floor(p),f=fract(p);
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),c=mod(i+g,per)+seed;vec2 o=f-g-h2(c);float a=h1(c+5.)*6.283;
  vec2 q=vec2(dot(o,vec2(cos(a),sin(a))),dot(o,vec2(-sin(a),cos(a))));q.y+=q.x*q.x*(h1(c+8.)-.5)*.8;
  float d=max(abs(q.x)-len,0.)+abs(q.y);float m=smoothstep(wd,wd*.35,d);float k=h1(c+2.);
  vec3 nc=k<.55?vec3(.20,.105,.045):k<.85?vec3(.13,.085,.05):vec3(.085,.10,.035);
  col=mix(col,nc*(.5+.9*h1(c+4.)),m);h=mix(h,lvl+.12*(1.-d/wd),m);}}
void main(){vec2 u=vUv;vec3 c;float h,st=0.;
 if(kind==0){ // mud
  float a=tf(u,vec2(5.),6),b=tr(u+a*.05,vec2(11.),5),g=tf(u,vec2(60.),4);
  h=a*.42+b*.34+g*.16;h=mix(h,smoothstep(.2,.8,h),.5);
  c=mix(vec3(.040,.026,.017),vec3(.150,.100,.064),smoothstep(.22,.75,h));c*=.72+.56*g;
  c=mix(c,vec3(.11,.085,.06),smoothstep(.55,.8,tf(u+.3,vec2(3.),4))*.5);
  stones(u,9.,.22,vec3(.17,.155,.135),c,h,st);stones(u+.37,23.,.32,vec3(.16,.145,.125),c,h,st);stones(u+.71,52.,.3,vec3(.15,.135,.115),c,h,st);
 }else if(kind==1){ // forest floor
  float a=tf(u,vec2(4.),6),g=tf(u,vec2(48.),4);h=a*.4+g*.2;c=mix(vec3(.028,.019,.012),vec3(.085,.056,.034),g);
  for(int k=0;k<5;k++)needles(u,18.+float(k)*7.,.42,.035,float(k)*31.,c,h,.32+float(k)*.05);
  float ms=smoothstep(.50,.64,tf(u+.5,vec2(5.),5));float mg=tf(u,vec2(90.),3);
  vec3 mc=mix(vec3(.030,.042,.012),vec3(.115,.135,.034),mg);c=mix(c,mc,ms*.85);h=mix(h,.42+mg*.4,ms*.8);
  stones(u+.2,7.,.12,vec3(.15,.145,.13),c,h,st);
 }else if(kind==2){ // snow
  float a=tf(u,vec2(4.),5),b=tf(u+a*.04,vec2(13.),5),g=tf(u,vec2(120.),2);h=a*.5+b*.36+g*.07;c=mix(vec3(.70,.77,.87),vec3(.90,.92,.95),smoothstep(.3,.65,h));
 }else if(kind==3){ // rock
  float a=tr(u,vec2(4.,5.),7),b=tf(u,vec2(9.),7);vec3 v=vor(u+(b-.5)*.09,6.);float cr=smoothstep(0.,.07,v.y);
  h=(a*.45+b*.5)*(.55+.45*cr);c=mix(vec3(.060,.057,.053),vec3(.225,.212,.195),b*1.25-.1);c*=.45+.55*cr;c*=.8+.4*v.z;
  c=mix(c,vec3(.20,.20,.12),smoothstep(.6,.72,tf(u+.2,vec2(14.),4))*.45);
 }else{ // bark
  float w=tf(u,vec2(6.,3.),4);float a=tr(u+vec2(w*.10,0.),vec2(9.,2.),6),b=tf(u,vec2(40.,12.),4);
  h=a*.75+b*.25;c=mix(vec3(.026,.019,.014),vec3(.175,.125,.092),h*h*1.3);c=mix(c,vec3(.12,.125,.095),smoothstep(.58,.75,w)*.5);
 }
 gl_FragColor=vec4(c,clamp(h,0.,1.));}`;
const NORMAL = TILE + /* glsl */`
void main(){float e=1./px;float h=texture2D(src,vUv).a;
 float dx=0.,dy=0.;for(int i=1;i<=2;i++){float o=e*float(i);dx+=(texture2D(src,vUv-vec2(o,0)).a-texture2D(src,vUv+vec2(o,0)).a)/float(i);dy+=(texture2D(src,vUv-vec2(0,o)).a-texture2D(src,vUv+vec2(0,o)).a)/float(i);}
 float k=kind==2?9.:kind==0?15.:kind==4?14.:13.;vec3 n=normalize(vec3(dx*k,dy*k,1.));
 float low=textureLod(src,vUv,5.).a;float cav=clamp(1.+(h-low)*1.9,.25,1.);
 float r=kind==0?mix(.16,.86,smoothstep(.28,.62,h)):kind==1?.88:kind==2?.62:kind==3?mix(.92,.66,h):.92;
 gl_FragColor=vec4(n.xy*.5+.5,r,cav);}`;
export function bakeTextures(renderer) {
  const aniso = renderer.capabilities.getMaxAnisotropy(), cam = new THREE.Camera(), scene = new THREE.Scene();
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false; scene.add(quad);
  const vs = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
  const mk = f => new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: f, uniforms: { kind: { value: 0 }, px: { value: 1024 }, src: { value: null } }, depthTest: false, depthWrite: false });
  const ma = mk(ALBEDO), mn = mk(NORMAL), out = {};
  ['mud', 'floor', 'snow', 'rock', 'bark'].forEach((name, kind) => {
    const s = kind === 4 ? 512 : 1024;
    const rt = type => new THREE.WebGLRenderTarget(s, s, { type, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: Math.min(aniso, 8) });
    const A = rt(THREE.HalfFloatType), N = rt(THREE.UnsignedByteType);
    ma.uniforms.kind.value = mn.uniforms.kind.value = kind; mn.uniforms.px.value = s; mn.uniforms.src.value = A.texture;
    quad.material = ma; renderer.setRenderTarget(A); renderer.render(scene, cam);
    quad.material = mn; renderer.setRenderTarget(N); renderer.render(scene, cam);
    out[name] = { a: A.texture, n: N.texture };
  });
  renderer.setRenderTarget(null); return out;
}
