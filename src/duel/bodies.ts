import * as THREE from 'three';
import { WEAPON_IDS, type WeaponId } from '../data/weapons';
import { assets, node } from '../assets/registry';
import { personalise } from '../assets/materials';
import { craft, fur, furMesh, LAYER, type CraftMaterial, type CraftOptions } from '../assets/craft';
import { Shape } from '../assets/shape';
import { softDisc } from '../assets/soft';
import { angleDelta, clamp, damp, lerp, smooth } from '../core/math';
import { stirAt, wind } from './air';
import { Moth as Flicker } from '../story/actors';
import { Chain, Ribbon, Tube } from '../player/cloth';
import { Drape, Tunic } from '../player/drape';
import { Limb, type LimbLook } from '../player/limb';
import type { Duel, Keeper, Wick } from './duel';
import type { Loose } from './ending';
import { TALE, type Tale } from './tale';
import type { Foot } from './feet';
import { KEEPER } from './keeper';
import { mix, REST, type Pose } from './pose';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** Turns the fight's numbers into a body. Both ticks either side of now are kept, so it moves on every frame a screen can show. */
abstract class Figure {
  readonly root = new THREE.Group(); readonly tip = V(); readonly base = V(); protected readonly p: Pose = { ...REST }; protected x = 0; protected z = 0; protected yaw = 0;
  private readonly steps = [0, 1].map(() => ({ a: V(), b: V(), ya: 0, yb: 0 })); protected readonly foot = [V(), V()]; protected readonly footYaw = [0, 0];
  protected readonly m = new THREE.Matrix4(); protected readonly a = V(); protected readonly b = V(); protected readonly c = V(); protected readonly d = V();
  readonly hand = V(); readonly dir = V(); readonly thin = V(); private readonly blob: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  protected speedX = 0; protected speedZ = 0; protected readonly air = { x: 0, z: 0 };
  constructor(scene: THREE.Scene, protected readonly who: Wick | Keeper, blob: number) {
    this.blob = new THREE.Mesh(new THREE.PlaneGeometry(blob, blob).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: softDisc(), color: 0x14110e, transparent: true, opacity: 0.45, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    this.blob.position.y = 0.012; scene.add(this.root, this.blob);
  }
  /** After every tick. */
  tick(fresh = false) {
    [this.who.feet.l, this.who.feet.r].forEach((f: Foot, i) => { const s = this.steps[i]!; s.a.copy(s.b); s.ya = s.yb; s.b.set(f.x, f.y, f.z); if (f.up || fresh) s.yb += angleDelta(s.yb, this.who.yaw) * (fresh ? 1 : 0.35); if (fresh) { s.a.copy(s.b); s.ya = s.yb; } });
  }
  protected blend(k: number, dt: number) {
    const w = this.who, p = this.p, ox = this.x, oz = this.z; mix(p, w.was, w.pose, k); this.x = lerp(w.px, w.x, k); this.z = lerp(w.pz, w.z, k); this.yaw = w.pyaw + angleDelta(w.pyaw, w.yaw) * k;
    if (dt > 0) { const q = damp(12, dt); this.speedX += ((this.x - ox) / dt - this.speedX) * q; this.speedZ += ((this.z - oz) / dt - this.speedZ) * q; }
    const up = lerp(w.oy, w.y, k); this.root.position.set(this.x, up, this.z); this.blob.material.opacity = 0.45 / (1 + up * 1.1); this.blob.scale.setScalar(1 + up * 0.35); this.root.rotation.y = this.yaw; this.blob.position.x = this.x; this.blob.position.z = this.z;
    // Feet are kept in the world; the body turns over them.
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    this.steps.forEach((f, i) => { const o = this.foot[i]!; o.lerpVectors(f.a, f.b, k); const x = o.x - this.x, z = o.z - this.z; o.set(c * x - s * z, o.y, s * x + c * z); this.footYaw[i] = angleDelta(this.yaw, f.ya + angleDelta(f.ya, f.yb) * k); });
    this.hand.set(p.px + Math.sin(p.ga) * p.gr, p.py + p.gy, p.pz + Math.cos(p.ga) * p.gr);
    const cb = Math.cos(p.be), sb = Math.sin(p.be), sa = Math.sin(p.ba), ca = Math.cos(p.ba), e = p.edge * Math.PI * 0.5, ce = Math.cos(e), se = Math.sin(e);
    this.dir.set(sa * cb, sb, ca * cb); this.thin.set(-sb * sa * ce + ca * se, cb * ce, -sb * ca * ce - sa * se);
  }
  /** No shadow under somebody who is not there. */ protected fade(gone: boolean) { this.blob.visible = !gone; }
  protected hold(o: THREE.Object3D, at = this.hand) { o.position.copy(at); const y = this.dir, z = this.thin, x = this.c.crossVectors(y, z); o.quaternion.setFromRotationMatrix(this.m.makeBasis(x, y, z)); }
}

const COAT = new THREE.Color(0x5e6c9c), BAR = new THREE.Color(0x2c3460), LINEN = new THREE.Color(0x2f9c8c), HEM = new THREE.Color(0x1d6b6c), MADDER = new THREE.Color(0xf0822e), MADDER_WORN = new THREE.Color(0xd0601f);

/** How much of a parry's glow each weapon takes. A blade is thin and a hammer is as big as his head, so the same light on both would be a blank white barrel. */
const HOT: Record<WeaponId, number> = { sword: 1, claws: 0.7, hammer: 0.07, staff: 0.35 };

/** The same cat as in the story, moved by the fight's own poses. */
export class WickView extends Figure {
  private readonly n: Record<string, THREE.Object3D>; /** All four of his weapons, and the claws' other half. Only what he is holding is drawn. */ readonly arms: Record<WeaponId, THREE.Object3D>; readonly pair: THREE.Object3D; readonly rack = new THREE.Group(); /** Where his left paw is, in the world. */ readonly left = V(); readonly right = V(); /** The points of the left claw. */ readonly tipL = V(); readonly baseL = V(); get sword() { return this.arms[this.me.arm.id]; } private readonly limbs: { limb: Limb; from: THREE.Vector3; hand: boolean; to: THREE.Object3D }[] = [];
  private readonly tail: Tube; private readonly scarf: Ribbon[]; private readonly fx: ReturnType<typeof personalise>[]; private readonly mine: CraftMaterial[] = []; private readonly tunic: Tunic; private blink = 2; /** White for an instant when struck. */ flash = 0; /** The blade, hot from a parry: 1 for a sharp one. Set `spark`, and it lights on the frame the two are drawn touching. */ private glow = 0; spark = 0; /** His coat is round him: no tail, no weapon, no loose ends. */ wrapped = false; get lean() { return this.p.lean; } private aged = false;
  constructor(scene: THREE.Scene, private readonly me: Wick) {
    super(scene, me, 1.25); const model = assets.create('hero'); this.arms = Object.fromEntries(WEAPON_IDS.map((id) => [id, assets.create(id)])) as Record<WeaponId, THREE.Object3D>; this.pair = assets.create('claws'); this.rack.add(...Object.values(this.arms), this.pair); this.fx = [personalise(model, false), personalise(this.rack, false)];
    this.n = Object.fromEntries(['body', 'torso', 'head', 'eyes', 'earL', 'earR', 'handL', 'handR', 'footL', 'footR'].map((k) => [k, node(model, k)]));
    model.add(this.rack); this.root.add(model); const keep = (m: CraftMaterial) => { this.mine.push(m); return m; };
    const skin = keep(craft({ rest: true })), hair = keep(fur(0.022, 0.4, true)), c = new THREE.Color(), bars = (t: number, k: number) => c.copy(COAT).lerp(BAR, smooth(0.1, 0.6, Math.sin(t * k)) * 0.8);
    const furry = (m: THREE.Mesh) => { const h = furMesh(m, hair); h.frustumCulled = false; m.add(h); };
    const sleeve: LimbLook = { r0: 0.074, r1: 0.05, bend: 0.4, pole: V(0, -0.35, -0.9), layer: (t) => (t < 0.62 ? LAYER.linen : LAYER.fur), colors: (t) => (t < 0.62 ? c.copy(LINEN).lerp(HEM, smooth(0.4, 0.62, t) * 0.8).multiplyScalar(0.92 + 0.08 * Math.cos(t * 26)) : bars(t, 40)) };
    const leg: LimbLook = { r0: 0.09, tuck: 0.5, r1: 0.058, bend: 0.36, pole: V(0, 0.15, 0.95), layer: () => LAYER.fur, colors: (t) => bars(t, 22) };
    for (const [from, to, look] of [[V(0.17, 0.66, 0), 'handL', sleeve], [V(-0.17, 0.66, 0), 'handR', sleeve], [V(0.08, 0.36, 0), 'footL', leg], [V(-0.08, 0.36, 0), 'footR', leg]] as const) { const limb = new Limb(look, skin); if (look === leg) furry(limb.mesh); model.add(limb.mesh); this.limbs.push({ limb, from, hand: look === sleeve, to: this.n[to]! }); }
    this.tunic = new Tunic(this.n.body!, this.n.torso as THREE.Mesh, this.limbs.flatMap((l) => (l.hand ? [] : l.limb))); keep(this.tunic.material);
    this.tail = new Tube(new Chain(12, 0.075, 2.1), (t) => lerp(0.046, 0.05, t) * (t > 0.99 ? 0.3 : t > 0.9 ? 0.8 : 1), skin, (t) => (t > 0.86 ? c.copy(BAR) : bars(t, 34)), [LAYER.fur / 16, 0.95, 0, 0.9]); furry(this.tail.mesh);
    const cloth = keep(craft({ rest: true, doubleSide: true })), dye = (t: number) => c.copy(MADDER).lerp(MADDER_WORN, 0.35 + 0.65 * t), w: [number, number, number, number] = [LAYER.knit / 16, 1, 0, 1];
    this.scarf = [new Ribbon(new Chain(10, 0.1, 0.25), 0.15, cloth, dye, w), new Ribbon(new Chain(7, 0.095, 0.25), 0.13, cloth, dye, w)];
    scene.add(this.tail.mesh, ...this.scarf.map((s) => s.mesh));
  }
  override tick(fresh = false) { super.tick(fresh); this.aged = this.spark > 0; }
  update(k: number, dt: number, time: number) {
    this.blend(k, dt); const p = this.p, n = this.n, body = n.body!, hip = 0.36, sy = 1 + p.sq;
    body.rotation.set(p.lean, p.twist, p.tip); body.scale.set(1 / Math.sqrt(sy), sy, 1 / Math.sqrt(sy)); this.b.set(0, hip, 0).applyEuler(body.rotation);
    body.position.set(p.px - this.b.x, p.py + hip - this.b.y, p.pz - this.b.z);
    // The head stays with the fight, whatever the chest is doing.
    n.head!.rotation.set(p.hx - p.lean * 0.45, p.hy - p.twist * 0.1, -p.tip * 0.5);
    this.blink -= dt; if (this.blink < 0) this.blink = 1.8 + Math.random() * 2.8; n.eyes!.scale.y = this.blink < 0.09 && this.me.state === 'move' ? 0.12 : clamp(p.eye, 0.12, 1);
    for (const [e, s] of [[n.earL!, -1], [n.earR!, 1]] as const) e.rotation.set(-0.12 + p.ear * 0.6, 0, s * (0.12 + Math.max(0, p.ear) * 0.45));
    for (const id of WEAPON_IDS) this.arms[id].visible = id === this.me.arm.id; this.hold(this.sword); n.handR!.position.copy(this.hand);
    n.handL!.position.set(p.px + Math.sin(p.la) * p.lr, p.py + p.ly, p.pz + Math.cos(p.la) * p.lr).lerp(this.a.copy(this.hand).addScaledVector(this.dir, -0.12), clamp(p.two, 0, 1));
    // The left claw is the right one in a mirror.
    if ((this.pair.visible = this.me.arm.id === 'claws')) { const x = this.dir.x, tx = this.thin.x, tz = this.thin.z, ty = this.thin.y; this.dir.x = -x; this.thin.set(tx, -ty, -tz); this.hold(this.pair, n.handL!.position); this.dir.x = x; this.thin.set(tx, ty, tz); }
    n.footL!.position.copy(this.foot[0]!); n.footR!.position.copy(this.foot[1]!); n.footL!.rotation.y = this.footYaw[0]!; n.footR!.rotation.y = this.footYaw[1]!;
    this.tail.mesh.visible = this.rack.visible = !this.wrapped; for (const s of this.scarf) s.mesh.visible = !this.wrapped; body.updateMatrix();
    for (const l of this.limbs) {
      const from = this.a.copy(l.from).applyMatrix4(body.matrix), to = this.b.copy(l.to.position); to.y += l.hand ? 0.05 : 0.12;
      if (l.hand) to.addScaledVector(this.c.copy(to).sub(from).normalize(), 0.01); else to.z -= 0.025; l.limb.update(from, to);
    }
    this.tunic.update();
    this.root.updateMatrixWorld(true); const reach = this.me.arm.blade; this.tip.set(0, reach[1], 0); this.sword.localToWorld(this.tip); this.base.set(0, reach[0], 0); this.sword.localToWorld(this.base); this.root.localToWorld(this.left.copy(n.handL!.position)); this.root.localToWorld(this.right.copy(n.handR!.position)); this.pair.localToWorld(this.tipL.set(0, reach[1], 0)); this.pair.localToWorld(this.baseL.set(0, reach[0], 0));
    // Cloth follows, always a little late.
    const cd = Math.min(dt, 0.05), bx = -Math.sin(this.yaw), bz = -Math.cos(this.yaw), sp = Math.hypot(this.speedX, this.speedZ), sway = Math.sin(time * 1.7) * 0.4, st = stirAt(this.x, this.z, this.air);
    this.tail.update(cd, body.localToWorld(this.a.set(0, 0.36, -0.17)), this.b.set(bx - bz * sway + wind.x * 0.25 + st.x * 0.5, -0.1 + sway * 0.3 - Math.min(0.3, sp * 0.05), bz + bx * sway + wind.z * 0.25 + st.z * 0.5));
    this.scarf.forEach((s, i) => { const wav = (Math.sin(time * (2.3 + i) + i * 2) * 0.2 + Math.sin(time * 5.1 + i) * 0.1) * (0.35 + wind.k), at = body.localToWorld(this.a.set(i ? -0.07 : 0.05, 0.72 - i * 0.03, -0.185)); s.update(cd, at, this.b.set(bx * 0.34 - this.speedX * 0.16 + bz * wav + wind.x * 0.5 + st.x * 0.9, -0.85 + Math.min(0.6, sp * 0.08) + wind.k * 0.12, bz * 0.34 - this.speedZ * 0.16 - bx * wav + wind.z * 0.5 + st.z * 0.9), this.c.set(bz, 0.12, -bx)); });
    this.flash = Math.max(0, this.flash - dt * 9); if (this.spark && (this.aged || k >= 0.999)) { this.glow = Math.max(this.glow, this.spark); this.spark = 0; this.aged = false; } this.glow = Math.max(0, this.glow - dt * (0.7 + this.glow * 3.4)); this.fx[0]!.flash(this.flash); const g = this.glow * this.glow; const much = HOT[this.me.arm.id]; this.fx[1]!.flash((this.flash + g * 1.5) * much); this.fx[1]!.tint(1, 0.5, 0.1, Math.min(0.5, g * 0.9 * (0.4 + 0.6 * much))); for (const m of this.mine) m.userData.uFlash.value = this.flash;
  }
}

/** Flicker. She keeps behind his shoulder and out of the way, and goes to the old man's face for as long as a trick takes. */
export class Moth {
  readonly root = new THREE.Group(); readonly her = new Flicker('flicker'); /** Where she is sitting, when she is not flying. */ seat: { x: number; y: number; z: number; yaw: number; to: THREE.Vector3; speak: boolean } | null = null; private readonly at = V(0, 1.8, 0); private readonly to = V(); private readonly look = V(); private busy = 0; private over = false; private here = false; private sat = 0;
  constructor(scene: THREE.Scene) { this.her.root.scale.setScalar(0.72); this.root.add(this.her.root); scene.add(this.root); }
  /** Off she goes, for this many seconds. */ send(secs: number, him: boolean) { this.busy = secs; this.over = him; }
  /** She keeps to the left of him on the screen. Anywhere behind his shoulder she would hang in front of the one man you have to watch. */
  update(dt: number, time: number, wick: WickView, keeper: KeeperView, cam: THREE.Camera, tale: Tale | null = null, lamp: { x: number; z: number } | null = null, film = false) {
    if (this.seat) { const s = this.seat, o = this.her.root; this.root.visible = true; this.her.flying = 0; this.her.effort = 0; o.position.set(s.x, s.y, s.z); this.her.update(dt, time, s.to, s.yaw, false, 6); o.rotation.y = s.yaw; return; }
    // She has not come yet. When she does, it is from high up behind him, on the lantern side.
    const alone = film || !!tale?.alone; this.root.visible = !alone; if (alone) { this.here = false; this.sat = 0; return; } if (tale && !this.here && lamp) { const p = keeper.root.position; this.at.set(p.x + lamp.x * 0.22, 3.1, p.z + lamp.z * 0.12); } this.here = true;
    if (tale && (tale.phase === 'after' ? tale.f > TALE.lands : tale.phase === 'lit')) {
      // Down on his shoulder. She looks at him, says it, and then looks at the dead lantern for longer than she should.
      const s = Math.sin(wick.root.rotation.y), c = Math.cos(wick.root.rotation.y), p = wick.root.position; this.to.set(p.x + c * 0.19 - s * 0.05, p.y + 0.8, p.z - s * 0.19 - c * 0.05); this.sat = Math.min(1, this.sat + dt * 1.6); this.at.lerp(this.to, this.sat >= 1 ? 1 : damp(7, dt)); this.her.root.position.copy(this.at); this.her.flying = damp(5, dt) * (0 - this.her.flying) + this.her.flying; this.her.effort = 0;
      const away = tale.phase === 'lit' || (tale.f > TALE.looks[0] && tale.f < TALE.looks[1]); if (away && lamp) this.look.set(lamp.x, 4, lamp.z); else this.look.set(p.x + s * 0.6 - c * 0.3, p.y + 0.95, p.z + c * 0.6 + s * 0.3); this.her.update(dt, time, this.look, Math.atan2(this.look.x - this.at.x, this.look.z - this.at.z), tale.phase === 'after' && tale.f > TALE.line && tale.f < TALE.line + 80, 3); return;
    } this.sat = 0; this.her.flying = 1;
    const w = wick.root.position, k = keeper.root.position, dx = k.x - w.x, dz = k.z - w.z, h = Math.hypot(dx, dz) || 1, there = this.busy > 0 && this.over; this.busy = Math.max(0, this.busy - dt);
    if (there) this.to.set(k.x - (dx / h) * 0.55 + Math.sin(time * 9) * 0.25, k.y + 2.05 + Math.sin(time * 13) * 0.08, k.z - (dz / h) * 0.55 + Math.cos(time * 9) * 0.25); else { const m = cam.matrixWorld.elements, r = Math.hypot(m[0]!, m[2]!) || 1, rx = m[0]! / r, rz = m[2]! / r; this.to.set(w.x - rx * 1.3 + rz * 0.3, w.y * 0.5 + 1.15 + Math.sin(time * 1.6) * 0.09, w.z - rz * 1.3 - rx * 0.3); }
    const v = this.at.distanceTo(this.to); if (v > 14) this.at.copy(this.to); this.at.lerp(this.to, damp(there ? 11 : 4.5, dt)); this.her.root.position.copy(this.at); this.her.effort = clamp(v * 0.4, 0, 1); this.look.set(k.x, 1, k.z); this.her.update(dt, time, this.look, Math.atan2(k.x - this.at.x, k.z - this.at.z), false, 4);
  }
}

const IRON = 0x6a7280, IRON_LIT = 0x868f9e, WAX = 0x3c4a3d, WAX_DARK = 0x29332d, WAX_PATCH = 0x5f5d40, BONE = 0xcfc3aa, STRAP = 0x63402d, TIN = 0xa2a9b5, WOOD = 0x6b4a30;
const lathe = (pts: [number, number][], seg = 22) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);

