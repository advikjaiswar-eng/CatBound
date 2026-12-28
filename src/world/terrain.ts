import { CAMPS, LANTERN, PROPS, START, WORLD } from '../data/world';
import { PIECES, ROOM } from '../data/room';
import { clamp, lerp, Rng, smooth, TAU } from '../core/math';

export type PropKind = 'tree' | 'yarn' | 'post' | 'room';
export interface Prop { kind: PropKind; x: number; y: number; z: number; radius: number; height: number; scale: number; yaw: number; tint: number }

const hash = (x: number, z: number) => {
  let h = Math.imul(x, 374761393) + Math.imul(z, 668265263) + WORLD.seed;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

export function valueNoise(x: number, z: number): number {
  const xi = Math.floor(x), zi = Math.floor(z);
  const fx = x - xi, fz = z - zi;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  return lerp(lerp(hash(xi, zi), hash(xi + 1, zi), u), lerp(hash(xi, zi + 1), hash(xi + 1, zi + 1), u), v);
}

/** Wind strength, 0 to 1. Lulls and gusts of uneven length, shared by grass, cloth, fire and sound. */
export const gust = (t: number) => { const a = valueNoise(t * 0.31 + 200, 3) * 0.7 + valueNoise(t * 1.1 + 400, 5) * 0.3; return smooth(0.3, 0.8, a); };

const rolling = (x: number, z: number) =>
  ((valueNoise(x / 26, z / 26) - 0.5) * 2 + (valueNoise(x / 11 + 40, z / 11) - 0.5) * 0.5) * WORLD.hillHeight;

/** Heights on a grid, shared by rendering, physics and AI so they can never disagree. */
export class Terrain {
  readonly n = WORLD.cells + 1;
  readonly cell = WORLD.size / WORLD.cells;
  readonly half = WORLD.size / 2;
  readonly heights = new Float32Array(this.n * this.n);
  readonly props: Prop[] = [];

  constructor() {
    const flats = [
      { x: LANTERN.x, z: LANTERN.z, r: LANTERN.clearRadius * 1.25, h: rolling(LANTERN.x, LANTERN.z) + 0.5 },
      ...CAMPS.map((c) => ({ x: c.x, z: c.z, r: c.radius, h: rolling(c.x, c.z) })),
    ];
    for (let iz = 0; iz < this.n; iz++) {
      for (let ix = 0; ix < this.n; ix++) {
        const x = ix * this.cell - this.half, z = iz * this.cell - this.half;
        let h = rolling(x, z);
        for (const f of flats) h = lerp(f.h, h, smooth(f.r * 0.6, f.r * 1.7, Math.hypot(x - f.x, z - f.z)));
        const r = Math.hypot(x, z) + (valueNoise(x / 9, z / 9 + 70) - 0.5) * 5;
        h += smooth(WORLD.rimStart, WORLD.rimEnd, r) * WORLD.rimHeight;
        this.heights[iz * this.n + ix] = h;
      }
    }
    this.scatter();
  }

  /** Exact height of the rendered/collided triangle under (x, z). */
  heightAt(x: number, z: number): number {
    const gx = clamp((x + this.half) / this.cell, 0, this.n - 1.0001);
    const gz = clamp((z + this.half) / this.cell, 0, this.n - 1.0001);
    const ix = Math.floor(gx), iz = Math.floor(gz);
    const fx = gx - ix, fz = gz - iz;
    const i = iz * this.n + ix;
    const h00 = this.heights[i]!, h10 = this.heights[i + 1]!;
    const h01 = this.heights[i + this.n]!, h11 = this.heights[i + this.n + 1]!;
    return fx + fz <= 1
      ? h00 + (h10 - h00) * fx + (h01 - h00) * fz
      : h11 + (h01 - h11) * (1 - fx) + (h10 - h11) * (1 - fz);
  }

  slopeAt(x: number, z: number): number {
    const d = 0.6;
    return Math.hypot(
      this.heightAt(x + d, z) - this.heightAt(x - d, z),
      this.heightAt(x, z + d) - this.heightAt(x, z - d),
    ) / (2 * d);
  }

  /** 0 = open meadow, 1 = trodden ground. Drives colour and grass density. */
  pathAt(x: number, z: number): number {
    let p = 1 - smooth(4.5, 7.5, Math.hypot(x - LANTERN.x, z - LANTERN.z) + valueNoise(x, z) * 1.5);
    const lines = [...CAMPS, START];
    for (const c of lines) {
      const len2 = c.x * c.x + c.z * c.z;
      const t = clamp((x * c.x + z * c.z) / len2, 0, 1);
      const wob = Math.sin(t * 9 + c.x) * 2.2 * Math.sin(t * Math.PI);
      const len = Math.sqrt(len2);
      const px = c.x * t + (c.z / len) * wob, pz = c.z * t - (c.x / len) * wob;
      p = Math.max(p, 1 - smooth(0.9, 2.1, Math.hypot(x - px, z - pz) + (valueNoise(x * 0.8, z * 0.8) - 0.5)));
    }
    for (const c of CAMPS) p = Math.max(p, 0.75 * (1 - smooth(c.radius * 0.35, c.radius * 0.7, Math.hypot(x - c.x, z - c.z))));
    return p;
  }

  /** Push a circle out of solid props and back inside the play area. */
  resolveCircle(p: { x: number; z: number }, radius: number) {
    for (const o of this.props) {
      const dx = p.x - o.x, dz = p.z - o.z, min = o.radius + radius;
      const d2 = dx * dx + dz * dz;
      if (d2 >= min * min) continue;
      const d = Math.sqrt(d2);
      if (d < 1e-4) { p.x += min; continue; }
      p.x = o.x + (dx / d) * min;
      p.z = o.z + (dz / d) * min;
    }
    const r = Math.hypot(p.x, p.z), max = WORLD.rimStart - 1;
    if (r > max) { p.x *= max / r; p.z *= max / r; }
  }

  private scatter() {
    const rng = new Rng(WORLD.seed);
    const place = (kind: PropKind, count: number, make: (x: number, z: number) => Pick<Prop, 'radius' | 'height' | 'scale'>, gap: number, campsOnly = false) => {
      let made = 0;
      for (let tries = 0; made < count && tries < count * 60; tries++) {
        let x: number, z: number;
        if (campsOnly) {
          const c = rng.pick(CAMPS), a = rng.next() * TAU, r = c.radius * rng.range(0.85, 1.15);
          x = c.x + Math.sin(a) * r; z = c.z + Math.cos(a) * r;
        } else {
          const a = rng.next() * TAU, r = Math.sqrt(rng.next()) * (WORLD.rimStart - 2);
          x = Math.sin(a) * r; z = Math.cos(a) * r;
        }
        if (Math.hypot(x - LANTERN.x, z - LANTERN.z) < LANTERN.clearRadius + 1) continue;
        if (Math.hypot(x - START.x, z - START.z) < 7 || this.pathAt(x, z) > 0.05 && !campsOnly) continue;
        if (this.pathAt(x, z) > 0.5) continue;
        if (!campsOnly && CAMPS.some((c) => Math.hypot(x - c.x, z - c.z) < c.radius + 2)) continue;
        if (this.props.some((p) => Math.hypot(p.x - x, p.z - z) < gap + p.radius)) continue;
        this.props.push({ kind, x, y: this.heightAt(x, z), z, yaw: rng.next() * TAU, tint: rng.next(), ...make(x, z) });
        made++;
      }
    };
    place('post', PROPS.posts, () => { const s = rng.range(0.85, 1.25); return { radius: 0.5 * s, height: 3.2 * s, scale: s }; }, 2.6, true);
    place('yarn', PROPS.yarnBoulders, () => { const s = rng.range(0.9, 2.1); return { radius: s, height: s * 1.7, scale: s }; }, 6);
    place('tree', PROPS.trees, () => { const s = rng.range(0.85, 1.4); return { radius: 0.38 * s, height: 4.6 * s, scale: s }; }, PROPS.treeMinSpacing);
    this.furnish();
  }

  /** Kettle Rise is arranged by hand: clear what was scattered there, then set its own pieces. */
  private furnish() {
    const keep = this.props.filter((p) => Math.hypot(p.x - ROOM.x, p.z - ROOM.z) > ROOM.full + 3);
    this.props.length = 0; this.props.push(...keep);
    for (const p of PIECES) {
      const s = p.scale ?? 1, c = Math.cos(p.yaw), n = Math.sin(p.yaw);
      for (const [dx, dz, r, h] of p.solids ?? []) {
        const x = p.x + (dx * c + dz * n) * s, z = p.z + (dz * c - dx * n) * s;
        this.props.push({ kind: 'room', x, y: this.heightAt(x, z), z, radius: r * s, height: h * s, scale: s, yaw: p.yaw, tint: 0 });
      }
    }
  }
}
