import * as THREE from 'three';
import { craft } from '../assets/craft';
import { clamp, damp, lerp, lerpAngle, Rng, smooth } from '../core/math';
import type { Sim } from '../core/sim';
import { Kit } from '../world/kit';
import { softDisc } from '../assets/soft';
import { bulge, type Crag, DEEP, type Grip, skin } from '../world/crag';
import { MOUNT, onFace } from '../world/mount';
import { gulls } from '../world/ambient';
import type { PlaceView } from '../world/place';
import { Bits, Blow } from '../vfx/blow';
import type { Actors, Moth } from './actors';
import { BLOW, type Climb, HAUL, LEDGES, STONE } from './climb';
import type { Story } from './story';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** How far off the rock Wick is: standing on a shelf, and hanging on by the paws. */
const STAND = 0.95, HANG = 0.4;
interface Limb { at: THREE.Vector3; from: THREE.Vector3; to: THREE.Vector3; u: number; v: number; t: number; for: number; w: number }
/** Where each paw is happiest: along, and up from the feet. */
const EASY = [[-0.36, 1.12], [0.36, 1.12], [-0.19, 0.14], [0.19, 0.14]] as const;

/** Puts the climb on the mountain. */
export class ClimbView {
  readonly hero = V(); heroYaw = 0; readonly bits: Bits; /** Wind on Wick, in the world. */ readonly wind = V();
  private readonly blow: Blow; private was: Climb | null = null; private out = STAND; private yaw = 0; private readonly eye = V(); private readonly gaze = V(); private readonly at = V(); private readonly n = V(); private readonly r = V(); private turn = 0; private lift = 0; private turned = 9; private rest = 0; private jolt = 0; private shift = 0;
  private readonly rocks: THREE.Mesh[] = []; private readonly mothAt = V(); private hid = 0; private after = 0;
  constructor(scene: THREE.Scene, private readonly sim: Sim, private readonly story: Story, private readonly place: PlaceView, private readonly actors: Actors, private readonly moth: Moth) {
    this.bits = new Bits(scene); this.blow = new Blow(scene); const mat = craft();
    for (let i = 0; i < 4; i++) { const k = new Kit(new Rng(60 + i)); k.box(0.7, 0.62, 0.66, 0x7d7090, 'rock', { wonk: 0.2 }); k.box(0.4, 0.5, 0.5, 0x94879f, 'rock', { p: [0.16, 0.14, 0.1], r: [0.5, 0.7, 0.2], wonk: 0.14 }); const o = new THREE.Mesh(k.done().solid, mat); o.castShadow = true; o.visible = false; this.rocks.push(o); scene.add(o); }
    // They nest on it. Below him after the first few rests, which is how he knows how high he is.
    this.birds = gulls(scene, null, MOUNT.z - 72, MOUNT.x); this.birds.visible = false;
    // A bank of evening cloud, two thirds of the way up, that has to be climbed through.
    for (let i = 0; i < 16; i++) { const g = new Rng(400 + i), o = new THREE.Sprite(new THREE.SpriteMaterial({ map: softDisc(), color: 0xffc79a, transparent: true, opacity: 0, depthWrite: false, fog: false })); o.visible = false; scene.add(o); this.mist.push({ o, u: g.range(-26, 26), v: g.range(58, 69), out: g.range(3, 15), s: g.range(11, 22) }); }
  }
  /** Left and right paw, left and right foot. */
  private readonly limbs: Limb[] = EASY.map(() => ({ at: V(), from: V(), to: V(), u: 0, v: -99, t: 1, for: 0.2, w: 0 })); private readonly on = { at: this.limbs.map((l) => l.at), w: [0, 0, 0, 0], tilt: 0 }; private crag: Crag | null = null; private catch_ = 9; private sway = 0; private sink = 0;
  /** Sets down dust where a paw lands. */ planted: ((hand: boolean) => void) | null = null;
  get paws() { return this.story.climb ? this.on : null; }
  private readonly mist: { o: THREE.Sprite; u: number; v: number; out: number; s: number }[] = [];
  private readonly birds: THREE.Mesh;
  get dark() { return this.story.climb ? Math.max(this.story.climb.dark, this.after) : this.story.summit ? 1 : 0; }
  /** World place of a spot on the flat map. Also leaves the way out from the wall in `n` and right in `r`. */
  private spot(u: number, v: number, out: number, to: THREE.Vector3) { const a = onFace(u, v, out, to); to.x += MOUNT.x; to.z += MOUNT.z; this.n.set(-Math.sin(a), 0, -Math.cos(a)); this.r.set(-Math.cos(a), 0, Math.sin(a)); return a; }

