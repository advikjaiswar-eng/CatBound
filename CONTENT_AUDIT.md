# Whiskerbound: content audit

Phase 0 only. No game code has changed. The only additions are this file, ten reference screenshots in `audit/reference/`, and their camera positions in `tools/audit/shots.cjs`.

## Verdict

**There is a good fight here and almost no game around it.** Combat is real, tested and worth keeping. Everything else your brief builds on (story, characters, regions, quests, items, bosses) does not exist. A test bot that dodges some attacks finishes the whole game in **105 to 290 seconds**.

So this is not an expansion of an RPG. It is building the RPG around a finished combat system. Your brief asks for about seven regions. The game has one, and only one of its six camps has final art.

## How I checked

- Read the code for the simulation, world, enemies, weapons, spells, interface, saves and sound.
- Ran all 73 tests: all pass. The production build succeeds.
- Played the build in a browser with keyboard and mouse: title, walking, weapon swap, loadout, reload, Continue. No errors. I removed one camp's enemies by script to test saving.
- Timed bots through the whole game, plus seven runs of a bot that only walks up and clicks.

**Not checked:** how it sounds, how it feels in the hand, a gamepad, and the real frame rate (no graphics card here). Bots measure length and difficulty, not fun.

## What truly exists

| Thing | Count | State |
| --- | --- | --- |
| Regions | 1 | Lantern Meadow: a round bowl, 78 m to the cliffs, no exits |
| Lanterns | 1 | One tower. Lit or unlit |
| Fight areas | 6 | Lint Hollow, Dustbowl Warren, The Unravelling, Hushed Chapel, Kettle Rise, The Knitting Circle |
| Dungeons, interiors | 0 | |
| Bosses | 0 | The Silkblade is an elite with 260 health, not a boss |
| Quests | 0 | One fixed objective: clear 6 camps, press Interact, survive 8 enemies |
| Characters to talk to | 0 | No dialogue system either |
| Story | 0 | An intro line, banners and jokes, about 18 lines of text |
| Enemies | 11 | All work. One (Dust Kit) only appears when others split or summon |
| Weapons | 4 | All work, each with its own role. All unlocked from the first second |
| Spells | 6 | All work, with real combinations (freeze then shatter, burn then fire tornado). All unlocked |
| Items, money, shops, XP, upgrades | 0 | The hero ends exactly as strong as they began |
| Map, fast travel, day and night | 0 | |
| Music | 1 | A generated synth loop, silent at Kettle Rise |
| Saves | Yes | Settings, keys, weapon, spells, cleared camps, lantern lit |

**Keep as they are:** combat timing, the dodge, clear attack warnings, the limit on how many enemies attack at once, weapon roles, spell combinations, rebinding, and a simulation the tests can play.

## Missing, fake, broken, repetitive, boring

**Missing.** Every system the story needs: dialogue, choices, quests, characters, moving between regions, cutscenes, a companion, bosses, rewards.

**Fake.**
- "Eight lives left" shows on *every* death. Nothing counts lives, and dying costs only a walk back.
- "Hushed Chapel" has no chapel, "Dustbowl Warren" has no warren, and "The Knitting Circle" has no circle. They are the same clearing with different enemies. Only Kettle Rise is a real place.
- "One down, eight to go" promises eight lanterns that do not exist.

**Broken.**
- No crash or progress-blocking bug turned up.
- The controls list disappears after 40 seconds, and nothing teaches that shields need a charged hit. The click-only bot cleared four camps in about a minute, then met Kettle Rise. Five of its seven runs never got past it, dying 17 to 19 times in ten minutes. One staff run stalled the same way, and one hammer run got through but then lost to the ambush. A player who missed that one hint could hit the same wall.

**Repetitive.** Every camp is "walk there, kill 3 to 5 things". Camp order does not matter, and no camp has a rule, secret or goal of its own.

**Boring.** After the lantern is lit there is nothing to do. I left the game running for two minutes and nothing happened. Camps refill, forever, for no reward.

