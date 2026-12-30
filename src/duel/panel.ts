import type { Duel, DuelEvent } from './duel';
import { KEEPER } from './keeper';
import { WICK } from './wick';

const el = (cls: string, html = '') => { const d = document.createElement('div'); d.className = cls; d.innerHTML = html; return d; };
const f = (n: number) => `${n} frame${n === 1 ? '' : 's'}`;

/** Two health bars and a line that says what your last parry was. */
export class Panel {
  private readonly me: HTMLElement; private readonly frayed: HTMLElement; private readonly him: HTMLElement; private readonly ghost: HTMLElement; private readonly say: HTMLElement; private readonly strip: HTMLElement; private readonly pin: HTMLElement; private readonly win: HTMLElement; private readonly end: HTMLElement; private readonly note: HTMLElement;
  private shown = 0; private lag = 1; readonly tally = { perfect: 0, guard: 0, hit: 0, dodged: 0, start: 0 }; private killer = ''; private noteT = 0;
  constructor(private readonly root: HTMLElement, private readonly duel: Duel) {
    root.append(el('him', `<b>The lamp-keeper</b><div class="track"><i class="ghost"></i><i class="fill"></i></div>`), el('me', '<b>Wick</b><div class="track"><i class="fray"></i><i class="fill"></i></div>'),
      el('judge', `<p></p><div class="strip"><i class="g"></i><i class="p"></i><i class="zero"></i><i class="pin"></i><span class="l">early</span><span class="r">late</span></div>`), el('end'), el('note'));
    const q = (s: string) => root.querySelector<HTMLElement>(s)!; this.me = q('.me .fill'); this.frayed = q('.me .fray'); this.him = q('.him .fill'); this.ghost = q('.him .ghost'); this.say = q('.judge p'); this.strip = q('.strip'); this.pin = q('.pin'); this.win = q('.strip .p'); this.end = q('.end'); this.note = q('.note');
    // The line runs from 30 frames early to 12 late.
    const at = (n: number) => `${((30 - n) / 42) * 100}%`; for (const [s, a, b] of [['.g', WICK.parry.guard, 0], ['.p', 9, 0]] as const) { const o = q(`.strip ${s}`); o.style.left = at(a); o.style.right = `calc(100% - ${at(b)})`; } q('.zero').style.left = at(0);
  }
  set timing(v: boolean) { this.root.classList.toggle('quiet', !v); }
  hint(t: string, secs = 4) { this.note.textContent = t; this.note.classList.add('on'); this.noteT = secs; }
  private judge(text: string, kind: string, early: number | null) { this.say.textContent = text; this.say.className = kind; this.shown = 2.6; this.pin.style.opacity = early === null ? '0' : '1'; if (early !== null) this.pin.style.left = `${((30 - Math.min(30, early)) / 42) * 100}%`; this.pin.className = `pin ${kind}`; this.say.parentElement!.classList.add('on'); }
  handle(e: DuelEvent) {
    if (e.type === 'begin') { Object.assign(this.tally, { perfect: 0, guard: 0, hit: 0, dodged: 0, start: this.duel.t }); this.end.className = 'end'; this.end.textContent = ''; this.shown = 0; }
    else if (e.type === 'blow') {
      this.tally[e.ruling]++; const n = e.early;
      if (e.ruling === 'perfect') this.judge(n ? `Perfect, ${f(n)} before contact` : 'Perfect, on the exact frame', 'perfect', n);
      else if (e.ruling === 'guard') this.judge(`Guard. ${f(n! - WICK.parry.windows[0])} too early for perfect`, 'guard', n);
      else if (e.ruling === 'dodged') this.judge('Dodged through it', 'dodged', null);
      else { this.killer = e.attack; this.judge(n === null || n > 45 ? 'Hit. No parry pressed' : n > WICK.parry.guard ? `Hit. Pressed ${f(n)} before contact, too early` : `Hit. Pressed ${f(n)} before contact, but the window had shrunk or he was behind you`, 'hit', n); }
    } else if (e.type === 'late') this.judge(`Hit. Pressed ${f(e.by)} late`, 'hit', -e.by);
  }
  update(dt: number, wickHp: number, his: number, device: 'keys' | 'pad') {
    const d = this.duel, w = d.wick; this.me.style.transform = `scaleX(${wickHp / WICK.hp})`; this.frayed.style.transform = `scaleX(${Math.min(1, (wickHp + w.frayed) / WICK.hp)})`; const h = his / KEEPER.hp; this.him.style.transform = `scaleX(${h})`; this.lag = h > this.lag ? h : Math.max(h, this.lag - dt * 0.35); this.ghost.style.transform = `scaleX(${this.lag})`;
    this.win.style.left = `${((30 - WICK.parry.windows[w.tier]!) / 42) * 100}%`; if (this.shown > 0 && (this.shown -= dt) <= 0) this.say.parentElement!.classList.remove('on'); if (this.noteT > 0 && (this.noteT -= dt) <= 0) this.note.classList.remove('on'); void this.strip;
    const wait = d.result === 'won' ? 100 : 45;
    if (d.ended > wait && !this.end.textContent) {
      const t = this.tally, key = device === 'pad' ? 'X' : 'R or attack', secs = ((d.t - d.ended - t.start) / 60).toFixed(0);
      this.end.innerHTML = d.result === 'won' ? `<strong>You won</strong><p>${secs} seconds. ${t.perfect} perfect, ${t.guard} guarded, ${t.hit} hit${t.hit === 1 ? '' : 's'} taken.</p><button>Fight again <kbd>${key}</kbd></button>` : `<strong>${this.killer}</strong><button>Retry <kbd>${key}</kbd></button>`; this.end.className = `end on ${d.result}`;
    }
  }
  get ready() { return !!this.end.textContent; }
}
