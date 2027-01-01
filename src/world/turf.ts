import * as THREE from 'three';
import { craft, LAYER } from '../assets/craft';
import { assets } from '../assets/registry';
import { Rng, TAU } from '../core/math';
import { kitModel, type ModelName } from './kit';
import type { Cover } from '../data/regions';

/** What every region's ground is made of. */
export interface Soil { turf: number; dry: number; soil: number; rock: number; rockDark: number; cover: Cover }
const C = (h: number) => new THREE.Color(h);

/** Each ground has its own say after the turf and the soil are mixed. They read `turf`, `soil`, `bare` and leave `gc`; `sf.y` is how dry it looks. */
const TOOLS = `
      vec4 h4(vec2 p) { vec4 q = fract(vec4(p.xyxy) * vec4(0.1031, 0.1030, 0.0973, 0.1099)); q += dot(q, q.wzxy + 33.33); return fract((q.xxyz + q.yzzw) * q.zywx); }`;
const COVER: Record<Cover, { head: string; body: string }> = {
  meadow: { head: '', body: 'vec3 gc = mix(turf, soil, bare); gc *= 1.0 - 0.8 * bare * (1.0 - bare);' },
  // A carpet of them, each one its own colour, thinner where feet go.
  leaves: {
    head: `${TOOLS}
      vec3 litter(vec3 base, vec2 p, float k, float amount) { vec2 q = p * k, i = floor(q), f = fract(q) - 0.5; vec4 h = h4(i); float a = h.x * 6.283, px = length(fwidth(q)); f += (h.yz - 0.5) * 0.34; f = vec2(f.x * cos(a) - f.y * sin(a), f.x * sin(a) + f.y * cos(a));
        float w = 0.17 * (1.0 - 3.2 * f.x * f.x), on = smoothstep(px * 0.7 + 0.01, -px * 0.7, abs(f.y) - w) * step(h.w, amount) * smoothstep(0.55, 0.15, px); float n = fract(h.w * 17.3);
        vec3 c = n < 0.3 ? vec3(0.80, 0.36, 0.035) : n < 0.55 ? vec3(0.56, 0.12, 0.03) : n < 0.8 ? vec3(0.86, 0.52, 0.07) : vec3(0.36, 0.11, 0.035); c *= 0.66 + 0.5 * h.y - 0.28 * smoothstep(0.03, 0.0, abs(f.y));
        return mix(base * (1.0 - 0.34 * smoothstep(0.1, 0.0, abs(f.y + 0.06) - w) * step(h.w, amount) * smoothstep(0.4, 0.1, px)), c, on); }`,
    body: `turf = mix(turf, vec3(0.50, 0.17, 0.05), smoothstep(0.5, 0.8, g2) * 0.5); vec3 gc = mix(turf, soil, bare); gc *= 1.0 - 0.5 * bare * (1.0 - bare);
        { float most = mix(0.95, 0.3, smoothstep(0.1, 0.9, bare)) * smoothstep(0.55, 0.8, gn.y); if (length(vViewPosition) < 46.0) { gc = litter(gc, vWPos.xz, 3.1, most * 0.8); gc = litter(gc, vWPos.xz * mat2(0.8, 0.6, -0.6, 0.8) + 7.3, 4.3, most); } }`,
  },
  // Cushions of it, wet and dark between.
  moss: { head: '', body: `turf = mix(turf * 0.72, vec3(0.13, 0.34, 0.14), smoothstep(0.45, 0.75, g1 * 0.5 + g2 * 0.6) * 0.75); vec3 gc = mix(turf, soil, bare); gc *= 1.0 - 0.7 * bare * (1.0 - bare); sf.y = mix(0.8, 0.42, smoothstep(0.55, 0.3, g2));` },
  // The wind combs it one way, and the grass holds on where it can.
  dune: { head: '', body: `float wv = vWPos.x * 3.6 + vWPos.z * 1.5 + sin(vWPos.z * 0.8 + sin(vWPos.x * 0.31) * 2.0) * 1.3 + g2 * 5.0, wpx = fwidth(wv), rip = sin(wv) * smoothstep(1.6, 0.4, wpx) * (1.0 - mk.a);
        vec3 gc = mix(turf, soil, bare) * (0.93 + 0.09 * rip + 0.1 * (g3 - 0.5)); gc = mix(gc, vec3(0.34, 0.42, 0.16), smoothstep(0.6, 0.78, g2 + (g1 - 0.5) * 0.3) * (1.0 - bare) * 0.42); gc *= 1.0 - 0.42 * mk.a * smoothstep(0.5, 0.25, g2) * smoothstep(1.2, 0.0, vWPos.y);` },
  // Every path is paved here, and every stone of it is wet.
  setts: {
    head: `${TOOLS}
      uniform vec3 uSheen;`,
    body: `vec3 gc = mix(turf, soil, bare); float pool = 0.0; if (bare > 0.02) { vec2 q = vWPos.xz * vec2(2.5, 3.5) + vec2(sin(vWPos.z * 0.35), sin(vWPos.x * 0.3)) * 0.6; q.x += 0.5 * mod(floor(q.y), 2.0); vec2 i = floor(q), f = fract(q) - 0.5; vec4 h = h4(i); float px = length(fwidth(q)), near = smoothstep(0.7, 0.2, px), e = max(abs(f.x) * 1.02, abs(f.y) * 1.04) + 0.14 * dot(f, f) + (h.x - 0.5) * 0.05;
          float joint = smoothstep(0.40, 0.49, e); vec3 st = mix(vec3(0.20, 0.235, 0.30), vec3(0.36, 0.36, 0.40), h.y); st = mix(st, vec3(0.38, 0.25, 0.22), step(0.86, h.z)); st *= (0.82 + 0.4 * g3) * (1.14 - 1.1 * dot(f, f)); st = mix(st, vec3(0.07, 0.085, 0.08), joint * near * 0.85); st = mix(vec3(0.235, 0.26, 0.31), st, 0.25 + 0.75 * near); gc = mix(turf, st, smoothstep(0.1, 0.5, bare - 0.25 * joint * near));
          pool = smoothstep(0.50, 0.38, g2 + 0.05 * joint) * bare * (1.0 - mk.a); float fres = pow(1.0 - clamp(dot(normalize(cameraPosition - vWPos), vec3(0.0, 1.0, 0.0)), 0.0, 1.0), 2.2); sf.y = mix(0.55, 0.12, pool); gc *= 1.0 - 0.35 * pool; gc = mix(gc, uSheen, bare * (1.0 - mk.a) * fres * mix(0.16 * (1.0 - joint * near), 0.72, pool)); }
        gc = mix(gc, gc * 0.85, 1.0 - bare);`,
  },
};
/** Turf that wears through to soil, and stone in beds where it is too steep for either. `mask`: r worn, g shade, b damp, a sand. */
export function turf(mask: THREE.Texture, span: number, look: Soil, wet: { value: number }, sheen = new THREE.Color()): THREE.Material {
  const cover = COVER[look.cover];
  return craft({
    surf: [LAYER.soil, 0.96, 0, 1], world: true, color: 0xffffff, key: `place-ground${span}${look.cover}`,
    uniforms: { uMask: { value: mask }, uTurf: { value: C(look.turf) }, uDry: { value: C(look.dry) }, uSoil: { value: C(look.soil) }, uRock: { value: C(look.rock) }, uRockD: { value: C(look.rockDark) }, uWet: wet, uSheen: { value: sheen } },
    fragmentHead: `uniform sampler2D uMask; uniform vec3 uTurf, uDry, uSoil, uRock, uRockD; uniform float uWet;
      // Seen from above only one face of the three ever counts.
      float top(vec3 p, float layer) { return texture(uDetail, vec3(p.xz * SC[int(layer + 0.5)], layer)).r; }
      float side(vec3 p, vec3 n, float layer, vec3 dx, vec3 dy) { float k = SC[int(layer + 0.5)]; vec3 w = pow(abs(n), vec3(5.0)); w /= w.x + w.y + w.z; p *= k; dx *= k; dy *= k; return textureGrad(uDetail, vec3(p.zy, layer), dx.zy, dy.zy).r * w.x + textureGrad(uDetail, vec3(p.xz, layer), dx.xz, dy.xz).r * w.y + textureGrad(uDetail, vec3(p.xy, layer), dx.xy, dy.xy).r * w.z; }${cover.head}`,
    fragment: `vec4 mk = texture2D(uMask, vWPos.xz / ${span.toFixed(1)} + 0.5); vec3 gn = normalize(vCN);
        float g1 = top(vWPos, 6.0), g2 = top(vWPos * 0.21 + 3.0, 5.0), g3 = top(vWPos * 1.7, 0.0); vec3 pdx = dFdx(vWPos), pdy = dFdy(vWPos);
        float bare = smoothstep(0.42, 0.56, max(mk.r, mk.a) + (g1 - 0.5) * 0.75 + (g2 - 0.5) * 0.12);
        vec3 turf = mix(uTurf, uDry, smoothstep(0.35, 0.95, g2 + (g3 - 0.5) * 0.35) * 0.7) * (0.8 + 0.5 * g3);
        vec3 soil = mix(uSoil, uSoil * 0.76, smoothstep(0.35, 0.65, g2)); soil = mix(soil, uRock * 0.95, smoothstep(0.7, 0.8, g1) * 0.7 * (1.0 - mk.a));
        // Ripples the last tide left.
        soil *= 1.0 - 0.13 * mk.a * smoothstep(0.1, 0.9, sin(vWPos.z * 5.2 + sin(vWPos.x * 0.7) * 1.4 + g2 * 9.0));
        ${cover.body}
        float steep = smoothstep(0.80, 0.66, gn.y + (g2 - 0.5) * 0.16);
        if (steep > 0.0) { vec3 flatW = vec3(0.11, 0.03, 0.11); float lean = sin(vWPos.x * 0.11) * 1.7 + sin(vWPos.z * 0.09) * 1.9 + g2 * 2.6, slab = side(vWPos * flatW + 5.0, gn, 5.0, pdx * flatW, pdy * flatW), bed = smoothstep(0.18, 0.82, 0.5 + 0.30 * sin(vWPos.y * 0.83 + lean) + 0.20 * sin(vWPos.y * 2.17 + lean * 1.9 + slab * 5.0) + 0.16 * sin(vWPos.y * 5.3 + lean * 2.7) * slab) * (0.55 + 0.9 * slab);
          // Ruled lines, from across the water. There it is gullies and big patches of shade instead.
          float off = smoothstep(70.0, 190.0, distance(cameraPosition, vWPos)); if (off > 0.0) { vec3 gully = vec3(0.021, 0.006, 0.021), patchy = vec3(0.009, 0.013, 0.009); float cut = side(vWPos * gully, gn, 5.0, pdx * gully, pdy * gully), blot = side(vWPos * patchy + 3.0, gn, 5.0, pdx * patchy, pdy * patchy); bed = mix(bed, smoothstep(0.2, 0.85, cut * 0.75 + blot * 0.55 + 0.1 * (bed - 0.5)), off * 0.88); }
          gc = mix(gc, mix(uRockD, uRock, bed) * (0.72 + 0.62 * side(vWPos * 0.23 + 1.7, gn, 5.0, pdx * 0.23, pdy * 0.23)), steep); }
        gc = mix(gc, gc * 0.62, mk.b * 0.7); gc *= 1.0 - mk.g; gc *= 1.0 - 0.34 * smoothstep(0.5, 0.05, vWPos.y - uWet);
        diffuseColor.rgb = gc;`,
  });
}

