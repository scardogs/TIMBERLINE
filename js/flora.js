// Forest, rocks and grass. Near trees are real branch geometry; far trees are pictures of those same trees.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { cx, dcx, heightAt, fbm, noise, rng, smooth, lerp, LEN, T0, T1 } from './track.js';
import { on, U, NOISE_GLSL } from './shared.js';
import { CH } from './terrain.js';

function branchTexture(kind) {
  const S = 1024, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), r = rng(kind + 3); g.lineCap = 'round';
  const needle = (x, y, a, l) => { const k = r(); const col = kind === 0 ? [40 + k * 42, 62 + k * 46, 30 + k * 22] : [58 + k * 46, 80 + k * 44, 40 + k * 24]; if (r() < .035) { col[0] = 122; col[1] = 88; col[2] = 48; }
    g.strokeStyle = `rgb(${col.map(Math.round)})`; g.lineWidth = kind ? 2.6 + r() * 1.2 : 1.7 + r() * 1.1; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.sin(a) * l, y - Math.cos(a) * l); g.stroke(); };
  const twig = (x, y, a, len, w, depth) => { const n = Math.max(4, Math.floor(len / (kind ? 7 : 5))); let px = x, py = y, b = a;
    for (let i = 0; i < n; i++) { const k = i / n; b += (r() - .5) * .07 + (depth ? .012 * Math.sign(-a || 1) : 0); const nx = px + Math.sin(b) * len / n, ny = py - Math.cos(b) * len / n;
      g.strokeStyle = '#4a3524'; g.lineWidth = Math.max(1.4, w * (1 - k)); g.beginPath(); g.moveTo(px, py); g.lineTo(nx, ny); g.stroke();
      if (depth || k > .1) for (const s of [-1, 1]) for (let q = 0; q < 2; q++) if (r() < (kind ? .42 : .72)) needle(nx, ny, b + s * (.55 + r() * .55), (kind ? 74 : 20) * (.55 + r() * .75) * (1 - k * .3));
      if (!depth && i % (kind ? 17 : 10) === 2 && k > .04) for (const s of [-1, 1]) twig(nx, ny, b + s * (.75 + r() * .3), len * (.50 * (1 - k) + .06) * (.75 + r() * .4), 4, 1);
      if (depth === 1 && i % 7 === 3 && len > 90) for (const s of [-1, 1]) twig(nx, ny, b + s * (.6 + r() * .3), len * .34 * (1 - k) + 14, 2.5, 2);
      px = nx; py = ny; } };
  twig(S / 2, S - 6, 0, S * .93, 13, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
class Cards { constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; }
  // a roof-folded, drooping card from o along dir
  add(o, dir, len, wid, droop, fold, shade) {
    const up = new THREE.Vector3(0, 1, 0), side = new THREE.Vector3().crossVectors(dir, up).normalize(), b = this.p.length / 3, rad = new THREE.Vector3(dir.x, 0, dir.z).normalize();
    for (let j = 0; j <= 2; j++) { const k = j / 2; for (let i = -1; i <= 1; i++) {
      const v = o.clone().addScaledVector(dir, len * k).addScaledVector(side, i * wid / 2); v.y -= droop * k * k * len + Math.abs(i) * fold * wid / 2;
      this.p.push(v.x, v.y, v.z); const n = rad.clone().multiplyScalar(.35 + k * .5).addScaledVector(up, .75).addScaledVector(side, i * .4).normalize(); this.n.push(n.x, n.y, n.z);
      this.u.push(i / 2 + .5, k); const s = shade * lerp(.32, 1.08, k); this.c.push(s, s, s); } }
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { const a = b + j * 3 + i; this.i.push(a, a + 1, a + 3, a + 1, a + 4, a + 3); } }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i); return g; } }
function trunk(H, r, bend, seed) { const g = new THREE.CylinderGeometry(.03, r, H, 9, 9, true); g.translate(0, H / 2 - .35, 0); const p = g.attributes.position, u = g.attributes.uv;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = y / H, fl = 1 + .55 * Math.exp(-Math.max(y, 0) * 2.6); p.setX(i, p.getX(i) * fl + Math.sin(k * 3 + seed) * bend * k); p.setZ(i, p.getZ(i) * fl + Math.cos(k * 2.3 + seed) * bend * k); u.setXY(i, u.getX(i) * 2, y * .42); } g.computeVertexNormals(); return g; }
function spruce(seed, H = 17, full = 1) { const r = rng(seed), C = new Cards(); let y = H * .09, a = 0;
  while (y < H - .35) { const k = y / H, L = (Math.pow(1 - k, .82) * 3.5 + .25) * full * (.82 + r() * .3), n = k > .85 ? 4 : 6;
    for (let i = 0; i < n; i++) { a += 6.283 / n + (r() - .5) * .5; const l = L * (.75 + r() * .4), el = lerp(-.12, .75, Math.pow(k, 2.2)); C.add(new THREE.Vector3(0, y + (r() - .5) * .35, 0), new THREE.Vector3(Math.cos(a), el, Math.sin(a)).normalize(), l, l * .74, .30 * (1 - k * .8), .42, lerp(.62, 1.1, k)); }
    y += lerp(.44, .28, k); a += .5; }
  C.add(new THREE.Vector3(0, H - .9, 0), new THREE.Vector3(.05, 1, 0).normalize(), 1.1, .6, 0, 0, 1.1); return { leaf: C.geo(), wood: trunk(H, .2 * H / 17 + .04, .12, seed), H, W: 4.4 * full }; }
