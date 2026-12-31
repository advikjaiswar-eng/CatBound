import * as THREE from 'three';
import { gust, valueNoise } from '../world/terrain';

const D = Math.PI / 180, dir = (az: number, el: number) => new THREE.Vector3(Math.sin(az * D) * Math.cos(el * D), Math.sin(el * D), Math.cos(az * D) * Math.cos(el * D));
/** Where the sun is drawn, and where its light comes from. The light is steeper than the disc, or every shadow would cross the whole court. */
export const SUN = dir(20, 4.6), RAY = dir(25, 17), MOON = dir(203, 9);
/** Half the width of the square of ground each map covers, in metres. */
export const LAMP_HALF = 14, STILL_HALF = 21;

const blank = (v: number) => { const t = new THREE.DataTexture(new Uint8Array([v, v, v, 255]), 1, 1); t.needsUpdate = true; return t; };
/** Everything the air does to a surface. Every material in the court reads these same values. */
export const air = {
  uSun: { value: SUN }, uRay: { value: RAY }, uMoon: { value: MOON },
  /** 0 when no candle burns, 1 when all of them do. */ uWarm: { value: 0 },
  /** Wind across the court now (x, z), and how far it has carried things so far (z, w). */ uWind: { value: new THREE.Vector4() },
  /** Candlelight on the ground: how much, and from which side. */ uLamp: { value: blank(0) as THREE.Texture },
  /** Where the arches and the lantern block the sun. Worked out once. */ uStill: { value: blank(255) as THREE.Texture },
  /** The court seen from its middle, for reflections. Drawn once. */ uAround: { value: null as THREE.CubeTexture | null },
  uGold: { value: new THREE.Color(1.0, 0.47, 0.135) },
  /** Two brief lights thrown by a blow: where, and how strong. A strength of 0 costs nothing. */ uFx: { value: [new THREE.Vector4(0, -9, 0, 0), new THREE.Vector4(0, -9, 0, 0)] }, uFxC: { value: [new THREE.Color(), new THREE.Color()] },
  /** Light from the great lamp going out over the sea: how far it has got, how strong, and how much ash is over it. */ uPour: { value: new THREE.Vector3() },
  /** Air drawn towards a weapon before it strikes: where, and how hard. */ uPull: { value: new THREE.Vector4() },
  /** Air thrown outwards by a blow: x, z, frames since, how hard. */ uBlast: { value: new THREE.Vector4(0, 0, 999, 0) },
};
/** One wind. Cloth, chains, flames, ash and mist all ask this. */
export const wind = {
  x: 0, z: 0, k: 0,
  update(dt: number, t: number) { const a = 1.15 + (valueNoise(t * 0.06, 9) - 0.5) * 1.2; this.k = 0.22 + 0.78 * gust(t); this.x = Math.sin(a) * this.k; this.z = Math.cos(a) * this.k; const w = air.uWind.value; w.x = this.x; w.y = this.z; w.z += this.x * dt; w.w += this.z * dt; },
};

/** What a weapon is doing to the air at one spot, in the same units as the wind. Cloth asks here; flames and ash ask the same question in STIR_GLSL. */
export function stirAt(x: number, z: number, out: { x: number; z: number }) {
  const b = air.uBlast.value, p = air.uPull.value, dx = x - b.x, dz = z - b.y, d = Math.hypot(dx, dz) || 1e-3, a = b.z - d * 1.6, k = a > 0 ? (b.w * 2.4 * Math.min(1, a / 1.5) * Math.exp(-a / 8)) / (1 + d * 0.35) : 0, px = p.x - x, pz = p.z - z, q = Math.hypot(px, pz) || 1e-3, g = (p.w * 1.1 * Math.min(1, q)) / (1 + q * 0.5);
  out.x = (dx / d) * k + (px / q) * g; out.z = (dz / d) * k + (pz / q) * g; return out;
}
export const STIR_GLSL = `
  uniform vec4 uPull, uBlast;
  vec2 stirAt(vec2 p) { vec2 o = p - uBlast.xy, q = uPull.xz - p; float d = max(length(o), 1e-3), a = uBlast.z - d * 1.6, l = max(length(q), 1e-3); return o / d * (a > 0.0 ? uBlast.w * 2.4 * min(1.0, a / 1.5) * exp(-a / 8.0) / (1.0 + d * 0.35) : 0.0) + q / l * uPull.w * 1.1 * min(1.0, l) / (1.0 + l * 0.5); }`;
