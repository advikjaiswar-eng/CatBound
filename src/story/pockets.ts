import { CHARM_IDS, CHARMS, type Charm, type CharmId } from '../data/charms';
import { MASTERY } from '../data/mastery';
import type { SpotDef } from '../data/regions';
import { WEAPON_IDS, type WeaponId } from '../data/weapons';
import type { RegionId } from '../data/world';
import { finished } from './quests';
import type { StoryState } from './state';

/** Lessons had from one weapon. */
export const lessons = (s: StoryState, w: WeaponId) => s.tally[`m:${w}`] ?? 0;
/** How many of its two rows are open. */
export const learned = (s: StoryState, w: WeaponId) => MASTERY[w].rows.filter((r) => lessons(s, w) >= r.at).length;
/** Is it his? Worked out from what has been done, so old saves have theirs already, and another life takes none away. */
export const owns = (s: StoryState, id: CharmId): boolean => {
  const f: Charm['from'] = CHARMS[id].from;
  return 'favour' in f ? finished(s, f.favour) || s.kept.includes(f.favour) : 'feat' in f ? s.feats.includes(f.feat) : 'lessons' in f ? WEAPON_IDS.filter((w) => learned(s, w)).length >= f.lessons : (s.tally[`c:${id}`] ?? 0) > 0;
};
/** What is lying about in one place, and not yet picked up. */
export const lying = (s: StoryState, r: RegionId): (SpotDef & { charm: CharmId; line: string })[] => CHARM_IDS.flatMap((id) => { const f: Charm['from'] = CHARMS[id].from; return 'at' in f && f.at === r && !owns(s, id) ? [{ id: `c-${id}`, charm: id, x: f.x, z: f.z, look: 'cache' as const, label: f.label, line: f.line }] : []; });
