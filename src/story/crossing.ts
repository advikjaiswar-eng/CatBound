import { clamp, damp, lerp, smooth } from '../core/math';

/** Where the boat is tied up, where Wick steps off the quay, and how far it is to the foot of the mountain. */
export const MOOR = { x: 11, z: 34.4 }, STEP_OFF = { x: 10.4, z: 30 }, FAR = { x: 12, z: 268 };
/** Seconds: getting in, coming alongside the rock, going dark, and the card that stands in for the climb. */
const T = { board: 2.2, land: 6.4, dark: 1.5, card: 5.2 };
const ROW = 3.35, DRIFT = 0.75, WIDE = 24, REACH = 34;
/** One boat takes this long to fold, to put down, and to watch. */
export const FOLD = { make: 5.4, set: 1.5, watch: 4.2 };
/** How far across things happen, 0 to 1. */
const AT = { knock: 0.5, under: 0.63 };
/** Knock, knock... knock. */
const KNOCKS = [0, 0.62, 2.35];
export type Sign = 'stroke' | 'knock' | 'fold' | 'afloat' | 'under' | 'aground';
/** Shown while the parts after this one do not exist. */
export const CARD = 'The climb is not built yet. The story goes on at the harbour lantern.';

/** Rowing out to the mountain. Nothing here can hurt, and doing nothing still gets there. It never touches the screen, so tests can row it. */
export class Crossing {
  phase: 'board' | 'row' | 'land' | 'dark' | 'card' = 'board'; /** Seconds in this phase, and in all. */ t = 0; age = 0;
  x = MOOR.x; z = MOOR.z; yaw = 0; vx = 0; vz = 0; px = MOOR.x; pz = MOOR.z; pyaw = 0;
  /** Whole strokes rowed, and how hard, 0 to 1. */ stroke = 0; pull = 0;
  /** Seconds since the player last pushed, and how long they have rowed. */ still = 0; rowed = 0;
  /** What Flicker is doing with the paper, and for how long she has. */ paper: 'none' | 'fold' | 'set' | 'watch' = 'none'; paperT = 0; boats = 0;
  /** Seconds since each of these, or -1. */ heard = -1; under = -1;
  over = false; private knocked = 0; signs: Sign[] = [];

  get along() { return clamp((this.z - MOOR.z) / (FAR.z - MOOR.z), 0, 1); }
  /** Black over the picture, 0 to 1. */
  get dark() { return this.phase === 'dark' ? smooth(0, T.dark, this.t) : this.phase === 'card' ? 1 : 0; }
  get card() { return this.phase === 'card' && this.t > 0.5 && this.t < T.card - 0.5; }
  get steering() { return this.phase === 'row'; }
  /** Straight to the end of it. */
  skip() { if (this.phase !== 'card' && this.phase !== 'dark') this.to('dark'); }
  private to(p: Crossing['phase']) { this.phase = p; this.t = 0; }

  tick(mx: number, mz: number, dt: number) {
    this.px = this.x; this.pz = this.z; this.pyaw = this.yaw; this.t += dt; this.age += dt;
    const row = this.phase === 'row', push = row ? Math.min(1, Math.hypot(mx, mz)) : 0, on = push > 0.12;
    switch (this.phase) {
      case 'board': if (this.t >= T.board) this.to('row'); break;
      case 'row': if (this.z >= FAR.z - 9) { this.to('land'); this.signs.push('aground'); } break;
      case 'land': if (this.t >= T.land) this.to('dark'); break;
      case 'dark': if (this.t >= T.dark) this.to('card'); break;
      case 'card': if (this.t >= T.card) this.over = true; return;
    }
    if (on) { this.still = 0; this.rowed += dt; } else if (row) this.still += dt;

    // Push where you want to go. Pulling back only holds her still: the mountain is the one way there is.
    const back = on && mz < -0.45 * push, near = smooth(FAR.z - REACH, FAR.z - 9, this.z), side = this.x - lerp(MOOR.x, FAR.x, this.along);
    let want = on && !back ? clamp(Math.atan2(mx, Math.max(mz, 0.55 * push)), -0.8, 0.8) : this.yaw * 0.6;
    // The water leans on her at the edges, and brings her in at the end.
    want = lerp(want, clamp((FAR.x - this.x) / 9, -0.7, 0.7), Math.max(near, this.phase === 'land' ? 1 : 0)); if (Math.abs(side) > WIDE * 0.7) want = lerp(want, -Math.sign(side) * 0.25, smooth(WIDE * 0.7, WIDE, Math.abs(side)));
    this.yaw += (want - this.yaw) * damp(on ? 1.15 : 0.5, dt);
    const work = back ? 0 : push; this.pull += (work - this.pull) * damp(work > this.pull ? 3 : 1.6, dt); const was = this.stroke;
    if (this.pull > 0.04) this.stroke += dt * lerp(0.26, 0.46, this.pull); if (row && Math.floor(this.stroke) > Math.floor(was) && this.pull > 0.15) this.signs.push('stroke');
    // She runs on after every stroke.
    const surge = 0.8 + 0.4 * Math.max(0, Math.sin((this.stroke % 1) * Math.PI * 2 - 0.4)), v = ROW * this.pull * surge, fx = Math.sin(this.yaw) * v, fz = Math.cos(this.yaw) * v + (this.phase === 'board' ? 0.25 * smooth(1.4, 2.2, this.t) : back ? 0.12 : DRIFT), k = damp(this.pull > 0.1 ? 1.6 : 0.7, dt);
    this.vx += (fx - this.vx) * k; this.vz += (fz - this.vz) * k; if (this.phase === 'land' || this.phase === 'dark') { const left = Math.max(0, FAR.z - 0.4 - this.z); this.vz = Math.min(this.vz, 0.12 + left * 0.42) * (left > 0.02 ? 1 : 0); this.vx = (FAR.x - this.x) * 0.5; }
    if (this.phase !== 'board' || this.t > 1.4) { this.x += this.vx * dt; this.z = Math.min(FAR.z, this.z + this.vz * dt); }

    // Halfway, from the rock.
    if (this.heard < 0 && this.along >= AT.knock) this.heard = 0; else if (this.heard >= 0) this.heard += dt;
    while (this.heard >= 0 && this.knocked < KNOCKS.length && this.heard >= KNOCKS[this.knocked]!) { this.knocked++; this.signs.push('knock'); }
    if (this.under < 0 && this.along >= AT.under && this.heard > 6) { this.under = 0; this.signs.push('under'); } else if (this.under >= 0) this.under += dt;
    this.fold(dt);
  }

  /** One boat early on. After that, another for every time the player stops to look. She stops when she hears it, and does not start again until it is long over. */
  private fold(dt: number) {
    const hush = this.heard >= 0 && this.heard < 9; this.paperT += dt;
    switch (this.paper) {
      case 'none': if (!hush && this.phase === 'row' && this.along < 0.93 && (this.boats === 0 ? this.age > 8 : this.still > 3.5)) { this.paper = 'fold'; this.paperT = 0; this.signs.push('fold'); } break;
      case 'fold': if (hush) this.paperT -= dt; else if (this.paperT >= FOLD.make) { this.paper = 'set'; this.paperT = 0; } break;
      case 'set': if (this.paperT >= FOLD.set) { this.paper = 'watch'; this.paperT = 0; this.boats++; this.signs.push('afloat'); } break;
      case 'watch': if (this.paperT >= FOLD.watch) { this.paper = 'none'; this.paperT = 0; } break;
    }
  }
}
