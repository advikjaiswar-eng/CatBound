import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { DETAIL_GLSL, LAYER, uDetail } from '../assets/craft';
import { AIR_GLSL, air, BURST_GLSL, LAMP_GLSL, STILL_GLSL, STILL_HALF, RAY } from './air';
import { CANDLES, candleAt, RING } from './candles';

/** Radius of the paved floor, and half the width of the square its picture covers. */
export const PAVED = 10.4, HALF = 10.6;
const NOISE = `
  float h1(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }
  float fbm(vec2 p) { float a = 0.0, w = 0.5; for (int i = 0; i < 5; i++) { a += vn(p) * w; p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.3; w *= 0.5; } return a; }`;
const full = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

/** Paints the floor once, at load: stones, wear, damp, puddles, spilt wax. Drawing it afterwards costs two texture reads. */
function paint(r: THREE.WebGLRenderer, size: number, aniso: number) {
  const target = (type: THREE.TextureDataType, mips: boolean) => { const t = new THREE.WebGLRenderTarget(size, size, { type, depthBuffer: false, generateMipmaps: mips, minFilter: mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter }); t.texture.anisotropy = mips ? aniso : 1; return t; };
  const lamps = Array.from({ length: CANDLES }, (_, i) => { const c = candleAt(i); return new THREE.Vector3(c.x, c.z, 0.5 + 0.5 * Math.sin(i * 7.7 + 1)); });
  const stones = `${NOISE}
    // Rings of cut stone round a middle one. e: metres to the nearest joint. id: which stone. c: its centre.
    void stone(vec2 p, out float e, out vec2 id, out vec2 c) {
      float R[9] = float[9](0.0, 1.32, 2.5, 3.75, 5.05, 6.3, 7.55, 8.65, 9.42), N[8] = float[8](1.0, 8.0, 13.0, 17.0, 23.0, 28.0, 33.0, 37.0);
      p += (vec2(vn(p * 1.7), vn(p * 1.7 + 31.0)) - 0.5) * 0.085; float r = length(p), a = atan(p.x, p.y) / 6.2831853 + 0.5; int k = 7; for (int i = 0; i < 8; i++) if (r < R[i + 1]) { k = i; break; }
      float n = N[k], u = a * n + float(k) * 0.37, f = floor(u); float j0 = (h1(vec2(mod(f, n), float(k))) - 0.5) * 0.42, j1 = (h1(vec2(mod(f + 1.0, n), float(k))) - 0.5) * 0.42; if (k == 0) { e = R[1] - r; id = vec2(0.0); c = vec2(0.0); return; }
      if (u < f + j0) { f -= 1.0; j1 = j0; j0 = (h1(vec2(mod(f, n), float(k))) - 0.5) * 0.42; } else if (u > f + 1.0 + j1) { f += 1.0; j0 = j1; j1 = (h1(vec2(mod(f + 1.0, n), float(k))) - 0.5) * 0.42; }
      float w = r * 6.2831853 / n; e = min(min(r - R[k], R[k + 1] - r), min((u - f - j0) * w, (f + 1.0 + j1 - u) * w)); id = vec2(mod(f, n) + 1.0, float(k)); float ca = ((f + 0.5) - float(k) * 0.37) / n * 6.2831853 - 3.14159265; c = vec2(sin(ca), cos(ca)) * (R[k] + R[k + 1]) * 0.5;
    }`;
  // First the shape of it: height, wax, wet, joint.
  const shape = target(THREE.HalfFloatType, false), q = new FullScreenQuad(new THREE.ShaderMaterial({ vertexShader: full, uniforms: { uL: { value: lamps } }, fragmentShader: `varying vec2 vUv; uniform vec3 uL[${CANDLES}]; ${stones}
    float hex(vec2 p, float s) { p = abs(p); return max(dot(p, vec2(0.8660254, 0.5)), p.y) - s; }
    void main() { vec2 p = (vUv - 0.5) * ${(HALF * 2).toFixed(1)}, id, c; float e, r = length(p); stone(p, e, id, c); float k = h1(id + 3.1), k2 = h1(id + 9.7);
      float chip = vn(p * 9.0) * 0.6 + vn(p * 23.0) * 0.4, edge = smoothstep(0.0, 0.026 + 0.05 * chip * chip, e - 0.006 - 0.034 * smoothstep(0.55, 0.85, vn(p * 5.3 + 11.0)));
      float h = edge * (0.017 + (k - 0.5) * 0.011) + dot(p - c, vec2(k - 0.5, k2 - 0.5)) * 0.020 * edge + (fbm(p * 3.1 + k * 40.0) - 0.5) * 0.015 + (chip - 0.5) * 0.0045;
      // Some stones have cracked right through.
      if (k2 > 0.62 && id.y > 0.0) { vec2 g = p - c; float an = k * 3.1, cr = abs(dot(g, vec2(cos(an), sin(an))) + (vn(p * 3.6) - 0.5) * 0.34 + (vn(p * 13.0) - 0.5) * 0.06); h -= smoothstep(0.022, 0.0, cr) * 0.018; edge *= mix(0.45, 1.0, smoothstep(0.004, 0.024, cr)); }
      // The middle stone is cut with the plan of the lantern, nearly worn away.
      float worn = smoothstep(0.30, 0.62, vn(p * 2.3 + 5.0)), cut = min(abs(hex(p, 0.86)), abs(hex(p, 0.5))); for (int i = 0; i < 3; i++) { float t = float(i) * 1.0471976 + 0.5235988; vec2 d = vec2(cos(t), sin(t)); if (hex(p, 0.86) < 0.0 && hex(p, 0.5) > 0.0) cut = min(cut, abs(dot(p, vec2(-d.y, d.x)))); } h -= smoothstep(0.034, 0.012, cut) * 0.012 * worn * step(r, 1.2);
      // Feet have dished the middle of the court. Rain finds the low places.
      float low = fbm(p * 0.34 + 13.7), lie = low + h * 3.2 + (fbm(p * 1.9 + 3.0) - 0.5) * 0.10, pool = smoothstep(0.405, 0.385, lie) * smoothstep(9.3, 8.7, r) * smoothstep(2.7, 3.9, r + (vn(p * 0.8 + 3.0) - 0.5) * 1.4);
      // Wax has run off every candle and set, some of it a long way in.
      float wax = 0.0; for (int i = 0; i < ${CANDLES}; i++) { vec3 l = uL[i]; vec2 d = normalize(l.xy); float along = ${RING.toFixed(2)} - dot(p, d), side = dot(p, vec2(-d.y, d.x)); side += (vn(vec2(along * 1.7, float(i) * 5.0)) - 0.5) * 0.34 * smoothstep(0.4, 1.6, along); float len = 1.15 + l.z * 1.75, w = mix(0.62, 0.085, smoothstep(0.35, 1.0, along)) * (0.75 + 0.5 * vn(p * 4.0)) * (along < 0.0 ? 1.0 : 1.0 - smoothstep(len * 0.72, len, along) * 0.5); float s = 1.0 - smoothstep(w * 0.72, w, abs(side)); s *= 1.0 - smoothstep(len - 0.06, len, along); wax = max(wax, s * step(-0.7, along)); float drop = length(p - d * (${RING.toFixed(2)} - len - 0.22) - vec2(-d.y, d.x) * (l.z - 0.5) * 0.4); wax = max(wax, 1.0 - smoothstep(0.05, 0.075 + l.z * 0.05, drop)); }
      h = mix(h, max(h, 0.022) + 0.014 * wax + 0.003 * vn(p * 7.0), smoothstep(0.0, 1.0, wax)); pool *= 1.0 - wax; h = mix(h, 0.010, pool); gl_FragColor = vec4(h, wax, pool, edge); }` }));
  r.setRenderTarget(shape); q.render(r);
  // Then its colour and roughness, and which way it faces.
  const common = { uShape: { value: shape.texture }, uDetail }, colour = target(THREE.UnsignedByteType, true), facing = target(THREE.UnsignedByteType, true);
  q.material = new THREE.ShaderMaterial({ vertexShader: full, uniforms: common, fragmentShader: `varying vec2 vUv; uniform sampler2D uShape; ${DETAIL_GLSL} ${stones}
    void main() { vec2 p = (vUv - 0.5) * ${(HALF * 2).toFixed(1)}, id, c; float e, r = length(p); stone(p, e, id, c); vec4 s = texture2D(uShape, vUv); float k = h1(id + 1.7), k2 = h1(id + 5.9), scan = texture(uDetail, vec3(p * 0.42, ${LAYER.rock}.0)).r - 0.5, scan2 = texture(uDetail, vec3(p * 1.35 + 0.3, ${LAYER.rock}.0)).r - 0.5;
      vec3 col = mix(mix(vec3(0.086, 0.104, 0.120), vec3(0.104, 0.107, 0.120), smoothstep(0.3, 0.7, k)), vec3(0.132, 0.127, 0.114), smoothstep(0.62, 0.95, k2)); col *= 0.70 + 0.62 * k;
      // Laid on in strokes, each stone brushed its own way.
      float an = k * 6.28; vec2 d = vec2(cos(an), sin(an)), g = p + (vec2(vn(p * 2.2), vn(p * 2.2 + 9.0)) - 0.5) * 0.3; float st = vn(vec2(dot(g, d) * 2.1, dot(g, vec2(-d.y, d.x)) * 17.0) + k * 50.0) * 0.62 + vn(vec2(dot(g, d) * 5.0, dot(g, vec2(-d.y, d.x)) * 41.0) + k2 * 50.0) * 0.38; col *= 0.74 + 0.52 * st; col = mix(col, col * vec3(0.86, 0.98, 1.10), smoothstep(0.45, 0.7, vn(p * 0.9 + 21.0)) * 0.7);
      col *= 1.0 + scan * 0.55 + scan2 * 0.5; float hi = smoothstep(0.012, 0.045, e) * (1.0 - smoothstep(0.05, 0.12, e)) * smoothstep(0.35, 0.7, vn(p * 6.0 + 2.0)); col += vec3(0.085, 0.082, 0.078) * hi * (0.5 + scan2);
      col = mix(vec3(0.046, 0.048, 0.058), col, smoothstep(0.1, 0.9, s.a)); float ash = smoothstep(0.50, 0.75, fbm(p * 0.8 + 40.0) + smoothstep(7.6, 9.6, r) * 0.24 - s.a * 0.06 + scan2 * 0.2) * (1.0 - s.b); col = mix(col, vec3(0.215, 0.215, 0.222) * (0.85 + scan2 * 0.6), ash * 0.55);
      float damp = max(smoothstep(0.50, 0.40, fbm(p * 0.34 + 13.7) + (fbm(p * 2.6) - 0.5) * 0.16), s.b); col *= mix(1.0, 0.56, damp * (1.0 - s.g)); float rough = mix(0.80 - 0.14 * st, 0.36 + 0.16 * (scan + 0.5), damp); rough = mix(rough, 0.92, ash * 0.7); rough = mix(rough, 0.05, s.b); col = mix(col, vec3(0.020, 0.024, 0.032), s.b * 0.86);
      vec3 wax = mix(vec3(0.43, 0.375, 0.285), vec3(0.32, 0.275, 0.225), smoothstep(0.35, 0.75, vn(p * 5.0))) * (0.9 + scan2 * 0.35); col = mix(col, wax, smoothstep(0.25, 0.75, s.g)); rough = mix(rough, 0.46, s.g);
      // Soot and shade against the kerb.
      col *= 1.0 - 0.62 * smoothstep(8.75, 9.5, r) * (1.0 - s.g * 0.5); gl_FragColor = vec4(sqrt(clamp(col, 0.0, 1.0)), rough); }` }); r.setRenderTarget(colour); q.render(r);
  q.material = new THREE.ShaderMaterial({ vertexShader: full, uniforms: { ...common, uPx: { value: 1 / size } }, fragmentShader: `varying vec2 vUv; uniform sampler2D uShape; uniform float uPx; ${DETAIL_GLSL} float at(vec2 o) { vec2 u = vUv + o * uPx; vec4 s = texture2D(uShape, u); vec2 p = (u - 0.5) * ${(HALF * 2).toFixed(1)}; return s.r + (texture(uDetail, vec3(p * 0.42, ${LAYER.rock}.0)).r * 0.007 + texture(uDetail, vec3(p * 1.35 + 0.3, ${LAYER.rock}.0)).r * 0.0036) * (1.0 - s.b) * (1.0 - s.g * 0.75); }
    void main() { vec4 s = texture2D(uShape, vUv); float d = uPx * ${(HALF * 2).toFixed(1)}; vec2 g = vec2(at(vec2(1, 0)) - at(vec2(-1, 0)), at(vec2(0, 1)) - at(vec2(0, -1))) / (2.0 * d); vec3 n = normalize(vec3(-g.x, 1.0, -g.y)); float ao = 0.0; for (int i = 0; i < 12; i++) { float a = float(i) * 2.4, l = sqrt((float(i) + 0.5) / 12.0) * 0.11 / d; ao += max(texture2D(uShape, vUv + vec2(cos(a), sin(a)) * l * uPx).r - s.r, 0.0); }
      gl_FragColor = vec4(n.xz * 0.5 + 0.5, max(s.b, 0.0), clamp(1.0 - ao * 6.0, 0.25, 1.0)); }` }); r.setRenderTarget(facing); q.render(r);
  r.setRenderTarget(null); q.dispose(); shape.dispose(); return { colour: colour.texture, facing: facing.texture };
}

