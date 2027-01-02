import { roomAt } from '../data/room';
import * as THREE from 'three';
import { shared } from '../assets/materials';
import { ENEMIES } from '../data/enemies';
import { MAGIC, SPELLS } from '../data/spells';
import { clamp, lerp, TAU, type V3 } from '../core/math';
import type { Sim } from '../core/sim';
import { Timing } from './timing';
import { Antics, STONES } from './antics';
import type { SimEvent } from '../core/events';
import type { Terrain } from '../world/terrain';

const MAX = 1400;
interface Emit { x: number; y: number; z: number; vx?: number; vy?: number; vz?: number; life: number; size: number; end?: number; color: number; drag?: number; grav?: number; stretch?: number; glow?: number }

/** One pool, one draw call. Billboards stretch along their velocity to make sparks. */
class Particles {
  private readonly data = Array.from({ length: MAX }, () => ({ t: 0, life: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s0: 0, s1: 0, drag: 0, grav: 0, st: 0, r: 0, g: 0, b: 0 }));
  private next = 0;
  private readonly pos = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4);
  private readonly vel = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4);
  private readonly col = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4);
  private readonly geo = new THREE.InstancedBufferGeometry();
  private readonly c = new THREE.Color();

  constructor(scene: THREE.Scene) {
    const g = this.geo;
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    for (const [n, a] of [['iPos', this.pos], ['iVel', this.vel], ['iCol', this.col]] as const) { a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); }
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      vertexShader: `attribute vec4 iPos, iVel, iCol; varying vec2 vU; varying vec4 vC; varying float vS;
        void main(){ vU = position.xy; vC = iCol; vS = iVel.w;
          vec4 mv = viewMatrix * vec4(iPos.xyz, 1.0); vec2 d = (viewMatrix * vec4(iVel.xyz, 0.0)).xy; float l = length(d);
          vec2 ax = iVel.w > 0.0 && l > 0.01 ? d / l : vec2(1.0, 0.0), ay = vec2(-ax.y, ax.x);
          mv.xy += (ax * position.x * (1.0 + max(iVel.w, 0.0) * l) + ay * position.y) * iPos.w; mv.z += 0.12; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying vec2 vU; varying vec4 vC; varying float vS;
        void main(){ float r = length(vU); if (r > 1.0) discard;
          vec3 c = vC.rgb;
          if (vS < 0.0) { float q = 1.0 - r; gl_FragColor = vec4(c, vC.a * q * q * (3.0 - 2.0 * q) * 0.45); } else {
          if (vS <= 0.0) c *= 0.86 + 0.2 * smoothstep(-0.5, 0.6, vU.y - vU.x * 0.3); else c = mix(c, vec3(1.0) * max(1.0, max(c.r, c.g)), 1.0 - smoothstep(0.0, 0.5, r));
          gl_FragColor = vec4(c, vC.a); }
          #include <colorspace_fragment>
        }`,
    });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 6; scene.add(mesh);
  }

  add(e: Emit) {
    const p = this.data[this.next]!; this.next = (this.next + 1) % MAX;
    this.c.set(e.color).multiplyScalar(e.glow ?? 1);
    Object.assign(p, { t: 0, life: e.life, x: e.x, y: e.y, z: e.z, vx: e.vx ?? 0, vy: e.vy ?? 0, vz: e.vz ?? 0, s0: e.size, s1: e.end ?? 0, drag: e.drag ?? 2, grav: e.grav ?? 0, st: e.stretch ?? 0, r: this.c.r, g: this.c.g, b: this.c.b });
  }

  update(dt: number) {
    let n = 0;
    for (const p of this.data) {
      if (p.t >= p.life) continue;
      p.t += dt;
      const d = Math.exp(-p.drag * dt); p.vx *= d; p.vy = p.vy * d - p.grav * dt; p.vz *= d;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const k = clamp(p.t / p.life, 0, 1);
      this.pos.setXYZW(n, p.x, p.y, p.z, lerp(p.s0, p.s1, k * k)); this.vel.setXYZW(n, p.vx, p.vy, p.vz, p.st); this.col.setXYZW(n, p.r, p.g, p.b, k > 0.7 ? (1 - k) / 0.3 : 1); n++;
    }
    this.geo.instanceCount = n;
    for (const a of [this.pos, this.vel, this.col]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true; }
  }
}

/** Depth-test a ground decal as if it were `m` metres nearer: enough to clear the turf, too little to cover whoever stands on it. */
const lifted = (view: string, m: number) => `vec4 mv = ${view}; gl_Position = projectionMatrix * mv; vec4 nz = projectionMatrix * vec4(mv.xyz * (1.0 - ${m.toFixed(2)} / max(${(m * 2).toFixed(2)}, length(mv.xyz))), 1.0); gl_Position.z = nz.z / nz.w * gl_Position.w;`;

/** Expanding ground rings for slams and impacts. */
class Rings {
  private readonly list: { mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; t: number; life: number; r: number }[] = [];
  constructor(scene: THREE.Scene) {
    const g = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    for (let i = 0; i < 12; i++) {
      const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide, uniforms: { uC: { value: new THREE.Color() }, uK: { value: 0 }, uSize: { value: 1 } },
        vertexShader: `varying vec2 vU; void main(){ vU = position.xz; ${lifted('modelViewMatrix * vec4(position, 1.0)', 0.45)} }`,
        fragmentShader: 'varying vec2 vU; uniform vec3 uC; uniform float uK, uSize; void main(){ float r = length(vU), w = min(0.34, 0.8 / uSize) * (1.0 - uK); float a = smoothstep(1.0 - w, 1.0 - w * 0.5, r) * step(r, 1.0); gl_FragColor = vec4(uC, a * (1.0 - uK * uK)); }' });
      const mesh = new THREE.Mesh(g, m); mesh.visible = false; mesh.renderOrder = 4; scene.add(mesh); this.list.push({ mesh, t: 1, life: 1, r: 1 });
    }
  }
  add(x: number, y: number, z: number, r: number, life: number, color: number, glow = 1) {
    const q = this.list.reduce((a, b) => (b.t / b.life > a.t / a.life ? b : a));
    q.t = 0; q.life = life; q.r = r; q.mesh.material.uniforms.uSize!.value = r; q.mesh.position.set(x, y + 0.15, z); q.mesh.visible = true; q.mesh.material.uniforms.uC!.value.set(color).multiplyScalar(glow);
  }
  update(dt: number) {
    for (const q of this.list) {
      if (!q.mesh.visible) continue;
      q.t += dt; const k = q.t / q.life; if (k >= 1) { q.mesh.visible = false; continue; }
      const e = 1 - (1 - k) ** 3; q.mesh.scale.setScalar(q.r * (0.25 + 0.75 * e)); q.mesh.material.uniforms.uK!.value = k;
    }
  }
}

