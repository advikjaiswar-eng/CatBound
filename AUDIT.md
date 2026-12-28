# Whiskerbound: art and sound audit

Step 1 only. Nothing in the game has been changed.

**Verdict.** It looks like a tidy tech demo of "cute low-poly game". Everything is equally bright, equally round, equally saturated and equally busy, so nothing was chosen. The sound is worse than the picture: there is not one recording in the game.

## The screenshots

In `audit/before/`, 1920 x 1080. Retake them with `npx vite build && node tools/audit/shots.cjs <folder>`. The seed, steps and cameras are fixed, so later shots will line up.

| Shot | File | Shot | File |
| --- | --- | --- | --- |
| Hero | `01-hero` | Combat | `06-combat` |
| Enemy (Fluffmite) | `02-enemy` | Boss **stand-in** | `07-boss-stand-in` |
| View: lantern | `03-lantern` | HUD | `08-hud` |
| View: Kettle Rise | `04-kettle-rise` | Pause menu | `09-menu` |
| View: woods and cliff | `05-woods-and-cliff` | Death | `10-death` |

**There is no boss in this game.** Shot 7 is the Silkblade, the toughest normal enemy. `11-loadout-extra` and `12-title-extra` are extras.

Measured on shots 3 to 6 and 8, on a 0 to 255 brightness scale: the darkest 5% of the picture sits at 108 to 123. There are no real darks. The art and data files hold 176 different colour values.

## The 20 worst tells, worst first

"You" means I need something from you. "Me" means I can do it in code.

### Sound

**1. Every sound is an oscillator or filtered static.** *Supply: you.*
- Where: all of `src/audio/audio.ts`. `tone()` and `hiss()` make everything, and `hiss()` always reads the same one second of random noise.
- Why: a sword on a copper kettle, a paw on grass and a menu click share one material. It sounds like a web toy.
- Fix: delete `tone`, `hiss`, `meow` and `spell`. Replace them with a sample player fed by the shopping list below. Light hits become blade scrape + fur or copper thud + short outdoor tail.

**2. The music never stops and says nothing.** *Supply: you.*
- Where: `update()` in `audio.ts`, line 162.
- Why: one plucked eight-note pattern at 112 bpm over a four-bar root loop. Combat only fades in a kick, a snare and a saw bass, and the fade ignores the bar line.
- Fix: delete the generator. Exploration is silent by default. One 4 to 6 note theme plays when a camp is cleared and when the lantern lights. Combat music enters and leaves on a bar.

**3. The cat has a synthesiser for a throat.** *Supply: you.*
- Where: `meow()`, line 155, and the purr, which is 60 sawtooth blips.
- Why: the hero's voice is the one sound every player can judge. This one plays on every hit taken, always at the same pitch.
- Fix: one real cat, recorded close. Six short complaints, three effort chirps and one long purr. Voice about one hit in three, never twice in a row.

**4. There is no place in the sound.** *Supply: you for ambience, me for the rest.*
- Where: all sounds go straight to one stereo bus, with no panning, distance, reverb or ambience.
- Why: a Fizzbug behind you sounds exactly like one in your face. When the music stops, the meadow is dead silent.
- Fix: place each sound at its enemy in 3D. Add one outdoor impulse response with a faint cliff slap. Add a quiet grass bed, plus a rare bird, creaking rope post and kettle tick at irregular gaps.

### Characters

**5. The hero is spheres pushed together.** *Supply: you, ideally.*
- Where: shot 1, `hero()` in `models.ts`, line 12.
- Why: ball head, ball cheeks, ball shoulders, ball paws. The forehead patch pokes through the circlet, the gem has collided with it, the whiskers are planks and the arms are pipes. The dead-centre glossy eyes are stock cute.
- Fix: one continuous sculpted mesh. Narrower muzzle, small low eyes, one torn ear, heavier hips. One shoulder guard, not two, because the sword arm needs it. Remove the forehead gem and the skirt flare.

