import * as THREE from 'three';
import { assets } from '../assets/registry';
import { personalise } from '../assets/materials';
import { craft } from '../assets/craft';
import { clamp, damp, lerp, Rng, smooth } from '../core/math';
import type { Sim } from '../core/sim';
import { Kit, kitModel } from '../world/kit';
import { bodyFor, Moth, type Body } from './actors';
import { Bells, BELLS, Carry, Herd, Lead, Seek } from './missions';
import { STEPS } from './script';
import { RESTS } from './rests';
import type { Story } from './story';
import { carried, errandPlay, fifthPlay } from './errandView';
import type { ErrandWork } from './errands';

const once = new Map<string, THREE.BufferGeometry>();
const model = (id: string, make: (k: Kit) => void) => { let g = once.get(id); if (!g) { const k = new Kit(new Rng(id.length * 31 + 5)); make(k); g = k.done().solid; once.set(id, g); } return g; };
const jar = () => model('jar', (k) => { k.cyl(0.12, 0.12, 0.2, 0x8c3b5e, 'metal', { p: [0, 0.1, 0], rough: 0.22, relief: 0.1 }); k.cyl(0.135, 0.12, 0.05, 0xf2e6cd, 'linen', { p: [0, 0.225, 0] }); k.box(0.1, 0.07, 0.012, 0xf6ead2, 'linen', { p: [0, 0.1, 0.12] }); });
/** Its colour hangs from the beam, and its number stands on it. */
const post = (i: number) => model(`bellpost${i}`, (k) => { const c = BELLS[i]!.color; for (const x of [-0.46, 0.46]) k.box(0.24, 0.62, 0.03, c, 'linen', { p: [x, 1.76, 0.075] }); for (let n = 0; n <= i; n++) k.ball(0.075, 0xfff3d6, 'linen', { p: [(n - i / 2) * 0.21, 2.22, 0] }); for (const x of [-0.62, 0.62]) k.pole([x, -0.2, 0], [x * 0.9, 2.15, 0], 0.075, 0x8f7280, 'wood'); k.pole([-0.78, 2.1, 0], [0.78, 2.1, 0], 0.07, 0xb9977a, 'wood'); k.tube([[-0.5, 2.1, 0.02], [0, 2.02, 0.05], [0.5, 2.1, 0.02]], 0.022, 0xd8c39a, 'linen'); });
const bell = (i: number) => model(`bell${i}`, (k) => { const p = [[0.03, 0], [0.16, -0.03], [0.2, -0.16], [0.23, -0.34], [0.33, -0.47], [0.35, -0.52], [0.29, -0.52], [0.19, -0.34]].map(([x, y]) => new THREE.Vector2(x, y)); k.add(new THREE.LatheGeometry(p, 20), BELLS[i]!.color, 'metal', { rough: 0.32 }); k.ball(0.065, 0x6f5a52, 'metal', { p: [0, -0.52, 0] }); });

const cushion = () => model('cushion', (k) => { k.ball(0.42, 0x4f8f93, 'linen', { p: [0, 0.07, 0], s: [1, 0.3, 1] }); k.ball(0.05, 0xf2e6cd, 'linen', { p: [0, 0.19, 0], s: [1, 0.5, 1] }); });
const mug = () => model('mug', (k) => { k.cyl(0.075, 0.06, 0.13, 0xf6ead2, 'linen', { p: [0, 0.065, 0] }); k.cyl(0.06, 0.06, 0.01, 0x8a5a3c, 'linen', { p: [0, 0.128, 0] }); });

/** Old Tansy's knitting is pink, so it can be told from every other ball in the meadow. */
export const wool = () => { const o = assets.create('yarn'); personalise(o).tint(0.95, 0.42, 0.58, 0.72); return o; };

