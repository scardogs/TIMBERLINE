import * as THREE from 'three';
import { bakeTextures } from './textures.js';
import { terrainMaterial, buildTerrain, waterMeshes, WATER } from './terrain.js';
import { buildFlora } from './flora.js';
import { buildCar, dirt, CG } from './car.js';
import { Truck, autopilot } from './physics.js';
import { buildSky, Film } from './post.js';
import { Trail, Spray, snowfall } from './effects.js';
import { buildProps, GATES } from './props.js';
import { Sound } from './audio.js';
import { on, U, FX, SUN } from './shared.js';
import { LEN, clamp, lerp, smooth, heightAt, snowAt, cx, dcx, roadH } from './track.js';

const $ = id => document.getElementById(id), store = { get(k) { try { return localStorage.getItem('timberline.' + k); } catch { return null; } }, set(k, v) { try { localStorage.setItem('timberline.' + k, v); } catch { } } };
const QUAL = { low: { px: .62, sh: 2048, near: 55, grass: 40, msaa: 0, max: 1 }, medium: { px: .85, sh: 3072, near: 85, grass: 70, msaa: 4, max: 1.25 }, high: { px: 1, sh: 4096, near: 125, grass: 105, msaa: 4, max: 1.75 } };
let qn = QUAL[store.get('quality')] ? store.get('quality') : 'high', Q = QUAL[qn], scale = 1;
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: false, powerPreference: 'high-performance', stencil: false }); } catch { $('loadmsg').textContent = 'This game needs WebGL 2, which this browser or device has switched off.'; throw new Error('WebGL unavailable'); }
renderer.toneMapping = THREE.NoToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false; renderer.info.autoReset = false;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(58, 1, .25, 7500), sun = new THREE.DirectionalLight(0xffffff, 1), amb = new THREE.HemisphereLight(0xbcd4f0, 0x7a6a50, 0);
sun.castShadow = true; sun.shadow.mapSize.set(Q.sh, Q.sh); Object.assign(sun.shadow.camera, { left: -62, right: 62, top: 62, bottom: -62, near: 1, far: 330 }); sun.shadow.bias = -.0004; sun.shadow.normalBias = .035; sun.shadow.radius = 1.6; scene.add(sun, sun.target, amb);
const film = new Film(renderer, sun), sound = new Sound(), truck = new Truck();
const reflRT = new THREE.WebGLRenderTarget(960, 540, { type: THREE.HalfFloatType, samples: 2 }), reflMat = new THREE.Matrix4(), rcam = new THREE.PerspectiveCamera();
let tex, terr, flora, car, water, trail, spray, snow, props, sky, ready = false;

const G = { mode: 'load', time: 0, clock: 0, gate: 0, cargo: 100, cam: 0, best: +store.get('best') || 0 };
const keys = {}, touch = { l: 0, r: 0, g: 0, b: 0 };
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(); let shake = 0, orbit = 0, camCut = true;

async function boot() {
  const tick = (a, b, msg) => async k => { $('bar').style.width = (a + (b - a) * k) * 100 + '%'; if (msg) $('loadmsg').textContent = msg; await new Promise(r => setTimeout(r)); };
  await tick(0, 1, 'Mixing mud, snow and stone')(.03); tex = bakeTextures(renderer); trail = new Trail(renderer); trail.clear();
  terr = await buildTerrain(scene, terrainMaterial(tex, trail.rt.texture), tick(.06, .5, 'Raising the mountain'));
  flora = await buildFlora(scene, renderer, tex, tick(.5, .9, 'Planting the forest'));
  await tick(.9, 1, 'Loading the truck')(.1); car = buildCar(); scene.add(car.group); water = waterMeshes(scene, reflRT.texture, reflMat); props = buildProps(scene, tex, flora.bark); spray = new Spray(scene); snow = snowfall(scene); sky = buildSky(renderer, scene); sky.bake();
  truck.place(210); applyFx(); resize(); update(1 / 60); draw(1 / 60); await tick(.95, 1, 'Loading the truck')(1); ready = true; setMode('title');
}
function setMode(m) { G.mode = m; document.body.dataset.mode = m; $('best').textContent = G.best ? `Best run ${fmt(G.best)}` : 'No run finished yet'; if (m === 'title') { truck.place(210); trail.clear(); spray.clear(); camCut = true; } }
const fmt = s => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;
function startRun() { sound.start(); truck.place(8); trail.clear(); spray.clear(); Object.assign(G, { time: 0, clock: 48, gate: 0, cargo: 100 }); dirt.mud.value = .3; camCut = true; setMode('drive'); say('Reach the summit hut before the storm', 3200); $('view').focus?.(); }
function finish(won) { if (G.mode !== 'drive') return; setMode('end'); sound.chime(won); const rec = won && !window.__auto && (!G.best || G.time < G.best); if (rec) { G.best = G.time; store.set('best', G.time); }
  $('endtitle').textContent = won ? (G.cargo > 80 ? 'Supplies delivered' : 'You made it, barely') : G.cargo <= 0 ? 'The cargo is lost' : 'The storm closed the pass'; $('endtext').textContent = won ? (rec ? 'That is your best run so far.' : G.best ? `Your best is ${fmt(G.best)}.` : 'The hut is stocked.') : `You were ${Math.max(0, Math.round(LEN - truck.t))} m from the hut.`; $('r1').textContent = fmt(G.time); $('r2').textContent = Math.round(G.cargo) + '%'; $('r3').textContent = Math.round(roadH(clamp(truck.t, 0, LEN)) + 1240) + ' m'; $('again').focus(); }
