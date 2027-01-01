import * as THREE from 'three';
import { HEARTH, PIECES, ROOM, roomAt, type RoomModel } from '../data/room';
import { craft, LAYER } from '../assets/craft';
import { assets } from '../assets/registry';
import { clamp, lerp, Rng, smooth, TAU } from '../core/math';
import { gust, valueNoise as vn, type Terrain } from './terrain';

const C = (h: number) => new THREE.Color(h);
const MOSS = C(0x5f8a55), LIME = C(0xb09cc0), LIME_DARK = C(0x8a74a6), TURF = C(0x5f9a3c), TURF_DRY = C(0xa9b04a), SOOT = C(0x4a3a50), SOIL = C(0xbb8c5c);
const fbm = (x: number, y: number) => vn(x, y) * 0.55 + vn(x * 2.1 + 9, y * 2.1) * 0.3 + vn(x * 4.3, y * 4.3 + 17) * 0.15;

/** Everything that exists only at Kettle Rise. */
export class RoomView {
  readonly group = new THREE.Group();
  private readonly kettle: THREE.Object3D[] = [];
  private readonly ember = new THREE.PointLight(0xff8440, 0, 7.5, 1.7);
  private readonly steam: THREE.Sprite[] = []; private readonly steamT: number[] = [];
  private emberMat: THREE.MeshStandardMaterial | null = null;
  private swing = 0; private swingV = 0; private swingAxis = 0.6; private steamWait = 0;
  private readonly spout = new THREE.Vector3();
  /** Called when the lid jumps, so it can be heard. */
  onRattle: (at: THREE.Vector3, force: number) => void = () => {};

  constructor(scene: THREE.Scene, private readonly terrain: Terrain) {
    this.group.add(this.makeGround(), this.makeCliff());
    this.makePieces(); this.makeRubble(); this.makeSteam();
    this.ember.position.set(HEARTH.x, terrain.heightAt(HEARTH.x, HEARTH.z) + 0.42, HEARTH.z);
    this.group.add(this.ember); scene.add(this.group);
    for (let i = 0; i < 120; i++) this.update(1 / 30, i / 30, 1);
  }

