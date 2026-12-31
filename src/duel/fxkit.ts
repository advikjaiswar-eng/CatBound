import * as THREE from 'three';
import { air, AIR_GLSL, BURST_GLSL, dusk, LAMP_GLSL, STILL_GLSL } from './air';
import type { MarkLook, Tint } from './cues';
import { TINTS } from './cues';
import marksUrl from './paint/marks.webp?url';
import strokesUrl from './paint/strokes.webp?url';

/**
 * The pieces every blow is built from. Each is one draw call with a fixed number of slots, reused oldest first. Nothing moves
 * on the processor: a slot is written once, when it is born, and the graphics chip works out where it is from the fight's clock.
 */
const FLOOR = 0.014;
const blank = (v: number) => { const t = new THREE.DataTexture(new Uint8Array([v, v, v, 255]), 1, 1); t.needsUpdate = true; return t; };
/** Shared by every piece. */
export const kit = {
  /** The fight's clock, in frames. */ uNow: { value: 0 }, uMarks: { value: blank(255) as THREE.Texture }, uStroke: { value: blank(128) as THREE.Texture },
  /** How far away the solid scene is, from the frame before. */ uDeep: { value: blank(255) as THREE.Texture }, uRes: { value: new THREE.Vector2(1, 1) }, /** Metres a pixel covers at one metre. */ uPixel: { value: 0.001 },
  /** The heads of the two weapons now: Wick's, then his. */ uHead: { value: [new THREE.Vector3(), new THREE.Vector3()] }, /** Which way each weapon points. */ uAim: { value: [new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 1, 0)] }, /** 1, or less with reduced flashes. */ uFlash: { value: 1 },
};
/** Greyscale sheets, kept as one channel so they cost a quarter of the memory. */
export async function loadPaint() {
  const read = async (url: string) => { const i = new Image(); i.src = url; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(i, 0, 0); return g.getImageData(0, 0, c.width, c.height); }, [m, s] = await Promise.all([read(marksUrl), read(strokesUrl)]);
  const tex = (d: Uint8Array<ArrayBuffer>, w: number, h: number, f: THREE.PixelFormat, wrap: THREE.Wrapping) => { const t = new THREE.DataTexture(d, w, h, f); t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.wrapS = t.wrapT = wrap; t.anisotropy = 4; t.unpackAlignment = 1; t.needsUpdate = true; return t; };
  const one = new Uint8Array(m.width * m.height); for (let i = 0; i < one.length; i++) one[i] = m.data[i * 4]!; kit.uMarks.value = tex(one, m.width, m.height, THREE.RedFormat, THREE.ClampToEdgeWrapping);
  const n = s.width, two = new Uint8Array(n * n * 2); for (let i = 0; i < n * n; i++) { two[i * 2] = s.data[i * 4]!; two[i * 2 + 1] = s.data[(i + n * n) * 4]!; } kit.uStroke.value = tex(two, n, n, THREE.RGFormat, THREE.RepeatWrapping);
}
const CELL = { slash: 0, crack: 1, scorch: 2, wax: 3, wet: 4, puff: 5, puff2: 6, cut: 7 } as const;
const PAINT = `
  uniform sampler2D uMarks, uStroke, uDeep; uniform vec2 uRes; uniform float uNow, uFlash;
  // One cell of the sheet. u runs 0 to 1 inside it, and is held off its neighbours.
  float cell(float i, vec2 u) { u = clamp(u, 0.012, 0.988); return texture2D(uMarks, (vec2(mod(i, 4.0), floor(i / 4.0)) + u) * vec2(0.25, 0.5)).r; }
  // Metres from here to whatever solid thing is behind, as of the last frame.
  float behind(float z) { return texture2D(uDeep, gl_FragCoord.xy / uRes).g * 64.0 - z; }`;
/** Thrown, dragged by the air, and bounced off the floor. The same sum is in TypeScript below, for the stones. */
const FLY = `
  vec3 fly(vec3 p, vec3 v, float t, float g, float drag, float keep) {
    float k = (1.0 - exp(-drag * t)) / drag, y = max(p.y - ${FLOOR}, 0.0), vy = v.y; p.xz += v.xz * k; p.y = ${FLOOR};
    for (int i = 0; i < 4; i++) { float land = (vy + sqrt(vy * vy + 2.0 * g * y)) / g; if (t < land) { p.y += y + vy * t - 0.5 * g * t * t; break; } t -= land; vy = keep * (g * land - vy); y = 0.0; if (vy < 0.3) break; }
    return p; }`;
export function fly(out: THREE.Vector3, p: THREE.Vector3, v: THREE.Vector3, t: number, g: number, drag: number, keep: number, floor = FLOOR) {
  const k = (1 - Math.exp(-drag * t)) / drag; let y = Math.max(p.y - floor, 0), vy = v.y; out.set(p.x + v.x * k, floor, p.z + v.z * k);
  for (let i = 0; i < 4; i++) { const land = (vy + Math.sqrt(vy * vy + 2 * g * y)) / g; if (t < land) { out.y += y + vy * t - 0.5 * g * t * t; return i; } t -= land; vy = keep * (g * land - vy); y = 0; if (vy < 0.3) break; } return 9;
}
const TINT_LIST = Object.keys(TINTS) as Tint[]; const vec = (c: readonly number[]) => `vec3(${c.map((v) => v.toFixed(3)).join(', ')})`;
const COLOURS = `const vec3 HOT[${TINT_LIST.length}] = vec3[${TINT_LIST.length}](${TINT_LIST.map((t) => vec(TINTS[t].hot)).join(', ')}); const vec3 DEEP[${TINT_LIST.length}] = vec3[${TINT_LIST.length}](${TINT_LIST.map((t) => vec(TINTS[t].deep)).join(', ')});`;
const tint = (t: Tint) => TINT_LIST.indexOf(t);
const OVER = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } as const;

