import * as THREE from 'three';
import { LANTERN, MAP } from '../data/world';
import { REGIONS, type Dressing, type KitModel, type Mood, type RegionDef } from '../data/regions';
import { assets, node } from '../assets/registry';
import { craft, LAYER } from '../assets/craft';
import { stamp, stone, tuft, turf, type Stamps } from './turf';
import { gulls, Haze, Motes, type Air } from './ambient';
import { shared } from '../assets/materials';
import { clamp, damp, lerp, Rng, smooth, TAU } from '../core/math';
import type { Sim } from '../core/sim';
import type { Flame } from '../story/state';
import { grassMaterial, makeSky } from './air';
import { kitModel, type ModelName } from './kit';
import { FAR } from '../story/crossing';
import { Crag } from './crag';
import { Mount } from './mount';
import { Headland, WIDE } from './headland';
import { gust, valueNoise as vn, type Terrain } from './terrain';

/** What main.ts needs from any region's scenery. */
export interface Scenery {
  readonly sun: THREE.DirectionalLight; grassScale: number; grassRange: number; readonly room: number;
  readonly kettle: { shock(x: number, z: number, force: number): void; onRattle: (at: THREE.Vector3, force: number) => void };
  ignite(): void;
  update(dt: number, time: number, hero: THREE.Vector3, camera: THREE.Camera, campActive: boolean[], kindle: boolean): void;
}

const C = (h: number) => new THREE.Color(h), tmp = new THREE.Color(), tmp2 = new THREE.Color(), SPAN = 170;
const fbm = (x: number, y: number) => vn(x, y) * 0.55 + vn(x * 2.1 + 9, y * 2.1) * 0.3 + vn(x * 4.3, y * 4.3 + 17) * 0.15;

/** Shared by both halves of the sea: the ground under it, which keeps falling past the edge of the map, and a long swell coming in (height, then slope). */
const SEA = `uniform sampler2D uH; uniform float uTime, uOpen; uniform vec2 uMap;
        float ground(vec2 p){ vec2 q = clamp(p / uMap.x + 0.5, 0.002, 0.998) * uMap.y - 0.5, i = floor(q), f = fract(q);
          return mix(mix(texelFetch(uH, ivec2(i), 0).r, texelFetch(uH, ivec2(i) + ivec2(1,0), 0).r, f.x), mix(texelFetch(uH, ivec2(i) + ivec2(0,1), 0).r, texelFetch(uH, ivec2(i) + ivec2(1,1), 0).r, f.x), f.y) - 0.25 * length(max(abs(p) - uMap.x * 0.49, 0.0)); }
        vec3 wave(vec2 p, vec2 dir, float k, float w, float a){ float s = dot(p, dir) * k - uTime * w; return vec3(sin(s), cos(s) * k * dir) * a; }
        vec3 swell(vec2 p){ return wave(p, vec2(0.15, -0.99), 0.24, 0.9, 0.09) + wave(p, vec2(-0.5, -0.87), 0.43, 1.3, 0.045) + wave(p, vec2(0.62, -0.78), 0.33, 1.05, 0.04); }`;

/** The evening the crossing happens in. The sun stands beside the mountain, until the mountain is in front of it. */
const SUNSET = { top: C(0x434a92), mid: C(0xc87f96), low: C(0xffb46c), fog: C(0xcf9290), far: 380, sun: C(0xffa964), sunI: 3.5, sky: C(0xd4b4dc), ground: C(0x7d6c86), hemi: 1.75, dir: new THREE.Vector3(-0.36, 0.17, 0.92).normalize() };
/** The far end of it, where the rock keeps the light off. */
const SHADE = { top: C(0x38407e), mid: C(0x8b7098), low: C(0xe59a84), fog: C(0x8d7a98), sun: C(0xe08a70), sunI: 0.7, sky: C(0x9c9ccc), ground: C(0x5a5672), hemi: 1.6 };

/** The same plan, built out of what grows there. What a player can bump into does not change, only what it looks like. */
const SWAP: Record<RegionDef['id'], Partial<Record<KitModel, ModelName>>> = {
  meadow: {}, amberwood: { amber: 'birchA', amberB: 'amberB', thornB: 'birchB', cottage: 'thatch', cottageB: 'thatchB', sapling: 'goldfern' },
  hollows: { amber: 'giantA', amberB: 'giantB', thornC: 'giantA', sapling: 'fern' }, lowtide: { thornA: 'windpine', thornB: 'windpine', thornC: 'windpine', reeds: 'marram' }, harbour: { amber: 'fir', thornA: 'fir', thornC: 'fir' },
};
const TOWN = ['townA', 'townD', 'townC', 'townB'] as const, FAR_TREE = { amberwood: 'birchFar', hollows: 'giantFar', lowtide: 'marram', harbour: 'firFar' } as const;
/** Small things nobody bumps into. `where`: how near a path, a trunk or the sea it likes to be. */
const LITTER: Record<keyof typeof FAR_TREE, readonly { m: ModelName; n: number; gap: number; s: [number, number]; where: 'open' | 'side' | 'trunk' | 'sand' | 'town' }[]> = {
  amberwood: [{ m: 'leafpile', n: 70, gap: 5, s: [0.7, 1.5], where: 'open' }, { m: 'goldfern', n: 110, gap: 2, s: [0.7, 1.3], where: 'open' }, { m: 'toadstool', n: 60, gap: 2, s: [0.9, 1.7], where: 'trunk' }, { m: 'pumpkin', n: 22, gap: 3, s: [0.9, 1.4], where: 'town' }, { m: 'logs', n: 9, gap: 8, s: [0.8, 1.05], where: 'side' }],
  hollows: [{ m: 'fern', n: 300, gap: 1.5, s: [0.7, 1.5], where: 'open' }, { m: 'glowcap', n: 120, gap: 2, s: [0.9, 1.9], where: 'trunk' }, { m: 'glowcap', n: 50, gap: 3, s: [0.8, 1.4], where: 'side' }, { m: 'glowbig', n: 24, gap: 9, s: [0.7, 1.5], where: 'trunk' }, { m: 'root', n: 34, gap: 4, s: [0.8, 1.5], where: 'trunk' }],
  lowtide: [{ m: 'marram', n: 230, gap: 1.3, s: [0.8, 1.5], where: 'open' }, { m: 'shells', n: 90, gap: 2, s: [0.9, 1.7], where: 'sand' }, { m: 'starfish', n: 34, gap: 4, s: [0.8, 1.4], where: 'sand' }, { m: 'drift', n: 22, gap: 8, s: [0.7, 1.3], where: 'open' }, { m: 'seapink', n: 60, gap: 2.4, s: [0.55, 0.95], where: 'open' }],
  harbour: [{ m: 'seapink', n: 170, gap: 1.4, s: [0.55, 0.95], where: 'open' }, { m: 'fern', n: 50, gap: 2.5, s: [0.5, 0.9], where: 'trunk' }],
};
/** And a few set by hand: x, z, yaw, size. */
const SET: Partial<Record<keyof typeof FAR_TREE, readonly (readonly [ModelName, number, number, number, number])[]>> = {
  lowtide: [['ribs', -52, 30, 0.9, 1.15], ['stack', -34, 92, 0.4, 1.5], ['stack', -52, 78, 2, 1.1], ['stack', 46, 88, 3, 1.7], ['stack', 62, 70, 1, 1], ['stack', 24, 104, 5, 1.2], ['stack', -74, 62, 4, 1.4]],
  harbour: [['bunting', -8.4, -11.6, 0.9, 0.9], ['bunting', 10.6, -14.6, -0.75, 1], ['bunting', 7, 11.5, 0.25, 1], ['bunting', -10.8, -1.6, 1.5, 0.9], ['pots', -3.5, 18.4, 0.3, 1], ['pots', 16.6, 14.6, -0.6, 1], ['pots', -12, 15.6, 1.2, 0.9], ['lamp', 2.3, -20, 2.6, 1], ['lamp', -2.3, -30, 0, 1], ['lamp', 2.3, -42, 3.1, 1], ['lamp', -2.3, -53, 0, 1], ['lamp', 5.9, 19.6, 0.2, 1], ['lamp', 12.6, 13.4, 2.6, 1], ['lamp', -5.4, 6.4, 0.5, 1], ['lamp', -12, -19.4, 0.4, 1], ['lamp', 16, -18.6, 2.4, 1]],
};
const AIR: Record<keyof typeof FAR_TREE, Air> = { amberwood: 'leaves', hollows: 'flies', lowtide: 'sand', harbour: 'rain' };
/** What lights each place after dark that is not the lantern. */
const LAMPS: Partial<Record<keyof typeof FAR_TREE, number>> = { hollows: 0x66f0c4 };

