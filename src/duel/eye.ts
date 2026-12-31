import { LANTERN } from './court';
import type { Shot } from './entrance';
import { TALE } from './tale';
import * as THREE from 'three';
import { angleDelta, clamp, damp, lerp, yawOf } from '../core/math';
import type { Duel } from './duel';

/** Behind the cat, looking at the man. It runs on real time and never stops for a blow. */
export class Eye {
  readonly camera = new THREE.PerspectiveCamera(50, 1, 0.12, 260); yaw = 0; pitch = 0.22; shakeScale = 1; private readonly at = new THREE.Vector3(0, 1, -1); private far = 4.6; private jolt = 0; private jx = 0; private jy = 0; readonly side = -0.24; /** 1 while he stands over the cat: low, and near. */ private close = 0; private own = false; /** How far between two ticks the picture is. */ part = 1; private readonly shot: Shot = { x: 0, y: 0, z: 0, ax: 0, ay: 0, az: 0, fov: 50, own: 0 }; private readonly from = new THREE.Vector3(); private readonly gaze = new THREE.Vector3(); private readonly want = new THREE.Vector3();
  /** A shove, in metres. Light hits get almost nothing. */ kick(m: number, dx = 0, dy = -1) { if (m >= this.jolt) { this.jolt = m; this.jx = dx; this.jy = dy; } }
  snap(d: Duel) { this.yaw = yawOf(d.keeper.x - d.wick.x, d.keeper.z - d.wick.z) - this.side; this.update(0, d, d.wick, d.keeper, 0, 0, 1); }
  update(dt: number, d: Duel, w: { x: number; y?: number; z: number }, k: { x: number; y?: number; z: number }, lx: number, ly: number, force = 0) {
    const over = d.tale?.phase === 'pin' ? 1 : 0; this.close += (over - this.close) * (force || damp(over ? 2.2 : 5, dt)); const q = this.close; const gap = Math.hypot(k.x - w.x, k.z - w.z), lock = d.wick.lock && d.keeper.standing; this.pitch = clamp(this.pitch + ly, 0.06, 0.95);
    if (lock) { const to = yawOf(k.x - w.x, k.z - w.z) + q * 1.12, rate = 6.5 * clamp((gap - 0.6) / 1.6, 0.25, 1); this.yaw += angleDelta(this.yaw, to - this.side) * (force || damp(rate, dt)); this.pitch += (0.22 - 0.14 * q - this.pitch) * damp(2, dt); } else this.yaw -= lx;
    // She looks at the lantern, so you do: a slow turn, let go of as soon as the player turns the view himself. While it is being lit it has the picture.
    const T = d.tale, lit = T?.phase === 'lit', glance = T?.phase === 'after' && T.f > TALE.looks[0] - 20 && T.f < TALE.looks[1]; if (glance && Math.abs(lx) + Math.abs(ly) > 0.002) this.own = true; if (T?.phase !== 'after') this.own = false; if (lit || (glance && !this.own)) { this.yaw += angleDelta(this.yaw, yawOf(LANTERN.x - w.x, LANTERN.z - w.z) + (lit ? 0.24 : 0.12)) * damp(lit ? 4 : 1.8, dt); if (lit) this.pitch += (-0.06 - this.pitch) * damp(3, dt); }
    const m = lock ? 0.42 : 0, up = (w.y ?? 0) * 0.3 + (lock ? (k.y ?? 0) * 0.42 + clamp(d.keeper.pose.gy - 1.5, 0, 0.8) * 0.32 : 0); this.want.set(lerp(w.x, k.x, m), (lock ? 1.22 - 0.2 * q : lit ? 1.75 : 0.95) + up, lerp(w.z, k.z, m)); this.at.lerp(this.want, force || damp(11, dt)); this.far += ((lock ? 3.6 + 0.35 * q + gap * 0.42 + (k.y ?? 0) * 1.1 : 4.4) - this.far) * (force || damp(4, dt));
    const cp = Math.cos(this.pitch), c = this.camera; c.position.set(this.at.x - Math.sin(this.yaw) * cp * this.far, Math.max(0.25, this.at.y + Math.sin(this.pitch) * this.far), this.at.z - Math.cos(this.yaw) * cp * this.far); c.lookAt(this.at);
    // A film has the camera, and gives it back.
    const film = d.entrance ?? d.ending ?? d.vigil, s = this.shot; if (film) { film.shot(s, this.part, d); this.from.copy(c.position); this.gaze.copy(this.at); const q = s.own; c.position.set(lerp(s.x, this.from.x, q), lerp(s.y, this.from.y, q), lerp(s.z, this.from.z, q)); c.lookAt(lerp(s.ax, this.gaze.x, q), lerp(s.ay, this.gaze.y, q), lerp(s.az, this.gaze.z, q)); } /* A tall screen would show a keyhole, so the lens opens up. */ const lens = film ? lerp(s.fov, 50, s.own) : 50, tall = clamp(1.25 / c.aspect, 1, 1.6), fov = tall > 1 ? (Math.atan(Math.tan((lens * Math.PI) / 360) * tall) * 360) / Math.PI : lens; if (Math.abs(c.fov - fov) > 0.001) { c.fov = fov; c.updateProjectionMatrix(); } if (d.summit && (d.entrance || (d.vigil && d.vigil.part !== 'wake') || d.ending?.part === 'bell') && tall > 1) c.translateZ((tall - 1) * (d.ending ? 3.4 : 1.7) * (1 - s.own));
    this.jolt *= Math.exp(-dt * 16); if (this.jolt > 0.0005) { const j = this.jolt * this.shakeScale; c.translateX(this.jx * j); c.translateY(this.jy * j); }
  }
}
