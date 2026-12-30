import * as THREE from 'three';
import { cx, dcx, heightAt, noise, fbm, puddles, LEN, T0, T1, smooth, ridged } from './track.js';
import { on, U, NOISE_GLSL } from './shared.js';
export const CH = 40; // chunk length in metres

export function terrainMaterial(tex, trail) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { tMudA: { value: tex.mud.a }, tMudN: { value: tex.mud.n }, tFlA: { value: tex.floor.a }, tFlN: { value: tex.floor.n }, tSnA: { value: tex.snow.a }, tSnN: { value: tex.snow.n }, tRkA: { value: tex.rock.a }, tRkN: { value: tex.rock.n }, tTrail: { value: trail }, uNoise: on.noise, uNorm: on.normal, uRough: on.rough, uSss: on.sss, sunDir: U.sunDir });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 road;varying vec3 vRoad;varying vec3 vW;varying vec3 vNw;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRoad=road;vW=position;vNw=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vRoad,vW,vNw;uniform sampler2D tMudA,tMudN,tFlA,tFlN,tSnA,tSnN,tRkA,tRkN,tTrail;uniform float uNoise,uNorm,uRough,uSss;uniform vec3 sunDir;
      ${NOISE_GLSL}
      float gR,gAo,gSnow;vec3 gN;
      void lay(sampler2D ta,sampler2D tn,vec2 p,float s,out vec4 a,out vec4 n){
        vec2 q=mat2(.8,.6,-.6,.8)*p;float k=smoothstep(.35,.65,n3(vec3(p*.13,2.)));
        a=mix(texture2D(ta,p*s),texture2D(ta,q*s*.73+.4),k);vec4 n1=texture2D(tn,p*s),n2=texture2D(tn,q*s*.73+.4);
        n1.xy=n1.xy*2.-1.;n2.xy=mat2(.8,-.6,.6,.8)*(n2.xy*2.-1.);n=mix(n1,n2,k);}`)
      .replace('#include <map_fragment>', `
      {
        vec3 Ng=normalize(vNw);float ad=abs(vRoad.x),t=vRoad.y,dist=length(vViewPosition);
        float mac=f3(vec3(vW.xz*.045,1.)),mid=f3(vec3(vW.xz*.42,4.));
        vec4 mA,mN,fA,fN,sA,sN,rA,rN;
        lay(tMudA,tMudN,vW.xz,.36,mA,mN);lay(tFlA,tFlN,vW.xz,.33,fA,fN);lay(tSnA,tSnN,vW.xz,.21,sA,sN);
        bool steep=abs(Ng.x)>abs(Ng.z);lay(tRkA,tRkN,steep?vW.zy:vW.xy,.16,rA,rN);
        float wRoad=1.-smoothstep(3.0,5.6,ad+(mid-.5)*4.2+(mac-.5)*2.);
        wRoad=smoothstep(.25,.75,wRoad+(mA.a-fA.a)*.45);
        float wRock=smoothstep(.80,.62,Ng.y+(mac-.5)*.22);
        float snowT=smoothstep(1180.,1590.,t+(mac-.5)*620.+(mid-.5)*260.-wRoad*90.);
        snowT=max(snowT,smoothstep(900.,1500.,vW.y*2.2+(mac-.5)*300.+max(ad-150.,0.)*1.3-500.));
        float wSnow=smoothstep(.35,.65,snowT*1.25+(sA.a-mix(fA.a,mA.a,wRoad))*.45-.05)*smoothstep(.45,.70,Ng.y+(mid-.5)*.2);
        float ruts=exp(-pow((ad-.84)/.42,2.))*wRoad;
        wSnow*=1.-ruts*.62*smoothstep(.40,.62,mid)*(1.-smoothstep(1700.,2150.,t));
        // colour
        vec3 c=mix(fA.rgb*mix(.75,1.35,mac),mA.rgb*mix(.8,1.25,mid)*(1.-ruts*.28),wRoad);
        c=mix(c,vec3(.115,.105,.045)*(.5+fA.a),smoothstep(.52,.72,mac)*(1.-wRoad)*.55);
        c=mix(c,rA.rgb,wRock);
        vec3 snowC=mix(sA.rgb,vec3(.40,.38,.37),ruts*.35*(1.-smoothstep(1900.,2300.,t)));
        c=mix(c,snowC,wSnow);
        vec3 flatC=mix(vec3(.17,.33,.07),vec3(.34,.17,.075),step(ad,4.4));flatC=mix(flatC,vec3(.72,.66,.56),step(1390.,t));
        // surface
        vec4 nn=mix(mix(mix(fN,mN,wRoad),rN,wRock),sN,wSnow);
        float wet=smoothstep(.42,.66,mac*.6+mid*.4+ruts*.12);
        float rMud=mix(mN.z,mN.z*.5+.04,wet);
        gR=mix(mix(mix(fN.z,rMud,wRoad),rN.z,wRock),sN.z,wSnow);
        gAo=nn.w;gSnow=wSnow*uNoise;
        float str=mix(1.05,.75,wSnow)*(1.-.5*smoothstep(25.,140.,dist));
        vec2 nm=nn.xy*str;
        // tyre tracks pressed into the ground
        if(ad<15.5&&dist<62.){vec2 tu=vec2(vRoad.x/32.+.5,t/64.);float tr=texture2D(tTrail,tu).r;
          float gx=texture2D(tTrail,tu+vec2(1./1024.,0.)).r-texture2D(tTrail,tu-vec2(1./1024.,0.)).r;
          float gt=texture2D(tTrail,tu+vec2(0.,1./2048.)).r-texture2D(tTrail,tu-vec2(0.,1./2048.)).r;
          float dep=clamp(tr,0.,1.);nm*=1.-dep*.7;nm+=vec2(gx,-gt)*mix(1.15,1.5,wSnow);
          c=mix(c,c*mix(vec3(.52),vec3(.72,.77,.84),wSnow),dep);gR=mix(gR,mix(.26,.6,wSnow),dep*.75*wRoad);gAo*=1.-dep*.35;}
        gR=mix(.92,gR,uRough);gAo=mix(1.,gAo,uNorm*uNoise);
        nm*=uNorm;gN=normalize(vec3(Ng.x+nm.x,Ng.y,Ng.z+nm.y));
        // forest shade beyond the reach of the shadow map
        float can=vRoad.z*smoothstep(55.,95.,dist);c*=1.-.5*can;
        diffuseColor.rgb=mix(flatC,c,uNoise);
      }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(gR,.07,1.);')
      .replace('#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(gN,0.)).xyz);')
      .replace('#include <emissivemap_fragment>', `
      {vec3 V=normalize(cameraPosition-vW);float wrap=clamp(dot(gN,sunDir)*.5+.5,0.,1.);float back=pow(max(dot(-V,sunDir),0.),3.);
       totalEmissiveRadiance+=gSnow*uSss*(vec3(.10,.19,.34)*wrap*(.55+.45*gAo)+vec3(.34,.20,.10)*back*.4);
       vec3 cell=floor(vW*vec3(70.,8.,70.));float gl=h13(cell);vec3 gd=normalize(vec3(h13(cell+3.),h13(cell+9.),h13(cell+5.))-.5+V*.2);
       totalEmissiveRadiance+=gSnow*uSss*step(.986,gl)*pow(max(dot(gd,normalize(V+sunDir)),0.),24.)*vec3(5.,4.4,3.6)*smoothstep(26.,5.,length(vViewPosition));}`)
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=gAo;reflectedLight.indirectSpecular*=gAo*gAo;reflectedLight.directSpecular*=mix(.4,1.,gAo);');
  };
  return m;
}
const COLS = (() => { const a = []; for (let d = 0; d < 5.5; d += .25) a.push(d); for (let d = 5.5; d < 15; d += .95) a.push(d); for (let d = 15; d <= 62; d += 2.9) a.push(d); return [...a.slice(1).reverse().map(x => -x), ...a]; })();
const canopy = (x, z, d) => smooth(7, 16, Math.abs(d)) * smooth(-.35, .15, fbm(x * .02, z * .02, 2));
function grid(ts, cols, drop) {
  const n = ts.length * cols.length, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), road = new Float32Array(n * 3), idx = [];
  let i = 0; const W = cols.length;
  for (const t of ts) { const c = cx(t), z = -t, sl = Math.sqrt(1 + dcx(t) ** 2);
    for (const d of cols) {
      const x = c + d, e = Math.abs(d) > 62 ? 4 : .12, h = heightAt(x, z), a = h - heightAt(x + e, z), b = h - heightAt(x, z + e), l = Math.hypot(a, b, e);
      pos.set([x, h - (drop && Math.abs(d) < 63 ? 1.2 : 0), z], i * 3); nor.set([a / l, e / l, b / l], i * 3); road.set([d / sl, t, canopy(x, z, d)], i * 3); i++;
    } }
  for (let r = 0; r < ts.length - 1; r++) for (let k = 0; k < W - 1; k++) { if (drop && cols[k] < 0 && cols[k + 1] > 0) continue; const a = r * W + k, b = a + 1, c = a + W, e = c + 1; idx.push(a, b, c, b, e, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('road', new THREE.BufferAttribute(road, 3)); g.setIndex(idx); g.computeBoundingSphere(); return g;
}
export async function buildTerrain(scene, mat, tick) {
  const n = Math.ceil((T1 - T0) / CH);
  for (let i = 0; i < n; i++) {
    const ts = []; for (let k = 0; k <= CH * 2; k++) ts.push(T0 + i * CH + k * .5);
    const m = new THREE.Mesh(grid(ts, COLS), mat); m.receiveShadow = true; scene.add(m); if (i % 5 === 0) await tick(i / n);
  }
  const side = [59, 66, 76, 90, 108, 130, 156, 188, 226, 270, 320, 380, 450, 530, 620, 730, 860, 1010, 1200], ts = []; for (let t = -500; t <= 4200; t += 14) ts.push(t);
  const far = new THREE.Mesh(grid(ts, [...side.slice().reverse().map(x => -x), ...side], true), mat); scene.add(far);
  // ground beyond the end of the detailed trail
  const capCols = []; for (let d = -62; d <= 62; d += 4) capCols.push(d);
  for (const [a, b] of [[T1, 4200], [-500, T0]]) { const tt = []; for (let t = a; t < b; t += 8) tt.push(t); tt.push(b); scene.add(new THREE.Mesh(grid(tt, capCols), mat)); }
  // mountains on the horizon, carried with the camera
  const g = new THREE.BufferGeometry(), p = [], ix = [], N = 300, R = 34;
  for (let r = 0; r <= R; r++) for (let a = 0; a <= N; a++) { const an = a / N * Math.PI * 2, ra = 1900 + r * 110, x = Math.cos(an) * ra, z = Math.sin(an) * ra, k = Math.sin(r / R * Math.PI); p.push(x, k * (150 + 1050 * ridged(x * .00085 + 20, z * .00085 + 3, 6)) - 160, z); }
  for (let r = 0; r < R; r++) for (let a = 0; a < N; a++) { const i = r * (N + 1) + a; ix.push(i, i + 1, i + N + 1, i + 1, i + N + 2, i + N + 1); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals();
  const mm = new THREE.MeshStandardMaterial({ roughness: .95, side: THREE.DoubleSide });
  mm.onBeforeCompile = s => { s.uniforms.uNoise = on.noise;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP,vNn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP=position;vNn=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vP,vNn;uniform float uNoise;' + NOISE_GLSL).replace('#include <map_fragment>', `float q=f3(vP*.012);float up=abs(normalize(vNn).y);
      float sn=smoothstep(.0,.25,(vP.y-170.)*.0012+up-.62+(q-.5)*.9);diffuseColor.rgb=mix(vec3(.42,.5,.6),mix(vec3(.075,.08,.085)*(.6+q),vec3(.78,.83,.9),sn),uNoise);`); };
  const back = new THREE.Mesh(g, mm); back.frustumCulled = false; scene.add(back);
  return { backdrop: back };
}
export function waterMeshes(scene, reflTex, reflMat) {
  const list = [];
  for (const p of puddles) {
    const N = 26, pos = [], dep = [], ix = [];
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const t = p.t + (j / N * 2 - 1) * p.rt * 1.35, d = p.d + (i / N * 2 - 1) * p.rx * 1.35, x = cx(t) + d; pos.push(x, p.level, -t); dep.push(p.level - heightAt(x, -t)); }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i; ix.push(a, a + 1, a + N + 1, a + 1, a + N + 2, a + N + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('dep', new THREE.Float32BufferAttribute(dep, 1)); g.setIndex(ix);
    const active = { value: 0 };
    const m = new THREE.ShaderMaterial({ transparent: true, uniforms: { tRefl: { value: reflTex }, reflMat: { value: reflMat }, act: active, uRefl: on.refl, uSky: on.sky, uNorm: on.normal, uNoise: on.noise, time: U.time, sunDir: U.sunDir, sunCol: U.sunCol, storm: U.storm, car: WATER.car, wake: WATER.wake },
      vertexShader: 'attribute float dep;varying float vD;varying vec3 vW;varying vec4 vR;uniform mat4 reflMat;void main(){vD=dep;vW=position;vR=reflMat*vec4(position,1.);gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}',
      fragmentShader: `varying float vD;varying vec3 vW;varying vec4 vR;uniform sampler2D tRefl;uniform float act,uRefl,uSky,uNorm,uNoise,time,wake,storm;uniform vec3 sunDir,sunCol,car;${NOISE_GLSL}
      float wv(vec2 p){float r=length(p-car.xz);float w=sin(r*7.-time*13.)*exp(-r*.32)*wake;return n3(vec3(p*2.6,time*.55))*.022+n3(vec3(p*7.,time*.9))*.007+w*.05;}
      void main(){if(vD<-.01)discard;vec3 V=normalize(cameraPosition-vW);float e=.04;float h=wv(vW.xz);
       vec3 n=normalize(vec3((h-wv(vW.xz+vec2(e,0)))*uNorm,e,(h-wv(vW.xz+vec2(0,e)))*uNorm));
       float fr=.03+.97*pow(1.-max(dot(n,V),0.),4.2);
       vec3 R=reflect(-V,n);vec3 sky=mix(vec3(.46,.55,.66),vec3(.16,.27,.46),clamp(R.y*1.3,0.,1.))*mix(.8,1.,storm);
       vec2 ruv=vR.xy/vR.w+n.xz*vec2(.55,.35);vec3 pl=min(texture2D(tRefl,ruv).rgb,vec3(6.));
       vec3 refl=mix(sky,pl,act*uRefl);
       vec3 mud=mix(vec3(.105,.075,.046),vec3(.042,.032,.022),smoothstep(0.,.2,vD));
       vec3 c=mix(mud,refl,clamp(fr*1.25+.06,0.,1.));
       c+=sunCol*pow(max(dot(R,sunDir),0.),420.)*9.*act;
       float a=smoothstep(-.005,.05,vD)*mix(.78,.97,smoothstep(0.,.14,vD)+fr);
       if(uNoise<.5){c=vec3(.12,.36,.52);a=1.;}
       gl_FragColor=vec4(c,clamp(a,0.,1.));}` });
    const mesh = new THREE.Mesh(g, m); mesh.renderOrder = 2; mesh.computeBoundingSphere?.(); scene.add(mesh); list.push({ ...p, mesh, active });
  }
  return list;
}
export const WATER = { car: { value: new THREE.Vector3() }, wake: { value: 0 } };
