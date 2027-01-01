import { FOLK, STOPS } from '../data/folk';
import { FIXED, MEADOW, placeOf, REGIONS, type KitModel } from '../data/regions';
import { MEADOW_CAMPS, REGION_IDS, type RegionId } from '../data/world';
import { Rng } from '../core/math';
import type { Part, Quest } from '../story/quests';
import type { Story } from '../story/story';
import { gateTowards } from '../story/ride';

/** One sheet of paper with the whole road on it, drawn from the same numbers the places are built from. */
export const SHEET = { w: 1800, h: 1060 };
type P = { x: number; z: number };
const K = 1.95;
/** Where each place sits, and which way up. */
const AT: Record<RegionId, { x: number; y: number; turn: number; wash: string; edge: string; tree: string; trunk: string; label: [number, number] }> = {
  meadow: { x: 235, y: 505, turn: -62, wash: '#b9d36c', edge: '#8fae4c', tree: '#f0b7c6', trunk: '#8a6244', label: [0, -178] },
  amberwood: { x: 590, y: 268, turn: -105, wash: '#efb659', edge: '#c98a35', tree: '#dd7d2e', trunk: '#70482f', label: [0, 196] },
  hollows: { x: 985, y: 232, turn: -72, wash: '#86b3ac', edge: '#4f8580', tree: '#2f6a72', trunk: '#273f4d', label: [0, 194] },
  lowtide: { x: 1150, y: 640, turn: -4, wash: '#eed9a4', edge: '#cdb274', tree: '#b9a56a', trunk: '#8f7448', label: [-238, -22] },
  harbour: { x: 1545, y: 545, turn: -30, wash: '#d9c7ce', edge: '#a88e9c', tree: '#8a9a70', trunk: '#6c5364', label: [40, -182] },
};
const MOUNTAIN = { x: 1655, y: 920 };
export const spotOn = (r: RegionId, p: P) => { const a = AT[r], t = (a.turn * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t); return { x: a.x + (p.x * c - p.z * s) * K, y: a.y + (p.x * s + p.z * c) * K }; };
export const centreOf = (r: RegionId) => ({ x: AT[r].x, y: AT[r].y });
const f = (n: number) => n.toFixed(1), INK = '#2b1d42';
/** A line drawn by somebody in no hurry: it goes where it is meant to, more or less. */
const hand = (pts: { x: number; y: number }[], rng: Rng, wob = 3) => { let d = `M${f(pts[0]!.x)} ${f(pts[0]!.y)}`; for (let i = 1; i < pts.length; i++) { const a = pts[i - 1]!, b = pts[i]!, l = Math.hypot(b.x - a.x, b.y - a.y), k = Math.min(wob, l * 0.08), ox = (-(b.y - a.y) / (l || 1)) * (rng.next() - 0.5) * 4 * k, oy = ((b.x - a.x) / (l || 1)) * (rng.next() - 0.5) * 4 * k; d += `Q${f((a.x + b.x) / 2 + ox)} ${f((a.y + b.y) / 2 + oy)} ${f(b.x)} ${f(b.y)}`; } return d; };
const blob = (x: number, y: number, r: number, rng: Rng) => { const n = 18, p = Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2, q = r * (0.93 + rng.next() * 0.14); return { x: x + Math.cos(a) * q, y: y + Math.sin(a) * q }; }); let d = ''; for (let i = 0; i < n; i++) { const a = p[i]!, b = p[(i + 1) % n]!, m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; d += i ? `Q${f(a.x)} ${f(a.y)} ${f(m.x)} ${f(m.y)}` : `M${f(m.x)} ${f(m.y)}`; } const a = p[0]!, b = p[1]!; return `${d}Q${f(a.x)} ${f(a.y)} ${f((a.x + b.x) / 2)} ${f((a.y + b.y) / 2)}Z`; };
const g = (x: number, y: number, s: number, body: string, extra = '') => `<g transform="translate(${f(x)} ${f(y)}) scale(${s})" ${extra}>${body}</g>`;

