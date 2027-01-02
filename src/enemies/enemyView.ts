import * as THREE from 'three';
import { assets, node } from '../assets/registry';
import { personalise } from '../assets/materials';
import { AI } from '../data/tuning';
import { GROUP } from '../data/troupe';
import type { EnemyId } from '../data/enemies';
import { clamp, lerp, lerpAngle, smooth } from '../core/math';
import type { Sim } from '../core/sim';
import type { SimEvent } from '../core/events';
import type { Enemy } from './enemy';
import { softDisc } from '../assets/soft';
import { valueNoise } from '../world/terrain';

const PARTS = ['body', 'head', 'footL', 'footR', 'footBL', 'footBR', 'wingL', 'wingR', 'lid', 'bulb', 'arm'] as const;

class View {
  /** Standing between the camera and him. */
  hid = false;
  readonly root = new THREE.Group();
  readonly n: Record<(typeof PARTS)[number], THREE.Object3D>;
  private readonly rest = new Map<THREE.Object3D, THREE.Vector3>();
  readonly fx: ReturnType<typeof personalise>;
  owner: Enemy | null = null; generation = -1;
  flash = 0; sq = 0; sqV = 0; phase = Math.random() * 9; tilt = 0; clock = 0; dirX = 0; dirZ = 0; spawnT = 0;
  startle = 0; startleT = 1 + Math.random() * 4; startleYaw = 0;

  constructor(readonly type: EnemyId, scene: THREE.Scene) {
    const m = assets.create(type);
    this.fx = personalise(m);
    this.n = Object.fromEntries(PARTS.map((k) => [k, node(m, k)])) as typeof this.n;
    for (const o of Object.values(this.n)) this.rest.set(o, o.position.clone());
    m.traverse((o) => { if (o.name === 'fur') this.hair.push(o); });
    this.root.add(m); scene.add(this.root);
  }
  /** Loose strands are only drawn when you are close enough to see them. */
  hair: THREE.Object3D[] = [];
  home(o: THREE.Object3D) { return this.rest.get(o)!; }
}

/** Pooled per type; a view is lent to a live enemy and returned on death. */
export class EnemyViews {
  private readonly pool: View[] = [];
  private readonly byIndex: (View | null)[];

  constructor(private readonly sim: Sim, private readonly scene: THREE.Scene, private readonly blobs = new Blobs(scene, sim.enemies.length), private readonly soft = new Blobs(scene, sim.enemies.length, true), private readonly props = new Extras(scene, sim.enemies.length)) {
    this.byIndex = sim.enemies.map(() => null);
  }

  /** Build one of each model up front so the first fight does not hitch. */
  warm(counts: Partial<Record<EnemyId, number>>) {
    for (const [t, c] of Object.entries(counts) as [EnemyId, number][]) for (let i = 0; i < c; i++) { const v = new View(t, this.scene); v.root.visible = false; this.pool.push(v); }
  }

  handle(e: SimEvent) {
    if (!('enemy' in e)) return;
    const v = this.byIndex[e.enemy];
    if (!v) return;
    if (e.type === 'hit') { v.flash = 1; v.sqV -= e.crit || e.heavy ? 11 : 7; v.dirX = e.dx; v.dirZ = e.dz; v.tilt = e.heavy ? 0.6 : 0.35; }
    else if (e.type === 'blocked') { v.flash = 0.35; v.sqV -= 2.5; }
    else if (e.type === 'alert' || e.type === 'call' || e.type === 'panic') v.sqV += 7;
    else if (e.type === 'rage') { v.sqV += 12; v.flash = 0.5; }
    else if (e.type === 'parry') { v.flash = e.bolt ? 0 : e.sharp ? 0.9 : 0.5; v.sqV -= 9; v.dirX = e.dx; v.dirZ = e.dz; v.tilt = e.sharp ? 0.8 : 0.45; }
  }

  /** Where the camera is, if there is one. */
  eye: THREE.Vector3 | null = null;

