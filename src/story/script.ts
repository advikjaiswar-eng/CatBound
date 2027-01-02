import type { BossId, NpcId } from '../data/regions';
import { FOLK_NAMES } from '../data/folk';
import type { RegionId, Spawn } from '../data/world';
import type { Emote } from './acting';
import type { Task } from './missions';
import { STEP_OFF } from './crossing';
import { flames, type StoryState } from './state';

/** People made of dust: what a tree remembers, or what a page describes. */
export type Shade = 'g-cat' | 'g-cat2' | 'g-kit' | 'g-herald' | 'g-moth' | 'g-mothkit' | 'g-queen' | 'tam';
export type Who = NpcId | Shade | 'button' | 'orrin' | 'kitB' | 'kitC' | '*';
/** How the camera looks at a line. Left out, the director picks one. */
export type Shot = 'two' | 'wide' | 'over' | 'close' | 'hero' | 'moth' | 'thing' | 'low' | 'high' | 'back' | 'sky';
/** Everything about a moment except the words. */
export interface Cue {
  /** The speaker, Wick, and anyone else in the picture. */
  do?: Emote; hero?: Emote; also?: Partial<Record<Who, Emote>>;
  shot?: Shot; /** Who the camera is on, if not the speaker. */ on?: Who;
  /** Walk someone to a place: metres to Wick's right, and metres past whoever Wick is facing. */
  put?: Partial<Record<Who, readonly [number, number]>>; out?: readonly Who[];
  /** A camera of its own, in world metres: from x, up, z, to x, up, z, then drift per second and lens. */
  cam?: readonly [number, number, number, number, number, number, number?, number?, number?, number?];
  secs?: number; sfx?: 'lid' | 'steel' | 'cloth' | 'land' | 'thud' | 'twist' | 'rustle' | 'strap' | 'swing' | 'lint' | 'yowl' | 'ember';
}
export interface Option { label: string; note?: string; flag?: string; act?: string; do?: Emote; then?: Beat[] }
export type Beat = readonly [Who, string, Cue?] | { ask: Option[] } | { act: string } | { show: Cue };
export type Scene = (s: StoryState) => Beat[];

export const NAMES: Record<Who, string> = {
  ...FOLK_NAMES, kitB: 'A kitten', kitC: 'Another kitten',
  '*': '', tansy: 'Old Tansy', marrow: 'Marrow', quince: 'Mrs Quince', bristle: 'Captain Bristle', pip: 'Pip', dov: 'Harbourmaster Dov', ros: 'Ros', moss: 'Moss', sable: 'Sable', flicker: 'Flicker', button: 'Button', orrin: '',
  'g-cat': 'A cat, long ago', 'g-cat2': 'Another cat', 'g-kit': 'A kitten', 'g-herald': 'A herald', 'g-moth': 'An old moth', 'g-mothkit': 'Somebody small', 'g-queen': '', tam: 'Tam',
};

interface Base { id: string; goal: string; /** Flicker is keeping out of sight until this is over. */ apart?: boolean }
export type Step = Base & (
  | { do: 'film' }
  | { do: 'scene'; scene: Scene; /** Who Wick walks up to first. */ with?: NpcId }
  | { do: 'talk'; npcs: readonly NpcId[]; scenes: Partial<Record<NpcId, Scene>> }
  | { do: 'camps'; camps: readonly string[] }
  | { do: 'take'; spots: readonly string[]; scenes: Record<string, Scene> }
  | { do: 'listen'; scenes: Record<string, Scene> }
  | { do: 'chase'; scene: Scene }
  | { do: 'task'; task: Task; /** Not on stage while this is going on. */ away?: readonly NpcId[] }
  | { do: 'boss'; boss: BossId; x: number; z: number; before: Scene; after: Scene }
  | { do: 'hold'; x: number; z: number; r: number; secs: number; waves: readonly { at: number; foes: readonly Spawn[] }[] }
  | { do: 'cross'; x: number; z: number }
  | { do: 'climb' }
  | { do: 'kindle' } | { do: 'choose' } | { do: 'free' });

const say = (...b: Beat[]): Scene => () => b;
const f = (type: Spawn['type'], x: number, z: number): Spawn => ({ type, x, z });
export const has = (s: StoryState, k: string) => s.flags[k] === true;
/** Flicker is his friend, and she is here. Some of Act 1 she spends in somebody's roof, because of what villagers think of moths. */
export const beside = (s: StoryState) => has(s, 'joined') && !STEPS[s.region][Math.min(s.step[s.region], STEPS[s.region].length - 1)]!.apart;
const when = (on: boolean, ...b: Beat[]): Beat[] => (on ? b : []);

// ---------------------------------------------------------------- chapter 1

const MEADOW: Step[] = [
  { id: 'wake', goal: '', do: 'film' },
  { id: 'tansy', goal: 'Talk to the old cat staring at you', do: 'talk', npcs: ['tansy'], scenes: { tansy: say(
    ['tansy', 'Don\'t mind me. I only came to dust it.', { shot: 'two', do: 'startle', hero: 'tilt' }],
    ['tansy', 'Sixty years I\'ve dusted that lantern. Sixty. And not once has it had a cat in it.', { shot: 'close', do: 'stern' }],
    { show: { shot: 'hero', hero: 'lick', secs: 1.9 } },
    ['tansy', 'Well, say something.', { shot: 'over', do: 'lean' }],
    { ask: [
      { label: 'Point at the lantern', do: 'point', then: [['tansy', 'Out. Yes. All nine of them. Last winter, one after another.', { shot: 'close', do: 'sad' }], ['tansy', 'I sat at my window and I counted. You never saw such a lot of nothing.', { shot: 'over', do: 'look' }]] },
      { label: 'Point at the sword', do: 'point', then: [['tansy', 'That? It was leaning on the door. I took it for a gate.', { shot: 'close', do: 'shrug' }]] },
      { label: 'Fall over', do: 'sprawl', then: [{ show: { shot: 'two', hero: 'sprawl', also: { tansy: 'startle' }, secs: 1.7, sfx: 'land' } }, ['tansy', 'I see. One of those.', { shot: 'close', do: 'none', hero: 'sit' }]] }] },
    ['tansy', 'Now, I\'d light her again myself. But the dark\'s got into things. It blows about, and it takes whatever\'s nearest.', { shot: 'over', do: 'point' }],
    ['tansy', 'Wool. Kettles. My second-best teapot. It bit me!', { shot: 'close', do: 'angry' }],
    { act: 'yarn-off' },
    ['tansy', 'And there goes my knitting! Down the hill. Look at it. Not even sorry.', { cam: [8.4, 1.9, -4.2, -2, 0.7, -13.5, 0, 0, 0, 44], do: 'point', hero: 'look', secs: 4 }],
    ['tansy', 'My knees are eighty-one, dear. How old are yours?', { shot: 'hero', do: 'tilt', hero: 'down' }]) } },
  { id: 'yarn', goal: 'Roll the yarn back to Old Tansy', do: 'task', task: { do: 'herd', from: { x: -13, z: -23 }, to: { x: 3.4, z: -9 } } },
  { id: 'named', goal: '', do: 'scene', with: 'tansy', scene: say(
    ['tansy', 'Ha! Bested by a ball of wool, and up again. I\'ve seen kings do worse.', { shot: 'two', do: 'laugh', hero: 'proud' }],
    ['tansy', 'You\'ll want a name. You\'ve a wick of white on your chest, and you came out of a lantern.', { shot: 'over', do: 'think' }],
    ['tansy', 'Wick, then.', { shot: 'close', do: 'nod' }],
    { show: { shot: 'hero', hero: 'hop', secs: 1.4 } },
    ['tansy', 'Oh, it likes it.', { shot: 'close', do: 'laugh' }],
    ['tansy', 'She won\'t catch while the dark is camped round her. Three nests of it, close by. That sword isn\'t for show, is it?', { shot: 'over', do: 'point', hero: 'look' }],
    ['tansy', 'Off you go, then, Wick. I\'ll put a saucer out.', { shot: 'two', do: 'wave', hero: 'nod' }]) },
  { id: 'camps', goal: 'Clear the nests around the lantern', do: 'camps', camps: ['lint', 'warren', 'kettle'] },
  { id: 'kindle', goal: 'Return to the First Lantern and relight it', do: 'kindle' },
  { id: 'choose', goal: 'Set the lantern\'s shutters', do: 'choose' },
  { id: 'snow', apart: true, goal: 'Join the celebration. Talk to Old Tansy', do: 'talk', npcs: ['tansy'], scenes: { tansy: (s) => [
    { show: { shot: 'wide', do: 'dance', hero: 'up', also: { tansy: 'dance', pip: 'dance' }, put: { pip: [-1.5, 0.6] }, secs: 2.4 } },
    ['tansy', 'Look at it! Oh, look at it. I couldn\'t have told you what colour the grass was.', { shot: 'two', do: 'cheer', hero: 'up', also: { pip: 'cheer' } }],
    { show: { shot: 'hero', hero: 'catch', secs: 2.2, sfx: 'lint' } },
    ['tansy', 'Warm snow! That\'s luck, that is. It always fell when the lanterns were lit.', { shot: 'close', do: 'catch' }],
    ['pip', 'I got one! I got one on my TONGUE!', { shot: 'close', do: 'hop' }],
    ...when(has(s, 'saved'), ['pip', 'There was a MOTH! A real one! Did it BITE?', { shot: 'over', on: 'pip', do: 'lean', hero: 'shake' }], ['tansy', 'Pip. Eat your snow.', { shot: 'close', do: 'stern' }]),
    ['tansy', 'The Queen gave us the lanterns, see. And the sky was so pleased that it cried. That\'s how my mother told it.', { shot: 'over', do: 'up' }],
    { ask: [
      { label: 'Catch one on your tongue', flag: 'ate-snow', do: 'catch', then: [{ show: { shot: 'hero', hero: 'catch', secs: 1.8 } }, { show: { shot: 'hero', hero: 'shake', secs: 1.1 } }, ['tansy', 'Tastes of somebody\'s wardrobe, doesn\'t it? I\'d never noticed that. There! Now you\'ll have a good year.', { shot: 'close', do: 'laugh' }]] },
      { label: 'Look at the smear on your paw', flag: 'saw-silver', do: 'down', then: [['tansy', 'Silver. It never does come off. We all had it. We thought we were kings.', { shot: 'close', do: 'look', hero: 'down' }]] }] },
    ...(s.lanterns.meadow?.now === 'ember' ? [['tansy', 'You\'ve set her low. My eyes thank you. Him with the hammer will have something to say.', { shot: 'over', do: 'lean' }]] as Beat[] : [['tansy', 'And so bright! You can see clear to the cliff. Not one shadow left to trip on.', { shot: 'over', do: 'point' }]] as Beat[]),
    ['tansy', 'There he is. He walked in an hour ago, and he hasn\'t sat down.', { shot: 'low', on: 'marrow', do: 'look', hero: 'look' }],
  ] } },
  { id: 'marrow', apart: true, goal: 'Talk to the big cat with the hammer', do: 'talk', npcs: ['marrow'], scenes: { marrow: (s) => [
    { show: { shot: 'low', do: 'stern', also: { marrow: 'stern' }, hero: 'up', secs: 1.8, sfx: 'strap' } },
    ['marrow', 'You\'re the one that lit it.', { shot: 'over', do: 'stern', hero: 'nod' }],
    ['marrow', 'Smaller than I\'d heard.', { shot: 'hero', hero: 'proud' }],
    ['marrow', 'Marrow. I keep a forge, past the cliff. I saw the sky change, and I put my coat on. That was last night.', { shot: 'close', do: 'none' }],
    ...(s.lanterns.meadow?.now === 'ember' ? [['marrow', 'Shutters half closed. That lets things in. You\'ll learn.', { shot: 'over', do: 'shake' }]] as Beat[] : [['marrow', 'Shutters wide. Good. That\'s how you do it. Leave them nowhere to stand.', { shot: 'over', do: 'nod' }]] as Beat[]),
    { ask: [
      { label: 'Tilt your head: leave who?', do: 'tilt', then: [['marrow', 'Moths.', { shot: 'close', do: 'stern' }], { show: { shot: 'hero', hero: 'startle', secs: 1.1 } }] },
      { label: 'Tap the hammer', do: 'reach', then: [['marrow', 'It\'s for horseshoes.', { shot: 'close', do: 'none' }], ['marrow', 'We\'ve no horses.', { shot: 'close', do: 'away' }]] }] },
    ['marrow', 'There\'s a second lantern, past my village. Dead as this was. And something in our rafters, nights. Taking the jam.', { shot: 'over', do: 'point' }],
    ['pip', 'It took ELEVEN JARS!', { shot: 'close', do: 'hop', put: { pip: [1.5, -0.2] } }],
    ['marrow', 'It took eleven jars.', { shot: 'close', do: 'sad' }],
    ['marrow', 'East road, past the cliff. When you\'re done helping here.', { shot: 'two', do: 'point', hero: 'nod' }]] } },
  { id: 'free', goal: 'Follow the open road', do: 'free' },
];

