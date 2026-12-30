import type { Act, Beat } from './duel';

const KEYS: Record<string, Act> = { KeyJ: 'attack', KeyK: 'parry', KeyF: 'parry', KeyL: 'dodge', Space: 'dodge', ShiftLeft: 'dodge', ShiftRight: 'dodge' };
const MOVES: Record<string, [number, number]> = { KeyW: [0, 1], KeyS: [0, -1], KeyA: [-1, 0], KeyD: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
const PAD: Record<number, Act> = { 2: 'attack', 5: 'attack', 4: 'parry', 6: 'parry', 1: 'dodge', 0: 'dodge' };

/** Keyboard, mouse and gamepad. Every press keeps the time it happened at, not the time a frame noticed it. */
export class Hands {
  private readonly down = new Set<string>(); private readonly pad = new Set<number>(); x = 0; z = 0; lookX = 0; lookY = 0; live = false; device: 'keys' | 'pad' = 'keys'; sens = 1;
  onAny: () => void = () => {}; onPause: () => void = () => {}; onLock: () => void = () => {}; onRetry: () => void = () => {}; onKey: (code: string) => void = () => {};
  constructor(private readonly canvas: HTMLCanvasElement, private readonly beat: Beat) {
    addEventListener('keydown', (e) => { if (e.repeat) { if (this.live) e.preventDefault(); return; } if (e.ctrlKey || e.metaKey || e.altKey) return; this.device = 'keys'; this.down.add(e.code); if (e.code === 'Escape' || e.code === 'KeyP') { this.onPause(); return; } if (!this.live) return; if (KEYS[e.code] || MOVES[e.code] || e.code === 'Tab') e.preventDefault(); if (KEYS[e.code]) this.act(KEYS[e.code]!, e.timeStamp); if (e.code === 'Tab' || e.code === 'KeyQ') this.onLock(); if (e.code === 'KeyR') this.onRetry(); this.onKey(e.code); });
    addEventListener('keyup', (e) => this.down.delete(e.code)); addEventListener('blur', () => { this.down.clear(); if (this.live) this.onPause(); });
    canvas.addEventListener('mousedown', (e) => { if (!this.live) return; e.preventDefault(); this.device = 'keys'; this.grab(); if (e.button === 0) this.act('attack', e.timeStamp); else if (e.button === 2) this.act('parry', e.timeStamp); else if (e.button === 1) this.onLock(); });
    addEventListener('mousemove', (e) => { if (this.live && (document.pointerLockElement === canvas || e.buttons)) { this.lookX += e.movementX * 0.0024 * this.sens; this.lookY += e.movementY * 0.0018 * this.sens; } });
    addEventListener('contextmenu', (e) => e.preventDefault()); document.addEventListener('pointerlockchange', () => { if (this.live && this.had && document.pointerLockElement !== canvas) this.onPause(); this.had = document.pointerLockElement === canvas; });
  }
  private had = false;
  /** Some pages do not allow the mouse to be held. The fight does not need it. */
  grab() { if (document.pointerLockElement === this.canvas) return; try { void Promise.resolve(this.canvas.requestPointerLock?.()).catch(() => {}); } catch { /* not here */ } }
  release() { this.had = false; if (document.pointerLockElement) document.exitPointerLock(); this.down.clear(); }
  private act(a: Act, t: number) { this.onAny(); this.beat.press(a, t); }
  poll(dt: number, now: number) {
    let x = 0, z = 0; for (const k of this.down) { const m = MOVES[k]; if (m) { x += m[0]; z += m[1]; } }
    const p = [...(navigator.getGamepads?.() ?? [])].find((g) => g?.connected); if (p) {
      const dead = (a: number, b: number): [number, number] => { const h = Math.hypot(a, b); if (h < 0.18) return [0, 0]; const k = Math.min(1, (h - 0.18) / 0.72) / h; return [a * k, b * k]; }, [mx, my] = dead(p.axes[0] ?? 0, p.axes[1] ?? 0), [lx, ly] = dead(p.axes[2] ?? 0, p.axes[3] ?? 0);
      if (mx || my) { x = mx; z = -my; this.device = 'pad'; } this.lookX += lx * 2.8 * dt * this.sens; this.lookY += ly * 1.8 * dt * this.sens;
      p.buttons.forEach((b, i) => { const on = b.pressed || b.value > 0.4; if (on && !this.pad.has(i)) { this.pad.add(i); this.device = 'pad'; if (i === 9) this.onPause(); else if (this.live) { if (PAD[i]) this.act(PAD[i]!, now); if (i === 11) this.onLock(); if (i === 3) this.onRetry(); } else if (i === 0) (document.activeElement as HTMLElement | null)?.click?.(); } else if (!on) this.pad.delete(i); });
    }
    const h = Math.hypot(x, z), k = h > 1 ? 1 / h : 1; this.x = x * k; this.z = z * k;
  }
}
