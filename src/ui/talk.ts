import { keyName, type Bindings, type Device } from '../data/bindings';
import { NAMES } from '../story/script';
import type { Story } from '../story/story';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
export interface FilmView { line: string; dark: number; title: boolean; /** What to press, for a moment the player is steering. */ hint?: string }
const HINT = (b: Bindings, d: Device) => (d === 'touch' ? 'Drag with your left thumb to row' : d === 'pad' ? '<kbd>Left stick</kbd> row' : `${(['forward', 'left', 'back', 'right'] as const).map((a) => `<kbd>${keyName(b, a, d)}</kbd>`).join('')} row`);
/** Subtitles, answers and the two black bars. There is no box: the picture is the scene. */
export class TalkBox {
  private key = '';
  private readonly sub: HTMLElement; private readonly opts: HTMLElement; private readonly skip: HTMLElement; private readonly card: HTMLElement; private readonly black: HTMLElement;
  constructor(private readonly root: HTMLElement, private readonly binds: () => Bindings) {
    root.innerHTML = '<div class="black"></div><div class="lb top"></div><div class="lb low"></div><div class="titles"><strong>Whiskerbound</strong><span>Chapter 1. The Cat Who Woke Up</span></div><div class="opts"></div><div class="sub" aria-live="polite"></div><div class="skip"></div>';
    const q = (c: string) => root.querySelector<HTMLElement>(c)!; this.sub = q('.sub'); this.opts = q('.opts'); this.skip = q('.skip'); this.card = q(".titles"); this.black = q('.black');
  }
  /** `held` is how far through a skip the button is, 0 to 1. */
  update(story: Story | null, device: Device, show: boolean, held: number, film: FilmView | null) {
    const t = show ? story?.talk ?? null : null; this.root.classList.toggle('on', show && !!story?.scene); this.root.classList.toggle('asking', !!t?.options);
    this.black.style.opacity = String(show && film ? film.dark : 0); this.card.classList.toggle('on', show && !!film?.title);
    this.skip.style.setProperty('--k', String(held)); this.skip.classList.toggle('busy', held > 0.12);
    const text = film ? film.line : t?.text ?? '', key = `${t?.n}|${text}|${!!t?.options}|${device}|${!!film}|${film?.hint}|${show}`; if (key !== this.key) {
      this.key = key; const go = keyName(this.binds(), 'interact', device);
      this.root.classList.toggle('hinting', !!film?.hint); this.skip.innerHTML = t?.options ? '' : film?.hint !== undefined ? film.hint ? HINT(this.binds(), device) : '' : film ? device === 'touch' ? '<i></i>Hold to skip' : `<i></i>Hold <kbd>${go}</kbd> to skip` : t ? `<i></i><kbd>${go}</kbd> ${t.secs === Infinity && !t.text ? 'stand up' : 'next, hold to skip'}` : '';
      this.sub.innerHTML = show && text && !t?.options ? `${t && NAMES[t.who] ? `<b>${esc(NAMES[t.who])}</b>` : ''}<span class="${film || t?.who === '*' ? 'told' : ''}">${esc(text)}</span>` : '';
      this.opts.innerHTML = t?.options ? t.options.map((o, i) => `<button tabindex="-1" data-i="${i}"><span>${esc(o.label)}</span>${o.note ? `<small>${esc(o.note)}</small>` : ''}</button>`).join('') : '';
      this.opts.querySelectorAll<HTMLButtonElement>('button').forEach((b) => { b.onpointerenter = () => { if (story?.talk) story.talk.cursor = Number(b.dataset.i); }; });
    }
    if (t?.options) this.opts.querySelectorAll('button').forEach((b, i) => b.classList.toggle('on', i === t.cursor));
  }
}