  update(dt: number, realDt: number, time: number, alpha: number, frozen: boolean) {
    this.blobs.begin(); this.soft.begin(); this.props.begin();
    for (const e of this.sim.enemies) {
      let v = this.byIndex[e.index] ?? null;
      if (v && (!e.active || v.generation !== e.generation)) { v.owner = null; v.root.visible = false; this.byIndex[e.index] = v = null; }
      if (!e.active) continue;
      if (!v) {
        v = this.pool.find((q) => !q.owner && q.type === e.def.id) ?? null;
        if (!v) { v = new View(e.def.id, this.scene); this.pool.push(v); }
        v.owner = e; v.generation = e.generation; v.root.visible = true; v.flash = v.sq = v.sqV = v.tilt = 0; v.spawnT = e.there ? 1 : 0;
        this.byIndex[e.index] = v;
      }
      this.pose(v, e, dt, realDt, time, alpha, frozen);
    }
    this.blobs.end(); this.soft.end(); this.props.end();
  }

  /** The ones who fight together: a body for every blow, so the shape says what is coming as well as the colour. */
  private company(v: View, e: Enemy, time: number, run: number, ph: number, w: number, coil: number, snap: number) {
    const n = v.n, st = Math.sin(ph), q = { sy: 1, wide: 1, lift: 0, pitch: 0, roll: 0 }, busy = e.state === 'telegraph' || e.state === 'attack', pose = busy ? e.atk.pose : e.state === 'search' ? 'look' : '', tired = e.state === 'recover' ? smooth(0, 0.15, e.stateT) * (1 - smooth(e.atk.recover - 0.25, e.atk.recover, e.stateT)) : 0;
    for (const o of [n.body, n.head, n.lid, n.arm, n.wingL, n.wingR]) o.rotation.set(0, 0, 0);
    const look = pose === 'look' ? Math.sin(time * 1.7) * 0.5 : 0;
    switch (e.def.id) {
      case 'kettleback': {
        const s1 = Math.sin(ph * 1.1); q.lift = Math.abs(s1) * 0.05 * run; q.roll = s1 * 0.07 * run;
        for (const [o, s] of [[n.footL, 1], [n.footR, -1], [n.footBL, -1], [n.footBR, 1]] as const) { o.position.z += s1 * s * 0.18 * run; o.position.y += Math.max(0, s1 * s) * 0.12 * run; }
        n.lid.visible = e.shielded; n.lid.position.y += Math.sin(time * 2) * 0.03; n.head.position.z -= e.shielded ? 0.12 : 0; n.head.rotation.y = look;
        if (pose === 'shove') { // Back onto its heels, then the whole weight goes into the lid.
          q.pitch = -0.28 * coil + 0.34 * snap; n.body.position.z += -0.42 * coil + 0.62 * snap; n.lid.position.z += -0.5 * coil + 0.95 * snap; n.lid.position.y += 0.16 * coil; n.lid.rotation.x = 0.45 * coil - 0.2 * snap; n.head.position.z += -0.2 * coil + 0.5 * snap; n.head.rotation.x = 0.3 * coil;
          n.footL.position.z += -0.3 * coil + 0.62 * snap; n.footR.position.z += -0.15 * coil + 0.55 * snap; n.footBL.position.z += -0.2 * coil + 0.45 * snap; n.footBR.position.z += -0.3 * coil + 0.35 * snap;
        } else if (pose === 'stomp') { q.pitch = -0.6 * coil + 0.3 * snap; q.lift += 0.95 * coil; q.wide = 1 + 0.2 * snap; q.sy = 1 - 0.25 * snap; n.lid.position.y += q.lift * 0.8; for (const o of [n.footL, n.footR]) o.position.y += 1.3 * coil; for (const o of [n.footBL, n.footBR]) o.position.y += 0.6 * coil; }
        else if (pose === 'charge') { // Head down, scraping, and steam.
          q.pitch = 0.42 * coil + 0.2 * snap; n.body.position.z -= 0.4 * coil; q.roll = Math.sin(time * 34) * 0.06 * w; n.footL.position.z += Math.sin(time * 15) * 0.25 * coil; n.footR.position.z -= Math.sin(time * 15) * 0.25 * coil; for (const o of [n.footL, n.footR, n.footBL, n.footBR]) o.position.z -= 0.25 * coil; q.sy = 1 + 0.08 * w; }
        if (e.angry && !busy) q.roll += Math.sin(time * 22) * 0.03;
        q.pitch += 0.2 * tired; q.sy *= 1 - 0.06 * tired * (1 + Math.sin(time * 8)); break;
      }
      case 'puffspitter': {
        q.lift = Math.abs(Math.sin(ph * 1.2)) * 0.09 * run; q.roll = Math.sin(ph * 1.2) * 0.14 * run; let sw = 1 + Math.sin(time * 3) * 0.02, tip = Math.sin(time * 1.7) * 0.05 + 0.25 * tired; n.body.rotation.y = look;
        if (pose === 'spit') { const fill = smooth(0, 0.7, w) * (1 - smooth(0.74, 0.8, w)), out = smooth(0.74, 0.8, w) * (1 - smooth(0.85, 1, w)); sw = 1 + 0.42 * fill - 0.2 * out; tip = -0.55 * fill + 0.5 * out; } // Fills its cheeks, then lets go.
        else if (pose === 'lob') { const puff = Math.exp(-w * 7); sw = 1 + 0.38 * puff; tip = -0.85 * puff - 0.2 * (1 - w); }
        else if (pose === 'spores') { sw = 1 + 0.5 * smooth(0, 0.8, w) - 0.4 * snap; q.sy = 1 - 0.22 * coil + 0.15 * snap; q.roll += Math.sin(time * 40) * 0.05 * w; tip = 0.3 * coil; }
        else if (e.scared > 0) { q.roll += Math.sin(time * 26) * 0.16; q.lift += Math.abs(Math.sin(time * 13)) * 0.14; }
        n.body.scale.set(sw, 2 - sw > 0.7 ? 1 + (1 - sw) * 0.5 : 0.85, sw); n.body.userData.tip = tip; break;
      }
      case 'dartmoth': {
        let f = Math.sin(time * (26 + 26 * coil)) * (0.75 - 0.55 * snap); q.lift = Math.sin(time * 4 + ph * 0.3) * 0.09; q.roll = Math.sin(time * 2.3) * 0.08; q.pitch = 0.18 * run + 0.05; n.body.rotation.y = look;
        if (pose === 'dart') { q.lift += 0.25 * coil - 0.35 * snap; q.pitch += 0.35 * coil; n.body.position.z -= 0.55 * coil; n.wingL.rotation.y = 0.9 * snap; n.wingR.rotation.y = -0.9 * snap; }
        else if (pose === 'skim') { // Right down in the grass, wings flat.
          q.lift = -0.62 * smooth(0, 0.35, w) * (e.state === 'attack' ? 1 - smooth(0.05, 0.2, e.stateT) : 1); f *= 0.25; q.pitch = -0.12; q.roll = Math.sin(time * 30) * 0.05 * w; n.body.position.z -= 0.35 * coil; }
        else if (pose === 'drop') { q.lift += 2.5 * smooth(0, 0.5, w) * (1 - smooth(0.74, 1, w)); q.pitch = 1.25 * smooth(0.5, 0.8, w) * (e.state === 'attack' ? 1 - smooth(0.05, 0.2, e.stateT) : 1); f *= 1 - 0.8 * smooth(0.6, 0.8, w); }
        q.lift -= 0.45 * tired; q.pitch += 0.25 * tired; f *= 1 - 0.5 * tired;
        n.wingL.rotation.z = f + 0.25; n.wingR.rotation.z = -f - 0.25; break;
      }
      case 'snagmole': {
        const out = pose === 'under' ? (e.state === 'attack' ? 1 : 0) : 0, up = e.state === 'recover' && e.atk.pose === 'under' ? Math.exp(-e.stateT * 5) : 0, o = Math.max(out, up);
        q.lift = Math.abs(st) * 0.05 * run + 0.9 * o; q.roll = st * 0.08 * run; q.pitch = -0.35 * o + 0.22 * tired; q.sy = 1 + 0.2 * o - 0.05 * tired * (1 + Math.sin(time * 9)); n.body.rotation.y = look;
        n.wingL.rotation.x = n.wingR.rotation.x = -1.7 * o + 0.5 * tired; n.wingL.position.z += st * 0.12 * run; n.wingR.position.z -= st * 0.12 * run;
        if (pose === 'clawL' || pose === 'clawR') { const k = pose === 'clawL' ? 1 : -1, a = k > 0 ? n.wingL : n.wingR; a.rotation.x = -2.1 * coil + 0.5 * snap; a.position.y += 0.5 * coil; a.position.z += -0.15 * coil + 0.55 * snap; a.position.x -= 0.3 * k * snap; n.body.rotation.y = k * (0.55 * coil - 0.6 * snap); n.body.position.z += 0.4 * snap; q.pitch = -0.2 * coil + 0.3 * snap; }
        else if (pose === 'sweep') { const turn = smooth(0.72, 1, w) * Math.PI * 2; q.sy = 1 - 0.34 * smooth(0, 0.4, w) * (1 - snap * 0.6); q.wide = 1 + 0.2 * coil; n.body.rotation.y = -0.9 * coil + (e.state === 'telegraph' ? turn : 0); n.wingL.rotation.z = -1.1 * Math.max(coil, snap); n.wingR.rotation.z = 1.1 * Math.max(coil, snap); }
        n.footL.position.y += q.lift * 0.9; n.footR.position.y += q.lift * 0.9; break;
      }
    }
    return q;
  }
  /** And each of them goes in its own way. */
  private fall(v: View, e: Enemy, time: number) {
    const n = v.n, t = e.stateT, k = clamp(t / GROUP.fall, 0, 1), gone = 1 - smooth(0.78, 1, k) * 0.999, q = { scale: gone, sy: 1, wide: 1, lift: 0, pitch: 0, roll: 0 };
    switch (e.def.id) {
      // Over on its side, rocking, like something dropped in a kitchen.
      case 'kettleback': q.roll = 1.45 * smooth(0, 0.22, t) + Math.sin(t * 15) * 0.22 * Math.exp(-t * 4) * smooth(0.2, 0.3, t); q.lift = 0.3 * Math.sin(Math.PI * smooth(0, 0.22, t)); n.lid.visible = false; break;
      // All the air goes out of it.
      case 'puffspitter': { const f = smooth(0, 0.6, t); n.body.scale.set(1 + 0.2 * Math.sin(t * 40) * (1 - f) + 0.25 * f, 1 - 0.75 * f, 1 + 0.25 * f); n.body.userData.tip = 0.7 * f; q.roll = Math.sin(t * 34) * 0.3 * (1 - f); break; }
      // Round and round, and down, with its wings shut.
      case 'dartmoth': { const f = smooth(0, 0.6, t); n.body.rotation.y = t * 13 * (1 - f * 0.5); q.lift = 0.5 * Math.sin(Math.PI * Math.min(1, t * 2.4)) - 0.85 * f; n.wingL.rotation.z = 0.25 + 1.2 * f + Math.sin(time * 40) * 0.3 * (1 - f); n.wingR.rotation.z = -n.wingL.rotation.z; q.pitch = 0.5 * f; break; }
      // Back where it came from. The hat goes last.
      case 'snagmole': { const f = smooth(0.15, 0.85, t); q.scale = 1; q.lift = -1.5 * f; n.wingL.rotation.x = n.wingR.rotation.x = -2.2; n.wingL.position.y -= 1.5 * f; n.wingR.position.y -= 1.5 * f; n.footL.position.y -= 1.5 * f; n.footR.position.y -= 1.5 * f; q.roll = Math.sin(t * 20) * 0.1 * (1 - f); break; }
    }
    return q;
  }