let sayT; function say(s, ms = 1800) { $('say').textContent = s; $('say').classList.add('on'); clearTimeout(sayT); sayT = setTimeout(() => $('say').classList.remove('on'), ms); }

function applyFx() { const f = k => on[k].value > .5; car.setReal(f('model')); sky.sync(); sun.castShadow = f('shadow'); amb.intensity = f('sky') ? 0 : 1.9; U.sunCol.value.setRGB(...(f('sky') ? [1, .74, .46] : [1, .98, .94])); sun.color.copy(U.sunCol.value); film.cut = true; document.querySelectorAll('#fx input').forEach(i => i.checked = f(i.dataset.k)); $('allfx').textContent = FX.every(x => f(x[0])) ? 'Switch all off' : 'Switch all on'; }
$('fx').innerHTML = FX.map(([k, n, d]) => `<label><input type="checkbox" id="fx-${k}" data-k="${k}" checked><i></i><span>${n}<small>${d}</small></span></label>`).join('');
$('fx').addEventListener('change', e => { on[e.target.dataset.k].value = e.target.checked ? 1 : 0; applyFx(); });
const setAll = v => { FX.forEach(f => on[f[0]].value = v); applyFx(); };
$('allfx').onclick = () => setAll(FX.every(x => on[x[0]].value > .5) ? 0 : 1);
const panel = o => { const s = o ?? !$('panel').classList.contains('open'); $('panel').classList.toggle('open', s); $('fxbtn').setAttribute('aria-expanded', s); $('panel').inert = !s; }; $('fxbtn').onclick = () => panel(); $('closefx').onclick = () => panel(false); panel(false);
const pause = p => { if (p && G.mode === 'drive') { setMode('pause'); $('resume').focus(); } else if (!p && G.mode === 'pause') setMode('drive'); };
$('play').onclick = $('again').onclick = $('restart').onclick = startRun; $('resume').onclick = () => pause(false); $('pausebtn').onclick = () => pause(G.mode === 'drive'); $('quit').onclick = $('home').onclick = () => setMode('title');
$('quality').value = qn; $('quality').onchange = e => { qn = e.target.value; Q = QUAL[qn]; scale = 1; store.set('quality', qn); sun.shadow.map?.dispose(); sun.shadow.map = null; sun.shadow.mapSize.set(Q.sh, Q.sh); resize(); };
const mute = () => { sound.mute(!sound.muted); $('mute').textContent = sound.muted ? 'Sound off' : 'Sound on'; }; $('mute').onclick = mute;
addEventListener('keydown', e => { if (e.target.matches?.('select')) return; if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code) && G.mode === 'drive') e.preventDefault(); keys[e.code] = true; if (e.repeat) return;
  if (e.code === 'KeyC') { G.cam = (G.cam + 1) % 3; camCut = true; } if (e.code === 'KeyR' && G.mode === 'drive') recover(); if (e.code === 'KeyM') mute(); if (e.code === 'KeyT') panel(); if (e.code === 'KeyB' && ready) setAll(0); if (e.code === 'Escape' || e.code === 'KeyP') { if ($('panel').classList.contains('open')) panel(false); else pause(G.mode === 'drive'); } if (e.code === 'Enter' && G.mode === 'title' && ready && e.target === document.body) startRun(); });
