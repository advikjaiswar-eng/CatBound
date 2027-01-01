import type { StoryState } from '../story/state';
import type { RegionId } from './world';
import type { Emote } from '../story/acting';

/** Everyone who is not in the main story. They live here too. */
export const FOLK_NAMES = {
  hob: 'Hob', barley: 'Barley', hazel: 'Hazel', nib: 'Nib', tuck: 'Tuck',
  juniper: 'Juniper', mabel: 'Mabel', osk: 'Osk', lark: 'Lark',
  thistle: 'Thistle', sorrel: 'Sorrel', fen: 'Fen', dapple: 'Dapple',
  fennel: 'Mrs Fennel', cockle: 'Cockle', perrin: 'Perrin', marl: 'Marl',
  agnes: 'Agnes', rudd: 'Rudd', mina: 'Mina', ivo: 'Ivo', tilly: 'Tilly', speck: 'Speck',
  burdock: 'Burdock', teasel: 'Teasel', glim: 'Glim', daub: 'Daub', peg: 'Peg',
} as const;
export type FolkId = keyof typeof FOLK_NAMES;
export const FOLK_IDS = Object.keys(FOLK_NAMES) as FolkId[];
/** One line about each, for the book. */
export const ABOUT: Record<FolkId, string> = {
  hob: 'Drives the cart. Has opinions about hills.', barley: 'Keeps sheep, or the other way round.', hazel: 'Dyes ribbon, and ties it to things.', nib: 'Fastest in the meadow, if you ask Nib.', tuck: 'Slower than Nib, and wiser about it.',
  juniper: 'Mends anything that used to tick.', mabel: 'Four at home. Cooks for a few more.', osk: 'Picks plums. Talks to the trees while he does it.', lark: 'Knows every rhyme there is to skip to.',
  thistle: 'Writes down what the trees say.', sorrel: 'A woodcutter who has stopped.', fen: 'Went out for onions. Has been cooking ever since.', dapple: 'A moth who mends burns.',
  fennel: 'Has been out for a walk.', cockle: 'Owns one kite, most days.', perrin: 'Finds what the sea gives back.', marl: 'Sells tea in the one dry place.',
  agnes: 'Up before the gulls.', rudd: 'Lights the quay, one lamp at a time.', mina: 'Mends nets. Writes letters.', ivo: 'Guards a warehouse, rather badly.', tilly: 'Counts boats.', speck: 'Very small. Not supposed to be seen.',
  burdock: 'Keeps bees. Speaks to them first.', teasel: 'Polishes what the trees cry.', glim: 'Blows glass. Holds their breath after.', daub: 'Paints the sea, and whoever is in front of it.', peg: 'Mends fiddles. Plays them to be sure.',
};

