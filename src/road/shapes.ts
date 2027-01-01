import * as THREE from 'three';
import { LAYER } from '../assets/craft';
import { Rng, smooth } from '../core/math';
import { Kit, type Model } from '../world/kit';
import { valueNoise as vn } from '../world/terrain';
import { cut, egg, join, limb, sculpt } from '../world/sculpt';

const m2 = (x: number, y: number, a: number): [number, number] => [x * Math.cos(a) + y * Math.sin(a), y * Math.cos(a) - x * Math.sin(a)];
/** A queen, from the chest up. One unit is the width of her face. She is looking down, her eyes are closed, and she is holding up a lantern with nothing in it. */
export function queen(cell: number) {
  return sculpt((x0, y0, z0) => {
    const ax = Math.abs(x0);
    // Shoulders and a robe in heavy folds.
    const r = Math.hypot(x0, z0 * 1.35), th = Math.atan2(x0, z0), fold = 0.07 * Math.sin(th * 13 + Math.sin(y0 * 1.7) * 0.5) * smooth(0.4, -1.1, y0) + 0.03 * Math.sin(th * 29 + y0), wide = 1.55 + 0.5 * smooth(0, -2.6, y0);
    let d = Math.max((r - wide * (1 - 0.72 * smooth(-0.95, 0.35, y0)) + fold) * 0.72, y0 - 0.5);
    d = join(d, limb(x0, y0, z0, [0, -0.6, 0], [0, 0.75, 0.05], 0.62, 0.5), 0.35);
    d = join(d, Math.hypot(Math.hypot(x0, (z0 - 0.06) * 1.05) - 0.72, (y0 - 0.1) * 0.8) - 0.17 + 0.025 * Math.sin(th * 19), 0.12);
    // Head: bowed, and a little to one side.
    const [hz, hy1] = m2(z0 - 0.14, y0 - 1.5, -0.24), [hx, hy] = m2(x0, hy1, 0.09), hh = Math.abs(hx);
    let h = egg(hx, hy, hz, 1.06, 0.86, 0.86); h = join(h, egg(hh - 0.52, hy + 0.3, hz - 0.32, 0.5, 0.38, 0.46), 0.3); h = join(h, egg(hh - 0.17, hy + 0.34, hz - 0.84, 0.25, 0.18, 0.22), 0.1); h = join(h, limb(hx, hy, hz, [0, 0.34, 0.72], [0, -0.1, 0.96], 0.1, 0.1), 0.16); h = join(h, egg(hx, hy + 0.16, hz - 1.03, 0.13, 0.08, 0.1), 0.04); h = join(h, egg(hx, hy + 0.58, hz - 0.72, 0.22, 0.14, 0.2), 0.1);
    // Ears, with a hollow in them.
    { const [u, v] = m2(hh - 0.72, hy - 0.86, -0.3), ez = hz + 0.02, w = 0.46 * Math.max(0, 1 - smooth(-0.4, 0.95, v)); let e = Math.max((Math.hypot(u, ez * 1.9) - w) * 0.7, -v - 0.5); e = cut(e, egg(u, v - 0.02, ez - 0.22, 0.25, 0.5, 0.17), 0.05); h = join(h, e, 0.14); }
    // Lids, and the line where each one is closed.
    { h = cut(h, egg(hh - 0.44, hy - 0.04, hz - 0.9, 0.34, 0.26, 0.24), 0.12); h = join(h, egg(hh - 0.43, hy - 0.02, hz - 0.62, 0.29, 0.22, 0.2), 0.03); const px = hh - 0.43, line = Math.abs(hy + 0.06 - 0.55 * px * px * 2) - 0.022; h = cut(h, Math.max(line, Math.abs(px) - 0.3, 0.55 - hz), 0.02); h = cut(h, Math.max(Math.abs(Math.hypot(hh - 0.14, hy + 0.42) - 0.13) - 0.022, hy + 0.45, 0.6 - hz), 0.02); h = cut(h, Math.max(Math.abs(hx) - 0.02, Math.abs(hy + 0.3) - 0.09, 0.7 - hz), 0.02); }
    d = join(d, h, 0.18);
    // A crown that has lost some of its points.
    { const q = Math.hypot(hx, hz), a = Math.atan2(hx, hz), band = Math.max(Math.abs(q - 0.62) - 0.07, Math.abs(hy - 0.8) - 0.12); let c = band; for (let i = 0; i < 7; i++) { if (i === 2 || i === 5) continue; const b = (i / 7) * Math.PI * 2, da = Math.atan2(Math.sin(a - b), Math.cos(a - b)) * 0.66, tip = hy - 0.92; c = join(c, Math.max((Math.hypot(da, (q - 0.64) * 1.3) - 0.15 * (1 - smooth(-0.1, 0.55, tip))) * 0.8, tip - 0.5, -tip - 0.1), 0.05); } d = Math.min(d, c); }
    // The arm she is holding up, and the lantern.
    const X = x0 - 1.85, Y = y0 - 1.9, Z = z0 - 0.55; d = join(d, limb(x0, y0, z0, [1.05, -0.55, 0.1], [1.75, 0.35, 0.3], 0.42, 0.33), 0.3); d = join(d, limb(x0, y0, z0, [1.75, 0.35, 0.3], [1.85, 1.5, 0.52], 0.36, 0.25) + 0.012 * Math.sin(y0 * 16), 0.16); d = join(d, egg(X, Y + 0.22, Z, 0.32, 0.24, 0.3), 0.1); for (let i = 0; i < 3; i++) d = join(d, egg(X + 0.2 - i * 0.2, Y + 0.02, Z + 0.17, 0.11, 0.19, 0.1), 0.06);
    { const q = Math.hypot(X, Z), a = Math.atan2(X, Z); let l = Math.max(q - 0.42, Math.abs(Y - 0.12) - 0.06); l = Math.min(l, Math.max(q - 0.4 + 0.5 * Math.max(0, Y - 1), Math.abs(Y - 1.13) - 0.14)); for (let i = 0; i < 5; i++) if (i !== 1) { const b = (i / 5) * 6.283; l = Math.min(l, Math.max(Math.hypot(X - Math.sin(b) * 0.33, Z - Math.cos(b) * 0.33) - 0.055, Math.abs(Y - 0.6) - 0.5)); } void a; d = Math.min(d, l); }
    // Three hundred years of wind, and the piece of her shoulder that came off in it.
    d = cut(d, egg(x0 + 1.35, y0 + 0.1, z0 + 0.35, 0.62, 0.4, 0.7), 0.05); d += 0.006 * Math.sin(y0 * 21 + x0 * 2); void ax; return d;
  }, [-2.5, -2.3, -1.9], [2.7, 3.2, 2.1], cell);
}

