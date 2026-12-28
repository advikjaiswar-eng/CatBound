import * as THREE from 'three';
import { shared } from '../assets/materials';
import { ENEMIES } from '../data/enemies';
import { clamp, lerp, TAU } from '../core/math';
import type { Sim } from '../core/sim';
import type { SimEvent } from '../core/events';
import type { Terrain } from '../world/terrain';

const MAX = 900;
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
          mv.xy += (ax * position.x * (1.0 + iVel.w * l) + ay * position.y) * iPos.w; mv.z += 0.12; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying vec2 vU; varying vec4 vC; varying float vS;
        void main(){ float r = length(vU); if (r > 1.0) discard;
          vec3 c = vC.rgb; if (vS <= 0.0) c *= 0.86 + 0.2 * smoothstep(-0.5, 0.6, vU.y - vU.x * 0.3); else c = mix(c, vec3(1.0) * max(1.0, max(c.r, c.g)), 1.0 - smoothstep(0.0, 0.5, r));
          gl_FragColor = vec4(c, vC.a);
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

/** Expanding ground rings for slams and impacts. */
class Rings {
  private readonly list: { mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; t: number; life: number; r: number }[] = [];
  constructor(scene: THREE.Scene) {
    const g = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    for (let i = 0; i < 12; i++) {
      const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide, uniforms: { uC: { value: new THREE.Color() }, uK: { value: 0 }, uSize: { value: 1 } },
        vertexShader: 'varying vec2 vU; void main(){ vU = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position.z -= 0.004 * gl_Position.w; }',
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
class Trail {
  private readonly N = 18; private readonly hist: { t: THREE.Vector3; b: THREE.Vector3; age: number }[] = [];
  private readonly pos = new THREE.BufferAttribute(new Float32Array(18 * 6), 3); private readonly al = new THREE.BufferAttribute(new Float32Array(18 * 4), 2);
  private readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; private last = new THREE.Vector3(); private lastB = new THREE.Vector3(); private on = false;
  constructor(scene: THREE.Scene) {
    const g = new THREE.BufferGeometry(), idx: number[] = [];
    for (let i = 0; i < this.N - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
    g.setAttribute('position', this.pos); g.setAttribute('aK', this.al); g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uC: { value: new THREE.Color() } },
      vertexShader: 'attribute vec2 aK; varying vec2 vK; void main(){ vK = aK; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec2 vK; uniform vec3 uC; void main(){ float a = vK.x * smoothstep(0.0, 0.75, vK.y); a = smoothstep(0.12, 0.42, a) * 0.72; gl_FragColor = vec4(mix(uC, vec3(1.08), smoothstep(0.72, 1.0, vK.y) * vK.x), a); }' }));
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
        uniforms: { uFill: { value: 0 }, uA: { value: 0 }, uKind: { value: 0 }, uR: { value: 1 }, uArc: { value: 6.3 }, uW: { value: 1 }, uTime: shared.uTime },
        vertexShader: 'attribute vec2 aL; varying vec2 vL; void main(){ vL = aL; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); gl_Position.z -= 0.0025 * gl_Position.w; }',
        fragmentShader: `varying vec2 vL; uniform float uFill, uA, uKind, uR, uArc, uW, uTime;
          void main(){ float edge, k; // edge: metres inside the shape; k: 0-1 fill coordinate
            if (uKind > 1.5) { edge = min(min(vL.y, uR - vL.y), uW * 0.5 - abs(vL.x)); k = vL.y / uR; }
            else { float r = length(vL); edge = uR - r; k = r / uR; if (uKind > 0.5) { float a = abs(atan(vL.x, vL.y)); edge = min(edge, (uArc * 0.5 - a) * r); if (a > uArc * 0.5) discard; } }
            if (edge < 0.0) discard;
            float filled = step(k, uFill), line = 1.0 - smoothstep(0.06, 0.1, edge), front = smoothstep(0.07, 0.0, abs(k - uFill)) * step(0.02, uFill);
            float hot = smoothstep(0.84, 1.0, uFill);
            vec3 c = mix(vec3(0.92, 0.03, 0.12), vec3(0.98, 0.1, 0.08), k); c = mix(c, vec3(1.1, 0.95, 0.65), max(line * 0.55, front * 0.8)); c = mix(c, vec3(1.25, 1.05, 0.8), hot * filled * 0.6);
            gl_FragColor = vec4(c, max(max(filled * 0.68, 0.24), max(line * 0.95, front)) * uA); }` });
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
        it.fade = Math.min(1, it.fade + dt * 14); u.uFill!.value = t.fill; it.mesh.visible = true;
        const v = shared.uPress.value[slot];
        if (v) { slot++; if (t.shape === 'line') v.set(t.pos.x + Math.sin(t.yaw) * t.length / 2, t.pos.z + Math.cos(t.yaw) * t.length / 2, t.length / 2, it.fade); else v.set(t.pos.x, t.pos.z, t.radius, it.fade); }
      } else { it.fade -= dt * 7; if (it.fade <= 0) it.mesh.visible = false; u.uFill!.value = 1; }
      u.uA!.value = clamp(it.fade, 0, 1);
      s.visible = t.active && t.lob;
      if (s.visible) {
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
    const u = it.mesh.material.uniforms; u.uKind!.value = line ? 2 : t.shape === 'cone' ? 1 : 0; u.uR!.value = line ? t.length : t.radius; u.uArc!.value = t.arc; u.uW!.value = t.width;
  }
}

