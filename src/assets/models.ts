import * as THREE from 'three';
import { at, group, Shape } from './shape';

/**
 * Procedural stand-ins. Node names are the animation contract: a glTF that uses
 * the same names animates fully, and one that does not still moves as a whole.
 * All models face +Z with their feet at y = 0.
 */
const FUR = 0x4c5688, CREAM = 0xfff0d8, PINK = 0xf59aa8, BRASS = 0xf0b84a, TUNIC = 0x2f9c95, TUNIC_D = 0x237a78, LEATHER = 0x7d4a35;
const EYE = 0x1f1733, WHITE = 0xffffff;

export function hero() {
  const torso = new Shape()
    .ball(TUNIC, 0.235, { s: [1, 1.1, 0.88] })
    .tube(TUNIC_D, 0.22, 0.3, 0.2, { p: [0, -0.17, 0] }, 18)
    .ring(LEATHER, 0.225, 0.032, { p: [0, -0.1, 0], r: [Math.PI / 2, 0, 0] })
    .ball(BRASS, 0.05, { p: [0, -0.1, 0.225], s: [1, 1, 0.5] })
    .ball(BRASS, 0.125, { p: [0.235, 0.1, 0], s: [1, 0.72, 1] })
    .ball(BRASS, 0.125, { p: [-0.235, 0.1, 0], s: [1, 0.72, 1] })
    .ball(CREAM, 0.12, { p: [0, 0.12, 0.13], s: [1, 0.9, 0.7] })
    .mesh('torso');

  const head = new Shape()
    .ball(FUR, 0.34, { s: [1.1, 0.94, 0.98] }, 24)
    .ball(CREAM, 0.17, { p: [0, -0.1, 0.23], s: [1.2, 0.78, 0.75] })
    .ball(CREAM, 0.1, { p: [0, 0.17, 0.25], s: [0.55, 1.3, 0.5] })
    .ball(PINK, 0.034, { p: [0, -0.045, 0.362], s: [1.25, 0.8, 0.7] }, 10)
    .ball(FUR, 0.1, { p: [0.31, -0.1, 0.08], s: [1, 0.8, 1] })
    .ball(FUR, 0.1, { p: [-0.31, -0.1, 0.08], s: [1, 0.8, 1] })
    .box(CREAM, 0.24, 0.011, 0.011, { p: [0.33, -0.075, 0.23], r: [0, -0.5, 0.14] })
    .box(CREAM, 0.24, 0.011, 0.011, { p: [0.33, -0.12, 0.23], r: [0, -0.5, -0.1] })
    .box(CREAM, 0.24, 0.011, 0.011, { p: [-0.33, -0.075, 0.23], r: [0, 0.5, -0.14] })
    .box(CREAM, 0.24, 0.011, 0.011, { p: [-0.33, -0.12, 0.23], r: [0, 0.5, 0.1] })
    // A dented circlet: the only part of the armour that ever fitted.
    .ring(BRASS, 0.315, 0.026, { p: [0, 0.15, 0.0], r: [Math.PI / 2 - 0.12, 0, 0] }, Math.PI * 2, 30)
    .ball(0xff6a5e, 0.05, { p: [0, 0.17, 0.315], s: [0.9, 1.1, 0.6] }, 10)
    .mesh('skull');
  const eyes = new Shape();
  for (const s of [1, -1]) {
    eyes.ball(EYE, 0.072, { p: [s * 0.142, 0, 0], s: [0.86, 1.22, 0.5] })
      .ball(WHITE, 0.025, { p: [s * 0.142 + 0.02, 0.036, 0.033] }, 8)
      .ball(WHITE, 0.013, { p: [s * 0.142 - 0.022, -0.03, 0.033] }, 8);
  }
  const ear = (s: number) => new Shape()
    .cone(FUR, 0.125, 0.27, { p: [0, 0.11, 0], s: [1, 1, 0.62] }, 14)
    .cone(PINK, 0.075, 0.18, { p: [0, 0.09, 0.042], s: [1, 1, 0.5] }, 12)
    .mesh(s > 0 ? 'earL' : 'earR');
  const headGroup = group('head', head, at(eyes.mesh('eyes'), 0, 0.01, 0.3), at(ear(1), 0.2, 0.24, -0.02), at(ear(-1), -0.2, 0.24, -0.02));

  const hand = (n: string) => new Shape().ball(CREAM, 0.088, { s: [1, 0.92, 1.1] }, 12).tube(LEATHER, 0.078, 0.07, 0.06, { p: [0, 0.055, -0.03] }).mesh(n);
  const foot = (n: string) => new Shape().ball(CREAM, 0.105, { p: [0, 0.03, 0.045], s: [0.95, 0.62, 1.4] }, 12).tube(LEATHER, 0.08, 0.09, 0.1, { p: [0, 0.08, 0] }).mesh(n);
  return group('hero', group('body', at(torso, 0, 0.55, 0), at(headGroup, 0, 0.98, 0.02)),
    at(hand('handL'), 0.33, 0.5, 0.1), at(hand('handR'), -0.33, 0.5, 0.1), at(foot('footL'), 0.13, 0, 0), at(foot('footR'), -0.13, 0, 0));
}

