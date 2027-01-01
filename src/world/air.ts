import * as THREE from 'three';
import { shared } from '../assets/materials';
import { Rng } from '../core/math';

const C = (h: number) => new THREE.Color(h);

/** Grass that bends to wind, paws and attack markers. Used by every region. */
export function grassMaterial(): THREE.MeshLambertMaterial {
  const mat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTime: shared.uTime, uHero: shared.uHero, uPress: shared.uPress, uAsh: shared.uAsh });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aTip; varying float vTip; uniform float uTime; uniform vec3 uHero; uniform vec4 uPress[6];')
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
      .replace('#include <begin_vertex>', `vec3 transformed = position; vTip = aTip;
        vec3 o = instanceMatrix[3].xyz;
        float gust = sin(o.x * 0.22 + o.z * 0.16 + uTime * 1.5) * 0.5 + 0.5;
        transformed.x += aTip * (sin(uTime * 2.6 + o.x * 1.7 + o.z) * 0.035 + gust * 0.13); transformed.z += aTip * gust * 0.06;
        vec2 away = o.xz - uHero.xz; float near = 1.0 - smoothstep(0.2, 1.05, length(away));
        transformed.xz += aTip * near * normalize(away + 0.001) * 0.32; transformed.y *= 1.0 - near * 0.55;
        float press = 0.0;
        for (int i = 0; i < 6; i++) press = max(press, uPress[i].w * (1.0 - smoothstep(uPress[i].z, uPress[i].z + 0.5, distance(o.xz, uPress[i].xy))));
        transformed.y *= 1.0 - press * 0.92;
        transformed *= 1.0 - smoothstep(46.0, 60.0, distance(o, cameraPosition));
        transformed *= smoothstep(1.0, 3.2, distance(o, cameraPosition));`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vTip; uniform float uAsh;')
      // Light both faces the same, so blades never flicker dark.
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= mix(1.12, 1.75, vTip); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.34, 0.335, 0.345) * mix(0.7, 1.25, vTip), uAsh * 0.62);');
  };
  return mat;
}

/** One square of cloud that joins up with itself on every side. Worked out once and shared. */
let puffMap: THREE.DataTexture | null = null;
export function puffs() {
  if (puffMap) return puffMap; const N = 512, data = new Uint8Array(N * N), f = new Float32Array(N * N), rng = new Rng(77); let lo = 9, hi = -9;
  for (let o = 0, n = 5, amp = 1; o < 6; o++, n *= 2, amp *= 0.5) {
    const g = Float32Array.from({ length: n * n }, () => rng.next()), e = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
    for (let y = 0; y < N; y++) { const v = (y / N) * n, j = Math.floor(v), q = e(v - j), j0 = j * n, j1 = ((j + 1) % n) * n; for (let x = 0; x < N; x++) { const u = (x / N) * n, i = Math.floor(u), p = e(u - i), i1 = (i + 1) % n, a = g[j0 + i]!, b = g[j0 + i1]!, c = g[j1 + i]!, d = g[j1 + i1]!, r = a + (b - a) * p + (c - a) * q + (a - b - c + d) * p * q; f[y * N + x]! += amp * (o < 3 ? 1 - Math.abs(r * 2 - 1) : r); } }
  }
  for (const v of f) { lo = Math.min(lo, v); hi = Math.max(hi, v); } for (let i = 0; i < f.length; i++) data[i] = 255 * ((f[i]! - lo) / (hi - lo));
  puffMap = new THREE.DataTexture(data, N, N, THREE.RedFormat); puffMap.wrapS = puffMap.wrapT = THREE.RepeatWrapping; puffMap.magFilter = THREE.LinearFilter; puffMap.minFilter = THREE.LinearMipmapLinearFilter; puffMap.generateMipmaps = true; puffMap.needsUpdate = true; return puffMap;
}