  /** Before Wick is posed. */
  update(dt: number, alpha: number) {
    const c = this.story.climb, p = this.sim.player, w = this.actors.wick; if (c && this.was !== c) this.begin(c); if (!c && this.was) this.end(); this.was = c;
    this.place.boat = c ? { x: MOUNT.x, z: MOUNT.z - 90 } : this.story.cross ? this.place.boat : null; this.place.wall = clamp(this.place.wall + (c ? 9 : -9), 0, 1); this.after = Math.max(0, this.after - dt / 1.6); if (!c) return;
    const u = lerp(c.pu, c.u, alpha), v = lerp(c.pv, c.v, alpha), grip = c.state === 'climb' || c.state === 'dangle', hang = grip || c.state === 'air' && !c.ledge && this.out < (STAND + HANG) / 2 + this.over, here = c.ledge, deep = here && here.w === undefined ? DEEP[LEDGES.indexOf(here)]! : 0, shelf = c.resting && deep > 2 ? 1.3 : STAND;
    // Hanging on, he goes out with the rock where it leans out, and leans back with it.
    this.over = bulge(u, v + 0.45, 0.2); const k0 = c.state === 'haul' ? clamp(c.t / HAUL, 0, 1) : 0, want = c.state === 'fell' ? 1.9 + this.over : hang ? HANG + this.over : c.resting && c.still > 1.1 ? deep > 2 ? deep - 0.75 : 1.45 : shelf; this.on.tilt += ((grip ? clamp(Math.atan((bulge(u, v + 0.9, 0.2) - bulge(u, v, 0.2)) / 0.9), -0.2, 0.62) : 0) - this.on.tilt) * damp(7, dt);
    if (c.state === 'haul') { const e = deep || 1.3; if (!this.edgeOut) this.edgeOut = e; this.out = lerp(e + HANG * (1 - smooth(0, 0.5, k0)) + 0.1, Math.max(shelf, e - 0.62), smooth(0.34, 1, k0)); } else { this.edgeOut = 0; const d = (want - this.out) * damp(hang ? 9 : 5, dt); this.out += d; this.wander = dt > 0 && c.state === 'stand' ? d / dt : 0; }
    this.sway += ((grip ? 0.5 * (this.limbs[0]!.u + this.limbs[1]!.u - 2 * u) : 0) - this.sway) * damp(5, dt); this.catch_ += dt; const swing = c.state === 'dangle' ? Math.min(1, c.t * 4) : this.catch_ < 0.9 ? (1 - this.catch_ / 0.9) * 0.5 : 0; this.sink += (swing - this.sink) * damp(10, dt);
    const slip = c.state === 'climb' && c.blowing > 0.1 ? 0.03 * Math.sin(c.age * 31) * c.blowing : 0, a = this.spot(u + slip + this.sway * 0.3 + this.sink * 0.16 * Math.sin(c.age * 5.2), v, this.out + 0.1 * this.sink, this.hero);
    // Up in pulls, not like a lift: the body goes after the paws.
    this.heave += ((c.state === 'climb' && this.limbs[0]!.v > 0 && this.limbs[1]!.v > 0 ? clamp(0.5 * (this.limbs[0]!.v + this.limbs[1]!.v) - (v - 0.34) - 1.12, -0.25, 0.25) : 0) - this.heave) * damp(9, dt);
    if (grip) this.hero.y -= 0.34 + 0.2 * this.sink - 0.45 * this.heave; else if (c.state === 'haul') this.hero.y -= 0.76 * (1 - smooth(0.05, 0.62, k0)) ** 1.3;
    const still = c.state === 'stand' && c.still > 1.1, go = Math.sign(c.vu) || c.face, target = grip || c.state === 'haul' ? a : still ? a + Math.PI : c.state === 'stand' || c.state === 'air' ? Math.atan2(-Math.cos(a) * go, Math.sin(a) * go) + (c.state === 'air' ? 0.5 * go : 0) : a; this.yaw = lerpAngle(this.yaw, target, damp(grip ? 13 : 9, dt)); this.heroYaw = this.yaw;
    p.pos.x = p.prev.x = this.hero.x; p.pos.y = p.prev.y = this.hero.y; p.pos.z = p.prev.z = this.hero.z; p.yaw = p.prevYaw = this.yaw; p.grounded = c.state === 'stand' || grip || c.state === 'haul'; const run = c.state === 'stand' ? c.vu : 0, walk = Math.abs(this.wander) > 0.25 ? this.wander : 0; p.vel.x = this.r.x * run + this.n.x * walk; p.vel.z = this.r.z * run + this.n.z * walk; p.vel.y = c.state === 'air' || c.state === 'fell' ? c.vv : 0;
    if (grip || c.state === 'haul' && k0 < 0.72) { w.play('climb'); w.t = c.reach - dt; w.mind = c.brace ? 1 : 0; } else if (c.state === 'stand' && c.brace) w.play('brace'); else if (still && c.still > 4 && c.resting) w.play('sit'); else if (['climb', 'brace', 'sit'].includes(w.emote)) w.play('none');
    this.wind.copy(this.r).multiplyScalar(c.windDir * (c.blowing + 0.35 * c.warning));
    this.reach(c, u, v, k0, dt);
    for (const [k, q] of this.crag!.pieces) { const t = c.loose.get(k) ?? 0; if (t < 0) { const f = clamp(1 - (-t - 2.4) / 0.8, 0, 1); q.o.visible = f < 1 || t > -0.35; q.o.position.set(0, t > -0.35 ? 0 : -7 * f * f, 0); q.o.scale.setScalar(1); } else { q.o.visible = true; const s = t > 0.25 ? 0.03 * smooth(0.25, 1.1, t) : 0; q.o.position.set(s * Math.sin(c.age * 67), 0, s * Math.cos(c.age * 53)); } }
  }
  private heave = 0; private over = 0; private edgeOut = 0; private wander = 0; private turnNext = 0;
  /** Each paw goes to a real hold, and stays on it while the body moves, until it is too far behind. */
  private reach(c: Climb, u: number, v: number, k0: number, dt: number) {
    const L = this.limbs, G = this.crag!.grips, y = v - 0.34, hang = c.state === 'climb', w = (i: number, to: number, fast = 16) => { const l = L[i]!; l.w += (to - l.w) * damp(fast, dt); this.on.w[i] = l.w; };
    if (c.state === 'dangle') { w(0, 0.0); w(1, 1); w(2, 0); w(3, 0); return; }
    if (c.state === 'haul') {
      // Both paws on the edge, then a knee, then up.
      const l = c.edge!, f = l.w === undefined ? l.v : v; for (const i of [0, 1]) { const q = L[i]!; if (k0 < 0.12) { this.spot(c.u + EASY[i]![0], f + 0.03, this.edgeOut - 0.16, this.at); q.at.lerp(this.at, damp(22, dt)); } w(i, 1 - smooth(0.5, 0.7, k0)); q.v = -99; }
      { const q = L[3]!; this.spot(c.u + 0.26, f + 0.05, this.edgeOut - 0.12, this.at); if (k0 > 0.22) q.at.lerp(this.at, damp(16, dt)); w(3, k0 < 0.75 ? 1 : 0); q.v = -99; w(2, 0); L[2]!.v = -99; } return;
    }
    if (!hang) { for (let i = 0; i < 4; i++) { w(i, 0); L[i]!.v = -99; } return; }
    const sp = Math.hypot(c.vu, c.vv), ahead = Math.min(1, sp / 1.4), du = (c.vu / (sp || 1)) * ahead, dv = (c.vv / (sp || 1)) * ahead, fresh = L[0]!.v < -50; if (fresh) { this.catch_ = Math.abs(c.swing) > 1 ? 0 : 9; }
    let busy = 0, bad = -1, worst = 0.24; for (let i = 0; i < 4; i++) { const l = L[i]!, gone = l.v > -50 && !this.solid(c, l); if (gone) l.v = -98; if (l.t < 1) { busy++; l.t = Math.min(1, l.t + dt / l.for); const e = smooth(0, 1, l.t); l.at.lerpVectors(l.from, l.to, e).addScaledVector(this.n, 0.15 * Math.sin(Math.PI * l.t)); if (l.t >= 1) { this.planted?.(i < 2); if (i < 2 || Math.random() < 0.4) this.bits.burst(l.at, 2, 0xc8a080, 0.35, 0.03, 0.2); } } }
    for (let n = 0; n < 4; n++) { const i = (n + this.turnNext) % 4, l = L[i]!; if (l.t < 1) continue; const d = l.v < -50 ? 9 : Math.hypot(l.u - u - EASY[i]![0] - du * 0.06, l.v - y - EASY[i]![1] - dv * 0.04); if (d > worst && !(busy && L[i ^ 1]!.t < 1 && d < 0.62)) { worst = d; bad = i; } }
    if (bad >= 0 && (busy < 2 || worst > 2)) {
      const todo = fresh ? [0, 1, 2, 3] : [bad]; this.turnNext = bad + 1; for (const i of todo) {
        const l = L[i]!, E = EASY[i]!, tu = u + E[0] + du * 0.26, tv = y + E[1] + dv * (i < 2 ? 0.3 : 0.24); let best: Grip | null = null, near = i < 2 ? 0.42 : 0.3; for (const g of G) { const d = Math.hypot((g.u - tu) * 1.15, g.v - tv); if (d < near && !L.some((q, k) => k !== i && Math.hypot(q.u - g.u, q.v - g.v) < 0.1)) { const p = this.solid(c, { u: g.u, v: g.v, piece: g.piece }); if (p) { near = d; best = g; } } }
        l.from.copy(l.v < -50 && l.w < 0.2 ? this.hero : l.at); if (l.v < -50 && l.w < 0.2) l.from.addScaledVector(this.r, E[0]).setY(this.hero.y + E[1]); l.u = best ? best.u : tu; l.v = best ? best.v : tv; this.spot(l.u, l.v, best ? best.out + (i < 2 ? 0.1 : 0.12) : skin(tu, tv) + 0.1, l.to); if (best) l.to.y += i < 2 ? 0.07 : 0.05; l.t = 0; l.for = fresh ? (i < 2 ? 0.1 : this.catch_ < 1 ? 0.55 : 0.22) : clamp(0.3 - 0.06 * sp, 0.14, 0.24);
      }
    }
    for (let i = 0; i < 4; i++) w(i, fresh && i > 1 && this.catch_ < 0.4 ? 0.2 : 1, 22);
  }
  /** Not a hold on a piece that has gone. */
  private solid(c: Climb, g: { u: number; v: number; piece?: string }) { if (!c.loose.size) return true; const key = g.piece ?? this.crag!.grips.find((q) => q.u === g.u && q.v === g.v)?.piece; return !key || (c.loose.get(key) ?? 0) >= 0; }
  private begin(c: Climb) { this.crag = this.place.cling(); for (const l of this.limbs) { l.v = -99; l.w = 0; l.t = 1; } this.catch_ = 9; this.sink = this.sway = 0; this.after = 1; this.actors.aboard = true; this.moth.root.visible = true; this.rest = 0; this.turn = this.lift = 0; this.turned = 9; this.out = STAND; this.shift = 0; this.spot(c.u, c.v, STAND, this.hero); this.yaw = Math.atan2(this.r.x, this.r.z); this.mothAt.copy(this.hero).add(V(0.6, 1.2, -0.4)); this.hid = c.v > 55 ? 1 : 0; }
  private lens: THREE.PerspectiveCamera | null = null;
  private end() { if (this.lens) { this.lens.far = 420; this.lens.updateProjectionMatrix(); } this.actors.aboard = false; this.moth.root.visible = false; this.moth.root.scale.setScalar(0.82); this.actors.wick.play('none'); this.sim.player.grounded = true; this.wind.set(0, 0, 0); this.blow.mesh.visible = false; for (const o of this.rocks) o.visible = false; for (const q of this.mist) q.o.visible = false; this.birds.visible = false; for (const q of this.crag!.pieces.values()) { q.o.visible = true; q.o.position.set(0, 0, 0); } }