/** Grip at the origin, blade along +Y, edges along X. `tip` marks the end for the trail. */
export function sword() {
  const blade = new THREE.Shape();
  blade.moveTo(-0.13, 0.2); blade.lineTo(-0.17, 1.2); blade.lineTo(0.03, 1.5); blade.lineTo(0.17, 1.18); blade.lineTo(0.13, 0.2);
  const geo = new THREE.ExtrudeGeometry(blade, { depth: 0.035, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.022, bevelSegments: 1 });
  const m = new Shape()
    .add(geo, 0xdfeaf5, { p: [0, 0, -0.018] })
    .box(0x9fb4cc, 0.05, 0.85, 0.07, { p: [0, 0.68, 0] })
    .box(BRASS, 0.46, 0.09, 0.12, { p: [0, 0.17, 0] })
    .ball(BRASS, 0.075, { p: [0.24, 0.17, 0] }, 10).ball(BRASS, 0.075, { p: [-0.24, 0.17, 0] }, 10)
    .tube(LEATHER, 0.036, 0.036, 0.32, { p: [0, -0.02, 0] }, 10)
    .ball(0xff6a5e, 0.065, { p: [0, -0.2, 0] }, 12)
    .mesh('blade', { rim: 0.35 });
  return group('sword', m, at(group('tip'), 0, 1.5, 0), at(group('base'), 0, 0.35, 0));
}

const face = (s: Shape, y: number, z: number, gap: number, r: number, angry = true) => {
  for (const k of [1, -1]) {
    s.ball(WHITE, r, { p: [k * gap, y, z], s: [0.9, 1.1, 0.5] }, 12).ball(EYE, r * 0.55, { p: [k * gap * 0.86, y - r * 0.1, z + r * 0.42], s: [1, 1.2, 0.5] }, 10);
    if (angry) s.box(EYE, r * 1.9, r * 0.36, r * 0.4, { p: [k * gap, y + r * 1.02, z + r * 0.35], r: [0, 0, k * 0.42] });
  }
  return s;
};

export function fluffmite() {
  const b = new Shape().ball(0xb77bd8, 0.42, { p: [0, 0.48, 0] }, 20);
  // Tufts on a golden spiral: reads as lint, not as a ball.
  for (let i = 0; i < 46; i++) {
    const y = 1 - (i / 45) * 2, r = Math.sqrt(1 - y * y), a = i * 2.39996;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (z > 0.55 && Math.abs(y) < 0.55) continue;
    const q = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(x, y, z)));
    b.cone(i % 3 ? 0xc692e4 : 0x9d62c2, 0.115, 0.24, { p: [x * 0.44, 0.48 + y * 0.42, z * 0.44], r: [q.x, q.y, q.z] }, 6);
  }
  face(b, 0.56, 0.38, 0.145, 0.1);
  b.cone(WHITE, 0.035, 0.09, { p: [0.08, 0.34, 0.41], r: [Math.PI, 0, 0] }, 6).cone(WHITE, 0.035, 0.09, { p: [-0.08, 0.34, 0.41], r: [Math.PI, 0, 0] }, 6);
  const foot = (n: string) => new Shape().ball(0x6d4390, 0.11, { s: [1, 0.6, 1.3] }, 10).mesh(n);
  return group('fluffmite', group('body', b.mesh('fluff')), at(foot('footL'), 0.19, 0.05, 0.04), at(foot('footR'), -0.19, 0.05, 0.04));
}

export function dartmoth() {
  const b = new Shape()
    .ball(0x5fb6e8, 0.23, { p: [0, 0, 0.12] })
    .ball(0x3f8fd0, 0.2, { p: [0, -0.02, -0.16], s: [0.9, 0.9, 1.5] }).ball(0xfff3c8, 0.165, { p: [0, -0.02, -0.33], s: [0.9, 0.9, 1.1] })
    .ball(0xf5fbff, 0.2, { p: [0, -0.02, 0.0], s: [1.15, 1, 0.6] })
    .cone(0xffd35c, 0.07, 0.62, { p: [0, 0, 0.58], r: [Math.PI / 2, 0, 0] }, 10)
    .tube(0x2d5e95, 0.014, 0.014, 0.3, { p: [0.1, 0.27, 0.16], r: [0.4, 0, -0.45] }, 6).tube(0x2d5e95, 0.014, 0.014, 0.3, { p: [-0.1, 0.27, 0.16], r: [0.4, 0, 0.45] }, 6)
    .ball(0xffd35c, 0.045, { p: [0.165, 0.4, 0.22] }, 8).ball(0xffd35c, 0.045, { p: [-0.165, 0.4, 0.22] }, 8);
  face(b, 0.06, 0.29, 0.105, 0.075);
  const wing = (k: number) => {
    const o = new THREE.Shape();
    o.moveTo(0, 0); o.bezierCurveTo(0.2, 0.42, 0.78, 0.42, 0.75, 0.1); o.bezierCurveTo(0.72, -0.05, 0.5, -0.04, 0.46, -0.08);
    o.bezierCurveTo(0.62, -0.3, 0.36, -0.52, 0.18, -0.36); o.bezierCurveTo(0.08, -0.26, 0.02, -0.1, 0, 0);
    const g = new THREE.ExtrudeGeometry(o, { depth: 0.02, bevelEnabled: false, curveSegments: 8 });
    return new Shape().add(g, 0xa9e1ff, { r: [-Math.PI / 2, 0, 0], s: [k, 1, 1] })
      .ball(0xffd35c, 0.1, { p: [k * 0.5, 0.02, -0.14], s: [1, 0.22, 1] }, 10).ball(0x3f8fd0, 0.055, { p: [k * 0.5, 0.035, -0.14], s: [1, 0.3, 1] }, 8)
      .mesh(k > 0 ? 'wingL' : 'wingR', { doubleSide: true });
  };
  return group('dartmoth', at(group('body', b.mesh('thorax'), at(wing(1), 0.12, 0.08, 0), at(wing(-1), -0.12, 0.08, 0)), 0, 0.95, 0));
}