**6. The enemies share one face.** *Me.*
- Where: shot 2, `face()`, line 72. Nine of the eleven enemies use it. Only the Hushbell and Silkblade do not.
- Why: the same white balls, black pupils and tilted plank eyebrows on lint, a kettle, a mole and a pumpkin.
- Fix: delete `face()`. The Fluffmite gets two mismatched buttons caught in the lint. The Kettleback gets no face, just dark behind the lid. Others are designed one by one as their area comes up. Remove the Fluffmite's crystal spikes: lint has loops and trailing threads, not thorns.

**7. Everything breathes on a sine wave.** *Supply: you for clips, me for a stopgap.*
- Where: `heroView.ts` lines 136, 302 and 311, and 23 lines in `enemyView.ts`.
- Why: constant even bobbing, the scarf flapping at a fixed rate in still air, and the same waves on every member of a species.
- Fix: authored clips for the hero first: idle, run, three attacks, dodge, hurt and death. Until then, replace the bobbing with held poses and rare weight shifts. One habit each: the hero rests the blade tip on the ground, and the Kettleback nudges its lid straight.

**8. A thick black outline around characters only.** *Me.*
- Where: shots 1 and 2, `outlineMaterial`, `materials.ts` line 76.
- Why: it frays into double lines at the ear tips, rings every whisker and makes characters look pasted onto a world without outlines.
- Fix: delete the outline and the bright rim light in the toon shader. Separate characters by value instead: ground kept lighter and duller than anything that fights.

### World

**9. Props are scattered by a random number generator.** *Me.*
- Where: shots 4 and 5, `scatter()`, `terrain.ts` line 102.
- Why: 120 trees, 26 yarn balls and 22 posts, dropped with a minimum gap. Half the trees stand within 7 m of the next one, so the result is an orchard of lollipops. A yarn ball sits wherever the dice fell.
- Fix: delete `scatter()`. Hand-place about 45 trees in three woods with open grass between them. Keep 7 yarn balls, each with a trail showing where it rolled from. Keep 9 posts, 2 snapped and 1 with its rope half unwound.

**10. One tree, cloned 120 times.** *Me.*
- Where: shot 5, `tree()`, line 150.
- Why: identical blobs and identical rope rings at the same height on every trunk, including trees nobody has touched. Only colour and scale change. Pink and yellow trees are dotted through the green like sweets.
- Fix: three shapes: upright, leaning from the wind, and storm-broken with a stump. Rope only on trees by a path, at cat height, and scratched on the path side. Green trees everywhere, with one blossom tree beside the lantern.

**11. The cliffs are smeared purple plasticine.** *Me, or you for a scanned rock texture.*
- Where: shots 4 and 5, the `band` line, `worldView.ts` line 25.
- Why: stretched sine-wave stripes with blurred zigzags, the same height all the way round, like a bowl. Nothing in the colour or shape says rock.
- Fix: grey-brown limestone in broken ledges, with rubble at the foot and dark streaks below the overhangs. Drop the rim on the south side to one low gap with sky behind it.

**12. Pink light beams mark every camp.** *Me. Needs your decision A.*
- Where: shots 3, 4 and 8, `makeBeacons()`, line 208.
- Why: glowing pillars are the most copied shortcut in open-world games. They also pull the eye off the lantern in every wide view.
- Fix: delete the six pink beams. Each camp earns its own landmark: steam at Kettle Rise, a leaning bell frame at the Hushed Chapel, red yarn strung across the trees at the Knitting Circle.

**13. The paths are airbrushed.** *Me.*
- Where: shots 6 and 8, `groundColor()` and `pathAt()`.
- Why: a blurred orange stripe on a green carpet, with no rut, stone, puddle or edge. Up close there is no surface at all.
- Fix: narrow the path, wear it lowest in the middle, break the edge with turf clumps and add a second faint track where cats cut the corner. Add dry soil grain and a few set stones only at the lantern.

**14. Grass and flowers cover everything equally.** *Me.*
- Where: shots 3 to 5, `makeGrass()` and `makeFlowers()`.
- Why: every metre gets the same blades, so there is nowhere to rest the eye. The flowers are flat paper stars.
- Fix: short cropped turf by default, with long grass only at tree roots, camp edges and the cliff foot. Cut the flowers from as many as 1,500 to about 200, in two real patches.