/** Where standing stone blocks the sun, drawn once and softened with distance from whatever casts it. x: stone, y: the lantern. */
export function stillShade(r: THREE.WebGLRenderer, stone: THREE.Object3D[], lantern: THREE.Object3D[], quick: boolean) {
  const S = 2048, cam = new THREE.OrthographicCamera(-24, 24, 14, -14, 1, 110), rt = new THREE.WebGLRenderTarget(S, S, { depthTexture: new THREE.DepthTexture(S, S, THREE.UnsignedIntType) }); rt.depthTexture!.minFilter = rt.depthTexture!.magFilter = THREE.NearestFilter;
  cam.position.copy(RAY).multiplyScalar(55); cam.lookAt(0, 0, 0); cam.updateMatrixWorld(); const out = new THREE.WebGLRenderTarget(1024, 1024, { depthBuffer: false }), black = new THREE.MeshBasicMaterial({ color: 0, side: THREE.DoubleSide }), mtx = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
  const q = new FullScreenQuad(new THREE.ShaderMaterial({ vertexShader: full, transparent: true, depthTest: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: { tD: { value: rt.depthTexture }, uM: { value: mtx }, uOnly: { value: new THREE.Vector4() } }, fragmentShader: `varying vec2 vUv; uniform sampler2D tD; uniform mat4 uM; uniform vec4 uOnly;
    void main() { vec2 w = (vUv - 0.5) * ${(STILL_HALF * 2).toFixed(1)}; vec3 c = (uM * vec4(w.x, 0.0, w.y, 1.0)).xyz * 0.5 + 0.5; float gap = 0.0, n = 0.0; vec2 k = vec2(1.0 / 48.0, 1.0 / 28.0); if (any(greaterThan(abs(c.xy - 0.5), vec2(0.5)))) { gl_FragColor = uOnly; return; }
      for (int i = 0; i < 24; i++) { float a = float(i) * 2.399963, l = sqrt((float(i) + 0.5) / 24.0) * 0.5, z = texture2D(tD, c.xy + vec2(cos(a), sin(a)) * l * k).x; if (z < c.z - 0.0008) { gap += (c.z - z) * 109.0; n += 1.0; } }
      float s = 1.0; if (n > 0.0) { float rad = clamp(gap / n * 0.021, 0.035, 0.6); s = 0.0; for (int i = 0; i < ${quick ? 24 : 64}; i++) { float a = float(i) * 2.399963, l = sqrt((float(i) + 0.5) / ${quick ? 24 : 64}.0) * rad; s += step(c.z - 0.0008, texture2D(tD, c.xy + vec2(cos(a), sin(a)) * l * k).x); } s /= ${quick ? 24 : 64}.0; } gl_FragColor = uOnly * s; }` }));
  r.setRenderTarget(out); r.setClearColor(0, 1); r.clear(); const auto = r.autoClear, shadow = r.shadowMap.enabled; r.shadowMap.enabled = false;
  for (const [i, list] of [stone, lantern].entries()) { const s = new THREE.Scene(); s.overrideMaterial = black; const homes = list.map((o) => o.parent); s.add(...list); r.autoClear = true; r.setRenderTarget(rt); r.render(s, cam); list.forEach((o, k) => homes[k]?.add(o)); (q.material as THREE.ShaderMaterial).uniforms.uOnly!.value.set(i ? 0 : 1, i ? 1 : 0, 0, 0); r.autoClear = false; r.setRenderTarget(out); q.render(r); }
  r.autoClear = auto; r.shadowMap.enabled = shadow; r.setRenderTarget(null); q.dispose(); rt.dispose(); air.uStill.value = out.texture;
}

