import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { craft, fur, furMesh, LAYER } from '../assets/craft';
import { personalise, shared } from '../assets/materials';
import { assets, node } from '../assets/registry';
import { softDisc } from '../assets/soft';
import { clamp, damp, lerp, lerpAngle, Rng, smooth, TAU } from '../core/math';
import type { NpcId, NpcSpot, SpotLook } from '../data/regions';
import type { Sim } from '../core/sim';
import { Tunic } from '../player/drape';
import { Limb } from '../player/limb';
import { Kit, kitModel } from '../world/kit';
import { gust, valueNoise as vn } from '../world/terrain';
import { ShopView } from './shop';
import type { Story } from './story';
import { Acting, readLine, type Emote } from './acting';
import type { Shade, Who } from './script';
import { MissionView } from './missionView';
import { flames } from './state';
import { FOLK_WEAR } from './folkWear';
import { Race } from './errands';
import { CartView, Notes, Watcher } from './errandView';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), C = (h: number) => new THREE.Color(h);

export interface Outfit { scale: number; wide?: number; coat: number; mark: number; pale: number; cloth: number; hem: number; knit: number; stoop?: number; hands: [number[], number[]]; /** How high it is carried. False when a gown covers it. */ tail?: number | false; /** Shoulder out, shoulder up, width and reach of the arms. Drawn in under a shawl. */ arm?: [number, number, number, number]; /** What goes over the tunic clears the legs by itself, so no cloth has to move for them. */ roomy?: true; wear: (k: Kit, on: 'head' | 'torso' | 'handR' | 'handL') => void }
/** How each villager stands and what they never put down. Nobody but Wick wears orange. */
export const OUTFITS: Partial<Record<NpcId | Shade | 'kitB' | 'kitC', Outfit>> = {
  tansy: { scale: 0.92, coat: 0xb9b2bd, mark: 0x8c8496, pale: 0xeee8e4, cloth: 0x7a5f93, hem: 0x57426f, knit: 0xd8cfe2, stoop: 0.16, hands: [[0.2, 0.42, 0.26], [-0.28, 0.5, 0.2]], tail: -0.1, arm: [0.1, 0.6, 0.06, 0.36], wear: (k, on) => {
    if (on === 'head') { for (const x of [-0.105, 0.105]) k.add(new THREE.TorusGeometry(0.082, 0.011, 6, 18), 0xb8995c, 'metal', { p: [x, 0, 0.285] }); k.box(0.06, 0.012, 0.012, 0xb8995c, 'metal', { p: [0, 0.01, 0.3], wonk: 0 }); }
    if (on === 'torso') for (let i = 0; i < 3; i++) k.add(new THREE.ConeGeometry(0.27 + i * 0.045, 0.2, 16, 2, true), [0xcdbfdc, 0xb6a3cc, 0xa08bbb][i]!, 'knit', { p: [0, 0.2 - i * 0.09, 0], s: [1.05, 1, 0.85] });
    // The duster she has used on the lantern for sixty years.
    if (on === 'handR') { k.tube([[0.05, -0.42, -0.06], [0, 0, 0.01], [-0.12, 0.3, 0.1]], 0.018, 0x9a7358, 'wood'); for (let i = 0; i < 9; i++) { const a = i * 0.9; k.ball(0.05, i % 2 ? 0xf3e3c6 : 0xe6b7c6, 'fur', { p: [-0.15 + Math.sin(a) * 0.045, 0.34 + (i % 3) * 0.05, 0.12 + Math.cos(a) * 0.045], s: [0.8, 1.4, 0.8] }); } } } },
  marrow: { scale: 1.36, wide: 1.16, coat: 0x5a5560, mark: 0x38343f, pale: 0xb9b0b2, cloth: 0x8d9aa8, hem: 0x5f6b7d, knit: 0x4c5568, hands: [[0.33, 0.42, 0.12], [-0.36, 0.52, 0.1]], tail: -0.3, wear: (k, on) => {
    if (on === 'torso') { const g = new THREE.CylinderGeometry(0.262, 0.32, 0.5, 18, 4, true, -1.15, 2.3); k.add(g, 0x7a4f3f, 'leather', { p: [0, -0.02, 0.01], s: [1, 1, 0.94] }); k.box(0.24, 0.13, 0.04, 0x5f3b31, 'leather', { p: [0, 0.02, 0.29] }); for (const x of [-0.11, 0.11]) k.tube([[x, 0.2, 0.235], [x * 1.3, 0.34, 0.05], [x * 0.8, 0.2, -0.22]], 0.022, 0x5f3b31, 'leather'); }
    if (on === 'handR') { k.tube([[0.03, 0.12, -0.04], [-0.02, -0.14, 0.02], [-0.06, -0.36, 0.06]], 0.026, 0x9a7358, 'wood'); k.box(0.3, 0.16, 0.16, 0x6a6c80, 'metal', { p: [-0.07, -0.4, 0.07], r: [0.1, 1.2, 0.12], rough: 0.38 }); }
    if (on === 'head') k.box(0.07, 0.02, 0.05, 0xd9b9b0, 'leather', { p: [0.13, 0.1, 0.225], r: [-0.5, 0.4, 0.7], wonk: 0 }); } },
  quince: { scale: 1.02, wide: 1.18, coat: 0xd9b98a, mark: 0xb28a5c, pale: 0xfaf0dd, cloth: 0xc65f7c, hem: 0x8f3b5a, knit: 0xf0dfc4, hands: [[0.22, 0.44, 0.24], [-0.2, 0.46, 0.25]], wear: (k, on) => {
    if (on === 'torso') { k.add(new THREE.CylinderGeometry(0.258, 0.31, 0.38, 18, 4, true, -1, 2), 0xf6ead2, 'linen', { p: [0, -0.06, 0.012], s: [1, 1, 0.95] }); k.ball(0.022, 0x8f2f52, 'linen', { p: [0.08, -0.1, 0.285], s: [1.4, 1, 0.2] }); }
    if (on === 'head') { const g = new THREE.SphereGeometry(0.315, 18, 10, 0, TAU, 0, 1.25); k.add(g, 0xc65f7c, 'linen', { p: [0, 0.03, -0.05], s: [1, 0.84, 0.92], r: [-0.42, 0, 0] }); k.ball(0.055, 0xa94a68, 'linen', { p: [0, -0.1, -0.29] }); }
    if (on === 'handL') { k.cyl(0.095, 0.095, 0.17, 0x8c3b5e, 'metal', { p: [-0.05, 0.05, 0.09], rough: 0.22, relief: 0.1 }); k.cyl(0.11, 0.095, 0.045, 0xf2e6cd, 'linen', { p: [-0.05, 0.155, 0.09] }); } } },
  bristle: { scale: 1.1, coat: 0x8b6a5c, mark: 0x54403f, pale: 0xe8d6c0, cloth: 0x2f5872, hem: 0x1f3c54, knit: 0xe6e0cf, hands: [[0.35, 0.44, 0.02], [-0.32, 0.5, 0.12]], tail: 0.4, wear: (k, on) => {
    if (on === 'head') { k.add(new THREE.CylinderGeometry(0.2, 0.235, 0.15, 18, 2), 0x1f3c54, 'linen', { p: [0, 0.22, -0.02] }); k.add(new THREE.CylinderGeometry(0.39, 0.34, 0.045, 20, 1), 0x274a63, 'linen', { p: [0, 0.155, -0.01], s: [1.08, 1, 0.8] }); k.add(new THREE.TorusGeometry(0.23, 0.016, 5, 20), 0xd9c27c, 'metal', { p: [0, 0.18, -0.02], r: [Math.PI / 2, 0, 0] }); }
    if (on === 'torso') { for (let i = 0; i < 3; i++) for (const x of [-0.06, 0.06]) k.ball(0.021, 0xd9c27c, 'metal', { p: [x, 0.14 - i * 0.1, 0.235], rough: 0.3 }); k.tube([[-0.27, -0.12, 0.05], [0, -0.17, 0.25], [0.27, -0.12, 0.05]], 0.03, 0x5f3b31, 'leather'); } } },
  pip: { scale: 0.6, wide: 0.94, coat: 0xefe2cf, mark: 0x4a4350, pale: 0xfffaf0, cloth: 0x7fae62, hem: 0x5a8a4c, knit: 0xf6d56a, hands: [[0.34, 0.56, 0.1], [-0.34, 0.46, 0.06]], tail: 0.8, wear: (k, on) => { if (on === 'handL') { k.tube([[0, -0.05, 0], [0.02, 0.5, 0.05]], 0.014, 0x9a7358, 'wood'); k.box(0.3, 0.2, 0.016, 0xf6ead2, 'linen', { p: [0.17, 0.42, 0.05] }); } } },
  dov: { scale: 1.14, wide: 0.98, coat: 0xf0ece4, mark: 0xb7adb0, pale: 0xffffff, cloth: 0x4d6b5e, hem: 0x33493f, knit: 0xd9d4c4, hands: [[0.14, 0.52, 0.27], [-0.3, 0.46, 0.08]], wear: (k, on) => {
    if (on === 'torso') { k.tube([[0.2, 0.22, 0.09], [0.06, 0.08, 0.24], [-0.14, -0.08, 0.24], [-0.27, -0.16, 0.05]], 0.034, 0xb0455c, 'linen'); k.cyl(0.05, 0.05, 0.02, 0xd9c27c, 'metal', { p: [0.1, 0.1, 0.262], r: [Math.PI / 2, 0, 0], rough: 0.3 }); }
    if (on === 'handL') { k.box(0.3, 0.035, 0.22, 0x5f3b31, 'leather', { p: [-0.04, 0.05, 0.07], r: [0.5, 0, 0] }); k.box(0.27, 0.03, 0.2, 0xf4e8c8, 'linen', { p: [-0.04, 0.075, 0.075], r: [0.5, 0, 0] }); } } },
  ros: { scale: 0.98, coat: 0x9a8f7a, mark: 0x645a4c, pale: 0xece2cf, cloth: 0x8a7aa0, hem: 0x5f5078, knit: 0x9fb8c4, hands: [[0.1, 0.5, 0.24], [-0.12, 0.54, 0.24]], stoop: 0.1, tail: -0.45, roomy: true, wear: (k, on) => { if (on === 'torso') { k.add(new THREE.ConeGeometry(0.4, 0.62, 18, 4, true), 0x8fa9b8, 'knit', { p: [0, 0.03, -0.02], s: [1.02, 1, 0.8] }); k.add(new THREE.TorusGeometry(0.17, 0.05, 6, 18), 0xb7cad4, 'knit', { p: [0, 0.25, -0.01], r: [Math.PI / 2 - 0.1, 0, 0] }); } } },
};