### Light

**15. Purple-to-blue sky, and no darkness.** *Me.*
- Where: shots 2 and 3, `MOODS.dim`, line 9.
- Why: a lavender gradient with a peach horizon. A strong sky fill (1.45 against a sun of 2.5) lifts every shadow to mid-grey, so noon and dusk look alike. The clouds are blurry blobs.
- Fix: before the lantern, a flat pewter overcast with one weak low sun. Cut the fill to about 0.5 and let the woods and cliff foot go dark. After the lantern, plain warm daylight. Delete the wide sun halo and the small round clouds.

**16. White dots drift everywhere, always.** *Me.*
- Where: shots 6 to 10, `vfx.ts` line 337: 16 motes a second, forever.
- Why: floating specks are the default way to add "atmosphere". They read as dead pixels.
- Fix: delete them. Seeds lift only when the hero runs through long grass.

**17. Every event bursts, rings and flashes.** *Me.*
- Where: shot 7, `vfx.ts` lines 252 to 285.
- Why: jumping, casting, swapping weapon, healing and dying all throw particles from one shared pool. A normal hit gets sparks, a white pop and coloured debris, so a critical hit has nowhere to go. Being hurt also turns the hero solid white and the screen red.
- Fix: normal hit: a few bits of the struck material and nothing else. Heavy hit: dust and torn turf. White flash for critical hits and shield breaks only. Remove the bursts on weapon swap, charge and evade. Being hurt shows on the cat, not as a red screen.

### Screen and words

**18. The interface is a mobile-game template.** *Supply: typeface approval.*
- Where: shots 8, 9 and 11, `style.css`.
- Why: rounded cream cards, thick outlines, chunky drop shadows, yellow buttons, a paw badge and clip-art icons for flame, bolt, heart and star.
- Fix: base it on one object, the hero's cloth quest roll. Undyed linen, stitched edges, and marks sewn in one thread colour. Health becomes a strip of stitches that come undone. No rounded cards, shadows or badge.

**19. The fonts were never included.** *Me, if you approve the choice.*
- Where: every shot. `style.css` line 1 asks for Baloo 2 and Fredoka, but neither ships with the game.
- Why: each player gets whatever their computer has. These shots fell back to Inter, the default look of the web. White text with a fat outline finishes the effect.
- Fix: ship two open-licence fonts from Google Fonts' public repository. My picks are IM Fell English for titles and Alegreya Sans for reading. No outlines.

**20. The screen explains itself, then jokes about it.** *Me, but read the lines.*
- Where: shots 6 to 10, `text.ts`, `hud.ts` line 45 and `weapons.ts`.
- Why: eight lines of controls sit on screen for 40 seconds and a frame counter never leaves. A banner covers the enemy mid-fight (shots 6 and 7). Every line is a quip: "Overcompensator", "Loud Opinion", "Lint removed", "Zero patience". Nobody in the world is ever mentioned.
- Fix: show one control the first time it matters, then never again. Move the frame counter to debug. Banners appear only when nobody is fighting. At most one joke per area. Items name a person or place: "Hammer. Dunmore the cooper's, until the kettles came."

### Smaller faults, found on the way

- The round contact shadow is cut off by the slope and shows a hard polygon edge at the hero's foot (shot 1).
- Dark single grass triangles poke up along the paths (shots 1 and 6).
- "Eight lives left" shows on every death, so the count is a lie by the second one.
- The pause menu's control list runs off the bottom of the screen (shot 9).
- Three effect names use exclamation marks: "Purrfect!", "Shatter!", "Fire tornado!".

## Every sound in the game

**Source for all of them: generated live by code in `src/audio/audio.ts`. No files, no recordings, no licences to log.** All of them must be replaced.

