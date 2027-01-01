import * as THREE from 'three';
import { CAMPS, LANTERN, WORLD } from '../data/world';
import { assets, node } from '../assets/registry';
import { shared, toon } from '../assets/materials';
import { clamp, damp, lerp, Rng, smooth, TAU } from '../core/math';
import { craft, LAYER } from '../assets/craft';
import { grassMaterial, makeSky } from './air';
import { stamp, stone, tuft, turf, type Stamps } from './turf';
import { Motes } from './ambient';
import { RoomView, roomGrass } from './room';
import { HEARTH, roomAt } from '../data/room';
import { valueNoise, type Terrain } from './terrain';

/** Two lighting moods: the dim hour before the lantern is lit, and the bright morning after. */
const MOODS = {
  dim: { top: 0x6a98d4, mid: 0xecccc8, low: 0xffd09c, fog: 0xe6d2c4, sun: 0xffc47c, sunI: 3.8, sky: 0xd0d2f0, ground: 0x94a060, hemi: 1.55 },
  lit: { top: 0x2c84e0, mid: 0x8ccef4, low: 0xfaf4d8, fog: 0xc6e4ea, sun: 0xffe7bd, sunI: 4.5, sky: 0xc9dcff, ground: 0x8f985c, hemi: 1.9 },
};
/** Kettle Rise: the meadow's own bright sky, one warm sun, and blue shade. */
const ROOM_MOOD = { sky: 0xc6d8ff, ground: 0x9cae6a, hemi: 2.1, sun: 0xffe6b8, sunI: 4.4, fog: 0xc4d8e8 };
const ROOM_SUN = new THREE.Vector3(0.72, 0.52, -0.62).normalize();
const SUN_DIR = new THREE.Vector3(0.55, 0.72, -0.42).normalize();

