import { FOLK_IDS } from '../data/folk';
import { REGIONS, type NpcId } from '../data/regions';
import { SPELL_IDS } from '../data/spells';
import { WEAPON_IDS } from '../data/weapons';
import { MEADOW_CAMPS, REGION_IDS, type RegionId } from '../data/world';
import { finished, QUESTS } from './quests';
import { STEPS } from './script';
import { CELL, GRID, MAKER_IDS, UPGRADE_IDS, UPGRADES, type StoryState } from './state';

/** People with a part in the story, as against those who only live there. */
export const MAIN: readonly NpcId[] = ['tansy', 'marrow', 'pip', 'quince', 'moss', 'bristle', 'dov', 'ros'];
export const PEOPLE: readonly string[] = [...FOLK_IDS, ...MAIN];
export const met = (s: StoryState, id: string) => s.flags[`met-${id}`] === true || QUESTS.some((q) => q.by === id && s.quests[q.id] !== undefined);
export const nestsIn = (r: RegionId) => (r === 'meadow' ? MEADOW_CAMPS : REGIONS[r].camps);
/** How much of a place has been walked, or paid for. */
export const inked = (s: StoryState, r: RegionId) => { const t = s.trod[r]; if (t[0] === -1) return 1; let n = 0, k = 0; for (let i = 0; i < GRID * GRID; i++) { const x = ((i % GRID) - (GRID - 1) / 2) * CELL, z = (Math.floor(i / GRID) - (GRID - 1) / 2) * CELL; if (Math.hypot(x, z) < 62) { n++; if (t.includes(i)) k++; } } return Math.min(1, k / n); };
/** Walked near enough all of it. The last corner of anywhere is only a hedge. */
const ENOUGH = 0.8;

const favour = (s: StoryState, id: string) => finished(s, id) || s.kept.includes(id);
const favours = (s: StoryState) => QUESTS.filter((q) => favour(s, q.id)).length;
const levels = (s: StoryState) => UPGRADE_IDS.reduce((n, u) => n + s.upgrades[u], 0);
const LEVELS = UPGRADE_IDS.reduce((n, u) => n + UPGRADES[u].max, 0);
const swept = (s: StoryState, r: RegionId) => (s.lanterns[r]?.now === 'blaze' ? nestsIn(r).length : nestsIn(r).filter((c) => s.camps[r].includes(c.id)).length);
const tally = (s: StoryState, k: string) => s.tally[k] ?? 0;
const lit = (r: RegionId) => (s: StoryState): [number, number] => [s.lanterns[r] ? 1 : 0, 1];
const flag = (...ids: string[]) => (s: StoryState): [number, number] => [ids.some((id) => s.flags[id]) ? 1 : 0, 1];
const times = (k: string, n: number) => (s: StoryState): [number, number] => [tally(s, k), n];
const bigs = (n: number) => (s: StoryState): [number, number] => [REGION_IDS.filter((r) => tally(s, `big:${r}`)).length, n];
const kinds = (pre: string, ids: readonly string[]) => (s: StoryState): [number, number] => [ids.filter((id) => tally(s, pre + id)).length, ids.length];
/** Everything with teeth that can be met on the road. */
export const KINDS = ['fluffmite', 'dartmoth', 'puffspitter', 'kettleback', 'dustbunny', 'fizzbug', 'snagmole', 'hushbell', 'knitwitch'] as const;

export type Shelf = 'road' | 'kind' | 'make' | 'scrap' | 'nose';
export const SHELVES: Record<Shelf, { name: string; about: string }> = {
  road: { name: 'The Road', about: 'Lanterns, and what they cost in shoe leather. You have no shoes.' },
  kind: { name: 'Good Turns', about: 'Things people asked for, and things they meant.' },
  make: { name: 'Well Equipped', about: 'Benches sat beside. Nothing touched. Nearly nothing.' },
  scrap: { name: 'Scraps', about: 'They started it. Mostly.' },
  nose: { name: 'Nosing About', about: 'None of your business, thoroughly looked into.' },
};
export interface Feat {
  id: string; shelf: Shelf; name: string;
  /** What to do. Hidden ones keep it to themselves until it is done. */ how: string;
  /** What it grows out of. */ from?: string;
  /** A picture that already hangs somewhere else in the book. */ art: string;
  /** Small, or hard, or the end of something. */ rank?: 'long' | 'crown';
  hidden?: true;
  /** Nice to have, and not part of the whole. */ extra?: true;
  /** How far along, out of how many. */ at: (s: StoryState) => [number, number];
}
const ft = (shelf: Shelf, id: string, from: string | null, name: string, how: string, art: string, at: Feat['at'], more: Partial<Feat> = {}): Feat => ({ shelf, id, ...(from ? { from } : {}), name, how, art, at, ...more });
const FULL = UPGRADE_IDS.filter((u) => UPGRADES[u].max >= 3);