  private pose(v: View, e: Enemy, dt: number, realDt: number, now: number, alpha: number, frozen: boolean) {
    // A chilled enemy animates slowly and a frozen one not at all.
    dt *= e.frozen ? 0 : e.timeScale;
    const time = (v.clock += dt) + v.root.id;
    const n = v.n, h = Math.min(realDt, 1 / 30);
    v.sqV += (-240 * v.sq - 15 * v.sqV) * h; v.sq = clamp(v.sq + v.sqV * h, -0.45, 0.45);
    v.flash = Math.max(0, v.flash - realDt * (frozen ? 2 : 9));
    v.tilt *= Math.exp(-8 * dt); v.spawnT += dt;
    const x = lerp(e.prev.x, e.pos.x, alpha), y = lerp(e.prev.y, e.pos.y, alpha), z = lerp(e.prev.z, e.pos.z, alpha);
    const near = Math.hypot(x - this.sim.player.pos.x, z - this.sim.player.pos.z) < 15; for (const o of v.hair) o.visible = near;
    const speed = Math.hypot(e.vel.x, e.vel.z);
    v.phase += dt * (3 + speed * 2.2);
    const ph = v.phase, w = e.windup, run = clamp(speed / e.def.speed, 0, 1);

    // Struck enemies shiver during hit-stop.
    const j = frozen && v.flash > 0.3 ? 0.05 : 0;
    v.root.position.set(x + Math.sin(now * 190) * j, y, z + Math.cos(now * 170) * j);
    v.root.rotation.y = lerpAngle(e.prevYaw, e.yaw, alpha);
    let sy = 1 + v.sq, wide = 1, lift = 0, pitch = 0, roll = 0;

    // Windup coils back; the strike snaps through on the last 14% so it lands with the marker.
    const coil = smooth(0, 0.55, w) * (1 - smooth(0.86, 1, w)), snap = e.state === 'attack' ? 1 - smooth(0.06, AI.followThrough, e.stateT) : smooth(0.86, 1, w);
    for (const o of Object.values(n)) o.position.copy(v.home(o));
    if (e.troupe) { const q = this.company(v, e, time, run, ph, w, coil, snap); sy *= q.sy; wide = q.wide; lift = q.lift; pitch = q.pitch; roll = q.roll; } else switch (e.def.id) {
      case 'fluffmite': {
        // It weighs nothing and moves like it: a short push, a long float, a soft stop.
        const beat = (ph / Math.PI) % 1, float = Math.sin(Math.PI * beat ** 0.7), hop = float * 0.24 * run, land = Math.exp(-beat * 9) * run;
        lift = hop; sy *= 1 + hop * 0.35 - 0.17 * land;
        // At rest it lies still until some draught startles it. No two on the same draught.
        v.startleT -= dt; if (v.startleT < 0) { v.startleT = 1.6 + Math.random() * 5.5; v.startle = 1; v.startleYaw = (Math.random() - 0.5) * 0.9; }
        v.startle = Math.max(0, v.startle - dt * 1.7); const calm = 1 - Math.max(run, w > 0 ? 1 : 0), jump = Math.sin(Math.PI * Math.min(1, (1 - v.startle) * 3.2)) * calm * (v.startle > 0 ? 1 : 0);
        lift += Math.max(0, jump) * 0.07; sy *= 1 + jump * 0.05; n.body.rotation.y = v.startleYaw * smooth(1, 0.7, v.startle) * smooth(0, 0.6, v.startle) * calm; roll = (valueNoise(time * 0.35, v.root.id) - 0.5) * 0.12 * calm + Math.sin(ph) * 0.06 * run;
        pitch = -0.55 * coil + 0.75 * snap; lift += 0.35 * coil + 0.1 * snap; sy *= 1 - 0.14 * coil + 0.12 * snap;
        n.body.position.z += -0.2 * coil + 0.85 * snap;
        n.footL.position.y += lift * 0.85; n.footR.position.y += lift * 0.6;
        n.footL.position.z += Math.cos(ph) * 0.12 * run; n.footR.position.z -= Math.cos(ph) * 0.12 * run;
        break;
      }
      case 'dartmoth': {
        const flap = Math.sin(time * (26 + 26 * coil)) * (0.75 - 0.55 * snap);
        n.wingL.rotation.z = flap + 0.25; n.wingR.rotation.z = -flap - 0.25;
        n.wingL.rotation.y = 0.9 * snap; n.wingR.rotation.y = -0.9 * snap;
        lift = Math.sin(time * 4 + ph * 0.3) * 0.09 + 0.25 * coil - 0.35 * snap;
        pitch = 0.18 * run + 0.35 * coil + 0.05; n.body.position.z -= 0.45 * coil;
        roll = Math.sin(time * 2.3) * 0.08;
        break;
      }
      case 'puffspitter': {
        lift = Math.abs(Math.sin(ph * 1.2)) * 0.09 * run; roll = Math.sin(ph * 1.2) * 0.12 * run;
        // The shot leaves at the start of the telegraph: puff, then recover while it flies.
        const puff = e.state === 'telegraph' ? Math.exp(-w * 7) : 0;
        n.body.scale.set(1 + 0.38 * puff, 1 - 0.22 * puff + Math.sin(time * 3) * 0.02, 1 + 0.38 * puff); n.body.rotation.x = -0.45 * puff + Math.sin(time * 1.7) * 0.05;
        break;
      }
      case 'kettleback': {
        const st = Math.sin(ph * 1.1);
        lift = Math.abs(st) * 0.05 * run; roll = st * 0.07 * run;
        for (const [o, s] of [[n.footL, 1], [n.footR, -1], [n.footBL, -1], [n.footBR, 1]] as const) { o.position.z += st * s * 0.18 * run; o.position.y += Math.max(0, st * s) * 0.12 * run; }
        pitch = -0.6 * coil + 0.3 * snap; lift += 0.75 * coil; wide = 1 + 0.16 * snap; sy *= 1 - 0.22 * snap;
        n.lid.visible = e.shielded; n.lid.position.y += Math.sin(time * 2) * 0.03 + lift * 0.6; n.lid.position.z += e.state === 'telegraph' ? -0.15 : 0;
        n.head.position.z -= e.shielded ? 0.12 : 0;
        break;
      }
      case 'dustbunny': case 'dustkit': {
        const big = e.def.id === 'dustbunny' ? 1 : 0.55, hop = Math.abs(Math.sin(ph * 0.9)) * 0.3 * run;
        lift = (hop + 0.95 * coil * big) + Math.sin(time * 2.6) * 0.012; sy *= 1 + hop * 0.35 - 0.2 * snap; wide = 1 + 0.14 * snap; pitch = -0.25 * coil + (big < 1 ? 0.8 : 0.2) * snap;
        if (big < 1) n.body.position.z += 0.5 * snap;
        for (const [o, k] of [[n.wingL, 1], [n.wingR, -1]] as const) o.rotation.set(-0.25 * run - hop * 1.6 + 0.7 * coil - 0.5 * snap, 0, -k * (0.16 + 0.25 * snap + Math.max(0, Math.sin(time * 1.3 + k) - 0.9) * 3));
        n.footL.position.y += lift * 0.8; n.footR.position.y += lift * 0.8;
        break;
      }
      case 'fizzbug': {
        const st = Math.sin(ph * 1.5), pulse = Math.sin(w * w * 60) * 0.5 + 0.5;
        lift = Math.abs(st) * 0.08 * run; roll = st * 0.1 * run;
        for (const [o, k] of [[n.footL, 1], [n.footR, -1], [n.footBL, -1], [n.footBR, 1]] as const) o.position.z += st * k * 0.12 * run;
        if (e.state === 'telegraph') { wide = 1 + 0.32 * w + 0.09 * pulse; sy *= 1 + 0.26 * w + 0.06 * pulse; roll = Math.sin(time * 50) * 0.05 * w; v.flash = Math.max(v.flash, pulse * w * 0.6); }
        n.bulb.scale.setScalar(0.8 + 0.4 * Math.sin(time * 31) + w * 1.6);
        break;
      }
      case 'snagmole': {
        const st = Math.sin(ph), out = e.state === 'attack' ? 1 : e.state === 'recover' ? Math.exp(-e.stateT * 5) : 0, tired = e.state === 'recover' ? 1 - out : 0;
        lift = Math.abs(st) * 0.05 * run + 0.9 * out; roll = st * 0.08 * run; pitch = -0.35 * out + 0.22 * tired; sy *= 1 + 0.2 * out - 0.05 * tired * (1 + Math.sin(time * 9));
        n.wingL.rotation.x = n.wingR.rotation.x = -1.7 * out + 0.5 * tired; n.wingL.position.z += st * 0.12 * run; n.wingR.position.z -= st * 0.12 * run;
        n.footL.position.y += lift * 0.9; n.footR.position.y += lift * 0.9;
        break;
      }
      case 'hushbell': {
        const ring = e.state === 'telegraph' ? Math.sin(time * 16) * 0.3 * smooth(0, 0.2, w) : 0;
        lift = Math.sin(time * 2.4) * 0.1 + 0.35 * smooth(0, 0.4, w) * (e.state === 'telegraph' ? 1 : 0); roll = ring + Math.sin(time * 1.7) * 0.05; pitch = 0.16 * run;
        const flap = Math.sin(time * 14) * 0.45; n.wingL.rotation.z = flap; n.wingR.rotation.z = -flap; n.bulb.position.x -= ring * 0.7;
        break;
      }
      case 'knitwitch': {
        const busy = e.state === 'telegraph' ? 1 : 0.25, st = Math.sin(ph);
        lift = Math.abs(st) * 0.06 * run + 0.12 * coil; roll = st * 0.06 * run; pitch = -0.12 * coil + 0.15 * snap;
        n.wingL.rotation.set(Math.sin(time * 18) * 0.35 * busy, 0, 0.55); n.wingR.rotation.set(-Math.sin(time * 18) * 0.35 * busy, 0, -0.55);
        n.head.rotation.x = 0.12 + Math.sin(time * 2) * 0.05 - 0.4 * coil;
        break;
      }
      case 'silkblade': {
        const st = Math.sin(ph * 0.9), cut = e.step === 1 ? -1 : 1;
        lift = Math.abs(st) * 0.05 * run + Math.sin(time * 2) * 0.012; pitch = 0.14 * run;
        n.footL.position.z += st * 0.28 * run; n.footR.position.z -= st * 0.28 * run;
        const fan = 0.25 + 0.35 * run + 0.75 * coil + Math.sin(time * 3) * 0.05; n.wingL.rotation.y = fan; n.wingR.rotation.y = -fan;
        n.arm.rotation.set(-0.25, 0.15 + Math.sin(time * 2) * 0.04, 0);
        if (e.state === 'telegraph' || e.state === 'attack') {
          if (e.step === 2) { n.arm.rotation.set(-0.05, 0, 0); n.arm.position.z += -0.42 * coil + 0.4 * snap; pitch = -0.18 * coil + 0.5 * snap; n.footL.position.z += 0.35 * snap; n.footR.position.z -= 0.35 * snap; }
          else { n.arm.rotation.set(-0.55 * coil, cut * (-1.9 * coil + 1.5 * snap), 0); n.body.rotation.y = cut * (-0.6 * coil + 0.7 * snap); pitch = 0.2 * snap; }
        } else n.body.rotation.y = 0;
        if (e.state === 'recover') { pitch = 0.28; n.arm.rotation.x = 0.5; }
        break;
      }
    }
    // Down on one knee, and staying there.
    if (e.yielded) { pitch = 0.5; lift = -0.22; roll = 0.08; n.footL.position.z += 0.25; n.footR.position.z -= 0.35; n.arm.rotation.set(0.95, 0.1, 0); }
    if (e.frozen) { lift = 0; sy = 1 + v.sq; } else if (e.state === 'stagger') { roll = Math.sin(time * 13) * 0.2; pitch = 0.18; lift = 0; sy *= 0.9; }
    else if (e.state === 'alert') { lift += Math.sin(clamp(e.stateT / 0.3, 0, 1) * Math.PI) * 0.4; }
    let scale = smooth(0, 0.25, v.spawnT);
    if (e.state === 'dead' && e.troupe) { const q = this.fall(v, e, time); scale = q.scale; sy = q.sy; wide = q.wide; lift = q.lift; pitch = q.pitch; roll = q.roll; }
    else if (e.state === 'dead') {
      const k = e.stateT / AI.deathTime;
      if (e.def.id === 'fluffmite') { scale = 1 - smooth(0.45, 1, k) * 0.999; sy *= 1 - 0.72 * smooth(0, 0.5, k); wide = 1 + 0.35 * smooth(0, 0.5, k); pitch = lift = 0; } else {
      scale = k < 0.35 ? 1 + k * 0.9 : Math.max(0.001, 1.3 * (1 - (k - 0.35) / 0.65)); v.flash = Math.max(v.flash, 0.6 * k); pitch -= k * 1.6; lift += k * 0.9; }
    }
    // Lean away along the blow, in local space.
    const ry = v.root.rotation.y, lz = v.dirX * Math.sin(ry) + v.dirZ * Math.cos(ry), lx = v.dirX * Math.cos(ry) - v.dirZ * Math.sin(ry);
    n.body.rotation.x = (e.def.id === 'puffspitter' ? e.troupe ? (n.body.userData.tip as number ?? 0) : n.body.rotation.x : pitch) + lz * v.tilt; n.body.rotation.z = roll - lx * v.tilt;
    n.body.position.y += lift;
    const f = 1 / Math.sqrt(sy);
    scale *= e.def.scale ?? 1;
    v.root.scale.set(f * wide * scale, sy * scale, f * wide * scale);
    v.fx.flash(e.def.id === 'fluffmite' ? (e.state === 'telegraph' ? 0.35 * smooth(0.8, 0.95, w) : 0) : clamp(v.flash + (e.state === 'telegraph' ? 0.22 * smooth(0.8, 0.95, w) : 0), 0, 1));
    const hot = e.burning ? 0.3 + 0.14 * Math.sin(now * 17) : 0;
    if (e.frozen) v.fx.tint(0.75, 1.15, 1.4, 0.75); else if (hot) v.fx.tint(1.5, 0.6, 0.2, hot); else v.fx.tint(0.6, 1, 1.4, e.chilled ? 0.45 : 0);
    if (e.troupe && this.eye) { // Nobody gets to be the whole screen: a body this close to the camera steps out of the picture. Its marker stays.
      const c = this.eye, p = this.sim.player.pos, dx = p.x - c.x, dz = p.z - c.z, l = Math.hypot(dx, dz) || 1, k = ((x - c.x) * dx + (z - c.z) * dz) / l, off = Math.abs((x - c.x) * dz - (z - c.z) * dx) / l, m = v.hid ? 0.3 : 0;
      v.hid = k > -0.6 - m && k < Math.min(3.2, l - 1.2) + m && off < e.def.radius + 0.55 + m;
    } else v.hid = false;
    v.root.visible = !e.buried && !v.hid;
    if (e.buried) { this.props.mound(x, this.sim.terrain.heightAt(x, z), z, 0.62 + 0.5 * w + Math.sin(now * 38) * 0.05 * w); return; }
    if (e.frozen) this.props.ice(x, y, z, e.def.radius * 1.3 + 0.12, e.def.height * 1.12, v.root.rotation.y);
    if (e.def.id === 'fluffmite') this.soft.add(x, this.sim.terrain.heightAt(x, z) + 0.04, z, e.def.radius * 1.9 * scale / (e.def.scale ?? 1));
    else this.blobs.add(x, this.sim.terrain.heightAt(x, z) + 0.05, z, e.def.radius * 1.15 * scale / (e.def.scale ?? 1));
  }
}

