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
