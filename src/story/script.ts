import type { BossId, NpcId } from '../data/regions';
import type { RegionId, Spawn } from '../data/world';
import { flames, type StoryState } from './state';

export type Who = NpcId | '*';
export interface Option { label: string; note?: string; flag?: string; act?: string; then?: Beat[] }
export type Beat = [Who, string] | { ask: Option[] } | { act: string };
export type Scene = (s: StoryState) => Beat[];

export const NAMES: Record<Who, string> = { '*': '', tansy: 'Old Tansy', marrow: 'Marrow', quince: 'Mrs Quince', bristle: 'Captain Bristle', pip: 'Pip', dov: 'Harbourmaster Dov', ros: 'Ros', moss: 'Moss', sable: 'Sable', flicker: 'Flicker' };

interface Base { id: string; goal: string; }
export type Step = Base & (
  | { do: 'scene'; scene: Scene }
  | { do: 'talk'; npcs: readonly NpcId[]; scenes: Partial<Record<NpcId, Scene>> }
  | { do: 'camps'; camps: readonly string[] }
  | { do: 'take'; spots: readonly string[]; scenes: Record<string, Scene> }
  | { do: 'listen'; scenes: Record<string, Scene> }
  | { do: 'chase'; scene: Scene }
  | { do: 'boss'; boss: BossId; x: number; z: number; before: Scene; after: Scene }
  | { do: 'hold'; x: number; z: number; r: number; secs: number; waves: readonly { at: number; foes: readonly Spawn[] }[] }
  | { do: 'kindle' } | { do: 'choose' } | { do: 'free' });

const say = (...b: Beat[]): Scene => () => b;
const f = (type: Spawn['type'], x: number, z: number): Spawn => ({ type, x, z });
const has = (s: StoryState, k: string) => s.flags[k] === true;

// ---------------------------------------------------------------- chapter 1

const MEADOW: Step[] = [
  { id: 'wake', goal: '', do: 'scene', scene: say(
    ['*', 'It is dark, and it smells of old wax.'],
    ['*', 'You are curled up in something iron. There is soot on your nose. You have the feeling of having slept through something important.'],
    ['*', 'You push. A small door, shut for a very long time, opens.'],
    ['*', 'You have climbed out of the First Lantern. The soot inside is still warm, in exactly the shape of a cat.']) },
  { id: 'tansy', goal: 'Talk to the old cat staring at you', do: 'talk', npcs: ['tansy'], scenes: { tansy: say(
    ['tansy', 'Don\'t mind me. I only came to dust it.'],
    ['tansy', 'Sixty years I have dusted that lantern, and not once has it had a cat in it.'],
    { ask: [{ label: 'Point at the lantern', then: [['tansy', 'Out, yes. All nine. They went last winter, one after another, like somebody walking through a house turning off the lamps.']] }, { label: 'Point at the sword', then: [['tansy', 'That was leaning on the door. I took it for a gate.']] }, { label: 'Clean your ear', then: [['tansy', 'Good. A sensible cat. We may yet get somewhere.']] }] },
    ['tansy', 'It won\'t catch while the lint is camped round it. The dark blows into whatever it finds, you see. Wool. Kettles. My second-best teapot.'],
    ['tansy', 'You\'ve a sword and a wick of white on your chest. I shall call you Wick. Clear the camps, Wick, and we\'ll see if she lights.']) } },
  { id: 'camps', goal: 'Clear the camps around the lantern', do: 'camps', camps: ['lint', 'warren', 'unravel', 'chapel', 'kettle', 'circle'] },
  { id: 'kindle', goal: 'Return to the First Lantern and relight it', do: 'kindle' },
  { id: 'choose', goal: 'Set the lantern\'s shutters', do: 'choose' },
  { id: 'snow', goal: 'Join the celebration. Talk to Old Tansy', do: 'talk', npcs: ['tansy'], scenes: { tansy: (s) => [
    ['tansy', 'Look at it! Oh, look at it. Do you know, I couldn\'t have told you the colour.'],
    ['*', 'Something soft lands on your nose. It is grey, and faintly warm.'],
    ['tansy', 'Warm snow! That\'s luck, that is. It always fell when the lanterns were lit. We used to catch it on our tongues.'],
    ['tansy', 'There\'s a story to it. The Queen gave us the lanterns, and the sky was so pleased that it cried. That\'s how my mother told it.'],
    { ask: [{ label: 'Catch one on your tongue', flag: 'ate-snow', then: [['*', 'It tastes of dust and wool, and very slightly of someone\'s house.'], ['tansy', 'There! Now you\'ll have a good year.']] }, { label: 'Brush it off your nose', then: [['*', 'It leaves a silver smear on your paw that will not quite come off.'], ['tansy', 'Suit yourself. More for the rest of us.']] }] },
    ...(s.lanterns.meadow?.now === 'ember' ? [['tansy', 'You\'ve set her low. My eyes thank you. Marrow will have something to say.']] as Beat[] : [['tansy', 'And so bright! You can see clear to the cliff. Not a shadow left to trip on.']] as Beat[]),
  ] } },
  { id: 'marrow', goal: 'Talk to the big cat with the hammer', do: 'talk', npcs: ['marrow'], scenes: { marrow: (s) => [
    ['marrow', 'You\'re the one that lit it. Smaller than I\'d heard.'],
    ['marrow', 'Marrow. I keep the forge at Amberwood. I walked all night because I saw the sky change.'],
    ...(s.lanterns.meadow?.now === 'ember' ? [['marrow', 'You\'ve got the shutters half closed. That lets things in. You\'ll learn.']] as Beat[] : [['marrow', 'Shutters wide. Good. That\'s how you do it. Leave them nowhere to stand.']] as Beat[]),
    { ask: [{ label: 'Tilt your head: leave who?', then: [['marrow', 'Moths.'], ['*', 'He says it the way other cats say "fire".']] }, { label: 'Look at his hammer', then: [['marrow', 'It\'s for horseshoes. We\'ve no horses.']] }] },
    ['marrow', 'We\'ve a second lantern, out past the village, dead as this was. And something in our rafters at night, taking the jam.'],
    ['marrow', 'Road\'s to the east, past the cliff. Bring that gate you call a sword.']] } },
  { id: 'free', goal: 'Take the road to Amberwood', do: 'free' },
];