/** Dust has no colours of its own, only shapes: a scarf, a scroll, a crown. */
const DUST = { coat: 0xdfe8dc, mark: 0xaebfb4, pale: 0xffffff, cloth: 0xc6d8cb, hem: 0x9db3a6, knit: 0xeaf2e6 }, bare: Outfit['wear'] = () => {};
Object.assign(OUTFITS, FOLK_WEAR, {
  'g-cat': { ...DUST, scale: 1.02, hands: [[0.3, 0.44, 0.1], [-0.28, 0.5, 0.14]], wear: (k, on) => { if (on === 'head') k.add(new THREE.CylinderGeometry(0.22, 0.3, 0.12, 16), 0xaebfb4, 'linen', { p: [0, 0.2, -0.02] }); } },
  'g-cat2': { ...DUST, scale: 0.94, hands: [[0.26, 0.46, 0.18], [-0.26, 0.46, 0.18]], tail: 0.3, wear: bare },
  'g-kit': { ...DUST, scale: 0.6, wide: 0.94, hands: [[0.3, 0.5, 0.1], [-0.3, 0.5, 0.1]], tail: 0.7, wear: bare },
  tam: { ...DUST, scale: 0.68, wide: 0.96, hands: [[0.3, 0.46, 0.1], [-0.3, 0.46, 0.1]], tail: 0.6, wear: (k, on) => { if (on === 'torso') k.add(new THREE.CylinderGeometry(0.262, 0.32, 0.42, 16, 3, true, -1.1, 2.2), 0x9db3a6, 'leather', { p: [0, -0.04, 0.01] }); } },
  'g-herald': { ...DUST, scale: 1.12, wide: 0.96, hands: [[0.17, 0.7, 0.34], [-0.17, 0.62, 0.34]], wear: (k, on) => { if (on === 'handL') { k.box(0.36, 0.42, 0.02, 0xffffff, 'linen', { p: [-0.16, 0.02, 0.05], r: [-0.35, 0, 0] }); for (const y of [-0.2, 0.22]) k.cyl(0.03, 0.03, 0.42, 0xaebfb4, 'wood', { p: [-0.16, y, 0.05 - y * 0.35], r: [0, 0, Math.PI / 2] }); } } },
  'g-queen': { ...DUST, scale: 1.3, wide: 0.92, hands: [[0.12, 0.52, 0.26], [-0.12, 0.54, 0.26]], tail: false, roomy: true, wear: (k, on) => { if (on === 'head') for (let i = 0; i < 7; i++) { const a = -1.2 + i * 0.4; k.add(new THREE.ConeGeometry(0.035, 0.26 - Math.abs(i - 3) * 0.035, 6), 0xffffff, 'metal', { p: [Math.sin(a) * 0.2, 0.32, Math.cos(a) * 0.14 - 0.06] }); } if (on === 'torso') k.add(new THREE.ConeGeometry(0.52, 0.86, 20, 4, true), 0xc6d8cb, 'linen', { p: [0, -0.1, -0.04], s: [1, 1, 0.9] }); } },
  kitB: { ...DUST, coat: 0xc98a5a, mark: 0x7d4b34, pale: 0xf6e6cf, cloth: 0xd0567a, hem: 0x9a3a5a, knit: 0xf0dfc4, scale: 0.56, hands: [[0.3, 0.5, 0.1], [-0.3, 0.5, 0.1]], tail: 0.7, wear: bare },
  kitC: { ...DUST, coat: 0x8d93a8, mark: 0x565c74, pale: 0xeef0f6, cloth: 0x5f86b8, hem: 0x3f5f8c, knit: 0xf6d56a, scale: 0.6, hands: [[0.3, 0.5, 0.1], [-0.3, 0.5, 0.1]], tail: 0.6, wear: bare },
} satisfies Partial<Record<Shade | 'kitB' | 'kitC', Outfit>>);
const MOUTH = new THREE.SphereGeometry(1, 12, 8), MOUTH_MAT = new THREE.MeshBasicMaterial({ color: 0x3a1626 });

/** Recolour a sculpted part: fur by how light it was, cloth by how light it was. */
function dyed(g: THREE.BufferGeometry, o: Outfit, bare: boolean) {
  const out = g.clone(), col = g.getAttribute('color'), sf = g.getAttribute('_surf'), n = col.count, a = new Float32Array(n * 3), c = new THREE.Color(), dark = C(o.mark), coat = C(o.coat), pale = C(o.pale), hem = C(o.hem), cloth = C(o.cloth), knit = C(o.knit);
  for (let i = 0; i < n; i++) {
    const r = col.getX(i), gg = col.getY(i), b = col.getZ(i), l = 0.3 * r + 0.59 * gg + 0.11 * b, layer = Math.round(sf.getX(i) * 16);
    if (layer === LAYER.fur && Math.max(r, gg, b) > 0.012) { if (l < 0.15) c.copy(dark).lerp(coat, smooth(0.03, 0.13, l)); else c.copy(coat).lerp(pale, smooth(0.15, 0.5, l)); if (r > gg * 1.45 && r > b * 1.15) c.setRGB(r, gg, b); }
    else if (layer === LAYER.linen) c.copy(hem).lerp(cloth, smooth(0.04, 0.26, l)).multiplyScalar(0.9 + 0.25 * smooth(0.2, 0.5, l));
    else if (layer === LAYER.knit) c.copy(knit).multiplyScalar(0.7 + 0.5 * smooth(0.05, 0.4, l));
    else c.setRGB(r, gg, b);
    c.toArray(a, i * 3);
  }
  // The shoulder plate and buckles are the hero's own.
  if (bare && g.index) { const ix = g.index, keep: number[] = []; for (let i = 0; i < ix.count; i += 3) { const v = [ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)]; if (v.every((q) => Math.round(sf.getX(q) * 16) !== LAYER.metal)) keep.push(...v); } out.setIndex(keep); }
  out.setAttribute('color', new THREE.BufferAttribute(a, 3)); return out;
}

const breath = (t: number, period: number) => { const k = (t % period) / period; return k < 0.28 ? smooth(0, 0.28, k) : 1 - smooth(0.3, 0.8, k); };

export interface Body {
  readonly root: THREE.Object3D; readonly height: number; readonly acting: Acting | null;
  /** Metres per second, for the legs. */ pace: number;
  /** `to` is whoever they are paying attention to. */
  update(dt: number, time: number, to: THREE.Vector3, yaw: number, speaking: boolean, near: number): void; nod(): void;
  fade?(k: number): void;
}

/** A villager: the hero's own skeleton in another coat, standing the way that person stands. */
export class Villager implements Body {
  /** What they always have in their hands. It is put down to work. */ readonly carried: THREE.Mesh[] = [];
  readonly root = new THREE.Group(); readonly height: number; readonly acting: Acting; pace = 0; private stride = 0; private legs = 0; private readonly mouth = new THREE.Mesh(MOUTH, MOUTH_MAT); private dust: ReturnType<typeof personalise> | null = null;
  private readonly n: Record<'body' | 'torso' | 'head' | 'eyes' | 'earL' | 'earR' | 'handL' | 'handR' | 'footL' | 'footR', THREE.Object3D>;
  private readonly limbs: { limb: Limb; from: THREE.Vector3; to: THREE.Object3D; leg: boolean }[] = []; private readonly tunic: Tunic | null; private readonly tail: Limb; private readonly hair: THREE.Object3D[] = [];
  private readonly rng: Rng; private yaw = 0; private look = V(); private wantLook = V(); private lookT = 0; private hip = 0; private wantHip = 0.03; private nodV = 0; private nodX = 0; private blink = 2; private flick = 0; private flickT = 2; private ear = 1; private lift = 0; private readonly period: number;
  private readonly a = V(); private readonly b = V(); private readonly tip = V(0.2, 0.1, -0.5); private started = false;

