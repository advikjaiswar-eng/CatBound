import * as THREE from 'three';
import { shared } from '../assets/materials';
import { craft, type CraftMaterial } from '../assets/craft';
import { clamp, damp, lerp, Rng, smooth, TAU } from '../core/math';
import type { Sim } from '../core/sim';
import { Kit, kitModel } from '../world/kit';
import type { PlaceView } from '../world/place';
import { valueNoise as vn } from '../world/terrain';
import { Moth, type Actors } from './actors';
import { FOLD, MOOR, STEP_OFF, type Crossing } from './crossing';
import { SeaView } from './seaView';
import type { Story } from './story';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
/** Where each of them sits, in the boat. */
const SEAT = V(0, 0.36, -0.5), BOW = V(-0.12, 0.71, 1.3), LOCK = V(0.84, 0.72, 0.02), SHAFT = 2.55;
const PAPER = 0xfff3da;
/** Three states of the same sheet. */
const sheet = () => { const g = new THREE.PlaneGeometry(0.34, 0.34).rotateX(-Math.PI / 2); return g; };
const flat = (pts: number[]) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); g.computeVertexNormals(); return g; };
const triangle = () => flat([-0.24, 0, 0, 0.24, 0, 0, 0, 0.24, 0.015, 0.24, 0, 0.03, -0.24, 0, 0.03, 0, 0.24, 0.015]);
const paperBoat = () => {
  // Pointed at both ends, open along the top, with the peak of the sheet standing up in the middle.
  const L = 0.27, W = 0.085, H = 0.1, p: number[] = [], tri = (...q: number[][]) => { for (const v of q) p.push(...v); };
  for (const s of [-1, 1]) { const a = [0, 0, -L * 0.45], b = [0, 0, L * 0.45], c = [0, H * 1.35, L], d = [0, H * 1.35, -L], m = [s * W, H * 0.92, 0]; if (s > 0) { tri(a, m, b); tri(b, m, c); tri(d, m, a); } else { tri(a, b, m); tri(b, c, m); tri(d, a, m); } }
  tri([0, 0.03, -L * 0.52], [0, 0.03, L * 0.52], [0, H * 2.35, 0]); return flat(p);
};
interface Afloat { o: THREE.Mesh; x: number; z: number; vx: number; vz: number; yaw: number; spin: number; age: number }

