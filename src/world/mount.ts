import * as THREE from 'three';
import { shared } from '../assets/materials';
import { clamp, lerp, Rng, smooth, TAU } from '../core/math';
import { FAR } from '../story/crossing';
import { Kit } from './kit';
import { valueNoise as vn } from './terrain';

export const MOUNT = { x: FAR.x, z: FAR.z + 60, base: 58, top: 12, high: 118 };
/** How far out the rock is at a height (0 to 1) and an angle. Angle 0 looks back at the harbour. */
const reach = (h: number, a: number) => {
  // Broad at the foot, sheer above it, in shelves the sea and the weather have cut.
  const shelf = h + 0.022 * Math.sin(h * 47 + 2.4 * vn(a * 1.3 + 9, 2)), r = lerp(MOUNT.base, MOUNT.top, clamp(shelf, 0, 1) ** 0.56), ridge = (vn(Math.sin(a) * 2.6 + 20, Math.cos(a) * 2.6 + h * 1.6) - 0.5) * 2, fine = (vn(Math.sin(a) * 9 + 60, Math.cos(a) * 9 + h * 11) - 0.5) * 2;
  return r * (1 + 0.27 * ridge * (1 - h * 0.5) + 0.075 * fine) + 1.6 * fine;
};

/** The face that can be climbed is kept free of ridges, and stands in front of everything else there. */
export const FACE = 0.8, smoothFace = (v: number) => lerp(MOUNT.base, MOUNT.top, clamp((v + 3) / (MOUNT.high * 0.985), 0, 1) ** 0.56);
export const faceR = (a: number, v: number) => { const u = a * smoothFace(v); return smoothFace(v) + 3.6 * (vn(u * 0.1 + 40, v * 0.075) - 0.5) + 1.1 * (vn(u * 0.33 + 4, v * 0.2) - 0.5) + 0.34 * (vn(u * 0.9 + 9, v * 0.75) - 0.5) - 4.5 * smooth(FACE * 0.8, FACE * 1.06, Math.abs(a)); };
/** From the flat map of the climb to the mountain: `out` metres off the rock. */
export const onFace = (u: number, v: number, out: number, to: THREE.Vector3) => { const a = u / smoothFace(v), r = faceR(a, v) + out; to.set(-Math.sin(a) * r, v, -Math.cos(a) * r); return a; };