function pine(seed) { const H = 19, r = rng(seed), C = new Cards(), woods = [trunk(H, .27, .5, seed)];
  for (let i = 0; i < 40; i++) { const k = .46 + .52 * Math.pow(i / 40, .85), a = i * 2.4 + r(), L = (1 - Math.pow((k - .66) / .42, 2)) * 2.7 * (.6 + r() * .6) + .4, dir = new THREE.Vector3(Math.cos(a), .25 + k * .35, Math.sin(a)).normalize(), o = new THREE.Vector3(Math.sin(k * 3 + seed) * .5 * k, k * H - .35, Math.cos(k * 2.3 + seed) * .5 * k);
    const b = new THREE.CylinderGeometry(.018, .055, L, 4, 1, true); b.translate(0, L / 2, 0); b.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir)); b.translate(o.x, o.y, o.z); woods.push(b);
    for (let j = 0; j < 4; j++) { const q = o.clone().addScaledVector(dir, L * (.45 + j * .17)); const aa = a + (r() - .5) * 2.4; C.add(q, new THREE.Vector3(Math.cos(aa), .35 + r() * .5, Math.sin(aa)).normalize(), 1.35, 1.45, .16, .3, lerp(.7, 1.12, k)); } }
  for (let i = 0; i < 7; i++) { const a = r() * 6.28, L = .5 + r(), b = new THREE.CylinderGeometry(.01, .03, L, 3, 1, true); b.translate(0, L / 2, 0); b.rotateZ(1.3); b.rotateY(a); b.translate(0, 3 + r() * 6, 0); woods.push(b); }
  return { leaf: C.geo(), wood: mergeGeometries(woods), H, W: 4.1 }; }

