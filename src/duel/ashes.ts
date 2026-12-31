import * as THREE from 'three';
import type { WickView, Moth } from './bodies';
import { clamp, lerp, Rng, smooth, TAU } from '../core/math';
import { valueNoise as vn } from '../world/terrain';
import { kitModel } from '../world/kit';
import { paperBoat } from '../story/paper';
import { air, AIR_GLSL } from './air';
import { ASH, PERCH, RIM, sails, STEPS } from './ash';
import type { Duel } from './duel';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** How many flakes at the very most, in the air and on the ground. Three triangles each, and one call for the lot. */
const MANY = 4800, DOWN = 520, BOATS = 9;
/** Paper boats, side on: a row, two on top, and three that have fallen onto the rock. */
const HEAP = [[-0.125, 0, 0, 0.26], [0.005, -0.005, 0.03, 0.29], [0.135, 0, 0, 0.25], [-0.065, 0.048, 0, 0.26], [0.075, 0.05, 0.005, 0.27], [0.0, 0.1, -0.01, 0.25], [-0.21, -0.115, 0.1, 0.29], [0.06, -0.12, 0.17, 0.31], [0.24, -0.115, 0.08, 0.27]] as const;
const SCRAP = [-1, -0.5, 0, 0.1, -0.9, 0.12, 1, 0.1, 0, 0.25, 0.95, -0.1, -0.7, 0.55, 0.08];

/** Grey, dry and slow. The same scraps that drift over the court all night, but now they come straight down, and there are more. */
function fall() {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(SCRAP, 3)); g.setIndex([0, 1, 2, 0, 2, 3, 0, 3, 4]); g.instanceCount = 0;
  const r = new Rng(31), a = new Float32Array(MANY * 4), b = new Float32Array(MANY * 4); for (let i = 0; i < MANY; i++) { const off = i % 5 > 1 ? 1 : 0; a.set([r.next(), r.next(), r.next(), r.next() * 6.28], i * 4); b.set([(0.013 + r.next() ** 2 * 0.026) * (off ? 2.4 : 1), 0.6 + r.next() * 0.8, r.next(), off], i * 4); } g.setAttribute('a', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('b', new THREE.InstancedBufferAttribute(b, 4));
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, uniforms: { ...air, uT: { value: 0 }, uEye: { value: V() }, uLow: { value: 0 } },
    vertexShader: `attribute vec4 a, b; uniform float uT; uniform vec3 uEye; varying vec3 vAir, vN; varying float vA;
      void main() { float t = uT * b.y; vec3 box = mix(vec3(9.0, 6.0, 9.0), vec3(38.0, 17.0, 38.0), b.w), p = a.xyz * box + vec3(uT * 0.12, -uT * (0.36 + 0.3 * b.z), uT * 0.05) + vec3(sin(t * 0.9 + a.w), 0.0, cos(t * 0.75 + a.w * 2.0)) * 0.32, o = uEye - box * 0.5; p = o + mod(p - o, box);
        float c1 = cos(t * 1.3 + a.w), s1 = sin(t * 1.3 + a.w), c2 = cos(t * 0.9), s2 = sin(t * 0.9); vec3 q = position * vec3(b.x, b.x * 0.62, b.x); q = vec3(q.x * c1 - q.z * s1, q.y, q.x * s1 + q.z * c1); q = vec3(q.x, q.y * c2 - q.z * s2, q.y * s2 + q.z * c2); vN = vec3(-s1, 0.3, c1); vec3 w = p + q; vAir = w - cameraPosition;
        vec3 e = abs(p - uEye) / (box * 0.5); vA = smoothstep(1.0, 0.75, max(e.y, max(e.x, e.z))) * smoothstep(0.35 + 5.0 * b.w, 1.1 + 6.0 * b.w, length(vAir)); gl_Position = vA > 0.01 ? projectionMatrix * viewMatrix * vec4(w, 1.0) : vec4(0.0, 0.0, 2.0, 0.0); }`,
    fragmentShader: `${AIR_GLSL} varying vec3 vN; varying float vA; void main() { vec3 d = normalize(vAir), l = normalize(vec3(7.3, 4.0, 17.8) - cameraPosition); float f = 0.5 + 0.5 * abs(dot(normalize(vN), l)), th = pow(max(dot(d, l), 0.0), 3.0); gl_FragColor = vec4(vec3(0.40, 0.40, 0.415) * (0.55 + 0.45 * f) + vec3(0.62, 0.32, 0.12) * th * f, vA * 0.95); }` })); m.frustumCulled = false; m.renderOrder = 6; m.name = 'fall'; return m;
}

