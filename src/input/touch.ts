import type { Action } from '../data/bindings';
import { clamp } from '../core/math';
import { local, VIEW } from '../core/view';

/** Millimetres would be better, but pixels are what browsers give: how far the thumb travels for a full run, and for a gallop. */
const FULL = 46, GALLOP = 78;
interface Finger { kind: 'stick' | 'look' | 'act' | 'talk'; act: Action | null; x: number; y: number; ox: number; oy: number }

/**
 * Thumbs. One side of the screen, the left unless it is swapped, is a stick that appears where you put it, and everything else turns the camera.
 * Anything marked `data-act` is a button, and a finger on one can still drag to look, so you can aim while holding a charge.
 */
export class Touch {
  readonly held = new Set<Action>(); readonly pressed = new Set<Action>();
  x = 0; y = 0; gallop = false; lookX = 0; lookY = 0; tap = false; pick = -1;
  /** When a finger was last down. Browsers send a pretend mouse click after a tap. */
  last = -1e9;
  /** The newest finger landed in the game. Pause opens a menu at once, and the click that follows must not press what is now under it. */
  private took = false;
  private readonly fingers = new Map<number, Finger>();
  /** Set by the screen buttons, so the ring follows the thumb. */
  onStick: (on: boolean, ox: number, oy: number, dx: number, dy: number, far: boolean) => void = () => {};

  constructor(private readonly on: { playing: () => boolean; talking: () => boolean; asking: () => boolean; touched: () => void; gesture: () => void }) {
    addEventListener('pointerdown', (e) => this.down(e)); addEventListener('pointermove', (e) => this.move(e));
    addEventListener('pointerup', (e) => this.up(e)); addEventListener('pointercancel', (e) => this.up(e));
    // Stops scrolling, zooming, long-press menus and the pretend click. Menus keep their own scrolling and taps.
    addEventListener('touchstart', (e) => { if (this.took && e.cancelable) e.preventDefault(); }, { passive: false });
    addEventListener('touchmove', (e) => { if (this.on.playing() && e.cancelable) e.preventDefault(); }, { passive: false });
    // A busy phone sends the click anyway, so it is thrown away here.
    addEventListener('click', (e) => { if (this.took && this.recent) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
    // Safari ignores `user-scalable`, and a pinch in the middle of a fight is never meant.
    addEventListener('gesturestart', (e) => e.preventDefault());
  }
  get recent() { return performance.now() - this.last < 900; }
  get looking() { return [...this.fingers.values()].some((f) => f.kind === 'look' || f.kind === 'act'); }
  /** A finger is resting on the screen during a scene. */
  get resting() { return [...this.fingers.values()].some((f) => f.kind === 'talk'); }
  clear() { this.fingers.clear(); this.held.clear(); this.pressed.clear(); this.x = this.y = this.lookX = this.lookY = 0; this.gallop = this.tap = false; this.pick = -1; this.onStick(false, 0, 0, 0, 0, false); }
  /** Everything that lasts a single frame. */
  spent() { this.pressed.clear(); this.lookX = this.lookY = 0; this.tap = false; this.pick = -1; }

  private down(e: PointerEvent) {
    if (e.pointerType === 'mouse') { this.took = false; return; }
    this.last = performance.now(); this.on.touched(); this.took = this.on.playing(); if (!this.took) return;
    const at = e.target instanceof Element ? e.target : null, { x, y } = local(e), f: Finger = { kind: 'look', act: null, x, y, ox: x, oy: y };
    if (this.on.talking()) {
      const o = at?.closest<HTMLElement>('#talk .opts button'); if (o) this.pick = Number(o.dataset.i); else if (!this.on.asking()) { f.kind = 'talk'; this.tap = true; }
    } else {
      const act = at?.closest<HTMLElement>('[data-act]')?.dataset.act as Action | undefined;
      if (act) { f.kind = 'act'; f.act = act; this.held.add(act); this.pressed.add(act); }
      else if ((VIEW.swap ? VIEW.w - x : x) < VIEW.w * 0.45 && ![...this.fingers.values()].some((q) => q.kind === 'stick')) { f.kind = 'stick'; this.onStick(true, f.ox, f.oy, 0, 0, false); }
    }
    this.fingers.set(e.pointerId, f);
  }
  private move(e: PointerEvent) {
    const f = this.fingers.get(e.pointerId); if (!f) return; this.last = performance.now();
    const { x, y } = local(e), dx = x - f.x, dy = y - f.y; f.x = x; f.y = y;
    if (f.kind === 'look' || f.kind === 'act') { this.lookX += clamp(dx, -120, 120); this.lookY += clamp(dy, -120, 120); return; }
    if (f.kind !== 'stick') return;
    let sx = f.x - f.ox, sy = f.y - f.oy; const d = Math.hypot(sx, sy);
    // The ring is towed along, so the thumb never runs out of room.
    if (d > GALLOP * 1.25) { const k = 1 - (GALLOP * 1.25) / d; f.ox += sx * k; f.oy += sy * k; sx = f.x - f.ox; sy = f.y - f.oy; }
    const m = Math.hypot(sx, sy), k = m < 7 ? 0 : Math.min(1, (m - 7) / (FULL - 7)) / m; this.x = sx * k; this.y = sy * k;
    this.gallop = this.gallop ? m > GALLOP * 0.8 : m > GALLOP; this.onStick(true, f.ox, f.oy, sx, sy, this.gallop);
  }
  private up(e: PointerEvent) {
    if (e.pointerType === 'mouse') return; this.last = performance.now();
    // Phones only let sound start when the finger comes up.
    if (e.type === 'pointerup') this.on.gesture();
    const f = this.fingers.get(e.pointerId); if (!f) return; this.fingers.delete(e.pointerId);
    if (f.kind === 'stick') { this.x = this.y = 0; this.gallop = false; this.onStick(false, 0, 0, 0, 0, false); }
    if (f.act && ![...this.fingers.values()].some((q) => q.act === f.act)) this.held.delete(f.act);
  }
}