const C = (h: number) => new THREE.Color(h);
/** The same turf as Kettle Rise, which is in the middle of it. */
const LOOK = { cover: 'meadow' as const, turf: 0x58a83c, dry: 0x9cc44c, soil: 0xd2ac78, rock: 0xece4d2, rockDark: 0xb8ae9c, grass: 0x8fd050 }, SPAN = 208;
const fbm = (x: number, y: number) => valueNoise(x, y) * 0.55 + valueNoise(x * 2.1 + 9, y * 2.1) * 0.3 + valueNoise(x * 4.3, y * 4.3 + 17) * 0.15;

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
    this.makeGrass(); this.makeFlowers(); this.makeProps(); this.makeRim();

    const l = assets.create('lantern'), ly = terrain.heightAt(LANTERN.x, LANTERN.z);
    l.position.set(LANTERN.x, ly, LANTERN.z);
    l.traverse((o) => { if (o.name === 'stone') { (o as THREE.Mesh).material = craft({ surf: [LAYER.rock, 0.9, 0, 0.7], key: 'lantern-stone' }); o.castShadow = true; o.receiveShadow = true; } });
    this.flame = node(l, 'flame'); scene.add(l);
    this.glow.position.set(LANTERN.x, ly + 4.3, LANTERN.z);
    this.makeBeacons(); this.air = [new Motes(scene, 'petals'), new Motes(scene, 'pollen')];
  }
  private readonly air: Motes[];

  ignite() { this.burst = 1; }
  /** A cut in a film does not wait for the sun. */
  setMood(k: number) { this.mood = k; }

  private makeGround() {
    const t = this.terrain, n = t.n, pos = new Float32Array(n * n * 3), idx: number[] = [], S = 512, d = new Uint8Array(S * S * 4), cell = 4, near = new Map<string, typeof t.props>();
    for (const p of t.props) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const k = `${Math.floor(p.x / cell) + i},${Math.floor(p.z / cell) + j}`; (near.get(k) ?? near.set(k, []).get(k)!).push(p); }
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      const x = ((i + 0.5) / S - 0.5) * SPAN, z = ((j + 0.5) / S - 0.5) * SPAN; let shade = 0;
      for (const p of near.get(`${Math.floor(x / cell)},${Math.floor(z / cell)}`) ?? []) { const q = Math.hypot(x - p.x, z - p.z) - p.radius; if (q < 1) shade = Math.max(shade, 0.55 * (1 - clamp((q + 0.1) / 0.8, 0, 1)) ** 1.5); }
      d.set([t.pathAt(x, z) * 255, shade * 255, smooth(70, 80, Math.hypot(x, z)) * (0.4 + fbm(x * 0.3, z * 0.3) * 0.5) * 200, 0], (j * S + i) * 4);
    }
    const mask = new THREE.DataTexture(d, S, S); mask.magFilter = mask.minFilter = THREE.LinearFilter; mask.needsUpdate = true;
    for (let iz = 0; iz < n; iz++) for (let ix = 0; ix < n; ix++) {
      const i = iz * n + ix; pos.set([ix * t.cell - t.half, t.heights[i]!, iz * t.cell - t.half], i * 3);
      // Same diagonal as Terrain.heightAt and the physics heightfield.
      if (ix < n - 1 && iz < n - 1) idx.push(i, i + n, i + 1, i + 1, i + n, i + n + 1);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, turf(mask, SPAN, LOOK, { value: -99 })); m.receiveShadow = true; return m;
  }

  private makeGrass() {
    const t = this.terrain, rng = new Rng(77), base = tuft(new Rng(58)), mat = grassMaterial(), vn = valueNoise, size = 10, half = Math.ceil(WORLD.rimStart / size), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color(), green = C(LOOK.turf), tip = C(LOOK.grass), dry = C(LOOK.dry), solid = t.props.filter((p) => p.radius > 0.25);
    for (let i = -half; i < half; i++) for (let j = -half; j < half; j++) {
      const ms: THREE.Matrix4[] = [], cs: THREE.Color[] = [], X = (i + 0.5) * size, Z = (j + 0.5) * size, by = solid.filter((o) => Math.hypot(o.x - X, o.z - Z) < size + o.radius);
      for (let k = 0; k < 640; k++) {
        const x = (i + rng.next()) * size, z = (j + rng.next()) * size, edge = t.pathAt(x, z) + (vn(x * 1.4, z * 1.4) - 0.5) * 0.5;
        if (Math.hypot(x, z) > WORLD.rimStart + 4 || edge > 0.42 || t.slopeAt(x, z) > 0.95 || vn(x * 9, z * 9) < roomAt(x, z) || vn(x / 2.3 + 8, z / 2.3) * 1.7 < rng.next()) continue;
        let long = smooth(0.6, 0.8, vn(x / 7 + 3, z / 7)) * 0.8, gap = 9; for (const o of by) gap = Math.min(gap, Math.hypot(x - o.x, z - o.z) - o.radius); if (gap < 0) continue; if (gap < 0.6) long = Math.max(long, 1 - gap / 0.6);
        const s = lerp(0.55, 0.9, rng.next()) + long * rng.range(0.5, 1.3);
        ms.push(new THREE.Matrix4().compose(new THREE.Vector3(x, t.heightAt(x, z) - 0.015, z), q.setFromAxisAngle(up, rng.range(-0.9, 0.9)), new THREE.Vector3(s, s * rng.range(0.75, 1.25), s)));
        cs.push(c.copy(green).lerp(tip, smooth(0.3, 0.7, vn(x / 6 + 4, z / 6))).lerp(dry, clamp(smooth(0.45, 0.85, vn(x / 4, z / 4)) * 0.5 + long * 0.35 * rng.next(), 0, 1)).multiplyScalar(rng.range(0.7, 0.98)).clone());
      }
      if (!ms.length) continue;
      const mesh = new THREE.InstancedMesh(base, mat, ms.length); ms.forEach((m, k) => { mesh.setMatrixAt(k, m); mesh.setColorAt(k, cs[k]!); });
      mesh.receiveShadow = true; mesh.computeBoundingSphere(); this.scene.add(mesh); this.chunks.push({ mesh, x: X, z: Z, full: ms.length });
    }
    this.chunks.push(...roomGrass(this.scene, t, mat, (x, z) => this.kettle.long(x, z)).map((c2) => ({ ...c2, fine: true })));
  }

  private readonly solid = craft({ dissolve: true, key: 'piece-solid' });
  /** Boulders and trees at the foot of the cliffs, so the edge of the world is a place and not a slope. */
  private makeRim() {
    const rng = new Rng(63), q = new THREE.Quaternion(), e = new THREE.Euler(), rocks: Stamps = [], trees: Stamps = [];
    for (let i = 0; i < 120; i++) {
      const a = (i / 120) * TAU + rng.range(-0.02, 0.02), r = 78 + rng.range(0, 1.8), x = Math.sin(a) * r, z = Math.cos(a) * r, s = rng.range(2.2, 5), f = (r - (i % 3 === 2 ? 0.7 : s * 0.55)) / r, y = Math.min(this.terrain.heightAt(x, z), this.terrain.heightAt(x * f, z * f) + s * 0.1); if (roomAt(x, z) > 0.02 || this.terrain.pathAt(x, z) > 0.05 || Math.abs(x) < 9 && z > 0) continue;
      if (i % 3 === 2) trees.push({ m: new THREE.Matrix4().compose(new THREE.Vector3(x, y - 0.3, z), q.setFromEuler(e.set(0, rng.next() * TAU, 0)), new THREE.Vector3(1, 1.1, 1).multiplyScalar(rng.range(1.3, 2.1))).clone(), c: C(0xf6ece2) });
      else rocks.push({ m: new THREE.Matrix4().compose(new THREE.Vector3(x, y - s * 0.42, z), q.setFromEuler(e.set(rng.range(-0.3, 0.3), rng.next() * TAU, rng.range(-0.3, 0.3))), new THREE.Vector3(s, s * rng.range(0.9, 1.7), s)).clone(), c: stone(LOOK.rock).multiplyScalar(rng.range(0.8, 1.05)) });
    }
    stamp(this.scene, this.solid, this.solid, 'rockA', rocks); stamp(this.scene, this.solid, this.solid, 'oakFar', trees, false);
  }

  private makeFlowers() {
    const t = this.terrain, rng = new Rng(31), petals: number[] = [];
    for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU, b = ((i + 1) / 5) * TAU, m = (a + b) / 2; petals.push(0, 0.33, 0, Math.sin(a) * 0.05, 0.36, Math.cos(a) * 0.05, Math.sin(m) * 0.14, 0.38, Math.cos(m) * 0.14, 0, 0.33, 0, Math.sin(m) * 0.14, 0.38, Math.cos(m) * 0.14, Math.sin(b) * 0.05, 0.36, Math.cos(b) * 0.05); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(petals, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(petals.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    const N = 5200, mesh = new THREE.InstancedMesh(g, toon({ doubleSide: true, rim: 0, emissive: 0x141414, relief: 0.2 }), N), colors = [0xffffff, 0xffd93b, 0xff6f8e, 0x8fb4ff, 0xffffff, 0xff8f5c].map(C), m = new THREE.Matrix4();
    let i = 0;
    for (let tries = 0; i < N && tries < N * 12; tries++) {
      const x = rng.range(-76, 76), z = rng.range(-76, 76), patch = valueNoise(x / 7 + 11, z / 7);
      if (patch < 0.5 || rng.next() > (patch - 0.44) * 4 || Math.hypot(x, z) > 76 || t.pathAt(x, z) > 0.1 || (roomAt(x, z) > 0.05 && Math.hypot(x - HEARTH.x, z - HEARTH.z) < 4)) continue;
      const s = rng.range(0.8, 1.4);
      mesh.setMatrixAt(i, m.makeRotationY(rng.next() * TAU).scale(new THREE.Vector3(s, s, s)).setPosition(x, t.heightAt(x, z) - 0.24 * roomAt(x, z), z));
      mesh.setColorAt(i++, colors[Math.floor(valueNoise(x / 12, z / 12 + 5) * 3.3 + rng.next() * 2.6)]!);
    }
    mesh.count = i; mesh.frustumCulled = false; this.scene.add(mesh);
  }

  private makeProps() {
    const oaks: Record<'oakA' | 'oakB' | 'oakC', Stamps> = { oakA: [], oakB: [], oakC: [] }, turn = new THREE.Quaternion(), e = new THREE.Euler();
    for (const p of this.terrain.props) if (p.kind === 'tree') { const k = p.tint < 0.62 ? 'oakA' : p.tint < 0.8 ? 'oakB' : 'oakC', s = p.scale * 1.16; oaks[k].push({ m: new THREE.Matrix4().compose(new THREE.Vector3(p.x, p.y - 0.06, p.z), turn.setFromEuler(e.set(0, p.yaw, 0)), new THREE.Vector3(s, s * (0.94 + 0.2 * ((p.tint * 7) % 1)), s)), c: C(0xffffff).multiplyScalar(0.86 + 0.2 * ((p.tint * 13) % 1)) }); }
    for (const k of ['oakA', 'oakB', 'oakC'] as const) stamp(this.scene, this.solid, this.solid, k, oaks[k]);
    const tint: Record<'yarn' | 'post', number[]> = { yarn: [0xff7d7d, 0x62c6d6, 0xffc552, 0xa98af0, 0xff9f5e], post: [0xffffff, 0xf3e6d8] };
    for (const kind of ['yarn', 'post'] as const) {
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
    shared.uLift.value = 1;
    this.sunDir.copy(SUN_DIR).lerp(ROOM_SUN, w).normalize();
    this.sun.intensity = a.sunI + (b.sunI - a.sunI) * k; this.hemi.intensity = a.hemi + (b.hemi - a.hemi) * k;
    if (w > 0) {
      this.fog.color.lerp(tmp.set(ROOM_MOOD.fog), w); this.sun.color.lerp(tmp.set(ROOM_MOOD.sun), w); this.hemi.color.lerp(tmp.set(ROOM_MOOD.sky), w); this.hemi.groundColor.lerp(tmp.set(ROOM_MOOD.ground), w);
      this.sun.intensity += (ROOM_MOOD.sunI - this.sun.intensity) * w; this.hemi.intensity += (ROOM_MOOD.hemi - this.hemi.intensity) * w;
    }
    this.kettle.update(dt, time, w); for (const m of this.air) m.update(hero, this.sun.color, this.grassScale < 0.7 ? 0.5 : 1);

    // Snap the shadow frustum to texels so edges do not crawl while running.
    const texel = 60 / this.sun.shadow.mapSize.x, sx = Math.round(hero.x / texel) * texel, sz = Math.round(hero.z / texel) * texel;
    this.sun.target.position.set(sx, 0, sz); this.sun.position.copy(this.sunDir).multiplyScalar(70).add(this.sun.target.position);

    this.flame.visible = lit;
    this.flame.scale.set(1 + Math.sin(time * 11) * 0.05, 1 + Math.sin(time * 9) * 0.09 + this.burst, 1 + Math.cos(time * 10) * 0.05);
    this.glow.intensity = lit ? 13 + Math.sin(time * 9) * 1.5 + this.burst * 26 : 0;

    for (const c of this.chunks) {
      const d = Math.hypot(c.x - camera.position.x, c.z - camera.position.z);
      c.mesh.visible = d < this.grassRange + 8; c.mesh.count = Math.ceil(c.full * this.grassScale * (c.fine ? (d < 13 ? 1 : d < 22 ? 0.6 : 0.32) : d < 17 ? 1 : d < 30 ? 0.55 : 0.24));
    }
    this.beacons.forEach((m, i) => {
      const on = i < CAMPS.length ? campActive[i]! && CAMPS[i]!.id !== 'kettle' : kindle, d = Math.hypot(m.position.x - hero.x, m.position.z - hero.z);
      const v = (m.material as THREE.ShaderMaterial).uniforms.uA!;
      v.value += ((on ? 0.5 * clamp((d - 9) / 12, i < CAMPS.length ? 0 : 0.35, 1) : 0) - v.value) * damp(3, dt); m.visible = v.value > 0.01;
    });
  }
}
const tmp = new THREE.Color();