/** Blade ribbon built from the sword's recent positions. */
export class Trail {
  private readonly N = 18; private readonly hist: { t: THREE.Vector3; b: THREE.Vector3; age: number }[] = [];
  private readonly pos = new THREE.BufferAttribute(new Float32Array(18 * 6), 3); private readonly al = new THREE.BufferAttribute(new Float32Array(18 * 4), 2);
  private readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; private last = new THREE.Vector3(); private lastB = new THREE.Vector3(); private on = false;
  constructor(scene: THREE.Scene) {
    const g = new THREE.BufferGeometry(), idx: number[] = [];
    for (let i = 0; i < this.N - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
    g.setAttribute('position', this.pos); g.setAttribute('aK', this.al); g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uC: { value: new THREE.Color() } },
      vertexShader: 'attribute vec2 aK; varying vec2 vK; void main(){ vK = aK; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec2 vK; uniform vec3 uC; void main(){ float a = vK.x * smoothstep(0.0, 0.75, vK.y); a = smoothstep(0.12, 0.42, a) * 0.72; gl_FragColor = vec4(mix(uC, uC * 1.7, smoothstep(0.72, 1.0, vK.y) * vK.x), a); }' }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; scene.add(this.mesh);
  }
  update(dt: number, active: boolean, tip: THREE.Vector3, base: THREE.Vector3, color: number, glow: number) {
    for (const h of this.hist) h.age += dt;
    while (this.hist.length && this.hist[this.hist.length - 1]!.age > 0.13) this.hist.pop();
    if (active && dt > 0) {
      if (!this.on) this.hist.length = 0;
      // Subdivide fast frames about the blade's base so the arc stays round at low frame rates.
      const steps = this.on ? clamp(Math.ceil(this.last.distanceTo(tip) / 0.45), 1, 7) : 1;
      for (let i = 1; i <= steps; i++) {
        const k = i / steps, b = this.lastB.clone().lerp(base, this.on ? k : 1), a = this.last.clone().sub(this.lastB), z = tip.clone().sub(base), len = z.length();
        const t = b.clone().add(this.on ? a.normalize().lerp(z.normalize(), k).normalize().multiplyScalar(len) : z);
        this.hist.unshift({ t, b, age: dt * (1 - k) });
      }
      if (this.hist.length > this.N) this.hist.length = this.N;
      this.last.copy(tip); this.lastB.copy(base);
      this.mesh.material.uniforms.uC!.value.set(color).multiplyScalar(glow);
    }
    this.on = active && (this.on || dt > 0);
    const n = this.hist.length; this.mesh.visible = n > 1;
    for (let i = 0; i < this.N; i++) {
      const h = this.hist[Math.min(i, n - 1)]; if (!h) break;
      this.pos.setXYZ(i * 2, h.t.x, h.t.y, h.t.z); this.pos.setXYZ(i * 2 + 1, h.b.x, h.b.y, h.b.z);
      const k = i < n ? 1 - h.age / 0.13 : 0; this.al.setXY(i * 2, k, 1); this.al.setXY(i * 2 + 1, k, 0);
    }
    this.pos.needsUpdate = this.al.needsUpdate = true;
  }
}