  /** What has happened to each patch of ground, painted once: r worn by feet, g shade, b damp, a long grass. */
  private mask(S: number, size: number): THREE.DataTexture {
    const t = this.terrain, d = new Uint8Array(S * S * 4), solids = t.props.filter((p) => p.kind === 'room' && p.height < 20);
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      const x = ROOM.x + ((i + 0.5) / S - 0.5) * size, z = ROOM.z + ((j + 0.5) / S - 0.5) * size, r = Math.hypot(x, z);
      const fire = Math.hypot(x - HEARTH.x, z - HEARTH.z), supper = Math.hypot((x + 4.7) * 0.7, z - 67.6);
      let shade = 0; for (const p of solids) { const q = Math.hypot(x - p.x, z - p.z) - p.radius; if (q < 1) shade = Math.max(shade, 0.62 * (1 - clamp((q + 0.1) / 0.75, 0, 1)) ** 1.6); }
      shade = Math.max(shade, 0.55 * smooth(76.5, 80.5, r), 0.8 * (1 - smooth(0.8, 2.0, fire)));
      const worn = Math.max(t.pathAt(x, z) * (1 - 0.35 * smooth(3, 8, Math.hypot(x - 6, z - 58))), 0.95 * (1 - smooth(1.7, 3.7, fire)), 0.62 * (1 - smooth(1, 2.2, supper)));
      const damp = Math.max(smooth(73, 79, r) * (0.5 + fbm(x * 0.3, z * 0.3)), shade * 0.5);
      d.set([worn * 255, shade * 255, clamp(damp, 0, 1) * 255, this.long(x, z) * 255], (j * S + i) * 4);
    }
    const tex = new THREE.DataTexture(d, S, S); tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
    return tex;
  }

  /** Grass grows long only where nobody walks: against stones, posts, trunks and the cliff. */
  long(x: number, z: number): number {
    const t = this.terrain, path = t.pathAt(x, z); let k = smooth(71, 77, Math.hypot(x, z)) * smooth(0.35, 0.6, fbm(x * 0.35, z * 0.35)) + smooth(0.62, 0.8, vn(x / 7 + 3, z / 7)) * 0.75;
    for (const p of t.props) if (p.kind === 'room' && p.height < 20) { const q = Math.hypot(x - p.x, z - p.z) - p.radius; if (q < 0.7 && Math.hypot(p.x - HEARTH.x, p.z - HEARTH.z) > 2) k = Math.max(k, 1 - clamp(q / 0.7, 0, 1)); }
    return clamp(k, 0, 1) * (1 - smooth(0.05, 0.3, path)) * smooth(2.2, 4, Math.hypot(x - HEARTH.x, z - HEARTH.z));
  }

  private makeGround() {
    const t = this.terrain, n = t.n, pos: number[] = [], w: number[] = [], idx: number[] = [], at = new Map<number, number>();
    const put = (ix: number, iz: number) => { const k = iz * n + ix; let i = at.get(k); if (i === undefined) { const x = ix * t.cell - t.half, z = iz * t.cell - t.half; at.set(k, (i = pos.length / 3)); pos.push(x, t.heights[k]!, z); w.push(roomAt(x, z)); } return i; };
    for (let iz = 0; iz < n - 1; iz++) for (let ix = 0; ix < n - 1; ix++) {
      if (roomAt((ix + 0.5) * t.cell - t.half, (iz + 0.5) * t.cell - t.half) <= 0) continue;
      const a = put(ix, iz), b = put(ix + 1, iz), c = put(ix, iz + 1), d = put(ix + 1, iz + 1); idx.push(a, c, b, b, c, d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aRoom', new THREE.Float32BufferAttribute(w, 1)); g.setIndex(idx); g.computeVertexNormals();
    const size = 90, m = craft({
      surf: [LAYER.soil, 0.96, 0, 1], world: true, color: 0xffffff, key: 'ground',
      uniforms: { uMask: { value: this.mask(512, size) }, uTurf: { value: TURF }, uDry: { value: TURF_DRY }, uSoil: { value: SOIL }, uSoot: { value: SOOT }, uLime: { value: LIME } },
      vertexHead: 'attribute float aRoom; varying float vRoom;', vertex: 'vRoom = aRoom;',
      fragmentHead: 'varying float vRoom; uniform sampler2D uMask; uniform vec3 uTurf, uDry, uSoil, uSoot, uLime;',
      // The turf edge follows the grain of the soil, so it breaks up instead of fading.
      fragment: `vec4 mk = texture2D(uMask, (vWPos.xz - vec2(${ROOM.x.toFixed(1)}, ${ROOM.z.toFixed(1)})) / ${size.toFixed(1)} + 0.5);
        float g1 = grain(vWPos, vec3(0.0, 1.0, 0.0), 6.0), g2 = grain(vWPos * 0.21 + 3.0, vec3(0.0, 1.0, 0.0), 5.0), g3 = grain(vWPos * 1.7, vec3(0.0, 1.0, 0.0), 0.0);
        float bare = smoothstep(0.42, 0.56, mk.r + (g1 - 0.5) * 0.75 + (g2 - 0.5) * 0.12);
        vec3 turf = mix(uTurf, uDry, smoothstep(0.35, 0.95, g2 + (g3 - 0.5) * 0.35) * 0.7) * (0.8 + 0.5 * g3);
        vec3 soil = mix(uSoil, uSoil * 0.72, smoothstep(0.35, 0.65, g2)); soil = mix(soil, uLime * 0.95, smoothstep(0.7, 0.8, g1) * 0.7);
        soil *= 1.0 - 0.18 * smoothstep(0.7, 1.0, mk.r);
        vec3 gc = mix(turf, soil, bare); gc *= 1.0 - 0.34 * bare * (1.0 - bare) * 4.0 * 0.6;
        gc = mix(gc, gc * 0.55, mk.b * 0.8); gc *= 1.0 - mk.g;
        diffuseColor.rgb = gc; diffuseColor.a = vRoom;`,
    });
    m.transparent = true; m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -2;
    const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; mesh.renderOrder = -5;
    return mesh;
  }

  /** Limestone in beds: each course set back from the one below, split by joints, with turf on the ledges. */
  private makeCliff() {
    const t = this.terrain, A0 = -0.66, A1 = 0.86, NA = 300, NY = 92, H = 23, beds: number[] = [0], rng = new Rng(41);
    while (beds[beds.length - 1]! < H + 2) beds.push(beds[beds.length - 1]! + (rng.next() < 0.35 ? rng.range(0.5, 1.1) : rng.range(2.4, 6.2)));
    // The face stands where the ground starts to climb, so no grass slope shows underneath it.
    const foot = Array.from({ length: NA + 1 }, (_, i) => { const th = lerp(A0, A1, i / NA) + 0.103, sn = Math.sin(th), cs = Math.cos(th), low = t.heightAt(sn * 74, cs * 74); let r = 76; while (r < 88 && t.heightAt(sn * r, cs * r) < low + 0.9) r += 0.2; return r; });
    const soft = foot.map((_, i) => { let a = 9e9; for (let k = -9; k <= 9; k++) a = Math.min(a, foot[clamp(i + k, 0, NA)]!); return a; }).map((_, i, f) => { let a = 0; for (let k = -12; k <= 12; k++) a += f[clamp(i + k, 0, NA)]!; return a / 25; });
    const pos = new Float32Array((NA + 1) * (NY + 5) * 3), col = new Float32Array(pos.length), depth = new Float32Array(pos.length / 3), idx: number[] = [], W = NA + 1, c = new THREE.Color();
    for (let i = 0; i <= NA; i++) {
      const th = lerp(A0, A1, i / NA), s = th * 80, end = smooth(A0, A0 + 0.14, th) * (1 - smooth(A1 - 0.14, A1, th));
      const bay = (fbm(s / 19 + 5, 2) - 0.75) * 2.2, top = H - 1.5 + (fbm(s / 11, 40) - 0.5) * 7 - 10 * (1 - end), rim = lerp(8, 0, end) + soft[i]! + bay;
      const gully = Math.max(0, 1 - Math.abs(((s + 400 + vn(s / 9, 3) * 5) % 19) - 9.5) / 1.3);
      for (let j = 0; j < NY + 5; j++) {
        const over = Math.max(0, j - NY + 1), y = Math.min(1, j / (NY - 1)) * top, tilt = y + (vn(s / 14, 60) - 0.5) * 2.2 + s * 0.035;
        let b = 0; while (b < beds.length - 2 && beds[b + 1]! < tilt) b++;
        const wide = 3.4 + vn(b * 7.3, 1) * 8, cell = Math.floor(s / wide + vn(b * 3.1, 9) * 5), inCell = s / wide + vn(b * 3.1, 9) * 5 - cell;
        const crack = Math.min(inCell, 1 - inCell) * wide, block = (vn(cell * 5.7, b * 9.1) - 0.5) * 1.3 * smooth(0, 0.5, crack), open = smooth(0.35, 0.7, vn(cell * 3.3 + 7, b * 4.7)), joint = 0.55 * open * (1 - smooth(0.04, 0.34, crack)), under = 0.5 * smooth(0.3, 0.7, vn(s / 7 + b * 13, 2)) * (1 - smooth(0, 0.55, tilt - beds[b]!)), lip = 0.25 * smooth(0.5, 0, beds[b + 1]! - tilt);
        const back = b * 0.42 + (vn(b * 2.7, s / 22) - 0.5) * 0.9 + block + joint + under + lip + gully * 1.15 + (fbm(s * 0.45, y * 0.45) - 0.5) * 1.1 + (fbm(s * 1.3, y * 1.3 + 40) - 0.5) * 0.45 + over * 2.6, r = rim + back;
        const x = Math.sin(th + 0.103) * r, z = Math.cos(th + 0.103) * r, k = j * W + i, base = t.heightAt(Math.sin(th + 0.103) * (rim - 1), Math.cos(th + 0.103) * (rim - 1)) - 1.4;
        pos.set([x, over ? Math.max(base + top + over * 0.5 + (fbm(s / 4, over) - 0.5), t.heightAt(x, z) + 0.15) : base + y, z], k * 3);
        depth[k] = clamp(joint * 1.1 + under * 0.95 + gully * 0.35, 0, 0.85);
        if (i < NA && j < NY + 4) idx.push(k, k + 1, k + W, k + 1, k + W + 1, k + W);
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const nor = g.getAttribute('normal');
    if (nor.getY(Math.floor(NA / 2) + (NY + 2) * W) < 0) { for (let i = 0; i < idx.length; i += 3) { const q = idx[i]!; idx[i] = idx[i + 1]!; idx[i + 1] = q; } g.setIndex(idx); g.computeVertexNormals(); }
    for (let k = 0; k < depth.length; k++) {
      const x = pos[k * 3]!, y = pos[k * 3 + 1]!, z = pos[k * 3 + 2]!, s = Math.atan2(x, z) * 80, up = g.getAttribute('normal').getY(k), low = y - t.heightAt(x * 0.98, z * 0.98);
      c.copy(LIME).lerp(LIME_DARK, smooth(0.35, 0.75, fbm(s / 6, y / 4)) * 0.4).multiplyScalar(1.38);
      // Water runs down from the turf and leaves black streaks, always vertical, always from above.
      const run = smooth(0.62, 0.78, vn(s / 1.7, 3.3)) * smooth(0.35, 0.65, vn(s / 9, 8 + y / 13)); c.lerp(SOOT, run * 0.4 * (1 - smooth(0.35, 0.7, up)));
      c.lerp(MOSS, smooth(0.5, 0.85, up + (vn(s, y) - 0.5) * 0.7) * 0.7); c.lerp(SOOT, 0.45 * (1 - smooth(-1, 2.2, low)));
      c.multiplyScalar(1 - depth[k]! * 0.68); c.toArray(col, k * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const m = new THREE.Mesh(g, craft({ surf: [LAYER.rock, 0.94, 0, 1], world: true, key: 'cliff', fragment: 'diffuseColor.rgb *= 0.72 + 0.56 * grain(vWPos * 0.23 + 1.7, normalize(vCN), 5.0);' }));
    m.castShadow = m.receiveShadow = true;
    return m;
  }

  private mat = new Map<string, THREE.Material>();
  private pieceMat(k: RoomModel) {
    const thorn = k.startsWith('thorn'), key = thorn ? 'thorn' : 'solid';
    if (!this.mat.has(key)) this.mat.set(key, craft({ dissolve: true, key: `piece-${key}` }));
    return this.mat.get(key)!;
  }

  private makePieces() {
    const src = assets.room();
    if (!src) return;
    for (const p of PIECES) {
      const o = src.getObjectByName(p.model)!.clone(true), s = p.scale ?? 1, y = this.terrain.heightAt(p.x, p.z) - (p.sink ?? 0), hang = o.position.y;
      o.position.set(p.x, y + hang * s, p.z); o.rotation.set(0, p.yaw, p.lean ?? 0, 'YXZ'); o.scale.setScalar(s);
      o.traverse((q) => { const m = q as THREE.Mesh; if (!m.isMesh) return; m.material = this.pieceMat(p.model); m.castShadow = m.receiveShadow = true; });
      if (p.model === 'embers') { const e = craft({ key: 'ember' }); e.emissive = C(0xc8562a); e.emissiveIntensity = 1.1; this.emberMat = e; o.traverse((q) => { const m = q as THREE.Mesh; if (m.isMesh) { m.material = e; m.castShadow = false; } }); }
      if (p.model === 'kettle') { this.kettle.push(o); o.position.y = this.terrain.heightAt(p.x, p.z) + 1.62 * s; o.traverse((q) => { if (q !== o) return; const m = q as THREE.Mesh; if (m.isMesh) { m.geometry = m.geometry.clone().translate(0, hang - 1.62, 0); } }); }
      this.group.add(o);
    }
    const k = this.kettle[0]; if (k) { k.updateMatrixWorld(true); this.spout.set(0.72, -0.5, 0).applyMatrix4(k.matrixWorld); }
  }

  /** Scree under the gullies, where it would really have fallen, finer further out. */
  private makeRubble() {
    const src = assets.room(); if (!src) return;
    const rng = new Rng(19), t = this.terrain, list: [RoomModel, THREE.Matrix4][] = [], q = new THREE.Quaternion(), e = new THREE.Euler();
    for (let i = 0; i < 150; i++) {
      const heap = Math.floor(rng.next() * 6), th = -0.5 + heap * 0.225 + (rng.next() + rng.next() - 1) * 0.055 + (heap % 2) * 0.05, near = rng.next() ** 0.7, r = lerp(75.6 - (heap % 3), 81, near), x = Math.sin(th + 0.103) * r, z = Math.cos(th + 0.103) * r;
      const s = lerp(0.22, 1.05, near) * rng.range(0.6, 1.35), kind: RoomModel = s > 0.95 ? 'rockB' : 'rockC';
      list.push([kind, new THREE.Matrix4().compose(new THREE.Vector3(x, t.heightAt(x, z) - s * 0.09, z), q.setFromEuler(e.set(rng.range(-0.35, 0.35), rng.next() * TAU, rng.range(-0.35, 0.35))), new THREE.Vector3(s, s * rng.range(0.7, 1.1), s)).clone()]);
    }
    for (const kind of ['rockB', 'rockC'] as const) {
      const l = list.filter((a) => a[0] === kind), g = (src.getObjectByName(kind) as THREE.Mesh).geometry, m = new THREE.InstancedMesh(g, craft({ key: 'rubble' }), l.length);
      l.forEach(([, mx], i) => { m.setMatrixAt(i, mx); m.setColorAt(i, C(0xffffff).multiplyScalar(rng.range(0.78, 1.08))); }); m.castShadow = m.receiveShadow = true; m.computeBoundingSphere(); this.group.add(m);
    }
  }

  private makeSteam() {
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!, r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,255,255,0.8)'); r.addColorStop(0.45, 'rgba(255,255,255,0.28)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64);
    const map = new THREE.CanvasTexture(c);
    for (let i = 0; i < 9; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, color: 0xf0eee8, transparent: true, opacity: 0, depthWrite: false })); s.visible = false; this.steam.push(s); this.steamT.push(9); this.group.add(s); }
  }

  /** Something heavy landed nearby. */
  shock(x: number, z: number, force: number) {
    const d = Math.hypot(x - HEARTH.x, z - HEARTH.z), f = force * (1 - smooth(3, 11, d));
    if (f < 0.05) return;
    this.swingAxis = Math.atan2(x - HEARTH.x, z - HEARTH.z); this.swingV += f * 1.6;
    if (f > 0.15) this.onRattle(this.kettle[0]?.position ?? this.spout, f);
  }

  update(dt: number, time: number, weight: number) {
    this.group.visible = weight > 0.001 || this.group.visible;
    if (dt <= 0) return;
    const wind = gust(time), h = Math.min(dt, 1 / 30);
    this.swingV += (-7.4 * this.swing - 0.55 * this.swingV + (wind - 0.45) * 0.09) * h; this.swing = clamp(this.swing + this.swingV * h, -0.45, 0.45);
    for (const k of this.kettle) k.rotation.set(Math.cos(this.swingAxis) * this.swing, PIECES.find((p) => p.model === 'kettle')!.yaw, -Math.sin(this.swingAxis) * this.swing);
    // Embers breathe with the draught, not on a clock.
    const heat = 0.72 + wind * 0.5 + (vn(time * 5.3, 4) - 0.5) * 0.22;
    this.ember.intensity = 9 * heat * weight; if (this.emberMat) this.emberMat.emissiveIntensity = 0.9 * heat;
    this.steamWait -= dt;
    this.steam.forEach((s, i) => {
      let t = (this.steamT[i]! += dt);
      if (t > 3.4) { s.visible = false; if (this.steamWait > 0) return; this.steamWait = 0.28 + vn(time * 1.7, 9) * 0.55; this.steamT[i] = t = 0; s.position.copy(this.spout); s.visible = true; s.material.rotation = i * 2.3; }
      const k = t / 3.4; s.position.x += (0.1 + wind * 0.75 * k) * dt; s.position.y += (0.85 - 0.3 * k) * dt; s.position.z += wind * 0.12 * dt;
      s.scale.setScalar(0.18 + 1.25 * k); s.material.opacity = 0.62 * smooth(0, 0.12, k) * (1 - k) ** 1.4;
    });
  }
}

