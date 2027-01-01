import * as THREE from 'three';
import { shared } from './materials';
import detailUrl from './craft/detail.jpg?url';

/**
 * Real surfaces on simple shapes. Colour is painted per vertex from the palette; the scan only adds
 * grain, wear and small relief. `_surf` per vertex: layer / 16, roughness, metalness, relief.
 */
export const LAYER = { fur: 0, linen: 1, knit: 2, leather: 3, wood: 4, rock: 5, soil: 6, bark: 7, metal: 8 } as const;
const LAYERS = 10, SIZE = 512;
/** Repeats per metre for each layer, so texture density matches real cloth, stone and wood. */
const SCALE = [3.4, 2.6, 4.2, 2.6, 1.1, 0.42, 0.7, 0.8, 1.5, 3.6];

const detail = new THREE.DataArrayTexture(new Uint8Array(LAYERS).fill(128), 1, 1, LAYERS);
detail.format = THREE.RedFormat; detail.needsUpdate = true;
export const uDetail = { value: detail as THREE.DataArrayTexture };

/** Must finish before the first material compiles. */
export async function loadDetail() {
  const img = new Image(); img.src = detailUrl; await img.decode();
  const c = document.createElement('canvas'); c.width = SIZE; c.height = SIZE * LAYERS;
  const g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(img, 0, 0);
  const px = g.getImageData(0, 0, SIZE, SIZE * LAYERS).data, one = new Uint8Array(SIZE * SIZE * LAYERS);
  for (let i = 0; i < one.length; i++) one[i] = px[i * 4]!;
  const t = new THREE.DataArrayTexture(one, SIZE, SIZE, LAYERS);
  t.format = THREE.RedFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  uDetail.value = t;
}

export const DETAIL_GLSL = `
  precision highp sampler2DArray;
  uniform sampler2DArray uDetail;
  const float SC[${LAYERS}] = float[${LAYERS}](${SCALE.map((s) => s.toFixed(2)).join(',')});
  float grain(vec3 p, vec3 n, float layer) {
    float k = SC[int(layer + 0.5)]; vec3 w = pow(abs(n), vec3(5.0)); w /= w.x + w.y + w.z; p *= k;
    return texture(uDetail, vec3(p.zy, layer)).r * w.x + texture(uDetail, vec3(p.xz, layer)).r * w.y + texture(uDetail, vec3(p.xy, layer)).r * w.z;
  }
  vec3 bumped(vec3 viewPos, vec3 n, vec3 p, vec3 pn, float layer, float h, float amount) {
    float hx = grain(p + dFdx(p), pn, layer) - h, hy = grain(p + dFdy(p), pn, layer) - h;
    vec3 sx = dFdx(viewPos), sy = dFdy(viewPos), r1 = cross(sy, n), r2 = cross(n, sx); float det = dot(sx, r1);
    return normalize(abs(det) * n - sign(det) * (hx * r1 + hy * r2) * amount);
  }`;

export interface CraftOptions {
  /** Same surface everywhere, for meshes without `_surf`. */
  surf?: [layer: number, rough: number, metal: number, relief: number];
  color?: number; doubleSide?: boolean; dissolve?: boolean;
  /** Use the `rest` attribute for the scan, so it sticks to cloth that moves. */
  rest?: boolean;
  /** Scan lookup in world space, for instanced and static scenery. */
  world?: boolean;
  /** Extra vertex and fragment code for scenery. */
  key?: string; vertex?: string; vertexHead?: string; fragment?: string; fragmentHead?: string; uniforms?: Record<string, { value: unknown }>;
}
export type CraftMaterial = THREE.MeshStandardMaterial & { userData: { craft: CraftOptions; again?: () => CraftMaterial; uFlash: { value: number }; uFade: { value: number }; uTint: { value: THREE.Vector4 } } };

/** Hair and lint: thin copies of the skin, each keeping only the strands that reach that far. */
const SHELLS = 10;
export function fur(length: number, droop: number, rest = false): CraftMaterial {
  const m = craft({ rest,
    key: `fur${length}|${droop}`,
    vertexHead: 'varying float vShell;',
    vertex: `vShell = (float(gl_InstanceID) + 1.0) / ${SHELLS}.0;
      { float L = ${length.toFixed(4)} * _surf.w; transformed += (normal * vShell + vec3(0.0, -1.0, -0.45) * vShell * vShell * ${droop.toFixed(2)}) * L; }`,
    fragmentHead: 'varying float vShell;',
    fragment: `{ if (vSurf.x > 0.03 || vSurf.w < 0.06) discard; vec3 fp = vCP + vec3(0.0, 0.35, 0.2) * vShell * 0.012;
      float st = grain(fp, normalize(vCN), 9.0); if (st < vShell * 0.86 + 0.06) discard;
      diffuseColor.rgb *= mix(0.62, 1.22, vShell); }`,
  });
  m.userData.again = () => fur(length, droop, rest);
  return m;
}
/** A mesh that draws `src` once per shell. */
export function furMesh(src: THREE.Mesh, mat: CraftMaterial): THREE.Mesh {
  const g = new THREE.InstancedBufferGeometry(); g.instanceCount = SHELLS;
  const all = src.geometry.index!, sf = src.geometry.getAttribute('_surf'), pick: number[] = [];
  for (let i = 0; i < all.count; i += 3) { const a = all.getX(i); if (sf.getX(a) < 0.03 && sf.getW(a) > 0.05) pick.push(a, all.getX(i + 1), all.getX(i + 2)); }
  g.setIndex(pick);
  for (const [k, a] of Object.entries(src.geometry.attributes)) g.setAttribute(k, a);
  g.boundingSphere = src.geometry.boundingSphere ?? (src.geometry.computeBoundingSphere(), src.geometry.boundingSphere);
  const f = new THREE.Mesh(g, mat); f.name = 'fur'; f.receiveShadow = true;
  return f;
}

