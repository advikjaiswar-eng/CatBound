import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { craft, LAYER } from '../assets/craft';
import { Shape } from '../assets/shape';
import { clamp, damp, lerp, Rng, smooth, TAU } from '../core/math';
import { valueNoise } from '../world/terrain';
import { air, AIR_GLSL, dusk, RAY, SKY_GLSL, STIR_GLSL, wind } from './air';
import { CANDLES, candleAt, Candles, RING } from './candles';
import { floor, stillShade } from './ground';

type P3 = [number, number, number];
/** Where the dead lantern stands, and which way round the court that is. */
export const LANTERN = { x: 7.3, z: 17.8, turn: 0.32 }; const AZ = Math.atan2(LANTERN.x, LANTERN.z);
const SLATE = [0x59606e, 0x676672, 0x74706e, 0x535c6c, 0x6c6460], IRON = 0x4b4f59, RUST = 0x6d4a3a, IVORY = 0xa3988a, SOOT = 0x453d36;

/** A block with its corners knocked off, the way a chisel leaves them. */
function hewn(w: number, h: number, d: number, cut: number, rng: Rng): THREE.BufferGeometry {
  const pos: number[] = [], put = (...v: P3[]) => { const [a, b, c] = v as [P3, P3, P3], n = [(b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])], m = [0, 1, 2].map((k) => v.reduce((s, q) => s + q[k]!, 0)), out = n[0]! * m[0]! + n[1]! * m[1]! + n[2]! * m[2]! > 0; for (let i = 1; i < v.length - 1; i++) pos.push(...v[0]!, ...(out ? [...v[i]!, ...v[i + 1]!] : [...v[i + 1]!, ...v[i]!])); };
  const s = [-1, 1], C = new Map<string, P3[]>(); for (const x of s) for (const y of s) for (const z of s) { const c = cut * (0.5 + rng.next() * 1.3), j = () => (rng.next() - 0.5) * cut * 0.9, X = (x * w) / 2 + j(), Y = (y * h) / 2 + j() * 0.5, Z = (z * d) / 2 + j(); C.set(`${x}${y}${z}`, [[X, Y - y * c, Z - z * c], [X - x * c, Y, Z - z * c], [X - x * c, Y - y * c, Z]]); }
  const g = (x: number, y: number, z: number, k: number) => C.get(`${x}${y}${z}`)![k]!;
  for (const a of s) { put(g(a, -1, -1, 0), g(a, 1, -1, 0), g(a, 1, 1, 0), g(a, -1, 1, 0)); put(g(-1, a, -1, 1), g(1, a, -1, 1), g(1, a, 1, 1), g(-1, a, 1, 1)); put(g(-1, -1, a, 2), g(1, -1, a, 2), g(1, 1, a, 2), g(-1, 1, a, 2)); for (const b of s) { put(g(a, b, -1, 0), g(a, b, 1, 0), g(a, b, 1, 1), g(a, b, -1, 1)); put(g(-1, a, b, 1), g(1, a, b, 1), g(1, a, b, 2), g(-1, a, b, 2)); put(g(a, -1, b, 0), g(a, 1, b, 0), g(a, 1, b, 2), g(a, -1, b, 2)); for (const c of s) put(g(a, b, c, 0), g(a, b, c, 1), g(a, b, c, 2)); } }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); o.computeVertexNormals(); return o;
}
const facet = (g: THREE.BufferGeometry) => { const f = g.index ? g.toNonIndexed() : g; f.computeVertexNormals(); return f; };
const lathe = (pts: [number, number][], seg: number, turn = 0) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg, turn);
const place = (g: THREE.BufferGeometry, a: number, r: number, y = 0, twist = 0) => g.applyMatrix4(new THREE.Matrix4().makeRotationY(a + twist).setPosition(Math.sin(a) * r, y, Math.cos(a) * r));

/** A finger of wax that ran down from `top` and set. */
const run = (s: Shape, x: number, top: number, z: number, len: number, w: number, a: number) => { const X = x + Math.sin(a) * w * 0.3, Z = z + Math.cos(a) * w * 0.3; s.tube(IVORY, w, w * 0.62, len, { p: [X, top - len / 2, Z], r: [0, a, 0], s: [1, 1, 0.6] }, 7).ball(IVORY, w * 0.86, { p: [X, top - len, Z], r: [0, a, 0], s: [1, 1.25, 0.72] }, 7); };

/** One arch. `keep` says how much of the ring still stands from each side, 0 to 1; 1 on either side means whole. */
function arch(rng: Rng, o: { span: number; rise: number; left: number; right: number; thick?: number; stub?: number }) {
  const s = new Shape(), t = o.thick ?? 1.15, col = () => SLATE[Math.floor(rng.next() * SLATE.length)]!, r = o.span / 2;
  for (const [side, up] of [[-1, o.left], [1, o.right]] as const) {
    let y = -0.7; const top = up <= 0 ? (o.stub ?? 1.6) : o.rise; s.add(hewn(1.75, 0.55, t + 0.55, 0.07, rng), col(), { p: [side * (r + 0.55), -0.35, 0] });
    while (y < top) { const h = 0.52 + rng.next() * 0.3, broken = up <= 0 && y + h > top; s.add(hewn(1.12 + rng.next() * 0.12, h - 0.02, t + rng.next() * 0.1, broken ? 0.16 : 0.055, rng), col(), { p: [side * (r + 0.55) + (rng.next() - 0.5) * 0.06, y + h / 2, (rng.next() - 0.5) * 0.06], r: [0, (rng.next() - 0.5) * 0.05, broken ? 0.12 : 0] }); y += h; }
    if (up > 0) s.add(hewn(1.5, 0.26, t + 0.32, 0.06, rng), col(), { p: [side * (r + 0.55), top + 0.13, 0] });
  }
  const n = 13; for (let i = 0; i < n; i++) { const k = (i + 0.5) / n, stands = k <= o.left * 0.5 || 1 - k <= o.right * 0.5; if (!stands) continue; const a = Math.PI * (1 - k), R = r + 0.55, last = o.left + o.right < 2 && (Math.abs(k - o.left * 0.5) < 1 / n || Math.abs(1 - k - o.right * 0.5) < 1 / n); s.add(hewn(1.05, (Math.PI * R) / n + (last ? -0.12 : 0.03), t, last ? 0.17 : 0.06, rng), col(), { p: [Math.cos(a) * R, o.rise + 0.26 + Math.sin(a) * R, 0], r: [0, 0, a] }); }
  return s.geometry();
}

/** Chain links along a line of points. Each remembers how freely it may swing. */
function chain(points: THREE.Vector3[], size: number, free: (t: number) => number, phase: number) {
  const out: THREE.BufferGeometry[] = [], c = new THREE.CatmullRomCurve3(points), len = c.getLength(), n = Math.max(2, Math.round(len / (size * 2.05))), up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion(), t = new THREE.Vector3();
  for (let i = 0; i < n; i++) { const k = (i + 0.5) / n, g = new THREE.TorusGeometry(size * 0.72, size * 0.22, 5, 9); g.scale(0.82, 1.52, 1); g.rotateY(i % 2 ? Math.PI / 2 : 0.15); c.getTangentAt(k, t); q.setFromUnitVectors(up, t); g.applyQuaternion(q); const p = c.getPointAt(k); g.translate(p.x, p.y, p.z); const cnt = g.getAttribute('position').count, sw = new Float32Array(cnt * 2); for (let v = 0; v < cnt; v++) sw.set([free(k), phase], v * 2); g.setAttribute('sway', new THREE.BufferAttribute(sw, 2)); g.deleteAttribute('uv'); out.push(g); }
  return out;
}

