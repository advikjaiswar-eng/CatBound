import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

/** What the lens is looking at this frame. Distances in metres. */
export interface Look {
  /** Everything from `near` to `far` is sharp. `blur` is how soft the rest may get: 0 while playing. */
  near: number; far: number; blur: number;
  /** 0 while playing, 1 in a scene: darker corners, a little grain. */
  film: number;
  /** Towards the sun, and its colour, for light that hangs in the air. */
  sun: THREE.Vector3 | null; tint: THREE.Color; rays: number; glow: number;
}
export type Grade = 'low' | 'high';
const TIER = { low: { msaa: 2, ao: 0, blur: 9 }, high: { msaa: 4, ao: 9, blur: 22 } } as const;

const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const HEAD = 'varying vec2 vUv; float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }\n';
const DEPTH = 'uniform highp sampler2D tD; uniform vec2 uClip; float far(vec2 u) { return uClip.x * uClip.y / (uClip.y - texture2D(tD, u).x * (uClip.y - uClip.x)); }\n';
const pass = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>, more: Partial<THREE.ShaderMaterialParameters> = {}) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: HEAD + fragmentShader, uniforms, depthTest: false, depthWrite: false, ...more });
const target = (w: number, h: number, type: THREE.TextureDataType = THREE.HalfFloatType) => new THREE.WebGLRenderTarget(Math.max(1, w), Math.max(1, h), { type, depthBuffer: false });
const t = () => ({ value: null as THREE.Texture | null }), v2 = () => ({ value: new THREE.Vector2() });

/** From the lit scene to the screen: shade in the corners of things, light that spills, focus, and then the exposure of a film instead of a cut-off. */
export class Cinema {
  readonly look: Look = { near: 0, far: 1e4, blur: 0, film: 0, sun: null, tint: new THREE.Color(1, 0.9, 0.7), rays: 0.4, glow: 0.3 };
  /** Switches, for measuring what each part costs. */ readonly on = { ao: true, glow: true, rays: true, blur: true };
  private grade: Grade = 'high'; private main: THREE.WebGLRenderTarget | null = null; private shade: THREE.WebGLRenderTarget[] = []; private glows: THREE.WebGLRenderTarget[] = []; private ray: THREE.WebGLRenderTarget[] = []; private soft: THREE.WebGLRenderTarget[] = [];
  private readonly q = new FullScreenQuad(); private readonly clip = v2(); private readonly proj = { value: new THREE.Vector4() }; private readonly v = new THREE.Vector3(); private readonly quat = new THREE.Quaternion(); private time = 0;