## The best news

**The hero is already killing moths.** The Dartmoth is a moth, and the Silkblade is a knight with moth wings and feathered antennae. Lighting Lantern 1 means killing five Dartmoths and one Silkblade: six moths. Players already do this without a second thought.

That is your twist, sitting in the finished part of the game. Keep these fights in chapter 1, count the dead quietly, and have Orrin know the number in chapter 8.

## The 10 changes that would add the most fun, by value for effort

| # | Change | Why | Effort |
| --- | --- | --- | --- |
| 1 | **Teach charging at the first shield**, and make each camp teach one idea | Removes the worst wall in the game | Tiny |
| 2 | **Unlock weapons and spells one at a time** as rewards | Turns existing content into progression. Old saves keep everything | Small |
| 3 | **Give each camp its own rule**: guard the kettle, silence the bell, steal the wool | Fixes "kill 5 things" six times over with enemies that already exist | Small |
| 4 | **Dialogue and choices**, with three characters: Tansy, Marrow, Flicker | Nothing in your story can happen without it | Medium |
| 5 | **Blaze or Ember on Lantern 1**, complete, with visible effects | It is your best idea. Prove it once before building it nine times | Medium |
| 6 | **A Silkblade duel as the first boss** | Its three-hit chain is already the best fight here. Add phases and an ending where it can be spared | Medium |
| 7 | **Flicker's three commands**, starting with Dazzle | Adds a new decision to every existing fight | Medium |
| 8 | **Secrets and a night version of the meadow** | Gives a reason to come back after the ending | Medium |
| 9 | **A second region, Amberwood** | Needs the world code split first (below) | Large |
| 10 | **Moon petals as money and one small upgrade path** | Useful only once there are shops and more than one region | Medium |

Nos. 1 to 3 improve the game even if the story never ships.

## Conflicts

### Story problems to solve before writing

1. **Why does the hero light Lanterns 7, 8 and 9?** This is the biggest hole. By chapter 6 the player knows the light kills. In chapter 8 Orrin politely asks them to stop. The plot then needs them to carry on, so they will feel stupid or forced.
   *Fix:* a dark lantern lets the Hollow Night into nearby homes, and the player sees this in chapter 3. Stopping then kills cats and carrying on kills moths, so Orrin's request becomes a real dilemma.
2. **What do lanterns do?** You say they keep cats safe, but also that Orrin holds the Hollow Night back with his body.
   *Fix:* lanterns push the dark away from the islands, which makes it pile up below. Orrin holds the pile. The more you light, the heavier his load.
3. **"Neither choice is good or evil", but the best ending needs 5 Ember lanterns.** That labels Ember as the good choice. Players will look it up and pick Ember every time.
   *Fix:* ask for a balance, at least 3 of each, plus Flicker's quest and the Marrow and Bristle peace. That also fits the name *Shared* Dusk.
4. **Choices can be swapped at any time**, so an ending requirement can be met by a quick tour before chapter 14.
   *Fix:* allow swaps, but let characters remember the first choice and mention it.
5. **Wick is the ninth life, but wakes inside Lantern 1.**
   *Fix:* make it a clue. Lantern 9 has been empty all along, and nobody can explain why.
6. **Solenne split all nine lives into lanterns, yet appears alive in chapter 13.**
   *Fix:* she is what the lit lanterns add up to. She grows clearer each time one is lit, so the player has been bringing her back.
7. **Wick has nine lives and is a ninth life.** The jokes about "nine lives" and "eight lives left" contradict the reveal. Replace the counter with a line that turns out to be true.
8. **The Hollow Night "would like a word".** In the game it is a jokey villain. In your story it is starving. Those lines need rewriting.
9. **Nobody explains the lint, kettles and moles.** *Fix:* household things the Hollow Night has crept into, looking for warmth. This suits it being hungry rather than evil.

### Conflicts with the locked look