export function puffspitter() {
  const pot = new Shape()
    .tube(0xc8644a, 0.44, 0.32, 0.42, { p: [0, 0.25, 0] }, 16).ring(0xe07f5f, 0.43, 0.065, { p: [0, 0.46, 0], r: [Math.PI / 2, 0, 0] }).ball(0x5a3a35, 0.4, { p: [0, 0.44, 0], s: [1, 0.2, 1] })
    .mesh('pot');
  const h = new Shape()
    .tube(0x7cbf5a, 0.09, 0.12, 0.3, { p: [0, 0.05, 0] }, 10)
    .ball(0xf0925a, 0.36, { p: [0, 0.42, 0], s: [1.08, 0.95, 1] }, 20)
    .tube(0xffc87a, 0.15, 0.09, 0.2, { p: [0, 0.4, 0.4], r: [Math.PI / 2 - 0.25, 0, 0] }, 14).ball(0x6b2b3a, 0.115, { p: [0, 0.43, 0.49], s: [1, 1, 0.35] }, 12)
    .ball(0xffc87a, 0.075, { p: [0.23, 0.66, 0.05], s: [1, 0.55, 1] }, 10).ball(0xffc87a, 0.06, { p: [-0.18, 0.7, -0.05], s: [1, 0.55, 1] }, 10).ball(0xffc87a, 0.07, { p: [0.05, 0.68, -0.2], s: [1, 0.6, 1] }, 10);
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2 + 0.6; h.cone(0x8fd06a, 0.13, 0.4, { p: [Math.sin(a) * 0.24, 0.02, Math.cos(a) * 0.24], r: [Math.cos(a) * 1.2, 0, -Math.sin(a) * 1.2], s: [1, 1, 0.5] }, 8); }
  face(h, 0.56, 0.31, 0.17, 0.082);
  return group('puffspitter', pot, at(group('body', h.mesh('bulb')), 0, 0.5, 0));
}

export function kettleback() {
  const COPPER = 0xd98a4b, DARK = 0x9c5a33;
  const shell = new Shape()
    .ball(COPPER, 0.78, { p: [0, 0.66, -0.08], s: [1.05, 0.86, 1.05] }, 24)
    .ring(DARK, 0.79, 0.06, { p: [0, 0.5, -0.08], r: [Math.PI / 2, 0, 0] }).tube(DARK, 0.3, 0.36, 0.1, { p: [0, 1.32, -0.08] }, 18).ball(BRASS, 0.11, { p: [0, 1.44, -0.08] }, 12)
    .ring(DARK, 0.4, 0.055, { p: [0, 1.28, -0.08], r: [0, Math.PI / 2, 0] }, Math.PI)
    .tube(COPPER, 0.08, 0.17, 0.62, { p: [0.86, 0.95, -0.08], r: [0, 0, -0.8] }, 12)
    .mesh('shell', { rim: 0.3, of: 'metal', rough: 0.36, relief: 0.5 });
  const h = new Shape().ball(0x8e6bb5, 0.34, { s: [1.1, 0.9, 1] }, 18)
    .cone(0xf6e3b4, 0.075, 0.3, { p: [0.17, 0.3, 0.08], r: [0.3, 0, -0.35] }, 8).cone(0xf6e3b4, 0.075, 0.3, { p: [-0.17, 0.3, 0.08], r: [0.3, 0, 0.35] }, 8);
  face(h, 0.06, 0.29, 0.14, 0.09);
  const lid = new Shape()
    .tube(0xe9a566, 0.62, 0.66, 0.08, { r: [Math.PI / 2, 0, 0] }, 24).ring(DARK, 0.64, 0.055, {}).ring(DARK, 0.34, 0.035, { p: [0, 0, 0.05] })
    .ball(BRASS, 0.13, { p: [0, 0, 0.1] }, 12).mesh('lid', { rim: 0.35, of: 'metal', rough: 0.34, relief: 0.5 });
  const leg = (n: string) => new Shape().ball(0x6c4f92, 0.17, { s: [1, 0.8, 1.2] }, 10).mesh(n);
  return group('kettleback', group('body', shell, at(group('head', h.mesh('face')), 0, 0.52, 0.72)), at(lid, 0, 0.55, 1.12),
    at(leg('footL'), 0.42, 0.1, 0.3), at(leg('footR'), -0.42, 0.1, 0.3), at(leg('footBL'), 0.42, 0.1, -0.5), at(leg('footBR'), -0.42, 0.1, -0.5));
}

