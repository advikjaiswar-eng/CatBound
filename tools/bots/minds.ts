import { Rng } from '../../src/core/math';
import { Duel, parried, type Act, type Cmd, type DuelEvent, type Ruling } from '../../src/duel/duel';
import type { WeaponId } from '../../src/data/weapons';
import { ALL, type Answer, type Name } from '../../src/duel/keeper';
import { POWER_IDS, POWERS, TRICK_IDS } from '../../src/duel/powers';
import { WICK } from '../../src/duel/wick';

/** Something is about to reach Wick, this many frames from now. */
interface Threat { id: string; in: number; answer: Answer; name?: Name }
const threats = (d: Duel): Threat[] => {
  const k = d.keeper, out: Threat[] = [], b = k.coming; if (b) { const i = k.attack.blows.indexOf(b); if (k.f <= b.f + 1) out.push({ id: `${k.mind.total}.${i}`, in: b.f - k.f, answer: b.answer, name: k.attack.name }); const n = k.attack.blows[i + 1]; if (n) out.push({ id: `${k.mind.total}.${i + 1}`, in: n.f - k.f, answer: n.answer }); }
  const r = d.ringDue; if (r !== null) out.push({ id: `r${d.ring!.t}`, in: r, answer: 'jump' }); return out;
};
export type Mind = (d: Duel) => Partial<Cmd>;
/** Frames before contact a player means to press. For a parry that is between the middle of the best part (2.5) and the middle of the whole window (4.5). */
const AIM: Record<Answer, number> = { parry: 4.5, dodge: 7, jump: 13 };
const walk = (d: Duel, want: number, side = 0) => { const k = d.keeper, w = d.wick, dx = k.x - w.x, dz = k.z - w.z, h = Math.hypot(dx, dz) || 1, s = h > want + 0.1 ? 1 : h < want - 0.5 ? -0.6 : 0; return { x: (dx / h) * s + (dz / h) * side, z: (dz / h) * s - (dx / h) * side }; };

