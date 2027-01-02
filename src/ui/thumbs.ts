import type { Touch } from '../input/touch';
import { ICON } from './art';
import { TOUCH_ICON } from './icons';

/** The buttons that are only on a phone. Spells, weapon and Flicker's commands are the usual ones, made big enough to press. */
export class Thumbs {
  private readonly ring: HTMLElement; private readonly nub: HTMLElement;
  constructor(private readonly root: HTMLElement, touch: Touch) {
    const b = (act: string, name: string) => `<div class="tb b-${act}" data-act="${act}" role="button" aria-label="${name}">${act === 'map' ? ICON.book : act === 'map' ? ICON.book : TOUCH_ICON[act as keyof typeof TOUCH_ICON]}<span>${name}</span></div>`;
    root.innerHTML = `<div class="ring"><i></i></div>${b('attack', 'Attack')}${b('jump', 'Jump')}${b('dodge', 'Dodge')}${b('parry', 'Parry')}${b('lock', 'Lock')}${b('map', 'Book').replace('</div>', '<i></i></div>')}${b('loadout', 'Bag')}${b('pause', 'Pause')}`;
    this.ring = root.querySelector('.ring')!; this.nub = root.querySelector('.ring i')!;
    touch.onStick = (on, ox, oy, dx, dy, far) => {
      this.ring.classList.toggle('on', on); this.ring.classList.toggle('far', far); this.ring.style.left = on ? `${ox}px` : ''; this.ring.style.top = on ? `${oy}px` : ''; this.ring.style.bottom = on ? 'auto' : '';
      this.nub.style.transform = `translate(${dx}px,${dy}px)`;
    };
  }
  /** How much is waiting in the book. */ note(n: number) { this.root.querySelector('.b-map i')!.textContent = n ? String(n) : ''; }
  /** The same button does another job at sea and on the rock, and says so. */
  job(name: string) { const e = this.root.querySelector('.b-dodge')!, s = e.querySelector('span')!; if (s.textContent !== name) { s.textContent = name; e.setAttribute('aria-label', name); } }
  private key = '';
  update(on: boolean, held: ReadonlySet<string>, locked: boolean) {
    const key = `${on}|${[...held].join()}|${locked}`; if (key === this.key) return; this.key = key; this.root.classList.toggle('on', on);
    this.root.querySelectorAll<HTMLElement>('.tb').forEach((e) => { const a = e.dataset.act!; e.classList.toggle('down', held.has(a)); e.classList.toggle('set', a === 'lock' && locked); });
  }
}
