import * as THREE from 'three';
import { valueNoise as vn } from '../world/terrain';
import { softDisc } from '../assets/soft';
import { personalise } from '../assets/materials';
import { assets } from '../assets/registry';
import { clamp, damp, lerp, lerpAngle, Rng, smooth } from '../core/math';
import type { Sim } from '../core/sim';
import { Kit } from '../world/kit';
import { bodyFor, type Body, type Villager } from './actors';
import { Catch, Clear, Flame, Flock, Knock, Place, Race, Still, Trail, Walk, type ErrandWork } from './errands';
import type { Emote } from './acting';
import type { Story } from './story';

const once = new Map<string, THREE.BufferGeometry>();
const model = (id: string, make: (k: Kit) => void) => { let g = once.get(id); if (!g) { const k = new Kit(new Rng(id.length * 37 + 3)); make(k); g = k.done().solid; once.set(id, g); } return g; };
const TAU = Math.PI * 2;

// ---- things ----
const fleece = (c: number) => (k: Kit) => {
  k.ball(0.36, c, 'fur', { p: [0, 0.56, -0.05], s: [0.92, 0.86, 1.16] }); const r = new Rng(5);
  for (let i = 0; i < 26; i++) { const a = r.next() * TAU, h = r.next() * 1.5 - 0.45, w = Math.cos(h); k.ball(0.11 + r.next() * 0.05, c, 'fur', { p: [Math.sin(a) * w * 0.31, 0.57 + Math.sin(h) * 0.28, -0.05 + Math.cos(a) * w * 0.39] }); }
  k.ball(0.09, c, 'fur', { p: [0, 0.6, -0.5] });
};
const sheepHead = (c: number, face: number) => (k: Kit) => { k.ball(0.15, face, 'fur', { s: [0.82, 0.9, 1.25], p: [0, 0, 0.08] }); k.ball(0.07, face, 'fur', { p: [0, -0.035, 0.22], s: [0.9, 0.75, 0.9] }); for (const s of [-1, 1]) { k.ball(0.055, face, 'fur', { p: [s * 0.17, 0.02, 0], s: [1.5, 0.5, 0.8], r: [0, 0, -s * 0.35] }); k.ball(0.024, 0x1f1a24, 'metal', { p: [s * 0.085, 0.045, 0.19], rough: 0.15, relief: 0.02 }); } for (let i = 0; i < 6; i++) k.ball(0.07, c, 'fur', { p: [Math.sin(i * 1.05) * 0.07, 0.11 + (i % 2) * 0.03, Math.cos(i * 1.05) * 0.07] }); };
/** A print on the ground. It is drawn as though it were a little nearer, so that grass does not grow over it. */
const trodden = (map: THREE.Texture, color: number) => { const m = new THREE.MeshBasicMaterial({ map, color, transparent: true, opacity: 0, depthWrite: false }); m.onBeforeCompile = (q) => { q.vertexShader = q.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvec4 near_ = projectionMatrix * vec4(mvPosition.xyz * (1.0 - 0.9 / max(1.5, length(mvPosition.xyz))), 1.0); gl_Position.z = near_.z / near_.w * gl_Position.w;'); }; m.customProgramCacheKey = () => 'trodden'; return m; };
const sheepLeg = (c: number) => (k: Kit) => { k.cyl(0.035, 0.045, 0.3, c, 'fur', { p: [0, -0.15, 0] }); k.cyl(0.045, 0.04, 0.05, 0x2f2830, 'wood', { p: [0, -0.3, 0.005] }); };

/** One sheep, in three parts and four legs. */
export class SheepBody {
  readonly root = new THREE.Group(); private readonly head: THREE.Object3D; private readonly legs: THREE.Object3D[] = []; private readonly body: THREE.Object3D; private step = 0; private yaw: number | null = null; private low = 0;
  constructor(mat: THREE.Material, i = 0, size = 1) {
    const c = [0xfbf4e6, 0xf1e6d2, 0xfffaf0, 0x6a5c58][i % 4]!, f = [0x4a3f48, 0x8d7564, 0x3c333c, 0x2c2630][i % 4]!, put = (g: THREE.BufferGeometry) => { const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; return m; };
    this.body = put(model(`fleece${i % 4}`, fleece(c))); this.head = put(model(`ewe${i % 4}`, sheepHead(c, f))); this.head.position.set(0, 0.78, 0.42); this.root.add(this.body, this.head);
    for (const [x, z] of [[0.15, 0.2], [-0.15, 0.2], [0.15, -0.28], [-0.15, -0.28]] as const) { const l = put(model(`shank${i % 4}`, sheepLeg(f))); l.position.set(x, 0.33, z); this.root.add(l); this.legs.push(l); }
    this.root.scale.setScalar(size * (0.94 + 0.05 * (i % 3)));
  }
  update(dt: number, time: number, yaw: number, v: number, n = 0) {
    this.yaw = this.yaw === null ? yaw : lerpAngle(this.yaw, yaw, damp(8, dt)); this.root.rotation.y = this.yaw; this.step += dt * Math.min(v, 6) * 4.4; const go = smooth(0.15, 1.6, v), run = smooth(3, 6, v);
    this.legs.forEach((l, i) => { l.rotation.x = Math.sin(this.step + (run > 0.5 ? (i < 2 ? 0 : 2.4) : i === 0 || i === 3 ? 0 : Math.PI)) * (0.45 + 0.3 * run) * go; });
    this.body.position.y = Math.abs(Math.sin(this.step)) * 0.03 * go + Math.abs(Math.sin(this.step * 0.5)) * 0.12 * run; this.body.rotation.x = 0.1 * Math.sin(this.step) * run;
    const graze = go < 0.1 && vn(time * 0.13, n * 7 + 2) > 0.5 ? 1 : 0; this.low += (graze - this.low) * damp(2.4, dt); this.head.position.y = lerp(0.78, 0.36, this.low) + this.body.position.y; this.head.position.z = lerp(0.42, 0.56, this.low); this.head.rotation.set(0.75 * this.low + 0.06 * Math.sin(time * 5 + n) * this.low, (1 - this.low) * (1 - go) * 0.7 * (vn(time * 0.4, n * 3) - 0.5) * 2, 0);
  }
}

const cartBed = (k: Kit) => {
  const oak = 0xa87a52, dark = 0x7a5238, paint = 0x3f7f76, trim = 0xf0c85a;
  for (let i = 0; i < 6; i++) k.box(0.2, 0.05, 1.9, i % 2 ? oak : 0xb78a60, 'wood', { p: [-0.53 + i * 0.212, 0.74, -0.1] });
  for (const s of [-1, 1]) { for (let j = 0; j < 2; j++) k.box(0.05, 0.17, 1.95, paint, 'wood', { p: [s * 0.67, 0.86 + j * 0.19, -0.1], r: [0, 0, -s * 0.13] }); k.box(0.055, 0.03, 1.98, trim, 'wood', { p: [s * 0.71, 1.06, -0.1], r: [0, 0, -s * 0.13] }); for (const z of [-0.95, 0, 0.78]) k.box(0.06, 0.45, 0.06, dark, 'wood', { p: [s * 0.7, 0.9, z], r: [0, 0, -s * 0.13] }); k.pole([s * 0.5, 0.64, 0.8], [s * 0.34, 0.62, 2.35], 0.035, dark, 'wood'); }
  k.box(1.34, 0.32, 0.05, paint, 'wood', { p: [0, 0.92, -1.07] }); k.box(1.3, 0.06, 0.34, oak, 'wood', { p: [0, 1.12, 0.42] }); k.box(1.3, 0.3, 0.05, oak, 'wood', { p: [0, 1.32, 0.24], r: [-0.12, 0, 0] }); for (const s of [-1, 1]) k.box(0.06, 0.4, 0.3, dark, 'wood', { p: [s * 0.56, 0.93, 0.42] });
  k.ball(0.17, 0xb8475c, 'linen', { p: [-0.3, 1.16, 0.42], s: [1.7, 0.3, 1] }); k.ball(0.17, 0xd9b84e, 'linen', { p: [0.3, 1.16, 0.42], s: [1.7, 0.3, 1] });
  k.cyl(0.05, 0.05, 1.5, dark, 'wood', { p: [0, 0.5, -0.1], r: [0, 0, Math.PI / 2] }); for (const [x, z, c] of [[-0.3, -0.7, 0xd8c39a], [0.22, -0.78, 0xc9b184], [0.05, -0.35, 0xe2d2ac]] as const) { k.ball(0.24, c, 'linen', { p: [x, 0.93, z], s: [0.9, 0.95, 0.8] }); k.cyl(0.07, 0.11, 0.1, c, 'linen', { p: [x, 1.17, z] }); }
  k.box(0.34, 0.26, 0.3, oak, 'wood', { p: [-0.36, 0.9, -0.2] }); k.pole([0.62, 1.0, 0.72], [0.72, 2.05, 0.86], 0.025, dark, 'wood'); k.tube([[0.72, 2.05, 0.86], [0.72, 2.16, 0.94], [0.7, 2.12, 1.05]], 0.018, 0x4f4650, 'metal');
  k.cyl(0.075, 0.055, 0.03, 0x4f4650, 'metal', { p: [0.7, 2.06, 1.05] }); k.cyl(0.07, 0.07, 0.03, 0x4f4650, 'metal', { p: [0.7, 1.87, 1.05] });
};
const wheel = (k: Kit) => { k.add(new THREE.TorusGeometry(0.5, 0.045, 7, 26), 0x7a5238, 'wood', { r: [0, Math.PI / 2, 0] }); k.add(new THREE.TorusGeometry(0.545, 0.016, 5, 26), 0x5a525c, 'metal', { r: [0, Math.PI / 2, 0] }); k.cyl(0.085, 0.085, 0.17, 0xf0c85a, 'wood', { r: [0, 0, Math.PI / 2] }); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; k.pole([0, Math.sin(a) * 0.07, Math.cos(a) * 0.07], [0, Math.sin(a) * 0.48, Math.cos(a) * 0.48], 0.022, 0xb78a60, 'wood'); } };
const harness = (k: Kit) => { k.add(new THREE.TorusGeometry(0.27, 0.05, 7, 20), 0xb8475c, 'leather', { p: [0, 0.68, 0.33], r: [0.2, 0, 0] }); k.add(new THREE.TorusGeometry(0.4, 0.028, 6, 22), 0x6d4a34, 'leather', { p: [0, 0.58, -0.05], s: [0.95, 0.92, 1] }); k.ball(0.055, 0xd9b55a, 'metal', { p: [0, 0.42, 0.42], rough: 0.3 }); };

/** Hob's cart. It stands where it waits, or it goes along with two people on the seat. */
export class CartView {
  private readonly rig = new THREE.Group(); private readonly bed = new THREE.Group(); private readonly wheels: THREE.Object3D[] = []; private readonly ewe: SheepBody; private readonly hob: Body; private readonly lamp: THREE.Mesh; private turn = 0; private yaw: number | null = null; /** Where Wick sits. */ readonly seat = new THREE.Vector3(); sway = 0; 
  constructor(scene: THREE.Scene, private readonly sim: Sim, private readonly story: Story, mat: THREE.Material) {
    const put = (g: THREE.BufferGeometry, into: THREE.Object3D) => { const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; into.add(m); return m; };
    put(model('cartbed', cartBed), this.bed); for (const s of [-1, 1]) { const w = put(model('wheel', wheel), this.bed); w.position.set(s * 0.84, 0.5, -0.1); this.wheels.push(w); }
    this.lamp = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.05, 0.5) })); this.lamp.position.set(0.7, 1.96, 1.05); this.bed.add(this.lamp);
    this.ewe = new SheepBody(mat, 0, 1.45); this.ewe.root.position.set(0, 0, 1.95); put(model('harness', harness), this.ewe.root); this.hob = bodyFor('hob')!; this.hob.root.position.set(-0.3, 0.98, 0.44); this.bed.add(this.hob.root); this.rig.add(this.bed, this.ewe.root); scene.add(this.rig);
  }
  /** Over Wick's shoulder from beside the road, and round wherever you like. */
  private round = 0; private lift = 0; private idle = 9; private near = 0; private readonly eye = new THREE.Vector3(); private readonly gaze = new THREE.Vector3(); private readonly from = new THREE.Vector3(); private readonly fromLook = new THREE.Vector3(); private of: unknown = null;
  camera(dt: number, cam: THREE.PerspectiveCamera, lookX: number, lookY: number) {
    const r = this.story.ride; if (!r) return; if (this.of !== r) { this.of = r; this.near = r.phase === 'in' ? 1 : 0; this.round = this.lift = 0; this.from.copy(cam.position); this.fromLook.set(0, 0, -1).applyQuaternion(cam.quaternion).multiplyScalar(5).add(cam.position); }
    if (Math.abs(lookX) + Math.abs(lookY) > 5e-4) this.idle = 0; else this.idle += dt; this.round = Math.atan2(Math.sin(this.round - lookX), Math.cos(this.round - lookX)); this.lift = clamp(this.lift + lookY, -0.4, 0.8); if (this.idle > 3) { const k = damp(0.9, dt); this.round *= 1 - k; this.lift *= 1 - k; }
    this.near = Math.min(1, this.near + dt / 2.2); const p = this.rig.position, slow = Math.sin(r.t * 0.16) * 0.22, a = (this.yaw ?? 0) + 0.62 + slow + this.round, up = cam.aspect < 1 ? 1 : 0, far = (5 + 0.7 * smooth(2, 9, r.t)) * (1 + 0.35 * up), lead = 1.4 - 1.5 * up; let d = far;
    // Trees beside the road: come in closer rather than look through one.
    for (const o of this.sim.terrain.props) { const ox = o.x - p.x, oz = o.z - p.z, al = -(ox * Math.sin(a) + oz * Math.cos(a)), off = Math.abs(ox * Math.cos(a) - oz * Math.sin(a)); if (al > 1.6 && al < d + o.radius && off < o.radius + 0.35) d = Math.max(2.9, al - o.radius - 0.3); }
    const x = p.x - Math.sin(a) * d, z = p.z - Math.cos(a) * d, low = this.sim.terrain.heightAt(x, z); this.eye.set(x, Math.max(low + 0.7, p.y + 2.35 + this.lift * 2.6), z); this.gaze.set(p.x + Math.sin(a) * lead - Math.cos(a) * 0.55 * up, p.y + 1.35, p.z + Math.cos(a) * lead + Math.sin(a) * 0.55 * up); const e = smooth(0, 1, this.near); this.eye.lerpVectors(this.from, this.eye, e); this.gaze.lerpVectors(this.fromLook, this.gaze, e); cam.position.copy(this.eye); cam.lookAt(this.gaze); if (cam.fov !== 50) { cam.fov = 50; cam.updateProjectionMatrix(); }
  }
  update(dt: number, time: number, hero: THREE.Vector3, alpha = 1) {
    const st = this.story, r = st.ride, t = this.sim.terrain, on = st.carted; this.rig.visible = on; if (!on) return; const w = r ? { x: lerp(r.was.x, r.walk.x, alpha), z: lerp(r.was.z, r.walk.z, alpha), yaw: r.walk.yaw } : st.cart, y = t.heightAt(w.x, w.z), far = Math.hypot(w.x - hero.x, w.z - hero.z); this.rig.visible = !!r || far < 75; if (!this.rig.visible) return;
    // The cart turns later than the sheep does.
    if (this.yaw === null || !r || r.t < 0.05) this.yaw = w.yaw; else this.yaw = lerpAngle(this.yaw, w.yaw, damp(2.6, dt)); const c = Math.cos(this.yaw), s = Math.sin(this.yaw), up = Math.atan2(t.heightAt(w.x + s * 1.2, w.z + c * 1.2) - t.heightAt(w.x - s * 1.2, w.z - c * 1.2), 2.4), side = Math.atan2(t.heightAt(w.x + c * 0.8, w.z - s * 0.8) - t.heightAt(w.x - c * 0.8, w.z + s * 0.8), 1.6);
    this.rig.position.set(w.x, y, w.z); this.rig.rotation.y = this.yaw; const v = r?.speed ?? 0, roll = r ? r.bump * 0.03 * smooth(0, 2, v) : 0; this.sway = roll; this.bed.rotation.set(-up, 0, side * 0.8 + roll); this.bed.position.y = Math.abs(roll) * 0.5; this.turn += (v * dt) / 0.5; for (const q of this.wheels) q.rotation.x = this.turn;
    const ex = w.x + s * 1.95, ez = w.z + c * 1.95; this.ewe.root.position.y = t.heightAt(ex, ez) - y; this.ewe.update(dt, time, r ? lerpAngle(0, w.yaw - this.yaw, 1) * 0.6 : 0, v, 3);
    this.hob.root.visible = !!r; if (r) { const a = this.hob.acting!; if (a.emote !== 'sit') a.play('sit'); a.talking = !!r.line && Math.sin(time * 3) > -0.6; this.hob.update(dt, time, hero, r.line && !a.idle ? 0.5 : 0.05, false, 9); }
    this.bed.updateWorldMatrix(true, false); this.seat.set(0.32, 0.98, 0.44).applyMatrix4(this.bed.matrixWorld);
  }
}

