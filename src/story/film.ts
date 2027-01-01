import * as THREE from 'three';
import { assets, node } from '../assets/registry';
import { personalise } from '../assets/materials';
import { clamp, lerp, smooth } from '../core/math';
import type { Sim } from '../core/sim';
import { bodyFor, type Actors, type Body } from './actors';
import type { Moth } from './actors';
import { wool } from './missionView';
import type { Emote } from './acting';
import type { Story } from './story';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** Where Wick comes down, a few steps from Old Tansy. */
export const LANDING = { x: 3.2, z: -5.2 };
const TANSY = { x: 4.6, z: -7.4 };
/** Cuts, in seconds. */
const T = { sky: 7.2, paw: 14.6, dusk: 19.6, things: 31.2, cage: 40.6, door: 48.4, look: 51.2, title: 55.2, end: 60.5 };
const LINES: readonly [number, number, string][] = [
  [1.6, 6.4, 'When I was small, the lanterns never went out.'],
  [7.7, 11, 'Nine of them, all the way across the islands. And when they burned their brightest, it snowed.'],
  [11.5, 14.2, 'Warm snow. In July.'],
  [15.4, 19.2, 'We thought the sky was pleased with us.'],
  [20.6, 24.6, 'Then, last winter, somebody put them out.'],
  [25.4, 30.6, 'One after another. Like someone going through a house at bedtime, turning off the lamps.'],
  [31.7, 35.6, 'The dark had nowhere to go, so it got into things.'],
  [36, 40.2, 'Wool. Kettles. My second-best teapot.'],
  [41.4, 44.2, 'I kept on dusting, all the same.'],
  [44.8, 47.4, 'Well. You never know.'],
];
export interface Cut { cut: 'steel' | 'lid' | 'land' | 'cloth' | 'rustle' | 'thud' | 'ember' | 'twist' | 'yowl' | 'lint' | 'strap'; gain: number; rate?: number }
const SOUNDS: readonly [number, Cut][] = [[0.6, { cut: 'ember', gain: 0.5 }], [3.4, { cut: 'cloth', gain: 0.3 }], [16.4, { cut: 'lint', gain: 0.5 }], [21.6, { cut: 'cloth', gain: 0.8, rate: 0.6 }], [23.2, { cut: 'land', gain: 0.7, rate: 0.7 }], [26.4, { cut: 'cloth', gain: 0.9, rate: 0.5 }], [27.6, { cut: 'ember', gain: 0.6, rate: 0.7 }],
  [33.6, { cut: 'lid', gain: 0.4 }], [34.5, { cut: 'lid', gain: 0.6 }], [35.5, { cut: 'twist', gain: 0.6 }], [36.6, { cut: 'lid', gain: 0.8 }], [37.4, { cut: 'rustle', gain: 0.6 }], [44.6, { cut: 'ember', gain: 0.5 }], [47.4, { cut: 'cloth', gain: 0.5 }], [48.5, { cut: 'steel', gain: 0.7 }], [48.6, { cut: 'lid', gain: 0.8, rate: 0.7 }], [49.9, { cut: 'land', gain: 1.1 }], [50, { cut: 'thud', gain: 0.8 }], [50.05, { cut: 'steel', gain: 0.5 }], [52.4, { cut: 'cloth', gain: 0.4 }], [55.2, { cut: 'yowl', gain: 0.35, rate: 1.3 }]];

/** The opening. Everything in it is the game's own world and the game's own people, on a fixed clock. */
export class Film {
  private readonly root = new THREE.Group(); private readonly kits: { b: Body; x: number; z: number; yaw: number; acts: [number, Emote][] }[] = [];
  private readonly orrin: Moth; private readonly tansy: Body; private readonly moths: Moth[] = []; private readonly kettle: THREE.Object3D; private readonly yarn: THREE.Object3D; private readonly mites: THREE.Object3D[] = [];
  private last = -1; private was = -1;
  readonly focus = V(); sounds: Cut[] = []; line = ''; /** Black over the picture, 0 to 1. */ dark = 1; title = false; lit = true; snow = 1; wick = false;

