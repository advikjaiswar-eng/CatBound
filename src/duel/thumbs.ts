import { local, VIEW } from '../core/view';
import type { Hands, Job } from './hands';

const ICON = (d: string) => `<svg viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
/** The ones that answer a warning wear the colour of that warning. */
const KEYS: [Job, string, string][] = [
  ['attack', 'Attack', ICON('<path d="M31 6 15 24M10 20l10 10M13 27l-6 6"/>')], ['heavy', 'Heavy', ICON('<path d="M9 9h16l5 5-8 9-13-9ZM18 20 9 33"/>')], ['parry', 'Parry', ICON('<path d="M20 5 32 9v10c0 8-5 13-12 16C13 32 8 27 8 19V9Z"/>')],
  ['jump', 'Jump', ICON('<path d="M20 32V9M10 18 20 8l10 10"/>')], ['dodge', 'Dodge', ICON('<path d="M7 27c6-14 18-17 25-9M33 8v11H22"/>')], ['drink', 'Drink', ICON('<path d="M8 11h19v13a7 7 0 0 1-7 7h-5a7 7 0 0 1-7-7ZM27 15h5v8h-5"/>')], ['next', 'Next ability', ICON('<path d="m15 9 11 11-11 11"/>')], ['pause', 'Pause', ICON('<path d="M14 9v22M26 9v22"/>')], ['retry', 'Skip', ICON('<path d="m8 10 11 10L8 30ZM22 10l11 10-11 10Z"/>')],
];

/** The fight under two thumbs: a stick where the left one lands, and a button for everything the right one needs. */
export class Thumbs {
  private readonly fingers = new Map<number, { job: Job | null; kind: 'stick' | 'look' | 'key'; x: number; y: number; ox: number; oy: number; at: HTMLElement | null }>();
  constructor(hud: HTMLElement, private readonly hands: Hands, signal: AbortSignal, swap: () => boolean) {
    const box = document.createElement('div'); box.className = 'th'; box.innerHTML = `<div class="stick"><i></i></div>${KEYS.map(([j, n, i]) => `<div class="tk k-${j}" data-job="${j}" role="button" aria-label="${n}">${i}<small>${n}</small></div>`).join('')}`; hud.append(box);
    // Two that are already drawn for keyboards, and only need to be pressed.
    hud.querySelector<HTMLElement>('.arm')!.dataset.job = 'swap'; hud.querySelector<HTMLElement>('.hub')!.dataset.job = 'use';
    const stick = box.querySelector<HTMLElement>('.stick')!, nub = stick.querySelector('i')!, o = { signal };
    addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse') return; hands.device = 'touch'; if (!hands.live) return; const t = e.composedPath()[0] as HTMLElement | undefined, key = t?.closest?.<HTMLElement>('[data-job]'), { x, y } = local(e); if (t?.closest?.('button')) return;
      if (hands.anyKey?.()) { hands.tap('attack', e.timeStamp); hands.lift('attack', e.timeStamp); return; }
      const left = (swap() ? VIEW.w > 1 ? VIEW.w - x : innerWidth - x : x) < (VIEW.w > 1 ? VIEW.w : innerWidth) * 0.42, f = { job: (key?.dataset.job as Job | undefined) ?? null, kind: key ? 'key' as const : left ? 'stick' as const : 'look' as const, x, y, ox: x, oy: y, at: key ?? null };
      this.fingers.set(e.pointerId, f); if (f.kind === 'key') { key!.classList.add('down'); hands.tap(f.job!, e.timeStamp); } else if (f.kind === 'stick') { stick.style.left = `${x}px`; stick.style.top = `${y}px`; stick.classList.add('on'); }
    }, o);
    addEventListener('pointermove', (e) => { const f = this.fingers.get(e.pointerId); if (!f) return; const { x, y } = local(e); if (f.kind !== 'stick') { hands.lookX += (x - f.x) * 0.006 * hands.sens; hands.lookY += (y - f.y) * 0.004 * hands.sens; } f.x = x; f.y = y; if (f.kind !== 'stick') return;
      const dx = x - f.ox, dy = y - f.oy, d = Math.hypot(dx, dy), k = d < 7 ? 0 : Math.min(1, (d - 7) / 36) / d, r = d > 46 ? 46 / d : 1; hands.stickX = dx * k; hands.stickZ = -dy * k; nub.style.transform = `translate(${dx * r}px, ${dy * r}px)`; }, o);
    const up = (e: PointerEvent) => { const f = this.fingers.get(e.pointerId); if (!f) return; this.fingers.delete(e.pointerId); if (f.kind === 'key') { f.at!.classList.remove('down'); hands.lift(f.job!, e.timeStamp); } else if (f.kind === 'stick') { hands.stickX = hands.stickZ = 0; nub.style.transform = ''; stick.classList.remove('on'); } }; addEventListener('pointerup', up, o); addEventListener('pointercancel', up, o);
    // Or the phone sends a pretend click, scrolls, or zooms in the middle of a parry.
    for (const t of ['touchstart', 'touchmove'] as const) addEventListener(t, (e) => { if (hands.live && e.cancelable && !(e.composedPath()[0] as HTMLElement).closest?.('button')) e.preventDefault(); }, { signal, passive: false });
    addEventListener('gesturestart', (e) => e.preventDefault(), o);
  }
  /** Fingers that were down when the fight stopped belong to nobody. */
  clear() { for (const f of this.fingers.values()) f.at?.classList.remove('down'); this.fingers.clear(); this.hands.stickX = this.hands.stickZ = 0; }
}