/** A stooped man in a waxed coat and patched iron, with a snuffer on a pole. A stand-in for the real one, not the real one. */
/** How wide the skirt of his coat is, this far below the belt. */
const FLARE = (d: number) => (d < 0.2 ? lerp(0.255, 0.29, d / 0.2) : d < 0.42 ? lerp(0.29, 0.34, (d - 0.2) / 0.22) : lerp(0.34, 0.41, (d - 0.42) / 0.21));
export class KeeperView extends Figure {
  private readonly body = new THREE.Group(); private readonly head = new THREE.Group(); private readonly skirt = new THREE.Group(); readonly pole = new THREE.Group(); private readonly boots: THREE.Mesh[]; private readonly gloves: THREE.Mesh[];
  /** The torn cloth at his neck, which hangs in the world and not on him. */ get cloth() { return this.rag.mesh; }
  private readonly limbs: { limb: Limb; from: THREE.Vector3; hand: boolean }[] = []; private readonly rag: Ribbon; private readonly drape: Drape; private readonly legs: THREE.Vector4[]; private readonly shafts = Array.from({ length: 6 }, () => new THREE.Vector4()); private readonly mats: CraftMaterial[] = []; private skX = 0; private skZ = 0; private svX = 0; private svZ = 0; flash = 0;
  constructor(scene: THREE.Scene, private readonly me: Keeper) {
    super(scene, me, 2.3); const mat = (layer: number, rough: number, metal: number, relief: number, two = false, more: CraftOptions = {}) => { const m = craft({ surf: [layer, rough, metal, relief], doubleSide: two, ...more }); this.mats.push(m); return m; };
    // Waxed cloth is smooth and takes a soft shine. Leather is dry and creased. Iron is dull, and only its worn places catch the light.
    // The coat hangs in folds, dark in the creases, and the wax has cracked pale where it bends.
    const folds = 'float fa = atan(vCP.x, vCP.z), fo = sin(fa * 11.0 + sin(vCP.y * 5.0) * 0.7) * 0.6 + sin(fa * 23.0 + vCP.y * 3.0) * 0.4, cr = grain(vCP * 0.55 + 3.0, normalize(vCN), 3.0); diffuseColor.rgb *= 0.80 + 0.34 * smoothstep(-0.8, 0.7, fo); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.9 + 0.012, smoothstep(0.60, 0.74, cr) * 0.5); diffuseColor.rgb *= 0.72 + 0.4 * smoothstep(-0.7, 0.5, vCP.y);';
    const wax = mat(LAYER.linen, 0.6, 0, 1.1, true, { key: 'folds', fragment: folds }), hide = mat(LAYER.leather, 0.7, 0, 1.25), iron = mat(LAYER.metal, 0.52, 0.8, 1.15, true), wood = mat(LAYER.wood, 0.85, 0, 1), linen = mat(LAYER.linen, 0.95, 0, 0.8);
    const add = (to: THREE.Object3D, s: Shape, m: THREE.Material) => { const q = new THREE.Mesh(s.geometry(), m); q.castShadow = q.receiveShadow = true; to.add(q); return q; };
    // Heights are from the ground when he stands straight. The body turns about the hips, at 0.95.
    const coat = new Shape().add(lathe([[0.25, 0.86], [0.27, 1.0], [0.25, 1.12], [0.31, 1.34], [0.36, 1.52], [0.31, 1.66], [0.16, 1.76], [0.05, 1.79]]), WAX, { s: [1.05, 1, 0.82] })
      .add(new THREE.BoxGeometry(0.2, 0.24, 0.03), WAX_PATCH, { p: [0.13, 1.2, 0.222], r: [0.16, 0.2, 0.1] }).ball(WAX_DARK, 0.2, { p: [0, 1.56, -0.2], s: [1.15, 1.2, 0.8] }, 14);
    add(this.body, coat, wax);
    add(this.body, new Shape().ring(STRAP, 0.265, 0.032, { p: [0, 1.0, 0], r: [Math.PI / 2, 0, 0], s: [1.05, 0.84, 1.6] }).box(STRAP, 0.09, 0.82, 0.03, { p: [-0.02, 1.36, 0.27], r: [-0.08, 0, 0.72] }), hide);
    const plates = new Shape().add(new THREE.SphereGeometry(0.21, 14, 9, 0, Math.PI * 2, 0, Math.PI * 0.52), IRON, { p: [-0.34, 1.55, 0], r: [0, 0, 0.42], s: [1.05, 0.95, 1.1] }).add(new THREE.SphereGeometry(0.24, 14, 9, 0, Math.PI * 2, 0, Math.PI * 0.5), IRON_LIT, { p: [-0.31, 1.6, 0], r: [0, 0, 0.26], s: [0.95, 0.72, 1.05] })
      .add(new THREE.SphereGeometry(0.17, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), IRON, { p: [0.34, 1.57, 0], r: [0, 0, -0.4] }).box(TIN, 0.09, 0.08, 0.03, { p: [0, 1.0, 0.235] });
    for (const [x, y] of [[-0.42, 1.68], [-0.27, 1.76], [-0.4, 1.62]] as const) plates.ball(TIN, 0.018, { p: [x, y, 0.16] }, 6); add(this.body, plates, iron);
    // Head: a wide tin hat pulled low, a linen wrap, and two small dark eyes.
    add(this.head, new Shape().ball(BONE, 0.155, { p: [0, 0.1, 0.02], s: [0.95, 1.2, 1] }, 16).ring(0xcbb994, 0.15, 0.03, { p: [0, 0.03, 0.02], r: [Math.PI / 2 + 0.1, 0, 0] }).ring(0xd9caa8, 0.17, 0.045, { p: [0, -0.07, 0.01], r: [Math.PI / 2, 0.08, 0] }).cone(0xcbb994, 0.045, 0.17, { p: [0, 0.09, 0.2], r: [Math.PI / 2 + 0.35, 0, 0] }, 8), linen);
    add(this.head, new Shape().ball(0x17131c, 0.022, { p: [0.06, 0.125, 0.158] }, 8).ball(0x17131c, 0.022, { p: [-0.06, 0.125, 0.158] }, 8), wax);
    this.brim = add(this.head, new Shape().add(lathe([[0.36, 0.13], [0.345, 0.155], [0.2, 0.21], [0.165, 0.25], [0.15, 0.36], [0.1, 0.42], [0, 0.43]], 24), IRON, { r: [0.12, 0, -0.05] }).ring(TIN, 0.352, 0.014, { p: [0, 0.142, 0], r: [Math.PI / 2 + 0.12, -0.05, 0] }).box(IRON_LIT, 0.1, 0.09, 0.012, { p: [0.09, 0.31, 0.12], r: [-0.12, 0.55, 0.2] }), iron);
    this.head.position.set(0, 1.78, 0.07); this.body.add(this.head);
    // The skirt of the coat goes round his knees, so it is cut finer than the rest, and its pattern is pinned to the cloth.
    const cut: [number, number][] = []; for (let i = 0; i <= 16; i++) cut.push([FLARE((i / 16) * 0.63), (i / 16) * -0.63]); for (let i = 0; i <= 8; i++) cut.push([FLARE(0.63 - (i / 8) * 0.33) - 0.012, -0.635 + (i / 8) * 0.33]);
    this.drape = new Drape({ top: 0, drop: 0.63, radius: FLARE, wide: 1.02, deep: 0.9, clear: 0.014, give: 0.7 }, new Shape().add(lathe(cut, 64), WAX, { s: [1.02, 1, 0.9] }).box(WAX_PATCH, 0.19, 0.2, 0.02, { p: [-0.16, -0.38, 0.262], r: [-0.2, -0.4, -0.1] }).geometry());
    const hem = new THREE.Mesh(this.drape.cloth[0], mat(LAYER.linen, 0.6, 0, 1.1, true, { key: 'folds', fragment: folds, rest: true })); hem.castShadow = hem.receiveShadow = true; hem.frustumCulled = false; this.skirt.add(hem); this.root.add(this.skirt);
    // The pole: snuffer at one end, an iron foot at the other.
    add(this.pole, new Shape().tube(WOOD, 0.027, 0.031, 2.35, { p: [0, 0.13, 0] }, 10).ring(STRAP, 0.031, 0.012, { r: [Math.PI / 2, 0, 0], p: [0, 0.12, 0] }).ring(STRAP, 0.031, 0.012, { r: [Math.PI / 2, 0, 0], p: [0, -0.1, 0] }), wood);
    const bell = new Shape().add(lathe([[0.04, 1.14], [0.075, 1.17], [0.1, 1.27], [0.125, 1.45], [0.165, 1.62], [0.215, 1.74], [0.225, 1.78], [0.2, 1.78], [0.15, 1.62], [0.1, 1.4], [0, 1.32]], 22), IRON).ring(TIN, 0.21, 0.018, { p: [0, 1.755, 0], r: [Math.PI / 2, 0, 0] }).ring(TIN, 0.115, 0.012, { p: [0, 1.37, 0], r: [Math.PI / 2, 0, 0] }).cone(IRON, 0.04, 0.16, { p: [0, -1.08, 0], r: [Math.PI, 0, 0] }, 8).ring(IRON_LIT, 0.035, 0.012, { p: [0, 1.12, 0], r: [Math.PI / 2, 0, 0] });
    const q = add(this.pole, bell, mat(LAYER.metal, 0.38, 0.85, 1.2, true)); q.name = 'bell'; this.root.add(this.pole);
    const glove = () => add(this.root, new Shape().ball(STRAP, 0.075, { s: [1, 1.1, 1] }, 12).tube(WAX_DARK, 0.07, 0.085, 0.09, { p: [0, 0.07, 0] }, 12), hide); this.gloves = [glove(), glove()];
    const boot = () => add(this.root, new Shape().ball(STRAP, 0.11, { p: [0, 0.08, 0.09], s: [0.95, 0.75, 1.5] }, 14).tube(STRAP, 0.085, 0.1, 0.24, { p: [0, 0.18, 0] }, 12).box(IRON, 0.14, 0.05, 0.1, { p: [0, 0.075, 0.2] }).ring(IRON, 0.092, 0.018, { p: [0, 0.28, 0], r: [Math.PI / 2, 0, 0] }), hide); this.boots = [boot(), boot()];
    this.body.name = 'body'; this.root.add(this.body); const c = new THREE.Color(), skin = craft({ rest: true }); this.mats.push(skin);
    const arm: LimbLook = { r0: 0.115, r1: 0.075, bend: 0.82, pole: V(0, -0.55, -0.7), layer: () => LAYER.leather, colors: (t) => c.set(WAX).multiplyScalar(0.9 + 0.12 * Math.cos(t * 30)) }, leg: LimbLook = { r0: 0.13, tuck: 0.35, r1: 0.085, bend: 0.8, pole: V(0, 0.1, 0.95), layer: () => LAYER.linen, colors: (t) => c.set(0x3a3548).multiplyScalar(0.95 + 0.1 * Math.cos(t * 22)) };
    for (const [from, look] of [[V(0.31, 1.52, 0), arm], [V(-0.31, 1.52, 0), arm], [V(0.12, 0.9, 0), leg], [V(-0.12, 0.9, 0), leg]] as const) { const limb = new Limb(look, skin); this.root.add(limb.mesh); this.limbs.push({ limb, from, hand: look === arm }); }
    this.legs = [...this.limbs.flatMap((l) => (l.hand ? [] : l.limb.line)), ...this.shafts];
    const cloth = craft({ rest: true, doubleSide: true }); this.mats.push(cloth); this.hat.visible = false; this.hat.userData.his = true; scene.add(this.hat); this.rag = new Ribbon(new Chain(9, 0.12, 0.2), 0.2, cloth, (t) => c.set(BONE).lerp(new THREE.Color(0xa89468), t), [LAYER.linen / 16, 1, 0, 1]); scene.add(this.rag.mesh);
  }
  /** His hat, once there is nobody under it. */ readonly hat = new THREE.Group(); private brim!: THREE.Mesh; private free: Loose | null = null;
  /** The pole somewhere else than in his hand, and whether he is there at all. */
  left(pole: Loose | null, gone: boolean) { this.free = pole; if (gone === this.hat.visible) return; this.hat.visible = gone; if (gone) this.hat.add(this.brim); else this.head.add(this.brim); for (const o of this.root.children) if (o !== this.pole) o.visible = !gone; this.rag.mesh.visible = !gone; this.fade(gone); }
  update(k: number, dt: number, time: number) {
    this.blend(k, dt); const p = this.p, hip = 0.95, b = this.body, sy = 1 + p.sq, jl = lerp(this.me.joltL, this.me.joltL * 0.8, k), jt = lerp(this.me.joltT, this.me.joltT * 0.8, k);
    b.rotation.set(p.lean + jl * 0.6, p.twist + jt, p.tip + jt * 0.4); b.scale.set(1 / Math.sqrt(sy), sy, 1 / Math.sqrt(sy)); this.b.set(0, hip, 0).applyEuler(b.rotation); b.position.set(p.px - this.b.x, p.py + hip - this.b.y, p.pz - this.b.z);
    this.head.rotation.set(p.hx - p.lean * 0.55 + jl * 0.7, p.hy - p.twist * 0.55, -p.tip * 0.4 - jt * 0.5); this.head.position.z = 0.07 + Math.max(0, p.lean) * 0.05;
    this.hold(this.pole); this.gloves[1]!.position.copy(this.hand); const q = this.free; if (q) { const s = Math.sin(this.yaw), c = Math.cos(this.yaw), x = q.x - this.x, z = q.z - this.z, a = q.az - this.yaw; this.pole.position.set(c * x - s * z, q.y, s * x + c * z); this.pole.quaternion.setFromAxisAngle(this.a.set(Math.cos(a), 0, -Math.sin(a)), q.tilt); if (q.roll) this.pole.rotateY(q.roll); }
    const free = this.gloves[0]!.position.set(p.px + Math.sin(p.la) * p.lr, p.py + p.ly, p.pz + Math.cos(p.la) * p.lr); free.lerp(this.a.copy(this.hand).addScaledVector(this.dir, -0.34), clamp(p.two, 0, 1));
    this.boots.forEach((o, i) => { o.position.copy(this.foot[i]!); o.rotation.y = this.footYaw[i]!; o.rotation.x = clamp(this.foot[i]!.y * 2.2, 0, 0.5); });
    b.updateMatrix(); this.limbs.forEach((l, i) => {
      const from = this.a.copy(l.from); if (!l.hand) { from.y += p.py; from.x += p.px; from.z += p.pz; } else from.applyMatrix4(b.matrix); const g = this.gloves[i], to = this.b.copy(l.hand ? g!.position : this.foot[i - 2]!); if (!l.hand) to.y += 0.26;
      l.limb.update(from, to); if (l.hand) g!.quaternion.setFromUnitVectors(this.d.set(0, 1, 0), this.c.copy(from).sub(to).normalize());
    });
    // The coat hangs from the hips and swings after them.
    const h = Math.min(dt, 1 / 30), sn = Math.sin(this.yaw), cs = Math.cos(this.yaw), lx = cs * this.speedX - sn * this.speedZ, lz = sn * this.speedX + cs * this.speedZ, fl = Math.sin(time * 4.3) * 0.025 * wind.k, st = stirAt(this.x, this.z, this.air), ax = wind.x + st.x * 1.3, az = wind.z + st.z * 1.3, wx = clamp(lz * 0.09 - p.lean * 0.12 - (sn * ax + cs * az) * 0.09 + fl, -0.4, 0.4), wz = clamp(-lx * 0.09 + (cs * ax - sn * az) * 0.09 + fl, -0.35, 0.35);
    this.svX += ((wx - this.skX) * 90 - this.svX * 9) * h; this.svZ += ((wz - this.skZ) * 90 - this.svZ * 9) * h; this.skX += this.svX * h; this.skZ += this.svZ * h;
    this.skirt.position.set(p.px, p.py + 1.0, p.pz); this.skirt.rotation.set(this.skX + 0.06, p.twist * 0.4, this.skZ);
    // A foot in the air tips its boot, and the top of the boot goes with it.
    this.boots.forEach((o) => o.updateMatrix()); this.shafts.forEach((q, i) => { const o = this.a.set(0, 0.1 + (i >> 1) * 0.09, 0).applyMatrix4(this.boots[i % 2]!.matrix); q.set(o.x, o.y, o.z, 0.115); }); this.skirt.updateMatrix(); this.drape.update(this.m.copy(this.skirt.matrix).invert(), this.legs);
    this.root.updateMatrixWorld(true); this.tip.set(0, KEEPER.blade[1], 0); this.pole.localToWorld(this.tip); this.base.set(0, 1.15, 0); this.pole.localToWorld(this.base);
    const bx = -sn, bz = -cs, wav = Math.sin(time * 1.9) * 0.2 * (0.35 + wind.k); this.rag.update(Math.min(dt, 0.05), b.localToWorld(this.a.set(-0.1, 1.68, -0.24)), this.b.set(bx * 0.3 - this.speedX * 0.12 + bz * wav + wind.x * 0.42 + st.x * 0.8, -0.9, bz * 0.3 - this.speedZ * 0.12 - bx * wav + wind.z * 0.42 + st.z * 0.8), this.c.set(-bz, 0.1, bx));
    this.flash = Math.max(0, this.flash - dt * 9); for (const m of this.mats) m.userData.uFlash.value = this.flash * 0.8;
  }
}
export const figures = (scene: THREE.Scene, d: Duel) => ({ wick: new WickView(scene, d.wick), keeper: new KeeperView(scene, d.keeper), moth: new Moth(scene) });
