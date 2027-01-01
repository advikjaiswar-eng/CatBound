import * as THREE from 'three';
import { shared } from '../assets/materials';
import { Rng } from '../core/math';
import { puffs } from './air';
import type { Terrain } from './terrain';

/** What is in the air of a place. `turn`: 0 faces you, 1 tumbles, 2 is a streak along the way it is going. */
interface Kind { n: number; box: [number, number, number]; vel: [number, number, number]; sway: number; size: [number, number]; long: number; turn: 0 | 1 | 2; shape: 'leaf' | 'petal' | 'glow' | 'streak' | 'dust'; colors: [number, number, number]; alpha: number; blink?: boolean; add?: boolean }
export const AIRS = {
  petals: { n: 150, box: [34, 9, 34], vel: [0.9, -0.42, 0.35], sway: 0.5, size: [0.035, 0.07], long: 1.3, turn: 1, shape: 'petal', colors: [0xffffff, 0xffc4d6, 0xfff0b0], alpha: 0.95 },
  pollen: { n: 110, box: [30, 7, 30], vel: [0.25, 0.08, 0.1], sway: 0.6, size: [0.014, 0.03], long: 1, turn: 0, shape: 'glow', colors: [0xfff2b8, 0xffffff, 0xffe48c], alpha: 0.8 },
  leaves: { n: 300, box: [36, 12, 36], vel: [1.1, -0.85, 0.4], sway: 0.85, size: [0.06, 0.12], long: 1.7, turn: 1, shape: 'leaf', colors: [0xf2b03a, 0xd8542a, 0xb8382a], alpha: 1 },
  flies: { n: 170, box: [32, 5.5, 32], vel: [0.05, 0.03, 0.04], sway: 1.5, size: [0.07, 0.15], long: 1, turn: 0, shape: 'glow', colors: [0x9cffd0, 0xd8ff8c, 0x7ce8ff], alpha: 1, blink: true, add: true },
  sand: { n: 260, box: [34, 2.4, 34], vel: [6.5, -0.12, 1.9], sway: 0.25, size: [0.008, 0.016], long: 24, turn: 2, shape: 'streak', colors: [0xfff4dc, 0xf4dcb0, 0xffffff], alpha: 0.42 },
  rain: { n: 620, box: [26, 13, 26], vel: [1.6, -12.5, 0.7], sway: 0, size: [0.005, 0.009], long: 50, turn: 2, shape: 'streak', colors: [0xd4e4f4, 0xb4c8dc, 0xe8f2fa], alpha: 0.4 },
} satisfies Record<string, Kind>;
export type Air = keyof typeof AIRS;

const SHAPE: Record<Kind['shape'], string> = {
  leaf: 'float w = 0.5 * (1.0 - q.y * q.y) * (1.0 + 0.22 * sin(abs(q.y) * 16.0)); if (abs(q.x) > w * 1.9) discard; c *= 1.0 - 0.3 * smoothstep(0.1, 0.0, abs(q.x));',
  petal: 'if (length(vec2(q.x, q.y + 0.12 * (1.0 - q.x * q.x))) > 0.9) discard; c *= 0.9 + 0.1 * q.y;',
  glow: 'float r = length(q); a *= smoothstep(1.0, 0.0, r) * 0.55 + smoothstep(0.34, 0.1, r);',
  streak: 'a *= (1.0 - abs(q.x)) * smoothstep(1.0, 0.3, abs(q.y));',
  dust: 'a *= smoothstep(1.0, 0.0, length(q));',
};

