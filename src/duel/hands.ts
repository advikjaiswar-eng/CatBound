import { SPELLS } from '../data/spells';
import { WEAPON_IDS, WEAPONS } from '../data/weapons';
import type { Act, Beat } from './duel';
import { POWER_IDS, TRICK_IDS, TRICKS } from './powers';

export type Job = Act | 'next' | 'prev' | 'use' | 'forward' | 'back' | 'left' | 'right' | 'lock' | 'retry' | 'pause';
/** What each control is called on the page, in the order it is listed. */
export const JOBS: [Job, string][] = [
  ['attack', 'Attack, three in a row'], ['heavy', 'Heavy attack, hold to charge'], ['parry', 'Parry, or hold and let go'], ['jump', 'Jump'], ['dodge', 'Dodge'], ['drink', 'Drink, heals 40'], ['mark', 'Wax mark, spends Sparks'],
  ['next', 'Next ability'], ['prev', 'Ability before'], ['use', 'Use the chosen ability'],
  ...POWER_IDS.map((id): [Job, string] => [id, SPELLS[id].name]), ...TRICK_IDS.map((id): [Job, string] => [id, `Flicker: ${TRICKS[id].name}`]), ...WEAPON_IDS.map((id): [Job, string] => [id, { sword: 'Sword', claws: 'Claws', hammer: 'Hammer', staff: 'Staff' }[id] + `, "${WEAPONS[id].name}"`]), ['swap', 'Next weapon'],
  ['forward', 'Walk forward'], ['back', 'Walk back'], ['left', 'Walk left'], ['right', 'Walk right'], ['lock', 'Lock on, or let go'], ['retry', 'Start the fight over'], ['pause', 'Pause'],
];
/**
 * Keys by where they are on the board, `Mouse` and a button, `Wheel` and a direction, `Pad` and a button. `Pad6+` is that button while the left trigger is down.
 * The sticks always walk and look, and Escape always pauses.
 */
export type Binds = Record<Job, string[]>;
export const BINDS: Binds = {
  attack: ['Mouse0', 'KeyJ', 'Pad2'], heavy: ['KeyE', 'KeyO', 'Pad7'], parry: ['Mouse2', 'KeyF', 'Pad4'], jump: ['Space', 'KeyI', 'Pad0'], dodge: ['ShiftLeft', 'KeyL', 'Pad1'], drink: ['KeyC', 'KeyH', 'Pad3'], mark: ['KeyG', 'KeyU', 'Pad5'],
  purr: ['Digit1', '', 'Pad6+3'], flame: ['Digit2', '', 'Pad6+2'], frost: ['Digit3', '', 'Pad6+1'], thunder: ['Digit4', '', 'Pad6+0'], gale: ['Digit5', '', 'Pad6+4'], star: ['Digit6', '', 'Pad6+5'],
  dazzle: ['KeyZ', '', 'Pad6+12'], veil: ['KeyX', '', 'Pad6+14'], lift: ['KeyV', '', 'Pad6+15'], sword: ['Digit7', '', 'Pad12'], claws: ['Digit8', '', 'Pad15'], hammer: ['Digit9', '', 'Pad13'], staff: ['Digit0', '', 'Pad14'], swap: ['Tab', '', 'Pad10'],
  next: ['WheelDown', '', 'Pad6+11'], prev: ['WheelUp', '', 'Pad6+10'], use: ['Mouse1', 'KeyB', 'Pad6+7'],
  forward: ['KeyW', 'ArrowUp', ''], back: ['KeyS', 'ArrowDown', ''], left: ['KeyA', 'ArrowLeft', ''], right: ['KeyD', 'ArrowRight', ''],
  lock: ['KeyQ', '', 'Pad11'], retry: ['KeyR', '', 'Pad8'], pause: ['KeyP', '', 'Pad9'],
};
/** Controls somebody saved before there were this many. Theirs stay theirs, and a new one never takes a key they are using. */
export function mend(old: Partial<Record<Job, unknown>> | undefined, version: number): Binds {
  const out = structuredClone(BINDS); if (!old) return out; const mine = new Set<string>();
  for (const [j] of JOBS) { const l = old[j]; if (!Array.isArray(l)) continue; out[j] = [0, 1, 2].map((i) => (typeof l[i] === 'string' ? (l[i] as string) : '')); // The pad's cross used to walk, and Y used to start over.
    if (version < 2 && ((WALK[j] && /^Pad1[2-5]$/.test(out[j][2]!)) || (j === 'retry' && out[j][2] === 'Pad3'))) out[j][2] = BINDS[j][2]!; // The wheel used to change weapons, and pressing it used to lock on. It belongs to the abilities now.
    if (version < 3 && (j === 'swap' || j === 'lock')) out[j] = out[j].map((c) => (c.startsWith('Wheel') || c === 'Mouse1' ? '' : c)); for (const c of out[j]) if (c) mine.add(c); }
  for (const [j] of JOBS) if (!Array.isArray(old[j])) out[j] = BINDS[j].map((c) => (mine.has(c) ? '' : c)); return out;
}
const PADS = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'L3', 'R3', 'Pad up', 'Pad down', 'Pad left', 'Pad right'], MICE = ['Left click', 'Middle click', 'Right click', 'Side button 1', 'Side button 2'];
export const nameOf = (c: string): string => !c ? 'Not set' : c.startsWith('Pad6+') ? `LT + ${PADS[Number(c.slice(5))] ?? c}` : c.startsWith('Wheel') ? `Wheel ${c.slice(5).toLowerCase()}` : c.startsWith('Pad') ? PADS[Number(c.slice(3))] ?? c : c.startsWith('Mouse') ? MICE[Number(c.slice(5))] ?? c : c.replace(/^Key|^Digit/, '').replace(/^Arrow(.*)/, '$1 arrow').replace(/^(Shift|Control|Alt)(Left|Right)/, '$2 $1').replace(/^Numpad/, 'Num ');
const WALK: Partial<Record<Job, [number, number]>> = { forward: [0, 1], back: [0, -1], left: [-1, 0], right: [1, 0] }, ACTS = new Set<Job>(['attack', 'heavy', 'parry', 'jump', 'dodge', 'drink', 'mark', ...POWER_IDS, ...TRICK_IDS, ...WEAPON_IDS, 'swap']);

