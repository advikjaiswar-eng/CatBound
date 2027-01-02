# The enemies, honestly

Stage 2, first half. What each creature was before the change, and what is wrong with it. Only the four at **Kettle Rise** have been rebuilt. Everyone else still works as described here, until the author has seen that fight and said yes.

## What is wrong with all of them
1. Every ordinary creature had exactly **one** attack. After two fights you have seen everything it does.
2. A jump or a dodge beat every one of them, and nothing could be parried. There was never a question to answer.
3. They all walked straight at Wick. Nobody protected, flanked, searched, fled or noticed a friend go down.
4. Three could attack at once, which breaks our own rule of two.
5. Same few creatures in every place: before this change Fluffmites were in 8 of the 14 camps, Puffspitters in 6 and Snagmoles in 5, and two camps were just two pairs.
6. Each lit lantern adds 25% health. That makes late fights longer, not better.

## One by one
| Creature | Job | Boring | Unfair | Repeated | Plan |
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

## Kettle Rise: the one rebuilt fight
| Creature | Job | Blue: parry | Green: jump | Pink: dodge |
|---|---|---|---|---|
| Kettleback | blocker | shove; double knock, the second one waits | stomp | charge, once angry |
| Puffspitter | archer | seed, which flies back at it; two seeds when angry | spores, if you stand close | lob; three lobs in a row |
| Dartmoth | rusher | dart; there and back | low skim | drop from above |
| Snagmole | ambusher | two claws | sweep | up from under you |

Health is the same as before. Rules, all in `src/data/troupe.ts`:
- At most 2 attack at once, and blows land at least a third of a second apart.
- An attack from behind is called out first, with a sound and an arrow.
- The Kettleback stands between Wick and the Puffspitter. The Dartmoth goes round the side.
- Healing calls the Snagmole.
- When one goes down the others react: some freeze, the Kettleback gets angry, a hurt Dartmoth backs off.
- Lose them and they search, then go home.
- A sharp parry knocks the Kettleback's lid off.

## SUGGESTIONS
- Drop the 25% health per lantern once groups are better. Keep the extra damage and add new attacks instead.
- The healer's and controller's markers are green too. Change that colour before they join a group, because green now means jump.