function leafMaterial(map, isFar) {
  const m = new THREE.MeshStandardMaterial({ map, vertexColors: !isFar, alphaTest: isFar ? .38 : .4, side: THREE.DoubleSide, roughness: .78, alphaToCoverage: true });
  m.onBeforeCompile = s => { Object.assign(s.uniforms, { time: U.time, sunDir: U.sunDir, uSss: on.sss, uNoise: on.noise });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float time;varying vec3 vWp;varying float vH;').replace('#include <begin_vertex>', `#include <begin_vertex>
      vec4 ip=vec4(0.,0.,0.,1.);
      #ifdef USE_INSTANCING
      ip=instanceMatrix*ip;
      #endif
      float sw=sin(time*1.1+ip.x*.3+position.y*.2)*.6+sin(time*2.7+ip.z*.5+position.x*1.3)*.25;transformed.x+=sw*.0045*position.y*position.y*.12;transformed.y+=sin(time*3.1+position.x*2.+position.z*2.+ip.x)*.018*length(position.xz);
      vec4 wq=vec4(transformed,1.);
      #ifdef USE_INSTANCING
      wq=instanceMatrix*wq;
      #endif
      vWp=wq.xyz;vH=position.y;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;varying float vH;uniform vec3 sunDir;uniform float uSss,uNoise;float gSn;' + NOISE_GLSL)
      .replace('#include <map_fragment>', `vec4 tx=texture2D(map,vMapUv);vec2 dx=dFdx(vMapUv*1024.),dy=dFdy(vMapUv*1024.);float lod=max(0.,.5*log2(max(dot(dx,dx),dot(dy,dy))));
        diffuseColor.rgb*=tx.rgb/max(tx.a,.06);diffuseColor.a=clamp(tx.a*(1.+min(lod,5.)*.13),0.,1.);
        float tt=-vWp.z+(n3(vWp*.05)-.5)*420.;gSn=smoothstep(1150.,1700.,tt)*smoothstep(.30,.62,f3(vWp*${isFar ? '1.1' : '2.6'})+.10+smoothstep(1500.,2300.,tt)*.16);`)
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb=mix(diffuseColor.rgb,vec3(.74,.80,.88)*(.55+.45*min(1.,diffuseColor.g*6.)),gSn*.9);')
      .replace('#include <normal_fragment_begin>', 'float faceDirection=1.;vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;')
      .replace('#include <emissivemap_fragment>', 'vec3 Vd=normalize(vWp-cameraPosition);float bk=pow(max(dot(Vd,sunDir),0.),2.5);totalEmissiveRadiance+=uSss*diffuseColor.rgb*vec3(1.5,1.15,.5)*bk*mix(1.25,.45,gSn);'); };
  return m;
}
function barkMaterial(tex, name = 'bark') { const m = new THREE.MeshStandardMaterial({ roughness: .95 });
  m.onBeforeCompile = s => { Object.assign(s.uniforms, { tA: { value: tex[name].a }, tN: { value: tex[name].n }, uNoise: on.noise, uNorm: on.normal });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vU;varying vec3 vWp;varying vec3 vNo;').replace('#include <begin_vertex>', `#include <begin_vertex>
      vU=uv;vec4 wq=vec4(position,1.);
      #ifdef USE_INSTANCING
      wq=instanceMatrix*wq;
      #endif
      vWp=wq.xyz;vNo=normal;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vU;varying vec3 vWp;varying vec3 vNo;uniform sampler2D tA,tN;uniform float uNoise,uNorm;' + NOISE_GLSL)
      .replace('#include <map_fragment>', 'vec3 bc=texture2D(tA,vU).rgb;float tt=-vWp.z;float sn=smoothstep(1300.,1800.,tt)*smoothstep(.45,.62,f3(vWp*3.)+vNo.x*.12);diffuseColor.rgb*=mix(vec3(.12,.07,.04),mix(bc*1.25,vec3(.75,.8,.88),sn),uNoise);')
      .replace('#include <normal_fragment_maps>', 'vec2 bn=(texture2D(tN,vU).xy*2.-1.)*uNorm;vec3 tU=normalize(cross(vec3(0.,1.,0.),normal)+1e-4);normal=normalize(normal+tU*bn.x+(viewMatrix*vec4(0.,1.,0.,0.)).xyz*bn.y);'); }; return m; }
export function rockMaterial(tex) { const m = new THREE.MeshStandardMaterial({ roughness: .85 });
  m.onBeforeCompile = s => { Object.assign(s.uniforms, { tA: { value: tex.rock.a }, tN: { value: tex.rock.n }, uNoise: on.noise, uNorm: on.normal });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO,vNo,vWp,vNw;').replace('#include <begin_vertex>', `#include <begin_vertex>
      mat4 iMx=mat4(1.);
      #ifdef USE_INSTANCING
      iMx=instanceMatrix;
      #endif
      vO=position*length(iMx[0].xyz);vNo=normal;vWp=(iMx*vec4(position,1.)).xyz;vNw=normalize(mat3(iMx)*normal);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vO,vNo,vWp,vNw;uniform sampler2D tA,tN;uniform float uNoise,uNorm;float gS;vec2 gB;' + NOISE_GLSL)
      .replace('#include <map_fragment>', `vec3 bw=pow(abs(normalize(vNo)),vec3(4.));bw/=bw.x+bw.y+bw.z;vec3 q=vO*.42;
        vec3 rc=texture2D(tA,q.zy).rgb*bw.x+texture2D(tA,q.xz).rgb*bw.y+texture2D(tA,q.xy).rgb*bw.z;
        gB=((texture2D(tN,q.zy).xy*bw.x+texture2D(tN,q.xz).xy*bw.y+texture2D(tN,q.xy).xy*bw.z)*2.-1.)*uNorm;
        float nz=f3(vWp*2.2);float up=normalize(vNw).y;float ms=smoothstep(.45,.75,up*.6+nz*.6)*(1.-smoothstep(900.,1300.,-vWp.z));
        gS=smoothstep(1150.,1500.,-vWp.z+(nz-.5)*300.)*smoothstep(.35,.6,up+(nz-.5)*.6);
        rc=mix(rc,vec3(.055,.072,.02)*(.5+nz),ms*.7);rc=mix(rc,vec3(.82,.87,.93),gS);diffuseColor.rgb*=mix(vec3(.38,.37,.36),rc*1.15,uNoise);`)
      .replace('#include <normal_fragment_maps>', 'gB*=1.-gS*.8;normal=normalize(normal+vec3(gB,0.)*.9);'); }; return m; }