  constructor(scene: THREE.Scene, private readonly sim: Sim, private readonly story: Story, private readonly actors: Actors) {
    const cat = (id: Parameters<typeof bodyFor>[0], x: number, z: number, yaw: number, acts: [number, Emote][]) => { const b = bodyFor(id)!; b.root.position.set(x, sim.terrain.heightAt(x, z), z); this.root.add(b.root); this.kits.push({ b, x, z, yaw, acts }); return b; };
    cat('kitB', 1.3, -5.1, 2.6, [[0, 'dance'], [4.6, 'catch'], [6.2, 'hop'], [T.paw, 'up'], [15.6, 'catch'], [17.2, 'down'], [18.2, 'laugh']]);
    cat('kitC', -1.2, -5.7, -2.6, [[0, 'cheer'], [3.4, 'dance'], [T.paw, 'dance'], [17, 'cheer']]);
    cat('pip', 0.2, -7.1, 0.2, [[0, 'hop'], [1.2, 'dance'], [5, 'cheer'], [T.paw, 'up'], [16, 'dance']]);
    this.tansy = bodyFor('tansy')!; this.tansy.root.position.set(TANSY.x, sim.terrain.heightAt(TANSY.x, TANSY.z), TANSY.z); this.root.add(this.tansy.root);
    this.orrin = bodyFor('orrin') as Moth; this.root.add(this.orrin.root);
    for (let i = 0; i < 7; i++) { const m = bodyFor('g-mothkit') as Moth; m.flying = 1; m.root.scale.multiplyScalar(0.8); this.moths.push(m); this.root.add(m.root); }
    this.kettle = assets.create('kettleback'); this.yarn = wool(); personalise(this.kettle); this.root.add(this.kettle, this.yarn);
    for (let i = 0; i < 2; i++) { const o = assets.create('fluffmite'); personalise(o); this.mites.push(o); this.root.add(o); }
    this.root.traverse((o) => { o.frustumCulled = false; }); this.root.visible = false; scene.add(this.root);
  }
  /** What the camera is looking at, and which shot this is. */ readonly aim = V(); cut = 0;
  get on() { return !!this.story.film; }