type Work = NonNullable<Story['mission']>;
/** Whatever the current job needs you to see, and whatever finished ones have left behind. Each is built once and keeps its own things, so a table that has been laid is the same table afterwards. */
export class MissionView {
  private root: THREE.Group | null = null; private of: unknown = null; private readonly shown = new Map<Work, { root: THREE.Group; play: ((dt: number, time: number, hero: THREE.Vector3) => void) | null }>();
  private readonly bellSet: { s: THREE.Group; mat: ReturnType<typeof craft> }[] = []; private loose: THREE.Object3D | null = null; private looseT = 0; private readonly far = new THREE.Group(); private farT = 0;
  constructor(private readonly scene: THREE.Scene, private readonly sim: Sim, private readonly story: Story, private readonly mat: THREE.Material) {
    // Somewhere to sit.
    const r = RESTS[story.region], g = (x: number, z: number) => sim.terrain.heightAt(x, z), seat = new THREE.Mesh(cushion(), mat), cup = new THREE.Mesh(mug(), mat), sx = Math.sin(r.yaw), sz = Math.cos(r.yaw), cx = r.x + sz * 0.62 + sx * 0.12, cz = r.z - sx * 0.62 + sz * 0.12;
    seat.position.set(r.x, g(r.x, r.z), r.z); seat.rotation.y = r.yaw; cup.position.set(cx, g(cx, cz), cz); for (const m of [seat, cup]) { m.castShadow = m.receiveShadow = true; scene.add(m); }
    // Somebody out at sea, answering.
    for (let i = 0; i < 4; i++) { const l = new THREE.Mesh(new THREE.SphereGeometry(0.85, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.4, 1.05, 0.62), transparent: true, opacity: 0, fog: false })); l.position.set(12 + i * 4, 6.5 + (i % 2) * 1.6, 92 + i); this.far.add(l); } scene.add(this.far);
    // The harbour bells were there before anybody asked for them to be rung, and they stay.
    for (const q of STEPS[story.region]) if (q.do === 'task' && q.task.do === 'bells') this.hang(q.task.bells);
  }
  private mesh(g: THREE.BufferGeometry) { const m = new THREE.Mesh(g, this.mat); m.castShadow = m.receiveShadow = true; this.root!.add(m); return m; }

  update(dt: number, time: number, hero: THREE.Vector3) {
    const m = this.story.mission;
    if (m !== this.of) { for (const b of this.bellSet) { b.s.rotation.x = 0; b.mat.emissiveIntensity = 0; } this.of = m; }
    const want = new Set<Work>(this.story.side.stays); if (m) want.add(m);
    for (const [w, v] of this.shown) if (!want.has(w)) { this.scene.remove(v.root); this.shown.delete(w); }
    for (const w of want) { if (!this.shown.has(w)) { this.root = new THREE.Group(); this.scene.add(this.root); this.shown.set(w, { root: this.root, play: this.make(w) }); } this.shown.get(w)!.play?.(dt, time, hero); }
    // Old Tansy's knitting makes a run for it while she is still talking.
    const off = !m && this.story.step.id === 'tansy' && this.story.region === 'meadow' && this.story.has('yarn-off'); if (off && !this.loose) { this.loose = wool(); this.loose.scale.setScalar(0.8); this.looseT = 0; this.scene.add(this.loose); }
    if (this.loose) { if (!off) { this.scene.remove(this.loose); this.loose = null; } else { this.looseT += dt; const k = Math.min(1, this.looseT / 4.2) ** 1.5, x = 3.2 - 16.2 * k, z = -8.8 - 14.2 * k; this.loose.position.set(x, this.sim.terrain.heightAt(x, z) + 0.35 + 0.22 * Math.abs(Math.sin(k * 26)) * (1 - k), z); this.loose.rotation.set(-k * 42, 0, k * 30); } }
    const on = this.story.region === 'lowtide' && this.story.has('answered'); this.far.visible = on; if (on) { this.farT += dt; this.far.children.forEach((l, i) => { ((l as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = smooth(0.4 + [0, 2, 1, 3][i]! * 0.5, 0.7 + [0, 2, 1, 3][i]! * 0.5, this.farT); }); }
  }

  private make(m: Work) { return m instanceof Herd ? this.herd(m) : m instanceof Carry ? this.carry(m) : m instanceof Lead ? this.lead(m) : m instanceof Bells ? this.bells(m) : m instanceof Seek ? this.seek(m) : errandPlay(m as ErrandWork, this.sim, this.root!, this.mat); }

  private herd(m: Herd) {
    const o = wool(), t = this.sim.terrain, box = new THREE.Box3().setFromObject(o), size = box.getSize(new THREE.Vector3()), k = (m.ball.r * 2) / Math.max(size.x, size.y, size.z), pivot = new THREE.Group(), mid = box.getCenter(new THREE.Vector3());
    o.position.sub(mid); pivot.add(o); pivot.scale.setScalar(k * 1.08); this.root!.add(pivot); o.traverse((q) => { q.castShadow = true; });
    // The end of the wool, laid out behind it wherever it has been.
    const N = 90, pts: THREE.Vector3[] = [], g = new THREE.BufferGeometry(), pos = new Float32Array(N * 2 * 3), idx: number[] = []; for (let i = 0; i < N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); const line = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: 0xe77f9a, side: THREE.DoubleSide })); line.frustumCulled = false; this.root!.add(line); const axis = new THREE.Vector3(), q = new THREE.Quaternion(); let sp = 0, y = t.heightAt(m.ball.x, m.ball.z);
    return (dt: number) => {
      const b = m.ball, v = Math.hypot(b.vx, b.vz), h = t.heightAt(b.x, b.z); y += (h - y) * damp(18, dt); pivot.position.set(b.x, y + b.r * 0.94, b.z);
      if (v > 0.05) { axis.set(b.vz / v, 0, -b.vx / v); pivot.quaternion.premultiply(q.setFromAxisAngle(axis, b.spin - sp)); } sp = b.spin;
      const last = pts[pts.length - 1]; if (!last || Math.hypot(last.x - b.x, last.z - b.z) > 0.3) { pts.push(new THREE.Vector3(b.x + Math.sin(b.spin * 1.3) * 0.05, h + 0.05, b.z)); if (pts.length > N) pts.shift(); }
      for (let i = 0; i < N; i++) { const p = pts[Math.min(i, pts.length - 1)]!, n = pts[Math.min(i + 1, pts.length - 1)]!, dx = n.x - p.x, dz = n.z - p.z, l = Math.hypot(dx, dz) || 1; pos.set([p.x - (dz / l) * 0.035, p.y, p.z + (dx / l) * 0.035, p.x + (dz / l) * 0.035, p.y, p.z - (dx / l) * 0.035], i * 6); }
      g.getAttribute('position').needsUpdate = true; g.computeVertexNormals();
    };
  }

  private carry(m: Carry) {
    const what = m.d.what, geo = () => (what ? carried(what) : jar()), jars = Array.from({ length: 4 }, () => this.mesh(geo())), left: { o: THREE.Mesh; t: number; vx: number; vz: number; y: number }[] = []; let had = m.jars, stop = m.stop;
    return (dt: number, time: number, hero: THREE.Vector3) => {
      const p = this.sim.player, t = this.sim.terrain, c = Math.cos(p.yaw), s = Math.sin(p.yaw);
      if (m.jars < had) { const o = this.mesh(geo()), safe = m.stop > stop; if (safe) { o.position.set(hero.x + s * 0.9, t.heightAt(hero.x + s * 0.9, hero.z + c * 0.9), hero.z + c * 0.9); } else { o.position.set(hero.x, hero.y + 1.6, hero.z); left.push({ o, t: 0, vx: c * 1.6 * Math.sign(m.tip || 1), vz: -s * 1.6 * Math.sign(m.tip || 1), y: 1 }); } }
      had = m.jars; stop = m.stop;
      const sway = m.tip * 0.5 + m.wobble * 0.28 * Math.sin(time * 9.5); let x = hero.x, y = hero.y + 1.26, z = hero.z, lean = 0;
      jars.forEach((o, i) => { o.visible = i < m.jars && !m.over; lean += sway * 0.45; o.position.set(x, y, z); o.rotation.set(0, p.yaw + i * 0.7, 0); o.rotateOnWorldAxis(tv.set(s, 0, c), -lean); x += c * Math.sin(lean) * 0.25; z -= s * Math.sin(lean) * 0.25; y += 0.25 * Math.cos(lean); });
      for (const f of left) { if (!f.o.visible) continue; f.t += dt; f.y -= 12 * dt; f.o.position.x += f.vx * dt; f.o.position.z += f.vz * dt; f.o.position.y += f.y * dt; f.o.rotation.x += 7 * dt; if (f.o.position.y < t.heightAt(f.o.position.x, f.o.position.z) + 0.05) f.o.visible = false; }
    };
  }

  private lead(m: Lead) {
    const kids = m.kids.map((k) => { const b = new Moth('button'); b.flying = 0; b.root.position.set(k.x, this.sim.terrain.heightAt(k.x, k.z), k.z); this.root!.add(b.root); return b; });
    return (dt: number, time: number, hero: THREE.Vector3) => kids.forEach((b, i) => {
      const k = m.kids[i]!, d = Math.hypot(k.x - hero.x, k.z - hero.z), hop = k.speed > 0.5 ? Math.abs(Math.sin(time * 9 + i * 1.3)) : 0; b.root.position.set(k.x, this.sim.terrain.heightAt(k.x, k.z) + hop * 0.16, k.z); b.flying += (hop > 0.05 ? 0.35 - b.flying : -b.flying) * damp(9, dt);
      const want = k.fear > 0 ? 'cover' : k.state === 'hidden' ? (d < 6 ? 'hide' : 'curl') : k.state === 'safe' ? 'wave' : 'none'; if (b.acting.emote !== want) b.acting.play(want); b.update(dt, time + i * 3, hero, k.yaw, false, d);
    });
  }

  private hang(at: readonly { x: number; z: number }[]) {
    const cx = at.reduce((a, b) => a + b.x, 0) / at.length;
    at.forEach((b, i) => {
      const g = new THREE.Group(), p = new THREE.Mesh(post(i), this.mat), s = new THREE.Group(), mat = craft({ key: `bell${i}` }), o = new THREE.Mesh(bell(i), mat); mat.emissive = new THREE.Color(BELLS[i]!.color).lerp(new THREE.Color(0xffd98a), 0.35); mat.emissiveIntensity = 0;
      p.castShadow = o.castShadow = p.receiveShadow = true; o.scale.setScalar(1.35 - i * 0.12); s.position.y = 2.02; s.add(o); g.add(p, s); g.position.set(b.x, this.sim.terrain.heightAt(b.x, b.z), b.z); g.rotation.y = Math.PI + (b.x - cx) * 0.05; this.scene.add(g); this.bellSet.push({ s, mat });
    });
  }
  private bells(m: Bells) {
    return (_: number, time: number) => this.bellSet.forEach((b, i) => { const w = m.swing[i]!, call = m.hint === i ? 0.26 + 0.2 * Math.sin(time * 5) : 0; b.s.rotation.x = 0.75 * w * Math.sin(time * 8.5); b.mat.emissiveIntensity = Math.max(call, 0.6 * smooth(0.35, 1, w)); });
  }

  private seek(m: Seek) {
    const t = this.sim.terrain, who = ['pip', 'kitB', 'kitC', 'button'] as const, barrel = kitModel('barrel')!, kids = m.d.kids.map((k, i) => {
      const y = t.heightAt(k.x, k.z), b = bodyFor(k.who ?? who[i % 4]!) as Body, o = this.mesh(barrel.solid); o.position.set(k.x, y, k.z); o.rotation.y = i * 1.9; this.root!.add(b.root); b.root.position.set(k.x, y + 0.1, k.z); return { b, o, k, y };
    });
    const fifth = this.story.side.work === m && this.story.side.job?.part.fifth ? fifthPlay(this.sim, this.root!, { x: kids.reduce((a, q) => a + q.k.x, 0) / kids.length, z: kids.reduce((a, q) => a + q.k.z, 0) / kids.length }) : null;
    return (dt: number, time: number, hero: THREE.Vector3) => { fifth?.(dt, time, hero); kids.forEach(({ b, o, k, y }, i) => {
      const out = m.out[i]!, d = Math.hypot(k.x - hero.x, k.z - hero.z), dx = (hero.x - k.x) / (d || 1), dz = (hero.z - k.z) / (d || 1), up = m.found[i] ? smooth(0, 0.5, out) : 0, peek = m.found[i] ? 1 : 0.16 + 0.34 * (m.giggle === i ? Math.sin(Math.PI * clamp(1 - m.giggleT, 0, 1)) : 0);
      b.root.position.set(k.x + dx * 1.05 * up, y + lerp(0.12 + peek * 0.55, 0, up) + 1.1 * Math.sin(up * Math.PI), k.z + dz * 1.05 * up); o.rotation.z = m.giggle === i && !m.found[i] ? 0.05 * Math.sin(time * 30) * m.giggleT : 0;
      const e = m.found[i] ? 'cheer' : 'hide'; if (b.acting?.emote !== e) b.acting?.play(e); b.update(dt, time + i * 2, hero, Math.atan2(dx, dz), m.found[i]!, d);
    }); };
  }
}
const tv = new THREE.Vector3();
