import * as THREE from 'three';
import type { EnemyId } from '../data/enemies';
import type { WeaponId } from '../data/weapons';
import { toon } from './materials';
import * as build from './models';

export type ModelId = 'hero' | WeaponId | EnemyId | 'tree' | 'yarn' | 'post' | 'lantern';

/**
 * To swap in a real model, put the file in /public and add its path here, e.g.
 *   hero: 'models/hero.glb'
 * Empty on purpose: nothing may point at a file that does not exist. If a file
 * fails to load, the procedural version below is used and a warning is logged.
 * See src/assets/models.ts for the node names each model animates.
 */
export const MODEL_FILES: Partial<Record<ModelId, string>> = {};

const PROCEDURAL: Record<ModelId, () => THREE.Group> = build;

class Assets {
  private readonly templates = new Map<ModelId, THREE.Object3D>();

  async preload() {
    const files = Object.entries(MODEL_FILES) as [ModelId, string][];
    if (!files.length) return;
    const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
    const loader = new GLTFLoader();
    await Promise.all(files.map(async ([id, url]) => {
      try {
        const { scene } = await loader.loadAsync(url);
        scene.traverse((o) => {
          const m = o as THREE.Mesh;
          if (!m.isMesh) return;
          const src = m.material as THREE.MeshStandardMaterial;
          m.material = toon({ color: src.color?.getHex(), map: src.map, vertexColors: src.vertexColors });
        });
        this.templates.set(id, scene);
      } catch (err) { console.warn(`Model "${id}" failed to load from ${url}; using the procedural version.`, err); }
    }));
  }

  /** A fresh copy. Geometry is shared between copies. */
  create(id: ModelId): THREE.Object3D {
    let t = this.templates.get(id);
    if (!t) this.templates.set(id, (t = PROCEDURAL[id]()));
    return t.clone(true);
  }
}
export const assets = new Assets();

/** Named node, or a detached stand-in so partial models still work. */
export const node = (root: THREE.Object3D, name: string): THREE.Object3D => root.getObjectByName(name) ?? new THREE.Object3D();