/** Saltwhisker Mount, and the lamp nobody has lit. Its own haze, so it can be seen from the town. */
export class Mount {
  readonly root = new THREE.Group(); /** The climbing face as it looks from the water. Close to, `Crag` stands in its place. */ readonly front: THREE.Mesh; private readonly mat: THREE.ShaderMaterial;
  constructor(sun: THREE.Vector3, haze: THREE.Color) {
    const A = 150, H = 84, pos: number[] = [], col: number[] = [], idx: number[] = [], c = new THREE.Color(), dark = new THREE.Color(0x332f52), pale = new THREE.Color(0x5f5880);
    for (let j = 0; j <= H; j++) for (let i = 0; i <= A; i++) {
      const h = (j / H) ** 1.08, a = (i / A) * TAU, off = Math.min(a, TAU - a), y0 = h * MOUNT.high * 0.985 - 3, raw = j === H ? 0 : reach(h, i === A ? 0 : a), r = j === H ? 0 : off < FACE * 1.02 ? lerp(raw, Math.min(raw, smoothFace(y0) - 1.6), 1 - smooth(FACE * 0.84, FACE * 1.02, off)) : raw, y = j === H ? MOUNT.high : h * MOUNT.high * 0.985 - 3; pos.push(-Math.sin(a) * r, y, -Math.cos(a) * r);
      c.copy(dark).lerp(pale, smooth(0.3, 0.75, vn(h * 38 + vn(a * 4, h * 5) * 2.4, 3))); col.push(c.r, c.g, c.b);
      if (i < A && j < H) { const k = j * (A + 1) + i; idx.push(k, k + 1, k + A + 1, k + 1, k + A + 2, k + A + 1); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); g.deleteAttribute('uv');
    this.mat = new THREE.ShaderMaterial({
      vertexColors: true, uniforms: { uTime: shared.uTime, uSun: { value: sun }, uSunC: { value: new THREE.Color() }, uAir: { value: new THREE.Color() }, uGround: { value: new THREE.Color() }, uHaze: { value: haze }, uSea: { value: 0 }, uWarm: { value: 0 }, uLow: { value: new THREE.Color() } },
      vertexShader: `varying vec3 vW, vN, vC, vL; attribute float aWax; varying float vWax; uniform float uWarm; void main(){ vec3 q = position; float an = abs(atan(q.x, -q.z)); /* Well behind the other rock, while that is there. */ if (aWax > -0.5) q.xz *= 1.0 - uWarm * (1.0 - smoothstep(0.66, 0.8, an)) * (1.0 - smoothstep(108.0, 112.0, q.y)) * min(0.5, 3.5 / max(1.0, length(q.xz))); vec4 w = modelMatrix * vec4(q, 1.0); vW = w.xyz; vL = position; vN = normalize(mat3(modelMatrix) * normal); vC = color; vWax = aWax; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `varying vec3 vW, vN, vC, vL; varying float vWax; uniform vec3 uSun, uSunC, uAir, uGround, uHaze, uLow; uniform float uTime, uSea, uWarm;
        float hs(vec3 p){ p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        float n(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(mix(hs(i), hs(i+vec3(1,0,0)), f.x), mix(hs(i+vec3(0,1,0)), hs(i+vec3(1,1,0)), f.x), f.y), mix(mix(hs(i+vec3(0,0,1)), hs(i+vec3(1,0,1)), f.x), mix(hs(i+vec3(0,1,1)), hs(i+vec3(1,1,1)), f.x), f.y), f.z); }
        void main(){
          float d = distance(vW, cameraPosition), near = 1.0 - smoothstep(20.0, 90.0, d); vec3 v = normalize(cameraPosition - vW);
          float g1 = n(vL * 0.42), g2 = n(vL * vec3(1.9, 3.1, 1.9)), g3 = near > 0.01 ? n(vL * 6.3) : 0.5;
          vec3 nn = normalize(vN + (vec3(g1, g2, n(vL * 0.6 + 7.0)) - 0.5) * vec3(0.7, 0.9, 0.7));
          vec3 c = mix(vC, vec3(0.36, 0.27, 0.235) * (0.55 + 1.6 * vC.b), uWarm) * (0.66 + 0.4 * g1 + 0.24 * g2 + near * 0.42 * (g3 - 0.5));
          // Grain and small breaks, for when a paw is on it.
          float by = 1.0 - smoothstep(5.0, 26.0, d); if (by > 0.01) { float f1 = n(vL * vec3(15.0, 21.0, 15.0)), f2 = n(vL * vec3(4.2, 9.5, 4.2) + 3.0), e = 0.06; c *= 1.0 + by * (0.34 * (f1 - 0.5) + 0.3 * (f2 - 0.5)); c *= 1.0 - by * 0.1 * smoothstep(0.075, 0.0, abs(f2 - 0.5)) * (1.0 - max(0.0, vWax)); nn = normalize(nn + by * 0.7 * (vec3(f1, n(vL * 11.0 + 5.0), n(vL * 13.0 + 9.0)) - 0.5)); }
          // Beds of rock, and ribs the rain has cut.
          c *= 0.8 + 0.42 * n(vL * vec3(0.16, 0.85, 0.16) + 2.0) * (1.0 - max(0.0, vWax)) + 0.1 * max(0.0, vWax);
          // Cracks along the beds.
          c *= 1.0 - 0.4 * smoothstep(0.42, 0.5, abs(fract(vL.y * 0.21 + g1 * 0.9) - 0.5)) * step(-0.5, vWax) * (1.0 - vWax);
          // Hundreds of years of wax, run down from the lamp.
          float a = atan(vL.x, -vL.z), h = vL.y / ${MOUNT.high.toFixed(1)}, run = n(vec3(a * 9.0, 1.0, 4.0)) * 0.62 + n(vec3(a * 31.0, 2.0, 8.0)) * 0.3, wax = max(vWax, smoothstep(-0.012, 0.02, h - 1.0 + run * 0.62) * step(vWax, 0.5) * step(-1.0, vWax));
          c = mix(c, vec3(0.58, 0.50, 0.46) * (0.74 + 0.36 * n(vec3(a * 60.0, vL.y * 0.25, 1.0))), wax * 0.82);
          float wet = smoothstep(2.4, 0.2, vW.y - uSea - g2 * 1.2); c *= 1.0 - 0.52 * wet;
          float up = nn.y * 0.5 + 0.5, sun = max(0.0, dot(nn, uSun)), rim = pow(1.0 - max(0.0, dot(v, normalize(vN))), 3.0) * smoothstep(-0.1, 0.7, dot(-v, uSun));
          c = c * (mix(uGround, uAir, up) * 0.62 + uSunC * sun * 0.7) + uSunC * rim * (0.1 + 0.1 * wax);
          // Water breaking on the foot of it.
          float beat = 0.32 + 0.3 * n(vec3(vW.xz * 0.7, uTime * 0.5)) + 0.14 * sin(uTime * 0.9 + vW.x * 0.4); c = mix(c, uAir * 0.9, smoothstep(beat, beat - 0.24, vW.y - uSea) * 0.72);
          float air = 1.0 - exp(-max(0.0, d - 12.0) / 620.0); c = mix(c, mix(uHaze, uLow, 0.25), air * mix(1.0, 0.7, smoothstep(0.0, 0.7, h)));
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const wax = (q: THREE.BufferGeometry, v: number) => q.setAttribute('aWax', new THREE.Float32BufferAttribute(new Float32Array(q.getAttribute('position').count).fill(v), 1));
    wax(g, 0); this.root.add(new THREE.Mesh(g, this.mat));
    // The climbing face, finely cut.
    { const N = 112, M = 232, p: number[] = [], cc: number[] = [], ix: number[] = []; for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) { const v = (j / M) * 118 - 3, a = (i / N - 0.5) * 2 * FACE * 1.04, R = faceR(a, v); p.push(-Math.sin(a) * R, v, -Math.cos(a) * R); c.copy(dark).lerp(pale, smooth(0.3, 0.75, vn((v + 3) * 0.33 + vn(a * 4, v * 0.04) * 2.4, 3))); cc.push(c.r, c.g, c.b); if (i < N && j < M) { const k = j * (N + 1) + i; ix.push(k, k + 1, k + N + 1, k + 1, k + N + 2, k + N + 1); } }
      const f = new THREE.BufferGeometry(); f.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); f.setAttribute('color', new THREE.Float32BufferAttribute(cc, 3)); f.setIndex(ix); f.computeVertexNormals(); wax(f, 0); this.root.add((this.front = new THREE.Mesh(f, this.mat))); }
    const [top, foot] = this.stones(); this.root.add(new THREE.Mesh(wax(top, -2), this.mat)); this.front.add(new THREE.Mesh(wax(foot, -2), this.mat));
    this.root.position.set(MOUNT.x, 0, MOUNT.z); this.root.traverse((o) => { o.frustumCulled = true; });
  }

  /** The landing, the first of the steps, the broken ring at the top and the dead lamp in it. */
  private stones() {
    const k = new Kit(new Rng(71)), low = new Kit(new Rng(71)), foot = -(MOUNT.z - FAR.z), S = 0x9a8ea6, D = 0x6d6284;
    // A slab to step out on, and a post with an old rope groove.
    low.box(5.4, 1.5, 3.4, D, 'rock', { p: [0.4, -0.55, foot + 3.6], wonk: 0.12 }); low.box(3.4, 0.5, 2.2, S, 'rock', { p: [0.2, 0.3, foot + 4.4], wonk: 0.08 }); k.cyl(0.16, 0.13, 1.1, S, 'rock', { p: [-1.6, 0.7, foot + 2.5] });
    // The way up from it.
    for (let i = 0; i < 6; i++) low.box(3.4 - i * 0.12, 0.7, 1.5, i % 2 ? S : D, 'rock', { p: [0.3 + 0.25 * Math.sin(i * 2), 0.32 + i * 0.09, foot + 5.6 + i * 1.12], r: [0, 0.1 * Math.sin(i * 3), 0], wonk: 0.1 });
    const T = MOUNT.high; k.cyl(12.4, 11.2, 2.4, D, 'rock', { p: [0, T - 1.4, 0], seg: 26 });
    for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU + 0.35, h = [6.4, 9.2, 3.2, 8.4, 5, 9.6, 2.4, 7.6, 8.8][i]!, X = Math.sin(a) * 10, Z = Math.cos(a) * 10; k.box(1.5, h, 1.3, i % 2 ? S : D, 'rock', { p: [X, T + h / 2 - 0.3, Z], r: [0, a, (i % 3 - 1) * 0.05], wonk: 0.16 }); if (i === 3 || i === 7) { const b = a + TAU / 9, X2 = Math.sin(b) * 10, Z2 = Math.cos(b) * 10; k.tube([[X, T + h - 0.5, Z], [lerp(X, X2, 0.3), T + h + 1.4, lerp(Z, Z2, 0.3)], [lerp(X, X2, 0.72), T + h + 1.6, lerp(Z, Z2, 0.72)]], 0.62, S, 'rock', { sides: 7 }); } }
    // The lamp: tall, empty, and black inside.
    k.cyl(2.5, 1.7, 5, S, 'rock', { p: [0, T + 2.3, 0], seg: 12 }); k.cyl(2.3, 2.5, 0.6, D, 'rock', { p: [0, T + 5, 0], seg: 12 }); k.cyl(1.35, 1.35, 3.8, 0x17131f, 'rock', { p: [0, T + 7.1, 0], seg: 12 }); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; k.pole([Math.sin(a) * 1.8, T + 5.2, Math.cos(a) * 1.8], [Math.sin(a) * 1.75, T + 9.1, Math.cos(a) * 1.75], 0.2, D, 'rock'); }
    k.add(new THREE.ConeGeometry(2.7, 2.4, 10), D, 'rock', { p: [0, T + 10.2, 0] }); k.ball(0.45, S, 'rock', { p: [0, T + 11.6, 0] });
    return [k.done().solid, low.done().solid] as const;
  }
  /** With somebody on it. */
  near(on: number) { this.front.visible = on <= 0; this.mat.uniforms.uWarm!.value = on; }
  /** A mountain does not grow when you row at it, but it should feel as if it does. The landing stays where it is. */
  loom(k: number) { this.root.scale.setScalar(k); this.root.position.z = FAR.z + (MOUNT.z - FAR.z) * k; }
  /** The same light everything else stands in. */
  light(sun: THREE.Color, sunI: number, air: THREE.Color, ground: THREE.Color, hemi: number, low: THREE.Color, sea: number) { const u = this.mat.uniforms; u.uSunC!.value.copy(sun).multiplyScalar(sunI * 0.32); u.uAir!.value.copy(air).multiplyScalar(hemi * 0.42); u.uGround!.value.copy(ground).multiplyScalar(hemi * 0.34); u.uLow!.value.copy(low); u.uSea!.value = sea; }
}