// ---------------------------------------------------------------- chapter 2

const AMBERWOOD: Step[] = [
  { id: 'arrive', goal: '', do: 'scene', scene: (s) => [
    ...when(has(s, 'joined'), ['flicker', 'A village. I\'ll wait in a roof. Any roof.', { shot: 'moth', do: 'look', hero: 'tilt' }], ['flicker', 'If anybody mentions jam, we\'ve never met.', { shot: 'two', do: 'away', hero: 'tilt' }], { act: 'hide' }),
    ['pip', 'WHO GOES THERE!', { cam: [2.6, 0.75, -50.5, 0, 0.72, -58.3, 0, 0, -0.1, 34], do: 'sign', put: { pip: [0, 4.4] }, hero: 'startle' }],
    ['pip', 'Are you a moth? You have to say if you are. It\'s the rule.', { shot: 'close', do: 'point' }],
    { show: { shot: 'hero', hero: 'shake', secs: 1.2 } },
    ['pip', 'It\'s a NO! OPEN THE GATE!', { shot: 'close', do: 'cheer' }],
    ['pip', 'We haven\'t got a gate. Come on!', { shot: 'two', do: 'wave', hero: 'nod' }]] },
  { id: 'jam', apart: true, goal: 'Ask Mrs Quince about the jam', do: 'talk', npcs: ['quince'], scenes: { quince: say(
    ['quince', 'Eleven jars. Eleven! The good plum, too.', { shot: 'two', do: 'angry', hero: 'startle' }],
    ['quince', 'It left the marmalade. So we know it\'s got taste.', { shot: 'close', do: 'shrug' }],
    ['quince', 'Marrow says it\'s a moth. I say a moth would take the wool.', { shot: 'over', do: 'think' }],
    { show: { shot: 'hero', hero: 'lick', secs: 1.8 } },
    ['quince', 'Was that my jam? On your paw? ...No. Soot. Come here, let me look at you. Has nobody fed you?', { shot: 'close', do: 'lean' }],
    ['quince', 'I\'ve four jars left and three doors promised. Everyone\'s bolted in by dark, so it has to be now.', { shot: 'over', do: 'offer' }],
    ['quince', 'On your head. Straight back. Don\'t run, don\'t jump, and for pity\'s sake don\'t roll.', { shot: 'two', do: 'stern', hero: 'proud' }]) } },
  { id: 'jars', apart: true, goal: 'Take the jam round without dropping it', do: 'task', task: { do: 'carry', from: { x: 6.4, z: -36.4 }, jars: 4, stops: [{ x: -9.6, z: -29.6, bark: 'jar-marrow' }, { x: 9.8, z: -23, bark: 'jar-barn' }, { x: 1.4, z: -27.4, bark: 'jar-pip' }] } },
  { id: 'gone', apart: true, goal: '', do: 'scene', with: 'pip', scene: say(
    ['pip', 'Thank you! I\'m going to have it on toast, and then on NOT toast, and then...', { shot: 'two', do: 'hop', hero: 'proud' }],
    ['pip', 'Where\'s it gone?', { shot: 'close', do: 'startle', sfx: 'rustle' }],
    { show: { shot: 'hero', hero: 'startle', secs: 1.2 } },
    ['pip', 'I only put it down for ONE second!', { shot: 'two', do: 'cover', hero: 'look' }],
    ['pip', 'There! There\'s sticky! It goes round the back of the stall!', { shot: 'over', do: 'point' }]) },
  { id: 'trail', apart: true, goal: 'Follow the jam', do: 'take', spots: ['jam1', 'jam2', 'jam3'], scenes: {
    jam1: say({ show: { shot: 'thing', hero: 'down', secs: 1.7 } }, ['*', 'A handprint, in plum. Four fingers, and the edge of a wing.', { shot: 'hero', hero: 'tilt' }]),
    jam2: say({ show: { shot: 'thing', hero: 'kneel', secs: 1.7 } }, ['*', 'Someone sat here to eat. Afterwards they folded the wax paper into a tiny boat.', { shot: 'hero', hero: 'down' }]),
    jam3: say({ show: { shot: 'low', hero: 'up', secs: 1.8, sfx: 'rustle' } }, ['flicker', 'Oh, no.', { shot: 'hero', hero: 'startle' }], { show: { shot: 'back', hero: 'up', secs: 1.3 } }) } },
  { id: 'chase', apart: true, goal: 'Catch the thief', do: 'chase', scene: say(
    { show: { shot: 'two', hero: 'point', secs: 1.3, sfx: 'land' } },
    ['flicker', 'All right! All right. It was me. It was delicious.', { shot: 'close', do: 'startle' }],
    { show: { shot: 'hero', hero: 'tilt', secs: 1.4 } },
    ['flicker', 'Don\'t give me that face. I saved your life!', { shot: 'close', do: 'proud' }],
    ['flicker', 'That\'s worth eleven jars. I worked it out.', { shot: 'over', do: 'offer' }],
    ['marrow', 'Hold it there, Wick.', { shot: 'low', on: 'marrow', do: 'stern', put: { marrow: [1.5, 2.6] }, also: { flicker: 'startle' }, hero: 'look', sfx: 'steel' }],
    ['marrow', 'Don\'t let it past you.', { shot: 'close', on: 'marrow', do: 'angry', also: { flicker: 'cover' } }],
    ['flicker', 'Please.', { shot: 'close', do: 'cover' }],
    { ask: [
      { label: 'Stand between them', note: 'Marrow will remember', flag: 'stood', do: 'stern', then: [
        ['marrow', 'Move.', { shot: 'low', on: 'marrow', do: 'stern', hero: 'proud' }],
        { show: { shot: 'hero', hero: 'shake', secs: 1.6 } },
        { show: { shot: 'close', on: 'marrow', also: { marrow: 'away' }, secs: 2.2 } },
        ['marrow', 'One night it\'ll cost you something. Then you\'ll know.', { shot: 'over', on: 'marrow', do: 'sad' }],
        { show: { shot: 'wide', put: { marrow: [4.5, 6] }, secs: 1.8, sfx: 'strap' } },
        ['flicker', 'You didn\'t have to do that.', { shot: 'close', do: 'look' }], { show: { shot: 'hero', hero: 'shrug', secs: 1.3 } }, ['flicker', 'So now we\'re even. Nearly. It was a lot of jam.', { shot: 'close', do: 'shrug' }]] },
      { label: 'Step aside', note: 'Flicker will remember', flag: 'aside', do: 'away', then: [
        { show: { shot: 'low', on: 'marrow', put: { marrow: [0.9, 1.1] }, also: { marrow: 'hammer', flicker: 'cover' }, hero: 'away', secs: 1.5, sfx: 'steel' } },
        { show: { shot: 'close', on: 'flicker', also: { flicker: 'cover' }, secs: 1.6 } },
        ['marrow', 'It\'s got jam on its chin.', { shot: 'close', on: 'marrow', do: 'down' }],
        ['marrow', 'It\'s only a little one. Take it out of my village, Wick. Before I\'ve had time to think.', { shot: 'over', on: 'marrow', do: 'away' }],
        { show: { shot: 'wide', put: { marrow: [4.5, 6] }, secs: 1.6, sfx: 'strap' } },
        ['flicker', 'I didn\'t step aside. In the meadow. I\'m only saying.', { shot: 'close', do: 'angry' }], { show: { shot: 'hero', hero: 'down', secs: 1.6 } }, ['flicker', 'Come on, whiskers. Before he changes his mind.', { shot: 'close', do: 'away' }]] }] },
    ['flicker', 'What\'s this? Oh, the boat. I just make them. Don\'t touch it.', { shot: 'close', do: 'look', hero: 'tilt' }]) },
  { id: 'camps', goal: 'Clear the Windfall Orchard', do: 'camps', camps: ['orchard'] },
  { id: 'kindle', goal: 'Light the Second Lantern', do: 'kindle' },
  { id: 'choose', goal: 'Set the lantern\'s shutters', do: 'choose' },
  { id: 'son', goal: 'Talk to Marrow at the forge', do: 'talk', npcs: ['marrow'], scenes: { marrow: (s) => [
    { show: { shot: 'wide', also: { marrow: 'hammer' }, secs: 2.2, sfx: 'steel' } },
    ['marrow', s.lanterns.amberwood?.now === 'blaze' ? 'I could shoe a flea by that light. Thank you.' : 'You\'ve left it low again. I can hardly see my own yard.', { shot: 'two', do: 'none', hero: 'nod' }],
    { show: { shot: 'hero', hero: 'look', secs: 1.5 } },
    ['marrow', 'You\'re looking at the bed.', { shot: 'close', do: 'none' }],
    ['marrow', 'It\'s made. I make it every morning. Don\'t ask me what for.', { shot: 'close', do: 'away' }],
    ['marrow', 'Tam. He was nine. He used to slip out after dark. Said he had friends in the wood.', { shot: 'over', do: 'sad' }],
    ['marrow', 'One night the moths came over like a cloud. Hundreds. Straight past here, all going the same way.', { shot: 'close', do: 'up' }],
    ['marrow', 'He ran out to see.', { shot: 'close', do: 'none' }],
    { show: { shot: 'wide', also: { marrow: 'sad' }, hero: 'sad', secs: 2.6 } },
    { ask: [
      { label: 'Sit down next to him', flag: 'sat', do: 'sit', then: [{ show: { shot: 'back', hero: 'sit', also: { marrow: 'sit' }, secs: 3.4 } }, ['marrow', 'You don\'t say much.', { shot: 'close', do: 'sit', hero: 'sit' }], ['marrow', 'Good.', { shot: 'close', do: 'sit' }]] },
      { label: 'Look at Flicker', do: 'look', then: [['flicker', 'All going the same way? Towards what?', { shot: 'moth', do: 'tilt' }], ['marrow', 'Does it matter?', { shot: 'close', do: 'angry' }], ['flicker', '...No. I suppose not. I\'m sorry about your boy.', { shot: 'moth', do: 'sad' }], { show: { shot: 'close', on: 'marrow', also: { marrow: 'look' }, secs: 1.8 } }] }] },
    ['marrow', 'There\'s a third lantern, further on. Nobody goes there. The trees talk.', { shot: 'over', do: 'point' }],
    ['marrow', 'And if you\'ve petals to spend, I\'ve an edge to put on that gate.', { shot: 'two', do: 'nod', hero: 'nod' }] ] } },
  { id: 'free', goal: 'Follow the open road', do: 'free' },
];

