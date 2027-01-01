# Where the pictures come from

Everything in this list is CC0 1.0 (public domain). Sounds are in `SOUND-CREDITS.md`.

| Used for | Asset | Author | Link |
|---|---|---|---|
| Dry brush streaks in weapon trails and marks | Smear006 | ambientCG (Lennart Demes) | https://ambientcg.com/view?id=Smear006 |
| Curved brushwork in smoke, trails and dust | Smear007 | ambientCG (Lennart Demes) | https://ambientcg.com/view?id=Smear007 |
| The scrape in floor slashes | Smear005 | ambientCG (Lennart Demes) | https://ambientcg.com/view?id=Smear005 |
| Blotches in burns and sunken stone | SurfaceImperfections002 | ambientCG (Lennart Demes) | https://ambientcg.com/view?id=SurfaceImperfections002 |
| Wet rings on the floor | SurfaceImperfections004 | ambientCG (Lennart Demes) | https://ambientcg.com/view?id=SurfaceImperfections004 |

`tools/fx/paint.py` turns these scans into `src/duel/paint/marks.webp` and `strokes.webp`. The outlines (crack, wax splash,
smoke puffs, contact shape, burn) are drawn by that script. **The script, the models, the arena and all shaders were written by an AI.**
No picture was made by an image generator.

## The book (map, journal, upgrades, people, weapons)

| What | Name | Author | Licence | Link |
| --- | --- | --- | --- | --- |
| Headings | Lilita One | Copyright 2011 Juan Montoreano | SIL Open Font License 1.1 | https://www.npmjs.com/package/@fontsource/lilita-one |
| Text | Baloo 2 | Copyright 2019 The Baloo 2 Project Authors | SIL Open Font License 1.1 | https://www.npmjs.com/package/@fontsource/baloo-2 |

Icons, badges and the map (`src/ui/art.ts`, `sheet.ts`) are vector drawings written in code by an AI. The portraits in `src/ui/pics/`
are photographs of this game's own models, taken by `tools/audit/portraits.cjs`. No picture was made by an image generator.