/** Light from a blow, for a surface facing n. Skipped entirely while nothing is lit. */
export const BURST_GLSL = `
  uniform vec4 uFx[2]; uniform vec3 uFxC[2];
  vec3 burstOn(vec3 p, vec3 n) { vec3 s = vec3(0.0); for (int i = 0; i < 2; i++) if (uFx[i].w > 0.002) { vec3 l = uFx[i].xyz - p; float d2 = dot(l, l), d = sqrt(d2); s += uFxC[i] * uFx[i].w * max(dot(n, l) / max(d, 0.05) + 0.12, 0.0) * smoothstep(6.0, 0.5, d) / (0.20 + d2); } return s; }`;

export const SKY_GLSL = `
  uniform vec3 uSun, uRay, uMoon, uGold; uniform float uWarm; uniform vec4 uWind;
  // The colour of the air in a direction. soft 0 is the sky itself, soft 1 is that part of the sky smeared wide.
  vec3 skyAt(vec3 d, float soft) {
    float h = d.y, fl = max(length(d.xz), 1e-3), az = 0.5 + 0.5 * dot(d.xz, uSun.xz) / (fl * length(uSun.xz)), s = max(dot(d, uSun), 0.0), m = max(dot(d, uMoon), 0.0), a3 = az * az * az;
    vec3 c = mix(vec3(0.074, 0.112, 0.178), vec3(0.010, 0.017, 0.046), smoothstep(-0.05 - soft * 0.3, 0.40 + soft * 0.5, h));
    c = mix(c, vec3(0.082, 0.056, 0.080), a3 * exp(-abs(h - 0.11) * mix(8.0, 3.0, soft)) * 0.75);
    c += vec3(0.58, 0.150, 0.040) * a3 * az * az * az * exp(-max(h, 0.0) * mix(17.0, 6.0, soft)) * mix(0.66, 0.20, soft);
    c += vec3(1.15, 0.345, 0.075) * pow(s, mix(90.0, 14.0, soft)) * mix(0.55, 0.17, soft);
    c += vec3(0.070, 0.102, 0.135) * pow(m, mix(24.0, 5.0, soft)) * mix(1.0, 0.6, soft);
    return c;
  }`;
export const AIR_GLSL = `${SKY_GLSL}
  varying vec3 vAir;
  float bank(float y0, float dy, float t, float dens, float fall) { float k = clamp(dy * fall, -9.0, 24.0); return dens * exp(-max(y0 * fall, -7.0)) * t * (abs(k) < 0.002 ? 1.0 : (1.0 - exp(-k)) / k); }
  // Two layers: a deep bank of sea mist under the cliff, and a thin haze lying over the stones.
  float thick(vec3 v) { float t = length(v), y = cameraPosition.y; return 1.0 - exp(-bank(y + 7.0, v.y, t, 0.050, 0.42) - bank(y, v.y, max(t - 7.0, 0.0), 0.0150, 0.30) - max(t - 14.0, 0.0) * 0.0105); }
  vec3 mist(vec3 v) { vec3 d = normalize(v); d.y = max(d.y, 0.0) * 0.6 + 0.03; vec3 c = skyAt(normalize(d), 0.5); return mix(c, c * vec3(1.14, 1.0, 0.86), uWarm) * 0.62; }
  vec3 airy(vec3 c) { return mix(c, mist(vAir), thick(vAir)); }`;
