import type { RegionId } from './world';

/** Three at a time. Each changes what you do, not how hard you do it, and some of them take something away as well. */
export interface Charm { name: string; does: string; /** Said until it is found. */ hint: string; /** What gives it: a favour's keepsake, something done well, or a place on the ground. */ from: { favour: string } | { feat: string } | { lessons: number } | { at: RegionId; x: number; z: number; label: string; line: string } }
export const WORN = 3;
const found = (at: RegionId, x: number, z: number, label: string, line: string) => ({ at, x, z, label, line });
export const CHARMS = {
  match: { name: 'A Wet Match', does: 'Dodge at the last moment, and everybody near you catches fire.', hint: 'Lying about in the meadow', from: found('meadow', -62, 34, 'Look in the grass', 'A match. It has been rained on, and doesn\'t care.') },
  straw: { name: 'A Long Straw', does: 'While you are unhurt, every swing throws a cut of its own.', hint: 'Lying about in the meadow', from: found('meadow', 62, -38, 'Look in the grass', 'A very long straw. Somebody won something, once.') },
  saucer: { name: 'The Chipped Saucer', does: 'A sharp parry freezes whoever swung.', hint: 'A keepsake, from the meadow', from: { favour: 'saucer' } },
  whistle: { name: 'Nib\'s Whistle', does: 'A sharp parry makes Flicker ready at once.', hint: 'A keepsake, from the meadow', from: { favour: 'nib' } },
  honey: { name: 'A Thimble of Honey', does: 'Critical hits give you 5 health. You stop healing by yourself.', hint: 'A keepsake, from the meadow', from: { favour: 'bees' } },
  thread: { name: 'Red Thread', does: 'Beat somebody, and your next charge takes no time at all.', hint: 'Lying about, one road on', from: found('amberwood', -56, 34, 'Look in the leaves', 'Red thread, wound round nothing at all.') },
  nettle: { name: 'A Pressed Nettle', does: 'Hit you, and everybody near you is stung and thrown back.', hint: 'Lying about, one road on', from: found('amberwood', 60, -30, 'Look in the leaves', 'A nettle, pressed flat. It still means it.') },
  horseshoe: { name: 'The Smallest Horseshoe', does: 'Slams break shields and shatter ice. It takes you longer to get up.', hint: 'A keepsake, one road on', from: { favour: 'shoes' } },
  shell: { name: 'A Loud Shell', does: 'Every spell happens twice. You wait twice as long for the next.', hint: 'Lying about, two roads on', from: found('hollows', -60, 30, 'Look in the moss', 'A shell, a long way from any sea. It repeats things.') },
  bottle: { name: 'A Hot Water Bottle', does: 'While you purr, everybody near you nods off.', hint: 'Lying about, two roads on', from: found('hollows', 58, 30, 'Look in the moss', 'A hot water bottle. It is still warm.') },
  glass: { name: 'A Warm Marble', does: 'Mana fills by itself in a fight. Hits no longer give you any.', hint: 'A keepsake, two roads on', from: { favour: 'furnace' } },
  anchor: { name: 'A Small Anchor', does: 'Nothing knocks you off your feet. You only roll half as far.', hint: 'Lying about, three roads on', from: found('lowtide', -58, -24, 'Look in the sand', 'An anchor, for a very small boat.') },
  tail: { name: 'The Tail of a Kite', does: 'Roll through somebody, and they fall over.', hint: 'Lying about, three roads on', from: found('lowtide', 62, 22, 'Look in the sand', 'The tail of a kite. The kite went on without it.') },
  candle: { name: 'A Candle End', does: 'Out of mana? Spells cost 12 health instead.', hint: 'A keepsake, three roads on', from: { favour: 'flame' } },
  kite: { name: 'A Kite Bow', does: 'Hold Dodge in the air to float down slowly.', hint: 'A keepsake, three roads on', from: { favour: 'kite' } },
  shoe: { name: 'The Left Shoe', does: 'You can roll once in the air.', hint: 'A keepsake, three roads on', from: { favour: 'sea' } },
  watch: { name: 'A Stopped Watch', does: 'Go on holding a full charge for one more second, and it does double.', hint: 'Lying about, four roads on', from: found('harbour', -58, 30, 'Look behind the stones', 'A watch. Stopped, and quite calm about it.') },
  dust: { name: 'A Pinch of Dust', does: 'Flicker can do each thing twice before she has to rest.', hint: 'Lying about, four roads on', from: found('harbour', 58, 34, 'Look behind the stones', 'A pinch of silver dust, folded into paper.') },
  bear: { name: 'A Drawing of a Bear', does: 'Stand still for a second in a fight, and the next hit does nothing to you.', hint: 'A keepsake, four roads on', from: { favour: 'guests' } },
  spring: { name: 'A Bed Spring', does: 'Land a slam on somebody and you bounce. Slam again.', hint: 'Slam often enough', from: { feat: 'flop' } },
  globe: { name: 'A Snow Globe', does: 'Your third swing is cold. Twice, and they freeze.', hint: 'Break somebody who is frozen', from: { feat: 'ice' } },
  boat: { name: 'A Paper Boat', does: 'Once a fight, when you are nearly done for, everybody else slows right down.', hint: 'Dodge at the last moment, fifty times', from: { feat: 'dodge50' } },
  bead: { name: 'A Glass Eye', does: 'You hit twice as hard. So does everybody else.', hint: 'Beat one of the five old things', from: { feat: 'big1' } },
  laces: { name: 'Odd Laces', does: 'Change weapon in a fight, and the first hit is always critical.', hint: 'Learn something new with two weapons', from: { lessons: 2 } },
} as const satisfies Record<string, Charm>;
export type CharmId = keyof typeof CHARMS;
export const CHARM_IDS = Object.keys(CHARMS) as CharmId[];
