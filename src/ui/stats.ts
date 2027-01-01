import { COMMAND_INFO, FLICKER } from '../story/flicker';
import { ATTACK, DODGE, HERO, HIT, MOVE } from '../data/tuning';
import { MAGIC, MANA, SPELLS } from '../data/spells';
import { WEAPONS } from '../data/weapons';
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
  slam: { label: 'Slam damage', why: 'Jump, attack, and land on them harder.', of: (s) => p(s).slam * 100, unit: '%' },
  reach: { label: 'Reach', why: 'You hit things standing a little further off.', of: (s) => p(s).reach * 100, unit: '%' },
  haggle: { label: 'Prices', why: 'Every maker asks for fewer petals.', of: (s) => 100 - 4 * s.upgrades.haggle, unit: '%', less: true },
  ribbon: { label: 'Third swing', why: 'Attack three times. The third one counts.', of: (s) => p(s).third * 100, unit: '%' },
  sash: { label: 'Safe after a hit', why: 'Time to get out before the next one lands.', of: (s) => HERO.mercy + p(s).mercy, unit: ' s', dp: 2 },
  honey: { label: 'Healing', why: 'Once you start to heal, you heal faster.', of: (s) => HERO.regenPerSec * p(s).mend, unit: ' hp/s', dp: 1 },
  wax: { label: 'Galloping', why: 'Hold dodge to gallop. Now it is quicker.', of: (s) => MOVE.gallopSpeed * p(s).run * p(s).gallop, unit: ' m/s', dp: 1 },
  spring: { label: 'Roll length', why: 'One roll gets you further away.', of: (s) => DODGE.distance * p(s).tuck, unit: ' m', dp: 1 },
  minute: { label: 'Slow time', why: 'Dodge at the last moment and the world waits.', of: (s) => DODGE.slowTime + p(s).slow, unit: ' s', dp: 1 },
  key: { label: 'Dazzle', why: 'Dazzled enemies stand still for longer.', of: (s) => FLICKER.dazzleTime + p(s).dazzle, unit: ' s', dp: 1 },
  pie: { label: 'For each one beaten', why: 'Every enemy you beat gives a bite back.', of: (s) => p(s).crumbs, unit: ' hp' },
  supper: { label: 'Purr costs', why: 'Healing Purr leaves more mana for the rest.', of: (s) => SPELLS.purr.mana - p(s).purrcost, unit: ' mana', less: true },
  bead: { label: 'Lucky damage', why: 'When a hit is lucky, it is luckier.', of: (s) => HIT.critMult * p(s).bright * 100, unit: '%' },
  snap: { label: 'Lightning jumps', why: 'Thunder Pounce reaches more of them.', of: (s) => MAGIC.thunder.chains + p(s).chains, unit: '' },
  glow: { label: 'Burning', why: 'Anything on fire stays on fire.', of: (s) => MAGIC.burn.time + p(s).burn, unit: ' s' },
  handle: { label: 'Stagger', why: 'Big enemies lose their footing sooner.', of: (s) => p(s).stagger * 100, unit: '%' },
  grain: { label: 'Staff up close', why: 'Staff shots hit hardest at arm\'s length.', of: (s) => (WEAPONS.staff.closeScale + p(s).close) * 100, unit: '%' },
  whistle: { label: 'Map ink', why: 'More of the map fills in as you walk.', of: (s) => [100, 138, 176][s.upgrades.whistle] ?? 100, unit: '%' },
  salve: { label: 'Steady purr', why: 'You keep purring when something hits you.', of: (s) => s.upgrades.salve, unit: '' },
  wrap: { label: 'First hit', why: 'The one you did not see coming hurts less.', of: (s) => p(s).first * 100, unit: '%', less: true },
  soft: { label: 'Lift', why: 'Lifted enemies hang in the air for longer.', of: (s) => FLICKER.liftTime + p(s).lift, unit: ' s', dp: 1 },
  lens: { label: 'Star Fall', why: 'The star lands on more of them.', of: (s) => MAGIC.star.radius * p(s).star, unit: ' m', dp: 1 },
  bottle: { label: 'Frozen', why: 'Longer to walk round and hit them hard.', of: (s) => MAGIC.freeze.time + p(s).freeze, unit: ' s', dp: 1 },
  twist: { label: 'Gale Tail', why: 'The wind holds them together for longer.', of: (s) => MAGIC.gale.time + p(s).gale, unit: ' s', dp: 1 },
  tea: { label: 'Mana at rest', why: 'You start the next fight with more mana.', of: (s) => MANA.restCap + p(s).brew, unit: '' },
  sugar: { label: 'Mana each second', why: 'Mana comes back sooner when it is quiet.', of: (s) => MANA.restPerSec * p(s).steep, unit: '', dp: 1 },
  shell: { label: 'Knocked back', why: 'You stay closer to what hit you.', of: (s) => p(s).steady * 100, unit: '%', less: true },
  shoe: { label: 'Walk while charging', why: 'Get closer while the big swing builds.', of: (s) => ATTACK.chargeMoveScale * p(s).stride * 100, unit: '%' },
  salt: { label: 'Against big ones', why: 'The biggest enemies feel it most.', of: (s) => p(s).big * 100, unit: '%' },
  stripe: { label: 'Hits in the air', why: 'Lift them, then hit them.', of: (s) => (1.25 + p(s).aloft) * 100, unit: '%' },
  sneeze: { label: 'The cat sneezes', why: 'When the dust cat goes, enemies near it freeze up.', of: (s) => s.upgrades.sneeze, unit: '' },
  tip: { label: 'Favour pay', why: 'People pay a cat with a smart tail more.', of: (s) => 100 + 8 * s.upgrades.tip, unit: '%' },
  crust: { label: 'Crust', why: 'When you are nearly out, you eat. Once a fight.', of: (s) => p(s).crust, unit: ' hp' },
  bun: { label: 'Perfect dodge', why: 'Dodge at the last moment and get health back.', of: (s) => p(s).nimble, unit: ' hp' },
  net: { label: 'Gale reach', why: 'The wind catches enemies further out.', of: (s) => MAGIC.gale.radius * p(s).pull, unit: ' m', dp: 1 },
  knot: { label: 'Combo waits', why: 'Roll, run, and carry on where you stopped.', of: (s) => ATTACK.comboReset + p(s).combo, unit: ' s', dp: 2 },
  match: { label: 'Flame Ring', why: 'The fire reaches more of them.', of: (s) => MAGIC.flame.radius * p(s).flame, unit: ' m', dp: 1 },
  oil: { label: 'Swings burn', why: 'A charged swing sets them alight.', of: (s) => s.upgrades.oil, unit: '' },
  drum: { label: 'Slam reach', why: 'The ground shakes further out.', of: (s) => p(s).drum * 100, unit: '%' },
  string: { label: 'Time to dodge', why: 'A perfect dodge forgives you a little more.', of: (s) => DODGE.perfectWindow + p(s).window, unit: ' s', dp: 2 },
  song: { label: 'Off her wait', why: 'Dodge at the last moment. Flicker is ready sooner.', of: (s) => p(s).song, unit: ' s', dp: 1 },
};
/** Made once, and then you have it. */
export const ONCE: ReadonlySet<UpgradeId> = new Set<UpgradeId>(['ninth', 'salve', 'sneeze', 'oil']);
export const level = (s: StoryState, u: UpgradeId, n: number): StoryState => ({ ...s, upgrades: { ...s.upgrades, [u]: n } });
export const value = (s: StoryState, u: UpgradeId, n: number) => READ[u].of(level(s, u, n));
export const shown = (u: UpgradeId, v: number) => (ONCE.has(u) ? (v ? 'Yes' : 'No') : `${v.toFixed(READ[u].dp ?? 0)}${READ[u].unit}`);
