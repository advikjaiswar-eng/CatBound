import * as THREE from 'three';
import { CAMERA } from '../data/tuning';
import { angleDelta, clamp, damp, lerp, lerpAngle, v3, yawOf, type V3 } from '../core/math';
import type { Sim } from '../core/sim';

/** Third-person orbit camera. Runs per rendered frame on interpolated positions. */
export class CameraRig {
  readonly camera = new THREE.PerspectiveCamera(CAMERA.fov, 16 / 9, 0.1, 420);
  yaw = 0; pitch: number = CAMERA.startPitch;
  /** 1 = hero fully visible, 0 = camera is inside the hero. */
  heroVisibility = 1;
  shakeScale = 1;

  private readonly pivot = v3();
  private readonly dir = v3();
  private dist: number = CAMERA.distance;
  private want: number = CAMERA.distance;
  private trauma = 0;
  private kickX = 0; private kickZ = 0;
  private t = 0;
  private lockBlend = 0;
  private readonly lockPos = v3();
  private readonly look = new THREE.Vector3();

  constructor(private readonly sim: Sim) {}

  shake(amount: number) { this.trauma = Math.min(1, this.trauma + amount); }
  /** Directional punch along a world-space hit direction. */
  kick(x: number, z: number, m: number) { this.kickX += x * m; this.kickZ += z * m; }

  snap(hero: V3, yaw: number) {
    this.pivot.x = hero.x; this.pivot.y = hero.y + CAMERA.pivotHeight; this.pivot.z = hero.z;
    this.yaw = yaw; this.pitch = CAMERA.startPitch;
    this.dist = this.want = CAMERA.distance;
    this.trauma = 0; this.lockBlend = 0;
  }

