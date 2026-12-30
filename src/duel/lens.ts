import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { SUN } from './air';

export type Quality = 'low' | 'medium' | 'high';
/** `tall`: the most lines drawn before stretching to the screen. */
export const TIERS: Record<Quality, { tall: number; msaa: number; ao: number; shafts: boolean; warp: boolean; shadow: number; fur: number; ash: number; floor: number; aniso: number }> = {
  low: { tall: 540, msaa: 0, ao: 0, shafts: false, warp: false, shadow: 1024, fur: 2, ash: 120, floor: 1024, aniso: 2 },
  medium: { tall: 720, msaa: 0, ao: 7, shafts: true, warp: false, shadow: 1024, fur: 3, ash: 260, floor: 2048, aniso: 4 },
  high: { tall: 4320, msaa: 4, ao: 14, shafts: true, warp: true, shadow: 2048, fur: 7, ash: 420, floor: 2048, aniso: 8 },
};
const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', HEAD = 'varying vec2 vUv; float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }';
const pass = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>, more: Partial<THREE.ShaderMaterialParameters> = {}) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: HEAD + fragmentShader, uniforms, depthTest: false, depthWrite: false, ...more });
const target = (w: number, h: number, type: THREE.TextureDataType = THREE.HalfFloatType) => new THREE.WebGLRenderTarget(Math.max(1, w), Math.max(1, h), { type, depthBuffer: false });

/**
 * From the lit scene to the screen. The scene is kept in full brightness, shaded in its corners at half size, given glow from true
 * light sources only, then toned, graded and smoothed at the edges on its way up to screen size.
 */
