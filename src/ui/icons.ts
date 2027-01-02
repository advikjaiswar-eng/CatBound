import type { SpellId } from '../data/spells';
import type { WeaponId } from '../data/weapons';

const svg = (body: string) => `<svg viewBox="0 0 40 40" stroke="#2b1d42" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${body}</svg>`;
export const SPELL_ICON: Record<SpellId, string> = {
  flame: svg('<path fill="#ff8a3c" d="M20 3c2 7 11 10 11 21a11 11 0 0 1-22 0c0-5 3-7 4-11 2 1 3 3 3 5 3-4 5-9 4-15Z"/><path fill="#ffe07a" stroke="none" d="M20 20c1 4 5 5 5 9a5 5 0 0 1-10 0c0-4 4-5 5-9Z"/>'),
  frost: svg('<g fill="#bff0ff"><ellipse cx="20" cy="26" rx="9" ry="7.5"/><circle cx="8.5" cy="17" r="4"/><circle cx="15.500" cy="10" r="4.200"/><circle cx="24.500" cy="10" r="4.200"/><circle cx="31.500" cy="17" r="4"/></g>'),
  thunder: svg('<path fill="#ffe45c" d="M23 3 8 23h9l-3 14 17-21h-10l5-13Z"/>'),
  purr: svg('<path fill="#8ff0a0" d="M20 34S5 25 5 14.500C5 9 9 6 13 6c3.500 0 6 2 7 5 1-3 3.500-5 7-5 4 0 8 3 8 8.500C35 25 20 34 20 34Z"/>'),
  gale: svg('<path fill="none" stroke-width="7" d="M5 10h30M9 19h22M14 28h13M18 35h5"/><path fill="none" stroke="#c9f5e4" stroke-width="3" d="M5 10h30M9 19h22M14 28h13M18 35h5"/>'),
  star: svg('<path fill="#ffc9f0" d="m20 3 5 11 12 1.300-9 8 2.600 12L20 29l-10.600 6.300L12 23.300l-9-8L15 14Z"/>'),
};
export const WEAPON_ICON: Record<WeaponId, string> = {
  sword: svg('<path fill="#dfeaf5" d="M34 4 32 13 17 28l-5-5L27 7Z"/><path fill="#f0b84a" d="m8 20 12 12-3 2L6 23Z"/><path stroke-width="5" d="m11 29-6 6"/>'),
  claws: svg('<g fill="#dfeaf5"><path d="M9 28C7 17 8 9 12 4c1 8 2 14 3 22Z"/><path d="M17 26c-1-10 0-17 3-23 3 6 4 13 3 23Z"/><path d="M25 26c1-8 2-14 3-22 4 5 5 13 3 24Z"/></g><rect x="7" y="26" width="26" height="9" rx="4" fill="#7d4a35"/>'),
  hammer: svg('<path stroke-width="6" d="m20 18-13 17"/><path stroke="#a5694c" stroke-width="2.500" d="m20 18-13 17"/><path fill="#9aa6c4" d="m16 6 18 13-6 9L10 15Z"/>'),
  staff: svg('<path stroke-width="6" d="M24 16 8 36"/><path stroke="#a5694c" stroke-width="2.500" d="M24 16 8 36"/><circle cx="27" cy="11" r="7.500" fill="#8fe8ff"/>'),
};

const M = (d: string) => `<svg viewBox="0 0 40 40" fill="none" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
/** Flicker's commands: dust in an eye, a cat that is not there, something going up. */
export const COMMAND_ICON = {
  dazzle: M('<path d="M5 20c5-8 25-8 30 0-5 8-25 8-30 0Z" fill="#eef7ea" stroke="#2b1d42" stroke-width="3"/><circle cx="20" cy="20" r="4.5" fill="#2b1d42"/><path d="M9 9l3 3M20 5v4M31 9l-3 3M9 31l3-3M20 35v-4M31 31l-3-3" stroke="#eef7ea" stroke-width="3"/>'),
  veil: M('<path d="M11 34V17l-1-9 6 5h8l6-5-1 9v17Z" fill="#eef7ea" stroke="#2b1d42" stroke-width="3" stroke-dasharray="4 4"/><path d="M16 21v2M24 21v2" stroke="#2b1d42" stroke-width="3"/>'),
  lift: M('<path d="M20 5 31 17h-6v10H15V17H9Z" fill="#eef7ea" stroke="#2b1d42" stroke-width="3"/><path d="M11 33c6 3 12 3 18 0" stroke="#eef7ea" stroke-width="3"/>'),
} as const;
export const PETAL = '<svg viewBox="0 0 30 30"><path d="M15 3c9 6 10 16 0 24C5 19 6 9 15 3Z" fill="#efe6ff" stroke="#2b1d42" stroke-width="3" stroke-linejoin="round"/><path d="M15 12v9" stroke="#b9a5e0" stroke-width="2.5" stroke-linecap="round"/></svg>';

const T = (d: string) => `<svg viewBox="0 0 40 40" fill="none" stroke="#2b1d42" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
/** Drawn in ink on paper, so they read at arm's length. */
export const TOUCH_ICON = {
  attack: T('<path fill="#dfeaf5" stroke-width="2.6" d="M35 4 33 14 17 29l-6-6L26 6Z"/><path fill="#f0b84a" stroke-width="2.6" d="m7 19 14 14-4 2L5 23Z"/><path d="m10 30-6 6"/>'),
  parry: T('<path fill="#9cc8ff" stroke-width="2.8" d="M20 5 32 9v10c0 8-5 13-12 16C13 32 8 27 8 19V9Z"/>'),
  jump: T('<path d="M20 30V9M10 18 20 8l10 10M9 35h22"/>'),
  dodge: T('<path d="M6 13h16M4 21h20M8 29h13M26 11l9 10-9 10"/>'),
  lock: T('<circle cx="20" cy="20" r="10"/><path d="M20 4v7M20 29v7M4 20h7M29 20h7"/>'),
  loadout: T('<path d="M9 15h22l3 20H6ZM14 15c0-12 12-12 12 0"/>'),
  map: T('<path fill="#fff4dc" stroke-width="3" d="M5 10l10-4 10 4 10-4v24l-10 4-10-4-10 4Z"/><path stroke-width="3" d="M15 6v24M25 10v24"/>'),
  pause: T('<path stroke-width="6" d="M14 10v20M26 10v20"/>'),
};