10. **You are locking two looks, not one.** Kettle Rise, the hero and the Fluffmite have final art. The other five camps and ten enemies still have the older style, with ink outlines that `STYLE.md` bans. New content must follow one of them. I recommend Kettle Rise.
11. **"Existing places must match" stops me fixing those five camps.** You need to choose (question 2 below).
12. **"Warm snow" is falling specks**, which the style rules ban, though the old meadow already drifts pollen. I would allow this one exception, use it only for the story, and remove the pollen so the ash stands out.
13. **The brief needs night; the locked lighting has none.** There is one dim mood and one bright one. Night has to be a planned addition.
14. **Lantern orange means "a cat is keeping this warm".** Moths need a colour of their own. I suggest pale silver-green.

### Technical conflicts

15. **The code assumes one world.** Nine source files read a single map, lantern and camp list, and the goal is a fixed four-step sequence. This must be split into regions before chapter 2. The meadow has to come out identical, and the reference shots will check that.
16. **The gamepad has no free buttons.** All 16 are used, and Flicker needs three. The d-pad only repeats the left stick, so I would give it to her.
17. **Old saves must stay at version 1.** Any other number makes the loader reset everything, including settings. New data must be added as optional fields, and the six camp ids can never change. A save with the lantern already lit should be asked "Blaze or Ember?" at the lantern.
18. **Blaze adds power to a hero with no stats.** Damage can rise without touching timing, but it shortens every fight. Cap it at around 15% or enemies stop mattering.
19. **Speed is unproven.** Some views already draw 1.4 million triangles. Test on your computer before adding a region.
20. **"Festival music" has nothing to play it.** There is no recorded music, and earlier rules ban synthetic sound where a recording could exist. The tune needs a real, free-to-use recording, or one from you.

### Names

| Your brief | Now | Suggestion |
| --- | --- | --- |
| Clover Vale | Lantern Meadow | Clover Vale is the region, and Lantern Meadow is the field in it |
| Lantern 1 | The First Lantern | Keep |
| The hollow trees, wreck, mural, moth city | Nothing | All new |
| CatBound (GitHub) | Whiskerbound (in game) | Your choice |

Your brief places Lanterns 1, 2, 4, 6 and 7 in named regions. Lanterns 3, 5, 8 and 9 have no clear home yet. I suggest 3 in Amberwood, 5 at the Saltwhisker harbour, 8 on the edge of the Hollow Night, and 9 inside it.

## The case against this plan

Fifteen chapters across seven regions is what a full studio team makes over years. Kettle Rise is one clearing, and it took a whole art pass. Built at full width, the likely result is seven thin regions full of the same "clear the camp" task, with a good story told in text boxes.

**What I recommend:** build chapters 1 and 2 to a finished standard, then decide. That covers waking in the lantern, Tansy, Marrow, Flicker, the first grey flakes, one Blaze or Ember choice with consequences, the Silkblade duel and a small Amberwood. If that is not moving and fun, thirteen more chapters will not fix it. If it is, the rest is repeating something that works.

If the scope must shrink later, cut regions before characters. Chapters 7, 9 and 12 could share places with their neighbours without losing a single reveal.

## Reference screenshots

Ten fixed views in `audit/reference/`, 1280 x 720: start with interface, hero, lantern dark, lantern lit, and all six camps. Taken twice, the average difference was at most 0.19 on a 0 to 255 scale, so a visible change will stand out.

Retake with `npx vite build && DSF=1 node tools/audit/shots.cjs <folder> r`.

## Questions for you

1. **Your brief was cut off.** It stops at "Team finishers combine her dust with". I am missing the rest of Flicker's combat, the content totals, and any later phases. Please send everything from there on.
2. **Should the five unfinished camps be brought up to Kettle Rise's standard, or stay frozen?** I recommend upgrading each one as the story reaches it, then retaking its reference shot.
3. **May I change the Shared Dusk rule** from 5 Ember to at least 3 of each?
4. **Chapters 1 and 2 first, or all of Act 1?** I recommend chapters 1 and 2.