export type Device = 'keys' | 'pad' | 'touch';
/** Keyboard, mouse and gamepad, with the screen buttons passing theirs on. Every press keeps the time it happened at, not the time a frame noticed it. */
export class Hands {
  private readonly down = new Set<string>(); private readonly pad = new Set<number>(); private mixed = false; private jobs = new Map<string, Job>(); x = 0; z = 0; lookX = 0; lookY = 0; live = false; device: Device = 'keys'; sens = 1; /** From a thumb on the glass. */ stickX = 0; stickZ = 0; /** Somewhere that any press at all will do. */ anyKey: (() => boolean) | null = null;
  onAny: () => void = () => {}; onPause: () => void = () => {}; onLock: () => void = () => {}; onRetry: () => void = () => {}; /** Round the ring of abilities, one way or the other. */ onPick: (by: 1 | -1) => void = () => {}; /** The one that `use` uses. */ chosen: Act = 'purr';
  /** While somebody is choosing a new control, or tapping to a beat, every press goes here and nowhere else. */ catch: ((code: string, time: number) => void) | null = null;
  constructor(private readonly canvas: HTMLCanvasElement, private readonly beat: Beat, private readonly root: Document | ShadowRoot, signal: AbortSignal) {
    this.bind(BINDS); const addEventListener = <K extends keyof WindowEventMap>(type: K, fn: (e: WindowEventMap[K]) => void, o: boolean | AddEventListenerOptions = {}) => window.addEventListener(type, fn, { ...(typeof o === 'boolean' ? { capture: o } : o), signal });
    const caught = (e: Event, code: string) => { if (!this.catch) return false; e.preventDefault(); e.stopImmediatePropagation(); this.catch(code, e.timeStamp); return true; };
    addEventListener('keydown', (e) => { if (e.repeat) { if (this.live || this.catch) e.preventDefault(); return; } if (caught(e, e.code) || e.ctrlKey || e.metaKey || e.altKey) return; this.device = 'keys'; this.down.add(e.code); const j = this.jobs.get(e.code); if (e.code === 'Escape') { this.onPause(); return; } if (!this.live) { if (j === 'pause') this.onPause(); return; } if (j || e.code === 'Tab') e.preventDefault(); this.do(j, e.timeStamp); }, true);
    addEventListener('keyup', (e) => this.up(e.code, e.timeStamp)); addEventListener('blur', () => { this.down.clear(); if (this.live) this.onPause(); });
    // The click that follows a caught press must not press the button under it as well.
    let eat = false; addEventListener('mousedown', (e) => { eat = false; if ((e.composedPath()[0] as HTMLElement).closest?.('[data-free]')) return; if (caught(e, `Mouse${e.button}`)) eat = e.button === 0; }, true); addEventListener('click', (e) => { if (eat) { eat = false; e.preventDefault(); e.stopImmediatePropagation(); } }, true);
    canvas.addEventListener('mousedown', (e) => { if (!this.live) return; e.preventDefault(); this.device = 'keys'; this.grab(); this.down.add(`Mouse${e.button}`); this.do(this.jobs.get(`Mouse${e.button}`), e.timeStamp); }); addEventListener('mouseup', (e) => this.up(`Mouse${e.button}`, e.timeStamp));
    // One notch is one press, however many events the wheel sends for it.
    let notch = 0; addEventListener('wheel', (e) => { const code = e.deltaY > 0 ? 'WheelDown' : 'WheelUp'; if (this.catch) { caught(e, code); return; } if (!this.live) return; e.preventDefault(); if (e.timeStamp - notch < 90) return; notch = e.timeStamp; this.do(this.jobs.get(code), e.timeStamp); }, { passive: false });
    addEventListener('mousemove', (e) => { if (this.live && (this.root.pointerLockElement === canvas || e.buttons)) { this.lookX += e.movementX * 0.0024 * this.sens; this.lookY += e.movementY * 0.0018 * this.sens; } });
    addEventListener('contextmenu', (e) => e.preventDefault()); document.addEventListener('pointerlockchange', () => { if (this.live && this.had && this.root.pointerLockElement !== canvas) this.onPause(); this.had = this.root.pointerLockElement === canvas; }, { signal });
  }
  bind(b: Binds) { this.jobs = new Map(Object.entries(b).flatMap(([j, l]) => l.filter(Boolean).map((c) => [c, j as Job]))); }
  private do(j: Job | undefined, t: number) { if (!j) return; if (ACTS.has(j)) this.act(j as Act, t); else if (j === 'next' || j === 'prev') this.onPick(j === 'next' ? 1 : -1); else if (j === 'use') { this.act(this.chosen, t); this.beat.release(this.chosen, t); } else if (j === 'lock') this.onLock(); else if (j === 'retry') this.onRetry(); else if (j === 'pause') this.onPause(); }
  /** A button on the glass. */ tap(j: Job, t: number) { this.do(j, t); } lift(j: Job, t: number) { if (ACTS.has(j)) this.beat.release(j as Act, t); }
  private had = false;
  private up(code: string, t: number) { if (!this.down.delete(code)) return; const j = this.jobs.get(code); if (j && ACTS.has(j)) this.beat.release(j as Act, t); }
  /** Some pages do not allow the mouse to be held. The fight does not need it. */
  /** The pointer is needed for something on the screen. */ loose = false;
  grab() { if (this.loose || this.root.pointerLockElement === this.canvas) return; try { void Promise.resolve(this.canvas.requestPointerLock?.()).catch(() => {}); } catch { /* not here */ } }
  release() { this.had = false; if (this.root.pointerLockElement) document.exitPointerLock(); this.down.clear(); this.stickX = this.stickZ = 0; }
  private act(a: Act, t: number) { this.onAny(); this.beat.press(a, t); }
  poll(dt: number, now: number) {
    const p = [...(navigator.getGamepads?.() ?? [])].find((g) => g?.connected); if (p) p.buttons.forEach((b, i) => {
      const on = b.pressed || b.value > 0.4, plain = `Pad${i}`, both = `Pad6+${i}`; if (!on) { if (this.pad.delete(i)) { this.up(plain, now); this.up(both, now); if (this.catch && i === 6 && !this.mixed) this.catch(plain, now); } return; } if (this.pad.has(i)) return; this.pad.add(i);
      // The left trigger is a second set of buttons. With it down, a button that has nothing there does what it always does.
      const shift = i !== 6 && this.pad.has(6), code = shift && (this.catch || this.jobs.has(both)) ? both : plain; if (i === 6) this.mixed = false; else if (shift) this.mixed = true; this.down.add(code);
      if (this.catch) { if (i !== 6) this.catch(code, now); return; } this.device = 'pad'; const j = this.jobs.get(code); if (this.live || j === 'pause') this.do(j, now); else if (i === 0) (this.root.activeElement as HTMLElement | null)?.click?.();
    });
    let x = 0, z = 0; for (const k of this.down) { const m = WALK[this.jobs.get(k)!]; if (m) { x += m[0]; z += m[1]; } }
    if (p) {
      const dead = (a: number, b: number): [number, number] => { const h = Math.hypot(a, b); if (h < 0.18) return [0, 0]; const k = Math.min(1, (h - 0.18) / 0.72) / h; return [a * k, b * k]; }, [mx, my] = dead(p.axes[0] ?? 0, p.axes[1] ?? 0), [lx, ly] = dead(p.axes[2] ?? 0, p.axes[3] ?? 0);
      if (mx || my) { x = mx; z = -my; this.device = 'pad'; } this.lookX += lx * 2.8 * dt * this.sens; this.lookY += ly * 1.8 * dt * this.sens;
    }
    if (this.stickX || this.stickZ) { x = this.stickX; z = this.stickZ; }
    const h = Math.hypot(x, z), k = h > 1 ? 1 / h : 1; this.x = x * k; this.z = z * k;
  }
}
