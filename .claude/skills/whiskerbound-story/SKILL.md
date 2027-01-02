---
name: whiskerbound-story
description: How to work with Whiskerbound's story without breaking it - read docs/story first, protect the secrets, use few words. Use before writing or changing any dialogue, quest, character, cutscene, area, sign, item text, journal entry, enemy backstory or reward.
---

# Story

**This page holds no facts on purpose. Before anything else, read `CLAUDE.md`, then `docs/story/BIBLE.md`, `CHAPTERS.md`, `CLUES.md` and `GAPS.md`.** They are the author's. They beat the game, `LORE.md`, `README.md` and any skill's advice.

## Stop and ask the author when
- two facts disagree, or the question is still open in `GAPS.md`
- a line, place or person is not in the docs and would add a new fact
- the work would touch Act 2 or later, or a character the docs say to leave alone

Ask, with the choices. Never pick quietly, and never reword the author's facts. Your own ideas go under SUGGESTIONS.

## Protect the secrets
1. Find the secret in `CLUES.md`. See which chapter may hint and which may tell. Never go a chapter early.
2. Look for leaks outside dialogue too: names on the map, journal, quest titles, achievements, subtitles, item text, file names shown to players, and messages to the player about what comes next.
3. A place has no name until Wick steps into it.
4. Someone who cannot explain something must not explain it. Show the gap and move on.
5. `tests/favours.test.ts` has a list of words nobody may say. Add to it, never loosen it.
6. The repository is public. Do not put new spoilers in commit messages.

## Few words
- The player does something, sees the result, then one person reacts.
- One line at a time, 12 words or fewer. Wick never speaks.
- Try it with no words first: a look, a prop, a sound, a gap at a table. Add a line only if that fails.
- Funny and warm first. Sadness is never announced.
- Someone who skips every line must still follow what happened.
- Each person sounds like themselves. Cover the name: if anyone could have said it, rewrite it.

## Before you call it done
- [ ] Which rule or chapter in the docs is this from?
- [ ] What does the player do, see, and then hear?
- [ ] Does it teach something about the world? If not, cut it.
- [ ] Does it give away anything early, in any screen?
- [ ] Watched in the browser from start to end, with the character standing in the right place.

Tests can count words and catch banned ones. Whether a scene is moving or funny is for the author to judge.