export function tree() {
  // Instances are tinted, so foliage is near-white and the trunk is a separate mesh.
  const trunk = new Shape().tube(0x8a5a44, 0.2, 0.36, 2.4, { p: [0, 1.1, 0] }, 9).tube(0x8a5a44, 0.08, 0.13, 1, { p: [0.35, 2.1, 0], r: [0, 0, -0.8] }, 7)
    .ring(0xd9b27c, 0.29, 0.05, { p: [0, 0.75, 0], r: [Math.PI / 2, 0, 0] }).ring(0xd9b27c, 0.275, 0.05, { p: [0, 0.86, 0], r: [Math.PI / 2, 0, 0] }).ring(0xd9b27c, 0.265, 0.05, { p: [0, 0.97, 0], r: [Math.PI / 2, 0, 0] })
    .mesh('trunk', { dissolve: true });
  const leaf = new Shape();
  const puffs: [number, number, number, number, number][] = [[0, 3.3, 0, 1.25, 0xffffff], [0.85, 2.9, 0.2, 0.8, 0xe2ecd8], [-0.8, 3.0, 0.3, 0.85, 0xeef5e4], [0.1, 2.85, -0.85, 0.8, 0xd8e6cc], [0.1, 4.15, 0.05, 0.85, 0xffffff], [-0.15, 2.8, 0.85, 0.65, 0xe6f0dc]];
  for (const [x, y, z, r, c] of puffs) {
    const g = new THREE.IcosahedronGeometry(r, 3), a = g.getAttribute('position'), v = new THREE.Vector3();
    for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i); v.multiplyScalar(1 + 0.07 * Math.sin(v.x * 7 + x) * Math.sin(v.y * 8) * Math.cos(v.z * 7)); a.setXYZ(i, v.x, v.y, v.z); }
    leaf.add(g, c, { p: [x, y, z], s: [1, 0.86, 1] });
  }
  return group('tree', trunk, leaf.mesh('leaves', { dissolve: true, sway: 0.03, rim: 0.2 }));
}

/** Unit-radius ball of yarn, sunk a little into the turf. */
export function yarn() {
  const s = new Shape().ball(0xdcdcdc, 0.95, { p: [0, 0.7, 0] }, 24);
  for (let k = 0; k < 3; k++) for (let i = -3; i <= 3; i++) {
    const h = i * 0.24, r = Math.sqrt(Math.max(0.05, 1 - h * h)) * 0.97;
    const e = [[0.3, 0, 0], [1.4, 0.7, 0], [0.5, 1.7, 0.4]][k]!;
    const n = new THREE.Vector3(0, 0, 1).applyEuler(new THREE.Euler(e[0], e[1], e[2]));
    s.ring(i % 2 ? 0xffffff : 0xededed, r, 0.06, { p: [n.x * h, 0.7 + n.y * h, n.z * h], r: [e[0]!, e[1]!, e[2]!] }, Math.PI * 2, 20);
  }
  s.ring(0xffffff, 0.5, 0.05, { p: [1.05, 0.05, 0.5], r: [Math.PI / 2, 0, 0.4] }, 4, 20);
  return group('yarn', s.mesh('ball', { of: 'knit', relief: 1, rough: 0.96 }));
}

/** Ancient scratching post, much loved. */
export function post() {
  const s = new Shape().tube(0xb9a48c, 0.62, 0.72, 0.3, { p: [0, 0.1, 0] }, 10).tube(0xd2bfa4, 0.34, 0.36, 2.7, { p: [0, 1.5, 0] }, 12).tube(0xb9a48c, 0.52, 0.42, 0.28, { p: [0, 2.95, 0] }, 10);
  for (let i = 0; i < 13; i++) s.ring(i % 2 ? 0xe2c893 : 0xcfae74, 0.35, 0.062, { p: [0, 0.6 + i * 0.125, 0], r: [Math.PI / 2 + (i % 3 - 1) * 0.05, 0, 0] }, Math.PI * 2, 14);
  return group('post', s.mesh('column', { dissolve: true, of: 'knit', relief: 1, rough: 0.95 }));
}