// ---------------------------------------------------------------- chapter 2

const AMBERWOOD: Step[] = [
  { id: 'arrive', goal: '', do: 'scene', scene: say(
    ['*', 'Amberwood. Every window has a candle in it, and every door has two bolts.'],
    ['*', 'Somebody has written NO MOTHS on the well. Somebody else has corrected the spelling.']) },
  { id: 'jam', goal: 'Ask Mrs Quince about the jam', do: 'talk', npcs: ['quince'], scenes: { quince: say(
    ['quince', 'Eleven jars. Eleven! The good plum, too. It left the marmalade, so we know it\'s got taste.'],
    ['quince', 'Marrow says it\'s a moth. I say a moth would take the wool. Whatever it is, it\'s sticky, and it wasn\'t careful.'],
    ['quince', 'Follow the mess, dear. And if you find it, I\'d like the jars back. The jars are the expensive part.']) } },
  { id: 'trail', goal: 'Follow the jam', do: 'take', spots: ['jam1', 'jam2', 'jam3'], scenes: {
    jam1: say(['*', 'Plum. A very small handprint, with too many fingers. No, four fingers and a wing.']),
    jam2: say(['*', 'Someone sat here to eat. They folded the wax paper into a tiny boat afterwards.']),
    jam3: say(['*', 'The trail goes straight up the side of the barn. In the rafters, something says "Oh, no" very quietly.']) } },
  { id: 'chase', goal: 'Catch the thief', do: 'chase', scene: say(
    ['flicker', 'All right! All right. Paws where I can see them. I surrender. It was me. It was delicious.'],
    ['*', 'It is a moth, about the size of a loaf. She has jam on her chin and is trying to look taller.'],
    ['flicker', 'Is this the part where you squash me? Only I\'d want to finish the jar.'],
    ['marrow', 'Hold it there, Wick. Don\'t let it past you.'],
    ['*', 'Marrow has come round the forge with the hammer. His hands are quite steady.'],
    { ask: [
      { label: 'Stand between them', note: 'Marrow will remember', flag: 'stood', then: [['marrow', 'Move.'], ['*', 'You do not move. You are not very tall. It takes him a long time to put the hammer down.'], ['marrow', 'One night it\'ll cost you something. Then you\'ll know. On your own head, Wick.'], ['flicker', 'You didn\'t have to do that. Why did you do that?']] },
      { label: 'Step aside', note: 'Flicker will remember', flag: 'aside', then: [['*', 'You step aside. Marrow lifts the hammer. He looks at the jam on her chin for a while.'], ['marrow', 'It\'s only a little one.'], ['marrow', 'Take it out of my village. If I see it again I won\'t stop to look at it.'], ['flicker', 'Well. Thanks for nothing, whiskers. I\'m coming with you anyway. He knows where the barn is.']] }] },
    ['flicker', 'I\'m Flicker. I don\'t do candles, I don\'t do lamps and I don\'t do mornings. But I know a trick, and you look like someone who gets hit a lot.'],
    { act: 'join' },
    ['*', 'Flicker has joined you. DAZZLE throws dust in the eyes of everything near your target and stops their attacks.']) },
  { id: 'camps', goal: 'Clear the orchard and the kiln', do: 'camps', camps: ['orchard', 'kiln'] },
  { id: 'kindle', goal: 'Light the Second Lantern', do: 'kindle' },
  { id: 'choose', goal: 'Set the lantern\'s shutters', do: 'choose' },
  { id: 'son', goal: 'Talk to Marrow at the forge', do: 'talk', npcs: ['marrow'], scenes: { marrow: (s) => [
    ['marrow', s.lanterns.amberwood?.now === 'blaze' ? 'I could see to shoe a flea out there. Thank you.' : 'You\'ve left it low again. I can hardly see my own yard.'],
    ['*', 'There is a small bed in the back of the forge. It is made. It has been made for a long time.'],
    ['marrow', 'Tam. He was nine. He used to go out after dark. Said he had friends in the wood.'],
    ['marrow', 'One night the moths came in a cloud, straight past here, hundreds of them, all going the same way. He ran out to see. He didn\'t come back.'],
    { ask: [{ label: 'Sit down next to him', flag: 'sat', then: [['*', 'You sit. Neither of you says anything. After a while he goes back to work, but quieter.']] }, { label: 'Look at Flicker', then: [['flicker', 'All going the same way? Towards what?'], ['marrow', 'Does it matter?'], ['flicker', '...No. I suppose not. Sorry about your boy.']] }] },
    ['marrow', 'There\'s a third lantern in the deep wood. Nobody goes there. The trees talk.'],
    ['marrow', 'And if you\'ve petals to spend, I\'ve an edge to put on that gate.'] ] } },
  { id: 'free', goal: 'Take the path into the deep wood', do: 'free' },
];