  /** After Wick is posed. */
  play(dt: number, time: number, camera: THREE.Camera) {
    this.bits.update(dt); const c = this.story.climb; if (!c) return; const m = this.moth, A = m.acting;
    // --- Flicker flies alongside, until the wax begins. After that she is in the scarf ---
    this.hid += ((c.v > 55.5 ? 1 : 0) - this.hid) * damp(1.6, dt); const h = this.hid, a = this.yaw; this.spot(c.u + 0.85 * Math.sin(time * 0.5) * (1 - 0.6 * this.rest) + lerp(0.5, c.rest === 8 ? 1.1 : -1.1, this.rest), c.v + 1.15 + 0.16 * Math.sin(time * 1.7), 1.15 + 0.3 * Math.sin(time * 0.8), this.at); if (c.blowing > 0) this.at.addScaledVector(this.wind, 0.7);
    this.gaze2.set(this.hero.x - Math.sin(a) * 0.2, this.hero.y + 0.5, this.hero.z - Math.cos(a) * 0.2); this.at.lerp(this.gaze2, smooth(0.15, 0.9, h)); this.mothAt.lerp(this.at, h > 0.6 ? 1 : damp(3.4, dt)); m.flying = h > 0.8 ? 0 : 1; m.effort = c.blowing * 0.6; m.root.scale.setScalar(lerp(0.82, 0.5, smooth(0.4, 1, h))); m.root.position.copy(this.mothAt); A.play(h > 0.7 ? 'hide' : c.warning > 0 ? 'startle' : 'none');
    // The one time it goes wrong. She is there before he has finished slipping.
    const save = c.state === 'dangle' ? smooth(0.12, 0.38, c.t) : 0; if (save > 0) { this.at.copy(this.hero).addScaledVector(this.r, -0.34).addScaledVector(this.n, 0.18); this.at.y += 1.42 + 0.05 * Math.sin(time * 23); this.mothAt.lerp(this.at, Math.max(save, damp(14, dt))); m.root.position.copy(this.mothAt); m.flying = 1; m.effort = 1; A.play('reach'); const l = this.limbs[0]!; l.at.copy(this.mothAt); l.at.y -= 0.12; l.u = c.u - 0.3; l.v = -99; l.w = this.on.w[0] = save; }
    const face = h > 0.6 ? a + Math.PI : Math.atan2(this.hero.x - this.mothAt.x, this.hero.z - this.mothAt.z); m.update(dt, time, this.gaze2.set(this.mothAt.x + Math.sin(face), this.mothAt.y, this.mothAt.z + Math.cos(face)), face, false, 5);
    this.spot(c.u, c.v, 0.6, this.gaze2); this.gaze2.y += 0.8; this.blow.update(dt, this.gaze2, this.at.copy(this.r).multiplyScalar(c.windDir), camera, c.warning, c.blowing);
    // --- things that come down: dust first, where the stone is going to be ---
    this.rocks.forEach((o, i) => { const s = c.stones[i]; o.visible = !!s && s.t >= STONE.warn; if (!s) return; this.spot(s.u, s.v, 0.55, o.position); o.rotation.set(s.t * 7, i, s.t * 5); if (s.t < STONE.warn && Math.random() < dt * 46) { this.spot(s.u + (Math.random() - 0.5) * 0.5, c.v + 1.6 + Math.random() * 3, 0.45, this.at); this.bits.burst(this.at, 1, 0xd8c8c8, 0.25, 0.06, -3, 7); } });
    if (c.state === 'climb' && this.place.mount && Math.random() < dt * 8) for (const t of c.loose.values()) if (t > 0.3) { this.spot(c.u + (Math.random() - 0.5), c.v - 0.3, 0.4, this.at); this.bits.burst(this.at, 2, 0xb0705c, 0.4, 0.06, 0.5); break; }
    this.birds.visible = true; (this.birds.material as THREE.ShaderMaterial).uniforms.uY!.value = lerp(6, 62, c.high);
    for (const q of this.mist) { const near = smooth(34, 56, c.v) * (1 - smooth(86, 104, c.v)); q.o.visible = near > 0.01; if (!q.o.visible) continue; q.u += dt * (0.5 + 2.5 * c.blowing * c.windDir); if (q.u > 27) q.u -= 54; if (q.u < -27) q.u += 54; this.spot(q.u, q.v, q.out + 1, q.o.position); const d = q.o.position.distanceTo(camera.position); q.o.scale.set(q.s, q.s * 0.42, 1); q.o.material.opacity = 0.42 * near * smooth(27, 20, Math.abs(q.u)) * smooth(2, 8, d); }
    this.jolt *= Math.exp(-dt * 6);
  }
  private readonly gaze2 = V();
  bump(k: number) { this.jolt = Math.max(this.jolt, k); }
  chips(n: number, color = 0x9d8fa8) { this.at.copy(this.hero); this.at.y += 0.5; this.bits.burst(this.at, n, color, 1.3, 0.07, 0.8); }
  pop(u: number, v: number) { this.spot(u, v, 0.4, this.at); this.bits.burst(this.at, 16, 0xb0705c, 1.6, 0.12, 0.4); }