/** First Lantern: a stone paw holding a cage. `flame` is shown when lit. */
export function lantern() {
  const S = 0xcfc3dd, SD = 0xa99cc0;
  const s = new Shape().tube(SD, 1.7, 1.95, 0.3, { p: [0, 0.1, 0] }, 20).tube(S, 1.3, 1.55, 0.28, { p: [0, 0.32, 0] }, 20).tube(S, 0.42, 0.62, 2.9, { p: [0, 1.8, 0] }, 14)
    .ring(BRASS, 0.5, 0.06, { p: [0, 1.4, 0], r: [Math.PI / 2, 0, 0] }).ring(BRASS, 0.46, 0.06, { p: [0, 2.5, 0], r: [Math.PI / 2, 0, 0] }).ball(S, 0.72, { p: [0, 3.35, 0], s: [1, 0.5, 1] }, 18);
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.785; s.ball(S, 0.27, { p: [Math.sin(a) * 0.72, 3.62, Math.cos(a) * 0.72], s: [1, 1.25, 1] }, 12).cone(0xf6efe0, 0.09, 0.32, { p: [Math.sin(a) * 0.8, 4.0, Math.cos(a) * 0.8], r: [-Math.cos(a) * 0.3, 0, Math.sin(a) * 0.3] }, 8); }
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; s.tube(BRASS, 0.035, 0.035, 1.35, { p: [Math.sin(a) * 0.5, 4.25, Math.cos(a) * 0.5] }, 6); }
  s.tube(BRASS, 0.58, 0.58, 0.1, { p: [0, 3.62, 0] }, 18).cone(0x6f5aa0, 0.8, 0.6, { p: [0, 5.2, 0] }, 14).ring(BRASS, 0.6, 0.05, { p: [0, 4.92, 0], r: [Math.PI / 2, 0, 0] }).ball(BRASS, 0.12, { p: [0, 5.55, 0] }, 10);
  // Cat ears on the roof, for the avoidance of doubt.
  s.cone(0x6f5aa0, 0.2, 0.42, { p: [0.4, 5.3, 0], r: [0, 0, -0.35] }, 4).cone(0x6f5aa0, 0.2, 0.42, { p: [-0.4, 5.3, 0], r: [0, 0, 0.35] }, 4);
  const flame = new THREE.Mesh(new THREE.SphereGeometry(0.34, 16, 12).applyMatrix4(new THREE.Matrix4().makeScale(1, 1.35, 1)), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.1, 1.35, 0.55) }));
  flame.name = 'flame';
  return group('lantern', s.mesh('stone', { dissolve: true }), at(flame, 0, 4.25, 0));
}

/** One set of claws. The second paw uses a copy of it. */
export function claws() {
  const s = new Shape().box(LEATHER, 0.2, 0.12, 0.14, { p: [0, 0.02, 0] }).ring(BRASS, 0.1, 0.03, { p: [0, 0.06, 0], r: [Math.PI / 2, 0, 0] });
  for (const k of [-1, 0, 1]) s.cone(0xe8f1fa, 0.042, 0.58, { p: [k * 0.075, 0.36, 0.02 - Math.abs(k) * 0.02], r: [0.12, 0, -k * 0.12], s: [1, 1, 0.55] }, 8);
  return group('claws', s.mesh('blades', { rim: 0.35 }), at(group('tip'), 0, 0.66, 0), at(group('base'), 0, 0.16, 0));
}

export function hammer() {
  const s = new Shape().tube(LEATHER, 0.042, 0.048, 1.3, { p: [0, 0.42, 0] }, 10).ring(BRASS, 0.055, 0.022, { p: [0, 0.2, 0], r: [Math.PI / 2, 0, 0] }).ball(BRASS, 0.075, { p: [0, -0.24, 0] }, 10)
    .tube(0x9aa6c4, 0.27, 0.27, 0.62, { p: [0, 1.15, 0], r: [0, 0, Math.PI / 2] }, 14)
    .ring(BRASS, 0.275, 0.05, { p: [0.25, 1.15, 0], r: [0, Math.PI / 2, 0] }).ring(BRASS, 0.275, 0.05, { p: [-0.25, 1.15, 0], r: [0, Math.PI / 2, 0] })
    .tube(0xc9d3e8, 0.22, 0.24, 0.08, { p: [0.34, 1.15, 0], r: [0, 0, -Math.PI / 2] }, 14).tube(0xc9d3e8, 0.22, 0.24, 0.08, { p: [-0.34, 1.15, 0], r: [0, 0, Math.PI / 2] }, 14)
    .cone(0x9aa6c4, 0.09, 0.2, { p: [0.14, 1.47, 0] }, 4).cone(0x9aa6c4, 0.09, 0.2, { p: [-0.14, 1.47, 0] }, 4);
  return group('hammer', s.mesh('maul', { rim: 0.3 }), at(group('tip'), 0, 1.45, 0), at(group('base'), 0, 0.8, 0));
}

export function staff() {
  const s = new Shape().tube(0x9a6a48, 0.035, 0.05, 1.5, { p: [0, 0.4, 0] }, 9)
    .ring(BRASS, 0.17, 0.035, { p: [0, 1.3, 0] }, Math.PI * 1.55).ring(BRASS, 0.06, 0.022, { p: [0, 1.08, 0], r: [Math.PI / 2, 0, 0] })
    .box(0xff6a5e, 0.05, 0.3, 0.015, { p: [0.06, 0.95, 0.03], r: [0, 0, 0.35] }).cone(0xffa424, 0.07, 0.16, { p: [0.11, 0.77, 0.03], r: [Math.PI, 0, 0.35] }, 6);
  const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.095, 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.75, 1.5, 1.7) }));
  orb.name = 'orb';
  return group('staff', s.mesh('rod', { rim: 0.2 }), at(orb, 0, 1.3, 0), at(group('tip'), 0, 1.35, 0), at(group('base'), 0, 1.1, 0));
}

