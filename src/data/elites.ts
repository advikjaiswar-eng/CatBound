import type { Move } from './troupe';
import { hit, cone, disc, dash, bolt, leap, lob } from './troupe';
import { ENEMIES, type EnemyDef } from './enemies';
import type { RegionId } from './world';

/**
 * Five old things, one to a road. Each of them knows one thing that nothing else in the game does, and whoever beats it
 * takes that home. Their names and what they were keeping are from the favour What Grew in the Dark, which still asks for all five.
 */
export interface Elite {
  def: EnemyDef; /** Where it has made its bed. */ x: number; z: number;
  /** The move that is only its own, in the log and the tests. */ own: string;
  /** What somebody notices on the way in, and then from close by. */ hint: string; near: string;
  /** What is found, and what Flicker makes of it. */ find: string; flicker: string;
  /** What is won: its name, and what it does from then on. */ prize: { name: string; does: string };
}

const big = (id: keyof typeof ENEMIES, name: string, scale: number, hp: number, moves: readonly Move[], late: readonly Move[], more: Partial<EnemyDef> = {}): EnemyDef => {
  const q = ENEMIES[id]; return { ...q, name, hp, scale, radius: q.radius * Math.sqrt(scale), height: q.height * scale, poise: Math.round(q.poise * 2.6), mass: Math.max(3, q.mass * 1.6), elite: true, splits: undefined, mend: undefined, aggro: 13, leash: 34, moves, phase: { at: 0.5, next: { moves: late } }, ...more };
};

/** Everything that ever rolled under a bed, out all at once, and then back. */
const MARBLES = { id: 'marbles', own: true, strikes: [hit({ kind: 'wave', radius: 9, rings: 5, gap: 0.15 }, 'jump', 'shake', 1.05, 11, 7, 1.7)] } satisfies Move;
const MARBLES_BACK = { id: 'marbles', own: true, strikes: [hit({ kind: 'wave', radius: 9, rings: 5, gap: 0.15 }, 'jump', 'shake', 1, 11, 7, 1.7), hit({ kind: 'wave', radius: 9, rings: 5, gap: 0.15, back: true }, 'jump', 'shake', 0.95, 11, 12, 1.9)] } satisfies Move;
/** It rings for dinner. Everywhere is the wrong place to be, except beside it. */
const DINNER = { id: 'dinner', own: true, off: 8, strikes: [hit({ kind: 'circle', radius: 10.5, inner: 3.1 }, 'dodge', 'dinner', 1.9, 17, 16, 2.1), hit(disc(3.6), 'jump', 'toll', 1, 17, 20, 1.7)] } satisfies Move;
const SECONDS = { id: 'dinner', own: true, off: 8, strikes: [hit({ kind: 'circle', radius: 10.5, inner: 3.1 }, 'dodge', 'dinner', 1.75, 15, 16, 2), hit(disc(3.6), 'jump', 'toll', 0.85, 16, 20, 1.8), hit(cone(3.8, 130), 'parry', 'chime', 0.8, 15, 20, 1.8)] } satisfies Move;
/** A loop of scarf. It pulls Wick in. Met properly, it pulls the other way. */
const HOOK = { id: 'hook', own: true, off: 8.5, strikes: [hit({ kind: 'line', length: 13, width: 1.5, dashTime: 0.22, bolt: true, hook: true }, 'parry', 'hook', 1, 7, 11, 1.5), hit(cone(3.8, 130), 'parry', 'needle', 0.75, 12, 5, 1.6)] } satisfies Move;
const HOOK_LATE = { ...HOOK, strikes: [...HOOK.strikes, hit(disc(3.8), 'jump', 'trip', 0.85, 11, 6, 1.8)] } satisfies Move;
/** The sand breathes in, and everything on it goes with it. */
const BREATHE = { id: 'breathe', own: true, strikes: [hit({ kind: 'circle', radius: 4, pull: 4.2 }, 'jump', 'breathe', 2, 16, 10, 1.9)] } satisfies Move;
const BREATHE_LATE = { ...BREATHE, strikes: [hit({ kind: 'circle', radius: 4, pull: 4.6 }, 'jump', 'breathe', 1.9, 13, 10, 1.9), hit(cone(4, 130), 'parry', 'clawL', 0.8, 12, 6, 1.9)] } satisfies Move;
/** Out, and then home again. It has nothing to hide behind until it gets there. */
const LID = { id: 'lid', own: true, off: 7, strikes: [hit({ kind: 'line', length: 11, width: 1.7, dashTime: 0.3, bolt: true, back: 0.85 }, 'parry', 'fling', 1, 12, 9.5, 2)] } satisfies Move;
const LID_LATE = { ...LID, strikes: [hit({ kind: 'line', length: 11, width: 1.7, dashTime: 0.3, bolt: true, back: 0.85 }, 'parry', 'fling', 0.95, 11, 9.5, 2), hit(disc(4.9), 'jump', 'stomp', 1.55, 14, 9, 2)] } satisfies Move;