/** Attack markers draped over the terrain. The fill value is the damage clock itself. */
class Markers {
  private readonly items: { mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; id: number; fade: number }[] = [];
  private readonly shots: THREE.Mesh[] = [];
  private readonly RES = 22;
  constructor(scene: THREE.Scene, private readonly terrain: Terrain, private readonly sim: Sim, private readonly parts: Particles) {
    const R = this.RES, idx: number[] = [];
    for (let z = 0; z < R; z++) for (let x = 0; x < R; x++) { const i = z * (R + 1) + x; idx.push(i, i + R + 1, i + 1, i + 1, i + R + 1, i + R + 2); }
    const shot = new THREE.IcosahedronGeometry(0.24, 2), sm = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.9, 0.75, 0.35) });
    for (let i = 0; i < sim.telegraphs.pool.length; i++) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((R + 1) ** 2 * 3), 3)); g.setAttribute('aL', new THREE.BufferAttribute(new Float32Array((R + 1) ** 2 * 2), 2)); g.setIndex(idx);
      const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false,
        uniforms: { uFill: { value: 0 }, uA: { value: 0 }, uKind: { value: 0 }, uR: { value: 1 }, uArc: { value: 6.3 }, uW: { value: 1 }, uIn: { value: 0 }, uSafe: { value: 0 }, uB: { value: new THREE.Color() }, uSoft: { value: 1 }, uAns: { value: 0 }, uTime: shared.uTime },
        vertexShader: `attribute vec2 aL; varying vec2 vL; void main(){ vL = aL; ${lifted('viewMatrix * vec4(position, 1.0)', 0.2)} }`,
        fragmentShader: `varying vec2 vL; uniform float uFill, uA, uKind, uR, uArc, uW, uIn, uSafe, uTime; uniform vec3 uB; uniform float uSoft, uAns;
          void main(){ float edge, k; // edge: metres inside the shape; k: 0-1 fill coordinate
            if (uKind > 1.5) { edge = min(min(vL.y, uR - vL.y), uW * 0.5 - abs(vL.x)); k = vL.y / uR; }
            else { float r = length(vL); edge = uR - r; k = r / uR; if (uSafe > 0.5 && r < uIn) { float lip = smoothstep(0.16, 0.08, uIn - r), beat = 0.5 + 0.5 * sin(uTime * 9.0); gl_FragColor = vec4(vec3(1.15, 0.98, 0.62), max(lip, 0.3 + 0.28 * beat) * uA); return; } if (uIn > 0.0) { edge = min(edge, r - uIn); k = (r - uIn) / (uR - uIn); } if (uKind > 0.5) { float a = abs(atan(vL.x, vL.y)); edge = min(edge, (uArc * 0.5 - a) * r); if (a > uArc * 0.5) discard; } }
            if (edge < 0.0) discard;
            float filled = step(k, uFill), line = 1.0 - smoothstep(0.06, 0.1, edge), front = smoothstep(0.07, 0.0, abs(k - uFill)) * step(0.02, uFill), timed = step(0.5, uAns); // A blow with an answer is timed by the ring round Wick. Two clocks would be one too many.
            front *= 1.0 - timed;
            float hot = smoothstep(0.84, 1.0, uFill);
            vec3 c = uB; c = mix(c, vec3(1.1, 0.95, 0.65), max(line * 0.55, front * 0.8)); c = mix(c, vec3(1.25, 1.05, 0.8), hot * filled * (uAns > 0.5 ? 0.22 : 0.6)); float weave = 1.0;
            // Each answer has its own weave as well as its own colour: plain to parry, rings or bars to jump, slanting stripes to dodge.
            if (uAns > 3.5) { vec2 g = abs(fract(vec2(vL.x + vL.y, vL.x - vL.y) * 1.4) - 0.5); float knit = smoothstep(0.1, 0.05, min(g.x, g.y)); weave = 0.25 + 2.2 * knit; c *= 0.6 + 0.6 * knit; }
            else if (uAns > 1.5) { float q = uAns < 2.5 ? fract((uKind > 1.5 ? vL.y : length(vL)) * 1.15) : fract((vL.x + vL.y) * 0.9), on = smoothstep(0.0, 0.06, q) - smoothstep(0.5, 0.56, q); c *= 0.45 + 0.7 * on; weave = 0.5 + 0.5 * on; }
            gl_FragColor = vec4(c, max(max(filled * mix(0.68, 0.42, timed), uAns > 0.5 ? 0.36 : 0.24) * uSoft * weave, max(line * 0.95, front * uSoft)) * uA); }` });
      const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 3; scene.add(mesh); this.items.push({ mesh, id: 0, fade: 0 });
      const s = new THREE.Mesh(shot, sm); s.visible = false; scene.add(s); this.shots.push(s);
    }
  }
  update(dt: number) {
    let slot = 0;
    this.sim.telegraphs.pool.forEach((t, i) => {
      const it = this.items[i]!, u = it.mesh.material.uniforms, s = this.shots[i]!;
      if (t.active) {
        if (it.id !== t.id) this.drape(it, i);
        it.fade = Math.min(1, it.fade + dt * 14); u.uFill!.value = t.tone === 'web' ? 0 : t.fill; it.mesh.visible = true;
        const v = shared.uPress.value[slot];
        if (v) { slot++; if (t.shape === 'line') v.set(t.pos.x + Math.sin(t.yaw) * t.length / 2, t.pos.z + Math.cos(t.yaw) * t.length / 2, t.length / 2, it.fade); else v.set(t.pos.x, t.pos.z, t.radius, it.fade); }
      } else { it.fade -= dt * 7; if (it.fade <= 0) it.mesh.visible = false; u.uFill!.value = 1; }
      u.uA!.value = clamp(it.fade, 0, 1);
      s.visible = t.active && (t.lob || t.bolt && t.left < 0.22 && t.prop !== 'lid');
      if (s.visible && t.bolt) { // It gets to him exactly when it counts.
        const sn = Math.sin(t.yaw), cs = Math.cos(t.yaw), h = this.sim.player.pos, far = clamp((h.x - t.pos.x) * sn + (h.z - t.pos.z) * cs, 1.5, t.length), k = clamp(1 - t.left / 0.22, 0, 1), x = t.pos.x + sn * far * k, z = t.pos.z + cs * far * k;
        s.position.set(x, lerp(t.from.y, h.y + (t.answer === 'jump' ? 0.2 : 0.7), k), z); s.scale.setScalar(0.95); if (dt > 0) this.parts.add({ x, y: s.position.y, z, life: 0.25, size: 0.13, color: 0x9ccbff, glow: 1.3 });
      } else      if (s.visible) {
        const k = t.fill; s.position.set(lerp(t.from.x, t.pos.x, k), lerp(t.from.y, t.pos.y + 0.2, k) + Math.sin(k * Math.PI) * 5, lerp(t.from.z, t.pos.z, k)); s.scale.setScalar(1 + Math.sin(shared.uTime.value * 30) * 0.1);
        if (dt > 0 && Math.random() < dt * 40) this.parts.add({ x: s.position.x, y: s.position.y, z: s.position.z, life: 0.35, size: 0.14, color: 0xffb060, glow: 1.3 });
      }
    });
    for (; slot < shared.uPress.value.length; slot++) { const v = shared.uPress.value[slot]!; v.w = Math.max(0, v.w - dt * 2.5); }
  }
  private drape(it: { mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; id: number; fade: number }, i: number) {
    const t = this.sim.telegraphs.pool[i]!, R = this.RES, p = it.mesh.geometry.getAttribute('position') as THREE.BufferAttribute, l = it.mesh.geometry.getAttribute('aL') as THREE.BufferAttribute, sn = Math.sin(t.yaw), cs = Math.cos(t.yaw), line = t.shape === 'line';
    for (let b = 0; b <= R; b++) for (let a = 0; a <= R; a++) {
      const u = a / R, v = b / R, x = line ? (u - 0.5) * t.width : (u - 0.5) * 2 * t.radius, z = line ? v * t.length : (v - 0.5) * 2 * t.radius;
      const wx = t.pos.x + x * cs + z * sn, wz = t.pos.z - x * sn + z * cs, j = b * (R + 1) + a;
      p.setXYZ(j, wx, this.terrain.heightAt(wx, wz) + 0.07, wz); l.setXY(j, x, z);
    }
    p.needsUpdate = l.needsUpdate = true; it.id = t.id; it.fade = 0;
    const u = it.mesh.material.uniforms; it.mesh.renderOrder = t.tone === 'danger' ? 3 : 2; u.uSoft!.value = t.tone === 'support' ? 0.4 : t.tone === 'web' ? 0.8 : 1;
    if (t.tone === 'support') u.uB!.value.setRGB(1.0, 0.8, 0.3); else if (t.tone === 'web') u.uB!.value.setRGB(0.86, 0.3, 0.42); else if (t.tone === 'hero') u.uB!.value.setRGB(0.95, 0.5, 0.95); else if (t.answer === 'parry') u.uB!.value.setRGB(0.1, 0.38, 1.05); else if (t.answer === 'jump') u.uB!.value.setRGB(0.3, 0.85, 0.06); else if (t.answer === 'dodge') u.uB!.value.setRGB(1.05, 0.1, 0.68); else u.uB!.value.setRGB(0.95, 0.06, 0.1); u.uAns!.value = t.tone === 'web' ? 4 : { parry: 1, jump: 2, dodge: 3 }[t.answer!] ?? 0; u.uKind!.value = line ? 2 : t.shape === 'cone' ? 1 : 0; u.uR!.value = line ? t.length : t.radius; u.uArc!.value = t.arc; u.uIn!.value = t.inner; u.uSafe!.value = t.inner && !t.prop ? 1 : 0; u.uW!.value = t.width;
  }
}

/** The same three colours the Snuffer's blows are. */
const ANSWER = { parry: 0x6fb2ff, jump: 0x9bf05a, dodge: 0xff5fc0 } as const;
const ELEMENT = { fire: [0xff8a3c, 0xffd04a, 0xffffff], ice: [0xd6f7ff, 0x8fe0ff, 0xffffff], bolt: [0xffd83a, 0xffee8a], wind: [0xc9f5e4, 0x9af0ff], star: [0xffc9f0, 0xfff3b0, 0xffffff] } as const;

