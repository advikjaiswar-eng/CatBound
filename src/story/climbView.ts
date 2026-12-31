import * as THREE from 'three';
import { craft } from '../assets/craft';
import { clamp, damp, lerp, lerpAngle, Rng, smooth } from '../core/math';
import type { Sim } from '../core/sim';
import { Kit } from '../world/kit';
import { MOUNT, onFace } from '../world/mount';
import type { PlaceView } from '../world/place';
import { Bits, Blow } from '../vfx/blow';
import type { Actors, Moth } from './actors';
import { BLOW, type Climb, LEDGES, STONE } from './climb';
import type { Story } from './story';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** How far off the rock Wick is: standing on a shelf, and hanging on by the paws. */
const STAND = 0.95, HANG = 0.36;

/** Puts the climb on the mountain. */
export class ClimbView {
  readonly hero = V(); heroYaw = 0; readonly bits: Bits; /** Wind on Wick, in the world. */ readonly wind = V();
  private readonly blow: Blow; private was: Climb | null = null; private out = STAND; private yaw = 0; private readonly eye = V(); private readonly gaze = V(); private readonly at = V(); private readonly n = V(); private readonly r = V(); private turn = 0; private lift = 0; private turned = 9; private rest = 0; private jolt = 0; private shift = 0;
  private readonly rocks: THREE.Mesh[] = []; private readonly mothAt = V(); private hid = 0; private after = 0;
  constructor(scene: THREE.Scene, private readonly sim: Sim, private readonly story: Story, private readonly place: PlaceView, private readonly actors: Actors, private readonly moth: Moth) {
    this.bits = new Bits(scene); this.blow = new Blow(scene); const mat = craft();
    for (let i = 0; i < 4; i++) { const k = new Kit(new Rng(60 + i)); k.box(0.7, 0.62, 0.66, 0x7d7090, 'rock', { wonk: 0.2 }); k.box(0.4, 0.5, 0.5, 0x94879f, 'rock', { p: [0.16, 0.14, 0.1], r: [0.5, 0.7, 0.2], wonk: 0.14 }); const o = new THREE.Mesh(k.done().solid, mat); o.castShadow = true; o.visible = false; this.rocks.push(o); scene.add(o); }
  }
  get dark() { return this.story.climb ? Math.max(this.story.climb.dark, this.after) : this.story.summit ? 1 : 0; }
  /** World place of a spot on the flat map. Also leaves the way out from the wall in `n` and right in `r`. */
  private spot(u: number, v: number, out: number, to: THREE.Vector3) { const a = onFace(u, v, out, to); to.x += MOUNT.x; to.z += MOUNT.z; this.n.set(-Math.sin(a), 0, -Math.cos(a)); this.r.set(-Math.cos(a), 0, Math.sin(a)); return a; }

