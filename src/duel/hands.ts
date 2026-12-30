import type { Act, Beat } from './duel';

export type Job = Act | 'forward' | 'back' | 'left' | 'right' | 'lock' | 'retry' | 'pause';
/** What each control is called on the page, in the order it is listed. */
export const JOBS: [Job, string][] = [['attack', 'Attack, three in a row'], ['parry', 'Parry'], ['jump', 'Jump'], ['dodge', 'Dodge'], ['forward', 'Walk forward'], ['back', 'Walk back'], ['left', 'Walk left'], ['right', 'Walk right'], ['lock', 'Lock on, or let go'], ['retry', 'Start the fight over'], ['pause', 'Pause']];
/** Keys by where they are on the board, `Mouse` and a button, `Pad` and a button. The sticks always walk and look, and Escape always pauses. */
export type Binds = Record<Job, string[]>;
export const BINDS: Binds = {
  attack: ['Mouse0', 'KeyJ', 'Pad2'], parry: ['Mouse2', 'KeyF', 'Pad4'], jump: ['Space', 'KeyI', 'Pad0'], dodge: ['ShiftLeft', 'KeyL', 'Pad1'], forward: ['KeyW', 'ArrowUp', 'Pad12'], back: ['KeyS', 'ArrowDown', 'Pad13'], left: ['KeyA', 'ArrowLeft', 'Pad14'], right: ['KeyD', 'ArrowRight', 'Pad15'],
  lock: ['KeyQ', 'Mouse1', 'Pad11'], retry: ['KeyR', '', 'Pad3'], pause: ['KeyP', '', 'Pad9'],
};
const PADS = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'L3', 'R3', 'Pad up', 'Pad down', 'Pad left', 'Pad right'], MICE = ['Left click', 'Middle click', 'Right click', 'Side button 1', 'Side button 2'];
export const nameOf = (c: string) => !c ? 'Not set' : c.startsWith('Pad') ? PADS[Number(c.slice(3))] ?? c : c.startsWith('Mouse') ? MICE[Number(c.slice(5))] ?? c : c.replace(/^Key|^Digit/, '').replace(/^Arrow(.*)/, '$1 arrow').replace(/^(Shift|Control|Alt)(Left|Right)/, '$2 $1').replace(/^Numpad/, 'Num ');
const WALK: Partial<Record<Job, [number, number]>> = { forward: [0, 1], back: [0, -1], left: [-1, 0], right: [1, 0] }, ACTS = new Set<Job>(['attack', 'parry', 'jump', 'dodge']);