/** The rock the court is built on, its broken outer step, the spur under the lantern and the drop beyond. */
function rock() {
  const A = 168, R = [10.3, 10.9, 11.8, 12.8, 13.8, 14.8, 15.9, 16.8, 17.4, 18.2, 19.6, 21.5, 24, 28], pos: number[] = [], idx: number[] = [], col: number[] = [], c = new THREE.Color(), dark = new THREE.Color(0x34383f), lightC = new THREE.Color(0x65666c);
  for (let j = 0; j < R.length; j++) for (let i = 0; i <= A; i++) {
    const a = (i / A) * TAU, n = valueNoise(i % A * 0.45, 3) - 0.5, n2 = valueNoise((i % A) * 1.7, j * 0.9 + 20) - 0.5; let r = R[j]!, x = Math.sin(a) * r, z = Math.cos(a) * r;
    // How far out the ground still carries: the ledge, the lantern's spur, and the road in.
    const spur = 1 - smooth(5.2, 7.6, Math.hypot(x - LANTERN.x, z - LANTERN.z) + n2 * 1.4), road = (z < 0 ? 1 : 0) * (1 - smooth(2.0, 3.2, Math.abs(x) + n2 * 0.6)) * (1 - smooth(22, 24, r)), edge = 15.6 + n * 3.4 + n2 * 1.0, hold = Math.max(1 - smooth(edge - 0.7, edge + 1.1, r), spur, road);
    let y = -0.1 - 0.32 * smooth(11.2, 12.4, r + n2) * (1 - spur * 0.6) + n2 * 0.18 * smooth(10.6, 12, r); y = lerp(-6 - (r - 12) * 2.4 + n * 5 + n2 * 2, y, hold); if (j === 0) y = -0.06; if (r > 17) { r += n2 * 1.3; x = Math.sin(a) * r; z = Math.cos(a) * r; }
    pos.push(x, y, z); c.copy(dark).lerp(lightC, clamp(0.55 + n2 * 0.9, 0, 1) * hold); c.toArray(col, col.length);
  }
  for (let j = 0; j < R.length - 1; j++) for (let i = 0; i < A; i++) { const a = j * (A + 1) + i, b = a + A + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); const f = facet(g); return f;
}

/** Cliffs standing in the mist, brushed downwards. Lit by a few lines of paint, not by lights. */
function cliffs(uP: { value: THREE.Texture }) {
  const all: THREE.BufferGeometry[] = [];
  const wall = (r0: number, a0: number, a1: number, seed: number, high: (t: number) => number) => {
    const step = r0 / 34, n = Math.max(8, Math.round(((a1 - a0) / 57.3) * r0 / step)), rows = [0, 0.18, 0.36, 0.52, 0.66, 0.78, 0.88, 0.95, 1, 1], pos: number[] = [], idx: number[] = [], run: number[] = [];
    // Broad buttresses with flat, stepped tops and slanting ledges. Nothing narrower than a house.
    for (let i = 0; i <= n; i++) { const t = i / n, a = lerp(a0, a1, t) / 57.29578, s = i / 34, q = valueNoise(s * 5.2, seed + 7) * 5, fl = Math.floor(q), big = valueNoise(s * 4.1, seed), mid = valueNoise(s * 9.5, seed + 9), end = smooth(0, 0.08, t) * smooth(1, 0.92, t), h = lerp(-14, high(t) + ((fl + smooth(0.62, 0.95, q - fl)) / 5 - 0.5) * 0.105 * r0 + (mid - 0.5) * 0.02 * r0, end); rows.forEach((k, j) => { const lip = j === 9, y = lerp(-26, h, k), ledge = smooth(0.35, 0.65, valueNoise(y / (0.1 * r0) + s * 3, seed + 31)) * 0.05 * r0, r = r0 + Math.abs(big - 0.5) * 0.34 * r0 + mid * 0.07 * r0 + k * 0.06 * r0 + ledge + (lip ? 0.3 * r0 : 0); pos.push(Math.sin(a) * r, lip ? y - 0.4 : y, Math.cos(a) * r); run.push(s * 34 * step); }); }
    const w = rows.length; for (let i = 0; i < n; i++) for (let j = 0; j < w - 1; j++) { const a = i * w + j, b = a + w; idx.push(a, a + 1, b, a + 1, b + 1, b); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('run', new THREE.Float32BufferAttribute(run, 1)); g.setIndex(idx); g.computeVertexNormals(); all.push(g);
  };
  // Masses either side of one gap, with the sun and the lantern in it.
  wall(50, -86, -22, 11, (t) => lerp(10, 2, smooth(0.3, 1, t))); wall(56, 60, 124, 23, (t) => 1 + 8 * Math.sin(t * 3.1));
  wall(88, -40, -2, 37, (t) => lerp(9, -1, smooth(0.2, 1, t))); wall(96, 42, 92, 41, (t) => 1 + 9 * Math.sin(t * 3.1)); wall(160, -60, 130, 53, (t) => 3 + 4 * Math.sin(t * 9 + 0.6) - 5 * Math.exp(-((t - 0.42) ** 2) / 0.006));
  // Sea stacks in the gap.
  wall(78, 32, 37, 61, () => 6); wall(70, 5, 9, 67, () => 4.4); wall(74, 10.5, 12.5, 68, () => 0.6);
  // Behind the player, the mainland, with a notch in it for the moon.
  wall(48, 138, 190, 71, (t) => 1 + 7.5 * Math.sin(t * 3.14)); wall(54, 214, 268, 77, (t) => 1.5 + 9 * Math.sin(t * 3.14)); wall(104, 118, 272, 79, (t) => 5 + 3.5 * Math.sin(t * 11) - 6 * Math.exp(-((t - 0.55) ** 2) / 0.006));
  const m = new THREE.Mesh(mergeGeometries(all)!, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...air, uP },
    vertexShader: 'attribute float run; varying float vR; varying vec3 vN, vP, vAir; void main() { vR = run; vN = normal; vP = position; vAir = position - cameraPosition; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
    fragmentShader: `${AIR_GLSL} uniform sampler2D uP; varying float vR; varying vec3 vN, vP;
      void main() { vec3 n = normalize(vN); if (n.y < 0.75 && dot(n.xz, vP.xz) > 0.0) n = -n; float s = texture2D(uP, vec2(vR * 0.030, vP.y * 0.0075 + 0.3)).r * 0.58 + texture2D(uP, vec2(vR * 0.085 + vP.y * 0.006, vP.y * 0.017)).g * 0.42, up = smoothstep(0.35, 0.9, n.y);
        float a = smoothstep(0.10, 0.62, dot(n, normalize(vec3(uRay.x, 0.25, uRay.z))) + (s - 0.5) * 1.1), b = smoothstep(0.05, 0.8, dot(n, uMoon) + (s - 0.5) * 1.0), bed = smoothstep(0.52, 0.60, texture2D(uP, vec2(vR * 0.004, vP.y * 0.034)).b);
        vec3 c = vec3(0.017, 0.025, 0.043) * (0.55 + 0.9 * s) * (0.82 + 0.3 * bed); c += vec3(0.125, 0.046, 0.026) * a + vec3(0.026, 0.040, 0.057) * b + vec3(0.030, 0.038, 0.052) * up; gl_FragColor = vec4(airy(c), 1.0); }` })); m.name = 'cliffs'; return m;
}

