import { SIM } from '../data/tuning';

/**
 * Fixed-step loop with exact, sub-tick hit-stop. Hit-stop eats real time before
 * it reaches the accumulator, so 0.04 s is 0.04 s, not "two or three ticks",
 * and interpolation never runs backwards.
 */
export class FixedLoop {
  private acc = 0;
  private freeze = 0;
  constructor(private readonly tick: () => void) {}

  hitStop(seconds: number) { this.freeze = Math.max(this.freeze, seconds); }
  get frozen() { return this.freeze > 0; }
  get alpha() { return this.acc / SIM.step; }
  reset() { this.acc = 0; this.freeze = 0; }

  advance(realDt: number) {
    let t = Math.min(realDt, SIM.maxFrame);
    while (t > 0) {
      if (this.freeze > 0) {
        const used = Math.min(this.freeze, t);
        this.freeze -= used;
        t -= used;
        if (t <= 0) return;
      }
      const need = SIM.step - this.acc;
      if (t < need) { this.acc += t; return; }
      t -= need;
      this.acc = 0;
      this.tick();
    }
  }
}