const BED: Move[] = [
  { id: 'hug', strikes: [hit(cone(3.8, 110), 'parry', 'hug', 0.85, 14, 3, 1.3)] },
  { id: 'hops', near: 2.5, strikes: [hit(leap(2.8), 'jump', 'hop', 0.9, 10, 8, 1.5, 2), hit(leap(2.8), 'jump', 'hop', 0.8, 10, 10, 1.5, 2)] },
  { id: 'sit', strikes: [hit(disc(3.7), 'dodge', 'sit', 1.1, 17, 3, 1.5)] },
];
const BELL: Move[] = [
  { id: 'chime', near: 3, strikes: [hit(bolt(), 'parry', 'chime', 0.9, 9, 13, 1.1), hit(bolt(), 'parry', 'chime', 0.75, 9, 15, 1.1)] },
  { id: 'toll', strikes: [hit(disc(3.9), 'jump', 'toll', 0.9, 15, 3.4, 1.2)] },
  { id: 'hush', near: 3, strikes: [hit(lob(2.1), 'dodge', 'hush', 1, 11, 13, 1.2)] },
];
const SCARF: Move[] = [
  { id: 'needle', near: 3, strikes: [hit(bolt(), 'parry', 'needle', 0.85, 10, 14, 1.1)] },
  { id: 'trip', near: 3, strikes: [hit(bolt(14, 3.2), 'jump', 'trip', 0.95, 10, 12, 1.2)] },
  { id: 'wool', near: 2.5, strikes: [hit({ kind: 'lob', radius: 2.2, lead: 0.2, more: 1, gap: 0.6, stays: 6 }, 'dodge', 'wool', 1, 8, 14, 1.3, 2.4)] },
  { id: 'shoo', strikes: [hit(cone(3.5, 130), 'parry', 'needle', 0.7, 11, 2.8, 1.2)] },
];
const TOW: Move[] = [
  { id: 'claws', strikes: [hit(cone(3.5, 120), 'parry', 'clawL', 0.7, 10, 2.8, 1.3), hit(cone(3.7, 120), 'parry', 'clawR', 0.55, 10, 4, 1.3)] },
  { id: 'under', near: 3, strikes: [hit({ kind: 'burrow', radius: 2.9, speed: 9.5, maxTime: 1.8 }, 'dodge', 'under', 0.85, 14, 15, 1.7, 2)] },
  { id: 'sweep', strikes: [hit(disc(4), 'jump', 'sweep', 0.85, 11, 3, 1.4)] },
];
const COPPER: Move[] = [
  { id: 'shove', strikes: [hit(cone(4, 100), 'parry', 'shove', 0.75, 12, 3.2, 1.3), hit(cone(4.2, 110), 'parry', 'shove', 1, 14, 4.5, 1.5)] },
  { id: 'stomp', strikes: [hit(disc(5), 'jump', 'stomp', 1.1, 14, 4, 1.5)] },
  { id: 'charge', near: 4, strikes: [hit(dash(10, 2.2, 0.27), 'dodge', 'charge', 1.25, 17, 10, 1.7)] },
];

export const ELITES: Record<RegionId, Elite> = {
  meadow: { def: big('dustbunny', 'Under the Bed', 1.55, 620, [...BED, MARBLES], [...BED, MARBLES_BACK]), x: -48, z: -4, own: 'marbles',
    hint: 'Hear that? Marbles. Over in the west.', near: 'Marbles, rolling. Nobody is rolling them.',
    find: 'Marbles, and a milk tooth wrapped in paper.', flicker: 'Who keeps a tooth?', prize: { name: 'A Pocketful of Marbles', does: 'Dodge at the last moment, and everybody near you trips.' } },
  amberwood: { def: big('hushbell', 'The Dinner Bell', 1.5, 460, [...BELL, DINNER], [...BELL, SECONDS], { role: 'melee', speed: 4.2, ring: 6 }), x: 46, z: -18, own: 'dinner',
    hint: 'Somebody is ringing for dinner, out east.', near: 'A dinner bell. It rings, and nobody comes.',
    find: 'There is a ribbon on the clapper. Somebody had tried.', flicker: 'It only wanted somebody to come.', prize: { name: 'The Clapper', does: 'A sharp parry rings it, and gives you back 6 health.' } },
  hollows: { def: big('knitwitch', 'The Long Scarf', 1.4, 480, [...SCARF, HOOK], [...SCARF, HOOK_LATE], { role: 'melee', ring: 7.5 }), x: 50, z: 32, own: 'hook',
    hint: 'Click, click, click. Needles. North and east.', near: 'It has been knitting for a very long time.',
    find: 'The scarf would fit a kitten. It was nearly finished.', flicker: 'Then who was it for?', prize: { name: 'A Loose End', does: 'Parry something thrown, and whoever threw it is pulled to you.' } },
  lowtide: { def: big('snagmole', 'The Undertow', 1.6, 560, [...TOW, BREATHE], [...TOW, BREATHE_LATE]), x: 48, z: -6, own: 'breathe',
    hint: 'The sand just breathed. East. I don\'t like it.', near: 'The sand breathes in.',
    find: 'It had been sleeping in a rowing boat. Two oars, very short.', flicker: 'Those are shorter than you are.', prize: { name: 'The Plug', does: 'Land an air slam, and everybody near is dragged in first.' } },
  harbour: { def: big('kettleback', 'Old Copper', 1.4, 600, [...COPPER, LID], [...COPPER, LID_LATE]), x: -30, z: -50, own: 'lid',
    hint: 'Something with a lid on is walking about, south.', near: 'A wash copper, walking. It is looking after something.',
    find: 'In the copper, a tiny sock. Somebody had darned it.', flicker: 'All that, for one sock.', prize: { name: 'A Copper Lid', does: 'Parry too early, and it costs you nothing.' } },
};
