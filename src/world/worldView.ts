import * as THREE from 'three';
import { CAMPS, LANTERN, WORLD } from '../data/world';
import { assets, node } from '../assets/registry';
import { shared, toon } from '../assets/materials';
import { clamp, damp, Rng, smooth, TAU } from '../core/math';
import { grassMaterial, makeSky } from './air';
import { RoomView, roomGrass } from './room';
import { HEARTH, roomAt } from '../data/room';
import { valueNoise, type PropKind, type Terrain } from './terrain';

/** Two lighting moods: the dim hour before the lantern is lit, and the bright morning after. */
const MOODS = {
  dim: { top: 0x4a5fae, mid: 0xa8a4e0, low: 0xffc7a0, fog: 0xd3b3cf, sun: 0xffd2a0, sunI: 2.5, sky: 0xbcb6ff, ground: 0x8a7a70, hemi: 1.45 },
  lit: { top: 0x2f86e6, mid: 0x86cdf8, low: 0xf2f7da, fog: 0xc3e6f2, sun: 0xfff2d0, sunI: 3.1, sky: 0xcbe9ff, ground: 0x96a86a, hemi: 1.6 },
};
/** Kettle Rise: the meadow's own bright sky, one warm sun, and blue shade. */
const ROOM_MOOD = { sky: 0xc6d8ff, ground: 0x9cae6a, hemi: 2.1, sun: 0xffe6b8, sunI: 4.4, fog: 0xbdb6e2 };
const ROOM_SUN = new THREE.Vector3(0.72, 0.52, -0.62).normalize();
const SUN_DIR = new THREE.Vector3(0.55, 0.72, -0.42).normalize();

const C = (h: number) => new THREE.Color(h);
const RIM_ROCK = C(0xa493b5), RIM_TURF = C(0x6cb84a);
const GRASS_A = C(0x7cc653), GRASS_B = C(0x57ab4b), GRASS_C = C(0xb6d95c), PATH = C(0xe2c48c), PATH_B = C(0xcfa873), ROCK = C(0xa493b5), ROCK_B = C(0x85769f);

function groundColor(t: Terrain, x: number, z: number, out: THREE.Color) {
  const n = valueNoise(x / 9, z / 9), n2 = valueNoise(x / 3 + 90, z / 3), path = t.pathAt(x, z);
  out.copy(GRASS_A).lerp(GRASS_B, smooth(0.35, 0.65, n)).lerp(GRASS_C, smooth(0.62, 0.85, n2) * 0.45);
  if (path > 0) out.lerp(n2 > 0.5 ? PATH : PATH_B, smooth(0.25, 0.6, path));
  const rock = smooth(0.85, 1.25, t.slopeAt(x, z));
  if (rock > 0) {
    // Horizontal strata, wobbled so they read as hand-painted rather than ruled.
    const band = Math.sin(t.heightAt(x, z) * 0.95 + valueNoise(x / 14, z / 14) * 5);
    out.lerp(tmp.copy(ROCK_B).lerp(ROCK, smooth(-0.35, 0.35, band)), rock);
  }
  // The rim behind Kettle Rise is part of its view.
  const rim = smooth(77, 82, Math.hypot(x, z)) * smooth(-0.62, -0.5, Math.atan2(x, z)) * (1 - smooth(0.92, 1.04, Math.atan2(x, z)));
  if (rim > 0) out.lerp(tmp.copy(RIM_ROCK).lerp(RIM_TURF, smooth(0.4, 0.6, n2)), rim);
  return out;
}

