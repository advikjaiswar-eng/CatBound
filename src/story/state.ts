import type { Perks } from '../combat/perks';
import { CHARMS, WORN, type CharmId } from '../data/charms';
import { plainStyles, type Styles } from '../data/mastery';
import { WEAPON_IDS } from '../data/weapons';
import { REGION_IDS, type RegionId } from '../data/world';

export type Flame = 'blaze' | 'ember';
export type Branch = 'blade' | 'coat' | 'magic' | 'dust' | 'paws' | 'pantry' | 'charms';
export const BRANCHES: Record<Branch, { name: string }> = { blade: { name: 'Blade' }, coat: { name: 'Coat' }, magic: { name: 'Magic' }, dust: { name: 'Flicker' }, paws: { name: 'Paws' }, pantry: { name: 'Pantry' }, charms: { name: 'Odds and ends' } };
/** Everybody who can make Wick something, in the order they live along the road. The first three turn up everywhere. */
export const MAKERS = {
  marrow: { does: 'Blade and coat', where: 'the anvil', home: null }, hob: { does: 'Boots and bags', where: 'the cart', home: null }, moss: { does: 'Magic and dust', where: 'the mortar', home: null },
  hazel: { does: 'Dyed ribbon', where: 'the dye vat', home: 'meadow' }, burdock: { does: 'Honey and wax', where: 'the hive', home: 'meadow' },
  juniper: { does: 'Small clockwork', where: 'the clock bench', home: 'amberwood' }, mabel: { does: 'Pies', where: 'the pastry board', home: 'amberwood' }, teasel: { does: 'Amber', where: 'the polishing wheel', home: 'amberwood' },
  sorrel: { does: 'Carving', where: 'the carving block', home: 'hollows' }, dapple: { does: 'Salve and bandage', where: 'the bandage table', home: 'hollows' }, glim: { does: 'Blown glass', where: 'the little furnace', home: 'hollows' },
  marl: { does: 'Tea', where: 'the tea table', home: 'lowtide' }, perrin: { does: 'Shore finds', where: 'the finds table', home: 'lowtide' }, daub: { does: 'Paint', where: 'the paint pots', home: 'lowtide' },
  agnes: { does: 'Bread', where: 'the kneading board', home: 'harbour' }, mina: { does: 'Knots and nets', where: 'the net frame', home: 'harbour' }, rudd: { does: 'Lamps and oil', where: 'the lamp bench', home: 'harbour' }, peg: { does: 'Strings and skins', where: 'the fiddle bench', home: 'harbour' },
} as const satisfies Record<string, { does: string; where: string; home: RegionId | null }>;
export type Maker = keyof typeof MAKERS;
export const MAKER_IDS = Object.keys(MAKERS) as Maker[];
interface Upgrade { name: string; branch: Branch; by: Maker; max: number; price: readonly number[]; /** What each level does. */ effect: string; /** Keepsakes needed before anyone will do it. */ need: number; /** What it has to be built on. */ after?: string }
const up = (branch: Branch, by: Upgrade['by'], name: string, effect: string, price: readonly number[], need = 0, after?: string): Upgrade => ({ name, branch, by, max: price.length, price, effect, need, ...(after ? { after } : {}) });
/** The top of each branch has to be earned from people, not only paid for. */
export const UPGRADES = {
  edge: up('blade', 'marrow', 'Sharpen the blade', '+4% damage', [18, 34, 55, 80, 110]),
  weight: up('blade', 'marrow', 'Weight in the tip', '+8% charged damage', [28, 50, 78], 1, 'edge'),
  wrist: up('blade', 'marrow', 'Bind the grip', 'Charges 10% sooner', [34, 62], 3, 'edge'),
  lucky: up('blade', 'marrow', 'A horseshoe nail', '+3% critical chance', [44, 70, 105], 6, 'weight'),
  padding: up('coat', 'marrow', 'Pad the coat', '+10 health', [16, 30, 48, 72, 100]),
  quilt: up('coat', 'marrow', 'Quilt the lining', 'Hits hurt 5% less', [30, 54, 84], 1, 'padding'),
  moss: up('coat', 'moss', 'Lining of lantern moss', 'You start healing a second sooner', [18, 32]),
  ninth: up('coat', 'marrow', 'One life more', 'A last blow leaves 1 health. Ready again when you are healed', [160], 10, 'quilt'),
  well: up('magic', 'moss', 'A deeper well', '+10 mana', [24, 44, 68]),
  kindle: up('magic', 'moss', 'Dry tinder', '+6% spell damage', [28, 50, 78], 1, 'well'),
  hum: up('magic', 'moss', 'Learn the long hum', 'A purr heals 15% more', [26, 48, 74], 2),
  quickly: up('magic', 'moss', 'Say it quicker', 'Spells are ready 7% sooner', [40, 66, 98], 5, 'kindle'),
  pouch: up('dust', 'moss', 'Fill the dust pouch', 'Flicker is ready 12% sooner', [20, 38, 64]),
  wide: up('dust', 'moss', 'Finer dust', 'Her dust reaches 12% further', [30, 56], 2, 'pouch'),
  cat: up('dust', 'moss', 'A better cat', 'Her dust cat lasts 0.6 seconds longer', [36, 62], 4, 'pouch'),
  road: up('paws', 'hob', 'Road legs', '+3% running speed', [22, 40, 64]),
  tumble: up('paws', 'hob', 'Learn to tumble', 'You can roll again 10% sooner', [32, 58], 2, 'road'),
  pockets: up('paws', 'hob', 'Deeper pockets', '+10% petals', [26, 46, 72], 1),
  sip: up('paws', 'hob', 'Warm paws', '+10% mana from hits', [30, 54], 3, 'pockets'),
  slam: up('blade', 'marrow', 'A heavier heel', '+10% slam damage', [26, 46, 70], 2, 'edge'),
  reach: up('blade', 'marrow', 'A longer blade', '+4% reach', [40, 66], 5, 'wrist'),
  haggle: up('charms', 'hob', 'Talk the price down', 'Everything costs 4% less', [30, 50, 76], 2),
  // --- the meadow ---
  ribbon: up('blade', 'hazel', 'A red ribbon on the hilt', 'The third swing hits 8% harder', [18, 34, 54]),
  sash: up('coat', 'hazel', 'A bright sash', 'Safe for 0.1 seconds longer after a hit', [26, 48], 1),
  honey: up('pantry', 'burdock', 'Honey on the tongue', 'You heal 15% faster out of trouble', [16, 30, 48]),
  wax: up('paws', 'burdock', 'Beeswax on the boots', '+3% gallop speed', [20, 36, 58]),
  // --- Amberwood ---
  spring: up('paws', 'juniper', 'A spring in the heel', 'You roll 5% further', [24, 44], 1),
  minute: up('magic', 'juniper', 'One minute more', 'A perfect dodge slows time for longer', [30, 52, 80], 3),
  key: up('dust', 'juniper', 'A key for her wings', 'Dazzle lasts 0.2 seconds longer', [26, 46, 70], 1),
  pie: up('pantry', 'mabel', 'A pie for later', '+1 health from each enemy beaten', [22, 40, 62]),
  supper: up('pantry', 'mabel', 'Second supper', 'Healing Purr costs 3 mana less', [26, 46, 70], 2),
  bead: up('charms', 'teasel', 'An amber bead', 'Lucky hits hit 8% harder', [28, 50, 76], 1),
  snap: up('magic', 'teasel', 'Amber that snaps', 'Lightning jumps to one more enemy', [46, 84], 3),
  glow: up('magic', 'teasel', 'Amber that stays warm', 'Things burn for 1 second longer', [30, 54], 1),
  // --- the Hollows ---
  handle: up('blade', 'sorrel', 'A hickory handle', 'Hits stagger 10% more', [24, 44, 68]),
  grain: up('blade', 'sorrel', 'Straight grain', 'The staff is stronger up close', [26, 48], 1),
  whistle: up('charms', 'sorrel', 'A whistle', 'You see further for the map', [20, 42]),
  salve: up('coat', 'dapple', 'Night-seed salve', 'A hit no longer stops a purr', [120], 5),
  wrap: up('coat', 'dapple', 'Wrapped paws', 'The first hit of a fight hurts 15% less', [28, 50, 78], 1),
  soft: up('dust', 'dapple', 'Softer dust', 'Lift lasts 0.2 seconds longer', [28, 48, 72], 2),
  lens: up('magic', 'glim', 'A clear lens', 'Star Fall lands 7% wider', [34, 58, 88], 3),
  bottle: up('magic', 'glim', 'Cold in a bottle', 'Freezes last 0.4 seconds longer', [26, 48, 74], 1),
  twist: up('magic', 'glim', 'A twist in the glass', 'Gale Tail spins 0.3 seconds longer', [30, 56], 2),
  // --- the coast ---
  tea: up('pantry', 'marl', 'Strong tea', 'Resting fills 10 more mana', [22, 40, 62]),
  sugar: up('pantry', 'marl', 'Two sugars', 'Mana comes back 25% faster at rest', [20, 38, 60], 1),
  shell: up('coat', 'perrin', 'Shell buttons', 'Hits push you back 15% less', [22, 42]),
  shoe: up('paws', 'perrin', 'A left shoe, let out', 'You move 20% faster while charging', [26, 48], 1),
  salt: up('blade', 'perrin', 'Salt on the edge', 'Big enemies take 5% more', [36, 62, 92], 4),
  stripe: up('dust', 'daub', 'A stripe on her wing', 'Enemies in the air take 6% more', [26, 48, 74], 1),
  sneeze: up('dust', 'daub', 'A nose for the dust cat', 'The dust cat sneezes, and enemies stop', [130], 6),
  tip: up('charms', 'daub', 'A painted tail', 'Favours pay 8% more petals', [24, 46], 1),
  // --- the harbour ---
  crust: up('pantry', 'agnes', 'A crust in the pocket', 'Eaten when you are low. Once a fight', [34, 58, 88], 3),
  bun: up('pantry', 'agnes', 'A warm bun', '+2 health from a perfect dodge', [28, 50, 78], 1),
  net: up('magic', 'mina', 'A wider net', 'Gale Tail pulls from 7% further', [28, 50, 78], 1),
  knot: up('blade', 'mina', 'A better knot', 'Your combo waits 0.15 seconds longer', [26, 48]),
  match: up('magic', 'rudd', 'A long match', 'Flame Ring reaches 7% further', [28, 50, 78], 1),
  oil: up('blade', 'rudd', 'Lamp oil', 'Big swings set things alight', [140], 7),
  drum: up('blade', 'peg', 'A drum skin', 'Slams reach 7% further', [26, 48, 74], 1),
  string: up('paws', 'peg', 'A plucked string', 'Perfect dodges are easier', [32, 58, 90], 3),
  song: up('dust', 'peg', 'Teach her the tune', 'A perfect dodge readies Flicker sooner', [32, 56, 86], 4),
} as const satisfies Record<string, Upgrade>;
export type UpgradeId = keyof typeof UPGRADES;
export const UPGRADE_IDS = Object.keys(UPGRADES) as UpgradeId[];