// ---------------------------------------------------------------- chapter 3

const HOLLOWS: Step[] = [
  { id: 'arrive', goal: '', do: 'scene', scene: say(
    ['flicker', 'Oh, I don\'t like this.', { shot: 'moth', do: 'shiver' }],
    ['flicker', 'I mean, I love it. It\'s dark. But it\'s listening.', { shot: 'two', do: 'look', hero: 'look' }],
    ['*', 'Hello?', { cam: [-6, 1, -50, 2, 6, -36, 0.3, 0, 0, 40], sfx: 'rustle' }],
    ['*', 'Hello? Hello?', { shot: 'hero', hero: 'startle' }],
    ['flicker', 'They keep what\'s said beside them. You have to stand still, or they get shy.', { shot: 'moth', do: 'lean' }],
    ['flicker', 'Can you do that? Stand still? Has anyone ever SEEN you do it?', { shot: 'moth', do: 'proud', hero: 'shrug' }]) },
  { id: 'listen', goal: 'Stand still beside the old trees', do: 'listen', scenes: {
    ear1: say(
      { show: { shot: 'wide', put: { 'g-cat': [-0.9, -2.0], 'g-cat2': [0.7, -1.8] }, also: { 'g-cat': 'up', 'g-cat2': 'catch' }, hero: 'startle', secs: 2.6, sfx: 'lint' } },
      ['g-cat', 'Hold the lamp higher! They come right down! Look, it\'s snowing!', { shot: 'close', do: 'cheer', also: { 'g-cat2': 'catch' } }],
      ['g-cat2', 'In July?', { shot: 'close', do: 'tilt' }],
      { show: { shot: 'wide', also: { 'g-cat': 'dance', 'g-cat2': 'look' }, secs: 1.8 } },
      ['flicker', '...Next tree. Come on.', { shot: 'moth', do: 'away', out: ['g-cat', 'g-cat2'] }]),
    ear2: say(
      { show: { shot: 'wide', put: { 'g-herald': [0, -2.0], 'g-kit': [1.1, -2.3] }, also: { 'g-herald': 'proud', 'g-kit': 'up' }, hero: 'startle', secs: 2.2, sfx: 'lint' } },
      ['g-herald', 'By the love of Queen Solenne, no kitten of these islands shall fear the dark again.', { shot: 'low', do: 'proud' }],
      ['g-herald', 'Nine lights She gives us. And She asks for nothing.', { shot: 'close', do: 'bow' }],
      ['g-kit', 'You left a bit out, sir.', { shot: 'close', do: 'point' }],
      ['g-herald', 'She asked me to.', { shot: 'close', do: 'away' }],
      { show: { shot: 'hero', hero: 'tilt', out: ['g-herald', 'g-kit'], secs: 1.4 } }),
    ear3: say(
      { show: { shot: 'wide', put: { 'g-moth': [0, -2.0] }, also: { 'g-moth': 'look' }, hero: 'startle', secs: 2.2, sfx: 'lint' } },
      ['g-moth', 'They used to leave a door open for us. A saucer, sometimes.', { shot: 'close', do: 'none' }],
      ['g-moth', 'I keep going back to look at the door.', { shot: 'over', do: 'sad' }],
      ['flicker', 'That\'s moth. OLD moth. My gran talked like that.', { shot: 'moth', do: 'startle' }],
      { show: { shot: 'hero', hero: 'look', secs: 1.4 } },
      ['flicker', 'What? Cats and moths, sharing saucers? Trees get things wrong. They\'re trees.', { shot: 'moth', do: 'shrug', out: ['g-moth'] }]),
    ear4: say(
      { show: { shot: 'wide', put: { tam: [-0.8, -2.1], 'g-mothkit': [0.7, -2.0] }, also: { tam: 'hop', 'g-mothkit': 'hop' }, hero: 'startle', secs: 2, sfx: 'lint' } },
      ['g-mothkit', 'Your turn! Count to twenty. No peeking!', { shot: 'close', do: 'hop', also: { tam: 'hide' } }],
      ['tam', 'No WINGS, then. Wings is cheating.', { shot: 'close', do: 'point' }],
      ['g-mothkit', 'You\'re only saying that because you haven\'t got any, Tam.', { shot: 'two', do: 'laugh', also: { tam: 'laugh' } }],
      { show: { shot: 'wide', put: { 'g-mothkit': [3, -0.1] }, also: { tam: 'hide' }, secs: 2.2 } },
      ['tam', 'Eighteen. Nineteen. Twenty.', { shot: 'close', do: 'hide' }],
      ['flicker', 'That\'s the blacksmith\'s boy.', { shot: 'moth', do: 'sad', out: ['tam', 'g-mothkit'] }],
      ['flicker', 'He really did have friends in the wood.', { shot: 'hero', hero: 'sad' }]) } },
  { id: 'who', goal: '', do: 'scene', scene: say(
    ['flicker', 'So. The herald says the lights were a present.', { shot: 'two', do: 'think', hero: 'sit' }],
    ['flicker', 'The old moth says somebody shut a door. And a cat thinks it snows in July.', { shot: 'moth', do: 'shrug' }],
    ['flicker', 'They can\'t all be right. Who do you believe?', { shot: 'moth', do: 'tilt' }],
    { ask: [{ label: 'The herald', flag: 'believe-queen', do: 'nod', then: [['flicker', 'You would. You people love a queen.', { shot: 'moth', do: 'away' }]] }, { label: 'The old moth', flag: 'believe-moths', do: 'nod', then: [['flicker', 'Huh. Don\'t say that in front of the blacksmith.', { shot: 'moth', do: 'lean' }]] }, { label: 'Nobody yet', flag: 'believe-none', do: 'shrug', then: [['flicker', 'That\'s the first clever thing you\'ve not said all day.', { shot: 'moth', do: 'laugh' }]] }] },
    ['ros', 'Pebble! PEBBLE!', { shot: 'hero', hero: 'startle' }],
    ['flicker', 'That wasn\'t a tree.', { shot: 'moth', do: 'startle', hero: 'look' }]) },
  { id: 'ros', goal: 'Find whoever is calling, in the west', do: 'talk', npcs: ['ros'], scenes: { ros: say(
    ['ros', 'Don\'t go in! It\'s in there!', { shot: 'two', do: 'startle', hero: 'startle' }],
    ['ros', 'It came in when the lantern died. It isn\'t a beast. It\'s just... dark. It sat down in my kitchen.', { shot: 'close', do: 'shiver' }],
    { show: { cam: [-34, 1.4, -20, -45, 1.8, -12, 0, 0, 0, 38], secs: 2.4, sfx: 'lid' } },
    ['ros', 'And the kettle got up and walked.', { shot: 'close', do: 'cover' }],
    ['ros', 'I had Pebble under one arm. I know how this sounds. I looked back, and it wasn\'t angry. It was hungry.', { shot: 'over', do: 'wring' }],
    ['flicker', 'It\'s never been in houses before. It was never this close.', { shot: 'moth', do: 'lean' }],
    ['ros', 'What would a moth know about it?', { shot: 'close', do: 'stern' }],
    ['flicker', '...Nothing. Nothing at all.', { shot: 'moth', do: 'away', hero: 'look' }],
    ['ros', 'Pebble won\'t sleep without his spoon. It\'s in there. I went as far as the step.', { shot: 'close', do: 'sad' }],
    { show: { shot: 'hero', hero: 'nod', secs: 1.2, sfx: 'steel' } }) } },
  { id: 'camps', goal: 'Take back the Dark House', do: 'camps', camps: ['doorstep'] },
  { id: 'found', goal: '', do: 'scene', scene: say(
    { show: { shot: 'hero', hero: 'startle', secs: 1.2, sfx: 'rustle' } },
    ['flicker', 'Shh. Behind the woodpile. Don\'t move. Don\'t even be tall.', { shot: 'moth', do: 'lean' }],
    ['flicker', 'They\'re little ones. Moth little ones. They\'ve been hiding here from the same thing Ros was.', { shot: 'moth', do: 'sad' }],
    ['flicker', 'There\'ll be more of them about. They\'ll follow you if you\'re slow. If you gallop, they\'ll think you\'re a cat.', { shot: 'two', do: 'point', hero: 'tilt' }],
    ['flicker', 'You ARE a cat. You know what I mean. The north road. Somebody will be waiting for them.', { shot: 'moth', do: 'look' }]) },
  { id: 'strays', goal: 'Lead the lost mothlings to the north road', do: 'task', task: { do: 'lead', kids: [{ x: -33, z: -6 }, { x: -26, z: 14 }, { x: -12, z: 25 }], to: { x: 0, z: 40 }, r: 5 } },
  { id: 'sable', goal: 'Somebody is guarding the road north', do: 'boss', boss: 'sable', x: 0, z: 50,
    before: (s) => [
      { show: { shot: 'low', also: { sable: 'stern' }, hero: 'up', secs: 2.4, sfx: 'steel' } },
      ['sable', 'That is far enough.', { shot: 'close', do: 'stern' }],
      ['sable', 'I have stood on this road for forty nights, so that the slow ones could get past.', { shot: 'over', do: 'none' }],
      ...when(has(s, 'led'), ['sable', 'You walked three of them to me. You went slowly. I watched you go slowly.', { shot: 'hero', hero: 'nod' }]),
      ['flicker', 'Wick\'s all right. For a cat.', { shot: 'moth', do: 'point' }],
      ['sable', 'You.', { shot: 'close', do: 'startle' }],
      ['sable', 'Does he know you are here?', { shot: 'over', do: 'lean' }],
      ['flicker', 'You\'ve got me mixed up with someone else.', { shot: 'moth', do: 'away', hero: 'look' }],
      ['sable', '...As you say.', { shot: 'close', do: 'bow' }],
      ['sable', 'There is a lantern behind you, little cat, and you smell of oil. They need one more night. I cannot let you go back to it.', { shot: 'over', do: 'stern' }],
      ['sable', 'I am sorry. You seem kind.', { shot: 'low', do: 'angry', hero: 'stern', sfx: 'steel' }]],
    after: say(
      { show: { shot: 'wide', also: { sable: 'kneel' }, secs: 2.4, sfx: 'cloth' } },
      ['sable', 'Do it before the light gets here. It is kinder.', { shot: 'close', do: 'kneel' }],
      ['flicker', 'Wick.', { shot: 'moth', do: 'sad' }],
      { ask: [
        { label: 'Lower the sword', note: 'She may be back', flag: 'sable-spared', do: 'offer', then: [['sable', 'You are a strange cat.', { shot: 'close', do: 'up' }], ['sable', 'They will all be through by morning. I shall go after them. I shall not forget your face.', { shot: 'over', do: 'bow' }], ['flicker', 'That was... nice. Don\'t let it go to your head.', { shot: 'moth', do: 'proud', hero: 'proud' }]] },
        { label: 'Finish it', note: 'The road will be quiet', flag: 'sable-dead', do: 'stern', then: [{ show: { shot: 'sky', secs: 2.2, sfx: 'swing' } }, { show: { shot: 'hero', hero: 'sad', secs: 2 } }, ['flicker', 'I\'m going to go and stand over there for a bit.', { shot: 'moth', do: 'away' }]] }] },
      { act: 'veil' }) },
  { id: 'kindle', goal: 'Light the Third Lantern', do: 'kindle' },
  { id: 'choose', goal: 'Set the lantern\'s shutters', do: 'choose' },
  { id: 'snow', goal: 'Talk to Old Tansy', do: 'talk', npcs: ['tansy'], scenes: { tansy: say(
    ['tansy', 'I followed the light. At my age, you follow what you can see.', { shot: 'two', do: 'none', hero: 'hop' }],
    { show: { shot: 'sky', secs: 2 } },
    ['tansy', 'Warm snow again. Heavy tonight. My mother said the lanterns burned up the old stars, and that was the ash of them.', { shot: 'close', do: 'catch' }],
    { ask: [
      { label: 'Tilt your head: that\'s not what you said before', do: 'tilt', then: [['tansy', 'Isn\'t it? What did I say?', { shot: 'close', do: 'think' }], ['tansy', 'The sky crying. Did I? No... that\'s what we told the little ones, so they\'d go out and play in it.', { shot: 'over', do: 'look' }], { show: { shot: 'close', on: 'tansy', also: { tansy: 'down' }, secs: 2.4 } }] },
      { label: 'Lie down and make a shape in it', do: 'sprawl', then: [{ show: { shot: 'high', hero: 'sprawl', also: { tansy: 'laugh' }, secs: 2.2, sfx: 'land' } }, ['tansy', 'Ha! We did that! You\'d lie down, and wave your arms, and it made wings.', { shot: 'close', do: 'cheer', hero: 'sit' }], ['tansy', 'It made... wings.', { shot: 'close', do: 'down' }]] }] },
    ['tansy', 'Mother always shut the windows, when it snowed. Isn\'t that funny? I\'d not thought of that in years.', { shot: 'close', do: 'away' }],
    ['tansy', 'The next one\'s further on. Mind the captain. She lies, but only about the important things.', { shot: 'two', do: 'wave', hero: 'nod' }]) } },
  { id: 'free', goal: 'Follow the open road', do: 'free' },
];

