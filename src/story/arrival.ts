import * as THREE from 'three';
import { clamp, smooth } from '../core/math';
import type { RegionId } from '../data/world';
import { placeOf } from '../data/regions';
import type { StoryState } from './state';

type Quote = readonly [text: string, by: string];
type Cam = readonly [x: number, up: number, z: number, lx: number, lup: number, lz: number, dx: number, dy: number, dz: number, fov: number];
/** How each region is first seen, and what somebody who lives there has to say about it. A single drawn line belongs to each name. */
const FACES: Record<RegionId, { cam: Cam; first: Quote; blaze: Quote; ember: Quote; line: string }> = {
  meadow: { cam: [-17, 3.4, -30, 1, 3.4, 0, 1, 0.06, 0.55, 46], first: ['I dust it every morning. You never know.', 'Old Tansy'], blaze: ['Sixty years I\'ve dusted that lantern. It has never once said thank you.', 'Old Tansy'], ember: ['It\'s low, but it\'s on. I can find my slippers by it.', 'Old Tansy'],
    line: 'M0 20H118C126 20 127 9 134 9S142 20 150 20C158 20 159 4 160 4S162 20 170 20C178 20 179 9 186 9S194 20 202 20H320' },
  amberwood: { cam: [-15, 7, -56, 2, 1.5, -32, 1.1, 0, 0.35, 48], first: ['NO MOTHS. NO EXEPTIONS. NO RUNING NEAR THE JAM.', 'A sign, in crayon'], blaze: ['You can see right down the street now. I\'d forgotten my own door was green.', 'Mrs Quince'], ember: ['Somebody left a little bell on my sill last night. They\'d polished it.', 'Mrs Quince'],
    line: 'M0 14H122C134 14 140 3 160 3C180 3 186 14 198 14C186 14 180 25 160 25C140 25 134 14 122 14M130 14H190M198 14H320' },
  hollows: { cam: [5, 3.6, -66, -4, 4.4, -36, -0.5, 0.04, 0.3, 46], first: ['Mind what you say in there. It keeps.', 'Marrow'], blaze: ['The trees have gone quiet. I expect they\'re blinking.', 'Ros'], ember: ['It creaks the way it used to. I lay awake just to listen.', 'Ros'],
    line: 'M0 8H120C132 8 134 24 146 22C156 20 152 8 160 8S164 20 174 22C186 24 188 8 200 8H320M160 8V27' },
  lowtide: { cam: [-4, 9, -44, 6, 1, 20, 0.6, 0, 0.9, 50], first: ['The sea had my best kettle in spring. It can come back for the lid.', 'Captain Bristle'], blaze: ['I can see every rock out there. So can everybody.', 'Captain Bristle'], ember: ['There\'s lights out past the bar, some nights. I don\'t write them down.', 'Captain Bristle'],
    line: 'M0 16H110C118 16 120 7 128 7S138 20 146 20S154 5 162 5S172 20 180 20S190 9 198 9S204 16 212 16H320' },
  harbour: { cam: [-16, 8, -46, 4, 2, 0, 1, 0, 0.8, 48], first: ['Everyone will be asked. Then it won\'t have been me.', 'Harbourmaster Dov'], blaze: ['The gulls think it\'s morning. They have thought so since Tuesday.', 'Harbourmaster Dov'], ember: ['Quiet night. I counted the boats twice, for the company.', 'Harbourmaster Dov'],
    line: 'M0 14H126C140 14 148 4 160 4C172 4 172 24 160 24C148 24 148 4 160 4M160 24C172 24 180 14 194 14H320' },
};
/** Seconds. The name lands on the first note of the tune. */
const FULL = { lift: 2.9, name: 4.2, off: 7.6, cut: 8.3, end: 11 }, SHORT = { lift: 0.1, name: 0.7, off: 3.2, cut: 3.7, end: 5.6 };
export type Phrase = `a_${RegionId}` | 's_place';