/** Whatever has landed and stayed, round where he stands. */
function lying() {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(SCRAP.map((v, i) => (i % 3 === 2 ? v * 0.4 : v)), 3)); g.setIndex([0, 1, 2, 0, 2, 3, 0, 3, 4]); g.instanceCount = 0;
  const r = new Rng(9), at = new Float32Array(DOWN * 4); for (let i = 0; i < DOWN; i++) { let x = 0, z = 0; do { const q = r.next() * TAU, d = 5.5 * Math.sqrt(r.next()); x = RIM.x - 0.4 + Math.sin(q) * d; z = RIM.z + Math.cos(q) * d; } while (Math.hypot(x, z) > 9.3); at.set([x, z, r.next() * 6.28, 0.012 + r.next() ** 2 * 0.016], i * 4); } g.setAttribute('at', new THREE.InstancedBufferAttribute(at, 4));
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...air }, vertexShader: 'attribute vec4 at; varying vec3 vAir; varying float vS; void main() { float c = cos(at.z), s = sin(at.z); vec2 q = position.xy * at.w * vec2(1.0, 0.7); vec3 w = vec3(at.x + q.x * c - q.y * s, 0.014 + abs(position.z) * at.w, at.y + q.x * s + q.y * c); vS = 0.8 + 0.4 * fract(at.z * 7.0); vAir = w - cameraPosition; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }', fragmentShader: `${AIR_GLSL} varying float vS; void main() { gl_FragColor = vec4(vec3(0.24, 0.235, 0.24) * vS + vec3(0.05, 0.024, 0.008), 1.0); }` })); m.frustumCulled = false; return m;
}

/** His coat, on somebody a third of his size: the collar stands up past Wick's ears, the front is drawn together, and the rest lies on the stone behind. */
function mantle() {
  const A = 56, H = 26, pos: number[] = [], col: number[] = [], idx: number[] = [], c = new THREE.Color(), dark = new THREE.Color(0x141b1c), lit = new THREE.Color(0x3b483d), edge = new THREE.Color(0x57593f);
  for (let j = 0; j <= H; j++) for (let i = 0; i <= A; i++) {
    const u = (i / A) * 2 - 1, v = j / H, th = u * lerp(2.62, 2.86, smooth(0.05, 0.4, v)), back = 0.5 + 0.5 * Math.cos(th), collar = 1 - smooth(0.0, 0.16, v), fold = Math.sin(th * 7 + Math.sin(th * 3) * 0.8) * 0.6 + Math.sin(th * 13 + 1) * 0.4;
    // Down from the collar over the shoulders, straight, and out over the floor at the back.
    let y = lerp(lerp(0.74, 0.9, back), 0.02, smooth(0, 1, v * 0.62 + 0.38 * v * v)), r = lerp(0.25, 0.40, smooth(0.04, 0.2, v)) + 0.06 * smooth(0.3, 1, v) + 0.03 * collar + 0.36 * back ** 2 * smooth(0.72, 1, v); if (v > 0.9) y = lerp(y, 0.016, smooth(0.9, 0.97, v)); r += fold * 0.045 * smooth(0.12, 0.7, v) * (1 + back * smooth(0.7, 1, v));
    const x = Math.sin(th) * r * 1.05, z = -Math.cos(th) * r * 0.96 - 0.02; pos.push(x, y + 0.012 * fold * smooth(0.85, 1, v), z); c.copy(dark).lerp(lit, clamp(0.45 + 0.42 * fold + 0.25 * collar, 0, 1)); if (Math.abs(u) > 0.965 || v > 0.975 || v < 0.03) c.lerp(edge, 0.55); if (Math.abs(u - 0.32) < 0.1 && Math.abs(v - 0.52) < 0.09) c.copy(edge); c.toArray(col, col.length);
  }
  for (let j = 0; j < H; j++) for (let i = 0; i < A; i++) { const a = j * (A + 1) + i, b = a + A + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); g.userData.rest = Float32Array.from(pos);
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, side: THREE.DoubleSide })); m.castShadow = m.receiveShadow = true; m.name = 'mantle'; return m;
}

