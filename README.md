# CatBound

A 3D action RPG about a small cat knight with a sword that is far too big. In the game itself it is still called *Whiskerbound*.

**Playable now:** four weapons, six spells and eleven enemy types in one meadow.
**Finished art and recorded sound:** Kettle Rise, the hero and the Fluffmite.
**Still to do:** the other enemies, the rest of the meadow, the menus, and the story.

## Run it

```bash
npm install
npm run dev
```

`npm test` runs the gameplay tests, `npm run build` makes a deployable `dist/`, and
`npm run build:single` makes one self-contained HTML file in `dist-single/`.

## Where things live

| Folder | Holds |
| --- | --- |
| `src/data` | Every tuning number, weapon, spell, enemy, camp, key binding and line of text |
| `src/core` | Fixed 60 Hz loop, hit-stop, the simulation, events, maths |
| `src/player` `src/combat` `src/enemies` | Rules, plus a separate `*View` file for how each looks |
| `src/world` | Terrain, physics, scenery and lighting |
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
frame, `wb.resume()` returns to normal, and `wb.sim` is the live simulation.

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
- **Healers and summoners** do not use up the 2 melee + 1 ranged attack slots, because their markers are harmless.

## Plan

3. **RPG loop:** XP, loot, equipment, inventory (I), quests (J), map (M), dialogue.
4. **World:** more regions, dungeons and lanterns. 5. **Bosses and the Moth King.** 6. **Balance and polish.**

## Art, sound and credits

`STYLE.md` holds the style rules and `AUDIT.md` the findings behind them. Sculpts are built by `tools/sculpt`
and sounds are cut by `tools/sound`. Recordings and textures are all CC0, listed in `SOUND-CREDITS.md`.