// ---------------------------------------------------------------- chapter 3

const HOLLOWS: Step[] = [
  { id: 'arrive', goal: '', do: 'scene', scene: say(
    ['flicker', 'Oh, I don\'t like this. I mean I love it, it\'s dark. But it\'s listening.'],
    ['*', 'The old trees here are hollow. When the wind drops, they repeat things.'],
    ['flicker', 'You have to stand still or they get shy. Can you do that? Stand still? Has anyone ever seen you do it?']) },
  { id: 'listen', goal: 'Stand still beside the old trees', do: 'listen', scenes: {
    ear1: say(['*', 'A cat\'s voice, laughing: "Hold the lamp higher, they come right down! Look, look, it\'s snowing!"'], ['*', 'Another cat: "In July?"'], ['flicker', '...Next tree. Come on.']),
    ear2: say(['*', 'A herald, reading aloud: "By the love of Queen Solenne, no kitten of these islands shall fear the dark again. Nine lights She gives us, and She asks for nothing."'], ['*', 'A smaller voice, beside him: "She asked me to leave the last line out."']),
    ear3: say(['*', 'A dry, papery voice: "They used to leave a door open for us. A saucer, sometimes. I keep going back to look at the door."'], ['flicker', 'That\'s moth. Old moth, my gran talked like that.'], ['*', 'You look at her.'], ['flicker', 'Cats and moths, sharing saucers? Trees get things wrong. They\'re trees.']),
    ear4: say(['*', 'A kitten and somebody else, whispering: "Your turn. Count to twenty. No wings, that\'s cheating, Tam."'], ['*', 'The tree says "Tam" three more times, each quieter than the last.'], ['flicker', 'That\'s the blacksmith\'s boy.'], ['flicker', 'He really did have friends in the wood.']) } },
  { id: 'who', goal: '', do: 'scene', scene: say(
    ['flicker', 'So. The herald says the lights were a present. The old moth says somebody shut a door. And a cat thinks it snows in July.'],
    ['flicker', 'They can\'t all be right. Who do you believe?'],
    { ask: [{ label: 'The herald', flag: 'believe-queen', then: [['flicker', 'You would. You people love a queen.']] }, { label: 'The old moth', flag: 'believe-moths', then: [['flicker', 'Huh. Don\'t say that in front of the blacksmith.']] }, { label: 'Nobody yet', flag: 'believe-none', then: [['flicker', 'That\'s the first clever thing you\'ve not said all day.']] }] },
    ['*', 'Somewhere to the west, someone is calling a name, over and over, outside a house with no lights in it.']) },
  { id: 'ros', goal: 'Find whoever is calling, in the west', do: 'talk', npcs: ['ros'], scenes: { ros: say(
    ['ros', 'Don\'t go in! It\'s in there. It came in when the lantern died.'],
    ['ros', 'It isn\'t a beast. It\'s just dark. It sat down in my kitchen and the kettle got up and walked. It\'s so cold, and it\'s so... I know how this sounds. It\'s hungry.'],
    ['ros', 'We got out. The Hobbs across the brook didn\'t. We waited for a light and none came.'],
    ['flicker', 'It\'s never been in houses before. It was never this close.'],
    ['ros', 'What would a moth know about it?'],
    ['flicker', '...Nothing. Nothing at all.']) } },
  { id: 'camps', goal: 'Take back the Dark House', do: 'camps', camps: ['doorstep'] },
  { id: 'sable', goal: 'Somebody is guarding the road north', do: 'boss', boss: 'sable', x: 0, z: 50,
    before: say(
      ['sable', 'That is far enough.'],
      ['*', 'A knight, taller than any cat, in a coat of pale scales. No. They are wings.'],
      ['sable', 'I have stood on this road for forty nights so that the slow ones could get past. I am very tired. Please go home.'],
      ['*', 'She sees Flicker, and for a moment she forgets to hold her sword up.'],
      ['sable', 'You. Does he know you are here?'],
      ['flicker', 'You\'ve got me mixed up with someone else.'],
      ['sable', '...As you say. Then I am sorry, little cat. There is a lantern behind you, and you smell of oil.']),
    after: say(
      ['*', 'She goes down on one knee and stays there. Grey dust is coming off her in the wind.'],
      ['sable', 'Do it before the light gets here. It is kinder.'],
      { ask: [
        { label: 'Lower the sword', note: 'She may be back', flag: 'sable-spared', then: [['sable', 'You are a strange cat.'], ['sable', 'They will all be through by morning. I shall go after them. I shall not forget your face.'], ['flicker', 'Nice. That was... nice. Don\'t let it go to your head.']] },
        { label: 'Finish it', note: 'The road will be quiet', flag: 'sable-dead', then: [['*', 'It is very quick. She folds up like paper. There is hardly anything left to bury.'], ['flicker', 'I\'m going to go and stand over there for a bit.']] }] },
      { act: 'veil' },
      ['*', 'Flicker has learned the DUST VEIL. Your next dodge leaves a cat made of dust behind, and enemies attack that instead.']) },
  { id: 'kindle', goal: 'Light the Third Lantern', do: 'kindle' },
  { id: 'choose', goal: 'Set the lantern\'s shutters', do: 'choose' },
  { id: 'snow', goal: 'Talk to Old Tansy', do: 'talk', npcs: ['tansy'], scenes: { tansy: say(
    ['tansy', 'I followed the light. At my age you follow what you can see.'],
    ['*', 'Grey flakes are coming down through the branches. More than last time.'],
    ['tansy', 'Warm snow again. My mother always said the lanterns burned up the old stars, and that was the ash of them.'],
    { ask: [{ label: 'Tilt your head: that\'s not what you said before', then: [['tansy', 'Isn\'t it? What did I say before?'], ['tansy', 'The sky crying. Did I? No, that\'s what we told the little ones, so they\'d go out and play in it.'], ['*', 'She looks at the flake on her paw for rather a long time.']] }, { label: 'Say nothing', then: [['tansy', 'We used to make shapes in it. You\'d lie down and wave your arms. It made wings.'], ['*', 'She stops smiling, and does not seem to know why.']] }] },
    ['tansy', 'The next one is on the coast, past the north road. Mind the captain. She lies, but only about the important things.']) } },
  { id: 'free', goal: 'Follow the north road to the sea', do: 'free' },
];

