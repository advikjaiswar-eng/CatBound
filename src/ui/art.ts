import type { RegionId } from '../data/world';
import type { UpgradeId } from '../story/state';
import type { Flame } from '../story/state';
import faces from './pics/faces.json';
import sheet from './pics/faces.webp';
import claws from './pics/wick-claws.webp';
import hammer from './pics/wick-hammer.webp';
import staff from './pics/wick-staff.webp';
import sword from './pics/wick-sword.webp';

/** Every picture in the book. Ink line, flat colour, one shade. */
const I = (d: string) => `<svg viewBox="0 0 48 48" fill="none" stroke="#24163a" stroke-width="2.600" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${d}</svg>`;
const up = '<path d="m37 15 5-7 5 7h-3v8h-4v-8Z" fill="#8be36b" stroke-width="2"/>';
export const UP_ART: Record<UpgradeId, string> = {
  edge: I(`<path d="M40 5 37 17 19 35l-7-7L30 9Z" fill="#dfeaf5"/><path d="M40 5 15 31l-3-3L30 9Z" fill="#a9bdd6" stroke="none"/><path d="M40 5 37 17 19 35l-7-7L30 9Z"/><path d="m9 24 15 15-4 3L6 28Z" fill="#f0b84a"/><path d="m12 36-7 7" stroke-width="6"/><path d="m12 36-7 7" stroke="#8a5238" stroke-width="2.500"/><path d="M41 26v6M38 29h6M28 41v4M26 43h4" stroke="#fff0a8"/>`),
  weight: I('<path d="M24 3v19" stroke-width="6"/><path d="M24 3v19" stroke="#8a5238" stroke-width="2.500"/><path d="M9 20h30v17H9Z" fill="#9aa6c4"/><path d="M9 30h30v7H9Z" fill="#6f7b9c" stroke="none"/><path d="M9 20h30v17H9Z"/><path d="M15 20v17M33 20v17" stroke="#f0b84a" stroke-width="4"/><path d="M5 44h9M34 44h9M19 44h10" stroke="#ffcf4d"/>'),
  wrist: I('<path d="M15 4h18v40H15Z" fill="#8a5238"/><path d="M15 9l18 6M15 17l18 6M15 25l18 6M15 33l18 6" stroke="#f4e2c0" stroke-width="5"/><path d="M15 4h18v40H15Z"/><path d="M33 20c9-1 10 6 6 11" stroke="#e0503f" stroke-width="5"/><path d="M33 20c9-1 10 6 6 11" stroke-width="1"/>'),
  lucky: I('<path d="M12 7c-9 14-6 32 6 34l1-7c-7-4-7-15-1-25Zm24 0c9 14 6 32-6 34l-1-7c7-4 7-15 1-25Z" fill="#b9c4da"/><path d="M18 41c4 2 8 2 12 0l-1-7c-3 2-7 2-10 0Z" fill="#b9c4da"/><path d="M13 15h1M12 23h1M15 31h1M35 15h-1M36 23h-1M33 31h-1" stroke-width="4"/><path d="m24 12 2.500 5.500 6 .6-4.500 4 1.400 5.900-5.400-3.200-5.400 3.200 1.400-5.900-4.500-4 6-.6Z" fill="#ffcf4d" stroke-width="2"/>'),
  padding: I('<path d="M24 43S6 32 6 18C6 11 11 6 17 6c4 0 6 2 7 5 1-3 3-5 7-5 6 0 11 5 11 12 0 14-18 25-18 25Z" fill="#ff6a5c"/><path d="M24 43S6 32 6 18c0-2 .4-4 1-5 2 12 9 19 22 24Z" fill="#d23f48" stroke="none"/><path d="M24 43S6 32 6 18C6 11 11 6 17 6c4 0 6 2 7 5 1-3 3-5 7-5 6 0 11 5 11 12 0 14-18 25-18 25Z"/><path d="M24 17v13M17.500 23.500h13" stroke="#fff" stroke-width="5"/>'),
  quilt: I('<path d="M24 4c6 4 11 5 17 5 1 17-4 29-17 36C11 38 6 26 7 9c6 0 11-1 17-5Z" fill="#4f93c8"/><path d="M24 4c6 4 11 5 17 5 1 17-4 29-17 36Z" fill="#35709f" stroke="none"/><path d="M10 20 29 7M11 31l28-20M17 39l23-17M38 20 19 7M37 31 9 11M31 39 8 22" stroke="#d7ecfa" stroke-width="1.600" stroke-dasharray="3 3"/><path d="M24 4c6 4 11 5 17 5 1 17-4 29-17 36C11 38 6 26 7 9c6 0 11-1 17-5Z"/>'),
  moss: I('<circle cx="24" cy="27" r="17" fill="#fff4dc"/><path d="M24 27V15M24 27l8 5" stroke-width="3.500"/><path d="M19 4h10M24 4v6" stroke-width="4"/><path d="M5 36c2-8 8-8 10-3 2-5 8-5 9 0 2-4 7-3 7 2 0 7-26 9-26 1Z" fill="#7cc46a"/><path d="M39 7c2-3 7-1 6 3-1 3-6 5-6 5s-5-2-6-5c-1-4 4-6 6-3Z" fill="#ff6a5c" stroke-width="2"/>'),
  ninth: I('<path d="M10 18 9 5l10 6h10l10-6-1 13c3 5 3 10 1 14-3 6-9 9-15 9s-12-3-15-9c-2-4-2-9 1-14Z" fill="#ffb347"/><path d="M15 23c2-3 5-3 7 0M26 23c2-3 5-3 7 0M22 30h4l-2 2Z" /><path d="M6 29 1 28M6 33l-5 1M42 29l5-1M42 33l5 1" stroke-width="2"/><path d="M31 33h15v13H31Z" fill="#7a5ae0"/><path d="M41 42.500c1.500-3 1.500-7-1.500-7s-3 4.500 0 4.500h1.500" stroke="#fff" stroke-width="2.400"/>'),
  well: I('<path d="M24 3c9 12 14 18 14 26a14 14 0 0 1-28 0c0-8 5-14 14-26Z" fill="#58b4f4"/><path d="M10 29c6-4 9 3 14 0s8-3 14 0a14 14 0 0 1-28 0Z" fill="#2f7fd0" stroke="none"/><path d="M24 3c9 12 14 18 14 26a14 14 0 0 1-28 0c0-8 5-14 14-26Z"/><path d="M17 25c0-4 2-6 4-9" stroke="#e4f6ff" stroke-width="3"/>'),
  kindle: I('<path d="M25 3c2 9 14 13 14 27a15 15 0 0 1-30 0c0-7 4-10 5-15 3 1 4 4 4 7 5-5 7-12 7-19Z" fill="#ff8a3c"/><path d="M24 22c1 6 7 7 7 13a7 7 0 0 1-14 0c0-5 6-7 7-13Z" fill="#ffe07a" stroke="none"/>'),
  hum: I('<path d="M21 42S4 32 4 19c0-6 4-10 9-10 4 0 7 2 8 6 1-4 4-6 8-6 5 0 9 4 9 10 0 13-17 23-17 23Z" fill="#8ff0a0"/><path d="M13 24c2-3 4 3 6 0s4 3 6 0 3 3 5 0"/><path d="M39 22v-16l7-2v4l-7 2" stroke-width="2.600"/><circle cx="36.500" cy="23" r="3" fill="#24163a"/>'),
  quickly: I('<circle cx="26" cy="27" r="16" fill="#fff4dc"/><path d="M26 27V16M26 27l7 3" stroke-width="3.500"/><path d="M21 5h10M26 5v6" stroke-width="4"/><path d="M1 18h8M1 26h6M1 34h8" stroke="#8fdcff" stroke-width="4"/>'),
  pouch: I('<path d="M15 16C4 25 4 43 17 43h14c13 0 13-18 2-27Z" fill="#a9d8c0"/><path d="M33 16c11 9 11 27-2 27h-8c12-2 13-16 4-27Z" fill="#74ae96" stroke="none"/><path d="M15 16C4 25 4 43 17 43h14c13 0 13-18 2-27Z"/><path d="M13 7c4 3 5 5 4 9h14c-1-4 0-6 4-9-4-2-6 1-8-1s-4-2-6 0-4-1-8 1Z" fill="#cfeadb"/><path d="M14 17h20" stroke="#f0b84a" stroke-width="5"/><path d="m24 24 1.800 4 4.400.4-3.300 3 1 4.300-3.900-2.300-3.900 2.300 1-4.300-3.300-3 4.400-.4Z" fill="#fff" stroke-width="1.800"/>'),
  wide: I('<circle cx="24" cy="24" r="19" fill="#4d8f7c" stroke-dasharray="6 5"/><circle cx="24" cy="24" r="10" fill="#cfeadb"/><path d="M24 15V7m0 0-3 3m3-3 3 3M24 33v8m0 0-3-3m3 3 3-3M15 24H7m0 0 3-3m-3 3 3 3M33 24h8m0 0-3-3m3 3-3 3" stroke="#fff"/><circle cx="21" cy="24" r="1" fill="#24163a"/><circle cx="27" cy="24" r="1" fill="#24163a"/>'),
  cat: I('<path d="M11 44V19l-1-12 8 6h12l8-6-1 12v25Z" fill="#dff5e8" stroke-dasharray="5 4"/><path d="M19 23v3M29 23v3M22 31h4" stroke-width="3.500"/><circle cx="6" cy="36" r="1.500" fill="#cfeadb"/><circle cx="43" cy="30" r="1.500" fill="#cfeadb"/><circle cx="42" cy="40" r="2" fill="#cfeadb"/>'),
  road: I('<path d="M19 5h12v19c0 4 13 4 13 12v6H13V31c3-8 6-14 6-26Z" fill="#b8704a"/><path d="M13 36h31v6H13Z" fill="#5f3b31"/><path d="M19 11h12M25 20l7-2M26 26l6-3" stroke="#f4e2c0"/><path d="M2 16h10M1 25h9M3 34h6" stroke="#8be36b" stroke-width="4"/>'),
  tumble: I('<path d="M40 24A16 16 0 1 1 33 11" stroke-width="9"/><path d="M40 24A16 16 0 1 1 33 11" stroke="#58c8b8" stroke-width="4.500"/><path d="m28 3 13 8-13 8Z" fill="#58c8b8"/><path d="M17 22c0-2 1-3 2-4l2 3h6l2-3c1 1 2 2 2 4 0 6-3 10-7 10s-7-4-7-10Z" fill="#ffb347" stroke-width="2"/>'),
  pockets: I('<path d="M6 12h36l-3 31H9Z" fill="#4a8f86"/><path d="M6 12h36l-1 9H7Z" fill="#6fb8ac"/><path d="M12 25h24l-2 14H14Z" stroke="#f4e2c0" stroke-width="1.800" stroke-dasharray="3 3"/><path d="M17 4c5 3 5 8 0 11-5-3-5-8 0-11ZM31 3c5 3 5 9 0 12-5-3-5-9 0-12Z" fill="#efe6ff"/>'),
  sip: I('<g fill="#ffb347"><ellipse cx="22" cy="32" rx="12" ry="10"/><ellipse cx="7.500" cy="20" rx="4.500" ry="5.500"/><ellipse cx="17" cy="11" rx="4.500" ry="6"/><ellipse cx="28" cy="11" rx="4.500" ry="6"/><ellipse cx="37" cy="20" rx="4.500" ry="5.500"/></g><path d="M38 29c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11Z" fill="#58b4f4"/>'),
};
/** What people gave Wick to keep. */
export const KEEP_ART: Record<string, string> = {
  wool: I('<path d="M12 36c-8-1-9-11-2-13-3-8 7-13 12-8 5-7 16-3 14 5 8 1 9 12 1 14-2 7-11 8-14 3-3 5-10 4-11-1Z" fill="#fffaf0"/><path d="M17 24c3-3 6 0 4 3M28 21c3-2 6 1 3 4M25 32c3-2 5 0 4 2"/>'),
  ribbon: I('<path d="M24 20c-9-12-20-8-18 0s12 7 18 2c6 5 16 6 18-2s-9-12-18 0Z" fill="#e0384a"/><path d="M22 23 13 43l6-3 3 5 4-20M26 23l10 19-6-2-3 4" fill="#e0384a"/><circle cx="24" cy="21" r="4" fill="#ff7a80"/>'),
  nib: I('<path d="M6 20h22l14-5v9H30a11 11 0 1 1-24-4Z" fill="#d9dee8"/><circle cx="18" cy="28" r="4.500" fill="#24163a"/><path d="M30 5v5M37 4l-2 5M24 7l3 4" stroke="#ffcf4d" stroke-width="3"/>'),
  saucer: I('<ellipse cx="24" cy="28" rx="20" ry="11" fill="#5f9fd8"/><ellipse cx="24" cy="26" rx="12" ry="6" fill="#a9d4f4"/><path d="m36 17-3 4 4 2 2 5 5-3-2-5Z" fill="#3a2a57" stroke-width="2"/>'),
  teapot: I('<path d="M7 33c0-16 34-16 34 0Z" fill="#9a8ae0"/><path d="M5 33h38v5H5Z" fill="#7a68c8"/><circle cx="24" cy="15" r="5" fill="#f0b84a"/>'),
  again: I('<path d="M24 32 15 46l-3-6-7 1 9-16M24 32l9 14 3-6 7 1-9-16" fill="#4f93c8"/><circle cx="24" cy="20" r="15" fill="#ffcf4d"/><path d="m20 15 5-3v16M20 28h10" stroke-width="4"/>'),
  plums: I('<path d="M24 5c13 9 15 30 0 38C9 35 11 14 24 5Z" fill="#9a6440"/><path d="M24 9c-4 9-4 20 0 30M17 18c-2 6-2 11 0 16M31 18c2 6 2 11 0 16" stroke-width="2"/><path d="M19 15c1-3 2-4 4-6" stroke="#e8b88a" stroke-width="3"/>'),
  hide: I('<path d="m13 31 19-22 8 7-19 22Z" fill="#fff"/><path d="m13 31-3 9 11-2Z" fill="#dcd6ea"/><path d="M6 45h12M24 45h4" stroke="#fff"/>'),
  rhyme: I('<path d="M10 8c-9 12 5 15 12 18s14 10 2 15" stroke-width="7"/><path d="M10 8c-9 12 5 15 12 18s14 10 2 15" stroke="#f4e2c0" stroke-width="3"/><path d="M7 3h8v11H7Z" fill="#e0503f"/><path d="m22 36 8 9M20 41l5 5" stroke-width="2"/>'),
  table: I('<circle cx="24" cy="24" r="20" fill="#fffaf0"/><circle cx="24" cy="24" r="12" fill="#f0e4cc"/><path d="M12 11c2-2 4-3 6-4M36 37c-2 2-4 3-6 4" stroke="#4f93c8" stroke-width="3"/>'),
  box: I('<circle cx="15" cy="16" r="10" fill="#f0b84a"/><circle cx="15" cy="16" r="4" fill="#3a2a57"/><path d="m22 23 19 19M34 35l6-5M39 40l5-4" stroke-width="7"/><path d="m22 23 19 19M34 35l6-5M39 40l5-4" stroke="#f0b84a" stroke-width="2.600"/>'),
  shoes: I('<path d="M14 9C6 21 8 37 18 40l1-6c-5-4-5-13-1-22Zm20 0c8 12 6 28-4 31l-1-6c5-4 5-13 1-22Z" fill="#c9d2e4"/><path d="M18 40c4 2 8 2 12 0l-1-6c-3 2-7 2-10 0Z" fill="#c9d2e4"/>'),
  duck: I('<path d="M8 25c6 3 12 2 15-2-4-9 2-17 9-16 7 0 10 6 8 11l5 2-6 3c3 11-4 19-15 19C13 42 7 36 8 25Z" fill="#c98a52"/><circle cx="33" cy="14" r="1.500" fill="#24163a"/><path d="M18 31c4 3 9 3 12 0" stroke-width="2"/>'),
  tree: I('<path d="M10 4h22l7 8v32H10Z" fill="#fff4dc"/><path d="M32 4v8h7" fill="#dcc9a0"/><path d="M16 18h1M21 18h1M26 18h1M16 26h1M24 26h1M16 34h1M21 34h1M31 34h1" stroke-width="4"/>'),
  hum: I('<path d="M6 7h36v34H6Z" fill="#fff4dc"/><path d="M6 15h36M6 22h36M6 29h36M6 36h36" stroke-width="1.200"/><path d="M15 31V18M25 26V13M35 33V20" stroke-width="2.400"/><g fill="#24163a"><circle cx="13" cy="31" r="2.600"/><circle cx="23" cy="26" r="2.600"/><circle cx="33" cy="33" r="2.600"/></g>'),
  soup: I('<path d="M21 22 7 43" stroke-width="8"/><path d="M21 22 7 43" stroke="#c98a52" stroke-width="3.500"/><ellipse cx="29" cy="14" rx="12" ry="10" transform="rotate(-35 29 14)" fill="#c98a52"/><ellipse cx="30" cy="13" rx="7" ry="5" transform="rotate(-35 30 13)" fill="#8f5a34" stroke="none"/>'),
  seeds: I('<path d="M5 17c10-7 15 7 25 1 6-3 10-2 13 0v13c-10-6-15 6-24 1-6-3-10-2-14 0Z" fill="#fffaf0"/><path d="M24 20v9M19.500 24.500h9" stroke="#e0503f" stroke-width="3.500"/>'),
  home: I('<circle cx="24" cy="12" r="9" fill="#b9c4da"/><circle cx="24" cy="12" r="3.500" fill="#3a2a57"/><path d="M24 21v22M24 35h9M24 42h9" stroke-width="7"/><path d="M24 21v22M24 35h9M24 42h9" stroke="#b9c4da" stroke-width="2.600"/>'),
  flame: I('<path d="M15 26h18v16H15Z" fill="#fff4dc"/><path d="M15 27c2 9 5 6 6 1M28 27c0 6 4 6 5 0" fill="#fff"/><path d="M24 26v-4" /><path d="M24 4c7 8 6 17 0 17s-7-9 0-17Z" fill="#ff9a3c"/><path d="M9 42h30" stroke-width="4"/>'),
  kite: I('<path d="M24 23 6 13v22Zm0 0 18-10v22Z" fill="#58c8b8"/><path d="M24 23 6 24v11Zm0 0 18 1v11Z" fill="#348f84" stroke="none"/><path d="M24 23 6 13v22Zm0 0 18-10v22Z"/><circle cx="24" cy="23" r="4.500" fill="#ffcf4d"/>'),
  sea: I('<path d="M12 8h13c0 14 2 15 11 18 6 2 8 6 8 12H9c0-8 4-18 3-30Z" fill="#7a5238"/><path d="M8 37h37v5H8Z" fill="#4a3038"/><path d="M12 14h13M25 21l6-3M28 25l6-3" stroke="#f4e2c0"/>'),
  point: I('<path d="M9 19h24v18c0 7-24 7-24 0Z" fill="#b9c4da"/><path d="M33 23c10-2 10 12 0 11" stroke-width="5"/><path d="M15 13c-3-4 3-5 0-9M24 13c-3-4 3-5 0-9" stroke="#fff"/><path d="M9 26h24" stroke="#7f8bab"/>'),
  loaves: I('<path d="M7 37C3 20 15 9 29 9c12 0 15 12 9 18-9 3-14 7-17 14Z" fill="#d98f45"/><path d="M14 34c1-10 9-17 20-16" stroke="#f6d69a" stroke-width="5"/><path d="m17 17 4 4M26 12l3 5"/>'),
  lamps: I('<path d="m9 42 21-24" stroke-width="7"/><path d="m9 42 21-24" stroke="#e8c88a" stroke-width="3"/><path d="M34 2c8 7 7 19-1 20-9-1-8-10 1-20Z" fill="#ff7a3c"/>'),
  letters: I('<path d="M4 11h40v27H4Z" fill="#fff4dc"/><path d="m4 11 20 16 20-16M4 38l14-15M44 38 30 23"/><circle cx="24" cy="27" r="4.500" fill="#e0384a"/>'),
  ledger: I('<path d="M9 5h30v38l-5-3-5 3-5-3-5 3-5-3-5 3Z" fill="#fff4dc"/><path d="M15 13v7M18 13v7M21 13v7M24 13v7M13 19l13-5M15 26v7M18 26v7M21 26v7M24 26v7M27 26v7" stroke-width="2"/>'),
  guests: I('<path d="M7 6h34v36H7Z" fill="#fff4dc"/><g fill="#c98a52" stroke-width="2"><circle cx="17" cy="17" r="4"/><circle cx="31" cy="17" r="4"/><circle cx="24" cy="25" r="10"/></g><path d="M20 23h.5M28 23h.5" stroke-width="3.500"/><path d="M22 29h4"/>'),
  wont: I('<path d="M18 19h12v24H18Z" fill="#fff4dc"/><path d="M18 20c1 7 4 5 5 1" fill="#fff"/><path d="M24 2c6 7 5 14 0 14s-6-7 0-14Z" fill="#ffcf4d"/><path d="M11 43h26" stroke-width="4"/><path d="M9 8l3 2M39 8l-3 2M8 16h3M37 16h3" stroke="#ffcf4d"/>'),
  round: I('<path d="M5 15h26v13H5Z" fill="#4a8f86"/><path d="M5 15h26" stroke="#f0b84a" stroke-width="4"/><circle cx="16" cy="32" r="10" fill="#c98a52"/><path d="M16 22v20M6 32h20M9 25l14 14M23 25 9 39" stroke-width="1.800"/><path d="M31 24h13M10 15V7h14v8"/>'),
  book: I('<path d="M8 8c0-4 3-4 5-4h26v34H13c-3 0-5 2-5 4Z" fill="#8f5aa8"/><path d="M8 42c0-3 2-4 5-4h26v6H13c-3 0-5 0-5-2Z" fill="#fff4dc"/><path d="M18 13h14v9H18Z" fill="#ffcf4d"/>'),
  grown: I('<path d="M12 6h13v5h-3l-2 32-3 3-3-3-1-32h-1Z" fill="#9aa6c4"/><path d="M29 12h11v4h-3l-1 20-2 3-2-3-1-20h-2Z" fill="#c98a52"/>'),
};
const P = (bg: string, d: string) => `<svg viewBox="0 0 48 48" stroke="#24163a" stroke-width="2.600" stroke-linejoin="round" stroke-linecap="round" fill="none" aria-hidden="true"><circle cx="24" cy="24" r="22" fill="${bg}"/>${d}<circle cx="24" cy="24" r="22"/></svg>`;
/** A badge for each place. */
export const PLACE_ART: Record<RegionId, string> = {
  meadow: P('#a8d468', '<path d="M4 32c8-6 14-2 20 0s13 0 20-2c-2 9-11 16-20 16S6 40 4 32Z" fill="#5f9a3f" stroke="none"/><path d="M24 36V24" stroke="#3f6a2c" stroke-width="3.500"/><g fill="#fff" stroke-width="2"><circle cx="24" cy="12" r="5"/><circle cx="17" cy="18" r="5"/><circle cx="31" cy="18" r="5"/><circle cx="20" cy="25" r="5"/><circle cx="28" cy="25" r="5"/></g><circle cx="24" cy="19" r="4" fill="#ffcf4d" stroke-width="2"/>'),
  amberwood: P('#f4b04a', '<path d="M24 42V20" stroke="#70482f" stroke-width="4"/><path d="M24 5c4 5 4 6 9 5-1 5 1 6 6 8-5 2-4 5-4 9-5-2-7 0-11 4-4-4-6-6-11-4 0-4 1-7-4-9 5-2 7-3 6-8 5 1 5 0 9-5Z" fill="#d8502a"/><path d="M24 12v17M24 22l6-5M24 22l-6-5" stroke-width="2"/>'),
  hollows: P('#3f8f92', '<path d="M19 42c3-9 2-15 0-20h10c-2 5-3 11 0 20Z" fill="#4a3648"/><path d="M8 22C8 2 40 2 40 22c-6 4-10 1-16 1s-10 3-16-1Z" fill="#8fe0c0"/><circle cx="17" cy="14" r="2.500" fill="#fff" stroke="none"/><circle cx="28" cy="11" r="3.500" fill="#fff" stroke="none"/><circle cx="33" cy="18" r="2" fill="#fff" stroke="none"/>'),
  lowtide: P('#f0d898', '<path d="M3 30c7-5 10 3 17-1s11 3 25-2c0 10-9 19-21 19S3 39 3 30Z" fill="#4fa8c0" stroke="none"/><path d="M24 7c9 2 13 12 10 21H14C11 19 15 9 24 7Z" fill="#ff9a8a"/><path d="M24 7v21M19 9l-1 19M29 9l1 19" stroke-width="2"/><path d="M15 28h18l-5 5h-8Z" fill="#ff9a8a"/>'),
  harbour: P('#7f9fd8', '<path d="M24 11v26M15 17h18M10 28c1 8 7 10 14 10s13-2 14-10l-5 2M10 28l5 2" stroke-width="7.500"/><path d="M24 11v26M15 17h18M10 28c1 8 7 10 14 10s13-2 14-10" stroke="#ffcf4d" stroke-width="3"/><circle cx="24" cy="9" r="4" fill="#ffcf4d"/>'),
};
export const CLOUD = P('#8b84a8', '<path d="M12 33c-7 0-7-9 0-9 0-9 12-11 15-4 7-2 12 5 9 9 2 2 0 4-3 4Z" fill="#efeaf8"/>');
/** A lantern, and how it was left. */
export const lamp = (f: Flame | null) => I(`<path d="M13 41h22l-4-6H17Z" fill="#8f8a98"/><path d="M14 35V16h20v19Z" fill="${f === 'blaze' ? '#ffe07a' : f === 'ember' ? '#ff9a5c' : '#4a4460'}"/>${f ? `<path d="M24 ${f === 'blaze' ? 17 : 23}c6 7 6 ${f === 'blaze' ? 16 : 10} 0 ${f === 'blaze' ? 16 : 10}s-6-${f === 'blaze' ? 9 : 4} 0-${f === 'blaze' ? 16 : 10}Z" fill="${f === 'blaze' ? '#ff7a2c' : '#c8402c'}" stroke="none"/>` : ''}<path d="M20 16v19M28 16v19" stroke-width="1.600"/><path d="M10 16h28L24 5Z" fill="#6f6a86"/>`);
export const ICON = {
  nest: I('<path d="M8 38c0-9 4-22 8-32 2 10 2 22-2 33M20 40c-1-11 1-24 5-35 3 11 3 24-1 35M31 39c0-9 3-20 7-29 3 9 3 20-2 30" fill="#ff6a5c"/>'),
  ask: I('<path d="M5 7h38v25H24l-9 10v-10H5Z" fill="#fff4dc"/><path d="M15 19.500h.2M24 19.500h.2M33 19.500h.2" stroke-width="5.500"/>'),
  lock: I('<path d="M14 22v-7c0-13 20-13 20 0v7" stroke-width="7.500"/><path d="M14 22v-7c0-13 20-13 20 0v7" stroke="#cfd6e6" stroke-width="3"/><path d="M8 21h32v22H8Z" fill="#f0b84a"/><path d="M24 29v6" stroke-width="5"/>'),
  tick: I('<circle cx="24" cy="24" r="20" fill="#6fd06a"/><path d="m14 25 7 8 13-17" stroke="#fff" stroke-width="6"/>'),
  cross: I('<circle cx="24" cy="24" r="20" fill="#ff6a5c"/><path d="m16 16 16 16M32 16 16 32" stroke="#fff" stroke-width="6"/>'),
  foot: I('<path d="M17 4c8 0 8 9 7 15s-2 9-7 9-7-7-7-12 1-12 7-12ZM12 32h11c1 8-10 8-11 0Z" fill="#fff4dc"/><path d="M33 16c6 1 6 8 5 12s-3 7-7 6-5-6-4-10 2-9 6-8ZM26 38l9 2c0 6-9 5-9-2Z" fill="#fff4dc"/>'),
  cup: I('<path d="M13 5h22c0 15-3 23-11 23S13 20 13 5Z" fill="#ffcf4d"/><path d="M13 9H5c0 8 4 12 10 12M35 9h8c0 8-4 12-10 12M24 28v9" /><path d="M14 43h20l-3-7H17Z" fill="#c98a3a"/>'),
  heart: I('<path d="M24 42S6 32 6 18C6 11 11 7 17 7c4 0 6 2 7 5 1-3 3-5 7-5 6 0 11 4 11 11 0 14-18 24-18 24Z" fill="#ff6a5c"/>'),
  map: I('<path d="M5 11 17 6l14 5 12-5v31l-12 5-14-5-12 5Z" fill="#a8d468"/><path d="M17 6v31l14 5V11Z" fill="#f4d48a"/><path d="M5 11 17 6l14 5 12-5v31l-12 5-14-5-12 5Z"/><path d="m10 27 4-4M21 18l3 3M26 29l4-5" stroke="#e0503f" stroke-width="3"/><path d="m34 17 5 5M39 17l-5 5" stroke="#e0503f" stroke-width="3.500"/>'),
  journal: I('<path d="M9 9c0-4 3-5 5-5h25v34H14c-3 0-5 2-5 4Z" fill="#e0503f"/><path d="M9 42c0-3 2-4 5-4h25v6H14c-3 0-5 0-5-2Z" fill="#fff4dc"/><path d="M29 4h7v17l-3.500-4-3.500 4Z" fill="#ffcf4d"/><path d="M16 27h15" stroke="#fff4dc"/>'),
  craft: I('<path d="M6 21h36v4c-7 1-11 4-11 9h4v7H13v-7h4c0-4-2-7-5-8-4-1-6-2-6-5Z" fill="#9aa6c4"/><path d="M35 34h-4c0-5 4-8 11-9v-4H24v20h11Z" fill="#6f7b9c" stroke="none"/><path d="M6 21h36v4c-7 1-11 4-11 9h4v7H13v-7h4c0-4-2-7-5-8-4-1-6-2-6-5Z"/><path d="m19 15 12-10" stroke-width="6.500"/><path d="m19 15 12-10" stroke="#a5694c" stroke-width="2.600"/><path d="m28 2 10 8-5 5-9-8Z" fill="#ffcf4d"/>'),
  people: I('<path d="M8 20 7 6l10 7h14l10-7-1 14c4 6 3 13 0 17-3 5-9 7-16 7s-13-2-16-7c-3-4-4-11 0-17Z" fill="#c49af0"/><ellipse cx="17" cy="26" rx="2.400" ry="3.200" fill="#24163a"/><ellipse cx="31" cy="26" rx="2.400" ry="3.200" fill="#24163a"/><path d="M21 33h6l-3 3Z" fill="#ff8aa0" stroke-width="2"/>'),
  bag: I('<path d="M7 7l6-1 23 23-5 5L8 12Z" fill="#dfeaf5"/><path d="M41 7l-6-1-23 23 5 5 23-22Z" fill="#dfeaf5"/><path d="m8 26 14 14-4 3L5 30ZM40 26 26 40l4 3 13-13Z" fill="#f0b84a"/><path d="m11 37-6 7M37 37l6 7" stroke-width="5.500"/>'),
  book: I('<path d="M24 11C18 5 10 5 4 7v31c6-2 14-2 20 4 6-6 14-6 20-4V7c-6-2-14-2-20 4Z" fill="#fff4dc"/><path d="M24 11v31"/><path d="M10 15c3-1 6 0 9 1M10 22c3-1 6 0 9 1M29 27l4-6 5 4" stroke-width="2.200"/><path d="m34 12 5 4M39 12l-5 4" stroke="#e0503f" stroke-width="3"/>'),
  shut: I('<path d="m12 12 24 24M36 12 12 36" stroke-width="6"/>'),
  sun: up,
} as const;

const at = new Map((faces as string[]).map((f, i) => [f, i])), COLS = 8, ROWS = Math.ceil(at.size / COLS);
/** Somebody's picture, taken by the game itself. Or only their shape, if Wick has not met them. */
export const face = (id: string, known = true) => { const i = at.get(id); return i === undefined ? '' : `<i class="face ${known ? '' : 'dark'}" style="background-image:url(${sheet});background-size:${COLS * 100}% ${ROWS * 100}%;background-position:${((i % COLS) / (COLS - 1)) * 100}% ${(Math.floor(i / COLS) / (ROWS - 1)) * 100}%"></i>`; };
export const WICK = { sword, claws, hammer, staff };