// ---------------------------------------------------------------- chapter 4

const LOWTIDE: Step[] = [
  { id: 'arrive', goal: '', do: 'scene', scene: say(
    ['flicker', 'What is THAT?', { shot: 'moth', do: 'startle', hero: 'up' }],
    { show: { shot: 'hero', hero: 'shrug', secs: 1.4 } },
    ['flicker', 'It\'s moving. It goes all the way along. Who left it there?', { shot: 'two', do: 'look', hero: 'look' }],
    ['flicker', 'And who broke that boat?', { cam: [2, 5, 26, 8, 2, 56, 0.2, 0, 0.5, 44] }]) },
  { id: 'bristle', goal: 'Talk to the captain by the boats', do: 'talk', npcs: ['bristle'], scenes: { bristle: say(
    ['bristle', 'If you\'re from the harbourmaster, it\'s herring.', { shot: 'two', do: 'stern', hero: 'tilt' }],
    ['bristle', 'If you\'re not, it\'s still herring.', { shot: 'close', do: 'none' }],
    ['bristle', 'That lump by your shoulder. An ornament, is it?', { shot: 'over', do: 'point' }],
    { show: { shot: 'moth', also: { flicker: 'stern' }, secs: 1.6 } },
    ['bristle', 'Lovely workmanship. Keep saying that round here. Captain Bristle.', { shot: 'close', do: 'bow' }],
    ['bristle', 'See the wreck? The Second Helping. Three hundred years down, and last month\'s storm dug her up.', { cam: [1, 4, 30, 8, 2.4, 56, 0.3, 0, 0.3, 40] }],
    ['bristle', 'Her log\'s come out in pages, all over the flats. I\'d dearly like nobody to read it.', { shot: 'over', do: 'lean' }],
    ['bristle', 'Failing that, I\'d like to know what it says.', { shot: 'close', do: 'shrug' }],
    ['bristle', 'Mind the tide. Out for a minute, in for less. If you\'re standing in it, it\'ll put you back where it found you.', { shot: 'two', do: 'point', hero: 'startle' }]) } },
  { id: 'pages', goal: 'Find the pages at low tide', do: 'take', spots: ['page1', 'page2', 'page3', 'page4'], scenes: {
    page1: say(
      { show: { shot: 'wide', put: { 'g-cat': [-0.9, 1.4], 'g-moth': [0.8, 1.4] }, also: { 'g-cat': 'offer', 'g-moth': 'offer' }, hero: 'read', secs: 2.2, sfx: 'lint' } },
      ['g-cat', '"To the moths of Orrin\'s house: sixty jars of plum. And thanks."', { shot: 'close', do: 'offer' }],
      ['g-moth', '"To the cats of the coast: forty lengths of night-silk. And thanks."', { shot: 'close', do: 'bow' }],
      ['flicker', 'So it runs in the family! Liking jam. In CATS. I mean cats.', { shot: 'moth', do: 'hop', out: ['g-cat', 'g-moth'], hero: 'tilt' }]),
    page2: say(
      { show: { shot: 'wide', put: { 'g-kit': [-0.4, 1.3], 'g-mothkit': [0.25, 1.3], 'g-cat': [1.7, 2] }, also: { 'g-kit': 'curl', 'g-mothkit': 'curl', 'g-cat': 'down' }, hero: 'read', secs: 2.6, sfx: 'cloth' } },
      ['g-cat', '"Our kittens and theirs fell asleep in the one hammock. It took an hour to work out which was whose."', { shot: 'over', do: 'none', on: 'g-kit' }],
      ['g-cat', '"We did not hurry."', { shot: 'close', do: 'none' }],
      ['flicker', 'Somebody made that up.', { shot: 'moth', do: 'away', out: ['g-cat', 'g-kit', 'g-mothkit'] }],
      ['flicker', '...Read it again.', { shot: 'moth', do: 'look' }]),
    page3: say(
      { show: { shot: 'wide', put: { 'g-queen': [0, 1.8], 'g-cat': [1.9, 2.6] }, also: { 'g-queen': 'away', 'g-cat': 'sad' }, hero: 'read', secs: 2.4, sfx: 'lint' } },
      ['g-cat', '"The Queen\'s two kittens went out in the dark, past the point. The sea had them."', { shot: 'over', on: 'g-queen', do: 'sad' }],
      ['g-cat', '"She has stood on the sand since Tuesday. All bells tied."', { shot: 'close', on: 'g-queen' }],
      { show: { shot: 'low', on: 'g-queen', also: { 'g-queen': 'proud' }, secs: 2.2 } },
      ['g-cat', '"She has spoken."', { shot: 'close', do: 'startle' }],
      { show: { shot: 'hero', hero: 'sad', out: ['g-queen', 'g-cat'], secs: 1.6 } }),
    page4: say(
      { show: { shot: 'wide', put: { 'g-cat': [-1.6, 1], 'g-moth': [0.5, 1.6], 'g-mothkit': [1.3, 1.7] }, also: { 'g-moth': 'up', 'g-mothkit': 'up', 'g-cat': 'up' }, hero: 'read', secs: 2.4 } },
      ['g-cat', '"A light went up over Clover Vale tonight. Then another."', { shot: 'close', do: 'up', also: { 'g-moth': 'up', 'g-mothkit': 'up' } }],
      ['g-cat', '"The moths aboard went to the rail. And then over it."', { shot: 'wide', put: { 'g-moth': [3, 7], 'g-mothkit': [3.8, 7.6] }, do: 'reach' }],
      ['g-cat', '"All of them. They did not even take their hats."', { shot: 'close', do: 'cover' }],
      ['g-cat', '"It is snowing. It is not cold."', { shot: 'over', do: 'catch' }],
      ['flicker', '...Give me a minute.', { shot: 'moth', do: 'away', out: ['g-cat', 'g-moth', 'g-mothkit'], hero: 'sad' }],
      { show: { shot: 'hero', hero: 'startle', secs: 1.5, sfx: 'lid' } }) } },
  { id: 'boiler', goal: 'Something is awake in the wreck', do: 'boss', boss: 'boiler', x: 6, z: 50,
    before: say(
      { show: { shot: 'low', hero: 'startle', secs: 2.2, sfx: 'lid' } },
      ['flicker', 'It\'s got a LID!', { shot: 'moth', do: 'startle' }],
      ['flicker', 'Hold your swing. You know, the big one. Then we can shout at it properly.', { shot: 'two', do: 'point', hero: 'stern' }]),
    after: say(
      { show: { shot: 'thing', secs: 2, sfx: 'lid' } },
      ['flicker', 'It\'s empty. It\'s just a cupful of dark. Look, it\'s... leaning on your sword.', { shot: 'moth', do: 'lean', hero: 'down' }],
      { show: { shot: 'hero', hero: 'kneel', secs: 1.8 } },
      ['flicker', 'It was cold. That\'s all. It was cold, and it got into the warmest thing it could find.', { shot: 'moth', do: 'sad' }],
      { act: 'lift' }) },
  { id: 'kindle', goal: 'Light the Fourth Lantern', do: 'kindle' },
  { id: 'choose', goal: 'Set the lantern\'s shutters', do: 'choose' },
  { id: 'ledger', goal: 'Take the pages to Captain Bristle', do: 'talk', npcs: ['bristle'], scenes: { bristle: say(
    { show: { shot: 'wide', also: { bristle: 'write' }, hero: 'give', secs: 2.2, sfx: 'cloth' } },
    { show: { shot: 'close', on: 'bristle', also: { bristle: 'down' }, secs: 2 } },
    ['bristle', 'So we were friends.', { shot: 'close', do: 'sit' }],
    ['bristle', 'Three hundred years of nailing the shutters closed. And we were friends.', { shot: 'over', do: 'cover' }],
    ['bristle', 'I\'ll tell you a true thing, since you\'ve brought me one. There\'s a ship at my quay, and it isn\'t herring.', { shot: 'close', do: 'lean' }],
    ['bristle', 'It\'s forty-one moths. The smallest is about so big.', { shot: 'over', do: 'offer' }],
    ['flicker', 'You\'re HIDING them?', { shot: 'moth', do: 'startle' }],
    ['bristle', 'I\'m a smuggler, love. I smuggle.', { shot: 'close', do: 'proud' }],
    ['bristle', 'The harbour\'s found out. They vote tonight on whether to burn it.', { shot: 'close', do: 'sad' }],
    { ask: [{ label: 'Give her the pages', note: 'She will use them her own way', flag: 'gave-pages', do: 'offer', then: [['bristle', 'Bless you. I\'ll read them out, if I\'m let. I\'m not often let.', { shot: 'close', do: 'nod' }]] }, { label: 'Keep the pages', note: 'You could show them yourself', flag: 'kept-pages', do: 'shake', then: [['bristle', 'Fair. A quiet cat with proof beats a loud one with a record.', { shot: 'close', do: 'shrug' }]] }] },
    ['bristle', 'They\'ll need warning. There\'s an old call, for telling a ship to be ready. My gran\'s gran rang it. I\'ve only ever hummed it.', { shot: 'over', do: 'point' }],
    ['bristle', 'Four bells, there, by the water. I\'ll hum. You ring.', { shot: 'two', do: 'wave', hero: 'nod' }]) } },
  { id: 'bells', goal: 'Ring the bells in order', do: 'task', task: { do: 'bells', bells: [{ x: 13.4, z: -7 }, { x: 9.8, z: -6.2 }, { x: 6.2, z: -6.2 }, { x: 2.6, z: -7 }], tunes: [[0, 2, 1], [0, 2, 1, 3], [3, 1, 2, 0, 0]] } },
  { id: 'answer', goal: '', do: 'scene', with: 'bristle', scene: say(
    ['bristle', 'Now. Hush. Listen.', { shot: 'two', do: 'look', hero: 'up' }],
    { show: { cam: [4, 3, -3, 14, 4, 60, 0, 0.1, 0.4, 42], secs: 3 } },
    { act: 'answered' },
    { show: { cam: [4, 3.1, -2, 14, 4, 60, 0, 0.1, 0.4, 30], secs: 2.8 } },
    ['bristle', 'Well, I\'ll be a haddock. They KNOW it.', { shot: 'close', do: 'startle' }],
    ['flicker', 'We\'ve got the same one. At home. It\'s a lullaby.', { shot: 'moth', do: 'sad' }],
    ['bristle', 'Is it, now? It\'s what I sing to the engine.', { shot: 'close', do: 'down' }],
    ['bristle', 'Shore road, when you\'re done here. I\'ll be there before you.', { shot: 'two', do: 'wave', hero: 'nod' }]) },
  { id: 'free', goal: 'Follow the open road', do: 'free' },
];