function impostor(renderer, tree, leafMap, woodMap) {
  const rt = new THREE.WebGLRenderTarget(512, 1024, { type: THREE.HalfFloatType, samples: 4, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4 });
  const s = new THREE.Scene(), w = tree.W, H = tree.H + .4, cam = new THREE.OrthographicCamera(-w, w, H, -.3, .1, 60); cam.position.set(0, 0, 30);
  const lm = new THREE.MeshBasicMaterial({ map: leafMap, vertexColors: true, alphaTest: .35, side: THREE.DoubleSide });
  lm.onBeforeCompile = q => { q.fragmentShader = q.fragmentShader.replace('#include <map_fragment>', 'vec4 tx=texture2D(map,vMapUv);diffuseColor.rgb*=tx.rgb/max(tx.a,.06);diffuseColor.a=min(1.,tx.a*1.5);'); };
  s.add(new THREE.Mesh(tree.leaf, lm), new THREE.Mesh(tree.wood, new THREE.MeshBasicMaterial({ color: 0x3a2c22 })));
  const old = new THREE.Color(); renderer.getClearColor(old); const oa = renderer.getClearAlpha(); renderer.setClearColor(0, 0); renderer.setRenderTarget(rt); renderer.clear(); renderer.render(s, cam); renderer.setRenderTarget(null); renderer.setClearColor(old, oa);
  const C = { p: [], n: [], u: [], i: [] }; for (let k = 0; k < 2; k++) { const a = k * Math.PI / 2, c = Math.cos(a), d = Math.sin(a), b = C.p.length / 3; for (const [x, y] of [[-1, 0], [1, 0], [-1, 1], [1, 1]]) { C.p.push(c * w * x, y * (H + .3) - .3, d * w * x); C.n.push(c * x * .5, .8, d * x * .5 + .2); C.u.push(x * .5 + .5, y); } C.i.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(C.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(C.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(C.u, 2)); g.setIndex(C.i);
  return { geo: g, mat: leafMaterial(rt.texture, true) };
}
function boulder(seed) { const g = new THREE.IcosahedronGeometry(1, 9), p = g.attributes.position, v = new THREE.Vector3(), r = rng(seed), cuts = [...Array(9)].map(() => [new THREE.Vector3(r() - .5, r() - .5, r() - .5).normalize(), .62 + r() * .25]);
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); for (const [n, d] of cuts) { const q = v.dot(n); if (q > d) v.addScaledVector(n, (d - q) * .9); } const k = 1 + fbm(v.x * 1.7 + seed, v.y * 1.7 + v.z * 1.3, 4) * .3; v.multiplyScalar(k); v.y *= .72; p.setXYZ(i, v.x, v.y, v.z); }
  // weld by position so the normals are smooth
  const map = new Map(), nor = new Float32Array(p.count * 3), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), key = i => `${Math.round(p.getX(i) * 1e3)},${Math.round(p.getY(i) * 1e3)},${Math.round(p.getZ(i) * 1e3)}`;
  for (let i = 0; i < p.count; i += 3) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2); const n = b.clone().sub(a).cross(c.clone().sub(a)); for (let j = 0; j < 3; j++) { const k = key(i + j); (map.get(k) || map.set(k, new THREE.Vector3()).get(k)).add(n); } }
  for (let i = 0; i < p.count; i++) { const n = map.get(key(i)).clone().normalize(); nor.set([n.x, n.y, n.z], i * 3); } g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); return g; }
