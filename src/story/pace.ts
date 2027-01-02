import type { RegionId } from '../data/world';
import { REGION_IDS } from '../data/world';
import { nestsIn } from './feats';
import { finished, QUESTS } from './quests';
import type { StoryState } from './state';

/** How much of a place has to be done before anybody mentions the next one. Most of it, not all: one favour that is no fun should never hold the story up. */
const MOST = 0.6;
export interface Left { /** Favours done, and wanted. */ kind: [number, number]; /** Nests cleared, and wanted. */ nests: [number, number] }

/** Only what can be done without having been any further on. */
export function leftIn(s: StoryState, r: RegionId): Left {
  const all = { ...s, quests: { ...s.quests } }; for (const q of QUESTS) if (q.at === r) all.quests[q.id] = 99;
  const next = REGION_IDS[REGION_IDS.indexOf(r) + 1], here = QUESTS.filter((q) => q.at === r && q.when(all)), f = s.lanterns[r]?.now, nests = nestsIn(r);
  const paid = s.flags[`paid:${r}:blaze`] || s.flags[`paid:${r}:ember`] ? 1 : 0, clear = f === 'blaze' ? nests.length : nests.filter((c) => s.camps[r].includes(c.id)).length;
  const need = next ? Math.ceil((here.length + 1) * MOST) : 0, want = next ? Math.ceil(nests.length * MOST) : 0;
  return { kind: [Math.min(need, here.filter((q) => finished(s, q.id)).length + paid), need], nests: [Math.min(want, clear), want] };
}
/** Once Wick has been further on, the road never shuts again. */
export const settled = (s: StoryState, r: RegionId) => {
  const i = REGION_IDS.indexOf(r); if (s.flags[`road-${r}`] || s.flags.journey || REGION_IDS.some((q, k) => k > i && (s.step[q] > 0 || !!s.lanterns[q] || s.flags[`seen-${q}`]))) return true;
  const l = leftIn(s, r); return l.kind[0] >= l.kind[1] && l.nests[0] >= l.nests[1];
};

/** What waits on the road keeps up with Wick: a little more of it for every lantern lit. */
export const lampsOf = (s: StoryState) => REGION_IDS.filter((r) => s.lanterns[r]).length;
