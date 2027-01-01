import { COMMAND_INFO, FLICKER } from '../story/flicker';
import { ATTACK, DODGE, HERO, MOVE } from '../data/tuning';
import { MAGIC, MANA } from '../data/spells';
import { hasteOf, perksOf, type StoryState, type UpgradeId } from '../story/state';

/** What an upgrade does, in numbers off the player's own cat. */
interface Read { /** What gets better, in two words. */ label: string; /** Why anybody would want it. */ why: string; of: (s: StoryState) => number; unit: string; /** Smaller is better. */ less?: true; dp?: number }
const p = perksOf;
export const READ: Record<UpgradeId, Read> = {
  edge: { label: 'Damage', why: 'Every swing hits harder.', of: (s) => HERO.attack * 10 * (1 + 0.04 * s.upgrades.edge), unit: '%' },
  weight: { label: 'Big swing', why: 'Hold attack, let go, and it hits harder.', of: (s) => p(s).heavy * 100, unit: '%' },
  wrist: { label: 'Charge time', why: 'The big swing is ready sooner.', of: (s) => ATTACK.chargeTime * p(s).charge, unit: ' s', less: true, dp: 2 },
  lucky: { label: 'Lucky hits', why: 'More hits land for nearly double.', of: (s) => (HERO.critChance + p(s).crit) * 100, unit: '%' },
  padding: { label: 'Health', why: 'You can take more hits.', of: (s) => HERO.maxHp + 10 * s.upgrades.padding, unit: '' },
  quilt: { label: 'Hurt taken', why: 'Every hit on you hurts less.', of: (s) => p(s).guard * 100, unit: '%', less: true },
  moss: { label: 'Healing starts', why: 'Stay out of trouble and you heal. This starts it sooner.', of: (s) => HERO.regenDelay - s.upgrades.moss, unit: ' s', less: true },
  ninth: { label: 'Saved once', why: 'The blow that should finish you leaves 1 health.', of: (s) => s.upgrades.ninth, unit: '' },
  well: { label: 'Mana', why: 'Room for more spells in a row.', of: (s) => MANA.max + p(s).mana, unit: '' },
  kindle: { label: 'Spell damage', why: 'Every spell hits harder.', of: (s) => p(s).spell * 100, unit: '%' },
  hum: { label: 'Healing Purr', why: 'The purr gives back more health.', of: (s) => MAGIC.purr.heal * p(s).purr, unit: ' hp' },
  quickly: { label: 'Spell wait', why: 'Less waiting before you can cast again.', of: (s) => p(s).cool * 100, unit: '%', less: true },
  pouch: { label: 'Flicker\'s wait', why: 'Flicker can throw dust again sooner.', of: (s) => COMMAND_INFO.dazzle.cooldown * hasteOf(s), unit: ' s', less: true, dp: 1 },
  wide: { label: 'Dust reach', why: 'Her dust catches enemies further out.', of: (s) => FLICKER.dazzleRadius * p(s).dust, unit: ' m', dp: 1 },
  cat: { label: 'Dust cat', why: 'Enemies chase the dust cat for longer.', of: (s) => FLICKER.decoyFor * p(s).cat, unit: ' s', dp: 1 },
  road: { label: 'Running', why: 'You run and gallop faster.', of: (s) => MOVE.runSpeed * p(s).run, unit: ' m/s', dp: 1 },
  tumble: { label: 'Roll wait', why: 'You can roll again sooner.', of: (s) => DODGE.cooldown * p(s).roll, unit: ' s', less: true, dp: 2 },
  pockets: { label: 'Petals found', why: 'You come home with more petals.', of: (s) => 100 + 10 * s.upgrades.pockets, unit: '%' },
  sip: { label: 'Mana from hits', why: 'Hitting things fills your mana faster.', of: (s) => p(s).sip * 100, unit: '%' },
};
export const level = (s: StoryState, u: UpgradeId, n: number): StoryState => ({ ...s, upgrades: { ...s.upgrades, [u]: n } });
export const value = (s: StoryState, u: UpgradeId, n: number) => READ[u].of(level(s, u, n));
export const shown = (u: UpgradeId, v: number) => (u === 'ninth' ? (v ? 'Yes' : 'No') : `${v.toFixed(READ[u].dp ?? 0)}${READ[u].unit}`);
