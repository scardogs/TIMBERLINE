// Checkpoint gates and the summit hut.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { cx, dcx, heightAt, LEN } from './track.js';
export const GATES = [430, 860, 1290, 1720, 2150, LEN];
export function buildProps(scene, tex, bark) {
  const M = o => new THREE.MeshStandardMaterial(o), orange = M({ color: 0xd9480f, roughness: .7, side: THREE.DoubleSide }), white = M({ color: 0xe8e4da, roughness: .7 }), dark = M({ color: 0x1d1a18, roughness: .8 }), glow = M({ color: 0xffb45a, emissive: 0xff9a3c, emissiveIntensity: 3.2 }), plank = M({ color: 0x4a3222, roughness: .85 }), snow = M({ color: 0xdfe8f2, roughness: .7 });
  const add = (g, m, x, y, z, ry = 0, rx = 0, rz = 0, p = scene) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz, 'YXZ'); o.castShadow = o.receiveShadow = true; p.add(o); return o; };
  const gates = GATES.map((t, i) => { const a = -Math.atan(dcx(t)), flags = []; for (const s of [-1, 1]) { const x = cx(t) + s * 5.1 * Math.sqrt(1 + dcx(t) ** 2), z = -t, y = heightAt(x, z), g = new THREE.CylinderGeometry(.075, .095, 3.8, 12); add(g, bark, x, y + 1.7, z); for (let k = 0; k < 3; k++) add(new THREE.CylinderGeometry(.099, .099, .17, 14), k % 2 ? white : orange, x, y + 2.5 + k * .175, z);
      const f = new THREE.PlaneGeometry(1.25, .72, 14, 4); f.translate(.63, 0, 0); const fl = add(f, orange, x, y + 3.2, z, s < 0 ? a : a + Math.PI); fl.userData.base = f.attributes.position.array.slice(); flags.push(fl); }
    return { t, flags, i }; });
  // log cabin
  const t = LEN + 24, hx = cx(t) - 11, hz = -t, hy = heightAt(hx, hz), H = new THREE.Group(); H.position.set(hx, hy, hz); H.rotation.y = .5; scene.add(H); const logs = [];
  const log = (l, x, y, z, ry) => { const g = new THREE.CylinderGeometry(.15, .15, l, 12); const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * 1.5, u.getY(i) * l * .5); g.rotateZ(Math.PI / 2); g.rotateY(ry); g.translate(x, y, z); logs.push(g); };
  for (let i = 0; i < 10; i++) { const y = .15 + i * .27; log(7.6, 0, y, 2.6, 0); log(7.6, 0, y, -2.6, 0); log(5.9, -3.5, y + .13, 0, Math.PI / 2); log(5.9, 3.5, y + .13, 0, Math.PI / 2); } for (let i = 0; i < 6; i++) for (const s of [-1, 1]) log(5.4 - i * .92, s * 3.5, 2.85 + i * .27, 0, Math.PI / 2);
  add(mergeGeometries(logs), bark, 0, 0, 0, 0, 0, 0, H); const L = 3.75, an = .56; for (const s of [-1, 1]) { add(new THREE.BoxGeometry(8.6, .12, L), plank, 0, 3.45, s * 1.55, 0, s * an, 0, H); const sn = add(new THREE.BoxGeometry(8.7, .3, L + .1, 24, 1, 12), snow, 0, 3.65, s * 1.6, 0, s * an, 0, H), p = sn.geometry.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) p.setY(i, .1 + .1 * Math.sin(p.getX(i) * 1.7) * Math.sin(p.getZ(i) * 2.1 + s) + .04 * Math.sin(p.getX(i) * 5)); sn.geometry.computeVertexNormals(); }
  for (const [x, z, w, r] of [[-2, 2.77, 1, 0], [2, 2.77, 1, 0], [3.68, 0, 1.1, Math.PI / 2], [-3.68, 0, 1.1, Math.PI / 2]]) { add(new THREE.BoxGeometry(w + .22, 1.12, .08), plank, x, 1.55, z, r, 0, 0, H); add(new THREE.BoxGeometry(w, .9, .12), glow, x, 1.55, z, r, 0, 0, H); add(new THREE.BoxGeometry(.05, .92, .15), dark, x, 1.55, z, r, 0, 0, H); add(new THREE.BoxGeometry(w, .05, .15), dark, x, 1.55, z, r, 0, 0, H); }
  add(new THREE.BoxGeometry(1.05, 2.05, .1), plank, 0, 1.05, 2.78, 0, 0, 0, H); add(new THREE.BoxGeometry(.8, 2.4, .8), M({ color: 0x55504a, roughness: .95 }), 2.2, 4.6, -.6, 0, 0, 0, H); add(new THREE.BoxGeometry(.95, .16, .95), snow, 2.2, 5.86, -.6, 0, 0, 0, H);
  const lamp = new THREE.PointLight(0xffa04a, 60, 22, 1.8); lamp.position.set(0, 2.4, 4.4); H.add(lamp); H.updateMatrixWorld(); const smoke = new THREE.Vector3(2.2, 6.1, -.6).applyMatrix4(H.matrixWorld);
  return { gates, smoke, update(time, tr) { for (const g of gates) if (Math.abs(g.t - tr) < 160) for (const f of g.flags) { const p = f.geometry.attributes.position, b = f.userData.base; for (let i = 0; i < p.count; i++) { const x = b[i * 3]; p.setZ(i, Math.sin(x * 4.6 - time * 7.5 + g.i) * .11 * x); p.setY(i, b[i * 3 + 1] - x * x * .08); } p.needsUpdate = true; f.geometry.computeVertexNormals(); } } };
}