export const LAMP_GLSL = `
  uniform sampler2D uLamp;
  // Candlelight arriving at a place, for a surface facing n.
  float lampOn(vec3 p, vec3 n) { vec3 l = texture2D(uLamp, p.xz / ${(LAMP_HALF * 2).toFixed(1)} + 0.5).rgb; return (l.r * (0.34 + 0.16 * n.y) + 0.72 * max(dot(n.xz, l.gb), 0.0)) * exp(-max(p.y - 1.6, 0.0) * 0.42); }`;
export const STILL_GLSL = `
  uniform sampler2D uStill;
  vec2 stillAt(vec3 p) { vec2 u = (p.xz - uRay.xz * p.y / uRay.y) / ${(STILL_HALF * 2).toFixed(1)} + 0.5; return any(greaterThan(abs(u - 0.5), vec2(0.5))) ? vec2(1.0) : texture2D(uStill, u).rg; }`;

export interface Dusk { /** Strength of the bright edge given by the sky behind a fighter. */ rim?: number; /** Shaded by the arches as it walks past them. */ still?: boolean; /** How much moonlight their backs take. */ fill?: number; /** Extra shine, for things that must be seen: blades. */ gain?: number; /** Holds back the plain light, to keep a body dark inside its bright edge. */ dim?: number | [number, number, number]; /** How thin the bright edge is. */ thin?: number; /** 1 for a fighter's body, less for what they hold: tells the last pass where to let haze show behind them. */ body?: number; /** More light, as GLSL that adds to outgoingLight. */ extra?: string; extraHead?: string; vertexHead?: string; vertex?: string; uniforms?: Record<string, { value: unknown }> }