/** Everything the story remembers. Saved whole, and checked field by field when loaded. */
export interface StoryState {
  /** 2 since the steps were renumbered, 3 since the harbour ends out at sea, 4 since the lantern is lit before the boat. */
  v: 4;
  region: RegionId;
  /** How far each region's chapter has got. */
  step: Record<RegionId, number>;
  camps: Record<RegionId, string[]>;
  /** Things picked up, trees heard, side jobs done. */
  taken: string[];
  /** `first` is what was chosen the first time. People remember. */
  lanterns: Partial<Record<RegionId, { now: Flame; first: Flame }>>;
  flags: Record<string, true>;
  petals: number;
  upgrades: Record<UpgradeId, number>;
  /** Moths killed. Nobody mentions it yet. */
  moths: number;
  /** Favours for people: how many parts are behind you. */
  quests: Record<string, number>;
  /** How far a job that was left in the middle had got. Gone once it is done. */ bits: Record<string, number[]>;
  /** Which life this is, less one. Everything is a little harder in each. */ life: number;
  /** Favours finished in lives before this one. Their keepsakes came too. */ kept: string[];
  /** Advancements earned. They are never taken back. */ feats: string[]; /** How often things have happened that nothing else writes down. */ tally: Record<string, number>;
  /** What each weapon has been taught to do differently, and what is in the three pockets that count. */ styles: Styles; worn: CharmId[];
  /** Best times, and the best wave in the ring. */ best: Record<string, number>;
  /** The favour being followed, and the place being walked to. */
  track: string | null; going: RegionId | null;
  /** Squares of each place that Wick has walked, for the map. Just -1 is all of it. */ trod: Record<RegionId, number[]>;
}
/** The map is inked in by squares this many metres across, this many to a side. */
export const CELL = 11, GRID = 15;
export const cellAt = (x: number, z: number) => { const k = (v: number) => Math.min(GRID - 1, Math.max(0, Math.round(v / CELL + (GRID - 1) / 2))); return k(z) * GRID + k(x); };
const each = <T>(f: () => T) => Object.fromEntries(REGION_IDS.map((r) => [r, f()])) as Record<RegionId, T>;
export const freshStory = (): StoryState => ({
  v: 4, region: 'meadow', step: each(() => 0), camps: each(() => []), taken: [], lanterns: {}, flags: {}, petals: 0,
  upgrades: Object.fromEntries(UPGRADE_IDS.map((u) => [u, 0])) as Record<UpgradeId, number>, moths: 0, quests: {}, bits: {}, life: 0, kept: [], feats: [], tally: {}, styles: plainStyles(), worn: [], best: {}, track: null, going: null, trod: each(() => []),
});