// ---------------------------------------------------------------- chapter 5

const HARBOUR: Step[] = [
  { id: 'arrive', goal: '', do: 'scene', scene: say(
    { show: { cam: [0, 5, 10, 11, 3, 34, 0.5, 0, 0.2, 42], secs: 3 } },
    ['flicker', 'That\'s it. That\'s their ship. The sails are...', { shot: 'moth', do: 'up' }],
    ['flicker', 'I\'ll be in your hood. I know you haven\'t got a hood. I\'ll be very small.', { shot: 'two', do: 'hide', hero: 'nod' }]) },
  { id: 'hear', goal: 'Hear what people want', do: 'talk', npcs: ['quince', 'dov', 'tansy', 'marrow'], scenes: {
    quince: say(
      ['quince', 'I came down to sell jam, and now I\'m to vote on a fire.', { shot: 'two', do: 'shrug', hero: 'tilt' }],
      ['quince', 'I don\'t hold with thieves. But I counted, dear. It was eleven jars.', { shot: 'over', do: 'think' }],
      ['quince', 'That\'s a lot, for one moth. It\'s about right for forty.', { shot: 'close', do: 'lean' }],
      { show: { shot: 'moth', also: { flicker: 'hide' }, secs: 1.8 } },
      ['quince', 'Somebody\'s been feeding children with my jam, and I don\'t know which way round to be cross.', { shot: 'close', do: 'sad' }]),
    dov: say(
      ['dov', 'Beans in the left barrel. Stones in the right. One each. I\'ve counted them twice.', { shot: 'two', do: 'write', hero: 'look' }],
      ['dov', 'I don\'t hate anybody. I have two hundred cats and one lantern.', { shot: 'over', do: 'none' }],
      ['dov', 'If I\'m wrong about the ship, I\'ll be sorry. If I\'m wrong the other way, there\'ll be nobody left to be sorry.', { shot: 'close', do: 'away' }],
      ['dov', 'You see my trouble.', { shot: 'close', do: 'shrug', hero: 'nod' }]),
    tansy: say(
      ['tansy', 'I keep thinking about the wings. When we lay down in it.', { shot: 'two', do: 'look' }],
      ['tansy', 'You\'d get up, and it would be all over your coat. And Mother would say, brush it off outside.', { shot: 'close', do: 'sweep' }],
      ['tansy', 'She\'d be crying. I thought it was the cold.', { shot: 'close', do: 'none' }],
      ['tansy', '...It was never cold.', { shot: 'close', do: 'down', hero: 'sad' }]),
    marrow: (s) => [
      ['marrow', has(s, 'stood') ? 'You\'ll be on the other side of it from me, I suppose. You were last time.' : 'I walked down for this. I\'d have walked further.', { shot: 'low', do: 'stern', hero: 'up' }],
      ['marrow', 'They took Tam. I don\'t want a speech about it. I want one night where nothing comes over the roof.', { shot: 'close', do: 'away' }],
      ...when(has(s, 'sat'), ['marrow', 'I do remember you sat with me.', { shot: 'close', do: 'none', hero: 'sad' }], ['marrow', 'It doesn\'t change it.', { shot: 'over', do: 'shake' }])] } },
  { id: 'pipgame', goal: 'Pip wants something', do: 'talk', npcs: ['pip'], scenes: { pip: say(
    ['pip', 'They won\'t let me vote. I\'m NINE. That\'s nearly everything.', { shot: 'two', do: 'angry', hero: 'tilt' }],
    ['pip', 'So we\'re playing hide and seek instead, and you\'re It.', { shot: 'close', do: 'point' }],
    ['pip', 'Count to twenty! No peeking!', { shot: 'over', do: 'hop', hero: 'hide' }],
    { show: { shot: 'hero', hero: 'hide', put: { pip: [-3, 6] }, secs: 2.4 } },
    { show: { shot: 'low', on: 'marrow', also: { marrow: 'look' }, secs: 1.8 } },
    ['flicker', 'Eighteen, nineteen, twenty. You count very quietly.', { shot: 'moth', do: 'laugh', hero: 'up' }]) } },
  { id: 'seek', goal: 'Find everyone who is hiding', do: 'task', away: ['pip'], task: { do: 'seek', kids: [{ x: 9.5, z: -7.5, bark: 'seek-pip' }, { x: -11, z: 8.5, bark: 'seek-two' }, { x: -8.5, z: -9, bark: 'seek-three' }, { x: 5.6, z: 13.4, bark: 'seek-button' }] } },
  { id: 'button', goal: '', do: 'scene', with: 'pip', scene: say(
    { show: { shot: 'wide', put: { button: [1, 0.3] }, also: { button: 'hop', pip: 'hop' }, hero: 'startle', secs: 2.2 } },
    ['pip', 'You found us! That\'s Button. Button\'s the BEST at it. Nobody ever finds Button.', { shot: 'two', do: 'cheer', also: { button: 'hop' } }],
    { show: { shot: 'hero', hero: 'startle', secs: 1.4 } },
    ['button', 'Do I have to go back on the boat now?', { shot: 'close', do: 'none' }],
    ['pip', 'Button\'s from the ship. You can\'t tell. Grown-ups go funny.', { shot: 'close', do: 'lean' }],
    ['button', 'We don\'t use wings. Wings is cheating.', { shot: 'close', do: 'proud' }],
    ['flicker', 'Who taught you that?', { shot: 'moth', do: 'startle' }],
    ['button', 'Everybody knows that. It\'s the rule. It\'s Tam\'s rule.', { shot: 'close', do: 'tilt' }],
    { show: { shot: 'back', on: 'marrow', also: { marrow: 'none' }, secs: 2.6 } },
    { ask: [
      { label: 'Put a paw to your lips', flag: 'kept-button', do: 'lean', then: [['pip', 'I KNEW you were good at secrets. You never say ANYTHING.', { shot: 'close', do: 'hop' }]] },
      { label: 'Give Button your scarf to hide in', flag: 'button-scarf', do: 'offer', then: [['button', 'It smells like a lamp.', { shot: 'close', do: 'lean' }], ['button', 'It\'s nice. I\'m not scared of it on you.', { shot: 'close', do: 'none', hero: 'down' }]] }] },
    ['pip', 'They\'re ringing for the vote. Run, Button!', { shot: 'two', do: 'point', put: { button: [6, 6] }, sfx: 'lid' }]) },
  { id: 'vote', goal: 'The vote is starting. Go to Harbourmaster Dov', do: 'talk', npcs: ['dov'], scenes: { dov: (s) => [
    { show: { shot: 'wide', put: { bristle: [-2.4, 0.9], marrow: [2.4, 0.9], quince: [-1.4, 2.2], tansy: [1.2, 2.3] }, also: { bristle: 'proud', marrow: 'stern' }, secs: 2.8 } },
    ['dov', 'That\'s everyone. A bean leaves the ship be until morning. A stone burns it now.', { shot: 'two', do: 'write' }],
    ['bristle', has(s, 'gave-pages') ? 'I\'ve a thing to read first. It\'s three hundred years old, and it\'s about all of us.' : 'There are kittens on that ship. They\'re not cats. They\'re still kittens.', { shot: 'close', do: 'offer' }],
    ['marrow', 'Mine was a kitten.', { shot: 'close', do: 'stern' }],
    { show: { shot: 'wide', also: { quince: 'down', tansy: 'sad', bristle: 'down' }, secs: 2 } },
    ['dov', 'And you, Wick? You lit the lanterns. They\'ll look where you look.', { shot: 'over', do: 'point' }],
    { ask: [
      { label: 'Show them the ledger', note: 'Speak for the ship', flag: 'spoke', do: 'offer', then: [
        { show: { shot: 'wide', hero: 'offer', also: { quince: 'lean', tansy: 'lean', dov: 'down' }, secs: 2.6, sfx: 'cloth' } },
        ['quince', '"They did not even take their hats."', { shot: 'close', do: 'write' }],
        ['quince', 'Oh. Oh, no.', { shot: 'close', do: 'cover' }],
        { show: { shot: 'close', on: 'tansy', also: { tansy: 'catch' }, secs: 2.2, sfx: 'thud' } },
        ['dov', 'Beans, twenty-two. Stones, twenty-one.', { shot: 'close', do: 'startle' }],
        { show: { shot: 'low', on: 'marrow', also: { marrow: 'down' }, secs: 2.4 } },
        ['marrow', 'Till morning, then. I\'ll stand there till morning.', { shot: 'close', do: 'away' }],
        ['bristle', 'Stand where you like, you great anvil. Hold this rope while you\'re there.', { shot: 'close', do: 'offer' }],
        { show: { shot: 'wide', also: { marrow: 'haul', bristle: 'proud' }, put: { bristle: [1.2, 1.2] }, secs: 2.2, sfx: 'strap' } }] },
      { label: 'Say nothing', note: 'Let the town decide', flag: 'silent', do: 'down', then: [
        { show: { shot: 'hero', hero: 'away', secs: 2.6 } },
        { show: { shot: 'wide', also: { quince: 'down', tansy: 'cover' }, hero: 'away', secs: 2, sfx: 'thud' } },
        ['dov', 'Stones, thirty-one. I\'m sorry, Captain.', { shot: 'close', do: 'sad' }],
        ['marrow', 'Give me the torch.', { shot: 'low', do: 'stern' }],
        ['bristle', 'Then I\'ll thank you all to get out of my way.', { shot: 'close', do: 'angry', put: { bristle: [-3.4, 4] }, sfx: 'steel' }]] },
      { label: 'Walk out and cut the rope', note: 'Help the ship escape', flag: 'helped', do: 'proud', then: [
        { show: { shot: 'back', hero: 'proud', also: { dov: 'startle', quince: 'startle' }, secs: 2.2, sfx: 'steel' } },
        ['dov', 'Wick! There\'s a vote on!', { shot: 'close', do: 'angry' }],
        ['bristle', 'Ha! I like this one! All hands, such as you are!', { shot: 'close', do: 'cheer' }],
        ['marrow', 'You\'ve just told everybody what their vote is worth. Remember that you did that.', { shot: 'low', do: 'stern', hero: 'sad' }]] }] },
    { show: { cam: [2, 2.4, 8, 10, 1.6, 40, 0, -0.1, 0.8, 40], secs: 2.6, sfx: 'twist' } },
    ['flicker', 'It\'s coming up the slipway. Wick. It\'s coming up the SLIPWAY!', { shot: 'moth', do: 'startle', hero: 'startle' }]] } },
  { id: 'hold', goal: 'Hold the quay while the ship casts off', do: 'hold', x: 10, z: 19, r: 9, secs: 60, waves: [
    { at: 0, foes: [f('fluffmite', -7, 2), f('fluffmite', 7, 1), f('fluffmite', 0, -9), f('snagmole', -8, -5)] },
    { at: 20, foes: [f('kettleback', -8, -4), f('puffspitter', 9, -5), f('fizzbug', 4, -9), f('fizzbug', -4, -9)] },
    { at: 40, foes: [f('knitwitch', 0, -11), f('snagmole', 8, -4), f('snagmole', -8, -4), f('kettleback', 3, -10), f('hushbell', -7, -9)] }] },
  { id: 'after', goal: '', do: 'scene', scene: (s) => [
    { act: 'ship-gone' },
    { show: { cam: [3, 3, 13, 11, 3, 32, 0.4, 0.05, 0.5, 46], secs: 4.4, sfx: 'cloth' } },
    ...when(has(s, 'silent'), ['bristle', 'Her stern\'s smoking. She\'ll float. She\'ll float.', { shot: 'close', do: 'shiver', put: { bristle: [1.2, 1.6] } }]),
    ...when(!has(s, 'silent'), ['button', 'BYE, PIP! I WON!', { cam: [8, 2.6, 21, 12, 3.4, 34, 0.3, 0, 0.6, 34] }]),
    ...when(has(s, 'sable-spared'), ['sable', 'I said that I would go after them.', { shot: 'two', do: 'bow', put: { sable: [1.4, 1.8] }, hero: 'nod' }]),
    ...(has(s, 'spoke') ? [['marrow', 'That little one had a hammock. Like in the book.', { shot: 'close', do: 'look', put: { marrow: [-1, 1.7] } }], ['marrow', 'It waved at me.', { shot: 'close', do: 'down' }]] as Beat[] : has(s, 'helped') ? [['dov', 'I ought to lock you up. I\'ve nowhere to put you. Go and light the blessed lantern.', { shot: 'close', do: 'angry', put: { dov: [-1, 1.7] } }]] as Beat[] : [['bristle', 'You could have said something. You had it in your paws.', { shot: 'close', do: 'away' }], ['bristle', 'I\'ll be civil to you by spring, I expect.', { shot: 'close', do: 'sad' }]] as Beat[])] },
  { id: 'kindle', goal: 'Light the Fifth Lantern', do: 'kindle' },
  { id: 'choose', goal: 'Set the lantern\'s shutters', do: 'choose' },
  { id: 'glow', goal: '', do: 'scene', scene: (s) => [
    { show: { cam: [-34, 9, -48, -10, 3, -14, 0.9, 0.1, 0.7, 50], secs: 4.4 } },
    { show: { shot: 'wide', put: { pip: [-1.8, 2.4], quince: [2.2, 2.8], tansy: [0.4, 4.2] }, also: { pip: 'dance', quince: 'dance', tansy: 'up' }, hero: 'up', secs: 3 } },
    ['flicker', 'It\'s pretty, isn\'t it. Everybody says so.', { shot: 'moth', do: 'up' }],
    { show: { shot: 'moth', also: { flicker: 'catch' }, secs: 2.4, sfx: 'lint' } },
    { show: { shot: 'moth', also: { flicker: 'offer' }, secs: 2.4, sfx: 'cloth' } },
    { ask: [
      { label: 'Offer her your scarf', flag: 'scarf', do: 'offer', then: [['flicker', 'I\'m not cold.', { shot: 'moth', do: 'away' }], { show: { shot: 'two', also: { flicker: 'lean' }, hero: 'sit', secs: 2.6 } }] },
      { label: 'Look at the paper in her hands', flag: 'saw-paper', do: 'tilt', then: [['flicker', 'It\'s a boat. You put one in each. You let it go where there\'s water.', { shot: 'moth', do: 'offer' }], ['flicker', 'It\'s nothing. It\'s a thing we do. Leave it.', { shot: 'moth', do: 'away', hero: 'sad' }]] }] },
    ['flicker', flames(s, 'ember') > flames(s, 'blaze') ? 'You keep setting them low. You don\'t even know why, do you? ...Don\'t stop.' : 'You keep setting them bright. No, it\'s fine. I\'ve just got a headache. I\'ve had it since the meadow.', { shot: 'moth', do: 'none', put: { tansy: [0.5, 1.3], quince: [3.2, 3.6] } }],
    ['tansy', 'Wick, dear. When we were small, and it snowed. Did the moths ever come back, after?', { shot: 'close', do: 'wring' }],
    { show: { shot: 'hero', hero: 'tilt', secs: 1.6 } },
    ['tansy', 'No. Never mind. Go and dance.', { shot: 'close', do: 'away' }],
    // Every lamp there is, and one that is not.
    { show: { cam: [-6, 13, -20, 11, 9, 70, 0.7, 0.25, 1, 44], secs: 5 } },
    { show: { shot: 'moth', also: { flicker: 'away' }, hero: 'look', secs: 2 } }] },
  { id: 'boat', goal: 'Ask Captain Bristle about a boat', do: 'talk', npcs: ['bristle'], scenes: { bristle: (s) => [
    ['bristle', has(s, 'silent') ? 'Take my old rowing boat. Don\'t thank me.' : 'Take my old rowing boat. She floats, mostly.', { shot: 'two', do: 'offer', hero: 'tilt', sfx: 'strap' }],
    { show: { cam: [5.4, 1.5, 11.2, 12.6, 1.9, 30, 0.06, 0, 0.08, 50], also: { bristle: 'seaward' }, hero: 'up', secs: 2.6 } },
    ['bristle', 'Saltwhisker Mount Lamp.', { cam: [5.6, 2.9, 9.4, 12, 9, 60, 0.12, 0.02, 0.2, 40], do: 'seaward', hero: 'look', secs: 4 }],
    ['bristle', 'Nobody\'s climbed that in my time. Something still does.', { shot: 'close', do: 'none', hero: 'up', secs: 4.4 }],
    { show: { shot: 'two', hero: 'offer', also: { bristle: 'shake' }, secs: 1.6 } },
    { show: { shot: 'back', also: { bristle: 'away' }, hero: 'look', secs: 2.2 } }] } },
  { id: 'sail', goal: 'Take the rowing boat to Saltwhisker Mount Lamp', do: 'cross', ...STEP_OFF },
  { id: 'climb', goal: 'Climb to the lamp', do: 'climb' },
  { id: 'free', goal: 'The islands are yours to walk', do: 'free' },
];

