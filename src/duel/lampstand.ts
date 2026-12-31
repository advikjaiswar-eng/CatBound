import * as THREE from 'three';
import { craft, LAYER } from '../assets/craft';
import { Shape } from '../assets/shape';
import { lerp, smooth } from '../core/math';
import { air, dusk } from './air';
import { LANTERN } from './court';
import type { Duel } from './duel';
import { DISH, spot } from './vigil';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), glow = (r: number, g: number, b: number, more: THREE.MeshBasicMaterialParameters = {}) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b), ...more });
const IRON = 0x4b4f59, WORN = 0x6a6c76, RUST = 0x6d4a3a, AZ = Math.atan2(LANTERN.x, LANTERN.z);
const at = (r: number, l: number, y: number) => { const p = spot(r, l, y); return V(p.x, p.y, p.z); };

/**
 * What Wick lights the lamp with: a dish of oil on an iron stand, a cord from it up into the great candle, and two shutters on the side
 * that looks at the court. Only there once the fight is over, and only drawn from the vigil, never answering it.
 */
export class Lampstand {
  readonly root = new THREE.Group(); private readonly fire = new THREE.Group(); private readonly inner: THREE.Mesh; private readonly outer: THREE.Mesh; private readonly lever = new THREE.Group(); private readonly leaves: THREE.Group[]; private readonly cord: THREE.CatmullRomCurve3; private readonly burnt: THREE.Mesh; private readonly spark: THREE.Mesh; private readonly p = V(); private shown = 0; private glow = 0;
  constructor(scene: THREE.Scene, private readonly duel: Duel) {
    const iron = dusk(craft({ surf: [LAYER.metal, 0.6, 0.55, 1.1], doubleSide: true })), mesh = (s: Shape, m: THREE.Material = iron) => { const q = new THREE.Mesh(s.geometry(), m); q.castShadow = q.receiveShadow = true; return q; };
    const lathe = (pts: [number, number][], seg = 18) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);
    // Heights are from the stone. The rim is where the paw goes.
    const stand = new Shape().add(lathe([[0, DISH.y - 0.1], [0.08, DISH.y - 0.1], [0.17, DISH.y - 0.05], [0.205, DISH.y + 0.02], [0.19, DISH.y + 0.035], [0.165, DISH.y - 0.01], [0.07, DISH.y - 0.05], [0, DISH.y - 0.055]], 20), WORN).tube(IRON, 0.028, 0.04, DISH.y - 0.12, { p: [0, (DISH.y - 0.12) / 2, 0] }, 8).ball(IRON, 0.05, { p: [0, 0.3, 0], s: [1, 0.7, 1] }, 10);
    for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; stand.tube(IRON, 0.022, 0.026, 0.26, { p: [Math.sin(a) * 0.1, 0.08, Math.cos(a) * 0.1], r: [Math.cos(a) * -0.95, 0, Math.sin(a) * 0.95] }, 6).ball(RUST, 0.03, { p: [Math.sin(a) * 0.2, 0.015, Math.cos(a) * 0.2], s: [1.2, 0.6, 1.2] }, 8); }
    const body = mesh(stand), base = at(DISH.r, 0, 0); body.position.copy(base); body.rotation.y = AZ; this.root.add(body); this.root.add(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.012, 20).translate(base.x, DISH.y - 0.012, base.z), dusk(craft({ surf: [LAYER.leather, 0.15, 0, 0], key: 'oil', vertexColors: false } as never))));
    this.lever.position.set(base.x, 0.3, base.z); this.lever.rotation.y = AZ; this.lever.add(mesh(new Shape().tube(WORN, 0.014, 0.018, 0.34, { p: [0.17, 0.03, 0], r: [0, 0, -1.4] }, 7).ball(RUST, 0.03, { p: [0.34, 0.06, 0] }, 10))); this.root.add(this.lever);
    // The cord goes over the kerb, sags across the rock, and climbs the steps through the broken side of the cage.
    this.cord = new THREE.CatmullRomCurve3([at(DISH.r + 0.12, 0.03, DISH.y - 0.02), at(DISH.r + 0.4, 0.22, 0.36), at(9.75, 0.62, 0.5), at(10.7, 0.7, 0.06), at(12.4, 0.35, -0.02), at(14.2, 0.1, 0.12), at(14.95, 0.05, 0.62), at(15.6, 0.1, 1.05), at(16.3, 0.1, 1.5), at(17.4, 0.1, 1.95), at(18.05, 0.12, 2.6), at(18.3, 0.1, 3.55), at(19.1, 0, 3.8)]);
    const rope = new THREE.TubeGeometry(this.cord, 120, 0.022, 6), n = rope.getAttribute('position').count, col = new Float32Array(n * 3).map((_, i) => [0.2, 0.16, 0.11][i % 3]! * (0.75 + 0.35 * (((i / 21) | 0) % 2))); rope.setAttribute('color', new THREE.BufferAttribute(col, 3)); rope.deleteAttribute('uv'); this.root.add(new THREE.Mesh(rope, dusk(craft({ surf: [LAYER.linen, 0.95, 0, 0.6] }))));
    this.burnt = new THREE.Mesh(new THREE.TubeGeometry(this.cord, 120, 0.027, 6), glow(2.2, 0.72, 0.12)); this.spark = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), glow(7, 3.6, 1.1)); this.root.add(this.burnt, this.spark);
    const tongue = (w: number, h: number, m: THREE.Material) => new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [0.5, 0.02], [0.82, 0.12], [0.98, 0.3], [1, 0.46], [0.92, 0.68], [0.74, 0.95], [0.52, 1.22], [0.34, 1.45], [0.19, 1.68], [0.08, 1.88], [0, 2]].map(([x, y]) => new THREE.Vector2(x! * w, (y! / 2) * h)), 24), m);
    this.inner = tongue(0.048, 0.23, glow(7, 4.4, 1.6)); this.outer = tongue(0.088, 0.38, glow(3.2, 1.25, 0.26, { transparent: true, opacity: 0.66, depthWrite: false })); this.outer.renderOrder = 5; this.fire.position.set(base.x, DISH.y - 0.03, base.z); this.fire.add(this.inner, this.outer); this.root.add(this.fire);
    // The two leaves hang on the posts of the cage and lean out with it.
    const cage = new THREE.Group(); cage.position.set(LANTERN.x, -0.1, LANTERN.z); cage.rotation.set(0.018, AZ + LANTERN.turn, -0.05, 'YXZ'); const wide = (y: number) => lerp(2.05, 3, (y - 1.6) / 4.9), lo = 2.0, hi = 6.2;
    this.leaves = [1, -1].map((s) => {
      const hinge = new THREE.Group(), leaf = new THREE.Group(), h = hi - lo, w0 = wide(lo) / 2, w1 = wide(hi) / 2, shape = new THREE.Shape(); hinge.position.set(s * w0, lo, -(wide(lo) * 0.866 + 0.26)); hinge.rotation.set(-Math.atan2((wide(hi) - wide(lo)) * 0.866, h), 0, s * -Math.atan2(w1 - w0, h));
      const x = (v: number) => -s * v; shape.moveTo(0, 0); shape.lineTo(x(w0 - 0.04), 0.03); shape.lineTo(x(w1 + (w1 - w0) * 0.9 - 0.04), h); shape.lineTo(0, h); shape.closePath();
      const slab = new Shape().add(new THREE.ExtrudeGeometry(shape, { depth: 0.05, bevelEnabled: false }).deleteAttribute('uv'), IRON); for (const y of [0.35, h / 2, h - 0.35]) { const w = lerp(w0, w1, y / h); slab.box(y === h / 2 ? RUST : WORN, w * 0.92, 0.13, 0.13, { p: [x(w * 0.48), y, 0.02] }).tube(WORN, 0.09, 0.09, 0.3, { p: [0, y, 0.02] }, 8); } slab.box(WORN, 0.12, h * 0.94, 0.12, { p: [x(0.1), h / 2, 0.02] });
      leaf.add(mesh(slab)); hinge.add(leaf); cage.add(hinge); leaf.userData.s = s; return leaf;
    }); this.root.add(cage); this.root.visible = false; scene.add(this.root);
  }
  /** After the effects, whose second light it borrows. */
  update(dt: number, time: number, calm: boolean) {
    const E = this.duel.vigil; if (!(this.root.visible = !!E && E.part !== 'still')) { this.shown = 0; return; } const run = E!.running, gone = E!.lit || run >= 0, want = gone ? 0.12 : E!.flame;
    this.shown += (want - this.shown) * Math.min(1, dt * (gone ? 2 : 9)); const s = this.shown, live = s > 0.004; this.fire.visible = live;
    // A spark at first, and at the end as tall as the cat holding it.
    const big = 0.2 + 1.05 * s ** 1.1, wob = calm ? 0 : 1, beat = 1 + wob * (0.05 * Math.sin(time * 9) + 0.035 * Math.sin(time * 17.3)); this.inner.scale.set(0.4 + 0.75 * s, big * beat, 0.4 + 0.75 * s); this.outer.scale.set(0.4 + 0.8 * s, big * (2 - beat), 0.4 + 0.8 * s); this.fire.rotation.set(air.uWind.value.y * 0.12 * wob, time * 0.6, -air.uWind.value.x * 0.12 * wob);
    if (live) { const p = this.fire.position; air.uFx.value[1]!.set(p.x, p.y + 0.12 + 0.22 * big, p.z, (0.05 + 0.29 * s) * (calm ? 1 : beat)); air.uFxC.value[1]!.setRGB(1.0, 0.5, 0.17); }
    this.spark.visible = run >= 0; const k = E!.lit ? 1 : Math.max(0, run) ** 1.25; if (run >= 0) { this.cord.getPointAt(Math.min(1, k), this.p); this.spark.position.copy(this.p); air.uFx.value[0]!.set(this.p.x, this.p.y + 0.15, this.p.z, 0.8); air.uFxC.value[0]!.setRGB(1.0, 0.5, 0.17); }
    // The lamp throws its own light down the steps and over the two of them.
    if (E!.lit) { this.glow = Math.min(1, this.glow + dt * 0.9); const p = spot(15.6, 0.2); air.uFx.value[0]!.set(p.x, 3.0, p.z, 7 * E!.size * this.glow); air.uFxC.value[0]!.setRGB(1.0, 0.55, 0.2); } else this.glow = 0;
    const cool = E!.part === 'catch' ? 1 - smooth(120, 240, E!.f) : 0; this.burnt.visible = cool > 0 && (run >= 0 || E!.lit); if (this.burnt.visible) { this.burnt.geometry.setDrawRange(0, Math.floor(k * 120) * 36); (this.burnt.material as THREE.MeshBasicMaterial).color.setRGB(2.2 * cool, 0.72 * cool, 0.12 * cool); }
    const open = E!.shutters; for (const l of this.leaves) l.rotation.y = -(l.userData.s as number) * open * 2.35; this.lever.rotation.z = (open - 0.3) * 1.3;
  }
}