/** A small tiling cloud of noise, for everything soft. */
function puffs() {
  const S = 128, d = new Uint8Array(S * S * 4), w = (x: number, y: number, f: number, o: number) => { let a = 0, k = 0.5, q = f; for (let i = 0; i < 4; i++) { const X = (x / S) * q, Y = (y / S) * q, xi = Math.floor(X), yi = Math.floor(Y), fx = X - xi, fy = Y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), h = (i2: number, j2: number) => valueNoise(((i2 % q) + q) % q + o, ((j2 % q) + q) % q + o * 3 + i * 37); a += k * lerp(lerp(h(xi, yi), h(xi + 1, yi), u), lerp(h(xi, yi + 1), h(xi + 1, yi + 1), u), v); k *= 0.5; q *= 2; } return clamp((a - 0.12) * 1.32, 0, 1); };
  for (let i = 0; i < S * S; i++) { const x = i % S, y = Math.floor(i / S); d.set([w(x, y, 4, 11) * 255, w(x, y, 8, 53) * 255, w(x, y, 3, 97) * 255, 255], i * 4); }
  const t = new THREE.DataTexture(d, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}

/** What can be seen of the world from up there: a few low islands, and on the nearest of them the lamps of the harbour. */
function isles(uP: { value: THREE.Texture }) {
  const all: THREE.BufferGeometry[] = [], R = 205, FOOT = -13.4, D = Math.PI / 180, lamps: number[] = [], rng = new Rng(8);
  for (const [at, wide, high, seed] of [[176, 30, 9.5, 11], [222, 13, 5, 23], [262, 17, 8.5, 37], [306, 9, 3.6, 41], [118, 15, 7, 53], [82, 8, 3.2, 61], [338, 5, 2.2, 67]] as const) {
    const n = 48, pos: number[] = [], idx: number[] = [], run: number[] = [], rows = 6; for (let i = 0; i <= n; i++) { const t = i / n, a = (at + (t - 0.5) * wide) * D, top = high * Math.sin(Math.PI * t) ** 0.75 * (0.5 + 0.75 * valueNoise(t * wide * 0.32, seed)) + (valueNoise(t * wide * 1.4, seed + 5) - 0.5) * 0.7 * Math.sin(Math.PI * t); for (let j = 0; j < rows; j++) { const k = j / (rows - 1), r = R + k * 16 + (valueNoise(t * wide * 0.9 + j * 3, seed + 9) - 0.5) * 7 * k; pos.push(Math.sin(a) * r, FOOT + Math.max(0, top) * k ** 0.8, Math.cos(a) * r); run.push(t * wide * 3.4); } }
    for (let i = 0; i < n; i++) for (let j = 0; j < rows - 1; j++) { const a = i * rows + j, b = a + rows; idx.push(a, a + 1, b, a + 1, b + 1, b); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('run', new THREE.Float32BufferAttribute(run, 1)); g.setIndex(idx); g.computeVertexNormals(); all.push(g);
  }
  for (let i = 0; i < 26; i++) { const a = (176 + (rng.next() - 0.5) * 9) * D, r = R - 3; lamps.push(Math.sin(a) * r, FOOT + 0.35 + rng.next() ** 2 * 2.4, Math.cos(a) * r); }
  const m = new THREE.Mesh(mergeGeometries(all)!, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...air, uP },
    vertexShader: 'attribute float run; varying float vR; varying vec3 vN, vP, vAir; void main() { vR = run; vN = normal; vP = position; vAir = position - cameraPosition; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
    fragmentShader: `${AIR_GLSL} uniform sampler2D uP; uniform vec3 uPour; varying float vR; varying vec3 vN, vP;
      void main() { vec3 n = normalize(vN); if (dot(n.xz, vP.xz) > 0.0) n = -n; float s = texture2D(uP, vec2(vR * 0.021, vP.y * 0.05)).r; vec3 c = vec3(0.016, 0.024, 0.040) * (0.6 + 0.8 * s) + vec3(0.075, 0.030, 0.020) * smoothstep(0.1, 0.7, dot(n, normalize(vec3(uRay.x, 0.25, uRay.z))) + (s - 0.5)) + vec3(0.020, 0.032, 0.046) * smoothstep(0.0, 0.8, dot(n, uMoon) + (s - 0.5)); c += uGold * uPour.y * (1.0 - 0.7 * uPour.z) * smoothstep(620.0, 900.0, uPour.x) * (0.10 + 0.34 * smoothstep(0.1, 0.9, dot(n, normalize(-vP)) + (s - 0.5) * 0.8));
        gl_FragColor = vec4(mix(c, mist(vAir), 0.50 + 0.38 * smoothstep(3.0, 0.0, vP.y + 13.4)), 1.0); }` })); m.name = 'cliffs';
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(lamps, 3)); const p = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...air }, vertexShader: 'void main() { gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); gl_PointSize = 3.5; }', fragmentShader: 'uniform vec3 uGold; void main() { float r = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(uGold * 2.2, smoothstep(1.0, 0.2, r)); }' })); p.renderOrder = 4; m.add(p); return m;
}