const obj = (v: unknown): Record<string, unknown> => (typeof v === 'object' && v !== null && !Array.isArray(v) ? v as Record<string, unknown> : {});
const count = (v: unknown, hi: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(0, Math.floor(v))) : 0);
const words = (v: unknown) => (Array.isArray(v) ? [...new Set(v.filter((q): q is string => typeof q === 'string' && q.length < 40))].slice(0, 600) : []);
/** Accepts anything and keeps what makes sense, like the rest of the save. */
export function parseStory(v: unknown): StoryState {
  const s = freshStory(), d = obj(v);
  if (REGION_IDS.includes(d.region as RegionId)) s.region = d.region as RegionId;
  for (const r of REGION_IDS) {
    s.step[r] = count(obj(d.step)[r], 99); s.camps[r] = words(obj(d.camps)[r]);
    const l = obj(obj(d.lanterns)[r]), ok = (q: unknown): q is Flame => q === 'blaze' || q === 'ember';
    if (ok(l.now)) s.lanterns[r] = { now: l.now, first: ok(l.first) ? l.first : l.now };
  }
  s.taken = words(d.taken);
  for (const [k, on] of Object.entries(obj(d.flags))) if (on === true && k.length < 40) s.flags[k] = true;
  s.petals = count(d.petals, 9999); s.moths = count(d.moths, 99999);
  for (const u of UPGRADE_IDS) s.upgrades[u] = count(obj(d.upgrades)[u], UPGRADES[u].max);
  for (const [k, n] of Object.entries(obj(d.quests))) if (k.length < 24 && typeof n === 'number' && Number.isFinite(n)) s.quests[k] = count(n, 99);
  for (const [k, a] of Object.entries(obj(d.bits))) if (k.length < 40 && Array.isArray(a) && a.length < 4 && a.every((n) => Number.isInteger(n) && Math.abs(n) < 65536)) s.bits[k] = [...a] as number[];
  s.life = count(d.life, 8); s.kept = words(d.kept); s.feats = words(d.feats);
  for (const [k, n] of Object.entries(obj(d.tally))) if (k.length < 24) { const v = count(n, 999999); if (v) s.tally[k] = v; }
  for (const w of WEAPON_IDS) { const a = obj(d.styles)[w]; if (Array.isArray(a)) s.styles[w] = [count(a[0], 3), count(a[1], 3)]; }
  s.worn = words(d.worn).filter((c): c is CharmId => Object.hasOwn(CHARMS, c)).slice(0, WORN);
  for (const [k, n] of Object.entries(obj(d.best))) if (k.length < 24 && typeof n === 'number' && Number.isFinite(n) && n > 0) s.best[k] = Math.min(n, 9999);
  if (typeof d.track === 'string' && d.track in s.quests) s.track = d.track;
  if (REGION_IDS.includes(d.going as RegionId)) s.going = d.going as RegionId;
  // A save from before the map was inked in keeps the whole of everywhere it has been.
  for (const r of REGION_IDS) { const t = obj(d.trod)[r]; s.trod[r] = Array.isArray(t) ? [...new Set(t.filter((q): q is number => Number.isInteger(q) && q >= -1 && q < GRID * GRID))].sort((a, b) => a - b) : d.trod === undefined && (s.step[r] > 0 || s.lanterns[r]) ? [-1] : []; }
  return s;
}