/** Slots of numbers, handed out round and round. */
class Pool {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; private readonly at: THREE.InstancedBufferAttribute[]; private i = 0; private until = -1; /** Turned off to measure its cost. */ on = true;
  constructor(scene: THREE.Scene, readonly n: number, names: string[], quad: number[], vertexShader: string, fragmentShader: string, order: number, uniforms: Record<string, THREE.IUniform> = {}, more: Partial<THREE.ShaderMaterialParameters> = {}) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(quad, 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = n;
    this.at = names.map((k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4).fill(-1e6), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; });
    const m = (this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...air, ...kit, ...uniforms }, vertexShader: `${names.map((k) => `attribute vec4 ${k};`).join(' ')} ${vertexShader}`, fragmentShader, side: THREE.DoubleSide, ...OVER, ...more }))); m.frustumCulled = false; m.renderOrder = order; m.visible = false; scene.add(m);
  }
  /** `end` is the frame it is gone by. */
  put(end: number, ...rows: number[][]) { rows.forEach((r, k) => { this.at[k]!.set(r, this.i * 4); this.at[k]!.needsUpdate = true; }); this.i = (this.i + 1) % this.n; this.until = Math.max(this.until, end); }
  clear() { for (const a of this.at) { a.array.fill(-1e6); a.needsUpdate = true; } this.until = -1; }
  /** Nothing alive, nothing drawn. */ update(now: number) { this.mesh.visible = this.on && now < this.until; }
  get alive() { return this.mesh.visible; }
}
const QUAD = [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], OFF = 'gl_Position = vec4(0.0, 0.0, 2.0, 0.0);';

/** Sparks, embers, and the ash wound in to a weapon. One long thin shape each, never a dot. */
export class Sparks extends Pool {
  constructor(scene: THREE.Scene) {
    super(scene, 320, ['a', 'v', 'c'], [-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], `uniform float uNow, uPixel; uniform vec3 uHead[2]; varying vec2 vU; varying float vK, vFade; flat varying int vMode, vTint; varying float vSeed; ${FLY}
      vec3 wind(vec3 p, vec3 v, float k, int who) { vec3 h = uHead[who]; float e = k * k * (1.6 - 0.6 * k); vec3 d = h - p; return p + d * e + v * sin(k * 3.14159) * (1.0 - k * 0.5); }
      void main() { float age = uNow - a.w, life = v.w, k = age / life; vMode = int(c.w + 0.5); vTint = int(c.z + 0.5); vK = k; vU = position.xy; vSeed = fract(a.x * 7.31 + a.w * 0.137 + v.x * 3.7); vFade = 1.0; if (age < 0.0 || k >= 1.0) { ${OFF} return; }
        vec3 p1, p0; float wide = c.x, t = age / 60.0;
        if (vMode >= 2) { int who = vMode - 2; p1 = wind(a.xyz, v.xyz, k, who); p0 = wind(a.xyz, v.xyz, max(k - 0.055, 0.0), who); wide *= 0.4 + 0.6 * sin(min(k * 1.25, 1.0) * 3.14159); }
        else if (vMode == 1) { p1 = fly(a.xyz, v.xyz, t, 7.0, 1.6, 0.22); p1.xz += 0.05 * vec2(sin(age * 0.05 + a.x * 9.0), cos(age * 0.043 + a.z * 7.0)) * min(k * 3.0, 1.0); p0 = fly(a.xyz, v.xyz, max(t - 0.02, 0.0), 7.0, 1.6, 0.22); wide *= 1.0 - k * k; }
        else { p1 = fly(a.xyz, v.xyz, t, 13.0, 4.6, 0.46); p0 = fly(a.xyz, v.xyz, max(t - c.y * (1.0 + k), 0.0), 13.0, 4.6, 0.46); wide *= 1.0 - 0.75 * k * k; }
        vec3 q1 = (viewMatrix * vec4(p1, 1.0)).xyz, q0 = (viewMatrix * vec4(p0, 1.0)).xyz; vec2 d = q1.xy - q0.xy; float l = length(d), z = max(-q1.z, 0.1), least = 0.62 * uPixel * z; if (l < wide * 1.6) { vec2 u = l > 1e-4 ? d / l : vec2(sin(vSeed * 6.28), cos(vSeed * 6.28)); q0.xy = q1.xy - u * wide * 1.6; d = u; l = 1.0; }
        // Never thinner than the screen can show: it gets fainter instead.
        vFade = min(wide / least, 1.0) * smoothstep(0.4, 1.0, z); wide = max(wide, least); vec3 q = mix(q0, q1, position.y); q.xy += vec2(-d.y, d.x) / l * position.x * wide; gl_Position = projectionMatrix * vec4(q, 1.0); }`,
      `${AIR_GLSL} ${COLOURS} uniform float uNow, uFlash; varying vec2 vU; varying float vK, vFade, vSeed; flat varying int vMode, vTint;
      void main() { float y = vU.y, w = mode0(y); float x = abs(vU.x) / max(w, 0.02), body = 1.0 - smoothstep(0.55, 1.0, x); if (body < 0.01) discard;
        if (vMode >= 2) { float al = body * vFade * smoothstep(0.0, 0.2, vK) * 0.85; vec3 c = vec3(0.10, 0.112, 0.128) * (0.6 + 0.8 * vSeed) + vec3(0.18, 0.08, 0.035) * pow(max(dot(normalize(vAir), uSun), 0.0), 3.0) + HOT[vTint] * 0.10 * vK * vK; gl_FragColor = vec4(c * al, al); return; }
        // White hot, then orange, then dark red, then nothing. Some go out sooner.
        float h = vMode == 1 ? clamp(0.62 - vK * 0.62, 0.0, 1.0) * (0.82 + 0.18 * sin(uNow * (0.16 + vSeed * 0.2) + vSeed * 40.0) * uFlash) : 1.0 - vK; h = pow(h, 0.75 + vSeed * 0.7) * (0.45 + 0.55 * y);
        vec3 c = mix(vec3(0.16, 0.012, 0.006), vec3(1.5, 0.16, 0.022), smoothstep(0.05, 0.34, h)); c = mix(c, vec3(5.4, 1.75, 0.30), smoothstep(0.30, 0.62, h)); c = mix(c, vec3(10.0, 7.8, 4.9), smoothstep(0.62, 0.95, h)); c = mix(c, HOT[vTint] * dot(c, vec3(0.4)), vTint == 0 ? 0.12 : vMode == 1 ? 0.0 : 0.72 * smoothstep(0.25, 0.8, h)); if (vTint == 4) c *= 0.22;
        // Magic does not burn. It keeps its own colour to the end, and only fades.
        if (vMode == 1 && (vTint == ${tint('mint')} || vTint == ${tint('rose')})) c = pow(HOT[vTint], vec3(2.0)) * (0.25 + 2.6 * (1.0 - vK)) * (0.7 + 0.3 * vSeed);
        gl_FragColor = vec4(c * body * vFade * mix(0.55, 1.0, uFlash) * (1.0 - smoothstep(0.92, 1.0, vK)), 0.0); }`.replace('mode0(y)', '(vMode == 1 ? 1.0 - abs(y * 2.0 - 1.0) * 0.86 : pow(max(y, 0.0), 0.7) * (1.0 - smoothstep(0.86, 1.0, y) * 0.8))'), 8);
    this.mesh.material.vertexShader = this.mesh.material.vertexShader.replace('uniform float uNow, uPixel;', 'varying vec3 vAir; uniform float uNow, uPixel;').replace(/gl_Position = projectionMatrix \* vec4\(q, 1\.0\);/, 'gl_Position = projectionMatrix * vec4(q, 1.0); vAir = (vec4(q, 0.0) * viewMatrix).xyz;');
  }
  spark(now: number, p: THREE.Vector3, v: THREE.Vector3, life: number, wide: number, long: number, t: Tint) { this.put(now + life, [p.x, p.y, p.z, now], [v.x, v.y, v.z, life], [wide, long, tint(t), 0]); }
  ember(now: number, p: THREE.Vector3, v: THREE.Vector3, life: number, wide: number, t: Tint) { this.put(now + life, [p.x, p.y, p.z, now], [v.x, v.y, v.z, life], [wide, 0, tint(t), 1]); }
  /** From here into the head of weapon `who`, bowed out sideways by `v`. */
  mote(at: number, p: THREE.Vector3, v: THREE.Vector3, life: number, wide: number, t: Tint, who: 0 | 1) { this.put(at + life, [p.x, p.y, p.z, at], [v.x, v.y, v.z, life], [wide, 0, tint(t), 2 + who]); }
}