export interface Style {
  /** Frames of error, one standard deviation, on every press that answers a blow. */ wobble: number;
  /** Frames before they notice an opening. */ slow?: number; /** How often they take a False Knock for a Knock. */ fooled?: number; /** How often they simply miss that a blow is coming. */ lapse?: number; /** Swings whenever nothing is about to land. */ greedy?: boolean; /** Answers everything with a dodge. */ rolls?: boolean;
  /** Presses parry every so many frames instead of answering. */ mash?: number; /** Never answers a blow. */ blind?: boolean; /** Presses attack every so many frames, whatever is happening. */ hammer?: number; /** Never attacks. */ meek?: boolean;
  /** What is in his paws. */ arm?: WeaponId; /** Uses spells, cups, the wax mark and ripostes, the way somebody who had read the menu would. */ kit?: boolean; /** One way of hurting him and no other. */ sole?: 'riposte' | 'vault' | 'slip' | 'mark' | 'heavy' | 'spells' | 'far'; /** Takes this after every sharp parry, whether or not the string is over. */ rash?: 'attack' | 'jump' | 'dodge'; /** Any button at all, every so many frames. */ fists?: number; /** How many times his health, to stand in for the whole fight. Every form is this one until the others are built. */ bars?: number;
}
const FISTS: Act[] = ['attack', 'attack', 'attack', 'heavy', 'parry', 'parry', 'dodge', 'jump', 'mark', 'drink', ...POWER_IDS, ...TRICK_IDS];
export const player = (s: Style, seed: number): Mind => {
  const g = new Rng(seed * 7919 + 13), when = new Map<string, number>(), done = new Set<string>(); let openAt = -1, spare = 0, has = false, late: { at: number; a: Act } | null = null, duped = -1;
  const normal = () => { if (has) { has = false; return spare; } const u = Math.sqrt(-2 * Math.log(1 - g.next())), v = g.next() * Math.PI * 2; spare = u * Math.sin(v); has = true; return u * Math.cos(v); };
  return (d) => {
    const w = d.wick, k = d.keeper, list = threats(d); let press: Act[] = [], side = 0;
    if (!s.blind && !s.mash) for (const t of list) {
      if (done.has(t.id)) continue; const answer: Act = s.rolls ? 'dodge' : t.answer; let at = when.get(t.id);
      // One error for each blow. After a miss they know the window is smaller, and aim for the middle of that.
      if (at === undefined) { when.set(t.id, (at = normal() * s.wobble)); if (s.lapse && g.next() < s.lapse) { done.add(t.id); continue; } if (t.name === 'False Knock' && s.fooled && g.next() < s.fooled) duped = d.t + t.in - 24 - Math.round(AIM.parry + normal() * s.wobble); }
      const aim = answer === 'parry' ? (w.tier > 0 || d.t - w.missedAt < 50 ? [4, 2, 1][Math.min(2, w.tier + 1)]! : AIM.parry) : answer === 'dodge' && t.answer !== 'jump' ? AIM.dodge : answer === 'dodge' ? 7 : AIM.jump;
      const early = Math.round(aim + at); if (t.in - 1 > Math.max(0, early)) continue; done.add(t.id);
      // A late one still goes in, after it has landed.
      if (early < 0) late = { at: d.t - early, a: answer }; else { press = [answer]; if (answer === 'dodge') side = d.t % 2 ? 1 : -1; }
    }
    if (duped === d.t) press = ['parry'];
    if (late && late.at <= d.t) { if (late.at === d.t) press = [late.a]; late = null; }
    if (s.mash && d.t % s.mash === seed % s.mash) press = ['parry'];
    if (k.open) { if (openAt < 0) openAt = d.t; } else openAt = -1;
    const near = Math.min(99, ...list.map((t) => t.in)), ends = k.remains, slow = s.slow ?? 0, seen = k.open && d.t - openAt >= slow, gap = Math.hypot(k.x - w.x, k.z - w.z), range = s.arm === 'staff' || s.sole === 'far', busy = press.length > 0, first = d.t - d.began < 2; let hold: Act[] = [];
    if (first && s.arm && s.arm !== w.arm.id) press = [s.arm];
    const ok = (a: Act) => !press.length && w.can(a), spell = (id: (typeof POWER_IDS)[number]) => ok(id) && w.cool[id] === 0 && w.mana >= POWERS[id].mana, use = (a: Act) => { press = [a]; };
    if (!busy && !first && !s.meek && !s.hammer && !s.blind && !s.mash) {
      const calm = near > 40, sole = s.sole, choice = w.choosing(d) && !w.held;
      if (s.kit && calm) {
        // Himself first. A cup needs a whole opening; purring can be done on the move.
        if (seen && w.hp <= 60 && w.cups > 0 && ends > WICK.drink.gulp + 2 && ok('drink')) use('drink');
        else if (w.hp <= 70 && !w.purr && spell('purr')) use('purr');
      }
      if (s.kit && w.hp <= 35 && near < 30 && near > 3 && g.next() < 0.2 && w.cool.dazzle === 0 && k.y === 0) use('dazzle'); else if (s.kit && w.hp <= 35 && near < 30 && near > 3 && g.next() < 0.1 && w.cool.lift === 0 && k.y === 0) use('lift');
      if (s.rash && choice && near > 6 && ok(s.rash)) use(s.rash);
      if (choice && near > 34 && !press.length && (seen || k.state === 'reel') && d.t - openAt >= Math.min(slow, 14)) { const c: Act | null = sole === 'vault' ? 'jump' : sole === 'slip' ? 'dodge' : sole === 'riposte' || (s.kit && !range) ? 'attack' : null; if (c && ok(c)) use(c); }
      if ((s.kit || sole === 'mark') && w.sparks >= 2 && w.cool.mark === 0 && near > 34 && gap < WICK.mark.reach && (!k.open || ends < 24) && ok('mark')) use('mark');
      const keep = s.kit && w.hp < 75 ? POWERS.purr.mana : 0, magic = s.kit || sole === 'spells';
      if (magic && calm && !w.purr) { if (w.mana - keep >= 80 && spell('star')) use('star'); else if (seen && ends > 12 && w.mana - keep >= 25 && gap < 6 && spell('frost') && w.cool.star > 0) use('frost'); else if (k.burn > 40 && w.mana - keep >= 30 && spell('gale')) use('gale'); else if ((seen || !k.open) && w.mana - keep >= 60 && gap < 4.6 && spell('flame')) use('flame'); else if (sole === 'spells' && w.mana >= 30 && spell('thunder')) use('thunder'); }
      const lights = !sole || sole === 'slip' || sole === 'far', chance = seen && ends > 14 && near > 34;
      if (sole === 'heavy') { if (w.state === 'attack' && w.move.kind === 'heavy' && !w.full && ends > 20) hold = ['heavy']; else if (chance && ends > 34 && gap < 3.4 && ok('heavy')) { use('heavy'); hold = ['heavy']; } }
      else if (sole === 'spells') { if (seen && near > 34 && ends > 14 && w.mana < 30 && ok('attack')) use('attack'); }
      else if (lights && ok('attack') && (!range || gap > 2.9 || ends < 26) && (chance || (s.greedy && near > 16 && gap < 2.6) || (range && !k.open && near > 26 && gap > 3.4))) use('attack');
    }
    if (s.hammer && d.t % s.hammer === 0) press = ['attack'];
    if (s.fists && d.t % s.fists === 0) press = [g.pick(FISTS)];
    const want = range ? (k.open ? 3.4 : 4.4) : k.open ? (s.arm === 'claws' ? 1.2 : 1.5) : 2.1, dir = side ? { x: (k.z - w.z) * side, z: -(k.x - w.x) * side } : range && gap < want - 0.4 && near > 14 ? { x: w.x - k.x - w.x * 0.25, z: w.z - k.z - w.z * 0.25 } : walk(d, want); const h = Math.max(side ? 0 : 1, Math.hypot(dir.x, dir.z)) || 1; return { x: dir.x / h, z: dir.z / h, press, hold };
  };
};

