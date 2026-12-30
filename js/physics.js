// Rigid body on four sprung wheels, stepped at 120 Hz over the analytic ground.
import * as THREE from 'three';
import { heightAt, normalAt, cx, dcx, roadH, snowAt, waterDepth, clamp, lerp } from './track.js';
import { WHEELS, RW, CG } from './car.js';
const MASS = 2100, G = 9.81, REST = .58, K = 35000, C = 4300, I = [2700, 3000, 950];
const v = () => new THREE.Vector3(), X = v(), Y = v(), Z = v(), F = v(), TQ = v(), A = v(), P = v(), R = v(), VP = v(), N = v(), FW = v(), SD = v(), f = v(), iq = new THREE.Quaternion(), dq = new THREE.Quaternion();
export class Truck {
  constructor() { this.pos = v(); this.q = new THREE.Quaternion(); this.vel = v(); this.w = v(); this.steer = 0; this.wh = WHEELS.map(() => ({ L: .43, spin: 0, om: 0, on: false, slip: 0, c: v(), n: v(), water: 0, load: 0 })); this.hits = []; }
  place(t, d = 0) { this.pos.set(cx(t) + d, 0, -t); this.pos.y = heightAt(this.pos.x, this.pos.z) + CG + .12; const yaw = Math.atan2(-dcx(t), 1), p = Math.atan((roadH(t + 1.4) - roadH(t - 1.4)) / 2.8); this.q.setFromEuler(new THREE.Euler(p, yaw, 0, 'YXZ')); this.vel.set(0, 0, 0); this.w.set(0, 0, 0); this.steer = 0; this.flip = 0; }
  get t() { return -this.pos.z; }
  get speed() { return this.vel.length(); }
  forwardSpeed() { return -(Z.set(0, 0, 1).applyQuaternion(this.q).dot(this.vel)); }
  step(dt, inp, colliders) {
    X.set(1, 0, 0).applyQuaternion(this.q); Y.set(0, 1, 0).applyQuaternion(this.q); Z.set(0, 0, 1).applyQuaternion(this.q);
    const vf = -Z.dot(this.vel), sp = this.vel.length(), snow = snowAt(this.t), target = inp.steer * lerp(.60, .13, clamp(sp / 26, 0, 1)); this.steer += clamp(target - this.steer, -2.6 * dt, 2.6 * dt);
    F.set(0, -MASS * G, 0).addScaledVector(this.vel, -(.9 * sp + 24)); TQ.set(0, 0, 0);
    let drive = 0, brake = inp.brake; if (inp.throttle > 0) { if (vf < -1) brake = Math.max(brake, inp.throttle); else drive = inp.throttle * Math.min(15500, 168000 / Math.max(vf, 1)) * clamp((29 - vf) / 3, 0, 1); }
    if (inp.brake > 0 && vf < 1.2) { drive = -inp.brake * 8500 * clamp((8 + vf) / 2, 0, 1); brake = 0; }
    if (!inp.throttle && !inp.brake) brake = sp < 1.2 ? .5 : .035;
    let grounded = 0;
    for (let i = 0; i < 4; i++) { const w = this.wh[i], [lx, lz] = WHEELS[i];
      A.copy(this.pos).addScaledVector(X, lx).addScaledVector(Z, lz); const up = Math.max(Y.y, .35), gx = A.x - Y.x * .85, gz = A.z - Y.z * .85, h = heightAt(gx, gz), s = (A.y - h) / up; let comp = REST + RW - s;
      if (comp <= 0 || Y.y < .25) { w.on = false; w.L += (REST - w.L) * Math.min(1, dt * 14); w.slip *= .95; w.om *= .998; w.spin += w.om * dt; w.load = 0; continue; }
      grounded++; const n = normalAt(gx, gz); N.set(...n); P.copy(A).addScaledVector(Y, -s); R.copy(P).sub(this.pos); VP.copy(this.w).cross(R).add(this.vel);
      const vn = VP.dot(N); let load = clamp(K * Math.min(comp, .4) + (comp > .32 ? (comp - .32) * 190000 : 0) - C * vn, 0, 42000); const st = i < 2 ? this.steer : 0;
      FW.copy(Z).multiplyScalar(-Math.cos(st)).addScaledVector(X, -Math.sin(st)).addScaledVector(N, 0); FW.addScaledVector(N, -FW.dot(N)).normalize(); SD.copy(FW).cross(N).normalize();
      const vl = VP.dot(FW), vs = VP.dot(SD), depth = waterDepth(P.x, P.z, P.y), mu = lerp(.98, .72, snow) * (depth > .03 ? .82 : 1), hb = inp.hand && i > 1, sa = Math.atan2(vs, Math.abs(vl) + 1.6);
      let fs = -mu * load * Math.sin(1.45 * Math.atan(6.5 * sa)) * (hb ? .42 : 1) * (i > 1 ? 1.06 : 1), fl = drive / 4 - Math.tanh(vl * 2.5) * (brake * 5200 + (hb ? 4200 : 0) + 110 + depth * 2600 * Math.min(2, Math.abs(vl) / 5)); const mx = mu * load, m = Math.hypot(fs, fl), over = m / Math.max(mx, 1); if (m > mx) { fs *= mx / m; fl *= mx / m; }
      f.copy(N).multiplyScalar(load); F.add(f); TQ.add(A.copy(R).cross(f)); f.copy(FW).multiplyScalar(fl).addScaledVector(SD, fs); F.add(f); R.addScaledVector(Y, .30); TQ.add(A.copy(R).cross(f));
      const spin = drive ? clamp(Math.abs(drive) / 4 / Math.max(mx, 1) - .55, 0, 1.4) * 7 * Math.sign(drive) : 0; w.om = hb ? w.om * .9 : lerp(w.om, vl / RW + spin / RW, .25); w.spin += w.om * dt; w.slip = lerp(w.slip, clamp(Math.abs(vs) * .22 + Math.abs(w.om * RW - vl) * .16 + (over > 1 ? .2 : 0), 0, 1.6), .15); w.on = true; w.L = REST - clamp(comp, -.05, .33); w.c.copy(P); w.n.copy(N); w.water = depth; w.load = load; }
    this.grounded = grounded;
    if (inp.assist !== false) { TQ.addScaledVector(Y, -this.w.dot(Y) * 900 * (grounded ? 1 : .2)); if (!grounded) TQ.addScaledVector(X, -this.w.dot(X) * 1400).addScaledVector(Z, -this.w.dot(Z) * 900); }
    // body scraping the ground
    for (const [bx, by, bz] of [[-.8, 1.1, -.3], [.8, 1.1, -.3], [-.8, 1.1, 1.9], [.8, 1.1, 1.9], [-.85, -.18, -2.2], [.85, -.18, -2.2], [-.85, -.18, 2.1], [.85, -.18, 2.1]]) { P.copy(this.pos).addScaledVector(X, bx).addScaledVector(Y, by).addScaledVector(Z, bz); const pen = heightAt(P.x, P.z) - P.y; if (pen > 0) { R.copy(P).sub(this.pos); VP.copy(this.w).cross(R).add(this.vel); f.set(-VP.x * 1400, Math.max(0, pen * 90000 - VP.y * 6000), -VP.z * 1400); F.add(f); TQ.add(A.copy(R).cross(f)); if (VP.y < -3.2) this.hits.push(-VP.y * .5); } }
    this.vel.addScaledVector(F, dt / MASS); iq.copy(this.q).invert(); TQ.applyQuaternion(iq); TQ.set(TQ.x / I[0], TQ.y / I[1], TQ.z / I[2]).applyQuaternion(this.q); this.w.addScaledVector(TQ, dt).multiplyScalar(1 - .35 * dt); if (this.w.length() > 7) this.w.setLength(7);
    // trees and boulders
    const b = Math.floor(this.t / 10); for (let k = b - 1; k <= b + 1; k++) for (const c of colliders.get(k) || []) for (const oz of [-1.35, 0, 1.3]) { const px = this.pos.x + Z.x * oz, pz = this.pos.z + Z.z * oz, dx = px - c.x, dz = pz - c.z, rr = .92 + c.r, d2 = dx * dx + dz * dz; if (d2 < rr * rr && this.pos.y - c.y < 3.5) { const d = Math.sqrt(d2) || .01, nx = dx / d, nz = dz / d; this.pos.x += nx * (rr - d); this.pos.z += nz * (rr - d); const vv = this.vel.x * nx + this.vel.z * nz; if (vv < 0) { this.vel.x -= nx * vv * 1.25; this.vel.z -= nz * vv * 1.25; this.w.y += clamp((nx * Z.z - nz * Z.x) * oz * vv * -.22, -1.6, 1.6); if (vv < -1.6) this.hits.push(-vv); } } }
    this.pos.addScaledVector(this.vel, dt); const wl = this.w.length(); if (wl > 1e-6) { dq.setFromAxisAngle(A.copy(this.w).divideScalar(wl), wl * dt); this.q.premultiply(dq).normalize(); }
    this.flip = Y.y < .35 ? (this.flip || 0) + dt : 0;
  }
}
// Follows the trail; drives the title screen and the automated playtest.
export function autopilot(tr, max = 15) { const la = 7 + tr.speed * .55, t = tr.t + la, dx = cx(t) - tr.pos.x, dz = -t - tr.pos.z; Z.set(0, 0, -1).applyQuaternion(tr.q); X.set(1, 0, 0).applyQuaternion(tr.q); const a = Math.atan2(X.x * dx + X.z * dz, Z.x * dx + Z.z * dz), bend = Math.abs(Math.atan(dcx(t + 12)) - Math.atan(dcx(tr.t))), want = Math.max(8, max - bend * 13), s = tr.forwardSpeed(); return { steer: clamp(-a * 2.6, -1, 1), throttle: clamp((want - s) * .6, 0, 1), brake: s > want + 2 ? .5 : 0, hand: false }; }