/** Coming into a place: dark, a few words, the place itself, its name, and then Wick walking into it. */
export class Arrival {
  on = false; /** Wick is in the picture, and may be walking. */ wick = false; walk = false; music: Phrase | null = null;
  private t = 0; private lead = 0; private T: typeof FULL = FULL; private region: RegionId = 'meadow'; private filmed = false; private dark = 0; private short = false;
  private readonly black: HTMLElement; private readonly quote: HTMLElement; private readonly name: HTMLElement; private readonly spot: HTMLElement; private readonly pos = new THREE.Vector3(); private readonly look = new THREE.Vector3(); private readonly q = new THREE.Quaternion(); private spotT = 0;
  constructor(private readonly root: HTMLElement) {
    root.innerHTML = '<div class="black"></div><div class="lb top"></div><div class="lb low"></div><blockquote><p></p><cite></cite></blockquote><div class="name"><strong></strong><svg viewBox="0 0 320 30" aria-hidden="true"><path pathLength="1"/></svg><span></span></div><div class="spot" aria-live="polite"></div>';
    const q = (c: string) => root.querySelector<HTMLElement>(c)!; this.black = q('.black'); this.quote = q('blockquote'); this.name = q('.name'); this.spot = q('.spot');
  }
  /** `lead` fades out whatever is on screen first. `film` stops there, because the opening has its own way in. */
  begin(s: StoryState, o: { short: boolean; lead: number; walk: boolean; film?: boolean }) {
    const f = FACES[s.region], p = placeOf(s.region), [text, by] = f[s.lanterns[s.region]?.now ?? 'first']; this.region = s.region; if (!o.film) s.flags[`seen-${s.region}`] = true; this.on = true; this.wick = false; this.walk = o.walk; this.filmed = !!o.film; this.short = o.short; this.T = o.short ? SHORT : FULL; this.lead = o.lead; this.t = -o.lead; this.music = null;
    this.quote.children[0]!.textContent = text; this.quote.children[1]!.textContent = by; this.name.children[0]!.textContent = p.name; this.name.children[2]!.textContent = p.chapter; this.name.querySelector('path')!.setAttribute('d', f.line); this.spotT = 0; this.show();
  }
  /** Straight to Wick, from wherever it has got to. */
  skip() { if (this.on && this.t > 0.5 && this.t < this.T.cut) this.t = this.T.cut - 0.25; }
  finish() { this.on = false; this.wick = true; this.dark = 0; this.show(); }
  /** The title screen is still what is behind the dark. */
  get leaving() { return this.on && this.t < 0; }

  update(dt: number, real: number) {
    if (this.spotT > 0) { this.spotT -= real; this.spot.classList.toggle('on', this.spotT > 1.2); }
    if (!this.on) return; const was = this.t; this.t += dt; const t = this.t, T = this.T;
    if (t >= 0 && this.filmed) { this.finish(); return; }
    if (!this.filmed && was < 0.12 && t >= 0.12) this.music = this.short ? 's_place' : `a_${this.region}`;
    this.dark = t < 0 ? smooth(-this.lead, -0.1, t) : Math.max(1 - smooth(T.lift, T.lift + (this.short ? 0.9 : 1.7), t), smooth(T.cut - 0.4, T.cut - 0.05, t) * (1 - smooth(T.cut + 0.05, T.cut + 0.8, t)));
    this.wick = t >= T.cut; if (t >= T.end) this.finish(); else this.show();
  }
  /** A name for a corner of the map, the first time you walk into it. */
  corner(name: string) { this.spot.textContent = name; this.spotT = 4.6; }

  private show() {
    const t = this.t, T = this.T, c = this.root.classList; c.toggle('on', this.on && !this.filmed && t >= 0); this.black.style.opacity = String(this.on ? this.dark : 0);
    this.quote.classList.toggle('on', this.on && !this.filmed && !this.short && t > 0.25 && t < T.lift - 0.35); this.name.classList.toggle('on', this.on && !this.filmed && t > T.name && t < T.off);
  }
  /** Runs after the player's camera has been placed, and bends towards it at the end. */
  camera(cam: THREE.PerspectiveCamera, hero: THREE.Vector3, yaw: number, ground: (x: number, z: number) => number) {
    if (!this.on || this.t < 0) return; const [x, y, z, lx, ly, lz, dx, dy, dz, fov] = FACES[this.region].cam, T = this.T; let f = fov, k = 1;
    if (!this.wick) { const a = this.t - T.lift; this.pos.set(x + dx * a, ground(x, z) + y + dy * a, z + dz * a); this.look.set(lx, ground(lx, lz) + ly, lz); }
    else { const s = Math.sin(yaw), c = Math.cos(yaw), a = this.t - T.cut; k = 1 - smooth(0.9, T.end - T.cut, a); f = 42; this.pos.set(hero.x - s * (2.5 + a * 0.1) - c * 0.75, hero.y + 0.62, hero.z - c * (2.5 + a * 0.1) + s * 0.75); this.pos.y = Math.max(this.pos.y, ground(this.pos.x, this.pos.z) + 0.35); this.look.set(hero.x + s * 5, hero.y + 1.25, hero.z + c * 5); }
    this.q.copy(cam.quaternion); cam.position.lerp(this.pos, k); const keep = cam.position.clone(); cam.position.copy(this.pos); cam.lookAt(this.look); cam.quaternion.slerp(this.q, 1 - k); cam.position.copy(keep);
    const g = f * k + cam.fov * (1 - k); if (Math.abs(g - cam.fov) > 0.01) { cam.fov = clamp(g, 20, 90); cam.updateProjectionMatrix(); }
  }
}