/** A boxful of it that travels with the hero and wraps round, so a few hundred pieces fill a whole region. */
export class Motes {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; private readonly kind: Kind;
  constructor(scene: THREE.Scene, air: Air, fog: THREE.Fog | null = null) {
    const k: Kind = (this.kind = AIRS[air]), g = new THREE.InstancedBufferGeometry(), rng = new Rng(k.n), a = new Float32Array(k.n * 4);
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); for (let i = 0; i < a.length; i++) a[i] = rng.next(); g.setAttribute('aS', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = k.n;
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: k.add ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { uTime: shared.uTime, uAt: { value: new THREE.Vector3() }, uBox: { value: new THREE.Vector3(...k.box) }, uVel: { value: new THREE.Vector3(...k.vel) }, uC: { value: k.colors.map((c) => new THREE.Color(c)) }, uLight: { value: new THREE.Color(1, 1, 1) }, uA: { value: 1 }, uFog: { value: fog ? fog.color : new THREE.Color(1, 1, 1) } },
      vertexShader: `attribute vec4 aS; uniform float uTime; uniform vec3 uAt, uBox, uVel, uC[3]; varying vec2 vQ; varying vec3 vC; varying float vA;
        void main() { vQ = position.xy; float t = uTime, own = 0.7 + 0.6 * aS.w; vec3 p = aS.xyz * uBox + uVel * t * own; p.xz += ${k.sway.toFixed(2)} * vec2(sin(t * (0.5 + aS.x) + aS.y * 40.0), cos(t * (0.4 + aS.z) + aS.x * 40.0)); ${k.blink ? 'p.y += 0.5 * sin(t * 0.7 + aS.w * 30.0);' : ''}
          p = mod(p - uAt + uBox * 0.5, uBox) - uBox * 0.5; float edge = max(abs(p.x) / uBox.x, abs(p.z) / uBox.z) * 2.0; p += uAt; p.y += uBox.y * 0.5 - 1.2;
          float s = mix(${k.size[0].toFixed(3)}, ${k.size[1].toFixed(3)}, aS.w); vec3 see = normalize(cameraPosition - p), X, Y;
          ${k.turn === 0 ? 'X = normalize(cross(vec3(0.0, 1.0, 0.0), see)); Y = cross(see, X);' : k.turn === 1 ? 'float u = t * (1.4 + 2.2 * aS.y) + aS.x * 40.0, v = t * (0.7 + aS.z) + aS.w * 20.0; X = vec3(cos(v), 0.0, sin(v)); Y = normalize(vec3(-sin(v) * cos(u), sin(u), cos(v) * cos(u)));' : 'Y = normalize(uVel); X = normalize(cross(Y, see));'}
          vC = uC[int(floor(aS.y * 2.999))]; vA = smoothstep(1.0, 0.72, edge) * smoothstep(1.2, 3.0, distance(cameraPosition, p)) ${k.blink ? '* pow(0.5 + 0.5 * sin(t * (0.9 + aS.x) + aS.z * 50.0), 2.5)' : ''};
          gl_Position = projectionMatrix * viewMatrix * vec4(p + X * position.x * s + Y * position.y * s * ${k.long.toFixed(1)}, 1.0); }`,
      fragmentShader: `uniform vec3 uLight; uniform float uA; varying vec2 vQ; varying vec3 vC; varying float vA; void main() { vec2 q = vQ; vec3 c = vC * uLight; float a = vA * uA * ${k.alpha.toFixed(2)}; ${SHAPE[k.shape]} if (a < 0.01) discard; gl_FragColor = vec4(c, a);
        #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 4; scene.add(this.mesh);
  }
  update(at: THREE.Vector3, light: THREE.Color | null, amount: number) { const u = this.mesh.material.uniforms; this.mesh.visible = amount > 0.02; (u.uAt!.value as THREE.Vector3).copy(at); u.uA!.value = Math.min(1, amount * 1.6); this.mesh.geometry.instanceCount = Math.ceil(this.kind.n * amount); if (light && !this.kind.add) (u.uLight!.value as THREE.Color).copy(light).lerp(WHITE, 0.35); }
}
const WHITE = new THREE.Color(1, 1, 1);

/** Low mist that lies in the same places every time, or smoke that climbs from a chimney. */
export class Haze {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  constructor(scene: THREE.Scene, at: readonly [number, number, number, number][], color: THREE.Color, alpha: number, rise: boolean) {
    const per = rise ? 7 : 1, n = at.length * per, g = new THREE.InstancedBufferGeometry(), a = new Float32Array(n * 4), b = new Float32Array(n); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    for (let i = 0; i < n; i++) { a.set(at[Math.floor(i / per)]!, i * 4); b[i] = rise ? (i % per) / per : (i * 0.618) % 1; } g.setAttribute('aP', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('aK', new THREE.InstancedBufferAttribute(b, 1)); g.instanceCount = n;
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: shared.uTime, uC: { value: color }, uPuff: { value: puffs() }, uA: { value: alpha } },
      vertexShader: `attribute vec4 aP; attribute float aK; uniform float uTime; varying vec2 vQ; varying float vA, vK; void main() { vQ = position.xy; vK = aK; vec3 p = aP.xyz; vec2 s;
        ${rise ? 'float t = fract(aK + uTime * 0.045); p += vec3(t * t * 3.4, t * 5.0, t * 1.2); s = vec2(aP.w * (0.35 + 1.5 * t)); vA = smoothstep(0.0, 0.12, t) * (1.0 - t);' : 'p.x += sin(uTime * 0.06 + aK * 30.0) * 1.6; s = vec2(aP.w, aP.w * 0.2); vA = 1.0;'}
        float d = distance(cameraPosition, p); vA *= ${rise ? '1.0' : 'smoothstep(5.0, 14.0, d) * smoothstep(70.0, 45.0, d)'}; vec3 see = normalize(cameraPosition - p), X = normalize(cross(vec3(0.0, 1.0, 0.0), see)), Y = ${rise ? 'cross(see, X)' : 'vec3(0.0, 1.0, 0.0)'}; gl_Position = projectionMatrix * viewMatrix * vec4(p + X * position.x * s.x + Y * (position.y${rise ? '' : ' + 0.75'}) * s.y, 1.0); }`,
      fragmentShader: `uniform sampler2D uPuff; uniform vec3 uC; uniform float uA, uTime; varying vec2 vQ; varying float vA, vK; void main() { float r = length(vQ), n = texture2D(uPuff, vQ * ${rise ? '0.16' : 'vec2(0.3, 0.09)'} + vec2(vK * 7.3 + uTime * 0.006, vK * 3.1)).r, a = smoothstep(1.0, 0.15, r) * smoothstep(0.25, 0.75, n) * vA * uA; if (a < 0.004) discard; gl_FragColor = vec4(uC, a);
        #include <colorspace_fragment>
        }` });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 3; scene.add(this.mesh);
  }
}

/** A few gulls going round and round over the water, with nowhere to be. */
export function gulls(scene: THREE.Scene, t: Terrain | null, z: number, x = 0) {
  const g = new THREE.InstancedBufferGeometry(), n = 9, a = new Float32Array(n * 4), rng = new Rng(9);
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.12, 0, 0, -0.14, 0.42, 0.1, 0, 0.42, 0.1, 0, 0, 0, -0.14, 1, 0, -0.16, 0, 0, 0.12, -0.42, 0.1, 0, 0, 0, -0.14, -0.42, 0.1, 0, -1, 0, -0.16, 0, 0, -0.14, 0.06, 0, 0.1, -0.06, 0, 0.1, 0, 0.02, 0.36, 0.05, 0, -0.1, 0, 0, -0.42, -0.05, 0, -0.1], 3));
  for (let i = 0; i < n; i++) a.set([x + rng.range(-34, 34), rng.range(9, 19), z + rng.range(-14, 20), rng.next()], i * 4); g.setAttribute('aP', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = n;
  const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uTime: shared.uTime, uY: { value: t ? Math.max(0, t.heightAt(0, z)) : 0 } },
    vertexShader: `attribute vec4 aP; uniform float uTime, uY; varying float vS; void main() { float w = (0.16 + 0.1 * aP.w) * (aP.w > 0.5 ? 1.0 : -1.0), a = uTime * w + aP.w * 40.0, R = 7.0 + 12.0 * aP.w; vec3 p = position * 0.72; float flap = sin(uTime * (5.0 + 3.0 * aP.w) + aP.w * 20.0) * smoothstep(-0.2, 0.7, sin(uTime * 0.5 + aP.w * 30.0)); p.y += abs(p.x) * (0.25 + 0.6 * flap); vS = 0.78 + 0.22 * step(0.0, p.y) - 0.5 * smoothstep(0.55, 0.72, abs(p.x));
      float f = a + (w > 0.0 ? 1.5708 : -1.5708), b = w > 0.0 ? 0.34 : -0.34; p.xy = vec2(p.x * cos(b) - p.y * sin(b), p.x * sin(b) + p.y * cos(b)); p = vec3(p.x * cos(f) + p.z * sin(f), p.y, p.z * cos(f) - p.x * sin(f)); gl_Position = projectionMatrix * viewMatrix * vec4(p + vec3(aP.x + sin(a) * R, uY + aP.y + sin(uTime * 0.3 + aP.w * 9.0), aP.z + cos(a) * R), 1.0); }`,
    fragmentShader: 'varying float vS; void main() { gl_FragColor = vec4(vec3(0.96, 0.97, 1.0) * vS, 1.0);\n#include <colorspace_fragment>\n}' });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; scene.add(mesh); return mesh;
}