  private readonly mAo = pass(`${DEPTH} uniform vec2 uPx; uniform vec4 uProj; vec3 at(vec2 u) { float d = far(u); return vec3((u * 2.0 - 1.0 + uProj.zw) * uProj.xy * d, d); }
    void main() { vec3 p = at(vUv); if (p.z > 70.0) { gl_FragColor = vec4(1.0, p.z / 128.0, 0.0, 1.0); return; } vec3 l = p - at(vUv - vec2(uPx.x, 0.0)), r = at(vUv + vec2(uPx.x, 0.0)) - p, d = p - at(vUv - vec2(0.0, uPx.y)), u = at(vUv + vec2(0.0, uPx.y)) - p;
      vec3 n = normalize(cross(abs(d.z) < abs(u.z) ? d : u, abs(l.z) < abs(r.z) ? l : r)); if (dot(n, p) > 0.0) n = -n; float R = 0.42 + 0.035 * p.z, s = min(R / (p.z * uProj.y) * 0.5, 0.14), a0 = ign(gl_FragCoord.xy) * 6.2831853, sum = 0.0;
      for (int i = 0; i < TAPS; i++) { float k = (float(i) + 0.5) / float(TAPS), a = a0 + float(i) * 2.399963; vec3 v = at(vUv + vec2(cos(a) * uProj.y / uProj.x, sin(a)) * s * mix(0.12, 1.0, k)) - p; float dd = dot(v, v); sum += max(dot(v, n) - 0.006 * p.z - 0.008, 0.0) / (dd + 0.02) * max(1.0 - dd / (R * R), 0.0); }
      gl_FragColor = vec4(mix(clamp(1.0 - sum / float(TAPS) * 1.3, 0.0, 1.0), 1.0, smoothstep(40.0, 70.0, p.z)), p.z / 128.0, 0.0, 1.0); }`, { tD: t(), uClip: this.clip, uPx: v2(), uProj: this.proj }, { defines: { TAPS: 9 } });
  private readonly mSmooth = pass('uniform sampler2D tA; uniform vec2 uPx; void main() { vec2 c = texture2D(tA, vUv).rg; float s = c.x, w = 1.0; for (int i = 0; i < 8; i++) { vec2 o = vec2(float(i % 4) - 1.5, float(i / 4) * 2.0 - 1.0 + (i % 2 == 0 ? 0.5 : -0.5)); vec2 q = texture2D(tA, vUv + o * uPx).rg; float k = max(0.0, 1.0 - abs(q.y - c.y) * 400.0 / (1.0 + c.y * 60.0)); s += q.x * k; w += k; } gl_FragColor = vec4(s / w, c.y, 0.0, 1.0); }', { tA: t(), uPx: v2() });
  /** Only what is brighter than paper spills. */
  private readonly mPick = pass('uniform sampler2D tC; uniform vec2 uPx; void main() { vec3 s = vec3(0.0); float w = 0.0; for (int i = 0; i < 4; i++) { vec3 c = max(texture2D(tC, vUv + (vec2(float(i % 2), float(i / 2)) * 2.0 - 1.0) * uPx).rgb, 0.0); float m = max(c.r, max(c.g, c.b)), k = 1.0 / (1.0 + m); s += c * smoothstep(1.0, 1.9, m) * k; w += k; } gl_FragColor = vec4(min(s / w, vec3(8.0)), 1.0); }', { tC: t(), uPx: v2() });
  private readonly mDown = pass('uniform sampler2D tC; uniform vec2 uPx; void main() { gl_FragColor = (texture2D(tC, vUv + uPx * vec2(-1.0, -1.0)) + texture2D(tC, vUv + uPx * vec2(1.0, -1.0)) + texture2D(tC, vUv + uPx * vec2(-1.0, 1.0)) + texture2D(tC, vUv + uPx)) * 0.25; }', { tC: t(), uPx: v2() });
  private readonly mUp = pass('uniform sampler2D tC; uniform vec2 uPx; void main() { vec3 s = texture2D(tC, vUv).rgb * 0.25; s += (texture2D(tC, vUv + vec2(uPx.x, 0.0)).rgb + texture2D(tC, vUv - vec2(uPx.x, 0.0)).rgb + texture2D(tC, vUv + vec2(0.0, uPx.y)).rgb + texture2D(tC, vUv - vec2(0.0, uPx.y)).rgb) * 0.125; s += (texture2D(tC, vUv + uPx).rgb + texture2D(tC, vUv - uPx).rgb + texture2D(tC, vUv + vec2(uPx.x, -uPx.y)).rgb + texture2D(tC, vUv + vec2(-uPx.x, uPx.y)).rgb) * 0.0625; gl_FragColor = vec4(s * 0.7, 1.0); }', { tC: t(), uPx: v2() }, { blending: THREE.AdditiveBlending, transparent: true });
  /** The sky near the sun, dragged outwards. Whatever stands in front of it leaves a dark lane. */
  private readonly mRay = pass('uniform sampler2D tC; uniform highp sampler2D tD; uniform vec2 uSunAt; uniform float uStep, uFirst, uAspect; void main() { vec2 d = uSunAt - vUv; float s = 0.0, w = 0.0; for (int i = 0; i < 8; i++) { float k = float(i) * uStep, f = 1.0 - k * 0.55; vec2 u = vUv + d * k; float m = uFirst > 0.5 ? (texture2D(tD, u).x >= 1.0 ? 1.0 : 0.0) * smoothstep(0.7, 0.0, length((u - uSunAt) * vec2(uAspect, 1.0))) : texture2D(tC, u).r; s += m * f; w += f; } gl_FragColor = vec4(s / w, 0.0, 0.0, 1.0); }', { tC: t(), tD: t(), uSunAt: v2(), uStep: { value: 0.1 }, uFirst: { value: 1 }, uAspect: { value: 1.7 } });
  /** Half size, with how soft each dot should be kept beside it: behind the subject above zero, in front of it below. */
  private readonly mCoc = pass(`uniform sampler2D tC; ${DEPTH} uniform vec2 uPx; uniform vec3 uSharp; void main() { vec3 s = vec3(0.0); float w = 0.0; for (int i = 0; i < 4; i++) { vec3 c = max(texture2D(tC, vUv + (vec2(float(i % 2), float(i / 2)) - 0.5) * uPx).rgb, 0.0); float k = 1.0 / (1.0 + max(c.r, max(c.g, c.b))); s += c * k; w += k; } float d = far(vUv); float a = d > uSharp.y ? (d - uSharp.y) / d : -max(0.0, uSharp.x - d) / max(d, 0.05) * 0.8; gl_FragColor = vec4(min(s / w, vec3(14.0)), clamp(a * 1.5, -1.0, 1.0) * uSharp.z); }`, { tC: t(), tD: t(), uClip: this.clip, uPx: v2(), uSharp: { value: new THREE.Vector3() } });
  private readonly mBlur = pass('uniform sampler2D tC; uniform vec2 uR; void main() { vec4 m = texture2D(tC, vUv); float a0 = ign(gl_FragCoord.xy) * 6.2831853, own = abs(m.a), w = 1.0, cover = own; vec3 s = m.rgb; for (int i = 0; i < TAPS; i++) { float k = sqrt((float(i) + 0.5) / float(TAPS)), a = a0 + float(i) * 2.399963; vec4 q = texture2D(tC, vUv + vec2(cos(a), sin(a)) * uR * k); float r = q.a < m.a - 0.02 ? abs(q.a) : min(abs(q.a), own), f = smoothstep(k - 0.28, k + 0.06, r); f *= 1.0 + 0.5 * min(max(q.r, max(q.g, q.b)), 4.0); s += q.rgb * f; w += f; if (q.a < 0.0) cover = max(cover, abs(q.a) * f * 0.5); } gl_FragColor = vec4(s / w, clamp(cover, 0.0, 1.0)); }', { tC: t(), uR: v2() }, { defines: { TAPS: 22 } });
  private readonly mOut = pass(`uniform sampler2D tC, tA, tB, tR, tS; uniform vec3 uTint; uniform float uAo, uGlow, uRay, uSoft, uFilm, uAspect, uT;
    // Straight in the middle tones, so painted colours stay what they were. Only the light end bends over, where it used to be cut off flat.
    vec3 film(vec3 x) { vec3 hi = 0.62 + 0.38 * (1.0 - exp(-(x - 0.62) / 0.52)); return mix(x, hi, step(0.62, x)); }
    void main() {
      vec3 c = max(texture2D(tC, vUv).rgb, 0.0); float l0 = dot(c, vec3(0.3, 0.6, 0.1)), ao = mix(1.0, texture2D(tA, vUv).r, uAo); ao = mix(ao, 1.0, smoothstep(0.7, 1.8, l0)); c *= mix(vec3(0.26, 0.22, 0.32), vec3(1.0), ao);
      if (uSoft > 0.5) { vec4 s = texture2D(tS, vUv); c = mix(c, s.rgb, smoothstep(0.04, 0.22, s.a)); }
      c += texture2D(tB, vUv).rgb * uGlow; c += uTint * texture2D(tR, vUv).r * uRay * (1.0 - 0.6 * smoothstep(0.4, 1.2, l0));
      vec2 e = (vUv - 0.5) * vec2(min(uAspect, 1.9) / 1.78, 1.0); c *= 1.0 - (0.16 + 0.34 * uFilm) * smoothstep(0.10, 0.62, dot(e, e));
      c = film(c * (1.05 + 0.10 * uFilm)); float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = max(mix(vec3(l), c, 1.05), 0.0); c *= mix(vec3(0.965, 0.99, 1.06), vec3(1.03, 1.0, 0.95), smoothstep(0.05, 0.6, l));
      c = mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); c = clamp(c, 0.0, 1.0); c = mix(c, c * c * (3.0 - 2.0 * c), 0.20);
      float g = ign(gl_FragCoord.xy + vec2(floor(uT * 24.0) * 5.588, 0.0)) - 0.5; c += g * (1.0 / 255.0 + 0.020 * uFilm * (1.0 - l)); gl_FragColor = vec4(c, 1.0); }`, { tC: t(), tA: t(), tB: t(), tR: t(), tS: t(), uTint: { value: new THREE.Vector3() }, uAo: { value: 0 }, uGlow: { value: 0 }, uRay: { value: 0 }, uSoft: { value: 0 }, uFilm: { value: 0 }, uAspect: { value: 1.78 }, uT: { value: 0 } });

