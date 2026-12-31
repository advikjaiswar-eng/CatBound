import type { Feet } from './feet';
import { set, type Pose } from './pose';

/** What both fighters have: a place, a height off the floor, a pose, and the same three from the frame before. */
export abstract class Body {
  x = 0; z = 0; yaw = 0; /** Metres off the floor, and a frame ago. */ y = 0; oy = 0; px = 0; pz = 0; pyaw = 0; vx = 0; vz = 0;
  hp = 1; /** Frames this body, and only this body, stands still for a blow. */ stop = 0;
  readonly pose: Pose; readonly was: Pose; protected readonly from: Pose; abstract readonly feet: Feet;
  constructor(readonly home: Pose) { this.pose = { ...home }; this.was = { ...home }; this.from = { ...home }; }
  protected keep() { this.px = this.x; this.pz = this.z; this.pyaw = this.yaw; this.oy = this.y; set(this.was, this.pose); }
  /** The last few centimetres, drawn as a step and not a jump. */ slide(x: number, z: number, yaw: number) { this.x = x; this.z = z; this.yaw = yaw; this.vx = this.vz = 0; }
  place(x: number, z: number, yaw: number) { this.x = this.px = x; this.z = this.pz = z; this.yaw = this.pyaw = yaw; this.vx = this.vz = this.y = this.oy = 0; this.stop = 0; set(this.pose, this.home); set(this.was, this.home); set(this.from, this.home); this.feet.stand(this, this.home); }
}

