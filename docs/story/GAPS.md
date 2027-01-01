# WHISKERBOUND: the current game against the blueprint

**Full spoilers.** Written from the code on branch `act-1`. Nothing listed here has been changed.
Read: `src/story/*`, `src/data/regions.ts`, `world.ts`, `text.ts`, the combat test's text and structure in `src/duel/`, `LORE.md`, `README.md`.
Not done: a fresh playthrough, or listening to the music.

There are two separate builds. The **story game** has Act 1, chapters 1 to 5. The **combat test** is a stand-alone Snuffer fight. His fight now also stands at the top of the climb in chapter 5, from the same code as the combat test. A test button in the pause menu still opens it too.

**Chapter 5 finale, being built in parts** (the full text is in CHAPTERS.md). Part 1, the crossing, and Part 2, the climb: built. The harbour lantern and shutters now come before the boat. Part 3, the Snuffer: built. The summit stands in open sea and has its own entrance, seen once per save. The fight is the combat test's own code, Form 1 only, so there is no storm yet. After a loss Wick wakes under the coat on the last ledge. Part 4, hold to light: built, and changed at the author's word. The mountain now plays the combat test's own ending (`src/duel/ending.ts`, the same code, music and effects). His four lines are laid into it on the mountain only: one for each ring of his bell, and "Goodnight, Wick." with the moth on his hand. Then, with no cut, Wick is alone in the dark and holds a paw to a dish of oil until the lamp is lit (`src/duel/vigil.ts`, `src/duel/lampstand.ts`), about 8 seconds. The shutter choice belongs to the mountain lamp and is kept as `mount-blaze` or `mount-ember` for the ash in Part 5. The win is saved at the last blow. Part 5, the ash: built (`src/duel/ash.ts` for what happens and when, `src/duel/ashes.ts` for what is drawn). One camera, about a minute, straight on from the shutters. The shutter choice is saved the moment it is made, and leaving during the ash comes back to the ash. Ash: 0.35, plus 0.07 for each town lantern left on Blaze, plus 0.35 if this lamp is. Ship: farthest if she was helped, nearest and smoking if nobody spoke. Part 6, the journey: built (`src/road/journey.ts` for what happens and when, `src/road/journeyView.ts` for what is drawn). 94.5 seconds in the story game itself, straight after the ash. Hold to skip, or skip from the pause menu. It is marked as seen (`journey`) only at the card, so closing the game halfway plays it again, and so does a finished save from before it existed. Afterwards every island has ash on the ground and grey flakes, the tune plays one round in four, and villagers keep their heads down. Chapter 5 is complete.
**Ours, not the author's (SUGGESTIONS):** seven short lines villagers say after the ash (`AFTER` in `src/story/script.ts`); the Queen's statue has closed eyes and holds up an empty lantern; the Snuffer's head follows the lamps from left to right before he lowers it.
**Open, for the author:** (1) this ending shows a moth carrying him away, which CHAPTERS.md keeps for Act 3, chapters 9 and 10, so that scene has now been spent in Act 1. (2) Part 6 now shows him alive on a far cliff without his coat, as written. He leaves his coat and hat behind here, so it can be true, but nothing shows how he got from the moth to the cliff. (3) His hand over Wick's paw is gone, because he is gone before the lamp. (4) Part 5 has the coat round Wick's shoulders and wet footprints to the edge. Here the coat is on the stone and he leaves by air. Part 5 now shows both, and says nothing about it: the coat goes from the stone to Wick's shoulders while nobody is looking, and the wet prints pass him, cross the kerb and stop at the edge. The Ropewalk camp is no longer part of the story.

**Update:** the combat test now plays the chapter 1 meeting (`src/duel/tale.ts`): he falters, he pins Wick, Flicker blinds him, the player lands the last blow, she speaks and looks at the lantern, the player lights it, and more grey flakes fall. Still missing from that scene: the village cheering, the warm voice, the children and their rhyme. None of it is in the story game yet.

## THE FIVE BIGGEST PROBLEMS

1. **The Snuffer is missing from chapters 1 to 4**, and he is the backbone of the blueprint. Chapter 5 has him now. Before it: no fight, hesitation, coat, knock, rhyme or sighting.
2. **The opening film blames the wrong person on screen.** It shows a huge moth, Orrin, gently putting the lantern out. The blueprint says the Snuffer did, and people wrongly blame Orrin. A picture cannot be read as gossip.
3. **Chapter 4 gives away "It isn't snow, Wick."** Page four of the ship's log has moths flying over the rail towards the new lanterns, then: "It is snowing. It is not cold." If the player speaks up in chapter 5, a villager reads part of it aloud.
4. **Wick is named in chapter 1.** Old Tansy names him, and at least 12 lines use the name before the Snuffer could say it.
5. **The game talks too much for the new rule.** About 131 of 361 story lines are 12 words or longer, the longest is 32, and most scenes stop the player to talk.

