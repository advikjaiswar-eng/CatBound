import * as THREE from 'three';
import { clamp } from '../core/math';
import { air, AIR_GLSL } from './air';
import { candleAt, CANDLES } from './candles';

/** Each letter as strokes, on a grid 1 high. The width comes first. */
const LETTERS: Record<string, readonly [number, ...(readonly number[])[]]> = {
  T: [0.74, [0, 1, 0.74, 1], [0.37, 1, 0.37, 0]], H: [0.7, [0, 0, 0, 1], [0.7, 0, 0.7, 1], [0, 0.52, 0.7, 0.52]], E: [0.6, [0.6, 1, 0, 1, 0, 0, 0.6, 0], [0, 0.52, 0.48, 0.52]],
  S: [0.62, [0.6, 0.84, 0.46, 0.98, 0.2, 1, 0.03, 0.86, 0.03, 0.68, 0.18, 0.56, 0.44, 0.46, 0.6, 0.32, 0.6, 0.14, 0.44, 0, 0.18, 0, 0, 0.16]], N: [0.7, [0, 0, 0, 1, 0.7, 0, 0.7, 1]], U: [0.68, [0, 1, 0, 0.22, 0.14, 0.03, 0.34, 0, 0.54, 0.03, 0.68, 0.22, 0.68, 1]],
  F: [0.58, [0.58, 1, 0, 1, 0, 0], [0, 0.52, 0.46, 0.52]], R: [0.66, [0, 0, 0, 1, 0.42, 1, 0.62, 0.88, 0.62, 0.64, 0.42, 0.5, 0, 0.5], [0.34, 0.5, 0.66, 0]],
};
const GAP = 0.26, SMALL = 0.62;
/** Every flame's place in the two words: left to right 0 to 1 of the long one, up from its foot, and which letter it belongs to. */
export function spell(step = 0.054): { x: number; y: number; n: number }[] {
  const out: { x: number; y: number; n: number }[] = [], wide = (s: string) => [...s].reduce((a, c) => a + LETTERS[c]![0] + GAP, -GAP), W = wide('SNUFFER'); let n = 0;
  for (const [word, size, foot] of [['THE', SMALL, 1.36], ['SNUFFER', 1, 0]] as const) {
    let x = (W - wide(word) * size) / 2; for (const c of word) {
      const [w, ...lines] = LETTERS[c]!; for (const l of lines) for (let i = 0; i + 3 < l.length; i += 2) { const [ax, ay, bx, by] = [l[i]!, l[i + 1]!, l[i + 2]!, l[i + 3]!], k = Math.max(1, Math.round((Math.hypot(bx - ax, by - ay) * size) / step)); for (let j = 0; j < k; j++) out.push({ x: (x + (ax + ((bx - ax) * (j + 0.5)) / k) * size) / W, y: (foot + (ay + ((by - ay) * (j + 0.5)) / k) * size) / W, n }); }
      x += (w + GAP) * size; n++;
    }
  } return out;
}
/** Where the words hang: over the edge of the court, in front of the lantern. */
const FOOT = 4.7, FAR = 9, WIDE = 12.6;