/** Keyboard, mouse and gamepad. Every press keeps the time it happened at, not the time a frame noticed it. */
export class Hands {
  private readonly down = new Set<string>(); private readonly pad = new Set<number>(); private jobs = new Map<string, Job>(); x = 0; z = 0; lookX = 0; lookY = 0; live = false; device: 'keys' | 'pad' = 'keys'; sens = 1;
  onAny: () => void = () => {}; onPause: () => void = () => {}; onLock: () => void = () => {}; onRetry: () => void = () => {};
  /** While somebody is choosing a new control, or tapping to a beat, every press goes here and nowhere else. */ catch: ((code: string, time: number) => void) | null = null;
  constructor(private readonly canvas: HTMLCanvasElement, private readonly beat: Beat) {
    this.bind(BINDS);
    const caught = (e: Event, code: string) => { if (!this.catch) return false; e.preventDefault(); e.stopImmediatePropagation(); this.catch(code, e.timeStamp); return true; };
    addEventListener('keydown', (e) => { if (e.repeat) { if (this.live || this.catch) e.preventDefault(); return; } if (caught(e, e.code) || e.ctrlKey || e.metaKey || e.altKey) return; this.device = 'keys'; this.down.add(e.code); const j = this.jobs.get(e.code); if (e.code === 'Escape') { this.onPause(); return; } if (!this.live) { if (j === 'pause') this.onPause(); return; } if (j || e.code === 'Tab') e.preventDefault(); this.do(j, e.timeStamp); }, true);
    addEventListener('keyup', (e) => this.down.delete(e.code)); addEventListener('blur', () => { this.down.clear(); if (this.live) this.onPause(); });
    // The click that follows a caught press must not press the button under it as well.
    let eat = false; addEventListener('mousedown', (e) => { eat = false; if ((e.target as HTMLElement).closest?.('[data-free]')) return; if (caught(e, `Mouse${e.button}`)) eat = e.button === 0; }, true); addEventListener('click', (e) => { if (eat) { eat = false; e.preventDefault(); e.stopImmediatePropagation(); } }, true);
    canvas.addEventListener('mousedown', (e) => { if (!this.live) return; e.preventDefault(); this.device = 'keys'; this.grab(); this.down.add(`Mouse${e.button}`); this.do(this.jobs.get(`Mouse${e.button}`), e.timeStamp); }); addEventListener('mouseup', (e) => this.down.delete(`Mouse${e.button}`));
    addEventListener('mousemove', (e) => { if (this.live && (document.pointerLockElement === canvas || e.buttons)) { this.lookX += e.movementX * 0.0024 * this.sens; this.lookY += e.movementY * 0.0018 * this.sens; } });
    addEventListener('contextmenu', (e) => e.preventDefault()); document.addEventListener('pointerlockchange', () => { if (this.live && this.had && document.pointerLockElement !== canvas) this.onPause(); this.had = document.pointerLockElement === canvas; });
  }
  bind(b: Binds) { this.jobs = new Map(Object.entries(b).flatMap(([j, l]) => l.filter(Boolean).map((c) => [c, j as Job]))); }
  private do(j: Job | undefined, t: number) { if (!j) return; if (ACTS.has(j)) this.act(j as Act, t); else if (j === 'lock') this.onLock(); else if (j === 'retry') this.onRetry(); else if (j === 'pause') this.onPause(); }
  private had = false;
  /** Some pages do not allow the mouse to be held. The fight does not need it. */
  grab() { if (document.pointerLockElement === this.canvas) return; try { void Promise.resolve(this.canvas.requestPointerLock?.()).catch(() => {}); } catch { /* not here */ } }
  release() { this.had = false; if (document.pointerLockElement) document.exitPointerLock(); this.down.clear(); }
  private act(a: Act, t: number) { this.onAny(); this.beat.press(a, t); }
  poll(dt: number, now: number) {
    const p = [...(navigator.getGamepads?.() ?? [])].find((g) => g?.connected); if (p) p.buttons.forEach((b, i) => {
      const on = b.pressed || b.value > 0.4, code = `Pad${i}`; if (!on) { this.pad.delete(i); this.down.delete(code); return; } if (this.pad.has(i)) return; this.pad.add(i); this.down.add(code);
      if (this.catch) { this.catch(code, now); return; } this.device = 'pad'; const j = this.jobs.get(code); if (this.live || j === 'pause') this.do(j, now); else if (i === 0) (document.activeElement as HTMLElement | null)?.click?.();
    });
    let x = 0, z = 0; for (const k of this.down) { const m = WALK[this.jobs.get(k)!]; if (m) { x += m[0]; z += m[1]; } }
    if (p) {
      const dead = (a: number, b: number): [number, number] => { const h = Math.hypot(a, b); if (h < 0.18) return [0, 0]; const k = Math.min(1, (h - 0.18) / 0.72) / h; return [a * k, b * k]; }, [mx, my] = dead(p.axes[0] ?? 0, p.axes[1] ?? 0), [lx, ly] = dead(p.axes[2] ?? 0, p.axes[3] ?? 0);
      if (mx || my) { x = mx; z = -my; this.device = 'pad'; } this.lookX += lx * 2.8 * dt * this.sens; this.lookY += ly * 1.8 * dt * this.sens;
    }
    const h = Math.hypot(x, z), k = h > 1 ? 1 / h : 1; this.x = x * k; this.z = z * k;
  }
}
