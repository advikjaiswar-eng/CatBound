---
name: whiskerbound-quest-test
description: How to test Whiskerbound quests from start to finish, including leaving, saving, reloading, returning and doing them out of order, and how to prove no object, villager, marker, reward or line of dialogue goes missing. Use when adding, changing or debugging any quest, favour, prop or save code, or when something in the world disappears.
---

# Testing a quest

Our story, art and existing code beat any skill's advice. Never restart the project, swap the art or add a template.

## Where things are
- `src/story/quests.ts`: every favour. A quest is `parts` of `talk`, `look` or `task`.
- `src/story/side.ts`: starts, advances and drops them. `src/story/errandView.ts`: draws the props.
- `src/story/state.ts`: what is kept and how a save is read. `src/save/save.ts`: key `whiskerbound.save`, version 1.
- `tests/favours.test.ts` has a helper, `open(region, state)`, that stands a quest up without a browser. `tests/bot.ts` plays the whole act.

## For every bug, in this order
1. Reproduce it. Write down the exact steps.
2. Find the real cause in the code. No guessing, and no fix until you can say why it happens.
3. Write a test that fails because of it.
4. Fix the cause, not the symptom. The test passes.
5. Look for the same mistake in every other quest.
6. See it fixed in a real browser. Until then, say "not checked in a browser".

## Every quest goes through all of this
| # | Do | Afterwards |
|---|---|---|
| 1 | Start to finish in one go | reward given once, journal says done |
| 2 | Leave the area halfway, come back | same step, same things laid out |
| 3 | Save and reload halfway, at every part | same step, nothing lost or doubled |
| 4 | Finish, walk 40 m off, walk back | everything still there |
| 5 | Finish, save, reload | still there |
| 6 | Finish, change area, return | still there |
| 7 | Start a second quest in the middle | both can be finished |
| 8 | Take the area's quests in reverse order | all can be finished |
| 9 | Before the lantern is lit, and after (Blaze and Ember) | open or shut as intended |
| 10 | Walk off in the middle of a conversation scene | control comes back, nothing stuck |
| 11 | Load an old save with the quest half done | loads and can be finished |

If a row cannot apply, write why. Do not skip it silently.

## Proving nothing disappeared
Take a list before, during and after, then compare them:
- **Objects**: name, position, visible or not, for the quest's props AND the scenery within 15 m. A prop that only exists while its task is running is the first suspect.
- **Villagers**: each is at their usual place, or `away` on purpose, and comes back.
- **Markers**: one for the quest being followed, none for a finished one.
- **Rewards**: petals and keepsake go up once, and not again after a reload.
- **Dialogue**: asks before, reminds during, thanks after. Never asks again.

What the player puts down stays down: if they lay a table, the table is still laid tomorrow. Anything meant to go must be seen to go.

## In the browser
Build with `npx vite build`, serve `dist`, open `/#debug`. `window.wb` then holds `story`, `sim`, `scene`, `save`, `travel` and `step`. Jumping about with it is fine for setting up. The thing being tested must be done with real keys, or touch.

Use the real save: reload the page. Do not rebuild state by hand and call that a reload. Look at a screenshot of the place from before and after.

## Reporting
A table: bug, cause, fix, test. Then what was not tested. A bot finishing a quest shows it can be finished, not that it is clear or fun.