export const FEATS: readonly Feat[] = [
  ft('road', 'wake', null, 'Five More Minutes', 'Climb out of a lantern, against your better judgement', 'lamp:none', (s) => [s.step.meadow > 0 || s.life ? 1 : 0, 1]),
  ft('road', 'scruff', 'wake', 'By the Scruff', 'Be rescued by somebody smaller than your head', 'face:flicker', (s) => [s.step.meadow > STEPS.meadow.findIndex((q) => q.id === 'snow') || s.life ? 1 : 0, 1]),
  ft('road', 'first', 'scruff', 'Slightly More Light', 'Light the lantern in the Meadow', 'place:meadow', lit('meadow')),
  ft('road', 'second', 'first', 'Out on a Limb', 'Light the lantern in Amberwood', 'place:amberwood', lit('amberwood')),
  ft('road', 'third', 'second', 'Mushroom for Improvement', 'Light the lantern in the Hollows', 'place:hollows', lit('hollows')),
  ft('road', 'fourth', 'third', 'Shore Thing', 'Light the lantern on the Lowtide Coast', 'place:lowtide', lit('lowtide')),
  ft('road', 'fifth', 'fourth', 'Any Port in a Storm', 'Light the lantern at the harbour', 'place:harbour', lit('harbour')),
  ft('road', 'climb', 'fifth', 'Cats Land on Their Feet', 'Climb the mountain. All of it. In that wind', 'up:road', flag('faced', 'felled', 'summit')),
  ft('road', 'snuffer', 'climb', 'Lights Out', 'Beat whoever is waiting beside the lamp at the top', 'lamp:blaze', flag('felled', 'summit'), { rank: 'crown', hidden: true }),
  ft('road', 'further', 'snuffer', 'Further Than It Looked', 'See the whole of the journey', 'art:map', flag('journey'), { rank: 'crown', hidden: true }),
  ft('road', 'again', 'further', 'Eight to Go', 'Wake in the lantern a second time', 'art:heart', (s) => [s.life ? 1 : 0, 1], { hidden: true, extra: true }),
  ft('road', 'second-thoughts', 'first', 'Second Thoughts', 'Go back to a lantern and change your mind', 'up:minute', (s) => [REGION_IDS.some((r) => s.lanterns[r] && s.lanterns[r].now !== s.lanterns[r].first) ? 1 : tally(s, 'turned'), 1]),
  ft('road', 'bright', 'second-thoughts', 'Who Needs Curtains', 'Have all five lanterns wide open at once', 'lamp:blaze', (s) => [REGION_IDS.filter((r) => s.lanterns[r]?.now === 'blaze').length, 5], { rank: 'long' }),
  ft('road', 'low', 'second-thoughts', 'Mood Lighting', 'Have all five lanterns half closed at once', 'lamp:ember', (s) => [REGION_IDS.filter((r) => s.lanterns[r]?.now === 'ember').length, 5], { rank: 'long' }),

  ft('kind', 'deed1', null, 'It Was No Trouble', 'Do somebody a favour', 'art:tick', (s) => [favours(s), 1]),
  ft('kind', 'deed10', 'deed1', 'Soft Touch', 'Do ten favours', 'keep:saucer', (s) => [favours(s), 10]),
  ft('kind', 'deed25', 'deed10', 'Ask the Cat', 'Do twenty-five favours', 'keep:round', (s) => [favours(s), 25], { rank: 'long' }),
  ft('kind', 'deeds', 'deed25', 'Everybody\'s Cat', 'Do every favour there is', 'art:heart', (s) => [favours(s), QUESTS.length], { rank: 'crown' }),
  ft('kind', 'local', 'deed1', 'Local Hero', 'Do everything that one place has ever asked of you', 'art:people', (s) => { const k = REGION_IDS.map((r) => { const q = QUESTS.filter((o) => o.at === r); return [q.filter((o) => favour(s, o.id)).length, q.length] as [number, number]; }); return k.sort((a, b) => b[0] / b[1] - a[0] / a[1])[0]!; }, { rank: 'long' }),
  ft('kind', 'later', 'deed1', 'Still On About It', 'Go back to somebody, and hear what happened next', 'keep:five', (s) => [QUESTS.filter((q) => q.from && favour(s, q.id)).length, 1]),
  ft('kind', 'laters', 'later', 'How It Turned Out', 'Hear the rest from everybody who has any', 'keep:chairs', (s) => { const q = QUESTS.filter((o) => o.from); return [q.filter((o) => favour(s, o.id)).length, q.length]; }, { rank: 'long' }),
  ft('kind', 'salt', 'later', 'Needs Salt', 'Carry one onion and one bowl between two kitchens', 'keep:onions', (s) => [favour(s, 'onions') ? 1 : 0, 1]),
  ft('kind', 'post', 'later', 'Signed For', 'Deliver a letter nobody had asked for', 'keep:dear', (s) => [favour(s, 'dear') ? 1 : 0, 1]),
  ft('kind', 'sheep', 'deed1', 'Counting Sheep', 'Get every sheep into a pen, and stay awake', 'keep:wool', (s) => [favour(s, 'wool') ? 1 : 0, 1]),
  ft('kind', 'whisker', 'sheep', 'By a Whisker', 'Win a race', 'keep:nib', (s) => [favour(s, 'nib') ? 1 : 0, 1]),

  ft('make', 'up1', null, 'Some Assembly Required', 'Have something made', 'art:craft', (s) => [levels(s), 1]),
  ft('make', 'up15', 'up1', 'Well Turned Out', 'Have fifteen things made', 'up:padding', (s) => [levels(s), 15]),
  ft('make', 'up60', 'up15', 'You Clink When You Walk', 'Have sixty things made', 'art:bag', (s) => [levels(s), 60], { rank: 'long' }),
  ft('make', 'ups', 'up60', 'Nowhere Left to Bolt It', 'Have everything made, as far as it goes', 'up:edge', (s) => [levels(s), LEVELS], { rank: 'crown' }),
  ft('make', 'full', 'up15', 'One Trick, Done Properly', 'Take one upgrade of three steps or more to its very end', 'up:drum', (s) => { const u = FULL.map((q) => [s.upgrades[q], UPGRADES[q].max] as [number, number]).sort((a, b) => b[0] / b[1] - a[0] / a[1])[0]!; return u; }),
  ft('make', 'bit', 'up15', 'A Bit of Everything', 'Own something from every branch', 'up:pockets', (s) => { const all = new Set(UPGRADE_IDS.map((u) => UPGRADES[u].branch)); return [new Set(UPGRADE_IDS.filter((u) => s.upgrades[u]).map((u) => UPGRADES[u].branch)).size, all.size]; }),
  ft('make', 'pot', 'up1', 'A Watched Pot', 'Sit beside somebody while they work, ten times', 'up:tea', times('watched', 10)),
  ft('make', 'mouth', 'up1', 'Word of Mouth', 'Sit at five different benches', 'face:marrow', (s) => [MAKER_IDS.filter((m) => UPGRADE_IDS.some((u) => UPGRADES[u].by === m && s.upgrades[u])).length, 5]),
  ft('make', 'mouths', 'mouth', 'The Usual, Please', 'Sit at every bench there is', 'face:peg', (s) => [MAKER_IDS.filter((m) => UPGRADE_IDS.some((u) => UPGRADES[u].by === m && s.upgrades[u])).length, MAKER_IDS.length], { rank: 'long' }),
  ft('make', 'rich', 'up1', 'Petal to the Metal', 'Have 200 petals on you, and spend none of them', 'petal', (s) => [Math.max(s.petals, tally(s, 'purse')), 200]),

  ft('scrap', 'hit1', null, 'They Started It', 'Win your first scrap', 'art:cross', times('won', 1)),
  ft('scrap', 'nest1', 'hit1', 'Spring Cleaning', 'Clear out a nest', 'art:nest', (s) => [REGION_IDS.reduce((n, r) => n + swept(s, r), 0), 1]),
  ft('scrap', 'nests', 'nest1', 'Not in My Back Garden', 'Clear out every nest', 'art:nest', (s) => [REGION_IDS.reduce((n, r) => n + swept(s, r), 0), REGION_IDS.reduce((n, r) => n + nestsIn(r).length, 0)], { rank: 'long' }),
  ft('scrap', 'kinds', 'nest1', 'Met the Neighbours', 'See off one of everything', 'keep:rhyme', kinds('k:', KINDS), { rank: 'long' }),
  ft('scrap', 'when', 'nest1', 'Say When', 'Make somebody much bigger than you sit down', 'up:weight', times('yield', 1)),
  ft('scrap', 'big1', 'nest1', 'Who Let You In?', 'Find one of the five old things, and win', 'prize:meadow', bigs(1)),
  ft('scrap', 'bigs', 'big1', 'Five of a Kind', 'Beat all five of the old things', 'prize:harbour', bigs(5), { rank: 'long' }),
  ft('scrap', 'dodge1', 'hit1', 'Not Even a Whisker', 'Dodge at the very last moment', 'up:string', times('perfect', 1)),
  ft('scrap', 'dodge50', 'dodge1', 'Cats Are a Liquid', 'Dodge at the very last moment, fifty times', 'up:tumble', times('perfect', 50), { rank: 'long' }),
  ft('scrap', 'flop', 'dodge1', 'Belly Flop', 'Land on something, on purpose, twenty times', 'up:slam', times('slam', 20)),
  ft('scrap', 'arms', 'hit1', 'Something in Each Paw', 'Win a scrap with each of the four weapons', 'weapon:hammer', kinds('w:', WEAPON_IDS)),
  ft('scrap', 'spells', 'hit1', 'Six of One', 'Cast all six spells', 'spell:star', kinds('s:', SPELL_IDS)),
  ft('scrap', 'ice', 'spells', 'Break the Ice', 'Freeze somebody, then hit them', 'spell:frost', times('shatter', 1)),
  ft('scrap', 'purr', 'spells', 'Purrscription', 'Purr yourself better by 500 health', 'spell:purr', times('healed', 500)),
  ft('scrap', 'moth', 'hit1', 'Which One\'s the Cat?', 'Send them after a cat made of dust', 'command:veil', times('decoy', 1)),
  ft('scrap', 'up', 'moth', 'Somebody Carry Me', 'Be lifted off the ground by a moth the size of your ear', 'command:lift', times('lift', 1)),
  ft('scrap', 'calm', 'moth', 'Live and Let Fly', 'Stand beside a dartmoth, with neither of you minding', 'face:moss', times('calm', 1), { hidden: true }),
  ft('scrap', 'tumble', 'hit1', 'We Don\'t Discuss It', 'Lose a scrap', 'up:crust', times('lost', 1), { hidden: true }),

  ft('nose', 'rest1', null, 'Loaf', 'Sit down by a fire and do nothing', 'up:bun', (s) => [REGION_IDS.filter((r) => tally(s, `r:${r}`)).length, 1]),
  ft('nose', 'rests', 'rest1', 'Professional Loaf', 'Sit by the fire in all five places', 'keep:teapot', (s) => [REGION_IDS.filter((r) => tally(s, `r:${r}`)).length, 5], { rank: 'long' }),
  ft('nose', 'map1', 'rest1', 'Nosy', 'Fill in half the map of anywhere', 'art:map', (s) => [Math.round(Math.max(...REGION_IDS.map((r) => inked(s, r))) * 100), 50]),
  ft('nose', 'map2', 'map1', 'Every Blade of Grass', 'Fill in nearly all the map of one place', 'up:whistle', (s) => [Math.round(Math.max(...REGION_IDS.map((r) => inked(s, r))) * 100), ENOUGH * 100]),
  ft('nose', 'maps', 'map2', 'Nothing Under the Map', 'Fill in nearly all of all five', 'face:hob', (s) => [REGION_IDS.filter((r) => inked(s, r) >= ENOUGH).length, 5], { rank: 'crown' }),
  ft('nose', 'talk', 'rest1', 'Small Talk', 'Meet ten people', 'art:ask', (s) => [PEOPLE.filter((p) => met(s, p)).length, 10]),
  ft('nose', 'talks', 'talk', 'On Nodding Terms', 'Meet everybody', 'art:people', (s) => [PEOPLE.filter((p) => met(s, p)).length, PEOPLE.length], { rank: 'long' }),
  ft('nose', 'carts', 'talk', 'Are We Nearly There', 'Ride in Hob\'s cart five times', 'face:hob', times('ride', 5)),
  ft('nose', 'hop', 'rest1', 'Because It Was There', 'Jump 500 times, mostly for no reason', 'up:spring', times('jump', 500)),
  ft('nose', 'wet', 'hop', 'I Meant to Do That', 'Be washed off your feet by the tide', 'keep:sea', times('wet', 1), { hidden: true }),
];
export const FEAT = Object.fromEntries(FEATS.map((f) => [f.id, f])) as Record<string, Feat>;
export const earned = (s: StoryState, f: Feat) => s.feats.includes(f.id);
export const reached = (s: StoryState, f: Feat) => { const [n, of] = f.at(s); return n >= of; };
/** How they hang: each one to the right of what it grew out of, and nothing on top of anything else. */
export const hang = (shelf: Shelf): { f: Feat; x: number; y: number }[] => { const out: { f: Feat; x: number; y: number }[] = []; let row = 0; const put = (f: Feat, x: number): number => { const kids = FEATS.filter((q) => q.from === f.id), me = { f, x, y: row }; out.push(me); if (!kids.length) { row++; return me.y; } const ys = kids.map((q) => put(q, x + 1)); me.y = ys[0]!; return me.y; }; FEATS.filter((f) => f.shelf === shelf && !f.from).forEach((f) => put(f, 0)); return out; };

