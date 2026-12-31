import * as THREE from 'three';
import { angleDelta, clamp, damp, TAU } from '../core/math';
import { air, AIR_GLSL, LAMP_HALF, wind, STIR_GLSL } from './air';

export const CANDLES = 24, RING = 9.82;
/** Height of each flame. Set by hand so neighbours never match. */
const TOP = [1.02, 0.78, 1.22, 0.9, 0.7, 1.12, 0.84, 1.3, 0.74, 0.96, 1.16, 0.8, 1.06, 0.72, 1.24, 0.88, 1.0, 0.76, 1.18, 0.92, 0.82, 1.1, 0.7, 1.26];
export const candleAt = (i: number) => { const a = ((i + 0.5) / CANDLES) * TAU; return { a, x: Math.sin(a) * RING, z: Math.cos(a) * RING, y: TOP[i]! }; };

/**
 * Twenty-four candles and no lights. Each writes a soft spot into one small map of the ground, and everything in the court reads that map once.
 * Nothing here can reach the fight: it only listens.
 */
export class Candles {
  /** level, flame height, seconds since it went out, seconds since it was lit */
  private readonly data = new Float32Array(CANDLES * 4); readonly strip = new THREE.DataTexture(this.data, CANDLES, 1, THREE.RGBAFormat, THREE.FloatType);
  readonly lit: boolean[] = Array.from({ length: CANDLES }, () => false); private readonly level = new Float32Array(CANDLES); private readonly out = new Float32Array(CANDLES).fill(99); private readonly born = new Float32Array(CANDLES).fill(99);
  private readonly map = new THREE.WebGLRenderTarget(128, 128, { type: THREE.HalfFloatType, depthBuffer: false }); private readonly spots = new THREE.Scene(); private readonly top = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); reduced = false; private dirty = 2;
  constructor(scene: THREE.Scene) {
    air.uLamp.value = this.map.texture; const at = new Float32Array(CANDLES * 4), quad = (n: number) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = n; return g; };
    for (let i = 0; i < CANDLES; i++) { const c = candleAt(i); at.set([c.x, c.y, c.z, i], i * 4); this.data[i * 4 + 1] = c.y; } this.strip.needsUpdate = true;
    const spot = quad(CANDLES); spot.setAttribute('at', new THREE.InstancedBufferAttribute(at, 4)); const uStrip = { value: this.strip };
    const m = new THREE.Mesh(spot, new THREE.ShaderMaterial({ uniforms: { uStrip }, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, transparent: true,
      vertexShader: `attribute vec4 at; uniform sampler2D uStrip; varying vec2 vD; varying float vL; void main() { vL = texelFetch(uStrip, ivec2(int(at.w), 0), 0).r; vD = position.xy * 24.0; gl_Position = vec4((at.xz + vD) / ${LAMP_HALF.toFixed(1)}, 0.0, vL > 0.001 ? 1.0 : 0.0); }`,
      fragmentShader: 'varying vec2 vD; varying float vL; void main() { float d2 = dot(vD, vD), i = vL / (1.0 + d2 / 1.9) * smoothstep(24.0, 12.0, sqrt(d2)); gl_FragColor = vec4(i, -vD / sqrt(d2 + 0.6) * i, 1.0); }' })); m.frustumCulled = false; this.spots.add(m);
    // Three cards each: the flame, the air it lights, and the smoke it leaves.
    const cards = quad(CANDLES * 3), a2 = new Float32Array(CANDLES * 12), kind = new Float32Array(CANDLES * 3); for (let i = 0; i < CANDLES * 3; i++) { a2.set(at.subarray((i % CANDLES) * 4, (i % CANDLES) * 4 + 4), i * 4); kind[i] = Math.floor(i / CANDLES); }
    cards.setAttribute('at', new THREE.InstancedBufferAttribute(a2, 4)); cards.setAttribute('kind', new THREE.InstancedBufferAttribute(kind, 1));
    const f = new THREE.Mesh(cards, new THREE.ShaderMaterial({ uniforms: { ...air, uStrip, uTime: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `attribute vec4 at; attribute float kind; uniform sampler2D uStrip; uniform vec4 uWind; uniform float uTime; varying vec2 vU; varying vec4 vS; varying float vK, vI; varying vec3 vAir; ${STIR_GLSL}
        void main() { vS = texelFetch(uStrip, ivec2(int(at.w), 0), 0); vK = kind; vI = at.w; vU = position.xy; bool on = kind > 1.5 ? vS.b < 2.6 : vS.r > 0.01; vec3 p = at.xyz, right = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0])); float u = position.y * 0.5 + 0.5; vec2 st = stirAt(at.xz); st *= 1.0 / (1.0 + length(st));
          if (kind < 0.5) { p += right * position.x * 0.105 * (0.8 + 0.2 * vS.r) + vec3(0.0, u * 0.44 * (0.3 + 0.7 * vS.r) - 0.03, 0.0) + vec3(uWind.x, 0.0, uWind.y) * u * u * (0.13 + 0.03 * sin(uTime * 9.0 + at.w * 2.4)); p.xz += st * u * 0.34; p.y -= u * dot(st, st) * 0.16; }
          else if (kind < 1.5) { p.y += 0.17; p += (right * position.x + vec3(0.0, position.y, 0.0)) * 1.25; }
          else { p += right * position.x * (0.05 + vS.b * 0.16) + vec3(0.0, u * (0.25 + vS.b * 0.75), 0.0) + vec3(uWind.x, 0.0, uWind.y) * u * (0.25 + vS.b * 0.5); p.xz += st * u * 0.6; }
          vec4 mvPosition = viewMatrix * vec4(p, 1.0); vAir = (vec4(mvPosition.xyz, 0.0) * viewMatrix).xyz; gl_Position = on ? projectionMatrix * mvPosition : vec4(0.0, 0.0, 2.0, 0.0); }`,
      fragmentShader: `${AIR_GLSL} uniform float uTime; varying vec2 vU; varying vec4 vS; varying float vK, vI;
        void main() { float u = vU.y * 0.5 + 0.5, clear = (1.0 - thick(vAir)) * smoothstep(0.9, 2.2, length(vAir));
          if (vK < 0.5) { float w = 0.62 * pow(max(u, 0.0), 0.42) * pow(max(1.0 - u, 0.0), 0.72) * 1.75, wob = sin(u * 7.0 - uTime * 11.0 + vI) * 0.07 * u, x = abs(vU.x + wob) / max(w, 0.001), body = 1.0 - smoothstep(0.72, 1.0, x); if (w < 0.02 || body < 0.01) discard;
            float core = 1.0 - smoothstep(0.0, 0.75, x + abs(u - 0.32) * 0.9); vec3 c = mix(vec3(3.0, 0.72, 0.10), vec3(11.0, 6.6, 2.5), core); c = mix(c, vec3(0.25, 0.42, 1.2), smoothstep(0.16, 0.0, u) * 0.7); gl_FragColor = vec4(c * body * clear, body * 0.85); }
          else if (vK < 1.5) { float r = length(vU), g = max(1.0 - r, 0.0); gl_FragColor = vec4(uGold * g * g * g * 0.34 * vS.r * clear, 0.0); }
          else { float t = vS.b, x = vU.x + sin(u * 6.0 - uTime * 2.2 + vI) * 0.3 * u, a = (1.0 - smoothstep(0.15, 0.95, abs(x))) * smoothstep(0.0, 0.12, u) * smoothstep(1.0, 0.45, u) * smoothstep(2.6, 0.5, t) * 0.34; gl_FragColor = vec4(mist(vAir) * 1.3 * a, a); } }` })); f.frustumCulled = false; f.renderOrder = 4; scene.add(f); this.cards = f.material; this.flames = f;
  }
  private readonly cards: THREE.ShaderMaterial; readonly flames: THREE.Mesh;
  get count() { return this.lit.filter(Boolean).length; }
  /** Straight to a number, for a fresh fight and for the tools. Goes round from the lantern outwards. */
  set(n: number) { const order = Array.from({ length: CANDLES }, (_, i) => i).sort((a, b) => this.off(a, 0.36) - this.off(b, 0.36)); order.forEach((i, k) => { this.lit[i] = k < n; this.level[i] = k < n ? 1 : 0; this.out[i] = this.born[i] = 99; }); this.dirty = 2; }
  private off(i: number, yaw: number) { return Math.abs(angleDelta(candleAt(i).a, yaw)); }
  /** Lights one where the player is already looking, but not straight behind the man. */
  light(yaw: number) { let best = -1, b = 9; for (let i = 0; i < CANDLES; i++) { if (this.lit[i]) continue; const o = this.off(i, yaw), k = o < 0.2 ? 0.9 - o : o; if (k < b) { b = k; best = i; } } if (best >= 0) { this.lit[best] = true; this.born[best] = 0; this.out[best] = 99; } return best; }
  /** Every third one, all the way round: three knocks fill the ring. */ third(n: number) { for (let i = n; i < CANDLES; i += 3) if (!this.lit[i]) { this.lit[i] = true; this.born[i] = 0; this.out[i] = 99; } }
  /** Blows out the nearest ones in view. */
  snuff(n: number, yaw: number) { for (let j = 0; j < n; j++) { let best = -1, b = 9; for (let i = 0; i < CANDLES; i++) if (this.lit[i] && this.off(i, yaw) < b) { b = this.off(i, yaw); best = i; } if (best < 0) return; this.lit[best] = false; this.out[best] = 0; } }
  /** Before the picture is drawn. */
  update(dt: number, time: number, r: THREE.WebGLRenderer) {
    let any = 0; this.cards.uniforms.uTime!.value = time;
    for (let i = 0; i < CANDLES; i++) {
      const on = this.lit[i]!; this.out[i]! += dt; this.born[i]! += dt; this.level[i]! += ((on ? 1 : 0) - this.level[i]!) * damp(on ? 7 : 16, dt); if (this.level[i]! < 0.004 && !on) this.level[i] = 0;
      // It catches with a small leap, then settles. Not with reduced flashes on.
      const leap = this.reduced ? 0 : 1.5 * Math.exp(-this.born[i]! * 5) * Math.min(1, this.born[i]! * 14), flick = this.reduced ? 1 : 1 - 0.09 * (0.5 + 0.5 * Math.sin(time * 7.3 + i * 2.1)) * (0.5 + wind.k) - 0.05 * Math.sin(time * 13.7 + i * 5.3) * wind.k;
      any += this.level[i]!; this.data[i * 4] = this.level[i]! * (flick + leap); this.data[i * 4 + 2] = this.out[i]!; this.data[i * 4 + 3] = this.born[i]!;
    }
    air.uWarm.value = clamp(any / CANDLES, 0, 1); this.strip.needsUpdate = true; if (any > 0) this.dirty = 2; if (this.dirty <= 0) return; this.dirty--;
    const was = r.getRenderTarget(); r.setRenderTarget(this.map); r.setClearColor(0, 0); r.clear(); r.render(this.spots, this.top); r.setRenderTarget(was);
  }
}
