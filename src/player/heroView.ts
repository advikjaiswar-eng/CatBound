import * as THREE from 'three';
import { assets, node } from '../assets/registry';
import { personalise, toon } from '../assets/materials';
import { ATTACK, DODGE, MOVE } from '../data/tuning';
import { clamp, damp, invLerp, lerp, lerpAngle, smooth } from '../core/math';
import { SPELLS } from '../data/spells';
import { WEAPON_IDS, type WeaponId } from '../data/weapons';
import type { Sim } from '../core/sim';
import type { SimEvent } from '../core/events';
import { Chain, Ribbon, Tube } from './cloth';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const FUR = 0x4c5688;
/** Relaxed carry: blade over the right shoulder. Gallop carry: flat across the back. */
const REST_DIR = V(-0.28, 0.72, -0.64).normalize(), BACK_DIR = V(0.6, 0.18, -0.75).normalize();
const CLAW_DIR = V(0, -0.25, 1).normalize(), STAFF_DIR = V(-0.1, 1, 0.12).normalize();

/**
 * Pose-driven rig: hands, feet and blade are placed directly and the limbs
 * stretch to meet them, which keeps every pose snappy and easy to tune.
 */
export class HeroView {
  readonly root = new THREE.Group();
  readonly tip = V(); readonly base = V();
  /** 0-1 while the blade is moving fast enough to leave a trail. */
  trail = 0;
  heavyTrail = false;
  onStep: (gallop: boolean) => void = () => {};

  private readonly squash = new THREE.Group();
  private readonly spin = new THREE.Group();
  private readonly n: Record<'body' | 'torso' | 'head' | 'eyes' | 'earL' | 'earR' | 'handL' | 'handR' | 'footL' | 'footR', THREE.Object3D>;
  private readonly arms: Record<WeaponId, { o: THREE.Object3D; tip: THREE.Object3D; base: THREE.Object3D }>;
  /** The claws come as a pair; this one belongs to the left paw. */
  private readonly offClaw: { o: THREE.Object3D; tip: THREE.Object3D; base: THREE.Object3D };
  private readonly limbs: { mesh: THREE.Mesh; from: THREE.Vector3; to: THREE.Object3D }[] = [];
  private readonly weaponFx: ReturnType<typeof personalise>[] = [];
  private readonly fx: ReturnType<typeof personalise>[] = [];
  private readonly tail: Tube; private readonly scarf: Ribbon[];
  private readonly shadowBlob: THREE.Mesh;

  private sq = 0; private sqV = 0;
  private phase = 0; private runW = 0; private galW = 0; private lean = 0; private pitch = 0;
  private swordW = 0; private yaw = 0; private twist = 0;
  private flash = 0; private blink = 2; private earV = 0; private ear = 0;
  private readonly bladeDir = REST_DIR.clone(); private readonly bladeN = V(1, 0, 0);
  private readonly grip = V(-0.33, 0.55, 0.1);
  private readonly vL = V(); private readonly m = new THREE.Matrix4(); private readonly a = V(); private readonly b = V(); private readonly c = V();