/** The floor of the court. Its own short shader, because it fills more of the screen than everything else together. */
export function floor(r: THREE.WebGLRenderer, size: number, aniso: number, strip: THREE.Texture) {
  const tex = paint(r, size, aniso), who = { value: [new THREE.Vector4(0, 0, 0.3, 1.2), new THREE.Vector4(0, 0, 0.42, 2.2)] };
  const m = new THREE.ShaderMaterial({ lights: true, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights), ...air, tA: { value: tex.colour }, tB: { value: tex.facing }, uStrip: { value: strip }, uWho: who, uTime: { value: 0 } },
    vertexShader: `#include <common>
      #include <shadowmap_pars_vertex>
      varying vec3 vP; varying vec3 vAir; void main() { vec4 worldPosition = modelMatrix * vec4(position, 1.0); vP = worldPosition.xyz; vec3 transformedNormal = normalMatrix * vec3(0.0, 1.0, 0.0); vAir = vP - cameraPosition; gl_Position = projectionMatrix * viewMatrix * worldPosition;
      #include <shadowmap_vertex>
      }`,
    fragmentShader: `#include <common>
      #include <lights_pars_begin>
      #include <shadowmap_pars_fragment>
      #include <shadowmask_pars_fragment>
      ${AIR_GLSL} ${LAMP_GLSL} ${STILL_GLSL} ${BURST_GLSL}
      uniform sampler2D tA, tB, uStrip; uniform samplerCube uAround; uniform vec4 uWho[2]; uniform float uTime; varying vec3 vP;
      void main() {
        vec2 uv = vP.xz / ${(HALF * 2).toFixed(1)} + 0.5; vec4 A = texture2D(tA, uv), B = texture2D(tB, uv); vec3 alb = A.rgb * A.rgb; float rough = A.a, wet = B.z; vec2 q = B.xy * 2.0 - 1.0;
        // The wind just touches the puddles.
        vec2 w = vP.xz * 5.0 - uWind.zw * 1.4; q += wet * vec2(sin(w.x * 2.1 + w.y * 1.3) + sin(w.y * 3.7 - w.x * 0.8 + 1.0), cos(w.y * 2.3 - w.x) + sin(w.x * 3.1 + w.y * 2.2)) * 0.0045 * length(uWind.xy); vec3 n = vec3(q.x, sqrt(max(1.0 - dot(q, q), 0.05)), q.y);
        vec3 d = normalize(vAir), R = reflect(d, n); R.y = abs(R.y); float nv = clamp(-dot(n, d), 0.0, 1.0); vec2 st = stillAt(vP);
        float sun = getShadowMask() * st.x * mix(0.62, 1.0, st.y); vec3 sunC = directionalLights[0].color, L = uRay, H = normalize(L - d); float nl = max(dot(n, L), 0.0), nh = max(dot(n, H), 0.0), a2 = max(rough * rough, 0.004); a2 *= a2; float g = nh * nh * (a2 - 1.0) + 1.0, spec = a2 / (3.14159 * g * g) * 0.25 / max(mix(nl * nv, 1.0, rough * rough * 0.5 + 0.02), 0.02);
        float fr = 0.04 + 0.96 * pow(1.0 - nv, 5.0) * (1.0 - rough * 0.82); fr = max(fr, wet * 0.30);
        // The stone round the two of them is a little lighter than the rest, so they always stand against something.
        vec2 mid = (uWho[0].xy + uWho[1].xy) * 0.5; float pool = dot(vP.xz - mid, vP.xz - mid), stage = 0.86 + (1.25 - 0.55 * uWarm) * exp(-pool * 0.05);
        vec3 c = alb * (sunC * nl * sun * 0.3183 * 3.14159 * 0.32 + (hemisphereLights[0].skyColor * 0.62 + vec3(0.050, 0.068, 0.090)) * B.w * stage) + sunC * min(spec, 5.0) * fr * nl * sun * 0.8;
        // What stands round the court, found by following the mirrored ray out to the arches.
        float ra = max(dot(R.xz, R.xz), 1e-4), rb = dot(vP.xz, R.xz), t = (-rb + sqrt(max(rb * rb - ra * (dot(vP.xz, vP.xz) - 256.0), 0.0))) / ra; vec3 hit = vP + R * min(t, 60.0) - vec3(0.0, 1.4, 0.0); vec3 env = textureLod(uAround, normalize(hit), rough * 5.0).rgb;
        // The two of them darken the wet stone under them.
        for (int i = 0; i < 2; i++) { vec2 o = uWho[i].xy - vP.xz; float tt = dot(o, R.xz) / ra; vec2 z = R.xz * tt - o; float y = R.y * tt, in1 = smoothstep(uWho[i].z * (1.15 + rough), uWho[i].z * (0.75 - rough * 0.4), length(z)) * step(0.0, tt) * (1.0 - smoothstep(uWho[i].w * (0.8 - rough * 0.3), uWho[i].w * (1.05 + rough), y)); env *= 1.0 - 0.86 * in1; }
        c += env * fr * 1.25 * B.w;
        // Candles: their light on the stone, and each flame standing in the wet.
        if (uWarm > 0.0005) {
          c += uGold * lampOn(vP, n) * (alb * 1.55 + fr * 0.06) * B.w; float tc = (-rb + sqrt(max(rb * rb - ra * (dot(vP.xz, vP.xz) - ${(RING * RING).toFixed(3)}), 0.0))) / ra; vec3 hc = vP + R * tc; float an = (atan(hc.x, hc.z) / 6.2831853 + 1.0) * ${CANDLES}.0 - 0.5, ix = floor(an + 0.5), off = (an - ix) * ${((RING * Math.PI * 2) / CANDLES).toFixed(3)}; vec4 fl = texelFetch(uStrip, ivec2(int(mod(ix, ${CANDLES}.0)), 0), 0);
          float wx = 0.075 + rough * 0.75 + tc * 0.004, wy = 0.17 + rough * 2.3; c += vec3(9.0, 3.7, 0.95) * fl.r * exp(-off * off / (wx * wx) - (hc.y - fl.g - 0.18) * (hc.y - fl.g - 0.18) / (wy * wy)) * (0.0125 / (wx * wy + 0.0125)) * fr * 2.4; }
        // A blow lights the floor for a moment, throws both their shadows across it, and stands in the wet.
        for (int i = 0; i < 2; i++) if (uFx[i].w > 0.002) {
          vec3 l = uFx[i].xyz - vP; float d2 = dot(l, l), dl = sqrt(d2), dark = 1.0; for (int j = 0; j < 2; j++) { vec2 e = l.xz; float k = clamp(dot(uWho[j].xy - vP.xz, e) / max(dot(e, e), 1e-3), 0.0, 1.0), away = length(vP.xz + e * k - uWho[j].xy), rad = uWho[j].z, soft = 0.05 + 0.16 * k * length(e); dark *= 1.0 - 0.9 * smoothstep(rad + soft, max(rad - soft, 0.0), away) * step(0.03, k) * smoothstep(uWho[j].w + 0.1, uWho[j].w - 0.1, l.y * k); }
          vec3 on = uFxC[i] * uFx[i].w * dark * smoothstep(6.0, 0.5, dl); c += on * max(dot(n, l) / dl + 0.05, 0.0) / (0.20 + d2) * alb * 1.7; c += on * pow(max(dot(R, l / dl), 0.0), mix(260.0, 9.0, sqrt(rough))) * fr * mix(2.6, 0.5, rough); }
        gl_FragColor = vec4(airy(min(c, vec3(2.4))), 1.0);
      }` });
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(PAVED, 96).rotateX(-Math.PI / 2), m); mesh.receiveShadow = true; return { mesh, who: who.value, m };
}