/** Turf for the room: short and combed by the wind, long only where `long` says. */
export function roomGrass(scene: THREE.Scene, t: Terrain, mat: THREE.Material, long: (x: number, z: number) => number): { mesh: THREE.InstancedMesh; x: number; z: number; full: number }[] {
  const rng = new Rng(58), p: number[] = [], h: number[] = [];
  for (let i = 0; i < 8; i++) {
    const a = rng.next() * TAU, r = Math.sqrt(rng.next()) * 0.17, x = Math.sin(a) * r, z = Math.cos(a) * r, f = rng.next() * TAU, w = 0.011, cx = Math.cos(f) * w, cz = Math.sin(f) * w, ht = rng.range(0.1, 0.24), lx = Math.sin(f) * ht * 0.45 + ht * 0.3, lz = Math.cos(f) * ht * 0.45;
    const m = [x + lx * 0.3, ht * 0.6, z + lz * 0.3], e = [x + lx, ht * 0.92, z + lz];
    p.push(x - cx, 0, z - cz, x + cx, 0, z + cz, m[0]! + cx * 0.7, m[1]!, m[2]! + cz * 0.7, x - cx, 0, z - cz, m[0]! + cx * 0.7, m[1]!, m[2]! + cz * 0.7, m[0]! - cx * 0.7, m[1]!, m[2]! - cz * 0.7, m[0]! - cx * 0.7, m[1]!, m[2]! - cz * 0.7, m[0]! + cx * 0.7, m[1]!, m[2]! + cz * 0.7, e[0]!, e[1]!, e[2]!);
    h.push(0, 0, 0.5, 0, 0.5, 0.5, 0.5, 0.5, 1);
  }
  const base = new THREE.BufferGeometry(); base.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); base.setAttribute('normal', new THREE.Float32BufferAttribute(h.flatMap(() => [0, 1, 0]), 3)); base.setAttribute('aTip', new THREE.Float32BufferAttribute(h, 1));
  const size = 8, out: { mesh: THREE.InstancedMesh; x: number; z: number; full: number }[] = [], q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color(), n = Math.ceil(ROOM.fade / size);
  for (let i = -n; i < n; i++) for (let j = -n; j < n; j++) {
    const ms: THREE.Matrix4[] = [], cs: THREE.Color[] = [];
    for (let k = 0; k < 620; k++) {
      const x = ROOM.x + (i + rng.next()) * size, z = ROOM.z + (j + rng.next()) * size, w = roomAt(x, z), a = rng.next();
      if (a > w || Math.hypot(x, z) > 80 || t.slopeAt(x, z) > 1.1) continue;
      const path = t.pathAt(x, z), l = long(x, z), edge = path + (vn(x * 1.4, z * 1.4) - 0.5) * 0.5;
      // Bare where cats walked, thin beside it, and patchy everywhere.
      if (edge > 0.42 || Math.hypot(x - HEARTH.x, z - HEARTH.z) < 2.8 || (l < 0.25 && vn(x / 2.3 + 8, z / 2.3) * 1.25 < rng.next())) continue;
      const s = lerp(0.42, 0.72, rng.next()) + l * rng.range(0.6, 1.5), y = s * lerp(0.75, 1.25, rng.next());
      ms.push(new THREE.Matrix4().compose(new THREE.Vector3(x, t.heightAt(x, z) - 0.015, z), q.setFromAxisAngle(up, rng.range(-0.8, 0.8)), new THREE.Vector3(s, y, s)).clone());
      cs.push(c.copy(TURF).lerp(TURF_DRY, clamp(smooth(0.3, 0.75, vn(x / 4, z / 4)) * 0.7 + l * 0.4 * rng.next(), 0, 1)).multiplyScalar(rng.range(0.72, 1)).clone());
    }
    if (!ms.length) continue;
    const mesh = new THREE.InstancedMesh(base, mat, ms.length); ms.forEach((m, k) => { mesh.setMatrixAt(k, m); mesh.setColorAt(k, cs[k]!); });
    mesh.receiveShadow = true; mesh.computeBoundingSphere(); scene.add(mesh); out.push({ mesh, x: ROOM.x + (i + 0.5) * size, z: ROOM.z + (j + 0.5) * size, full: ms.length });
  }
  return out;
}
