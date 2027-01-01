import type { Perks } from '../combat/perks';
import { REGION_IDS, type RegionId } from '../data/world';

export type Flame = 'blaze' | 'ember';
export type Branch = 'blade' | 'coat' | 'magic' | 'dust' | 'paws';
export const BRANCHES: Record<Branch, { name: string; by: string }> = {
  blade: { name: 'Blade', by: 'Marrow\'s work' }, coat: { name: 'Coat', by: 'Marrow\'s work' }, magic: { name: 'Magic', by: 'Moss\'s work' }, dust: { name: 'Flicker', by: 'Moss\'s work' }, paws: { name: 'Paws', by: 'Hob\'s work' },
};
interface Upgrade { name: string; branch: Branch; by: 'marrow' | 'moss' | 'hob'; max: number; price: readonly number[]; /** What each level does. */ effect: string; /** Keepsakes needed before anyone will do it. */ need: number; /** What it has to be built on. */ after?: string }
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
  /** Which life this is, less one. Everything is a little harder in each. */ life: number;
  /** Favours finished in lives before this one. Their keepsakes came too. */ kept: string[];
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
  upgrades: Object.fromEntries(UPGRADE_IDS.map((u) => [u, 0])) as Record<UpgradeId, number>, moths: 0, quests: {}, life: 0, kept: [], best: {}, track: null, going: null, trod: each(() => []),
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
  s.life = count(d.life, 8); s.kept = words(d.kept);
  for (const [k, n] of Object.entries(obj(d.best))) if (k.length < 24 && typeof n === 'number' && Number.isFinite(n) && n > 0) s.best[k] = Math.min(n, 9999);
  if (typeof d.track === 'string' && d.track in s.quests) s.track = d.track;
  if (REGION_IDS.includes(d.going as RegionId)) s.going = d.going as RegionId;
  // A save from before the map was inked in keeps the whole of everywhere it has been.
  for (const r of REGION_IDS) { const t = obj(d.trod)[r]; s.trod[r] = Array.isArray(t) ? [...new Set(t.filter((q): q is number => Number.isInteger(q) && q >= -1 && q < GRID * GRID))].sort((a, b) => a - b) : d.trod === undefined && (s.step[r] > 0 || s.lanterns[r]) ? [-1] : []; }
  return s;
}

/** Wake in the lantern again. What the paws have learned stays learned, and so does what people gave you. */
export const another = (s: StoryState, done: readonly string[]): StoryState => ({ ...freshStory(), life: Math.min(8, s.life + 1), petals: s.petals, upgrades: { ...s.upgrades }, kept: [...new Set([...s.kept, ...done])], best: { ...s.best }, moths: s.moths });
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
  return Math.round(base * (1 - 0.07 * Math.min(5, flames(s, kind))));
};
/** What everything bought so far comes to. */
export const perksOf = (s: StoryState): Perks => {
  const u = s.upgrades;
  return {
    heavy: 1 + 0.08 * u.weight, charge: 0.9 ** u.wrist, crit: 0.03 * u.lucky, guard: 0.95 ** u.quilt, roll: 0.9 ** u.tumble, run: 1 + 0.03 * u.road, ninth: u.ninth > 0,
    spell: 1 + 0.06 * u.kindle, cool: 0.93 ** u.quickly, mana: 10 * u.well, sip: 1 + 0.1 * u.sip, purr: 1 + 0.15 * u.hum, dust: 1 + 0.12 * u.wide, cat: 1 + 0.23 * u.cat,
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