/** Smoke and dust. It thins from its edges inwards, and it melts into the floor and into anything it touches. */
export class Smoke extends Pool {
  constructor(scene: THREE.Scene) {
    super(scene, 40, ['a', 'v', 'c'], QUAD, `uniform float uNow; uniform vec4 uWind; varying vec2 vU; varying vec3 vAir; varying float vK, vCell, vZ, vY; varying vec2 vSun; uniform vec3 uRay;
      void main() { float age = uNow - a.w, life = v.w, k = age / life; vK = k; if (age < 0.0 || k >= 1.0) { ${OFF} return; } float t = age / 60.0, m = (1.0 - exp(-3.2 * t)) / 3.2, s = mix(c.x, c.y, 1.0 - pow(1.0 - k, 2.2)); vec3 p = a.xyz + v.xyz * vec3(m, 0.0, m); p.y += v.y * t + s * 0.18; p.xz += uWind.xy * t * t * 0.22;
        float r = c.z + (c.z > 3.14 ? -1.0 : 1.0) * (0.35 * (1.0 - exp(-t * 2.0))), cs = cos(r), sn = sin(r); vec2 q = mat2(cs, sn, -sn, cs) * position.xy; vCell = c.w; vU = position.xy * 0.5 + 0.5; vec4 mv = viewMatrix * vec4(p, 1.0); mv.xy += q * s; mv.z += s * 0.25; vZ = -mv.z; vAir = (vec4(mv.xyz, 0.0) * viewMatrix).xyz; vY = cameraPosition.y + vAir.y;
        // The sun's side, as seen inside the picture of the puff.
        vec2 l = (viewMatrix * vec4(uRay, 0.0)).xy; vSun = vec2(cs * l.x + sn * l.y, -sn * l.x + cs * l.y); gl_Position = projectionMatrix * mv; }`,
      `${AIR_GLSL} ${LAMP_GLSL} ${BURST_GLSL} ${PAINT} varying vec2 vU; varying float vK, vCell, vZ, vY; varying vec2 vSun;
      void main() { float d = cell(vCell, vU), at = mix(0.05, 0.86, vK * vK * 0.6 + vK * 0.4), body = smoothstep(at, at + 0.62, d); if (body < 0.004) discard; float lit = clamp((d - cell(vCell, vU + vSun * 0.09)) * 1.5 + 0.45, 0.0, 1.0);
        float soft = smoothstep(0.0, 0.30, vY) * smoothstep(0.0, 0.34, behind(vZ)) * smoothstep(0.7, 1.7, vZ), al = body * soft * 0.44 * (1.0 - vK * vK) * smoothstep(0.0, 0.05, vK); vec3 wP = cameraPosition + vAir;
        vec3 c = mix(vec3(0.052, 0.062, 0.078), vec3(0.118, 0.128, 0.142), lit) + vec3(0.34, 0.135, 0.045) * lit * lit * (0.18 + pow(max(dot(normalize(vAir), uSun), 0.0), 3.0)) + uGold * lampOn(wP, vec3(0.0, 1.0, 0.0)) * 0.30 * (0.4 + lit); c += burstOn(wP, normalize(-vAir)) * 0.16 * (0.4 + lit) + burstOn(wP, vec3(0.0, -1.0, 0.0)) * 0.10; gl_FragColor = vec4(airy(min(c, vec3(1.6))) * al, al); }`, 7);
  }
  puff(now: number, p: THREE.Vector3, vx: number, vy: number, vz: number, life: number, s0: number, s1: number) { this.put(now + life, [p.x, p.y, p.z, now], [vx, vy, vz, life], [s0, s1, Math.random() * 6.28, Math.random() < 0.5 ? CELL.puff : CELL.puff2]); }
}

