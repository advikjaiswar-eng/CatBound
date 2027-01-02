import { SIM } from '../data/tuning';
import { copy, v3, type V3 } from '../core/math';
import type { Sim } from '../core/sim';
import type { Intent } from '../player/player';

export const COMMANDS = ['dazzle', 'veil', 'lift'] as const;
export type Command = (typeof COMMANDS)[number];
export const COMMAND_INFO: Record<Command, { name: string; blurb: string; cooldown: number }> = {
  dazzle: { name: 'Dazzle', blurb: 'Dust in the eyes. Stops every attack near your target.', cooldown: 11 },
  veil: { name: 'Dust Veil', blurb: 'Your next dodge leaves a cat made of dust. Enemies attack that instead.', cooldown: 15 },
  lift: { name: 'Lift', blurb: 'Throws light enemies in the air, where they take more damage.', cooldown: 14 },
};
export const FLICKER = { reach: 16, dazzleRadius: 5.5, dazzleTime: 1.3, veilFor: 8, decoyFor: 2.6, liftRadius: 3.6, liftTime: 1.7 } as const;

/** Flicker's part in a fight. She takes no damage, blocks nothing and is never in the way. */
export class Flicker {
  /** 0 until she joins, then how many of the three commands she knows. */
  known = 0;
  /** Lower is faster. Ember lanterns, and dust from the moth trader. */
  haste = 1;
  readonly cooldown = { dazzle: 0, veil: 0, lift: 0 };
  /** Seconds left in which a dodge will leave a decoy. */
  veilT = 0;
  decoy: { pos: V3; vel: V3; alive: boolean; state: string } | null = null;
  decoyT = 0; decoyYaw = 0;
  /** Where she last went to do something, for the view. */
  readonly errand = v3(); errandT = 0;

  constructor(private readonly sim: Sim) {}

  reset() { this.decoy = null; this.decoyT = this.veilT = this.errandT = 0; }

  tick(i: Intent) {
    const dt = SIM.step, p = this.sim.player;
    for (const c of COMMANDS) this.cooldown[c] = Math.max(0, this.cooldown[c] - dt);
    this.veilT = Math.max(0, this.veilT - dt); this.errandT = Math.max(0, this.errandT - dt);
    if (this.decoy) { this.decoyT -= dt; if (this.decoyT <= 0 || !p.alive) { if (p.alive && this.sim.perks.sneeze) { const at = { ...this.decoy.pos }; this.sim.emit({ type: 'dazzle', pos: at, radius: FLICKER.dazzleRadius }); for (const e of this.sim.combat.inRadius(at, FLICKER.dazzleRadius)) e.dazzle(0.9); } this.decoy = null; } }
    if (this.veilT > 0 && p.state === 'dodge' && p.stateT < dt * 1.5) {
      this.veilT = 0; this.decoyT = FLICKER.decoyFor * this.sim.perks.cat; this.decoyYaw = p.yaw;
      this.decoy = { pos: copy(v3(), p.prev), vel: v3(), alive: true, state: 'move' };
      this.sim.emit({ type: 'decoy', pos: { ...this.decoy.pos }, yaw: p.yaw });
    }
    if (i.command >= 0 && i.command < this.known && p.alive) this.use(COMMANDS[i.command]!);
  }

  private use(c: Command) {
    const s = this.sim, p = s.player;
    const full = COMMAND_INFO[c].cooldown * this.haste;
    if (this.cooldown[c] > (s.worn.has('dust') ? full : 0)) { s.emit({ type: 'castFail', reason: 'cooldown' }); return; }
    if (c === 'veil') { this.veilT = FLICKER.veilFor; this.go(p.pos); s.emit({ type: 'veil', pos: { ...p.pos } }); }
    else {
      const t = s.lockEnemy ?? s.combat.inRadius(p.pos, FLICKER.reach).sort((a, b) => Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z) - Math.hypot(b.pos.x - p.pos.x, b.pos.z - p.pos.z))[0];
      // Nobody to annoy: she keeps her dust.
      if (!t) return;
      const at = { ...t.pos }, r = (c === 'dazzle' ? FLICKER.dazzleRadius : FLICKER.liftRadius) * s.perks.dust;
      this.go(at);
      s.emit({ type: c, pos: at, radius: r });
      for (const e of s.combat.inRadius(at, r)) if (c === 'dazzle') e.dazzle(e.def.elite ? (FLICKER.dazzleTime + s.perks.dazzle) * 0.7 : FLICKER.dazzleTime + s.perks.dazzle); else e.lift(FLICKER.liftTime + s.perks.lift);
    }
    this.cooldown[c] += full;
  }
  /** How much of the wait is left before she can, out of 1. */ wait(c: Command) { const full = COMMAND_INFO[c].cooldown * this.haste, t = this.cooldown[c]; return Math.min(1, Math.max(0, this.sim.worn.has('dust') ? t - full : t) / full); }
  /** A cat of dust, left without anybody asking her. */
  leave(at: V3, yaw: number, time: number) { if (this.decoy) return; this.decoyT = time; this.decoyYaw = yaw; this.decoy = { pos: copy(v3(), at), vel: v3(), alive: true, state: 'move' }; this.sim.emit({ type: 'decoy', pos: { ...at }, yaw }); }
  /** Some of the wait, let off. */
  hurry(s: number) { for (const c of COMMANDS) this.cooldown[c] = Math.max(0, this.cooldown[c] - s); }
  private go(at: V3) { copy(this.errand, at); this.errandT = 0.8; }
}
