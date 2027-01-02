# CatBound

A 3D action RPG about a small cat knight with a sword that is far too big. In the game itself it is still called *Whiskerbound*.

**Playable now:** Act 1 of the story, chapters 1 to 5. Five regions, each with its own lantern, two or more
camps, over thirty people to talk to, and 42 favours on the side. Four weapons, six spells, eleven enemy types, two bosses, and
Flicker, a moth with three commands of her own.
**Still to do:** Acts 2 and 3, finishers with Flicker, sculpted versions of the
other enemies, and the rest of the meadow's art.

At each lantern you choose **Blaze** or **Ember**. Both help, both cost something, and you can change your
mind at the lantern later. You get about on foot, gate by gate, or on Hob's cart.

## Run it

```bash
npm install
npm run dev
```

`npm test` runs the gameplay tests, `npm run build` makes a deployable `dist/`, and
`npm run build:single` puts the game in one HTML file in `dist-single/`, with the music beside it in `sound/`.
Without that folder the game still runs, but has no music.

## On a phone

Open the same page. The left thumb is a stick that appears where you put it, the right thumb looks, and everything else is a
button. It works sideways or upright; sideways shows more. Settings can keep it sideways even when the phone's rotation is locked,
and can swap the control pad to the right. Phones start on low graphics, which can be changed in Settings.
`src/input/touch.ts` reads the fingers, `src/ui/thumbs.ts` draws the buttons, and the last part of `style.css` moves the rest.
`node tools/audit/phone.cjs <folder> "iPhone 13 landscape"` plays the built page with emulated fingers and takes pictures.

## Where things live

| Folder | Holds |
| --- | --- |
| `src/data` | Every tuning number, weapon, spell, enemy, camp, key binding and line of text |
| `src/core` | Fixed 60 Hz loop, hit-stop, the simulation, events, maths |
| `src/player` `src/combat` `src/enemies` | Rules, plus a separate `*View` file for how each looks |
| `src/story` | Chapters, dialogue, choices, Flicker, and the people you meet. `script.ts` holds every line with its camera and acting cues, `director.ts` picks the shots, `acting.ts` holds the gestures, `film.ts` is the opening, `missions.ts` the jobs that are not fights, `arrival.ts` the way into each region, `rests.ts` the places to sit |
| `src/world` | Terrain, physics, scenery and lighting. `kit.ts` builds the houses, boats and trees |
| `src/camera` `src/input` `src/ui` `src/audio` `src/vfx` `src/save` | As named |
| `src/assets` | Sculpted models, the older procedural ones, materials, model registry |

The simulation never touches rendering. It sends events that visuals, sound and UI react to,
which is why the tests can play the game without a browser.

## Swapping in glTF models

Put the file in `public/`, then add its path to `MODEL_FILES` in `src/assets/registry.ts`.
Name nodes as in `src/assets/models.ts` (`body`, `head`, `handR`...) to get the animations.
A missing file falls back to the procedural model.

## Debugging

Open with `#debug` (always on in dev) and use `wb` in the console. `wb.step(16.7)` advances one
frame, `wb.resume()` returns to normal, and `wb.sim` is the live simulation. `#debug,plain` runs the first
meadow without the story.

After `npx vite build`: `node tools/audit/smoke.cjs` plays the built page, `node tools/audit/shots.cjs <folder> r`
retakes the ten locked reference views, and `node tools/audit/regions.cjs <folder>` photographs the story regions.
`node tools/audit/film.cjs <folder> film 2,9,24` photographs the opening at those seconds, and `film.cjs <folder> hollows:0:joined` photographs every line of a scene.

## How ambiguous parts of the spec were read

- **Shift is both dodge and gallop.** It rolls at once, then gallops if still held and out of combat.
- **Left click is both light and heavy.** The swing starts on press. Still holding at 0.14 s turns it
  into a charge. Letting go early gives the light attack, so no click is wasted.