  /** Off to seaward, looking at the rock. When Wick stops to rest it comes round to show how far down it all is. */
  camera(dt: number, cam: THREE.PerspectiveCamera, lookX: number, lookY: number) {
    const c = this.story.climb; if (!c) return; if (Math.abs(lookX) + Math.abs(lookY) > 0.0005) this.turned = 0; else this.turned += dt; this.turn = clamp(this.turn - lookX, -1.15, 1.15); this.lift = clamp(this.lift + lookY, -0.5, 0.75); if (this.turned > 2.2) { const k = damp(1.1, dt); this.turn -= this.turn * k; this.lift -= this.lift * k; }
    const quiet = c.resting && c.still > 1.8 && c.v > 5; this.rest += ((quiet ? 1 : 0) - this.rest) * damp(quiet ? 1.1 : 4, dt); const q = smooth(0, 1, this.rest); this.shift += (clamp(c.vu * 0.22, -0.9, 0.9) - this.shift) * damp(1.6, dt);
    // Close, and off to one side, so that there is always sky and a long way down in the picture.
    const narrow = 1 - smooth(0.6, 1.2, cam.aspect); this.side += (this.sideOf(c.v) - this.side) * damp(0.55, dt); this.wide += ((c.state === 'air' ? 1 : c.state === 'dangle' ? -0.9 : c.blowing > 0 ? 0.7 : 0) - this.wide) * damp(c.state === 'dangle' ? 5 : 2.5, dt); this.tip += ((c.vv > 0.3 && c.state === 'climb' ? 1 : 0) - this.tip) * damp(0.8, dt);
    this.spot(c.u, c.v, 0, this.at); const N = this.n, R = this.r, H = this.hero, ang = this.turn + this.side * (1 - 0.45 * narrow), far = 4.9 + 1.1 * this.wide + 1.3 * narrow, up = 1.5 - 0.95 * this.tip + this.lift * 5, cs = Math.cos(ang) * far, sn = Math.sin(ang) * far;
    this.eye.copy(H).addScaledVector(N, cs).addScaledVector(R, sn); this.eye.y += up; this.gaze.copy(H).addScaledVector(R, this.shift + 0.5 * Math.sign(this.side) * -1 * (1 - narrow)).addScaledVector(N, 0.3); this.gaze.y += 0.85 + 0.45 * this.tip - this.lift * 0.6;
    // On the shelf with the chair, from the other side, so that the chair is beside Wick.
    const s = c.rest === 8 ? -1 : 1;
    // Over the shoulder: the sea, the town, and the ship going away.
    this.q1.copy(H).addScaledVector(N, -1.75).addScaledVector(R, (2.5 - 1.5 * narrow) * s); this.q1.y += 1.85 + this.lift * 2; { const w = (0.45 + 0.14 * c.high) * (1 - 0.55 * narrow) * s + this.turn; this.q2.copy(this.q1).addScaledVector(N, 10 * Math.cos(w)).addScaledVector(R, -10 * Math.sin(w)); this.q2.y -= 2.2 + 0.9 * c.high; } this.eye.lerp(this.q1, q); this.gaze.lerp(this.q2, q);
    // Never inside the rock.
    const dx = this.eye.x - MOUNT.x, dz = this.eye.z - MOUNT.z, r = Math.hypot(dx, dz), a = Math.atan2(-dx, -dz); if (Math.abs(a) < 0.8) { onFace(a * Math.hypot(H.x - MOUNT.x, H.z - MOUNT.z), this.eye.y, 0.75 + bulge(a * Math.hypot(H.x - MOUNT.x, H.z - MOUNT.z), this.eye.y - 0.3, 0.5), this.q1); const min = Math.hypot(this.q1.x, this.q1.z); if (r < min) { this.eye.x = MOUNT.x + (dx / r) * min; this.eye.z = MOUNT.z + (dz / r) * min; } }
    cam.position.copy(this.eye); const j = this.jolt + 0.12 * c.blowing; if (j > 0.01) { cam.position.y += j * 0.12 * Math.sin(c.age * 53); cam.position.x += j * 0.1 * Math.sin(c.age * 41); } cam.lookAt(this.gaze); if (Math.abs(cam.fov - 52) > 0.01 || cam.far < 900) { this.lens = cam; cam.far = 900; cam.fov = 52; cam.updateProjectionMatrix(); }
  }
  private side = -0.7; private wide = 0; private tip = 0; /** Which side it is watched from: always from where the sea is. */
  private sideOf(v: number) { return v < 15 ? -0.72 : v < 41 ? 0.7 : v < 56 ? -0.75 : v < 71 ? 0.72 : v < 88 ? -0.72 : 0.68; }
  private readonly q1 = V(); private readonly q2 = V();
  /** Whether a gust is on the way. */ get coming() { const c = this.story.climb; return !!c && c.windT >= 0 && c.windT < BLOW.warn + BLOW.blow; }
}