export class WorldView {
  readonly sun = new THREE.DirectionalLight(0xffffff, 3);
  private readonly hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1.4);
  private readonly glow = new THREE.PointLight(0xffb85a, 0, 26, 1.4);
  private readonly fog = new THREE.Fog(0xffffff, 46, 210);
  private readonly sky: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private readonly flame: THREE.Object3D;
  private readonly chunks: { mesh: THREE.InstancedMesh; x: number; z: number; full: number; fine?: boolean }[] = [];
  private readonly beacons: THREE.Mesh[] = [];
  private mood = 0; private burst = 0;
  /** 0 in the old meadow, 1 inside Kettle Rise. Follows the camera. */
  room = 0;
  readonly kettle: RoomView;
  private readonly sunDir = SUN_DIR.clone();
  grassScale = 1; grassRange = 62;

  constructor(private readonly scene: THREE.Scene, private readonly terrain: Terrain, private readonly lit: () => boolean, /** How bright a lit morning gets. An Ember lantern keeps some of the evening. */ private readonly bright: () => number = () => 1) {
    scene.fog = this.fog;
    this.sun.castShadow = true;
    const sc = this.sun.shadow; sc.mapSize.set(2048, 2048);
    Object.assign(sc.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 130 }); sc.bias = -0.0006; sc.normalBias = 0.05;
    scene.add(this.sun, this.sun.target, this.hemi, this.glow);
    this.mood = lit() ? bright() : 0;

    this.sky = makeSky(this.sunDir); scene.add(this.sky);
    scene.add(this.makeGround());
    this.kettle = new RoomView(scene, terrain);
    this.makeGrass(); this.makeFlowers(); this.makeProps();

    const l = assets.create('lantern'), ly = terrain.heightAt(LANTERN.x, LANTERN.z);
    l.position.set(LANTERN.x, ly, LANTERN.z);
    l.traverse((o) => { if (o.name === 'stone') { o.castShadow = true; o.receiveShadow = true; } });
    this.flame = node(l, 'flame'); scene.add(l);
    this.glow.position.set(LANTERN.x, ly + 4.3, LANTERN.z);
    this.makeBeacons();
  }

  ignite() { this.burst = 1; }
  /** A cut in a film does not wait for the sun. */
  setMood(k: number) { this.mood = k; }

  private makeGround() {
    const t = this.terrain, n = t.n, pos = new Float32Array(n * n * 3), col = new Float32Array(n * n * 3), idx: number[] = [], c = new THREE.Color();
    for (let iz = 0; iz < n; iz++) for (let ix = 0; ix < n; ix++) {
      const i = iz * n + ix, x = ix * t.cell - t.half, z = iz * t.cell - t.half;
      pos.set([x, t.heights[i]!, z], i * 3);
      groundColor(t, x, z, c).toArray(col, i * 3);
      // Same diagonal as Terrain.heightAt and the physics heightfield.
      if (ix < n - 1 && iz < n - 1) idx.push(i, i + n, i + 1, i + 1, i + n, i + n + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, toon({ vertexColors: true, rim: 0, ash: true }));
    m.receiveShadow = true;
    return m;
  }

  private makeGrass() {
    const t = this.terrain, rng = new Rng(77), blades: number[] = [], h: number[] = [];
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU + 0.3, r = 0.08 + (i % 3) * 0.07, x = Math.sin(a) * r, z = Math.cos(a) * r, w = 0.055, ht = 0.27 + (i % 3) * 0.08;
      const cx = Math.cos(a + 0.8) * w, cz = Math.sin(a + 0.8) * w;
      blades.push(x - cx, 0, z - cz, x + cx, 0, z + cz, x * 1.7, ht, z * 1.7); h.push(0, 0, 1);
    }
    const base = new THREE.BufferGeometry();
    base.setAttribute('position', new THREE.Float32BufferAttribute(blades, 3));
    base.setAttribute('normal', new THREE.Float32BufferAttribute(h.flatMap(() => [0, 1, 0]), 3));
    base.setAttribute('aTip', new THREE.Float32BufferAttribute(h, 1));

    const mat = grassMaterial();
    const size = 13, half = Math.ceil(WORLD.rimStart / size), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
    for (let cx = -half; cx < half; cx++) for (let cz = -half; cz < half; cz++) {
      const mats: THREE.Matrix4[] = [], cols: THREE.Color[] = [];
      for (let k = 0; k < 760; k++) {
        const x = (cx + rng.next()) * size, z = (cz + rng.next()) * size;
        if (Math.hypot(x, z) > WORLD.rimStart + 4 || t.pathAt(x, z) > 0.22 || t.slopeAt(x, z) > 0.85 || valueNoise(x * 9, z * 9) < roomAt(x, z)) continue;
        const s = 0.75 + valueNoise(x / 6, z / 6 + 30) * 0.8;
        mats.push(m.clone().compose(new THREE.Vector3(x, t.heightAt(x, z) - 0.02, z), q.clone().setFromAxisAngle(up, rng.next() * TAU), new THREE.Vector3(s, s, s)));
        cols.push(groundColor(t, x, z, c).clone().multiplyScalar(rng.range(0.94, 1.1)));
      }
      if (!mats.length) continue;
      const mesh = new THREE.InstancedMesh(base, mat, mats.length);
      mats.forEach((q2, i) => { mesh.setMatrixAt(i, q2); mesh.setColorAt(i, cols[i]!); });
      mesh.receiveShadow = true; mesh.computeBoundingSphere();
      this.scene.add(mesh);
      this.chunks.push({ mesh, x: (cx + 0.5) * size, z: (cz + 0.5) * size, full: mats.length });
    }
    this.chunks.push(...roomGrass(this.scene, t, mat, (x, z) => this.kettle.long(x, z)).map((c) => ({ ...c, fine: true })));
  }

  private makeFlowers() {
    const t = this.terrain, rng = new Rng(31), petals: number[] = [];
    for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU, b = ((i + 1) / 5) * TAU, m = (a + b) / 2; petals.push(0, 0.33, 0, Math.sin(a) * 0.05, 0.36, Math.cos(a) * 0.05, Math.sin(m) * 0.14, 0.38, Math.cos(m) * 0.14, 0, 0.33, 0, Math.sin(m) * 0.14, 0.38, Math.cos(m) * 0.14, Math.sin(b) * 0.05, 0.36, Math.cos(b) * 0.05); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(petals, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(petals.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    const N = 1500, mesh = new THREE.InstancedMesh(g, toon({ doubleSide: true, rim: 0, emissive: 0x222222 }), N), colors = [0xffffff, 0xffe46b, 0xff9ec4, 0xb9a5ff].map(C), m = new THREE.Matrix4();
    let i = 0;
    for (let tries = 0; i < N && tries < N * 12; tries++) {
      const x = rng.range(-76, 76), z = rng.range(-76, 76), patch = valueNoise(x / 7 + 11, z / 7);
      if (patch < 0.6 || Math.hypot(x, z) > 76 || t.pathAt(x, z) > 0.1 || (roomAt(x, z) > 0.05 && Math.hypot(x - HEARTH.x, z - HEARTH.z) < 4)) continue;
      const s = rng.range(0.8, 1.4);
      mesh.setMatrixAt(i, m.makeRotationY(rng.next() * TAU).scale(new THREE.Vector3(s, s, s)).setPosition(x, t.heightAt(x, z) - 0.24 * roomAt(x, z), z));
      mesh.setColorAt(i++, colors[Math.floor(valueNoise(x / 12, z / 12 + 5) * 3.99)]!);
    }
    mesh.count = i; mesh.frustumCulled = false; this.scene.add(mesh);
  }

  private makeProps() {
    const tint: Record<Exclude<PropKind, 'room'>, number[]> = { tree: [0x7ec850, 0x5fb55a, 0xf6a5c0, 0xffc861, 0x86cf6a, 0x6abf62], yarn: [0xff7d7d, 0x62c6d6, 0xffc552, 0xa98af0, 0xff9f5e], post: [0xffffff, 0xf3e6d8] };
    for (const kind of ['tree', 'yarn', 'post'] as const) {
      const all = this.terrain.props.filter((p) => p.kind === kind), model = assets.create(kind);
      model.updateMatrixWorld(true);
      // Split by map sector so off-screen props cost nothing in either the main or shadow pass.
      const sectors = new Map<string, typeof all>(), S = 32;
      for (const p of all) { const k = `${Math.floor(p.x / S)},${Math.floor(p.z / S)}`; sectors.get(k)?.push(p) ?? sectors.set(k, [p]); }
      model.traverse((o) => {
        const src = o as THREE.Mesh;
        if (!src.isMesh) return;
        const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), c = tint[kind];
        for (const list of sectors.values()) {
          const mesh = new THREE.InstancedMesh(src.geometry, src.material, list.length);
          list.forEach((p, i) => {
            m.compose(new THREE.Vector3(p.x, p.y - 0.08, p.z), q.setFromAxisAngle(up, p.yaw), new THREE.Vector3(p.scale, p.scale, p.scale)).multiply(src.matrixWorld);
            mesh.setMatrixAt(i, m);
            if (src.name !== 'trunk') mesh.setColorAt(i, C(c[Math.floor(p.tint * c.length)]!));
          });
          mesh.castShadow = mesh.receiveShadow = true; mesh.computeBoundingSphere();
          this.scene.add(mesh);
        }
      });
    }
  }

  /** Light shafts over uncleared camps: "spot something interesting" from anywhere. */
  private makeBeacons() {
    const g = new THREE.CylinderGeometry(1.1, 1.7, 34, 20, 1, true).translate(0, 17, 0);
    for (const c of [...CAMPS, LANTERN]) {
      const m = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false,
        uniforms: { uC: { value: C(c === LANTERN ? 0xffc65c : 0xff7fb8) }, uA: { value: 0 }, uTime: shared.uTime },
        vertexShader: 'varying float vY; varying vec3 vN; varying vec3 vV; void main(){ vY = position.y / 34.0; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
        fragmentShader: 'varying float vY; varying vec3 vN; varying vec3 vV; uniform vec3 uC; uniform float uA, uTime; void main(){ float e = pow(abs(dot(normalize(vN), normalize(vV))), 1.6); gl_FragColor = vec4(uC, e * pow(1.0 - vY, 1.7) * uA * (0.85 + 0.15 * sin(uTime * 2.0 + vY * 14.0))); }',
      });
      const b = new THREE.Mesh(g, m);
      b.position.set(c.x, this.terrain.heightAt(c.x, c.z) - 0.5, c.z); this.scene.add(b); this.beacons.push(b);
    }
  }

  update(dt: number, time: number, hero: THREE.Vector3, camera: THREE.Camera, campActive: boolean[], kindle: boolean) {
    const lit = this.lit();
    this.mood += ((lit ? this.bright() : 0) - this.mood) * damp(0.9, dt);
    this.burst = Math.max(0, this.burst - dt * 0.6);
    const k = this.mood, a = MOODS.dim, b = MOODS.lit, mix = (o: THREE.Color, x: number, y: number) => o.set(x).lerp(tmp.set(y), k);
    const u = this.sky.material.uniforms;
    mix(u.uTop!.value, a.top, b.top); mix(u.uMid!.value, a.mid, b.mid); mix(u.uLow!.value, a.low, b.low); u.uMood!.value = k;
    mix(this.fog.color, a.fog, b.fog); mix(this.sun.color, a.sun, b.sun); mix(this.hemi.color, a.sky, b.sky); mix(this.hemi.groundColor, a.ground, b.ground);
    const w = (this.room = roomAt(camera.position.x, camera.position.z));
    shared.uLift.value = 1 + 0.75 * (1 - w);
    this.sunDir.copy(SUN_DIR).lerp(ROOM_SUN, w).normalize();
    this.sun.intensity = a.sunI + (b.sunI - a.sunI) * k; this.hemi.intensity = a.hemi + (b.hemi - a.hemi) * k;
    if (w > 0) {
      this.fog.color.lerp(tmp.set(ROOM_MOOD.fog), w); this.sun.color.lerp(tmp.set(ROOM_MOOD.sun), w); this.hemi.color.lerp(tmp.set(ROOM_MOOD.sky), w); this.hemi.groundColor.lerp(tmp.set(ROOM_MOOD.ground), w);
      this.sun.intensity += (ROOM_MOOD.sunI - this.sun.intensity) * w; this.hemi.intensity += (ROOM_MOOD.hemi - this.hemi.intensity) * w;
    }
    this.kettle.update(dt, time, w);

    // Snap the shadow frustum to texels so edges do not crawl while running.
    const texel = 60 / this.sun.shadow.mapSize.x, sx = Math.round(hero.x / texel) * texel, sz = Math.round(hero.z / texel) * texel;
    this.sun.target.position.set(sx, 0, sz); this.sun.position.copy(this.sunDir).multiplyScalar(70).add(this.sun.target.position);

    this.flame.visible = lit;
    this.flame.scale.set(1 + Math.sin(time * 11) * 0.05, 1 + Math.sin(time * 9) * 0.09 + this.burst, 1 + Math.cos(time * 10) * 0.05);
    this.glow.intensity = lit ? 13 + Math.sin(time * 9) * 1.5 + this.burst * 26 : 0;

    for (const c of this.chunks) {
      const d = Math.hypot(c.x - camera.position.x, c.z - camera.position.z);
      c.mesh.visible = d < this.grassRange + 8; c.mesh.count = Math.ceil(c.full * this.grassScale * (c.fine ? (d < 13 ? 1 : d < 22 ? 0.6 : 0.32) : d < 26 ? 1 : d < 40 ? 0.6 : 0.35));
    }
    this.beacons.forEach((m, i) => {
      const on = i < CAMPS.length ? campActive[i]! && CAMPS[i]!.id !== 'kettle' : kindle, d = Math.hypot(m.position.x - hero.x, m.position.z - hero.z);
      const v = (m.material as THREE.ShaderMaterial).uniforms.uA!;
      v.value += ((on ? 0.5 * clamp((d - 9) / 12, i < CAMPS.length ? 0 : 0.35, 1) : 0) - v.value) * damp(3, dt); m.visible = v.value > 0.01;
    });
  }
}
const tmp = new THREE.Color();
