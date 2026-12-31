import * as THREE from 'three';
import { clamp, smooth } from '../core/math';
import type { KeeperView, WickView } from './bodies';
import type { Duel } from './duel';
import type { Answer } from './keeper';

/**
 * What he is about to do, told ahead of time. His weapon takes the colour of the answer as soon as he starts to wind up, and a ring
 * closes on Wick. When the ring reaches the small one round his feet, press. It reads the fight and changes nothing in it.
 */
export const PRESS: Record<Answer, number> = { /** Inside the sharp window. */ parry: 4, /** High enough by the time it passes under. */ jump: 10, dodge: 7 };
/** Ticks the ring takes to close, always at the same speed, so every blow is the same thing to read. */
export const LEAD = 36;
/** Once this few ticks are left before a blow he has shown it, and has to go through with it. */
export const shown = (a: Answer) => LEAD + PRESS[a];
export interface Warning { answer: Answer; /** Ticks until the blow. */ due: number; /** Ticks until the press; below nought it is a little late, and still good. */ left: number; /** How far through his wind-up he is, 0 to 1. */ built: number; /** What to look at: his weapon, his shoulder, or the wave along the floor. */ from: 'weapon' | 'body' | 'wave' }
export function warning(d: Duel): Warning | null {
  const k = d.keeper; if (d.result || d.entrance || d.ending || d.wick.state === 'dead') return null;
  const b = k.telling, wave = d.ringDue, due = b ? b.f - k.f : 1e9;
  if (wave !== null && wave < due) return { answer: 'jump', due: wave, left: wave - PRESS.jump, built: 1, from: 'wave' };
  if (!b || due < 0) return null; const i = k.attack.blows.indexOf(b), was = i > 0 ? k.attack.blows[i - 1]!.f : 0;
  return { answer: b.answer, due, left: due - PRESS[b.answer], built: clamp((k.f - was) / (b.f - was), 0, 1), from: b.part === 'body' ? 'body' : 'weapon' };
}

/** Blue, green, pink: told apart by shape as well, for anybody who cannot tell them apart by colour. */
export const HUE: Record<Answer, readonly [number, number, number]> = { parry: [0.16, 0.62, 1.7], jump: [0.5, 1.35, 0.06], dodge: [1.6, 0.14, 1.0] };
const g0 = () => ({ value: new THREE.Color() }), SHAPE: Record<Answer, number> = { parry: 0, jump: 1, dodge: 2 }, FEET = 0.52, FAST = 0.043, HALF = 2.3;

export class Warn {
  level: 'full' | 'ring' | 'colour' = 'full'; calm = false;
  readonly ring: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; readonly glow: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; /** Under his feet, for when his weapon is out of the picture or behind Wick. */ readonly pool: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  constructor(scene: THREE.Scene, private readonly duel: Duel, private readonly views: { wick: WickView; keeper: KeeperView }) {
    const look = { transparent: true, premultipliedAlpha: true, depthWrite: false } as const;
    this.ring = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ ...look, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8, uniforms: { uC: { value: new THREE.Color() }, uR: { value: 1 }, uA: { value: 0 }, uNow: { value: 0 }, uShape: { value: 0 } },
      vertexShader: 'varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      // A plain line to parry, teeth to jump, dashes to dodge. A dark edge under it, or it is lost where the sun is on the stones.
      fragmentShader: `varying vec2 vP; uniform vec3 uC; uniform float uR, uA, uNow, uShape; void main() { float r = length(vP), an = atan(vP.y, vP.x) / 6.2831853 + 0.5, px = fwidth(r), R = uR, gap = 1.0;
        if (uShape > 1.5) gap = smoothstep(0.30, 0.26, abs(fract(an * 8.0) - 0.5)); else if (uShape > 0.5) R += (abs(fract(an * 14.0) - 0.5) * 2.0 - 0.5) * 0.17;
        float w = 0.030 + 0.030 * uNow, line = smoothstep(w + px, w - px, abs(r - R)) * gap, dark = smoothstep(w + 0.045 + px, w, abs(r - R)) * gap, feet = smoothstep(0.014 + px, 0.014 - px, abs(r - ${FEET.toFixed(2)})) * 0.55, a = max(line, feet);
        float disc = smoothstep(0.0, ${FEET.toFixed(2)}, r) * step(r, ${FEET.toFixed(2)}) * uNow * 0.35; gl_FragColor = vec4(uC * (a * (0.9 + 0.9 * uNow) + disc), max(max(a, dark * 0.6), disc)) * uA; }` }));
    this.glow = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ ...look, depthTest: false, uniforms: { uC: { value: new THREE.Color() }, uS: { value: 0.4 }, uA: { value: 0 } },
      vertexShader: 'varying vec2 vU; uniform float uS; void main() { vU = position.xy; vec4 p = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); p.xy += position.xy * uS; gl_Position = projectionMatrix * p; }',
      fragmentShader: 'varying vec2 vU; uniform vec3 uC; uniform float uA; void main() { float r = length(vU), g = exp(-r * r * 5.0) * smoothstep(1.0, 0.6, r), h = smoothstep(0.24, 0.05, r); gl_FragColor = vec4(uC * (g * 0.8 + h * 0.7) * uA, g * 0.35 * uA); }' }));
    this.pool = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ ...look, polygonOffset: true, polygonOffsetFactor: -7, polygonOffsetUnits: -7, uniforms: { uC: g0(), uA: { value: 0 } },
      vertexShader: 'varying vec2 vU; void main() { vU = position.xz / 1.6; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec2 vU; uniform vec3 uC; uniform float uA; void main() { float r = length(vU), g = smoothstep(1.0, 0.25, r); gl_FragColor = vec4(uC * g * 0.55, g * 0.5) * uA; }' }));
    this.pool.renderOrder = 2; this.ring.renderOrder = 3; this.glow.renderOrder = 7; for (const m of [this.ring, this.glow, this.pool]) { m.frustumCulled = false; m.visible = false; scene.add(m); }
  }
  /** `alpha`: how far the picture is between the last tick and this one. */
  update(alpha: number) {
    const w = warning(this.duel), { wick, keeper } = this.views, r = this.ring.material.uniforms, g = this.glow.material.uniforms; this.ring.visible = this.glow.visible = this.pool.visible = false; if (!w) return;
    const left = w.left + 1 - alpha, c = HUE[w.answer], now = left <= 0.5 ? 1 : 0, soft = this.calm ? 0.55 : 1;
    if (this.level !== 'colour' && left <= LEAD) { this.ring.visible = true; this.ring.position.set(wick.root.position.x, 0.035, wick.root.position.z); r.uC!.value.setRGB(...c); r.uR!.value = FEET + Math.max(0, left) * FAST; r.uA!.value = smooth(LEAD, LEAD - 5, left); r.uNow!.value = now * soft; r.uShape!.value = SHAPE[w.answer]; }
    if (w.from !== 'wave') { const fade = smooth(0, 0.2, w.built); this.glow.visible = this.pool.visible = true; this.pool.position.set(keeper.root.position.x, 0.03, keeper.root.position.z); this.pool.material.uniforms.uC!.value.setRGB(...c); this.pool.material.uniforms.uA!.value = (0.5 + 0.5 * w.built) * fade * soft; if (w.from === 'body') this.glow.position.copy(keeper.root.position).setY(keeper.root.position.y + 1.35); else this.glow.position.copy(keeper.tip); g.uC!.value.setRGB(...c); g.uS!.value = 0.34 + 0.3 * w.built + 0.12 * now; g.uA!.value = (0.6 + 0.5 * w.built + 0.5 * now) * fade * soft; }
  }
}
