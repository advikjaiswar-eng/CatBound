import type * as THREE from 'three';
import type { Act } from './duel';
import type { Lens, Quality } from './lens';

/** What the gauge needs from the room. Every switch must put things back exactly as they were. */
export interface Rig { renderer: THREE.WebGLRenderer; lens: Lens; step(press: Act[]): void; draw(dt: number): void; start(): void; swing(): void; /** Stops the fight on its busiest frame, with everything in the air at once. */ busy(): void; quality(q: Quality): void; now: Quality; candles(n: number): void; switches: [name: string, set: (on: boolean) => void][] }
export interface Reading { card: string; lines: number; quality: Quality; mean: number; worst: number; slow: number; /** The smallest cost this run could tell from nothing. */ noise: number; parts: [string, number][] }

const mid = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]!; };
/** Other programs only ever make a frame slower, so the quickest few are the honest ones. */
const clean = (a: number[]) => { const s = [...a].sort((x, y) => x - y).slice(0, Math.max(1, Math.round(a.length * 0.3))); return s.reduce((x, y) => x + y, 0) / s.length; };
/** Which graphics chip is drawing this page, as far as the browser will say. */
export const chip = (r: THREE.WebGLRenderer) => { const gl = r.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info'); return String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); };

/**
 * Times this machine. Each frame is drawn and then read back, so the clock stops only when the graphics chip has really finished.
 * That makes every number a little high: it leaves out the overlap a real game gets between processor and graphics chip.
 */
export async function gauge(rig: Rig, tell: (done: number) => void, stop: () => boolean): Promise<Reading | null> {
  const gl = rig.renderer.getContext(), px = new Uint8Array(4), sync = () => { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }, rest = () => new Promise<void>((ok) => setTimeout(ok, 0)), once = (dt: number) => { const t = performance.now(); rig.draw(dt); sync(); return performance.now() - t; };
  rig.start(); rig.candles(24); for (let i = 0; i < 6; i++) once(1 / 60); await rest(); const probe = mid([once(0), once(0), once(0)]);
  // A few seconds of the real fight with every candle lit, or fewer frames on a slow machine.
  const n = Math.max(20, Math.min(300, Math.round(5000 / probe))), run: number[] = []; for (let i = 0; i < n; i++) { if (i % 80 === 0) rig.swing(); const t = performance.now(); rig.step(i % 80 === 31 ? ['parry'] : i % 80 === 60 ? ['attack'] : []); rig.draw(1 / 60); sync(); run.push(performance.now() - t); if (i % 6 === 0) { tell((i / n) * 0.45); await rest(); if (stop()) return null; } }
  rig.busy(); once(1 / 60);
  // Then one still moment, drawn over and over with one thing at a time taken away. On and off take turns, so a machine that warms up does not skew it.
  const each = Math.max(6, Math.min(30, Math.round(900 / probe))), parts: [string, number][] = [], same: number[] = []; for (const [i, [name, set]] of rig.switches.entries()) { const on: number[] = [], off: number[] = []; for (let k = 0; k < each; k++) { set(false); once(0); off.push(once(0)); set(true); once(0); on.push(once(0)); } parts.push([name, clean(on) - clean(off)]); same.push(Math.abs(clean(on.filter((_, k) => k % 2)) - clean(on.filter((_, k) => !(k % 2))))); tell(0.45 + (0.55 * (i + 1)) / rig.switches.length); await rest(); if (stop()) return null; }
  run.splice(0, 2); return { card: chip(rig.renderer), lines: rig.lens.lines, quality: rig.now, mean: run.reduce((a, b) => a + b, 0) / run.length, worst: Math.max(...run), slow: run.filter((t) => t > 16.7).length / run.length, noise: Math.max(mid(same), 0.02), parts: parts.sort((a, b) => b[1] - a[1]) };
}
export const words = (r: Reading) => `${r.card}\n${r.quality}, ${r.lines} lines drawn\naverage ${r.mean.toFixed(1)} ms, worst ${r.worst.toFixed(1)} ms, ${Math.round(r.slow * 100)}% of frames over 16.7 ms\nreadings good to about ${r.noise.toFixed(2)} ms\n${r.parts.map(([n, v]) => (v > r.noise * 1.5 ? `${n}: ${v.toFixed(2)} ms` : `${n}: too small to tell`)).join('\n')}`;