  constructor(private readonly r: THREE.WebGLRenderer) {}
  set quality(q: Grade) { if (q === this.grade) return; this.grade = q; const T = TIER[q]; if (T.ao) { this.mAo.defines!.TAPS = T.ao; this.mAo.needsUpdate = true; } this.mBlur.defines!.TAPS = T.blur; this.mBlur.needsUpdate = true; this.drop(); }
  size(w: number, h: number, ratio: number) {
    const W = Math.max(1, Math.floor(w * ratio)), H = Math.max(1, Math.floor(h * ratio)); if (this.main?.width === W && this.main.height === H) return; this.drop();
    const half = (k: number) => [Math.ceil(W / k), Math.ceil(H / k)] as const; this.main = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: TIER[this.grade].msaa, depthTexture: new THREE.DepthTexture(W, H, THREE.UnsignedIntType) }); this.main.depthTexture!.minFilter = this.main.depthTexture!.magFilter = THREE.NearestFilter;
    this.shade = [target(...half(2)), target(...half(2))]; this.glows = [4, 8, 16, 32].map((k) => target(...half(k))); this.ray = [target(...half(4)), target(...half(4))]; this.soft = [target(...half(2)), target(...half(2))]; this.dims = [w, h, ratio];
  }
  private dims: [number, number, number] = [4, 4, 1];
  private drop() { if (!this.main) return; for (const x of [this.main, ...this.shade, ...this.glows, ...this.ray, ...this.soft]) { x.depthTexture?.dispose(); x.dispose(); } this.main = null; }
  private go(m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null, u: Record<string, unknown>) { for (const [k, v] of Object.entries(u)) { const q = m.uniforms[k]!; if (q.value instanceof THREE.Vector2 && Array.isArray(v)) q.value.set(v[0] as number, v[1] as number); else q.value = v; } this.q.material = m; this.r.setRenderTarget(to); this.q.render(this.r); }

  render(scene: THREE.Scene, cam: THREE.PerspectiveCamera, dt: number) {
    if (!this.main) this.size(...this.dims); const { r, look: L, glows: G, on } = this, M = this.main!, T = TIER[this.grade], px = (x: THREE.WebGLRenderTarget, k = 1) => [k / x.width, k / x.height], auto = r.autoClear; this.time = (this.time + dt) % 600;
    r.autoClear = true; r.setRenderTarget(M); r.render(scene, cam); r.autoClear = false; this.clip.value.set(cam.near, cam.far); const P = cam.projectionMatrix.elements; this.proj.value.set(1 / P[0]!, 1 / P[5]!, P[8]!, P[9]!);
    const ao = T.ao > 0 && on.ao; if (ao) { this.go(this.mAo, this.shade[0]!, { tD: M.depthTexture, uPx: px(M) }); this.go(this.mSmooth, this.shade[1]!, { tA: this.shade[0]!.texture, uPx: px(this.shade[0]!) }); }
    const glow = on.glow; if (glow) { this.go(this.mPick, G[0]!, { tC: M.texture, uPx: px(M) }); for (let i = 1; i < 4; i++) this.go(this.mDown, G[i]!, { tC: G[i - 1]!.texture, uPx: px(G[i - 1]!) }); for (let i = 3; i > 0; i--) this.go(this.mUp, G[i - 1]!, { tC: G[i]!.texture, uPx: px(G[i]!) }); }
    let seen = 0; if (on.rays && L.sun && L.rays > 0) { this.v.copy(L.sun).applyQuaternion(this.quat.copy(cam.quaternion).invert()); const ahead = -this.v.z, x = 0.5 + (this.v.x / Math.max(ahead, 0.01) * P[0]! - P[8]!) * 0.5, y = 0.5 + (this.v.y / Math.max(ahead, 0.01) * P[5]! - P[9]!) * 0.5, off = Math.max(Math.abs(x - 0.5), Math.abs(y - 0.5)); seen = ahead > 0.1 ? THREE.MathUtils.clamp((1.15 - off) / 0.5, 0, 1) : 0; if (seen > 0) { this.go(this.mRay, this.ray[0]!, { tC: M.texture, tD: M.depthTexture, uSunAt: [x, y], uStep: 0.105, uFirst: 1, uAspect: cam.aspect }); this.go(this.mRay, this.ray[1]!, { tC: this.ray[0]!.texture, uStep: 0.014, uFirst: 0 }); } }
    const soft = on.blur && L.blur > 0.02; if (soft) { const S = this.soft; this.mCoc.uniforms.uSharp!.value.set(L.near, L.far, L.blur); this.go(this.mCoc, S[0]!, { tC: M.texture, tD: M.depthTexture, uPx: px(M) }); this.go(this.mBlur, S[1]!, { tC: S[0]!.texture, uR: [0.016 / Math.max(cam.aspect, 0.5), 0.016] }); }
    this.mOut.uniforms.uTint!.value.set(L.tint.r, L.tint.g, L.tint.b);
    this.go(this.mOut, null, { tC: M.texture, tA: this.shade[1]!.texture, tB: G[0]!.texture, tR: this.ray[1]!.texture, tS: this.soft[1]!.texture, uAo: ao ? 1 : 0, uGlow: glow ? L.glow : 0, uRay: seen * L.rays, uSoft: soft ? 1 : 0, uFilm: L.film, uAspect: cam.aspect, uT: this.time }); r.autoClear = auto;
  }
}