- **Dodge cooldown (0.6 s)** counts from the start of the roll. Change `DODGE.cooldown` if you meant the end.
- **Slow motion** also slows marker fills, so damage still lands exactly when a marker is full.
- **"Within 60 degrees"** means up to 60 degrees either side of the hero's aim.
- **"Light hits restore mana"** is per enemy hit. Outside combat mana also trickles back to 45, so nobody starts a fight empty.
- **"Twin claws, low damage"** is per hit. Their total output is close to the sword's once critical hits build up.
- **Staff aim and still casts** follow the camera. Everything else follows the stick, then the assist.
- **Dodging out of a cast** before it goes off costs no mana.
- **Mending** does not use up one of the two turns a group shares, because it is harmless. The healer's own attacks do.

## Plan

Act 2 (chapters 6 to 10), then Act 3 (chapters 11 to 15). `LORE.md` holds the whole story and what each chapter
may reveal. It spoils everything.

## Art, sound and credits

`STYLE.md` holds the style rules and `AUDIT.md` the findings behind them. Sculpts are built by `tools/sculpt`
and sounds are cut by `tools/sound/cut.py`. The score is written in `tools/sound/score.py` and played on recorded instruments by `band.py`;
`src/audio/score.ts` decides what plays. Nothing in the game is synthesised. Recordings and textures are all CC0, listed in `SOUND-CREDITS.md`.

## Combat rebuild: the test room

**His warnings** (`src/duel/warn.ts`). As he winds up, his weapon and the floor under him take the colour of the answer: blue is parry, green is jump, pink is dodge. A ring then closes on Wick, always at the same speed, and reaches his feet when it is time to press. It is a plain line to parry, toothed to jump and dashed to dodge, so it does not depend on colour, and each answer keeps its own sound. False Knock looks like a Knock until its ring comes. Nothing here changes when a blow lands. The menu can leave out the words, or the ring as well.

**The fight's music** (`src/duel/battle.ts`, `tools/sound/battle.py`). Four layers of one 38-second loop: drums and low strings, brass, the tune, and bells with a fast line on top. The first two play from the start, the tune joins at 80% of his health, and the last when he is under 35% or Wick is under 30. It stops for the entrance, the rescue in the first meeting, his death and a loss.

The new combat lives in `src/duel/` and on its own page, `combat.html`. The story game does not use it yet. `src/duel/tale.ts` plays the first meeting from chapter 1 on top of the fight; the menu can switch it off. `src/duel/entrance.ts` is the filmed entrance in front of either fight: fifteen seconds, any button skips it, and `duel.begin(true)` plays it. It needs only a `Duel`, so it can move into the story game with the fight. `src/duel/ending.ts` is how he dies, from chapters 9 and 10: a last blow to parry or let come, his bell to ring three times, one moth to let him go with and to fly, and a knock to finish. `src/duel/dirge.ts` plays its music, which `python3 tools/sound/dirge.py src/duel/music` renders (needs numpy, scipy, ffmpeg and the two libraries in SOUND-CREDITS.md). It plays when the rematch is won, never in the first meeting; retry skips it. The menu's "Test: see the ending" button (`finale` in `main.ts`) is temporary.

- `npm run dev`, then open `/combat.html`. `npm run build:room` makes one file, `dist-room/combat.html`.
- `pose.ts` holds one set of poses that both the fight and the picture read, `duel.ts` the fight itself, `wick.ts` and `keeper.ts` every number.
- `director.ts` picks his next move from distance, what he did lately and what the player keeps doing. It never sees a button press. `snuffer.ts` and `body.ts` hold his poses for each move.
- `settings.ts` is the controls page and the tap-to-the-beat test.
- `arms.ts` holds the four weapons: sword, claws, hammer and staff. All four parry on the same frames for the same reward, and a test holds them to it.
- `powers.ts` holds the story's six spells and Flicker's three tricks. Frost Paw and Gale Tail wait longer here than in the story, and hits give less mana, because one man alone is hit far more often. `props.ts` draws what they leave in the air.
- `panel.ts` draws the ring of abilities. The mouse wheel (LT + R3 or L3 on a pad) picks one, and pressing the wheel, B, or LT + RT uses it. Every ability also has its own key.
- He is an early boss, so everything he does is slowed by `KEEPER.slow` (1.6), and the Swat he answers non-stop swinging with by `KEEPER.swat` (1.3). A parry counts up to 13 frames early and is sharp up to 7. Set it to 1 for the speed his moves are written in.
- Healing: five cups of 40, which he can punish, and Healing Purr, which goes on while you fight. Spells do twice the story's harm for their size.
- Known shortcuts: the running, rolling, falling and vaulting swings share one set of body motions between the weapons, at different speeds, and so does the staff's riposte. The scarf hook waits for his second form, which has something to hook.
- `node tools/bots/run.mjs [fights] [names]` plays the balance bots and prints the table. `tools/bots/minds.ts` says how each one plays; the human ones are guesses, not measurements.
- `tests/duel.test.ts` checks parry windows, cancels, equal results at 30, 60 and 144 frames a second, button mashing, the director's limits and every attack's answer.
- `node tools/audit/duel.cjs measure | keys | kit | page | sheet <move> <out.jpg>` looks at the drawn result.

