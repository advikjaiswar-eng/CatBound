import * as THREE from 'three';
import { lerp, type V3 } from '../core/math';
import { air } from './air';
import type { KeeperView, WickView } from './bodies';
import { ATTACK, DODGE, FLOOR, grow, HOP, LAND, LANDED, LEAP, MEET, SCRAPE, SWINGS, TINTS, TREAD, WHIFF, type Cue, type Spot, type Tint } from './cues';
import { parried, type Duel, type DuelEvent, type Keeper, type Wick } from './duel';
import { Chips, FINE, Flashes, kit, Lights, Marks, Ribbon, Rings, Smoke, Sparks, WAVE } from './fxkit';
import { KEEPER, ringAt } from './keeper';
import type { Lens } from './lens';
import { mix, onBlade, REST, type Pose } from './pose';
import { WICK } from './wick';

/** Where a cue plays: who struck, where it landed, which way the weapon was going, and how big to make it. */
interface Scene { who: 0 | 1; p: THREE.Vector3; dir: THREE.Vector3; axis: THREE.Vector3; big: number }
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), rnd = (a = 1, b = 0) => b + (a - b) * Math.random();
const CHIP = { stone: [0x5a6068, 0x474c54, 0x74706c], wax: [0xb9ae90, 0xa79a7a, 0xcfc4a6], cloth: [0x5e6c9c, 0x2f9c8c, 0xd0601f] };
/** How far along each weapon the ribbon starts and ends. The snuffer's own cap is thicker than its pole, so his begins further out. */
const REACH = [[0.62, WICK.blade[1] + 0.02], [1.0, KEEPER.blade[1] + 0.06]] as const;

/**
 * Plays the cue sheets in `cues.ts` over the fight. It listens to what has already happened and never answers back.
 * All of it runs on the fight's clock, so 25% speed shows every effect at 25% speed.
 */
