import { CAMPS } from './world';

export const TEXT = {
  noMana: 'Not enough mana',
  cooling: 'Not ready yet',
  title: 'Whiskerbound',
  tagline: 'Nine lanterns. One cat. Zero patience.',
  intro: 'The First Lantern is out. Something fluffy is guarding the spark.',
  campCleared: ['Lint removed.', 'Swept under the rug.', 'Loose ends tied up.', 'Silence, at last.', 'Kettle: off.', 'Cast off. Knitting humour.'],
  camps: (n: number) => `Clear the camps around the lantern: ${n} of ${CAMPS.length}`,
  kindle: 'Return to the First Lantern and relight it',
  kindlePrompt: 'Relight the lantern',
  ambush: 'The Hollow Night objects. Defend the lantern!',
  lit: 'The First Lantern burns. Camps return over time, so practise freely.',
  litBanner: 'First Lantern relit',
  litSub: 'One down. You have, conveniently, nine lives and eight to go.',
  deaths: ['That was a practice life.', 'You landed on everything but your feet.', 'Curiosity sends its regards.'],
} as const;