/** A tall coat and no face, a long way off. Gone when you are near enough to be sure. */
const watcher = (k: Kit) => { k.cyl(0.62, 0.2, 2.5, 0x2c2a36, 'linen', { p: [0, 1.25, 0] }); k.ball(0.27, 0x34323f, 'linen', { p: [0, 2.62, 0], s: [1, 1.25, 1] }); k.cyl(0.55, 0.52, 0.04, 0x24222c, 'linen', { p: [0, 2.86, 0] }); k.cyl(0.25, 0.2, 0.34, 0x24222c, 'linen', { p: [0, 3.02, 0] }); k.pole([0.5, 0.2, 0.1], [0.56, 3.3, 0.16], 0.03, 0x3a3038, 'wood'); k.cyl(0.14, 0.03, 0.2, 0x55505c, 'metal', { p: [0.57, 3.36, 0.16] }); };
export class Watcher {
  private m: THREE.Mesh | null = null; private k = 0;
  constructor(private readonly scene: THREE.Scene, private readonly sim: Sim, private readonly story: Story) {}
  update(dt: number, hero: THREE.Vector3) {
    const at = this.story.side.job?.part.figure; if (!at) { if (this.m) { this.scene.remove(this.m); (this.m.material as THREE.Material).dispose(); this.m = null; } this.k = 0; return; }
    if (!this.m) { this.m = new THREE.Mesh(model('watcher', watcher), new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0 })); this.m.position.set(at[0], this.sim.terrain.heightAt(at[0], at[1]) - 0.1, at[1]); this.scene.add(this.m); }
    const d = Math.hypot(at[0] - hero.x, at[1] - hero.z); this.k += ((d > 19 ? 1 : 0) - this.k) * damp(d > 19 ? 1.2 : 2.2, dt); this.m.rotation.y = Math.atan2(hero.x - at[0], hero.z - at[1]); (this.m.material as THREE.MeshLambertMaterial).opacity = 0.94 * this.k; this.m.visible = this.k > 0.02;
  }
}

