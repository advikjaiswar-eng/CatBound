import { PHONE } from '../core/device';
import { DEFAULT_LOADOUT, SPELL_IDS, type Loadout, type SpellId } from '../data/spells';
import { WEAPON_IDS, type WeaponId } from '../data/weapons';
import { MEADOW_CAMPS as CAMPS, REGION_IDS, type RegionId } from '../data/world';
import { freshStory, parseStory, type StoryState } from '../story/state';
import { FIRST_STEPS, NOW, SECOND_HARBOUR, THIRD_HARBOUR, STEPS } from '../story/script';
import { ACTIONS, DEFAULT_BINDINGS, type Bindings } from '../data/bindings';

export interface Settings {
  shake: number; sensitivity: number; invertY: boolean;
  master: number; sfx: number; music: number;
  quality: 'high' | 'low'; damageNumbers: boolean; /** Scenes move on by themselves, or wait for a button. */ autoplay: boolean;
  /** Phones: turn with the phone, or stay sideways even if its rotation is locked. */ screen: 'auto' | 'wide'; /** Phones: which thumb moves. */ pad: 'left' | 'right';
}
export interface SaveData { version: 1; settings: Settings; bindings: Bindings; progress: { lanternLit: boolean; camps: string[] }; gear: { weapon: WeaponId; spells: Loadout }; story: StoryState }

export const DEFAULT_SETTINGS: Settings = {
  shake: 1, sensitivity: 1, invertY: false, master: 0.8, sfx: 0.9, music: 0.5, quality: PHONE ? 'low' : 'high', damageNumbers: true, autoplay: true, screen: 'auto', pad: 'left',
};
const KEY = 'whiskerbound.save';
export const freshSave = (): SaveData => ({
  version: 1, settings: { ...DEFAULT_SETTINGS }, bindings: structuredClone(DEFAULT_BINDINGS), progress: { lanternLit: false, camps: [] }, gear: { weapon: 'sword', spells: [...DEFAULT_LOADOUT] }, story: freshStory(),
});

/** Accepts anything; keeps only fields that are the right type and in range. */
export function parseSave(raw: string | null): SaveData {
  const out = freshSave();
  let data: unknown;
  try { data = JSON.parse(raw ?? ''); } catch { return out; }
  if (typeof data !== 'object' || data === null || (data as { version?: unknown }).version !== 1) return out;
  const d = data as { settings?: Record<string, unknown>; bindings?: Record<string, { kb?: unknown; pad?: unknown }>; progress?: { lanternLit?: unknown; camps?: unknown }; gear?: { weapon?: unknown; spells?: unknown }; story?: unknown };
  const s = d.settings ?? {}, to = out.settings;
  const num = (k: 'shake' | 'sensitivity' | 'master' | 'sfx' | 'music', lo: number, hi: number) => {
    const v = s[k];
    if (typeof v === 'number' && Number.isFinite(v)) to[k] = Math.min(hi, Math.max(lo, v));
  };
  num('shake', 0, 1.5); num('sensitivity', 0.2, 3); num('master', 0, 1); num('sfx', 0, 1); num('music', 0, 1);
  if (typeof s.invertY === 'boolean') to.invertY = s.invertY;
  if (typeof s.damageNumbers === 'boolean') to.damageNumbers = s.damageNumbers;
  if (typeof s.autoplay === 'boolean') to.autoplay = s.autoplay;
  if (s.quality === 'high' || s.quality === 'low') to.quality = s.quality;
  if (s.screen === 'auto' || s.screen === 'wide') to.screen = s.screen;
  if (s.pad === 'left' || s.pad === 'right') to.pad = s.pad;
  for (const a of ACTIONS) {
    const b = d.bindings?.[a];
    if (typeof b?.kb === 'string' && b.kb) out.bindings[a].kb = b.kb;
    if (typeof b?.pad === 'string' && /^Pad\d+$/.test(b.pad)) out.bindings[a].pad = b.pad;
  }
  // The d-pad used to repeat the left stick. Saves from then give it up to Flicker, unless it was rebound.
  if (d.bindings && !d.bindings.dazzle) for (const [a, was] of [['forward', 'Pad12'], ['back', 'Pad13'], ['left', 'Pad14'], ['right', 'Pad15']] as const) if (out.bindings[a].pad === was) out.bindings[a].pad = '';
  // Parry has LB, as it does against the Snuffer, and the first spell moves to the free side of the d-pad. Unless either was rebound.
  if (d.bindings && !d.bindings.parry) { const q = out.bindings; if (q.spell1.pad === 'Pad4') q.spell1.pad = ACTIONS.some((a) => a !== 'spell1' && q[a].pad === 'Pad13') ? 'Pad4' : 'Pad13'; }
  // Actions added since this save was made must not steal a key the player already chose.
  if (d.bindings) for (const a of ACTIONS) {
    if (d.bindings[a]) continue;
    for (const slot of ['kb', 'pad'] as const) if (ACTIONS.some((o) => o !== a && d.bindings![o] && out.bindings[o][slot] === out.bindings[a][slot])) out.bindings[a][slot] = '';
  }
  const g = d.gear;
  if (WEAPON_IDS.includes(g?.weapon as WeaponId)) out.gear.weapon = g!.weapon as WeaponId;
  if (Array.isArray(g?.spells) && g.spells.length === 4 && new Set(g.spells).size === 4 && g.spells.every((q) => SPELL_IDS.includes(q as SpellId))) out.gear.spells = [...g.spells] as Loadout;
  if (Array.isArray(d.progress?.camps)) out.progress.camps = CAMPS.map((c) => c.id).filter((id) => (d.progress!.camps as unknown[]).includes(id));
  out.progress.lanternLit = d.progress?.lanternLit === true;
  out.story = parseStory(d.story);
  // Older saves counted the steps differently. Find the same step by its name.
  const v = d.story ? (d.story as { v?: unknown }).v : 4, find = (r: RegionId, names: readonly string[]) => { const name = names[Math.min(out.story.step[r], names.length - 1)]!; out.story.step[r] = STEPS[r].findIndex((q) => q.id === (NOW[`${r}:${name}`] ?? name)); };
  if (v === 3) find('harbour', THIRD_HARBOUR); else if (v === 2) find('harbour', SECOND_HARBOUR); else if (v !== 4) for (const r of REGION_IDS) find(r, FIRST_STEPS[r]);
  // A save from before the story keeps its camps. If the lantern was already lit, it picks up at the shutters.
  if (!d.story) { out.story.camps.meadow = [...out.progress.camps]; if (out.progress.lanternLit) out.story.step.meadow = STEPS.meadow.findIndex((q) => q.do === 'choose'); }
  return out;
}

export function loadSave(): SaveData {
  try { return parseSave(localStorage.getItem(KEY)); } catch { return freshSave(); }
}
export function writeSave(s: SaveData) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* storage blocked: play on without saving */ }
}