/** Soft contact shadows for the whole crowd in one draw call. */
class Blobs {
  private readonly mesh: THREE.InstancedMesh; private i = 0; private readonly m = new THREE.Matrix4();
  constructor(scene: THREE.Scene, n: number, soft = false) {
    this.mesh = new THREE.InstancedMesh((soft ? new THREE.PlaneGeometry(2, 2) : new THREE.CircleGeometry(1, 18)).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: soft ? softDisc() : null, color: soft ? 0x14110e : 0x1a1030, transparent: true, opacity: soft ? 0.65 : 0.3, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), n);
    this.mesh.frustumCulled = false; scene.add(this.mesh);
  }
  begin() { this.i = 0; }
  add(x: number, y: number, z: number, r: number) { this.mesh.setMatrixAt(this.i++, this.m.makeScale(r, 1, r).setPosition(x, y, z)); }
  end() { this.mesh.count = this.i; this.mesh.instanceMatrix.needsUpdate = true; }
}

/** Ice around frozen enemies and the travelling mound over a buried one. */
class Extras {
  private readonly ices: THREE.InstancedMesh; private readonly mounds: THREE.InstancedMesh; private a = 0; private b = 0;
  private readonly m = new THREE.Matrix4(); private readonly q = new THREE.Quaternion(); private readonly p = new THREE.Vector3(); private readonly s = new THREE.Vector3(); private static readonly UP = new THREE.Vector3(0, 1, 0);
  constructor(scene: THREE.Scene, n: number) {
    const g = new THREE.CylinderGeometry(0.72, 1, 1, 6).translate(0, 0.5, 0);
    this.ices = new THREE.InstancedMesh(g, new THREE.MeshPhongMaterial({ color: 0x9fe8ff, emissive: 0x2a6f9a, specular: 0xffffff, shininess: 90, flatShading: true, transparent: true, opacity: 0.5, depthWrite: false }), n);
    this.mounds = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 0.75, 9, 2).translate(0, 0.25, 0), new THREE.MeshLambertMaterial({ color: 0x8a6244, flatShading: true }), n);
    for (const o of [this.ices, this.mounds]) { o.frustumCulled = false; o.count = 0; scene.add(o); }
    this.ices.renderOrder = 5;
  }
  begin() { this.a = this.b = 0; }
  ice(x: number, y: number, z: number, r: number, h: number, yaw: number) { this.ices.setMatrixAt(this.a++, this.m.compose(this.p.set(x, y - 0.05, z), this.q.setFromAxisAngle(Extras.UP, yaw), this.s.set(r, h, r))); }
  mound(x: number, y: number, z: number, r: number) { this.mounds.setMatrixAt(this.b++, this.m.compose(this.p.set(x, y - 0.05, z), this.q.identity(), this.s.set(r, r, r))); }
  end() { this.ices.count = this.a; this.mounds.count = this.b; this.ices.instanceMatrix.needsUpdate = this.mounds.instanceMatrix.needsUpdate = true; }
}