const house = (wall: string, roof: string) => `<path d="M-10 1V-9L0-18 10-9V1Z" fill="${wall}"/><path d="M-13-7 0-20 13-7 9-5 0-14-9-5Z" fill="${roof}"/><path d="M-3 1v-7h6v7" fill="#7a5238"/>`;
const ICON: Partial<Record<KitModel, string>> = {
  cottage: house('#fff4dc', '#b5542e'), cottageB: house('#f4dcb4', '#a8402c'), barn: g(0, 0, 1.3, house('#d98a5a', '#7a4632')), forge: `${house('#d8c8c0', '#5f5a72')}<path d="M7-17v-8h5v11Z" fill="#8f7280"/>`, stall: '<path d="M-10 0v-10M10 0v-10" fill="none"/><path d="M-13-10h26l-3-7h-20Z" fill="#d8607a"/>', kiln: '<path d="M-10 1c0-20 20-20 20 0Z" fill="#c98a6a"/><path d="M-3 1v-5h6v5Z" fill="#4a3038"/>',
  boat: '<path d="M-13-5H13L8 2H-8Z" fill="#a87a52"/>', wreck: '<path d="M-26-6 24-14 18 4-20 5Z" fill="#8f7460"/><path d="M-4-10-10-36M-8-28l16 6" fill="none"/>', mothship: '<path d="M-30-8H30L20 6H-20Z" fill="#7d6a8c"/><path d="M0-8V-44M0-42c16 4 18 20 2 28M0-42c-16 4-18 20-2 28" fill="#dcefe2"/>', pier: '<path d="M-5-18H5V18H-5Z" fill="#b98a5c"/><path d="M-5-9H5M-5 0H5M-5 9H5" stroke-width="1.5"/>', hollow: '<path d="M-7 3c3-9 2-16 0-22h14c-2 6-3 13 0 22Z" fill="#5a4450"/><circle cy="-24" r="17" fill="#3b7d80"/><circle cx="-12" cy="-17" r="10" fill="#2f6a72"/><circle cx="12" cy="-17" r="10" fill="#4b9490"/><ellipse cy="-7" rx="3.500" ry="5" fill="#241a2c"/>',
  hearth: '<path d="M-6 1h12l-2-5h-8Z" fill="#8f8a98"/><path d="M0-13c5 5 4 9 0 9s-5-4 0-9Z" fill="#ff9a3c"/>',
};
const lantern = (fl: 'blaze' | 'ember' | null) => `${fl ? `<circle cy="-20" r="${fl === 'blaze' ? 27 : 21}" fill="${fl === 'blaze' ? '#ffcf4d' : '#f0876a'}" opacity=".42" stroke="none"/>` : ''}<path d="M-9 2h18l-3-5H-6Z" fill="#8f8a98"/><path d="M-9-7H9V-29H-9Z" fill="${fl === 'blaze' ? '#ffe07a' : fl === 'ember' ? '#ff9a5c' : '#5a5668'}"/><path d="M-12-29H12L0-40Z" fill="#5f5a72"/><path d="M-3-7V-29M3-7V-29" stroke-width="1.5"/>`;
const tree = (r: RegionId, c: string, t: string) => r === 'hollows' ? `<path d="M-2 2V-10h4V2Z" fill="${t}" stroke="none"/><path d="M-10-7C-9-27 9-27 10-7Z" fill="${c}"/>` : r === 'lowtide' ? `<path d="M-7 1c1-7 0-10-2-14M0 1v-17M7 1c-1-7 0-10 2-14" fill="none" stroke="${t}"/>` : `<path d="M-1.500 2V-8h3V2Z" fill="${t}" stroke="none"/><circle cy="-13" r="8" fill="${c}"/>`;
/** Where somebody last was, near enough to walk to. */
export const whoIsWhere = (r: RegionId, id: string): P | null => id === 'hob' ? STOPS[r] : FOLK[r].find((n) => n.id === id) ?? placeOf(r).npcs.find((n) => n.id === id) ?? null;
export function whereIsPart(p: Part, q: Quest, st: Story): P | null {
  if (p.do === 'talk') return whoIsWhere(p.at, p.who); if (p.do === 'look') { const n = st.s.quests[q.id]; return p.spots.find((_, i) => !st.s.taken.includes(`${q.id}.${n}.${i}`)) ?? p.spots[0]!; }
  const t = p.task as unknown as { at?: P; path?: readonly P[]; from?: P; spots?: readonly P[]; kids?: readonly P[]; x?: number; z?: number; ball?: P }; return t.at ?? t.path?.[0] ?? t.from ?? t.spots?.[0] ?? t.kids?.[0] ?? (t.x !== undefined ? { x: t.x, z: t.z! } : null);
}