/** The regions after the meadow, built from Kettle Rise's ground, turf, stone, wood and light. */
export class PlaceView implements Scenery {
  readonly sun = new THREE.DirectionalLight(0xffffff, 3);
  grassScale = 1; grassRange = 62; readonly room = 1;
  readonly kettle = { shock: () => {}, onRattle: (() => {}) as (at: THREE.Vector3, force: number) => void };
  private readonly hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 2);
  private readonly glow = new THREE.PointLight(0xffb85a, 0, 26, 1.4); private readonly fire = new THREE.PointLight(0xff8440, 0, 8, 1.7);
  private readonly fog = new THREE.Fog(0xffffff, 40, 200);
  private readonly sunDir = new THREE.Vector3(0.7, 0.5, -0.6);
  private readonly sky: ReturnType<typeof makeSky>; private readonly flameObj: THREE.Object3D;
  private readonly chunks: { mesh: THREE.InstancedMesh; x: number; z: number; full: number }[] = [];
  private readonly windows = new THREE.MeshBasicMaterial({ color: 0xffb35c }); private embers: THREE.MeshStandardMaterial | null = null;
  private readonly sea: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> | null = null;
  /** The rock from close to. Made when somebody first takes hold of it. */ crag: Crag | null = null;
  private readonly wet = { value: -99 }; readonly mount: Mount | null = null; private shore: THREE.BufferGeometry | null = null; private open: THREE.BufferGeometry | null = null;
  /** Out on the water: how far into that evening it is, how far into the shadow of the rock, and where the boat is. */ trip = 0; shade = 0; /** On the rock itself, where the last of the light comes from the side. */ wall = 0; /** How far up it, 0 to 1. */ height = 0; boat: { x: number; z: number } | null = null;
  private readonly w = { dark: 1, blaze: 0, ember: 0 }; private burst = 0; private readonly def: RegionDef;

  constructor(private readonly scene: THREE.Scene, private readonly sim: Sim, private readonly flame: () => Flame | null) {
    // A bulb on a string must not fill the picture when the camera passes under it.
    this.windows.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      if (smoothstep(1.2, 2.8, 1.0 / gl_FragCoord.w) < fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))))) discard;`); };
    this.def = REGIONS[MAP!.id as keyof typeof REGIONS]; const t = sim.terrain, id = (this.id = this.def.id as keyof typeof FAR_TREE); if (LAMPS[id]) this.windows.color.set(LAMPS[id]!);
    scene.fog = this.fog; shared.uLift.value = 1;
    this.sun.castShadow = true; const sc = this.sun.shadow; sc.mapSize.set(2048, 2048);
    Object.assign(sc.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 130 }); sc.bias = -0.0006; sc.normalBias = 0.05;
    scene.add(this.sun, this.sun.target, this.hemi, this.glow, this.fire);
    this.sky = makeSky(this.sunDir); scene.add(this.sky, this.makeGround(t));
    this.makeGrass(t); this.makeDressing(t); this.makeLitter(t); this.makeRim(t); this.makeAir(t);
    if (this.def.look.range) { const [h, n, c] = this.def.look.range, u = this.sky.material.uniforms; (u.uRange!.value as THREE.Vector4).set(h, n, MAP!.sea ? 1 : 0, 0); u.uRangeC!.value.set(c); }
    if (MAP!.sea) { scene.add((this.sea = this.makeSea(t))); this.shore = this.sea.geometry; }
    if (this.def.id === 'harbour') { this.makeIsland(); this.mount = new Mount(this.sunDir, this.fog.color); scene.add(this.mount.root); }
    const l = assets.create('lantern'), ly = t.heightAt(LANTERN.x, LANTERN.z); l.position.set(LANTERN.x, ly, LANTERN.z); l.rotation.y = 0.7;
    l.traverse((o) => { if (o.name === 'stone') { (o as THREE.Mesh).material = craft({ surf: [LAYER.rock, 0.9, 0, 0.7], key: 'lantern-stone' }); o.castShadow = true; o.receiveShadow = true; } }); this.flameObj = node(l, 'flame'); scene.add(l); this.glow.position.set(LANTERN.x, ly + 4.3, LANTERN.z);
    const f = this.state(); this.w.dark = f ? 0 : 1; if (f) this.w[f] = 1;
  }

  private readonly id: keyof typeof FAR_TREE; private readonly sheen = new THREE.Color(); private motes: Motes | null = null; private readonly hazeC = new THREE.Color(); private birds: THREE.Mesh | null = null;
  /** The glowing caps, which light whoever is beside them. */ private readonly caps: THREE.Vector3[] = []; private capW = 0; private readonly capAt = new THREE.Vector3();

  /** Ferns, shells, pumpkins: the things that say where you are when you look down. */
  private makeLitter(t: Terrain) {
    const rng = new Rng(this.def.seed + 21), q = new THREE.Quaternion(), e = new THREE.Euler(), r = this.def, solid = t.props.filter((p) => p.height > 2.5), town = r.flats?.[0] ?? { x: r.lantern.x, z: r.lantern.z, r: 14 }, put = (m: ModelName, x: number, z: number, yaw: number, s: number, y = t.heightAt(x, z)) => ({ m, x, z, e: { m: new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q.setFromEuler(e.set(0, yaw, 0)), new THREE.Vector3(s, s, s)).clone(), c: new THREE.Color().setScalar(rng.range(0.86, 1.06)) } });
    const clear = [...r.npcs, ...r.spots, ...r.gates, r.start].map((p) => [p.x, p.z] as const), all = new Map<ModelName, Stamps>(), add = (m: ModelName, s: Stamps[number]) => { (all.get(m) ?? all.set(m, []).get(m)!).push(s); };
    for (const w of LITTER[this.id]) {
      const made: { x: number; z: number }[] = [];
      for (let k = 0; made.length < w.n && k < w.n * 40; k++) {
        let x: number, z: number; const a = rng.next() * TAU;
        if (w.where === 'trunk') { const p = solid[Math.floor(rng.next() * solid.length)]; if (!p) break; const d = p.radius + rng.range(0.15, 0.9); x = p.x + Math.sin(a) * d; z = p.z + Math.cos(a) * d; }
        else if (w.where === 'town') { const d = town.r * rng.range(0.45, 1.15); x = town.x + Math.sin(a) * d; z = town.z + Math.cos(a) * d; }
        else { const d = Math.sqrt(rng.next()) * 77; x = Math.sin(a) * d; z = Math.cos(a) * d; }
        const y = t.heightAt(x, z), path = t.pathAt(x, z), sand = this.sand(x, z, y);
        if (Math.hypot(x, z) > 78 || t.slopeAt(x, z) > 0.8 || (w.where === 'side' ? path < 0.05 || path > 0.45 : path > 0.3) || (w.where === 'sand') !== sand > 0.6 || MAP!.sea && y < MAP!.sea.low + 0.5) continue;
        if (clear.some(([cx, cz]) => Math.hypot(x - cx, z - cz) < 2.4) || made.some((p) => Math.hypot(p.x - x, p.z - z) < w.gap) || t.props.some((p) => Math.hypot(p.x - x, p.z - z) < p.radius + 0.1)) continue;
        const o = put(w.m, x, z, rng.next() * TAU, rng.range(...w.s)); made.push(o); add(w.m, o.e); if (w.m === 'glowcap' || w.m === 'glowbig') this.caps.push(new THREE.Vector3(x, y + (w.m === 'glowbig' ? 1.1 : 0.45), z));
      }
    }
    for (const [m, x, z, yaw, s] of SET[this.id] ?? []) add(m, put(m, x, z, yaw, s, m === 'stack' ? Math.max(-3.4, t.heightAt(x, z)) : undefined).e);
    for (const [m, list] of all) this.stamp(m, list, !['shells', 'starfish', 'glowcap', 'seapink', 'leafpile', 'goldfern', 'marram', 'bunting'].includes(m));
  }

  private makeAir(t: Terrain) {
    this.motes = new Motes(this.scene, AIR[this.id]); const rng = new Rng(this.def.seed + 3);
    if (this.id === 'hollows') { const at: [number, number, number, number][] = []; for (let i = 0; i < 54; i++) { const a = rng.next() * TAU, r = Math.sqrt(rng.next()) * 74, x = Math.sin(a) * r, z = Math.cos(a) * r; at.push([x, t.heightAt(x, z) - 0.2, z, rng.range(7, 13)]); } new Haze(this.scene, at, this.hazeC, 0.34, false); }
    // Somebody is at home.
    if (this.id === 'amberwood' || this.id === 'harbour') { const at: [number, number, number, number][] = []; for (const d of t.dressing) if (d.model === 'cottage') { const s = d.scale ?? 1, c = Math.cos(d.yaw), n = Math.sin(d.yaw); at.push([d.x + (-1.6 * c - 0.85 * n) * s, t.heightAt(d.x, d.z) + 4.9 * s, d.z + (-0.85 * c + 1.6 * n) * s, 0.9]); } new Haze(this.scene, at, this.hazeC, this.id === 'harbour' ? 0.4 : 0.5, true); }
    if (MAP!.sea) this.birds = gulls(this.scene, t, MAP!.sea.shore + 12);
  }

  ignite() { this.burst = 1; }
  private state(): Flame | null { return this.sim.objective === 'lit' ? this.flame() ?? 'blaze' : null; }

  /** 1 on beach and seabed. */
  private sand(x: number, z: number, y: number) { return MAP!.sea ? 1 - smooth(0.75, 1.5, y + (vn(x / 5, z / 5) - 0.5) * 0.7) : 0; }

  private makeGround(t: Terrain) {
    const S = 512, d = new Uint8Array(S * S * 4), solids = t.props, cell = 4, near = new Map<string, typeof solids>();
    for (const p of solids) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const k = `${Math.floor(p.x / cell) + i},${Math.floor(p.z / cell) + j}`; (near.get(k) ?? near.set(k, []).get(k)!).push(p); }
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      const x = ((i + 0.5) / S - 0.5) * SPAN, z = ((j + 0.5) / S - 0.5) * SPAN, r = Math.hypot(x, z), y = t.heightAt(x, z); let shade = 0;
      for (const p of near.get(`${Math.floor(x / cell)},${Math.floor(z / cell)}`) ?? []) { const q = Math.hypot(x - p.x, z - p.z) - p.radius; if (q < 1) shade = Math.max(shade, 0.6 * (1 - clamp((q + 0.1) / 0.8, 0, 1)) ** 1.5); }
      const square = MAP!.flats?.length ? Math.max(...MAP!.flats.map((f) => 1 - smooth(f.r * 0.25, f.r * 0.62, Math.hypot(x - f.x, z - f.z)))) : 0;
      d.set([Math.max(t.pathAt(x, z), square * 0.62) * 255, shade * 255, smooth(70, 80, r) * (0.4 + fbm(x * 0.3, z * 0.3) * 0.5) * 200, this.sand(x, z, y) * 255], (j * S + i) * 4);
    }
    const mask = new THREE.DataTexture(d, S, S); mask.magFilter = mask.minFilter = THREE.LinearFilter; mask.needsUpdate = true;
    const n = t.n, pos = new Float32Array(n * n * 3), idx: number[] = [], look = this.def.look;
    for (let iz = 0; iz < n; iz++) for (let ix = 0; ix < n; ix++) { const i = iz * n + ix; pos.set([ix * t.cell - t.half, t.heights[i]!, iz * t.cell - t.half], i * 3); if (ix < n - 1 && iz < n - 1) idx.push(i, i + n, i + 1, i + 1, i + n, i + n + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const m = turf(mask, SPAN, look, this.wet, this.sheen);
    this.soil = m; const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; return mesh;
  }

  private makeGrass(t: Terrain) {
    const rng = new Rng(58), look = this.def.look, green = C(look.turf), tip = C(look.grass), dry = C(look.dry), c = new THREE.Color();
    const base = tuft(rng);
    const mat = grassMaterial(), pier = t.dressing.find((d) => d.model === 'pier'), size = 10, n = 8, q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), solid = t.props.filter((o) => o.radius > 0.25);
    for (let i = -n; i < n; i++) for (let j = -n; j < n; j++) {
      const ms: THREE.Matrix4[] = [], cs: THREE.Color[] = [], X = (i + 0.5) * size, Z = (j + 0.5) * size, by = solid.filter((o) => Math.hypot(o.x - X, o.z - Z) < size + o.radius);
      for (let k = 0; k < 640 * look.sward[0]; k++) {
        const x = (i + rng.next()) * size, z = (j + rng.next()) * size, y = t.heightAt(x, z), keep = rng.next();
        if (Math.hypot(x, z) > 79 || this.sand(x, z, y) > keep * 0.7 || t.slopeAt(x, z) > 0.95 || pier && Math.abs(x - pier.x) < 2.1 && Math.abs(z - pier.z) < 5.6) continue;
        const edge = t.pathAt(x, z) + (vn(x * 1.4, z * 1.4) - 0.5) * 0.5; if (edge > 0.42 || vn(x / 2.3 + 8, z / 2.3) * 1.5 < rng.next()) continue;
        let long = smooth(0.62, 0.8, vn(x / 7 + 3, z / 7)) * 0.75, gap = 9; for (const o of by) gap = Math.min(gap, Math.hypot(x - o.x, z - o.z) - o.radius); if (gap < 0) continue; if (gap < 0.6) long = Math.max(long, 1 - gap / 0.6);
        const s = (lerp(0.5, 0.8, rng.next()) + long * rng.range(0.6, 1.4)) * look.sward[1];
        ms.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y - 0.015, z), q.setFromAxisAngle(up, rng.range(-0.9, 0.9)), new THREE.Vector3(s, s * rng.range(0.75, 1.25), s)));
        cs.push(c.copy(green).lerp(tip, smooth(0.3, 0.7, vn(x / 6 + 4, z / 6))).lerp(dry, clamp(smooth(0.4, 0.8, vn(x / 4, z / 4)) * 0.6 + long * 0.35 * rng.next(), 0, 1)).multiplyScalar(rng.range(0.7, 0.98)).clone());
      }
      if (!ms.length) continue;
      const mesh = new THREE.InstancedMesh(base, mat, ms.length); ms.forEach((m, k) => { mesh.setMatrixAt(k, m); mesh.setColorAt(k, cs[k]!); }); mesh.receiveShadow = true; mesh.computeBoundingSphere(); this.scene.add(mesh); this.chunks.push({ mesh, x: X, z: Z, full: ms.length });
    }
  }

  private readonly mat = craft({ dissolve: true, key: 'piece-solid' });
  private stamp(model: ModelName, list: { m: THREE.Matrix4; c: THREE.Color }[], shadow = true) { stamp(this.scene, this.mat, this.windows, model, list, shadow); }
  private makeDressing(t: Terrain) {
    const by = new Map<KitModel, { m: THREE.Matrix4; c: THREE.Color }[]>(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), wood = [0xffffff, 0xf4e8dc, 0xffeae4, 0xe6eedc], swap = SWAP[this.id], rock = stone(this.def.look.rock), towns: Stamps[] = TOWN.map(() => []); let home = 0;
    const floor = (d: Dressing) => { if (!['cottage', 'cottageB', 'barn', 'forge', 'kiln'].includes(d.model)) return t.heightAt(d.x, d.z); let y = 99; for (const s of d.solids ?? []) { const c = Math.cos(d.yaw), n = Math.sin(d.yaw); y = Math.min(y, t.heightAt(d.x + s[0] * c + s[1] * n, d.z + s[1] * c - s[0] * n)); } return y; };
    for (const d of t.dressing) {
      const s = d.scale ?? 1, tint = d.tint ?? 0.6, big = d.model === 'amber' || d.model === 'amberB';
      let y = floor(d) - (d.sink ?? 0); if (d.model === 'pier' || d.model === 'mothship') y = d.model === 'pier' ? 1 : MAP!.sea!.high - 0.55;
      const item = { m: new THREE.Matrix4().compose(new THREE.Vector3(d.x, y, d.z), q.setFromEuler(e.set(0, d.yaw, d.lean ?? 0)), new THREE.Vector3(s, s * (big ? 0.92 + 0.2 * ((tint * 7) % 1) : 1), s)).clone(), c: (big ? C(wood[Math.floor(tint * wood.length) % wood.length]!) : C(0xffffff)).multiplyScalar(0.88 + 0.2 * ((tint * 13) % 1)) };
      if (d.model === 'mothship') { this.ship.push(item.m); }
      if (d.model.startsWith('rock')) item.c.multiply(rock);
      if (this.id === 'harbour' && (d.model === 'cottage' || d.model === 'cottageB')) { towns[home++ % 4]!.push(item); continue; }
      (by.get(d.model) ?? by.set(d.model, []).get(d.model)!).push(item);
      if (d.model === 'hearth' || d.model === 'forge') { const f = d.model === 'forge'; this.fire.position.set(d.x + (f ? -1.15 * Math.cos(d.yaw) - 0.5 * Math.sin(d.yaw) : 0), t.heightAt(d.x, d.z) + (f ? 0.9 : 0.5), d.z + (f ? 1.15 * Math.sin(d.yaw) - 0.5 * Math.cos(d.yaw) : 0)); }
      if (d.model === 'hearth') { const src = assets.room()?.getObjectByName('embers') as THREE.Mesh | undefined; if (src) { const m = craft({ key: 'ember' }); m.emissive = C(0xc8562a); this.embers = m; const o = new THREE.Mesh(src.geometry, m); o.position.set(d.x, y, d.z); o.rotation.y = d.yaw; o.scale.setScalar(s); this.scene.add(o); } }
    }
    TOWN.forEach((m, i) => this.stamp(m, towns[i]!));
    for (const [model, list] of by) {
      if (model === 'mothship') { const k = kitModel(model)!, o = new THREE.Mesh(k.solid, this.mat); o.castShadow = o.receiveShadow = true; o.matrixAutoUpdate = false; o.matrix.copy(list[0]!.m); this.scene.add(o); this.shipMesh = o; continue; }
      this.stamp(swap[model] ?? model, list, !['reeds', 'rockC', 'sapling'].includes(model));
    }
  }
  private readonly ship: THREE.Matrix4[] = []; private shipMesh: THREE.Mesh | null = null; private shipGone = 0;
  /** The refugee ship. Once `gone`, it sails until it is out of sight. */
  sail(gone: boolean, already: boolean, offing = false) { this.offing = offing; if (gone && already) this.shipGone = 99; else if (gone && !this.shipGone) this.shipGone = 0.001; }
  /** Still to be seen, a long way out. */ private offing = false; private away = 0;
  /** How high the water is above its level here, the same as the shader has it. */
  swell(x: number, z: number) { const t = shared.uTime.value, w = (dx: number, dz: number, k: number, s: number, a: number) => Math.sin((x * dx + z * dz) * k - t * s) * a; return w(0.15, -0.99, 0.24, 0.9, 0.09) + w(-0.5, -0.87, 0.43, 1.3, 0.045) + w(0.62, -0.78, 0.33, 1.05, 0.04); }
  get level() { return this.wet.value; }
  /** Wherever the boat is, the water near it is drawn finely in every direction. */
  private water() {
    const s = this.sea; if (!s) return; if (!this.boat) { if (s.geometry !== this.shore) { s.geometry = this.shore!; s.scale.x = s.scale.z = 1; s.position.x = s.position.z = 0; } return; }
    if (!this.open) { const g = (this.open = new THREE.PlaneGeometry(2, 2, 120, 120).rotateX(-Math.PI / 2)), q = g.getAttribute('position'), f = (v: number) => Math.sign(v) * (Math.abs(v) * 62 + Math.abs(v) ** 4 * 330); for (let i = 0; i < q.count; i++) q.setXYZ(i, f(q.getX(i)), 0, f(q.getZ(i))); }
    s.geometry = this.open; s.scale.x = s.scale.z = this.wall > 0 ? 3 : 1; s.position.x = Math.round(this.boat.x); s.position.z = Math.round(this.boat.z);
  }

  /** The rest of the island behind the town, there from the start so that it does not arrive when the boat leaves. */
  private makeIsland() {
    const h = new Headland(this.sim.terrain), q = new THREE.Quaternion(), e = new THREE.Euler(), up = new THREE.Vector3(0, 1, 0), at = (x: number, y: number, z: number, sx: number, sy: number, sz: number) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(sx, sy, sz));
    this.floors = [this.sea!.material.uniforms.uH!.value as THREE.DataTexture, h.floor()]; this.scene.add(new THREE.Mesh(h.land(), this.soil!));
    const firs = [...h.trees(480)], wood = new THREE.InstancedMesh(Headland.fir(), this.mat, firs.length); firs.forEach((t, i) => { q.setFromAxisAngle(up, t.yaw); wood.setMatrixAt(i, at(t.x, t.y - 0.4, t.z, t.s, t.s * 1.15, t.s)); wood.setColorAt(i, C(0xf6ece2).multiplyScalar(0.8 + 0.25 * ((t.s * 7) % 1))); }); wood.computeBoundingSphere(); this.scene.add(wood);
    this.stamp('rockA', h.rocks().map((r) => { q.setFromEuler(e.set(0.1 * Math.sin(r.x), r.yaw, 0.1 * Math.cos(r.z))); return { m: at(r.x, -1.6, r.z, r.w, r.h, r.w * 0.8), c: stone(this.def.look.rock).multiplyScalar(0.85) }; }), false);
  }
  /** Out at sea the water has to know about all of it. Ashore it knows the beach, and that more finely. */
  private chart(out: boolean) { if (!this.floors || out === this.wider) return; this.wider = out; const s = this.sea!.material.uniforms; s.uH!.value = this.floors[out ? 1 : 0]!; (s.uMap!.value as THREE.Vector2).set(out ? WIDE.span : 208, out ? WIDE.cells : 256); }
  private floors: THREE.DataTexture[] | null = null; private soil: THREE.Material | null = null; private wider = false;

  /** Boulders at the foot of the hills, so the edge of the world is a place and not a slope. */
  private makeRim(t: Terrain) {
    const rng = new Rng(this.def.seed + 5), q = new THREE.Quaternion(), e = new THREE.Euler(), rocks: { m: THREE.Matrix4; c: THREE.Color }[] = [], trees: typeof rocks = [];
    for (let i = 0; i < 130; i++) {
      const a = (i / 130) * TAU + rng.range(-0.02, 0.02), r = 78 + rng.range(0, 3.5) * Math.min(1, 12 / (MAP!.rim ?? 24)), x = Math.sin(a) * r, z = Math.cos(a) * r; if (MAP!.sea && z > MAP!.sea.shore - 12) continue; if (this.def.gates.some((g) => Math.hypot(g.x * 1.14 - x, g.z * 1.14 - z) < 7)) continue;
      // On a steep side they stand nearer in, and as low as their downhill edge, or they hang in the air.
      const s = rng.range(2.4, 5.6), f = (r - (i % 3 === 2 ? 0.7 : s * 0.55)) / r, y = Math.min(t.heightAt(x, z), t.heightAt(x * f, z * f) + s * 0.1);
      if (i % 3 === 2) trees.push({ m: new THREE.Matrix4().compose(new THREE.Vector3(x, y - 0.3, z), q.setFromEuler(e.set(0, rng.next() * TAU, 0)), new THREE.Vector3(1, 1.1, 1).multiplyScalar(rng.range(1.3, 2.1))).clone(), c: C(0xf6ece2) });
      else rocks.push({ m: new THREE.Matrix4().compose(new THREE.Vector3(x, y - s * 0.42, z), q.setFromEuler(e.set(rng.range(-0.3, 0.3), rng.next() * TAU, rng.range(-0.3, 0.3))), new THREE.Vector3(s, s * rng.range(0.9, 1.7), s)).clone(), c: stone(this.def.look.rock).multiplyScalar(rng.range(0.8, 1.05)) });
    }
    this.stamp('rockA', rocks); this.stamp(FAR_TREE[this.id], trees, false);
  }

  private makeSea(t: Terrain) {
    const S = 256, h = new Float32Array(S * S); for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) h[j * S + i] = t.heightAt(((i + 0.5) / S - 0.5) * 208, ((j + 0.5) / S - 0.5) * 208);
    const map = new THREE.DataTexture(h, S, S, THREE.RedFormat, THREE.FloatType); map.magFilter = map.minFilter = THREE.NearestFilter; map.needsUpdate = true;
    const [shallow, deep] = this.def.look.water!, m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uH: { value: map }, /** How many metres of sea floor that is, and how many squares. */ uMap: { value: new THREE.Vector2(208, S) }, uHaze: { value: C(0) }, uTime: shared.uTime, uShallow: { value: C(shallow) }, uDeep: { value: C(deep) }, uSky: { value: C(0) }, uLight: { value: C(0xffffff) }, uFog: { value: this.fog.color }, uFar: { value: 200 }, uSun: { value: this.sunDir }, uGlint: { value: 1 }, /** Seen from high up there is sea on every side. */ uOpen: { value: 0 } },
      vertexShader: `varying vec3 vW; varying float vSwell; ${SEA}
        void main(){
          vec4 w = modelMatrix * vec4(position, 1.0); vSwell = swell(w.xz).x * smoothstep(0.3, 2.6, w.y - ground(w.xz)) * smoothstep(170.0, 60.0, distance(w.xz, cameraPosition.xz)); w.y += vSwell;
          vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: `varying vec3 vW; varying float vSwell; uniform float uFar, uGlint; uniform vec3 uShallow, uDeep, uSky, uLight, uFog, uSun, uHaze; ${SEA}
        float hs(vec2 p){ p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
        float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(hs(i), hs(i+vec2(1,0)), f.x), mix(hs(i+vec2(0,1)), hs(i+vec2(1,1)), f.x), f.y); }
        float chop(vec2 p){ return n(p * vec2(0.42, 0.8) + vec2(uTime * 0.22, uTime * 0.55)) * 0.62 + n(p * vec2(1.3, 1.9) + vec2(-uTime * 0.5, uTime * 0.8)) * 0.24; }
        void main(){
          vec2 p = vW.xz; float d = vW.y - ground(p), dist = distance(vW, cameraPosition), calm = 1.0 / (1.0 + dist * 0.013);
          // Small waves fade with distance, so the far sea is smooth and does not flicker.
          float c0 = chop(p); vec2 slope = vec2(chop(p + vec2(0.3, 0.0)) - c0, chop(p + vec2(0.0, 0.3)) - c0) * 1.3 * calm + swell(p).yz * smoothstep(0.3, 2.6, d) * 1.6;
          // And smaller ones again on top of those, which is what breaks the light up.
          float r1 = n(p * vec2(3.1, 4.6) + vec2(uTime * 0.9, uTime * 1.3)), r2 = n(p.yx * vec2(4.1, 3.3) + vec2(-uTime * 1.1, uTime * 0.7)), r3 = n(p * vec2(9.3, 11.7) - uTime * 1.9); vec2 fine = (vec2(r1, r2) - 0.5) * 0.30 + (r3 - 0.5) * vec2(0.13, -0.11); slope += fine * 0.55 * calm * smoothstep(0.1, 0.8, d);
          vec3 nn = normalize(vec3(-slope.x, 1.0, -slope.y)), v = normalize(cameraPosition - vW);
          // Clear over sand, then green, then a blue with nothing under it.
          vec3 c = mix(uShallow, uDeep, smoothstep(0.15, 2.4, d + (c0 - 0.43) * 0.8)); c = mix(c, uDeep * vec3(0.42, 0.6, 0.82), smoothstep(1.8, 6.0, d));
          float crest = smoothstep(0.35, 0.8, c0 + vSwell * 1.6); c = mix(c, uShallow, crest * 0.3 * calm); c *= 0.84 + 0.3 * smoothstep(0.28, 0.62, c0) + swell(p).x * 1.1 * smoothstep(1.0, 4.0, d);
          float fr = 0.03 + 0.97 * pow(1.0 - max(0.0, dot(v, nn)), 5.0); c = mix(c, uSky, min(0.62, fr));
          // Lines of surf walk up the beach, break up, and leave lace behind them.
          float ragged = n(p * 0.55 + 7.0), lace = n(p * vec2(1.5, 1.7) + vec2(0.0, uTime * 0.25)), roll = fract(d * 0.85 + uTime * 0.11 + ragged * 0.55 + p.x * 0.012);
          float surf = smoothstep(0.72, 0.97, roll) * smoothstep(1.0, 0.985, roll) * smoothstep(1.7, 0.25, d) * smoothstep(0.28, 0.6, lace + 0.25 * ragged);
          float edge = smoothstep(0.17 + 0.12 * lace, 0.05, d), caps = smoothstep(0.62, 0.69, c0 + vSwell * 0.9) * smoothstep(1.4, 3.0, d) * smoothstep(0.35, 0.6, lace) * smoothstep(0.34, 0.72, r1 * 0.55 + r3 * 0.45) * smoothstep(130.0, 40.0, dist);
          float foam = clamp(max(max(surf * 0.9, edge), caps * 0.75), 0.0, 1.0); c = mix(c, vec3(0.97, 0.98, 0.95), foam * 0.9);
          c *= uLight;
          // The sun, scattered over the ripples in a path towards you.
          float glint = max(0.0, dot(reflect(-v, normalize(nn + vec3((lace - 0.5) * 0.12, 0.0, (ragged - 0.5) * 0.1) * (1.0 - 0.8 * uOpen * smoothstep(60.0, 240.0, dist)))), uSun)); c += mix(vec3(1.0, 0.92, 0.74), vec3(1.0, 0.6, 0.27), uOpen) * (0.9 * smoothstep(0.975, 0.999, glint) * (1.0 - 0.7 * uOpen) + 0.1 * pow(glint, 24.0) + 0.55 * uOpen * pow(glint, 36.0)) * step(0.25, d) * uGlint;
          float a = max(smoothstep(0.0, 1.6, d) * 0.46 + 0.5 + 0.04 * uOpen * smoothstep(1.6, 2.6, d), foam) * smoothstep(0.0, 0.04, d);
          c = mix(c, uFog, 0.6 * smoothstep(60.0, uFar * 1.5, dist)); // From up high the sea goes on until it is the same colour as the sky, and there is no line.
          c = mix(c, uHaze, uOpen * smoothstep(240.0, 860.0, dist)); gl_FragColor = vec4(c, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    // Close together near the shore, where the swell can be seen from the side, and wide apart far out.
    const g = new THREE.PlaneGeometry(2, 2, 110, 100).rotateX(-Math.PI / 2), q = g.getAttribute('position'); for (let i = 0; i < q.count; i++) { const x = q.getX(i), z = (q.getZ(i) + 1) / 2; q.setXYZ(i, Math.sign(x) * (Math.abs(x) * 110 + Math.abs(x) ** 3 * 290), 0, -20 + z * 160 + z ** 4 * 270); }
    const mesh = new THREE.Mesh(g as THREE.BufferGeometry, m); mesh.frustumCulled = false; mesh.renderOrder = 1; return mesh;
  }

  private readonly cloud = new THREE.Color();
  cling() { if (!this.crag) this.scene.add((this.crag = new Crag()).root); return this.crag; }
  get airScale() { return this.grassScale < 0.7 ? 0.5 : 1; }
  /** One small light does for all the mushrooms: it goes to whichever lot is nearest. */
  private capLight(dt: number, time: number, hero: THREE.Vector3) {
    let best = 81, to: THREE.Vector3 | null = null; for (const c of this.caps) { const d = c.distanceToSquared(hero); if (d < best) { best = d; to = c; } }
    if (to && !this.capAt.equals(to)) { this.capW -= dt * 2.5; if (this.capW <= 0) { this.capW = 0; this.capAt.copy(to); } } else this.capW += ((to ? 1 : 0) - this.capW) * damp(3, dt);
    const beat = 0.86 + 0.14 * Math.sin(time * 1.3); this.fire.color.set(LAMPS[this.id] ?? 0xffffff); this.fire.position.copy(this.capAt); this.fire.position.y += 0.5; this.fire.intensity = 7 * this.capW * beat; this.windows.color.set(LAMPS[this.id] ?? 0xffffff).multiplyScalar(0.92 * beat);
  }

  private mood(get: (m: Mood) => number, out: THREE.Color) { const l = this.def.look, w = this.w; out.setRGB(0, 0, 0); for (const k of ['dark', 'blaze', 'ember'] as const) { tmp.set(get(l[k])); out.r += tmp.r * w[k]; out.g += tmp.g * w[k]; out.b += tmp.b * w[k]; } return out; }
  private num(get: (m: Mood) => number) { const l = this.def.look, w = this.w; return get(l.dark) * w.dark + get(l.blaze) * w.blaze + get(l.ember) * w.ember; }

  update(dt: number, time: number, hero: THREE.Vector3, camera: THREE.Camera) {
    const f = this.state(), k = damp(0.9, dt), w = this.w; for (const q of ['dark', 'blaze', 'ember'] as const) w[q] += ((q === (f ?? 'dark') ? 1 : 0) - w[q]) * k; const sum = w.dark + w.blaze + w.ember; w.dark /= sum; w.blaze /= sum; w.ember /= sum;
    this.burst = Math.max(0, this.burst - dt * 0.6); shared.uLift.value = 1;
    const u = this.sky.material.uniforms; this.mood((m) => m.top, u.uTop!.value); this.mood((m) => m.mid, u.uMid!.value); this.mood((m) => m.low, u.uLow!.value); u.uMood!.value = w.blaze;
    this.mood((m) => m.fog, this.fog.color); this.fog.far = this.num((m) => m.far); this.fog.near = this.num((m) => m.near ?? 40); u.uCover!.value = this.num((m) => m.cover ?? 0) * (1 - Math.min(1, this.trip * 1.5)); this.mood((m) => m.cloud ?? 0xffffff, this.cloud); this.mood((m) => m.sun, this.sun.color); this.mood((m) => m.sky, this.hemi.color); this.mood((m) => m.ground, this.hemi.groundColor);
    this.sun.intensity = this.num((m) => m.sunI); this.hemi.intensity = this.num((m) => m.hemi); this.sunDir.set(this.num((m) => m.dir[0]), this.num((m) => m.dir[1]), this.num((m) => m.dir[2])).normalize();
    if (this.trip > 0) {
      const q = smooth(0, 1, this.trip), d = this.shade, S = SUNSET, D = SHADE, to = (c: THREE.Color, a: THREE.Color, b: THREE.Color) => { c.lerp(tmp.copy(a).lerp(b, d), q); };
      to(u.uTop!.value, S.top, D.top); to(u.uMid!.value, S.mid, D.mid); to(u.uLow!.value, S.low, D.low); to(this.fog.color, S.fog, D.fog); to(this.sun.color, S.sun, D.sun); to(this.hemi.color, S.sky, D.sky); to(this.hemi.groundColor, S.ground, D.ground);
      this.fog.near = lerp(this.fog.near, 40, q); this.fog.far = lerp(this.fog.far, S.far, q); this.sun.intensity = lerp(this.sun.intensity, lerp(S.sunI, D.sunI, d), q); this.hemi.intensity = lerp(this.hemi.intensity, lerp(S.hemi, D.hemi, d), q); this.sunDir.lerp(S.dir, q).normalize();
      if (this.wall > 0) { const e = smooth(0, 1, this.wall), h = this.height; /* Low, and along the face, so that every edge of it throws a shadow. Lower the higher he is. */ this.sunDir.lerp(tmpV.set(-0.84, lerp(0.34, 0.15, h), -0.5), e).normalize(); this.sun.color.lerp(tmp.set(0xffa65e).lerp(tmp2.set(0xff7c3e), h), e); this.sun.intensity = lerp(this.sun.intensity, lerp(4.6, 4.2, h), e); this.hemi.color.lerp(tmp.set(0xb9a4d4), e); this.hemi.groundColor.lerp(tmp.set(0xb0705c), e); this.hemi.intensity = lerp(this.hemi.intensity, lerp(1.7, 1.45, h), e); this.fog.far = lerp(this.fog.far, 980, e); this.fog.near = lerp(this.fog.near, 110, e); const u2 = this.sky.material.uniforms, g = 0.75 * e; (u2.uTop!.value as THREE.Color).lerp(tmp.set(0x4c4a92).lerp(tmp2.set(0x343068), h), g); (u2.uMid!.value as THREE.Color).lerp(tmp.set(0xe08a72).lerp(tmp2.set(0xc4607a), h), g); (u2.uLow!.value as THREE.Color).lerp(tmp.set(0xffb050).lerp(tmp2.set(0xff8a3c), h), g); this.fog.color.lerp(tmp.set(0xe09a78), g); }
    }
    const texel = 60 / this.sun.shadow.mapSize.x, sx = Math.round(hero.x / texel) * texel, sz = Math.round(hero.z / texel) * texel, sy = hero.y; this.sun.target.position.set(sx, sy, sz); this.sun.position.copy(this.sunDir).multiplyScalar(70).add(this.sun.target.position);

    this.flameObj.visible = !!f; const low = f === 'ember' ? 0.72 : 1, wind = gust(time), lick = vn(time * 7.3, 2) - 0.5;
    this.flameObj.scale.set(low * (1 + lick * 0.1), low * (1 + (vn(time * 5.1, 8) - 0.5) * 0.24 + this.burst), low * (1 - lick * 0.08)); this.glow.color.set(f === 'ember' ? 0xff9a48 : 0xffc878); this.glow.intensity = f ? (f === 'ember' ? 9 : 8) * (1 + lick * 0.16) + this.burst * 22 : 0;
    const heat = 0.72 + wind * 0.5 + (vn(time * 5.3, 4) - 0.5) * 0.22; this.fire.intensity = this.fire.position.x || this.fire.position.z ? 10 * heat : 0; if (this.embers) this.embers.emissiveIntensity = 0.95 * heat;
    if (this.caps.length) this.capLight(dt, time, hero); else this.windows.color.set(0xffb35c).lerp(tmp.set(0xffe2ae), w.blaze * 0.7).multiplyScalar(1.05 - 0.25 * w.blaze);

    this.sheen.copy(u.uMid!.value).lerp(u.uLow!.value, 0.35); this.hazeC.copy(this.fog.color).lerp(tmp.set(0xffffff), this.id === 'hollows' ? 0.16 : 0.3);
    // It stops raining when the light is bright, and it never rains on the crossing.
    const wetAir = this.id === 'harbour' ? (w.dark + 0.45 * w.ember) * (1 - Math.min(1, this.trip * 2)) : this.boat ? 0 : 1; this.motes?.update(hero, this.sun.color, wetAir * this.airScale); if (this.birds) this.birds.visible = this.trip < 0.5;
    if (!this.sea) u.uCloud!.value.copy(this.cloud);
    if (this.sea) {
      this.water(); this.sea.position.y = this.wet.value = this.sim.sea + 0.03 * Math.sin(time * 0.7); const s = this.sea.material.uniforms; s.uSky!.value.copy(u.uMid!.value).lerp(u.uTop!.value, 0.42 * this.trip); u.uEve!.value = smooth(0, 1, this.trip); u.uCloud!.value.copy(this.cloud).lerp(tmp.setRGB(lerp(1, 0.56, this.shade), lerp(0.8, 0.44, this.shade), lerp(0.76, 0.6, this.shade)), u.uEve!.value); s.uGlint!.value = 1 - 0.94 * this.shade * this.trip; s.uFar!.value = this.fog.far; s.uOpen!.value = this.wall; (s.uHaze!.value as THREE.Color).copy(u.uLow!.value as THREE.Color); this.chart(!!this.boat); s.uLight!.value.copy(this.sun.color).lerp(tmp.set(0xffffff), 0.35).multiplyScalar((0.92 + 0.12 * w.blaze) * (1 - 0.3 * this.shade * this.trip));
    }
    if (this.crag && this.crag.root.visible !== this.wall > 0) { const on = (this.crag.root.visible = this.wall > 0), sc = this.sun.shadow.camera, r = on ? 17 : 30; this.mount!.near(on ? 1 : 0); Object.assign(sc, { left: -r, right: r, top: r, bottom: -r }); sc.updateProjectionMatrix(); }
    this.mount?.loom(this.wall > 0 ? 1 : this.boat ? lerp(0.52, 1, smooth(0, 1, clamp((this.boat.z - 40) / (FAR.z - 60), 0, 1))) : 0.52); this.mount?.light(this.sun.color, this.sun.intensity, this.hemi.color, this.hemi.groundColor, this.hemi.intensity, u.uLow!.value, this.sea?.position.y ?? 0);
    if (this.shipMesh) {
      if (this.shipGone && this.shipGone < 90) this.shipGone += dt; if (this.shipGone) this.away += dt; const g = this.shipGone, go = Math.min(150, 0.35 * g * g / (1 + g * 0.06)), rock = (vn(time * 0.35, 6) - 0.5) * 0.09;
      // Along the quay first, then round and out, until there is only a sail.
      const bend = Math.exp(-go / 60), turn = Math.atan2(0.0134 * go, 1.25 * bend), out = 0.006 * go * go + (go >= 150 ? this.away * 0.5 : 0);
      this.shipMesh.matrix.copy(this.ship[0]!).premultiply(tmpM.makeRotationY(-turn)); const e = this.shipMesh.matrix.elements, o = this.ship[0]!.elements; e[12] = o[12]! + 75 * (1 - bend); e[13] = o[13]! + 0.06 * (vn(time * 0.5, 1) - 0.5); e[14] = o[14]! + out;
      this.shipMesh.matrix.multiply(tmpM.makeRotationZ(rock)); this.shipMesh.visible = go < 150 || this.offing; this.shipMesh.matrixWorldNeedsUpdate = true;
    }
    for (const c of this.chunks) { const d = Math.hypot(c.x - camera.position.x, c.z - camera.position.z); c.mesh.visible = d < this.grassRange + 7; c.mesh.count = Math.ceil(c.full * this.grassScale * (d < 15 ? 1 : d < 25 ? 0.62 : d < 38 ? 0.32 : 0.16)); }
  }
}
const tmpM = new THREE.Matrix4(), tmpV = new THREE.Vector3();