/** Long-lived spell visuals: hero shots, Gale Tail's funnel and the falling star. */
class SpellFx {
  private readonly shots: THREE.InstancedMesh; private readonly funnel: THREE.Mesh<THREE.CylinderGeometry, THREE.ShaderMaterial>; private readonly star: THREE.Mesh;
  private grow = 0; private readonly m = new THREE.Matrix4(); private emit = 0;
  constructor(scene: THREE.Scene, private readonly sim: Sim, private readonly parts: Particles) {
    this.shots = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.7, 1.5, 1.75) }), sim.combat.shots.length);
    this.shots.frustumCulled = false; this.shots.count = 0;
    this.funnel = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 0.5, 4.6, 28, 8, true).translate(0, 2.3, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uC: { value: new THREE.Color() }, uA: { value: 0 }, uTime: shared.uTime },
      vertexShader: 'varying vec2 vU; uniform float uTime; void main(){ vU = uv; vec3 p = position; p.x += sin(uTime * 5.0 + p.y) * 0.16 * p.y * 0.5; p.z += cos(uTime * 4.0 + p.y * 1.2) * 0.16 * p.y * 0.5; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }',
      fragmentShader: 'varying vec2 vU; uniform vec3 uC; uniform float uA, uTime; void main(){ float s = sin((vU.x * 3.0 - vU.y * 2.2 - uTime * 2.4) * 6.2832); float a = smoothstep(0.1, 0.5, s) * smoothstep(0.0, 0.12, vU.y) * smoothstep(1.0, 0.7, vU.y); gl_FragColor = vec4(mix(uC, vec3(1.1), smoothstep(0.8, 1.0, s) * 0.6), a * uA); }' }));
    this.funnel.visible = false; this.funnel.renderOrder = 5;
    const g = new THREE.Shape(); for (let i = 0; i <= 10; i++) { const a = (i / 10) * TAU, r = i % 2 ? 0.55 : 1.25; if (i) g.lineTo(Math.sin(a) * r, Math.cos(a) * r); else g.moveTo(0, r); }
    this.star = new THREE.Mesh(new THREE.ExtrudeGeometry(g, { depth: 0.35, bevelEnabled: true, bevelSize: 0.12, bevelThickness: 0.12, bevelSegments: 2 }).center(), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.7, 1.25, 1.1) }));
    this.star.visible = false; scene.add(this.shots, this.funnel, this.star);
  }
  update(dt: number) {
    this.emit += dt; const puff = this.emit > 0.02; if (puff) this.emit = 0;
    let n = 0;
    for (const s of this.sim.combat.shots) {
      if (!s.active || s.def.blade) continue;
      const r = s.heavy ? 0.42 : s.def.splash ? 0.26 : 0.17; this.shots.setMatrixAt(n++, this.m.makeScale(r, r, r).setPosition(s.pos.x, s.pos.y, s.pos.z));
      if (puff) this.parts.add({ x: s.pos.x, y: s.pos.y, z: s.pos.z, life: 0.24, size: r * 0.75, color: 0x7fe0ff, glow: 1.3 });
    }
    this.shots.count = n; this.shots.instanceMatrix.needsUpdate = true;
    const v = this.sim.magic.vortex;
    this.grow = clamp(this.grow + (v.active ? dt * 6 : -dt * 5), 0, 1); this.funnel.visible = this.grow > 0.01;
    if (this.funnel.visible) {
      const u = this.funnel.material.uniforms, k = v.fire ? 1.45 : 1; u.uA!.value = this.grow * 0.72; u.uC!.value.set(v.fire ? 0xff7a2c : 0xb8f0dc);
      this.funnel.position.set(v.pos.x, v.pos.y, v.pos.z); this.funnel.scale.set(k * this.grow, k * (0.4 + 0.6 * this.grow), k * this.grow);
      if (puff && v.active) for (let i = 0; i < 2; i++) { const a = Math.random() * TAU, r = 2 + Math.random() * 4; this.parts.add({ x: v.pos.x + Math.sin(a) * r, y: v.pos.y + 0.2 + Math.random(), z: v.pos.z + Math.cos(a) * r, vx: -Math.sin(a) * 5 + Math.cos(a) * 7, vz: -Math.cos(a) * 5 - Math.sin(a) * 7, vy: 1.5, life: 0.45, size: v.fire ? 0.16 : 0.07, color: v.fire ? (i ? 0xff8a3c : 0xffd04a) : 0xe8fff6, glow: 1.3, drag: 0.5, stretch: v.fire ? 0 : 0.25 }); }
    }
    const s = this.sim.magic.star; this.star.visible = s.active;
    if (s.active) {
      const k = clamp(s.t / MAGIC.star.fall, 0, 1), up = 34 * (1 - k * k); this.star.position.set(s.pos.x + up * 0.35, s.pos.y + up + 0.6, s.pos.z + up * 0.2); this.star.rotation.set(0.4, shared.uTime.value * 5, shared.uTime.value * 3);
      if (puff) for (let i = 0; i < 3; i++) this.parts.add({ x: this.star.position.x + (Math.random() - 0.5), y: this.star.position.y + Math.random(), z: this.star.position.z + (Math.random() - 0.5), vy: 3, life: 0.6, size: 0.3, end: 0.03, color: ELEMENT.star[i % 3]!, glow: 1.4 });
    }
  }
}

const LINT = [0xbe80de, 0x9558c0, 0xe2b0f2];
const MEADOW_DUST = [0xf5e6c8, 0xe6d3ac, 0xfff6e0], ROOM_DUST = [0xd8b080, 0xc6935c, 0xe6c79c];

const MOTHDUST = [0xcfe4d4, 0xe9f3e6, 0xa9c9b4] as const;
export class Vfx {
  private readonly antics: Antics; private readonly timing: Timing; /** Where he is drawn, between one tick and the next. */ readonly feet = { x: 0, z: 0 };
  readonly parts: Particles; private readonly rings: Rings; private readonly trail: Trail; private readonly markers: Markers; private ambient = 0; private readonly spells: SpellFx; private emitT = 0;
  constructor(scene: THREE.Scene, private readonly sim: Sim) {
    this.parts = new Particles(scene); this.rings = new Rings(scene); this.trail = new Trail(scene); this.markers = new Markers(scene, sim.terrain, sim, this.parts); this.timing = new Timing(scene, sim, lifted); this.antics = new Antics(scene, sim, this.parts); this.spells = new SpellFx(scene, sim, this.parts);
  }