const tufts = (s: Shape, n: number, r: number, y: number, len: number, colors: readonly number[]) => {
  for (let i = 0; i < n; i++) {
    const v = 1 - (i / (n - 1)) * 1.7, q = Math.sqrt(Math.max(0, 1 - v * v)), a = i * 2.39996, x = Math.cos(a) * q, z = Math.sin(a) * q;
    if (z > 0.5) continue;
    const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(x, v, z)));
    s.cone(colors[i % colors.length]!, len * 0.55, len, { p: [x * r, y + v * r * 0.95, z * r], r: [e.x, e.y, e.z] }, 6);
  }
  return s;
};

function bunny(name: string, r: number, main: number, pale: number, angry: boolean) {
  const b = tufts(new Shape().ball(main, r, { p: [0, r * 1.02, 0], s: [1.05, 0.95, 1] }, 18).ball(pale, r * 0.62, { p: [0, r * 0.8, r * 0.46], s: [1, 0.9, 0.9] }), r > 0.5 ? 38 : 16, r * 1.02, r, r * 0.42, [main, pale]);
  face(b, r * 1.25, r * 0.93, r * 0.36, r * 0.2, angry);
  b.ball(PINK, r * 0.09, { p: [0, r * 1.02, r * 1.03] }, 8).box(WHITE, r * 0.12, r * 0.2, r * 0.05, { p: [r * 0.07, r * 0.8, r * 1.02] }).box(WHITE, r * 0.12, r * 0.2, r * 0.05, { p: [-r * 0.07, r * 0.8, r * 1.02] }).ball(0xffffff, r * 0.26, { p: [0, r * 0.75, -r * 1.05] }, 10);
  const ear = (k: number) => new Shape().ball(main, r * 0.24, { p: [0, r * 0.5, 0], s: [0.8, 2.3, 0.5] }, 12).ball(PINK, r * 0.15, { p: [0, r * 0.5, r * 0.07], s: [0.8, 2.4, 0.4] }, 10).mesh(k > 0 ? 'wingL' : 'wingR');
  const foot = (n: string) => new Shape().ball(pale, r * 0.27, { s: [0.9, 0.55, 1.5] }, 10).mesh(n);
  return group(name, group('body', b.mesh('fluff'), at(ear(1), r * 0.32, r * 1.75, 0), at(ear(-1), -r * 0.32, r * 1.75, 0)), at(foot('footL'), r * 0.5, r * 0.13, r * 0.25), at(foot('footR'), -r * 0.5, r * 0.13, r * 0.25));
}
export const dustbunny = () => bunny('dustbunny', 0.72, 0xb09c8c, 0xe2d4c4, true);
export const dustkit = () => bunny('dustkit', 0.3, 0xc9b6a5, 0xf0e5d8, true);

export function fizzbug() {
  const b = new Shape().ball(0xff5f45, 0.4, { p: [0, 0.48, 0], s: [1, 0.95, 1.05] }, 20).ball(EYE, 0.24, { p: [0, 0.44, 0.24], s: [1.15, 1, 0.9] }).box(EYE, 0.03, 0.5, 0.6, { p: [0, 0.62, -0.12] });
  for (const [x, y, z] of [[0.25, 0.7, 0.05], [-0.25, 0.7, 0.05], [0.3, 0.55, -0.2], [-0.3, 0.55, -0.2]] as const) b.ball(EYE, 0.085, { p: [x, y, z] }, 10);
  face(b, 0.52, 0.41, 0.12, 0.09, false);
  b.tube(0x6b5a86, 0.1, 0.12, 0.1, { p: [0, 0.88, 0] }, 12).tube(0xf6e3b4, 0.022, 0.022, 0.22, { p: [0.03, 1.02, 0], r: [0, 0, -0.35] }, 6);
  const spark = new THREE.Mesh(new THREE.IcosahedronGeometry(0.065, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(2, 1.3, 0.4) }));
  spark.name = 'bulb';
  const foot = (n: string) => new Shape().ball(EYE, 0.08, { s: [1, 0.7, 1.3] }, 8).mesh(n);
  return group('fizzbug', group('body', b.mesh('shell', { rim: 0.25 }), at(spark, 0.07, 1.14, 0)), at(foot('footL'), 0.22, 0.05, 0.14), at(foot('footR'), -0.22, 0.05, 0.14), at(foot('footBL'), 0.22, 0.05, -0.16), at(foot('footBR'), -0.22, 0.05, -0.16));
}

