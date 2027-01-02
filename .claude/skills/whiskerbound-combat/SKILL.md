---
name: whiskerbound-combat
description: Whiskerbound's combat numbers and rules - parry, dodge and jump timings, enemy jobs, fairness limits and how to test fights with bots. Use when adding, changing, balancing or testing any enemy, weapon, boss, fight or difficulty setting.
---

# Combat

Our story, art and existing code beat any skill's advice. The code is the truth for numbers: if a number here differs from the file named beside it, trust the file and correct this page.

There are two fighting systems: the Snuffer's duel, and everybody else. `docs/ENEMIES.md` lists every creature and its moves.

## 1. The Snuffer's duel (`src/duel/`, 60 frames a second)
It happens once, after the climb in chapter 5. Keep it, and the summit, the same as the Combat Test. Numbers live in `src/duel/wick.ts`.

| Move | Frames |
|---|---|
| Parry, first try | 13 before contact; the last 7 are a sharp parry |
| Parry, mashed again within 50 frames of a miss | 7, then 4 |
| Guard (too early) | up to 24, takes half damage |
| Missed parry | 22 to recover |
| Held parry | hold 24, let go within 5 of contact |
| Dodge | 30 long, safe on 3 to 13 |
| Jump | leaves the floor on the frame it is pressed, 25 in the air |

Each blow has one answer, and says so in colour AND sound: **blue, high chime: parry. Green, scraped steel: jump. Pink, deep drum: dodge.** The parry is the same on every weapon.

## 2. The rest of the game (`src/enemies/`, `src/data/enemies.ts`, `src/data/tuning.ts`)
- Dodge: 0.45 s, safe from 0.05 to 0.30 s, perfect in the first 0.15 s of that.
- Warnings last 0.5 to 1.2 s. Damage lands only inside the shape drawn on the ground.
- Each lit lantern adds 45% damage (25% for the big ones), new moves (`from`) and a shorter rest. No health, and never a shorter warning.
- The closing ring (`src/vfx/timing.ts`) takes its speed and its moments from `src/duel/warn.ts`. Touching means press. Keep the floor marker from being a second clock, and keep text off his feet while anybody is swinging (`.bark.low`).

### How a group fights (`src/data/troupe.ts`, every creature)
- The parry works here with the duel's own windows (`PARRY` in `src/data/tuning.ts` reads them from `src/duel/`). Same three colours and sounds, and each colour has its own floor pattern: blue plain, green rings, pink stripes. A dodge beats everything; a parry only blue; a jump only green.
- At most 2 attack at once (`GROUP.most`), blows at least 0.39 s apart in 120 bot fights, anything from behind called out 0.45 s before.
- Kettleback guards the Puffspitter, Dartmoth flanks, Snagmole punishes healing. They mourn, panic, get angry, search and go home.
- To add a creature: 3-4 moves in `MOVES` with at least two different answers, a pose for each in `company()`, its own `fall()`, then a place in `post()`. `tests/troupe.test.ts` picks up new moves by itself.
- A body right in front of the camera is hidden; its marker never is.

### The old ones and the weapons
- Mastery and charms: `docs/MASTERY.md`. The sim reads `sim.arts` and `sim.worn`, both empty unless the story fills them, so bots and the two duels are unchanged. Anything new needs a test with and without it, and a bout with a masher.
- `src/data/elites.ts`: one per area, `own` names the move only it has. `src/story/lair.ts` decides when it is home. Beaten for good: `tally['big:<area>']`. Beaten this life: flag `big-<area>`. Prizes are perks in `src/combat/perks.ts`.
- `WAY` in `src/data/weapons.ts` holds what each weapon does differently. Damage is not a difference. `tests/arms.test.ts` and `tests/elites.test.ts` prove both.
- "Next big one" in the pause menu goes to each in turn. Temporary, with the other test buttons.

### Jobs
Every enemy has one job: rusher, blocker, archer, ambusher, healer, bomber, controller or duellist. Two with the same job means cut or merge one.

## Fairness
1. At most 2 attack at once, arrows included. A camp can ask for fewer (`most`).
2. Nothing attacks from off screen without a sound first.
3. Every attack has a clear wind-up and a real recovery in which it can be hit.
4. No damage that cannot be avoided, and no two blows that need different answers at the same moment.
5. Harder means new attacks and better groups, never a shorter warning. Do not add health.
6. Every fight can be won without upgrades. Breaking a healer's wind-up stops it.
7. No full-screen flashes. Reduced flash and touch controls must keep working.

## Testing with bots
- `tests/bot.ts` plays the act: `tests/act1-*.test.ts` and `tests/favours-*.test.ts`. The duel is in `tests/duel.test.ts` and `tests/warn.test.ts`. Groups: `tests/fighter.ts` (the players), `tests/bouts.test.ts` (Kettle Rise), `tests/fights.test.ts` (every camp, night and boss), `tests/troupe.test.ts` (every move and rule).
- Play each fight with at least 20 seeds, with no upgrades and with the upgrades expected by then. Report wins, deaths, time and what killed them. Keep the failing seed.
- Three sorts of player: one who reacts 0.25 s late, one who mashes, one who never dodges. The masher and the one who never dodges should do clearly worse.
- Check by machine: never more than 2 attackers, warning as long as the data says, no hit outside the drawn shape.
- Then fight it in a real browser with real keys.

Bots show a fight is possible and fair. They cannot tell you if it is fun, readable or the right length for a person. Say so every time.
