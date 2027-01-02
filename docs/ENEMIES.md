# The enemies, honestly

Stage 2. What each creature was before the change, and what was wrong with it. All of them have been rebuilt since; what they do now is in the second half of this page.

## What is wrong with all of them
1. Every ordinary creature had exactly **one** attack. After two fights you have seen everything it does.
2. A jump or a dodge beat every one of them, and nothing could be parried. There was never a question to answer.
3. They all walked straight at Wick. Nobody protected, flanked, searched, fled or noticed a friend go down.
4. Three could attack at once, which breaks our own rule of two.
5. Same few creatures in every place: before this change Fluffmites were in 8 of the 14 camps, Puffspitters in 6 and Snagmoles in 5, and two camps were just two pairs.
6. Each lit lantern adds 25% health. That makes late fights longer, not better.

## One by one
| Creature | Job | Boring | Unfair | Repeated | Plan at the time |
|---|---|---|---|---|---|
| Fluffmite | rusher | one claw swipe, no reason to fear or remember it | three at once can chain hits | 8 of 14 camps | keep for the first fight only, then cut |
| Dust Kit | rusher | one tiny claw | none found | a small Fluffmite | merge into Fluffmite |
| Dust Bunny | none clear | one slam | splits on top of you with little warning | same slam as the Kettleback | give the slam up, make it the bomber's partner, or cut |
| Dartmoth | rusher | one dash, always the same length | could come from behind unseen | the only real rusher | **rebuilt** |
| Puffspitter | archer | one lob, never moved to a better place | lobbed from off screen | in pairs in 3 camps | **rebuilt** |
| Kettleback | blocker | one slow slam; protected nobody | shield only asked for a heavy hit, never said so clearly | every region | **rebuilt** |
| Snagmole | ambusher | one burrow | came up at any time, for no reason | pairs of them in 3 camps | **rebuilt** |
| Fizzbug | bomber | runs, bangs | fast, and mixes with markers already on the floor | none | new ways to throw and carry the bomb |
| Hushbell | healer | heals, never attacks, never runs | 35% back undoes your work | none | needs 3 attacks and a guard; stays rare |
| Knitwitch | controller | only makes Dust Kits | more bodies is the only threat | the kits are Fluffmites again | threads that close off ground, no more kits |
| Silkblade | duellist | the best of them: three moves | no parry, though it fights with a sword | Sable is a bigger one | parry first, then become the named elite |
| Sable | boss | three moves, then faster | none found | bigger Silkblade | later in Stage 2 |
| The Ship's Boiler | boss | two moves, the second half only does them bigger | reads badly without upgrades; shield comes back | bigger Kettleback | rebuild: new attacks, not health |

"None found" means none seen in the code or by bots. A person may find some.

## What they do now
The author approved Kettle Rise, and asked for the closing ring and for the same fight everywhere. Moves are in `src/data/troupe.ts`. The last column is what each learns once that many lanterns are lit.

| Creature | Job | Blue: parry | Green: jump | Pink: dodge | Learns |
|---|---|---|---|---|---|
| Fluffmite | rusher, the first fight | swipe | tumble | pounce | 1: two swipes |
| Dartmoth | rusher | dart; there and back | low skim | drop from above | 1: dart, then skim |
| Kettleback | blocker | shove; double knock, the second waits | stomp | charge, once angry | 4: stomp, then shove |
| Dust Bunny | heavy, comes apart into two small Fluffmites | hug | two hops | sits on you | 3: three hops, the last one pink |
| Puffspitter | archer | seed; two seeds when angry | spores, close up | lob; three lobs | 3: seed, then lob |
| Snagmole | ambusher | two claws | sweep | up from under you | 2: under, then claw |
| Fizzbug | bomber | kicks a spark | sparks all round | tosses one; blows itself up at the end | 1: kick, then toss |
| Hushbell | healer, 25% | chime | toll | hush | 4: two tolls |
| Knitwitch | controller | needle; shoo | trip thread | wool, which slows the ground for 6 s | 2: two needles |
| Silkblade | duellist | two cuts; one late; lunge | low reap | falls on you | 1: cut, reap, lunge |
| Sable | boss | as the Silkblade | | | second half: a longer dance, and lunges both ways |
| The Ship's Boiler | boss | shove twice; rivet | stomp | charge | second half, lid off: three rivets, a rolling stomp, steam |

The Dust Kit is gone. The Dust Bunny shares the blocker's weight but not its shield; it is the weakest case for one job each.

Rules, all in `src/data/troupe.ts`:
- **The ring.** It closes on Wick at the Snuffer's own speed and shape: plain to parry, teeth to jump, dashes to dodge. When it touches the small one at his feet, press. It is only there if the blow would land on him.
- At most 2 attack at once, and blows land at least 0.4 s apart. In the first fight, one at a time.
- An attack from behind is called out first, with a sound and an arrow.
- Blockers stand in front of archers, healers and the controller. Rushers go round the side. Healing calls the Snagmole.
- When one goes down the others react. Lose them and they search, then go home.
- Quick cuts do not stop a blow that has begun. Heavy attacks, magic and a parry do.
- Lanterns add no health. They add damage (45% each, 25% for the big ones), new moves, and a shorter rest between attacks. Warnings never get shorter.

## The five old ones
In `src/data/elites.ts`. One to a road, and rare: once its lantern is lit there is a one in four chance that it is home, and better odds each time it is not. A line gives it away from a distance. Each has one move nobody else has, used every third turn, which cannot be knocked out of it.

| Name | Where | Its own move | Answer | What it was keeping |
|---|---|---|---|---|
| Under the Bed | Meadow | three rings of marbles; later they roll back in | jump each | A Pocketful of Marbles: a perfect dodge trips everybody near |
| The Dinner Bell | Amberwood | rings for dinner; only right beside it is safe | run in, or dodge | The Clapper: a sharp parry gives 6 health |
| The Long Scarf | Hollows | throws wool and reels Wick in to be cut | parry, and it is reeled in | A Loose End: parry something thrown and the thrower comes too |
| The Undertow | Coast | breathes the sand in, then snaps shut | jump as it shuts | The Plug: an air slam drags them in first |
| Old Copper | Harbour | throws its lid, which comes back | parry twice, and the lid is gone | A Copper Lid: an early parry costs nothing |

- None has more health than the same creature had in the favour What Grew in the Dark, which still asks for all five.
- What is won stays won, in old saves and in later lives.

## What each weapon is for
| Weapon | Only this one |
|---|---|
| Sword | A parry is answered with a cut that goes all the way round |
| Claws | Attack out of a roll to land behind them; a cut in the back is always critical |
| Hammer | Nothing stops a charge, a heavy or the third swing. Being hit during one makes the next worse |
| Staff | Sparks lie where they land. A charge fetches them back through everybody |
