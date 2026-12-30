# Timberline

A realistic 4x4 climb that runs in the browser. Get the supplies from the forest to the summit hut before the storm.

Run `node server.mjs` in this folder, then open http://localhost:5180. No build step; three.js 0.170 is in `vendor/`.

| Action | Key |
|---|---|
| Drive | WASD or arrows (gamepad and touch also work) |
| Handbrake | Space |
| Camera / reset truck | C / R |
| Graphics panel | T |
| Compare before and after | hold B |
| Pause / mute | Esc or P / M |

## The video's 12 words, and where each lives

The video's point: "make it realistic" tells an AI nothing, so name each missing thing. It starts with real models, then adds 12 named techniques.

| Word | What it does here | File |
|---|---|---|
| (Real models) | Truck, trees, rocks and hut modelled in code | `car.js`, `flora.js`, `props.js` |
| Procedural noise | Mud, needles, snow, rock and bark generated on the GPU | `textures.js` |
| Normal maps | Surface relief, including pressed-in tyre tracks | `textures.js`, `terrain.js` |
| Roughness | Wet mud shines, rubber and dry soil don't | `terrain.js`, `car.js` |
| Ambient occlusion | Contact shade under the truck, grass and rocks | `post.js` |
| HDRI sky | A generated high-range sky lights everything | `post.js` |
| Soft shadows | Filtered sun shadows from every tree | `main.js` |
| Planar reflection | The scene is drawn again, mirrored, for the nearest puddle | `main.js`, `terrain.js` |
| Particles | Mud, water, powder snow | `effects.js` |
| Subsurface scattering | Approximated: blue glow in snow, backlit needles | `terrain.js`, `flora.js` |
| Volumetric light | Sun shafts marched through the shadow map | `post.js` |
| Motion blur | Per-pixel, with the truck kept sharp | `post.js` |
| Color grade | Film tone curve, cool shadows, warm highlights, grain | `post.js` |

Tuning: course length and shape in `track.js`; handling in `physics.js`; timer and checkpoints in `main.js` and `props.js`.