/** One wet boot, heel and sole, and forty of them in a line. */
function prints(rock: THREE.Object3D | null) {
  const pts = STEPS.map(([x, z]) => V(x, 0, z)), line = new THREE.CatmullRomCurve3(pts), n = Math.floor(line.getLength() / 0.62), pos: number[] = [], uv: number[] = [], wet: number[] = [], idx: number[] = [], ray = new THREE.Raycaster(), p = V(), t = V(); let end: THREE.Vector3 | null = null;
  for (let i = 0; i < n; i++) {
    line.getPointAt(i / n, p); line.getTangentAt(i / n, t); const s = i % 2 ? 1 : -1, r = Math.hypot(p.x, p.z), x = p.x + t.z * 0.15 * s, z = p.z - t.x * 0.15 * s; let hit: THREE.Intersection | undefined; if (r > 9.35 && r < 10.3) continue;
    if (r >= 10.3) { if (!rock) break; ray.set(V(x, 3, z), V(0, -1, 0)); hit = ray.intersectObject(rock)[0]; if (!hit || hit.point.y < -0.72) break; }
    // They lie on whatever slope there is.
    const h = (q: number, w: number) => { if (!hit) return 0.009; ray.set(V(x + t.x * q + t.z * w, 3, z + t.z * q - t.x * w), V(0, -1, 0)); return (ray.intersectObject(rock!)[0]?.point.y ?? hit.point.y) + 0.02; }, k = pos.length / 3; for (const [q, w] of [[-0.17, -0.085], [-0.17, 0.085], [0.17, 0.085], [0.17, -0.085]] as const) { const a = q + 0, b = w * 1.05; pos.push(x + t.x * a + t.z * b, h(a, b), z + t.z * a - t.x * b); uv.push((w / 0.085 + 1) / 2, (q / 0.17 + 1) / 2); wet.push(0.75 + 0.25 * vn(i * 1.7, 4)); } idx.push(k, k + 1, k + 2, k, k + 2, k + 3); end = V(x, hit?.point.y ?? 0, z);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('wet', new THREE.Float32BufferAttribute(wet, 1)); g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, uniforms: { ...air }, vertexShader: 'attribute float wet; varying vec2 vU; varying float vW; varying vec3 vAir; void main() { vU = uv; vW = wet; vAir = position - cameraPosition; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
    fragmentShader: `${AIR_GLSL} varying vec2 vU; varying float vW; float el(vec2 p, vec2 c, vec2 r) { return length((p - c) / r); }
      void main() { float sole = el(vU, vec2(0.5, 0.67), vec2(0.42, 0.33)), heel = el(vU, vec2(0.5, 0.17), vec2(0.33, 0.16)), d = min(sole, heel), a = smoothstep(1.0, 0.82, d); if (a < 0.01) discard; vec3 v = normalize(vAir), r = reflect(v, normalize(vec3(sin(vU.x * 9.0) * 0.05, 1.0, cos(vU.y * 11.0) * 0.05))); vec3 c = vec3(0.006, 0.008, 0.012) + skyAt(normalize(vec3(r.x, abs(r.y) + 0.02, r.z)), 0.2) * (0.12 + 0.75 * pow(1.0 - max(-v.y, 0.0), 3.0)); gl_FragColor = vec4(c, a * 0.86 * vW); }` })); m.renderOrder = 2; m.name = 'prints'; return { mesh: m, end, count: pos.length / 12 };
}