addEventListener('keyup', e => { keys[e.code] = false; if (e.code === 'KeyB' && ready) setAll(1); }); addEventListener('blur', () => { for (const k in keys) keys[k] = false; pause(true); });
document.querySelectorAll('[data-t]').forEach(b => { const k = b.dataset.t, s = v => e => { e.preventDefault(); touch[k] = v; }; b.addEventListener('pointerdown', s(1)); for (const n of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(n, s(0)); b.addEventListener('contextmenu', e => e.preventDefault()); });
if (matchMedia('(pointer:coarse)').matches) document.body.classList.add('touch');
function recover() { const t = clamp(truck.t - 3, 4, LEN); truck.place(t); trail.prev.fill(null); G.clock -= 3; camCut = true; say('Back on the trail: 3 seconds lost'); }

function input() { const p = navigator.getGamepads?.()[0], d = (a, b) => keys[a] || keys[b] ? 1 : 0; let s = d('ArrowLeft', 'KeyA') - d('ArrowRight', 'KeyD') + touch.l - touch.r, th = Math.max(d('ArrowUp', 'KeyW'), touch.g), br = Math.max(d('ArrowDown', 'KeyS'), touch.b), h = !!keys.Space; if (p) { if (Math.abs(p.axes[0]) > .12) s = -p.axes[0]; th = Math.max(th, p.buttons[7]?.value || 0); br = Math.max(br, p.buttons[6]?.value || 0); h ||= !!p.buttons[0]?.pressed; } return { steer: clamp(s, -1, 1), throttle: th, brake: br, hand: h }; }
let acc = 0, inp = { steer: 0, throttle: 0, brake: 0, hand: false };
function update(dt) {
  U.time.value += dt; const drive = G.mode === 'drive', auto = G.mode === 'title' || window.__auto;
  if (auto) { if (G.mode === 'title' && truck.t > 1040) { truck.place(210); trail.clear(); camCut = true; } inp = autopilot(truck, window.__auto || 11); } else if (drive) inp = input(); else inp = { steer: 0, throttle: 0, brake: .7, hand: false };
  if (G.mode !== 'pause') { acc = Math.min(acc + dt, .1); while (acc >= 1 / 120) { truck.step(1 / 120, inp, flora.colliders); acc -= 1 / 120; } spray.wheels(truck, dt); spray.update(dt); }
  const t = truck.t, sn = snowAt(t); for (const h of truck.hits) { shake = Math.min(1, shake + h * .09); if (h > 1.6) sound.hit(h); if (drive) { const c = Math.max(0, h - 1.6) * 2.4; if (c > .5) { G.cargo = Math.max(0, G.cargo - c); $('cargo').parentElement.classList.remove('hit'); void $('cargo').offsetWidth; $('cargo').parentElement.classList.add('hit'); } } } truck.hits.length = 0; shake *= Math.exp(-5 * dt);
  car.group.position.copy(truck.pos); car.group.quaternion.copy(truck.q); truck.wh.forEach((w, i) => { const W = car.wheels[i]; W.st.position.y = lerp(W.st.position.y, -w.L, Math.min(1, dt * 30)); W.st.rotation.y = i < 2 ? truck.steer : 0; W.sp.rotation.x = -w.spin; if (W.toy) W.toy.rotation.x = -w.spin; }); car.group.updateMatrixWorld(); car.mats.red.emissiveIntensity = inp.brake > .1 ? 5 : .5;
  dirt.mud.value = clamp(dirt.mud.value + dt * truck.speed * (sn < .5 ? .0009 : -.0006), .25, .95); dirt.snow.value = lerp(dirt.snow.value, sn * .9, Math.min(1, dt * .25));
  if (drive) { G.time += dt; G.clock -= dt; const g = GATES[G.gate]; if (t > g) { if (G.gate === GATES.length - 1) finish(true); else { G.gate++; G.clock += 30; sound.chime(); say(`Checkpoint ${G.gate} of ${GATES.length - 1}: 30 seconds added`); } } if (G.clock <= 0 || G.cargo <= 0) finish(false); if (truck.flip > 1.6) recover(); }
  sound.update(dt, truck.speed, inp.throttle, Math.max(...truck.wh.map(w => w.on ? w.slip : 0)), truck.wh.some(w => w.water > .04), sn, G.mode === 'drive' || G.mode === 'end');
  // chimney smoke
  if (t > LEN - 260 && Math.random() < dt * 9) spray.emit(props.smoke.x, props.smoke.y, props.smoke.z, -1 + Math.random() * .4, 1.3, .6, .7, 5, 2.4, 1, [.5, .5, .53], .3, -.25, .25);
  props.update(U.time.value, t); U.storm.value = clamp(smooth(1200, 2500, t) * .85 + (drive ? smooth(15, 0, G.clock) * .15 : 0), 0, 1); snow.u.amt.value = smooth(1150, 2300, t) * .95; moveCamera(dt);
}
function moveCamera(dt) {
  const f = tmp.set(0, 0, -1).applyQuaternion(truck.q).clone(), sp = truck.speed; let want, look, fov = 56 + sp * .55;
  if (G.mode === 'title' || G.mode === 'end' || G.mode === 'load') { orbit += dt * .11; const a = Math.sin(orbit) * .9 + 2.65 + Math.atan2(f.x, f.z) + Math.PI * 0, r = 6.6; const back = Math.atan2(-f.x, -f.z) + Math.sin(orbit) * .75 + (G.mode === 'end' ? .5 : .42); want = truck.pos.clone().add(new THREE.Vector3(Math.sin(back) * r, 1.0 + .5 * Math.sin(orbit * .7), Math.cos(back) * r)); look = truck.pos.clone().add(new THREE.Vector3(0, .5, 0)).addScaledVector(f, 1.2); fov = 50; }
  else if (G.cam === 2) { want = truck.pos.clone().add(tmp2.set(0, .62, -1.05).applyQuaternion(truck.q)); look = want.clone().addScaledVector(f, 10); fov = 72; }
  else { const r = G.cam ? 9.4 : 6.5, flat = new THREE.Vector3(f.x, 0, f.z).normalize(), vd = new THREE.Vector3(truck.vel.x, 0, truck.vel.z); if (vd.length() > 4 && vd.dot(flat) > 0) flat.lerp(vd.normalize(), .35).normalize(); want = truck.pos.clone().addScaledVector(flat, -r); want.y += G.cam ? 3.1 : 1.95; look = truck.pos.clone().addScaledVector(flat, 4.5); look.y += .85 + f.y * 2.5; }
  const gy = heightAt(want.x, want.z) + (G.cam === 2 && G.mode === 'drive' ? -9 : .55); if (want.y < gy) want.y = gy;
  if (camCut) { camPos.copy(want); camLook.copy(look); camCut = false; film.cut = true; } else { const hard = G.cam === 2 && G.mode === 'drive'; // follow in the truck's moving frame so speed never stretches the shot
    camPos.addScaledVector(truck.vel, G.mode === 'pause' ? 0 : dt); camLook.addScaledVector(truck.vel, G.mode === 'pause' ? 0 : dt); const k = hard ? 1 : 1 - Math.exp(-dt * 4.2), kl = hard ? 1 : 1 - Math.exp(-dt * 8); camPos.lerp(want, k); camLook.lerp(look, kl); if (camPos.y < heightAt(camPos.x, camPos.z) + .4) camPos.y = heightAt(camPos.x, camPos.z) + .4; }
  camera.position.copy(camPos); const T = U.time.value, s = calm ? 0 : shake * .16 + sp * .0011; camera.position.x += Math.sin(T * 37) * s; camera.position.y += Math.sin(T * 43 + 1) * s; camera.lookAt(camLook); camera.fov = lerp(camera.fov, camera.aspect < 1 ? fov + 14 : fov, .08); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
}
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
function reflect() { // mirror the camera in the nearest puddle
  let best = null, bd = 60; for (const w of water) { const d = truck.t - w.t < 14 ? Math.abs(w.t + camera.position.z) : 999; w.vis = d; if (d < bd) { bd = d; best = w; } }
  for (const w of water) w.active.value = w === best ? 1 - smooth(42, 58, bd) : 0; if (!best || on.refl.value < .5 || on.model.value < .5) return;
  const y = best.level; rcam.position.copy(camera.position); rcam.position.y = 2 * y - rcam.position.y; const d = camera.getWorldDirection(tmp); d.y *= -1; const up = tmp2.set(0, 1, 0).applyQuaternion(camera.quaternion); up.y *= -1; rcam.up.copy(up).negate(); rcam.up.set(up.x, -up.y, up.z); rcam.up.set(0, 1, 0); rcam.lookAt(d.add(rcam.position)); rcam.projectionMatrix.copy(camera.projectionMatrix); rcam.near = camera.near; rcam.far = camera.far; rcam.updateMatrixWorld(); rcam.matrixWorldInverse.copy(rcam.matrixWorld).invert();
  reflMat.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(rcam.projectionMatrix).multiply(rcam.matrixWorldInverse);
  const pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), -y + .06); renderer.clippingPlanes = [pl]; for (const w of water) w.mesh.visible = false; spray.m.visible = snow.m.visible = false; flora.reflect(true); renderer.setRenderTarget(reflRT); renderer.render(scene, rcam); renderer.setRenderTarget(null); flora.reflect(false); for (const w of water) w.mesh.visible = true; spray.m.visible = snow.m.visible = true; renderer.clippingPlanes = [];
}
function draw(dt) {
  const t = truck.t, sn = snowAt(t); flora.update(-camera.position.z, Q); trail.update(truck); renderer.info.reset(); terr.backdrop.position.set(camera.position.x, -40 + camera.position.y * .55, camera.position.z);
  sun.intensity = (on.sky.value > .5 ? 10.5 : 5.2) * (1 - U.storm.value * .42); scene.environmentIntensity = 1.75 - sn * .45;
  // keep the shadow map on whole texels so edges don't crawl
  const f = camera.getWorldDirection(tmp); f.y = 0; f.normalize(); const c = tmp2.copy(camera.position).addScaledVector(f, 40), tx = 124 / Q.sh; const zx = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), SUN).normalize(), zy = new THREE.Vector3().crossVectors(SUN, zx); const a = Math.round(c.dot(zx) / tx) * tx, b = Math.round(c.dot(zy) / tx) * tx, g = c.dot(SUN); sun.target.position.set(0, 0, 0).addScaledVector(zx, a).addScaledVector(zy, b).addScaledVector(SUN, g); sun.position.copy(sun.target.position).addScaledVector(SUN, 170); sun.target.updateMatrixWorld(); sun.updateMatrixWorld();
  WATER.car.value.copy(truck.pos); WATER.wake.value = clamp(truck.speed * .12, 0, 1); renderer.shadowMap.needsUpdate = true; reflect();
  renderer.setRenderTarget(film.main); renderer.render(scene, camera); film.fogK.value = on.vol.value > .5 ? lerp(.0021, .0068, U.storm.value) : .0009; film.exposure.value = lerp(.98, .58, sn); film.cold.value = sn; spray.scale.value = snow.u.scale.value = film.h / (2 * Math.tan(camera.fov * Math.PI / 360)); film.render(camera, car.group.matrixWorld, dt);
}
function resize() { const w = innerWidth, h = innerHeight, dpr = Math.min(devicePixelRatio || 1, Q.max); renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); film.size(Math.max(2, w * dpr * Q.px * scale), Math.max(2, h * dpr * Q.px * scale), Q.msaa); film.cut = true; }
addEventListener('resize', () => ready && resize());
let last = 0, ema = 16, slow = 0; const hud = {}; const put = (k, v) => { if (hud[k] !== v) { hud[k] = v; $(k).textContent = v; } };
function frame(now) { requestAnimationFrame(frame); if (!ready) return; const raw = now - last; last = now; const dt = clamp(raw / 1000, .001, .05);
  if (raw < 200) { ema = lerp(ema, raw, .04); slow += raw; if (slow > 2500) { slow = 0; const s = ema > 24 ? scale * .87 : ema < 14 && scale < 1 ? scale * 1.08 : scale, n = clamp(s, .5, 1); if (Math.abs(n - scale) > .01) { scale = n; resize(); } } }
  if (G.mode !== 'pause') update(dt); draw(dt);
  put('kmh', String(Math.round(truck.speed * 3.6))); put('clock', Math.max(0, G.clock).toFixed(1)); $('clock').parentElement.classList.toggle('low', G.clock < 10); put('cargo', Math.round(G.cargo) + '%'); put('alt', Math.round(roadH(clamp(truck.t, 0, LEN)) + 1240) + ' m'); $('prog').style.width = clamp(truck.t / LEN, 0, 1) * 100 + '%'; }
$('ticks').innerHTML = GATES.slice(0, -1).map(g => `<b style="left:${g / LEN * 100}%"></b>`).join('');
window.__game = { G, truck, on, setAll, renderer, film, startRun, U, get ms() { return ema; }, get scale() { return scale; }, camera, step(n, dt = 1 / 60) { for (let i = 0; i < n; i++) update(dt); }, draw, set cut(v) { camCut = v; } };
boot().then(() => requestAnimationFrame(frame)).catch(e => { console.error(e); $('loadmsg').textContent = 'The game could not start: ' + e.message; });
