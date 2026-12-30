# Combat audit

Phase 0 of the combat rebuild. No game code was changed.

**The short version: the buttons are not slow. The bodies are lying.** Every action already starts on the next
simulation tick and shows on the first frame. The clank comes from what follows: damage lands before the weapon
arrives, arms jump between poses, and enemies hit you with circles on the floor instead of their bodies.

All numbers are frames at 60 a second unless they say otherwise.

## The 10 worst causes

The numbers are measured. The order is my judgement.

| # | Cause | What I measured | Fix |
|---|---|---|---|
| 1 | **Damage lands before the weapon does.** Everything inside the arc is hit on the first active frame, wherever the blade is. | At middle range, 9 of 12 melee moves deal damage while the blade is not touching the enemy. At the edge of range all 12 do, and 8 of them never touch at all. Worst sword case: the third hit lands with the blade behind Wick, 236 cm away, and the blade arrives 5 frames later. | Test the drawn blade's path each tick. Damage happens where and when it passes through a body. Cut reach to what the blade can touch. |
| 2 | **Enemies attack with floor markers, not bodies.** | On the hit frame, only 5 of 21 damaging attacks have the enemy's body or weapon touching Wick. 6 are dashes that have already gone past, 1 is thrown, 1 is an explosion, and 8 simply do not reach. With Wick 2.3 m away, well inside their range, close strikes by Silkblade and Sable stop about 140 cm short. The direction locks when the wind-up starts. Running sideways a quarter of a second later, with no dodge, avoids 15 of 21. | Real weapon and body hits, tracking that stops 8 frames before contact, and poses that show the attack. Markers only for area attacks. |
| 3 | **Arms and legs jump between poses.** The blade and body blend; hands and feet are set directly. | When a sword swing ends, the right hand moves 56 cm in one frame, while the blade takes 14 more frames to settle. Landing: 45 cm. Fire spell: 58 cm. Holding attack: 64 cm. | One pose system for the whole body: 3 frames in, a held key pose, then a proper ease out. |
| 4 | **There is no parry, and strings cannot work.** | After any hit you cannot be hurt for 36 frames. A second blow after 14, 18 or 30 frames is ignored. Nearly every gap in your boss strings is 14 to 28 frames, so once one blow lands, the next one is harmless. | Build the parry. Replace the 36 frames of safety with rules for each string. |
| 5 | **Presses are thrown away.** | Across all light attacks, 39% of attack presses and 48% of jump presses do nothing. On the sword's third hit, attack is lost for the first 17 of 34 frames. While hurt, the first 6 frames lose everything. Dodge is lost for 26 of its own 27 frames and most of a jump. | One 8-frame buffer that keeps the newest press. Shorter recoveries, so 8 frames is enough. |
| 6 | **Hit-stop freezes the whole fight.** | Your hits delay every other enemy. A 36-frame wind-up beside you arrives 2 to 14 frames late, depending on your weapon and critical hits. You cannot learn a rhythm that your own sword keeps moving. | Freeze only the two fighters. See decision 1 below. |
| 7 | **One button means both "light" and "charge".** | Hold attack for 10 frames instead of 9 and Wick switches to a different pose. The hit then waits until you let go: frame 12 instead of 10, or 32 for a half-second press. | Swing on the press. Charging grows out of the held button after the first swing. |
| 8 | **Feet skate.** | Walking, the planted foot slides 2.2 m for every 4 m travelled. Running, 1.3 m in 8. In a one-second sword combo the feet slide 3.9 m while Wick moves 1.6 m. | Lock the planted foot to the ground. Attacks get real steps. |
| 9 | **On a fast screen, limbs run at 60 while the body runs at 144.** | At 144 frames a second, 162 of 315 attack frames show no new arm pose. | Interpolate poses the same way as positions. |
| 10 | **Attacks behind you hit without Wick facing them.** | A locked swing at an enemy directly behind lands with Wick still 69 degrees off. At 150 degrees it is 39 off. | Turn during startup only, up to 60 degrees. Beyond that the swing misses, as it should. |