The fight stands in the Court of the First Lantern. Nothing in this list can change a hit: the picture only listens to the fight.

- `air.ts` is the sky, haze, wind and candlelight that every surface shares. `dusk()` puts a material under them.
- `court.ts` builds the ruin, the lantern, the cliffs and the ash. `ground.ts` paints the wet floor. `candles.ts` runs the 24 candles: a sharp parry lights one, a hit blows out two. They light the floor through one small map, not 24 lights.
- `lens.ts` takes the scene to the screen: dark corners, glow from true light sources only, light shafts, tone, grading, edge smoothing. `TIERS` holds what Low, Medium and High draw.
- `gauge.ts` is the "Time this computer" button. It times the fight and what each effect costs on the machine it runs on.
- `node tools/audit/views.cjs <folder>` takes the same five pictures every time, `python3 tools/audit/readable.py <folder>` scores how clearly the fighters stand out in grey, and `node tools/audit/court.cjs candles | timing | edges <out.jpg> | gauge` checks the rest.

The lamp-keeper's body, the court and its textures are made in code, written by an AI. Every sound is a recording already listed in `SOUND-CREDITS.md`.

## The picture, outside the fight

- `src/vfx/cinema.ts` is the one lens for playing, scenes, the opening film and the journey: shade in corners, glow from things that really are bright, sun through the trees, focus, and a film curve instead of a hard cut to white. `look` says what is in focus; `aimLens` and `aimTrip` in `main.ts` set it. While somebody is playing nothing is ever out of focus.
- `src/world/turf.ts` is the ground, grass and stamped trees that all five chapters share.
- `makeSky` in `src/world/air.ts` has clouds that shade themselves, from one noise picture made at the start.
- Low quality keeps the glow and the focus, and drops the corner shade.
- The moth ship in `src/duel/ashes.ts` floats at `SEA`, the same height as the town's shore. Anything else put out there has to use it too.
- "Test: the ending" in the pause menu runs from the last blow through the lamp and the ash into the journey, and saves nothing. Temporary.

## How they meet

In the ambush at the First Lantern Wick is knocked flat (`pinned` in `src/story/story.ts`), Flicker throws dust in everything's eyes, and the player lands the last blows. While `sim.fated` is set he cannot die and the fight cannot end without her. The Snuffer is not in it: he is met once, at the top of the mountain, at the author's word. `tools/audit/meeting.cjs` plays the whole of it. `beside()` in `script.ts` says whether Flicker is with Wick or hiding from the villagers.

## People, favours, upgrades and the map