  constructor(id: string, private readonly o: Outfit, shade = false) {
    this.acting = new Acting(id.charCodeAt(id.length - 1) % 9);
    this.rng = new Rng(id.charCodeAt(0) * 31 + id.length); this.period = 3.1 + this.rng.next() * 1.6; this.height = 1.25 * o.scale;
    const m = assets.create('hero'), skin = craft(), hairMat = fur(0.028, 0.5), meshes: THREE.Mesh[] = [];
    m.traverse((q) => { if ((q as THREE.Mesh).isMesh && q.name !== 'fur') meshes.push(q as THREE.Mesh); });
    for (const q of meshes) { q.clear(); q.geometry = dyed(q.geometry, o, q.parent?.name === 'torso' || q.name === 'torso'); q.material = skin; q.castShadow = q.receiveShadow = true; const h = furMesh(q, hairMat); this.hair.push(h); q.add(h); }
    this.n = Object.fromEntries(['body', 'torso', 'head', 'eyes', 'earL', 'earR', 'handL', 'handR', 'footL', 'footR'].map((k) => [k, node(m, k)])) as typeof this.n;
    // Node meshes were cleared of fur only; children such as ears live under groups, not meshes.
    const over: THREE.Mesh[] = []; for (const on of ['head', 'torso', 'handR', 'handL'] as const) { const k = new Kit(new Rng(7)); o.wear(k, on); if (k.empty) continue; const q = new THREE.Mesh(k.done().solid, craft({ doubleSide: true, key: 'worn', rest: on === 'torso' && !o.roomy })); if (on === 'torso') over.push(q); if (on === 'handL' || on === 'handR') this.carried.push(q); q.castShadow = q.receiveShadow = true; this.n[on].add(q); }
    // Shadows from the near side: a low tail's far side is too close to the ground for the sun's bias, and streaks.
    const rest = craft({ rest: true }), c = new THREE.Color(), bars = (t: number, k: number) => c.set(o.coat).lerp(tmp.set(o.mark), smooth(0.15, 0.7, Math.sin(t * k)) * 0.6);
    rest.shadowSide = THREE.FrontSide;
    const [ax, ay, ar, reach] = o.arm ?? [0.17, 0.66, 0.074, 0.42], sleeve = { r0: ar, r1: 0.05, bend: reach, pole: V(0, -0.35, -0.9), layer: (t: number) => (t < 0.62 ? LAYER.linen : LAYER.fur), colors: (t: number) => (t < 0.62 ? c.set(o.cloth).lerp(tmp.set(o.hem), smooth(0.4, 0.62, t) * 0.8) : bars(t, 40)) }, leg = { r0: 0.09, tuck: 0.5, r1: 0.058, bend: 0.36, pole: V(0, 0.15, 0.95), layer: () => LAYER.fur, colors: (t: number) => bars(t, 22) };
    for (const [from, to, look] of [[V(ax, ay, 0), this.n.handL, sleeve], [V(-ax, ay, 0), this.n.handR, sleeve], [V(0.08, 0.36, 0), this.n.footL, leg], [V(-0.08, 0.36, 0), this.n.footR, leg]] as const) { const limb = new Limb(look, rest); m.add(limb.mesh); this.limbs.push({ limb, from, to, leg: look === leg }); }
    this.tunic = o.roomy ? null : new Tunic(this.n.body, this.n.torso as THREE.Mesh, this.limbs.flatMap((l) => (l.leg ? l.limb : [])), over);
    this.tail = new Limb({ r0: 0.05, r1: 0.044, bend: 0.62, pole: V(0.25, -0.9, -0.2), layer: () => LAYER.fur, colors: (t) => (t > 0.85 ? c.set(o.mark) : bars(t, 34)) }, rest); m.add(this.tail.mesh); this.tail.mesh.visible = o.tail !== false;
    this.mouth.position.set(0, -0.118, 0.292); this.mouth.scale.set(0.001, 0.001, 0.001); this.n.head.add(this.mouth);
    this.root.add(m); if (shade) { this.dust = personalise(this.root); this.dust.tint(0.82, 0.98, 0.86, 0.45); this.mouth.visible = false; }
    this.root.scale.set(o.scale * (o.wide ?? 1), o.scale, o.scale * (o.wide ?? 1));
  }
  /** Keeps its eyes on the ground, and off the sky. */ low = false;
  nod() { this.nodV = 2.6 + this.rng.next(); this.lift = this.acting.idle ? 1 : 0; }
  fade(k: number) { this.dust?.fade(k); }

  update(dt: number, time: number, hero: THREE.Vector3, yaw: number, speaking: boolean, near: number) {
    const n = this.n, o = this.o, r = this.rng; for (const h of this.hair) h.visible = near < 13; if (!this.started) { this.yaw = yaw; this.started = true; }
    const p = this.root.position, face = Math.atan2(hero.x - p.x, hero.z - p.z), aware = near < 5.5, turn = lerpAngle(0, face - yaw, 1);
    // They turn their head first. Only a conversation is worth moving their feet for.
    const want = this.pace < 0.2 && (speaking || near < 2.6) ? yaw + clamp(turn, -2.4, 2.4) : yaw; this.yaw = lerpAngle(this.yaw, want, damp(this.pace > 0.2 ? 9 : speaking ? 6 : 3.4, dt)); this.root.rotation.y = this.yaw;
    this.lookT -= dt; if (this.lookT < 0) { this.lookT = 2.2 + r.next() * 5; this.wantLook.set(-0.05 + r.next() * 0.2, (r.next() - 0.5) * 1.2, (r.next() - 0.5) * 0.14); this.wantHip = (r.next() < 0.5 ? -1 : 1) * (0.022 + r.next() * 0.025); }
    if (aware) { this.wantLook.y = clamp(lerpAngle(0, face - this.yaw, 1), -1.1, 1.1); this.wantLook.x = clamp((o.scale - 0.95) * 0.5 * smooth(5, 1.4, near), -0.35, 0.3); }
    if (this.low) this.wantLook.x = Math.max(this.wantLook.x, aware ? 0.12 : 0.34); this.look.lerp(this.wantLook, damp(4.5, dt)); this.hip += (this.wantHip - this.hip) * damp(3, dt);
    this.nodV += (-70 * this.nodX - 9 * this.nodV) * Math.min(dt, 0.033); this.nodX += this.nodV * Math.min(dt, 0.033); this.lift = Math.max(0, this.lift - dt * 0.8);
    const stoop = o.stoop ?? 0, air = breath(time + this.period, this.period), wave = Math.sin(this.lift * Math.PI) ** 0.7;
    n.body.position.set(this.hip, -Math.abs(this.hip) * 0.4, 0); n.body.rotation.set(stoop + this.nodX * 0.12, this.hip * 2, -this.hip * 1.2); n.torso.scale.set(1 + 0.01 * air, 1 + 0.005 * air, 1 + 0.024 * air);
    n.head.rotation.set(this.look.x - stoop * 0.8 + this.nodX * 0.55, this.look.y * 0.8, this.look.z);
    this.flickT -= dt; if (this.flickT < 0) { this.flickT = 1.5 + r.next() * 6; this.flick = 1; this.ear = r.next() < 0.5 ? 1 : -1; } this.flick = Math.max(0, this.flick - dt * 5.5); const tw = Math.sin(this.flick * TAU) * this.flick * 0.45;
    n.earL.rotation.set(-0.1, 0, -0.12 - (this.ear > 0 ? tw : 0)); n.earR.rotation.set(-0.1, 0, 0.12 + (this.ear < 0 ? tw : 0)); this.blink -= dt; if (this.blink < 0) this.blink = 1.8 + r.next() * 3; n.eyes.scale.y = this.blink < 0.1 ? 0.12 : 1;
    const [L, R] = o.hands; n.handL.position.set(L[0]!, L[1]! + 0.12 * wave, L[2]! + 0.09 * wave); n.handR.position.set(R[0]!, R[1]! + 0.004 * air, R[2]!);
    this.legs += ((this.pace > 0.2 ? 1 : 0) - this.legs) * damp(10, dt); this.stride += dt * (4 + this.pace * 2.3) * (this.pace > 0.2 ? 1 : 0); const step = Math.sin(this.stride), go = Math.min(0.3, 0.12 + this.pace * 0.035) * this.legs, up = 0.13 * this.legs;
    n.footL.position.set(0.14, up * Math.max(0, Math.cos(this.stride)), 0.03 * (1 - this.legs) + step * go); n.footR.position.set(-0.14, up * Math.max(0, -Math.cos(this.stride)), -0.03 * (1 - this.legs) - step * go);
    n.handL.position.z -= step * go * 0.8; n.body.position.y += 0.05 * this.legs * Math.abs(step); n.body.rotation.x += 0.08 * this.legs;
    // Whatever the scene has asked for goes on top of how they stand anyway.
    const act = this.acting, q = act.pose; act.update(dt);
    n.body.position.x += q.x; n.body.position.y += q.y - q.crouch * 0.9; n.body.position.z += q.z; n.body.rotation.x += q.pitch; n.body.rotation.y += q.twist; n.body.rotation.z += q.roll;
    n.head.rotation.x += q.hx - q.pitch * 0.35; n.head.rotation.y += q.hy; n.head.rotation.z += q.hz; n.earL.rotation.x += q.ear * 0.7; n.earR.rotation.x += q.ear * 0.7; n.earL.rotation.z -= Math.max(0, -q.ear) * 0.7; n.earR.rotation.z += Math.max(0, -q.ear) * 0.7; n.eyes.scale.y *= q.eye;
    n.handL.position.lerp(this.a.set(q.L[0], q.L[1] - q.crouch * 0.7 + q.y, q.L[2]), clamp(q.wL, 0, 1)); n.handR.position.lerp(this.a.set(q.R[0], q.R[1] - q.crouch * 0.7 + q.y, q.R[2]), clamp(q.wR, 0, 1));
    n.handR.rotation.x = q.tool;
    for (const f of [n.footL, n.footR]) { f.position.y += q.y + 0.04 * q.sit; f.position.z += 0.28 * q.sit; f.position.x *= 1 + 0.2 * q.sit; }
    const say = clamp(q.mouth, 0, 1); this.mouth.scale.set(0.034 + 0.012 * say, 0.004 + 0.036 * say, 0.02); this.mouth.position.y = -0.118 - 0.02 * say; this.mouth.visible = !this.dust && say > 0.08;
    n.body.updateMatrix();
    for (const l of this.limbs) { const from = this.a.copy(l.from); if (l.leg) from.applyMatrix4(n.body.matrix).lerp(this.b.copy(l.from), 0.25); else from.applyMatrix4(n.body.matrix); const to = this.b.copy(l.to.position); to.y += l.leg ? 0.12 : 0.05; if (l.leg) to.z -= 0.025; l.limb.update(from, to); }
    if (near < 13) this.tunic?.update(1 - smooth(0.5, 1, q.sit));
    const sway = vn(time * 0.4, this.period * 7) - 0.5; this.tip.lerp(this.b.set(0.3 * Math.sign(this.hip || 1) + sway * 0.4, 0.2 + (o.tail || 0) * 0.3 + sway * 0.12, -0.46), damp(2.5, dt)); this.b.copy(this.tip); this.b.y += q.tail * 0.3 + q.y; this.tail.update(this.a.set(0, 0.36, -0.12).applyMatrix4(n.body.matrix), this.b);
  }
}
const tmp = new THREE.Color();