/** Three ink dots on a scrap of paper, over anyone with something to ask. */
export class Notes {
  private readonly tex: THREE.Texture; private readonly all = new Map<string, THREE.Sprite>();
  constructor(private readonly scene: THREE.Scene, private readonly story: Story) {
    const c = document.createElement('canvas'); c.width = 128; c.height = 104; const g = c.getContext('2d')!; g.fillStyle = '#fbf1dc'; g.strokeStyle = '#2b1d42'; g.lineWidth = 7; g.lineJoin = 'round'; g.beginPath(); g.moveTo(14, 12); g.lineTo(114, 8); g.lineTo(118, 74); g.lineTo(74, 76); g.lineTo(62, 96); g.lineTo(52, 77); g.lineTo(10, 78); g.closePath(); g.fill(); g.stroke(); g.fillStyle = '#2b1d42'; for (const x of [38, 64, 90]) { g.beginPath(); g.arc(x, 43, 8, 0, TAU); g.fill(); } this.tex = new THREE.CanvasTexture(c); this.tex.colorSpace = THREE.SRGBColorSpace;
  }
  update(time: number, hero: THREE.Vector3, head: (id: never) => THREE.Vector3 | null) {
    const want = this.story.wanting; for (const [k, s] of this.all) if (!want.has(k)) s.visible = false;
    for (const id of want) { let s = this.all.get(id); if (!s) { s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex, transparent: true, depthWrite: false })); this.scene.add(s); this.all.set(id, s); } const h = head(id as never); const d = h ? h.distanceTo(hero) : 99; s.visible = !!h && d < 42; if (!h || !s.visible) continue; const k = 0.42 * clamp(d / 9, 1, 2.6); s.scale.set(k, k * 0.81, 1); s.position.copy(h); s.position.y += 0.5 + k * 0.4 + 0.05 * Math.sin(time * 2 + h.x); (s.material as THREE.SpriteMaterial).opacity = smooth(42, 34, d); }
  }
}

