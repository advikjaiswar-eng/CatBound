import * as THREE from 'three';
import { clamp, Rng, smooth } from '../core/math';
import type { Sim } from '../core/sim';
import { softDisc } from '../assets/soft';
import { Kit } from '../world/kit';
import type { Acting } from './acting';
import { UPGRADES, type Branch } from './state';
import type { Story } from './story';
import { from, SEAT, type Making, type Smith, type Station } from './bench';

const OAK = 0xa87a52, DARK = 0x6a4636, IRON = 0x62667c, TAU = Math.PI * 2;
const cushion = (k: Kit) => { k.ball(0.33, 0xc04a5e, 'linen', { p: [SEAT[0], 0.05, SEAT[1]], s: [1, 0.24, 1] }); k.ball(0.04, 0xf0c85a, 'linen', { p: [SEAT[0], 0.13, SEAT[1]] }); };
/** What stays there all day, whether or not anybody is buying. The worker stands at minus Z and looks along plus Z. */
const BENCH: Record<Smith, (k: Kit) => void> = {
  marrow: (k) => {
    k.cyl(0.34, 0.3, 0.42, 0x8a6248, 'wood', { p: [0, 0.2, 0] }); k.add(new THREE.TorusGeometry(0.325, 0.022, 6, 24), IRON, 'metal', { p: [0, 0.32, 0], r: [Math.PI / 2, 0, 0] });
    k.box(0.4, 0.08, 0.26, IRON, 'metal', { p: [0, 0.45, 0] }); k.box(0.2, 0.12, 0.17, IRON, 'metal', { p: [0, 0.53, 0] }); k.box(0.52, 0.12, 0.22, 0x7c8098, 'metal', { p: [0.02, 0.64, 0], rough: 0.35, wonk: 0.008 }); k.add(new THREE.ConeGeometry(0.085, 0.3, 14), 0x7c8098, 'metal', { p: [-0.38, 0.65, 0], r: [0, 0, Math.PI / 2], rough: 0.35 });
    k.cyl(0.24, 0.34, 0.3, 0x3c3a48, 'metal', { p: [-1.02, 0.5, -0.45] }); for (let i = 0; i < 3; i++) { const a = i * TAU / 3; k.pole([-1.02 + Math.sin(a) * 0.3, 0, -0.45 + Math.cos(a) * 0.3], [-1.02 + Math.sin(a) * 0.2, 0.42, -0.45 + Math.cos(a) * 0.2], 0.028, 0x3c3a48, 'metal'); }
    for (let i = 0; i < 16; i++) { const a = i * 2.4, r = 0.28 * Math.sqrt(i / 16); k.ball(0.06, 0x2c2630, 'rock', { p: [-1.02 + Math.sin(a) * r, 0.655, -0.45 + Math.cos(a) * r] }); }
    k.cyl(0.19, 0.24, 0.36, OAK, 'wood', { p: [0.82, 0.18, -0.62], open: true }); k.add(new THREE.TorusGeometry(0.225, 0.016, 5, 22), IRON, 'metal', { p: [0.82, 0.27, -0.62], r: [Math.PI / 2, 0, 0] }); k.cyl(0.215, 0.215, 0.02, 0x3d6f94, 'metal', { p: [0.82, 0.29, -0.62], rough: 0.08, relief: 0.05 });
    k.pole([-0.62, 0.02, -0.2], [-0.5, 0.5, -0.1], 0.016, IRON, 'metal'); cushion(k);
  },
  moss: (k) => {
    k.cyl(0.42, 0.46, 0.06, OAK, 'wood', { p: [0, 0.42, 0] }); for (let i = 0; i < 3; i++) { const a = i * TAU / 3 + 0.5; k.pole([Math.sin(a) * 0.34, 0, Math.cos(a) * 0.34], [Math.sin(a) * 0.22, 0.4, Math.cos(a) * 0.22], 0.03, DARK, 'wood'); }
    k.cyl(0.1, 0.15, 0.13, 0xb9b0c4, 'rock', { p: [0, 0.52, 0], open: true }); k.cyl(0.13, 0.13, 0.012, 0x8fae97, 'linen', { p: [0, 0.55, 0] });
    for (const [x, z, h, c] of [[-0.28, 0.12, 0.17, 0x8fd0e8], [-0.24, -0.14, 0.12, 0xf2c85a], [0.28, 0.14, 0.2, 0xe08aa8], [0.3, -0.1, 0.13, 0x9fd88a]] as const) { k.cyl(0.055, 0.055, h, c, 'metal', { p: [x, 0.45 + h / 2, z], rough: 0.16, relief: 0.1 }); k.cyl(0.04, 0.045, 0.035, 0xc9a077, 'wood', { p: [x, 0.465 + h, z] }); }
    k.box(0.3, 0.05, 0.22, 0x8f5a6a, 'leather', { p: [0.06, 0.475, 0.29], r: [0, 0.3, 0] }); k.box(0.27, 0.04, 0.2, 0xf6ead2, 'linen', { p: [0.06, 0.5, 0.29], r: [0, 0.3, 0] }); cushion(k);
  },
  hob: (k) => {
    for (const x of [-0.34, 0.34]) { k.box(0.42, 0.46, 0.46, x < 0 ? OAK : 0xb78a60, 'wood', { p: [x, 0.23, 0] }); k.box(0.45, 0.05, 0.05, DARK, 'wood', { p: [x, 0.4, 0.235] }); } k.box(1.24, 0.06, 0.56, 0xc39a6c, 'wood', { p: [0, 0.5, 0] });
    k.cyl(0.07, 0.07, 0.36, 0x9a5f42, 'leather', { p: [-0.42, 0.6, 0.12], r: [0, 0, Math.PI / 2] }); k.cyl(0.055, 0.055, 0.32, 0x3f7f76, 'leather', { p: [-0.42, 0.585, -0.06], r: [0, 0.2, Math.PI / 2] }); for (const [x, c] of [[0.36, 0xe0503f], [0.48, 0xf0c85a]] as const) { k.cyl(0.04, 0.04, 0.09, c, 'linen', { p: [x, 0.575, 0.14] }); k.cyl(0.05, 0.05, 0.015, DARK, 'wood', { p: [x, 0.625, 0.14] }); }
    k.ball(0.055, 0xd8475c, 'linen', { p: [0.42, 0.56, -0.12], s: [1, 0.8, 1] }); cushion(k);
  },
};
/** The thing itself. */
const PIECE: Record<Branch, (k: Kit) => void> = {
  blade: (k) => { k.box(0.46, 0.028, 0.075, 0xe4ecf4, 'metal', { wonk: 0, rough: 0.25, relief: 0.1 }); k.add(new THREE.ConeGeometry(0.038, 0.12, 4), 0xe4ecf4, 'metal', { p: [-0.29, 0, 0], r: [0, 0, Math.PI / 2], s: [1, 1, 1], rough: 0.25 }); k.box(0.035, 0.05, 0.17, 0xf0b84a, 'metal', { p: [0.24, 0, 0], wonk: 0 }); k.cyl(0.02, 0.02, 0.14, 0x8a5238, 'leather', { p: [0.32, 0, 0], r: [0, 0, Math.PI / 2] }); },
  coat: (k) => { k.cyl(0.1, 0.11, 0.022, 0xe2b45a, 'metal', { rough: 0.25 }); k.ball(0.035, 0xfff0c0, 'metal', { p: [0, 0.015, 0], s: [1, 0.5, 1] }); for (let i = 0; i < 6; i++) k.ball(0.013, 0xfff0c0, 'metal', { p: [Math.sin(i * TAU / 6) * 0.08, 0.014, Math.cos(i * TAU / 6) * 0.08] }); },
  magic: (k) => { k.cyl(0.05, 0.05, 0.13, 0x7fc4f0, 'metal', { p: [0, 0.06, 0], rough: 0.1 }); k.cyl(0.035, 0.04, 0.035, 0xc9a077, 'wood', { p: [0, 0.14, 0] }); },
  dust: (k) => { k.ball(0.08, 0xa9d8c0, 'linen', { p: [0, 0.07, 0] }); k.cyl(0.05, 0.025, 0.05, 0xcfeadb, 'linen', { p: [0, 0.16, 0] }); k.add(new THREE.TorusGeometry(0.03, 0.01, 5, 14), 0xf0b84a, 'linen', { p: [0, 0.14, 0], r: [Math.PI / 2, 0, 0] }); },
  paws: (k) => { for (const s of [-1, 1]) { k.ball(0.065, 0xb8704a, 'leather', { p: [s * 0.075, 0.045, 0.05], s: [0.85, 0.7, 1.3] }); k.cyl(0.05, 0.058, 0.14, 0xb8704a, 'leather', { p: [s * 0.075, 0.1, -0.02] }); k.cyl(0.06, 0.06, 0.03, 0xf4e2c0, 'linen', { p: [s * 0.075, 0.175, -0.02] }); k.box(0.1, 0.02, 0.2, 0x4a3038, 'leather', { p: [s * 0.075, 0.008, 0.03], wonk: 0 }); } },
};
/** How high the work sits. */
const TOP: Record<Smith, number> = { marrow: 0.715, moss: 0.58, hob: 0.53 };
/** When the paw comes down, in seconds round the gesture. */
const BEAT: Record<Smith, [round: number, at: number]> = { marrow: [0.95, 0.66], moss: [1.15, 0.3], hob: [1.3, 0.55] };
export type Struck = 'blow' | 'grind' | 'pull' | 'dip' | 'done';

