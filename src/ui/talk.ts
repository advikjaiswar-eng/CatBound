import { keyName, type Bindings, type Device } from '../data/bindings';
import { NAMES } from '../story/script';
import type { Story } from '../story/story';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
export interface FilmView { line: string; /** Whoever is saying it. */ who?: string; dark: number; title: boolean | { big: string; small: string }; /** Nothing but this is on the screen. */ alone?: boolean; /** Waiting for a button, to go back. */ card?: boolean; /** What to press, for a moment the player is steering. */ hint?: string }
/** What to press, in the few seconds it is needed. */
const HINT = (b: Bindings, d: Device, what: string) => {
  const k = (a: Parameters<typeof keyName>[1]) => `<kbd>${keyName(b, a, d)}</kbd>`, t = d === 'touch', stick = t ? 'Drag to' : d === 'pad' ? '<kbd>Left stick</kbd>' : (['forward', 'left', 'back', 'right'] as const).map(k).join('');
  switch (what) {
    case 'row': return `${stick} row`; case 'oar': return `${t ? 'Attack' : k('attack')} swing the oar`; case 'pull': return t ? 'Pull takes you hard past the rocks' : `${k('dodge')} pull hard, past the rocks`; case 'wave': return 'Point the bow at the wave and keep rowing'; case 'lean': return 'Row against the wind';
    case 'climb': return `${stick} climb`; case 'leap': return `${t ? 'Jump' : k('jump')} leap to the next hold`; case 'hold': return `Hold ${t ? 'Grip' : k('dodge')} to hang on`; case 'wax': return 'Wax. It lets go slowly'; case 'loose': return 'Loose stone. Keep moving'; case 'stone': return 'Dust means a stone is coming. Move aside';
    case 'ride': return t ? 'Tap to get there' : `${k('interact')} get there`;
    default: return '';
  }
};
/** Subtitles, answers and the two black bars. There is no box: the picture is the scene. */
export class TalkBox {
  private key = ''; private named = '';
  private readonly sub: HTMLElement; private readonly opts: HTMLElement; private readonly skip: HTMLElement; private readonly card: HTMLElement; private readonly black: HTMLElement;
  constructor(private readonly root: HTMLElement, private readonly binds: () => Bindings) {
    root.innerHTML = '<div class="black"></div><div class="lb top"></div><div class="lb low"></div><div class="titles"><strong>Whiskerbound</strong><span>Chapter 1. The Cat Who Woke Up</span></div><div class="opts"></div><div class="sub" aria-live="polite"></div><div class="skip"></div>';
    const q = (c: string) => root.querySelector<HTMLElement>(c)!; this.sub = q('.sub'); this.opts = q('.opts'); this.skip = q('.skip'); this.card = q(".titles"); this.black = q('.black');
  }
  /** `held` is how far through a skip the button is, 0 to 1. */
  update(story: Story | null, device: Device, show: boolean, held: number, film: FilmView | null) {
    const t = show ? story?.talk ?? null : null; this.root.classList.toggle('on', show && (!!story?.scene || !!film?.alone)); this.root.classList.toggle('asking', !!t?.options);
    this.root.classList.toggle('alone', show && !!film?.alone); this.root.classList.toggle('last', !!film?.card); this.black.style.opacity = String(show && film ? film.dark : 0); this.card.classList.toggle('on', show && !!film?.title); if (film?.title) { const n = film.title === true ? { big: 'Whiskerbound', small: 'Chapter 1. The Cat Who Woke Up' } : film.title, k = `${n.big}|${n.small}`; if (k !== this.named) { this.named = k; this.card.innerHTML = `<strong>${esc(n.big)}</strong><span>${esc(n.small)}</span>`; } }
    this.skip.style.setProperty('--k', String(held)); this.skip.classList.toggle('busy', held > 0.12);
    const text = film ? film.line : t?.text ?? '', key = `${t?.n}|${text}|${!!t?.options}|${device}|${!!film}|${film?.hint}|${film?.card}|${show}`; if (key !== this.key) {
      this.key = key; const go = keyName(this.binds(), 'interact', device);
      this.root.classList.toggle('hinting', !!film?.hint); this.skip.innerHTML = t?.options ? '' : film?.hint !== undefined ? film.hint ? HINT(this.binds(), device, film.hint) : '' : film?.card ? device === 'touch' ? 'Tap to go back to the islands' : `<kbd>${go}</kbd> back to the islands` : film ? device === 'touch' ? '<i></i>Hold to skip' : `<i></i>Hold <kbd>${go}</kbd> to skip` : t ? `<i></i><kbd>${go}</kbd> ${t.secs === Infinity && !t.text ? 'stand up' : 'next, hold to skip'}` : '';
      this.sub.innerHTML = show && text && !t?.options ? `${film?.who ? `<b>${esc(film.who)}</b>` : t && NAMES[t.who] ? `<b>${esc(NAMES[t.who])}</b>` : ''}<span class="${film && !film.who || t?.who === '*' ? 'told' : ''}">${esc(text)}</span>` : '';
      this.opts.innerHTML = t?.options ? t.options.map((o, i) => `<button tabindex="-1" data-i="${i}"><span>${esc(o.label)}</span>${o.note ? `<small>${esc(o.note)}</small>` : ''}</button>`).join('') : '';
      this.opts.querySelectorAll<HTMLButtonElement>('button').forEach((b) => { b.onpointerenter = () => { if (story?.talk) story.talk.cursor = Number(b.dataset.i); }; });
    }
    if (film?.hint === 'ride') this.skip.dataset.act = 'interact'; else delete this.skip.dataset.act;
    if (t?.options) this.opts.querySelectorAll('button').forEach((b, i) => b.classList.toggle('on', i === t.cursor));
  }
}