/** Eight thin bent blades. */
export function tuft(rng: Rng): THREE.BufferGeometry {
  const p: number[] = [], h: number[] = [];
  for (let i = 0; i < 8; i++) {
    const a = rng.next() * TAU, r = Math.sqrt(rng.next()) * 0.2, x = Math.sin(a) * r, z = Math.cos(a) * r, f = rng.next() * TAU, w = 0.013, cx = Math.cos(f) * w, cz = Math.sin(f) * w, ht = rng.range(0.12, 0.28), lx = Math.sin(f) * ht * 0.45 + ht * 0.3, lz = Math.cos(f) * ht * 0.45, m = [x + lx * 0.3, ht * 0.6, z + lz * 0.3], e = [x + lx, ht * 0.92, z + lz];
    p.push(x - cx, 0, z - cz, x + cx, 0, z + cz, m[0]! + cx * 0.7, m[1]!, m[2]! + cz * 0.7, x - cx, 0, z - cz, m[0]! + cx * 0.7, m[1]!, m[2]! + cz * 0.7, m[0]! - cx * 0.7, m[1]!, m[2]! - cz * 0.7, m[0]! - cx * 0.7, m[1]!, m[2]! - cz * 0.7, m[0]! + cx * 0.7, m[1]!, m[2]! + cz * 0.7, e[0]!, e[1]!, e[2]!); h.push(0, 0, 0.5, 0, 0.5, 0.5, 0.5, 0.5, 1);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(h.flatMap(() => [0, 1, 0]), 3)); g.setAttribute('aTip', new THREE.Float32BufferAttribute(h, 1)); return g;
}

