import * as THREE from 'three';
import { clamp, damp, lerp, smooth } from '../core/math';
import type { Sim } from '../core/sim';
import { LANTERN } from '../data/world';
import type { Actors } from './actors';
import type { Shot, Who } from './script';
import type { Story } from './story';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
interface Setup { pos: THREE.Vector3; look: THREE.Vector3; fov: number; /** Keep this face in frame while it moves. */ follow: Who | 'wick' | null; drift: THREE.Vector3; key: string }

/**
 * Points the camera during a scene. Each line of the script can name a shot; the rest are picked the way a
 * dialogue scene is usually cut: both of them, then over a shoulder, then a face. The camera stays on one
 * side of the pair for the whole scene, so left and right never swap.
 */
export class Director {
  /** 0 is the player's camera, 1 is ours. */
  k = 0;
  private side = 1; private n = -1; private scene = false; private cur: Setup | null = null; private age = 0;
  private readonly aim = V(); private readonly q0 = new THREE.Quaternion(); private readonly q1 = new THREE.Quaternion(); private readonly p = V();

  constructor(private readonly sim: Sim, private readonly story: Story, private readonly actors: Actors) {}
  /** Where it is looking, while it is. */ get aiming() { return this.cur ? this.aim : null; }
  reset() { this.k = 0; this.n = -1; this.scene = false; this.cur = null; }

