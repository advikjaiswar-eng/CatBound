import * as THREE from 'three';
import { craft, LAYER } from '../assets/craft';
import { assets } from '../assets/registry';
import { Rng, TAU } from '../core/math';
import { kitModel, type ModelName } from './kit';

/** What every region's ground is made of. */
export interface Soil { turf: number; dry: number; soil: number; rock: number; rockDark: number }
const C = (h: number) => new THREE.Color(h);

/** Turf that wears through to soil, and stone in beds where it is too steep for either. `mask`: r worn, g shade, b damp, a sand. */
export function turf(mask: THREE.Texture, span: number, look: Soil, wet: { value: number }): THREE.Material {
  return craft({
    surf: [LAYER.soil, 0.96, 0, 1], world: true, color: 0xffffff, key: `place-ground${span}`,
    uniforms: { uMask: { value: mask }, uTurf: { value: C(look.turf) }, uDry: { value: C(look.dry) }, uSoil: { value: C(look.soil) }, uRock: { value: C(look.rock) }, uRockD: { value: C(look.rockDark) }, uWet: wet },
    fragmentHead: `uniform sampler2D uMask; uniform vec3 uTurf, uDry, uSoil, uRock, uRockD; uniform float uWet;
      // Seen from above only one face of the three ever counts.
      float top(vec3 p, float layer) { return texture(uDetail, vec3(p.xz * SC[int(layer + 0.5)], layer)).r; }
      float side(vec3 p, vec3 n, float layer, vec3 dx, vec3 dy) { float k = SC[int(layer + 0.5)]; vec3 w = pow(abs(n), vec3(5.0)); w /= w.x + w.y + w.z; p *= k; dx *= k; dy *= k; return textureGrad(uDetail, vec3(p.zy, layer), dx.zy, dy.zy).r * w.x + textureGrad(uDetail, vec3(p.xz, layer), dx.xz, dy.xz).r * w.y + textureGrad(uDetail, vec3(p.xy, layer), dx.xy, dy.xy).r * w.z; }`,
    fragment: `vec4 mk = texture2D(uMask, vWPos.xz / ${span.toFixed(1)} + 0.5); vec3 gn = normalize(vCN);
        float g1 = top(vWPos, 6.0), g2 = top(vWPos * 0.21 + 3.0, 5.0), g3 = top(vWPos * 1.7, 0.0); vec3 pdx = dFdx(vWPos), pdy = dFdy(vWPos);
        float bare = smoothstep(0.42, 0.56, max(mk.r, mk.a) + (g1 - 0.5) * 0.75 + (g2 - 0.5) * 0.12);
        vec3 turf = mix(uTurf, uDry, smoothstep(0.35, 0.95, g2 + (g3 - 0.5) * 0.35) * 0.7) * (0.8 + 0.5 * g3);
        vec3 soil = mix(uSoil, uSoil * 0.76, smoothstep(0.35, 0.65, g2)); soil = mix(soil, uRock * 0.95, smoothstep(0.7, 0.8, g1) * 0.7 * (1.0 - mk.a));
        // Ripples the last tide left.
        soil *= 1.0 - 0.13 * mk.a * smoothstep(0.1, 0.9, sin(vWPos.z * 5.2 + sin(vWPos.x * 0.7) * 1.4 + g2 * 9.0));
        vec3 gc = mix(turf, soil, bare); gc *= 1.0 - 0.8 * bare * (1.0 - bare);
        float steep = smoothstep(0.80, 0.66, gn.y + (g2 - 0.5) * 0.16);
        if (steep > 0.0) { vec3 flatW = vec3(0.11, 0.03, 0.11); float lean = sin(vWPos.x * 0.11) * 1.7 + sin(vWPos.z * 0.09) * 1.9 + g2 * 2.6, slab = side(vWPos * flatW + 5.0, gn, 5.0, pdx * flatW, pdy * flatW), bed = smoothstep(0.18, 0.82, 0.5 + 0.30 * sin(vWPos.y * 0.83 + lean) + 0.20 * sin(vWPos.y * 2.17 + lean * 1.9 + slab * 5.0) + 0.16 * sin(vWPos.y * 5.3 + lean * 2.7) * slab) * (0.55 + 0.9 * slab);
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