- **People.** `src/data/folk.ts` says who lives where and what they say; `src/story/folkWear.ts` dresses them.
- **Favours.** `src/story/quests.ts` holds all 42, in the order they come up. Eleven came later: six of them (`from`) go back to somebody already helped, once the story has moved on. Each opens as its chapter goes on. `errands.ts` holds the ten kinds of work (sheep, races, trails, rhythms, a flame in the wind and so on), `errandView.ts` draws them, and `side.ts` keeps track. A finished favour leaves a keepsake, and keepsakes open the better upgrades.
- **Upgrades.** 60 (158 levels), in seven branches, from 18 makers, in `src/story/state.ts`. What they do to the rules is in `src/combat/perks.ts`. They are bought from whoever makes them, with petals, in person. The Snuffer's fight does not use them. Marrow (every chapter), Moss and Hob each have a bench: `src/story/bench.ts` (drawn by `shop.ts`) finds it a clear, level spot off the road, walks the maker to it, sits Wick down, and plays about eleven seconds of work. Hold to skip. Nothing can be bought from the menu anywhere else.
- **The book.** `src/ui/book.ts` and `menu.ts` (weapons), drawn with `art.ts` (icons), `pics/` (portraits), `stats.ts` (what an upgrade does, as numbers). Map, journal, upgrades, people, weapons. The Book button is always on screen: M on a keyboard, View on a pad, a tap on a phone. `sheet.ts` draws the map from the real region data. It is inked in where Wick has walked (`trod` in the save); places not reached are clouds and question marks.
- **Advancements.** `src/story/feats.ts`: 61 of them in five trees, and the percentage at the top of the journal. They are worked out from the save, plus a few counters (`tally`), so an old save gets credit for what it had already done. The percentage never goes down, not even in another life.
- **Getting about.** Walk (the map can mark the road, gate by gate), or ride with Hob (`src/story/ride.ts`). The cart drives the real road out of one region and into the next. Interact cuts it short. There is no warp, apart from the test buttons.
- **Playing on.** Marrow's ring (up to 30 waves), favours done again against the clock, and another life once Act 1 is over.
- **How long it is.** `npx vitest run tests/favours-blaze.test.ts --silent=false` has a bot play everything and prints the minutes. `tests/later.test.ts` plays each newer favour by itself, and then everything left over once the story is done. It never gets lost, skips most of the reading, and does not explore, so a person takes longer. Before this work: 16.2 minutes. Now: 37 (Blaze) and 41 (Ember).
- `node tools/audit/book.cjs <out> [device]` checks the map, benches, cart and another life with real clicks or taps. `book.cjs <out> new` checks that a new game names no place nobody has found.
- `node tools/audit/bench.cjs <out> [region] [who]` buys something from each bench and sits through the work.

Everything here that was made up is listed under SUGGESTIONS in `docs/story/CHAPTERS.md`.

## The climb

The rules are in `src/story/climb.ts`, on a flat map. `src/world/crag.ts` turns that map into one cliff: beds, joints, wax and shelves are a single surface, and the holds are broken out of it. It is cut in code when it is first needed (about 0.8 s here) and only stands while somebody is on it; from the water, the older, cheaper mountain is used. `src/story/climbView.ts` gives every paw a real hold and keeps it there while the body moves.

- The route, rests, saves and challenges are the same as before. The pace is a little slower, and getting over an edge takes 0.85 s.
- **Not in the blueprint, and kept at the author's word:** once, at 44.6 m, a hold breaks and Flicker catches Wick's paw. It cannot be failed and nothing is said (`SNAP` in `climb.ts`).
- "Climb" in the pause menu goes straight there. Temporary, with the other test buttons.

## The five places

Each chapter has its own ground, trees, air and sky. The looks are in `src/data/regions.ts`, the ground patterns in `src/world/turf.ts`, what drifts in the air in `src/world/ambient.ts`, and what stands about in the tables at the top of `src/world/place.ts`. The harbour is the one place that is looked back at from outside, from the boat and from the mountain, so the rest of its island (hills, firs, points and sea stacks) is in `src/world/headland.ts`.

| Chapter | Place | Ground | In the air |
| --- | --- | --- | --- |
| 1 | Lantern Meadow, a spring morning | grass and flowers under chalk cliffs | petals, pollen |
| 2 | Amberwood, late autumn | fallen leaves, pumpkins, low open hills | leaves, chimney smoke |
| 3 | The Hollows, deep forest | moss, ferns, glowing mushrooms, giant trees | fireflies, mist |
| 4 | Saltwhisker Coast | dunes, shells, whale ribs, coral stacks | blown sand, gulls |
| 5 | Bristle Harbour, before a storm | wet cobbles, painted houses, firs | drizzle |

Nothing a player can bump into was moved for this, so old saves stand where they stood. All of it is built in code; no new files or sources were added.

- "Test: go to" in the pause menu visits any chapter, or the boat. "Change the light" turns the lantern there. Nothing is saved until "Back to my game". Temporary: `WARPS` in `src/ui/menu.ts` and `visit()` in `src/main.ts`.
- `node tools/audit/warp.cjs <out>` checks those buttons and that the save comes back as it was. `node tools/audit/sweep.cjs <out> <region> [from] [to]` starts every step of a chapter, uses what it points at, and photographs both.
