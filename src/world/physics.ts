import RAPIER from '@dimforge/rapier3d-compat';
import { MOVE, SIM } from '../data/tuning';
import { LANTERN, MAP } from '../data/world';
import { DEG, v3, type V3 } from '../core/math';
import type { Terrain } from './terrain';

/** Collision membership bits. Rapier packs groups as (membership << 16) | filter. */
const SOLID = 1, CAMERA_BLOCKER = 2, HERO = 4;
const groups = (member: number, filter: number) => ((member << 16) | filter) >>> 0;

let ready: Promise<void> | null = null;
export const initPhysics = () => (ready ??= RAPIER.init());

export class Physics {
  readonly world: RAPIER.World;
  private readonly kcc: RAPIER.KinematicCharacterController;
  private readonly body: RAPIER.RigidBody;
  private readonly capsule: RAPIER.Collider;
  private readonly probe: RAPIER.Ball;
  private readonly moved = v3();
  private readonly lift = MOVE.capsuleHalf + MOVE.capsuleRadius + MOVE.skin;

  constructor(terrain: Terrain, probeRadius: number) {
    const world = (this.world = new RAPIER.World({ x: 0, y: 0, z: 0 }));
    world.timestep = SIM.step;
    const all = groups(SOLID | CAMERA_BLOCKER, 0xffff), solidOnly = groups(SOLID, 0xffff);

    // Rapier heightfields are column-major: rows run along Z, columns along X.
    const n = terrain.n, h = new Float32Array(n * n);
    for (let ix = 0; ix < n; ix++) for (let iz = 0; iz < n; iz++) h[ix * n + iz] = terrain.heights[iz * n + ix]!;
    world.createCollider(
      RAPIER.ColliderDesc.heightfield(n - 1, n - 1, h, { x: terrain.half * 2, y: 1, z: terrain.half * 2 }).setCollisionGroups(all),
    );
    for (const p of terrain.props) {
      // Trunks and posts are thin, so the camera ignores them and they dissolve instead.
      const d = p.kind === 'yarn'
        ? RAPIER.ColliderDesc.ball(p.radius).setTranslation(p.x, p.y + p.radius * 0.7, p.z).setCollisionGroups(all)
        : RAPIER.ColliderDesc.cylinder(p.height / 2 + 0.5, p.radius).setTranslation(p.x, p.y + p.height / 2 - 0.5, p.z).setCollisionGroups(MAP && p.radius > 1.05 && p.height > 2 ? all : solidOnly);
      world.createCollider(d);
    }
    const ly = terrain.heightAt(LANTERN.x, LANTERN.z);
    world.createCollider(RAPIER.ColliderDesc.cylinder(0.3, 1.9).setTranslation(LANTERN.x, ly, LANTERN.z).setCollisionGroups(all));
    world.createCollider(RAPIER.ColliderDesc.cylinder(2.5, 0.75).setTranslation(LANTERN.x, ly + 2.5, LANTERN.z).setCollisionGroups(solidOnly));

    this.body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
    this.capsule = world.createCollider(
      RAPIER.ColliderDesc.capsule(MOVE.capsuleHalf, MOVE.capsuleRadius).setCollisionGroups(groups(HERO, SOLID)), this.body);
    this.kcc = world.createCharacterController(MOVE.skin);
    this.kcc.setMaxSlopeClimbAngle(MOVE.maxSlopeDeg * DEG);
    this.kcc.setMinSlopeSlideAngle(MOVE.maxSlopeDeg * DEG);
    this.kcc.enableAutostep(MOVE.stepHeight, 0.15, false);
    this.kcc.enableSnapToGround(MOVE.snap);
    this.probe = new RAPIER.Ball(probeRadius);
    world.step();
  }

  teleport(feet: V3) {
    this.body.setTranslation({ x: feet.x, y: feet.y + this.lift, z: feet.z }, true);
    this.world.step();
  }

  /** Slide the hero by `delta`; writes the new feet position and returns whether it is grounded. */
  moveHero(feet: V3, delta: V3, snap: boolean): boolean {
    if (snap) this.kcc.enableSnapToGround(MOVE.snap); else this.kcc.disableSnapToGround();
    this.kcc.computeColliderMovement(this.capsule, delta, RAPIER.QueryFilterFlags.ONLY_FIXED, groups(HERO, SOLID));
    const m = this.kcc.computedMovement(this.moved);
    const grounded = this.kcc.computedGrounded();
    feet.x += m.x; feet.y += m.y; feet.z += m.z;
    this.body.setNextKinematicTranslation({ x: feet.x, y: feet.y + this.lift, z: feet.z });
    this.world.step();
    return grounded;
  }

  /** Distance a camera-sized sphere can travel from `from` along unit `dir`, up to `max`. */
  cameraSweep(from: V3, dir: V3, max: number): number {
    const hit = this.world.castShape(
      from, { x: 0, y: 0, z: 0, w: 1 }, dir, this.probe, 0, max, true,
      RAPIER.QueryFilterFlags.ONLY_FIXED, groups(HERO, CAMERA_BLOCKER));
    return hit ? hit.time_of_impact : max;
  }

  /** True when nothing solid sits between two points, as the camera sees it. */
  clearView(from: V3, to: V3): boolean {
    const x = to.x - from.x, y = to.y - from.y, z = to.z - from.z, d = Math.hypot(x, y, z);
    if (d < 1e-3) return true;
    return !this.world.castRay(new RAPIER.Ray(from, { x: x / d, y: y / d, z: z / d }), d, true,
      RAPIER.QueryFilterFlags.ONLY_FIXED, groups(HERO, CAMERA_BLOCKER));
  }

  groundRay(x: number, z: number): number | null {
    const top = 80;
    const hit = this.world.castRay(new RAPIER.Ray({ x, y: top, z }, { x: 0, y: -1, z: 0 }), 200, true,
      RAPIER.QueryFilterFlags.ONLY_FIXED, groups(HERO, CAMERA_BLOCKER));
    return hit ? top - hit.timeOfImpact : null;
  }

  dispose() { this.world.free(); }
}