export const STEPS: Record<RegionId, readonly Step[]> = { meadow: MEADOW, amberwood: AMBERWOOD, hollows: HOLLOWS, lowtide: LOWTIDE, harbour: HARBOUR };
/** What the steps were called when saves only kept their number. */
export const FIRST_STEPS: Record<RegionId, readonly string[]> = {
  meadow: ['wake', 'tansy', 'camps', 'kindle', 'choose', 'snow', 'marrow', 'free'], amberwood: ['arrive', 'jam', 'trail', 'chase', 'camps', 'kindle', 'choose', 'son', 'free'],
  hollows: ['arrive', 'listen', 'who', 'ros', 'camps', 'sable', 'kindle', 'choose', 'snow', 'free'], lowtide: ['arrive', 'bristle', 'pages', 'boiler', 'kindle', 'choose', 'ledger', 'free'],
  harbour: ['arrive', 'hear', 'vote', 'hold', 'after', 'camps', 'kindle', 'choose', 'end', 'free'],
};

/** The harbour as it was numbered in version 2, before there was a mountain. */
export const SECOND_HARBOUR = ['arrive', 'hear', 'pipgame', 'seek', 'button', 'vote', 'hold', 'after', 'camps', 'kindle', 'choose', 'end', 'free'];
/** And in version 3, when the boat came before the harbour lantern. */
export const THIRD_HARBOUR = ['arrive', 'hear', 'pipgame', 'seek', 'button', 'vote', 'hold', 'after', 'boat', 'sail', 'kindle', 'choose', 'end', 'free'];
/** Whoever had not lit the harbour lantern goes to it, and whoever had goes to the boat. */
export const NOW: Record<string, string> = { 'harbour:camps': 'kindle', 'harbour:boat': 'kindle', 'harbour:sail': 'kindle', 'harbour:end': 'glow', 'harbour:free': 'boat' };