| Group | Sounds |
| --- | --- |
| Hero | light swing, heavy swing, charge start, charge ready, jump, land, dodge, perfect dodge, ground slam, hurt (with meow), death, respawn, footstep, gallop step |
| Hits | hit (light, heavy, critical), blocked, shield break, stagger, area hit, shatter |
| Weapons | weapon swap, staff shot, staff heavy shot |
| Spells | cast start, cast refused, Flame Ring, Frost Paw, Thunder Pounce, lightning arc, Healing Purr, purr interrupted, Gale Tail, fire tornado, Star Fall, star landing, burn or wind tick, freeze |
| Enemies | noticed you, attack warning (ground and thrown), attack landing, burrow and emerge, explosion, sidestep, healing, summon, defeat |
| World | camp cleared, lantern ready, ambush, lantern lit |
| Interface | menu click |
| Music | one generated loop with a combat layer |

The attack warning is one soft triangle tone shared by every ground attack, so the most important sound in the game is also the least distinct.

## Shopping list

**Correction (Step 3).** I first wrote that recordings could not be fetched from here. That was wrong. freesound.org itself is blocked, but the FSD50K mirror of Freesound clips on Hugging Face is reachable, with author and licence for every clip. The recordings now in the game come from there and are all CC0; see `SOUND-CREDITS.md`. The list below still applies to anything that mirror does not cover well.

| Need | Files | Search terms |
| --- | --- | --- |
| Blade swing | 6 light, 3 heavy | `sword swing real foley`, `heavy stick swing air` |
| Blade contact | 6 | `sword scrape metal short`, `knife scrape` |
| Soft body | 6 | `pillow punch`, `wool coat hit`, `cushion thud` |
| Copper body | 6 + 2 breaks | `copper pot hit`, `kettle lid drop` |
| Hammer | 5 | `wooden mallet ground`, `sledgehammer earth` |
| Steps on grass and soil | 10 each | `footsteps grass barefoot`, `dog walking dirt path` |
| Cloth and buckles | 8 each | `leather jacket movement`, `belt buckle rattle` |
| One real cat | 6 cross, 3 chirps, 1 purr of 20 s | `cat annoyed meow close`, `cat chirp trill`, `cat purr close mic` |
| Attack warnings | 3 per enemy type | `yarn rustle`, `kettle steam hiss`, `small bell damped`, `wood creak short` |
| Fire, ice, thunder, wind | 3 each | `fire whoosh torch real`, `ice crack lake`, `thunder crack close`, `wind gust gap` |
| Ambience | 1 bed of 3 min, 12 details | `meadow quiet wind no birds`, `single blackbird distant`, `rope creak`, `kettle ticking cooling` |
| Interface | 5 | `linen fold`, `thread snap`, `button on wood` |
| Outdoor impulse response | 1 | `impulse response quarry`, `valley impulse response` |
| Theme | 3 short takes | Yours: 4 to 6 notes on one or two real instruments |

The best cheap upgrade is you, a phone, a coat, a saucepan and a cat.

## Decisions I need from you

- **A. Camp beams.** Removing them makes the camps harder to find. I recommend it, but playtest it.
- **B. How far to go.** Your brief asks for scanned wear and realism, but this is a cute cat game. I recommend *handmade*, not realistic: worn cloth, wool, copper and limestone on simple shapes. Scanned rock beside a cartoon cat would look like two games.
- **C. The gap before recordings arrive.** If I strip the synthetic sounds now, the game goes silent and attack warnings go with it. I recommend swapping each sound only when its recording is ready. The strict reading of your brief is silence.
- **D. Hero model and clips.** I can sculpt a better cat in code or Blender, but not one that equals a good character artist. The same goes for animation. If you can supply a rigged cat with clips, do it: items 5 and 7 are the ceiling on this whole pass.
- **E. Hit-stop.** Your Feel section wants it varied, but it is also part of combat timing, which you froze. I will leave it alone unless you say otherwise.

## What I did not check

- **Sound by ear.** I cannot listen. The sound findings come from reading the code.
- **Frame rate.** This machine has no graphics card, so I cannot say whether the game holds 60 FPS. The "fps" figure in the shots is meaningless.
- **Motion.** Judged from code and stills, not from watching it play.

## Proposed room for Step 3

Kettle Rise, the Fluffmite and the hero. It has the clearest story to tell (someone left the kettles on), a natural focal point, a cliff behind it, and it needs only soft and copper hit sounds to be complete.