export function makeSky(sunDir: THREE.Vector3): THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial> {
    const m = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { uTop: { value: C(0) }, uMid: { value: C(0) }, uLow: { value: C(0) }, uSun: { value: sunDir }, uTime: shared.uTime, uMood: { value: 0 }, uEve: { value: 0 }, uCloud: { value: new THREE.Color(1, 1, 1) }, uCover: { value: 0 }, uRange: { value: new THREE.Vector4(0, 1, 0, 0) }, uRangeC: { value: C(0) }, uPuff: { value: puffs() } },
      vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }',
      fragmentShader: `varying vec3 vD; uniform vec3 uTop, uMid, uLow, uSun, uCloud; uniform float uTime, uMood, uEve, uCover; uniform vec4 uRange; uniform vec3 uRangeC; uniform sampler2D uPuff;
        float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
        float puff(vec2 p){ return texture2D(uPuff, p).r * 0.68 + texture2D(uPuff, p * 3.7 + 0.31).r * 0.23 + texture2D(uPuff, p * 11.3 + 0.7).r * 0.09; }
        void main(){
          vec3 d = normalize(vD); float y = d.y;
          vec3 c = mix(uLow, uMid, smoothstep(-0.02, 0.24, y)); c = mix(c, uTop, smoothstep(0.18, 0.8, y));
          float s = max(0.0, dot(d, uSun)); c += mix(vec3(1.0, 0.85, 0.6), vec3(1.0, 0.66, 0.36), uEve) * (pow(s, 6.0) * 0.07 + pow(s, 22.0) * 0.2 + uEve * pow(s, 300.0) * 0.35 + smoothstep(mix(0.9976, 0.99862, uEve), mix(0.9982, 0.9992, uEve), s) * mix(1.6, 0.9, uEve));
          if (y > 0.01) {
            vec2 u = d.xz / (y + 0.2), w = vec2(uTime * 0.0011, uTime * 0.0003), t = normalize(uSun.xz + 1e-4) * 0.016; float low = smoothstep(0.015, 0.16, y);
            // Thin ice, a long way up.
            float ice = texture2D(uPuff, vec2(u.x * 0.05 + u.y * 0.03, u.y * 0.19 - u.x * 0.04) + w * 0.6).r * texture2D(uPuff, u * 0.43 + w).r; c = mix(c, mix(uMid, vec3(1.0), 0.55) * uCloud, smoothstep(0.24, 0.52, ice) * 0.34 * low);
            // Heaped cloud: thick in the middle, torn at the edge, and lit from the side the sun is on.
            vec2 q = u * 0.085 + w; float f = puff(q), a = smoothstep(0.525 - 0.2 * uCover, 0.64 - 0.17 * uCover, f) * smoothstep(0.015 + 0.06 * uCover, 0.16 + 0.05 * uCover, y);
            if (a > 0.003) { float f1 = puff(q + t), f2 = puff(q + t * 2.6), thick = max(0.0, f - 0.53), sh = exp(-(max(0.0, f1 - 0.50) * 5.0 + max(0.0, f2 - 0.50) * 3.4)), edge = 1.0 - smoothstep(0.0, 0.10, thick);
              vec3 shade = mix(uMid, uTop, 0.35) * 0.82 + 0.13, sun = mix(vec3(1.0, 0.985, 0.95), vec3(1.0, 0.80, 0.62), uEve) * 1.12; vec3 k = mix(shade, sun, clamp(sh * 1.15 - thick * 0.7, 0.0, 1.0)); k += vec3(1.0, 0.9, 0.72) * edge * pow(s, 9.0) * 0.55;
              c = mix(c, mix(mix(uLow, uMid, 0.5), k, smoothstep(0.0, 0.3, y)) * uCloud, a * 0.94); }
          }
          // Hills too far off to walk to: two ranks of them, the nearer one darker.
          if (uRange.x > 0.0 && y < uRange.x * 1.3) { float az = atan(d.x, d.z) / 6.28318, back = 1.0 - uRange.z * smoothstep(-0.35, 0.05, d.z); for (int i = 0; i < 2; i++) { float k = float(i), n = texture2D(uPuff, vec2(az * uRange.y * (1.0 + k), 0.13 + 0.4 * k)).r * 0.75 + texture2D(uPuff, vec2(az * uRange.y * 5.0, 0.71 + 0.2 * k)).r * 0.17 + texture2D(uPuff, vec2(az * uRange.y * 24.0, 0.3)).r * 0.08, top = uRange.x * (0.5 + 0.9 * n) * (1.0 - 0.3 * k) * back; c = mix(c, mix(uRangeC, uLow, (0.62 - 0.34 * k) * smoothstep(top + 0.02, 0.0, y * 0.6) + 0.12), smoothstep(0.003, -0.003, y - top) * step(0.001, back)); } }
          float star = step(0.9965, h(floor(d.xz / (abs(y) + 0.3) * 90.0))) * smoothstep(0.35, 0.7, y) * (1.0 - uMood);
          c += star * 0.6 * (0.6 + 0.4 * sin(uTime * 3.0 + d.x * 90.0));
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`,
    });
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 20), m);
    mesh.frustumCulled = false; mesh.renderOrder = -10;
    return mesh;
  }