  update(dt: number, wick: THREE.Vector3, cam: THREE.PerspectiveCamera) {
    const st = this.story, t = st.talk;
    if (t && !this.scene) { this.scene = true; this.n = -1; this.cur = null; this.pickSide(wick); }
    if (!t && this.scene && !st.staging) this.scene = false;
    if (t && t.n !== this.n) { this.n = t.n; const next = this.plan(wick, cam.aspect); if (!this.cur || this.cur.key !== next.key) { this.cur = next; this.age = 0; this.aim.copy(next.look); } }
    // In over most of a second, out a little quicker.
    this.k = clamp(this.k + (t ? dt / 0.7 : -dt / 0.55), 0, 1); const c = this.cur; if (!c || this.k <= 0) { if (!t) this.cur = null; return; }
    this.age += dt; const f = c.follow === 'wick' ? this.p.copy(wick).setY(wick.y + this.crown()) : c.follow ? this.actors.headOf(c.follow) : null;
    if (f && t) this.aim.lerp(V(f.x, f.y + (c.look.y - this.anchorY), f.z).add(this.offset), damp(4, dt));
    const e = smooth(0, 1, this.k), at = V().copy(c.pos).addScaledVector(c.drift, Math.min(this.age, 9)); this.q0.copy(cam.quaternion);
    cam.position.lerp(at, e); cam.lookAt(this.aim); this.q1.copy(cam.quaternion); cam.quaternion.copy(this.q0).slerp(this.q1, e);
    const fov = lerp(cam.fov, c.fov, e); if (Math.abs(fov - cam.fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
  }
  private anchorY = 0; private readonly offset = V();
  private crown() { return this.actors.wick.pose.lie > 0.5 ? 0.4 : 1.02 - this.actors.wick.pose.crouch * 0.8; }
  private ground(x: number, z: number) { return Math.max(this.sim.terrain.heightAt(x, z), this.sim.sea ?? -1e9); }

  private subject(who: Who | null, wick: THREE.Vector3) {
    const h = who ? this.actors.headOf(who) : null, put = who ? this.story.blocking.get(who) : undefined;
    // Somebody on their way to a mark is filmed where they will be.
    // Flicker is always on her way somewhere. While she talks she has a place of her own, on the far side of Wick.
    if (h && who === 'flicker' && !this.story.thief) { const t = this.story.talk; if (t?.who === 'flicker' || t?.cue.shot === 'moth') { const { ux, uz } = this.face2(), r = 0.78 * this.side; return V(wick.x + ux * 0.2 - uz * r, wick.y + 1.32, wick.z + uz * 0.2 + ux * r); } }
    if (h && put && who !== 'sable') { const lift = h.y - this.ground(h.x, h.z); return V(put.x, this.ground(put.x, put.z) + lift, put.z); }
    if (h) return h;
    const f = this.story.facing; if (f) return V(f.x, this.ground(f.x, f.z) + (f === LANTERN ? 3.4 : 'look' in f && (f.look === 'jam' || f.look === 'wax') ? 0.08 : 0.55), f.z);
    const { ux, uz } = this.story.frame; return V(wick.x + ux * 2, wick.y + 1, wick.z + uz * 2);
  }
  /** Which way Wick is really looking. */
  private face2() { const y = this.sim.player.yaw; return { ux: Math.sin(y), uz: Math.cos(y) }; }
  private pickSide(wick: THREE.Vector3) {
    const s = this.subject(null, wick), { ux, uz } = this.story.frame; let best = -1;
    for (const side of [1, -1]) {
      const a = V((wick.x + s.x) / 2, wick.y + 1, (wick.z + s.z) / 2), len = 3.2; let room = 0;
      for (const [r, f] of [[1, 0], [0.8, -0.6], [0.7, 0.7]] as const) { const d = V((uz * r + ux * f) * 1, 0.12, -ux * r + uz * f); d.x = uz * side * r + ux * f; d.z = -ux * side * r + uz * f; d.normalize(); room += this.sim.physics.cameraSweep(a, d, len); }
      if (room > best + 0.4) { best = room; this.side = side; }
    }
    this.actors.aside = this.side;
  }

  private plan(wick: THREE.Vector3, aspect: number): Setup {
    const st = this.story, t = st.talk!, cue = t.cue, { ux, uz } = st.frame, narrow = clamp(1.6 / aspect, 1, 1.7);
    if (cue.cam) { const [x, y, z, lx, ly, lz, dx = 0, dy = 0, dz = 0, fov = 45] = cue.cam; this.offset.set(0, 0, 0); return { pos: V(x, this.ground(x, z) + y, z), look: V(lx, this.ground(lx, lz) + ly, lz), fov, follow: null, drift: V(dx, dy, dz), key: `cam${cue.cam.join()}` }; }
    const speaker = t.who !== '*' ? t.who : null, on = cue.on ?? speaker;
    let kind: Shot = cue.shot ?? (speaker === 'flicker' ? 'moth' : !speaker ? 'hero' : t.n === 0 ? 'two' : t.n % 2 ? 'over' : 'close');
    if (kind === 'moth' && !this.actors.headOf('flicker')) kind = 'hero'; if (kind === 'close' && on === 'flicker') kind = 'moth';
    const W = V(wick.x, wick.y + 1.0, wick.z); let S = this.subject(kind === 'moth' ? 'flicker' : on, wick); const face = on ? this.actors.headOf(on) : null;
    const lone = !on && !st.facing; let dx = S.x - W.x, dz = S.z - W.z, gap = Math.hypot(dx, dz); if (gap < 0.3) { dx = ux; dz = uz; gap = 1.4; S = V(W.x + ux * gap, W.y, W.z + uz * gap); } dx /= gap; dz /= gap;
    // How big the person is, from how high their face is.
    const tall = S.y - this.ground(S.x, S.z), size = clamp(tall / 0.95, 0.6, 3.6), key = `${kind}:${kind === 'hero' ? 'wick' : on ?? ''}`;
    const out = (s: number): Setup => {
      const rx = dz * s, rz = -dx * s, at = (f: number, r: number, y: number, from = W) => V(from.x + dx * f + rx * r, from.y + y, from.z + dz * f + rz * r), mid = V((W.x + S.x) / 2, (W.y + S.y) / 2, (W.z + S.z) / 2);
      const make = (pos: THREE.Vector3, look: THREE.Vector3, fov: number, follow: Setup['follow'] = null, push = 0.05): Setup => ({ pos, look, fov, follow, drift: V().copy(look).sub(pos).normalize().multiplyScalar(push), key });
      switch (kind) {
        case 'two': { const w = clamp(gap, 1.2, 6), d = (1.75 + w * 0.85 + Math.max(0, tall - 1.2) * 0.9) * narrow; return make(V(mid.x + rx * d - dx * 0.35, W.y + 0.12, mid.z + rz * d - dz * 0.35), V(mid.x, mid.y - 0.12, mid.z), 40, null, 0.07); }
        case 'wide': {
          const c = V().copy(W); let n = 1, far = 1.5; for (const q of [...st.blocking.values(), ...(st.facing ? [st.facing] : [])]) { c.x += q.x; c.z += q.z; n++; } c.x /= n; c.z /= n; c.y = W.y - 0.1;
          for (const q of [W, ...st.blocking.values(), ...(st.facing ? [st.facing] : [])]) far = Math.max(far, Math.min(7, Math.hypot(q.x - c.x, q.z - c.z))); const d = (2.6 + far * 1.35) * narrow;
          return make(V(c.x + (rx * 0.78 - dx * 0.62) * d, c.y + 0.7 + far * 0.16, c.z + (rz * 0.78 - dz * 0.62) * d), c, 44, null, 0.12);
        }
        case 'over': return make(at(-1.12, 0.98, 0.26), V(S.x - rx * 0.06, S.y - 0.14 * size, S.z - rz * 0.06), gap > 3 ? 30 : 36, face ? on : null, 0.04);
        case 'close': return make(at(-1.3 * size, 0.7 * size, 0.02 * size, S), V(S.x, S.y - 0.12 * size, S.z), 37, on, 0.035);
        case 'low': return face ? make(V(S.x - dx * 1.7 * size + rx * 0.75 * size, this.ground(S.x, S.z) + 0.32, S.z - dz * 1.7 * size + rz * 0.75 * size), V(S.x, S.y - 0.18 * size, S.z), 42, on, 0.05) : make(at(-2.3, 0.95, -0.45), V(lerp(W.x, S.x, 0.6), S.y - 0.5, lerp(W.z, S.z, 0.6)), 48, null, 0.1);
        case 'high': return make(V(mid.x + rx * 3.4 - dx * 3, W.y + 3.4, mid.z + rz * 3.4 - dz * 3), V(mid.x, W.y - 0.6, mid.z), 46, null, -0.35);
        case 'back': return cue.on && face ? make(at(1.9 * size, 0.6, 0.45 * size, S), V(S.x - dx * 1.2, S.y - 0.15, S.z - dz * 1.2), 42) : make(at(-2.5, 0.7, 0.4), V(W.x + dx * 2.2, Math.min(S.y, W.y + 1.4), W.z + dz * 2.2), 44, null, 0.12);
        case 'sky': return make(at(-0.6, 0.5, -0.3), V(W.x + dx * 6, W.y + 5.6, W.z + dz * 6), 52, null, 0.05);
        case 'thing': return make(V(S.x - dx * 0.75 + rx * 1.0, S.y + 0.5, S.z - dz * 0.75 + rz * 1.0), S, 40, null, 0.06);
        case 'moth': { const w = this.face2(), fx = W.x + w.ux * 0.9 - S.x, fz = W.z + w.uz * 0.9 - S.z, fl = Math.hypot(fx, fz), m = st.thief ? this.actors.flickerFace() : { x: fx / fl, z: fz / fl }; return make(V(S.x + m.x * 0.95 + rx * 0.12, S.y + 0.06, S.z + m.z * 0.95 + rz * 0.12), V(S.x, S.y - 0.06, S.z), 40, 'flicker', 0.03); }
        default: { // Wick. With a question open they stand on the right, clear of the answers.
          const ask = t.options ? 0.42 : 0, p = lone ? at(1.6, 0.5, 0.05) : at(1.12 + ask * 0.3, 0.72 + ask * 0.6, 0.04), look = V(W.x, W.y - 0.1 - ask * 0.25, W.z), v = V().copy(look).sub(p).normalize();
          look.x += v.z * ask; look.z -= v.x * ask; return make(p, look, ask ? 46 : 40, 'wick', 0.03);
        }
      }
    };
    let best: Setup | null = null, room = -1, tries = 0;
    // Stay on our side unless there is a wall there.
    for (const s of [this.side, -this.side, this.side, -this.side]) {
      // Neither side works: go in close instead, past whoever is in the way.
      if (++tries === 3) { if (room > 0.6 || !face || kind !== 'low' && kind !== 'over') break; kind = 'close'; }
      const c = out(s), from = kind === 'hero' || kind === 'back' && !cue.on || kind === 'over' || kind === 'sky' || kind === 'low' && !face ? W : kind === 'two' || kind === 'wide' || kind === 'high' ? V(c.look.x, W.y + 0.1, c.look.z) : S, d = V().copy(c.pos).sub(from), len = d.length(); d.divideScalar(len);
      let free = this.sim.physics.cameraSweep(from, d, len);
      // Standing right up against something: if Wick has a clear view of the lens, so has the lens.
      if (free < len * 0.7 && from !== W) { const w = V().copy(c.pos).sub(W), wl = w.length(); w.divideScalar(wl); if (this.sim.physics.cameraSweep(W, w, wl) >= wl - 0.01) free = len; }
      const ok = Math.min(1, free / len) - (this.blocked(c, kind, on) ? 0.45 : 0);
      if (ok > room + (best ? 0.25 : 0)) { room = ok; best = c; c.pos.copy(from).addScaledVector(d, Math.max(0.35, Math.min(len, free))); }
    }
    const c = best!; c.pos.y = Math.max(c.pos.y, this.ground(c.pos.x, c.pos.z) + 0.3);
    if (c.follow) { const f = c.follow === 'wick' ? W : this.actors.headOf(c.follow) ?? S; this.anchorY = c.follow === 'wick' ? wick.y + 1.02 : S.y; const o = c.follow === 'wick' ? W : S; this.offset.set(c.look.x - o.x, 0, c.look.z - o.z); void f; } else this.offset.set(0, 0, 0);
    return c;
  }
  /** Is somebody else's head in the way? */
  private blocked(c: Setup, kind: Shot, on: Who | null) {
    if (kind === 'wide' || kind === 'two' || kind === 'high' || kind === 'sky') return false; const d = V().copy(c.look).sub(c.pos), len = d.length(); d.divideScalar(len);
    return this.actors.heads().some((h) => { if (h.id === on) return false; const v = V().copy(h.at).sub(c.pos), k = v.dot(d); return k > 0 && k < len - 0.3 && v.addScaledVector(d, -k).length() < 0.42 || h.at.distanceTo(c.pos) < 0.5; });
  }
}