export function snagmole() {
  const b = new Shape().ball(0x7a6a96, 0.5, { p: [0, 0.52, -0.04], s: [1.02, 0.98, 1.1] }, 20).ball(0xb8a9cc, 0.33, { p: [0, 0.4, 0.26], s: [1, 0.95, 0.75] })
    .cone(0x9484b0, 0.2, 0.34, { p: [0, 0.62, 0.55], r: [Math.PI / 2, 0, 0] }, 14).ball(PINK, 0.1, { p: [0, 0.63, 0.73] }, 12)
    .tube(0xffd35c, 0.27, 0.33, 0.16, { p: [0, 0.98, -0.02] }, 16).tube(0xffd35c, 0.4, 0.4, 0.035, { p: [0, 0.91, 0.02] }, 18).ball(0xfff6c8, 0.09, { p: [0, 1.0, 0.27], s: [1, 1, 0.6] }, 10);
  face(b, 0.73, 0.42, 0.17, 0.068);
  const paw = (k: number) => { const s = new Shape().ball(0x7a6a96, 0.16, { s: [1, 0.9, 1.2] }, 12); for (const i of [-1, 0, 1]) s.cone(0xffc9b0, 0.05, 0.3, { p: [i * 0.09, 0, 0.27], r: [Math.PI / 2, 0, 0] }, 7); return s.mesh(k > 0 ? 'wingL' : 'wingR'); };
  const foot = (n: string) => new Shape().ball(PINK, 0.12, { s: [1, 0.55, 1.4] }, 10).mesh(n);
  return group('snagmole', group('body', b.mesh('fur'), at(paw(1), 0.46, 0.4, 0.26), at(paw(-1), -0.46, 0.4, 0.26)), at(foot('footL'), 0.22, 0.05, 0.02), at(foot('footR'), -0.22, 0.05, 0.02));
}

export function hushbell() {
  const G = 0x8fd9a8, D = 0x5fae86;
  const b = new Shape().ball(G, 0.36, { p: [0, 0.62, 0], s: [1, 1.05, 1] }, 20).tube(G, 0.36, 0.52, 0.42, { p: [0, 0.4, 0] }, 20).ring(D, 0.52, 0.06, { p: [0, 0.2, 0], r: [Math.PI / 2, 0, 0] }).ring(BRASS, 0.42, 0.03, { p: [0, 0.38, 0], r: [Math.PI / 2, 0, 0] })
    .ring(BRASS, 0.09, 0.03, { p: [0, 1.05, 0] }).ring(0xfff1b0, 0.24, 0.025, { p: [0, 1.3, 0], r: [Math.PI / 2 - 0.2, 0, 0] });
  // Eyes shut: it is concentrating.
  for (const k of [1, -1]) b.ring(EYE, 0.07, 0.018, { p: [k * 0.13, 0.62, 0.35], r: [0, k * 0.3, Math.PI] }, Math.PI, 10).ball(PINK, 0.05, { p: [k * 0.22, 0.53, 0.34], s: [1, 0.7, 0.4] }, 8);
  const wing = (k: number) => new Shape().ball(0xeafff0, 0.2, { p: [k * 0.2, 0.05, 0], s: [1.3, 0.75, 0.3] }, 12).ball(0xeafff0, 0.14, { p: [k * 0.18, -0.12, 0], s: [1.1, 0.7, 0.3] }, 10).mesh(k > 0 ? 'wingL' : 'wingR');
  const clap = new Shape().ball(BRASS, 0.12, {}, 12).mesh('bulb');
  return group('hushbell', at(group('body', b.mesh('bell', { rim: 0.3 }), at(wing(1), 0.36, 0.7, -0.1), at(wing(-1), -0.36, 0.7, -0.1), at(clap, 0, 0.1, 0)), 0, 0.35, 0));
}

export function knitwitch() {
  const Y = 0xe05c8a, YL = 0xf08bb0, HAT = 0x4a3a78;
  const b = new Shape().ball(Y, 0.55, { p: [0, 0.6, 0] }, 22);
  for (let k = 0; k < 3; k++) for (let i = -2; i <= 2; i++) {
    const h = i * 0.18, r = Math.sqrt(Math.max(0.03, 0.32 - h * h)), e: [number, number, number] = [[1.2, 0.3, 0], [0.4, 1.4, 0], [1.9, 0.9, 0.5]][k] as [number, number, number], n = new THREE.Vector3(0, 0, 1).applyEuler(new THREE.Euler(...e));
    b.ring(i % 2 ? YL : Y, r, 0.035, { p: [n.x * h, 0.6 + n.y * h, n.z * h], r: e }, Math.PI * 2, 20);
  }
  const h = new Shape().ball(0xf3d6b8, 0.29, { s: [1.05, 0.92, 0.95] }, 18).ball(0xe8e4f0, 0.16, { p: [0.24, 0.06, -0.05] }, 10).ball(0xe8e4f0, 0.16, { p: [-0.24, 0.06, -0.05] }, 10)
    .tube(HAT, 0.46, 0.48, 0.05, { p: [0, 0.2, 0] }, 20).cone(HAT, 0.28, 0.6, { p: [0, 0.5, -0.03], r: [-0.14, 0, 0] }, 14).ring(BRASS, 0.265, 0.03, { p: [0, 0.26, 0], r: [Math.PI / 2, 0, 0] });
  face(h, 0.02, 0.25, 0.11, 0.075);
  h.ring(BRASS, 0.095, 0.014, { p: [0.11, 0.02, 0.32] }).ring(BRASS, 0.095, 0.014, { p: [-0.11, 0.02, 0.32] });
  const arm = (k: number) => new Shape().ball(0xf3d6b8, 0.1, {}, 10).tube(0xe8edf6, 0.022, 0.012, 0.95, { p: [0, 0.32, 0.12], r: [0.35, 0, 0] }, 6).ball(BRASS, 0.05, { p: [0, -0.12, -0.05] }, 8).mesh(k > 0 ? 'wingL' : 'wingR');
  const leg = (n: string) => new Shape().ball(HAT, 0.11, { s: [1, 0.6, 1.4] }, 10).mesh(n);
  return group('knitwitch', group('body', b.mesh('yarn'), at(group('head', h.mesh('face')), 0, 1.2, 0.08), at(arm(1), 0.52, 0.75, 0.3), at(arm(-1), -0.52, 0.75, 0.3)), at(leg('footL'), 0.22, 0.06, 0.1), at(leg('footR'), -0.22, 0.06, 0.1));
}