// ---------------------------------------------------------------- chapter 4

const LOWTIDE: Step[] = [
  { id: 'arrive', goal: '', do: 'scene', scene: say(
    ['flicker', 'What is THAT?'], ['*', 'It is the sea.'], ['flicker', 'Who left it there?'],
    ['*', 'A long way out on the sand there is half a ship. The water is going away from it.']) },
  { id: 'bristle', goal: 'Talk to the captain by the boats', do: 'talk', npcs: ['bristle'], scenes: { bristle: say(
    ['bristle', 'If you\'re from the harbourmaster, it\'s herring. If you\'re not, it\'s still herring.'],
    ['bristle', 'Captain Bristle. That lump on your shoulder is an ornament, is it? Good. Keep saying that round here.'],
    ['bristle', 'You see the wreck? The Second Helping. Three hundred years down, and last month\'s storm dug her up. Her log\'s come out in pages, all over the flats.'],
    ['bristle', 'I\'d dearly like nobody to read it. Failing that, I\'d like to know what it says.'],
    ['bristle', 'Mind the tide. Out for a minute, in for less. If you\'re standing in it when it turns, it\'ll put you back where it found you.']) } },
  { id: 'pages', goal: 'Find the pages at low tide', do: 'take', spots: ['page1', 'page2', 'page3', 'page4'], scenes: {
    page1: say(['*', '"To the moth Orrin\'s people, forty lengths of night-silk, and thanks. To us, sixty jars of plum, and thanks."'], ['flicker', 'So it runs in the family. Cats having plum jam, I mean. Obviously.']),
    page2: say(['*', '"Our kittens and theirs fell asleep in the same hammock. Took an hour to work out which was whose. Did not hurry."'], ['flicker', 'Somebody made that up.'], ['*', 'She reads it again.']),
    page3: say(['*', '"The Queen\'s two kittens went out in the dark, past the point, and the sea had them. She has not spoken since. All bells tied."'], ['*', 'Lower down, in a hurry: "She has spoken."']),
    page4: say(['*', 'The last page. "A light went up over Clover Vale tonight. Then another. The moths aboard went to the rail, and then over it. All of them. They did not even take their hats."'], ['*', '"It is snowing. It is not cold."'], ['flicker', '...Give me a minute.'], ['*', 'Behind you, in the wreck, something very large takes a breath through a pipe.']) } },
  { id: 'boiler', goal: 'Something is awake in the wreck', do: 'boss', boss: 'boiler', x: 6, z: 50,
    before: say(['*', 'The ship\'s boiler gets up. It is stone cold, and it shakes like something that has come in from the rain.'], ['flicker', 'It\'s got a LID. Hold your swing, you know, the big one. Then we can shout at it properly.']),
    after: say(['*', 'It falls open. There is nothing inside but dark, about a cupful. It leans towards your lamp-black sword as if it were a fire.'], ['*', 'Then it is gone, down through the sand.'], ['flicker', 'That wasn\'t angry. Did that look angry to you?'], { act: 'lift' }, ['*', 'Flicker has learned LIFT. It throws light enemies into the air, where they take more damage.']) },
  { id: 'kindle', goal: 'Light the Fourth Lantern', do: 'kindle' },
  { id: 'choose', goal: 'Set the lantern\'s shutters', do: 'choose' },
  { id: 'ledger', goal: 'Take the pages to Captain Bristle', do: 'talk', npcs: ['bristle'], scenes: { bristle: say(
    ['*', 'She reads all four, standing up. Then she sits on a lobster pot.'],
    ['bristle', 'So we were friends. Three hundred years of nailing the shutters closed, and we were friends.'],
    ['bristle', 'I\'ll tell you a true thing, since you\'ve brought me one. There\'s a ship at my quay, and it isn\'t herring. It\'s forty-one moths, and the smallest is about so big.'],
    ['flicker', 'You\'re HIDING them?'],
    ['bristle', 'I\'m a smuggler, love. I smuggle. The harbour\'s found out. They vote tonight on whether to burn it.'],
    { ask: [{ label: 'Give her the pages', note: 'She will use them her own way', flag: 'gave-pages', then: [['bristle', 'Bless you. I\'ll read them out if I\'m let. I\'m not often let.']] }, { label: 'Keep the pages', note: 'You could show them yourself', flag: 'kept-pages', then: [['bristle', 'Fair. A quiet cat with proof beats a loud one with a record.']] }] }) } },
  { id: 'free', goal: 'Take the shore road to the harbour', do: 'free' },
];