/** The sea from a mountain top, worked out for each ray that goes down: no waves to draw, only their light. */
const SEA = `{ vec3 hz = skyAt(normalize(vec3(d.x, 0.02, d.z)), 0.5) * 0.92; float t = min((cameraPosition.y + 62.0) / max(-d.y, 0.002), 9000.0); vec2 q = cameraPosition.xz + d.xz * t; float w = uWind.z;
          vec2 n1 = texture2D(uP, q * 0.0052 + w * 0.0011).rg - 0.5, n2 = texture2D(uP, q.yx * 0.017 - w * 0.0029).gr - 0.5, n3 = texture2D(uP, q * 0.049 + w * 0.0053).rg - 0.5; float near = exp(-t / 1500.0);
          vec3 n = normalize(vec3((n1 * 0.30 + n2 * 0.34 + n3 * 0.30 * near) * 0.8, 1.0).xzy), r = reflect(d, n); r.y = abs(r.y) + 0.015; float fr = 0.05 + 0.80 * pow(1.0 - clamp(dot(-d, n), 0.0, 1.0), 4.0);
          vec3 c1 = mix(vec3(0.008, 0.024, 0.040), skyAt(normalize(r), 0.22) * 0.95, fr); float swell = texture2D(uP, q * vec2(0.0016, 0.0031) + 0.2).b; c1 *= 0.72 + 0.56 * swell;
          float path = pow(max(dot(normalize(d.xz), normalize(uSun.xz)), 0.0), 260.0), spark = smoothstep(0.56, 0.74, texture2D(uP, vec2(az * 46.0, d.y * 70.0 + w * 0.02)).g * 0.6 + texture2D(uP, q * 0.021 + w * 0.004).r * 0.45); c1 += vec3(1.5, 0.52, 0.125) * path * (0.10 + 1.15 * spark);
          if (uPour.y > 0.0) { float far = length(q), g = (1.0 - smoothstep(uPour.x * 0.62, uPour.x + 1.0, far)) * exp(-far / 1500.0) * uPour.y, gl = smoothstep(0.38, 0.80, texture2D(uP, q * vec2(0.0083, 0.0197) + n1 * 0.35 + w * 0.003).r * 0.52 + texture2D(uP, mat2(0.829, 0.559, -0.559, 0.829) * q * 0.047 + n1 * 0.9 - w * 0.006).g * 0.30 + texture2D(uP, mat2(0.454, -0.891, 0.891, 0.454) * q * 0.113 + n2 * 0.7 + w * 0.009).r * 0.24); c1 += uGold * g * (0.20 + 0.85 * gl) * (1.0 - 0.72 * uPour.z); c1 = mix(c1, vec3(0.085, 0.080, 0.082), 0.42 * uPour.z); } c1 += vec3(0.045, 0.060, 0.072) * smoothstep(0.66, 0.80, texture2D(uP, q * 0.0105 + n2 * 0.05).b) * near; vec3 sea = mix(c1, hz, 1.0 - exp(-t * t / 9.0e6)); c = mix(sea, c, smoothstep(-0.003, 0.004, d.y)); }`;