![The exact frame damage lands, for four attacks](audit/combat/damage-frame.jpg)

*The exact frame each attack deals damage. In the hammer picture the enemy is 4 m away, outside the frame.*

## What is already good, and should survive

- **Response.** Every action starts on tick 1 and is visible on frame 1.
- **Dodge cancels.** It already cancels startup and recovery, but not active frames, for every ground attack.
- **Frame rate does not change the fight.** The same key presses at 30, 60 and 144 frames a second gave the same
  hits, each within one drawn frame of the others. One dodge came 50 ms later at 30.
- **Freezing does not lose presses.** Presses made during hit-stop are kept and used afterwards. The losses are cause 5.
- **Script cost is small.** Eight awake enemies take 0.5 ms a frame, 2.8 ms at worst. Drawing is not included.

## Decisions I need from you

Four rules in the brief work against each other. I will use my suggestion unless you say otherwise.

1. **Hit-stop breaks the Twelve Tolls rhythm.** A perfect parry freezes the boss for 5 frames. Over 12 parries that
   moves the end of the string by a full second, and the rhythm depends on how many you landed.
   *Suggestion:* the boss's pose freezes, but its attack clock keeps running and the pose catches up.
2. **Guard outlasts recovery.** A press guards until frame 24, but a missed parry recovers in 14. Tapping parry every
   24 frames would then guard forever, and mashing parry is supposed to lose.
   *Suggestion:* guard ends when Wick acts again, so it runs from frame 10 to 14.
3. **"No startup" against "cannot cancel active frames".** Today's active frames last 5 or 6 on the sword, up to 6 on the hammer
   and 21 on the claws heavy. A parry pressed in that time comes out late and feels ignored.
   *Suggestion:* no move of Wick's has more than 3 active frames in a row.
4. **Held Parry shares a button with parry.** Holding for a Toll looks like a missed parry on frame 10.
   *Suggestion:* while the button is down there is no miss. Recovery starts only on release.

## The strongest case against a full rebuild

The controls respond well and the simulation is stable. Fixing causes 1, 3 and 6 alone would remove much of the
clank for far less work, and would keep the phone version working. I still think the rebuild is right, because a parry game
cannot stand on enemies that never touch you. But there are two real risks:

- **Animation is the biggest one.** Every pose in this game is hand-written maths. Snap, hold and ease can be done
  that way, but it may not reach a quality people pay for. Judge the poses in Phase 1, before we build a boss on them.
- **Phones.** The touch layout has no parry button. I would keep the current online version as it is until touch gets
  its own pass.

## Players who do only one thing

Ten fights each, up to two minutes, against today's enemies. A hard game should beat all of them.

| Fight | Mash attack | Hold and release attack | Mash dodge, one attack between |
|---|---|---|---|
| Sable | never wins | never wins | staff wins 10 of 10 with 97 health; others never win |
| The Ship's Boiler | never wins | never wins | never wins |
| Silkblade | sword, claws, hammer win 10 of 10; staff 3 | **hammer wins 10 of 10 without being hit**; others never win | staff 10 of 10, hammer 4; others never win |
| 4 Fluffmites, 1 Dartmoth | every weapon wins 10 of 10 | hammer and sword 10 of 10, claws 5; staff never | staff 10 of 10, sword 4, claws 2, hammer 1 |

Mashing attack already loses to both bosses, but it beats nearly everything else, and dodging with the staff beats Sable.

## Player attacks

"Lost" means a press on that tick does nothing. Other presses act at once or wait for the attack to allow them.
Startup counts the ticks before the first active one. Heavies are timed from release, after 36 frames of charge.
The staff's active frames are when it fires. The claws heavy hits 5 times inside its active frames.