  update(dt: number, hero: V3, target: V3 | null, lookX: number, lookY: number) {
    const sim = this.sim;
    this.t += dt;
    if (target) { this.lockPos.x = target.x; this.lockPos.y = target.y; this.lockPos.z = target.z; }
    this.lockBlend += ((target ? 1 : 0) - this.lockBlend) * damp(CAMERA.lockDamp, dt);

    // Orientation
    if (target) {
      const dx = target.x - hero.x, dz = target.z - hero.z, d = Math.hypot(dx, dz);
      if (d > 0.6) this.yaw = lerpAngle(this.yaw, yawOf(dx, dz), damp(CAMERA.lockDamp * clamp(d / 3, 0.25, 1), dt));
      this.pitch += (CAMERA.lockPitch + clamp((3 - d) * 0.06, 0, 0.15) - this.pitch) * damp(CAMERA.lockDamp * 0.6, dt);
    } else {
      this.yaw -= lookX;
      this.pitch += lookY;
    }
    this.pitch = clamp(this.pitch, CAMERA.pitchMin, CAMERA.pitchMax);

    // Pivot: tight horizontally, softer vertically so jumps do not jerk the view.
    const lead = this.lockBlend * 0.32;
    const reach = Math.hypot(this.lockPos.x - hero.x, this.lockPos.z - hero.z);
    const k = Math.min(1, 7 / Math.max(reach, 1e-3)) * lead;
    const px = hero.x + (this.lockPos.x - hero.x) * k, pz = hero.z + (this.lockPos.z - hero.z) * k;
    const hx = damp(CAMERA.pivotDamp, dt);
    this.pivot.x += (px - this.pivot.x) * hx; this.pivot.z += (pz - this.pivot.z) * hx;
    this.pivot.y += (hero.y + CAMERA.pivotHeight - this.pivot.y) * damp(CAMERA.pivotDampY, dt);

    // Distance: pull back for groups, gallops and far lock targets.
    let crowd = 0;
    for (const e of sim.enemies) if (e.engaged) crowd++;
    let goal = CAMERA.distance;
    if (crowd >= CAMERA.groupCount) goal += CAMERA.groupExtra;
    if (sim.player.galloping) goal += CAMERA.gallopExtra;
    goal += this.lockBlend * (CAMERA.lockExtra + clamp(reach - 4, 0, 9) * 0.35);
    this.want += (goal - this.want) * damp(2.5, dt);

    // Collision: instant in, slow out.
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    this.dir.x = -Math.sin(this.yaw) * cp; this.dir.y = sp; this.dir.z = -Math.cos(this.yaw) * cp;
    // Start the sweep above the hero, not at the pivot, so it never begins inside a wall.
    const start = { x: this.pivot.x, y: Math.max(this.pivot.y, sim.terrain.heightAt(this.pivot.x, this.pivot.z) + 0.6), z: this.pivot.z };
    // The pivot can lag or lean toward a lock target; keep it on the hero's side of any wall.
    this.confine({ x: hero.x, y: hero.y + CAMERA.pivotHeight, z: hero.z }, start);
    const free = Math.max(CAMERA.minDistance * 0.4, sim.physics.cameraSweep(start, this.dir, this.want));
    this.dist = free < this.dist ? free : this.dist + (free - this.dist) * damp(CAMERA.returnDamp, dt);

    const pos = this.camera.position;
    pos.set(start.x + this.dir.x * this.dist, start.y + this.dir.y * this.dist, start.z + this.dir.z * this.dist);
    pos.y = Math.max(pos.y, this.groundUnder(pos.x, pos.z));

    this.look.set(start.x, start.y + 0.15 + this.lockBlend * 0.2, start.z);
    // When squeezed against a wall, look over the hero instead of through them.
    const squeeze = 1 - clamp((this.dist - CAMERA.minDistance) / 2, 0, 1);
    pos.y += squeeze * 0.35;

    // Shake (trauma squared) plus a decaying directional kick.
    this.trauma = Math.max(0, this.trauma - CAMERA.traumaDecay * dt);
    const s = this.trauma * this.trauma * this.shakeScale, n = (f: number, o: number) => Math.sin(this.t * f + o) * Math.sin(this.t * f * 0.63 + o * 2.1);
    const decay = Math.exp(-16 * dt);
    this.kickX *= decay; this.kickZ *= decay;
    const ox = n(71, 0) * CAMERA.shakeOffset * s + this.kickX * this.shakeScale;
    const oy = n(83, 4) * CAMERA.shakeOffset * s;
    const oz = n(77, 9) * CAMERA.shakeOffset * s + this.kickZ * this.shakeScale;
    pos.x += ox; pos.y += oy; pos.z += oz;
    pos.y = Math.max(pos.y, this.groundUnder(pos.x, pos.z));
    // Shake and height nudges must not undo the collision result.
    this.confine(start, pos);
    // Rounding a corner, the lagging pivot may see past an edge the hero is still behind.
    const eye = { x: hero.x, y: hero.y + 1.1, z: hero.z };
    if (!sim.physics.clearView(eye, pos)) this.confine(eye, pos);
    this.look.x += ox * 0.5; this.look.y += oy * 0.5; this.look.z += oz * 0.5;
    this.camera.lookAt(this.look);
    this.camera.rotateZ(n(67, 2) * CAMERA.shakeRoll * s);

    const fov = lerp(this.camera.fov, sim.player.galloping ? CAMERA.gallopFov : CAMERA.fov, damp(5, dt));
    if (Math.abs(fov - this.camera.fov) > 0.01) { this.camera.fov = fov; this.camera.updateProjectionMatrix(); }

    const toHero = Math.hypot(pos.x - hero.x, pos.y - hero.y - 0.8, pos.z - hero.z);
    this.heroVisibility = clamp((toHero - 0.8) / (CAMERA.heroFadeStart - 0.8), 0, 1);
  }

  /** Pull `to` back along the line from `from` until a camera-sized sphere fits. */
  private confine(from: V3, to: V3) {
    const x = to.x - from.x, y = to.y - from.y, z = to.z - from.z, d = Math.hypot(x, y, z);
    if (d < 1e-3) return;
    const k = this.sim.physics.cameraSweep(from, { x: x / d, y: y / d, z: z / d }, d) / d;
    if (k < 1) { to.x = from.x + x * k; to.y = from.y + y * k; to.z = from.z + z * k; }
  }

  /** Highest ground around the lens, so the near plane cannot slice a slope. */
  private groundUnder(x: number, z: number) {
    const t = this.sim.terrain, r = 0.3;
    return Math.max(t.heightAt(x, z), t.heightAt(x + r, z), t.heightAt(x - r, z), t.heightAt(x, z + r), t.heightAt(x, z - r)) + CAMERA.groundClearance;
  }

  /** Angle from the view direction to a world point, for off-screen warnings. */
  bearing(p: V3) { return angleDelta(this.yaw, yawOf(p.x - this.camera.position.x, p.z - this.camera.position.z)); }
}