**And one in the play, not the story:** chapters 1 to 4 use the older combat in `src/player` and `src/combat`, which has no parry at all. The Snuffer's fight is built around parrying. The player meets that rule for the first time at the top of the mountain.

## WHAT ALREADY FITS

| Blueprint | In the game now |
| --- | --- |
| Areas 1 to 3 | Lantern Meadow in Clover Vale (ch 1), Amberwood and the talking trees (ch 2-3), Lowtide and the harbour (ch 4-5) |
| Children dance in "warm snow" | Ch 1 celebration, and the opening film |
| Tansy's legend changes each time | Three versions so far: the sky cried for joy; the ash of old stars; "it was never cold" |
| Marrow's lost son and tiny horseshoes | Tam; "It's for horseshoes." "We've no horses."; a toy horse; a bed he makes every morning |
| Extra places at tables | Marrow sets two bowls and fills one |
| Hollow trees replay old sounds | The four listening trees in ch 3 |
| Cats and moths once traded and shared homes | The ship's log: jam for night-silk, kittens in one hammock |
| The royal kittens were lost at sea | Page three: "The Queen's two kittens went out in the dark, past the point." |
| Every bell tied | Page three: "All bells tied." |
| Bristle shelters moth refugees; the town wants the ship burned; speak, stay silent or help | All in ch 4-5, with all three choices |
| Flicker: small, sarcastic, lovable, Orrin's daughter, hurt by lantern light | All there. She says bright lanterns give her a headache |
| Flicker leads Wick onward | End of ch 5: "There's a picture on a wall that nobody's allowed to look at." That is the mural |
| Flicker is a combat button | Dazzle, Veil and Lift |
| Hide and seek | Ch 5, four hiders, and one is not who you expect |
| Wick speaks only through animation | Yes |
| The Snuffer's look, his Form 1, a lantern court | In the combat test: wide hat, long coat, bell-shaped snuffer, Form 1 with nine moves |
| A 300-year-old wrong | "Three hundred years of nailing the shutters closed" |

## WHAT CONFLICTS

| Blueprint | In the game now | Where |
| --- | --- | --- |
| The Snuffer put the lanterns out, over centuries | Orrin does it on screen; "last winter, somebody put them out"; cats remember them burning recently | `film.ts`, `script.ts` ch 1, `LORE.md` |
| Eight lanterns | "All nine of them", "Nine lights She gives us", "Nine lanterns. One cat." | `film.ts`, `script.ts`, `text.ts`, `LORE.md` |
| "Wick is the ninth life" is a false clue | `LORE.md` states it as the truth | `LORE.md` 6 |
| The Hollow Night is the unmourned dead | `LORE.md`: banished night itself, "starving". In the game: "It isn't a beast. It was hungry", "It was cold" | `LORE.md` 3, ch 3-4 |
| Nobody says "Wick" before ch 5 | Named by Tansy in ch 1, then used by Marrow, Sable, Dov and Flicker | `script.ts` |
| Flicker saves Wick in ch 1 | She arrives in ch 2 as a jam thief, and Wick catches her | `script.ts` ch 2 |
| Tansy has not aged, and pretends not to remember | She is 81, quotes her mother, and openly works out the truth by ch 5: "It was never cold." | `script.ts` ch 1, 3, 5 |
| The truth about the flakes is held back | See problem 3. Also Tansy's "It made... wings" | ch 3-5 |
| The living never say "died" | Moss (a moth): "It is given, when somebody dies." Villagers do keep the rule | ch 5 side job |
| Bells are tied, and what they are for is learnt in ch 9-10 | Four untied harbour bells are a puzzle in ch 4; three small bells are a side job in ch 2; the Hushbell is an enemy | `script.ts`, `enemies.ts` |
| Ch 4-5: find the Queen's ship | The wreck is a trading boat, the Second Helping | ch 4 |
| The ship's fate depends on the choice | It sails away in all three. Silence only leaves it smoking. Decided: it turns back towards the light, and its distance and the ash depend on the choices (Part 5) | ch 5 |
| Act 1 ends with the Snuffer at Saltwhisker Mount Lamp, out at sea | Partly done: the lantern in town now comes first, Orrin's scene is gone, and the Snuffer is at the top. What he says at the lamp is not built | ch 5 |
| Marrow's pony | "We've no horses." There is no pony | ch 1 |
| Hide and seek: four children, a fifth copies Wick | Four hiders, and the fourth is Button, a moth child | ch 5 |
| No name shown for the Snuffer in ch 1 | Done in the combat test. The story game has no Snuffer | `duel/panel.ts` |
| Flicker joins at the end of the first fight | The combat test has her tricks from the start | `duel/` |
| After a loss, Wick wakes under his coat | Story game: "Eight lives left" and a joke. Combat test: done, he wakes under the coat | `hud.ts`, `duel/panel.ts` |