export class Vfx {
  readonly parts: Particles; private readonly rings: Rings; private readonly trail: Trail; private readonly markers: Markers; private ambient = 0;
  constructor(scene: THREE.Scene, private readonly sim: Sim) {
    this.parts = new Particles(scene); this.rings = new Rings(scene); this.trail = new Trail(scene); this.markers = new Markers(scene, sim.terrain, sim, this.parts);
  }

  private burst(n: number, x: number, y: number, z: number, o: { speed: number; up?: number; size: number; life: number; color: number | readonly number[]; stretch?: number; grav?: number; drag?: number; glow?: number; end?: number; dx?: number; dz?: number; spread?: number; ring?: boolean }) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, e = o.ring ? 0.15 : Math.random() * 2 - 1, c = Math.sqrt(1 - e * e), s = o.speed * (0.45 + Math.random() * 0.75), sp = o.spread ?? 1;
      this.parts.add({ x, y, z, vx: ((o.dx ?? 0) + Math.sin(a) * c * sp) * s, vy: e * s * sp + (o.up ?? 0) * Math.random(), vz: ((o.dz ?? 0) + Math.cos(a) * c * sp) * s,
        life: o.life * (0.6 + Math.random() * 0.6), size: o.size * (0.6 + Math.random() * 0.7), end: o.end, color: typeof o.color === 'number' ? o.color : o.color[i % o.color.length]!, stretch: o.stretch, grav: o.grav, drag: o.drag, glow: o.glow });
    }
  }
  private dust(n: number, p: { x: number; y: number; z: number }, speed: number, size = 0.2) { this.burst(n, p.x, p.y + 0.1, p.z, { speed, size, life: 0.45, color: [0xf5e6c8, 0xe6d3ac, 0xfff6e0], drag: 5, up: 1.2, ring: true, end: 0.02 }); }

  handle(e: SimEvent) {
    switch (e.type) {
      case 'hit': {
        const { x, y, z } = e.pos, big = e.crit || e.heavy;
        this.burst(big ? 26 : 13, x, y, z, { speed: big ? 13 : 9, size: 0.055, life: 0.28, color: e.crit ? [0xffe14d, 0xffffff, 0xff9a3d] : [0xfff3b0, 0xffffff, 0xffc861], stretch: 0.45, drag: 4, glow: 1.5, dx: e.dx * 1.1, dz: e.dz * 1.1, spread: 0.65, end: 0.01, up: 2 });
        this.parts.add({ x, y, z, life: 0.09, size: big ? 0.85 : 0.5, end: 0.1, color: e.crit ? 0xffe98a : 0xffffff, glow: 1.6 });
        const k = this.sim.enemies[e.enemy]; if (k) this.burst(big ? 9 : 4, x, y, z, { speed: 4, size: 0.11, life: 0.5, color: k.def.color, grav: 9, drag: 1, up: 3, dx: e.dx * 0.6, dz: e.dz * 0.6 });
        break;
      }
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
      case 'enemyDeath': { const d = ENEMIES[e.kind]; this.burst(20, e.pos.x, e.pos.y + d.height * 0.5 + 0.6, e.pos.z, { speed: 4.6, size: 0.25, life: 0.6, color: [d.color, 0xffffff, d.color], drag: 4, up: 1.5, end: 0.02 }); this.burst(9, e.pos.x, e.pos.y + 1, e.pos.z, { speed: 6, size: 0.07, life: 0.7, color: 0xffe98a, glow: 1.6, up: 4 }); break; }
      case 'enemySpawn': this.burst(16, e.pos.x, e.pos.y + 0.4, e.pos.z, { speed: 3.4, size: 0.28, life: 0.7, color: [0x4b3a78, 0x7a5fc0], drag: 3, up: 2 }); break;
      case 'lanternLit': for (let i = 0; i < 4; i++) this.rings.add(e.pos.x, e.pos.y - 3.8, e.pos.z, 9 + i * 8, 1 + i * 0.35, 0xffc04a, 0.95); this.burst(90, e.pos.x, e.pos.y, e.pos.z, { speed: 9, size: 0.12, life: 1.7, color: [0xffd66b, 0xfff3b0, 0xff9a3d], glow: 1.6, drag: 1.5, up: 5 }); break;
    }
  }

  footstep(gallop: boolean) { const p = this.sim.player.pos; this.dust(gallop ? 4 : 2, p, gallop ? 2.2 : 1.1, gallop ? 0.17 : 0.1); }

  update(dt: number, hero: { tip: THREE.Vector3; base: THREE.Vector3; trail: number; heavyTrail: boolean }, crit: boolean, lit: boolean) {
    // Drifting pollen, or lantern motes once it is lit.
    this.ambient += dt * 16;
    while (this.ambient > 1) {
      this.ambient--;
      const a = Math.random() * TAU, r = 3 + Math.random() * 17, p = this.sim.player.pos, x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r;
      this.parts.add({ x, y: this.sim.terrain.heightAt(x, z) + 0.3 + Math.random() * 3, z, vx: 0.5, vy: 0.15, vz: 0.2, life: 3.4, size: 0.028, end: 0.028, color: lit ? 0xffe9a0 : 0xe8d9ff, glow: 1.3, drag: 0 });
    }
    this.trail.update(dt, hero.trail > 0, hero.tip, hero.base, crit ? 0x7fe9ff : hero.heavyTrail ? 0xffb347 : 0xa9deff, 0.95);
    this.markers.update(dt); this.parts.update(dt); this.rings.update(dt);
  }
}