  private burst(n: number, x: number, y: number, z: number, o: { speed: number; up?: number; size: number; life: number; color: number | readonly number[]; stretch?: number; grav?: number; drag?: number; glow?: number; end?: number; dx?: number; dz?: number; spread?: number; ring?: boolean }) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, e = o.ring ? 0.15 : Math.random() * 2 - 1, c = Math.sqrt(1 - e * e), s = o.speed * (0.45 + Math.random() * 0.75), sp = o.spread ?? 1;
      this.parts.add({ x, y, z, vx: ((o.dx ?? 0) + Math.sin(a) * c * sp) * s, vy: e * s * sp + (o.up ?? 0) * Math.random(), vz: ((o.dz ?? 0) + Math.cos(a) * c * sp) * s,
        life: o.life * (0.6 + Math.random() * 0.6), size: o.size * (0.6 + Math.random() * 0.7), end: o.end, color: typeof o.color === 'number' ? o.color : o.color[i % o.color.length]!, stretch: o.stretch, grav: o.grav, drag: o.drag, glow: o.glow });
    }
  }
  private dust(n: number, p: { x: number; y: number; z: number }, speed: number, size = 0.2) { this.burst(n, p.x, p.y + 0.1, p.z, roomAt(p.x, p.z) > 0.5 ? { speed: speed * 0.8, size: size * 1.1, end: size * 3, stretch: -1, life: 0.7, color: ROOM_DUST, drag: 5, grav: 2, up: 1.1, ring: true } : { speed, size, life: 0.45, color: MEADOW_DUST, drag: 5, up: 1.2, ring: true, end: 0.02 }); }

  handle(e: SimEvent) {
    switch (e.type) {
      case 'hit': {
        const { x, y, z } = e.pos, big = e.crit || e.heavy;
        if (!e.element && this.sim.enemies[e.enemy]?.def.id === 'fluffmite') {
          // Lint comes out of lint: a few tufts along the cut, more and slower when the blow was heavy.
          this.burst(big ? 11 : 5, x, y, z, { speed: big ? 5.5 : 4, size: 0.1, life: big ? 0.9 : 0.6, color: LINT, grav: 1.6, drag: 3.2, up: 1.6, dx: e.dx, dz: e.dz, spread: 0.5, end: 0.05 });
          this.burst(big ? 6 : 2, x, y, z, { speed: 6, size: 0.012, life: 0.7, color: LINT, grav: 3, drag: 2.4, up: 2.5, dx: e.dx, dz: e.dz, spread: 0.6, stretch: 1.2, end: 0.01 });
          break;
        }
        this.burst(big ? 26 : 13, x, y, z, { speed: big ? 13 : 9, size: 0.055, life: 0.28, color: e.element ? ELEMENT[e.element] : e.crit ? [0xffe14d, 0xffffff, 0xff9a3d] : [0xfff3b0, 0xffffff, 0xffc861], stretch: 0.45, drag: 4, glow: e.element ? 1.15 : 1.5, dx: e.dx * 1.1, dz: e.dz * 1.1, spread: 0.65, end: 0.01, up: 2 });
        this.parts.add({ x, y, z, life: 0.09, size: big ? 0.85 : 0.5, end: 0.1, color: e.element ? ELEMENT[e.element][1]! : e.crit ? 0xffe98a : 0xffffff, glow: e.element ? 1.05 : 1.6 });
        const k = this.sim.enemies[e.enemy]; if (k) this.burst(big ? 9 : 4, x, y, z, { speed: 4, size: 0.11, life: 0.5, color: k.def.color, grav: 9, drag: 1, up: 3, dx: e.dx * 0.6, dz: e.dz * 0.6 });
        break;
      }
      // Said at the creature, where the eyes already are.
      case 'tell': { const f = this.sim.enemies[e.enemy], c = ANSWER[e.answer], y = e.pos.y + (f ? f.def.height * 0.75 : 0.5); this.parts.add({ x: e.pos.x, y, z: e.pos.z, life: 0.2, size: 0.26, end: 0.05, color: c, glow: 1.9 }); this.burst(10, e.pos.x, y, e.pos.z, { speed: 6, size: 0.05, life: 0.26, color: [c, 0xffffff], stretch: 0.5, glow: 1.6, end: 0.01 }); break; }
      case 'parry': this.burst(e.sharp ? 26 : 12, e.pos.x, e.pos.y, e.pos.z, { speed: e.sharp ? 11 : 7, size: 0.05, life: 0.3, color: e.sharp ? [0xbfe0ff, 0xffffff, 0xffd27a] : [0xbfe0ff, 0xffffff], stretch: 0.5, glow: 1.7, dx: e.dx, dz: e.dz, end: 0.01 }); this.parts.add({ x: e.pos.x, y: e.pos.y, z: e.pos.z, life: 0.1, size: e.sharp ? 0.8 : 0.45, end: 0.1, color: 0xdcecff, glow: 1.6 }); if (e.sharp) this.rings.add(e.pos.x, e.pos.y - 0.6, e.pos.z, 2.4, 0.3, 0x9cc8ff, 1.05); break;
      // What each weapon does that the others do not.
      case 'riposte': this.rings.add(e.pos.x, e.pos.y + 0.5, e.pos.z, 3.7, 0.26, 0xbfe0ff, 1.05); this.burst(24, e.pos.x, e.pos.y + 0.7, e.pos.z, { speed: 12, size: 0.05, life: 0.25, color: [0xbfe0ff, 0xffffff], stretch: 0.5, glow: 1.6, ring: true }); break;
      case 'rake': this.dust(8, e.pos, 3.4); this.burst(10, e.pos.x, e.pos.y + 0.6, e.pos.z, { speed: 4, size: 0.05, life: 0.3, color: [0xff9ac0, 0xffffff], stretch: 0.5, glow: 1.5 }); break;
      case 'shrug': this.rings.add(e.pos.x, e.pos.y + 0.2, e.pos.z, 1.3 + 0.35 * e.held, 0.3, 0xffb347, 1.05); this.burst(8 + 6 * e.held, e.pos.x, e.pos.y + 0.9, e.pos.z, { speed: 5, size: 0.08, life: 0.35, color: [0xffb347, 0xffe98a], stretch: 0.3, glow: 1.5, up: 2 }); break;
      case 'fetch': this.burst(6 + e.n * 3, e.pos.x, e.pos.y + 1.1, e.pos.z, { speed: 5, size: 0.06, life: 0.35, color: 0x9af0ff, stretch: 0.4, glow: 1.6 }); break;
      case 'parked': this.burst(4, e.pos.x, e.pos.y, e.pos.z, { speed: 2, size: 0.05, life: 0.3, color: 0x9af0ff, glow: 1.5 }); break;
      case 'ground': if (e.what === 'cobbles') { this.dust(22, e.pos, 7); this.burst(18, e.pos.x, e.pos.y + 0.2, e.pos.z, { speed: 6, size: 0.16, life: 0.6, color: STONES, grav: 15, up: 5 }); } else this.rings.add(e.pos.x, e.pos.y + 0.1, e.pos.z, e.radius, 0.4, 0x9af0ff, 1.05); break;
      case 'lesson': this.burst(7, e.pos.x, e.pos.y + 1.2, e.pos.z, { speed: 2, size: 0.07, life: 0.6, color: 0xffd76a, up: 2.5, glow: 1.4 }); break;
      case 'charm': this.burst(9, e.pos.x, e.pos.y + 0.8, e.pos.z, { speed: 3, size: 0.07, life: 0.45, color: [0xd3a1f2, 0xfff3c8], up: 1.5, glow: 1.4, ring: true }); break;
      // And the old ones.
      case 'hooked': { const o = this.sim.enemies.find((q) => q.active && q.def.id === 'knitwitch') ?? this.sim.enemies.find((q) => q.active && Math.hypot(q.pos.x - e.pos.x, q.pos.z - e.pos.z) < 0.5); if (o) this.antics.tight(e.wick, o.index); this.burst(14, e.pos.x, e.pos.y + 0.7, e.pos.z, { speed: 4, size: 0.09, life: 0.5, color: [0xd94a68, 0xff9fb2], grav: 6, up: 3 }); break; }
      case 'trip': this.burst(9, e.pos.x, e.pos.y + 0.15, e.pos.z, { speed: 4, size: 0.1, life: 0.7, color: [0x4fc3f7, 0xff6f91, 0x9be564, 0xffe066], grav: 14, up: 4 }); break;
      case 'lidHome': this.burst(10, e.pos.x, e.pos.y + 1.2, e.pos.z, { speed: 5, size: 0.06, life: 0.25, color: [0xffd27a, 0xffffff], stretch: 0.4, glow: 1.5 }); break;
      case 'guard': this.burst(8, e.pos.x, e.pos.y + 0.7, e.pos.z, { speed: 5, size: 0.05, life: 0.25, color: [0xffd27a, 0xff9a7a], stretch: 0.4, glow: 1.3 }); break;
      case 'rage': this.burst(18, e.pos.x, e.pos.y + 1.4, e.pos.z, { speed: 3, size: 0.28, end: 0.6, life: 0.9, color: 0xf3ece2, up: 4, drag: 3 }); this.burst(10, e.pos.x, e.pos.y + 0.6, e.pos.z, { speed: 7, size: 0.14, life: 0.7, color: [0xe9a566, 0x9c5a33], grav: 16, up: 5 }); break;
      case 'panic': case 'call': case 'lost': { const f = this.sim.enemies[e.enemy], y = e.pos.y + (f?.def.height ?? 1) + 0.25; this.burst(e.type === 'call' ? 5 : 7, e.pos.x, y, e.pos.z, { speed: 2.2, size: 0.07, life: 0.4, color: 0xfff3c8, up: 2, glow: 1.1 }); break; }
      case 'blocked': this.burst(12, e.pos.x, e.pos.y, e.pos.z, { speed: 7, size: 0.045, life: 0.25, color: [0xffd27a, 0xffffff], stretch: 0.5, glow: 1.6, dx: -e.dx, dz: -e.dz, end: 0.01 }); break;
      case 'shieldBreak': this.burst(20, e.pos.x, e.pos.y, e.pos.z, { speed: 8, size: 0.15, life: 0.7, color: [0xe9a566, 0x9c5a33, 0xf0b84a], grav: 16, drag: 0.8, up: 5 }); this.rings.add(e.pos.x, e.pos.y - 0.6, e.pos.z, 2.8, 0.4, 0xffd27a, 1.05); break;
      case 'jump': this.dust(6, e.pos, 2.2, 0.15); break;
      case 'land': this.dust(Math.round(clamp(e.speed * 0.8, 6, 16)), e.pos, 3.4); break;
      case 'dodge': this.dust(9, e.pos, 2.8); break;
      case 'perfectDodge': this.rings.add(e.pos.x, e.pos.y + 0.1, e.pos.z, 5, 0.55, 0x7fe9ff, 1.05); this.burst(22, e.pos.x, e.pos.y + 0.6, e.pos.z, { speed: 6, size: 0.07, life: 0.6, color: [0x8ff0ff, 0xffffff], glow: 1.5, drag: 3, stretch: 0.3 }); break;
      case 'slamLand': this.rings.add(e.pos.x, e.pos.y, e.pos.z, e.radius + 0.35, 0.36, 0xffe3a0, 1.0); this.dust(24, e.pos, 7.5, 0.28); break;
      case 'chargeReady': { const p = this.sim.player.pos; this.burst(12, p.x, p.y + 1.1, p.z, { speed: 4, size: 0.06, life: 0.3, color: 0xffe98a, stretch: 0.4, glow: 1.6 }); break; }
      case 'hurt': this.burst(14, e.pos.x, e.pos.y + 0.7, e.pos.z, { speed: 7, size: 0.08, life: 0.3, color: [0xff6a5e, 0xffffff], stretch: 0.3, dx: e.dx, dz: e.dz, glow: 1.3 }); break;
      case 'impact': this.dust(e.lob ? 16 : 9, e.pos, 4.5, 0.24); if (e.lob) { this.rings.add(e.pos.x, e.pos.y, e.pos.z, e.radius, 0.3, 0xffa050, 1.05); this.burst(14, e.pos.x, e.pos.y + 0.2, e.pos.z, { speed: 6, size: 0.12, life: 0.45, color: [0xf0925a, 0xffc87a], grav: 12, up: 5 }); } break;
      case 'enemyDeath': { const d = ENEMIES[e.kind]; if (e.kind === 'fluffmite') { this.burst(16, e.pos.x, e.pos.y + 0.4, e.pos.z, { speed: 2.6, size: 0.16, life: 1.3, color: LINT, grav: 0.9, drag: 2.6, up: 1.4, end: 0.08 }); break; } this.burst(20, e.pos.x, e.pos.y + d.height * 0.5 + 0.6, e.pos.z, { speed: 4.6, size: 0.25, life: 0.6, color: [d.color, 0xffffff, d.color], drag: 4, up: 1.5, end: 0.02 }); this.burst(9, e.pos.x, e.pos.y + 1, e.pos.z, { speed: 6, size: 0.07, life: 0.7, color: 0xffe98a, glow: 1.6, up: 4 }); break; }
      case 'weapon': { const p = this.sim.player.pos; this.burst(10, p.x, p.y + 0.8, p.z, { speed: 3, size: 0.05, life: 0.3, color: 0xffe98a, glow: 1.5, stretch: 0.3 }); break; }
      case 'areaHit': this.rings.add(e.pos.x, e.pos.y, e.pos.z, e.radius + 0.25, 0.34, e.heavy ? 0xffb347 : 0xffe3a0); this.dust(e.heavy ? 28 : 16, e.pos, e.heavy ? 9 : 6.5, 0.28); this.burst(e.heavy ? 14 : 7, e.pos.x, e.pos.y + 0.2, e.pos.z, { speed: 5, size: 0.13, life: 0.6, color: [0x8a6244, 0xa87c58], grav: 14, up: 7 }); break;
      case 'shoot': this.burst(e.heavy ? 12 : 6, e.pos.x, e.pos.y, e.pos.z, { speed: 4, size: 0.05, life: 0.2, color: ELEMENT.wind, glow: 1.6, stretch: 0.3 }); break;
      case 'shotEnd': this.burst(8, e.pos.x, e.pos.y, e.pos.z, { speed: 4, size: 0.06, life: 0.25, color: 0x9af0ff, glow: 1.5, stretch: 0.3 }); if (e.splash) this.rings.add(e.pos.x, e.pos.y - 0.6, e.pos.z, e.splash, 0.28, 0x7fe9ff); break;
      case 'arc': this.bolt(e.from, e.to); break;
      case 'spell': this.cast(e); break;
      case 'freeze': this.burst(12, e.pos.x, e.pos.y + 0.6, e.pos.z, { speed: 3, size: 0.09, life: 0.5, color: ELEMENT.ice, glow: 1.3, drag: 3 }); break;
      case 'shatter': this.burst(34, e.pos.x, e.pos.y + 0.7, e.pos.z, { speed: 10, size: 0.13, life: 0.6, color: ELEMENT.ice, glow: 1.3, grav: 14, up: 6, stretch: 0.1 }); this.rings.add(e.pos.x, e.pos.y, e.pos.z, e.radius, 0.38, 0x8fe8ff, 1.05); break;
      case 'tornado': this.rings.add(e.pos.x, e.pos.y, e.pos.z, MAGIC.tornado.radius, 0.5, 0xff8a3c, 1.05); break;
      case 'starLand': for (let i = 0; i < 3; i++) this.rings.add(e.pos.x, e.pos.y, e.pos.z, e.radius * (0.6 + i * 0.35), 0.4 + i * 0.16, [0xffffff, 0xffc9f0, 0xffd66b][i]!, 1.05); this.burst(80, e.pos.x, e.pos.y + 0.4, e.pos.z, { speed: 15, size: 0.12, life: 0.9, color: ELEMENT.star, glow: 1.6, up: 8, drag: 2.5, stretch: 0.15 }); this.dust(30, e.pos, 11, 0.4); break;
      case 'enemyHeal': this.burst(12, e.pos.x, e.pos.y - 0.4, e.pos.z, { speed: 1.6, size: 0.08, life: 0.8, color: [0x9dffb0, 0xffffff], glow: 1.4, up: 2.5 }); break;
      case 'burrow': case 'emerge': this.burst(e.type === 'emerge' ? 24 : 12, e.pos.x, e.pos.y + 0.2, e.pos.z, { speed: e.type === 'emerge' ? 6 : 3, size: 0.18, life: 0.6, color: [0x8a6244, 0x6d4a32, 0x7fb04a], grav: 14, up: 7 }); break;
      case 'blast': this.rings.add(e.pos.x, e.pos.y, e.pos.z, e.radius, 0.35, 0xff8a3c, 1.1); this.burst(46, e.pos.x, e.pos.y + 0.5, e.pos.z, { speed: 10, size: 0.24, life: 0.5, color: [0xff6f52, 0xffc04a, 0x5a4a66], drag: 4, up: 3, end: 0.03, glow: 1.2 }); break;
      case 'evade': this.dust(7, e.pos, 2.6); break;
      // Flicker's dust is matt: it catches the light, it does not make any.
      case 'dazzle': this.rings.add(e.pos.x, e.pos.y, e.pos.z, e.radius, 0.45, 0xcfe8d4, 0.95); this.burst(44, e.pos.x, e.pos.y + 1.1, e.pos.z, { speed: 7, size: 0.1, life: 0.9, color: MOTHDUST, drag: 3.2, up: 1.5, end: 0.03 }); break;
      case 'veil': this.burst(20, e.pos.x, e.pos.y + 0.7, e.pos.z, { speed: 2.2, size: 0.09, life: 1.1, color: MOTHDUST, drag: 2.4, up: 1.2, end: 0.03 }); break;
      case 'decoy': this.burst(30, e.pos.x, e.pos.y + 0.6, e.pos.z, { speed: 3.6, size: 0.13, life: 0.9, color: MOTHDUST, drag: 3.5, up: 1, end: 0.03 }); break;
      case 'lift': this.rings.add(e.pos.x, e.pos.y, e.pos.z, e.radius, 0.4, 0xcfe8d4, 0.95); this.burst(34, e.pos.x, e.pos.y + 0.2, e.pos.z, { speed: 3, size: 0.12, life: 0.9, color: MOTHDUST, drag: 1.6, up: 9, end: 0.03 }); break;
      case 'swept': this.burst(40, e.pos.x, e.pos.y + 0.6, e.pos.z, { speed: 6, size: 0.14, life: 0.8, color: [0xf4f8f4, 0x9fd4cf, 0x5fb0ac], grav: 12, up: 7 }); break;
      case 'phase': this.rings.add(e.pos.x, e.pos.y, e.pos.z, 5, 0.5, 0xffe3a0, 1); this.dust(26, e.pos, 8, 0.3); break;
      case 'yield': this.burst(36, e.pos.x, e.pos.y + 1.2, e.pos.z, { speed: 2.4, size: 0.12, life: 1.6, color: MOTHDUST, drag: 2, grav: 1.2, end: 0.04 }); break;
      case 'petals': this.burst(Math.min(10, 2 + e.amount), e.pos.x, e.pos.y + 0.7, e.pos.z, { speed: 2.4, size: 0.085, life: 0.9, color: [0xf3ecff, 0xd9ccf2, 0xffffff], grav: 5, up: 5, drag: 1.5 }); break;
      case 'enemySpawn': this.burst(16, e.pos.x, e.pos.y + 0.4, e.pos.z, { speed: 3.4, size: 0.28, life: 0.7, color: [0x4b3a78, 0x7a5fc0], drag: 3, up: 2 }); break;
      case 'lanternLit': for (let i = 0; i < 4; i++) this.rings.add(e.pos.x, e.pos.y - 3.8, e.pos.z, 9 + i * 8, 1 + i * 0.35, 0xffc04a, 0.95); this.burst(90, e.pos.x, e.pos.y, e.pos.z, { speed: 9, size: 0.12, life: 1.7, color: [0xffd66b, 0xfff3b0, 0xff9a3d], glow: 1.6, drag: 1.5, up: 5 }); break;
    }
  }

  private cast(e: { spell: string; pos: V3; yaw: number }) {
    const { x, y, z } = e.pos;
    if (e.spell === 'flame') {
      this.rings.add(x, y, z, MAGIC.flame.radius * this.sim.perks.flame, 0.45, 0xff8a3c, 1.1);
      for (let i = 0; i < 56; i++) { const a = (i / 56) * TAU, s = 9 + Math.random() * 3; this.parts.add({ x, y: y + 0.3, z, vx: Math.sin(a) * s, vz: Math.cos(a) * s, vy: 1 + Math.random() * 2.5, life: 0.45 + Math.random() * 0.25, size: 0.3, end: 0.04, color: [0xff6a2c, 0xffb03c, 0xffe07a][i % 3]!, drag: 1.6, glow: 1.25 }); }
    } else if (e.spell === 'frost') {
      const half = (MAGIC.frost.arcDeg * Math.PI) / 360;
      for (let i = 0; i < 60; i++) { const a = e.yaw + (Math.random() * 2 - 1) * half, s = 8 + Math.random() * 13; this.parts.add({ x, y: y + 0.5, z, vx: Math.sin(a) * s, vz: Math.cos(a) * s, vy: Math.random() * 2, life: 0.4 + Math.random() * 0.25, size: i % 3 ? 0.08 : 0.24, end: 0.03, color: [0xd6f7ff, 0x8fe0ff, 0xffffff][i % 3]!, drag: 2.6, glow: 1.25, stretch: i % 3 ? 0.12 : 0 }); }
    } else if (e.spell === 'thunder') this.burst(18, x, y + 0.6, z, { speed: 5, size: 0.045, life: 0.25, color: ELEMENT.bolt, glow: 1.15, stretch: 0.25 });
    else if (e.spell === 'purr') { this.rings.add(x, y, z, 1.8, 0.6, 0x8ff0a0, 1); this.burst(16, x, y + 0.5, z, { speed: 1.6, size: 0.08, life: 0.9, color: [0x9dffb0, 0xffffff], glow: 1.4, up: 2.5 }); }
    else if (e.spell === 'star') this.burst(30, x, y + 1.6, z, { speed: 6, size: 0.08, life: 0.6, color: ELEMENT.star, glow: 1.6, up: 9 });
  }

  /** Lightning: a jagged chain of stretched sparks. */
  private bolt(a: V3, b: V3) {
    const n = Math.max(3, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) / 0.8));
    for (let pass = 0; pass < 2; pass++) {
      let x = a.x, y = a.y, z = a.z;
      for (let i = 1; i <= n; i++) {
        const k = i / n, j = i < n ? 0.55 : 0, X = lerp(a.x, b.x, k) + (Math.random() - 0.5) * j, Y = lerp(a.y, b.y, k) + (Math.random() - 0.5) * j, Z = lerp(a.z, b.z, k) + (Math.random() - 0.5) * j;
        const L = Math.hypot(X - x, Y - y, Z - z), size = pass ? 0.035 : 0.075, v = 0.1 / L;
        this.parts.add({ x: (x + X) / 2, y: (y + Y) / 2, z: (z + Z) / 2, vx: (X - x) * v, vy: (Y - y) * v, vz: (Z - z) * v, life: pass ? 0.24 : 0.15, size, end: size * 0.5, color: 0xffdf4a, glow: 1.15, drag: 0, stretch: Math.max(1, (L / 2 / size - 1) * 10) });
        x = X; y = Y; z = Z;
      }
    }
  }

  /** Flames, frost and dirt that follow their owners. */
  private statuses(dt: number) {
    this.emitT += dt;
    if (this.emitT < 0.045) return;
    this.emitT = 0;
    const p = this.sim.player;
    if (p.purrT > 0) this.parts.add({ x: p.pos.x + (Math.random() - 0.5), y: p.pos.y + 0.2 + Math.random() * 0.6, z: p.pos.z + (Math.random() - 0.5), vy: 1.4, life: 0.8, size: 0.07, color: 0x9dffb0, glow: 1.5, drag: 0.5 });
    if (p.state === 'cast' && !p.released) { const a = Math.random() * TAU, c = SPELLS[p.casting].color; this.parts.add({ x: p.pos.x + Math.sin(a) * 1.3, y: p.pos.y + 0.3 + Math.random(), z: p.pos.z + Math.cos(a) * 1.3, vx: -Math.sin(a) * 4, vz: -Math.cos(a) * 4, vy: 0.5, life: 0.3, size: 0.07, color: c, glow: 1.6, drag: 0, stretch: 0.3 }); }
    for (const e of this.sim.enemies) {
      if (!e.targetable) continue;
      const r = e.def.radius, x = e.pos.x + (Math.random() - 0.5) * r * 1.8, z = e.pos.z + (Math.random() - 0.5) * r * 1.8;
      if (e.buried) this.burst(2, x, e.pos.y + 0.1, z, { speed: 2.2, size: 0.13, life: 0.4, color: [0x8a6244, 0x6d4a32], grav: 9, up: 4 });
      else if (e.burning) this.parts.add({ x, y: e.pos.y + Math.random() * e.def.height, z, vy: 2.4, life: 0.45, size: 0.17, color: Math.random() < 0.5 ? 0xff8a3c : 0xffd04a, glow: 1.4, drag: 1 });
      else if (e.chilled && Math.random() < 0.4) this.parts.add({ x, y: e.pos.y + e.def.height * Math.random(), z, vy: -0.4, life: 0.6, size: 0.05, color: 0xd6f7ff, glow: 1.4, drag: 1 });
    }
  }

  footstep(gallop: boolean) { const p = this.sim.player.pos; this.dust(gallop ? 4 : 2, p, gallop ? 2.2 : 1.1, gallop ? 0.17 : 0.1); }

  update(dt: number, hero: { tip: THREE.Vector3; base: THREE.Vector3; trail: number; heavyTrail: boolean }, crit: boolean, lit: boolean) {
    // Drifting pollen, or lantern motes once it is lit.
    // Kettle Rise has none: its air is clear and damp.
    this.ambient += dt * 16 * (1 - roomAt(this.sim.player.pos.x, this.sim.player.pos.z));
    while (this.ambient > 1) {
      this.ambient--;
      const a = Math.random() * TAU, r = 3 + Math.random() * 17, p = this.sim.player.pos, x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r;
      this.parts.add({ x, y: this.sim.terrain.heightAt(x, z) + 0.3 + Math.random() * 3, z, vx: 0.5, vy: 0.15, vz: 0.2, life: 3.4, size: 0.028, end: 0.028, color: lit ? 0xffe9a0 : 0xe8d9ff, glow: 1.3, drag: 0 });
    }
    this.trail.update(dt, hero.trail > 0, hero.tip, hero.base, crit ? 0xd8dcd8 : hero.heavyTrail ? 0xc4bfb2 : 0xa8a69e, hero.heavyTrail || crit ? 0.5 : 0.3);
    this.statuses(dt); this.spells.update(dt); this.markers.update(dt); this.antics.update(dt, shared.uTime.value); this.timing.update(dt, this.feet.x, this.feet.z); this.parts.update(dt); this.rings.update(dt);
  }
}