## IN THE GAME, BUT NOT MENTIONED IN THE BLUEPRINT

- **Blaze or Ember.** After each lantern the player chooses bright or low. It changes prices, enemies, side jobs, weather and what people say, all through Act 1. The blueprint says only that lighting lanterns kills moths.
- **People:** Mrs Quince, Pip, Harbourmaster Dov, Ros and Pebble, Moss the moth trader, Sable the moth knight, Button.
- **Bosses:** Sable (ch 3, spare or kill) and the Boiler (ch 4).
- **Flicker's paper boats,** and the harbour call that is also a moth lullaby.

## WHAT IS MISSING

- **Everywhere:** the goodnight knock; the Snuffer's traces; "Leave it out."; one memory for each lantern; the world growing emptier; enemies that stand and hum; tied ribbons in the scenery.
- **Chapter 1:** a Snuffer fight within ten minutes, the pin, Flicker's rescue, the player's final blow, the warm voice, the children's rhyme.
- **Chapters 2-3:** following the voice; learning that it belongs to a queen of 300 years ago.
- **Chapters 4-5:** the figure on the cliffs; the Queen's ship; the whole finale walk, entrance and fight; "Goodnight, Wick."; credits; "It isn't snow, Wick."; the bell that rings by itself.
- **The fight:** Form 2 (the chain) and Form 3; his hesitation; the pin.
- **The journey and all of Act 2:** chapters 6 to 10.
- **Side missions:** set the table, walk an old woman home, music box, flame in the wind, race Flicker.

## QUESTIONS FOR THE AUTHOR

Facts in the blueprint that pull against each other. None has been decided.

1. **How many lanterns, and where?** The blueprint says eight. The game has one per chapter, five in Act 1. Adding the Dunes, two in Frostpaw and the last one makes nine. Which goes? And is the harbour lamp, which existed before the Queen lit any, one of the eight?
2. **How old is the Snuffer in the mural?** He has not aged since the kittens drowned, and the lanterns came after that. Yet the mural shows him "young" lighting the first ones. Is "young" about his face, or did he age and then stop?
3. ~~Does he say only "Leave it out."?~~ **Answered:** he also speaks four lines while Wick lights the mountain lamp (CHAPTERS.md, part 4).
4. **Was Marrow's son dead or lost when the moths carried him home?** If dead, some moths still carry the dead even though every bell is tied.

9. ~~Is Saltwhisker Mount Lamp the harbour lamp?~~ **Answered by the author: yes, the same lamp.** The lamp Flicker blew out as a child is the one at the top of the mountain. Never said in the game in Act 1. The lantern in town that the player lights before the sail is a different one, so do not call it "the harbour lamp".

Choices about what is already built:

5. ~~Does Blaze or Ember stay?~~ **Answered for chapter 5:** the shutter choice stays, and a brighter light brings heavier ash.
6. ~~Should the refugee ship be able to burn?~~ **Answered:** it turns back towards the light. Its distance and the amount of ash depend on the choices.
7. **Do the people not in the blueprint stay,** above all Sable, Moss and Button?
8. **Is the fight now split up?** The earlier boss brief had all three forms in one fight of 4 to 5 minutes. The blueprint puts Form 1 in ch 1, Forms 1 and 2 in ch 5, and Form 3 in ch 9-10.

Not conflicts, only unsaid: why Wick wakes now; how the Queen can still want anything after spending all nine lives; whether the Snuffer knows what Flicker did; when a player should learn the Snuffer put the lanterns out.

---

## SUGGESTIONS

Ideas from Claude. Not canon. Nothing has been done.

1. **Fix the lies before adding the truth.** First the film (Snuffer, not Orrin), then Tansy's naming, then page four. They are small, and everything later leans on them.
2. **Page four:** keep the empty hats and the open rail. Cut the light and the snow, so chapter 5's line still lands.
3. **Ember** could be the kind lie: fewer moths die, so it feels like the good choice, until the Dunes show that "fewer" was never none.
4. **Button as the fifth child** would waste Tallow's first clue. Keep Button as one of the four, and add a fifth who is never found.
5. **The harbour bells** could have their ribbons cut by the player. It makes the rule visible, and gives "one tied bell rings by itself" something to answer.
6. **Retire `LORE.md`** once this blueprint is settled, so no session follows the wrong history.
