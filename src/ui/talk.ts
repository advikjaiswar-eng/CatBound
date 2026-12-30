import { codeName, type Bindings } from '../data/bindings';
import { NAMES } from '../story/script';
import type { Story } from '../story/story';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
/** The page at the bottom of the screen. It shows what the story says and nothing else. */
export class TalkBox {
  private key = '';
  constructor(private readonly root: HTMLElement, private readonly binds: () => Bindings) {}
  update(story: Story | null, device: 'kb' | 'pad', show: boolean) {
    const t = show ? story?.talk ?? null : null, key = t ? `${t.who}|${t.text}|${t.options?.map((o) => o.label).join('|')}|${device}` : '';
    if (key !== this.key) {
      this.key = key; this.root.className = t ? 'on' : ''; if (!t) { this.root.innerHTML = ''; return; }
      const go = codeName(this.binds().interact[device]), page = t.text ? `<div class="page ${t.who === '*' ? 'narrator' : ''}"><div class="who">${esc(NAMES[t.who])}</div>${esc(t.text)}${t.options ? '' : `<kbd class="next">${go}</kbd>`}</div>` : '';
      this.root.innerHTML = `${t.options ? `<div class="opts ${page ? '' : 'solo'}">${t.options.map((o, i) => `<button tabindex="-1" data-i="${i}"><kbd>${i + 1}</kbd><span>${esc(o.label)}</span>${o.note ? `<small>${esc(o.note)}</small>` : ''}</button>`).join('')}</div>` : ''}${page}`;
      this.root.querySelectorAll<HTMLButtonElement>('button').forEach((b) => { b.onpointerenter = () => { if (story?.talk) story.talk.cursor = Number(b.dataset.i); }; });
    }
    if (t?.options) this.root.querySelectorAll('button').forEach((b, i) => b.classList.toggle('on', i === t.cursor));
  }
}