| Move | Startup | Active | Recovery | Total | Can walk from | Attack lost | Jump lost | Dodge lost |
|---|---|---|---|---|---|---|---|---|
| sword light 1 | 8 | 9-13 | 11 | 24 | 18 | 1-6 | 1-10 | none |
| sword light 2 | 8 | 9-13 | 11 | 24 | 18 | 1-6 | 1-10 | none |
| sword light 3 | 11 | 12-17 | 17 | 34 | 27 | 1-17 | 1-19 | none |
| sword heavy | 5 | 6-10 | 28 | 38 | 28 | 1-18 | 1-20 | none |
| claws light 1 | 8 | 9-10 | 7 | 17 | 13 | 1-2 | 1-5 | none |
| claws light 2 | 8 | 9-10 | 7 | 17 | 13 | 1-2 | 1-5 | none |
| claws light 3 | 8 | 9-14 | 8 | 22 | 18 | 1-7 | 1-10 | none |
| claws heavy | 4 | 5-25 | 15 | 40 | 29 | 1-19 | 1-21 | 5-16 |
| hammer light 1 | 17 | 18-23 | 18 | 41 | 32 | 1-19 | 1-24 | none |
| hammer light 2 | 17 | 18-23 | 18 | 41 | 32 | 1-19 | 1-24 | none |
| hammer light 3 | 21 | 22-25 | 26 | 51 | 40 | 1-29 | 1-32 | none |
| hammer heavy | 9 | 10-14 | 42 | 56 | 44 | 1-34 | 1-36 | none |
| staff light 1 | 8 | 9-10 | 14 | 24 | 15 | 1-7 | 1-7 | none |
| staff light 2 | 8 | 9-10 | 14 | 24 | 15 | 1-7 | 1-7 | none |
| staff light 3 | 11 | 12-14 | 21 | 35 | 24 | 1-17 | 1-16 | none |
| staff heavy | 7 | 8-9 | 33 | 42 | 30 | 1-22 | 1-22 | none |

| Other states | Total | Attack lost | Dodge lost | Jump lost | Spell lost |
|---|---|---|---|---|---|
| sword slam landing | 20 | 1-11 | none | 1-13 | 1-8 |
| claws slam landing | 14 | 1-5 | none | 1-7 | 1-2 |
| hammer slam landing | 27 | 1-18 | none | 1-20 | 1-15 |
| staff slam landing | 21 | 1-12 | none | 1-14 | 1-9 |
| dodge | 27 | 1-17 | 1-26 | 1-19 | 1-14 |
| hurt | 15 | 1-6 | 1-6 | 1-8 | 1-3 |
| jump (air) | 39 | none | 1-30 | 1-32 | 1-27 |
| cast flame | 23 | 1-13 | none | 1-15 | 1-10 |
| cast frost | 22 | 1-12 | none | 1-14 | 1-9 |
| cast thunder | 6 | 1-6 | none | 1-6 | 1-3 |
| cast purr | 21 | 1-11 | none | 1-13 | 1-8 |
| cast gale | 24 | 1-14 | none | 1-16 | 1-11 |
| cast star | 72 | 1-60 | none | 1-60 | 1-60 |

- Presses were tried on the first 60 ticks of each state, so the 72-tick star spell may lose a few more.
- Dodge is invulnerable on ticks 3-17 of 27. It cannot be used again for 36 ticks from its start, or in the air.
- A buffered press lasts 9 ticks for attack and dodge, 7 for jump and 12 for spells.
- The newest press does not win. Press dodge, then attack, and you get the dodge. The order is always dodge, spell, jump, attack.
- Swapping weapons only works while standing or running, and is not buffered.

## From press to picture

Real key events, at 1920 x 1080. "Moved" is how far the fastest part of Wick travelled on the first frame.

| Action | Starts on frame | Seen on frame | Moved on frame 1 (pixels) |
|---|---|---|---|
| sword light, standing | 1 | 1 | 206 |
| claws light, standing | 1 | 1 | 29 |
| hammer light, standing | 1 | 1 | 194 |
| staff light, standing | 1 | 1 | 46 |
| sword light, running | 1 | 1 | 148 |
| sword charge (hold) | 1 | 1 | 206 |
| air slam | 1 | 1 | 66 |
| dodge, standing | 1 | 1 | 58 |
| dodge, running | 1 | 1 | 14 |
| jump, standing | 1 | 1 | 54 |
| jump, running | 1 | 1 | 30 |
| run from standing | 1 | 1 | 47 |
| swap weapon | 1 | 1 | 110 |
| spell: flame | 1 | 1 | 46 |
| spell: frost | 1 | 1 | 46 |
| spell: thunder | 1 | 1 | 46 |
| spell: gale | 1 | 1 | 46 |