/** Two small somethings, seen through moving water. Drawn as light and never as a shape with an edge. */
const paleMat = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, uniforms: { uTime: shared.uTime, uK: { value: 0 }, uP: { value: 0 } },
  vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `varying vec2 vU; uniform float uTime, uK, uP;
    float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
    float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
    void main(){
      float s = vU.y * 2.0 - 1.0, wob = (n(vec2(vU.y * 7.0 + uTime * 0.9, uTime * 0.7 + uP)) - 0.5) * 0.16, x = (vU.x * 2.0 - 1.0) - 0.2 * sin(s * 3.2 - uTime * 6.5 + uP) * smoothstep(0.55, -0.9, s) + wob, y = s + (n(vU.yx * 6.0 + uTime) - 0.5) * 0.05;
      float body = 1.0 - smoothstep(0.25, 1.05, length(vec2(x / 0.33, (y - 0.12) / 0.46))), head = 1.0 - smoothstep(0.3, 1.05, length(vec2(x / 0.28, (y - 0.62) / 0.25)));
      float tail = (1.0 - smoothstep(0.03, 0.1, abs(x))) * smoothstep(-0.95, -0.7, y) * smoothstep(-0.1, -0.35, y) * 0.8, kick = sin(uTime * 6.5 + uP), limb = 0.0;
      for (int i = 0; i < 2; i++) { float k = i == 0 ? 1.0 : -1.0; limb = max(limb, 1.0 - smoothstep(0.4, 1.0, length(vec2((x - k * 0.33) / 0.15, (y - 0.32 - 0.12 * kick * k) / 0.08)))); limb = max(limb, 1.0 - smoothstep(0.4, 1.0, length(vec2((x - k * 0.24) / 0.1, (y + 0.24 + 0.1 * kick * k) / 0.12)))); }
      float a = max(max(body, head), max(tail, limb * 0.8)); a *= 0.62 + 0.5 * n(vec2(vU.x * 5.0, vU.y * 9.0) + uTime * 0.8);
      gl_FragColor = vec4(vec3(0.80, 0.95, 0.96), clamp(a, 0.0, 1.0) * uK * 0.5);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});

/** The rowing boat, everyone in it, and what the player sees from just behind. */
export class CrossingView {
  private readonly boat = new THREE.Group(); private readonly oars: THREE.Mesh[] = []; private readonly wake: THREE.Mesh; private readonly rings: { o: THREE.Mesh; t: number }[] = []; private ring = 0;
  readonly sea: SeaView; private jolt = 0;
  readonly moth: Moth; private readonly mothAt = V(); private readonly pages: THREE.Mesh[]; private readonly afloat: Afloat[] = []; private readonly paper: THREE.MeshLambertMaterial;
  private readonly pale: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>[] = [];
  private readonly eye = V(); private readonly gaze = V(); private readonly from = V(); private readonly fromLook = V(); private turn = 0; private lift = 0; private turned = 9; private near = 0; private fov = 50; private stage = 0; private busy = 0; private wet = [false, false];
  private was: Crossing | null = null; private readonly solid: CraftMaterial;
  /** Black, once it is over, going away again. */ private after = 0;
  readonly hero = V(); heroYaw = 0;

  constructor(private readonly scene: THREE.Scene, private readonly sim: Sim, private readonly story: Story, private readonly place: PlaceView, private readonly actors: Actors) {
    this.sea = new SeaView(scene, place); this.solid = craft(); const add = (g: THREE.BufferGeometry, to: THREE.Object3D) => { const m = new THREE.Mesh(g, this.solid); m.castShadow = m.receiveShadow = true; to.add(m); return m; };
    add(kitModel('skiff')!.solid, this.boat);
    for (let i = 0; i < 2; i++) { const k = new Kit(new Rng(40 + i)); k.pole([0, 0, -0.1], [0, 0, SHAFT - 0.5], 0.032, 0xdcb68c, 'wood', 0.8); k.box(0.17, 0.035, 0.66, 0xe8d3ae, 'wood', { p: [0, 0, SHAFT - 0.22], wonk: 0.01 }); k.cyl(0.05, 0.05, 0.12, 0x7a5a48, 'leather', { p: [0, 0, 0.72], r: [Math.PI / 2, 0, 0] }); this.oars.push(add(k.done().solid, this.boat)); }
    this.moth = new Moth('flicker'); this.moth.flying = 0; this.moth.root.visible = false; scene.add(this.moth.root);
    this.paper = new THREE.MeshLambertMaterial({ color: PAPER, side: THREE.DoubleSide, emissive: PAPER, emissiveIntensity: 0.16 }); this.pages = [sheet(), triangle(), paperBoat()].map((g) => { const m = new THREE.Mesh(g, this.paper); m.visible = false; m.castShadow = true; scene.add(m); return m; });
    for (let i = 0; i < 2; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 2.55).rotateX(-Math.PI / 2).rotateY(Math.PI), paleMat()); m.material.uniforms.uP!.value = i * 2.1; m.renderOrder = 2; m.visible = false; this.pale.push(m); scene.add(m); }
    // Water that has been disturbed.
    const ringMat = () => new THREE.MeshBasicMaterial({ color: 0xffe9d4, transparent: true, opacity: 0, depthWrite: false }); for (let i = 0; i < 12; i++) { const o = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 36).rotateX(-Math.PI / 2), ringMat()); o.renderOrder = 2; o.visible = false; this.rings.push({ o, t: 9 }); scene.add(o); }
    this.wake = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 11, 1, 1).rotateX(-Math.PI / 2).translate(0, 0, -5.1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: shared.uTime, uK: { value: 0 } }, vertexShader: 'varying vec2 vU; varying vec3 vW; void main(){ vU = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `varying vec2 vU; varying vec3 vW; uniform float uTime, uK; float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
        void main(){ float b = vU.y, x = abs(vU.x - 0.5) * 2.0, arm = 0.26 + 0.62 * b, e = exp(-pow((x - arm) / (0.05 + 0.1 * b), 2.0)), mid = exp(-pow(x / (0.16 + 0.1 * b), 2.0)) * 0.7 * exp(-b * 3.0); float a = (e * 0.55 + mid) * smoothstep(0.34, 0.72, n(vW.xz * 2.2) * 0.6 + n(vW.xz * 5.1 + uTime * 0.6) * 0.4) * pow(1.0 - b, 1.5) * smoothstep(0.0, 0.05, b) * uK; gl_FragColor = vec4(1.0, 0.93, 0.86, a * 0.7);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` })); this.wake.renderOrder = 2; this.wake.visible = false; scene.add(this.wake);
    // Keeps the sea out of her: it is drawn everywhere, and she sits below the top of it.
    const lid = new THREE.Shape(); for (let i = 0; i <= 40; i++) { const u = i / 40, w = 0.86 * (1 - Math.abs(u * 2 - 1) ** 2.4) ** 0.8; if (i) lid.lineTo(w, 1.98 - u * 3.96); else lid.moveTo(w, 1.98); } for (let i = 40; i >= 0; i--) { const u = i / 40; lid.lineTo(-0.86 * (1 - Math.abs(u * 2 - 1) ** 2.4) ** 0.8, 1.98 - u * 3.96); }
    const dry = new THREE.Mesh(new THREE.ShapeGeometry(lid).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, colorWrite: false, side: THREE.DoubleSide })); dry.position.y = 0.46; dry.renderOrder = 0.5; this.boat.add(dry);
    this.boat.rotation.order = 'YXZ'; scene.add(this.boat); this.boat.traverse((o) => { o.frustumCulled = false; });
  }
  get cross() { return this.story.cross; }
  get dark() { return this.cross ? this.cross.dark : this.after; }

  /** Where the boat is and how she sits in the water. Before anything that rides in her. */
  update(dt: number, alpha: number) {
    const c = this.cross, p = this.sim.player, P = this.place;
    if (c && !this.was) this.begin(); if (!c && this.was) this.end(); this.was = c; this.after = Math.max(0, this.after - dt / 1.3);
    P.trip = clamp(P.trip + (c ? dt / 7 : this.story.climb || this.story.summit ? 9 : -1), 0, 1); P.shade = c ? smooth(0.4, 0.62, c.along) : this.story.climb || this.story.summit ? 1 : 0; this.jolt *= Math.exp(-dt * 5);
    const x = c ? lerp(c.px, c.x, alpha) : MOOR.x, z = c ? lerp(c.pz, c.z, alpha) : MOOR.z, yaw = c ? lerp(c.pyaw, c.yaw, alpha) : 0.12, t = shared.uTime.value; P.boat = c ? { x, z } : null;
    const deep = smooth(34, 46, z), h = (dx: number, dz: number) => P.swell(x + dx, z + dz) * lerp(0.3, 1, deep) + (c ? this.sea.lift(c, z + dz) : 0), s = Math.sin(yaw), k = Math.cos(yaw), rows = c ? c.pull * Math.sin((c.stroke % 1) * TAU - 0.6) : 0;
    this.boat.position.set(x, P.level - 0.2 + (h(0, 0) + h(s * 1.5, k * 1.5) + h(-s * 1.5, -k * 1.5)) / 3 + 0.012 * Math.sin(t * 1.7), z);
    this.boat.rotation.set(Math.atan2(h(-s * 1.5, -k * 1.5) - h(s * 1.5, k * 1.5), 3) - 0.018 * rows, yaw, Math.atan2(h(-k, s) - h(k, -s), 2) * -0.8 + 0.02 * Math.sin(t * 1.1) + (c ? this.jolt * 0.3 * Math.sin(c.hurt * 17) - 0.16 * c.blowing * c.gustDir + (c.swing >= 0 ? 0.08 * c.swingSide * Math.sin(Math.min(1, c.swing / 0.4) * Math.PI) * -1 : 0) : 0)); this.boat.updateMatrixWorld(true);
    if (!c) return;
    // Off the quay and onto the middle seat, in one go.
    const j = clamp((c.age - 0.25) / 0.85, 0, 1), seat = this.at.copy(SEAT).applyMatrix4(this.boat.matrixWorld), g = this.sim.terrain.heightAt(STEP_OFF.x, STEP_OFF.z), e = smooth(0, 1, j);
    this.hero.set(lerp(STEP_OFF.x, seat.x, e), lerp(g, seat.y, j) + 1.15 * Math.sin(j * Math.PI) * (1 - j * 0.35), lerp(STEP_OFF.z, seat.z, e)); this.heroYaw = lerp(Math.atan2(MOOR.x - STEP_OFF.x, MOOR.z - STEP_OFF.z), yaw, e);
    p.pos.x = p.prev.x = this.hero.x; p.pos.y = p.prev.y = this.hero.y; p.pos.z = p.prev.z = this.hero.z; p.yaw = p.prevYaw = this.heroYaw;
    const w = this.actors.wick; if (j < 1) w.play(j > 0.02 ? 'hop' : 'none'); else { w.play('row'); w.t = c.stroke - dt; w.mind = c.pull; }
  }
  private readonly at = V(); private readonly q = V(); private readonly r = V();

  private begin() { this.sea.begin(this.cross!); this.stage = 0; this.turn = this.lift = 0; this.turned = 9; this.near = 0; this.actors.aboard = true; this.moth.root.visible = true; this.mothAt.copy(this.actors.flicker.root.position); this.moth.flying = 1; this.moth.acting.play('none'); for (const a of this.afloat) this.scene.remove(a.o); this.afloat.length = 0; }
  private end() { this.sea.end(); this.actors.aboard = false; this.actors.wick.play('none'); this.moth.root.visible = this.wake.visible = false; for (const m of [...this.pages, ...this.pale]) m.visible = false; for (const r of this.rings) { r.t = 9; r.o.visible = false; } for (const a of this.afloat) this.scene.remove(a.o); this.afloat.length = 0; this.after = 1; }

  /** Everything that moves by itself. After Wick has been posed, so the oars can go to the paws. */
  play(dt: number, time: number, paws: readonly THREE.Object3D[], camera: THREE.Camera) {
    const c = this.cross; if (!c) { const rest = [V(0.3, 0.62, -0.95), V(-0.3, 0.62, -0.95)]; this.oars.forEach((o, i) => { o.position.copy(rest[i]!); o.rotation.set(0.02, i ? -0.07 : 0.07, i ? 0.3 : -0.3); }); return; }
    // --- oars: the paw at one end, the lock in the middle, and the blade wherever that leaves it ---
    const inv = this.r, lit = smooth(1.2, 1.7, c.age);
    this.oars.forEach((o, i) => {
      const side = i ? -1 : 1, lock = this.q.set(LOCK.x * side, LOCK.y, LOCK.z); paws[i]!.getWorldPosition(this.at); this.boat.worldToLocal(this.at); inv.set(0.3 * side, 0.62, -0.95).lerp(this.at, lit); o.position.copy(inv); const d = lock.sub(inv); if (lit < 1) d.lerp(V(0.07 * side, 0, 1), 1 - lit);
      // Used as a club, it comes out of the water, back, and round flat.
      const club = c.swing >= 0 && c.swingSide === side ? smooth(0, 0.07, c.swing) * (1 - smooth(0.36, 0.5, c.swing)) : 0; if (club > 0) { const s = smooth(0.06, 0.3, c.swing), a = lerp(-0.5, 2.3, s); d.normalize().lerp(this.from2.set(Math.sin(a) * side, lerp(0.42, 0.06, s), Math.cos(a) * 0.9), club); }
      o.quaternion.setFromUnitVectors(V(0, 0, 1), d.normalize());
      const tip = this.at.set(0, 0, SHAFT).applyQuaternion(o.quaternion).add(o.position).applyMatrix4(this.boat.matrixWorld), surface = this.place.level + this.place.swell(tip.x, tip.z), low = tip.y < surface + 0.02;
      if (low !== this.wet[i]) { this.wet[i] = low; if (c.phase !== 'board') this.ripple(tip.x, tip.z); }
    });
    for (const r of this.rings) { r.t += dt; const k = r.t / 2.4; r.o.visible = k < 1; if (k < 1) { const s = 0.1 + 0.72 * k ** 0.7; r.o.scale.set(s, 1, s); r.o.position.y = this.place.level + this.place.swell(r.o.position.x, r.o.position.z) + 0.025; (r.o.material as THREE.MeshBasicMaterial).opacity = 0.26 * (1 - k) ** 1.6; } }
    const v = Math.hypot(c.vx, c.vz); this.wake.visible = v > 0.2; this.wake.position.set(this.boat.position.x, this.place.level + 0.05 + this.place.swell(this.boat.position.x, this.boat.position.z), this.boat.position.z); this.wake.rotation.y = c.yaw; (this.wake.material as THREE.ShaderMaterial).uniforms.uK!.value = clamp(v / 3.2, 0, 1);
    this.flicker(dt, time, c); this.papers(dt, time); this.under(c); this.sea.update(dt, time, c, this.boat.position, camera); if (c.swing >= 0.13 && c.swing - dt < 0.13) this.sea.splash(this.boat.position.x + c.swingSide * 2.3 * Math.cos(c.yaw), this.place.level + this.sea.lift(c, c.z), this.boat.position.z - c.swingSide * 2.3 * Math.sin(c.yaw), 7);
  }
  private readonly from2 = V();
  /** Knocked. */
  bump(k: number) { this.jolt = Math.max(this.jolt, k); const b = this.boat.position; this.sea.splash(b.x, b.y + 0.4, b.z + 1.2, Math.round(16 * k)); }
  private ripple(x: number, z: number) { const r = this.rings[this.ring++ % this.rings.length]!; r.t = 0; r.o.position.x = x; r.o.position.z = z; }

  private flicker(dt: number, time: number, c: Crossing) {
    const m = this.moth, home = this.at.copy(BOW).applyMatrix4(this.boat.matrixWorld), sit = smooth(1.1, 2.4, c.age), hush = c.heard >= 0 && c.heard < 9;
    if (sit < 1) { this.mothAt.lerp(this.q.copy(home).addScaledVector(UP, 0.5 * (1 - sit)), damp(5, dt)); m.flying = 1 - sit; } else { this.mothAt.copy(home); m.flying = 0; }
    m.root.position.copy(this.mothAt);
    // Side on to the light, over the water she is about to use. When she hears it, she turns to the rock.
    const a = m.acting, face = c.yaw + (hush ? 0.35 : c.paper === 'set' || c.paper === 'watch' ? -1.75 : -1.3); if (hush && c.heard > 0.5 && c.heard < 5.5) a.play('up'); else if (hush && c.heard >= 5.5) a.play('down');
    else if (c.under >= 0 && c.under < 5) a.play('down'); else if (c.paper === 'fold') a.play(c.paperT % 1.8 < 1.3 ? 'write' : 'offer'); else if (c.paper === 'set') a.play('reach'); else if (c.paper === 'watch') a.play('down'); else if (c.phase === 'land') a.play('up'); else a.play('none');
    const look = this.q.set(this.mothAt.x + Math.sin(face) * 4, this.mothAt.y, this.mothAt.z + Math.cos(face) * 4); m.update(dt, time, look, face, false, 6);
    // --- the sheet in her hands ---
    const f = c.paper === 'fold' ? c.paperT / FOLD.make : -1, set = c.paper === 'set' ? clamp(c.paperT / FOLD.set, 0, 1) : -1, n = f < 0 ? (set >= 0 && set < 1 ? 2 : -1) : f < 0.36 ? 0 : f < 0.72 ? 1 : 2; if (n !== this.stage && f > 0) this.folded = true; this.stage = n;
    this.pages.forEach((p, i) => {
      p.visible = i === n; if (i !== n) return; const yaw = m.root.rotation.y, hx = Math.sin(yaw), hz = Math.cos(yaw), edge = f < 0 ? 1 : Math.min(1, Math.abs(f - (n ? n * 0.36 : -1)) / 0.045, Math.abs(f - (n + 1) * 0.36) / 0.045);
      p.position.set(this.mothAt.x + hx * 0.27, this.mothAt.y + 0.3 + 0.012 * Math.sin(time * 9), this.mothAt.z + hz * 0.27); p.rotation.set(n === 0 ? 0.45 : 0, yaw + (n === 2 ? Math.PI / 2 : 0), 0.05 * Math.sin(time * 5)); p.scale.set(0.95, (n === 0 ? 1 : 0.95) * Math.max(0.05, edge), n === 0 ? 0.95 * Math.max(0.05, edge) : 0.95);
      if (set >= 0) { const to = this.r.copy(p.position).addScaledVector(this.q.set(hx, 0, hz), 0.62); to.y = this.place.level + this.place.swell(to.x, to.z); const e = smooth(0, 1, set); p.position.lerp(to, e); p.scale.setScalar(0.95 + 0.25 * e); }
    });
  }
  /** A crease has just been made. */ folded = false;
  launch() {
    const c = this.cross; if (!c) return; if (this.afloat.length > 9) this.scene.remove(this.afloat.shift()!.o); const o = this.pages[2]!.clone(); o.visible = true; o.scale.setScalar(1.2); this.scene.add(o);
    this.afloat.push({ o, x: this.pages[2]!.position.x, z: this.pages[2]!.position.z, vx: c.vx - 0.3, vz: c.vz * 0.96, yaw: this.pages[2]!.rotation.y, spin: 0.25, age: 0 }); this.ripple(o.position.x, o.position.z);
  }
  /** Nobody steers these. */
  private papers(dt: number, time: number) {
    for (const a of this.afloat) {
      a.age += dt; const k = damp(0.24, dt); a.vx += (-0.08 + 0.16 * (vn(a.age * 0.3, a.x) - 0.5) - a.vx) * k; a.vz += (0.5 - a.vz) * k; a.x += a.vx * dt; a.z += a.vz * dt; a.yaw += a.spin * dt * (0.4 + vn(a.age * 0.4, 3));
      const P = this.place, h = P.swell(a.x, a.z); a.o.position.set(a.x, P.level + h - 0.015, a.z); a.o.rotation.set((P.swell(a.x, a.z - 0.3) - P.swell(a.x, a.z + 0.3)) * 1.2 + 0.05 * Math.sin(time * 2.1 + a.x), a.yaw, 0.09 * Math.sin(time * 1.6 + a.z));
    }
  }
  private under(c: Crossing) {
    const u = c.under, on = u >= 0 && u < 6.7;
    this.pale.forEach((m, i) => {
      m.visible = on; if (!on) return; const t = u - i * 0.18, y = c.yaw - 0.42 + 0.08 * Math.sin(t * 1.1 + i), run = lerp(-3.9, 7, clamp(t / 6.4, 0, 1)), side = 0.78 * (i ? 1 : -1) * (1 - 0.35 * smooth(1.5, 3.5, t)) + 0.1 * Math.sin(t * 2.3 + i), sx = Math.sin(y), sz = Math.cos(y);
      // They come up from behind, go under the keel together, and are gone.
      const X = this.boat.position.x + sx * run + sz * side, Z = this.boat.position.z + sz * run - sx * side; m.position.set(X, this.place.level + this.place.swell(X, Z) + 0.02, Z); m.rotation.y = y; m.scale.setScalar(i ? 0.86 : 0.98); m.material.uniforms.uK!.value = 1.25 * smooth(0, 0.9, t) * (1 - smooth(5, 6.4, t));
    });
  }

  /** From behind and a little above. It can be turned to look back, and comes round again by itself. */
  camera(dt: number, cam: THREE.PerspectiveCamera, lookX: number, lookY: number) {
    const c = this.cross; if (!c) return; if (c.age < 0.05 && this.near === 0) { this.from.copy(cam.position); this.fromLook.set(0, 0, -1).applyQuaternion(cam.quaternion).multiplyScalar(6).add(cam.position); }
    if (Math.abs(lookX) + Math.abs(lookY) > 0.0005) this.turned = 0; else this.turned += dt; this.turn = Math.atan2(Math.sin(this.turn - lookX), Math.cos(this.turn - lookX)); this.lift = clamp(this.lift + lookY, -0.25, 0.6); if (this.turned > 2.6) { const k = damp(0.9, dt); this.turn -= this.turn * k; this.lift -= this.lift * k; }
    this.near += (1 - this.near) * damp(20, dt);
    const b = this.boat.position, k = c.along, big = smooth(0.2, 0.97, k), dip = c.under >= 0 ? smooth(0, 1, c.under) * (1 - smooth(5.2, 7, c.under)) : 0, set = c.paper === 'set' ? smooth(0, 0.8, c.paperT) : c.paper === 'watch' ? 1 - smooth(1.6, FOLD.watch, c.paperT) : 0, busy = c.paper === 'fold' ? smooth(0, 1.6, c.paperT) : c.paper === 'set' ? 1 : c.paper === 'watch' ? 1 - smooth(2, FOLD.watch, c.paperT) : 0; this.busy += (busy - this.busy) * damp(4, dt); const w = this.busy
    const yaw = c.yaw * 0.45 + this.turn - 0.05 + 0.34 * w, far = 5.3 - 1.0 * w + 0.5 * dip + 0.8 * big, up = 2.75 + this.lift * 4 + 1.9 * dip - 0.35 * w - 0.75 * big, land = c.phase === 'land' || c.phase === 'dark' ? smooth(0, 4.5, c.phase === 'dark' ? 9 : c.t) : 0, look = 1 - smooth(0.5, 1.6, Math.abs(this.turn));
    this.eye.set(b.x - Math.sin(yaw) * far - Math.cos(yaw) * 1.7, Math.max(b.y + 0.7, b.y + up), b.z - Math.cos(yaw) * far + Math.sin(yaw) * 1.7);
    this.gaze.set(b.x + Math.sin(yaw) * lerp(4, 0.8, dip) - 0.5 * Math.cos(yaw) * (1 - dip), b.y + 1.15 - 0.9 * dip - 0.35 * set + look * (1.5 * big + 5.2 * land), b.z + Math.cos(yaw) * lerp(4, 0.8, dip));
    const e = smooth(0.1, 2.4, c.age); this.eye.lerpVectors(this.from, this.eye, e); this.gaze.lerpVectors(this.fromLook, this.gaze, e); cam.position.copy(this.eye); if (this.jolt > 0.02) { cam.position.x += this.jolt * 0.16 * Math.sin(c.age * 61); cam.position.y += this.jolt * 0.12 * Math.sin(c.age * 47); } cam.lookAt(this.gaze); this.fov = 50 + 4 * big; if (Math.abs(cam.fov - this.fov) > 0.01) { cam.fov = this.fov; cam.updateProjectionMatrix(); }
  }
}