// ---------------------------------------------------------------- chapter 5

const HARBOUR: Step[] = [
  { id: 'arrive', goal: '', do: 'scene', scene: say(
    ['*', 'The whole town is in the square. There is a barrel of beans and a barrel of stones, and an empty bucket between them.'],
    ['flicker', 'I\'ll be in your hood. I know you haven\'t got a hood. I\'ll be very small.']) },
  { id: 'hear', goal: 'Hear what people want', do: 'talk', npcs: ['quince', 'dov', 'tansy', 'marrow'], scenes: {
    quince: say(['quince', 'I came down to sell jam, and now I\'m to vote on a fire. I don\'t hold with thieves. But I counted, dear, and it was eleven jars. That\'s a lot for one moth. It\'s about right for forty.'], ['*', 'Flicker, in the hood you do not have, says nothing at all.']),
    dov: say(['dov', 'I\'m the harbourmaster. I don\'t hate anybody. I have two hundred cats and one lantern, and the last time moths were on this quay we lost three roofs.'], ['dov', 'If I\'m wrong about the ship, I\'ll be sorry. If I\'m wrong the other way, there\'ll be nobody left to be sorry. You see my trouble.']),
    tansy: say(['tansy', 'I keep thinking about the wings. In the snow. When we lay down in it.'], ['tansy', 'You\'d get up, and it would be all over your coat, and your mother would say, brush it off outside.'], ['tansy', '...Why would she say it like that?']),
    marrow: (s) => [['marrow', has(s, 'stood') ? 'You\'ll be on the other side of it from me, I suppose. You were last time.' : 'I walked down for this. I\'d have walked further.'], ['marrow', 'They took Tam. I don\'t want a speech about it. I want one night where nothing comes over the roof.'], ...(has(s, 'sat') ? [['marrow', 'I do remember you sat with me. It doesn\'t change it.']] as Beat[] : [])] } },
  { id: 'vote', goal: 'The vote is starting. Go to Harbourmaster Dov', do: 'talk', npcs: ['dov'], scenes: { dov: (s) => [
    ['dov', 'That\'s everyone. A bean leaves the ship be until morning. A stone burns it now.'],
    ['bristle', has(s, 'gave-pages') ? 'I\'ve a thing to read first. It\'s three hundred years old and it\'s about all of us.' : 'There are kittens on that ship. They\'re not cats. They\'re still kittens.'],
    ['dov', 'And you, Wick? You lit the lanterns. They\'ll look where you look.'],
    { ask: [
      { label: 'Show them the ledger', note: 'Speak for the ship', flag: 'spoke', then: [
        ['*', has(s, 'kept-pages') ? 'You lay the four pages on the lid of the bean barrel, one by one, and put your paw on the last line.' : 'You take the pages from Bristle\'s hand and walk them along the row, one cat at a time, so that nobody can say they did not see.'],
        ['quince', '"Did not even take their hats." Oh.'], ['dov', 'Beans, twenty-two. Stones, twenty-one.'],
        ['*', 'The last bean is Old Tansy\'s. Marrow looks at his stone, and puts it in his pocket.'], ['marrow', 'Till morning, then. I\'ll stand there till morning.'], ['bristle', 'Stand where you like, you great anvil. Hold this rope while you\'re there.'], ['*', 'He holds the rope.']] },
      { label: 'Say nothing', note: 'Let the town decide', flag: 'silent', then: [
        ['*', 'You look at the ground. It is a long moment, and then it is over, and the bucket is going round.'],
        ['dov', 'Stones, thirty-one. I\'m sorry, Captain.'], ['*', 'Marrow already has the torch. Bristle already has the axe, and she is not going for him. She is going for the mooring rope.'], ['bristle', 'Then I\'ll thank you all to get out of my way.']] },
      { label: 'Walk out and cut the rope', note: 'Help the ship escape', flag: 'helped', then: [
        ['*', 'You turn round and walk down to the quay, in front of everyone, dragging the sword. It makes a terrible noise.'],
        ['dov', 'Wick! There\'s a vote on!'], ['*', 'You take the first swing at the mooring rope.'], ['bristle', 'Ha! I like this one! All hands, such as you are!'], ['marrow', 'You\'ve just told everybody what their vote is worth. Remember that you did that.']] }] },
    ['*', 'And then the last of the evening goes off the water, all at once, as if somebody had folded it up.'],
    ['flicker', 'It\'s coming up the slipway. Wick. It\'s coming up the slipway!']] } },
  { id: 'hold', goal: 'Hold the quay while the ship casts off', do: 'hold', x: 10, z: 19, r: 9, secs: 60, waves: [
    { at: 0, foes: [f('fluffmite', -7, 2), f('fluffmite', 7, 1), f('fluffmite', 0, -9), f('snagmole', -8, -5)] },
    { at: 20, foes: [f('kettleback', -8, -4), f('puffspitter', 9, -5), f('fizzbug', 4, -9), f('fizzbug', -4, -9)] },
    { at: 40, foes: [f('knitwitch', 0, -11), f('snagmole', 8, -4), f('snagmole', -8, -4), f('kettleback', 3, -10), f('hushbell', -7, -9)] }] },
  { id: 'after', goal: '', do: 'scene', scene: (s) => [
    ['*', has(s, 'silent') ? 'The ship slides out with its stern smoking. A line of small faces looks back over the rail, not waving.' : 'The ship slides out. Its sails are wings, stitched together. A line of small faces looks back over the rail.'],
    ...(has(s, 'sable-spared') ? [['*', 'At the far end of the quay a tall figure sheathes a long thin sword. She bows, once, and steps off into the dark.']] as Beat[] : []),
    has(s, 'spoke') ? ['marrow', 'That little one had a hammock. Like in the book.'] : has(s, 'helped') ? ['dov', 'I ought to lock you up. I\'ve nowhere to put you. Go and light the blessed lantern.'] : ['bristle', 'You could have said something. You had it in your paws. I\'ll be civil to you by spring, I expect.'],
    { act: 'ship-gone' }] },
  { id: 'camps', goal: 'Clear the Ropewalk and the Salt Pans', do: 'camps', camps: ['ropewalk', 'saltpans'] },
  { id: 'kindle', goal: 'Light the Fifth Lantern', do: 'kindle' },
  { id: 'choose', goal: 'Set the lantern\'s shutters', do: 'choose' },
  { id: 'end', goal: '', do: 'scene', scene: (s) => [
    ['*', 'Five lanterns. From the quay you can see all of them, a string of gold along the edge of the dark.'],
    ['*', 'The warm snow is falling on the water, thick and slow. The town has come out to dance in it. Someone has found a fiddle.'],
    ['flicker', 'It\'s pretty, isn\'t it. Everybody says so.'],
    ['*', 'A flake lands on her wing. She does not brush it off. She picks it up in both hands, folds it in a scrap of wax paper, and puts it away.'],
    { ask: [{ label: 'Offer her your scarf', flag: 'scarf', then: [['flicker', 'I\'m not cold.'], ['*', 'She gets under it anyway.']] }, { label: 'Look at the paper in her hands', flag: 'saw-paper', then: [['flicker', 'It\'s nothing. I collect things. Leave it.']] }] },
    ['flicker', flames(s, 'ember') > flames(s, 'blaze') ? 'You keep setting them low. You don\'t even know why, do you? ...Don\'t stop.' : 'You keep setting them bright. No, it\'s fine. I\'ve just got a headache. I\'ve had it since the meadow.'],
    ['flicker', 'There\'s a city under the sand, south of here. There\'s meant to be a picture on the wall that nobody\'s allowed to look at.'],
    ['flicker', 'I think we should go and look at it.'],
    { act: 'act-end' }] },
  { id: 'free', goal: 'Act 1 is complete. The lanterns and the roads are yours', do: 'free' },
];