export function silkblade() {
  const P = 0x7f6bd0, PD = 0x51429a, S = 0xe9e2ff;
  const b = new Shape().ball(P, 0.26, { p: [0, 1.0, 0], s: [1, 1.2, 0.85] }, 18).tube(PD, 0.2, 0.34, 0.5, { p: [0, 0.62, 0] }, 16).ball(S, 0.24, { p: [0, 1.22, 0], s: [1.25, 0.6, 1] }, 16).ring(BRASS, 0.225, 0.03, { p: [0, 0.82, 0], r: [Math.PI / 2, 0, 0] })
    .ball(BRASS, 0.11, { p: [0.3, 1.2, 0], s: [1, 0.7, 1] }, 10).ball(BRASS, 0.11, { p: [-0.3, 1.2, 0], s: [1, 0.7, 1] }, 10);
  const h = new Shape().ball(S, 0.23, { s: [1, 1.05, 1] }, 18).ball(PD, 0.235, { p: [0, 0.05, -0.03], s: [1.02, 0.95, 1] }, 18)
    .tube(PD, 0.012, 0.018, 0.42, { p: [0.12, 0.36, 0.02], r: [0.2, 0, -0.45] }, 6).tube(PD, 0.012, 0.018, 0.42, { p: [-0.12, 0.36, 0.02], r: [0.2, 0, 0.45] }, 6);
  for (const k of [1, -1]) for (let i = 0; i < 4; i++) h.ball(S, 0.045, { p: [k * (0.1 + i * 0.045), 0.26 + i * 0.085, 0.03 + i * 0.02], s: [1.7, 0.5, 0.5], r: [0, 0, k * 0.4] }, 8);
  h.box(EYE, 0.34, 0.1, 0.05, { p: [0, 0, 0.2] }).ball(0xffe45c, 0.035, { p: [0.08, 0, 0.225], s: [1.4, 0.8, 0.5] }, 8).ball(0xffe45c, 0.035, { p: [-0.08, 0, 0.225], s: [1.4, 0.8, 0.5] }, 8);
  const arm = new Shape().tube(P, 0.06, 0.05, 0.36, { p: [0, 0, 0.16], r: [Math.PI / 2, 0, 0] }, 10).ball(S, 0.08, { p: [0, 0, 0.35] }, 10)
    .ring(BRASS, 0.11, 0.025, { p: [0, 0, 0.42] }).cone(0xf2f7ff, 0.045, 1.45, { p: [0, 0, 1.16], r: [Math.PI / 2, 0, 0], s: [1, 1, 0.5] }, 8).mesh('arm', { rim: 0.35 });
  const wing = (k: number) => {
    const o = new THREE.Shape(); o.moveTo(0, 0.1); o.bezierCurveTo(0.3, 0.35, 0.72, 0.2, 0.62, -0.1); o.bezierCurveTo(0.58, -0.45, 0.45, -0.95, 0.2, -1.0); o.bezierCurveTo(0.1, -0.6, 0.05, -0.3, 0, 0.1);
    return new Shape().add(new THREE.ExtrudeGeometry(o, { depth: 0.02, bevelEnabled: false, curveSegments: 8 }), 0xb9a7ff, { s: [k, 1, 1] }).ball(0xffe9a0, 0.1, { p: [k * 0.38, -0.05, -0.01], s: [1, 1.2, 0.25] }, 10).ball(PD, 0.05, { p: [k * 0.38, -0.05, -0.02], s: [1, 1.2, 0.4] }, 8).mesh(k > 0 ? 'wingL' : 'wingR', { doubleSide: true });
  };
  const foot = (n: string) => new Shape().ball(PD, 0.1, { p: [0, 0.02, 0], s: [0.9, 0.7, 1.5] }, 10).tube(PD, 0.05, 0.06, 0.32, { p: [0, 0.2, -0.02] }, 8).mesh(n);
  return group('silkblade', group('body', b.mesh('torso'), at(group('head', h.mesh('mask')), 0, 1.55, 0.02), at(arm, -0.32, 1.12, 0.06), at(wing(1), 0.1, 1.2, -0.2), at(wing(-1), -0.1, 1.2, -0.2)), at(foot('footL'), 0.15, 0.04, 0), at(foot('footR'), -0.15, 0.04, 0));
}