/** Moths are soft, pale and light. Everything they own is small enough to carry. */
export class Moth implements Body {
  readonly root = new THREE.Group(); readonly height: number; readonly body = new THREE.Group(); private readonly head = new THREE.Group(); private readonly wings: THREE.Object3D[] = []; private readonly feel: THREE.Object3D[] = []; private readonly hair: THREE.Object3D[] = []; private readonly eyes = new THREE.Group();
  private nodX = 0; private nodV = 0; readonly acting = new Acting(4); pace = 0; private wrap = 0; private readonly mouth = new THREE.Mesh(MOUTH, MOUTH_MAT); private readonly shade: boolean; private blink = 1.4; private yaw = 0; private started = false; private beat = 0; private perk = 0;
  /** 0 folded and standing, 1 in the air. */
  flying = 1; effort = 0; tired = 0; readonly fx: ReturnType<typeof personalise>;
  constructor(kind: 'flicker' | 'moss' | 'button' | 'orrin' | 'dapple' | 'g-moth' | 'g-mothkit') {
    this.shade = kind.startsWith('g-'); const old = kind === 'moss' || kind === 'g-moth', king = kind === 'orrin', pal = king ? { coat: 0x7f8c96, pale: 0xc3cfc8, wing: 0x7d9896, edge: 0x455860, eye: 0x1a1e2a } : kind === 'dapple' ? { coat: 0xd6bccb, pale: 0xfdf3f6, wing: 0xe0b8cc, edge: 0x94687f, eye: 0x2c2740 } : kind === 'button' ? { coat: 0xe6e2c4, pale: 0xfffdf0, wing: 0xd6e2b8, edge: 0x98a878, eye: 0x2c2740 } : old ? { coat: 0x9fae9a, pale: 0xdfe6d6, wing: 0x8fae97, edge: 0x5f7f74, eye: 0x31404a } : { coat: 0xc9ded0, pale: 0xf6fbf2, wing: 0xb4ddc4, edge: 0x6fa896, eye: 0x2c2740 };
    const skin = craft(), hair = fur(old ? 0.05 : 0.042, 0.35), wingMat = craft({ doubleSide: true, key: 'wing' });
    const soft = (into: THREE.Object3D, parts: [V3, V3, number][]) => { const g = mergeGeometries(parts.map(([p, s, c]) => { const q = new THREE.SphereGeometry(1, 18, 14); q.deleteAttribute('uv'); q.applyMatrix4(new THREE.Matrix4().compose(V(...p), new THREE.Quaternion(), V(...s))); const n = q.getAttribute('position').count, col = new Float32Array(n * 3), sf = new Float32Array(n * 4), cc = C(c); for (let i = 0; i < n; i++) { const k = 0.8 + 0.2 * smooth(-0.8, 0.6, q.getAttribute('normal').getY(i)); col.set([cc.r * k, cc.g * k, cc.b * k], i * 3); sf.set([LAYER.fur / 16, 0.95, 0, 0.9], i * 4); } q.setAttribute('color', new THREE.BufferAttribute(col, 3)); q.setAttribute('_surf', new THREE.BufferAttribute(sf, 4)); return q; }))!; const m = new THREE.Mesh(g, skin), h = furMesh(m, hair); m.castShadow = true; this.hair.push(h); m.add(h); into.add(m); };
    soft(this.body, [[[0, 0.2, 0], [0.135, 0.17, 0.13], pal.coat], [[0, 0.32, 0.02], [0.155, 0.1, 0.14], pal.pale], [[0, 0.07, -0.08], [0.09, 0.09, 0.13], pal.coat], [[0.06, 0.02, 0.05], [0.036, 0.05, 0.05], pal.edge], [[-0.06, 0.02, 0.05], [0.036, 0.05, 0.05], pal.edge], [[0.13, 0.22, 0.1], [0.032, 0.032, 0.075], pal.edge], [[-0.13, 0.22, 0.1], [0.032, 0.032, 0.075], pal.edge]]);
    soft(this.head, [[[0, 0, 0], [0.165, 0.145, 0.14], pal.coat], [[0, -0.04, 0.07], [0.085, 0.07, 0.075], pal.pale]]); this.head.position.set(0, 0.46, 0.03);
    const k = new Kit(new Rng(3)); for (const s of [-1, 1]) { k.ball(0.058, pal.eye, 'metal', { p: [s * 0.088, 0.012, 0.108], s: [0.92, 1.12, 0.6], rough: 0.12, relief: 0.02 }); k.ball(0.017, 0xffffff, 'metal', { p: [s * 0.088 + 0.018, 0.038, 0.14], rough: 0.5, relief: 0 }); } const eye = k.done().solid, cc = eye.getAttribute('_surf'); for (let i = 0; i < cc.count; i++) cc.setZ(i, 0); this.eyes.add(new THREE.Mesh(eye, skin)); this.head.add(this.eyes);
    for (const s of [-1, 1]) { const a = new Kit(new Rng(5)), g = new THREE.Group(); a.tube([[0, 0, 0], [s * 0.05, 0.13, 0.02], [s * 0.16, 0.2, 0.06]], 0.011, pal.edge, 'fur', { sides: 5 }); for (let i = 1; i < 7; i++) for (const d of [-1, 1]) { const t = i / 7; a.tube([[s * 0.16 * t ** 1.4, 0.2 * t ** 0.7, 0.06 * t], [s * (0.16 * t ** 1.4 + 0.02), 0.2 * t ** 0.7 + 0.01, 0.06 * t + d * 0.05]], 0.006, pal.coat, 'fur', { sides: 3, seg: 2 }); } g.add(new THREE.Mesh(a.done().solid, skin)); g.position.set(s * 0.06, 0.11, 0.02); this.head.add(g); this.feel.push(g); }
    // Two pairs of wings with a scalloped edge and one eye-spot each.
    for (const s of [-1, 1]) { const w = new THREE.Group(), gs = [[0.44, 0.36, 0.14], [0.29, 0.25, -0.12]].map(([W, H, y], j) => { const g = new THREE.CircleGeometry(1, 28), p = g.getAttribute('position'), n = p.count, col = new Float32Array(n * 3), sf = new Float32Array(n * 4), c1 = C(pal.wing), c2 = C(pal.edge), c3 = C(pal.pale), c = new THREE.Color(); for (let i = 0; i < n; i++) { const x = p.getX(i), yy = p.getY(i), rr = Math.hypot(x, yy), sc = 1 + 0.05 * Math.cos(Math.atan2(yy, x) * 9); p.setXYZ(i, s * (0.02 + (x * 0.5 + 0.5) * W! * sc * (1 + yy * 0.25)), y! + yy * H! * 0.5 * (0.45 + 0.55 * (x * 0.5 + 0.5)) * sc + x * 0.05 * (j ? -1 : 1), -0.02 * j - 0.05 * rr * rr); c.copy(i ? c2 : c1).lerp(c1, i ? 0.25 : 0).lerp(c3, i % 4 === 0 ? 0.35 : 0).toArray(col, i * 3); sf.set([LAYER.fur / 16, 0.9, 0, 0.3], i * 4); } g.deleteAttribute('uv'); g.computeVertexNormals(); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('_surf', new THREE.BufferAttribute(sf, 4)); const spot = new THREE.CircleGeometry(j ? 0.035 : 0.052, 14); spot.deleteAttribute('uv'); spot.translate(s * W! * 0.62, y! + 0.01, 0.004 - 0.02 * j - 0.02); const sn = spot.getAttribute('position').count, scol = new Float32Array(sn * 3), ssf = new Float32Array(sn * 4); for (let i = 0; i < sn; i++) { C(i ? pal.eye : pal.pale).toArray(scol, i * 3); ssf.set([LAYER.linen / 16, 0.9, 0, 0.3], i * 4); } spot.setAttribute('color', new THREE.BufferAttribute(scol, 3)); spot.setAttribute('_surf', new THREE.BufferAttribute(ssf, 4)); return mergeGeometries([g, spot])!; }); w.add(new THREE.Mesh(mergeGeometries(gs)!, wingMat)); w.position.set(s * 0.05, 0.27, -0.1); this.wings.push(w); this.body.add(w); }
    const t = new Kit(new Rng(9)); if (old) { t.add(new THREE.SphereGeometry(0.2, 16, 8, 0, TAU, 0, 1.4), 0x7f9a5e, 'fur', { p: [0, 0.03, -0.02], s: [1, 0.85, 1] }); for (let i = 0; i < 6; i++) t.ball(0.03, [0xa9c27a, 0xe8e0b8][i % 2]!, 'fur', { p: [Math.sin(i * 1.1) * 0.13, 0.17, Math.cos(i * 1.1) * 0.12] }); this.head.add(new THREE.Mesh(t.done().solid, skin)); const b = new Kit(new Rng(4)); b.box(0.24, 0.2, 0.13, 0x7a6a58, 'leather', { p: [0, 0.2, -0.17] }); b.cyl(0.04, 0.04, 0.26, 0xb9dcc6, 'linen', { p: [0, 0.32, -0.17], r: [0, 0, Math.PI / 2] }); this.body.add(new THREE.Mesh(b.done().solid, skin)); }
    else if (king) { for (let i = 0; i < 14; i++) { const a = i / 14 * TAU; t.ball(0.075, i % 2 ? pal.pale : pal.coat, 'fur', { p: [Math.sin(a) * 0.13, 0.35 + (i % 3) * 0.02, Math.cos(a) * 0.11], s: [1, 1.5, 1] }); } this.body.add(new THREE.Mesh(t.done().solid, skin)); }
    else if (kind === 'button') { t.add(new THREE.ConeGeometry(0.13, 0.13, 4, 1), 0xf6ead2, 'linen', { p: [0, 0.18, 0], r: [0, 0.785, 0], s: [1.3, 1, 0.7] }); this.head.add(new THREE.Mesh(t.done().solid, skin)); }
    else if (kind === 'dapple') { t.box(0.2, 0.15, 0.1, 0xf6ead2, 'linen', { p: [0.12, 0.13, 0.08], r: [0, 0.5, 0.1] }); t.box(0.07, 0.022, 0.012, 0xb8475c, 'linen', { p: [0.15, 0.14, 0.135], r: [0, 0.5, 0.1], wonk: 0 }); t.box(0.022, 0.07, 0.012, 0xb8475c, 'linen', { p: [0.15, 0.14, 0.137], r: [0, 0.5, 0.1], wonk: 0 }); t.tube([[0.13, 0.2, 0.08], [0.02, 0.36, 0.13], [-0.13, 0.33, 0], [0, 0.26, -0.14], [0.13, 0.15, 0]], 0.014, 0xf6ead2, 'linen', { sides: 4 }); this.body.add(new THREE.Mesh(t.done().solid, skin)); }
    else if (kind === 'flicker') { t.box(0.1, 0.09, 0.045, 0x8a5f4c, 'leather', { p: [0.13, 0.11, 0.05], r: [0, 0.5, 0.1], wonk: 0.005 }); t.tube([[0.13, 0.16, 0.06], [0.02, 0.36, 0.13], [-0.13, 0.33, 0], [0, 0.26, -0.14], [0.13, 0.15, 0]], 0.009, 0x6f4a3c, 'leather', { sides: 4 }); this.body.add(new THREE.Mesh(t.done().solid, skin)); }
    this.body.add(this.head); this.root.add(this.body); const size = king ? 4.4 : old ? 1.75 : kind === 'flicker' ? 0.82 : kind === 'button' ? 1 : kind === 'dapple' ? 1.5 : 0.9; this.mouth.position.set(0, -0.075, 0.142); this.mouth.scale.setScalar(0.001); this.head.add(this.mouth); this.root.scale.setScalar(size); this.height = size * 0.62; this.fx = personalise(this.root); if (this.shade) this.fx.tint(0.82, 0.98, 0.86, 0.45); this.root.traverse((q) => { if (q.name === 'fur') this.hair.includes(q) || this.hair.push(q); });
  }
  nod() { this.nodV = 3; this.perk = 1; }
  fade(k: number) { this.fx.fade(k); }
  update(dt: number, time: number, hero: THREE.Vector3, yaw: number, speaking: boolean, near: number) {
    for (const h of this.hair) h.visible = near < 11; if (!this.started) { this.yaw = yaw; this.started = true; }
    const p = this.root.position, face = Math.atan2(hero.x - p.x, hero.z - p.z), aware = near < 5; this.yaw = lerpAngle(this.yaw, speaking || aware && this.flying < 0.5 ? face : yaw, damp(this.flying > 0.5 ? 7 : 3.5, dt)); this.root.rotation.y = this.yaw;
    const h = Math.min(dt, 0.033); this.nodV += (-80 * this.nodX - 9 * this.nodV) * h; this.nodX += this.nodV * h; this.perk = Math.max(0, this.perk - dt * 1.4);
    // Three quick strokes and a glide, not a machine: the pace follows how hard she is working.
    const work = this.flying * (0.55 + 0.45 * smooth(0.3, 0.6, vn(time * 1.3, 5)) + this.effort); this.beat += dt * lerp(1.1, 34, clamp(work, 0, 1.4) / 1.4) * (1 - 0.3 * this.tired); const s = Math.sin(this.beat);
    const fold = 1 - this.flying; this.wings.forEach((w, i) => { const d = i ? 1 : -1; w.rotation.set(0.15 * fold, d * (lerp(0.75 * s - 0.15, 1.15 + 0.05 * Math.sin(this.beat * 0.6), fold)), d * (-0.2 * fold + 0.12 * this.tired)); });
    const act = this.acting, q = act.pose; act.update(dt); this.wrap += ((act.emote === 'cover' || act.emote === 'hide' || act.emote === 'shiver' || act.emote === 'curl' ? 1 : 0) - this.wrap) * damp(8, dt);
    if (this.wrap > 0.01) this.wings.forEach((w, i) => { const d = i ? 1 : -1; w.rotation.y = lerp(w.rotation.y, -d * 1.05, this.wrap); });
    this.body.rotation.x = 0.16 * this.flying + 0.35 * this.effort + 0.25 * this.tired + this.nodX * 0.15; this.body.position.y = this.flying * 0.02 * s;
    this.body.rotation.x += q.pitch * 0.8; this.body.rotation.y = q.twist; this.body.rotation.z = q.roll; this.body.position.y += q.y * 0.9 - q.crouch * 0.25; this.body.position.z = q.z * 0.6; this.body.position.x = q.x;
    this.head.rotation.set(-0.12 * this.flying + this.nodX * 0.6 + 0.2 * this.tired, clamp(lerpAngle(0, face - this.yaw, 1), -0.9, 0.9) * (aware ? 1 : 0) + (aware ? 0 : (vn(time * 0.3, 3) - 0.5) * 1.1), (vn(time * 0.5, 9) - 0.5) * 0.24);
    this.head.rotation.x += q.hx * 0.8; this.head.rotation.y += q.hy * 0.8; this.head.rotation.z += q.hz; const say = clamp(q.mouth, 0, 1); this.mouth.scale.set(0.02 + 0.006 * say, 0.003 + 0.022 * say, 0.012); this.mouth.visible = !this.shade && say > 0.08;
    this.feel.forEach((f, i) => f.rotation.set(-0.35 * q.ear - 0.15 + 0.5 * this.effort + (vn(time * 2.1, i * 7 + 1) - 0.5) * 0.35, 0, (i ? -1 : 1) * (0.1 + 0.55 * this.tired - 0.3 * this.perk)));
    this.blink -= dt; if (this.blink < 0) this.blink = 1.6 + Math.random() * 3; this.eyes.scale.y = (this.blink < 0.09 ? 0.1 : 1 - 0.35 * this.tired) * q.eye;
  }
}
type V3 = [number, number, number];