export class Fx {
  readonly sparks: Sparks; readonly smoke: Smoke; readonly marks: Marks; readonly flashes: Flashes; readonly rings: Rings; readonly chips: Chips; readonly lights = new Lights(); readonly ribbons: [Ribbon, Ribbon];
  /** What the sound needs to play for a cue. */ onSound: (c: Extract<Cue, { kind: 'sound' }>, who: 0 | 1) => void = () => undefined; /** Every cue as it plays, for the tests. */ onCue: ((c: Cue, frame: number) => void) | null = null;
  private readonly queue: { at: number; cue: Cue; s: Scene }[] = []; private readonly live: [Cue & { kind: 'trail' } | null, Cue & { kind: 'trail' } | null] = [null, null]; private readonly next = [0, 0]; private landed = false; private pull: { cue: Cue & { kind: 'pull' }; who: 0 | 1 } | null = null; private pullK = 0; private pullWas = 0; private blast = -1e6; private readonly shapes: THREE.Group; private readonly swords: THREE.Mesh[]; private readonly tmp: Pose = { ...REST };
  constructor(scene: THREE.Scene, warp: THREE.Scene, private readonly duel: Duel, private readonly views: { wick: WickView; keeper: KeeperView }) {
    this.marks = new Marks(scene); this.rings = new Rings(scene); this.chips = new Chips(scene); this.smoke = new Smoke(scene); this.sparks = new Sparks(scene); this.ribbons = [new Ribbon(scene, warp), new Ribbon(scene, warp)]; this.flashes = new Flashes(scene);
    const wire = (c: number) => new THREE.MeshBasicMaterial({ color: c, wireframe: true, depthTest: false, transparent: true, opacity: 0.6 }), post = (r: number, h: number, c: number) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 14, 1, true), wire(c)); m.position.y = m.userData.up = h / 2; m.renderOrder = 19; return m; };
    this.swords = [new THREE.Mesh(new THREE.CylinderGeometry(WICK.thick, WICK.thick, 1, 8), wire(0xff3b30)), new THREE.Mesh(new THREE.CylinderGeometry(KEEPER.thick, KEEPER.thick, 1, 8), wire(0xff3b30))]; for (const s of this.swords) s.renderOrder = 19;
    this.shapes = new THREE.Group(); this.shapes.add(post(WICK.radius, WICK.height, 0x1d6bff), post(KEEPER.radius, KEEPER.height, 0x1d6bff), ...this.swords); this.shapes.visible = false; scene.add(this.shapes);
  }
  set show(v: boolean) { this.shapes.visible = v; }
  /** Dimmer contacts and lights, and no leaping. */ set reduced(v: boolean) { kit.uFlash.value = v ? 0.25 : 1; }
  get reduced() { return kit.uFlash.value < 1; }
  clear() { for (const p of [this.sparks, this.smoke, this.marks, this.flashes, this.rings, this.chips, this.lights, ...this.ribbons]) p.clear(); this.queue.length = 0; this.live[0] = this.live[1] = this.stain[0] = this.stain[1] = null; this.met = this.floorT = -99; this.pull = null; this.pullK = this.pullWas = 0; this.blast = -1e6; air.uBlast.value.w = 0; }

  private body(i: 0 | 1): Wick | Keeper { return i ? this.duel.keeper : this.duel.wick; }
  /** A point on a weapon where the fight has it now. */
  private on(i: 0 | 1, d: number, out = V()) { const b = this.body(i); onBlade(out, b, b.pose, d); return out; }
  private stage(who: 0 | 1, at: V3 | null, big = 1): Scene {
    const dir = this.ribbons[who].going.clone(); if (dir.lengthSq() < 1e-6) dir.set(0, -1, 0); const a = this.on(0, 0.4), b = this.on(0, 1.4); return { who, p: at ? V(at.x, at.y, at.z) : this.on(who, REACH[who][1]), dir: dir.normalize(), axis: b.sub(a).normalize(), big };
  }
  private cue(list: readonly Cue[], s: Scene, from = this.duel.t) { for (const c of list) this.queue.push({ at: from + c.f, cue: c, s }); }

  handle(e: DuelEvent) {
    const { wick: w, keeper: k } = this.duel, calm = this.reduced ? 0.4 : 1;
    switch (e.type) {
      case 'begin': this.clear(); return;
      case 'wind': this.next[1] = 0; return;
      case 'swing': this.next[0] = 0; this.landed = false; return;
      case 'cut': this.landed = true; this.views.keeper.flash = 0.45 * calm; this.cue(LAND[e.heavy ? 'heavy' : 'light'], this.stage(0, e.at)); return;
      case 'blow': {
        // A blow that met something leaves its ribbon hanging there. Only one that met nothing goes on.
        if (e.ruling === 'sharp' || e.ruling === 'clean') this.views.wick.spark = (e.ruling === 'sharp' ? 1 : 0.3) * calm;
        // Struck by the same landing that broke the floor: one bright shape is enough, and it belongs to him.
        if (this.floorT === this.duel.t) for (let i = this.queue.length; i--; ) if (this.queue[i]!.cue.stage === 'contact') this.queue.splice(i, 1);
        if (e.ruling !== 'dodged' && e.ruling !== 'jumped' && !e.ring) { this.stopped = true; this.met = this.duel.t; } if (e.ruling === 'hit') this.views.wick.flash = 0.35 * calm;
        this.cue(MEET[e.ruling], this.stage(1, e.at, parried(e.ruling) ? grow(e.n, e.last, e.many) : 1)); return;
      }
      // The same blow, going on into the floor a moment after it met him: dust and stone, but one bright shape is enough.
      case 'floor': { const l = FLOOR[e.attack] ?? MEET.floor; this.floorT = this.duel.t; this.cue(this.duel.t - this.met < 12 ? l.filter((c) => c.stage !== 'contact') : l, this.stage(1, { ...e.at, y: 0.05 })); return; }
      case 'ring': this.rings.ring(this.duel.t, V(e.at.x, 0.03, e.at.z), V(0, 1, 0), 9.5, WAVE, 'wave', 'void'); return;
      case 'scrape': { const s = this.stage(1, { ...e.at }); s.dir.y = 0; this.cue(SCRAPE[e.hard ? 'hard' : 'soft'], s); return; }
      case 'leap': this.cue(LEAP, { ...this.stage(1, { x: k.x, y: 0, z: k.z }), dir: V(0, 1, 0) }); return;
      case 'jump': case 'land': this.cue(e.type === 'jump' ? HOP : LANDED, { ...this.stage(0, { x: w.x, y: 0, z: w.z }), dir: V(0, 1, 0) }); return;
      case 'dodge': this.cue(DODGE, { ...this.stage(0, { x: w.x, y: 0, z: w.z }), dir: V(w.vx, 0, w.vz) }); return;
      case 'step': if (e.run) { const b = e.who === 'keeper' ? 1 : 0, f = this.body(b).feet; const q = f.l.y < f.r.y ? f.l : f.r; this.cue(TREAD, this.stage(b, { x: q.x, y: 0, z: q.z }, b ? 1 : 0.7)); } return;
      default:
    }
  }

  /** After every frame of the fight, once its news has been handled. */
  tick() {
    const t = this.duel.t, { wick: w, keeper: k } = this.duel;
    // His sheet and Wick's, by the frame each is really on.
    const sheets = [w.state === 'attack' ? SWINGS[w.n]! : null, k.state === 'attack' ? ATTACK[k.attack.name] : null], at = [w.f, k.f];
    for (const i of [0, 1] as const) { const l = sheets[i]; if (!l) { if (!i || !this.stopped) this.live[i] = null; continue; } const sorted = l; while (this.next[i]! < sorted.length && sorted[this.next[i]!]!.f <= at[i]!) { const c = sorted[this.next[i]!++]!; if (c.f === at[i]!) this.play(c, this.stage(i, null), t); } }
    if (w.state === 'attack' && w.n === 2 && w.f === WHIFF.f && w.stop === 0 && !this.landed) { const s = this.stage(0, null); if (s.p.y < 0.6) { this.landed = true; this.cue(WHIFF.cues, s); } }
    for (let i = 0; i < this.queue.length; i++) { const q = this.queue[i]!; if (q.at > t) continue; this.queue.splice(i--, 1); this.play(q.cue, q.s, t); }
    // The ribbon follows the weapon along the very path it is drawn on, in steps finer than any screen shows.
    for (const i of [0, 1] as const) {
      const b = this.body(i), c = this.live[i], r = this.ribbons[i], f = i ? k.f - k.lag : w.f; if (!c) continue; if (f > c.till) { this.live[i] = null; continue; }
      for (let j = r.length && this.going[i] ? 1 : 0; j <= FINE; j++) { const q = j / FINE, place = { x: lerp(b.px, b.x, q), z: lerp(b.pz, b.z, q), y: lerp(b.oy, b.y, q), yaw: b.pyaw + Math.atan2(Math.sin(b.yaw - b.pyaw), Math.cos(b.yaw - b.pyaw)) * q }; mix(this.tmp, b.was, b.pose, q); onBlade(this.a, place, this.tmp, REACH[i][1]); onBlade(this.b, place, this.tmp, REACH[i][0]); r.add(t - 1 + q, this.a, this.b); } r.round(); this.going[i] = true; if (i && this.stopped) this.live[1] = null;
    }
    this.stopped = false;
    for (const i of [0, 1] as const) if (!this.live[i]) this.going[i] = false;
    // The wave throws grit up off its front, so it can be seen coming from as low as Wick's eyes are.
    const ring = this.duel.ring; if (ring) { const r = ringAt(t - ring.t + 1); if (r > 0.4) for (let i = 0; i < 3; i++) { const a = rnd(6.283), x = ring.x + Math.sin(a) * r, z = ring.z + Math.cos(a) * r; if (Math.hypot(x, z) < 9.2) { this.smoke.puff(t, V(x, 0.05, z), Math.sin(a) * 1.6, rnd(0.9, 0.4), Math.cos(a) * 1.6, rnd(30, 18), 0.14, rnd(0.5, 0.3)); if (i === 0) this.sparks.spark(t, V(x, 0.06, z), V(Math.sin(a) * 2, rnd(4.5, 2), Math.cos(a) * 2), rnd(26, 14), 0.008, 0.02, 'void'); } } }
    // Air drawn in while he gathers, let go all at once.
    this.pullWas = this.pullK; const p = this.pull; if (p) { const b = this.body(p.who), f = b.state === 'attack' ? (p.who ? k.f : w.f) : 999, n = (f - p.cue.f) / Math.max(1, p.cue.till - p.cue.f); if (n > 1) this.pull = null; else this.pullK += (p.cue.k * n * n * (3 - 2 * n) - this.pullK) * 0.4; } if (!this.pull) this.pullK *= 0.45;
  }
  private readonly a = V(); private readonly b = V(); private readonly going = [false, false]; private stopped = false; private met = -99; private floorT = -99; private readonly stain: [{ at: number; tint: Tint } | null, { at: number; tint: Tint } | null] = [null, null];

  private spot(s: Spot, q: Scene) { const b = this.body(q.who); return s === 'touch' ? q.p.clone() : s === 'under' ? V(q.p.x, 0, q.p.z) : s === 'head' ? this.on(q.who, REACH[q.who][1]) : V(q.who || q.dir.y !== 0 ? b.x : q.p.x, 0, q.who || q.dir.y !== 0 ? b.z : q.p.z); }
  /** One cue, on the frame it is due. */
  private play(c: Cue, s: Scene, now: number) {
    this.onCue?.(c, now); const { wick: w, keeper: k } = this.duel, g = s.big;
    switch (c.kind) {
      case 'pull': {
        this.pull = { cue: c, who: s.who }; const b = this.body(s.who), wait = Math.max(1, c.till - c.f - 16), small = s.who ? 1 : 0.55;
        for (let i = 0; i < c.motes; i++) { const a = rnd(6.283), r = rnd(2.7, 0.8) * small, low = Math.random() < 0.7, p = V(b.x + Math.sin(a) * r, low ? 0.03 : rnd(1.5, 0.3) * small, b.z + Math.cos(a) * r), side = rnd(1.0, 0.35) * small; this.sparks.mote(now + rnd(wait), p, V(Math.cos(a) * side, rnd(0.35), -Math.sin(a) * side), rnd(25, 16), rnd(0.013, 0.006), s.who ? 'iron' : 'gold', s.who); } return;
      }
      case 'glint': this.flashes.flash(now, s.p, s.axis, V(0, 1, 0), c.size * 0.62, 7, c.tint, s.who ? 5.2 : 3, 1, s.who); return;
      case 'sound': this.onSound(c, s.who); return;
      case 'trail': { this.live[s.who] = c; const r = this.ribbons[s.who]; if (!r.length) r.clear(); else r.lift(); this.stain[s.who] = null; this.dye(s.who, c.tint); r.look.uEdge.value = c.edge; r.look.uSolid.value = c.body; this.going[s.who] = false; return; }
      case 'stain': this.stain[s.who] = { at: now, tint: c.tint }; return;
      case 'flash': { const cut = !s.who, out = this.fling(s, V()); this.flashes.flash(now, s.p, cut ? s.dir : s.axis, out, c.size * g, c.frames, c.tint, c.power * (0.85 + 0.15 * g)); return; }
      case 'light': { const p = s.p.clone(); p.y = Math.max(p.y, 0.35) + 0.1; this.lights.light(now, p, c.tint, c.power * g * g, Math.round(c.frames * g)); return; }
      case 'ring': { const n = c.look === 'bell' ? V(w.x - k.x, 0, w.z - k.z).normalize().setY(0.55).normalize() : V(0, 1, 0), p = c.look === 'bell' ? s.p : V(s.p.x, 0.035, s.p.z); this.rings.ring(now, p, n, c.size * g, Math.round(c.frames * g), c.look, c.tint); return; }
      case 'sparks': {
        const d = this.fling(s, V()), v = V(); for (let i = 0; i < Math.round(c.n * g); i++) { v.set(rnd(1, -1), rnd(1, -1), rnd(1, -1)).normalize().multiplyScalar(c.wide * rnd(1.5, 0.4)).add(d).normalize().multiplyScalar(c.speed * g * (0.3 + 0.9 * Math.random() ** 1.6)); if (v.y < 0 && s.p.y < 0.3) v.y *= -0.7; const long = Math.random(); this.sparks.spark(now, s.p, v, rnd(38, 13) * (0.6 + 0.4 * long), 0.005 + 0.009 * (1 - long) ** 2, 0.014 + 0.026 * long, c.tint); } return;
      }
      case 'embers': { const d = this.fling(s, V()); for (let i = 0; i < Math.round(c.n * g); i++) { const a = rnd(6.283), r = rnd(1.7, 0.3); this.sparks.ember(now + rnd(3), s.p, V(Math.sin(a) * r + d.x * 1.3, rnd(2.6, 0.6), Math.cos(a) * r + d.z * 1.3), rnd(320, 170), rnd(0.0125, 0.006), c.tint); } return; }
      case 'dust': {
        const p0 = this.spot(c.spot, s), a0 = rnd(6.283); for (let i = 0; i < c.n; i++) { const a = a0 + ((i + rnd(0.6, -0.6)) / c.n) * 6.283, sn = Math.sin(a), cs = Math.cos(a), v = c.speed * rnd(1.25, 0.7), r = c.speed < 0 ? rnd(2.0, 1.2) : 0.12 * c.size * 2, size = c.size * g * rnd(1.25, 0.8); this.smoke.puff(now + (c.speed < 0 ? rnd(8) : 0), V(p0.x + sn * r, 0.05, p0.z + cs * r), sn * v, c.speed < 0 ? 0.02 : rnd(0.16, 0.03), cs * v, c.speed < 0 ? rnd(30, 20) : rnd(78, 44), size * 0.34, size); } return;
      }
      case 'chips': {
        const p = this.spot(c.spot, s), d = this.fling(s, V()), col = CHIP[c.of]; if (c.spot !== 'touch' || p.y < 0.12) { p.y = 0.05; d.multiplyScalar(0.45); }
        for (let i = 0; i < c.n; i++) { const a = rnd(6.283), v = V(Math.sin(a) * 0.55 + d.x, rnd(1.15, 0.35) + Math.max(0, d.y) * 0.4, Math.cos(a) * 0.55 + d.z).multiplyScalar(c.speed * rnd(1, 0.35)), z = c.of === 'stone' ? rnd(0.062, 0.018) : c.of === 'wax' ? rnd(0.034, 0.012) : rnd(0.045, 0.02), size = c.of === 'cloth' ? V(z, 0.004, z * rnd(0.6, 0.3)) : c.of === 'wax' ? V(z, z * 0.62, z) : V(z, z * rnd(0.9, 0.5), z * rnd(1.2, 0.7)); this.chips.chip(now, p, v, rnd(300, 190), size, col[i % col.length]!, c.of === 'cloth' ? { g: 3.2, drag: 2.6, keep: 0.05 } : c.of === 'wax' ? { g: 10, drag: 1.0, keep: 0.12 } : { g: 11, drag: 0.9, keep: 0.34 }); } return;
      }
      case 'shove': air.uBlast.value.set(s.p.x, s.p.z, 0, c.power * g); this.blast = now; return;
      case 'mark': { const p = this.spot(c.spot, s), turn = c.look === 'slash' ? Math.atan2(s.dir.z || 0.01, s.dir.x || 0.01) + rnd(0.2, -0.2) : rnd(6.283), r = Math.hypot(p.x, p.z); if (r > 9.2) return; this.marks.mark(now, c.look, p.x, p.z, turn, (c.size * g) / 2 * rnd(1.08, 0.94), c.frames, c.tint, c.hot ?? 0); return; }
    }
  }
  private dye(who: 0 | 1, tint: Tint) { const l = this.ribbons[who].look, t = TINTS[tint] as { hot: readonly number[]; deep: readonly number[] }; l.uHot.value.setRGB(t.hot[0]!, t.hot[1]!, t.hot[2]!).multiplyScalar(2.3); l.uBody.value.setRGB(t.deep[0]!, t.deep[1]!, t.deep[2]!); }
  /** Which way things fly off a contact: on the way the weapon was going, up, and out to the side the eye can see. */
  private fling(s: Scene, out: THREE.Vector3) {
    const { wick: w, keeper: k } = this.duel, tx = s.who ? w.x - k.x : k.x - w.x, tz = s.who ? w.z - k.z : k.z - w.z, l = Math.hypot(tx, tz) || 1; out.copy(s.dir).multiplyScalar(0.62); const across = Math.abs(out.x * tz - out.z * tx) / l; if (across < 0.35) { const q = this.duel.t % 2 ? 1 : -1; out.x += (tz / l) * 0.5 * q; out.z -= (tx / l) * 0.5 * q; } out.y = Math.abs(out.y) * 0.35 + 0.42; return out.normalize();
  }

  /** `alpha`: how far the picture is between the last frame of the fight and this one. */
  update(alpha: number, cam: THREE.PerspectiveCamera, lens: Lens) {
    const now = this.duel.t - 1 + alpha, { wick: vw, keeper: vk } = this.views; kit.uNow.value = now; kit.uDeep.value = lens.deep ?? this.far; kit.uRes.value.copy(lens.dots); kit.uPixel.value = (2 * Math.tan((cam.fov * Math.PI) / 360)) / lens.lines;
    kit.uHead.value[0]!.lerpVectors(vw.base, vw.tip, 0.86); kit.uHead.value[1]!.lerpVectors(vk.base, vk.tip, 0.82); kit.uAim.value[0]!.subVectors(vw.tip, vw.base).normalize(); kit.uAim.value[1]!.subVectors(vk.tip, vk.base).normalize(); const p = this.pull?.who ?? this.lastPull; this.lastPull = p; const h = kit.uHead.value[p]!; air.uPull.value.set(h.x, h.y, h.z, lerp(this.pullWas, this.pullK, alpha)); if (air.uPull.value.w < 0.004) air.uPull.value.w = 0;
    // The picture runs a little behind the fight, so a swing must not change colour before the weapon is seen to arrive.
    for (const i of [0, 1] as const) { const q = this.stain[i]; if (q && now >= q.at) { this.dye(i, q.tint); this.ribbons[i].look.uSolid.value *= 0.8; this.stain[i] = null; } }
    const b = air.uBlast.value; b.z = now - this.blast; if (b.z > 200) b.w = 0; for (const x of [this.sparks, this.smoke, this.marks, this.flashes, this.rings, this.chips, this.lights, ...this.ribbons]) x.update(now);
    if (this.shapes.visible) {
      const w = this.duel.wick, k = this.duel.keeper, put = (o: THREE.Object3D, v: { root: THREE.Object3D }) => { o.position.x = v.root.position.x; o.position.z = v.root.position.z; o.position.y = o.userData.up + v.root.position.y; }; put(this.shapes.children[0]!, vw); put(this.shapes.children[1]!, vk);
      const hot = [w.striking, k.state === 'attack' && k.attack.blows.some((q) => k.f >= q.f && k.f < q.f + (q.on ?? 3))]; [vw, vk].forEach((v, i) => { const s = this.swords[i]!, part = i ? KEEPER.blade : WICK.blade, len = part[1] - part[0], q = V().copy(v.dir).applyQuaternion(v.root.quaternion); s.visible = hot[i]!; s.scale.y = len; s.position.copy(v.tip).addScaledVector(q, -len / 2); s.quaternion.setFromUnitVectors(V(0, 1, 0), q); });
    }
  }
  private lastPull: 0 | 1 = 1; private readonly far = kit.uDeep.value;
  /** For the gauge: each piece, and how to take it away. */
  get switches(): [string, (on: boolean) => void][] {
    return [['Weapon trails', (v) => { for (const r of this.ribbons) { r.on = v; r.mesh.visible = v && r.length > 2; } }], ['Sparks, embers and ash', (v) => { this.sparks.on = v; }], ['Smoke and dust', (v) => { this.smoke.on = v; }], ['Marks on the floor', (v) => { this.marks.on = v; }], ['Contact shapes', (v) => { this.flashes.on = v; }], ['Rings', (v) => { this.rings.on = v; }], ['Broken pieces', (v) => { this.chips.on = v; }], ['Light from a blow', (v) => { this.lights.on = v; }]];
  }
}