const ribbonPost = (c: number) => (k: Kit) => { k.cyl(0.05, 0.04, 2.1, 0xb9977a, 'wood', { p: [0, 1.05, 0] }); k.ball(0.075, 0xf0c85a, 'wood', { p: [0, 2.13, 0] }); k.tube([[0, 1.95, 0.04], [0.14, 1.72, 0.08], [0.06, 1.5, 0.05], [0.18, 1.25, 0.08]], 0.028, c, 'linen'); k.tube([[0, 1.95, 0.04], [-0.12, 1.75, 0.07], [-0.05, 1.56, 0.05], [-0.14, 1.38, 0.08]], 0.028, c, 'linen'); };
const RIB = [0xd94f5f, 0xf0bd42, 0x4b84d6, 0x6fae62, 0xb06ac4], RIBX = RIB.map((c) => new THREE.Color(c));
const THING: Record<string, (k: Kit) => void> = {
  plate: (k) => { k.cyl(0.13, 0.19, 0.03, 0xf8f2e2, 'metal', { p: [0, 0.02, 0], rough: 0.35, relief: 0.1 }); k.add(new THREE.TorusGeometry(0.155, 0.012, 5, 22), 0x4b84d6, 'metal', { p: [0, 0.037, 0], r: [Math.PI / 2, 0, 0], rough: 0.35, relief: 0.1 }); k.box(0.02, 0.012, 0.2, 0xb98a5c, 'wood', { p: [0.25, 0.01, 0], wonk: 0.003 }); k.ball(0.035, 0xb98a5c, 'wood', { p: [0.25, 0.015, 0.12], s: [1, 0.4, 1.3] }); },
  ribbon: (k) => { for (const s of [-1, 1]) { k.ball(0.11, 0xd94f5f, 'linen', { p: [s * 0.13, 1.25, 0.12], s: [1.3, 0.8, 0.45], r: [0, 0, s * 0.35] }); k.tube([[0, 1.22, 0.12], [s * 0.07, 1.02, 0.15], [s * 0.05, 0.8, 0.12], [s * 0.12, 0.62, 0.15]], 0.026, 0xd94f5f, 'linen'); } k.ball(0.055, 0xb8344a, 'linen', { p: [0, 1.24, 0.16] }); k.cyl(0.06, 0.05, 1.5, 0x9a7a62, 'wood', { p: [0, 0.75, 0] }); },
  shoe: (k) => { k.cyl(0.075, 0.06, 1.75, 0x8a6a58, 'wood', { p: [0, 0.87, 0] }); k.box(0.52, 0.42, 0.06, 0xb9977a, 'wood', { p: [0, 1.62, 0.05] }); k.add(new THREE.TorusGeometry(0.13, 0.032, 6, 20, Math.PI * 1.35), 0x77808c, 'metal', { p: [0, 1.63, 0.1], r: [0, 0, -Math.PI * 0.17], rough: 0.4 }); },
  shoePost: (k) => { k.cyl(0.075, 0.06, 1.75, 0x8a6a58, 'wood', { p: [0, 0.87, 0] }); k.box(0.52, 0.42, 0.06, 0xb9977a, 'wood', { p: [0, 1.62, 0.05] }); for (const x of [-0.1, 0.1]) k.ball(0.014, 0x4f4650, 'metal', { p: [x, 1.66, 0.09] }); },
  lamp: (k) => { k.cyl(0.09, 0.055, 1.5, 0x5f5a66, 'metal', { p: [0, 0.75, 0] }); k.cyl(0.13, 0.1, 0.06, 0x5f5a66, 'metal', { p: [0, 1.52, 0] }); for (const a of [0, 1, 2, 3]) k.pole([Math.sin(a * 1.57) * 0.1, 1.55, Math.cos(a * 1.57) * 0.1], [Math.sin(a * 1.57) * 0.1, 1.85, Math.cos(a * 1.57) * 0.1], 0.012, 0x5f5a66, 'metal'); k.add(new THREE.ConeGeometry(0.17, 0.14, 8), 0x3f7f76, 'metal', { p: [0, 1.92, 0] }); },
  chair: (k) => { k.box(0.42, 0.05, 0.42, 0xb98a5c, 'wood', { p: [0, 0.42, 0] }); for (const [x, z] of [[-0.17, -0.17], [0.17, -0.17], [-0.17, 0.17], [0.17, 0.17]] as const) k.cyl(0.025, 0.03, 0.42, 0x8a6244, 'wood', { p: [x, 0.21, z] }); for (const x of [-0.17, 0.17]) k.pole([x, 0.42, -0.18], [x * 1.05, 0.98, -0.25], 0.026, 0x8a6244, 'wood'); for (const y of [0.64, 0.82]) k.box(0.36, 0.08, 0.03, 0xb98a5c, 'wood', { p: [0, y, -0.225], r: [-0.12, 0, 0] }); },
  box: (k) => { k.box(0.5, 0.28, 0.36, 0x7a4f3c, 'wood', { p: [0, 0.72, 0] }); k.box(0.52, 0.04, 0.38, 0xd9b55a, 'metal', { p: [0, 0.87, 0], rough: 0.35 }); k.box(0.48, 0.24, 0.03, 0x8f5c44, 'wood', { p: [0, 1.0, -0.17], r: [-0.25, 0, 0] }); k.pole([0.25, 0.72, 0], [0.36, 0.72, 0], 0.014, 0xd9b55a, 'metal'); k.pole([0.36, 0.72, 0], [0.36, 0.82, 0], 0.014, 0xd9b55a, 'metal'); k.cyl(0.05, 0.05, 0.3, 0xd9b55a, 'metal', { p: [0, 0.91, 0.02], r: [0, 0, Math.PI / 2], rough: 0.3 }); k.box(0.7, 0.05, 0.5, 0xa87a52, 'wood', { p: [0, 0.55, 0] }); for (const [x, z] of [[-0.28, -0.18], [0.28, -0.18], [-0.28, 0.18], [0.28, 0.18]] as const) k.cyl(0.03, 0.03, 0.55, 0x7a5238, 'wood', { p: [x, 0.27, z] }); },
  tree: (k) => { k.cyl(0.42, 0.36, 1.5, 0x6d5446, 'bark', { p: [0, 0.7, 0], seg: 14 }); k.cyl(0.33, 0.33, 0.03, 0xd9b88a, 'wood', { p: [0, 1.46, 0] }); k.ball(0.14, 0x2c2024, 'bark', { p: [0, 0.95, 0.36], s: [0.8, 1.2, 0.25] }); for (let i = 0; i < 5; i++) { const a = i * 1.27; k.pole([Math.sin(a) * 0.3, 0.2, Math.cos(a) * 0.3], [Math.sin(a) * 0.75, -0.05, Math.cos(a) * 0.75], 0.11, 0x6d5446, 'bark', 0.5); } },
  hive: (k) => { k.box(0.72, 0.05, 0.62, 0xa5774e, 'wood', { p: [0, 0.5, 0] }); for (const [x, z] of [[-0.28, -0.22], [0.28, -0.22], [-0.28, 0.22], [0.28, 0.22]] as const) k.cyl(0.035, 0.035, 0.5, 0x7a5238, 'wood', { p: [x, 0.25, z] }); for (let i = 0; i < 6; i++) k.cyl(0.3 - i * 0.045, 0.32 - i * 0.045, 0.125, i % 2 ? 0xe6bd62 : 0xd9a94c, 'linen', { p: [0, 0.58 + i * 0.115, 0] }); k.cyl(0.06, 0.06, 0.03, 0x3a2a2c, 'rock', { p: [0, 0.64, 0.31], r: [Math.PI / 2, 0, 0] }); },
  drum: (k) => { k.cyl(0.36, 0.34, 0.5, 0xc04a5e, 'wood', { p: [0, 0.5, 0] }); for (const y of [0.26, 0.75]) { k.cyl(0.37, 0.37, 0.03, 0xfbf1dc, 'leather', { p: [0, y, 0] }); k.add(new THREE.TorusGeometry(0.37, 0.025, 6, 26), 0xf0b84a, 'metal', { p: [0, y, 0], r: [Math.PI / 2, 0, 0] }); } for (let i = 0; i < 10; i++) { const a = i * TAU / 10, b = a + TAU / 20; k.pole([Math.sin(a) * 0.37, 0.74, Math.cos(a) * 0.37], [Math.sin(b) * 0.36, 0.28, Math.cos(b) * 0.36], 0.012, 0xf6ead2, 'linen'); } for (let i = 0; i < 3; i++) k.pole([Math.sin(i * 2.1) * 0.3, 0.28, Math.cos(i * 2.1) * 0.3], [Math.sin(i * 2.1) * 0.4, 0, Math.cos(i * 2.1) * 0.4], 0.03, 0x7a5238, 'wood'); },
  duck: (k) => { k.cyl(0.19, 0.22, 0.16, 0x7a5a48, 'bark', { p: [0, 0.07, 0] }); k.ball(0.17, 0xc98a52, 'wood', { p: [0, 0.27, -0.02], s: [0.85, 0.75, 1.3] }); k.ball(0.1, 0xc98a52, 'wood', { p: [0, 0.45, 0.14] }); k.box(0.07, 0.03, 0.1, 0xe8a04a, 'wood', { p: [0, 0.44, 0.26] }); k.ball(0.05, 0xb97a46, 'wood', { p: [0, 0.34, -0.25], s: [0.8, 0.7, 1.3], r: [0.5, 0, 0] }); for (const s of [-1, 1]) k.ball(0.014, 0x24163a, 'metal', { p: [s * 0.07, 0.48, 0.2] }); },
  rope: (k) => { k.cyl(0.14, 0.12, 1, 0x8a6a58, 'wood', { p: [0, 0.5, 0] }); for (let i = 0; i < 4; i++) k.add(new THREE.TorusGeometry(0.16, 0.035, 6, 18), 0xd8c39a, 'linen', { p: [0, 0.5 + i * 0.07, 0], r: [Math.PI / 2, 0, 0] }); k.tube([[0.1, 0.72, 0.1], [0.6, 0.35, 0.5], [1.3, 0.1, 0.7], [2.2, -0.1, 0.9]], 0.035, 0xd8c39a, 'linen'); },
  plum: (k) => { k.ball(0.14, 0x6f2f62, 'metal', { p: [0, 0.14, 0], rough: 0.3, relief: 0.05 }); k.pole([0, 0.26, 0], [0.03, 0.34, 0], 0.01, 0x6d4a34, 'wood'); k.ball(0.06, 0x6fae62, 'linen', { p: [0.07, 0.32, 0], s: [1.3, 0.2, 0.7], r: [0, 0, 0.4] }); },
  letter: (k) => { k.box(0.34, 0.02, 0.24, 0xfbf1dc, 'linen', { p: [0, 0.03, 0], wonk: 0.008 }); k.ball(0.03, 0xb8475c, 'metal', { p: [0, 0.045, 0], s: [1, 0.4, 1] }); },
  seed: (k) => { k.ball(0.06, 0xa87a52, 'wood', { p: [0, 0.1, 0], s: [0.8, 1.4, 0.8] }); for (let i = 0; i < 10; i++) { const a = i * 0.63; k.pole([0, 0.18, 0], [Math.sin(a) * 0.16, 0.34 + (i % 2) * 0.03, Math.cos(a) * 0.16], 0.006, 0xfffaf0, 'linen'); k.ball(0.026, 0xfffaf0, 'fur', { p: [Math.sin(a) * 0.16, 0.35 + (i % 2) * 0.03, Math.cos(a) * 0.16] }); } },
  cog: (k) => { k.cyl(0.15, 0.15, 0.05, 0xd9b55a, 'metal', { p: [0, 0.18, 0], r: [Math.PI / 2, 0, 0], rough: 0.3 }); for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; k.box(0.06, 0.06, 0.05, 0xd9b55a, 'metal', { p: [Math.sin(a) * 0.17, 0.18 + Math.cos(a) * 0.17, 0], r: [0, 0, -a], wonk: 0.002 }); } k.cyl(0.04, 0.04, 0.06, 0x6a5530, 'metal', { p: [0, 0.18, 0], r: [Math.PI / 2, 0, 0] }); },
  kite: (k) => { k.add(new THREE.ConeGeometry(0.5, 0.06, 4, 1), 0x4b84d6, 'linen', { p: [0, 0.5, 0], r: [Math.PI / 2, 0, 0], s: [0.8, 1, 1.15] }); k.add(new THREE.ConeGeometry(0.28, 0.08, 4, 1), 0xf0c85a, 'linen', { p: [0, 0.5, 0.01], r: [Math.PI / 2, 0, 0], s: [0.8, 1, 1.15] }); k.tube([[0, -0.06, 0], [0.12, -0.3, -0.1], [-0.08, -0.55, -0.25], [0.1, -0.8, -0.4]], 0.014, 0xf6ead2, 'linen'); for (let i = 0; i < 3; i++) k.ball(0.06, [0xd94f5f, 0xf0bd42, 0x6fae62][i]!, 'linen', { p: [[0.1, -0.07, 0.08][i]!, -0.28 - i * 0.25, -0.1 - i * 0.14], s: [1.6, 0.7, 0.5] }); },
  basket: (k) => { k.cyl(0.24, 0.32, 0.3, 0xa5774e, 'wood', { p: [0, 0.15, 0] }); k.add(new THREE.TorusGeometry(0.31, 0.03, 6, 22), 0xb98a5c, 'wood', { p: [0, 0.3, 0], r: [Math.PI / 2, 0, 0] }); },
  pen: (k) => { const n = 16; for (let i = 0; i < n; i++) { const a = (i / n) * TAU, b = ((i + 1) / n) * TAU; if (i < 3) { if (i === 0 || i === 2) k.cyl(0.07, 0.06, 1.15, 0x7a5a48, 'wood', { p: [Math.sin(i ? b : a), 0.5, Math.cos(i ? b : a)], s: [0.22, 1, 0.22] }); continue; } k.cyl(0.07, 0.06, 1, 0x8a6a58, 'wood', { p: [Math.sin(a), 0.42, Math.cos(a)], s: [0.22, 1, 0.22] }); } },
};
const PRINT: Record<'silver' | 'boots' | 'paws' | 'blue', { c: number; on: number; s: number }> = { silver: { c: 0xd8f6ff, on: 1, s: 0.44 }, boots: { c: 0x3a3038, on: 0.78, s: 0.6 }, paws: { c: 0x4a3c40, on: 0.78, s: 0.34 }, blue: { c: 0x1f6fe0, on: 0.95, s: 0.38 } };
/** Drawn once: the shape of each kind of mark. */
const printTex = new Map<string, THREE.Texture>();
const print = (look: 'silver' | 'boots' | 'paws' | 'blue') => { let t = printTex.get(look); if (!t) { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!; g.fillStyle = '#fff'; const e = (x: number, y: number, a: number, b: number) => { g.beginPath(); g.ellipse(x, y, a, b, 0, 0, TAU); g.fill(); }; if (look === 'silver') { const q = g.createRadialGradient(32, 32, 2, 32, 32, 30); q.addColorStop(0, '#fff'); q.addColorStop(0.3, 'rgba(255,255,255,.75)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); } else if (look === 'boots') { e(32, 22, 11, 18); e(32, 51, 9, 9); } else { e(32, 40, 14, 11); e(14, 24, 6, 8); e(26, 14, 6, 8); e(40, 14, 6, 8); e(51, 24, 6, 8); } t = new THREE.CanvasTexture(c); printTex.set(look, t); } return t; };

/** Somebody in particular, out of their usual place. */
const stand = (sim: Sim, b: Body, x: number, z: number, lift = 0) => b.root.position.set(x, sim.terrain.heightAt(x, z) + lift, z);
const feel = (b: Body, e: Emote) => { if (b.acting && b.acting.emote !== e) b.acting.play(e); };
type Play = (dt: number, time: number, hero: THREE.Vector3) => void;

/** What a favour needs you to see. `root` is thrown away when the work is over. */
export function errandPlay(m: ErrandWork, sim: Sim, root: THREE.Group, mat: THREE.Material): Play | null {
  const t = sim.terrain, put = (g: THREE.BufferGeometry, into: THREE.Object3D = root) => { const q = new THREE.Mesh(g, mat); q.castShadow = q.receiveShadow = true; into.add(q); return q; }, thing = (id: string) => put(model(`e-${id}`, THING[id]!)), ground = (o: THREE.Object3D, x: number, z: number, up = 0) => o.position.set(x, t.heightAt(x, z) + up, z);
  const halo = (color: number, size: number) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: softDisc(), color, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending })); s.scale.setScalar(size); root.add(s); return s; };
  const flame = () => { const g = new THREE.Group(), o = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.26, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.8, 0.85, 0.25) })), i = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.16, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(2, 1.7, 0.9) })); i.position.y = -0.03; g.add(o, i); root.add(g); return g; };

  if (m instanceof Flock) {
    const flock = m.sheep.map((_, i) => { const b = new SheepBody(mat, i === 2 ? 3 : i % 3); root.add(b.root); return b; }), pen = put(model('e-penposts', THING.pen!)), rail: THREE.Mesh[] = []; pen.scale.set(m.d.r, 1, m.d.r); ground(pen, m.d.to.x, m.d.to.z);
    const n = 16, rg = model('e-rail', (k) => { for (const y of [0.4, 0.72]) k.pole([0, y, 0], [0, y, 1], 0.035, 0xa88468, 'wood'); }); pen.rotation.y = 0;
    // The way in faces where they are coming from.
    const open = Math.atan2(m.d.from.x - m.d.to.x, m.d.from.z - m.d.to.z) - (1.5 / n) * TAU; pen.rotation.y = open; for (let i = 3; i < n; i++) { const a = (i / n) * TAU + open, b = ((i + 1) / n) * TAU + open, x = m.d.to.x + Math.sin(a) * m.d.r, z = m.d.to.z + Math.cos(a) * m.d.r, x2 = m.d.to.x + Math.sin(b) * m.d.r, z2 = m.d.to.z + Math.cos(b) * m.d.r, o = put(rg), l = Math.hypot(x2 - x, z2 - z); ground(o, x, z); o.lookAt(x2, t.heightAt(x2, z2), z2); o.scale.z = l; rail.push(o); }
    return (dt, time) => m.sheep.forEach((s, i) => { ground(flock[i]!.root, s.x, s.z); flock[i]!.update(dt, time, s.yaw, s.speed, i); });
  }

  if (m instanceof Race) {
    const posts = m.path.map((p, i) => { const q = m.path[Math.min(i + 1, m.path.length - 1)]!, w = m.path[Math.max(0, i - 1)]!, yaw = Math.atan2(q.x - w.x, q.z - w.z), g = new THREE.Group(), c = RIB[i % 5]!; for (const s of [-1, 1]) { const o = put(model(`e-rib${i % 5}`, ribbonPost(c)), g); o.position.set(s * 1.75, t.heightAt(p.x + Math.cos(yaw) * s * 1.75, p.z - Math.sin(yaw) * s * 1.75) - t.heightAt(p.x, p.z), 0); o.rotation.y = s > 0 ? 0 : Math.PI; }
      const line = new THREE.Mesh(new THREE.PlaneGeometry(3.5, 0.13, 14, 1), new THREE.MeshLambertMaterial({ color: c, side: THREE.DoubleSide, transparent: true })); line.position.y = 1.9; g.add(line); ground(g, p.x, p.z); g.rotation.y = yaw; root.add(g); return { g, line, hit: 9 }; });
    const moth = m.d.rival === 'flicker', rival = moth ? null : bodyFor(m.d.rival); if (rival) root.add(rival.root); let was = m.next, x0 = m.run.x, z0 = m.run.z, yaw = m.run.yaw;
    return (dt, time, hero) => {
      if (m.next !== was) { posts[was]!.hit = 0; was = m.next; }
      posts.forEach((p, i) => { p.hit += dt; const g = p.line.geometry.getAttribute('position'), on = i >= m.next || i === 0 || p.hit < 1; for (let j = 0; j < g.count; j++) { const x = g.getX(j), w = 1 - Math.abs(x) / 1.75, snap = p.hit < 9 ? Math.min(1, p.hit * 2.4) : 0; g.setZ(j, Math.sin(x * 3 + time * 5) * 0.07 * w + snap * 2.2 * (1 - w)); g.setY(j, (j < g.count / 2 ? 0.065 : -0.065) - 0.12 * w * w - snap * 1.5 * (1 - w) * p.hit); } g.needsUpdate = true; p.line.visible = on && !(i === 0 && m.on); (p.line.material as THREE.MeshLambertMaterial).opacity = p.hit < 9 ? Math.max(0, 1 - p.hit * 1.4) : i === m.next ? 1 : 0.55; (p.line.material as THREE.MeshLambertMaterial).emissive.copy(RIBX[i % 5]!).multiplyScalar(i === m.next ? 0.35 + 0.25 * Math.sin(time * 6) : 0); });
      if (rival) { const r = m.run, v = dt > 0 ? Math.hypot(r.x - x0, r.z - z0) / dt : 0; x0 = r.x; z0 = r.z; yaw = lerpAngle(yaw, r.yaw, damp(9, dt)); stand(sim, rival, r.x, r.z, 0); rival.pace = Math.min(7, v); feel(rival, r.over ? 'cheer' : m.on ? 'none' : m.count < 3.1 ? 'lean' : 'hop'); rival.update(dt, time, hero, m.on ? yaw : Math.atan2(m.path[1]!.x - r.x, m.path[1]!.z - r.z), false, Math.hypot(r.x - hero.x, r.z - hero.z)); }
    };
  }

  if (m instanceof Flame) {
    const f = flame(), h = halo(0xffb35a, 1.5), lights = m.path.map((p, i) => { const o = put(model('e-lamp', THING.lamp!)); ground(o, p.x + 0.7, p.z + 0.5); const q = flame(), g = halo(0xffb35a, 1.1); q.position.copy(o.position).add(new THREE.Vector3(0, 1.68, 0)); g.position.copy(q.position); return { q, g, i }; }), smoke = halo(0x9a93a8, 0.4), streaks = Array.from({ length: 16 }, (_, i) => { const s = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.018), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide })); root.add(s); return { s, i }; }); (smoke.material as THREE.SpriteMaterial).blending = THREE.NormalBlending; let gone = 9;
    return (dt, time, hero) => {
      const p = sim.player, c = Math.cos(p.yaw), s = Math.sin(p.yaw), near = m.stop > 0 || Math.hypot(m.path[0]!.x - hero.x, m.path[0]!.z - hero.z) < 30, k = m.light * (0.85 + 0.3 * vn(time * 7, 3)), lean = m.cupped ? 0.1 : 0.25 + 0.9 * m.blow + 0.05 * p.speedXZ; gone = m.light > 0 ? 0 : gone + dt;
      f.position.set(hero.x + s * 0.5, hero.y + 0.86, hero.z + c * 0.5); f.rotation.set(0, 0.7, -lean); f.scale.set(0.5 + 0.5 * k, Math.max(0.05, k), 0.5 + 0.5 * k); f.visible = near && m.light > 0 && !m.over; h.position.copy(f.position); h.visible = f.visible; h.scale.setScalar(0.5 + 1.1 * k); (h.material as THREE.SpriteMaterial).opacity = 0.3 + 0.25 * k;
      smoke.visible = gone < 1.4 && m.light <= 0 && !m.over; smoke.position.set(f.position.x, f.position.y + gone * 0.7, f.position.z); smoke.scale.setScalar(0.25 + gone * 0.4); (smoke.material as THREE.SpriteMaterial).opacity = 0.45 * (1 - gone / 1.4);
      for (const l of lights) { const on = l.i <= m.stop, w = 0.8 + 0.3 * vn(time * 6, l.i * 5); l.q.visible = l.g.visible = on; l.q.scale.set(0.8, w * 0.8, 0.8); }
      const wind = Math.max(m.blow, m.warn * 0.35); for (const { s: q, i } of streaks) { const u = (time * (1.1 + (i % 4) * 0.2) + i * 0.37) % 1; q.visible = wind > 0.05 && near && !m.over; q.position.set(hero.x - 7 + u * 14, hero.y + 0.3 + (i % 7) * 0.36, hero.z - 4 + ((i * 2.7) % 8)); (q.material as THREE.MeshBasicMaterial).opacity = 0.34 * wind * Math.sin(u * Math.PI); }
    };
  }

  if (m instanceof Walk) {
    const b = bodyFor(m.d.who)!, blob = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: softDisc(), color: 0x14110e, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })); root.add(b.root, blob); let yaw = m.run.yaw;
    return (dt, time, hero) => { const r = m.run, d = Math.hypot(r.x - hero.x, r.z - hero.z); yaw = lerpAngle(yaw, m.speed > 0 ? r.yaw : Math.atan2(hero.x - r.x, hero.z - r.z), damp(4, dt)); stand(sim, b, r.x, r.z); ground(blob, r.x, r.z, 0.04); b.pace = m.speed; feel(b, m.speed > 0 ? 'none' : m.pause > 1.6 ? 'look' : 'none'); b.update(dt, time, hero, yaw, false, d); };
  }

  if (m instanceof Place) {
    const look = m.d.look, on = look === 'plate', lit: { q: THREE.Object3D; g: THREE.Sprite }[] = [], all = m.spots.map((p, i) => { const o = look === 'lamp' || look === 'plate' || look === 'chair' || look === 'duck' ? thing(look) : look === 'shoe' ? thing('shoe') : thing('ribbon'); ground(o, p.x, p.z); o.rotation.y = on ? Math.atan2(p.x - m.spots[0]!.x + 0.01, p.z - m.spots[0]!.z + 0.01) : Math.atan2(-p.x, -p.z); let bare: THREE.Object3D | null = null; if (look === 'shoe') { bare = thing('shoePost'); bare.position.copy(o.position); bare.rotation.copy(o.rotation); } if (look === 'ribbon') { bare = put(model('e-stake', (k) => { k.cyl(0.06, 0.05, 1.5, 0x9a7a62, 'wood', { p: [0, 0.75, 0] }); })); bare.position.copy(o.position); } if (look === 'lamp') { const q = flame(), g = halo(0xffb35a, 1.3); q.position.copy(o.position).add(new THREE.Vector3(0, 1.68, 0)); g.position.copy(q.position); q.visible = g.visible = false; lit.push({ q, g }); } return { o, bare, at: 9, i }; });
    // A table is wherever five plates have been put down.
    let top = 0; if (on) { const cx = m.spots.reduce((a, p) => a + p.x, 0) / m.spots.length, cz = m.spots.reduce((a, p) => a + p.z, 0) / m.spots.length, w = Math.max(...m.spots.map((p) => Math.abs(p.x - cx))) * 2 + 0.75, d = Math.max(...m.spots.map((p) => Math.abs(p.z - cz))) * 2 + 0.75, g = new THREE.Group(), b = put(model('e-board', (k) => { k.box(1, 0.06, 1, 0xfbf2e0, 'linen', { p: [0, 0, 0], wonk: 0.004 }); }), g); b.scale.set(w, 1, d); b.position.y = 0.62; for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) { const l = put(model('e-tleg', (k) => { k.cyl(0.05, 0.045, 0.7, 0x8a6244, 'wood', { p: [0, 0.28, 0] }); }), g); l.position.set(x * (w / 2 - 0.12), 0, z * (d / 2 - 0.12)); } ground(g, cx, cz); root.add(g); top = g.position.y + 0.65; }
    const stack = m.from ? put(model(`e-${look === 'plate' ? 'stack' : 'basket'}`, look === 'plate' ? (k) => { k.box(0.6, 0.5, 0.45, 0xa87a52, 'wood', { p: [0, 0.25, 0] }); } : THING.basket!)) : null; if (stack) ground(stack, m.from!.x, m.from!.z);
    // Each plate that goes on the table comes off the crate.
    const pile = stack && look === 'plate' ? m.spots.map((_, i) => { const o = put(model('e-spare', (k) => { k.cyl(0.13, 0.18, 0.025, 0xf8f2e2, 'metal', { p: [0, 0, 0], rough: 0.35 }); }), stack); o.position.set((i % 2) * 0.02, 0.52 + i * 0.03, 0); return o; }) : [];
    const held = look === 'ribbon' || look === 'shoe' || look === 'lamp' ? null : thing(look); if (held) held.scale.setScalar(look === 'chair' ? 0.8 : 1);
    return (dt, time, hero) => { all.forEach((a) => { const d = m.done[a.i]!; a.at = d ? a.at > 8 ? 0 : Math.min(8, a.at + dt) : 9; if (look !== 'lamp') a.o.visible = d; if (on) a.o.position.y = top; if (a.bare) a.bare.visible = !d; const k = d ? 1 + 0.25 * Math.exp(-a.at * 7) * Math.cos(a.at * 22) : 1; a.o.scale.setScalar(k); const l = lit[a.i]; if (l) { l.q.visible = l.g.visible = d; l.q.scale.set(0.8, 0.7 + 0.25 * vn(time * 6, a.i * 5), 0.8); } });
      if (pile.length) { const left = m.spots.length - m.done.filter(Boolean).length - (m.holding ? 1 : 0); pile.forEach((o, i) => { o.visible = i < left; }); }
      if (held) { const p = sim.player; held.visible = m.holding && !!m.from && !m.over; held.position.set(hero.x + Math.sin(p.yaw) * 0.45, hero.y + (look === 'chair' ? 0.5 : 0.72), hero.z + Math.cos(p.yaw) * 0.45); held.rotation.y = p.yaw; } };
  }

  if (m instanceof Trail) {
    const k = PRINT[m.d.look], tex = print(m.d.look), marks: { o: THREE.Mesh; leg: number; i: number }[] = [], geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), gap = m.d.look === 'boots' ? 1.7 : m.d.look === 'paws' || m.d.look === 'blue' ? 0.55 : 1.05;
    m.legs.forEach((leg, n) => { let over = 0, side = 1; for (let i = 1; i < leg.length; i++) { const a = leg[i - 1]!, b = leg[i]!, l = Math.hypot(b.x - a.x, b.z - a.z) || 1, ux = (b.x - a.x) / l, uz = (b.z - a.z) / l; for (; over < l; over += gap) { const w = m.d.look === 'silver' ? 0.2 * Math.sin(marks.length * 1.7) : side * (m.d.look === 'boots' ? 0.24 : 0.1), x = a.x + ux * over + uz * w, z = a.z + uz * over - ux * w, o = new THREE.Mesh(geo, trodden(tex, k.c)); side *= -1; o.scale.set(k.s * (m.d.look === 'boots' ? 0.9 : 1), 1, k.s * (m.d.look === 'boots' ? 1.5 : 1)); ground(o, x, z, 0.045); o.rotation.y = Math.atan2(ux, uz) + Math.PI; o.renderOrder = 3; root.add(o); marks.push({ o, leg: n, i: marks.length }); } over -= l; } });
    // Dust that has not settled yet, so that the way can be read from across a field.
    const motes = m.d.look === 'silver' ? marks.filter((_, i) => i % 3 === 0).map((q) => { const o = halo(0xe9fbff, 0.34); o.position.copy(q.o.position); (o.material as THREE.SpriteMaterial).blending = THREE.NormalBlending; return { o, q, y: q.o.position.y }; }) : [];
    const wait = halo(k.c === 0xd8f6ff ? 0xbfefff : 0xffe2a8, 0.8);
    return (dt, time) => { const live = damp(3, dt); for (const f of motes) { const a = (f.q.o.material as THREE.MeshBasicMaterial).opacity; f.o.visible = a > 0.02; f.o.position.y = f.y + 0.42 + 0.14 * Math.sin(time * 1.3 + f.q.i); (f.o.material as THREE.SpriteMaterial).opacity = a * (0.75 + 0.25 * Math.sin(time * 3.1 + f.q.i * 1.9)); } for (const q of marks) { const want = q.leg === Math.max(1, m.next) ? 1 : q.leg < m.next ? 0.35 : 0, a = q.o.material as THREE.MeshBasicMaterial; a.opacity += (want * k.on * (m.d.look === 'silver' ? 0.75 + 0.35 * Math.sin(time * 2.2 - q.i * 0.5) : 1) - a.opacity) * live; q.o.visible = a.opacity > 0.02; } const p = m.path[Math.min(m.next, m.path.length - 1)]!; ground(wait, p.x, p.z, 0.45); wait.scale.setScalar(0.8 + 0.2 * Math.sin(time * 3)); (wait.material as THREE.SpriteMaterial).opacity = 0.4; };
  }

  if (m instanceof Knock) {
    const o = thing(m.d.on), ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.022, 6, 32).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.25, 0.6), transparent: true, opacity: 0, depthWrite: false })); ground(o, m.at.x, m.at.z); o.rotation.y = Math.atan2(-m.at.x, -m.at.z); root.add(ring);
    return (_, time) => { const h = m.hit; o.rotation.z = 0.05 * h * Math.sin(time * 50); o.scale.set(1 + 0.05 * h, 1 - 0.06 * h, 1 + 0.05 * h); ring.position.copy(o.position); ring.position.y += m.d.on === 'box' ? 1 : m.d.on === 'drum' ? 0.85 : 1.5; const c = m.coming; ring.visible = h > 0.02 || c > 0; ring.scale.setScalar(h > 0.02 ? 1 + (1 - h) * 1.6 : 2.4 - 1.4 * c); (ring.material as THREE.MeshBasicMaterial).opacity = h > 0.02 ? h : 0.25 + 0.5 * c; };
  }

  if (m instanceof Catch) {
    const look = m.d.look, all = m.things.map(() => thing(look));
    return (_, time, hero) => m.things.forEach((q, i) => { const o = all[i]!, y = t.heightAt(q.x, q.z), idle = look === 'kite' ? 0.9 + 0.2 * Math.sin(time * 1.9) : look === 'seed' ? 0.25 + 0.08 * Math.sin(time * 2 + i) : 0; if (q.got >= 0) { const k = Math.min(1, q.got / 0.6), e = smooth(0, 1, k); o.visible = k < 1; o.position.set(lerp(q.x, hero.x, e), lerp(y + q.y + 0.2, hero.y + 0.8, e) + Math.sin(k * Math.PI) * 0.5, lerp(q.z, hero.z, e)); o.scale.setScalar(1 - 0.7 * e); return; }
      const big = look === 'kite' ? 1.3 : look === 'cog' ? 1.25 : 1.15, hop = look === 'plum' || look === 'cog' ? Math.abs(Math.sin(q.spin * 2.4)) * q.y : q.y; o.position.set(q.x, y + hop + idle, q.z); o.scale.setScalar(big); const move = Math.atan2(q.vx, q.vz); if (look === 'plum') o.rotation.set(q.spin * 2, move, 0); else if (look === 'cog') o.rotation.set(0, move + Math.PI / 2, -q.spin * 2.6); else if (look === 'letter') o.rotation.set(0.5 * Math.sin(q.spin * 2) + 0.1 * Math.sin(time * 4 + i), q.spin, 0.4 * Math.sin(q.spin * 3)); else o.rotation.set(0.15 * Math.sin(time * 1.3 + i), look === 'kite' ? time * 0.4 : q.spin * 0.5, 0.15 * Math.sin(time * 1.7 + i)); });
  }

  if (m instanceof Still) {
    const all = m.spots.map((p) => { const o = assets.create(m.d.kind), fx = personalise(o); o.traverse((q) => { q.castShadow = true; }); root.add(o); ground(o, p.x, p.z); return { o, fx, h: halo(0xffe2a8, 1.2), shy: 0, away: 0 }; });
    return (dt, time, hero) => all.forEach((a, i) => { const p = m.spots[i]!, heard = m.heard[i]!, d = Math.hypot(p.x - hero.x, p.z - hero.z); a.shy += ((m.fear[i]! > 0 ? 1 : 0) - a.shy) * damp(9, dt); a.away = heard >= 1 ? Math.min(1, a.away + dt * 0.45) : 0; const sing = (1 - a.shy) * (0.4 + 0.6 * heard); ground(a.o, p.x, p.z, a.away * a.away * 2.4); a.o.rotation.set(0, lerpAngle(a.o.rotation.y, Math.atan2(hero.x - p.x, hero.z - p.z), d < 8 ? damp(2, dt) : 0), 0.09 * Math.sin(time * 2.6 + i) * sing); const s = 1 - 0.28 * a.shy; a.o.scale.set(1.05 - 0.05 * s, s * (1 + 0.05 * Math.sin(time * 5.2 + i) * sing), 1.05 - 0.05 * s); a.fx.fade(1 - a.away); a.o.visible = a.away < 1; a.h.visible = heard > 0 && a.away < 1; a.h.position.copy(a.o.position).y += 0.5; a.h.scale.setScalar(0.8 + 1.5 * heard); (a.h.material as THREE.SpriteMaterial).opacity = 0.4 * heard * (1 - a.away); });
  }
  if (m instanceof Clear) return null;
  return null;
}