/** The moth ship, a long way out. Drawn against the mist by hand, so that she is a shape first. */
function ship() {
  const o = new THREE.Group(), M = 'varying vec3 vN, vC; varying float vY;'; const hull = new THREE.Mesh(kitModel('mothship')!.solid, new THREE.ShaderMaterial({ uniforms: { ...air, uGlow: { value: 0 } }, vertexShader: `attribute vec3 color; varying vec3 vAir; ${M} void main() { vC = color; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vY = position.y; vAir = w.xyz - cameraPosition; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `${AIR_GLSL} uniform float uGlow; ${M} void main() { vec3 n = normalize(vN), l = normalize(vec3(7.0, 4.0, 18.0) - (cameraPosition + vAir)); float k = 0.35 + 0.65 * max(dot(n, l) * 0.7 + 0.3, 0.0), m = 0.5 + 0.5 * max(dot(n, uMoon), 0.0); vec3 c = vC * (vec3(0.10, 0.14, 0.20) * m + uGold * uGlow * k * 0.95); gl_FragColor = vec4(mix(c, mist(vAir), 0.34 + 0.30 * smoothstep(1.4, -0.4, vY)), 1.0); }` })); hull.frustumCulled = false; o.add(hull);
  const at = [0, 1.9, 4.2, 0, 3.1, 0.4, 0.9, 2.1, 2.2, -0.9, 2.1, 1.0, 0.95, 2.1, -1.0, 0, 3.1, -2.7, 0, 6.8, 0.5], g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('n', new THREE.Float32BufferAttribute(at.filter((_, i) => i % 3 === 0).map((_, i) => i), 1));
  const lamps = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...air, uLit: { value: 7 }, uPx: { value: 6 } }, vertexShader: 'attribute float n; uniform float uLit, uPx; varying float vL; void main() { vL = clamp(uLit - n, 0.0, 1.0); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_PointSize = uPx * (0.6 + 0.4 * vL); }', fragmentShader: 'uniform vec3 uGold; varying float vL; void main() { float r = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(uGold * 2.6 * vL, smoothstep(1.0, 0.1, r)); }' })); lamps.frustumCulled = false; lamps.renderOrder = 4; o.add(lamps);
  // Where they burnt her, she is still smoking.
  const N = 26, sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3)); sg.setAttribute('n', new THREE.Float32BufferAttribute(Array.from({ length: N }, (_, i) => i / N), 1));
  const smoke = new THREE.Points(sg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: { value: 0 }, uPx: { value: 40 } }, vertexShader: 'attribute float n; uniform float uT, uPx; varying float vA; void main() { float t = fract(uT * 0.045 + n); vec3 p = vec3(sin(n * 40.0) * 0.4 + t * 3.0, 2.2 + t * 9.0, -4.2 - t * 5.0); vA = smoothstep(0.0, 0.12, t) * (1.0 - t); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); gl_PointSize = uPx * (0.35 + 1.2 * t); }', fragmentShader: 'varying float vA; void main() { float r = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(vec3(0.035, 0.038, 0.050), smoothstep(1.0, 0.0, r) * vA * 0.5); }' })); smoke.frustumCulled = false; smoke.renderOrder = 4; o.add(smoke); o.scale.setScalar(1.75); return { o, hull, lamps, smoke };
}

/** Everything that is only there once the lamp has been lit. Drawn from `Ash`, and never answering it. */
export class Ashes {
  readonly root = new THREE.Group(); readonly mantle = mantle(); private readonly air = fall(); private readonly down = lying(); private readonly one: THREE.Mesh; private readonly boat = ship(); private feet: ReturnType<typeof prints> | null = null; private readonly boats: THREE.Mesh[] = []; private readonly hands = new THREE.Group(); private readonly at = { x: 0, z: 0, yaw: 0 }; private readonly p = V(); private t = 0; private stage = 0; private ground = 0;
  constructor(private readonly scene: THREE.Scene, private readonly duel: Duel, private readonly wick: WickView, private readonly moth: Moth, private readonly coat: THREE.Object3D) {
    const flake = new THREE.BufferGeometry(); flake.setAttribute('position', new THREE.Float32BufferAttribute(SCRAP.map((v) => v * 0.042), 3)); flake.setIndex([0, 1, 2, 0, 2, 3, 0, 3, 4]); flake.computeVertexNormals(); this.one = new THREE.Mesh(flake, new THREE.MeshBasicMaterial({ color: 0x8b8f98, side: THREE.DoubleSide })); this.one.castShadow = true;
    const paper = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, side: THREE.DoubleSide, emissive: 0xb8b4ac, emissiveIntensity: 0.4 }), g = paperBoat(), r = new Rng(12); for (let i = 0; i < BOATS; i++) { const m = new THREE.Mesh(g, paper), [x, y, z, s] = HEAP[i]!; m.position.set(x, y, z); m.rotation.set((r.next() - 0.5) * 0.24, Math.PI / 2 + (r.next() - 0.5) * 0.9, (r.next() - 0.5) * 0.3); m.scale.setScalar(s); this.boats.push(m); this.hands.add(m); }
    this.wick.root.add(this.mantle); this.root.add(this.one, this.hands); scene.add(this.root); this.far.add(this.air, this.down, this.boat.o); for (const o of this.far.children) o.visible = false; this.root.visible = this.mantle.visible = false;
  }
  /** The part of it that has its own light, and must not be given the court's. Added once the court is there. */ readonly far = new THREE.Group();
  update(k: number, dt: number, time: number, eye: THREE.Vector3, height: number, share: number, calm: boolean) {
    const A = this.duel.vigil?.fallen ?? null, on = !!A; air.uPour.value.set(A?.front ?? 0, A ? (this.duel.vigil!.light === 'blaze' ? 1 : 0.45) * (1 + (calm ? 0 : 0.03 * Math.sin(time * 1.7))) : 0, A?.grey ?? 0); this.root.visible = this.far.visible = on; this.wick.wrapped = on && A!.worn; this.mantle.visible = this.wick.wrapped; this.moth.seat = null; if (!A) { this.stage = 0; return; }
    const f = A.f - 1 + k, much = A.falling; this.t += dt * lerp(1, 0.8, A.grey); if (A.worn) this.coat.visible = false;
    // The ship.
    const S = this.boat; sails(A.past, f, this.at); S.o.visible = f > 380; S.o.position.set(this.at.x, -9.6 + 0.12 * Math.sin(time * 0.8), this.at.z); S.o.rotation.set(0.02 * Math.sin(time * 0.6), this.at.yaw, 0.03 * Math.sin(time * 0.7)); (S.hull.material as THREE.ShaderMaterial).uniforms.uGlow!.value = 1.1 * smooth(ASH.pour + 180, ASH.pour + 480, f) * air.uPour.value.y * (1 - 0.45 * A.grey);
    // Her lamps go out, one after another.
    const L = (S.lamps.material as THREE.ShaderMaterial).uniforms; L.uLit!.value = 7 * (1 - smooth(ASH.falls + 60, ASH.falls + 640, f)); L.uPx!.value = height * 0.012; S.smoke.visible = A.past.ship === 'silent'; const Z = (S.smoke.material as THREE.ShaderMaterial).uniforms; Z.uT!.value = time; Z.uPx!.value = height * 0.07;
    // What falls.
    this.air.visible = f > ASH.flake + 30; (this.air.geometry as THREE.InstancedBufferGeometry).instanceCount = Math.round(MANY * much * share); const q = (this.air.material as THREE.ShaderMaterial).uniforms; q.uT!.value = this.t; q.uEye!.value.copy(eye); this.down.visible = f > ASH.falls; (this.down.geometry as THREE.InstancedBufferGeometry).instanceCount = Math.round(DOWN * smooth(ASH.falls, ASH.falls + 1500, f) * (0.35 + 0.65 * A.much));
    // And the first of it, by itself, onto his paw.
    const n = smooth(ASH.flake - 170, ASH.flake, f), h = this.wick.right; if ((this.one.visible = f > ASH.flake - 170 && f < ASH.feel + 40)) { const up = 1 - clamp((f - ASH.flake + 170) / 170, 0, 1), sway = Math.sin(up * 9) * 0.17 * up ** 0.5; this.one.position.set(h.x + sway + 0.045, h.y + 0.092 + 1.15 * up, h.z + Math.cos(up * 7) * 0.09 * up - 0.02); this.one.rotation.set(-1.0 + up * 5 * Math.cos(up * 4), 0.5 + up * 3, 0.2 + sway * 4); if (n >= 1) this.one.rotation.set(-1.0, 0.5, 0.2); }
    this.sway(time, dt);
    // Somebody walked out past him, and did not walk back.
    if (!this.feet) { this.feet = prints(this.scene.getObjectByName('rock') ?? null); this.far.add(this.feet.mesh); const ray = new THREE.Raycaster(V(PERCH.x, 3, PERCH.z), V(0, -1, 0)), r = this.scene.getObjectByName('rock'); this.ground = r ? (ray.intersectObject(r)[0]?.point.y ?? -0.4) : -0.4; } this.feet.mesh.visible = A.worn;
    // Flicker has her back to him, and something held shut in her wings.
    this.hands.visible = false; if (f > ASH.sits) {
      const open = smooth(ASH.boats, ASH.boats + 110, f), H = this.moth.her, want = f < ASH.boats ? 1 : f < ASH.say + 260 ? 2 : 3; if (this.stage !== want) { this.stage = want; H.acting.play(want === 1 ? 'hide' : want === 2 ? 'offer' : 'down'); }
      this.moth.seat = { x: PERCH.x, y: this.ground, z: PERCH.z, yaw: lerp(2.55, -0.42, smooth(ASH.boats - 130, ASH.boats + 20, f)), to: this.p.set(this.wick.root.position.x, this.wick.root.position.y + 0.9, this.wick.root.position.z), speak: f > ASH.say && f < ASH.say + 110 };
      const y = H.root.rotation.y, s = Math.sin(y), c = Math.cos(y); this.hands.visible = open > 0.02; this.hands.position.set(PERCH.x + s * 0.2, this.ground + 0.13 + 0.03 * open, PERCH.z + c * 0.2); this.hands.rotation.y = y; this.hands.scale.setScalar(0.35 + 0.65 * open);
    }
  }
  private wind = 0;
  /** It is too heavy to blow about. Only the hem and the front edges move. */
  private sway(time: number, dt: number) { if (!this.mantle.visible) return; this.wind += dt; const g = this.mantle.geometry, p = g.getAttribute('position') as THREE.BufferAttribute, r = g.userData.rest as Float32Array, w = air.uWind.value, L = this.wick.lean; for (let i = 0; i < p.count; i++) { const y = r[i * 3 + 1]!, top = clamp(y / 0.8, 0, 1), k = (1 - top) * smooth(0.02, 0.2, y) * 0.03; p.setXYZ(i, r[i * 3]! + Math.sin(time * 1.6 + y * 6 + r[i * 3 + 2]! * 5) * k * (0.6 + Math.abs(w.x)), y, r[i * 3 + 2]! + Math.cos(time * 1.3 + r[i * 3]! * 6) * k + L * top * 0.55); } p.needsUpdate = true; g.computeVertexNormals(); }
}