Lock-on starts at once too, but only shows as a mark on the enemy and a turn of the camera.

## Does the weapon connect?

Gap between the drawn blade and the enemy's body on the frame damage lands. "Middle" is 60% of the attack's reach, "Side" is
the edge of its arc. The hammer's third hit and heavy are shockwaves, so some gap is fair, but they go off before the hammer lands.

| Move | Damage frame | Close | Middle | Furthest | Side | Ever touches at furthest? |
|---|---|---|---|---|---|---|
| sword light 1 | 10 | touching | touching | 43 cm | 95 cm | no |
| sword light 2 | 10 | touching | 26 cm | 72 cm | 150 cm | no |
| sword light 3 | 13 | 121 cm | 236 cm | 339 cm | 222 cm | no |
| sword heavy | 6 | 17 cm | 99 cm | 187 cm | 155 cm | yes |
| claws light 1 | 10 | touching | 17 cm | 77 cm | 67 cm | yes |
| claws light 2 | 10 | touching | 31 cm | 85 cm | 107 cm | no |
| claws light 3 | 10 | 86 cm | 155 cm | 227 cm | 111 cm | yes |
| claws heavy | 5 | touching | 16 cm | 93 cm | 98 cm | yes |
| hammer light 1 | 19 | touching | touching | 54 cm | 176 cm | no |
| hammer light 2 | 19 | touching | touching | 58 cm | 185 cm | no |
| hammer light 3 | 23 | 16 cm | 100 cm | 265 cm | 225 cm | no |
| hammer heavy | 10 | 42 cm | 223 cm | 446 cm | 318 cm | no |

## Enemy attacks

Damage happens on one single tick, when the floor marker fills. "Gap" is from the nearest visible part of the enemy to
Wick on that frame; dashing enemies have already gone past, and the Puffspitter throws. "Sidestep" is walking or running sideways from frame 16, with no dodge.
Nothing cancels these attacks except a stagger, a freeze, a lift or Flicker's Dazzle.

| Attack | Shape | Startup | Active | Recovery | Damage | Gap at hit | Sidestep |
|---|---|---|---|---|---|---|---|
| Fluffmite | cone | 36 | 1 | 54 | 9 | touching | walk hit, run safe |
| Dartmoth | line | 45 | 1 | 69 | 12 | 198 cm | walk safe, run safe |
| Puffspitter | lob | 60 | 1 | 66 | 11 | 812 cm | walk safe, run safe |
| Kettleback | circle | 57 | 1 | 84 | 18 | touching | walk safe, run safe |
| Dust Bunny | circle | 48 | 1 | 66 | 13 | 35 cm | walk safe, run safe |
| Dust Kit | cone | 30 | 1 | 48 | 5 | touching | walk hit, run safe |
| Fizzbug | blast | 60 | 1 | it dies | 22 | 80 cm | walk hit, run safe |
| Snagmole | burrow | 42 | 1 | 102 | 14 | 38 cm | walk hit, run safe |
| Hushbell | heal | 60 | 1 | 60 | - | no damage | - |
| Knitwitch | summon | 60 | 1 | 72 | - | no damage | - |
| Silkblade | cone | 36 | 1 | chains | 13 | 138 cm | walk hit, run hit |
| Silkblade, follow-up 1 | cone | 30 | 1 | chains | 13 | 140 cm | walk hit, run hit |
| Silkblade, follow-up 2 | line | 42 | 1 | 102 | 18 | 316 cm | walk safe, run safe |
| Sable, Knight of Dust | cone | 36 | 1 | chains | 13 | 138 cm | walk hit, run hit |
| Sable, Knight of Dust, follow-up 1 | cone | 30 | 1 | chains | 13 | 138 cm | walk hit, run hit |
| Sable, Knight of Dust, follow-up 2 | line | 42 | 1 | 102 | 18 | 308 cm | walk safe, run safe |
| Sable, Knight of Dust, second half, follow-up 1 | cone | 30 | 1 | chains | 13 | 138 cm | walk hit, run hit |
| Sable, Knight of Dust, second half, follow-up 2 | line | 39 | 1 | chains | 17 | 408 cm | walk safe, run safe |
| Sable, Knight of Dust, second half, follow-up 3 | circle | 51 | 1 | 126 | 20 | 138 cm | walk hit, run safe |
| The Ship's Boiler | circle | 60 | 1 | chains | 20 | touching | walk hit, run safe |
| The Ship's Boiler, follow-up 1 | line | 57 | 1 | 114 | 20 | 370 cm | walk safe, run safe |
| The Ship's Boiler, second half, follow-up 1 | line | 51 | 1 | chains | 20 | 370 cm | walk safe, run safe |
| The Ship's Boiler, second half, follow-up 2 | circle | 60 | 1 | 138 | 24 | touching | walk hit, run hit |