/** Marks left on the floor. They lie in the same light as the stones and go from their edges inwards. */
export class Marks extends Pool {
  constructor(scene: THREE.Scene) {
    super(scene, 40, ['a', 'b', 'c'], QUAD, `uniform float uNow; varying vec2 vU, vSun; varying vec3 vAir, vP; varying float vAge, vLife; flat varying int vKind, vTint; varying float vHot; uniform vec3 uRay;
      void main() { vAge = uNow - a.w; vLife = b.y; if (vAge < 0.0 || vAge >= vLife) { ${OFF} return; } vKind = int(b.z + 0.5); vTint = int(b.w + 0.5); vHot = c.x; float cs = cos(a.z), sn = sin(a.z); mat2 m = mat2(cs, sn, -sn, cs); vec2 q = m * (position.xy * b.x * vec2(1.0, vKind == 0 ? 0.62 : 1.0)); vP = vec3(a.x + q.x, ${FLOOR} + c.y, a.y + q.y); vU = position.xy * 0.5 + 0.5; vSun = vec2(cs * uRay.x + sn * uRay.z, -sn * uRay.x + cs * uRay.z); vAir = vP - cameraPosition; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }`,
      `${AIR_GLSL} ${LAMP_GLSL} ${STILL_GLSL} ${BURST_GLSL} ${PAINT} ${COLOURS} uniform samplerCube uAround; varying vec2 vU, vSun; varying vec3 vP; varying float vAge, vLife, vHot; flat varying int vKind, vTint;
      void main() { if (dot(vP.xz, vP.xz) > 88.0) discard; vec2 o = vU * 2.0 - 1.0; float i = float(vKind), m = cell(i, vU), r = length(o), left = 1.0 - vAge / vLife, go = smoothstep(0.0, 0.42, left);
        // Opens along its length, or out from its middle, in a few frames.
        float open = vKind == 0 ? smoothstep(-1.1, -0.9, vAge * 0.75 - 1.0 - o.x) : smoothstep(-0.12, 0.02, vAge * (vKind == 3 ? 0.16 : 0.26) + 0.12 - r); m *= open; float grit = texture2D(uStroke, vP.xz * 1.7).g; float e = 0.05, up = cell(i, vU - vSun * 0.008), dn = cell(i, vU + vSun * 0.008), rel = clamp((up - dn) * open, -1.0, 1.0);
        vec3 wP = vP, n = vec3(0.0, 1.0, 0.0); float st = stillAt(vP).x, lamp = lampOn(vP, n); vec3 on = vec3(0.075, 0.095, 0.125) + vec3(1.0, 0.42, 0.15) * 0.24 * st + uGold * lamp * 1.3 + burstOn(vP, n) * 1.2, c = vec3(0.0); float al = 0.0;
        if (vKind == 3) { // Wax: solid, rounded at its rim, with one soft shine. It dries back to nothing.
          float th = mix(0.72, 0.10, go), body = smoothstep(th, th + 0.10, m); vec3 nn = normalize(vec3(-(cell(i, vU + vec2(0.01, 0.0)) - cell(i, vU - vec2(0.01, 0.0))) * 1.6, 1.0, -(cell(i, vU + vec2(0.0, 0.01)) - cell(i, vU - vec2(0.0, 0.01))) * 1.6)); vec3 rr = reflect(normalize(vAir), nn);
          c = (DEEP[2] * (0.85 + 0.3 * grit)) * on * (1.0 + rel * 1.1) + textureLod(uAround, rr, 2.2).rgb * 0.16 + DEEP[2] * 0.02; c *= body; al = body * 0.96; }
        else if (vKind == 4) { float body = m * go; c = textureLod(uAround, reflect(normalize(vAir), n), 0.6).rgb * 0.30 * body; al = body * 0.55; }
        else { // Cuts, cracks and burns take light away; the lit lip of a groove gives a little back.
          float th = mix(0.95, 0.10, go), body = smoothstep(th - 0.08, th + 0.22, m), burn = vKind == 2 ? 0.74 : 0.9; al = body * burn; c = (vTint == 3 ? DEEP[3] * 1.4 * on * 4.0 : DEEP[vTint] * 0.05 * on) * al; float lip = vKind == 2 ? 0.0 : max(-rel, 0.0) * (1.0 - body * 0.6) * go; c += (vTint == 4 || vTint == 1 ? vec3(0.30) : vec3(0.34, 0.31, 0.27)) * on * lip * 1.5; al = max(al, lip * 0.35);
          // Still hot for a moment where it went deepest.
          if (vHot > 0.01) { float q = exp(-vAge / (vHot * 60.0)); c += mix(vec3(0.9, 0.05, 0.01), HOT[vTint] * vec3(2.1, 0.95, 0.42), q) * smoothstep(1.02 - q * 0.75, 1.1 - q * 0.4, m) * q * open * mix(0.5, 1.0, uFlash); } }
        gl_FragColor = vec4(mix(c, mist(vAir) * al, thick(vAir)), al); }`, 2, {}, { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  }
  private j = 0;
  mark(now: number, look: MarkLook, x: number, z: number, turn: number, size: number, life: number, t: Tint, hot = 0) { this.put(now + life, [x, z, turn, now], [size, life, CELL[look], tint(t)], [hot, (this.j = (this.j + 1) % 13) * 0.00025, 0, 0]); }
}

/** The bright shape at a contact, and the glint before one. Drawn at the blades; whatever stands in front of them dims it but cannot hide it. */
export class Flashes extends Pool {
  constructor(scene: THREE.Scene) {
    // a: place, birth. b: the long axis, size. c: which way it throws, frames. d: tint, power, shape.
    super(scene, 6, ['a', 'b', 'c', 'd'], QUAD, `uniform float uNow, uFlash; uniform vec3 uHead[2], uAim[2]; varying vec2 vU; varying float vK, vZ, vPower; flat varying int vTint, vShape;
      void main() { float age = uNow - a.w; vK = age / c.w; if (age < 0.0 || vK >= 1.0) { ${OFF} return; } vTint = int(d.x + 0.5); vPower = d.y; vShape = int(d.z + 0.5); vU = position.xy; int who = int(d.w + 0.5); vec4 mv = viewMatrix * vec4(vShape == 1 ? uHead[who] : a.xyz, 1.0); vec2 ax = (viewMatrix * vec4(vShape == 1 ? uAim[who] : b.xyz, 0.0)).xy, out1 = (viewMatrix * vec4(c.xyz, 0.0)).xy; float l = length(ax); ax = l > 0.05 ? ax / l : vec2(1.0, 0.0); vec2 up = vec2(-ax.y, ax.x); if (dot(up, out1) < 0.0) up = -up;
        float s = b.w * (vShape == 1 ? 1.0 : mix(0.86, 1.18, vK)) * mix(0.72, 1.0, uFlash); vZ = -mv.z; mv.xy += (ax * position.x * (vShape == 1 ? 1.0 : 1.0) + up * position.y * (vShape == 1 ? 0.16 : 1.0)) * s; gl_Position = projectionMatrix * mv; }`,
      `${PAINT} ${COLOURS} varying vec2 vU; varying float vK, vZ, vPower; flat varying int vTint, vShape;
      void main() { float a; vec3 c; if (vShape == 1) { float x = vU.x, w = pow(max(1.0 - abs(x), 0.0), 2.2), swell = sin(vK * 3.14159); a = smoothstep(1.0, 0.1, abs(vU.y) / max(w * swell, 0.001)) * swell * smoothstep(0.55, 0.0, abs(x - (vK * 1.5 - 0.75)) - 0.25); }
        // The cell has its long sliver at 0.65 down; lift it so the sliver runs through the contact itself.
        else { vec2 u = vec2(vU.x * 0.5 + 0.5, 0.5 - vU.y * 0.5 + 0.15); a = u.y > 0.99 ? 0.0 : cell(7.0, u); float th = vK * 0.78; a = smoothstep(th, th + 0.24, a); }
        if (a < 0.004) discard; float hid = smoothstep(-0.05, -0.45, behind(vZ)); float core = smoothstep(0.55, 1.0, a) * (1.0 - vK * 0.7); c = mix(HOT[vTint] * vec3(1.0, 0.72, 0.5), mix(HOT[vTint], vec3(1.0, 0.93, 0.8), vTint == 3 ? 0.0 : 0.55), core) * vPower * (vTint == 3 ? 0.22 + 0.95 * core : 1.0) * mix(0.30, 1.0, uFlash) * (1.0 - vK * 0.45) * (1.0 - hid);
        gl_FragColor = vec4(c * a, a * 0.85 * (1.0 - hid)); }`, 10, {}, { depthTest: false });
  }
  flash(now: number, p: THREE.Vector3, axis: THREE.Vector3, out: THREE.Vector3, size: number, frames: number, t: Tint, power: number, shape: 0 | 1 = 0, who: 0 | 1 = 0) { this.put(now + frames, [p.x, p.y, p.z, now], [axis.x, axis.y, axis.z, size], [out.x, out.y, out.z, frames], [tint(t), power, shape, who]); }
}

/** A wave going out: a thin bright line round a bell, or dust driven along the floor. Always broken, never a clean circle. */
/** Frames the wave runs for: as far as the edge of the court. */
export const WAVE = 76;
export class Rings extends Pool {
  constructor(scene: THREE.Scene) {
    super(scene, 5, ['a', 'n', 'c'], QUAD, `uniform float uNow; varying vec2 vU; varying float vK, vZ, vY, vSeed, vS; flat varying int vLook, vTint; varying vec3 vAir;
      void main() { float age = uNow - a.w; vK = age / n.w; if (age < 0.0 || vK >= 1.0) { ${OFF} return; } vLook = int(c.y + 0.5); vTint = int(c.z + 0.5); vSeed = c.w; vS = c.x; vU = position.xy * 1.12; vec3 w = normalize(n.xyz), u = normalize(abs(w.y) > 0.9 ? cross(w, vec3(0.0, 0.0, 1.0)) : cross(vec3(0.0, 1.0, 0.0), w)), t = cross(w, u), p = a.xyz + (u * vU.x + t * vU.y) * c.x; vec4 mv = viewMatrix * vec4(p, 1.0); vZ = -mv.z; vY = p.y; vAir = (vec4(mv.xyz, 0.0) * viewMatrix).xyz; gl_Position = projectionMatrix * mv; }`,
      `${AIR_GLSL} ${BURST_GLSL} ${PAINT} ${COLOURS} varying vec2 vU; varying float vK, vZ, vY, vSeed, vS; flat varying int vLook, vTint; const float WAVE = ${WAVE.toFixed(1)}, WIDE = 9.5;
      void main() { float r = length(vU), an = atan(vU.y, vU.x) / 6.2831853, R = 1.0 - pow(1.0 - vK, vLook == 1 ? 2.6 : 3.2); float g = texture2D(uStroke, vec2(an * 3.0 + vSeed, r * 0.35 + vSeed)).r, w = texture2D(uStroke, vec2(an * 2.0 + vSeed * 3.0, 0.3)).g; float near = smoothstep(0.0, 0.10, behind(vZ) + 0.04);
        if (vLook == 0) { // The edge of a struck bell: a few long strokes of light on one curve, thick and thin, that part as it goes.
          float px = fwidth(r), t = an * 6.2831853, gate = 0.5 + 0.34 * sin(t * 2.0 + vSeed * 40.0) + 0.20 * sin(t * 3.0 - vSeed * 71.0) + (g - 0.5) * 0.16, keep = smoothstep(0.38 + vK * 0.5, 0.60 + vK * 0.45, gate), th = max(0.0105 * (0.2 + keep) * (1.0 - vK * 0.6), px * 0.7), off = r - R * 0.96 + (w - 0.5) * 0.014;
          float line = smoothstep(th + px, th * 0.3, abs(off)), veil = smoothstep(-0.34, 0.0, off) * step(off, 0.0) * (0.25 + 0.75 * g) * 0.085; gl_FragColor = vec4(HOT[vTint] * (line * 2.3 + veil) * keep * (1.0 - vK * vK) * near * mix(0.45, 1.0, uFlash), 0.0); return; }
        if (vLook == 3) { // His bell, tolled: a broad band of light that crosses the whole floor, soft behind and ragged in front.
          float R3 = 1.0 - pow(1.0 - vK, 1.6), m = (r - R3) * vS + (w - 0.5) * 0.30, band = smoothstep(0.10, -0.02, m) * smoothstep(-0.42, -0.06, m), wake = smoothstep(0.0, -0.1, m) * smoothstep(-2.6, -0.1, m) * (0.3 + 0.7 * g), fade = smoothstep(0.0, 0.06, vK) * (1.0 - smoothstep(0.55, 1.0, vK)); gl_FragColor = vec4(HOT[vTint] * (band * (0.55 + 0.6 * g) * 1.5 + wake * 0.26) * fade * mix(0.45, 1.0, uFlash), 0.0); return; }
        if (vLook == 2) { // The wave: the floor going dark, with a torn cold lip. Its front is exactly where the fight says it is.
          float k = vK * WAVE, at = (k < 22.0 ? 0.88 * pow(k / 22.0, 1.8) : 0.88 + (k - 22.0) * 0.16) / WIDE, d = (r - at) * WIDE, wob = (g - 0.5) * 0.16 + (w - 0.5) * 0.12, wake = smoothstep(-1.1, -0.05, d + wob) * step(d, 0.06 + wob * 0.4), lip = smoothstep(0.10, 0.0, abs(d + wob * 0.35)) * (0.35 + 0.65 * smoothstep(0.35, 0.65, g)), fade = smoothstep(0.0, 0.05, vK) * (1.0 - smoothstep(0.82, 1.0, vK)), al = wake * (0.45 + 0.5 * w) * 0.82 * fade;
          gl_FragColor = vec4(DEEP[vTint] * al + HOT[vTint] * lip * 0.85 * fade * (0.6 + 0.4 * smoothstep(12.0, 26.0, k)), al); return; }
        // Dust: driven out in uneven tongues, thickest just behind its front, already hollow when it is first seen.
        float lick = texture2D(uStroke, vec2(an * 5.0 + vSeed, r * 0.22 - vK * 0.25)).g, wander = texture2D(uStroke, vec2(an * 2.0 - vSeed, 0.63)).g, d = r - R * (0.74 + 0.20 * wander), front = smoothstep(0.10, -0.05, d) * smoothstep(-0.34 * R - 0.04, -0.03, d), tear = smoothstep(vK * 0.8 - 0.05, vK * 0.8 + 0.5, lick * 0.75 + w * 0.35), a = front * tear * smoothstep(0.0, 0.14, vK) * (1.0 - vK) * 0.55 * near; vec3 c = vec3(0.115, 0.125, 0.140) + burstOn(cameraPosition + vAir, vec3(0.0, 1.0, 0.0)) * 0.22 + vec3(0.10, 0.05, 0.02); gl_FragColor = vec4(airy(min(c, vec3(1.4))) * a, a); }`, 3, {}, { polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 });
  }
  ring(now: number, p: THREE.Vector3, n: THREE.Vector3, size: number, frames: number, look: 'bell' | 'dust' | 'wave' | 'toll', t: Tint) { this.put(now + frames, [p.x, p.y, p.z, now], [n.x, n.y, n.z, frames], [size, look === 'bell' ? 0 : look === 'dust' ? 1 : look === 'wave' ? 2 : 3, tint(t), Math.random()]); }
}

/** Broken stone, thrown wax and shreds of cloth. Real lumps in the real light, that land, lie there, and sink. */
export class Chips {
  readonly mesh: THREE.InstancedMesh; private readonly bits: { p: THREE.Vector3; v: THREE.Vector3; ax: THREE.Vector3; born: number; life: number; s: THREE.Vector3; spin: number; g: number; drag: number; keep: number }[] = []; private i = 0; private until = -1; on = true; private readonly n = 44; private readonly m = new THREE.Matrix4(); private readonly q = new THREE.Quaternion(); private readonly o = new THREE.Vector3(); private readonly s = new THREE.Vector3(); private readonly c = new THREE.Color();
  constructor(scene: THREE.Scene) {
    const g = new THREE.IcosahedronGeometry(1, 0), p = g.getAttribute('position'), seen = new Map<string, number>(); for (let i = 0; i < p.count; i++) { const k = `${p.getX(i).toFixed(2)},${p.getY(i).toFixed(2)},${p.getZ(i).toFixed(2)}`; let r = seen.get(k); if (r === undefined) seen.set(k, (r = 0.62 + 0.55 * (((seen.size * 7) % 12) / 11))); p.setXYZ(i, p.getX(i) * r, p.getY(i) * r * 0.72, p.getZ(i) * r); } g.computeVertexNormals();
    this.mesh = new THREE.InstancedMesh(g, dusk(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82, metalness: 0 }), { fill: 1.4 }), this.n); this.mesh.frustumCulled = false; this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); for (let i = 0; i < this.n; i++) { this.bits.push({ p: new THREE.Vector3(), v: new THREE.Vector3(), ax: new THREE.Vector3(1, 0, 0), born: -1e6, life: 0, s: new THREE.Vector3(), spin: 0, g: 9, drag: 1, keep: 0.3 }); this.mesh.setColorAt(i, this.c); this.mesh.setMatrixAt(i, this.m.makeScale(0, 0, 0)); } this.mesh.visible = false; scene.add(this.mesh);
  }
  chip(now: number, p: THREE.Vector3, v: THREE.Vector3, life: number, size: THREE.Vector3, color: number, o: { g: number; drag: number; keep: number }) { const b = this.bits[this.i]!; b.p.copy(p); b.v.copy(v); b.ax.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(); b.s.copy(size); Object.assign(b, { born: now, life, spin: (4 + Math.random() * 14) * (Math.random() < 0.5 ? -1 : 1), ...o }); this.mesh.setColorAt(this.i, this.c.set(color)); this.mesh.instanceColor!.needsUpdate = true; this.i = (this.i + 1) % this.n; this.until = Math.max(this.until, now + life); }
  clear() { for (const b of this.bits) b.born = -1e6; this.until = -1; }
  update(now: number) {
    this.mesh.visible = this.on && now < this.until; if (!this.mesh.visible) return;
    this.bits.forEach((b, i) => {
      const age = now - b.born; if (age < 0 || age >= b.life) { this.mesh.setMatrixAt(i, this.m.makeScale(0, 0, 0)); return; }
      // It stops turning when it stops bouncing.
      const t = age / 60, lie = b.s.y * 0.5, k = fly(this.o, b.p, b.v, t, b.g, b.drag, b.keep, lie), turn = b.spin * (k > 2 ? this.rest(b) : t); this.q.setFromAxisAngle(b.ax, turn); if (k > 0) this.q.slerp(this.flat, Math.min(1, k * 0.34)); const gone = Math.max(0, 1 - (b.life - age) / 40); this.o.y -= gone * b.s.y * 1.6; this.mesh.setMatrixAt(i, this.m.compose(this.o, this.q, this.s.copy(b.s).multiplyScalar(Math.min(1, age * 0.8 + 0.2) * (1 - gone * 0.3))));
    }); this.mesh.instanceMatrix.needsUpdate = true;
  }
  private readonly flat = new THREE.Quaternion(); private rest(b: { v: THREE.Vector3; p: THREE.Vector3; g: number }) { return (b.v.y + Math.sqrt(b.v.y ** 2 + 2 * b.g * Math.max(b.p.y, 0))) / b.g; }
  get alive() { return this.mesh.visible; }
}

