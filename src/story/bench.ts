import { clamp } from '../core/math';
import { open, type P } from '../world/route';
import type { Terrain } from '../world/terrain';
import type { Emote } from './acting';
import type { Beat, Who } from './script';
import { MAKERS, type Maker, type UpgradeId } from './state';
export type Smith = Maker;
export const isSmith = (id: string): id is Smith => id in MAKERS;
/** Where somebody works, which way they face over it, and where a cat can sit and watch. */
export interface Station { by: Smith; x: number; z: number; yaw: number; worker: P; seat: P; /** Which ways of filming it have a clear view. */ sets?: readonly number[] }
/** What is being made, and where. */
export interface Making { u: UpgradeId; by: Smith; at: Station }

/** How each of them works: what the paws do, how far behind it they stand, how they look at it when it is done, and what they say. */
export const CRAFT: Record<Smith, { work: Emote; back: number; last: Emote; low?: number; /** The way of filming that suits it best. */ set: number; said: readonly string[] }> = {
  marrow: { work: 'forge', back: 1.05, last: 'quench', set: 0, said: ['There. Mind your thumbs.', 'That\'ll hold.', 'Done. Still warm.', 'Good. Don\'t lend it out.'] },
  hob: { work: 'stitch', back: 0.72, last: 'proud', set: 1, said: ['Two stitches extra. I was enjoying myself.', 'Try that. Mind the left one.', 'Better than new. It was never new.'] },
  moss: { work: 'grind', back: 0.62, last: 'proud', low: 0.12, set: 2, said: ['There. It smells worse than it is.', 'Don\'t sneeze for an hour.', 'Old recipe. Nearly as old as me.'] },
  hazel: { work: 'dye', back: 0.74, last: 'up', set: 1, said: ['Hold it up. No, higher. There you are.', 'It\'ll run the first time it rains. Wear it anyway.', 'That\'s a brave colour. It suits you.'] },
  burdock: { work: 'drizzle', back: 0.62, last: 'lick', set: 2, said: ['One for you. One for me. That was mine.', 'They let me have that bit. I asked nicely.', 'Don\'t lick it here. They\'ll see.'] },
  juniper: { work: 'tune', back: 0.6, last: 'lean', set: 2, said: ['Listen. ...Hear that? Nor do I. Perfect.', 'It\'s four minutes slow. So am I.', 'One part left over. There always is.'] },
  mabel: { work: 'roll', back: 0.64, last: 'proud', set: 0, said: ['Let it cool. You won\'t. Nobody does.', 'I made five. I don\'t know why I made five.', 'Careful. The middle is hotter than you think.'] },
  teasel: { work: 'buff', back: 0.62, last: 'up', set: 1, said: ['Look through it. Everything\'s teatime.', 'There\'s a gnat in that one. No charge.', 'The tree cried it. I only tidied it up.'] },
  sorrel: { work: 'carve', back: 0.66, last: 'down', set: 0, said: ['I asked the branch first. It was already down.', 'Not bad. My last one was a duck.', 'Runs with the grain. Most things should.'] },
  dapple: { work: 'wrap', back: 0.56, last: 'nod', low: 0.1, set: 2, said: ['Keep it dry. And keep it on.', 'There. Please don\'t test it straight away.', 'That was my good bandage. You can have it.'] },
  glim: { work: 'puff', back: 0.84, last: 'proud', set: 1, said: ['Don\'t breathe. ...All right. You can breathe.', 'If it\'s still ringing, it\'s still hot.', 'One bubble in it. I left that in for luck.'] },
  marl: { work: 'pour', back: 0.62, last: 'think', set: 0, said: ['Drink up. I don\'t do refills. I do, really.', 'Three minutes. Not two. Two is hot water.', 'That\'s the good pot. Don\'t tell the other one.'] },
  perrin: { work: 'sift', back: 0.62, last: 'tilt', set: 2, said: ['The sea threw that back twice. I kept it.', 'Somebody will have missed this.', 'Cleaned up nicely. It was only shy.'] },
  daub: { work: 'daub', back: 0.62, last: 'tilt', set: 1, said: ['Is it finished? No. But you can have it.', 'I went over the line. On purpose, now.', 'Don\'t touch it. ...You touched it.'] },
  agnes: { work: 'knead', back: 0.62, last: 'proud', set: 0, said: ['Still warm. That\'s the whole secret.', 'That\'s the sixth one. I never sell the sixth.', 'Chew. You won\'t, but I have to say it.'] },
  mina: { work: 'knot', back: 0.64, last: 'proud', set: 2, said: ['Pull it. Go on. Harder than that.', 'That knot hasn\'t got a name. It\'s mine.', 'It\'s mostly holes. That\'s what makes it work.'] },
  rudd: { work: 'trim', back: 0.62, last: 'up', set: 1, said: ['There she goes. Every time, I hold my breath.', 'Trim it short. It\'ll thank you.', 'Don\'t blow on it. People always blow on it.'] },
  peg: { work: 'fiddle', back: 0.62, last: 'dance', set: 0, said: ['Hear that? That\'s nearly a note.', 'Third string\'s a liar. I\'ve told it.', 'I know eleven tunes. Nine are the same one.'] },
};
const ROOM = 1.75;
/** From the bench: so far to the worker's left, and so far out in front. */
export const from = (x: number, z: number, yaw: number, left: number, ahead: number): P => ({ x: x + Math.cos(yaw) * left + Math.sin(yaw) * ahead, z: z - Math.sin(yaw) * left + Math.cos(yaw) * ahead });
/** Where the camera goes: [to the worker's left, out in front, how high], what it looks at the same way, how it drifts, and the lens. */
interface Shot { eye: readonly [number, number, number]; aim: readonly [number, number, number]; side: number; push: number; fov: number; secs: number; /** Wick, not the work: nobody needs to hurry. */ wick?: true }
/** Three ways to film somebody working. Four shots each: the last one is the work finished, and then held out. */
const SETS: readonly (readonly [Shot, Shot, Shot, Shot, Shot])[] = [
  [ // From the front, then over the hands.
    { eye: [-1.5, 3.5, 1.35], aim: [0.25, -0.2, 0.72], side: 0.1, push: 0.06, fov: 42, secs: 2.6 }, { eye: [-0.75, 1.5, 1.15], aim: [0, -0.1, 0.78], side: 0.05, push: 0.03, fov: 40, secs: 2.9 }, { eye: [-0.3, 1.35, 0.85], aim: [1.3, 0.3, 0.6], side: 0.03, push: 0.02, fov: 40, secs: 2, wick: true },
    { eye: [1.2, 2.9, 1.25], aim: [0.1, -0.35, 0.72], side: -0.08, push: 0.05, fov: 42, secs: 2 }, { eye: [-1.5, 3.5, 1.2], aim: [0.35, -0.2, 0.72], side: 0.08, push: 0.1, fov: 36, secs: 2.4 },
  ],
  [ // Close on the work first, and only then who is doing it.
    { eye: [0.55, 1.35, 0.72], aim: [-0.05, -0.1, 0.6], side: -0.09, push: 0.02, fov: 34, secs: 2.5 }, { eye: [-1.7, 0.75, 1.0], aim: [0.05, -0.45, 0.8], side: 0.02, push: 0.05, fov: 40, secs: 2.5 }, { eye: [-0.15, 2.7, 1.1], aim: [0.55, 0, 0.62], side: -0.07, push: 0.06, fov: 44, secs: 2.4, wick: true },
    { eye: [-0.85, 1.9, 0.9], aim: [0, -0.3, 0.8], side: 0.06, push: -0.05, fov: 40, secs: 2 }, { eye: [-0.15, 2.7, 1.1], aim: [0.3, -0.15, 0.74], side: 0.05, push: 0.12, fov: 38, secs: 2.4 },
  ],
  [ // Down from above, round to the side, and back past Wick's shoulder.
    { eye: [-0.3, 1.25, 1.95], aim: [0, -0.05, 0.5], side: 0.06, push: 0.01, fov: 38, secs: 2.5 }, { eye: [-1.55, 1.9, 0.75], aim: [0.05, -0.3, 0.74], side: 0.11, push: 0.02, fov: 38, secs: 2.6 }, { eye: [0.1, 1.55, 1.05], aim: [1.3, 0.3, 0.58], side: 0.02, push: 0.03, fov: 36, secs: 2, wick: true },
    { eye: [2.2, 2.3, 1.3], aim: [0.25, -0.25, 0.7], side: -0.1, push: 0.03, fov: 42, secs: 2 }, { eye: [-0.9, 2.4, 1.15], aim: [0.1, -0.2, 0.74], side: -0.05, push: 0.12, fov: 38, secs: 2.4 },
  ],
];
export const SEAT: readonly [number, number] = [1.3, 0.3];
const clear = (t: Terrain, a: P, b: P, r: number) => t.props.every((q) => { const dx = b.x - a.x, dz = b.z - a.z, k = clamp(((q.x - a.x) * dx + (q.z - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1); return Math.hypot(a.x + dx * k - q.x, a.z + dz * k - q.z) > q.radius + r; });
/** The nearest place to somebody with level ground, a way to it, and room for a camera. */
export function station(t: Terrain, by: Smith, home: P, free: (q: P, r: number) => boolean, /** Rougher ground, if there is no better. */ loose = false): Station | null {
  let best: Station | null = null, score = Infinity;
  const back = CRAFT[by].back, tol = loose ? 0.95 : 0.4, sees = (x: number, z: number, yaw: number, set: number, h: number) => SETS[set]!.every((c) => { const e = from(x, z, yaw, c.eye[0], c.eye[1]); return Math.abs(t.heightAt(e.x, e.z) - h) <= tol && clear(t, e, { x, z }, 0.45); });
  for (let r = 2.5; r < (loose ? 12 : 8); r += 0.6) for (let i = 0, n = Math.ceil(r * 4); i < n; i++) {
    const a = (i / n) * Math.PI * 2, x = home.x + Math.sin(a) * r, z = home.z + Math.cos(a) * r; if (r + 0.01 > score || !open(t, x, z, loose ? 0.9 : 1.3) || !free({ x, z }, ROOM)) continue; const h = t.heightAt(x, z);
    for (let k = 0; k < 12; k++) {
      const yaw = (k / 12) * Math.PI * 2, worker = from(x, z, yaw, 0, -back), seat = from(x, z, yaw, ...SEAT), all = [worker, seat]; if (all.some((q) => Math.abs(t.heightAt(q.x, q.z) - h) > tol) || !open(t, worker.x, worker.z, 0.5) || !open(t, seat.x, seat.z, 0.5) || !free(seat, 1.2) || !free(worker, 1) || !clear(t, home, worker, 0.3) || !sees(x, z, yaw, 0, h)) continue;
      const s = r + 0.5 * all.reduce((m, q) => Math.max(m, Math.abs(t.heightAt(q.x, q.z) - h)), 0) + 0.15 * (k % 3); if (s < score) { score = s; const first = CRAFT[by].set; best = { by, x, z, yaw, worker, seat, sets: [first, (first + 1) % 3, (first + 2) % 3].filter((q) => sees(x, z, yaw, q, h)) }; }
    }
  }
  return best ?? (loose ? null : station(t, by, home, free, true));
}

/** Over they go, and down you sit, and nobody says anything until it is done. */
export function working(m: Making, n: number, again: boolean): Beat[] {
  const q = m.at, by = m.by as Who, C = CRAFT[m.by], low = C.low ?? 0, sets = q.sets?.length ? q.sets : [0], shots = SETS[sets[n % sets.length]!]!;
  const cam = (c: Shot) => { const a = from(q.x, q.z, q.yaw, c.eye[0], c.eye[1]), b = from(q.x, q.z, q.yaw, c.aim[0], c.aim[1]), sx = Math.cos(q.yaw) * c.side - Math.sin(q.yaw) * c.push, sz = -Math.sin(q.yaw) * c.side - Math.cos(q.yaw) * c.push; return [a.x, c.eye[2], a.z, b.x, c.aim[2] - (c.wick ? 0 : low), b.z, sx, 0, sz, c.fov] as const; };
  const does = { also: { [by]: C.work }, hero: 'sit' } as const;
  return [
    ...shots.slice(0, 3).map((c, i): Beat => ({ show: { ...does, cam: cam(c), secs: again && !i ? c.secs * 0.6 : c.secs } })),
    { show: { also: { [by]: C.last }, hero: 'sit', cam: cam(shots[3]), secs: shots[3].secs } },
    [by, C.said[n % C.said.length]!, { do: 'offer', hero: 'sit', cam: cam(shots[4]), secs: shots[4].secs }],
  ];
}