function tuft(seed) { const r = rng(seed), p = [], n = [], c = [], ix = []; for (let i = 0; i < 26; i++) { const a = r() * 6.28, R = r() * .16, h = .22 + r() * .4, l = .08 + r() * .3, b = p.length / 3, x = Math.cos(a) * R, z = Math.sin(a) * R, w = .009 + r() * .006, k = r(); const base = k < .5 ? [.20, .15, .062] : k < .8 ? [.12, .13, .038] : [.27, .205, .10];
    for (let j = 0; j < 3; j++) { const q = j / 2, ww = w * (1 - q * .85), bx = x + Math.cos(a) * l * q * q, bz = z + Math.sin(a) * l * q * q; for (const s of [-1, 1]) { p.push(bx - Math.sin(a) * ww * s, h * q * (1 - q * .12), bz + Math.cos(a) * ww * s); n.push(Math.cos(a) * .3, .95, Math.sin(a) * .3); const f = .3 + q * .9; c.push(base[0] * f, base[1] * f, base[2] * f); } }
    for (let j = 0; j < 2; j++) { const m = b + j * 2; ix.push(m, m + 1, m + 2, m + 1, m + 3, m + 2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(ix); return g; }
function grassMaterial() { const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .8 }); m.onBeforeCompile = s => { Object.assign(s.uniforms, { time: U.time, sunDir: U.sunDir, uSss: on.sss });
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float time;varying vec3 vWp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvec3 ip=instanceMatrix[3].xyz;transformed.x+=sin(time*2.2+ip.x+ip.z*.7)*.09*position.y;vWp=(instanceMatrix*vec4(transformed,1.)).xyz;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 sunDir;uniform float uSss;varying vec3 vWp;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb=mix(diffuseColor.rgb,vec3(.7,.75,.82),smoothstep(1250.,1750.,-vWp.z)*.6);')
    .replace('#include <normal_fragment_begin>', 'float faceDirection=1.;vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=uSss*diffuseColor.rgb*vec3(1.3,1.,.5)*pow(max(dot(normalize(vWp-cameraPosition),sunDir),0.),2.)*.9;'); }; return m; }

export async function buildFlora(scene, renderer, tex, tick) {
  const maps = [branchTexture(0), branchTexture(1)], bark = barkMaterial(tex), leaf = maps.map(m => leafMaterial(m));
  const kinds = [{ ...spruce(11), m: 0 }, { ...spruce(29, 15, .78), m: 0 }, { ...pine(41), m: 1 }, { ...spruce(57, 6.5, .52), m: 0 }];
  kinds.forEach(k => { k.imp = impostor(renderer, k, maps[k.m]); }); await tick(.1);
  const rocks = [boulder(3), boulder(8), boulder(21)], rockMat = rockMaterial(tex), tufts = [tuft(1), tuft(2)], gMat = grassMaterial();
  const boxTree = (() => { const g = [new THREE.CylinderGeometry(.22, .3, 3, 5)]; g[0].translate(0, 1.5, 0); const col = (q, c) => { const n = q.attributes.position.count; q.setAttribute('color', new THREE.Float32BufferAttribute(Array(n).fill(c).flat(), 3)); return q; }; col(g[0], [.16, .07, .03]); [[3.2, 5.5, 5], [2.6, 5, 8.6], [1.8, 4.5, 12]].forEach(([r, h, y], i) => { const c = new THREE.ConeGeometry(r, h, 6); c.translate(0, y, 0); g.push(col(c, [.05 + i * .012, .26 + i * .05, .07])); }); return mergeGeometries(g.map(x => x.toNonIndexed())); })(); boxTree.computeVertexNormals();
  const boxMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 });
  const nCh = Math.ceil((T1 - T0) / CH), chunks = [], colliders = new Map(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3(), col = new THREE.Color();
  const put = (geo, mat, list, shadow, tint) => { if (!list.length) return null; const im = new THREE.InstancedMesh(geo, mat, list.length); list.forEach((o, i) => { im.setMatrixAt(i, o.m); if (tint) im.setColorAt(i, o.c); }); im.castShadow = shadow; im.receiveShadow = true; im.computeBoundingSphere(); scene.add(im); return im; };
  const mat4 = (x, y, z, ry, s, sy = s, tilt = 0) => { E.set(tilt, ry, tilt * .7); Q.setFromEuler(E); V.set(x, y, z); S.set(s, sy, s); return new THREE.Matrix4().compose(V, Q, S); };
  const collide = (x, z, r, y) => { const k = Math.floor(-z / 10); (colliders.get(k) || colliders.set(k, []).get(k)).push({ x, z, r, y }); };
  for (let i = 0; i < nCh; i++) {
    const t0 = T0 + i * CH, r = rng(1000 + i), near = kinds.map(() => []), far = kinds.map(() => []), rk = rocks.map(() => []), tf = tufts.map(() => []);
    for (let t = t0; t < t0 + CH; t += 5) for (let d = -350; d < 350; ) {
      const step = Math.abs(d) < 60 ? 5 : 8.5; const tt = t + r() * 5, dd = d + r() * step; d += step; const sl = Math.sqrt(1 + dcx(tt) ** 2), a = Math.abs(dd) / sl, x = cx(tt) + dd, z = -tt;
      if (a < 6.6 || (Math.abs(d) > 60 && r() < .35)) continue; if (tt > LEN - 70 && tt < LEN + 75 && a < 25) continue; if (tt < 26 && a < 9) continue;
      let dens = .56 + fbm(x * .02, z * .02, 2) * 1.1 - (dd > 0 ? .2 * (1 - smooth(20, 60, a)) : 0); if (a < 11) dens *= .62; if (tt > 1900) dens *= lerp(1, .6, smooth(1900, 2500, tt)); if (r() > dens) continue;
      const h = heightAt(x, z), k = a < 13 && r() < .38 ? 3 : r() < .3 ? 2 : r() < .55 ? 0 : 1, s = (k === 3 ? .5 + r() * .8 : .72 + r() * .55) * (tt > 1900 ? .85 : 1), b = .72 + r() * .5;
      const o = { m: mat4(x, h, z, r() * 6.28, s, s * (.9 + r() * .25), (r() - .5) * .06), c: new THREE.Color(b * (.95 + r() * .18), b, b * (.85 + r() * .15)), a }; (a < 46 ? near : far)[k].push(o); if (a < 30) collide(x, z, k === 3 ? .12 * s : .3 * s, h);
    }
    for (let j = 0; j < 26; j++) { const tt = t0 + r() * CH, sd = r() < .5 ? -1 : 1, big = r() < .14, a = big ? 7 + r() * 24 : 4.6 + r() * r() * 30, s = big ? .8 + r() * 1.5 : .1 + r() * r() * .5, x = cx(tt) + sd * a * Math.sqrt(1 + dcx(tt) ** 2), z = -tt; if (tt > LEN - 70 && tt < LEN + 60 && a < 22) continue; const y = heightAt(x, z); rk[j % 3].push({ m: mat4(x, y + s * .12, z, r() * 6.28, s, s * (.7 + r() * .5), r() * .4), c: col.setScalar(.8 + r() * .5).clone() }); if (s > .42) collide(x, z, s * .85, y); }
    for (let j = 0; j < 620; j++) { const tt = t0 + r() * CH, sd = r() < .5 ? -1 : 1, a = 3.9 + r() * r() * 17, x = cx(tt) + sd * a * Math.sqrt(1 + dcx(tt) ** 2), z = -tt; if (noise(x * .16, z * .16) < -.12 || r() < smooth(1300, 2100, tt) * .8) continue; const s = .6 + r() * .9; tf[j % 2].push({ m: mat4(x, heightAt(x, z) - .02, z, r() * 6.28, s) }); }
    const c = { t: t0 + CH / 2, near: [], imp: [], grass: [], box: [], rock: [] };
    kinds.forEach((k, q) => { c.near.push(put(k.leaf, leaf[k.m], near[q], true, true), put(k.wood, bark, near[q], true)); c.imp.push(put(k.imp.geo, k.imp.mat, near[q], false, true)); const f = put(k.imp.geo, k.imp.mat, far[q], false, true); if (f) (c.far ||= []).push(f); });
    rocks.forEach((g, q) => c.rock.push(put(g, rockMat, rk[q], true, true))); tufts.forEach((g, q) => c.grass.push(put(g, gMat, tf[q], false))); c.box.push(put(boxTree, boxMat, [...near[0], ...near[1], ...near[2], ...near[3].map(o => ({ m: o.m.clone().multiply(new THREE.Matrix4().makeScale(.4, .4, .4)) }))], true));
    for (const k of ['near', 'imp', 'grass', 'box', 'rock']) c[k] = c[k].filter(Boolean); c.far ||= []; chunks.push(c); if (i % 3 === 0) await tick(.1 + .9 * i / nCh);
  }
  const set = (l, v) => { for (const m of l) m.visible = v; };
  return { colliders, rockMat, bark, update(t, q) { const real = on.model.value > .5; for (const c of chunks) { const e = c.t - t, nr = e > -45 && e < q.near; set(c.near, real && nr); set(c.imp, real && !nr && e > -170 && e < 900); set(c.far, real && e > -300 && e < 1300); set(c.box, !real && e > -120 && e < 420); set(c.grass, real && e > -30 && e < q.grass); set(c.rock, e > -60 && e < 230); } },
    reflect(hide) { for (const c of chunks) if (hide) { c.gv = c.grass[0]?.visible; set(c.grass, false); } else set(c.grass, c.gv); } };
}