export const STEPS: Record<RegionId, readonly Step[]> = { meadow: MEADOW, amberwood: AMBERWOOD, hollows: HOLLOWS, lowtide: LOWTIDE, harbour: HARBOUR };

// ---------------------------------------------------------------- the choice

export const LANTERN_NAMES: Record<RegionId, string> = { meadow: 'First Lantern', amberwood: 'Second Lantern', hollows: 'Third Lantern', lowtide: 'Fourth Lantern', harbour: 'Fifth Lantern' };
export const CHOOSE: Scene = (s) => [
  ['*', s.lanterns[s.region] ? 'The shutters turn easily now.' : 'The flame has caught. The iron shutters are waiting for someone to set them.'],
  { ask: [
    { label: 'Blaze: open the shutters wide', note: 'Your blade grows hotter. Cleared camps stay clear. Marrow\'s prices drop.', act: 'blaze' },
    { label: 'Ember: leave them half closed', note: `${s.flags.joined ? 'Flicker is quicker. ' : 'Small things in the grass approve. '}Dartmoths stay calm and hidden doors open. The road is rougher after dark.`, act: 'ember' }] }];
export const CHOSEN: Record<'blaze' | 'ember', Scene> = {
  blaze: (s) => [['*', 'Light goes out to the edge of everything. For a moment you can see each blade of grass, and the shadow of each blade of grass.'], ...(s.flags.joined ? [['flicker', 'Ow. No, carry on. I\'ll just be behind you. In your shadow. For ever.']] as Beat[] : [])],
  ember: (s) => [['*', 'The light settles low and gold, like a lamp in someone\'s kitchen. Past the edge of it, the evening moves back in and makes itself comfortable.'], ...(s.flags.joined ? [['flicker', 'Oh. That\'s... huh. I can nearly look at that.']] as Beat[] : [])],
};