export function craft(o: CraftOptions = {}): CraftMaterial {
  const m = new THREE.MeshStandardMaterial({ color: o.color ?? 0xffffff, vertexColors: o.color === undefined, side: o.doubleSide ? THREE.DoubleSide : THREE.FrontSide }) as CraftMaterial;
  const uFlash = { value: 0 }, uFade = { value: 1 }, uTint = { value: new THREE.Vector4(1, 1, 1, 0) };
  m.userData = { craft: o, uFlash, uFade, uTint };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uFlash, uFade, uTint, uDetail, uHero: shared.uHero, uTime: shared.uTime, uLift: shared.uLift, uAsh: shared.uAsh }, o.uniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        varying vec3 vCP; varying vec3 vCN; varying vec3 vWPos; uniform float uTime; uniform vec3 uHero;
        ${o.surf ? '' : 'attribute vec4 _surf; varying vec4 vSurf;'} ${o.rest ? 'attribute vec3 rest;' : ''} ${o.vertexHead ?? ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${o.vertex ?? ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        { vec4 wp = vec4(transformed, 1.0); vec3 wn = objectNormal;
          #ifdef USE_INSTANCING
            wp = instanceMatrix * wp; wn = mat3(instanceMatrix) * wn;
          #endif
          vWPos = (modelMatrix * wp).xyz;
          ${o.world ? 'vCP = vWPos; vCN = normalize(mat3(modelMatrix) * wn);' : `vCP = ${o.rest ? 'rest' : 'position'}; vCN = objectNormal;`}
          ${o.surf ? '' : 'vSurf = _surf;'} }`);
    const surf = o.surf ? `const vec4 SURF = vec4(${(o.surf[0] / 16).toFixed(5)}, ${o.surf.slice(1).map((v) => v.toFixed(3)).join(', ')});` : '';
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vCP; varying vec3 vCN; varying vec3 vWPos; ${o.surf ? surf : 'varying vec4 vSurf;\n#define SURF vSurf'}
        uniform float uFlash, uFade, uTime, uLift, uAsh; uniform vec4 uTint; uniform vec3 uHero;
        ${DETAIL_GLSL} ${o.fragmentHead ?? ''}
        float bayer(vec2 p) { return fract(52.9829189 * fract(dot(floor(p), vec2(0.06711056, 0.00583715)))) * 0.94 + 0.03; }`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        { float keep = uFade;
          ${o.dissolve ? `vec3 ab = uHero - cameraPosition, ap = vWPos - cameraPosition;
          float t = clamp(dot(ap, ab) / dot(ab, ab), 0.0, 1.0);
          keep = min(keep, t > 0.93 ? 1.0 : smoothstep(0.35, 1.1, distance(ap, ab * t)));
          keep = min(keep, smoothstep(0.6, 1.8, length(ap)));
          // A crown of leaves beside the lens goes too, but not the trunk under it.
          if (vWPos.y > uHero.y + 1.9) keep = min(keep, smoothstep(2.6, 5.4, length(ap)));` : ''}
          if (keep < 0.995 && keep < bayer(gl_FragCoord.xy)) discard; }
        vec4 sf = SURF; float cLayer = floor(sf.x * 16.0 + 0.5);`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        ${o.fragment ?? ''}
        float gr = grain(vCP, normalize(vCN), cLayer) - 0.5;
        diffuseColor.rgb *= 1.0 + gr * 1.15 * sf.w;
${o.world || o.dissolve ? `        // Ash. It lies where snow would, and it goes into the low places first.
        if (uAsh > 0.01) { float lies = ${o.world ? 'normalize(vCN).y' : 'abs(normalize(cross(dFdx(vWPos), dFdy(vWPos))).y)'}, ag = grain(vWPos * 0.3 + 2.0, vec3(0.0, 1.0, 0.0), 6.0), af = grain(vWPos * 1.9, vec3(0.0, 1.0, 0.0), 6.0); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.37, 0.365, 0.375) * (0.72 + 0.56 * af), uAsh * smoothstep(0.55, 0.85, lies) * (0.34 + 0.6 * smoothstep(0.34, 0.66, ag))); }` : ''}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(sf.y + gr * 0.45 * (1.0 - sf.y * 0.6), 0.06, 1.0);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = sf.z;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        ${o.key?.startsWith('fur') ? '' : 'normal = bumped(-vViewPosition, normal, vCP, normalize(vCN), cLayer, gr + 0.5, 0.0055 * sf.w);'}`)
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>
        gl_FragColor.rgb = mix(gl_FragColor.rgb, uTint.rgb * (0.45 + 0.75 * dot(gl_FragColor.rgb, vec3(0.3, 0.59, 0.11))), uTint.a);
        gl_FragColor.rgb *= (1.0 + uFlash)${o.world || o.dissolve ? '' : ' * uLift'};`);
  };
  m.customProgramCacheKey = () => `craft|${JSON.stringify([o.surf, o.dissolve, o.rest, o.world, o.key])}`;
  return m;
}