const clearOf = (r: RegionId): (readonly [number, number, number])[] => { const c = r === 'meadow' ? MEADOW_CAMPS : REGIONS[r].camps, l = r === 'meadow' ? { x: 0, z: 0 } : REGIONS[r].lantern; return [[l.x, l.z, 15], ...c.map((q) => [q.x, q.z, 12] as const), ...placeOf(r).gates.map((q) => [q.x, q.z, 9] as const), ...(r === 'meadow' ? [] : FIXED[r]).filter((d) => ICON[d.model]).map((d) => [d.x, d.z, 9] as const)]; };
/** Everything that does not change while the book is open. */
function region(r: RegionId, st: Story): string {
  const a = AT[r], rng = new Rng(r.length * 77 + 3), s = st.s, home = r === 'meadow', camps = home ? MEADOW_CAMPS : REGIONS[r].camps, l = home ? { x: 0, z: 0 } : REGIONS[r].lantern, seen = st.reached.includes(r), way = (p: P, q: P) => { const u = spotOn(r, p), v = spotOn(r, q); return hand([u, { x: (u.x + v.x) / 2 + (rng.next() - 0.5) * 16, y: (u.y + v.y) / 2 + (rng.next() - 0.5) * 16 }, v], rng); };
  if (!seen) return `<g class="blank"><path d="${blob(a.x, a.y, 146, rng)}" fill="#f3e3bd" stroke="#a58d72" stroke-dasharray="5 9"/><text x="${a.x}" y="${a.y + 5}" class="small">Not walked yet</text></g>`;
  const lane = [...camps.map((c) => way(l, c)), ...(home ? [] : REGIONS[r].trails ?? []).map(([x, z, x2, z2]) => way({ x, z }, { x: x2, z: z2 })), ...placeOf(r).gates.map((q) => way(l, q))];
  let out = `<path d="${blob(a.x, a.y, 152, rng)}" fill="${a.wash}" stroke="${a.edge}" stroke-width="4"/><g fill="none" stroke-linecap="round"><path d="${lane.join('')}" stroke="#fff2cf" stroke-width="7"/><path d="${lane.join('')}" stroke="#a5825e" stroke-width="1.600" stroke-dasharray="1 7"/></g>`;
  const near = clearOf(r), put: { y: number; s: string }[] = [], far: P[] = [], dry = r === 'lowtide' ? 2 : r === 'harbour' ? 10 : 99;
  for (let k = 0; k < 900 && far.length < (r === 'hollows' ? 54 : r === 'lowtide' ? 24 : r === 'harbour' ? 24 : 40); k++) { const t = rng.next() * 6.283, q = Math.sqrt(rng.next()) * 71, p = { x: Math.sin(t) * q, z: Math.cos(t) * q }; if (p.z > dry || near.some(([x, z, w]) => Math.hypot(x - p.x, z - p.z) < w) || far.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < 7)) continue; far.push(p); const u = spotOn(r, p); put.push({ y: u.y, s: g(u.x, u.y, 0.8 + rng.next() * 0.35, tree(r, a.tree, a.trunk)) }); }
  if (!home) for (const d of FIXED[r]) { const i = ICON[d.model]; if (!i) continue; const u = spotOn(r, d); put.push({ y: u.y, s: g(u.x, u.y, 1, i) }); }
  for (const c of camps) { const u = spotOn(r, c), done = s.camps[r].includes(c.id) || s.lanterns[r]?.now === 'blaze'; put.push({ y: u.y, s: g(u.x, u.y, 1, done ? '<path d="M-7-2 7 4M-7 4 7-2" stroke="#a58d72" fill="none"/>' : '<path d="M-10 4-4-12M-1 4 3-13M8 4l3-14" stroke="#b8344a" stroke-width="3.500" fill="none"/>', `data-tip="${c.name}"`) }); }
  const u = spotOn(r, l); put.push({ y: u.y, s: g(u.x, u.y, 1.15, lantern(s.lanterns[r]?.now ?? null)) }); if (st.carted) { const c = spotOn(r, STOPS[r]); put.push({ y: c.y, s: g(c.x, c.y, 0.9, '<path d="M-12-5H8V-13H-12Z" fill="#3f7f76"/><circle cx="-2" cy="-2" r="5" fill="#f0c85a"/><circle cx="16" cy="-6" r="5.500" fill="#fffaf0"/><path d="M8-7h4M14-1v3M18-1v3"/>') }); }
  return out + put.sort((p, q) => p.y - q.y).map((p) => p.s).join('');
}
/** Roads between, the sea, and what is out in it. */
function between(st: Story): string {
  const rng = new Rng(12), s = st.s; let out = ''; for (let i = 1; i < REGION_IDS.length; i++) { const a = REGION_IDS[i - 1]!, b = REGION_IDS[i]!, p = spotOn(a, gateTowards(a, b)), q = spotOn(b, gateTowards(b, a)), known = st.reached.includes(b), d = hand([p, { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 - 10 }, q], rng, 6); out += known ? `<path d="${d}" stroke="#fff2cf" stroke-width="9" fill="none"/><path d="${d}" stroke="#a5825e" stroke-width="2" stroke-dasharray="1 8" fill="none"/>` : `<path d="${d}" stroke="#a58d72" stroke-width="2" stroke-dasharray="4 10" fill="none"/>`; }
  void s; return out;
}
const SEA = 'M-20 905C160 860 330 905 520 850S800 800 900 742 1010 655 1120 668 1290 690 1352 640 1480 640 1560 600 1700 500 1830 470V1080H-20Z';
function water(st: Story): string {
  const rng = new Rng(31), h = st.s.step.harbour, near = st.reached.includes('harbour'), up = near && (st.has('faced') || st.has('felled') || st.s.step.harbour >= 99 || st.steps.length > 0 && h > 8); let w = '';
  for (let i = 0; i < 46; i++) { const x = 40 + rng.next() * 1720, y = 905 + rng.next() * 130 - (x > 950 ? rng.next() * 190 : 0), c = 7 + rng.next() * 7; if (Math.hypot(x - MOUNTAIN.x, y - MOUNTAIN.y) < 110) continue; w += `M${f(x)} ${f(y)}q${f(c / 2)}-6 ${f(c)} 0t${f(c)} 0`; }
  const m = MOUNTAIN, rock = `<g transform="translate(${m.x} ${m.y})"><path d="M-64 62C-52 20-38-6-30-50L-14-92 2-112 16-88 30-40C40 0 58 26 68 62Z" fill="${near ? '#8a8298' : '#b9b3c0'}"/><path d="M2-112 16-88 30-40C40 0 58 26 68 62H20C14 10 10-40 2-112Z" fill="${near ? '#6d6580' : '#a7a0b2'}" stroke="none"/><path d="M-76 64q20-12 38 0t38 0 38 0 38 0" fill="none" stroke="#e8f6f2" stroke-width="4"/>${st.has('mount-blaze') || st.has('mount-ember') ? '<circle cx="2" cy="-122" r="15" fill="#ffcf4d" opacity=".6" stroke="none"/><circle cx="2" cy="-122" r="5" fill="#ffe9a0"/>' : ''}</g>${up ? `<text x="${m.x}" y="${m.y + 98}" class="name">Saltwhisker Mount</text>` : ''}`;
  return `<path d="${SEA}" fill="#7fb9c4" stroke="${INK}" stroke-width="3"/><path d="${SEA}" fill="none" stroke="#d6eee9" stroke-width="5" transform="translate(6 11)"/><path d="${w}" fill="none" stroke="#a9d6da" stroke-width="2.500" stroke-linecap="round"/>${rock}`;
}
export function drawSheet(st: Story): string {
  const rng = new Rng(5); let hills = ''; for (let i = 0; i < 26; i++) { const x = rng.next() * 1800, y = rng.next() * 860; if (REGION_IDS.some((r) => Math.hypot(AT[r].x - x, AT[r].y - y) < 205) || y > 640 && x > 820 || y > 790) continue; hills += `M${f(x - 16)} ${f(y)}q16-22 32 0M${f(x + 6)} ${f(y - 4)}q12-15 24 2`; }
  const shore = (['lowtide', 'harbour'] as const).map((r) => region(r, st));
  return `<rect x="-900" y="-700" width="3600" height="2500" fill="#ead6a6"/><rect width="1800" height="1060" fill="#f6e6bf"/><path d="${hills}" fill="none" stroke="#cdb488" stroke-width="2.500" stroke-linecap="round"/><g stroke="${INK}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">${between(st)}${(['meadow', 'amberwood', 'hollows'] as const).map((r) => region(r, st)).join('')}${water(st)}${shore.join('')}</g>${REGION_IDS.map((r) => { const a = AT[r], on = st.reached.includes(r); return on ? `<text x="${a.x + a.label[0]}" y="${a.y + a.label[1]}" class="name">${placeOf(r).name}</text>` : ''; }).join('')}<rect x="10" y="10" width="1780" height="1040" rx="16" fill="none" stroke="${INK}" stroke-width="3" opacity=".5"/><g transform="translate(108 940)" stroke="${INK}" stroke-width="2.500" stroke-linejoin="round"><circle r="34" fill="#fff4dc"/><path d="M0-46 9 0 0 46-9 0Z" fill="#ff5d57"/><path d="M-46 0 0-9 46 0 0 9Z" fill="#fff4dc"/></g>`;
}
/** Whoever is asking, whatever is promised, and the cat. */
export function drawPins(st: Story): string {
  const s = st.s, out: string[] = [], dot = (p: { x: number; y: number }, body: string, tip: string, data = '') => `<g class="mark" transform="translate(${f(p.x)} ${f(p.y)})" ${data} role="button" aria-label="${tip}"><title>${tip}</title><g class="up"><circle cy="-16" r="26" fill="transparent" stroke="none"/>${body}</g></g>`;
  for (const r of st.reached) for (const q of st.side.offers(r)) { const p = whoIsWhere(r, q.by); if (p) out.push(dot(spotOn(r, p), '<path d="M-15-31 15-33 16-13 4-12 0-4-4-12-16-11Z" fill="#fff4dc"/><g stroke="none" fill="#2b1d42"><circle cx="-7" cy="-22" r="2.300"/><circle cy="-22" r="2.300"/><circle cx="7" cy="-22" r="2.300"/></g>', `Somebody has a favour to ask`, `data-region="${r}"`)); }
  for (const q of st.side.open) { const p = st.side.part(q), at = p && whereIsPart(p, q, st); if (!p || !at) continue; const on = s.track === q.id; out.push(dot(spotOn(p.at, at), `<path d="M0 0C-15-16-12-34 0-34S15-16 0 0Z" fill="${on ? '#2f9c95' : '#cfe8d4'}"/><circle cy="-21" r="4.500" fill="${on ? '#fff4dc' : '#2f9c95'}" stroke="none"/>`, q.name, `data-track="${q.id}"`)); }
  if (st.step.do !== 'free') for (const m of st.marks.slice(0, 6)) out.push(dot(spotOn(st.region, m), '<path d="M0 0-11-17 0-34 11-17Z" fill="#ffcf4d"/>', st.goal, `data-region="${st.region}"`));
  const p = st.hero, h = spotOn(st.region, p), a = (AT[st.region].turn * Math.PI) / 180, fx = Math.sin(p.yaw), fz = Math.cos(p.yaw), dir = (Math.atan2(fx * Math.sin(a) + fz * Math.cos(a), fx * Math.cos(a) - fz * Math.sin(a)) * 180) / Math.PI;
  return `<g stroke="${INK}" stroke-width="2.500" stroke-linejoin="round" stroke-linecap="round">${out.join('')}<g class="me" transform="translate(${f(h.x)} ${f(h.y)})"><g class="up"><path d="M24 0 11-8V8Z" fill="#ff5d57" transform="rotate(${f(dir)})"/><circle r="13" fill="#ff8a3c"/><path d="M-10-8-9-20-1-13M10-8 9-20 1-13" fill="#ff8a3c"/><g stroke="none" fill="${INK}"><circle cx="-4.500" cy="-1" r="2"/><circle cx="4.500" cy="-1" r="2"/></g></g></g></g>`;
}
export const campsIn = (r: RegionId) => (r === 'meadow' ? MEADOW_CAMPS : REGIONS[r].camps);
export const nameOf = (r: RegionId) => (r === 'meadow' ? MEADOW : REGIONS[r]).name;
