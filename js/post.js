// Sky, light and the film pipeline: AO, volumetric light, motion blur, bloom, grade.
import * as THREE from 'three';
import { on, U, SKY_GLSL, SUN } from './shared.js';
const TILE = `float hh(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){float s=0.,a=.5;for(int i=0;i<6;i++){s+=a*vn(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s;}`;
export function buildSky(renderer, scene) {
  const mk = disk => new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { sunDir: U.sunDir, storm: U.storm, disk: { value: disk }, uSky: on.sky, time: U.time },
    vertexShader: 'varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.);gl_Position=p.xyww;}',
    fragmentShader: `varying vec3 vD;uniform float disk,uSky,time;${SKY_GLSL}${TILE}
    void main(){vec3 d=normalize(vD);if(uSky<.5){gl_FragColor=vec4(.30,.50,.74,1.);return;}
     float mu=max(dot(d,sunDir),0.),y=max(d.y,0.);vec3 zen=mix(vec3(.085,.165,.34),vec3(.34,.39,.46),storm);
     vec3 c=mix(zen,horizonCol(d),exp(-y*3.6));c+=vec3(1.,.74,.46)*(pow(mu,220.)*3.*(1.-storm*.6)+pow(mu,14.)*.35);
     vec2 p=d.xz/(y+.16)*1.15+vec2(time*.004,0.);float w=fb(p*.7+3.);float cl=fb(p+w*1.3);float den=smoothstep(mix(.47,.25,storm),mix(.78,.7,storm),cl);
     float lit=clamp(.55+(cl-fb(p+w*1.3+sunDir.xz*.22))*3.2,0.,1.4);vec3 cc=mix(vec3(.30,.34,.41),vec3(1.02,.92,.80),lit)+vec3(1.,.62,.32)*pow(mu,8.)*1.3*(1.-den*.6)*(1.-storm*.5);
     c=mix(c,cc,den*.88*smoothstep(.0,.22,d.y));c+=disk*vec3(1.,.8,.55)*smoothstep(.99945,.9998,mu)*70.*(1.-den*.9)*(1.-storm*.97);
     vec3 g=mix(vec3(.10,.085,.06),vec3(.50,.55,.62),storm);c=mix(c,g,smoothstep(.0,-.12,d.y)*(1.-disk));gl_FragColor=vec4(c,1.);}` });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), mk(1)); dome.frustumCulled = false; dome.renderOrder = -1; dome.scale.setScalar(1); scene.add(dome);
  const es = new THREE.Scene(), em = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), mk(0)); em.material.vertexShader = 'varying vec3 vD;void main(){vD=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}'; es.add(em);
  const pm = new THREE.PMREMGenerator(renderer); let rt = null; const bake = () => { const o = pm.fromScene(es, 0, .1, 100); rt?.dispose(); rt = o; scene.environment = on.sky.value > .5 ? rt.texture : null; };
  return { dome, bake, sync() { scene.environment = on.sky.value > .5 ? rt.texture : null; } };
}
const VS = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
const COMMON = `varying vec2 vUv;uniform sampler2D tDepth;uniform mat4 iVP;uniform vec3 cam;uniform vec2 res;uniform float frame;
vec3 wp(vec2 uv,float d){vec4 p=iVP*vec4(uv*2.-1.,d*2.-1.,1.);return p.xyz/p.w;}float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}`;
export class Film {
  constructor(renderer, sun) {
    this.r = renderer; this.sun = sun; this.scene = new THREE.Scene(); this.cam = new THREE.Camera(); this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.scene.add(this.quad);
    this.S = { tDepth: { value: null }, iVP: { value: new THREE.Matrix4() }, cam: { value: new THREE.Vector3() }, res: { value: new THREE.Vector2() }, frame: { value: 0 } }; const S = this.S;
    const mk = (fs, u) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false });
    this.ao = mk(COMMON + `uniform float pix;
      // rebuild position at the exact texel the depth came from, or half-res sampling bands
      vec3 gp(vec2 u){u=(floor(u*res)+.5)/res;return wp(u,texture2D(tDepth,u).x);}
      void main(){vec2 uv=(floor(vUv*res)+.5)/res;float d=texture2D(tDepth,uv).x;if(d>=1.){gl_FragColor=vec4(1.);return;}vec3 p=wp(uv,d);float dist=length(p);
      vec2 e=1./res;vec3 r1=gp(uv+vec2(e.x,0))-p,r2=p-gp(uv-vec2(e.x,0)),u1=gp(uv+vec2(0,e.y))-p,u2=p-gp(uv-vec2(0,e.y));
      vec3 n=normalize(cross(dot(r1,r1)<dot(r2,r2)?r1:r2,dot(u1,u1)<dot(u2,u2)?u1:u2));float R=mix(.75,1.9,smoothstep(8.,60.,dist)),rad=min(R*pix/dist,.12);float a=ign(gl_FragCoord.xy)*6.283,o=0.;
      for(int i=0;i<14;i++){float k=(float(i)+.5)/14.,an=a+float(i)*2.4;vec3 v=gp(uv+vec2(cos(an)*res.y/res.x,sin(an))*rad*k)-p;float l=dot(v,v);o+=max(0.,dot(v,n)-.012-dist*.0012)/(l+.02)*smoothstep(R*R*1.6,R*R*.3,l);}
      gl_FragColor=vec4(clamp(1.-o*.105*R*1.5,.12,1.));}`, { ...S, pix: this.pix = { value: 1 } });
    this.vol = mk(COMMON + SKY_GLSL + `
#include <packing>
      uniform sampler2D tSh;uniform mat4 shM;uniform float uVol,uSh,fogK,time;uniform vec3 sunCol;float vh(vec3 p){vec3 q=fract(p*.1031);q+=dot(q,q.zyx+31.32);return fract((q.x+q.y)*q.z);}
      float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(vh(i),vh(i+vec3(1,0,0)),f.x),mix(vh(i+vec3(0,1,0)),vh(i+vec3(1,1,0)),f.x),f.y),mix(mix(vh(i+vec3(0,0,1)),vh(i+vec3(1,0,1)),f.x),mix(vh(i+vec3(0,1,1)),vh(i+vec3(1,1,1)),f.x),f.y),f.z);}
      void main(){float d=texture2D(tDepth,vUv).x;vec3 p=wp(vUv,min(d,.99999)),v=p;float dist=length(v);v/=dist;bool sky=d>=1.;
       float sig=fogK;float tr=sky?1.:exp(-max(dist-12.,0.)*sig*(.55+.45*uVol));vec3 L=horizonCol(vec3(v.x,abs(v.y)*.35,v.z))*mix(.86,.95,storm)*(1.-tr);
       if(uVol>.5){float mu=dot(v,sunDir);float ph=.018+.16*pow(max(mu,0.),3.)+.62*pow(max(mu,0.),26.);float m=min(dist,82.),st=m/22.,t=st*ign(gl_FragCoord.xy+frame*5.588),s=0.;
        for(int i=0;i<22;i++){vec3 q=cam+v*t;vec4 c=shM*vec4(q,1.);c.xyz/=c.w;float lit=1.;if(uSh>.5&&all(greaterThan(c.xy,vec2(0.)))&&all(lessThan(c.xy,vec2(1.))))lit=step(c.z-.0008,unpackRGBAToDepth(texture2D(tSh,c.xy)));
         float den=.55+.9*vn(q*vec3(.09,.16,.09)+vec3(time*.12,0.,time*.05));s+=lit*den*exp(-t*.012);t+=st;}
        L+=sunCol*ph*s*st*.014*(1.-storm*.35);}
       gl_FragColor=vec4(L,tr);}`, { ...S, tSh: this.tSh = { value: null }, shM: { value: sun.shadow.matrix }, uVol: on.vol, uSh: on.shadow, fogK: this.fogK = { value: .002 }, time: U.time, sunCol: U.sunCol, sunDir: U.sunDir, storm: U.storm });
    this.comp = mk(COMMON + `uniform sampler2D tCol,tAo,tVol;uniform float uAo;float ld(float d){return 1./(1.0003-d);}
      void main(){float d=ld(texture2D(tDepth,vUv).x);vec3 c=texture2D(tCol,vUv).rgb;float a=0.,w=0.;vec4 v=vec4(0.);vec2 e=2./res;
       for(int y=-2;y<=1;y++)for(int x=-2;x<=1;x++){vec2 q=vUv+(vec2(x,y)+.5)*e;float k=1./(.02+abs(ld(texture2D(tDepth,q).x)-d)/d);a+=texture2D(tAo,q).r*k;v+=texture2D(tVol,q)*k;w+=k;}
       a/=w;v/=w;float lum=dot(c,vec3(.3,.6,.1));a=mix(1.,mix(a,1.,smoothstep(.8,3.5,lum)*.6),uAo);gl_FragColor=vec4(min(c*mix(vec3(a),vec3(1.),vec3(.06,.04,.02))*v.a+v.rgb,vec3(60.)),1.);}`, { ...S, tCol: { value: null }, tAo: { value: null }, tVol: { value: null }, uAo: on.ao });
    this.mb = mk(COMMON + `uniform sampler2D tCol;uniform mat4 pVP,carI,carP;uniform float k;float ld(float d){return 1./(1.0003-d);}
      void main(){float d=texture2D(tDepth,vUv).x;vec3 p=wp(vUv,d);vec3 l=(carI*vec4(p,1.)).xyz;bool isCar=abs(l.x)<1.2&&abs(l.z)<2.6&&l.y>-.42&&l.y<1.75;
       vec4 q=isCar?carP*vec4(l,1.):pVP*vec4(p,1.);vec2 v=(vUv-(q.xy/q.w*.5+.5))*k;float m=length(v);v*=min(1.,.045/max(m,1e-5));if(m*res.x<.6){gl_FragColor=texture2D(tCol,vUv);return;}
       float z=ld(d),w=0.,j=ign(gl_FragCoord.xy+frame*3.1);vec3 c=vec3(0.);for(int i=0;i<14;i++){vec2 u=vUv-v*((float(i)+j)/14.-.5);float a=isCar?1.:smoothstep(.45,.75,ld(texture2D(tDepth,u).x)/z)+.001;c+=texture2D(tCol,u).rgb*a;w+=a;}gl_FragColor=vec4(c/w,1.);}`, { ...S, tCol: { value: null }, pVP: { value: new THREE.Matrix4() }, carI: { value: new THREE.Matrix4() }, carP: { value: new THREE.Matrix4() }, k: { value: 1 } });
    this.down = mk(`varying vec2 vUv;uniform sampler2D t;uniform vec2 e;uniform float first;void main(){vec3 c=texture2D(t,vUv).rgb*.25;for(int i=0;i<4;i++){vec2 o=vec2(i<2?-1.:1.,(i==0||i==2)?-1.:1.);c+=texture2D(t,vUv+o*e).rgb*.125;c+=texture2D(t,vUv+o*e*2.).rgb*.0625;}if(first>.5)c=min(c,vec3(14.));gl_FragColor=vec4(c,1.);}`, { t: { value: null }, e: { value: new THREE.Vector2() }, first: { value: 0 } });
    this.up = mk(`varying vec2 vUv;uniform sampler2D t,b;uniform vec2 e;void main(){vec3 c=vec3(0.);for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++)c+=texture2D(t,vUv+vec2(x,y)*e).rgb*(x==0?2.:1.)*(y==0?2.:1.)/16.;gl_FragColor=vec4(mix(texture2D(b,vUv).rgb,c,.62),1.);}`, { t: { value: null }, b: { value: null }, e: { value: new THREE.Vector2() } });
    this.fin = mk(`varying vec2 vUv;uniform sampler2D t,tB;uniform float uG,exposure,time,cold,aspect,fade;uniform vec2 e;${TILE}
      vec3 aces(vec3 v){v=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*v;vec3 a=v*(v+.0245786)-.000090537,b=v*(.983729*v+.432951)+.238081;return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*(a/b),0.,1.);}
      void main(){vec2 c0=vUv-.5;float r2=dot(c0*vec2(aspect,1.),c0*vec2(aspect,1.));vec2 ca=c0*r2*.0035*uG;vec3 c=vec3(texture2D(t,vUv+ca).r,texture2D(t,vUv).g,texture2D(t,vUv-ca).b);
       vec3 n=(texture2D(t,vUv+vec2(e.x,0)).rgb+texture2D(t,vUv-vec2(e.x,0)).rgb+texture2D(t,vUv+vec2(0,e.y)).rgb+texture2D(t,vUv-vec2(0,e.y)).rgb)*.25;c=max(c+clamp(c-n,-.25,.25)*.45*uG,0.);
       if(uG>.5){c=mix(c,texture2D(tB,vUv).rgb,.13);c*=exposure*(1.-smoothstep(.12,1.1,r2)*.55);c=aces(c*1.45);
        float l=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(l),c,mix(.96,.86,cold));vec3 sh=mix(vec3(.93,1.,1.08),vec3(.92,.99,1.10),cold),hi=vec3(1.06,1.005,.92);c*=mix(sh,hi,smoothstep(.05,.75,l));c=mix(c,c*c*(3.-2.*c),.22);}
       else c=clamp(c*exposure*.9,0.,1.);
       c=mix(c*12.92,1.055*pow(max(c,1e-5),vec3(1./2.4))-.055,step(.0031308,c));c+=(hh(gl_FragCoord.xy+fract(time)*917.)-.5)*mix(.004,.032,uG);gl_FragColor=vec4(c*fade,1.);}`, { t: { value: null }, tB: { value: null }, uG: on.grade, exposure: this.exposure = { value: 1 }, time: U.time, cold: this.cold = { value: 0 }, aspect: { value: 1 }, e: { value: new THREE.Vector2() }, fade: this.fade = { value: 1 } });
  }
  size(w, h, samples) { this.w = w; this.h = h; for (const k of ['main', 'aoT', 'volT', 'a', 'b']) this[k]?.dispose(); this.dn?.forEach(x => x.dispose()); this.upT?.forEach(x => x.dispose()); this.main?.depthTexture?.dispose();
    const T = (w, h, o = {}) => new THREE.WebGLRenderTarget(Math.max(1, w | 0), Math.max(1, h | 0), { type: THREE.HalfFloatType, depthBuffer: false, ...o });
    this.main = T(w, h, { samples, depthBuffer: true }); this.main.depthTexture = new THREE.DepthTexture(w | 0, h | 0, THREE.UnsignedIntType); this.main.depthTexture.minFilter = this.main.depthTexture.magFilter = THREE.NearestFilter;
    this.aoT = T(w / 2, h / 2); this.volT = T(w / 2, h / 2); this.a = T(w, h); this.b = T(w, h); this.dn = []; this.upT = []; for (let i = 1; i <= 6; i++) { this.dn.push(T(w >> i, h >> i)); this.upT.push(T(w >> i, h >> i)); } this.S.res.value.set(w, h); }
  pass(m, to) { this.quad.material = m; this.r.setRenderTarget(to); this.r.render(this.scene, this.cam); }
  render(camera, car, dt, target = null) { // depth is rebuilt relative to the camera: far from the origin, world-space floats would band
    const S = this.S, VP = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), rot = camera.matrixWorldInverse.clone().setPosition(0, 0, 0), toW = new THREE.Matrix4().makeTranslation(camera.position); S.iVP.value.multiplyMatrices(camera.projectionMatrix, rot).invert(); S.cam.value.copy(camera.position); S.tDepth.value = this.main.depthTexture; S.frame.value = (S.frame.value + 1) % 8; this.pix.value = camera.projectionMatrix.elements[5] * .5; this.tSh.value = this.sun.shadow.map?.texture || null;
    if (on.ao.value > .5) this.pass(this.ao, this.aoT); this.pass(this.vol, this.volT); const c = this.comp.uniforms; c.tCol.value = this.main.texture; c.tAo.value = this.aoT.texture; c.tVol.value = this.volT.texture; this.pass(this.comp, this.a); let out = this.a;
    const m = this.mb.uniforms; if (on.blur.value > .5 && this.prev && !this.cut) { m.tCol.value = this.a.texture; m.pVP.value.copy(this.prev).multiply(toW); m.carI.value.copy(car).invert().multiply(toW); m.carP.value.copy(this.prev).multiply(this.prevCar); m.k.value = Math.min(1.4, .0125 / Math.max(dt, .002)); this.pass(this.mb, this.b); out = this.b; } this.prev = VP; this.prevCar = car.clone(); this.cut = false;
    const f = this.fin.uniforms; if (on.grade.value > .5) { let s = out; this.dn.forEach((d, i) => { const u = this.down.uniforms; u.t.value = s.texture; u.e.value.set(1 / s.width, 1 / s.height); u.first.value = i ? 0 : 1; this.pass(this.down, d); s = d; }); for (let i = 4; i >= 0; i--) { const u = this.up.uniforms; u.t.value = s.texture; u.b.value = this.dn[i].texture; u.e.value.set(1 / s.width, 1 / s.height); this.pass(this.up, this.upT[i]); s = this.upT[i]; } f.tB.value = s.texture; }
    f.t.value = out.texture; f.e.value.set(1 / this.w, 1 / this.h); f.aspect.value = this.w / this.h; this.pass(this.fin, target); this.r.setRenderTarget(null); }
}