function sky(uP: { value: THREE.Texture }, high = false) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(100, 40, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { ...air, uP },
    vertexShader: 'varying vec3 vD; void main() { vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: `${SKY_GLSL} uniform sampler2D uP; uniform vec3 uPour; varying vec3 vD;
      void main() { vec3 d = normalize(vD), c = skyAt(d, 0.0); float h = max(d.y, 0.0), az = atan(d.x, d.z) / 6.2831853, s = max(dot(d, uSun), 0.0);
        // Long torn banks of cloud, lit from underneath by a sun lower than they are.
        vec2 u = vec2(az * 3.0, h * 2.1 + 0.04 * sin(az * 19.0)); vec2 wob = texture2D(uP, u * vec2(1.0, 2.0) + 0.31).gb - 0.5; float a = texture2D(uP, u * vec2(1.0, 1.9) + wob * 0.11 + vec2(uWind.z * 0.0016 + 0.12, 0.0)).r, b = texture2D(uP, u * vec2(2.0, 5.2) + wob * 0.18 + vec2(uWind.z * 0.0026, 0.4)).g;
        float dens = smoothstep(0.55, 0.70, a * 0.80 + b * 0.30 + 0.07 * smoothstep(0.02, 0.12, h) - 0.08 * smoothstep(0.22, 0.6, h)) * smoothstep(0.012, 0.06, h), rimC = dens * (1.0 - smoothstep(0.50, 0.95, a * 0.72 + b * 0.38 + 0.04)), az3 = 0.5 + 0.5 * dot(normalize(d.xz + 1e-4), normalize(uSun.xz)); az3 *= az3 * az3;
        vec3 body = mix(vec3(0.030, 0.042, 0.078), vec3(0.092, 0.044, 0.066), az3), under = mix(vec3(0.060, 0.082, 0.120), vec3(0.80, 0.215, 0.066), az3 * az3); c = mix(c, mix(body, under, clamp(rimC * 1.5, 0.0, 1.0) * smoothstep(0.55, 0.05, h) * 0.85), dens * 0.86);
        // The sun: big, soft at the edge, and nearly gone. A thin old moon on the other side.
        float r = acos(clamp(dot(d, uSun), -1.0, 1.0)), disc = smoothstep(0.0275, 0.0235, r); c = mix(c, mix(vec3(10.0, 3.1, 0.62), vec3(13.0, 5.6, 1.5), smoothstep(0.024, 0.0, r)), disc * (1.0 - dens * 0.45)); c += vec3(2.2, 0.66, 0.14) * exp(-r * 30.0) * 0.7;
        vec3 e = normalize(uMoon + vec3(0.011, 0.006, 0.0)); float mo = smoothstep(0.0225, 0.0205, acos(clamp(dot(d, uMoon), -1.0, 1.0))) * smoothstep(0.0195, 0.0225, acos(clamp(dot(d, e), -1.0, 1.0))); c = mix(c, vec3(1.3, 1.5, 1.6), mo * (1.0 - dens));
        // Under the horizon there is only mist and a line of light on the sea.
        if (d.y < 0.012) ${high ? SEA : `{ vec3 g = normalize(vec3(d.x, 0.03, d.z)); vec3 sea = skyAt(g, 0.5) * 0.92; float gl = pow(max(dot(normalize(d.xz), normalize(uSun.xz)), 0.0), 900.0) * smoothstep(-0.07, 0.0, d.y); sea += vec3(1.6, 0.58, 0.14) * gl * (0.45 + 0.9 * step(0.5, texture2D(uP, vec2(az * 30.0, d.y * 90.0 + uWind.z * 0.02)).g)); c = mix(sea, c, smoothstep(-0.006, 0.012, d.y)); }`}
        c = mix(c, vec3(0.105, 0.100, 0.108), 0.42 * uPour.z);
        gl_FragColor = vec4(c, 1.0); }` })); m.frustumCulled = false; m.renderOrder = 3; m.name = 'sky'; return m;
}

/** Sheets of mist drifting between the court and the cliffs. */
function drift(uP: { value: THREE.Texture }, high = false) {
  const one = (r: number, lo: number, hi: number, dens: number, seed: number) => { const g = new THREE.CylinderGeometry(r, r, hi - lo, 40, 1, true).translate(0, (hi + lo) / 2, 0), n = g.getAttribute('position').count, k = new Float32Array(n * 2); for (let i = 0; i < n; i++) k.set([dens, seed], i * 2); g.setAttribute('k', new THREE.BufferAttribute(k, 2)); return g; };
  const m = new THREE.Mesh(mergeGeometries(high ? [one(118, -20, -1.5, 0.34, 0.61), one(33, -14, -0.6, 0.4, 0.1)] : [one(112, -26, 9, 0.5, 0.61), one(60, -20, 5.5, 0.62, 0.37), one(31, -12, 2.4, 0.5, 0.1)])!, new THREE.ShaderMaterial({ side: THREE.BackSide, transparent: true, depthWrite: false, uniforms: { ...air, uP },
    vertexShader: 'attribute vec2 k; varying vec2 vK, vUv; varying vec3 vAir; void main() { vK = k; vUv = uv; vAir = position - cameraPosition; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
    fragmentShader: `${AIR_GLSL} uniform sampler2D uP; varying vec2 vK, vUv; void main() { float s = uWind.z * 0.004 + vK.y; float a = texture2D(uP, vec2(vUv.x * 5.0 - s, vUv.y * 0.8 + vK.y)).r * 0.6 + texture2D(uP, vec2(vUv.x * 11.0 - s * 1.8, vUv.y * 1.7)).g * 0.4; a = smoothstep(0.30, 0.78, a + 0.22 - vUv.y * 0.34) * smoothstep(1.0, 0.55, vUv.y) * smoothstep(0.0, 0.2, vUv.y) * vK.x; gl_FragColor = vec4(mist(vAir) * 1.05, a); }` })); m.frustumCulled = false; m.renderOrder = 5; m.name = 'mist'; return m;
}

/** Grey ash and scraps of moth wing, always the same few, wrapped round wherever the view is. */
function ash(n: number) {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -0.5, 0, 0.1, -0.9, 0, 1, 0.1, 0, 0.25, 0.95, 0, -0.7, 0.55, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3, 0, 3, 4]); g.instanceCount = n;
  const rng = new Rng(77), a = new Float32Array(n * 4), b = new Float32Array(n * 4); for (let i = 0; i < n; i++) { a.set([rng.next() * 15, rng.next() * 5.4, rng.next() * 15, rng.next() * 6.28], i * 4); b.set([0.0055 + rng.next() ** 4 * 0.014, 0.5 + rng.next(), rng.next(), rng.next()], i * 4); } g.setAttribute('a', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('b', new THREE.InstancedBufferAttribute(b, 4));
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, uniforms: { ...air, uTime: { value: 0 }, uEye: { value: new THREE.Vector3() } },
    vertexShader: `attribute vec4 a, b; uniform vec4 uWind; uniform float uTime; uniform vec3 uEye; varying vec3 vAir, vN; varying float vA; ${STIR_GLSL}
      void main() { float t = uTime * b.y; vec3 box = vec3(15.0, 5.4, 15.0), p = a.xyz + vec3(uWind.z * (0.42 + b.z * 0.3), -uTime * (0.055 + 0.07 * b.w), uWind.w * (0.42 + b.z * 0.3)) + vec3(sin(t * 0.9 + a.w), sin(t * 0.7 + a.w * 2.0) * 0.6, cos(t * 0.8 + a.w)) * 0.24; vec3 o = uEye - box * vec3(0.5, 0.0, 0.5); o.y = 0.0; p = o + mod(p - o, box);
        // Drawn in and wound round the weapon before a blow, then thrown out by it. It always drifts back.
        vec3 c = uPull.xyz - p; float near = exp(-dot(c, c) * 0.16) * uPull.w; p += c * near * 0.55 + vec3(-c.z, 0.0, c.x) * near * 0.35; vec3 away = p - vec3(uBlast.x, 0.9, uBlast.y); float ad = max(length(away), 0.05), ag = uBlast.z - ad * 1.6; if (ag > 0.0) p += away / ad * uBlast.w * 1.1 * (1.0 - exp(-ag / 4.0)) * exp(-ag / 46.0) / (1.0 + ad * 0.55);
        float c1 = cos(t * 1.7 + a.w), s1 = sin(t * 1.7 + a.w), c2 = cos(t * 1.1), s2 = sin(t * 1.1); vec3 q = position * vec3(b.x * 1.15, b.x * 0.5, 0.0); q = vec3(q.x * c1, q.y, q.x * s1); q = vec3(q.x, q.y * c2 - q.z * s2, q.y * s2 + q.z * c2); vN = vec3(-s1, 0.0, c1); vec3 w = p + q; vAir = w - cameraPosition; vec3 e = abs(p - uEye) / (box * 0.5); vA = smoothstep(1.0, 0.7, max(e.x, e.z)) * smoothstep(0.5, 1.4, length(vAir)) * smoothstep(5.4, 4.0, p.y) * smoothstep(0.0, 0.3, p.y); gl_Position = vA > 0.01 ? projectionMatrix * viewMatrix * vec4(w, 1.0) : vec4(0.0, 0.0, 2.0, 0.0); }`,
    fragmentShader: `${AIR_GLSL} varying vec3 vN; varying float vA; void main() { vec3 d = normalize(vAir); float th = pow(max(dot(d, uSun), 0.0), 5.0), f = 0.5 + 0.5 * abs(dot(vN, normalize(uRay))); vec3 c = vec3(0.085, 0.100, 0.108) * (0.5 + 0.6 * f) + vec3(0.42, 0.19, 0.08) * th * f + uGold * uWarm * 0.16 * f; gl_FragColor = vec4(airy(c), vA * 0.75); }` })); m.frustumCulled = false; m.renderOrder = 6; m.name = 'ash'; return m;
}

/** The lantern the whole place was built for. It went out a long time ago. */
function lantern() {
  const iron = new Shape(), wax = new Shape(), stone = new Shape(), rng = new Rng(5), hexTurn = Math.PI / 6;
  for (const [r, h, y] of [[4.5, 0.9, -0.15], [3.95, 0.62, 0.58], [3.45, 0.5, 1.12]] as const) for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU, w = r * 1.02; for (let k = -1; k <= 1; k++) stone.add(hewn(w / 3 - 0.02, h, 1.5, 0.07, rng), SLATE[(i + k + 6) % 5]!, { p: [Math.sin(a) * (r * 0.866 - 0.75) + Math.cos(a) * k * (w / 3), y, Math.cos(a) * (r * 0.866 - 0.75) - Math.sin(a) * k * (w / 3)], r: [0, a, (rng.next() - 0.5) * 0.03] }); }
  // Wider at the shoulder than the foot, under a steep hood with a vent and a carrying ring: a hand lantern, for no hand.
  const hex = (r: number, y: number, h: number, d: number, c: number, tilt = 0) => { for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; iron.box(c, r + d * 0.55, h, d, { p: [Math.sin(a) * r * 0.866, y, Math.cos(a) * r * 0.866], r: [tilt, a, 0] }); } }, wide = (y: number) => lerp(2.05, 3.0, (y - 1.6) / 4.9);
  iron.add(facet(lathe([[2.5, 1.3], [2.62, 1.42], [2.62, 1.62], [2.2, 1.78], [1.0, 1.8]], 6, hexTurn)), IRON); hex(2.14, 1.86, 0.3, 0.3, 0x555660); hex(wide(3.0), 3.0, 0.16, 0.17, RUST); hex(wide(5.55), 5.55, 0.16, 0.17, IRON); hex(3.1, 6.55, 0.52, 0.42, IRON);
  const bar = (a: number, r0: number, y0: number, r1: number, y1: number, w: number, c: number) => iron.box(c, w, Math.hypot(r1 - r0, y1 - y0) + w * 0.5, w, { p: [(Math.sin(a) * (r0 + r1)) / 2, (y0 + y1) / 2, (Math.cos(a) * (r0 + r1)) / 2], r: [Math.atan2(r1 - r0, y1 - y0), a, 0] });
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + hexTurn, b = (i / 6) * TAU; bar(a, 2.12, 1.7, 3.04, 6.5, 0.36, i % 2 ? IRON : 0x545560); if (i !== 2) bar(b, 2.12 * 0.866, 1.8, 3.0 * 0.866, 6.5, 0.12, IRON); }
  iron.add(facet(lathe([[3.1, 6.7], [3.42, 6.78], [3.36, 7.04], [2.72, 7.5], [2.0, 8.4], [1.5, 9.1], [1.42, 9.2]], 6, hexTurn)), IRON).tube(0x3b3e47, 0.98, 1.05, 0.7, { p: [0, 9.5, 0] }, 12);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + hexTurn; bar(a, 3.38, 7.04, 2.72, 7.52, 0.16, RUST); bar(a, 2.72, 7.52, 1.5, 9.14, 0.16, RUST); bar(a, 1.2, 9.1, 1.2, 9.85, 0.14, IRON); }
  iron.add(lathe([[1.62, 9.78], [1.66, 9.92], [1.3, 10.3], [0.7, 10.58], [0.24, 10.68], [0, 10.7]], 14), IRON).tube(IRON, 0.17, 0.2, 0.5, { p: [0, 10.8, 0] }, 8).ring(0x555660, 1.15, 0.17, { p: [0, 12.05, 0], r: [0, 0.7, 0] }, TAU, 28);
  // Inside: a candle as wide as a cart, burnt down on one side, its wax set where it ran.
  wax.add(lathe([[1.7, 1.78], [1.45, 1.98], [1.16, 2.3], [1.08, 2.9], [1.1, 3.4], [1.0, 3.6], [0.78, 3.57], [0.5, 3.4], [0, 3.36]], 18), IVORY).tube(0x15120f, 0.05, 0.085, 0.62, { p: [0.03, 3.68, 0], r: [0.1, 0, -0.16] }, 7);
  for (const [a, r, h, w] of [[0.3, 1.14, 1.3, 0.18], [1.1, 1.18, 0.8, 0.15], [2.2, 1.12, 1.5, 0.2], [3.3, 1.16, 1.0, 0.17], [4.1, 1.14, 1.4, 0.18], [5.2, 1.18, 0.9, 0.16], [5.8, 1.13, 1.2, 0.18]] as const) wax.ball(IVORY, 1, { p: [Math.sin(a) * r, 3.3 - h / 2, Math.cos(a) * r], s: [w, h / 2, w] }, 8);
  // It ran out through the broken side and down the steps: a sheet, then fingers, then a pool on each step.
  for (const [a, w, l] of [[3.35, 0.62, 1.0], [3.62, 0.34, 0.62], [3.05, 0.3, 0.74], [3.95, 0.42, 0.8], [2.72, 0.36, 0.58], [4.35, 0.3, 0.7], [2.3, 0.32, 0.66], [4.8, 0.24, 0.5], [1.7, 0.26, 0.6], [0.4, 0.3, 0.6], [5.7, 0.28, 0.7]] as const) { const put = (o: number, y: number, sx: number, sy: number, sz: number) => wax.ball(IVORY, 1, { p: [Math.sin(a) * o, y, Math.cos(a) * o], s: [sx, sy, sz], r: [0, a, 0] }, 9); put(1.75, 1.84, w * 0.9, 0.1, 0.95); for (const [d, k] of [[-0.8, 0.45], [-0.42, 0.85], [-0.1, 0.6], [0.2, 1], [0.6, 0.5]] as const) { const q = a + (d * w) / 2.4; for (const [o, top, h] of [[2.62, 1.76, l * k * 0.78], [3.02, 1.38, l * k * 0.7], [3.44, 0.9, l * k * 0.85]] as const) run(wax, Math.sin(q) * o, top, Math.cos(q) * o, h, 0.05 + 0.035 * k, q); } put(2.82, 1.38, w * 0.85, 0.05, 0.3); put(3.24, 0.9, w * 0.8, 0.05, 0.3); }
  const glass: number[] = []; for (const [i, tri] of [[0, [-1, 0, 1, 0, -1, 0.55]], [0, [1, 1, 0.1, 1, 1, 0.42]], [1, [-1, 0, 0.4, 0, -1, 1]], [1, [-1, 1, 0.4, 0, -0.1, 1]], [2, [-1, 1, 1, 1, 1, 0.62]], [3, [-1, 0, 1, 0, 1, 0.3]], [4, [-1, 0, 1, 0, -1, 1]], [4, [1, 0, 1, 1, -1, 1]], [5, [-1, 0, 0.1, 0, -1, 0.7]], [5, [1, 1, -0.4, 1, 1, 0.2]]] as [number, number[]][]) { const a = (i / 6) * TAU; for (let k = 0; k < 3; k++) { const v = 1.95 + tri[k * 2 + 1]! * 4.4, r = wide(v) * 0.866 - 0.05, u = tri[k * 2]! * (wide(v) * 0.5 - 0.14); glass.push(Math.sin(a) * r + Math.cos(a) * u, v, Math.cos(a) * r - Math.sin(a) * u); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(glass, 3)); g.computeVertexNormals();
  const o = new THREE.Group(); o.position.set(LANTERN.x, -0.1, LANTERN.z); o.rotation.set(0.018, AZ + LANTERN.turn, -0.05, 'YXZ');
  const add = (s: Shape, m: THREE.Material, n: string) => { const q = new THREE.Mesh(s.geometry(), m); q.name = n; o.add(q); return q; };
  add(stone, dusk(craft({ surf: [LAYER.rock, 0.86, 0, 1], world: true })), 'plinth'); add(iron, dusk(craft({ surf: [LAYER.metal, 0.66, 0.55, 1.2], doubleSide: true })), 'cage'); add(wax, dusk(craft({ surf: [LAYER.linen, 0.42, 0, 0.12], dissolve: true })), 'wax');
  // What glass is left shows the sky through it, dirty and a little gold.
  const pane = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, uniforms: { ...air }, vertexShader: 'varying vec3 vAir, vL; void main() { vL = position; vec4 w = modelMatrix * vec4(position, 1.0); vAir = w.xyz - cameraPosition; gl_Position = projectionMatrix * viewMatrix * w; }', fragmentShader: `${AIR_GLSL} varying vec3 vL; void main() { vec3 d = normalize(vAir); float s = 0.75 + 0.25 * sin(vL.y * 9.0 + sin(vL.x * 6.0) * 2.0); vec3 c = skyAt(d, 0.12) * vec3(1.05, 0.86, 0.60) * s + vec3(0.03, 0.035, 0.04); gl_FragColor = vec4(airy(c), 0.62); }` })); pane.renderOrder = 4; pane.name = 'glass'; o.add(pane); o.updateMatrixWorld(true); return o;
}

export type Court = ReturnType<typeof court>;
/** THE COURT OF THE FIRST LANTERN, in the last minute of the day. */
export function court(scene: THREE.Scene, r: THREE.WebGLRenderer, o: { floor: number; aniso: number; quick: boolean; /** On top of the mountain: no cliffs round it, only the sea a long way down. */ high?: boolean }) {
  scene.background = null; scene.fog = null; const uP = { value: puffs() }, rng = new Rng(19), candles = new Candles(scene), stones: THREE.BufferGeometry[] = [];
  const sun = new THREE.DirectionalLight(0xff9a5c, 3.7), hemi = new THREE.HemisphereLight(0x6f8fc4, 0x2a2733, 1.0); sun.castShadow = true; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.018; scene.add(sun, sun.target, hemi);

  // The kerb. Forty-eight stones, a candle on every other one.
  const kerb = new Shape(); for (let i = 0; i < 48; i++) { const a = ((i + 1) / 48) * TAU, has = i % 2 === 0, low = !has && [5, 11, 17, 23, 31, 41].includes(i), h = low ? 0.16 : 0.34 + 0.08 * Math.sin(i * 2.6), gap = !has && (i === 25 || i === 21); if (gap) continue; kerb.add(hewn(1.2, h, 0.78, low ? 0.09 : 0.05, rng), SLATE[(i * 7) % 5]!, { p: [Math.sin(a) * 9.82, h / 2 - 0.03, Math.cos(a) * 9.82], r: [(rng.next() - 0.5) * 0.04, a + (rng.next() - 0.5) * 0.06, (rng.next() - 0.5) * (low ? 0.2 : 0.04)] }); }
  const kerbM = new THREE.Mesh(kerb.geometry(), dusk(craft({ surf: [LAYER.rock, 0.8, 0, 1], world: true, dissolve: true }))); scene.add(kerbM);

  // Seven arches stood here. One is whole.
  const deg = Math.PI / 180, spin = AZ, RUIN = 13.3;
  for (const [at, look] of [[-52, { span: 4.4, rise: 3.7, left: 0.62, right: 0 }], [55, { span: 4.6, rise: 3.9, left: 1, right: 1 }], [104, { span: 4.4, rise: 3.5, left: 0, right: 0.5, stub: 1.1 }], [150, { span: 4.2, rise: 3.6, left: 0.44, right: 0.3 }], [-100, { span: 4.4, rise: 3.4, left: 0, right: 0, stub: 2.6 }], [-146, { span: 4.4, rise: 3.8, left: 0.36, right: 0.66 }]] as const) stones.push(place(arch(rng, look), spin + at * deg, RUIN));
  // The gate where the road comes in, and what is left of the road.
  stones.push(place(arch(rng, { span: 3.6, rise: 3.3, left: 1, right: 0.72, thick: 1.5 }), Math.PI, 14.2)); const road = new Shape(); for (let i = 0; i < 9; i++) for (let k = -1; k <= 1; k++) { if ((i === 7 && k === 1) || (i === 8 && k !== -1)) continue; road.add(hewn(1.25, 0.4, 1.1, 0.07, rng), SLATE[(i * 3 + k + 5) % 5]!, { p: [k * 1.27, -0.32 - (i > 6 ? 0.12 : 0), -12.2 - i * 1.14], r: [0, 0, (rng.next() - 0.5) * 0.06] }); }
  // Fallen pieces lie under the gaps they left.
  const fallen = new Shape(); for (const [at, r0, w, h, d, tw] of [[-44, 12.6, 1.1, 0.75, 1.0, 0.4], [-41, 13.6, 0.9, 0.6, 1.1, 1.2], [-38, 12.3, 0.6, 0.45, 0.7, 2.1], [98, 12.4, 1.1, 0.8, 1.0, 0.7], [92, 13.3, 1.0, 0.6, 0.9, 1.9], [149, 12.5, 0.95, 0.7, 1.0, 0.2], [153, 13.7, 0.7, 0.5, 0.7, 1.1], [-105, 12.3, 1.2, 0.8, 0.9, 0.9], [-96, 12.9, 0.9, 0.6, 1.1, 2.4], [-101, 14.2, 1.0, 0.7, 1.0, 0.1], [-143, 12.6, 0.8, 0.6, 0.9, 1.5], [22, 12.4, 1.0, 0.6, 0.8, 0.6], [-18, 12.7, 0.9, 0.55, 1.0, 1.7]] as const) { const a = spin + at * deg; fallen.add(hewn(w, h, d, 0.09, rng), SLATE[Math.abs(at) % 5]!, { p: [Math.sin(a) * r0, h * 0.3 - 0.3, Math.cos(a) * r0], r: [0.24 * Math.sin(at), tw, 0.2 * Math.cos(at * 2)] }); }
  stones.push(road.geometry(), fallen.geometry()); const ruin = new THREE.Mesh(mergeGeometries(stones)!, dusk(craft({ surf: [LAYER.rock, 0.88, 0, 1.1], world: true, dissolve: true }))); ruin.name = 'ruin'; scene.add(ruin);
  const ground = new THREE.Mesh(rock(), dusk(craft({ surf: [LAYER.rock, 0.95, 0, 1.2], world: true }))); ground.name = 'rock'; scene.add(ground);
  const lamp = lantern(); scene.add(lamp);

  // Chains: two still run from the lantern to its arches, the rest hang where they snapped.
  const V = (a: number, rr: number, y: number) => new THREE.Vector3(Math.sin(a) * rr, y, Math.cos(a) * rr), top = new THREE.Vector3(LANTERN.x - 0.55, 10.35, LANTERN.z - 1.2), links: THREE.BufferGeometry[] = [], sag = (a: THREE.Vector3, b: THREE.Vector3, d: number) => Array.from({ length: 9 }, (_, i) => { const t = i / 8; return a.clone().lerp(b, t).setY(lerp(a.y, b.y, t) - Math.sin(t * Math.PI) * d); });
  links.push(...chain(sag(top, V(spin + 55 * deg, RUIN, 7.0), 2.5), 0.23, (t) => Math.sin(t * Math.PI) * 0.5, 0), ...chain(sag(top, V(spin - 59 * deg, RUIN, 6.3), 3.1), 0.23, (t) => Math.sin(t * Math.PI) * 0.5, 2));
  for (const [at, y, len, ph] of [[-56, 6.05, 3.3, 0.4], [51, 6.55, 2.2, 1.3], [58.5, 6.55, 3.6, 2.2], [-149, 6.0, 2.9, 3.6], [153, 5.5, 2.0, 5.2], [104 + 5.5, 5.4, 2.4, 4.1]] as const) links.push(...chain([V(spin + at * deg, RUIN, y), V(spin + at * deg, RUIN, y - len / 2), V(spin + at * deg, RUIN, y - len)], 0.17, (t) => t, ph));
  for (const [dx, len, ph] of [[-0.75, 2.6, 0.9], [0.65, 1.7, 2.8]] as const) links.push(...chain([new THREE.Vector3(dx, 5.55, -14.2), new THREE.Vector3(dx, 5.55 - len / 2, -14.2), new THREE.Vector3(dx, 5.55 - len, -14.2)], 0.17, (t) => t, ph));
  const chains = new THREE.Mesh(mergeGeometries(links)!, dusk(craft({ surf: [LAYER.metal, 0.62, 0.5, 1], color: 0x565a64, dissolve: true, key: 'chain', vertexHead: 'attribute vec2 sway; uniform vec4 uWind;', vertex: 'transformed.xz += (uWind.xy * 0.42 + vec2(sin(uTime * 1.5 + sway.y), cos(uTime * 1.25 + sway.y * 1.7)) * 0.07) * sway.x * sway.x;', uniforms: { uWind: air.uWind } }))); chains.name = 'chains'; chains.frustumCulled = false; scene.add(chains);

  // The candles themselves, grown fat with old wax.
  const wax: THREE.BufferGeometry[] = []; for (let i = 0; i < CANDLES; i++) {
    const c = candleAt(i), y0 = 0.28, h = c.y - y0 - 0.02, w = 0.135 + 0.05 * Math.sin(i * 3.7), s = new Shape(), lean = 0.04 * Math.sin(i * 5.1); s.add(lathe([[w * 2.4, 0], [w * 2.0, 0.05], [w * 1.25, 0.12], [w * 1.08, h * 0.5], [w, h * 0.93], [w * 0.86, h], [w * 0.5, h - 0.035], [0, h - 0.045]], 11), IVORY, { p: [0, y0, 0], r: [lean, i, 0] }).tube(0x15120f, 0.012, 0.016, 0.09, { p: [0, y0 + h, 0], r: [0.2, i, 0.15] }, 5);
    for (let k = 0; k < 4; k++) { const a = k * 1.57 + i * 1.3, l = h * (0.3 + 0.5 * Math.abs(Math.sin(i * 2.3 + k * 1.9))); s.ball(IVORY, 1, { p: [Math.sin(a) * w * 1.0, y0 + h * 0.96 - l / 2, Math.cos(a) * w * 1.0], s: [0.034, l / 2, 0.034] }, 6); }
    // Its dead neighbours, and the wax over the lip of the stone.
    for (const [dx, dz, hh, ww] of [[0.3, 0.06, 0.24 + 0.2 * Math.abs(Math.sin(i * 1.7)), 0.085], [-0.27, -0.08, 0.13 + 0.16 * Math.abs(Math.cos(i * 2.9)), 0.1], [0.12, 0.2, 0.1, 0.07]] as const) s.add(lathe([[ww * 1.7, 0], [ww * 1.1, 0.06], [ww, hh], [ww * 0.55, hh - 0.02], [0, hh - 0.03]], 8), k3(i, IVORY, SOOT), { p: [dx, y0, dz] }); s.ball(IVORY, 1, { p: [0.02, 0.3, -0.2], s: [0.34, 0.055, 0.25] }, 10); for (const [dx, l, ww] of [[-0.21, 0.1, 0.03], [-0.11, 0.22, 0.042], [0.0, 0.13, 0.034], [0.09, 0.26, 0.046], [0.2, 0.16, 0.034]] as const) run(s, dx + 0.03 * Math.sin(i * 2 + dx * 9), 0.315, -0.4, l * (0.7 + 0.5 * Math.abs(Math.sin(i * 1.3 + dx * 20))), ww, Math.PI);
    const g = s.geometry(), n = g.getAttribute('position').count, at = new Float32Array(n).fill(i); g.setAttribute('lamp', new THREE.BufferAttribute(at, 1)); wax.push(place(g, c.a, RING));
  } const waxM = new THREE.Mesh(mergeGeometries(wax)!, dusk(craft({ surf: [LAYER.linen, 0.42, 0, 0.12], dissolve: true }), { uniforms: { uStrip: { value: candles.strip } }, vertexHead: 'attribute float lamp; uniform sampler2D uStrip; varying float vGlow;', vertex: '{ vec4 st = texelFetch(uStrip, ivec2(int(lamp + 0.5), 0), 0); vGlow = st.r * smoothstep(0.42, 0.0, st.g - position.y); }', extraHead: 'varying float vGlow;', extra: 'outgoingLight += vec3(1.0, 0.40, 0.10) * vGlow * vGlow * dif * 3.4;' })); waxM.name = 'candles'; scene.add(waxM);

  // Work out the shade of the stonework, then paint the floor, then look round once for the reflections.
  scene.updateMatrixWorld(true); stillShade(r, [ruin, kerbM, waxM], [lamp], o.quick); air.uAround.value = new THREE.WebGLCubeRenderTarget(8, { type: THREE.HalfFloatType }).texture; const pave = floor(r, o.floor, o.aniso, candles.strip); scene.add(pave.mesh);
  const veil = drift(uP, !!o.high); scene.add(o.high ? isles(uP) : cliffs(uP), sky(uP, !!o.high), veil); const flakes = ash(420); scene.add(flakes);
  const around = () => { const rt = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), cam = new THREE.CubeCamera(0.2, 260, rt), hide = scene.children.filter((c) => c.userData.moves || c === flakes); hide.forEach((c) => (c.visible = false)); cam.position.set(0, 1.4, 0); const s = r.shadowMap.enabled; cam.update(r, scene); r.shadowMap.enabled = s; hide.forEach((c) => (c.visible = true)); air.uAround.value = rt.texture; };

  const COLD = new THREE.Color(0x688fbe), WARM = new THREE.Color(0xc48a4c), LOWC = new THREE.Color(0x2a2733), LOWW = new THREE.Color(0x4a3626), right = new THREE.Vector3(0, 1, 0).cross(RAY).normalize(), up = RAY.clone().cross(right), at = new THREE.Vector3(); let warm = 0;
  return { sun, hemi, candles, pave, flakes, lamp, ruin, around, mist: veil,
    /** Fits the one shadow map round the two of them, so all of it is spent on them. */
    fit(a: THREE.Vector3, b: THREE.Vector3, size: number) {
      const s = sun.shadow, c = s.camera; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const [p, w, h] of [[a, 1.35, 2.1], [b, 2.3, 3.4]] as const) for (const y of [0, h]) for (const q of [-w, w]) { at.set(p.x, y, p.z); const u = at.dot(right) + q, v = at.dot(up) + q * 0.3 * (y ? 1 : 1); x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, v); y1 = Math.max(y1, v); }
      // Whole steps of size and whole pixels of travel, or the edges would crawl.
      const w = Math.ceil(Math.max(x1 - x0, 1) / 1.5) * 1.5, h = Math.ceil(Math.max(y1 - y0, 1) / 1.5) * 1.5, px = w / size, py = h / size, cx = Math.round((x0 + x1) / 2 / px) * px, cy = Math.round((y0 + y1) / 2 / py) * py;
      if (s.mapSize.x !== size) { s.mapSize.set(size, size); s.map?.dispose(); s.map = null; } if (c.right !== w / 2 || c.top !== h / 2) { c.left = -w / 2; c.right = w / 2; c.top = h / 2; c.bottom = -h / 2; c.near = 1; c.far = 70; c.updateProjectionMatrix(); }
      sun.target.position.copy(right).multiplyScalar(cx).addScaledVector(up, cy); sun.position.copy(sun.target.position).addScaledVector(RAY, 26); sun.target.updateMatrixWorld();
    },
    update(dt: number, time: number, eye: THREE.Vector3, w: THREE.Vector3, k: THREE.Vector3) {
      wind.update(dt, time); candles.update(dt, time, r); (flakes.material as THREE.ShaderMaterial).uniforms.uTime!.value = time; (flakes.material as THREE.ShaderMaterial).uniforms.uEye!.value.copy(eye); pave.who[0]!.x = w.x; pave.who[0]!.y = w.z; pave.who[1]!.x = k.x; pave.who[1]!.y = k.z;
      // The whole place turns from cold to gold as the ring fills.
      warm += (air.uWarm.value - warm) * (dt > 0 ? damp(3, dt) : 1); hemi.color.copy(COLD).lerp(WARM, warm * 0.55); hemi.groundColor.copy(LOWC).lerp(LOWW, warm); hemi.intensity = lerp(1.05, 1.15, warm);
    } };
}
const k3 = (i: number, a: number, b: number) => (i % 3 ? a : new THREE.Color(a).lerp(new THREE.Color(b), 0.45).getHex());