/** Puts a material under this sky: fog, reflections, candlelight and rim. Works on any built-in three material. */
export function dusk<T extends THREE.Material>(m: T, o: Dusk = {}): T {
  if (m.userData.dusk) return m; m.userData.dusk = true;
  const first = m.onBeforeCompile.bind(m), key = m.customProgramCacheKey.bind(m), lit = (m as unknown as THREE.MeshStandardMaterial).isMeshStandardMaterial;
  m.onBeforeCompile = (s, r) => {
    first(s, r); Object.assign(s.uniforms, air, o.uniforms);
    s.vertexShader = s.vertexShader.replace('#include <fog_pars_vertex>', `varying vec3 vAir; ${o.vertexHead ?? ''}`).replace('#include <fog_vertex>', `vAir = (vec4(mvPosition.xyz, 0.0) * viewMatrix).xyz; ${o.vertex ?? ''}`);
    s.fragmentShader = s.fragmentShader.replace('#include <fog_pars_fragment>', `${AIR_GLSL} ${lit ? `${LAMP_GLSL} ${BURST_GLSL} ${o.still ? STILL_GLSL : ''} uniform samplerCube uAround;` : ''} ${o.extraHead ?? ''}`).replace('#include <fog_fragment>', `gl_FragColor.rgb = airy(gl_FragColor.rgb);${m.transparent ? '' : ` gl_FragColor.a = ${(o.body ?? 0).toFixed(2)};`}`);
    if (!lit) return;
    // Thin cloth folds back on itself. Where it does, its normal can vanish or point away from the eye, which would light it white or black.
    const face = (m as unknown as THREE.Material).side === THREE.DoubleSide ? 'if (!(dot(normal, normal) > 0.2)) normal = normalize(vViewPosition); if (dot(normal, vViewPosition) < 0.0) normal = -normal;\n' : '';
    if (!o.still && face) s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_begin>', `${face}#include <lights_fragment_begin>`);
    if (o.still) s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_begin>', `${face}float stillK = stillAt(cameraPosition + vAir).x;\n${THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= stillK;')}`);
    // No lit surface may pass 2.4. Bloom starts at 3, so only flames, sparks and the sun can glow.
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
      { outgoingLight *= vec3(${(Array.isArray(o.dim) ? o.dim : [o.dim ?? 1]).map((v) => v.toFixed(2)).join(', ')}); vec3 wN = normalize((vec4(normal, 0.0) * viewMatrix).xyz), aD = normalize(vAir), wP = cameraPosition + vAir, rR = reflect(aD, wN);
        float nv = clamp(-dot(wN, aD), 0.0, 1.0); vec3 f0 = mix(vec3(0.04), diffuseColor.rgb, metalnessFactor), dif = diffuseColor.rgb * (1.0 - metalnessFactor);
        vec3 fr = f0 + (max(vec3(1.0 - roughnessFactor), f0) - f0) * pow(1.0 - nv, 5.0);
        outgoingLight += textureLod(uAround, rR, roughnessFactor * 5.0).rgb * fr * ${(1.25 * (o.gain ?? 1)).toFixed(2)};
        float lampK = lampOn(wP, wN); outgoingLight += uGold * lampK * (dif * ${o.rim && o.thin === 5 ? '0.45' : '1.0'} + fr * 0.35) * 2.1;
        outgoingLight += burstOn(wP, wN) * (mix(dif, vec3(dot(dif, vec3(0.3, 0.5, 0.2))), 0.6) + fr * 0.6); // Half its own colour: gold light on blue-black cloth would only turn it green.
        outgoingLight += vec3(0.115, 0.155, 0.205) * max(dot(wN, uMoon) + 0.15, 0.0) * dif * ${(o.fill ?? 0.9).toFixed(2)};
        ${o.rim ? `{ // The bright edge takes its colour from the sky behind, and its strength from need: full against dark stone, little against bright haze.
          vec3 bk = skyAt(normalize(vec3(aD.x, 0.07, aD.z)), 0.55); float lum = dot(bk, vec3(0.3, 0.6, 0.1)), over = smoothstep(-0.09, 0.03, aD.y) * smoothstep(0.07, 0.24, lum), e = pow(1.0 - nv, ${(o.thin ?? 3).toFixed(1)}) * smoothstep(-0.9, 0.2, wN.y);
          outgoingLight += mix(bk / max(lum, 0.02) * 0.44, uGold * 1.15, uWarm * 0.6) * (1.0 - 0.88 * over) * e * (0.55 + dif * 1.6) * ${o.rim.toFixed(2)}; }` : ''}
        ${o.rim ? '' : '// On stone and iron the last sliver of an edge is thinner than a pixel and would only sparkle.\n outgoingLight *= mix(0.35, 1.0, smoothstep(0.0, 0.16, nv));'}
        ${o.extra ?? ''}
      }
      outgoingLight = any(isnan(outgoingLight)) ? diffuseColor.rgb * 0.1 : min(outgoingLight, vec3(2.4));
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `${key()}|dusk|${JSON.stringify([o.rim, o.fill, o.gain, o.dim, o.thin, o.still, o.body, o.extra, o.vertex, m.side])}`; m.needsUpdate = true;
  return m;
}

/** Solid things write who they are into the picture's fourth channel. See-through things must leave that alone. */
export function clean(scene: THREE.Object3D) {
  scene.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (!m || Array.isArray(m) || m.userData.clean) return; m.userData.clean = true;
    if (m.transparent) { if (m.blending !== THREE.CustomBlending) { m.blendSrc = THREE.SrcAlphaFactor; m.blendDst = m.blending === THREE.AdditiveBlending ? THREE.OneFactor : THREE.OneMinusSrcAlphaFactor; m.blending = THREE.CustomBlending; } m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor; return; }
    if (m.userData.dusk) return; if (m instanceof THREE.ShaderMaterial) { m.fragmentShader = m.fragmentShader.replace(/\}\s*$/, ' gl_FragColor.a = 0.0; }'); m.needsUpdate = true; return; }
    const first = m.onBeforeCompile.bind(m); m.onBeforeCompile = (s, r) => { first(s, r); s.fragmentShader = s.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\n gl_FragColor.a = 0.0;'); }; m.customProgramCacheKey = () => 'clean'; m.needsUpdate = true;
  });
}