/** Sable, when she is not fighting anybody. */
class Knight implements Body {
  readonly root = new THREE.Group(); readonly height = 2.2; readonly acting = null; pace = 0; private bow = 0; private yaw = 0;
  constructor() { const m = assets.create('silkblade'); this.root.add(m); this.root.rotation.order = 'YXZ'; this.root.scale.setScalar(1.18); personalise(m); }
  nod() { this.bow = 1; }
  update(dt: number, time: number, to: THREE.Vector3) { const p = this.root.position; this.yaw = lerpAngle(this.yaw, Math.atan2(to.x - p.x, to.z - p.z), damp(5, dt)); this.bow = Math.max(0, this.bow - dt * 0.5); this.root.rotation.set(0.5 * Math.sin(this.bow * Math.PI), this.yaw, 0.01 * Math.sin(time * 0.9)); }
}
/** Build whoever is asked for. */
export function bodyFor(who: Who | 'kitB' | 'kitC'): Body | null {
  if (who === 'sable') return new Knight();
  if (who === 'speck') { const m = new Moth('button'); m.flying = 0; m.root.scale.multiplyScalar(0.8); return m; }
  if (who === 'moss' || who === 'dapple' || who === 'button' || who === 'orrin' || who === 'g-moth' || who === 'g-mothkit') { const m = new Moth(who); m.flying = 0; return m; }
  const o = OUTFITS[who as NpcId]; return o ? new Villager(who, o, who.startsWith('g-') || who === 'tam') : null;
}
/** What each of them is doing before anyone interrupts. */
const WORK: Partial<Record<NpcId, Emote>> = { tansy: 'sweep', marrow: 'hammer', quince: 'jars', bristle: 'haul', pip: 'sign', dov: 'write', ros: 'wring' };
interface Member { body: Body; id: Who; home: NpcSpot | null; x: number; z: number; yaw: number; blob: THREE.Mesh; k: number; /** Fading out for good. */ gone: boolean; /** Far off: no shadow but the soft one. */ plain?: boolean }