/** Wake in the lantern again. What the paws have learned stays learned, and so does what people gave you. */
export const another = (s: StoryState, done: readonly string[]): StoryState => ({ ...freshStory(), life: Math.min(8, s.life + 1), petals: s.petals, upgrades: { ...s.upgrades }, kept: [...new Set([...s.kept, ...done])], best: { ...s.best }, moths: s.moths, feats: [...s.feats], tally: { ...s.tally }, styles: structuredClone(s.styles), worn: [...s.worn] });
/** How much more there is to everything this time round. */
export const LIVES = ['', 'Second life', 'Third life', 'Fourth life', 'Fifth life', 'Sixth life', 'Seventh life', 'Eighth life', 'Ninth life'] as const;

export const flames = (s: StoryState, f: Flame) => REGION_IDS.filter((r) => s.lanterns[r]?.now === f).length;
/** Each lantern helps less than the last, so no choice ever makes fights pointless. */
const grow = (n: number) => 1 - 0.75 ** n;
export const powerOf = (s: StoryState) => 1 + 0.15 * grow(flames(s, 'blaze')) + 0.04 * s.upgrades.edge;
export const hasteOf = (s: StoryState) => (1 - 0.34 * grow(flames(s, 'ember')) + 0.16 * grow(flames(s, 'blaze'))) * 0.88 ** s.upgrades.pouch;
/** Marrow charges less when the roads are bright. The moth charges less when they are not. */
export const priceOf = (s: StoryState, u: UpgradeId) => {
  const d: Upgrade = UPGRADES[u], base = d.price[Math.min(s.upgrades[u], d.max - 1)]!, kind: Flame = d.by === 'moss' ? 'ember' : 'blaze';
  return Math.round(base * (1 - 0.07 * Math.min(5, flames(s, kind))) * (1 - 0.04 * s.upgrades.haggle));
};
/** What everything bought so far comes to. */
/** Has the old thing in this place ever been beaten, in this life or another? What it gave is kept. */
export const won = (s: StoryState, r: RegionId) => (s.tally[`big:${r}`] ?? 0) > 0;
export const perksOf = (s: StoryState): Perks => {
  const u = s.upgrades;
  return {
    heavy: 1 + 0.08 * u.weight, charge: 0.9 ** u.wrist, crit: 0.03 * u.lucky, guard: 0.95 ** u.quilt, roll: 0.9 ** u.tumble, run: 1 + 0.03 * u.road, ninth: u.ninth > 0,
    spell: 1 + 0.06 * u.kindle, cool: 0.93 ** u.quickly, mana: 10 * u.well, sip: 1 + 0.1 * u.sip, purr: 1 + 0.15 * u.hum, dust: 1 + 0.12 * u.wide, cat: 1 + 0.23 * u.cat,
    slam: 1 + 0.1 * u.slam, drum: 1 + 0.07 * u.drum, reach: 1 + 0.04 * u.reach, third: 1 + 0.08 * u.ribbon, stagger: 1 + 0.1 * u.handle, close: 0.15 * u.grain, big: 1 + 0.05 * u.salt, combo: 0.15 * u.knot, alight: u.oil > 0, bright: 1 + 0.08 * u.bead,
    mercy: 0.1 * u.sash, steady: 1 - 0.15 * u.shell, first: 1 - 0.15 * u.wrap, calm: u.salve > 0, mend: 1 + 0.15 * u.honey, crumbs: u.pie, crust: u.crust ? 8 + 8 * u.crust : 0, nimble: 2 * u.bun, brew: 10 * u.tea, steep: 1 + 0.25 * u.sugar, purrcost: 3 * u.supper,
    gallop: 1 + 0.03 * u.wax, tuck: 1 + 0.05 * u.spring, stride: 1 + 0.2 * u.shoe, window: 0.02 * u.string, slow: 0.2 * u.minute,
    flame: 1 + 0.07 * u.match, burn: u.glow, freeze: 0.4 * u.bottle, chains: u.snap, gale: 0.3 * u.twist, pull: 1 + 0.07 * u.net, star: 1 + 0.07 * u.lens,
    dazzle: 0.2 * u.key, lift: 0.2 * u.soft, aloft: 0.06 * u.stripe, sneeze: u.sneeze > 0, song: 1.2 * u.song,
    marbles: won(s, 'meadow'), clapper: won(s, 'amberwood') ? 6 : 0, loose: won(s, 'hollows'), plug: won(s, 'lowtide'), lid: won(s, 'harbour'),
  };
};
/** Why an upgrade cannot be had yet, or nothing. */
export const barredBy = (s: StoryState, u: UpgradeId, keepsakes: number): string => {
  const d: Upgrade = UPGRADES[u];
  if (s.upgrades[u] >= d.max) return 'Finished';
  if (d.after && !s.upgrades[d.after as UpgradeId]) return `Needs ${UPGRADES[d.after as UpgradeId].name.toLowerCase()} first`;
  if (keepsakes < d.need) return `Needs ${d.need} ${d.need === 1 ? 'keepsake' : 'keepsakes'}`;
  return s.petals < priceOf(s, u) ? 'Not enough petals' : '';
};
