import * as THREE from 'three';
import { clamp, smooth } from '../core/math';
import type { Sim } from '../core/sim';
import type { Telegraph } from '../combat/telegraph';
import { HUE, LEAD, PRESS } from '../duel/warn';
import type { Answer } from '../data/enemies';

const TICK = 60, FEET = 0.52, FAST = 0.043, HALF = 2.3, SHAPE: Record<Answer, number> = { parry: 0, jump: 1, dodge: 2 };
/** Ticks until the right moment to press; nought is now, and below it is a little late and still good. The Snuffer's numbers, from warn.ts. */
export const untilPress = (m: Telegraph) => m.left * TICK - PRESS[m.answer!];
/** Blows that will land on him where he stands, soonest first. */
export function closing(sim: Sim): Telegraph[] {
  if (!sim.player.alive) return [];
  return sim.telegraphs.pool.filter((m) => m.active && m.tone === 'danger' && m.answer && untilPress(m) <= LEAD && m.contains(sim.player.pos)).sort((a, b) => untilPress(a) - untilPress(b)).slice(0, 2);
}

/**
 * The ring from the Snuffer's fight, for everybody else. It closes on Wick, always at the same speed. When it touches the small one round
 * his feet, press. Plain is parry, teeth are jump, dashes are dodge. Reads the fight and changes nothing in it.
 */
export class Timing {
  private readonly rings: { mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; id: number; a: number }[] = [];
  constructor(scene: THREE.Scene, private readonly sim: Sim, lifted: (view: string, m: number) => string) {
    for (let i = 0; i < 2; i++) {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2, 10, 10).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, premultipliedAlpha: true, depthWrite: false, uniforms: { uC: { value: new THREE.Color() }, uR: { value: 1 }, uA: { value: 0 }, uNow: { value: 0 }, uShape: { value: 0 }, uFeet: { value: 1 } },
        vertexShader: `varying vec2 vP; void main() { vP = position.xz; ${lifted('modelViewMatrix * vec4(position, 1.0)', 0.35)} }`,
        fragmentShader: `varying vec2 vP; uniform vec3 uC; uniform float uR, uA, uNow, uShape, uFeet; void main() { float r = length(vP), an = atan(vP.y, vP.x) / 6.2831853 + 0.5, px = fwidth(r), R = uR, gap = 1.0;
          if (uShape > 1.5) gap = smoothstep(0.30, 0.26, abs(fract(an * 8.0) - 0.5)); else if (uShape > 0.5) R += (abs(fract(an * 14.0) - 0.5) * 2.0 - 0.5) * 0.17;
          float w = 0.05 + 0.030 * uNow, line = smoothstep(w + px, w - px, abs(r - R)) * gap, dark = smoothstep(w + 0.13 + px, w + 0.05, abs(r - R)) * (0.55 + 0.45 * gap), feet = smoothstep(0.02 + px, 0.02 - px, abs(r - ${FEET.toFixed(2)})) * uFeet, rim = smoothstep(0.065 + px, 0.03, abs(r - ${FEET.toFixed(2)})) * uFeet;
          float disc = step(r, ${FEET.toFixed(2)}) * uNow * 0.4; vec3 pale = mix(uC, vec3(1.0), 0.6); gl_FragColor = vec4(mix(uC, pale, 0.5) * line + vec3(0.95) * feet * (1.0 - line) + uC * disc * (1.0 - line), max(max(line, feet), max(max(dark, rim) * 0.8, disc))) * uA; }` }));
      mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 6; scene.add(mesh); this.rings.push({ mesh, id: -1, a: 0 });
    }
  }
  /** `x, y, z`: where his feet are drawn. */
  update(dt: number, x: number, z: number) {
    const now = closing(this.sim), t = this.sim.terrain;
    for (const q of this.rings) if (!now.some((m) => m.id === q.id)) { q.id = -1; q.a = 0; }
    for (const m of now) if (!this.rings.some((q) => q.id === m.id)) { const q = this.rings.find((o) => o.id < 0); if (q) q.id = m.id; }
    for (const q of this.rings) {
      const i = now.findIndex((m) => m.id === q.id), m = now[i]; q.mesh.visible = !!m; if (!m) continue;
      const left = untilPress(m), u = q.mesh.material.uniforms, c = HUE[m.answer!], on = left <= 0.5 ? 1 : 0; q.a = Math.min(1, q.a + dt * 12);
      if (q.mesh.position.x !== x || q.mesh.position.z !== z) { q.mesh.position.set(x, 0, z); const p = q.mesh.geometry.getAttribute('position') as THREE.BufferAttribute; for (let k = 0; k < p.count; k++) p.setY(k, t.heightAt(x + p.getX(k), z + p.getZ(k)) + 0.06); p.needsUpdate = true; }
      u.uC!.value.setRGB(clamp(c[0], 0, 1), clamp(c[1], 0, 1), clamp(c[2], 0, 1)); u.uR!.value = FEET + Math.max(0, left) * FAST; u.uNow!.value = on; u.uShape!.value = SHAPE[m.answer!]; u.uFeet!.value = i ? 0 : 1;
      // The one after next waits its turn to be bright.
      u.uA!.value = q.a * (i ? 0.45 : 1) * smooth(LEAD + 1, LEAD - 4, left);
    }
  }
}