// ---------------------------------------------------------------- one job per lantern, and it depends on the light

export interface Job { npc: NpcId; goal: string; spots: readonly string[]; petals: number; ask: Beat[]; wait: Beat[]; done: Beat[] }
export const JOBS: Record<RegionId, Record<'blaze' | 'ember', Job>> = {
  meadow: {
    blaze: { npc: 'tansy', goal: 'Collect lamp wicks from the old camps', spots: ['m-wick1', 'm-wick2', 'm-wick3'], petals: 24,
      ask: [['tansy', 'If there\'s to be a festival there must be lamps, and there are no wicks. Yes, I know. Your name. Hush.'], ['tansy', 'There were three in the camps. Lint Hollow, the Warren and the Chapel.']], wait: [['tansy', 'Three wicks, dear. The camps, not the pockets.']], done: [['tansy', 'Look at them, all in a row. You could read by it at midnight. I don\'t know why you\'d want midnight to be read by, but there it is.']] },
    ember: { npc: 'moss', goal: 'Pick moonwort where the light is low', spots: ['m-herb1', 'm-herb2', 'm-herb3'], petals: 24,
      ask: [['moss', 'You see me? Good. Most cats walk past and say "what a nice stump".'], ['moss', 'Moonwort only opens when the light is low. It is good for burns. We have a lot of burns. Three sprigs?']], wait: [['moss', 'It looks like a small silver spoon. It is not a spoon. I have been brought spoons.']], done: [['moss', 'This will do for six of us. Seven, if the seventh is brave.'], ['*', 'You wonder what all of them have burned themselves on.']] },
  },
  amberwood: {
    blaze: { npc: 'marrow', goal: 'Bring Marrow three bars of iron', spots: ['a-iron1', 'a-iron2', 'a-iron3'], petals: 28,
      ask: [['marrow', 'With light like that I can work nights. I\'ve no iron. There\'s some at the orchard, the kiln, and a dropped load up north.']], wait: [['marrow', 'Three bars. Heavy ones.']], done: [['marrow', 'That\'s shutters for every house on the square. They\'ll sleep.'], ['*', 'He has also made something very small, a toy horse, and put it on the made bed.']] },
    ember: { npc: 'moss', goal: 'Find the three small bells', spots: ['a-bell1', 'a-bell2', 'a-bell3'], petals: 28,
      ask: [['moss', 'There was a game here once. Bells in the trees, and you had to find them in the dark, by ear. Kittens and ours together.'], ['moss', 'Nobody took the bells in. I should like them back before they rust.']], wait: [['moss', 'Three. They ring when they think nobody is there.']], done: [['*', 'One has a name scratched inside it, in a kitten\'s writing. TAM.'], ['moss', 'Take that one to the blacksmith, some day. Not today.'], { act: 'tam-bell' }] },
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
      ask: [['moss', 'There are stones out there that glow, but only in the dark. Our boats steered by them. The sand has covered three.']], wait: [['moss', 'West shore, middle, and east of the wreck. The tide does not care that you are helping.']], done: [['*', 'At the edge of the water a line of faint green lights has come on, one after another, going out to sea.'], ['moss', 'Somebody will use that. Not me. I get seasick.']] },
  },
  harbour: {
    blaze: { npc: 'dov', goal: 'Bring oil for the harbour lamps', spots: ['b-crate1', 'b-crate2', 'b-crate3'], petals: 40,
      ask: [['dov', 'If the lamps stay lit all night, nobody will ask me for another vote. I need oil. Three crates: the Ropewalk, the Salt Pans, and one the carter dropped to the east.']], wait: [['dov', 'Three crates. Keep them away from Marrow until he\'s calmer.']], done: [['dov', 'Every lamp on the quay. You can see right to the bottom of the harbour. I rather wish I couldn\'t.']] },
    ember: { npc: 'moss', goal: 'Find the torn sail silk', spots: ['b-silk1', 'b-silk2', 'b-silk3'], petals: 40,
      ask: [['moss', 'They left in a hurry, and pieces of the sail tore off. It is not cloth. It is given, when somebody dies. One does not leave it lying about.']], wait: [['moss', 'Pale green. The wind took it west, and east along the shore, and up by the ropes.']], done: [['*', 'Moss folds each piece very small and says a name over it. You count three names.'], ['moss', 'Thank you. That is them home.']] },
  },
};