export class Lens {
  quality: Quality = 'medium'; scale = 1; /** Switches for measuring what each part costs. */ back = 0.6; readonly on = { ao: true, bloom: true, shafts: true, smooth: true }; private w = 0; private h = 0; private dpr = 1;
  private main!: THREE.WebGLRenderTarget; private shade!: THREE.WebGLRenderTarget[]; private glow!: THREE.WebGLRenderTarget[]; private ray!: THREE.WebGLRenderTarget[]; private done!: THREE.WebGLRenderTarget; private readonly q = new FullScreenQuad();
  private readonly mAo: THREE.ShaderMaterial; private readonly mBlur: THREE.ShaderMaterial; private readonly mPick: THREE.ShaderMaterial; private readonly mDown: THREE.ShaderMaterial; private readonly mUp: THREE.ShaderMaterial; private readonly mRay: THREE.ShaderMaterial; private readonly mTone: THREE.ShaderMaterial; private readonly mOut: THREE.ShaderMaterial; private readonly v = new THREE.Vector3();
  constructor(private readonly r: THREE.WebGLRenderer, private readonly scene: THREE.Scene, private readonly cam: THREE.PerspectiveCamera, uWarm: { value: number }, private readonly warp: THREE.Scene) {
    const t = () => ({ value: null as THREE.Texture | null }), v2 = () => ({ value: new THREE.Vector2() }), clip = { value: new THREE.Vector2(cam.near, cam.far) }, proj = v2();
    const depth = 'uniform sampler2D tD; uniform vec2 uClip; float far(vec2 u) { return uClip.x * uClip.y / (uClip.y - texture2D(tD, u).x * (uClip.y - uClip.x)); }';
    this.mAo = pass(`${depth} uniform vec2 uPx, uProj; vec3 at(vec2 u) { float d = far(u); return vec3((u * 2.0 - 1.0) * uProj * d, d); }
      void main() { vec3 p = at(vUv); if (p.z > 34.0) { gl_FragColor = vec4(1.0, p.z / 64.0, 0.0, 1.0); return; } vec3 l = p - at(vUv - vec2(uPx.x, 0.0)), r = at(vUv + vec2(uPx.x, 0.0)) - p, d = p - at(vUv - vec2(0.0, uPx.y)), u = at(vUv + vec2(0.0, uPx.y)) - p;
        vec3 n = normalize(cross(abs(d.z) < abs(u.z) ? d : u, abs(l.z) < abs(r.z) ? l : r)); if (dot(n, p) > 0.0) n = -n; float R = 0.52, s = min(R / (p.z * uProj.y) * 0.5, 0.16), a0 = ign(gl_FragCoord.xy) * 6.2831853, sum = 0.0;
        for (int i = 0; i < TAPS; i++) { float k = (float(i) + 0.5) / float(TAPS), a = a0 + float(i) * 2.399963; vec3 v = at(vUv + vec2(cos(a) * uProj.y / uProj.x, sin(a)) * s * mix(0.12, 1.0, k)) - p; float dd = dot(v, v); sum += max(dot(v, n) - 0.012 * p.z * 0.35 - 0.008, 0.0) / (dd + 0.02) * max(1.0 - dd / (R * R), 0.0); }
        gl_FragColor = vec4(clamp(1.0 - sum / float(TAPS) * 1.25, 0.0, 1.0), p.z / 64.0, 0.0, 1.0); }`, { tD: t(), uClip: clip, uPx: v2(), uProj: proj }, { defines: { TAPS: 7 } });
    this.mBlur = pass('uniform sampler2D tA; uniform vec2 uPx; void main() { vec2 c = texture2D(tA, vUv).rg; float s = c.x, w = 1.0; for (int i = 0; i < 8; i++) { vec2 o = vec2(float(i % 4) - 1.5, float(i / 4) * 2.0 - 1.0 + (i % 2 == 0 ? 0.5 : -0.5)); vec2 q = texture2D(tA, vUv + o * uPx).rg; float k = max(0.0, 1.0 - abs(q.y - c.y) * 220.0 / (1.0 + c.y * 30.0)); s += q.x * k; w += k; } gl_FragColor = vec4(s / w, c.y, 0.0, 1.0); }', { tA: t(), uPx: v2() });
    // Nothing that is merely lit can reach 2.4, so this picks out flames, sparks and the sun, and nothing else.
    this.mPick = pass(`uniform sampler2D tC; uniform vec2 uPx; void main() { vec3 s = vec3(0.0); float w = 0.0, a = 0.0; for (int i = 0; i < 4; i++) { vec4 q = texture2D(tC, vUv + (vec2(float(i % 2), float(i / 2)) * 2.0 - 1.0) * uPx); vec3 c = q.rgb; a += q.a; float m = max(c.r, max(c.g, c.b)), k = 1.0 / (1.0 + m); s += c * smoothstep(2.6, 3.4, m) * k; w += k; } gl_FragColor = vec4(min(s / w, vec3(14.0)), a * 0.25); }`, { tC: t(), uPx: v2() });
    this.mDown = pass('uniform sampler2D tC; uniform vec2 uPx; void main() { gl_FragColor = (texture2D(tC, vUv + uPx * vec2(-1.0, -1.0)) + texture2D(tC, vUv + uPx * vec2(1.0, -1.0)) + texture2D(tC, vUv + uPx * vec2(-1.0, 1.0)) + texture2D(tC, vUv + uPx)) * 0.25; }', { tC: t(), uPx: v2() });
    this.mUp = pass('uniform sampler2D tC; uniform vec2 uPx; uniform float uK; void main() { vec4 s = texture2D(tC, vUv) * 0.25; s += (texture2D(tC, vUv + vec2(uPx.x, 0.0)) + texture2D(tC, vUv - vec2(uPx.x, 0.0)) + texture2D(tC, vUv + vec2(0.0, uPx.y)) + texture2D(tC, vUv - vec2(0.0, uPx.y))) * 0.125; s += (texture2D(tC, vUv + uPx) + texture2D(tC, vUv - uPx) + texture2D(tC, vUv + vec2(uPx.x, -uPx.y)) + texture2D(tC, vUv + vec2(-uPx.x, uPx.y))) * 0.0625; gl_FragColor = vec4(s.rgb * uK, s.a); }', { tC: t(), uPx: v2(), uK: { value: 1 } }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.ConstantAlphaFactor, blendAlpha: 0.12, transparent: true });
    // The sky near the sun, dragged outwards. Whatever stands in front of it leaves a dark lane.
    this.mRay = pass('uniform sampler2D tC, tD; uniform vec2 uSunAt; uniform float uStep; uniform float uFirst; uniform float uAspect; void main() { vec2 d = (uSunAt - vUv); float s = 0.0, w = 0.0; for (int i = 0; i < 8; i++) { float k = float(i) * uStep, f = 1.0 - k * 0.55; vec2 u = vUv + d * k; float m = uFirst > 0.5 ? (texture2D(tD, u).x >= 1.0 ? min(dot(texture2D(tC, u).rgb, vec3(0.4, 0.5, 0.1)), 2.4) : 0.0) * smoothstep(0.55, 0.05, length((u - uSunAt) * vec2(uAspect, 1.0))) : texture2D(tC, u).r; s += m * f; w += f; } gl_FragColor = vec4(s / w, 0.0, 0.0, 1.0); }', { tC: t(), tD: t(), uSunAt: v2(), uStep: { value: 0.1 }, uFirst: { value: 1 }, uAspect: { value: 1.7 } });
    this.mTone = pass(`uniform sampler2D tC, tA, tB, tR, tW; uniform float uWarm, uRay, uBack, uBloom, uAoOn, uAspect;
      vec3 film(vec3 x) { x *= 1.36; return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
      void main() {
        #ifdef WARP
        vec2 at = vUv + texture2D(tW, vUv).rg;
        #else
        vec2 at = vUv;
        #endif
        vec4 q = texture2D(tC, at), b = texture2D(tB, vUv); vec3 c = max(q.rgb, 0.0); float ao = mix(1.0, texture2D(tA, vUv).r, uAoOn), l0 = dot(c, vec3(0.3, 0.6, 0.1)); ao = mix(ao, 1.0, smoothstep(0.5, 1.8, l0)); c *= mix(vec3(0.16, 0.15, 0.22), vec3(1.0), ao);
        // A little haze hangs behind the fighters, so a dark body always has something paler to stand against. It never lies over them.
        float back = smoothstep(0.0, 1.05, b.a * 0.72) * (1.0 - smoothstep(0.0, 0.35, q.a)); vec3 haze = mix(vec3(0.092, 0.112, 0.145), vec3(0.200, 0.130, 0.074), uWarm); c += max(haze - c, 0.0) * back * uBack;
        c += b.rgb * uBloom; float ray = texture2D(tR, vUv).r; c += vec3(1.0, 0.40, 0.13) * ray * uRay * (1.0 - 0.85 * smoothstep(0.0, 0.4, q.a));
        // Off to one side is a little darker, unevenly, like the edge of a wash.
        vec2 e = (vUv - vec2(0.5, 0.52)) * vec2(min(uAspect, 1.9) / 1.78, 1.0); float v = dot(e, e); c *= 1.0 - 0.52 * smoothstep(0.10, 0.62, v + 0.03 * sin(vUv.x * 9.0) * sin(vUv.y * 7.0 + 1.0));
        c = film(c); float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); vec3 cold = vec3(0.93, 1.0, 1.10), gold = vec3(1.06, 1.0, 0.90); c = mix(vec3(l), c, 1.02); c *= mix(mix(cold, gold, smoothstep(0.12, 0.6, l)), mix(vec3(1.03, 0.98, 0.98), vec3(1.07, 1.0, 0.86), smoothstep(0.05, 0.5, l)), uWarm); c += vec3(0.006, 0.007, 0.013) * (1.0 - l);
        c = pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2)); c = mix(c, c * c * (3.0 - 2.0 * c), 0.16); c += (ign(gl_FragCoord.xy) - 0.5) / 255.0; gl_FragColor = vec4(c, dot(c, vec3(0.299, 0.587, 0.114))); }`, { tC: t(), tA: t(), tB: t(), tR: t(), tW: t(), uWarm, uRay: { value: 0 }, uBack: { value: 0.6 }, uBloom: { value: 1 }, uAoOn: { value: 1 }, uAspect: { value: 1.78 } });
    // Edges found by brightness and blended along their length, while stretching to the screen.
    this.mOut = pass(`uniform sampler2D tC; uniform vec2 uPx; uniform float uOn; void main() { vec4 m = texture2D(tC, vUv); if (uOn < 0.5) { gl_FragColor = vec4(m.rgb, 1.0); return; } float a = texture2D(tC, vUv + uPx * vec2(-0.5, -0.5)).a, b = texture2D(tC, vUv + uPx * vec2(0.5, -0.5)).a, c = texture2D(tC, vUv + uPx * vec2(-0.5, 0.5)).a, d = texture2D(tC, vUv + uPx * vec2(0.5, 0.5)).a; float lo = min(m.a, min(min(a, b), min(c, d))), hi = max(m.a, max(max(a, b), max(c, d)));
        if (hi - lo < max(0.030, hi * 0.085)) { vec3 s = (texture2D(tC, vUv + vec2(uPx.x, 0.0)).rgb + texture2D(tC, vUv - vec2(uPx.x, 0.0)).rgb + texture2D(tC, vUv + vec2(0.0, uPx.y)).rgb + texture2D(tC, vUv - vec2(0.0, uPx.y)).rgb) * 0.25; gl_FragColor = vec4(m.rgb + clamp((m.rgb - s) * 0.30, -0.03, 0.03), 1.0); return; }
        vec2 g = vec2(-((a + b) - (c + d)), (a + c) - (b + d)); float k = 1.0 / (min(abs(g.x), abs(g.y)) + max((a + b + c + d) * 0.03125, 0.0078125)); g = clamp(g * k, -8.0, 8.0) * uPx;
        vec3 r1 = 0.5 * (texture2D(tC, vUv + g * (1.0 / 3.0 - 0.5)).rgb + texture2D(tC, vUv + g * (2.0 / 3.0 - 0.5)).rgb), r2 = r1 * 0.5 + 0.25 * (texture2D(tC, vUv - g * 0.5).rgb + texture2D(tC, vUv + g * 0.5).rgb); float l = dot(r2, vec3(0.299, 0.587, 0.114)); gl_FragColor = vec4(l < lo || l > hi ? r1 : r2, 1.0); }`, { tC: t(), uPx: v2(), uOn: { value: 1 } });
  }
  /** Lines actually drawn. */ get lines() { return this.main.height; }
  /** The size of the picture before it is stretched, and how far away each half-pixel of the last one was, if that was worked out. */ get dots() { return this.v3.set(this.main.width, this.main.height); } get deep() { return TIERS[this.quality].ao > 0 && this.on.ao ? this.shade[0]!.texture : null; }
  /** Things that bend the air, drawn small and never seen themselves. High only. */ private bend: THREE.WebGLRenderTarget | null = null; private readonly v3 = new THREE.Vector2();
  size(w: number, h: number, dpr: number) {
    this.w = w; this.h = h; this.dpr = dpr; const T = TIERS[this.quality], outH = Math.round(h * dpr), s = Math.min(1, T.tall / outH) * this.scale, W = Math.round(w * dpr * s), H = Math.round(outH * s), r = this.r; r.setPixelRatio(dpr); r.setSize(w, h, false);
    this.drop(); this.main = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: T.msaa, depthTexture: new THREE.DepthTexture(W, H, THREE.UnsignedIntType) }); this.main.depthTexture!.minFilter = this.main.depthTexture!.magFilter = THREE.NearestFilter;
    const half = (k: number) => [Math.ceil(W / k), Math.ceil(H / k)] as const; this.shade = [target(...half(2)), target(...half(2))]; this.glow = [4, 8, 16, 32].map((k) => target(...half(k))); this.ray = [target(...half(4)), target(...half(4))]; this.done = target(W, H, THREE.UnsignedByteType);
    this.bend = T.warp ? target(...half(3)) : null; if (T.warp !== ('WARP' in (this.mTone.defines ?? {}))) { this.mTone.defines = T.warp ? { WARP: 1 } : {}; this.mTone.needsUpdate = true; }
    if (this.mAo.defines!.TAPS !== Math.max(T.ao, 1)) { this.mAo.defines!.TAPS = Math.max(T.ao, 1); this.mAo.needsUpdate = true; }
  }
  private drop() { this.bend?.dispose(); if (this.main) for (const t of [this.main, this.done, ...this.shade, ...this.glow, ...this.ray]) { t.depthTexture?.dispose(); t.dispose(); } }
  again() { this.size(this.w, this.h, this.dpr); }
  private go(m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null, u: Record<string, unknown>) { for (const [k, v] of Object.entries(u)) m.uniforms[k]!.value = v; this.q.material = m; this.r.setRenderTarget(to); this.q.render(this.r); }
  render() {
    const { r, cam, main: M } = this, T = TIERS[this.quality], px = (t: THREE.WebGLRenderTarget, k = 1) => this.v2.set(k / t.width, k / t.height), auto = r.autoClear; r.autoClear = true; r.setClearColor(0, 1); r.setRenderTarget(M); r.render(this.scene, cam); r.autoClear = false;
    const ao = T.ao > 0 && this.on.ao; if (ao) { const ty = Math.tan((cam.fov * Math.PI) / 360) / cam.zoom; this.mAo.uniforms.uProj!.value.set(ty * cam.aspect, ty); this.mAo.uniforms.uClip!.value.set(cam.near, cam.far); this.go(this.mAo, this.shade[0]!, { tD: M.depthTexture, uPx: px(M, 1).clone() }); this.go(this.mBlur, this.shade[1]!, { tA: this.shade[0]!.texture, uPx: px(this.shade[0]!) }); }
    const G = this.glow, bloom = this.on.bloom; this.v.copy(SUN).applyQuaternion(this.q4.copy(cam.quaternion).invert()); const ahead = -this.v.z, sx = 0.5 + (this.v.x / Math.max(ahead, 0.01)) * 0.5 * cam.projectionMatrix.elements[0]!, sy = 0.5 + (this.v.y / Math.max(ahead, 0.01)) * 0.5 * cam.projectionMatrix.elements[5]!, off = Math.max(Math.abs(sx - 0.5), Math.abs(sy - 0.5)), seen = ahead > 0.1 ? Math.max(0, Math.min(1, (0.95 - off) / 0.4)) : 0, shafts = T.shafts && this.on.shafts && seen > 0;
    if (bloom || shafts) this.go(this.mPick, G[0]!, { tC: M.texture, uPx: px(M, 1) });
    if (shafts) { this.mRay.uniforms.uSunAt!.value.set(sx, sy); this.go(this.mRay, this.ray[0]!, { tC: M.texture, tD: M.depthTexture, uStep: 0.105, uFirst: 1, uAspect: cam.aspect }); this.go(this.mRay, this.ray[1]!, { tC: this.ray[0]!.texture, uStep: 0.014, uFirst: 0 }); }
    if (bloom) { for (let i = 1; i < 4; i++) this.go(this.mDown, G[i]!, { tC: G[i - 1]!.texture, uPx: px(G[i - 1]!) }); for (let i = 3; i > 0; i--) this.go(this.mUp, G[i - 1]!, { tC: G[i]!.texture, uPx: px(G[i]!), uK: 0.62 }); }
    if (this.bend) { r.setRenderTarget(this.bend); r.setClearColor(0, 0); r.clear(); if (this.warp.children.some((c) => c.visible)) r.render(this.warp, cam); this.mTone.uniforms.tW!.value = this.bend.texture; }
    this.go(this.mTone, this.done, { tC: M.texture, tA: this.shade[1]!.texture, tB: G[0]!.texture, tR: this.ray[1]!.texture, uAoOn: ao ? 1 : 0, uBloom: bloom ? 0.34 : 0, uBack: bloom ? this.back : 0, uRay: shafts ? seen * 0.50 : 0, uAspect: cam.aspect }); this.go(this.mOut, null, { tC: this.done.texture, uPx: px(this.done), uOn: this.on.smooth ? 1 : 0 }); r.autoClear = auto;
  }
  private readonly v2 = new THREE.Vector2(); private readonly q4 = new THREE.Quaternion();
}