/** How many frames of a swing hang in the air, and how finely each frame of it is drawn. */
export const HANG = 14, FINE = 10;
const POINTS = (HANG + 6) * FINE;
/** The curved ribbon behind a weapon: a thin hot edge, a painted body, and a tail that tears along the brush strokes. */
export class Ribbon {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; readonly haze: THREE.Mesh; private readonly pts: { a: THREE.Vector3; b: THREE.Vector3; /** As the fight had them. */ ra: THREE.Vector3; rb: THREE.Vector3; born: number; far: number; fast: number }[] = []; private readonly pos: THREE.BufferAttribute; private readonly inf: THREE.BufferAttribute; on = true; /** How far the tip moved in the last frame, and which way. */ readonly going = new THREE.Vector3(0, -1, 0); private far = 0; private dirty = false; readonly look = { uHot: { value: new THREE.Color() }, uBody: { value: new THREE.Color() }, uEdge: { value: 1 }, uSolid: { value: 0.7 } };
  constructor(scene: THREE.Scene, warp: THREE.Scene) {
    const g = new THREE.BufferGeometry(), idx: number[] = []; this.pos = new THREE.BufferAttribute(new Float32Array(POINTS * 6), 3); this.inf = new THREE.BufferAttribute(new Float32Array(POINTS * 8), 4); for (const a of [this.pos, this.inf]) a.setUsage(THREE.DynamicDrawUsage); for (let i = 0; i < POINTS - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3); g.setAttribute('position', this.pos); g.setAttribute('inf', this.inf); g.setIndex(idx); g.setDrawRange(0, 0);
    const vertexShader = 'attribute vec4 inf; varying vec4 vI; varying vec3 vAir; void main() { vI = inf; vec4 mv = viewMatrix * vec4(position, 1.0); vAir = (vec4(mv.xyz, 0.0) * viewMatrix).xyz; gl_Position = projectionMatrix * mv; }';
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...air, ...kit, ...this.look }, side: THREE.DoubleSide, ...OVER, vertexShader, fragmentShader: `${AIR_GLSL} ${PAINT} uniform vec3 uHot, uBody; uniform float uEdge, uSolid; varying vec4 vI;
      // vI: when this part was drawn, how far along the swing, 0 near the hand to 1 at the tip, how fast it was moving.
      void main() { float age = uNow - vI.x, k = age / ${HANG.toFixed(1)}; if (age < 0.0 || k >= 1.0) discard; float v = vI.z; vec2 s1 = texture2D(uStroke, vec2(vI.y * 0.42, v * 0.62 + 0.13)).rg; float s2 = texture2D(uStroke, vec2(vI.y * 0.19 + 0.4, v * 1.35)).r, paint = s1.r * 0.44 + s2 * 0.36 + s1.g * 0.20;
        // It draws in towards its outer edge as it ages, and what is left tears along the strokes.
        float lo = mix(0.16, 0.80, pow(k, 0.62)), wide = smoothstep(lo, lo + 0.34, v) * smoothstep(1.0, 0.975, v), tear = smoothstep(k * 1.02 - 0.10, k * 1.02 + 0.16, paint), a = wide * tear * uSolid * vI.w * (1.0 - k * k);
        float front = exp(-age * 2.3) * smoothstep(0.10, 0.75, v), line = smoothstep(0.90, 0.965, v) * smoothstep(1.0, 0.985, v) * exp(-age * 0.26) * (0.45 + 0.55 * tear), dry = 0.35 + 0.65 * smoothstep(0.25, 0.75, paint);
        vec3 c = airy(uBody * (0.35 + 1.0 * paint * paint)) * a + uHot * (front * dry * 0.62 + line * 1.3) * uEdge * vI.w; gl_FragColor = vec4(c, a); }` })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 9; this.mesh.visible = false; scene.add(this.mesh);
    // On High only: the same ribbon, drawn small, saying which way to bend what is behind it.
    this.haze = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...kit }, side: THREE.DoubleSide, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader, fragmentShader: `uniform float uNow; varying vec4 vI; varying vec3 vAir; void main() { float age = uNow - vI.x, k = age / ${HANG.toFixed(1)}; if (age < 0.0 || k >= 1.0) discard; vec2 d = vec2(dFdx(vI.y), dFdy(vI.y)); d /= max(length(d), 1e-5); gl_FragColor = vec4(d * 0.0075 * vI.w * (1.0 - k) * (1.0 - k) * smoothstep(0.1, 0.6, vI.z) * smoothstep(1.0, 0.9, vI.z), 0.0, 1.0); }` })); this.haze.frustumCulled = false; this.haze.visible = false; warp.add(this.haze);
  }
  /** One spot of the blade's path. The fight calls this several times a frame, along the very curve the drawn weapon follows. */
  add(born: number, tip: THREE.Vector3, base: THREE.Vector3) {
    const l = this.pts.at(-1), step = l ? tip.distanceTo(l.ra) : 0; if (l && step > 1e-4 && !this.fresh) this.going.copy(tip).sub(l.ra); this.far += step; if (!l || this.fresh) this.start = this.far; this.pts.push({ a: tip.clone(), b: base.clone(), ra: tip.clone(), rb: base.clone(), born, far: this.far, fast: l && !this.fresh ? THREE.MathUtils.smoothstep(step * FINE, 0.05, 0.26) * THREE.MathUtils.smoothstep(this.far - this.start, 0, 0.55) : 0 }); this.run = this.fresh || !l ? 1 : this.run + 1; this.fresh = false; this.dirty = true;
  }
  /**
   * Turns the path into one bending curve. A fast weapon turns by a lot in a sixtieth of a second, and without this the edge
   * of its ribbon is a row of straight pieces. The last few points stay exactly where the weapon is.
   */
  round() {
    const n = this.pts.length, h = FINE / 2, first = n - this.run; for (let i = Math.max(first, n - 2 * FINE); i < n; i++) { const w = Math.min(h, n - 1 - i, i - first), p = this.pts[i]!; p.a.set(0, 0, 0); p.b.set(0, 0, 0); for (let j = i - w; j <= i + w; j++) { const q = this.pts[j]!; p.a.addScaledVector(q.ra, 1 / (2 * w + 1)); p.b.addScaledVector(q.rb, 1 / (2 * w + 1)); } }
    this.dirty = true;
  }
  /** Leaves what is there hanging and begins again elsewhere. */ lift() { const l = this.pts.at(-1); if (l) this.pts.push({ ...l, a: l.a.clone(), b: l.b.clone(), fast: 0 }); this.fresh = true; } private fresh = false; private start = 0; private run = 0;
  clear() { this.pts.length = 0; this.run = 0; this.far = Math.random() * 7; this.dirty = true; }
  update(now: number) {
    while (this.pts.length && (now - this.pts[0]!.born > HANG + 1 || this.pts.length > POINTS)) { this.pts.shift(); this.run = Math.min(this.run, this.pts.length); this.dirty = true; }
    this.mesh.visible = this.haze.visible = this.on && this.pts.length > 2; if (!this.dirty) return; this.dirty = false;
    this.pts.forEach((p, i) => { this.pos.setXYZ(i * 2, p.b.x, p.b.y, p.b.z); this.pos.setXYZ(i * 2 + 1, p.a.x, p.a.y, p.a.z); const f = i ? p.fast : 0; this.inf.setXYZW(i * 2, p.born, p.far, 0, f); this.inf.setXYZW(i * 2 + 1, p.born, p.far, 1, f); }); this.pos.needsUpdate = this.inf.needsUpdate = true; this.mesh.geometry.setDrawRange(0, Math.max(0, this.pts.length - 1) * 6);
  }
  get length() { return this.pts.length; }
}

/** Two real lights, and only two. A third blow takes over from the older one. */
export class Lights {
  private readonly slots = [0, 1].map(() => ({ born: -1e6, frames: 1, power: 0 })); private i = 0; on = true;
  light(now: number, p: THREE.Vector3, t: Tint, power: number, frames: number) { const s = this.slots[this.i]!; Object.assign(s, { born: now, frames, power }); air.uFx.value[this.i]!.set(p.x, p.y, p.z, 0); air.uFxC.value[this.i]!.setRGB(...(TINTS[t].lamp as unknown as [number, number, number])); this.i ^= 1; }
  clear() { for (const s of this.slots) s.born = -1e6; }
  /** Full for three frames, then gone fast. */
  update(now: number) { this.slots.forEach((s, i) => { const a = now - s.born, k = Math.max(0, 1 - Math.max(0, a - 2) / Math.max(1, s.frames - 2)); air.uFx.value[i]!.w = this.on && a >= 0 && a < s.frames ? s.power * k * k * (0.3 + 0.7 * kit.uFlash.value) : 0; }); }
}