/** The candles' own flames, up in the sky, spelling who he is. One draw, and nothing at all once they are out. */
export class Title {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; private readonly outs = new Array<number>(10).fill(-1); private t = -1; reduced = false;
  constructor(scene: THREE.Scene) {
    const pts = spell(), n = pts.length, g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = n;
    const a = new Float32Array(n * 4), b = new Float32Array(n * 4); pts.forEach((p, i) => {
      // Each comes from a candle on its own side, so the streams do not cross over his head.
      const s = (i * 0.61803) % 1, side = p.x < 0.5 ? 1 : -1, all = Array.from({ length: CANDLES }, (_, q) => candleAt(q)).filter((c) => c.x * side > 0), c = all[Math.floor(s * all.length)]!; a.set([c.x, c.y + 0.1, c.z, s], i * 4); b.set([p.x - 0.5, p.y, p.n, ((i * 0.7548) % 1) * 0.34], i * 4);
    }); g.setAttribute('a', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('b', new THREE.InstancedBufferAttribute(b, 4));
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...air, uT: { value: -1 }, uTime: { value: 0 }, uOut: { value: this.outs }, uSize: { value: WIDE }, uCalm: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `attribute vec4 a, b; uniform float uT, uTime, uSize, uCalm, uOut[10]; uniform vec4 uWind; varying vec2 vU; varying float vK, vS; varying vec3 vAir;
        void main() { float k = smoothstep(b.w, b.w + 0.66, uT), o = uOut[int(b.z + 0.5)]; vK = o; vS = a.w; vU = position.xy; vec3 to = vec3(-b.x * uSize, ${FOOT.toFixed(1)} + b.y * uSize, ${FAR.toFixed(1)}), up = vec3(a.x * 0.72, 5.5 + 3.0 * a.w, a.z * 0.6 + 2.0), p = mix(mix(a.xyz, up, k), mix(up, to, k), k);
          p += vec3(sin(uTime * 2.1 + a.w * 40.0), cos(uTime * 1.7 + a.w * 63.0), 0.0) * (0.05 + 0.5 * k * (1.0 - k)) * 0.35; float s = uSize * 0.0135 * (0.8 + 0.5 * a.w) * (1.0 + 0.22 * sin(uTime * 9.0 + a.w * 50.0) * (1.0 - uCalm)); bool gone = uT <= b.w * 0.4 || o > 1.1;
          float u = position.y * 0.5 + 0.5, away = max(o, 0.0); vec2 q = vec2(position.x * s, (u * 2.6 - 0.5) * s); if (o >= 0.0) { p.y += away * 0.7; p.x -= uWind.x * away * 0.6; q = vec2(position.x * (s * 0.8 + away * 0.16), (u - 0.3) * (s * 2.0 + away * 0.5)); }
          vec3 right = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0])); p += right * (q.x + uWind.x * u * u * s * 0.5) + vec3(0.0, q.y, 0.0); vec4 mv = viewMatrix * vec4(p, 1.0); vAir = (vec4(mv.xyz, 0.0) * viewMatrix).xyz; gl_Position = gone ? vec4(0.0, 0.0, 2.0, 0.0) : projectionMatrix * mv; }`,
      fragmentShader: `${AIR_GLSL} uniform float uTime; varying vec2 vU; varying float vK, vS;
        void main() { float u = vU.y * 0.5 + 0.5; if (vK >= 0.0) { float r = length(vU), sm = max(1.0 - r, 0.0) * 0.16 * (1.0 - vK / 1.1), hot = smoothstep(0.16, 0.0, vK) * max(1.0 - r, 0.0); gl_FragColor = vec4(mist(vAir) * 1.5 * sm + vec3(3.0, 1.0, 0.2) * hot, sm); return; }
          float w = 0.62 * pow(max(u, 0.0), 0.42) * pow(max(1.0 - u, 0.0), 0.72) * 1.75, x = abs(vU.x + sin(u * 7.0 - uTime * 11.0 + vS * 40.0) * 0.07 * u) / max(w, 0.001), body = 1.0 - smoothstep(0.72, 1.0, x); if (w < 0.02 || body < 0.01) discard; float core = 1.0 - smoothstep(0.0, 0.75, x + abs(u - 0.32) * 0.9);
          gl_FragColor = vec4(mix(vec3(2.6, 0.62, 0.09), vec3(6.4, 3.4, 1.05), core) * body, body * 0.85); }` })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; this.mesh.visible = false; this.mesh.name = 'title'; scene.add(this.mesh);
  }
  /** -1: they leave the candles. 0 to 9: that letter goes out. */ handle(n: number) { if (n < 0) { this.t = 0; this.outs.fill(-1); } else this.outs[n] = 0; }
  clear() { this.t = -1; this.mesh.visible = false; }
  update(dt: number, time: number, cam: THREE.PerspectiveCamera) {
    if ((this.mesh.visible = this.t >= 0 && this.outs[9]! < 1.1) === false) return; this.t += dt / 1.35; for (let i = 0; i < 10; i++) if (this.outs[i]! >= 0) this.outs[i]! += dt;
    // As wide as the screen has room for.
    const u = this.mesh.material.uniforms, room = 2 * 15.6 * Math.tan((cam.fov * Math.PI) / 360) * cam.aspect; u.uSize!.value = clamp(room * 0.77, 4, WIDE); u.uT!.value = this.t; u.uTime!.value = time; u.uCalm!.value = this.reduced ? 1 : 0;
  }
}
