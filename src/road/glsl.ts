import { SWELL } from './journey';
/** What every picture in the journey shares: one sky, and whatever the air is doing to things that are far away. */
export const SKY = `
  uniform float uTime, uStorm, uFlash, uMode, uHaze, uWind; uniform float uThin; uniform vec2 uBolt; uniform vec3 uSun;
  float h2(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x), f.y); }
  float fb(vec2 p){ return n2(p) * 0.5 + n2(p * 2.1 + 3.1) * 0.27 + n2(p * 4.3 + 7.7) * 0.15 + n2(p * 8.9 + 1.3) * 0.08; }
  vec3 skyAt(vec3 d, float fine){
    float h = max(d.y, 0.0);
    if (uMode > 0.5) {
      vec3 c = mix(vec3(0.84, 0.61, 0.40), vec3(0.16, 0.34, 0.55), pow(smoothstep(0.0, 0.75, h), 0.55)); float s = max(0.0, dot(d, uSun));
      c += vec3(1.0, 0.72, 0.4) * (0.28 * pow(s, 8.0) + 0.5 * pow(s, 90.0)) + vec3(3.0, 2.6, 2.0) * smoothstep(0.9990, 0.9995, s); return c;
    }
    vec2 q = d.xz / (h + 0.16); float cl = fine > 0.5 ? fb(q * 0.55 + vec2(uTime * 0.012 * (1.0 + 2.0 * uStorm), uTime * 0.006)) : n2(q * 0.8 + vec2(uTime * 0.012, 0.0));
    vec3 c = mix(vec3(0.40, 0.405, 0.43), vec3(0.17, 0.19, 0.245), smoothstep(0.0, 0.55, h)); c *= 0.72 + 0.62 * cl;
    c += vec3(0.20, 0.10, 0.06) * exp(-h * 9.0) * pow(max(0.0, dot(normalize(d.xz + 1e-4), normalize(uSun.xz))), 2.0);
    vec3 st = mix(vec3(0.050, 0.058, 0.078), vec3(0.020, 0.024, 0.036), smoothstep(0.0, 0.5, h)) * (0.35 + 1.5 * cl); c = mix(c, st, uStorm);
    if (uFlash > 0.002) { float az = atan(d.x, d.z) - uBolt.x; az = atan(sin(az), cos(az)); float in1 = exp(-az * az * 7.0) * exp(-pow((h - 0.2) * 3.1, 2.0)); c += vec3(0.50, 0.58, 0.82) * uFlash * in1 * (0.25 + 1.5 * cl * cl * 1.6);
      if (fine > 0.5) { float w = (n2(vec2(h * 13.0, uBolt.y)) - 0.5) * 0.16 + (n2(vec2(h * 47.0, uBolt.y + 5.0)) - 0.5) * 0.045 + (n2(vec2(h * 210.0, uBolt.y + 9.0)) - 0.5) * 0.008, b = abs(az - w - 0.25 * (h - 0.1)); c += vec3(0.85, 0.92, 1.25) * uFlash * uFlash * (smoothstep(0.0055 * uThin, 0.0012 * uThin, b) * 1.6 + 0.25 * exp(-b * 42.0)) * smoothstep(0.42, 0.3, h); } }
    return c;
  }
  vec3 airy(vec3 c, vec3 w, vec3 eye){ vec3 d = w - eye; float l = length(d); vec3 dd = normalize(vec3(d.x, max(0.0, d.y) * 0.5 + 0.02 * l, d.z)); return mix(c, skyAt(dd, 0.0), 1.0 - exp(-l * uHaze)); }`;
/** The same five waves as \`sea\`, and the one that is taller than all of them. */
export const SEA = `
  uniform vec2 uWall; uniform float uAlong;
  const vec4 SW[5] = vec4[5](${SWELL.map((s) => `vec4(${s.map((v) => v.toFixed(4)).join(',')})`).join(',')});
  float seaH(vec2 p, out vec2 g){ float h = 0.0, a = mix(0.2, 1.9, uStorm); g = vec2(0.0); for (int i = 0; i < 5; i++) { float q = SW[i].x * p.x + SW[i].y * p.y + SW[i].z * uTime; h += SW[i].w * sin(q); g += SW[i].w * cos(q) * SW[i].xy; } g *= a; h *= a;
    float u = p.y - uAlong - uWall.x, w = u < 0.0 ? 7.0 : 26.0, r = uWall.y * exp(-(u * u) / (w * w)); h += r; g.y -= r * 2.0 * u / (w * w); return h; }`;
export const OUT = `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>`;
