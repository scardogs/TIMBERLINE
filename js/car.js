// The 4x4, modelled in code. Design frame: ground y=0, front is -z. The group origin is the centre of mass (y=.85).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { on, U, NOISE_GLSL } from './shared.js';
export const WHEELS = [[-.80, -1.40], [.80, -1.40], [-.80, 1.36], [.80, 1.36]], RW = .42, CG = .85;
export const dirt = { mud: { value: .35 }, snow: { value: 0 } };

function dirty(m, amt, isWheel) {
  m.onBeforeCompile = s => { Object.assign(s.uniforms, { uMud: dirt.mud, uSnowC: dirt.snow, uNoise: on.noise, uRough: on.rough, uNorm: on.normal });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vL,vLn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvL=position;vLn=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vL,vLn;uniform mat3 normalMatrix;uniform float uMud,uSnowC,uNoise,uRough,uNorm;float gM,gSn;${NOISE_GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
       {float a=f3(vL*5.),b=f3(vL*26.),c=n3(vL*vec3(90.,60.,90.));float yy=${isWheel ? '.35' : 'vL.y'};
        float arch=${isWheel ? '0.' : 'exp(-pow(min(length(vL.zy-vec2(-1.4,.45)),length(vL.zy-vec2(1.36,.45)))/.78,4.))'};
        float lvl=(1.28-yy)*1.05+arch*.55+(a-.5)*1.3+uMud*.9-.75;gM=smoothstep(.12,.55,lvl)*.88;
        float spl=smoothstep(.60,.68,b+uMud*.10+arch*.05-(yy-.8)*.07);gM=max(gM,spl*.95);gM=max(gM,.10+.12*a);gM*=${amt.toFixed(2)}*uNoise;
        vec3 mc=mix(vec3(.085,.058,.037),vec3(.24,.175,.115),b*.7+c*.25);diffuseColor.rgb=mix(diffuseColor.rgb,mc,gM);
        ${isWheel ? 'gSn=smoothstep(.50,.62,b+uSnowC*.12)*uSnowC*uNoise*.8;' : 'gSn=uSnowC*uNoise*smoothstep(.55,.9,normalize(vLn).y+(a-.5)*.5)*smoothstep(.3,.5,a+uSnowC*.22);gSn=max(gSn,uSnowC*uNoise*smoothstep(.62,.7,b)*smoothstep(1.3,.6,yy)*.8);'}
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.82,.87,.93),gSn);}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(.8,mix(mix(roughness,.82,smoothstep(0.,.6,gM)),.7,gSn),uRough);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n{vec3 q=vL*34.;float h0=n3(q);vec3 gd=vec3(n3(q+vec3(.3,0,0)),n3(q+vec3(0,.3,0)),n3(q+vec3(0,0,.3)))-h0;normal=normalize(normal-normalize(normalMatrix*vec3(gd)+1e-5)*length(gd)*(gM*.9+gSn*.5)*uNorm);}');
    if (m.isMeshPhysicalMaterial) s.fragmentShader = s.fragmentShader.replace('#include <clearcoat_normal_fragment_begin>', '#include <clearcoat_normal_fragment_begin>').replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat*=(1.-smoothstep(0.,.35,gM+gSn))*uRough;');
  }; return m; }
