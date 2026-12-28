import { Sim } from '../src/core/sim';
import { SIM } from '../src/data/tuning';
import type { EnemyId } from '../src/data/enemies';
import type { SimEvent } from '../src/core/events';
import { idleIntent, type Intent } from '../src/player/player';

export const make = (crits = false) => {
  const sim = new Sim({ empty: true, seed: 5 });
  if (!crits) sim.rng.next = () => 0.99;
  const seen: (SimEvent & { at: number })[] = [];
  const run = (secs: number, i: Partial<Intent> | ((t: number) => Partial<Intent>) = {}, each?: () => boolean | void) => {
    for (let k = 0; k < Math.round(secs / SIM.step); k++) {
      sim.tick({ ...idleIntent(), ...(typeof i === 'function' ? i(k) : i) });
      for (const e of sim.events) seen.push({ ...e, at: sim.time });
      sim.events.length = 0;
      if (each?.()) break;
    }
  };
  run(1.2); // let spawn protection lapse
  sim.player.mana = 100;
  const of = <T extends SimEvent['type']>(t: T) => seen.filter((e) => e.type === t) as (Extract<SimEvent, { type: T }> & { at: number })[];
  return { sim, run, seen, p: sim.player, of };
};
/** Stands still, never attacks, never dies unless `hp` says so. */
export const dummy = (sim: Sim, type: EnemyId, dist = 1.6, x = 0, hp = 1e6) => {
  const e = sim.spawn({ type, x, z: 0 }, sim.player.pos.x, sim.player.pos.z + dist, -1, true)!;
  e.cooldown = 1e9; e.def = { ...e.def, hp, speed: 0, poise: 1e6, evade: 0 }; e.hp = hp; e.yaw = Math.PI;
  return e;
};
