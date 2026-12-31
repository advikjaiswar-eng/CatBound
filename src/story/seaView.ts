import * as THREE from 'three';
import { craft } from '../assets/craft';
import { personalise, shared } from '../assets/materials';
import { assets, node } from '../assets/registry';
import { damp, Rng, smooth } from '../core/math';
import { Kit, kitModel } from '../world/kit';
import type { PlaceView } from '../world/place';
import { Bits, Blow } from '../vfx/blow';
import { BUOYS, type Crossing, GUST, type SeaKind, type Swimmer } from './crossing';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
interface Beast { kind: SeaKind; root: THREE.Group; fx: ReturnType<typeof personalise>; feet: THREE.Object3D[]; body: THREE.Object3D; of: Swimmer | null; flash: number }

/** Everything between the quay and the mountain that is not the boat. */
export class SeaView {
  readonly bits: Bits; private readonly blow: Blow; private readonly root = new THREE.Group(); private readonly junk: THREE.Mesh[] = []; private readonly buoys: THREE.Group[] = []; private readonly beasts: Beast[] = []; private readonly rolls: THREE.Mesh[] = []; private readonly foam: THREE.InstancedMesh; private readonly at = V(); private readonly m = new THREE.Matrix4();
  private built = false;
  constructor(private readonly scene: THREE.Scene, private readonly place: PlaceView) { this.bits = new Bits(scene); this.blow = new Blow(scene); this.foam = new THREE.InstancedMesh(new THREE.RingGeometry(0.72, 1.12, 26, 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffeee2, transparent: true, opacity: 0.26, depthWrite: false }), 40); this.foam.renderOrder = 2; this.foam.frustumCulled = false; this.root.add(this.foam); this.root.visible = false; scene.add(this.root); }

  /** Made the first time somebody gets in the boat, so the town does not pay for it. */
  begin(c: Crossing) {
    this.root.visible = true; if (this.built) return; this.built = true; const mat = craft(), k = new Kit(new Rng(91)), add = (g: THREE.BufferGeometry, to: THREE.Object3D) => { const o = new THREE.Mesh(g, mat); o.castShadow = o.receiveShadow = true; to.add(o); return o; };
    for (const r of c.rocks) {
      const h = r.r * (0.95 + (r.seed % 1) * 0.9), y = this.place.level; k.add(new THREE.IcosahedronGeometry(1, 2), 0x5b5270, 'rock', { p: [r.x, y - 0.15, r.z], s: [r.r * 1.02, h, r.r * 0.95], r: [0.2 * Math.sin(r.seed), r.seed, 0.22 * Math.cos(r.seed)], relief: 1 }); k.box(r.r * 0.9, h * 1.5, r.r * 0.8, 0x6f6584, 'rock', { p: [r.x + 0.2 * Math.sin(r.seed), y + h * 0.25, r.z + 0.2 * Math.cos(r.seed)], r: [0.25 * Math.sin(r.seed * 2), r.seed * 1.7, 0.3 * Math.cos(r.seed * 3)], wonk: 0.22 });
      k.ball(r.r * 0.5, 0x4c4560, 'rock', { p: [r.x + r.r * 0.8 * Math.sin(r.seed * 5), y - 0.1, r.z + r.r * 0.8 * Math.cos(r.seed * 5)], s: [1, 0.7, 1.1] });
    }
    add(k.done().solid, this.root);
    for (const kind of ['barrel', 'crate'] as const) for (let i = 0; i < 6; i++) { const o = add(kitModel(kind)!.solid, this.root); o.userData.kind = kind; this.junk.push(o); }
    BUOYS.forEach((b, i) => { if (!i) { this.buoys.push(new THREE.Group()); return; } const g = new THREE.Group(), q = new Kit(new Rng(8 + i)); q.cyl(0.62, 0.5, 0.7, 0xc8553d, 'wood', { p: [0, 0.1, 0], seg: 14 }); q.cyl(0.5, 0.12, 1.5, 0xf0e2c4, 'wood', { p: [0, 1.15, 0], seg: 10 }); q.box(0.34, 0.4, 0.34, 0x4a3a44, 'metal', { p: [0, 2.05, 0] }); q.lamp(new THREE.SphereGeometry(0.13, 10, 8), { p: [0, 2.05, 0.1] }); q.add(new THREE.ConeGeometry(0.28, 0.24, 6), 0xc8553d, 'metal', { p: [0, 2.36, 0] }); const d = q.done(); add(d.solid, g); if (d.lit) g.add(new THREE.Mesh(d.lit, new THREE.MeshBasicMaterial({ color: 0xffd07a }))); g.position.set(b.x, 0, b.z); this.root.add(g); this.buoys.push(g); });
    for (let i = 0; i < 2; i++) { const g = new THREE.PlaneGeometry(74, 11, 60, 26).rotateX(-Math.PI / 2), o = new THREE.Mesh(g, this.rollMat()); o.frustumCulled = false; o.visible = false; o.renderOrder = 1; this.rolls.push(o); this.root.add(o); }
  }
  end() { this.root.visible = this.blow.mesh.visible = false; for (const b of this.beasts) { b.of = null; b.root.visible = false; } }

  private rollMat() {
    return new THREE.ShaderMaterial({ transparent: true, uniforms: { uTime: shared.uTime, uK: { value: 0 }, uSky: { value: new THREE.Color() }, uDeep: { value: new THREE.Color(0x2c2a5c) } },
      vertexShader: `uniform float uTime, uK; varying vec3 vP; varying vec3 vW; varying float vH; void main(){ vec3 p = position; float w = 0.5 * sin(p.x * 0.16 + uTime * 0.4) + 0.3 * sin(p.x * 0.41 - uTime * 0.6), z = p.z + w, e = 1.0 - smoothstep(20.0, 36.0, abs(p.x)); float h = exp(-pow(z / (z < 0.0 ? 1.7 : 3.0), 2.0)) * 1.55 * e * uK * (0.86 + 0.14 * sin(p.x * 0.55 + uTime)); p.y += h - 0.12; vH = h; vP = vec3(p.x, h, z); vec4 q = modelMatrix * vec4(p, 1.0); vW = q.xyz; gl_Position = projectionMatrix * viewMatrix * q; }`,
      fragmentShader: `uniform float uTime, uK; uniform vec3 uSky, uDeep; varying vec3 vP, vW; varying float vH; float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
        void main(){ vec3 nn = normalize(cross(dFdx(vW), dFdy(vW))); float up = abs(nn.y), g = n(vW.xz * vec2(1.4, 3.0) + uTime * 0.5); vec3 c = mix(uDeep, uSky, clamp(up * 0.55 + 0.25 * g, 0.0, 1.0)); float crest = smoothstep(1.12, 1.5, vH + 0.55 * (n(vW.xz * 2.6 + uTime) - 0.5)), lace = smoothstep(0.6, 0.78, n(vec2(vW.x * 2.2, vW.z * 0.9 - uTime * 1.4))) * smoothstep(0.35, 1.0, vH) * 0.45; c = mix(c, vec3(1.0, 0.95, 0.93), clamp(crest + lace, 0.0, 0.94)); gl_FragColor = vec4(c, smoothstep(0.06, 0.34, vH));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` });
  }
  /** How much a wave lifts the boat here. */
  lift(c: Crossing, z: number) { let y = 0; for (const r of c.rollers) { const d = z - r.z; y += 1.45 * smooth(0, 1.6, r.age) * Math.exp(-((d / (d < 0 ? 1.7 : 3)) ** 2)); } return y; }

  private beast(f: Swimmer): Beast {
    let b = this.beasts.find((q) => q.of === f) ?? this.beasts.find((q) => !q.of && q.kind === f.kind); if (!b) { const o = assets.create(f.kind), root = new THREE.Group(); root.add(o); this.scene.add(root); b = { kind: f.kind, root, fx: personalise(o, true), feet: ['footL', 'footR', 'handL', 'handR'].map((n) => node(o, n)), body: node(o, 'body'), of: null, flash: 0 }; this.beasts.push(b); }
    b.of = f; b.root.visible = true; return b;
  }
  update(dt: number, time: number, c: Crossing, boat: THREE.Vector3, camera: THREE.Camera) {
    const P = this.place, sea = (x: number, z: number) => P.level + P.swell(x, z) + this.lift(c, z); this.bits.update(dt);
    let n = 0; for (const r of c.rocks) if (n < 40 && Math.abs(r.z - c.z) < 50) { const s = r.r * (1.12 + 0.07 * Math.sin(time * 1.3 + r.seed)); this.foam.setMatrixAt(n++, this.m.makeScale(s, 1, s).setPosition(r.x, sea(r.x, r.z) + 0.05, r.z)); } this.foam.count = n; this.foam.instanceMatrix.needsUpdate = true;
    for (const o of this.junk) o.visible = false; for (const j of c.junk) { if (j.gone >= 0 || Math.abs(j.z - c.z) > 70) continue; const o = this.junk.find((q) => !q.visible && q.userData.kind === j.kind); if (!o) continue; o.visible = true; o.position.set(j.x, sea(j.x, j.z) - 0.38, j.z); o.rotation.set(0.35 + 0.12 * Math.sin(time * 1.4 + j.z), j.z + time * 0.12, 0.2 * Math.sin(time * 1.1 + j.x)); }
    this.buoys.forEach((b, i) => { const q = BUOYS[i]!; b.position.y = sea(q.x, q.z); b.rotation.z = 0.12 * Math.sin(time * 1.1 + i); b.rotation.x = 0.1 * Math.sin(time * 0.9 + i * 2); });
    this.rolls.forEach((o, i) => { const r = c.rollers[i]; o.visible = !!r; if (!r) return; o.position.set(c.x, P.level, r.z); const u = (o.material as THREE.ShaderMaterial).uniforms; u.uK!.value = smooth(0, 1.6, r.age) * (1 - smooth(18, 25, c.z - r.z)); u.uSky!.value.copy(P.sun.color).lerp(new THREE.Color(0x6f6ba0), 0.72); });
    // --- the ones that have learnt to swim ---
    for (const b of this.beasts) if (b.of && !c.foes.includes(b.of)) { b.of = null; b.root.visible = false; }
    for (const f of c.foes) {
      const b = this.beast(f), big = f.kind === 'kettleback', X = boat.x + f.x, Z = boat.z + f.z, low = sea(X, Z), swim = f.state === 'swim' || f.state === 'rear', deep = big ? 0.42 : 0.2, was = b.root.position.y; b.root.position.set(X, low + f.y - (swim ? deep : 0) + (f.state === 'swim' ? 0.05 * Math.sin(time * 7 + X) : 0), Z);
      const face = f.state === 'swim' && f.t < 3 && Math.abs(f.x) > 3 ? Math.atan2(-f.x, -f.z) : f.state === 'thrown' || f.state === 'sink' ? Math.atan2(-f.side, 0) : Math.atan2(-f.side, 0.25); b.root.rotation.y += Math.atan2(Math.sin(face - b.root.rotation.y), Math.cos(face - b.root.rotation.y)) * damp(12, dt);
      const warn = f.state === 'rear' ? smooth(0, big ? 1.1 : 0.85, f.t) : 0; b.root.rotation.x = f.state === 'rear' ? -0.55 * smooth(0, 0.3, f.t) : f.state === 'leap' ? 0.5 : f.state === 'sink' ? -f.t * 5 : f.state === 'thrown' ? -Math.min(6.28, f.t * 12) : 0; b.body.scale.setScalar(1 + warn * 0.12 + 0.05 * warn * Math.sin(time * 40));
      b.flash = Math.max(f.hurt < 0.12 ? 1 : 0, b.flash - dt * 7); b.fx.flash(Math.max(b.flash, warn * 0.45 * (0.5 + 0.5 * Math.sin(time * 26)))); b.feet.forEach((q, i) => { q.rotation.x = Math.sin(time * (f.state === 'leap' ? 24 : 11) + (i % 2) * Math.PI) * 0.9; });
      if (swim && Math.random() < dt * 9) this.bits.burst(this.at.set(X - 0.3 * Math.sign(f.x), low + 0.05, Z - 0.35), 2, 0xf2f0ff, 1.1, 0.05, 1.4); if (was < low && b.root.position.y > low || was > low + 0.05 && b.root.position.y <= low && f.state !== 'swim') this.splash(X, low, Z, big ? 16 : 10);
    }
    this.blow.update(dt, boat, this.at.set(c.gustDir, 0, -0.12), camera, c.gustT >= 0 && c.gustT < GUST.warn ? smooth(0, 0.6, c.gustT) : 0, c.blowing);
  }
  splash(x: number, y: number, z: number, n = 12) { this.bits.burst(this.at.set(x, y + 0.05, z), n, 0xeef0ff, 2.2, 0.075, 1.5); }
}