/** Everyone and everything the story puts into a region. */
export class Actors {
  private readonly cast = new Map<string, Member>(); /** Wick, while a scene is on. */ readonly wick = new Acting(2); private readonly missions: MissionView; private readonly items = new Map<string, THREE.Mesh>();
  readonly flicker = new Moth('flicker'); private fPos = V(0, 0, 0); private fVel = V(); private perch = 0; private perchT = 3; private shown = false; /** Which side the talk camera is not on. */ aside = 1; private readonly to = V(); private readonly fBlob: THREE.Mesh;
  /** Hob's. */ readonly cart: CartView; /** Where things get made. */ readonly shop: ShopView; private readonly watcher: Watcher; private readonly notes: Notes;
  private readonly decoy: THREE.Object3D; private readonly decoyFx: ReturnType<typeof personalise>;
  /** The pages, while they are in his hands. */ private readonly letter: THREE.Mesh; private readonly glint: THREE.SpriteMaterial;
  private readonly snow: THREE.InstancedMesh; private readonly snowMat: THREE.ShaderMaterial; private snowW = 0; private line = ''; private readonly gateMat = craft();

  constructor(private readonly scene: THREE.Scene, private readonly sim: Sim, private readonly story: Story) {
    { const k = kitModel('sheets')!; this.letter = new THREE.Mesh(k.solid, this.gateMat); this.letter.castShadow = true; this.letter.visible = false; scene.add(this.letter); } this.glint = new THREE.SpriteMaterial({ map: spark(), color: 0xfff4cc, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    this.missions = new MissionView(scene, sim, story, this.gateMat); this.gateMat.name = 'item'; this.cart = new CartView(scene, sim, story, this.gateMat); this.shop = new ShopView(scene, sim, story, this.gateMat); this.watcher = new Watcher(scene, sim, story); this.notes = new Notes(scene, story); scene.add(this.flicker.root, (this.fBlob = this.blob(0.3))); this.flicker.root.visible = false;
    this.decoy = assets.create('hero'); this.decoyFx = personalise(this.decoy); this.decoyFx.tint(0.82, 0.98, 0.86, 0.9); this.decoy.visible = false; scene.add(this.decoy);
    // Ash. It falls slower than snow and does not melt.
    const N = 520, g = new THREE.PlaneGeometry(1, 1), rng = new Rng(77); this.snowMat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, uniforms: { uT: { value: 0 }, uC: { value: V() }, uA: { value: 0 }, uAsh: shared.uAsh },
      vertexShader: `attribute vec4 aS; uniform float uT; uniform vec3 uC; varying float vA; varying float vS; varying vec2 vQ; void main(){ vQ = position.xy * 2.0;
        vec3 box = vec3(34.0, 13.0, 34.0); vec3 p = aS.xyz * box; p.y -= uT * (0.42 + 0.3 * aS.w); p.x += sin(uT * 0.5 + aS.w * 40.0) * 0.7 + uT * 0.22; p.z += cos(uT * 0.37 + aS.w * 70.0) * 0.6;
        p = mod(p - uC, box) - box * 0.5; vec4 v = viewMatrix * vec4(p + uC, 1.0); float d = length(v.xyz), a = uT * (0.5 + aS.w) + aS.w * 60.0, s = 0.02 + 0.026 * aS.w; vec2 q = position.xy * vec2(1.0, 0.35 + 0.65 * abs(sin(a * 0.9)));
        v.xy += mat2(cos(a), -sin(a), sin(a), cos(a)) * q * s * 2.0; vS = aS.w; vA = smoothstep(17.0, 9.0, d) * smoothstep(1.4, 3.2, d); gl_Position = projectionMatrix * v; }`,
      fragmentShader: 'uniform float uA, uAsh; varying float vA; varying float vS; varying vec2 vQ; void main(){ float r = length(vQ) + 0.16 * sin(atan(vQ.y, vQ.x) * 5.0 + vS * 40.0); if (vA * uA < 0.02 || r > 0.86) discard; gl_FragColor = vec4(mix(mix(vec3(0.40, 0.38, 0.45), vec3(0.72, 0.71, 0.74), vS), mix(vec3(0.20), vec3(0.36, 0.355, 0.36), vS), uAsh), vA * uA); }' });
    const a = new Float32Array(N * 4); for (let i = 0; i < a.length; i++) a[i] = rng.next(); g.setAttribute('aS', new THREE.InstancedBufferAttribute(a, 4)); this.snow = new THREE.InstancedMesh(g, this.snowMat, N); this.snow.frustumCulled = false; this.snow.visible = false; this.snow.renderOrder = 7; const id = new THREE.Matrix4(); for (let i = 0; i < N; i++) this.snow.setMatrixAt(i, id); scene.add(this.snow);
  }
  private blob(r: number) { const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: softDisc(), color: 0x14110e, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })); return m; }

  /** Where the picture is taken from, so that nobody is drawn behind it. */ lens: { x: number; z: number; dx: number; dz: number } | null = null;
  /** Flicker is in the boat, and somebody else is moving her. */ aboard = false;
  /** Nobody is on stage: the opening film has its own cast. */ hide = false; /** Snow for a film, instead of the lantern's. */ snowNow: number | null = null;
  heads(): { id: Who; at: THREE.Vector3 }[] { return [...this.cast.values()].filter((c) => !c.gone && c.body.root.visible).map((c) => ({ id: c.id, at: V(c.x, c.body.root.position.y + c.body.height * 0.8, c.z) })); }
  /** Which way Flicker is looking, along the ground. */
  flickerFace() { const a = this.flicker.root.rotation.y; return { x: Math.sin(a), z: Math.cos(a) }; }
  /** Where to aim a camera: the middle of a face. */
  headOf(id: Who): THREE.Vector3 | null {
    if (id === 'flicker') return this.shown ? V().copy(this.flicker.root.position).add(V(0, 0.4, 0)) : null;
    const b = this.story.bossEnemy ?? this.sim.enemies.find((e) => e.active && e.yielded); if (id === 'sable' && b) return V(b.pos.x, b.pos.y + b.def.height * 0.78, b.pos.z);
    let far: Member | null = null; for (const c of this.cast.values()) if (c.id === id && (!far || this.story.facing === c.home || Math.hypot(c.x - this.sim.player.pos.x, c.z - this.sim.player.pos.z) < Math.hypot(far.x - this.sim.player.pos.x, far.z - this.sim.player.pos.z))) far = c;
    if (!far) return null; const q = far.body.acting?.pose, k = far.body.root.scale.y; return V(far.x, far.body.root.position.y + far.body.height * 0.8 - (q && far.body instanceof Villager ? (q.crouch * 0.9 + Math.max(0, q.pitch) * 0.22) * k : 0), far.z);
  }
  private member(id: Who, x: number, z: number, yaw: number, home: Member['home']): Member | null {
    const body = bodyFor(id); if (!body) return null; const y = this.sim.terrain.heightAt(x, z), blob = this.blob(0.5 * body.height); body.root.position.set(x, y, z); blob.position.set(x, y + 0.04, z); body.root.traverse((o) => { if ((o as THREE.Mesh).isMesh && !(o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.Mesh).frustumCulled = false; }); this.scene.add(body.root, blob); return { body, id, home, x, z, yaw, blob, k: 0, gone: false };
  }
  /** One performance per moment: the speaker, Wick, and anyone else the script mentions. */
  private direct() {
    const t = this.story.talk; if (!t) { this.wick.play('none'); this.flicker.acting.play('none'); this.flicker.acting.talking = false; for (const c of this.cast.values()) if (c.body.acting) { c.body.acting.play('none'); c.body.acting.talking = false; } return; }
    const cue = t.cue, act = (id: Who, e: Emote) => { if (id === 'flicker') this.flicker.acting.play(e); else for (const c of this.cast.values()) if (c.id === id) c.body.acting?.play(e); };
    if (t.options) { this.wick.play('none'); return; }
    if (t.text) act(t.who, cue.do ?? readLine(t.text, t.n));
    for (const [k, e] of Object.entries(cue.also ?? {})) act(k as Who, e); this.wick.play(cue.hero ?? 'none');
  }

  update(dt: number, time: number, hero: THREE.Vector3) {
    const st = this.story, t = this.sim.terrain, talk = st.talk, wind = gust(time), key = talk ? `${talk.n}${talk.who}${talk.text}${!!talk.options}` : '', fresh = key !== this.line; this.line = key;
    // --- people ---
    const live = new Set<string>(), put = st.blocking;
    for (const n of st.npcs) {
      const k = n.key ?? `${n.id}${n.x}`; live.add(k); if (this.cast.has(k)) continue;
      const m = this.member(n.id, n.x, n.z, n.yaw, n); if (m) { m.k = 1; this.cast.set(k, m); }
    }
    for (const c of this.cast.values()) if (this.hide) c.body.root.visible = c.blob.visible = false;
    // Visitors: dust, and anyone who does not live here.
    for (const [who, at] of put) { if (who === 'flicker' || [...this.cast.values()].some((c) => c.id === who && !c.gone)) continue; const m = this.member(who, at.x, at.z, 0, null); if (m) this.cast.set(`+${who}`, m); }
    if (fresh) this.direct();
    // A line lasts as long as it takes to say, not as long as it stays on screen.
    const saying = !!talk && !!talk.text && !talk.options && talk.age < 0.35 + talk.text.length / 17, speaker = talk?.text ? this.headOf(talk.who) : null;
    if (!this.hide) for (const [key2, c] of this.cast) {
      const guest = !c.home, spot = put.get(c.id), here = !guest || !!spot && !c.gone; if (!guest && !live.has(key2)) { this.scene.remove(c.body.root, c.blob); this.cast.delete(key2); continue; }
      c.k += ((here ? 1 : 0) - c.k) * damp(here ? 2.6 : 3.4, dt); if (guest) { c.body.fade?.(clamp(c.k, 0, 1) * (c.id.startsWith('g-') || c.id === 'tam' ? 0.995 : 1)); if (!here) c.gone = true; if (c.gone && c.k < 0.04) { this.scene.remove(c.body.root, c.blob); this.cast.delete(key2); continue; } }
      // Walk to the mark, or home again.
      const to = spot ?? c.home ?? c, dx = to.x - c.x, dz = to.z - c.z, d = Math.hypot(dx, dz), run = c.id === 'pip' || c.id === 'button' || d > 7 ? 5.2 : 2.7; let yaw = c.home?.yaw ?? c.yaw; c.body.pace = 0;
      if (spot && d > 9 && fresh) { const f = st.frame; c.x = spot.x + f.ux * 2.6; c.z = spot.z + f.uz * 2.6; }
      else if (!spot && d > 0.05 && talk && st.facing === c.home || d > 40) { c.x = to.x; c.z = to.z; }
      else if (d > 0.06 && dt > 0) { const v = Math.min(d, run * dt); c.x += (dx / d) * v; c.z += (dz / d) * v; if (d > 0.3) { c.body.pace = run; yaw = Math.atan2(dx, dz); } }
      else if (spot) yaw = st.making?.by === c.id ? st.making.at.yaw : Math.atan2(hero.x - c.x, hero.z - c.z);
      if (!spot && c.home?.pace && d < 1) c.body.pace = c.home.pace;
      c.yaw = yaw; const y = t.heightAt(c.x, c.z); c.body.root.position.set(c.x, y, c.z); c.blob.position.set(c.x, y + 0.04, c.z);
      const near = Math.hypot(c.x - hero.x, c.z - hero.z); const folk = !!c.home?.key, seen = near < (folk ? 46 : 70) && (near < 7 || !this.lens || !folk || (c.x - this.lens.x) * this.lens.dx + (c.z - this.lens.z) * this.lens.dz > -2); c.body.root.visible = c.blob.visible = seen; const plain = folk && near > (c.plain ? 17 : 19); if (seen && plain !== !!c.plain) { c.plain = plain; c.body.root.traverse((q) => { const m = q as THREE.Mesh; if (!m.isMesh) return; m.userData.cast ??= m.castShadow; m.castShadow = !plain && (m.userData.cast as boolean); }); } if (near > 45 || !seen) continue; (c.blob.material as THREE.MeshBasicMaterial).opacity = 0.55 * c.k;
      const mine = talk?.who === c.id, on = !!talk && (st.facing === c.home || !!spot) || !!st.staging && st.facing === c.home; if (fresh && mine && talk?.text) c.body.nod();
      const a = c.body.acting; if (a) { a.talking = mine && saying; if (!talk && c.home) { const job = c.home.work ?? WORK[c.id as NpcId], w = near > 4.2 && !on && c.body.pace === 0 ? job : undefined; if (w ? a.emote !== w : job === a.emote) a.play(w ?? 'none'); } }
      if (c.body instanceof Villager) c.body.low = st.after;
      const busy = st.making?.by === c.id && !talk?.text; c.body.update(dt, time + c.x, on && speaker && !mine ? speaker : hero, yaw, on && !busy, busy ? Math.max(6, near) : near);
    }
    this.flicker.acting.talking = talk?.who === 'flicker' && saying; this.wick.update(dt); this.missions.update(dt, time, hero); if (!st.ride) this.cart.update(dt, time, hero); this.shop.update(dt, time, hero, st.making ? [...this.cast.values()].find((c) => c.id === st.making!.by && !c.gone)?.body ?? null : null); this.watcher.update(dt, hero); this.notes.update(time, hero, (id) => this.headOf(id));
    // --- things to pick up ---
    const spots = new Set<string>(), here = [...st.spots, ...st.side.spots], unseen = new Set(here.map((s) => s.id));
    for (const s of [...here, ...st.relics]) { spots.add(s.id); if (this.items.has(s.id)) continue; const m = kitModel(`spot-${s.look as SpotLook}`); if (!m) continue; const o = new THREE.Mesh(m.solid, this.gateMat); o.castShadow = o.receiveShadow = true; const big = (s.look === 'page' || s.look === 'cloth') ? 1.35 : 1.25; o.scale.setScalar(big); o.position.set(s.x, t.heightAt(s.x, s.z) + 0.02, s.z); o.rotation.y = (s.look === 'page' || s.look === 'cloth') ? Math.atan2(hero.x - s.x, hero.z - s.z) : s.x * 1.7; const g = new THREE.Sprite(this.glint); g.name = 'glint'; g.position.y = ((s.look === 'page' || s.look === 'cloth') ? 1.2 : 0.62) / big; o.add(g); this.scene.add(o); this.items.set(s.id, o); }
    // A catch of light on each, so they are not lost against the ground. It stops while anyone is looking at them. Paper lifts in the wind.
    for (const [k, o] of this.items) { const g = o.children[0]!, ph = k.length * 1.7 + o.position.x, on = Math.max(0, Math.sin(time * 1.5 + ph)) ** 6; g.visible = unseen.has(k) && !talk && !st.staging; g.scale.setScalar(0.1 + 0.42 * on); if (k.startsWith('page')) { o.rotation.z = 0.05 * Math.sin(time * 2.3 + ph) * (0.4 + wind); o.rotation.x = 0.07 * (vn(time * 1.4, ph) - 0.5) * (0.5 + wind); o.visible = this.wick.emote !== 'read'; } }
    { const held = !!talk && (this.wick.emote === 'read' || this.wick.emote === 'give'), p = this.sim.player, n = Math.sin(p.yaw), c = Math.cos(p.yaw), reach = this.wick.emote === 'give' ? 0.56 : 0.43; this.letter.visible = held; if (held) { this.letter.position.set(hero.x + n * reach, hero.y + 0.72 + 0.008 * Math.sin(time * 2.1), hero.z + c * reach); this.letter.rotation.set(0, p.yaw + Math.PI, 0.03 * Math.sin(time * 1.3)); } }
    for (const [k, o] of this.items) if (!spots.has(k)) { this.scene.remove(o); this.items.delete(k); }

    this.moth(dt, time, hero, wind, fresh);
    // --- the cat made of dust ---
    const d = this.sim.flicker.decoy; this.decoy.visible = !!d; if (d) { const k = this.sim.flicker.decoyT; this.decoy.position.set(d.pos.x, t.heightAt(d.pos.x, d.pos.z), d.pos.z); this.decoy.rotation.y = this.sim.flicker.decoyYaw; this.decoy.scale.set(1, 0.94 + 0.06 * smooth(0, 0.3, k), 1); this.decoyFx.fade(0.82 * smooth(0, 0.7, k)); }
    // --- warm snow: thicker where the light is stronger ---
    const f = st.flame; if (this.snowNow !== null) this.snowW = this.snowNow; else this.snowW += ((st.after ? 0.34 : this.sim.objective === 'lit' ? (f === 'ember' ? 0.42 : 1) : 0) - this.snowW) * damp(0.35, dt); this.snow.visible = this.snowW > 0.02; this.snow.count = Math.ceil(520 * this.snowW); this.snowMat.uniforms.uT!.value = time; this.snowMat.uniforms.uA!.value = 0.85 * smooth(0, 0.3, this.snowW); (this.snowMat.uniforms.uC!.value as THREE.Vector3).set(hero.x, hero.y + 3.4, hero.z);
  }

  private moth(dt: number, time: number, hero: THREE.Vector3, wind: number, fresh: boolean) {
    const st = this.story, s = this.sim, thief = st.thief, on = !this.aboard && (st.friend || !!thief), m = this.flicker, t = s.terrain, p = s.player; m.root.visible = this.fBlob.visible = on; if (!on) { this.shown = false; return; }
    const talk = st.talk, mine = talk?.who === 'flicker', yaw = p.yaw; let face = yaw, quick = 5;
    if (thief) { const roof = thief.stop === 0 && !thief.moving; this.to.set(thief.x, t.heightAt(thief.x, thief.z) + (roof ? 2.3 : thief.moving ? 1.5 : 0.35), thief.z); if (thief.stop === 0) this.to.y = t.heightAt(thief.x, thief.z) + 1.9; face = Math.atan2(hero.x - thief.x, hero.z - thief.z); quick = 14; m.effort = thief.moving ? 0.5 : 0; m.flying += ((thief.stop === RAFTER_END && !thief.moving ? 0 : 1) - m.flying) * damp(8, dt); }
    else if (st.mission instanceof Race && st.mission.d.rival === 'flicker') { const q = st.mission.run; this.to.set(q.x, t.heightAt(q.x, q.z) + 1.1, q.z); face = q.yaw; quick = 14; m.effort = 0.6; m.flying += (1 - m.flying) * damp(8, dt); }
    else if (st.making) { const b = st.making.at, c = Math.cos(b.yaw), n = Math.sin(b.yaw), x = b.x + c * 2.15 - n * 0.6, z = b.z - n * 2.15 - c * 0.6; this.to.set(x, t.heightAt(x, z) + 0.95, z); face = Math.atan2(b.x - x, b.z - z); quick = 9; m.flying += (1 - m.flying) * damp(8, dt); } // Past Wick, where she can see the sparks and nobody has to look round her.
    else {
      // She keeps to one shoulder until she is bored of it.
      this.perchT -= dt; if (this.perchT < 0) { this.perch = (this.perch + 1 + (Math.random() < 0.5 ? 1 : 0)) % 3; this.perchT = 5 + Math.random() * 8; }
      const [ox, oy, oz] = ([[0.62, 1.15, -0.25], [-0.7, 1.3, -0.35], [0.25, 1.5, -0.6]] as const)[this.perch]!, c = Math.cos(yaw), n = Math.sin(yaw), gone = s.flicker.errandT > 0.15;
      if (gone) { const e = s.flicker.errand; this.to.set(e.x, t.heightAt(e.x, e.z) + 1.7, e.z); quick = 13; }
      // While someone else is talking she keeps back, out of the picture.
      else if (talk && st.resting) this.to.set(hero.x + n * 0.2 + c * 1.05, hero.y + 0.42, hero.z + c * 0.2 - n * 1.05); // Sitting too, near enough, by the cup.
      else if (talk && !mine && st.facing) this.to.set(hero.x - n * 0.9 - c * 0.5 * this.aside, hero.y + 1.05, hero.z - c * 0.9 + n * 0.5 * this.aside);
      else if (mine || talk?.cue.shot === 'moth') { this.to.set(hero.x + n * 0.2 - c * 0.78 * this.aside, hero.y + 0.92, hero.z + c * 0.2 + n * 0.78 * this.aside); quick = 13; }
      else this.to.set(hero.x + ox * c + oz * n, hero.y + oy - 0.3 * m.tired, hero.z + oz * c - ox * n);
      this.to.y += 0.14 * (vn(time * 0.9, 21) - 0.5) + (vn(time * 2.7, 4) - 0.5) * 0.07; this.to.x += (vn(time * 0.6, 31) - 0.5) * 0.3 + wind * 0.08; this.to.z += (vn(time * 0.7, 41) - 0.5) * 0.3;
      m.effort += ((gone ? 0.8 : clamp(this.fVel.length() * 0.09, 0, 0.5)) - m.effort) * damp(8, dt); m.flying += (1 - m.flying) * damp(8, dt); if (this.fVel.length() > 1.4 && !mine) face = Math.atan2(this.fVel.x, this.fVel.z); else if (talk) face = Math.atan2(hero.x + n * 1.2 - this.fPos.x, hero.z + c * 1.2 - this.fPos.z);
    }
    if (!this.shown || this.fPos.distanceToSquared(this.to) > 500) { this.fPos.copy(this.to); this.fVel.set(0, 0, 0); this.shown = true; }
    const h = Math.min(dt, 0.033); this.fVel.addScaledVector(tv.copy(this.to).sub(this.fPos), quick * quick * h).multiplyScalar(Math.exp(-2 * quick * 0.8 * h)); this.fPos.addScaledVector(this.fVel, h); this.fPos.y = Math.max(this.fPos.y, t.heightAt(this.fPos.x, this.fPos.z) + 0.05);
    // Bright lanterns cost her something. She says it is a headache.
    const b = flames(st.s, 'blaze'), weak = thief ? 0 : clamp(b * 0.13 + (st.flame === 'blaze' ? 0.18 : 0), 0, 0.8); m.tired += (weak - m.tired) * damp(1.5, dt); m.fx.tint(0.72, 0.7, 0.74, m.tired * 0.55);
    m.root.position.copy(this.fPos); if (fresh && mine) m.nod(); const own = !thief && (mine || talk?.cue.shot === 'moth'); if (own) face = Math.atan2(hero.x + Math.sin(p.yaw) * 0.9 - this.fPos.x, hero.z + Math.cos(p.yaw) * 0.9 - this.fPos.z); m.update(dt, time, own ? tv.set(hero.x + Math.sin(p.yaw) * 0.9, hero.y + 1, hero.z + Math.cos(p.yaw) * 0.9) : hero, face, mine, this.fPos.distanceTo(hero));
    const g = t.heightAt(this.fPos.x, this.fPos.z); this.fBlob.position.set(this.fPos.x, g + 0.05, this.fPos.z); (this.fBlob.material as THREE.MeshBasicMaterial).opacity = 0.42 * (1 - smooth(0.5, 3, this.fPos.y - g));
  }
}
/** Four points of light. */
function spark() { const N = 64, d = new Uint8Array(N * N * 4); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = Math.abs((i + 0.5) / N * 2 - 1), y = Math.abs((j + 0.5) / N * 2 - 1), r = Math.hypot(x, y), v = Math.max(0, 1 - r) * (0.055 / (x * y * 6 + 0.055)) * (1 - smooth(0.7, 1, r)) + 0.5 * Math.max(0, 1 - r * 5); d.set([255, 255, 255, 255 * clamp(v, 0, 1)], (j * N + i) * 4); } const t = new THREE.DataTexture(d, N, N); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t; }
const tv = V(), RAFTER_END = 4;
