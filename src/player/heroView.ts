import * as THREE from 'three';
import { assets, node } from '../assets/registry';
import { personalise } from '../assets/materials';
import { craft, fur, furMesh, LAYER, type CraftMaterial } from '../assets/craft';
import { ATTACK, DODGE, MOVE } from '../data/tuning';
import { clamp, damp, invLerp, lerp, lerpAngle, smooth } from '../core/math';
import { SPELLS } from '../data/spells';
import { WEAPON_IDS, type WeaponId } from '../data/weapons';
import type { Sim } from '../core/sim';
import type { SimEvent } from '../core/events';
import type { Acting } from '../story/acting';
import { gust, valueNoise } from '../world/terrain';
import { Chain, Ribbon, Tube } from './cloth';
import { Tunic } from './drape';
import { Limb } from './limb';
import { softDisc } from '../assets/soft';

/**
 * How this cat stands. The sword is too heavy to hold up, so its tip rests on the ground behind.
 * Weight moves from one hip to the other every few seconds: feet first, then hips, shoulders, head.
 */
const STANCES = [
  { hip: 0.045, drop: 0.012, yaw: 0.1, foot: [0.17, 0.05, -0.12, -0.05], hand: [0.3, 0.36, 0.06], head: [0.02, 0.1, 0.05] },
  { hip: -0.05, drop: 0.02, yaw: -0.08, foot: [0.13, 0.1, -0.16, -0.03], hand: [0.25, 0.4, 0.13], head: [0.05, -0.28, -0.07] },
  { hip: 0.02, drop: 0, yaw: 0.16, foot: [0.15, -0.04, -0.13, 0.07], hand: [0.31, 0.34, -0.02], head: [-0.05, 0.36, 0.03] },
] as const;
/** In quickly, out slowly, then a rest. */
const breath = (t: number) => { const k = (t % 3.7) / 3.7; return k < 0.28 ? smooth(0, 0.28, k) : 1 - smooth(0.3, 0.8, k); };

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const COAT = new THREE.Color(0x5e6c9c), BAR = new THREE.Color(0x2c3460), LINEN = new THREE.Color(0x2f9c8c), HEM = new THREE.Color(0x1d6b6c), MADDER = new THREE.Color(0xf0822e), MADDER_WORN = new THREE.Color(0xd0601f);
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
  /** Set while a scene is on. */
  /** A quicker wrist charges sooner. */ private get charge() { return this.sim.perks?.charge ?? 1; }
  acting: Acting | null = null; /** Nothing in the paws. */ bare = false; /** Under a coat, so the ends of the scarf are too. */ wrapped = false;
  /** Left, then right. */ get paws(): readonly THREE.Object3D[] { return [this.n.handL, this.n.handR]; }
  /** 0-1 while the blade is moving fast enough to leave a trail. */
  trail = 0;
  heavyTrail = false;
  onStep: (gallop: boolean) => void = () => {};
  /** The sword tip has just been put down. */
  onSettle: () => void = () => {};

  private readonly squash = new THREE.Group();
  private readonly spin = new THREE.Group();
  private readonly n: Record<'body' | 'torso' | 'head' | 'eyes' | 'earL' | 'earR' | 'handL' | 'handR' | 'footL' | 'footR', THREE.Object3D>;
  private readonly arms: Record<WeaponId, { o: THREE.Object3D; tip: THREE.Object3D; base: THREE.Object3D }>;
  /** The claws come as a pair; this one belongs to the left paw. */
  private readonly offClaw: { o: THREE.Object3D; tip: THREE.Object3D; base: THREE.Object3D };
  private readonly limbs: { limb: Limb; from: THREE.Vector3; to: THREE.Object3D }[] = []; private readonly tunic: Tunic;
  private readonly mine: CraftMaterial[] = [];
  private idle = 0; private stance = 0; private stanceT = 4; private hipX = 0; private hipY = 0; private shoulder = 0; private readonly look = V(); private restW = 0;
  private readonly feet = { L: V(0.13, 0, 0), R: V(-0.13, 0, 0) }; private flick = 0; private flickT = 2.2; private flickEar = 1;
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
    const arm = (id: WeaponId) => { const o = assets.create(id); this.weaponFx.push(personalise(o)); return { o, tip: node(o, 'tip'), base: node(o, 'base') }; };
    this.arms = Object.fromEntries(WEAPON_IDS.map((id) => [id, arm(id)])) as typeof this.arms;
    this.offClaw = arm('claws');
    this.fx.push(personalise(model));
    this.n = Object.fromEntries(['body', 'torso', 'head', 'eyes', 'earL', 'earR', 'handL', 'handR', 'footL', 'footR'].map((k) => [k, node(model, k)])) as typeof this.n;
    this.root.add(this.squash); this.squash.add(this.spin);
    // Rolls pivot around the hero's middle.
    this.spin.position.y = 0.5; model.position.y = -0.5;
    this.spin.add(model); model.add(this.offClaw.o, ...WEAPON_IDS.map((id) => this.arms[id].o));

    const keep = (m: CraftMaterial) => { this.mine.push(m); return m; };
    const skin = keep(craft({ rest: true })), hair = keep(fur(0.022, 0.4, true)), c = new THREE.Color();
    const bars = (t: number, k: number) => c.copy(COAT).lerp(BAR, smooth(0.1, 0.6, Math.sin(t * k)) * 0.8);
    const sleeve = { r0: 0.074, r1: 0.05, bend: 0.4, pole: V(0, -0.35, -0.9), layer: (t: number) => (t < 0.62 ? LAYER.linen : LAYER.fur), colors: (t: number) => (t < 0.62 ? c.copy(LINEN).lerp(HEM, smooth(0.4, 0.62, t) * 0.8).multiplyScalar(0.92 + 0.08 * Math.cos(t * 26)) : bars(t, 40)) };
    const leg = { r0: 0.09, tuck: 0.5, r1: 0.058, bend: 0.36, pole: V(0, 0.15, 0.95), layer: () => LAYER.fur, colors: (t: number) => bars(t, 22) };
    for (const [from, to, look] of [[V(0.17, 0.66, 0), this.n.handL, sleeve], [V(-0.17, 0.66, 0), this.n.handR, sleeve], [V(0.08, 0.36, 0), this.n.footL, leg], [V(-0.08, 0.36, 0), this.n.footR, leg]] as const) {
      const limb = new Limb(look, skin); if (look === leg) limb.mesh.add(this.hair(limb.mesh, hair));
      model.add(limb.mesh); this.limbs.push({ limb, from, to });
    }
    this.tunic = new Tunic(this.n.body, this.n.torso as THREE.Mesh, this.limbs.flatMap((l) => (l.from.y < 0.5 ? l.limb : []))); keep(this.tunic.material);
    const f: [number, number, number, number] = [LAYER.fur / 16, 0.95, 0, 0.9], w: [number, number, number, number] = [LAYER.knit / 16, 1, 0, 1];
    this.tail = new Tube(new Chain(12, 0.075, 2.1), (t) => lerp(0.046, 0.05, t) * (t > 0.99 ? 0.3 : t > 0.9 ? 0.8 : 1), skin, (t) => (t > 0.86 ? c.copy(BAR) : bars(t, 34)), f);
    this.tail.mesh.add(this.hair(this.tail.mesh, hair));
    const cloth = keep(craft({ rest: true, doubleSide: true })), dye = (t: number) => c.copy(MADDER).lerp(MADDER_WORN, 0.35 + 0.65 * t);
    // The two ends are not the same length. One has been caught in a door.
    this.scarf = [new Ribbon(new Chain(10, 0.1, 0.25), 0.15, cloth, dye, w), new Ribbon(new Chain(7, 0.095, 0.25), 0.13, cloth, dye, w)];

    this.shadowBlob = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.15).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: softDisc(), color: 0x14110e, transparent: true, opacity: 0.35, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    scene.add(this.root, this.tail.mesh, ...this.scarf.map((s) => s.mesh), this.shadowBlob);
  }

  private hair(m: THREE.Mesh, mat: CraftMaterial) { const h = furMesh(m, mat); h.frustumCulled = false; return h; }

  private trailless(t: number, a: number, b: number) { return smooth(a - 0.08, a, t) * (1 - smooth(b + 0.05, b + 0.25, t)); }

  /** Impulse on the squash spring: positive stretches, negative squashes. */
  private bump(v: number) { this.sqV += v; }

  handle(e: SimEvent) {
    switch (e.type) {
      case 'jump': this.bump(4.2); this.earV -= 9; break;
      case 'land': this.bump(-clamp(e.speed * 0.32, 1.5, 6)); this.earV += 10; break;
      case 'slamLand': this.bump(-7); break;
      case 'dodge': this.bump(-2); break;
      case 'parry': this.bump(e.sharp ? 3 : 1.5); this.earV -= 8; break; case 'guard': this.bump(-3); this.earV += 8; break;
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

  private cling = 0;
  /** What the paws are on, in the world: left and right, then left foot and right foot. `w` is how much each means it, and `tilt` how far the rock leans out. */ on: { at: THREE.Vector3[]; w: number[]; tilt: number } | null = null;
  /** Wind that is not the usual sort, in the world. */ blown: THREE.Vector3 | null = null;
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
    // Cloth and bone, not rubber: most of the give is in the knees.
    const give = clamp(this.sq, -0.38, 0.38), sy = 1 + give * 0.22 + airStretch * 0.5;
    this.squash.scale.set(1 / Math.sqrt(sy), sy, 1 / Math.sqrt(sy));

    const speed = p.speedXZ, moving = p.state === 'move' && p.grounded;
    this.runW += ((moving ? clamp(speed / MOVE.runSpeed, 0, 1) : 0) - this.runW) * damp(18, dt);
    this.galW += ((p.galloping ? 1 : 0) - this.galW) * damp(11, dt);
    this.lean += (clamp(p.turnRate * 0.045, -0.4, 0.4) * this.runW - this.lean) * damp(9, dt);
    const g = this.galW, r = this.runW * (1 - g);

    const last = this.phase;
    const pace = p.galloping ? 15 : 7 + speed * 1.75;
    this.phase += dt * pace * (moving && speed > 0.4 ? 1 : 0);
    if (moving && speed > 1 && Math.floor(this.phase / Math.PI) !== Math.floor(last / Math.PI)) this.onStep(p.galloping);
    const ph = this.phase;

    // Lock-on strafing: legs follow travel, not facing.
    const fw = speed > 0.5 ? Math.cos(Math.atan2(p.vel.x, p.vel.z) - this.yaw) : 1, sd = speed > 0.5 ? Math.sin(Math.atan2(p.vel.x, p.vel.z) - this.yaw) : 0;

    // --- base pose ---
    const step = (ph / Math.PI) % 1, bob = Math.sin(Math.PI * step ** 0.8) * 0.055 * r + Math.abs(Math.sin(ph * 0.5)) * 0.16 * g;
    let bodyY = bob - 0.02 * r - 0.13 * g, bodyPitch = 0.2 * r * fw + 1.12 * g + Math.sin(ph) * 0.16 * g;
    let headPitch = -0.12 * r - 0.98 * g - Math.sin(ph) * 0.1 * g, twist = -Math.cos(ph + 0.5) * 0.16 * r, crouch = Math.max(0, -give) * 0.42;
    // A planted foot moves back exactly as fast as the ground, so it never slides.
    const hold = lerp(0.58, 0.36, clamp(speed / MOVE.runSpeed, 0, 1)), reach = Math.min(0.46, (speed * hold * Math.PI) / pace);
    const paw = (o: THREE.Vector3, phase: number, x: number) => {
      const k = (((phase / (Math.PI * 2)) % 1) + 1) % 1, air = clamp((k - hold) / (1 - hold), 0, 1);
      const along = k < hold ? lerp(reach, -reach, k / hold) : lerp(-reach, reach, smooth(0, 1, air) * 0.7 + air * 0.3), lift = k < hold ? 0 : Math.sin(Math.PI * air ** 0.75) * 0.2;
      o.set(x + along * r * sd, lift * r, along * r * fw);
    };
    paw(n.footL.position, ph, 0.13); paw(n.footR.position, ph + Math.PI, -0.13);
    n.handL.position.set(0.3 - 0.04 * r, 0.4 + 0.1 * r + bob * 0.5, 0.05 - Math.cos(ph) * 0.27 * r);
    this.grip.set(-0.32, 0.44 + bob * 0.5, 0.1 + Math.cos(ph) * 0.1 * r);

    // --- standing still ---
    const still = p.state === 'move' && p.grounded && speed < 0.4;
    this.idle += ((still ? 1 : 0) - this.idle) * damp(still ? 7 : 22, dt);
    if (still) { this.stanceT -= dt; if (this.stanceT < 0) { this.stance = (this.stance + 1 + Math.floor(Math.random() * 2)) % 3; this.stanceT = 4.5 + Math.random() * 7; } } else { this.stanceT = 3 + Math.random() * 3; }
    const st = STANCES[this.stance]!, id = this.idle;
    const place = (o: THREE.Vector3, x: number, z: number, wait: number) => {
      const far = Math.hypot(o.x - x, o.z - z); o.x += (x - o.x) * damp(wait, dt); o.z += (z - o.z) * damp(wait, dt); o.y = Math.min(0.045, far * 0.6);
    };
    place(this.feet.L, st.foot[0], st.foot[1], 11); place(this.feet.R, st.foot[2], st.foot[3], this.feet.L.y > 0.02 ? 1 : 11);
    this.hipX += (st.hip - this.hipX) * damp(6, dt); this.hipY += (st.drop - this.hipY) * damp(6, dt); this.shoulder += (st.yaw - this.shoulder) * damp(3.6, dt);
    // Look at whatever is closest; otherwise wherever this stance happens to look.
    let lookX: number = st.head[0], lookY: number = st.head[1], near = 9;
    for (const e of this.sim.enemies) if (e.active && e.state !== 'dead' && !e.buried) { const d = Math.hypot(e.pos.x - pos.x, e.pos.z - pos.z); if (d < near) { near = d; lookY = clamp(lerpAngle(0, Math.atan2(e.pos.x - pos.x, e.pos.z - pos.z) - this.yaw, 1), -1, 1); lookX = clamp((1.1 - e.def.height) * 0.25, -0.2, 0.25); } }
    this.look.x += (lookX - this.look.x) * damp(5, dt); this.look.y += (lookY - this.look.y) * damp(near < 9 ? 7 : 3, dt); this.look.z += (st.head[2] - this.look.z) * damp(2.6, dt);
    if (id > 0.002) {
      n.footL.position.lerp(this.feet.L, id); n.footR.position.lerp(this.feet.R, id);
      n.handL.position.lerp(this.a.set(st.hand[0], st.hand[1], st.hand[2]), id); this.grip.lerp(this.a.set(-0.33 + this.hipX * 0.6, 0.5 - this.hipY, 0.03), id);
      crouch += this.hipY * id; twist += this.shoulder * id;
    }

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
      // Hips go first, the blade arrives last and carries on a little too far.
      const lead = invLerp(mv.hitStart - 0.1, mv.hitEnd - 0.03, t); if (!sw.spin && plane === 'flat') twist = lerp(clamp(sw.from * wind, -2, 2), clamp(sw.to, -2, 2), 1 - (1 - lead) ** 2) * 0.42;
      if (strike >= 1) { const o = t - mv.hitEnd; angle += (sw.to > sw.from ? 1 : -1) * 0.26 * Math.sin(Math.min(o * 13, Math.PI)) * Math.exp(-o * 7); }
      // Step into the blow.
      n.footL.position.set(0.17, 0.02, lerp(-0.05, 0.3, ease)); n.footR.position.set(-0.17, 0.02, lerp(0, -0.26, ease));
      n.handL.position.set(0.34, 0.5, lerp(0.22, -0.18, ease));
    } else if (p.state === 'charge') {
      const c = clamp(p.chargeT / (ATTACK.chargeTime * this.charge), 0, 1);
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
    } else if (p.state === 'parry') {
      // Blade up and across. When it meets something, the wrist turns and the blow goes past his ear.
      want = 1; if (p.met) { const k = smooth(0, 0.07, t); angle = lerp(-0.35, 1.25, k); tilt = lerp(1.9, 0.5, k); twist = lerp(-0.25, 0.55, k); bodyPitch = 0.16; crouch = 0.05; this.trail = k < 1 ? 1 : 0; }
      else { const k = smooth(0, 0.05, t), late = smooth(0.24, 0.42, t); angle = lerp(-1.1, -0.35, k); tilt = lerp(0.2, 1.9, k) * (1 - 0.8 * late); twist = -0.25 * k * (1 - late); bodyPitch = -0.12 * k + 0.2 * late; crouch = 0.09 * k; }
      n.footL.position.set(0.19, 0.02, 0.17); n.footR.position.set(-0.19, 0.02, -0.19); n.handL.position.set(0.16, 0.62, 0.26);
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

    // --- whatever the scene asked for ---
    const act = this.acting, q = act && (act.emote !== 'none' || act.pose.wL > 0.02 || act.pose.sit > 0.02 || Math.abs(act.pose.lie) > 0.02 || act.pose.hang > 0.02 || Math.abs(act.pose.hx) + Math.abs(act.pose.hy) + Math.abs(act.pose.hz) > 0.01) ? act.pose : null;
    if (q) {
      bodyPitch += q.pitch; twist += q.twist; crouch += q.crouch; bodyY += q.y;
      n.handL.position.lerp(this.a.set(q.L[0], q.L[1] - q.crouch * 0.7, q.L[2]), clamp(q.wL, 0, 1)); this.grip.lerp(this.a.set(q.R[0], Math.min(q.R[1], 0.72) - q.crouch * 0.7, q.R[2]), clamp(q.wR, 0, 1) * 0.8);
      for (const f of [n.footL, n.footR]) { f.position.y += q.y + 0.04 * q.sit; f.position.z += 0.28 * q.sit; f.position.x *= 1 + 0.2 * q.sit + 0.7 * Math.abs(q.lie); }
      // One side goes up while the other holds, and the feet follow a beat behind.
      if (q.hang > 0.01) {
        const s = (k: number) => { const f = ((k % 1) + 1) % 1; return f < 0.5 ? smooth(0, 0.42, f) : 1 - smooth(0.5, 1, f); }, l = s(q.grip * 0.5), r2 = s(q.grip * 0.5 + 0.5), low = 0.12 * q.work, lift = (k: number) => Math.sin(Math.PI * clamp(((((k % 1) + 1) % 1) / 0.42), 0, 1)) * 0.09;
        n.handL.position.lerp(this.a.set(0.27 - 0.05 * q.work, 0.86 + 0.34 * l - low, 0.4 - lift(q.grip * 0.5)), q.hang); this.grip.lerp(this.a.set(-0.27 + 0.05 * q.work, 0.86 + 0.34 * r2 - low, 0.4 - lift(q.grip * 0.5 + 0.5)), q.hang);
        n.footL.position.lerp(this.a.set(0.2, 0.1 + 0.2 * r2, 0.24), q.hang); n.footR.position.lerp(this.a.set(-0.2, 0.1 + 0.2 * l, 0.24), q.hang); twist += (l - r2) * 0.16 * q.hang;
        if (this.on) { const o = this.on, cy = Math.cos(this.yaw), sy = Math.sin(this.yaw), set = (to: THREE.Vector3, i: number, far: number, sx: number, y0: number) => { const P = o.at[i]!, dx = P.x - pos.x, dz = P.z - pos.z; this.a.set(dx * cy - dz * sy, P.y - pos.y, dx * sy + dz * cy); this.c.set(sx, y0, 0.05); this.a.sub(this.c).clampLength(0, far).add(this.c); to.lerp(this.a, o.w[i]! * q.hang); }; set(n.handL.position, 0, 0.74, 0.17, 0.68); set(this.grip, 1, 0.74, -0.17, 0.68); set(n.footL.position, 2, 0.56, 0.12, 0.34); set(n.footR.position, 3, 0.56, -0.12, 0.34);
          bodyPitch -= o.tilt * q.hang; const hl = n.handL.position, hr = this.grip; twist += clamp((hr.y - hl.y) * -0.75, -0.42, 0.42) * q.hang; this.cling = clamp((hr.y - hl.y) * 0.3, -0.16, 0.16) * q.hang; }
      }
      if (q.lie < -0.01) { n.handL.position.lerp(this.a.set(0.27, 1.4, 0.13), -q.lie); this.grip.lerp(this.a.set(-0.46, 0.5, 0.12), -q.lie); }
      if (q.lie > 0.01) { n.handL.position.lerp(this.a.set(0.5, 0.72, -0.02), q.lie); this.grip.lerp(this.a.set(-0.5, 0.62, -0.04), q.lie); }
    }
    // --- apply body ---
    this.pitch += (bodyPitch - this.pitch) * damp(p.state === 'attack' ? 45 : 20, dt);
    this.twist += (twist - this.twist) * damp(p.state === 'attack' ? 50 : 22, dt);
    this.root.rotation.set(0, this.yaw + spinYaw, 0);
    this.spin.rotation.set(roll, 0, -this.lean * (1 + g * 0.4));
    this.spin.position.y = 0.5 - (p.state === 'dodge' ? 0.12 * Math.sin(Math.PI * clamp(t / DODGE.duration, 0, 1)) : 0);
    // Pitch about the hips rather than the feet.
    n.body.rotation.set(this.pitch, this.twist, 0);
    const hip = 0.36;
    n.body.position.set(this.hipX * id, bodyY - crouch + hip - hip * Math.cos(this.pitch) + 0.02 * g, -hip * Math.sin(this.pitch) - 0.05 * g);
    n.body.rotation.z = -this.hipX * 1.1 * id + (this.on ? this.cling : 0);
    const air = breath(time) * (1 - this.runW); n.torso.scale.set(1 + 0.008 * air, 1 + 0.004 * air, 1 + 0.02 * air);
    const calm = p.state === 'move' ? 1 - g : 0;
    n.head.rotation.set(headPitch - this.pitch * 0.35 * (1 - g) + this.look.x * calm, -this.twist * 0.6 + this.look.y * calm * (0.55 + 0.45 * id), this.lean * 0.4 + this.look.z * id);
    this.flickT -= dt; if (this.flickT < 0) { this.flickT = 1.4 + Math.random() * 6; this.flick = 1; this.flickEar = Math.random() < 0.6 ? 1 : -1; }
    this.flick = Math.max(0, this.flick - dt * 5.5); const twitch = Math.sin(this.flick * Math.PI * 2) * this.flick * 0.45;
    const flap = this.ear + clamp(-p.vel.y * 0.03, -0.35, 0.35);
    n.earL.rotation.set(-0.12 - g * 0.7 - r * 0.25 + flap, 0, -0.12 - (this.flickEar > 0 ? twitch : 0));
    n.earR.rotation.set(-0.12 - g * 0.7 - r * 0.25 + flap, 0, 0.12 + (this.flickEar < 0 ? twitch : 0));
    this.blink -= dt; if (this.blink < 0) this.blink = 1.8 + Math.random() * 2.8;
    const shut = p.state === 'hurt' || p.state === 'dead' || this.blink < 0.1;
    n.eyes.scale.y = shut ? 0.12 : p.state === 'attack' || p.state === 'charge' ? 0.78 : 1;
    if (q) {
      n.head.rotation.x += q.hx; n.head.rotation.y += q.hy; n.head.rotation.z += q.hz; n.eyes.scale.y *= q.eye; n.body.position.x += q.x; n.body.position.z += q.z; n.body.rotation.z += q.roll;
      n.earL.rotation.x += q.ear * 0.7; n.earR.rotation.x += q.ear * 0.7; n.earL.rotation.z -= Math.max(0, -q.ear) * 0.7; n.earR.rotation.z += Math.max(0, -q.ear) * 0.7;
      // Flat on their back, looking at the sky.
      this.spin.rotation.x -= 1.48 * q.lie; this.spin.position.y = lerp(this.spin.position.y, 0.2, Math.abs(q.lie));
    }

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
    const wid = p.weapon.id, paws = wid === 'claws', main0 = this.arms[wid];
    const idle = this.b.copy(paws ? CLAW_DIR : wid === 'staff' ? STAFF_DIR : REST_DIR).lerp(paws ? CLAW_DIR : BACK_DIR, g).normalize();
    // Standing still, the tip goes down on the turf behind and stays there.
    const wasUp = this.restW < 0.85;
    this.restW += ((still && !paws && wid !== 'staff' ? 1 : 0) - this.restW) * damp(still ? 6 : 14, dt);
    if (wasUp && this.restW >= 0.85) this.onSettle();
    if (this.restW > 0.002) {
      const L = main0.tip.position.y || 1.4, sx = -0.34, sz = -0.94, wx = pos.x + (sx * Math.cos(this.yaw) + sz * Math.sin(this.yaw)) * L * 0.9, wz = pos.z + (sz * Math.cos(this.yaw) - sx * Math.sin(this.yaw)) * L * 0.9;
      const fall = clamp((pos.y + this.grip.y - this.sim.terrain.heightAt(wx, wz) - 0.02) / L, 0.05, 0.85), flat = Math.sqrt(1 - fall * fall);
      idle.lerp(this.vL.set(sx * flat, -fall, sz * flat), this.restW).normalize();
    }
    this.bladeDir.copy(idle).lerp(this.a, sw).normalize();
    this.bladeN.set(1, 0, 0.15).lerp(this.c, sw);
    if (sw > 0.02) {
      const gx = plane === 'flat' ? -0.1 + this.a.x * 0.42 : -0.1, gy = plane === 'flat' ? 0.56 : 0.62 + this.a.y * 0.34, gz = plane === 'flat' ? 0.06 + this.a.z * 0.42 : 0.12 + this.a.z * 0.36;
      this.grip.lerp(this.vL.set(gx, gy, gz), sw);
    }
    if (g > 0.01) this.grip.lerp(paws ? n.handR.position : this.vL.set(-0.3, 0.62, -0.2), g);
    for (const id of WEAPON_IDS) this.arms[id].o.visible = id === wid && !this.bare;
    this.offClaw.o.visible = paws && !this.bare;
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
      const to = this.b.copy(l.to.position); to.y += isLeg ? 0.12 : 0.05; if (isLeg) to.z -= 0.025;
      if (!isLeg) to.addScaledVector(this.c.copy(to).sub(from).normalize(), 0.01); l.limb.update(from, to);
    }
    this.tunic.update(q ? 1 - smooth(0.5, 1, q.sit) : 1);

    this.root.updateMatrixWorld(true);
    main.tip.getWorldPosition(this.tip); main.base.getWorldPosition(this.base);

    // --- cloth, in world space ---
    const bx = this.blown?.x ?? 0, bz = this.blown?.z ?? 0, wind = gust(time), sway = (valueNoise(time * 0.45, 7) - 0.5) * 2, fy = this.yaw + spinYaw;
    const back = this.vL.set(-Math.sin(fy), 0, -Math.cos(fy));
    const cd = Math.min(realDt, 0.05) * (dt > 0 ? 1 : 0.15);
    const root = n.body.localToWorld(this.a.set(0, 0.36, -0.17));
    // The tail says what the face does not: low and slow at rest, straight out behind at a run.
    const happy = -0.28 + 0.22 * sway - this.runW * 0.1 - g * 0.4 + (near < 9 ? 0.45 : 0), side = sway * 0.75 * (1 - this.runW * 0.6);
    this.tail.update(cd, root, this.b.set(back.x + Math.cos(fy) * side, happy, back.z - Math.sin(fy) * side));
    this.scarf.forEach((s, i) => {
      const at = n.body.localToWorld(this.a.set(i ? -0.07 : 0.05, 0.72 - i * 0.03, -0.185));
      const lift = clamp(speed * 0.06, 0, 0.6) + clamp(-p.vel.y * 0.05, -0.4, 0.6) + wind * 0.22;
      const wav = (valueNoise(time * (1.6 + speed * 0.5), 11 + i * 9) - 0.5) * (0.3 + speed * 0.07 + wind * 0.5);
      s.update(cd, at, this.b.set(back.x * (0.3 + speed * 0.12) + back.z * wav + wind * 0.3 + bx * 2.2, -0.85 + lift + Math.hypot(bx, bz) * 0.95, back.z * (0.3 + speed * 0.12) - back.x * wav + wind * 0.08 + bz * 2.2), this.c.set(-back.z, 0.12, back.x));
    });

    // --- contact shadow keeps jumps readable ---
    const ground = this.sim.terrain.heightAt(pos.x, pos.z), hgt = clamp((pos.y - ground) / 3, 0, 1);
    this.shadowBlob.position.set(pos.x, ground + 0.04, pos.z); this.shadowBlob.scale.setScalar(1 - hgt * 0.4);
    (this.shadowBlob.material as THREE.MeshBasicMaterial).opacity = 0.6 * (1 - hgt * 0.4);

    this.flash = Math.max(0, this.flash - realDt * 7);
    const glow = p.state === 'charge' && p.charged ? 0.45 : 0;
    this.fx[0]!.flash(this.flash * 0.6);
    const wf = Math.max(this.flash, glow, p.guaranteedCrit ? 0.35 : 0);
    for (const f of this.weaponFx) { f.flash(wf); f.fade(visibility); }
    for (const f of this.fx) f.fade(visibility);
    for (const m of this.mine) { m.userData.uFade.value = visibility; m.userData.uFlash.value = this.flash * 0.6; }
    const show = visibility > 0.06;
    this.tail.mesh.visible = show; for (const s of this.scarf) s.mesh.visible = show && !this.wrapped;
    for (const l of this.limbs) l.limb.mesh.visible = show;
  }
}
