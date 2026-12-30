// The shape of the world. The trail runs along -z: t = metres travelled, d = metres right of centre.
export const LEN = 2570, T0 = -160, T1 = 2840;
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, k) => a + (b - a) * k;
export const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
export function rng(seed) { return () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

const P = new Uint8Array(512), r0 = rng(77);
{ const a = [...Array(256).keys()]; for (let i = 255; i > 0; i--) { const j = Math.floor(r0() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } for (let i = 0; i < 512; i++) P[i] = a[i & 255]; }
const GX = [], GY = []; for (let i = 0; i < 16; i++) { GX.push(Math.cos(i * Math.PI / 8) * 1.4); GY.push(Math.sin(i * Math.PI / 8) * 1.4); }
export function noise(x, y) { // gradient noise, about -1..1
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, X = xi & 255, Y = yi & 255;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const g = (h, a, b) => GX[h & 15] * a + GY[h & 15] * b;
  const A = P[X] + Y, B = P[X + 1] + Y;
  return lerp(lerp(g(P[A], fx, fy), g(P[B], fx - 1, fy), u), lerp(g(P[A + 1], fx, fy - 1), g(P[B + 1], fx - 1, fy - 1), u), v);
}
export function fbm(x, y, o = 4) { let s = 0, a = .5; for (let i = 0; i < o; i++) { s += a * noise(x, y); x = x * 2.03 + 17.1; y = y * 2.03 + 9.2; a *= .5; } return s; }
export function ridged(x, y, o = 5) { let s = 0, a = .5; for (let i = 0; i < o; i++) { const n = 1 - Math.abs(noise(x, y)); s += a * n * n; x = x * 2.05 + 11.3; y = y * 2.05 + 5.7; a *= .48; } return s; }

const env = t => smooth(30, 170, t) * (1 - smooth(LEN - 170, LEN - 30, t));
export const cx = t => env(t) * (46 * Math.sin(t / 105) + 20 * Math.sin(t / 47 + 1.3));
export const dcx = t => (cx(t + .5) - cx(t - .5));
export const roadH = t => { const k = clamp(t / LEN, 0, 1); return 235 * Math.pow(k, 1.12) + env(t) * (3.6 * Math.sin(t / 36) + 1.7 * Math.sin(t / 19 + 2)); };
export const snowAt = t => smooth(1230, 1560, t);

export const puddles = [];
{ const r = rng(5); let last = 40;
  for (let t = 70; t < 1560; t += 2) {
    const s = Math.abs(roadH(t + 3) - roadH(t - 3)) / 6;
    const drop = Math.max(Math.abs(roadH(t + 13) - roadH(t)), Math.abs(roadH(t - 13) - roadH(t)));
    if (s < .05 && drop < .75 && t - last > 40) { puddles.push({ t, d: (r() - .5) * 2.6, rx: 2.7 + r() * 1.5, rt: 4.6 + r() * 2.2, level: roadH(t) - .05 }); last = t; }
  } }
const pBuckets = new Map(); puddles.forEach(p => { for (let b = Math.floor((p.t - 26) / 20); b <= Math.floor((p.t + 26) / 20); b++) pBuckets.set(b, [...(pBuckets.get(b) || []), p]); });

export function heightAt(x, z) {
  const t = -z, c = cx(t), d = x - c, sl = dcx(t), a = Math.abs(d) / Math.sqrt(1 + sl * sl);
  let h = roadH(t);
  const flat = smooth(LEN - 110, LEN - 40, t) * (1 - smooth(24, 60, a));
  const w = smooth(3.8, 13, a);
  h += noise(x * .33, z * .33) * lerp(.11, .3, w) + noise(x * .85, z * .85) * lerp(.035, .09, w);
  if (a < 6) {
    const rut = (a - .84) / .27, road = 1 - smooth(3, 5, a);
    h -= road * (.075 + .05 * noise(t * .05, 3)) * Math.exp(-rut * rut);
    h += .02 * road * noise(x * 1.9, z * 1.9);
  }
  if (a > 3.4) {
    h += .4 * smooth(3.4, 5.4, a) * (.7 + noise(x * .12, z * .12)) * (1 - flat);
    const hill = fbm(x * .011, z * .011, 4) * 26 * smooth(5, 70, a);
    let side = d < 0 ? .26 * (a - 5) + 26 * smooth(70, 260, a) : -.2 * Math.max(a - 8, 0) * (1 - smooth(120, 330, a) * .6);
    if (a <= 5 && d < 0) side = 0;
    h += (hill + side * smooth(5, 16, a)) * (1 - flat);
    if (a > 170) h += smooth(170, 900, a) * (520 * ridged(x * .0017 + 4, z * .0017, 5) - 90);
  }
  const ps = pBuckets.get(Math.floor(t / 20));
  if (ps) for (const p of ps) {
    const u = (d - p.d) / p.rx, v = (t - p.t) / p.rt, q = Math.sqrt(u * u + v * v) * (1 + .22 * noise(x * .7 + 9, z * .7));
    if (q < 2.7) h = lerp(h, p.level + .05 + .1 * smooth(1, 2, q), 1 - smooth(1.25, 2.7, q)) - (q < 1.1 ? .32 * (1 - smooth(.35, 1.1, q)) : 0);
  }
  return h;
}
export function normalAt(x, z, e = .3) { const h = heightAt(x, z), a = h - heightAt(x + e, z), b = h - heightAt(x, z + e), l = Math.hypot(a, b, e); return [a / l, e / l, b / l]; }
export function waterDepth(x, z, y) { const t = -z, ps = pBuckets.get(Math.floor(t / 20)); if (ps) for (const p of ps) { const u = (x - cx(t) - p.d) / p.rx, v = (t - p.t) / p.rt; if (u * u + v * v < 1.3) return Math.max(0, p.level - y); } return 0; }