// ---------------------------------------------------------------- the choice

export const LANTERN_NAMES: Record<RegionId, string> = { meadow: 'First Lantern', amberwood: 'Second Lantern', hollows: 'Third Lantern', lowtide: 'Fourth Lantern', harbour: 'Fifth Lantern' };
/** In the fight for the First Lantern. He is flat on his back, and she comes out of nowhere. */
export const RESCUE: Scene = () => [
  { show: { shot: 'high', hero: 'sprawl', secs: 2, sfx: 'land' } },
  { show: { shot: 'wide', hero: 'sprawl', secs: 2.2, sfx: 'yowl' } },
  { act: 'rescue' },
  { show: { shot: 'high', hero: 'sprawl', secs: 1.5, sfx: 'rustle' } },
  ['flicker', 'OI! Wool! Leave him ALONE!', { shot: 'moth', do: 'angry', hero: 'sprawl' }],
  ['flicker', 'Good. You\'re still in one piece.', { shot: 'high', do: 'lean', hero: 'sit' }],
  ['flicker', 'They can\'t see a thing. Hit them!', { shot: 'moth', do: 'point', hero: 'startle' }]];
/** Said as soon as the lantern is burning and there is nobody left to be afraid of. She has already told him he is in one piece. */
export const FRIENDS: Scene = () => [
  { show: { shot: 'moth', hero: 'up', secs: 1.8, sfx: 'rustle' } },
  ['flicker', 'I don\'t rescue people. That was a one-off.', { shot: 'moth', do: 'proud', hero: 'tilt' }],
  ['flicker', 'You were nearly a rug.', { shot: 'two', do: 'startle', hero: 'startle' }],
  { ask: [
    { label: 'Offer your paw', do: 'offer', then: [['flicker', 'Oh. Nobody does that. Right. Shake.', { shot: 'two', do: 'offer', hero: 'offer' }]] },
    { label: 'Bow', do: 'bow', then: [['flicker', 'Get up. People will think I\'m somebody.', { shot: 'moth', do: 'cover', hero: 'bow' }]] },
    { label: 'Fall over', do: 'sprawl', then: [['flicker', 'AGAIN? I only just got you up!', { shot: 'two', do: 'angry', hero: 'sprawl', sfx: 'land' }]] }] },
  ['flicker', 'I\'m Flicker. I don\'t do candles, lamps or mornings.', { shot: 'moth', do: 'proud', hero: 'nod' }],
  ['flicker', 'I do dust, though. And you get hit a lot.', { shot: 'two', do: 'shrug', hero: 'shrug' }],
  ['flicker', 'So that\'s us, then. Best friends. I\'ve decided.', { shot: 'two', do: 'hop', hero: 'hop', secs: 3.4 }],
  { act: 'join' }];
export const CHOOSE: Scene = (s) => [
  { show: { shot: 'low', hero: 'up', secs: s.lanterns[s.region] ? 1.4 : 2.6, sfx: 'ember' } },
  { show: { shot: 'back', hero: 'reach', secs: 1.4, sfx: 'strap' } },
  { ask: [
    { label: 'Blaze: open the shutters wide', note: 'Your blade grows hotter. Cleared camps stay clear. Marrow\'s prices drop.', act: 'blaze', do: 'reach' },
    { label: 'Ember: leave them half closed', note: `${beside(s) ? 'Flicker is quicker. ' : 'Small things in the grass approve. '}Dartmoths stay calm and hidden doors open. The road is rougher after dark.`, act: 'ember', do: 'offer' }] }];
export const CHOSEN: Record<'blaze' | 'ember', Scene> = {
  blaze: (s) => [{ show: { shot: 'low', hero: 'reach', secs: 1.8, sfx: 'strap' } }, { show: { shot: 'high', hero: 'proud', secs: 3 } }, ...when(beside(s), ['flicker', 'Ow. No, carry on. I\'ll just be behind you. In your shadow. For ever.', { shot: 'moth', do: 'cover' }])],
  ember: (s) => [{ show: { shot: 'low', hero: 'reach', secs: 1.8, sfx: 'strap' } }, { show: { shot: 'high', hero: 'sit', secs: 3 } }, ...when(beside(s), ['flicker', 'Oh. That\'s... huh. I can nearly look at that.', { shot: 'moth', do: 'up' }])],
};

// ---------------------------------------------------------------- one job per lantern, and it depends on the light

export interface Job { npc: NpcId; goal: string; spots: readonly string[]; petals: number; ask: Beat[]; wait: Beat[]; done: Beat[] }
export const JOBS: Record<RegionId, Record<'blaze' | 'ember', Job>> = {
  meadow: {
    blaze: { npc: 'tansy', goal: 'Collect lamp wicks from the old camps', spots: ['m-wick1', 'm-wick2', 'm-wick3'], petals: 24,
      ask: [['tansy', 'If there\'s to be a festival there must be lamps, and there are no wicks. Yes, I know. Your name. Hush.'], ['tansy', 'There were three in the camps. Lint Hollow, the Warren and the Chapel.']], wait: [['tansy', 'Three wicks, dear. The camps, not the pockets.']], done: [['tansy', 'Look at them, all in a row. You could read by it at midnight. I don\'t know why you\'d want midnight to be read by, but there it is.']] },
    ember: { npc: 'moss', goal: 'Pick moonwort where the light is low', spots: ['m-herb1', 'm-herb2', 'm-herb3'], petals: 24,
      ask: [['moss', 'You see me? Good. Most cats walk past and say "what a nice stump".'], ['moss', 'Moonwort only opens when the light is low. It is good for burns. We have a lot of burns. Three sprigs?']], wait: [['moss', 'It looks like a small silver spoon. It is not a spoon. I have been brought spoons.']], done: [['moss', 'This will do for six of us. Seven, if the seventh is brave.'], { show: { shot: 'hero', hero: 'tilt', secs: 1.6 } }] },
  },
  amberwood: {
    blaze: { npc: 'marrow', goal: 'Bring Marrow three bars of iron', spots: ['a-iron1', 'a-iron2', 'a-iron3'], petals: 28,
      ask: [['marrow', 'With light like that I can work nights. I\'ve no iron. There\'s some at the orchard, the kiln, and a dropped load up north.']], wait: [['marrow', 'Three bars. Heavy ones.']], done: [['marrow', 'That\'s shutters for every house on the square. They\'ll sleep.'], ['marrow', 'And that\'s a toy horse. I had some left over. Don\'t look at it.', { shot: 'close', do: 'away' }]] },
    ember: { npc: 'moss', goal: 'Find the three small bells', spots: ['a-bell1', 'a-bell2', 'a-bell3'], petals: 28,
      ask: [['moss', 'There was a game here once. Bells in the trees, and you had to find them in the dark, by ear. Kittens and ours together.'], ['moss', 'Nobody took the bells in. I should like them back before they rust.']], wait: [['moss', 'Three. They ring when they think nobody is there.']], done: [['moss', 'This one has a name scratched inside. T, A, M.', { shot: 'close', do: 'down' }], ['moss', 'Take that one to the blacksmith, some day. Not today.', { shot: 'over', do: 'offer' }], { act: 'tam-bell' }] },
  },
  hollows: {
    blaze: { npc: 'ros', goal: 'Find what Ros lost', spots: ['h-key1', 'h-key2', 'h-key3'], petals: 32,
      ask: [['ros', 'We can go home, now there\'s light. But we dropped things, running. A boot, a blanket and a tin spoon. The spoon\'s the one he cries for.']], wait: [['ros', 'Rootknot, the house, and somewhere up north-east. We ran in circles.']], done: [['ros', 'He\'s asleep. First time in weeks, with every lamp lit. Thank you.']] },
    ember: { npc: 'moss', goal: 'Gather night seed', spots: ['h-seed1', 'h-seed2', 'h-seed3'], petals: 32,
      ask: [['moss', 'Night seed will not sprout under a bright lantern. This wood has had none for three hundred years. Will you?']], wait: [['moss', 'Round the edges, where it is darkest. It smells of rain.']], done: [['moss', 'In a year there will be flowers here that no cat alive has seen.'], ['moss', 'You will have to come at night. That is rather the point of them.']] },
  },
  lowtide: {
    blaze: { npc: 'bristle', goal: 'Find three coils of rope', spots: ['l-net1', 'l-net2', 'l-net3'], petals: 36,
      ask: [['bristle', 'I can see my own rigging for once, and it\'s a disgrace. Three coils of rope washed about somewhere. One\'s on the wreck.']], wait: [['bristle', 'Rope. Long, thin, wet. Mind the tide.']], done: [['bristle', 'That\'ll hold a ship. Not saying which ship.']] },
    ember: { npc: 'moss', goal: 'Uncover the old channel markers', spots: ['l-lamp1', 'l-lamp2', 'l-lamp3'], petals: 36,
      ask: [['moss', 'There are stones out there that glow, but only in the dark. Our boats steered by them. The sand has covered three.']], wait: [['moss', 'West shore, middle, and east of the wreck. The tide does not care that you are helping.']], done: [{ show: { cam: [-30, 4, -6, -14, 0.5, 44, 0.4, 0, 0.5, 44], secs: 3 } }, ['moss', 'Somebody will use that. Not me. I get seasick.']] },
  },
  harbour: {
    blaze: { npc: 'dov', goal: 'Bring oil for the quay lamps', spots: ['b-crate1', 'b-crate2', 'b-crate3'], petals: 40,
      ask: [['dov', 'If the lamps stay lit all night, nobody will ask me for another vote. I need oil. Three crates: the Ropewalk, the Salt Pans, and one the carter dropped to the east.']], wait: [['dov', 'Three crates. Keep them away from Marrow until he\'s calmer.']], done: [['dov', 'Every lamp on the quay. You can see right to the bottom of the harbour. I rather wish I couldn\'t.']] },
    ember: { npc: 'moss', goal: 'Find the torn sail silk', spots: ['b-silk1', 'b-silk2', 'b-silk3'], petals: 40,
      ask: [['moss', 'They left in a hurry, and pieces of the sail tore off. It is not cloth. It is given, when somebody dies. One does not leave it lying about.']], wait: [['moss', 'Pale green. The wind took it west, and east along the shore, and up by the ropes.']], done: [{ show: { shot: 'close', on: 'moss', also: { moss: 'down' }, secs: 2.4 } }, ['moss', 'Ashwing. Lull. Little Bee.', { shot: 'close', do: 'bow' }], ['moss', 'Thank you. That is them home.']] },
  },
};