const std = o => new THREE.MeshStandardMaterial(o);
export function buildCar() {
  const mats = {
    paint: dirty(new THREE.MeshPhysicalMaterial({ color: 0xb9a57c, roughness: .42, metalness: .0, clearcoat: .9, clearcoatRoughness: .12 }), 1),
    black: dirty(std({ color: 0x15161a, roughness: .62 }), .75), glass: dirty(std({ color: 0x07090b, roughness: .05, metalness: .55 }), .42), metal: dirty(std({ color: 0x8d9196, roughness: .35, metalness: .9 }), .7),
    rubber: dirty(std({ color: 0x121212, roughness: .93 }), .85, true), rim: dirty(std({ color: 0x2b2d30, roughness: .4, metalness: .8 }), .7, true),
    red: std({ color: 0x8c0d0a, roughness: .22, emissive: 0xff1a08, emissiveIntensity: .25 }), amber: std({ color: 0xc85a08, roughness: .25, emissive: 0xff7a10, emissiveIntensity: .1 }), lamp: std({ color: 0xffffff, roughness: .08, metalness: .2, emissive: 0xfff0d0, emissiveIntensity: 2.4 }),
    orange: dirty(std({ color: 0xd2500f, roughness: .55 }), .4), olive: dirty(std({ color: 0x3f4730, roughness: .9 }), .5), tarp: dirty(std({ color: 0x5d2a1c, roughness: .95 }), .4), plate: std({ color: 0xd8dad2, roughness: .4 }),
  };
  const bins = {}, add = (m, g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { g = g.index ? g.toNonIndexed() : g; g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1))); for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k); (bins[m] ||= []).push(g); };
  const box = (w, h, d, r = .02) => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.01, h / 2.01, d / 2.01));
  const cyl = (r, l, n = 24, r2 = r) => new THREE.CylinderGeometry(r, r2, l, n);
  const both = f => { f(-1); f(1); };
  const slab = (shape, width, bevel = .03, taper = 0) => { const g = new THREE.ExtrudeGeometry(shape, { depth: width - bevel * 2, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 4, curveSegments: 20 }); g.translate(0, 0, -(width - bevel * 2) / 2); g.rotateY(-Math.PI / 2); if (taper) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * (1 - Math.max(0, p.getY(i) - 1.22) * taper)); g.computeVertexNormals(); } return g; };
  const poly = (pts, r) => { const s = new THREE.Shape(), n = pts.length; for (let i = 0; i < n; i++) { const p = pts[i], a = pts[(i + n - 1) % n], b = pts[(i + 1) % n], la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]), A = [p[0] + (a[0] - p[0]) / la * r, p[1] + (a[1] - p[1]) / la * r], B = [p[0] + (b[0] - p[0]) / lb * r, p[1] + (b[1] - p[1]) / lb * r]; i ? s.lineTo(...A) : s.moveTo(...A); s.quadraticCurveTo(...p, ...B); } s.closePath(); return s; };
  const tube = (pts, r = .022, closed = false) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), closed, 'catmullrom', .08), pts.length * 10, r, 8, closed);
  // body with real wheel arches
  const b = new THREE.Shape(), arch = z => b.absarc(z, .5, .57, Math.PI - .24, .24, true);
  b.moveTo(-2.14, .66); arch(-1.4); arch(1.36); b.lineTo(2.0, .68); b.lineTo(2.03, 1.22); b.lineTo(-.86, 1.235); b.lineTo(-1.0, 1.225); b.lineTo(-2.06, 1.155); b.lineTo(-2.16, 1.09); b.closePath();
  add('paint', slab(b, 1.72, .035)); const TP = .15;
  add('paint', slab(poly([[2.0, 1.2], [1.93, 1.94], [-.36, 1.95], [-.86, 1.2]], .07), 1.66, .035, TP));
  add('paint', box(.98, .035, .92, .015), 0, 1.215, -1.5, .062); // hood bulge
  const win = pts => { add('black', slab(poly(pts.map(([z, y]) => { const c = pts.reduce((q, p) => [q[0] + p[0] / pts.length, q[1] + p[1] / pts.length], [0, 0]); return [c[0] + (z - c[0]) * 1.07, c[1] + (y - c[1]) * 1.13]; }), .06), 1.672, 0, TP)); add('glass', slab(poly(pts, .05), 1.682, 0, TP)); };
  win([[.22, 1.30], [.22, 1.80], [-.30, 1.80], [-.62, 1.30]]); win([[1.08, 1.30], [1.08, 1.80], [.34, 1.80], [.34, 1.30]]); win([[1.86, 1.30], [1.81, 1.80], [1.20, 1.80], [1.20, 1.30]]);
  const flat = (w, h, r) => { const s = poly([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2 - .03, h / 2], [-w / 2 + .03, h / 2]], r); return new THREE.ExtrudeGeometry(s, { depth: .02, bevelEnabled: false, curveSegments: 10 }); };
  add('black', flat(1.24, .52, .08), 0, 1.57, 1.985, -.094); add('glass', flat(1.16, .45, .06), 0, 1.57, 1.997, -.094);
  add('black', flat(1.42, .70, .08), 0, 1.575, -.660, .585); add('glass', flat(1.35, .63, .06), 0, 1.575, -.675, .585); 
  for (const z of [-.72, .28, 1.14]) add('black', box(1.732, .56, .012, .004), 0, .95, z); add('black', box(1.734, .012, 1.86, .004), 0, .70, .2); add('black', box(1.735, .018, 3.9, .005), 0, 1.075, -.08); // seams and belt trim
  add('black', box(1.30, .60, .012, .004), 0, 1.0, 2.066); add('paint', box(1.27, .57, .03, .02), 0, 1.0, 2.06); // tailgate
  both(s => {
    add('metal', box(.02, .028, .16, .009), s * .872, 1.0, .12); add('metal', box(.02, .028, .16, .009), s * .872, 1.0, .98);
    for (const z of [-1.4, 1.36]) { const g = new THREE.TorusGeometry(.60, .055, 8, 30, Math.PI - .2); g.scale(1, 1, 1.9); g.rotateZ(.1); g.rotateY(Math.PI / 2); add('black', g, s * .845, .5, z); add('black', box(.24, .30, .025, .01), s * .80, .36, z + .60, .12); }
    add('black', box(.17, .05, 1.42, .02), s * .90, .52, -.02); for (const z of [-.5, .45]) add('black', cyl(.02, .3, 8), s * .78, .58, z, 0, 0, s * 1.0);
    add('black', box(.20, .19, .09, .035), s * 1.03, 1.36, -.66, 0, s * -.12); add('black', cyl(.016, .2, 8), s * .92, 1.30, -.64, 0, 0, 1.3); add('glass', box(.165, .155, .012, .005), s * 1.03, 1.36, -.612, 0, s * -.12);
    add('black', box(.13, .34, .03, .015), s * .765, .97, 2.052); add('red', box(.105, .15, .035, .014), s * .765, 1.055, 2.062); add('amber', box(.105, .06, .035, .012), s * .765, .925, 2.062); add('plate', box(.105, .055, .035, .012), s * .765, .855, 2.062);
    add('red', box(.13, .035, .02, .006), s * .62, .60, 2.245);
    add('black', cyl(.145, .05, 32), s * .60, .97, -2.18, Math.PI / 2); add('metal', new THREE.TorusGeometry(.125, .014, 8, 32), s * .60, .97, -2.21); add('lamp', cyl(.112, .03, 28), s * .60, .97, -2.205, Math.PI / 2); add('amber', box(.11, .05, .16, .02), s * .66, 1.19, -1.98, .06);
    add('metal', cyl(.012, .06, 10), s * .52, 1.30, 2.05, Math.PI / 2);
  });
  add('black', box(1.0, .30, .05, .03), 0, .97, -2.17); for (let i = 0; i < 6; i++) add('metal', box(.86, .012, .03, .005), 0, .87 + i * .041, -2.195);
  add('black', box(1.76, .20, .20, .045), 0, .61, 2.14); add('metal', box(1.0, .012, .15, .004), 0, .715, 2.15); add('metal', cyl(.035, .1, 14), 0, .50, 2.25); add('metal', new THREE.SphereGeometry(.035, 14, 10), 0, .57, 2.27); both(s => add('orange', new THREE.TorusGeometry(.045, .014, 8, 18), s * .42, .53, 2.25, 0, 1.57));
  add('black', box(1.78, .22, .22, .05), 0, .62, -2.24); add('metal', cyl(.07, .42, 20), 0, .70, -2.30, 0, 0, Math.PI / 2); add('black', tube([[-.5, .66, -2.32], [-.47, 1.0, -2.36], [-.38, 1.12, -2.34], [.38, 1.12, -2.34], [.47, 1.0, -2.36], [.5, .66, -2.32]], .03));
  add('black', box(1.06, .22, 3.6, .05), 0, .58, 0); both(s => add('black', cyl(.05, 1.4, 12), 0, .42, s * 1.38, 0, 0, Math.PI / 2)); add('metal', cyl(.032, .5, 14), .62, .47, 1.96, 1.45);
  add('plate', box(.36, .115, .012, .004), -.44, .81, 2.082); add('black', tube([[.86, 1.1, -1.05], [.90, 1.22, -.98], [.86, 1.55, -.72], [.80, 1.86, -.48], [.79, 2.04, -.44]], .035)); add('black', box(.09, .13, .13, .03), .79, 2.10, -.46);
  // roof rack and expedition cargo
  const rk = 2.075; both(s => { add('black', tube([[s * .70, rk, -.32], [s * .70, rk, 1.86]], .02)); add('black', tube([[s * .72, rk + .13, -.32], [s * .72, rk + .13, 1.86]], .017)); for (let z = -.3; z < 1.9; z += .43) { add('black', cyl(.012, .14, 8), s * .71, rk + .065, z); } for (const z of [-.2, .75, 1.7]) add('black', box(.05, .14, .06, .01), s * .70, 2.0, z); });
  for (let z = -.32; z < 1.9; z += .242) add('black', box(1.4, .02, .045, .008), 0, rk, z); for (const z of [-.33, 1.87]) { add('black', tube([[-.72, rk + .13, z], [.72, rk + .13, z]], .017)); for (const x of [-.36, 0, .36]) add('black', cyl(.011, .14, 8), x, rk + .065, z); }
  add('black', box(1.12, .07, .06, .02), 0, 2.10, -.42); for (let i = 0; i < 9; i++) add('lamp', cyl(.026, .012, 12), -.48 + i * .12, 2.10, -.452, Math.PI / 2);
  add('black', box(.62, .24, .72, .035), .32, rk + .135, 1.36); add('metal', box(.64, .02, .05, .006), .32, rk + .20, 1.2); add('metal', box(.64, .02, .05, .006), .32, rk + .20, 1.52);
  add('olive', box(.50, .25, .62, .09), -.36, rk + .135, 1.42); both(s => add('black', box(.52, .26, .035, .012), -.36, rk + .137, 1.42 + s * .16)); for (const x of [-.52, -.30]) { add('olive', box(.17, .38, .30, .04), x, rk + .20, .86); add('black', cyl(.025, .05, 10), x, rk + .41, .78); }
  add('orange', box(.62, .28, .46, .03), .30, rk + .155, .72); add('plate', box(.624, .05, .464, .01), .30, rk + .20, .72); add('tarp', box(1.2, .2, .62, .09), 0, rk + .115, .10); both(s => add('black', box(1.21, .21, .03, .012), 0, rk + .118, .10 + s * .18));
  add('black', cyl(.006, 1.5, 6, .012), -.76, 1.9, -.9, -.08);
  // wheel
  const wheel = () => { const L = [], push = (m, g) => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); L.push([m, g]); };
    const prof = [[.235, -.115], [.30, -.142], [.36, -.140], [.392, -.120], [.402, -.08], [.402, .08], [.392, .120], [.36, .140], [.30, .142], [.235, .115]].map(p => new THREE.Vector2(...p)); const t = new THREE.LatheGeometry(prof, 48); t.rotateZ(Math.PI / 2); push('rubber', t);
    const N = 24; for (let i = 0; i < N; i++) for (const [x, w, off, sk, h] of [[-.105, .075, 0, .25, .03], [-.032, .055, .5, -.35, .024], [.032, .055, 0, .35, .024], [.105, .075, .5, -.25, .03]]) { const g = box(w, h, .058, .006); g.rotateY(sk); g.translate(x, .406, 0); g.rotateX((i + off) / N * Math.PI * 2); push('rubber', g); }
    for (let i = 0; i < N; i++) both(s => { const g = box(.022, .055, .034, .006); g.translate(s * .137, .362, 0); g.rotateX(i / N * Math.PI * 2); push('rubber', g); });
    const barrel = cyl(.24, .23, 36); barrel.rotateZ(Math.PI / 2); push('rim', barrel); both(s => { const r = new THREE.TorusGeometry(.232, .014, 8, 40); r.rotateY(Math.PI / 2); r.translate(s * .117, 0, 0); push('metal', r); const d = new THREE.CircleGeometry(.215, 32); d.rotateY(s * Math.PI / 2); d.translate(s * .1165, 0, 0); push('black', d);
      for (let i = 0; i < 8; i++) { const g = box(.03, .17, .05, .012); g.translate(s * .122, .125, 0); g.rotateX(i / 8 * Math.PI * 2); push('rim', g); const q = box(.02, .022, .022, .006); q.translate(s * .13, .075, 0); q.rotateX((i + .5) / 8 * Math.PI * 2); push('metal', q); } const h = cyl(.055, .04, 20); h.rotateZ(Math.PI / 2); h.translate(s * .13, 0, 0); push('rim', h); }); return L; };
  const W = {}; wheel().forEach(([m, g]) => (W[m] ||= []).push(g)); for (const k in W) W[k] = mergeGeometries(W[k]);
  for (const k in W) { const g = W[k].clone(); g.scale(.96, .96, .96); g.rotateY(Math.PI / 2); g.translate(.16, 1.13, 2.24); (bins[k] ||= []).push(g); } add('black', box(.3, .3, .1, .02), .16, 1.13, 2.1);
  const group = new THREE.Group(), body = new THREE.Group(), real = new THREE.Group(); real.position.y = -CG; body.add(real); group.add(body);
  for (const k in bins) { const m = new THREE.Mesh(mergeGeometries(bins[k]), mats[k]); m.castShadow = m.receiveShadow = true; real.add(m); }
  const wheels = WHEELS.map(([x, z]) => { const st = new THREE.Group(), sp = new THREE.Group(); for (const k in W) { const m = new THREE.Mesh(W[k], mats[k]); m.castShadow = m.receiveShadow = true; sp.add(m); } st.add(sp); st.position.set(x, -.43, z); group.add(st); return { st, sp }; });
  // the "before" truck: plain boxes
  const toy = new THREE.Group(); toy.position.y = -CG; const T = (c, w, h, d, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), std({ color: c, roughness: 1, flatShading: true })); m.position.set(x, y, z); m.castShadow = true; toy.add(m); };
  T(0xf0a030, 1.8, .6, 4.2, 0, .95, 0); T(0xf0a030, 1.65, .7, 2.6, 0, 1.6, .7); T(0x2c2a28, 1.67, .4, 2, 0, 1.65, .7); T(0x2c2a28, 1.3, .42, 2.62, 0, 1.65, .7); T(0x3a332e, 1.66, .1, 2.5, 0, 1.98, .7); T(0x3a332e, 1.9, .2, 4.4, 0, .6, 0); both(s => T(0xe03018, .2, .3, .05, s * .72, 1, 2.12));
  const toyW = new THREE.CylinderGeometry(.42, .42, .3, 9); toyW.rotateZ(Math.PI / 2); wheels.forEach(w => { const m = new THREE.Mesh(toyW, std({ color: 0x2a2624, flatShading: true, roughness: 1 })); m.castShadow = true; w.toy = m; w.st.add(m); }); const sw = new THREE.Mesh(toyW, wheels[0].toy.material); sw.rotation.y = Math.PI / 2; sw.position.set(0, 1.15, 2.2); toy.add(sw); body.add(toy);
  return { group, body, real, toy, wheels, mats, setReal(r) { real.visible = r; toy.visible = !r; wheels.forEach(w => { w.sp.visible = r; w.toy.visible = !r; }); } };
}