// ---------------------------------------------------------------- what people say when there is nothing to do

const pick = (s: StoryState, blaze: string, ember: string, dark: string) => (s.lanterns[s.region]?.now === 'blaze' ? blaze : s.lanterns[s.region] ? ember : dark);
export const IDLE: Record<NpcId, Scene> = {
  tansy: (s) => [['tansy', s.region === 'harbour' ? pick(s, 'I danced a little. My feet remembered it. I wish the rest of me did.', 'I can sit out in this light. I keep nearly remembering a song.', 'I keep thinking about the wings.') : s.region === 'hollows' ? 'You lie down, and you wave your arms, and it makes wings. We all did it. Everybody\'s children did it.' : pick(s, 'Not a shadow anywhere. I keep looking for mine.', 'It\'s a comfortable sort of light. You could fall asleep in it.', 'Six camps, dear. They won\'t sweep themselves. I\'ve tried asking.')]],
  marrow: (s) => [['marrow', pick(s, 'That\'s a proper light. You could leave a door open under that. I don\'t. But you could.', 'Half a light\'s half a job. Still. The forge looks well in it.', 'Hold your swing before you let it go. Anything with a lid will learn some manners.')], ...(has(s, 'tam-bell') ? [['*', 'You have a small bell in your pocket. It is not the day.']] as Beat[] : [])],
  quince: (s) => [['quince', pick(s, 'I\'ve put twelve jars out to cool and gone to bed. The luxury of it.', 'I left one jar on the sill last night. By accident. It was empty in the morning, and washed.', 'Jam, dear. Under everything, in the end, it\'s about jam.')]],
  bristle: (s) => [['bristle', pick(s, 'Lovely bright night. Ruins my line of work.', 'Now that\'s a smuggler\'s lantern. You\'ve an eye for it.', 'Tide\'s out for a minute. Don\'t stand there looking at it.')]],
  pip: (s) => [['pip', pick(s, 'I\'m not scared of anything now! I sleep with the light ON.', 'I saw a moth on our roof and I waved and it WAVED BACK. Don\'t tell Mrs Quince.', s.region === 'harbour' ? 'They won\'t let me vote. I\'d have voted beans.' : 'Is it true you came out of a lantern? Was it good in there?')]],
  dov: (s) => [['dov', pick(s, 'Quiet night. I\'ve written "quiet night" in the book. First time since autumn.', 'It\'s dim, and there are things flying about in it, and nobody has been hurt. I don\'t know what column that goes in.', 'You see my trouble.')]],
  ros: (s) => [['ros', pick(s, 'I can see the door from here. I can see all of it.', 'It\'s enough light to come home to. We leave a saucer out. I don\'t know why. It felt rude not to.', 'It\'s hungry. I keep telling people. It isn\'t wicked, it\'s hungry.')]],
  moss: () => [['moss', 'Petals for dust. Dust for petals. I do not take buttons any more.']],
  sable: () => [], flicker: () => [],
};

/** Said on the move, without stopping the game. */
export const BARKS: Record<string, [Who, string]> = {
  shield: ['*', 'The lid stops light swings. Hold {attack} until the blade glints, then let go.'],
  lid: ['*', 'Lid off. Now it is just a kettle.'],
  'first-moth': ['flicker', 'You didn\'t... No. It was going for you. I saw.'],
  'more-moths': ['flicker', 'That\'s another one. I\'m not counting. I\'m just saying.'],
  tide: ['flicker', 'Water! It\'s coming back! Why is it coming back?'],
  swept: ['*', 'The sea puts you back where it found you.'],
  'sable-help': ['sable', 'I said I would not forget your face.'],
  calm: ['flicker', 'See? They\'re not doing anything. They\'re just out for the evening.'],
  taunt1: ['flicker', 'You can\'t catch me, I\'ve had eleven jars of... no, wait, that\'s worse.'],
  taunt2: ['flicker', 'Leave off! It was mostly the lids!'],
  taunt3: ['flicker', 'How are you FAST? You\'re carrying a door!'],
  taunt4: ['flicker', 'I\'m getting a stitch. Do wings get a stitch?'],
  petals: ['*', 'Moon petals. Marrow takes them. So does anyone with sense.'],
};