  /** Before Wick is posed. */
  update(dt: number, alpha: number) {
    const c = this.story.climb, p = this.sim.player, w = this.actors.wick; if (c && this.was !== c) this.begin(c); if (!c && this.was) this.end(); this.was = c;
    this.place.boat = c ? { x: MOUNT.x, z: MOUNT.z - 90 } : this.story.cross ? this.place.boat : null; this.place.wall = clamp(this.place.wall + (c ? 9 : -9), 0, 1); this.after = Math.max(0, this.after - dt / 1.6); if (!c) return;
    const u = lerp(c.pu, c.u, alpha), v = lerp(c.pv, c.v, alpha), hang = c.state === 'climb' || c.state === 'air' && !c.ledge && this.out < (STAND + HANG) / 2, want = c.state === 'fell' ? 1.6 : hang ? this.lip(c) : c.resting && c.still > 1.1 ? 1.45 : STAND; this.out += (want - this.out) * damp(hang ? 12 : 9, dt);
    const slip = c.state === 'climb' && c.blowing > 0.1 ? 0.03 * Math.sin(c.age * 31) * c.blowing : 0, a = this.spot(u + slip, v, this.out, this.hero); if (c.state === 'climb') this.hero.y -= 0.34;
    const still = c.state === 'stand' && c.still > 1.1, go = Math.sign(c.vu) || c.face, target = c.state === 'climb' ? a : still ? a + Math.PI : c.state === 'stand' || c.state === 'air' ? Math.atan2(-Math.cos(a) * go, Math.sin(a) * go) + (c.state === 'air' ? 0.5 * go : 0) : a; this.yaw = lerpAngle(this.yaw, target, damp(c.state === 'climb' ? 13 : 9, dt)); this.heroYaw = this.yaw;
    p.pos.x = p.prev.x = this.hero.x; p.pos.y = p.prev.y = this.hero.y; p.pos.z = p.prev.z = this.hero.z; p.yaw = p.prevYaw = this.yaw; p.grounded = c.state === 'stand' || c.state === 'climb'; const run = c.state === 'stand' ? c.vu : 0; p.vel.x = this.r.x * run; p.vel.z = this.r.z * run; p.vel.y = c.state === 'air' || c.state === 'fell' ? c.vv : 0;
    if (c.state === 'climb') { w.play('climb'); w.t = c.reach - dt; w.mind = c.brace ? 1 : 0; } else if (c.state === 'stand' && c.brace) w.play('brace'); else if (still && c.still > 4 && c.resting) w.play('sit'); else if (['climb', 'brace', 'sit'].includes(w.emote)) w.play('none');
    this.wind.copy(this.r).multiplyScalar(c.windDir * (c.blowing + 0.35 * c.warning));
    for (const [k, q] of this.place.mount!.pieces) { const t = c.loose.get(k) ?? 0; if (t < 0) { const f = clamp(1 - (-t - 2.4) / 0.8, 0, 1); q.o.visible = f < 1 || t > -0.35; q.o.position.set(0, t > -0.35 ? 0 : -7 * f * f, 0); q.o.scale.setScalar(1); } else { q.o.visible = true; const s = t > 0.25 ? 0.03 * smooth(0.25, 1.1, t) : 0; q.o.position.set(s * Math.sin(c.age * 67), 0, s * Math.cos(c.age * 53)); } }
  }
  /** Near the top of a stretch the way goes out round the edge of the shelf, and not up through it. */
  private lip(c: Climb) { for (const l of LEDGES) if (l.w === undefined && c.state === 'climb' && c.u > l.u0 - 0.4 && c.u < l.u1 + 0.4 && l.v > c.v) return lerp(HANG, l.rest ? 2.3 : 1.5, 1 - smooth(1.15, 2.3, l.v - c.v)); return HANG; }
  private begin(c: Climb) { this.after = 1; this.actors.aboard = true; this.moth.root.visible = true; this.rest = 0; this.turn = this.lift = 0; this.turned = 9; this.out = STAND; this.shift = 0; this.spot(c.u, c.v, STAND, this.hero); this.yaw = Math.atan2(this.r.x, this.r.z); this.mothAt.copy(this.hero).add(V(0.6, 1.2, -0.4)); this.hid = c.v > 55 ? 1 : 0; }
  private lens: THREE.PerspectiveCamera | null = null;
  private end() { if (this.lens) { this.lens.far = 420; this.lens.updateProjectionMatrix(); } this.actors.aboard = false; this.moth.root.visible = false; this.moth.root.scale.setScalar(0.82); this.actors.wick.play('none'); this.sim.player.grounded = true; this.wind.set(0, 0, 0); this.blow.mesh.visible = false; for (const o of this.rocks) o.visible = false; for (const q of this.place.mount!.pieces.values()) { q.o.visible = true; q.o.position.set(0, 0, 0); } }