const solid = new Map<string, THREE.BufferGeometry>();
const shape = (id: string, make: (k: Kit) => void) => { let g = solid.get(id); if (!g) { const k = new Kit(new Rng(id.length * 41 + 5)); make(k); g = k.done().solid; solid.set(id, g); } return g; };

/** The three benches, and whatever is on them. */
export class ShopView {
  private readonly set = new Map<Station, THREE.Mesh>(); private readonly piece = new THREE.Group(); private readonly cold: THREE.Mesh; private readonly hot: THREE.Mesh; private readonly halo: THREE.Sprite; private readonly pestle: THREE.Mesh; private readonly coals = new Map<Station, THREE.Mesh>(); private of: Making | null = null; private round = 0; private stage = ''; private t = 0; private heat = 0;
  /** Somebody has just hit, ground or finished something. Whoever is listening makes the noise and the sparks. */ struck: (what: Struck, at: THREE.Vector3, yaw: number) => void = () => {};
  private readonly a = new THREE.Vector3(); private readonly b = new THREE.Vector3();
  constructor(private readonly scene: THREE.Scene, private readonly sim: Sim, private readonly story: Story, private readonly mat: THREE.Material) {
    this.cold = new THREE.Mesh(shape('p-blade', PIECE.blade), mat); this.cold.castShadow = true; this.hot = new THREE.Mesh(this.cold.geometry, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true })); this.hot.scale.setScalar(1.03);
    this.halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: softDisc(), color: 0xff8a30, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 })); this.pestle = new THREE.Mesh(shape('pestle', (k) => { k.pole([0, 0, 0], [0, 0.24, 0], 0.022, 0xd8cfe0, 'rock', 0.8); k.ball(0.032, 0xd8cfe0, 'rock'); }), mat); this.pestle.castShadow = true;
    this.piece.add(this.cold, this.hot, this.halo); this.piece.visible = this.pestle.visible = false; scene.add(this.piece, this.pestle);
  }
  update(dt: number, time: number, hero: THREE.Vector3, worker: { acting?: Acting | null; root: THREE.Object3D } | null) {
    const st = this.story, t = this.sim.terrain, live = new Set(st.benches);
    for (const q of live) if (!this.set.has(q)) { const m = new THREE.Mesh(shape(`b-${q.by}`, BENCH[q.by]), this.mat); m.castShadow = m.receiveShadow = true; m.position.set(q.x, t.heightAt(q.x, q.z) - 0.02, q.z); m.rotation.y = q.yaw; this.scene.add(m); this.set.set(q, m); if (q.by === 'marrow') { const c = new THREE.Mesh(new THREE.CircleGeometry(0.27, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff7a2c, transparent: true, opacity: 0.8 })); c.position.set(-1.02, 0.665, -0.45); m.add(c); this.coals.set(q, c); } }
    for (const [q, m] of this.set) { if (!live.has(q)) { this.scene.remove(m); this.set.delete(q); this.coals.delete(q); continue; } m.visible = Math.hypot(q.x - hero.x, q.z - hero.z) < 60; }
    for (const c of this.coals.values()) { const k = 0.75 + 0.18 * Math.sin(time * 3.1) + 0.1 * Math.sin(time * 7.7); (c.material as THREE.MeshBasicMaterial).color.setRGB(1.25 * k, 0.42 * k, 0.1 * k); }
    const m = st.making, cue = st.talk?.cue, e = m ? st.talk?.text ? 'offer' : cue?.also?.[m.by] ?? '' : ''; if (m !== this.of) { this.of = m; this.stage = ''; this.round = -1; this.heat = 1; if (m) { this.cold.geometry = this.hot.geometry = shape(`p-${UPGRADES[m.u].branch}`, PIECE[UPGRADES[m.u].branch]); } }
    this.piece.visible = this.pestle.visible = false; if (!m || !e) return; if (e !== this.stage) { this.stage = e; this.t = 0; if (e === 'offer') this.struck('done', this.a.copy(this.piece.position), m.at.yaw); } this.t += dt;
    const q = m.at, y = t.heightAt(q.x, q.z), sx = Math.sin(q.yaw), cz = Math.cos(q.yaw), put = (v: THREE.Vector3, left: number, up: number, ahead: number) => { const p = from(q.x, q.z, q.yaw, left, ahead); return v.set(p.x, y + up, p.z); }, top = put(this.a, 0, TOP[m.by], 0), metal = m.by === 'marrow'; this.piece.visible = m.by !== 'moss' || e === 'offer'; this.piece.position.copy(top); this.piece.rotation.set(0, q.yaw, 0);
    const there = !!worker && Math.hypot(worker.root.position.x - q.worker.x, worker.root.position.z - q.worker.z) < 0.2, act = worker?.acting;
    // Each blow is heard when it lands, not when it is asked for.
    if (there && act && (act.emote === 'forge' || act.emote === 'grind' || act.emote === 'stitch')) { const [len, at] = BEAT[m.by], n = Math.floor((act.t - at - 0.05) / len); if (n !== this.round) { if (n > this.round && n >= 0) { this.struck(metal ? 'blow' : m.by === 'moss' ? 'grind' : 'pull', top, q.yaw); this.heat = Math.max(0.55, this.heat - 0.03); } this.round = n; } const since = (act.t - at - 0.05) - this.round * len; if (metal) this.piece.position.y += 0.012 * Math.sin(Math.min(1, since * 9) * Math.PI); }
    if (m.by === 'moss' && e !== 'offer') { const a = there && e === 'grind' ? (act?.t ?? 0) * (TAU / 1.15) : 0.6, p = put(this.b, Math.sin(a) * 0.045, 0.53, Math.cos(a) * 0.045); this.pestle.visible = true; this.pestle.position.copy(p); this.pestle.rotation.set(-Math.cos(a) * 0.3, 0, Math.sin(a) * 0.3); }
    if (e === 'quench') { const k = smooth(0.1, 0.55, this.t), back = smooth(1.35, 1.9, this.t), g = k * (1 - back), w = put(this.b, 0.82, 0.24, -0.62); this.piece.position.lerp(w, g); this.piece.position.y += 0.28 * Math.sin(g * Math.PI); if (this.t > 0.55 && this.t - dt <= 0.55) this.struck('dip', w, q.yaw); if (this.t > 0.55) this.heat = Math.max(0, this.heat - dt * 2.6); }
    if (e === 'offer' && worker) { const w = worker.root, r = w.rotation.y, k = smooth(0, 0.45, this.t), high = m.by === 'moss' ? 0.42 : 0.66 * w.scale.y, out = m.by === 'moss' ? 0.38 : 0.5 * w.scale.z; this.b.set(w.position.x + Math.sin(r) * out, w.position.y + high, w.position.z + Math.cos(r) * out); this.piece.position.lerp(this.b, k); this.piece.rotation.y = r; this.heat = Math.max(0, this.heat - dt * 3); }
    void sx; void cz; const h = metal ? this.heat : 0, mat = this.hot.material as THREE.MeshBasicMaterial; this.hot.visible = h > 0.02; mat.opacity = clamp(h * 1.15, 0, 0.94); mat.color.setRGB(1.5 * (0.5 + 0.5 * h), 0.2 + 0.72 * h * h, 0.06 + 0.3 * h ** 4); const hm = this.halo.material; hm.opacity = 0.5 * h; this.halo.scale.setScalar(0.7); this.halo.visible = h > 0.02;
  }
}