/** Every loose rock was painted the same lilac. This turns it into the rock of the place it is in. */
export const stone = (rock: number) => { const a = C(rock), b = C(0xb09cc0); return new THREE.Color(a.r / b.r, a.g / b.g, a.b / b.b); };

export type Stamps = { m: THREE.Matrix4; c: THREE.Color }[];
/** Draw many copies of one model, split by map sector so what is behind you costs nothing. */
export function stamp(scene: THREE.Scene, solid: THREE.Material, lit: THREE.Material, model: ModelName, list: Stamps, shadow = true) {
  const kit = kitModel(model), parts: { g: THREE.BufferGeometry; mat: THREE.Material; at?: THREE.Matrix4 }[] = [];
  if (kit) { parts.push({ g: kit.solid, mat: solid }); if (kit.lit) parts.push({ g: kit.lit, mat: lit }); }
  else { const o = assets.room()?.getObjectByName(model); if (!o) return; o.updateWorldMatrix(true, true); o.traverse((q) => { const m = q as THREE.Mesh; if (m.isMesh) parts.push({ g: m.geometry, mat: solid, at: new THREE.Matrix4().copy(o.matrix).setPosition(0, o.position.y, 0) }); }); }
  const S = 34, sectors = new Map<string, Stamps>(), v = new THREE.Vector3();
  for (const e of list) { v.setFromMatrixPosition(e.m); const k = `${Math.floor(v.x / S)},${Math.floor(v.z / S)}`; (sectors.get(k) ?? sectors.set(k, []).get(k)!).push(e); }
  for (const l of sectors.values()) for (const part of parts) {
    const mesh = new THREE.InstancedMesh(part.g, part.mat, l.length); l.forEach((e, i) => { mesh.setMatrixAt(i, part.at ? e.m.clone().multiply(part.at) : e.m); if (part.mat === solid) mesh.setColorAt(i, e.c); });
    mesh.castShadow = shadow && part.mat === solid; mesh.receiveShadow = true; mesh.computeBoundingSphere(); scene.add(mesh);
  }
}