/** A very small paw, held out towards +x, and as much of the arm as can be seen. */
export const tinyPaw = (side: 1 | -1) => {
  const g = sculpt((x, y, z) => {
    x *= side; let d = limb(x, y, z, [-1.1, -0.62, 0], [-0.2, -0.085, 0], 0.15, 0.085); d = join(d, egg(x + 0.045, y, z, 0.135, 0.115, 0.1), 0.05);
    for (let i = 0; i < 3; i++) d = join(d, egg(x - [0.052, 0.072, 0.056][i]!, y - (i - 1) * 0.063, z - 0.03, 0.046, 0.04, 0.058), 0.02); return d;
  }, [side > 0 ? -1.25 : -0.18, -0.8, -0.15], [side > 0 ? 0.18 : 1.25, 0.16, 0.15], 0.0125);
  // Two socks. The fur is paler at the toes, and they are not quite the same colour.
  const p = g.getAttribute('position'), c: number[] = []; for (let i = 0; i < p.count; i++) { const x = p.getX(i) * side, k = smooth(-0.2, -0.1, x + 0.03 * (vn(p.getY(i) * 40, p.getZ(i) * 40) - 0.5)), b = 0.9 + 0.16 * Math.sin(x * 46) * (1 - k); c.push((0.30 + 0.42 * k) * b, (0.33 + 0.38 * k) * b, (0.40 + 0.3 * k) * b); } g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return g;
};

