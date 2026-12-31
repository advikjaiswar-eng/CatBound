import { REGION_IDS, type RegionId } from '../data/world';

export type Flame = 'blaze' | 'ember';
export const UPGRADES = {
  edge: { name: 'Sharpen the blade', by: 'marrow', max: 3, price: [18, 34, 55], effect: '+4% damage' },
  padding: { name: 'Pad the coat', by: 'marrow', max: 3, price: [16, 30, 48], effect: '+10 health' },
  pouch: { name: 'Fill the dust pouch', by: 'moss', max: 2, price: [20, 38], effect: 'Flicker is ready 12% sooner' },
  moss: { name: 'Lining of lantern moss', by: 'moss', max: 2, price: [18, 32], effect: 'You start healing a second sooner' },
} as const;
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
}
const each = <T>(f: () => T) => Object.fromEntries(REGION_IDS.map((r) => [r, f()])) as Record<RegionId, T>;
export const freshStory = (): StoryState => ({
  v: 4, region: 'meadow', step: each(() => 0), camps: each(() => []), taken: [], lanterns: {}, flags: {}, petals: 0,
  upgrades: { edge: 0, padding: 0, pouch: 0, moss: 0 }, moths: 0,
});

const obj = (v: unknown): Record<string, unknown> => (typeof v === 'object' && v !== null && !Array.isArray(v) ? v as Record<string, unknown> : {});
const count = (v: unknown, hi: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(0, Math.floor(v))) : 0);
const words = (v: unknown) => (Array.isArray(v) ? [...new Set(v.filter((q): q is string => typeof q === 'string' && q.length < 40))].slice(0, 200) : []);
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
  return s;
}

export const flames = (s: StoryState, f: Flame) => REGION_IDS.filter((r) => s.lanterns[r]?.now === f).length;
/** Each lantern helps less than the last, so no choice ever makes fights pointless. */
const grow = (n: number) => 1 - 0.75 ** n;
export const powerOf = (s: StoryState) => 1 + 0.15 * grow(flames(s, 'blaze')) + 0.04 * s.upgrades.edge;
export const hasteOf = (s: StoryState) => (1 - 0.34 * grow(flames(s, 'ember')) + 0.16 * grow(flames(s, 'blaze'))) * 0.88 ** s.upgrades.pouch;
/** Marrow charges less when the roads are bright. The moth charges less when they are not. */
export const priceOf = (s: StoryState, u: UpgradeId) => {
  const d = UPGRADES[u], base = d.price[Math.min(s.upgrades[u], d.max - 1)]!, kind: Flame = d.by === 'marrow' ? 'blaze' : 'ember';
  return Math.round(base * (1 - 0.07 * Math.min(5, flames(s, kind))));
};
