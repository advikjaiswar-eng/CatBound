import * as THREE from 'three';
import type { EnemyId } from '../data/enemies';
import type { WeaponId } from '../data/weapons';
import { craft, fur, furMesh, loadDetail } from './craft';
import { toon } from './materials';
import fluffmiteUrl from './craft/fluffmite.glb?url';
import heroUrl from './craft/hero.glb?url';
import roomUrl from './craft/room.glb?url';
import swordUrl from './craft/sword.glb?url';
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

/** Our own sculpts, built by tools/sculpt. `fur` is strand length in metres and how far it droops. */
const SCULPTS: { id: ModelId; url: string; fur?: [number, number] }[] = [
  { id: 'hero', url: heroUrl, fur: [0.026, 0.5] }, { id: 'sword', url: swordUrl }, { id: 'fluffmite', url: fluffmiteUrl, fur: [0.055, 0.35] },
];
/** Bytes of a bundled file, whether it was emitted or inlined. */
const bytes = async (url: string): Promise<ArrayBuffer> => url.startsWith('data:') ? Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), (c) => c.charCodeAt(0)).buffer : (await fetch(url)).arrayBuffer();

class Assets {
  private roomModel: THREE.Object3D | null = null;
  private readonly templates = new Map<ModelId, THREE.Object3D>();

  /** Every piece of Kettle Rise, by name. */
  room() { return this.roomModel; }

  async preload() {
    await Promise.all([this.sculpts().catch((err: unknown) => console.warn('Sculpted models failed to load; using the simple versions.', err)), this.files()]);
  }

  private async sculpts() {
    const [{ GLTFLoader }] = await Promise.all([import('three/addons/loaders/GLTFLoader.js'), loadDetail()]), loader = new GLTFLoader();
    const load = async (url: string) => (await loader.parseAsync(await bytes(url), '')).scene;
    const [room, ...models] = await Promise.all([load(roomUrl), ...SCULPTS.map((s) => load(s.url))]);
    SCULPTS.forEach((s, i) => {
      const skin = craft(), hair = s.fur && fur(...s.fur), meshes: THREE.Mesh[] = [];
      models[i]!.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh); });
      for (const m of meshes) { m.material = skin; m.castShadow = m.receiveShadow = true; if (hair) m.add(furMesh(m, hair)); }
      this.templates.set(s.id, models[i]!);
    });
    this.roomModel = room!;
  }

  private async files() {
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