export interface FolkSpot { id: FolkId; x: number; z: number; yaw: number; /** What their hands are doing. */ work?: Emote; /** Somewhere they go and come back from. */ beat?: readonly (readonly [number, number])[]; when?: (s: StoryState) => boolean }
const lit = (r: RegionId) => (s: StoryState) => !!s.lanterns[r];
const did = (q: string, n = 1) => (s: StoryState) => (s.quests[q] ?? 0) >= n;
/** Where the cart waits. */
export const STOPS: Record<RegionId, { x: number; z: number; yaw: number }> = {
  meadow: { x: 36, z: 25, yaw: 0.95 }, amberwood: { x: 5, z: -43, yaw: 0.2 }, hollows: { x: -5.5, z: -43, yaw: 0.2 }, lowtide: { x: -6, z: -41, yaw: 0.3 }, harbour: { x: -6, z: -43, yaw: 0.3 },
};
/** Positions are wishes. Each is moved to the nearest open ground when the place is built. */
export const FOLK: Record<RegionId, readonly FolkSpot[]> = {
  meadow: [
    { id: 'barley', x: -14, z: 14, yaw: 2.4, when: lit('meadow'), work: 'look' }, { id: 'hazel', x: 12, z: -8, yaw: -1.9, when: lit('meadow'), work: 'wring' },
    { id: 'nib', x: 9, z: 9, yaw: -2.4, when: lit('meadow'), beat: [[16, 4], [8, -2], [2, 12]] }, { id: 'burdock', x: -22, z: -12, yaw: 1.2, when: lit('meadow'), work: 'down' }, { id: 'tuck', x: 13, z: 12, yaw: -2.2, when: lit('meadow'), work: 'sit' },
  ],
  amberwood: [
    { id: 'juniper', x: -6, z: -40.5, yaw: 0.9, work: 'reach' }, { id: 'mabel', x: -14.5, z: -15, yaw: 2.6, work: 'jars' }, { id: 'osk', x: 27, z: 8, yaw: -2, work: 'up', beat: [[22, 2], [24, 16]] }, { id: 'lark', x: -6, z: -20, yaw: 2.2, work: 'hop' }, { id: 'teasel', x: 20, z: -26, yaw: -1.4, work: 'buff' },
  ],
  hollows: [
    { id: 'thistle', x: -22, z: -30, yaw: -1.2, work: 'write' }, { id: 'sorrel', x: 28, z: -20, yaw: -0.8, work: 'sit' }, { id: 'fen', x: -7, z: -16, yaw: 1.6, work: 'jars', when: lit('hollows') }, { id: 'dapple', x: 20, z: 12, yaw: -2.2, when: lit('hollows') }, { id: 'glim', x: -28, z: 10, yaw: 1.3, work: 'up' },
  ],
  lowtide: [
    { id: 'fennel', x: -12, z: -28, yaw: 0.6, work: 'look', when: (s) => !did('home')(s) }, { id: 'fennel', x: -45, z: -8, yaw: 0.2, work: 'sit', when: did('home') },
    { id: 'cockle', x: 20, z: -2, yaw: 1, work: 'up', beat: [[28, 2], [24, -8]] }, { id: 'perrin', x: -8, z: 9, yaw: 0.2, work: 'down', beat: [[-16, 10], [-2, 12]] }, { id: 'marl', x: 14, z: -27, yaw: -0.4, work: 'jars' }, { id: 'daub', x: -26, z: -16, yaw: 0.4, work: 'daub' },
  ],
  harbour: [
    { id: 'agnes', x: 9, z: -14.5, yaw: -0.6, work: 'jars' }, { id: 'rudd', x: -7, z: 12, yaw: 1.2, work: 'up', beat: [[-2, 14], [4, 12]] }, { id: 'mina', x: -15.5, z: 14.4, yaw: 1.4, work: 'wring' }, { id: 'ivo', x: 20, z: 1.5, yaw: -1.4, work: 'look' }, { id: 'tilly', x: 1, z: 19, yaw: 0.1, work: 'seaward' }, { id: 'peg', x: 22, z: -14, yaw: -0.9, work: 'fiddle' },
    { id: 'speck', x: 22.5, z: 15.5, yaw: -2.2, when: did('guests') },
  ],
};