// ---------------------------------------------------------------- what people say when there is nothing to do

const pick = (s: StoryState, blaze: string, ember: string, dark: string) => (s.lanterns[s.region]?.now === 'blaze' ? blaze : s.lanterns[s.region] ? ember : dark);
export const IDLE: Partial<Record<NpcId, Scene>> = {
  tansy: (s) => [['tansy', s.region === 'harbour' ? pick(s, 'I danced a little. My feet remembered it. I wish the rest of me did.', 'I can sit out in this light. I keep nearly remembering a song.', 'I keep thinking about the wings.') : s.region === 'hollows' ? 'You lie down, and you wave your arms, and it makes wings. We all did it. Everybody\'s children did it.' : pick(s, 'Not a shadow anywhere. I keep looking for mine.', 'It\'s a comfortable sort of light. You could fall asleep in it.', 'Six camps, dear. They won\'t sweep themselves. I\'ve tried asking.')]],
  marrow: (s) => [['marrow', s.region === 'hollows' ? pick(s, 'I said nobody goes in there. I\'m not in. I\'m at the edge.', 'I can see my own road from here. That\'s near enough.', 'I hum while I work. The trees hum it back wrong.') : s.region === 'lowtide' ? pick(s, 'Salt eats iron. I\'ll not be short of work.', 'I keep my back to the water. It doesn\'t mind.', 'Sand in the bellows. Sand in the soup.') : pick(s, 'That\'s a proper light. You could leave a door open under that. I don\'t. But you could.', 'Half a light\'s half a job. Still. The forge looks well in it.', 'Hold your swing before you let it go. Anything with a lid will learn some manners.')], ...(has(s, 'tam-bell') ? [{ show: { shot: 'hero', hero: 'down', secs: 1.6 } }] as Beat[] : [])],
  quince: (s) => [['quince', pick(s, 'I\'ve put twelve jars out to cool and gone to bed. The luxury of it.', 'I left one jar on the sill last night. By accident. It was empty in the morning, and washed.', 'Jam, dear. Under everything, in the end, it\'s about jam.')]],
  bristle: (s) => [['bristle', pick(s, 'Lovely bright night. Ruins my line of work.', 'Now that\'s a smuggler\'s lantern. You\'ve an eye for it.', 'Tide\'s out for a minute. Don\'t stand there looking at it.')]],
  pip: (s) => [['pip', pick(s, 'I\'m not scared of anything now! I sleep with the light ON.', 'I saw a moth on our roof and I waved and it WAVED BACK. Don\'t tell Mrs Quince.', s.region === 'harbour' ? 'They won\'t let me vote. I\'d have voted beans.' : 'Is it true you came out of a lantern? Was it good in there?')]],
  dov: (s) => [['dov', pick(s, 'Quiet night. I\'ve written "quiet night" in the book. First time since autumn.', 'It\'s dim, and there are things flying about in it, and nobody has been hurt. I don\'t know what column that goes in.', 'You see my trouble.')]],
  ros: (s) => [['ros', pick(s, 'I can see the door from here. I can see all of it.', 'It\'s enough light to come home to. We leave a saucer out. I don\'t know why. It felt rude not to.', 'It\'s hungry. I keep telling people. It isn\'t wicked, it\'s hungry.')]],
  moss: () => [['moss', 'Petals for dust. Dust for petals. I do not take buttons any more.']],
  sable: () => [], flicker: () => [],
};

/** What they say once it has started to come down grey. None of them will look at it. */
export const AFTER: Partial<Record<NpcId, string>> = {
  tansy: 'It gets in the tea. I put a saucer over mine.', marrow: 'Swept that step twice. It comes back.', quince: 'Keep the lids on, dear. That\'s all. Keep the lids on.', bristle: 'Mind your feet. I\'m minding mine.',
  pip: 'Mrs Quince says we\'re not to catch it any more.', dov: 'I left the page empty. I didn\'t know the word.', ros: 'He asked me what it was. I said, eat your supper.',
};

/** Said on the move, without stopping the game. */
export const BARKS: Record<string, [Who, string]> = {
  shield: ['*', 'The lid stops light swings. Hold {attack} until the blade glints, then let go.'],
  answers: ['*', 'Blue:\u00a0{parry} Green:\u00a0{jump} Pink:\u00a0{dodge}'],
  'parry-early': ['*', 'Too soon. Parry when it chimes.'],
  lid: ['*', 'Lid off. Now it is just a kettle.'],
  hides: ['flicker', 'People. They don\'t like moths. I was never here.'],
  back: ['flicker', 'Has he gone? He looks like a wardrobe with opinions.'],
  'first-moth': ['flicker', 'You didn\'t... No. It was going for you. I saw.'],
  'more-moths': ['flicker', 'That\'s another one. I\'m not counting. I\'m just saying.'],
  tide: ['flicker', 'Water! It\'s coming back! Why is it coming back?'],
  swept: ['flicker', 'It just picked you up and MOVED you.'],
  'sable-help': ['sable', 'I said I would not forget your face.'],
  calm: ['flicker', 'See? They\'re not doing anything. They\'re just out for the evening.'],
  taunt1: ['flicker', 'You can\'t catch me, I\'ve had eleven jars of... no, wait, that\'s worse.'],
  taunt2: ['flicker', 'Leave off! It was mostly the lids!'],
  taunt3: ['flicker', 'How are you FAST? You\'re carrying a door!'],
  taunt4: ['flicker', 'I\'m getting a stitch. Do wings get a stitch?'],
  petals: ['*', 'Moon petals. Marrow takes them. So does anyone with sense.'],
  'yarn-start': ['tansy', 'Get behind it, dear! Behind! It only goes one way!'],
  'yarn-lost': ['tansy', 'Never mind! There\'s always another end to it!'],
  'jar-start': ['quince', 'Slowly round the corners! It\'s jam, not a parade!'],
  'jar-broke': ['quince', 'I HEARD that!'],
  'jars-gone': ['quince', 'All of them? Come back here, then. I\'ll find you some more.'],
  'jars-more': ['quince', 'These are from my own shelf. Walk like it.'],
  'jar-marrow': ['marrow', 'Plum. She remembered. Leave it on the anvil. ...Thanks.'],
  'jar-barn': ['*', 'One for the barn step. The door is bolted twice, and somebody inside says "Is it a moth?"'],
  'jar-pip': ['pip', 'JAM! It\'s the jam cat!'],
  kid1: ['flicker', 'That\'s one. Hello, you. Slowly, Wick. Slowly is good.'],
  kid2: ['flicker', 'Two. She says you smell like toast.'],
  kid3: ['flicker', 'That\'s all three. North road. Don\'t gallop. I\'m begging you.'],
  'kids-scared': ['flicker', 'You frightened them! Stand still a moment. They\'ll come back.'],
  'bells-start': ['bristle', 'Red, yellow, green, blue. Ring them the way I hum them. No hurry.'],
  'bells-1': ['bristle', 'That\'s the first call. "Are you there?" Now the second.'],
  'bells-2': ['bristle', '"Is it tonight?" One more. It\'s the long one.'],
  'bells-done': ['bristle', '"Come home." That\'s it. That\'s the whole of it.'],
  'bells-wrong': ['bristle', 'Not that one, love. The one that\'s glowing.'],
  'seek-pip': ['pip', 'NO FAIR! I was a barrel!'],
  'seek-two': ['*', 'A kitten falls out of a coil of rope, laughing too hard to speak.'],
  'seek-three': ['*', 'Two ears, a tail and a whole lot of giggling.'],
  'seek-button': ['flicker', 'Wick. That one isn\'t a kitten.'],
};