export interface Fight { won: boolean; dead: boolean; hp: number; secs: number; moves: Name[]; at: number[]; rulings: Partial<Record<Ruling, number>>; /** Health put back, and where his went. */ healed: number; dealt: Record<string, number>; lost: Partial<Record<Name, number>>; cuts: number }
export const fight = (mind: Mind, seed: number, bars = 1, limit = 360 * bars): Fight => {
  const d = new Duel(seed), r: Fight = { won: false, dead: false, hp: 0, secs: 0, moves: [], at: [], rulings: {}, lost: {}, cuts: 0, healed: 0, dealt: {} }; const deal = (n: string, v: number) => { r.dealt[n] = (r.dealt[n] ?? 0) + v; }; let k = 0; d.keeper.hp *= bars; d.events.length = 0;
  for (; k < limit * 60 && d.ended < 0; k++) { d.tick({ x: 0, z: 0, press: [], ...mind(d) }); for (const e of d.events as DuelEvent[]) { if (e.type === 'wind') { r.moves.push(e.attack); r.at.push(k / 60); } else if (e.type === 'blow') { r.rulings[e.ruling] = (r.rulings[e.ruling] ?? 0) + 1; if (e.damage) r.lost[e.attack] = (r.lost[e.attack] ?? 0) + e.damage; } else if (e.type === 'cut') { r.cuts++; deal(e.kind, e.damage); } else if (e.type === 'singe') deal('spells', e.damage); else if (e.type === 'pop') deal('mark', e.damage); else if (e.type === 'gulp') r.healed += e.heal; else if (e.type === 'spell' && e.spell === 'purr') r.healed += 0.001; } d.events.length = 0; }
  r.won = d.result === 'won'; r.dead = d.result === 'dead'; r.hp = d.wick.hp; r.secs = k / 60; return r;
};
/** What a person gets wrong besides timing: slow to see an opening, taken in by one False Knock in ten, and blank for one blow in ninety. My guesses, not measurements. */
const HUMAN = { slow: 12, fooled: 0.1, lapse: 0.011 };
const FULL = { kit: true }, ARMS: WeaponId[] = ['claws', 'hammer', 'staff'];
export const BOTS: Record<string, Style> = {
  perfect: { wobble: 0, ...FULL }, 'human 2': { wobble: 2, ...HUMAN, ...FULL }, 'human 3': { wobble: 3, ...HUMAN, ...FULL }, 'human 5': { wobble: 5, ...HUMAN, ...FULL },
  ...Object.fromEntries(ARMS.flatMap((arm) => [[`${arm}, perfect`, { wobble: 0, ...FULL, arm }], [`${arm}, human 3`, { wobble: 3, ...HUMAN, ...FULL, arm }]])),
  ...Object.fromEntries([0, 2, 3, 5].map((w) => [`three bars, ${w ? `human ${w}` : 'perfect'}`, { wobble: w, ...(w ? HUMAN : {}), ...FULL, bars: 3 }])),
  'bare sword, perfect': { wobble: 0 }, 'bare sword, human 2': { wobble: 2, ...HUMAN }, 'bare sword, human 3': { wobble: 3, ...HUMAN },
  ...Object.fromEntries((['riposte', 'vault', 'slip', 'mark', 'heavy', 'spells'] as const).map((sole) => [`only ${sole}, perfect`, { wobble: 0, sole }])), 'only staff from afar, perfect': { wobble: 0, sole: 'far', arm: 'staff' }, 'only parry, perfect': { wobble: 0, meek: true },
  'rash riposte, perfect': { wobble: 0, rash: 'attack', ...FULL }, 'rash vault, perfect': { wobble: 0, rash: 'jump', ...FULL }, 'rash vault, human 2': { wobble: 2, ...HUMAN, rash: 'jump', ...FULL }, 'rash slip, perfect': { wobble: 0, rash: 'dodge', ...FULL },
  'greedy, perfect': { wobble: 0, greedy: true, ...FULL }, 'greedy, human 2': { wobble: 2, ...HUMAN, greedy: true, ...FULL },
  'attack mash': { wobble: 0, blind: true, hammer: 5 }, ...Object.fromEntries(ARMS.map((arm) => [`attack mash, ${arm}`, { wobble: 0, blind: true, hammer: 5, arm }])), 'any button mash': { wobble: 0, blind: true, fists: 5 }, 'dodge only': { wobble: 0, rolls: true }, 'dodge only, human 2': { wobble: 2, rolls: true, ...HUMAN }, 'dodge only, full kit': { wobble: 2, rolls: true, ...HUMAN, ...FULL }, 'dodge only, full kit, three bars': { wobble: 2, rolls: true, ...HUMAN, ...FULL, bars: 3 },
  ...Object.fromEntries(Array.from({ length: 22 }, (_, i) => [`parry mash ${i + 4}`, { wobble: 0, mash: i + 4 }])),
};
export const moves = ALL.map((m) => m.name); export { parried };