/** Said as you go by, or when there is nothing else to say. `dark` is before the lantern, `after` once the warm snow has turned grey. */
export const TALK: Record<FolkId, { dark?: readonly string[]; blaze: readonly string[]; ember: readonly string[]; after: string }> = {
  hob: { dark: ['Dark roads. Dumpling doesn\'t mind. Dumpling doesn\'t look.', 'Get on, if you\'re getting on.'], blaze: ['I can see every hole in the road now. So many.', 'She trots when it\'s bright. I\'ve told her to stop.'], ember: ['Nice light to drive by. Nobody squints.', 'We had moths ride on the back last night. Very polite.'], after: 'It gets in her wool. She won\'t shake it off.' },
  barley: { blaze: ['They won\'t settle. They think it\'s noon.', 'I count them at night. It\'s always night somewhere.'], ember: ['They sleep well in this. So do I.', 'A sheep is a cloud that\'s made up its mind.'], after: 'They all lay down facing the same way.' },
  hazel: { blaze: ['You can see the real colour now. I\'d been dyeing them green.', 'A bell wants a ribbon. I couldn\'t tell you why.'], ember: ['Soft light. Everything looks dearer in it.', 'My mother tied them. Hers did too.'], after: 'I can\'t get the grey out of the pink.' },
  nib: { blaze: ['I ran round the WHOLE lantern. Twice!', 'Bet you can\'t catch me.'], ember: ['I can run in the dark. I just run into things.', 'Tuck says I cheat. I\'m just early.'], after: 'I don\'t feel like running.' },
  tuck: { blaze: ['Nib runs. I keep the score.', 'There were more of us playing. I think.'], ember: ['I like it like this. You can see the small stars.', 'I always save a turn for the last one.'], after: 'I saved a turn. Nobody took it.' },
  juniper: { dark: ['Everything stopped the same night. Every clock.', 'Hold this. No, not you. It\'s holding itself.'], blaze: ['All the clocks go again. None of them agree.', 'Tick means well. Tock means it.'], ember: ['They run a little slow in this light. Kinder, I think.', 'I like a clock you have to listen for.'], after: 'They\'ve stopped. I haven\'t told anyone.' },
  mabel: { dark: ['Mind the step. Mind the other step.', 'Supper\'s at six. I don\'t know who told you.'], blaze: ['They won\'t go to bed. It\'s light, they say!', 'I keep making too much. It never used to be too much.'], ember: ['We ate outside. Somebody small was watching. I left a crust.', 'You\'re thin. Sit down.'], after: 'Nobody\'s hungry. I still cooked.' },
  osk: { dark: ['Ground\'s covered in them. Nobody came to pick.', 'You have to ask the tree. It\'s only manners.'], blaze: ['They\'re ripening in the night now. It isn\'t right.', 'One basket each. That\'s the rule. Was the rule.'], ember: ['Good dark for plums. They blush.', 'I pick the high ones last.'], after: 'They came down all at once. Listen to them.' },
  lark: { dark: ['You have to skip on the DARK stones. They\'re all dark.', 'I know nine rhymes. One of them\'s secret.'], blaze: ['My shadow\'s got really sharp. Look!', 'I\'m not out of breath. I\'m waiting.'], ember: ['A moth held the other end of the rope! Don\'t tell.', 'The secret one goes knock, knock... knock.'], after: 'I forgot how it ends.' },
  thistle: { dark: ['Hush. That one\'s in the middle of something.', 'I write it all down. Most of it is weather.'], blaze: ['They\'ve gone quiet. I\'ve nine pages of creaking.', 'I\'ll read you some. It says: creak.'], ember: ['They\'re talking in their sleep again. Good.', 'I never get the ends of stories. Only middles.'], after: 'They\'ve all started on the same word.' },
  sorrel: { dark: ['I\'m not lost. I\'m sitting.', 'I\'ve a very good axe. It\'s over there.'], blaze: ['You could see to work, in this. I\'m not going to.', 'That one\'s four hundred years old. I said sorry to it.'], ember: ['Evening. Pull up a root.', 'I\'m learning to carve instead. That\'s a duck.'], after: 'They\'re dropping leaves. It isn\'t the month for it.' },
  fen: { blaze: ['Sit, sit. There\'s always one more bowl.', 'I came out for onions. That was in spring.'], ember: ['It\'s better soup in a low light. You can\'t see it.', 'The moths bring me mushrooms. I don\'t ask.'], after: 'It tastes of nothing. I put everything in.' },
  dapple: { blaze: ['Please. Stand between me and that, a moment.', 'It is a handsome light. It hurts a great deal.'], ember: ['I can keep my eyes open here. Thank you.', 'Burns first. Then bruises. Then tea.'], after: 'I have run out of bandage. I am using my sleeves.' },
  fennel: { dark: ['Is it this way? It was always this way.', 'I only went out for some air, dear.'], blaze: ['Isn\'t it bright! I can see right along the shore.', 'I left the door on the latch.'], ember: ['There\'s a light in the window. No. That\'s the sea.', 'He\'ll have the kettle on.'], after: 'It\'s snowing, dear. You should go in.' },
  cockle: { dark: ['There\'s no wind when you want it!', 'It\'s not stuck. It\'s parked.'], blaze: ['I got it SO high. It went see-through.', 'If I let out all the string it\'d touch the top.'], ember: ['I tied a lamp on it. It looked like a moth.', 'A moth looked at it for AGES.'], after: 'It won\'t go up. It just won\'t.' },
  perrin: { dark: ['Tide takes, tide brings. It doesn\'t say sorry.', 'Found another shoe. Always the left.'], blaze: ['Good light for looking. Some things I wish I\'d not seen.', 'I put it all back in the end.'], ember: ['The wet sand shines. You can read by it.', 'Left shoe. I\'ve forty of them.'], after: 'Nothing\'s come in for days. Not even weed.' },
  marl: { dark: ['Tea. Hot. Don\'t ask what kind.', 'I face the other way. I\'ve seen the sea.'], blaze: ['You can see who\'s coming. It\'s nobody, mostly.', 'Two cups. I always pour two. Silly.'], ember: ['We had a moth in. It asked for sugar. Just sugar.', 'It\'s the sort of light you can sit in.'], after: 'It goes cold before I\'ve poured it.' },
  agnes: { dark: ['They\'re voting. I\'m baking. One of us will be useful.', 'Don\'t touch that. ...Go on, then.'], blaze: ['It\'s been morning for three days. I\'m so tired.', 'I did six again. I only ever sell five.'], ember: ['The dough likes it dim. So do I.', 'There were crumbs on the sill. Neat ones.'], after: 'It won\'t rise. None of it.' },
  rudd: { dark: ['Forty lamps, and a vote about one.', 'You start at the far end. Then you\'re walking home.'], blaze: ['Nobody needs me. You can\'t see a lamp in this.', 'I lit them anyway. Habit.'], ember: ['That\'s a proper working dusk.', 'I do that one last. I always have.'], after: 'They\'re all lit. It doesn\'t look it.' },
  mina: { dark: ['Mind the net. It\'s all one knot, really.', 'I\'ve good handwriting. Nobody writes back.'], blaze: ['I can see every hole. I\'d been happier.', 'Who do you write to? I don\'t know either.'], ember: ['I can do this by feel. I look at the water.', 'I\'m writing a letter. It\'s nearly got a beginning.'], after: 'I\'ve put my pen down somewhere.' },
  ivo: { dark: ['Nothing in here. Nobody. Move along. Please.', 'That noise was me. I rustle.'], blaze: ['I\'m guarding a wall. It\'s a good wall.', 'It\'s very bright for secrets.'], ember: ['There\'s nobody in there and they\'re all asleep.', 'I don\'t like shouting. I\'m told it\'s the job.'], after: 'They won\'t come out. I\'ve left the door open.' },
  tilly: { dark: ['Six boats. Yesterday it was six. I\'m nearly bored.', 'When I\'m big I\'m going to count something else.'], blaze: ['I can count the FAR ones now. There\'s none.', 'That\'s not a boat, it\'s a duck. I\'ve been fooled before.'], ember: ['Seven! No. One\'s the moon.', 'One went out with no lamp on. I didn\'t say.'], after: 'I don\'t want to count any more.' },
  burdock: { blaze: ['They think it\'s noon. They haven\'t slept since.', 'Stand still. You smell of petals. They\'ve noticed.'], ember: ['They hum lower in this light. So do I.', 'You have to tell them the news. It\'s only manners.'], after: 'They\'ve gone in. All of them. They won\'t say why.' },
  teasel: { dark: ['Trees do cry. It goes hard, and I make buttons.', 'Hold one up. Even the dark looks warm.'], blaze: ['You can see every gnat now. They look surprised.', 'It\'s too bright to tell good amber from glass.'], ember: ['This is the light amber\'s made of.', 'I\'ve one with a feather in it. It isn\'t for sale.'], after: 'They\'re crying grey. I don\'t know what to make of that.' },
  glim: { dark: ['Breathe out. Slowly. Now don\'t drop it.', 'I\'m a glassblower. I\'m mostly puff.'], blaze: ['You don\'t need a lamp now. I make lamps.', 'It goes straight through. It doesn\'t stop to look.'], ember: ['Glass likes a low flame. Ask anybody made of glass.', 'The moths hold the lamp for me. I didn\'t ask.'], after: 'It cracks when it cools. Every piece. Every time.' },
  daub: { dark: ['I\'m painting it from memory. My memory\'s rather dark.', 'That\'s the sea. That\'s also the sea.'], blaze: ['So much blue! I\'m out of blue.', 'I\'ve painted four of them. There\'s a gap. I keep leaving it.'], ember: ['Nobody tells you how many browns there are.', 'A moth sat for me. For nine hours. Very still.'], after: 'I\'ve only got the one colour left.' },
  peg: { dark: ['I play the slow ones in the dark. Fewer wrong notes.', 'Third string\'s gone flat. It\'s the damp. Or me.'], blaze: ['Nobody dances at noon. It\'s been noon all week.', 'I\'ll play. You do the feet.'], ember: ['Now that\'s a light you can waltz in.', 'There\'s a tune everybody knows. Nobody knows from where.'], after: 'I tuned it. It won\'t stay in tune with anything.' },
  speck: { blaze: ['...', 'Are you the cat? I\'m not here.'], ember: ['I saw outside! It\'s ENORMOUS.', 'Ivo does voices. He does a good bear.'], after: 'Ivo says not to look up.' },
};