/** The fifth child. Does whatever you do, a little late, and is not there when you go and look. */
export function fifthPlay(sim: Sim, root: THREE.Group, home: { x: number; z: number }): Play {
  const cat = bodyFor('kitC') as Villager; root.add(cat.root); const past: { yaw: number; up: number; v: number }[] = []; let k = 0, x = home.x, z = home.z, gone = 0; const fx = personalise(cat.root); let tries = 0;
  return (dt, time, hero) => {
    const p = sim.player, t = sim.terrain; past.push({ yaw: p.yaw, up: Math.max(0, hero.y - t.heightAt(hero.x, hero.z)), v: p.speedXZ }); if (past.length > 26) past.shift(); const q = past[0]!, d = Math.hypot(x - hero.x, z - hero.z); gone = Math.max(0, gone - dt);
    if (gone <= 0 && d < 6.5) { gone = 7; tries++; } if (gone > 0 && gone < 0.1) { const a = tries * 2.4; x = home.x + Math.sin(a) * 9; z = home.z + Math.cos(a) * 9; }
    k += ((gone <= 0 && d < 34 ? 1 : 0) - k) * damp(3, dt); fx.fade(k); cat.root.visible = k > 0.03; stand(sim, cat, x, z, q.up); cat.pace = q.v > 0.5 ? Math.min(q.v, 4) : 0; feel(cat, q.v < 0.5 && Math.sin(time * 0.3) > 0.6 ? 'tilt' : 'none'); cat.update(dt, time, hero, q.yaw + Math.PI, false, Math.max(6, d));
  };
}
/** Bowls and loaves go on the same stack that jars do. */
export const carried = (what?: readonly [string, string]) => model(`carry-${what?.[0] ?? 'jar'}`, (k) => {
  if (what?.[0] === 'bowl') { k.cyl(0.07, 0.17, 0.12, 0x4f8f93, 'metal', { p: [0, 0.06, 0], rough: 0.35, relief: 0.1 }); k.cyl(0.15, 0.15, 0.02, 0xe8a04a, 'linen', { p: [0, 0.115, 0] }); for (let i = 0; i < 4; i++) k.ball(0.03, [0x6fae62, 0xfbf2e0][i % 2]!, 'linen', { p: [Math.sin(i * 1.6) * 0.08, 0.125, Math.cos(i * 1.6) * 0.08], s: [1, 0.5, 1] }); }
  else { k.ball(0.15, 0xc98a4a, 'leather', { p: [0, 0.1, 0], s: [0.85, 0.72, 1.35] }); for (const z of [-0.08, 0, 0.08]) k.box(0.17, 0.02, 0.022, 0xf0d8a8, 'linen', { p: [0, 0.205 - Math.abs(z) * 0.2, z], r: [0, 0.35, 0], wonk: 0.003 }); }
});