  /** After Wick is posed. */
  play(dt: number, time: number, camera: THREE.Camera) {
    this.bits.update(dt); const c = this.story.climb; if (!c) return; const m = this.moth, A = m.acting;
    // --- Flicker flies alongside, until the wax begins. After that she is in the scarf ---
    this.hid += ((c.v > 55.5 ? 1 : 0) - this.hid) * damp(1.6, dt); const h = this.hid, a = this.yaw; this.spot(c.u + 0.85 * Math.sin(time * 0.5) + 0.5, c.v + 1.15 + 0.16 * Math.sin(time * 1.7), 1.15 + 0.3 * Math.sin(time * 0.8), this.at); if (c.blowing > 0) this.at.addScaledVector(this.wind, 0.7);
    this.gaze2.set(this.hero.x - Math.sin(a) * 0.2, this.hero.y + 0.5, this.hero.z - Math.cos(a) * 0.2); this.at.lerp(this.gaze2, smooth(0.15, 0.9, h)); this.mothAt.lerp(this.at, h > 0.6 ? 1 : damp(3.4, dt)); m.flying = h > 0.8 ? 0 : 1; m.effort = c.blowing * 0.6; m.root.scale.setScalar(lerp(0.82, 0.5, smooth(0.4, 1, h))); m.root.position.copy(this.mothAt); A.play(h > 0.7 ? 'hide' : c.warning > 0 ? 'startle' : 'none');
    const face = h > 0.6 ? a + Math.PI : Math.atan2(this.hero.x - this.mothAt.x, this.hero.z - this.mothAt.z); m.update(dt, time, this.gaze2.set(this.mothAt.x + Math.sin(face), this.mothAt.y, this.mothAt.z + Math.cos(face)), face, false, 5);
    this.spot(c.u, c.v, 0.6, this.gaze2); this.gaze2.y += 0.8; this.blow.update(dt, this.gaze2, this.at.copy(this.r).multiplyScalar(c.windDir), camera, c.warning, c.blowing);
    // --- things that come down: dust first, where the stone is going to be ---
    this.rocks.forEach((o, i) => { const s = c.stones[i]; o.visible = !!s && s.t >= STONE.warn; if (!s) return; this.spot(s.u, s.v, 0.55, o.position); o.rotation.set(s.t * 7, i, s.t * 5); if (s.t < STONE.warn && Math.random() < dt * 46) { this.spot(s.u + (Math.random() - 0.5) * 0.5, c.v + 1.6 + Math.random() * 3, 0.45, this.at); this.bits.burst(this.at, 1, 0xd8c8c8, 0.25, 0.06, -3, 7); } });
    if (c.state === 'climb' && this.place.mount && Math.random() < dt * 8) for (const t of c.loose.values()) if (t > 0.3) { this.spot(c.u + (Math.random() - 0.5), c.v - 0.3, 0.4, this.at); this.bits.burst(this.at, 2, 0xb0705c, 0.4, 0.06, 0.5); break; }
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
    this.spot(c.u, c.v, 0, this.at); const N = this.n, R = this.r, H = this.hero, ang = this.turn + 0.3 * Math.sin(c.v * 0.05 + 0.6), far = 6.9 + 1.2 * c.blowing, up = 1.15 + this.lift * 6, cs = Math.cos(ang) * far, sn = Math.sin(ang) * far;
    this.eye.copy(H).addScaledVector(N, cs).addScaledVector(R, sn); this.eye.y += up; this.gaze.copy(H).addScaledVector(R, this.shift); this.gaze.y += 1.25 - this.lift * 0.6;
    // On the shelf with the chair, from the other side, so that the chair is beside Wick.
    const s = c.rest === 8 ? -1 : 1, narrow = 1 - smooth(0.6, 1.2, cam.aspect);
    // Over the shoulder: the sea, the town, and the ship going away.
    this.q1.copy(H).addScaledVector(N, -1.75).addScaledVector(R, (2.5 - 1.5 * narrow) * s); this.q1.y += 1.85 + this.lift * 2; { const w = (0.45 + 0.14 * c.high) * (1 - 0.55 * narrow) * s + this.turn; this.q2.copy(this.q1).addScaledVector(N, 10 * Math.cos(w)).addScaledVector(R, -10 * Math.sin(w)); this.q2.y -= 2.2 + 0.9 * c.high; } this.eye.lerp(this.q1, q); this.gaze.lerp(this.q2, q);
    // Never inside the rock.
    const dx = this.eye.x - MOUNT.x, dz = this.eye.z - MOUNT.z, r = Math.hypot(dx, dz), a = Math.atan2(-dx, -dz); if (Math.abs(a) < 0.8) { onFace(a * Math.hypot(H.x - MOUNT.x, H.z - MOUNT.z), this.eye.y, 0.7, this.q1); const min = Math.hypot(this.q1.x, this.q1.z); if (r < min) { this.eye.x = MOUNT.x + (dx / r) * min; this.eye.z = MOUNT.z + (dz / r) * min; } }
    cam.position.copy(this.eye); const j = this.jolt + 0.12 * c.blowing; if (j > 0.01) { cam.position.y += j * 0.12 * Math.sin(c.age * 53); cam.position.x += j * 0.1 * Math.sin(c.age * 41); } cam.lookAt(this.gaze); if (Math.abs(cam.fov - 52) > 0.01 || cam.far < 900) { this.lens = cam; cam.far = 900; cam.fov = 52; cam.updateProjectionMatrix(); }
  }
  private readonly q1 = V(); private readonly q2 = V();
  /** Whether a gust is on the way. */ get coming() { const c = this.story.climb; return !!c && c.windT >= 0 && c.windT < BLOW.warn + BLOW.blow; }
}