- Silkblade and Sable telegraph with very little: their bodies move about 30 to 40 pixels before a close strike.
- Within 3.6 m, both can dodge back as soon as your swing begins (`src/enemies/enemy.ts:272`). That is close to reading your button,
  which your rules forbid.

## Blends, turning and camera

| Thing | Measured |
|---|---|
| Blade into an attack | 90% there by frame 3 |
| Blade out of an attack | 14 frames to settle |
| Body lean into an attack / in every other state | about 4 / 9 frames to reach 95% (worked out from the code) |
| Hands and feet | no blend at all |
| Turning 90 / 180 degrees while running | 5 / 9 frames in the game, 8 / 13 on screen |
| Camera behind Wick at full run / in a dodge | 0.44 m / 0.67 m |
| Camera settles after stopping | 14 frames |
| Lock-on turn | halfway in 6 frames, 90% in 20 |
| Shake at the edge of the picture: light hit / critical / heavy / being hit | 4 / 9 / 7 / 12 pixels |

The camera is not a main cause. Light-hit shake already fits your rule.

## Hit-stop

| Blow | Whole frames frozen | Your target |
|---|---|---|
| Light | 2 | 3 |
| Heavy | 5 | 6 |
| Critical | 7 | none given |
| Claws heavy, five hits | 10 | none given |
| Being hit | 4 | none given |

The whole simulation stops: Wick, every enemy, shots and markers. The camera and screen keep moving. On a heavy, those 5
frozen frames hold a picture in which the sword has not arrived.

## What I could not test

- **Feel.** Nothing here says whether the game is fun.
- **Real delay** from mouse or gamepad to screen and speakers. That needs your hardware, which is why the calibration
  screen in your brief matters.
- **Real frame rate.** This machine draws in software.
- **A real gamepad**, and the sound by ear.
- Contact was measured against a Fluffmite's body as a simple drum shape, so allow a few centimetres either way. A planted foot is the lower one
  within 6 cm of the ground.

## Where it lives in the code

| Cause | Place |
|---|---|
| 1 | `src/combat/combat.ts:54` (the arc test), `src/player/player.ts:434` (the lunge starts after the first test) |
| 2 | `src/enemies/enemy.ts:308`, `src/combat/telegraph.ts` |
| 3, 9 | `src/player/heroView.ts:218`, `:292`, `:321` |
| 4 | `src/player/player.ts:499-513` |
| 5, 7 | `src/player/player.ts:417`, `:445`, `:482` |
| 6 | `src/core/loop.ts:13-23` |
| 8, 10 | `src/player/heroView.ts:136`, `:151`, `src/player/player.ts:401`, `:430` |

## Run it again

`node tools/audit/combat.cjs <player|view|contact|foes|clock|bots:0..3|sound|still:0..5> [output]`

It runs the unchanged game source. Each part takes under a minute.