/** Him, without the coat and the hat: a shirt, a wrapped head, and not much else. Faces +z. */
export function thin(): { body: Model; head: Model; arm: Model } {
  const B = new Kit(new Rng(11)), H = new Kit(new Rng(12)), A = new Kit(new Rng(13)), shirt = 0xb5ac94, dark = 0x2b2a30, strap = 0x4b3a30, bone = 0xcbb994;
  for (const s of [-1, 1]) { B.tube([[s * 0.1, 0.92, 0], [s * 0.13, 0.52, 0.05], [s * 0.13, 0.1, 0]], (t) => 0.085 - 0.03 * t, dark, 'linen', { sides: 9 }); B.cyl(0.085, 0.075, 0.3, 0x1d1b20, 'leather', { p: [s * 0.13, 0.17, 0] }); B.ball(0.1, 0x1d1b20, 'leather', { p: [s * 0.13, 0.06, 0.07], s: [0.85, 0.6, 1.5] }); }
  B.add(new THREE.LatheGeometry([[0.03, 0.8], [0.2, 0.82], [0.19, 0.95], [0.165, 1.1], [0.2, 1.32], [0.225, 1.48], [0.17, 1.6], [0.075, 1.7], [0.02, 1.72]].map(([r, y]) => new THREE.Vector2(r, y)), 22), shirt, 'linen', { s: [1.08, 1, 0.72], relief: 1.4 });
  B.add(new THREE.TorusGeometry(0.185, 0.02, 6, 26), strap, 'leather', { p: [0, 0.95, 0], r: [Math.PI / 2, 0, 0], s: [1.08, 0.74, 1.4] }); for (const s of [-1, 1]) B.tube([[s * 0.1, 0.95, 0.12], [s * 0.13, 1.35, 0.15], [s * 0.12, 1.62, 0], [s * 0.09, 1.3, -0.15], [s * 0.05, 0.95, -0.13]], 0.016, strap, 'leather', { sides: 5 });
  H.ball(0.15, bone, 'linen', { p: [0, 0.1, 0.02], s: [0.95, 1.18, 1], relief: 1.5 }); for (const [y, tx, tz] of [[0.0, 0.2, 0.25], [0.12, -0.35, -0.3]] as const) H.add(new THREE.TorusGeometry(0.143, 0.014, 5, 24), 0xb5a583, 'linen', { p: [0, y, 0.018], r: [Math.PI / 2 + tx, tz, 0], s: [1, 1, 1.8] }); H.add(new THREE.ConeGeometry(0.045, 0.17, 8), bone, 'linen', { p: [0, 0.08, 0.2], r: [Math.PI / 2 + 0.35, 0, 0] }); H.cyl(0.08, 0.1, 0.16, 0xa4936f, 'linen', { p: [0, -0.06, 0] });
  A.tube([[0, 0, 0], [0.05, -0.28, -0.01], [0.03, -0.56, 0.06]], (t) => 0.06 - 0.022 * t, shirt, 'linen', { sides: 8 }); A.ball(0.072, shirt, 'linen', { p: [-0.01, 0, 0] }); A.ball(0.05, 0x2f2a2c, 'leather', { p: [0.03, -0.63, 0.08], s: [0.8, 1.3, 0.9] });
  return { body: B.done(), head: H.done(), arm: A.done() };
}

/** His coat where it has been dropped: a heap of wet cloth with one corner in a paw. */
export function heap() {
  const W = 30, H = 22, pos: number[] = [], idx: number[] = [], surf: number[] = [], col: number[] = [], c = new THREE.Color(), a = new THREE.Color(0x161d1e), b = new THREE.Color(0x3b483d);
  for (let j = 0; j <= H; j++) for (let i = 0; i <= W; i++) { const u = i / W, v = j / H, edge = smooth(0, 0.14, Math.min(u, 1 - u, v, 1 - v)), q = 0.15 + 0.85 * smooth(0, 0.42, u), x = (u - 0.02) * 0.95, z = (v - 0.5) * 0.72 * q + 0.07 * (vn(u * 5, v * 4) - 0.5), f = vn(u * 3.1 + v * 7.5, v * 2.4) * 0.6 + vn(u * 7 + 4, v * 15) * 0.4; pos.push(x + 0.05 * (vn(v * 6, 8) - 0.5), edge * (0.015 + 0.17 * f * (0.5 + 0.5 * q)) - 0.012 * (1 - edge), z); c.copy(a).lerp(b, smooth(0.2, 0.8, f)); col.push(c.r, c.g, c.b); surf.push(LAYER.linen / 16, 0.8, 0, 0.9); if (i < W && j < H) { const k = j * (W + 1) + i; idx.push(k, k + W + 1, k + 1, k + 1, k + W + 1, k + W + 2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('_surf', new THREE.Float32BufferAttribute(surf, 4)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
