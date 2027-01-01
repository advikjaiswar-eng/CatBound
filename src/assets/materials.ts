import * as THREE from 'three';
import { craft, type CraftMaterial } from './craft';

/** Uniforms shared by every material; main.ts updates them once per frame. */
export const shared = {
  uTime: { value: 0 },
  uHero: { value: new THREE.Vector3() },
  /** Ground markers that press the grass flat: x, z, radius, strength. */
  uPress: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, 0, 0)) },
  uRim: { value: new THREE.Color(1, 0.93, 0.8) },
  /** The old areas are lit for flat colour, far too dim for real materials. Goes back to 1 as each area is redone. */
  uLift: { value: 1 },
  /** How much of what fell is lying on the ground, 0 to 1. */
  uAsh: { value: 0 },
};

const ramp = (() => {
  const t = new THREE.DataTexture(new Uint8Array([105, 105, 190, 255, 255]), 5, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
})();

export interface ToonOptions {
  color?: number; vertexColors?: boolean; map?: THREE.Texture | null;
  /** Dissolve where this would come between the camera and the hero. */
  dissolve?: boolean;
  rim?: number; emissive?: number; doubleSide?: boolean;
  /** Tree-canopy sway, in metres per metre of height. */
  sway?: number;
  /** What falls out of the sky can lie on this. */
  ash?: boolean;
}
export type ToonMaterial = THREE.MeshToonMaterial & { userData: { opts: ToonOptions; uFlash: { value: number }; uFade: { value: number }; uTint: { value: THREE.Vector4 } } };

export function toon(opts: ToonOptions = {}): ToonMaterial {
  const m = new THREE.MeshToonMaterial({
    color: opts.color ?? 0xffffff, vertexColors: opts.vertexColors ?? false, gradientMap: ramp,
    emissive: opts.emissive ?? 0, side: opts.doubleSide ? THREE.DoubleSide : THREE.FrontSide,
  }) as unknown as ToonMaterial;
  if (opts.map) m.map = opts.map;
  const uFlash = { value: 0 }, uFade = { value: 1 }, uTint = { value: new THREE.Vector4(1, 1, 1, 0) };
  m.userData = { opts, uFlash, uFade, uTint };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uFlash, uFade, uTint, uHero: shared.uHero, uRim: shared.uRim, uTime: shared.uTime, uAsh: shared.uAsh });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos; uniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        ${opts.sway ? `{ float ph = 0.0;
          #ifdef USE_INSTANCING
            ph = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.23;
          #endif
          float k = max(0.0, transformed.y - 1.2) * ${opts.sway.toFixed(4)};
          transformed.x += sin(uTime * 1.3 + ph) * k; transformed.z += cos(uTime * 1.05 + ph * 1.7) * k * 0.7; }` : ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        { vec4 wp = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            wp = instanceMatrix * wp;
          #endif
          vWPos = (modelMatrix * wp).xyz; }`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vWPos; uniform float uFlash; uniform float uFade; uniform vec4 uTint; uniform vec3 uHero; uniform vec3 uRim; uniform float uAsh;
        float drift(vec2 p){ return 0.5 + 0.22 * sin(p.x * 0.43 + 1.7 * sin(p.y * 0.31)) + 0.18 * sin(p.y * 0.77 + 1.3 * sin(p.x * 0.59)) + 0.1 * sin(p.x * 2.1 + p.y * 1.7); }
        float bayer(vec2 p) { return fract(52.9829189 * fract(dot(floor(p), vec2(0.06711056, 0.00583715)))) * 0.94 + 0.03; }`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        { float keep = uFade;
          ${opts.dissolve ? `vec3 ab = uHero - cameraPosition; vec3 ap = vWPos - cameraPosition;
          float t = clamp(dot(ap, ab) / dot(ab, ab), 0.0, 1.0);
          float gap = distance(ap, ab * t);
          keep = min(keep, t > 0.93 ? 1.0 : smoothstep(0.7, 1.9, gap));
          keep = min(keep, smoothstep(0.8, 2.6, length(ap)));` : ''}
          if (keep < 0.995 && keep < bayer(gl_FragCoord.xy)) discard; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        ${opts.ash ? 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.44, 0.435, 0.45), uAsh * (0.42 + 0.46 * smoothstep(0.3, 0.7, drift(vWPos.xz))));' : ''}`)
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>
        { float rim = 1.0 - max(0.0, dot(normalize(normal), normalize(vViewPosition)));
          gl_FragColor.rgb += uRim * smoothstep(0.62, 0.8, rim) * ${(opts.rim ?? 0.12).toFixed(3)};
          gl_FragColor.rgb = mix(gl_FragColor.rgb, uTint.rgb * (0.45 + 0.75 * dot(gl_FragColor.rgb, vec3(0.3, 0.59, 0.11))), uTint.a);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(1.5), uFlash); }`);
  };
  m.customProgramCacheKey = () => `toon|${opts.dissolve ? 1 : 0}|${opts.rim ?? 0.12}|${opts.sway ?? 0}|${opts.ash ? 1 : 0}`;
  return m;
}

export const outlineMaterial = (() => {
  const m = new THREE.MeshBasicMaterial({ color: 0x2a1c3c, side: THREE.BackSide });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += normalize(normal) * 0.018;');
  };
  return m;
})();

/** Give one instance its own flash/fade uniforms, and ink outlines if asked. */
export function personalise(root: THREE.Object3D, outline: boolean): { flash(v: number): void; fade(v: number): void; tint(r: number, g: number, b: number, a: number): void } {
  const made = new Map<THREE.Material, ToonMaterial | CraftMaterial>();
  const outlines: THREE.Mesh[] = [];
  const meshes: THREE.Mesh[] = [];
  root.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh); });
  for (const mesh of meshes) {
    const src = mesh.material as ToonMaterial, real = (mesh.material as CraftMaterial).userData;
    if (!src.userData?.opts && !real?.craft) continue;
    let mine = made.get(src);
    if (!mine) made.set(src, (mine = real.craft ? real.again?.() ?? craft(real.craft) : toon(src.userData.opts)));
    mesh.material = mine;
    mesh.castShadow = !real.again;
    if (outline && !real.craft) {
      const o = new THREE.Mesh(mesh.geometry, outlineMaterial);
      mesh.add(o); outlines.push(o);
    }
  }
  const mats = [...made.values()];
  return {
    flash: (v) => { for (const m of mats) m.userData.uFlash.value = v; },
    tint: (r, g, b, a) => { for (const m of mats) m.userData.uTint.value.set(r, g, b, a); },
    fade: (v) => { for (const m of mats) m.userData.uFade.value = v; for (const o of outlines) o.visible = v > 0.98; },
  };
}