const avg = (f: (r: RegionId) => number) => REGION_IDS.reduce((n, r) => n + f(r), 0) / REGION_IDS.length;
/** What the whole is made of, and how much each part weighs. */
export const PARTS: readonly { id: string; name: string; weight: number; now: (s: StoryState) => number }[] = [
  { id: 'story', name: 'Story', weight: 30, now: (s) => (avg((r) => Math.min(1, s.step[r] / (STEPS[r].length - 1))) * 5 + (s.flags.felled || s.flags.summit ? 1 : 0) + (s.flags.journey ? 1 : 0)) / 7 },
  { id: 'kind', name: 'Favours', weight: 20, now: (s) => favours(s) / QUESTS.length },
  { id: 'make', name: 'Upgrades', weight: 15, now: (s) => levels(s) / LEVELS },
  { id: 'map', name: 'Map', weight: 10, now: (s) => avg((r) => Math.min(1, inked(s, r) / ENOUGH)) },
  { id: 'nest', name: 'Nests', weight: 5, now: (s) => avg((r) => swept(s, r) / nestsIn(r).length) },
  { id: 'met', name: 'People', weight: 5, now: (s) => PEOPLE.filter((p) => met(s, p)).length / PEOPLE.length },
  { id: 'feat', name: 'Advancements', weight: 15, now: (s) => { const all = FEATS.filter((f) => !f.extra); return all.filter((f) => earned(s, f)).length / all.length; } },
];
/** The most each part has ever been. A new life starts the road again, and takes nothing off this. */
export const part = (s: StoryState, p: (typeof PARTS)[number]) => Math.max(Math.min(1, p.now(s)), tally(s, `top:${p.id}`) / 1000);
/** Out of a hundred, and only a hundred when there is nothing left. */
export const whole = (s: StoryState) => Math.floor(PARTS.reduce((n, p) => n + part(s, p) * p.weight, 0) + 1e-6);

/** Anything new since last time. Everything is read off the save, so an old one gets credit for what it had already done. */
export const review = (s: StoryState): Feat[] => {
  if (s.petals > tally(s, 'purse')) s.tally.purse = s.petals;
  const got = FEATS.filter((f) => !s.feats.includes(f.id) && reached(s, f)); for (const f of got) s.feats.push(f.id);
  for (const p of PARTS) { const k = Math.floor(Math.min(1, p.now(s)) * 1000 + 1e-6); if (k > tally(s, `top:${p.id}`)) s.tally[`top:${p.id}`] = k; }
  return got;
};
