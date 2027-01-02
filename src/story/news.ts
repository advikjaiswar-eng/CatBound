import { part, PARTS } from './feats';
import { finished, QUESTS } from './quests';
import type { StoryState } from './state';

/** How things stood the last time somebody looked at the journal. */
export interface Look { kept: Set<string>; steps: Map<string, number>; feats: Set<string>; parts: number[] }
export const look = (s: StoryState): Look => ({ kept: new Set(QUESTS.filter((q) => finished(s, q.id) || s.kept.includes(q.id)).map((q) => q.id)), steps: new Map(QUESTS.filter((q) => s.quests[q.id] !== undefined && !finished(s, q.id)).map((q) => [q.id, s.quests[q.id]!])), feats: new Set(s.feats), parts: PARTS.map((p) => part(s, p)) });
/** What is different since: keepsakes come home, promises made, and bits of them done. */
export const news = (was: Look, now: Look) => ({ kept: [...now.kept].filter((k) => !was.kept.has(k)), made: [...now.steps.keys()].filter((k) => !was.steps.has(k)), done: [...now.steps].flatMap(([k, n]) => Array.from({ length: Math.max(0, n - (was.steps.get(k) ?? 0)) }, (_, i) => ({ id: k, n: (was.steps.get(k) ?? 0) + i }))), feats: [...now.feats].filter((k) => !was.feats.has(k)) });