  constructor(private readonly sim: Sim, scene: THREE.Scene) {
    const model = assets.create('hero');
    const arm = (id: WeaponId) => { const o = assets.create(id); this.weaponFx.push(personalise(o, true)); return { o, tip: node(o, 'tip'), base: node(o, 'base') }; };
    this.arms = Object.fromEntries(WEAPON_IDS.map((id) => [id, arm(id)])) as typeof this.arms;
    this.offClaw = arm('claws');
    this.fx.push(personalise(model, true));
    this.n = Object.fromEntries(['body', 'torso', 'head', 'eyes', 'earL', 'earR', 'handL', 'handR', 'footL', 'footR'].map((k) => [k, node(model, k)])) as typeof this.n;
    this.root.add(this.squash); this.squash.add(this.spin);
    // Rolls pivot around the hero's middle.
    this.spin.position.y = 0.5; model.position.y = -0.5;
    this.spin.add(model); model.add(this.offClaw.o, ...WEAPON_IDS.map((id) => this.arms[id].o));

    const furMat = toon({ color: FUR });
    for (const [from, to, r] of [[V(0.2, 0.62, 0.02), this.n.handL, 0.062], [V(-0.2, 0.62, 0.02), this.n.handR, 0.062], [V(0.12, 0.36, 0), this.n.footL, 0.078], [V(-0.12, 0.36, 0), this.n.footR, 0.078]] as const) {
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.92, 1, 10), furMat);
      mesh.castShadow = true;
      model.add(mesh);
      this.limbs.push({ mesh, from, to });
    }
    this.tail = new Tube(new Chain(11, 0.082, 2.3), (t) => lerp(0.055, 0.068, t) * (t > 0.98 ? 0.45 : 1), toon({ vertexColors: true }), new THREE.Color(FUR), new THREE.Color(0xfff0d8));
    const cloth = toon({ color: 0xffa424, doubleSide: true, rim: 0.05 });
    this.scarf = [new Ribbon(new Chain(9, 0.125, 0.25), 0.15, cloth), new Ribbon(new Chain(7, 0.115, 0.25), 0.12, cloth)];
    const wrap = new THREE.Mesh(new THREE.TorusGeometry(0.195, 0.068, 8, 20), cloth);
    wrap.rotation.x = Math.PI / 2; wrap.position.set(0, 0.73, 0.01); wrap.castShadow = true;
    this.n.body.add(wrap);

    this.shadowBlob = new THREE.Mesh(new THREE.CircleGeometry(0.42, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x1a1030, transparent: true, opacity: 0.35, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    scene.add(this.root, this.tail.mesh, ...this.scarf.map((s) => s.mesh), this.shadowBlob);
  }

  private trailless(t: number, a: number, b: number) { return smooth(a - 0.08, a, t) * (1 - smooth(b + 0.05, b + 0.25, t)); }

  /** Impulse on the squash spring: positive stretches, negative squashes. */
  private bump(v: number) { this.sqV += v; }

  handle(e: SimEvent) {
    switch (e.type) {
      case 'jump': this.bump(4.2); this.earV -= 9; break;
      case 'land': this.bump(-clamp(e.speed * 0.32, 1.5, 6)); this.earV += 10; break;
      case 'slamLand': this.bump(-7); break;
      case 'dodge': this.bump(-2); break;
      case 'hurt': this.flash = 1; this.bump(-4); this.earV += 14; break;
      case 'swing': this.bump(1.2); break;
      case 'weapon': this.bump(1.6); break;
      case 'spell': this.bump(e.spell === 'star' ? 5 : 3); this.earV -= 8; break;
      case 'respawn': this.reset(); break;
    }
  }

  reset() {
    this.yaw = this.sim.player.yaw; this.runW = this.galW = this.lean = this.pitch = 0;
    this.sq = this.sqV = 0; this.flash = 0;
    this.tail.chain.live = false; for (const s of this.scarf) s.chain.live = false;
  }

  /** `dt` is 0 while hit-stop holds the frame; `realDt` keeps the flash and cloth alive. */
  update(dt: number, realDt: number, time: number, pos: THREE.Vector3, visibility: number) {
    const p = this.sim.player, n = this.n;
    this.yaw = p.state === 'dodge' ? lerpAngle(this.yaw, p.yaw, damp(40, dt)) : lerpAngle(this.yaw, p.yaw, damp(30, dt));
    this.root.position.copy(pos);

    // Squash-and-stretch spring
    if (dt > 0) {
      const h = Math.min(dt, 1 / 30);
      this.sqV += (-260 * this.sq - 19 * this.sqV) * h; this.sq = clamp(this.sq + this.sqV * h, -0.38, 0.38);
      this.earV += (-180 * this.ear - 12 * this.earV) * h; this.ear = clamp(this.ear + this.earV * h, -0.8, 0.8);
    }
    const airStretch = p.grounded ? 0 : clamp(Math.abs(p.vel.y) * 0.008, 0, 0.14);
    const sy = 1 + this.sq + airStretch;
    this.squash.scale.set(1 / Math.sqrt(sy), sy, 1 / Math.sqrt(sy));

    const speed = p.speedXZ, moving = p.state === 'move' && p.grounded;
    this.runW += ((moving ? clamp(speed / MOVE.runSpeed, 0, 1) : 0) - this.runW) * damp(18, dt);
    this.galW += ((p.galloping ? 1 : 0) - this.galW) * damp(11, dt);
    this.lean += (clamp(p.turnRate * 0.045, -0.4, 0.4) * this.runW - this.lean) * damp(9, dt);
    const g = this.galW, r = this.runW * (1 - g);

    const last = this.phase;
    this.phase += dt * (p.galloping ? 15 : 5 + speed * 1.55) * (moving && speed > 0.4 ? 1 : 0);
    if (moving && speed > 1 && Math.floor(this.phase / Math.PI) !== Math.floor(last / Math.PI)) this.onStep(p.galloping);
    const ph = this.phase, sn = Math.sin(ph), cs = Math.cos(ph);

    // Lock-on strafing: legs follow travel, not facing.
    const fw = speed > 0.5 ? Math.cos(Math.atan2(p.vel.x, p.vel.z) - this.yaw) : 1, sd = speed > 0.5 ? Math.sin(Math.atan2(p.vel.x, p.vel.z) - this.yaw) : 0;

    // --- base pose ---
    const breathe = Math.sin(time * 2.6) * 0.012 * (1 - this.runW);
    const bob = Math.abs(cs) * 0.07 * r + Math.abs(Math.sin(ph * 0.5)) * 0.16 * g;
    let bodyY = breathe + bob - 0.13 * g, bodyPitch = 0.2 * r * fw + 1.12 * g + Math.sin(ph) * 0.16 * g;
    let headPitch = -0.12 * r - 0.98 * g - Math.sin(ph) * 0.1 * g, twist = sn * 0.13 * r, crouch = 0;
    n.footL.position.set(0.13 + sn * 0.34 * r * sd, 0.02 + Math.max(0, cs) * 0.22 * r, sn * 0.36 * r * fw);
    n.footR.position.set(-0.13 - sn * 0.34 * r * sd, 0.02 + Math.max(0, -cs) * 0.22 * r, -sn * 0.36 * r * fw);
    n.handL.position.set(0.31, 0.42 + breathe + 0.08 * r + bob * 0.5, 0.07 - sn * 0.3 * r);
    this.grip.set(-0.33, 0.44 + breathe + bob * 0.5, 0.12 + sn * 0.12 * r);

    if (g > 0.01) {
      // Bounding gallop: front paws reach together, hind paws drive.
      const f = Math.sin(ph), b = Math.sin(ph + 2.5);
      n.handL.position.lerp(this.a.set(0.15, 0.05 + Math.max(0, Math.cos(ph)) * 0.26, 0.52 + f * 0.36), g);
      n.handR.position.set(-0.15, 0.05 + Math.max(0, Math.cos(ph - 0.35)) * 0.26, 0.52 + Math.sin(ph - 0.35) * 0.36);
      n.footL.position.lerp(this.a.set(0.16, 0.03 + Math.max(0, Math.cos(ph + 2.5)) * 0.24, -0.4 + b * 0.36), g);
      n.footR.position.lerp(this.a.set(-0.16, 0.03 + Math.max(0, Math.cos(ph + 2.2)) * 0.24, -0.4 + Math.sin(ph + 2.2) * 0.36), g);
    }
    if (!p.grounded && p.state === 'move') {
      const up = clamp(p.vel.y / 8, -1, 1);
      n.footL.position.set(0.14, 0.12 + 0.08 * up, 0.14 * up + 0.08); n.footR.position.set(-0.13, 0.04, -0.2 * up - 0.05);
      n.handL.position.set(0.44, 0.62 - 0.16 * up, 0.05); bodyPitch = -0.1 * up; headPitch = -0.12 * up;
    }

    // --- actions ---
    let want = 0, roll = 0;
    this.trail = 0;
    let angle = 0, plane: 'flat' | 'over' | 'thrust' = 'flat', tilt = 0, spinYaw = 0;
    const t = p.stateT;
    if (p.state === 'attack') {
      const mv = p.move, sw = mv.swing;
      const strike = invLerp(mv.hitStart - 0.045, mv.hitEnd + 0.01, t);
      const wind = smooth(0, mv.hitStart - 0.04, t);
      const ease = 1 - (1 - strike) ** 2.2;
      const past = smooth(mv.hitEnd, mv.duration, t);
      angle = lerp(sw.from * wind, sw.to, ease) + (sw.to > sw.from ? 1 : -1) * past * 0.16;
      if (strike <= 0) angle = lerp(sw.from * 0.7, sw.from * 1.08, wind);
      plane = sw.plane; tilt = sw.tilt;
      want = 1 - smooth(mv.hitEnd + 0.12, mv.duration, t) * 0.75;
      this.trail = strike > 0 && t < mv.hitEnd + 0.06 && !mv.shot ? 1 : 0;
      this.heavyTrail = mv.heavy;
      if (sw.spin) { const turns = Math.max(1, Math.round((sw.to - sw.from) / 6.4)); spinYaw = lerp(-0.6 * wind, Math.PI * 2 * turns, turns > 1 ? strike : ease); angle = lerp(-1.4 * wind, 1.1, ease); if (strike >= 1) spinYaw = 0; }
      else if (plane === 'flat') twist = clamp(angle, -2, 2) * 0.4;
      bodyPitch = plane === 'over' ? lerp(-0.4 * wind, 0.55, ease) : lerp(-0.05, 0.22, ease);
      crouch = ease * 0.07;
      // Step into the blow.
      n.footL.position.set(0.17, 0.02, lerp(-0.05, 0.3, ease)); n.footR.position.set(-0.17, 0.02, lerp(0, -0.26, ease));
      n.handL.position.set(0.34, 0.5, lerp(0.22, -0.18, ease));
    } else if (p.state === 'charge') {
      const c = clamp(p.chargeT / ATTACK.chargeTime, 0, 1);
      want = 1; plane = 'over'; angle = lerp(-0.2, -1.15, smooth(0, 0.6, c));
      twist = -0.35 * c; bodyPitch = -0.16 * c; crouch = 0.09 * c;
      n.handL.position.set(0.24, 0.55, 0.3);
      const j = c >= 1 ? 0.016 : 0.006 * c;
      this.squash.position.set(Math.sin(time * 90) * j, 0, Math.cos(time * 77) * j);
    } else if (p.state === 'slam') {
      want = 1; plane = 'over'; angle = lerp(-0.9, 1.9, smooth(0, 0.14, t)); this.trail = 1; this.heavyTrail = true; bodyPitch = 0.7;
      n.footL.position.set(0.14, 0.22, -0.22); n.footR.position.set(-0.14, 0.26, -0.26);
    } else if (p.state === 'slamLand') {
      want = 1; plane = 'over'; angle = 1.85; crouch = 0.2 * (1 - smooth(0.12, 0.32, t)); bodyPitch = 0.5 * (1 - smooth(0.12, 0.32, t));
      n.footL.position.set(0.24, 0.02, 0.16); n.footR.position.set(-0.22, 0.02, -0.2); n.handL.position.set(0.36, 0.2, 0.3);
    } else if (p.state === 'dodge') {
      const x = clamp(t / DODGE.duration, 0, 1);
      roll = smooth(0, 1, Math.min(1, x * 1.12)) * Math.PI * 2;
      const tuck = Math.sin(Math.PI * clamp(x, 0, 1)) ** 0.5;
      bodyPitch = 0.5 * tuck; headPitch = 0.5 * tuck; bodyY -= 0.05 * tuck;
      n.handL.position.lerp(this.a.set(0.2, 0.36, 0.3), tuck); this.grip.lerp(this.a.set(-0.2, 0.38, 0.28), tuck);
      n.footL.position.lerp(this.a.set(0.13, 0.22, 0.26), tuck); n.footR.position.lerp(this.a.set(-0.13, 0.22, 0.26), tuck);
    } else if (p.state === 'hurt') {
      bodyPitch = -0.45; headPitch = 0.3; n.handL.position.set(0.5, 0.68, 0.1); this.grip.set(-0.46, 0.6, 0.15);
    } else if (p.state === 'dead') {
      const k = smooth(0, 0.4, t);
      roll = -k * Math.PI * 0.5; bodyY -= 0.18 * k; n.footL.position.set(0.2, 0.05, 0.2); n.footR.position.set(-0.2, 0.05, 0.2);
    }
    if (p.state === 'cast') {
      // Gather, then throw the paws out as the spell goes off.
      const d = SPELLS[p.casting], k = smooth(0, d.cast * 0.8, t), out = p.released ? 1 - smooth(d.cast + d.recover * 0.5, d.cast + d.recover, t) : 0;
      const up = p.casting === 'star' || p.casting === 'flame' || p.casting === 'gale';
      bodyPitch = lerp(-0.3 * k, up ? -0.1 : 0.35, out); headPitch = up ? -0.35 * k : 0; crouch = 0.1 * k * (1 - out);
      n.handL.position.lerp(up ? this.a.set(0.34, lerp(0.7, 1.28, out), 0.12) : this.a.set(0.16, 0.62, lerp(0.14, 0.52, out)), Math.max(k, out));
      this.grip.lerp(this.a.set(-0.38, up ? lerp(0.6, 0.95, out) : 0.5, 0.06), k);
      if (p.casting === 'purr') { crouch = 0.17 * Math.max(k, out); headPitch = 0.15; n.handL.position.set(0.12, 0.5, 0.24); }
      if (p.casting === 'gale') spinYaw = out * lerp(0, Math.PI * 2, clamp((t - d.cast) / d.recover, 0, 1));
      if (p.casting === 'star') bodyY += 0.35 * k * (1 - smooth(d.cast + 0.1, d.cast + d.recover, t));
    } else if (p.state === 'pounce') {
      bodyPitch = 1.15; headPitch = -0.9; bodyY = -0.02; this.trail = 1; this.heavyTrail = false;
      n.handL.position.set(0.2, 0.62, 0.62); this.grip.set(-0.24, 0.6, 0.5); n.footL.position.set(0.14, 0.3, -0.5); n.footR.position.set(-0.14, 0.36, -0.56);
    }
    if (p.state !== 'charge') this.squash.position.set(0, 0, 0);

    // --- apply body ---
    this.pitch += (bodyPitch - this.pitch) * damp(p.state === 'attack' ? 45 : 20, dt);
    this.twist += (twist - this.twist) * damp(p.state === 'attack' ? 50 : 22, dt);
    this.root.rotation.set(0, this.yaw + spinYaw, 0);
    this.spin.rotation.set(roll, 0, -this.lean * (1 + g * 0.4));
    this.spin.position.y = 0.5 - (p.state === 'dodge' ? 0.12 * Math.sin(Math.PI * clamp(t / DODGE.duration, 0, 1)) : 0);
    // Pitch about the hips rather than the feet.
    n.body.rotation.set(this.pitch, this.twist, 0);
    const hip = 0.36;
    n.body.position.set(0, bodyY - crouch + hip - hip * Math.cos(this.pitch) + 0.02 * g, -hip * Math.sin(this.pitch) - 0.05 * g);
    n.head.rotation.set(headPitch - this.pitch * 0.35 * (1 - g), -this.twist * 0.6 + Math.sin(time * 0.7) * 0.08 * (1 - this.runW), this.lean * 0.4);
    const flap = this.ear + clamp(-p.vel.y * 0.03, -0.35, 0.35);
    n.earL.rotation.set(-0.12 - g * 0.7 - r * 0.25 + flap, 0, -0.22 - Math.max(0, Math.sin(time * 1.9) - 0.96) * 6);
    n.earR.rotation.set(-0.12 - g * 0.7 - r * 0.25 + flap, 0, 0.22);
    this.blink -= dt; if (this.blink < 0) this.blink = 1.8 + Math.random() * 2.8;
    const shut = p.state === 'hurt' || p.state === 'dead' || this.blink < 0.1;
    n.eyes.scale.y = shut ? 0.12 : p.state === 'attack' || p.state === 'charge' ? 0.78 : 1;

    // --- blade ---
    this.swordW += (want - this.swordW) * damp(want > this.swordW ? 55 : 11, dt);
    const sw = this.swordW;
    if (plane === 'flat') {
      // Angle 0 is straight ahead; negative is the hero's right (-X).
      this.a.set(Math.sin(angle), tilt * Math.cos(angle) * 0.6 + 0.02, Math.cos(angle)).normalize();
      this.c.set(0, 1, 0);
    } else if (plane === 'thrust') {
      // Staff: head tips forward as the bolt leaves.
      const jab = this.trailless(p.stateT, p.move.hitStart, p.move.hitEnd);
      this.a.set(Math.sin(angle) * 0.6, lerp(0.95, 0.35, jab), lerp(0.15, 1, jab)).normalize(); this.c.set(1, 0, 0);
    } else {
      this.a.set(-0.06, Math.cos(angle), Math.sin(angle)).normalize();
      this.c.set(1, 0, 0);
    }
    const wid = p.weapon.id, paws = wid === 'claws';
    const idle = this.b.copy(paws ? CLAW_DIR : wid === 'staff' ? STAFF_DIR : REST_DIR).lerp(paws ? CLAW_DIR : BACK_DIR, g).normalize();
    this.bladeDir.copy(idle).lerp(this.a, sw).normalize();
    this.bladeN.set(1, 0, 0.15).lerp(this.c, sw);
    if (sw > 0.02) {
      const gx = plane === 'flat' ? -0.1 + this.a.x * 0.42 : -0.1, gy = plane === 'flat' ? 0.56 : 0.62 + this.a.y * 0.34, gz = plane === 'flat' ? 0.06 + this.a.z * 0.42 : 0.12 + this.a.z * 0.36;
      this.grip.lerp(this.vL.set(gx, gy, gz), sw);
    }
    if (g > 0.01) this.grip.lerp(paws ? n.handR.position : this.vL.set(-0.3, 0.62, -0.2), g);
    for (const id of WEAPON_IDS) this.arms[id].o.visible = id === wid;
    this.offClaw.o.visible = paws;
    // The second claw swipe comes from the left paw.
    const left = paws && p.state === 'attack' && p.move.swing.from > 0;
    const main = left ? this.offClaw : this.arms[wid];
    main.o.position.copy(this.grip);
    const y = this.bladeDir, z = this.vL.copy(this.bladeN).addScaledVector(y, -this.bladeN.dot(y)).normalize(), x = this.c.crossVectors(y, z);
    main.o.quaternion.setFromRotationMatrix(this.m.makeBasis(x, y, z));
    if (left) { n.handL.position.copy(this.grip); n.handR.position.set(-0.36, 0.46, 0.16); } else if (g < 0.5) n.handR.position.copy(this.grip);
    if (paws) {
      const o = left ? this.arms.claws.o : this.offClaw.o;
      o.position.copy(left ? n.handR.position : n.handL.position);
      o.quaternion.setFromUnitVectors(this.a.set(0, 1, 0), CLAW_DIR);
    }
    // Heavy and slam use both paws.
    if (plane === 'over' && sw > 0.3 && !paws) n.handL.position.lerp(this.a.copy(this.grip).addScaledVector(y, -0.12), sw);

    // --- limbs reach their hands and feet ---
    n.body.updateMatrix();
    for (const l of this.limbs) {
      const isLeg = l.from.y < 0.5;
      const from = this.a.copy(l.from);
      if (isLeg) from.y -= crouch; else from.applyMatrix4(n.body.matrix);
      if (isLeg) from.applyMatrix4(n.body.matrix).lerp(this.b.copy(l.from), 0.25);
      const to = this.b.copy(l.to.position); if (isLeg) to.y += 0.08;
      const d = to.sub(from), len = Math.max(0.05, d.length());
      l.mesh.position.copy(from).addScaledVector(d, 0.5);
      l.mesh.scale.set(1, len, 1);
      l.mesh.quaternion.setFromUnitVectors(this.c.set(0, 1, 0), d.divideScalar(len));
    }

    this.root.updateMatrixWorld(true);
    main.tip.getWorldPosition(this.tip); main.base.getWorldPosition(this.base);

    // --- cloth, in world space ---
    const q = Math.sin(time * 3.1), fy = this.yaw + spinYaw;
    const back = this.vL.set(-Math.sin(fy), 0, -Math.cos(fy));
    const cd = Math.min(realDt, 0.05) * (dt > 0 ? 1 : 0.15);
    const root = n.body.localToWorld(this.a.set(0, 0.38, -0.2));
    const happy = 0.05 + 0.18 * q - this.runW * 0.15 - g * 0.5;
    this.tail.update(cd, root, this.b.set(back.x + Math.cos(fy) * Math.sin(time * 2.2) * 0.4, happy, back.z - Math.sin(fy) * Math.sin(time * 2.2) * 0.4));
    this.scarf.forEach((s, i) => {
      const at = n.body.localToWorld(this.a.set(i ? -0.1 : 0.06, 0.74, -0.2));
      const lift = clamp(speed * 0.05, 0, 0.55) + clamp(-p.vel.y * 0.05, -0.4, 0.6);
      const wav = Math.sin(time * 7 + i * 1.7) * (0.12 + speed * 0.02);
      s.update(cd, at, this.b.set(back.x * 0.9 + back.z * wav, -0.55 + lift + Math.sin(time * 5 + i) * 0.08, back.z * 0.9 - back.x * wav), this.c.set(-back.z, 0.25, back.x));
    });

    // --- contact shadow keeps jumps readable ---
    const ground = this.sim.terrain.heightAt(pos.x, pos.z), hgt = clamp((pos.y - ground) / 3, 0, 1);
    this.shadowBlob.position.set(pos.x, ground + 0.05, pos.z); this.shadowBlob.scale.setScalar(1 - hgt * 0.4);
    (this.shadowBlob.material as THREE.MeshBasicMaterial).opacity = 0.32 * (1 - hgt * 0.4);

    this.flash = Math.max(0, this.flash - realDt * 7);
    const glow = p.state === 'charge' && p.charged ? 0.18 + 0.14 * Math.sin(time * 30) : 0;
    this.fx[0]!.flash(this.flash);
    const wf = Math.max(this.flash, glow, p.guaranteedCrit ? 0.3 + 0.2 * Math.sin(time * 14) : 0);
    for (const f of this.weaponFx) { f.flash(wf); f.fade(visibility); }
    for (const f of this.fx) f.fade(visibility);
    const show = visibility > 0.25;
    this.tail.mesh.visible = show; for (const s of this.scarf) s.mesh.visible = show;
    for (const l of this.limbs) l.mesh.visible = show;
  }
}
