import * as THREE from 'three';
import { Shape } from '../assets/shape';
import { clamp, lerp, smooth, TAU } from '../core/math';
import type { Moth, KeeperView, WickView } from './bodies';
import type { Duel, DuelEvent } from './duel';
import { EFFECT } from './powers';
import { WICK } from './wick';
import { LANTERN } from './court';
import { TALE } from './tale';

/** Where the star is, `n` of the way down. Straight down, it would only come into the picture as it landed. */
export const falling = (q: { x: number; z: number; dx: number; dz: number }, n: number, out: THREE.Vector3) => { const away = 44 * (1 - n); return out.set(q.x + q.dx * away, 0.6 + 9.5 * (1 - n * n), q.z + q.dz * away); };

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), glow = (r: number, g: number, b: number, more: THREE.MeshBasicMaterialParameters = {}) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b), ...more });

/**
 * Solid things that come and go in the fight and are not weapons: what the staff throws, the cup, the wax, the ice, the wind, the star,
 * the lightning, and the cat made of dust. Like the effects, they are drawn from what has already happened and change nothing.
 */
export class Props {
  readonly root = new THREE.Group(); private readonly bolts: THREE.InstancedMesh; private readonly funnel: THREE.Mesh<THREE.CylinderGeometry, THREE.ShaderMaterial>; private readonly wall: THREE.Mesh<THREE.CylinderGeometry, THREE.ShaderMaterial>; private readonly star: THREE.Mesh; private readonly wax = new THREE.Group(); private readonly drops: THREE.Mesh[] = []; private readonly ice: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>; private readonly cup: THREE.Object3D; private readonly zap: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; private readonly twin: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private grow = 0; private windX = 0; private windZ = 0; private fire = false; private frozen = 0; private struck = -99; private lit = -99; private litX = 0; private litZ = 0; private readonly m = new THREE.Matrix4(); private readonly q = new THREE.Quaternion(); private readonly a = V(); private readonly b = V();
  readonly coat: THREE.Mesh; private flat = 1; private readonly mote: THREE.Mesh; private readonly big = new THREE.Group(); private readonly from = V(); private burn = 0;
  constructor(scene: THREE.Scene, private readonly duel: Duel, private readonly views: { wick: WickView; keeper: KeeperView; moth: Moth }) {
    this.bolts = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 8), glow(1.5, 0.72, 0.17), 12); this.bolts.frustumCulled = false; this.bolts.count = 0;
    // The story's own funnel, drawn thinner so he can be seen through it.
    this.funnel = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 0.45, 3.6, 28, 8, true).translate(0, 1.8, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uC: { value: new THREE.Color() }, uA: { value: 0 }, uTime: { value: 0 } },
      vertexShader: 'varying vec2 vU; uniform float uTime; void main(){ vU = uv; vec3 p = position; p.x += sin(uTime * 5.0 + p.y) * 0.08 * p.y; p.z += cos(uTime * 4.0 + p.y * 1.2) * 0.08 * p.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }',
      fragmentShader: 'varying vec2 vU; uniform vec3 uC; uniform float uA, uTime; void main(){ float s = sin((vU.x * 3.0 - vU.y * 2.2 - uTime * 2.4) * 6.2832), a = smoothstep(0.35, 0.9, s) * smoothstep(0.0, 0.12, vU.y) * smoothstep(1.0, 0.6, vU.y); gl_FragColor = vec4(uC * (0.7 + 0.5 * smoothstep(0.8, 1.0, s)), a * uA); }' })); this.funnel.renderOrder = 5;
    // Flame Ring: a low wall of fire, drawn as wide as it burns. Tongues of it lick up and the top is ragged.
    this.wall = new THREE.Mesh(new THREE.CylinderGeometry(1, 0.96, 1, 48, 1, true).translate(0, 0.5, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: { value: 0 }, uA: { value: 0 } }, vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec2 vU; uniform float uTime, uA; void main(){ float x = vU.x * 6.2832, top = 0.5 + 0.2 * sin(x * 11.0 + uTime * 9.0) + 0.16 * sin(x * 23.0 - uTime * 13.0) + 0.12 * sin(x * 37.0 + uTime * 21.0), k = vU.y / max(top, 0.08), a = 1.0 - smoothstep(0.72, 1.0, k); vec3 c = mix(vec3(1.7, 0.95, 0.3), vec3(1.15, 0.3, 0.07), smoothstep(0.15, 0.85, k)); gl_FragColor = vec4(c, a * uA); }' })); this.wall.renderOrder = 5; this.wall.frustumCulled = false;
    const g = new THREE.Shape(); for (let i = 0; i <= 10; i++) { const a = (i / 10) * TAU, r = i % 2 ? 0.55 : 1.25; if (i) g.lineTo(Math.sin(a) * r, Math.cos(a) * r); else g.moveTo(0, r); }
    this.star = new THREE.Mesh(new THREE.ExtrudeGeometry(g, { depth: 0.35, bevelEnabled: true, bevelSize: 0.12, bevelThickness: 0.12, bevelSegments: 2 }).center(), glow(1.15, 0.5, 0.62));
    // A thumbprint of wax on his chest with a small flame for each Spark in it.
    const lump = new THREE.Mesh(new Shape().ball(0xf2e2b4, 0.1, { s: [1.15, 1, 0.35] }, 14).ball(0xe6d29a, 0.045, { p: [0.03, -0.12, 0], s: [0.8, 1.6, 0.6] }, 10).ball(0xe6d29a, 0.035, { p: [-0.05, -0.1, 0], s: [0.8, 1.4, 0.6] }, 10).geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, emissive: 0x6b4a1c, emissiveIntensity: 0.8 })); this.wax.add(lump);
    for (let i = 0; i < 3; i++) { const d = new THREE.Mesh(new THREE.SphereGeometry(0.034, 8, 8), glow(2.4, 1.35, 0.4)); d.position.set((i - 1) * 0.085, 0.09, 0.05); d.scale.y = 1.7; this.wax.add(d); this.drops.push(d); }
    // Ice in splinters, up from the floor and round his coat, with room between them to see him.
    const parts = new Shape(); for (let i = 0; i < 15; i++) { const a = i * 2.4, hi = i % 3 === 0, r = hi ? 0.34 : 0.5; parts.cone(i % 2 ? 0xcdeee4 : 0xa9d8d2, hi ? 0.11 : 0.13, hi ? 0.95 : 0.6, { p: [Math.sin(a) * r, hi ? 0.95 + (i % 2) * 0.35 : 0.24, Math.cos(a) * r], r: [Math.cos(a) * 0.4, 0, -Math.sin(a) * 0.4] }, 5); }
    this.ice = new THREE.Mesh(parts.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.12, metalness: 0, transparent: true, opacity: 0.78, emissive: 0x2c4a48, flatShading: true }));
    this.cup = new THREE.Mesh(new Shape().add(new THREE.LatheGeometry([[0, 0], [0.05, 0], [0.066, 0.06], [0.06, 0.12], [0.052, 0.12], [0.056, 0.06], [0, 0.03]].map(([x, y]) => new THREE.Vector2(x, y)), 14), 0x2f9c8c).ring(0x1d6b6c, 0.058, 0.008, { p: [0, 0.115, 0], r: [Math.PI / 2, 0, 0] }).ring(0x2f9c8c, 0.032, 0.009, { p: [0.085, 0.06, 0] }).geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35 }));
    this.zap = new THREE.Mesh(new THREE.BufferGeometry(), glow(2.6, 2.0, 0.9, { side: THREE.DoubleSide })); this.zap.frustumCulled = false;
    const C = 0xd9d3bd, cat = new Shape().ball(C, 0.2, { p: [0, 0.42, 0], s: [0.95, 1.25, 0.85] }, 16).ball(C, 0.23, { p: [0, 0.82, 0.03], s: [1.05, 0.95, 0.95] }, 16).cone(C, 0.085, 0.2, { p: [0.13, 1.04, 0.02], r: [0, 0, -0.25] }, 8).cone(C, 0.085, 0.2, { p: [-0.13, 1.04, 0.02], r: [0, 0, 0.25] }, 8).ball(C, 0.08, { p: [0.09, 0.09, 0.04], s: [1, 1.2, 1.2] }, 10).ball(C, 0.08, { p: [-0.09, 0.09, 0.04], s: [1, 1.2, 1.2] }, 10).ball(C, 0.065, { p: [0.21, 0.5, 0.12] }, 10).ball(C, 0.065, { p: [-0.21, 0.5, 0.12] }, 10); for (let i = 0; i < 7; i++) cat.ball(C, 0.05, { p: [Math.sin(i * 0.5) * 0.09, 0.25 + i * 0.07, -0.2 - i * 0.045] }, 8);
    this.twin = new THREE.Mesh(cat.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, transparent: true, opacity: 0.8 }));
    // A big waxed coat, laid over somebody small: one sheet that rises over him, with folds running off the hump and a turned-back collar.
    const sheet = new THREE.PlaneGeometry(1.5, 1.7, 44, 48).rotateX(-Math.PI / 2), sp = sheet.getAttribute('position'), sc = new Float32Array(sp.count * 3), c0 = new THREE.Color(0x0d1119), c1 = new THREE.Color(0x05070b), c2 = new THREE.Color(0x181a26), cc = new THREE.Color();
    for (let i = 0; i < sp.count; i++) { let x = sp.getX(i), z = sp.getZ(i); const a = Math.atan2(x, z), e = 1 - 0.09 * Math.sin(a * 5 + 1) - 0.05 * Math.sin(a * 9); x *= e; z *= e; const h = Math.exp(-(x * x) / 0.085 - (z * z) / 0.17), r = Math.hypot(x, z), fo = Math.sin(a * 7 + Math.sin(r * 5)) * 0.6 + Math.sin(a * 13 + r * 4) * 0.4; sp.setXYZ(i, x, 0.025 + 0.4 * h + 0.035 * fo * smooth(0.15, 0.45, r) * (1 - 0.5 * smooth(0.6, 0.9, r)) + 0.02, z); cc.copy(c0).lerp(c1, 0.5 - 0.5 * fo); if (Math.abs(x - 0.34) < 0.13 && Math.abs(z - 0.3) < 0.13) cc.copy(c2); sc.set([cc.r, cc.g, cc.b], i * 3); }
    sheet.setAttribute('color', new THREE.BufferAttribute(sc, 3)); sheet.computeVertexNormals(); this.coat = new THREE.Mesh(sheet, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide })); this.coat.castShadow = this.coat.receiveShadow = true;
    // What Wick throws to the lantern, and the flame that catches there.
    this.mote = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 10), glow(6, 3.2, 1)); const tongue = (w: number, h: number, m: THREE.Material) => new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [0.5, 0.02], [0.82, 0.12], [0.98, 0.3], [1, 0.46], [0.92, 0.68], [0.74, 0.95], [0.52, 1.22], [0.34, 1.45], [0.19, 1.68], [0.08, 1.88], [0, 2]].map(([x, y]) => new THREE.Vector2(x! * w, (y! / 2) * h)), 32), m);
    const outer = tongue(0.62, 2.5, glow(3.4, 1.35, 0.28, { transparent: true, opacity: 0.72, depthWrite: false })); outer.renderOrder = 5; this.big.add(tongue(0.34, 1.6, glow(8, 5, 1.9)), outer); this.big.position.set(LANTERN.x, 3.75, LANTERN.z);
    this.root.add(this.coat, this.mote, this.big, this.bolts, this.funnel, this.wall, this.star, this.wax, this.ice, this.cup, this.zap, this.twin); for (const o of this.root.children) o.visible = false; scene.add(this.root);
  }
  handle(e: DuelEvent) {
    if (e.type === 'kindle') this.from.set(e.at.x, e.at.y, e.at.z); if (e.type === 'begin') { this.burn = 0; this.flat = 1; }
    if (e.type === 'zap') { this.struck = this.duel.t; this.bolt(V(e.from.x + 0.6, 7, e.from.z), V(e.to.x, e.to.y, e.to.z)); } else if (e.type === 'begin') { this.struck = this.lit = -99; this.grow = this.frozen = 0; }
    else if (e.type === 'spell' && e.spell === 'flame') { this.lit = this.duel.t; this.litX = this.duel.wick.x; this.litZ = this.duel.wick.z; }
    else if (e.type === 'trick' && e.trick !== 'veil') this.views.moth.send(e.trick === 'dazzle' ? 0.9 : 0.7, true);
  }
  /** One crooked ribbon from the sky to him, crossed with itself so it has a width from every side. */
  private bolt(a: THREE.Vector3, b: THREE.Vector3) {
    const pts: THREE.Vector3[] = []; for (let i = 0; i <= 9; i++) { const k = i / 9, r = i && i < 9 ? 0.34 : 0; pts.push(V(lerp(a.x, b.x, k) + (Math.random() * 2 - 1) * r, lerp(a.y, b.y, k), lerp(a.z, b.z, k) + (Math.random() * 2 - 1) * r)); }
    const out: number[] = [], put = (p: THREE.Vector3, x: number, z: number) => out.push(p.x + x, p.y, p.z + z); for (const [dx, dz] of [[1, 0], [0, 1]] as const) for (let i = 0; i < 9; i++) { const p = pts[i]!, q = pts[i + 1]!, w0 = 0.055, w1 = i === 8 ? 0.012 : 0.055; put(p, dx * w0, dz * w0); put(p, -dx * w0, -dz * w0); put(q, dx * w1, dz * w1); put(p, -dx * w0, -dz * w0); put(q, -dx * w1, -dz * w1); put(q, dx * w1, dz * w1); }
    this.zap.geometry.dispose(); this.zap.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
  }
  update(k: number, dt: number, time: number, calm: boolean) {
    const d = this.duel, { wick: w, keeper: him } = this.views, now = d.t - 1 + k; let n = 0;
    for (const s of d.shots) { if (n >= 12) break; const r = s.big ? 0.2 : 0.085; this.a.set(s.vx, s.vy, s.vz).normalize(); this.q.setFromUnitVectors(this.b.set(0, 0, 1), this.a); this.m.compose(V(lerp(s.px, s.x, k), lerp(s.py, s.y, k), lerp(s.pz, s.z, k)), this.q, V(r, r, r * 1.9)); this.bolts.setMatrixAt(n++, this.m); } this.bolts.count = n; this.bolts.visible = n > 0; if (n) this.bolts.instanceMatrix.needsUpdate = true;
    const s = d.storm; if (s) { this.windX = s.x; this.windZ = s.z; this.fire = s.fire; } this.grow = clamp(this.grow + (s ? dt * 6 : -dt * 5), 0, 1);
    if ((this.funnel.visible = this.grow > 0.01)) { const u = this.funnel.material.uniforms, q = this.fire ? 1.3 : 1; u.uTime!.value = time; u.uA!.value = this.grow * 0.34; (u.uC!.value as THREE.Color).setRGB(...(this.fire ? [1.5, 0.62, 0.16] : [0.62, 0.95, 0.78]) as [number, number, number]); this.funnel.position.set(this.windX, 0, this.windZ); this.funnel.scale.set(q * this.grow, q * (0.4 + 0.6 * this.grow), q * this.grow); }
    const lit = now - this.lit; if ((this.wall.visible = lit >= 0 && lit < 30)) { const u = this.wall.material.uniforms, r = lerp(0.5, EFFECT.flame.radius, smooth(0, 9, lit)); u.uTime!.value = time; u.uA!.value = 0.85 * (1 - smooth(14, 30, lit)); this.wall.position.set(this.litX, 0, this.litZ); this.wall.scale.set(r, 0.85 * (1 - 0.6 * smooth(12, 30, lit)), r); }
    const q = d.star; if ((this.star.visible = !!q) && q) { const t = clamp((now - q.t) / EFFECT.star.fall, 0, 1); falling(q, t, this.star.position); this.star.rotation.set(0.4, time * 5, time * 3); }
    if ((this.wax.visible = d.keeper.marked > 0)) { const b = him.root.children.find((o) => o.name === 'body') ?? him.root; b.updateWorldMatrix(true, false); this.wax.position.copy(b.localToWorld(this.a.set(0.02, 1.36, 0.33))); b.getWorldQuaternion(this.wax.quaternion); const last = d.keeper.marked < 60 && !calm ? 0.6 + 0.4 * Math.sin(now * 0.7) : 1; this.drops.forEach((o, i) => { o.visible = i < d.keeper.wax; o.scale.set(last, (1.6 + 0.25 * Math.sin(time * 11 + i * 2)) * last, last); }); this.wax.scale.setScalar(1 + 0.25 * (1 - smooth(0, 10, WICK.mark.lasts - d.keeper.marked))); }
    const cold = d.keeper.state === 'held' && d.keeper.why === 'ice'; this.frozen = cold ? Math.min(1, this.frozen + dt * 9) : 0; if ((this.ice.visible = cold)) { this.ice.position.copy(him.root.position); this.ice.rotation.y = him.root.rotation.y; this.ice.scale.set(1, 0.3 + 0.7 * this.frozen, 1); }
    if ((this.cup.visible = d.wick.state === 'drink' && d.wick.f < 32)) { const h = w.left; this.cup.position.copy(h); w.root.getWorldQuaternion(this.cup.quaternion); const tip = smooth(11, 20, d.wick.f) * (1 - smooth(27, 31, d.wick.f)); this.cup.quaternion.multiply(this.q.setFromAxisAngle(this.a.set(1, 0, 0), -1.25 * tip)); }
    const since = now - this.struck; this.zap.visible = since >= 0 && since < 7; if (this.zap.visible) this.zap.material.color.setRGB(2.6, 2.0, 0.9).multiplyScalar((calm ? 0.35 : 1) * (1 - since / 8));
    const T = d.tale, C = d.entrance?.coat; if (C) { this.coat.visible = true; this.flat += ((C.flat ? 0.16 : 1) - this.flat) * Math.min(1, dt * 7); this.coat.position.set(C.x, C.y, C.z); this.coat.rotation.y = 0.2; this.coat.scale.set(1, this.flat, 1); } else if ((this.coat.visible = !!T?.woken)) { const up = T!.phase !== 'wake' || T!.f > 40; this.flat += ((up ? 0.16 : 1) - this.flat) * Math.min(1, dt * 7); this.coat.position.set(0, 0, -2.6); this.coat.rotation.y = 0.2; this.coat.scale.set(1, this.flat, 1); }
    if ((this.mote.visible = T?.phase === 'lit' && T.f >= 18 && T.f < TALE.reach)) { const s = clamp((T!.f - 1 + k - 18) / (TALE.reach - 18), 0, 1); this.mote.position.copy(this.from).lerp(this.b.set(LANTERN.x, 4.2, LANTERN.z), s).y += Math.sin(s * Math.PI) * 1.6; }
    const E = d.vigil; if (E ? !E.lit : !T?.burning) this.burn = 0; if ((this.big.visible = !!T?.burning || !!E?.lit)) { this.burn = Math.min(1, this.burn + dt * 1.8); const s = this.burn * (calm ? 1 : 1 + 0.05 * Math.sin(time * 7) + 0.03 * Math.sin(time * 13)); const z = E?.size ?? 1, wide = (1 - 0.4 * (1 - this.burn)) * z; this.big.scale.set(wide, s * z, wide); this.big.rotation.y = time * 0.7; }
    const c = d.decoy; if ((this.twin.visible = !!c) && c) { const age = now - c.t; this.twin.position.set(c.x, 0, c.z); this.twin.rotation.y = c.yaw; this.twin.scale.setScalar(0.92 + 0.02 * Math.sin(time * 7)); this.twin.material.opacity = 0.82 * (1 - smooth(120, 156, age)); }
  }
}
