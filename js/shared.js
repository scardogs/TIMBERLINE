import * as THREE from 'three';
const v = x => ({ value: x });
// One uniform per word from the video, shared by every material, so each can be switched live.
export const FX = [
  ['model', 'Real models', 'The boxes become a truck and a forest'],
  ['noise', 'Procedural noise', 'Flat color becomes dirt'],
  ['normal', 'Normal maps', 'The mud gets depth'],
  ['rough', 'Roughness', 'Wet things shine, rubber doesn’t'],
  ['ao', 'Ambient occlusion', 'Shade where things touch'],
  ['sky', 'HDR sky', 'A real sky lights the scene'],
  ['shadow', 'Soft shadows', 'The forest lands on the road'],
  ['refl', 'Planar reflection', 'Puddles become mirrors'],
  ['part', 'Particles', 'Spray off every wheel'],
  ['sss', 'Subsurface scattering', 'Snow and needles glow'],
  ['vol', 'Volumetric light', 'You can see the air'],
  ['blur', 'Motion blur', 'Speed you can feel'],
  ['grade', 'Color grade', 'A game becomes a film'],
];
export const on = Object.fromEntries(FX.map(f => [f[0], v(1)]));
export const SUN = new THREE.Vector3(.5, .40, -.80).normalize();
export const U = { time: v(0), sunDir: v(SUN), sunCol: v(new THREE.Color(1, .74, .46)), storm: v(0) };

export const SKY_GLSL = /* glsl */`
uniform vec3 sunDir; uniform float storm;
vec3 horizonCol(vec3 d){
  float mu=max(dot(normalize(vec3(d.x,max(d.y,0.),d.z)),sunDir),0.);
  vec3 c=mix(vec3(.40,.48,.58),vec3(.56,.60,.66),storm);
  return c+vec3(1.,.60,.30)*(pow(mu,5.)*.42+pow(mu,40.)*.7)*(1.-.45*storm);
}`;
export const NOISE_GLSL = /* glsl */`
float h13(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(h13(i),h13(i+vec3(1,0,0)),f.x),mix(h13(i+vec3(0,1,0)),h13(i+vec3(1,1,0)),f.x),f.y),
 mix(mix(h13(i+vec3(0,0,1)),h13(i+vec3(1,0,1)),f.x),mix(h13(i+vec3(0,1,1)),h13(i+vec3(1,1,1)),f.x),f.y),f.z);}
float f3(vec3 p){return n3(p)*.5+n3(p*2.1+3.)*.27+n3(p*4.3+7.)*.15+n3(p*8.7+1.)*.08;}`;