  /** Runs the clock, places everybody, and aims the camera. */
  update(dt: number, time: number, cam: THREE.PerspectiveCamera) {
    const film = this.story.film; if (!film) return; const t = (film.t += dt), g = (x: number, z: number) => this.sim.terrain.heightAt(x, z), a = this.actors; this.root.visible = true; a.hide = true;
    if (t >= T.end) { this.finish(); return; }
    this.sounds = SOUNDS.filter(([s]) => s > this.was && s <= t).map(([, c]) => c); this.was = t; const L = LINES.find(([x, y]) => t >= x && t < y); this.line = L ? L[2] : '';
    const cuts = [T.sky, T.paw, T.dusk, T.things, T.cage, T.door, T.look], n = cuts.filter((c) => t >= c).length, fresh = n !== this.last; this.last = n; const at = n ? cuts[n - 1]! : 0, u = t - at, len = (cuts[n] ?? T.end) - at, k = clamp(u / len, 0, 1), e = smooth(0, 1, k);
    // Dip to black on the cuts that skip years.
    this.dark = Math.max(1 - smooth(0.3, 1.8, t), n === 3 ? 1 - smooth(0, 0.7, u) : 0, n === 2 ? smooth(len - 0.5, len, u) : 0, n === 5 ? 1 - smooth(0, 0.6, u) : 0, n === 4 ? smooth(len - 0.5, len, u) : 0, smooth(T.end - 0.35, T.end - 0.05, t));
    this.lit = t < 27.6; this.snow = t < T.dusk ? 1 : t < 27.6 ? 0.5 : 0; this.title = t > T.title && t < T.end - 0.4; this.wick = n >= 5;
    for (const q of this.kits) { q.b.root.visible = n < 3; if (n >= 3) continue; const act = [...q.acts].reverse().find(([s]) => t >= s)![1]; if (q.b.acting!.emote !== act && (fresh || !q.acts.some(([s, e2]) => e2 === act && t - s > 0.1))) q.b.acting!.play(act); if (n === 2 && q.b === this.kits[0]!.b) q.yaw = 2.6; q.b.update(dt, time + q.x * 5, tv.set(q.x + Math.sin(q.yaw) * 3, 1, q.z + Math.cos(q.yaw) * 3), q.yaw, false, 9); }
    this.moths.forEach((m, i) => {
      m.root.visible = n === 1; if (n !== 1) return;
      // They come in out of the bright, all from the same side, and go round, and get closer.
      const s = clamp((u - i * 0.62) / 4.6, 0, 1), r = lerp(11, 0.75, 1 - (1 - s) ** 1.7), an = 2.2 + i * 0.34 + s * (4.4 + i * 0.3), y = g(0, 0) + lerp(7.4 + (i % 3) * 1.1, 4.7, s); m.root.position.set(Math.sin(an) * r, y + 0.2 * Math.sin(time * 5 + i), Math.cos(an) * r); m.effort = 0.4; m.fade(0.9 * smooth(0, 0.12, s) * (1 - smooth(0.86, 1, s))); m.update(dt, time + i, tv.set(0, 5, 0), Math.atan2(-Math.cos(an) - Math.sin(an) * 0.5, Math.sin(an) - Math.cos(an) * 0.5), false, 20);
    });
    { // Somebody very large comes down beside the light, folds up, and puts it out as gently as he can.
      const m = this.orrin, down = smooth(0.4, 3.6, u), show = n === 3; m.root.visible = show; if (show) { if (fresh) { m.flying = 1; m.acting.play('none'); } const x = lerp(-15, -2.7, down), z = lerp(-1, -2.3, down); m.root.position.set(x, g(x, z) + lerp(10, 0, down), z); m.flying = 1 - smooth(3.4, 4.6, u); m.effort = 0.15; if (u > 5.2 && m.acting.emote !== 'reach' && u < 8.6) m.acting.play('reach'); if (u > 8.6 && m.acting.emote !== 'sad') m.acting.play('sad'); m.update(dt, time, tv.set(0, 4, 0), Math.atan2(-x, -z), false, 5); }
    }
    { // Things that ought not to have feet.
      const on = n === 4, x = -4.4, z = -9.4, kx = x, kz = z, o = this.kettle, jolt = (s: number, d: number) => (u > s && u < s + d ? Math.sin(((u - s) / d) * Math.PI) : 0); o.visible = this.yarn.visible = on; this.mites.forEach((m) => { m.visible = false; });
      if (on) {
        const shake = jolt(2.2, 0.35) + jolt(3.1, 0.5), rise = smooth(4.2, 4.6, u), go = Math.max(0, u - 5.6), y = g(kx, kz); o.position.set(kx + go * 0.75, y - 0.3 * (1 - rise) + 0.12 * jolt(4.2, 0.5) + 0.05 * Math.abs(Math.sin(go * 9)), kz - go * 0.35); o.rotation.set(0, lerp(2.5, 1.95, rise) + 0.5 * jolt(5, 0.7), 0.09 * shake * Math.sin(u * 60) + 0.09 * Math.sin(go * 9) * (go > 0 ? 1 : 0)); node(o, 'lid').rotation.x = -0.5 * jolt(3.1, 0.3) - 0.7 * jolt(4.2, 0.45);
        const pop = smooth(6.0, 6.25, u), yx = x + 1.7, yz = z + 0.9; this.yarn.visible = pop < 0.5; this.yarn.position.set(yx, g(yx, yz) + 0.02, yz); this.yarn.scale.setScalar(0.62 * (1 + 0.12 * jolt(5.2, 0.4) * Math.sin(u * 40))); this.yarn.rotation.z = 0.12 * jolt(4.9, 1) * Math.sin(u * 34);
        this.mites.forEach((m, i) => { const h = Math.max(0, u - 6.1 - i * 0.18), hop = Math.abs(Math.sin(h * 7.5)); m.visible = pop >= 0.5 && h > 0; const mx = yx + (i ? 0.5 : -0.15) + h * (i ? 0.6 : 0.95), mz = yz - h * (i ? 0.75 : 0.3); m.position.set(mx, g(mx, mz) + hop * 0.34, mz); m.rotation.y = i ? 2.3 : 1.7; m.scale.set(1 + 0.12 * (1 - hop), 0.86 + 0.16 * hop, 1 + 0.12 * (1 - hop)); });
      }
    }
    const p = this.sim.player, w = a.wick, floor = g(0, 0);
    if (this.wick) {
      if (n === 5) { p.pos.x = 0; p.pos.y = floor + 3.62; p.pos.z = -0.08; p.yaw = Math.PI; if (u < 6.7) { if (w.emote !== 'curl') { w.play('curl'); w.snap(); } } else if (w.emote !== 'startle') w.play('startle'); }
      else {
        // Out of the door, over the step, and down.
        const f = clamp((t - T.door - 0.12) / 1.35, 0, 1), x = LANDING.x * f, z = LANDING.z * f; p.pos.x = x; p.pos.z = z; p.pos.y = Math.max(lerp(floor + 3.62, g(LANDING.x, LANDING.z), f * f) + 1.1 * Math.sin(f * Math.PI) * (1 - f * 0.4), g(x, z)); p.yaw = Math.atan2(TANSY.x - LANDING.x, TANSY.z - LANDING.z);
        const want: Emote = f < 1 ? 'startle' : t < T.title + 1.2 ? 'sprawl' : t < T.title + 3 ? 'sit' : 'tilt'; if (w.emote !== want && (want !== 'startle' || u < 0.2) && (want !== 'tilt' || t < T.title + 3.1)) w.play(want);
      }
      p.prev.x = p.pos.x; p.prev.y = p.pos.y; p.prev.z = p.pos.z; p.prevYaw = p.yaw; p.vel.x = p.vel.y = p.vel.z = 0;
    }
    { const b = this.tansy, q = b.acting!, show = n >= 6 || n === 5; b.root.visible = show; if (show) { const want: Emote = t < T.door ? 'sweep' : t < T.look + 0.9 ? 'startle' : t < T.title + 1.6 ? 'lean' : 'sweep'; if (q.emote !== want && (want !== 'startle' || t < T.door + 0.3)) q.play(want); b.update(dt, time, n > 5 ? p.pos as THREE.Vector3 : tv.set(0, 1, 0), Math.atan2(-TANSY.x, -TANSY.z), n > 5, 2); } }

    // --- camera ---
    const shot = (x: number, y: number, z: number, lx: number, ly: number, lz: number, fov: number) => { cam.position.set(x, Math.max(y, g(x, z) + 0.25), z); cam.lookAt(lx, ly, lz); cam.fov = fov; cam.updateProjectionMatrix(); this.focus.set(lx, g(lx, lz), lz); this.aim.set(lx, ly, lz); this.cut = n; };
    const f = floor, q = smooth(0.12, 0.82, k);
    if (n === 0) shot(lerp(3.4, 1.7, q), f + lerp(5.3, 0.85, q), lerp(-8.6, -10.2, q), lerp(0, 0.1, q), f + lerp(4.5, 0.95, q), lerp(0, -5.6, q), lerp(38, 46, q));
    else if (n === 1) shot(-3.4, f + 0.7, -8.6 + e * 0.8, 0.2, f + lerp(5.3, 4.7, e), 0, 50);
    else if (n === 2) { const s = this.kits[0]!; shot(s.x + 0.75, g(s.x, s.z) + 0.66, s.z - 1.5 + e * 0.16, s.x + 0.05, g(s.x, s.z) + 0.56, s.z, 40); }
    else if (n === 3) shot(lerp(8.6, 7.4, e), f + lerp(1.5, 1.2, e), lerp(-9.4, -8, e), lerp(-1.2, -0.9, e), f + lerp(4, 3.1, smooth(0.05, 0.4, k)), 0.6, 47);
    else if (n === 4) shot(lerp(-2.4, -1.4, e), g(-2.4, -14.4) + 1.15, lerp(-14.8, -14.3, e), lerp(-3.7, -2.3, smooth(0.5, 1, k)), g(-4, -9.4) + 0.5, -9.4, 42);
    else if (n === 5) shot(lerp(1.5, 0.85, e), f + lerp(4.62, 4.3, e), lerp(-2.9, -1.75, e), 0, f + 3.98, -0.02, 38);
    else if (n === 6) { const s = clamp((u - 0.1) / 1.35, 0, 1); shot(8.4, f + 1.1, -2.6, lerp(0.6, LANDING.x + 0.5, s), lerp(f + 3.9, g(LANDING.x, LANDING.z) + 0.6, s * s), lerp(0, LANDING.z - 0.5, s), 46); }
    else { // From the grass beside Wick's ear, up at the only witness.
      const dx = TANSY.x - LANDING.x, dz = TANSY.z - LANDING.z, d = Math.hypot(dx, dz), ux = dx / d, uz = dz / d, h = g(LANDING.x, LANDING.z), up = smooth(T.title - 0.4, T.title + 1.4, t);
      shot(LANDING.x - ux * lerp(1.3, 2.6, up) + uz * lerp(0.95, 2.3, up), h + lerp(0.36, 1.0, up), LANDING.z - uz * lerp(1.3, 2.6, up) - ux * lerp(0.95, 2.3, up), LANDING.x + ux * 1.3, h + lerp(0.72, 0.95, up), LANDING.z + uz * 1.3, 48);
    }
  }
  /** Hand everything back, whether it ran to the end or was skipped. */
  finish() {
    if (this.story.film) this.story.endFilm(); this.root.visible = false; this.actors.hide = false; this.line = ''; this.title = false; this.dark = 0; this.actors.wick.play('none');
    const p = this.sim.player; p.carry(LANDING.x, LANDING.z); p.yaw = p.prevYaw = Math.atan2(TANSY.x - LANDING.x, TANSY.z - LANDING.z);
  }
}
const tv = V();
