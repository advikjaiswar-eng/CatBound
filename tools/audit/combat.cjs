/**
 * Measures how the fighting behaves, without changing it. It runs the source through Vite, steps the real game a frame at a
 * time with real key events, and prints JSON.
 *   node tools/audit/combat.cjs <player|view|contact|foes|clock|bots|bots:0..3|sound|still:0..5> [out.json]
 * "Frame 1" is the first frame drawn after a press arrives. Nothing here can measure the screen, the mouse or the graphics card.
 */
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const [part, only] = process.argv[2].split(':'), out = process.argv[3];

/** Runs in the page before each part. */
const kit = async () => {
  const g = window, F = 1000 / 60, W = (p) => import(/* @vite-ignore */ p);
  let seed = 7; Math.random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const [T, WP, EN, RG, PL, ML, SP] = await Promise.all(['data/tuning', 'data/weapons', 'data/enemies', 'data/regions', 'player/player', 'core/math', 'data/spells'].map((m) => W(`/src/${m}.ts`)));
  const draw = wb.renderer.render; wb.renderer.render = () => {}; wb.play(); wb.step(F); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const sim = wb.sim, p = sim.player, log = []; let n = 0;
  sim.emit = (e) => { sim.events.push(e); log.push({ n, ...e }); }; wb.input.freeLook = true;
  const clear = () => { for (const e of sim.enemies) e.active = false; sim.telegraphs.clear(); sim.magic.reset(); sim.lockTarget = -1; for (const s of sim.combat.shots) s.active = false; sim.enemyScale = 1; sim.slowT = 0; };
  // Somewhere level with nothing in the way.
  let spot = null, best = 1e9; for (let x = -60; x <= 60; x += 3) for (let z = -60; z <= 60; z += 3) { if (Math.hypot(x, z) < 14) continue; let hi = -1e9, lo = 1e9, near = 1e9; for (let a = 0; a < 12; a++) for (const r of [3, 7, 11]) { const h = sim.terrain.heightAt(x + Math.sin(a / 2) * r, z + Math.cos(a / 2) * r); hi = Math.max(hi, h); lo = Math.min(lo, h); } for (const o of sim.terrain.props) near = Math.min(near, Math.hypot(o.x - x, o.z - z) - o.radius); const s = hi - lo + (near < 9 ? 3 * (9 - near) : 0); if (s < best) { best = s; spot = { x, z }; } }
  const crits = (on) => { if (on) { let s = 3; sim.rng.next = () => ((s = (s * 48271) % 2147483647) / 2147483647); } else sim.rng.next = () => 0.99; };
  const fresh = (weapon = 'sword') => { clear(); crits(false); p.spawn(spot.x, spot.z, 0); p.setWeapon(weapon); p.mercyT = -1; p.dodgeCd = -1; p.mana = 100; p.loadout = ['flame', 'frost', 'thunder', 'gale']; p.critStack = 0; log.length = 0; sim.steer = null; };
  const raw = (i = {}) => { n++; sim.tick({ ...PL.idleIntent(), ...i }); sim.events.length = 0; };
  const foe = (type, dist, side = 0, still = true, def = null) => { const e = sim.spawn({ type, x: side, z: dist }, p.pos.x, p.pos.z, -1, true); if (def) e.become(def); e.yaw = e.prevYaw = Math.atan2(p.pos.x - e.pos.x, p.pos.z - e.pos.z); if (still) { e.cooldown = 1e9; e.def = { ...e.def, hp: 1e9, speed: 1e-6, poise: 1e9, evade: 0, mass: 1e9, shieldDeg: 0, phase: undefined, splits: undefined }; e.hp = e.poise = 1e9; e.shielded = false; } return e; };
  const key = (code, down) => dispatchEvent(code.startsWith('Mouse') ? new MouseEvent(down ? 'mousedown' : 'mouseup', { button: +code.slice(5) }) : new KeyboardEvent(down ? 'keydown' : 'keyup', { code }));
  const frame = (ms = F) => { n++; wb.step(ms); };
  const settle = (k = 100, yaw = 0) => { wb.rig.snap(p.pos, yaw); wb.hero.reset(); wb.loop.reset(); wb.loop.acc = 1 / 120; for (let i = 0; i < k; i++) frame(); };
  const pts = () => { const h = wb.hero, o = {}; for (const k of ['handL', 'handR', 'footL', 'footR', 'head', 'body']) o[k] = h.n[k].getWorldPosition(new wb.THREE.Vector3()); o.tip = h.tip.clone(); o.root = h.root.position.clone(); return o; };
  const eye = () => { const c = wb.rig.camera; c.updateMatrixWorld(); return c.projectionMatrix.clone().multiply(c.matrixWorldInverse.copy(c.matrixWorld).invert()); };
  const px = (v, m) => { const q = v.clone().applyMatrix4(m); return [q.x * 960, q.y * 540]; };
  const moved = (a, b, m) => { let d = 0, who = ''; for (const k in a) { const [x, y] = px(a[k], m), [u, v] = px(b[k], m), q = Math.hypot(x - u, y - v); if (q > d) { d = q; who = k; } } return [d, who]; };
  const r = (v, d = 2) => Math.round(v * 10 ** d) / 10 ** d;
  const EV = (await W('/src/enemies/enemyView.ts')).EnemyViews.prototype, up = EV.update; let views = null; EV.update = function (...a) { views = this; return up.apply(this, a); }; wb.step(F);
  g.K = { draw, views: () => views, F, T, WP, EN, RG, PL, ML, SP, sim, p, log, get n() { return n; }, set n(v) { n = v; }, clear, spot, crits, fresh, raw, foe, key, frame, settle, pts, eye, px, moved, r };
  return { spot, flat: r(best) };
};

const PARTS = {
  /** Every move, tick by tick: how long it is, when it hits, and what happens to a button pressed on each tick of it. */
  player: () => {
    const { WP, SP, p, log, fresh, raw, foe, PL } = K, out = {}; const setState = p.setState.bind(p); let states = [];
    p.setState = (s) => { states.push([K.n, s]); setState(s); };
    const starts = {
      ...Object.fromEntries(WP.WEAPON_IDS.flatMap((w) => [...[0, 1, 2].map((c) => [`${w} light ${c + 1}`, () => { fresh(w); p.nextCombo = c; p.comboT = 0; raw({ attackPressed: true }); }]), [`${w} heavy`, () => { fresh(w); p.beginMove(p.weapon.heavy, PL.idleIntent(), 0, true); }], [`${w} slam landing`, () => { fresh(w); setState('slam'); p.landSlam(); }]])),
      dodge: () => { fresh(); raw({ dodgePressed: true, moveZ: 1 }); }, hurt: () => { fresh(); p.takeHit(1, { x: p.pos.x, y: 0, z: p.pos.z + 1 }); p.mercyT = -1; },
      'jump (air)': () => { fresh(); raw({ jumpPressed: true }); }, 'charge (holding)': () => { fresh(); for (let i = 0; i < 12; i++) raw({ attackPressed: i === 0, attackHeld: true }); },
      ...Object.fromEntries(SP.SPELL_IDS.map((s) => [`cast ${s}`, () => { fresh(); p.loadout = [s, ...SP.SPELL_IDS.filter((q) => q !== s).slice(0, 3)]; raw({ castSlot: 0 }); }])),
    };
    const tries = { attack: [{ attackPressed: true }, ['attack', 'slam']], dodge: [{ dodgePressed: true }, ['dodge']], jump: [{ jumpPressed: true }, ['JUMP']], spell: [{ castSlot: 1 }, ['cast']] };
    const span = (a) => { const o = []; let s = 0; for (let i = 1; i <= a.length; i++) if (i === a.length || (a[i] === null) !== (a[s] === null) || (a[i] !== null && (a[i] === 0) !== (a[s] === 0))) { const v = a.slice(s, i), at = `${s + 1}${i - s > 1 ? `-${i}` : ''}`; o.push(v[0] === null ? `${at} LOST` : v[0] === 0 ? `${at} at once` : `${at} waits ${Math.min(...v)}-${Math.max(...v)}`); s = i; } return o.join('; '); };
    for (const [name, go] of Object.entries(starts)) {
      const o = (out[name] = {}), hold = name.startsWith('charge') ? { attackHeld: true } : {};
      // On its own.
      go(); const s0 = p.state, dummy = name.includes('dodge') ? null : foe('fluffmite', 1.35); if (name.includes('landing')) { go(); foe('fluffmite', 1.35); } log.length = 0; const n0 = K.n; let len = 0, inv = [], act = []; states = [];
      for (let k = 1; k <= 90; k++) { const m = p.move; raw(hold); if (p.state === 'attack' && p.stateT >= m.hitStart - 1e-6 && p.stateT < m.hitEnd - 1e-6) act.push(k); if (p.state === 'dodge' && p.invulnerable) inv.push(k); if (!len && states.some((q) => q[1] !== s0 || q[0] > n0)) { len = k; } if (len && !name.startsWith('charge') && !name.includes('air')) break; if (name.includes('air') && p.grounded) { len = k; break; } }
      o.total = len; if (act.length) o.active = [act[0], act.at(-1)]; if (inv.length) o.invulnerable = [inv[0], inv.at(-1)]; const h = log.filter((e) => e.type === 'hit' || e.type === 'spell' || e.type === 'shoot'); if (h.length) o.hits = h.map((e) => `${e.type === 'hit' ? e.damage : e.type}@${e.n - n0}`).join(' ');
      // Walking out of it.
      go(); states = []; const n1 = K.n; for (let k = 1; k <= 90; k++) { raw({ moveZ: 1, ...hold }); if (states.some((q) => q[1] === 'move')) { o.walkOut = k; break; } }
      // Each button on each tick.
      for (const [what, [i, want]] of Object.entries(tries)) {
        const a = []; for (let k = 1; k <= Math.min(len || 60, 60); k++) { go(); p.mana = 100; log.length = 0; states = []; const n2 = K.n; let got = null; for (let q = 1; q <= k + 60; q++) { raw(q === k ? { ...hold, ...i } : hold); const hit = want[0] === 'JUMP' ? log.find((e) => e.type === 'jump' && e.n - n2 >= k) : states.find((s) => want.includes(s[1]) && s[0] - n2 >= k); if (hit) { got = (hit.n ?? hit[0]) - n2 - k; break; } } a.push(got); } o[what] = span(a);
      }
    }
    // Two buttons inside one busy moment: does the newest win?
    const pair = (a, b, la, lb) => { fresh(); raw({ attackPressed: true }); for (let i = 0; i < 9; i++) raw(); states = []; log.length = 0; raw(a); raw(b); for (let i = 0; i < 40; i++) raw(); return `${la} then ${lb} on ticks 1 and 2 of the active frames: ${states.map((s) => s[1]).concat(log.filter((e) => e.type === 'jump').map(() => '(jump)')).join(' > ')}`; };
    out.newest = [pair({ dodgePressed: true }, { attackPressed: true }, 'dodge', 'attack'), pair({ attackPressed: true }, { dodgePressed: true }, 'attack', 'dodge'), pair({ jumpPressed: true }, { attackPressed: true }, 'jump', 'attack')];
    // How long a real finger stays down decides what comes out.
    out.pressLength = {}; for (const w of WP.WEAPON_IDS) out.pressLength[w] = [1, 4, 6, 8, 9, 10, 12, 15, 20, 30].map((h) => { fresh(w); foe('fluffmite', 1.35); log.length = 0; const n0 = K.n; for (let k = 1; k <= 80; k++) { raw({ attackPressed: k === 1, attackHeld: k <= h }); const e = log.find((q) => q.type === 'hit' || q.type === 'shoot'); if (e) return `${h}:${e.n - n0}${log.some((q) => q.type === 'chargeStart') ? 'c' : ''}`; } return `${h}:-`; }).join(' ');
    // A string of blows: the second one lands this many ticks after the first.
    out.secondBlow = [6, 14, 18, 20, 30, 35, 36, 37, 40].map((g) => { fresh(); const from = { x: p.pos.x, y: 0, z: p.pos.z + 1 }; p.takeHit(1, from); for (let k = 0; k < g; k++) raw(); return `${g}: ${p.takeHit(1, from)}`; }).join(', ');
    // A whole combo, pressing as early as allowed.
    out.combo = {}; for (const w of WP.WEAPON_IDS) { fresh(w); foe('fluffmite', 1.35); log.length = 0; const n0 = K.n; for (let k = 0; k < 150; k++) raw({ attackPressed: k % 3 === 0 }); out.combo[w] = log.filter((e) => e.type === 'hit').slice(0, 9).map((e) => `${e.damage}@${e.n - n0}`).join(' '); }
    return out;
  },

  /** What is on the screen after each press, how poses change, feet, turning and the camera. */
  view: () => {
    const { p, sim, log, fresh, foe, key, frame, settle, pts, eye, moved, r, T, ML, F } = K, out = { press: {}, pop: {}, feet: {}, turn: {}, camera: {}, shake: {} };
    const local = (k) => { const h = wb.hero, v = h.n[k].getWorldPosition(new wb.THREE.Vector3()).sub(h.root.position); return v.applyAxisAngle(new wb.THREE.Vector3(0, 1, 0), -h.yaw); };
    const act = (name, code, o = {}) => {
      fresh(o.weapon); o.setup?.(); settle(o.warm ?? 100); if (o.air) { key('Space', true); frame(); key('Space', false); for (let i = 0; i < 12; i++) frame(); }
      if (o.run) { key('KeyW', true); for (let i = 0; i < 50; i++) frame(); }
      o.before?.(); const joints = ['handL', 'handR', 'footL', 'footR', 'head'], m = eye(), base = pts(), camYaw = wb.rig.yaw; let drift = 0, first = 0, clear = 0, who = '', start = 0, mag = []; const s0 = p.state, w0 = p.weapon.id, x0 = { ...p.pos }; let was = Object.fromEntries(joints.map((k) => [k, local(k)])), pop = [0, '', 0];
      if (o.air || o.run) { /* already moving: compare with the same moment without a press */ }
      const seq = (press) => { const a = []; for (let k = 1; k <= 45; k++) { if (press && k === 1) code.forEach((c) => key(c, true)); if (press && k === 1 + (o.hold ?? 4)) code.forEach((c) => key(c, false)); frame(); const at = pts(); a.push(at); if (press) { if (!start && (p.state !== s0 || p.weapon.id !== w0 || log.some((e) => ['jump', 'dazzle'].includes(e.type)) || Math.hypot(p.vel.x, p.vel.z) > 0.01 && !o.run && !o.air)) start = k; const now = Object.fromEntries(joints.map((j) => [j, local(j)])); for (const j of joints) { const d = now[j].distanceTo(was[j]) * 100; if (d > pop[0]) pop = [d, j, k]; } was = now; } } return a; };
      if (o.air || o.run) { const a = seq(false); for (const c of ['KeyW']) key(c, false); fresh(o.weapon); o.setup?.(); settle(o.warm ?? 100); if (o.air) { key('Space', true); frame(); key('Space', false); for (let i = 0; i < 12; i++) frame(); } if (o.run) { key('KeyW', true); for (let i = 0; i < 50; i++) frame(); } log.length = 0; was = Object.fromEntries(joints.map((k) => [k, local(k)])); pop = [0, '', 0]; const b = seq(true); b.forEach((q, i) => { const [d, w] = moved(a[i], q, m); if (!first && d > 4) { first = i + 1; who = w; } if (!clear && d > 20) clear = i + 1; if (i < 6) mag.push(r(d, 0)); }); key('KeyW', false); }
      else { log.length = 0; seq(true).forEach((q, i) => { const [d, w] = moved(base, q, m); if (!first && d > 4) { first = i + 1; who = w; } if (!clear && d > 20) clear = i + 1; if (i < 6) mag.push(r(d, 0)); }); }
      code.forEach((c) => key(c, false)); out.press[name] = { startsOnFrame: start, seen4px: first, seen20px: clear, part: who, pxFirst6: mag.join(' ') }; out.pop[name] = `${r(pop[0], 0)} cm, ${pop[1]}, frame ${pop[2]}`;
    };
    for (const w of ['sword', 'claws', 'hammer', 'staff']) act(`${w} light, standing`, ['Mouse0'], { weapon: w });
    act('sword light, running', ['Mouse0'], { run: true }); act('sword charge (hold)', ['Mouse0'], { hold: 45 }); act('air slam', ['Mouse0'], { air: true });
    act('dodge, standing', ['ShiftLeft']); act('dodge, running', ['ShiftLeft'], { run: true }); act('jump, standing', ['Space']); act('jump, running', ['Space'], { run: true });
    act('run from standing', ['KeyW'], { hold: 45 }); act('swap weapon', ['KeyX']); act('lock on', ['Tab'], { setup: () => foe('fluffmite', 6) });
    ['KeyQ', 'KeyE', 'KeyR', 'KeyF'].forEach((c, i) => act(`spell: ${p.loadout[i]}`, [c], { setup: () => foe('fluffmite', 5) }));
    { fresh(); settle(); const m = eye(), b = pts(); p.takeHit(5, { x: p.pos.x, y: 0, z: p.pos.z + 1 }); const mag = []; for (let i = 0; i < 6; i++) { frame(); mag.push(r(moved(b, pts(), m)[0], 0)); } out.press['being hit'] = { pxFirst6: mag.join(' ') }; }
    // Blade blend and pose blends, watched rather than worked out.
    { fresh(); settle(); key('Mouse0', true); const a = []; for (let i = 0; i < 40; i++) { frame(); if (i === 2) key('Mouse0', false); a.push(wb.hero.swordW); } out.blend = { bladeReaches90: a.findIndex((v) => v >= 0.9) + 1, byFrame: a.map((v) => r(v)).join(' ') }; }
    // Feet: how far a planted foot travels for each metre the body travels.
    const feet = (name, steer, warm, len, face) => { fresh(); face?.(); settle(60); sim.steer = steer; for (let i = 0; i < warm; i++) frame(); let slid = 0, planted = 0, body = 0, was = pts(); for (let i = 0; i < len; i++) { frame(); const at = pts(), low = at.footL.y < at.footR.y ? 'footL' : 'footR', g = Math.min(at.footL.y, at.footR.y) - at.root.y; body += Math.hypot(at.root.x - was.root.x, at.root.z - was.root.z); if (g < 0.06 && !(was[low].y - was.root.y > 0.06)) { slid += Math.hypot(at[low].x - was[low].x, at[low].z - was[low].z); planted++; } was = at; } sim.steer = null; out.feet[name] = { body_m: r(body), plantedFootSlid_m: r(slid), plantedFrames: `${planted}/${len}`, slidPerPlantedFrame_cm: r(100 * slid / Math.max(1, planted), 1), bodyPerFrame_cm: r(100 * body / len, 1) }; };
    feet('run 8 m/s', (i) => { i.moveZ = 1; }, 40, 60); feet('walk 4 m/s', (i) => { i.moveZ = 0.5; }, 40, 60); feet('gallop 14 m/s', (i) => { i.moveZ = 1; i.gallopHeld = true; }, 40, 40);
    feet('starting to run', (i) => { i.moveZ = 1; }, 0, 10); { let k = 0; feet('stopping', (i) => { if (k++ < 40) i.moveZ = 1; }, 40, 10); }
    feet('circling a locked enemy', (i) => { const e = sim.enemies.find((q) => q.active); sim.lockTarget = e.index; const a = Math.atan2(e.pos.x - p.pos.x, e.pos.z - p.pos.z); i.moveX = Math.cos(a); i.moveZ = -Math.sin(a); }, 30, 60, () => foe('fluffmite', 4));
    for (const w of ['sword', 'claws', 'hammer']) { let k = 0; feet(`${w} combo, target 1.6 m from reach`, (i) => { k++; i.attackPressed = k % 4 === 1; }, 0, 60, () => { p.setWeapon(w); foe('fluffmite', 2.4); }); }
    // Turning.
    const turn = (deg, atk) => { fresh(); settle(40); const a = (deg * Math.PI) / 180; let s = 0, v = 0; if (atk) { const e = foe('fluffmite', Math.cos(a) * 1.5, Math.sin(a) * 1.5); sim.lockTarget = e.index; } sim.steer = (i) => { if (!atk) { i.moveX = Math.sin(a); i.moveZ = Math.cos(a); } }; if (atk) { p.yaw = p.prevYaw = 0; log.length = 0; key('Mouse0', true); frame(); key('Mouse0', false); } let hit = 0, off = 0; for (let k = atk ? 2 : 1; k < 60; k++) { frame(); if (!s && Math.abs(ML.angleDelta(p.yaw, a)) < 0.09) s = k; if (!v && Math.abs(ML.angleDelta(wb.hero.yaw, a)) < 0.09) v = k; if (!hit && log.some((e) => e.type === 'hit')) { hit = k; off = r(Math.abs(ML.angleDelta(wb.hero.yaw, a)) * 57.3, 0); } } sim.steer = null; return { facingInGame: s, facingOnScreen: v, ...(atk ? { damageOnFrame: hit, drawnFacingOffByThen_deg: off } : {}) }; };
    for (const d of [90, 180]) out.turn[`run ${d} deg`] = turn(d, false); for (const d of [60, 90, 150, 180]) out.turn[`locked swing at a target ${d} deg away`] = turn(d, true);
    // Camera.
    { fresh(); settle(60); const c0 = wb.rig.camera.position.clone(), h0 = { ...p.pos }; key('KeyW', true); let lag = 0; for (let i = 0; i < 70; i++) { frame(); } lag = Math.hypot(wb.rig.pivot.x - wb.hero.root.position.x, wb.rig.pivot.z - wb.hero.root.position.z); key('KeyW', false); let k = 0; for (; k < 90; k++) { frame(); if (Math.hypot(wb.rig.pivot.x - wb.hero.root.position.x, wb.rig.pivot.z - wb.hero.root.position.z) < 0.03 && k > 6) break; } out.camera.runLag_m = r(lag); out.camera.settlesAfterStop_frames = k + 1;
      fresh(); settle(60); key('ShiftLeft', true); frame(); key('ShiftLeft', false); let mx = 0; for (let i = 0; i < 30; i++) { frame(); mx = Math.max(mx, Math.hypot(wb.rig.pivot.x - wb.hero.root.position.x, wb.rig.pivot.z - wb.hero.root.position.z)); } out.camera.dodgeLag_m = r(mx);
      for (const d of [45, 90, 170]) { fresh(); settle(60); const a = (d * Math.PI) / 180, e = foe('fluffmite', Math.cos(a) * 5, Math.sin(a) * 5); sim.lockTarget = e.index; let half = 0, most = 0, onscreen = 0; for (let i = 1; i < 150; i++) { frame(); const left = Math.abs(ML.angleDelta(wb.rig.yaw, a)) / a; if (!half && left < 0.5) half = i; if (!most && left < 0.1) most = i; const q = K.px(new wb.THREE.Vector3(e.pos.x, e.pos.y + 0.5, e.pos.z), eye()); if (!onscreen && Math.abs(q[0]) < 900 && Math.abs(ML.angleDelta(wb.rig.yaw, a)) < 1.2) onscreen = i; } out.camera[`lock on, enemy ${d} deg away`] = { halfway: half, ninetyPercent: most, enemyOnScreen: onscreen }; } }
    // Shake: where a fixed point goes because of the blow alone.
    const jolt = (name, go) => { const run = (s) => { fresh(); settle(60); const w = [-4, -1.5, 1.5, 4].flatMap((x) => [0.2, 2].map((y) => new wb.THREE.Vector3(p.pos.x + x, p.pos.y + y, p.pos.z + 3))); wb.rig.shakeScale = s; go(); const a = []; for (let i = 0; i < 40; i++) { frame(); const m = eye(); a.push(w.map((q) => K.px(q, m))); } wb.rig.shakeScale = 1; return a; }, a = run(1), b = run(0), d = a.map((q, i) => Math.max(...q.map((c, j) => Math.hypot(c[0] - b[i][j][0], c[1] - b[i][j][1])))); out.shake[name] = { peak_px: r(Math.max(...d), 1), framesAbove2px: d.filter((q) => q > 2).length }; };
    const swing = (w, heavy, crit) => () => { p.setWeapon(w); foe('fluffmite', 1.35); p.guaranteedCrit = crit; if (heavy) p.beginMove(p.weapon.heavy, K.PL.idleIntent(), 0, true); else { key('Mouse0', true); frame(); key('Mouse0', false); } };
    jolt('sword light hit', swing('sword', false, false)); jolt('claws light hit', swing('claws', false, false)); jolt('hammer light hit', swing('hammer', false, false)); jolt('sword light critical', swing('sword', false, true)); jolt('sword heavy hit', swing('sword', true, false)); jolt('being hit', () => p.takeHit(10, { x: p.pos.x, y: 0, z: p.pos.z + 1 }));
    return out;
  },

  /** Where the weapon is drawn on the frame the damage happens. */
  contact: () => {
    const { p, sim, log, fresh, foe, key, frame, settle, r, WP, PL } = K, V = wb.THREE.Vector3, out = {};
    /** Distance from the drawn blade to the enemy's body, treated as an upright drum. Negative is inside. */
    const gap = (a, b, e, rad) => { let d = 1e9; for (let i = 0; i <= 24; i++) { const q = a.clone().lerp(b, i / 24), h = Math.hypot(q.x - e.pos.x, q.z - e.pos.z) - rad, y = Math.max(0, q.y - e.pos.y - e.def.height, e.pos.y - q.y); d = Math.min(d, h > 0 ? Math.hypot(h, y) : Math.max(h, y > 0 ? y : h)); } return d; };
    for (const w of ['sword', 'claws', 'hammer', 'staff']) for (const mv of [0, 1, 2, 'heavy']) {
      const m = mv === 'heavy' ? WP.WEAPONS[w].heavy : WP.WEAPONS[w].light[mv], reach = m.shot ? 8 : m.area ? m.area.ahead + m.area.radius : m.reach, name = `${w} ${mv === 'heavy' ? 'heavy' : `light ${mv + 1}`}`; out[name] = {};
      for (const [where, dist, deg] of [['close', 0.95, 0], ['middle', 0.5 + reach * 0.6, 0], ['furthest', 0.5 + reach - 0.04, 0], ['side', 0.5 + reach * 0.6, Math.min(80, (m.arcDeg || 120) / 2 - 6)]]) {
        fresh(w); settle(60); const a = (deg * Math.PI) / 180, e = foe('fluffmite', Math.cos(a) * dist, Math.sin(a) * dist); if (deg) p.aim = () => { p.steerYaw = 0; }; else delete p.aim; log.length = 0; let hit = 0, at = 0, first = 0, best = [1e9, 0], shot = null, tipY = 0; const n0 = K.n;
        if (mv === 'heavy') p.beginMove(p.weapon.heavy, PL.idleIntent(), 0, true); else { p.nextCombo = mv; p.comboT = 0; key('Mouse0', true); }
        let pa = null; for (let k = 1; k <= 70; k++) { frame(); if (k === 3) key('Mouse0', false); const h = wb.hero, a1 = h.base.clone(), b1 = h.tip.clone(); let d = gap(a1, b1, e, e.def.radius); const here = d; if (pa) for (let q = 1; q < 6; q++) d = Math.min(d, gap(pa[0].clone().lerp(a1, q / 6), pa[1].clone().lerp(b1, q / 6), e, e.def.radius)); pa = [a1, b1]; if (d < best[0] - 0.005 && (p.state === 'attack')) best = [d, k]; if (!first && d < 0.05 && k > 3) first = k; const s = sim.combat.shots.find((q) => q.active); if (!hit && log.some((q) => q.type === 'hit')) { hit = k; at = here; tipY = b1.y - p.pos.y; if (shot) at = shot; } if (s) shot = Math.hypot(s.pos.x - e.pos.x, s.pos.z - e.pos.z) - e.def.radius; }
        delete p.aim; out[name][where] = hit ? { damageFrame: hit, gapThatFrame_cm: r(at * 100, 0), bladeFirstTouches: first || 'never', closest_cm: r(best[0] * 100, 0), closestFrame: best[1] } : 'missed';
      }
    }
    return out;
  },

  /** Every enemy attack: timing, what the body shows, whether it touches you, and how easily you can walk away. */
  foes: () => {
    const { p, sim, log, fresh, foe, frame, settle, r, EN, RG, T, eye, px } = K, V = wb.THREE.Vector3, out = {};
    const near = (e) => { const v = K.views().byIndex[e.index]; if (!v || !v.root.visible) return null; v.root.updateMatrixWorld(true); let d = 1e9; const q = new V(); v.root.traverse((o) => { if (!o.isMesh || o.isInstancedMesh || !o.visible || o.name === 'fur') return; const a = o.geometry.getAttribute('position'); for (let i = 0; i < a.count; i += 2) { q.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld); const y = q.y - p.pos.y; if (y > -0.1 && y < 1.5) d = Math.min(d, Math.hypot(q.x - p.pos.x, q.z - p.pos.z)); } }); return d - T.HERO.radius; };
    const parts = (e, m) => { const v = K.views().byIndex[e.index], o = {}; v.root.updateMatrixWorld(true); for (const [k, q] of Object.entries(v.n)) o[k] = px(q.localToWorld(new V(0, 0.2, 0.2)), m); return o; };
    const run = (name, def, step) => {
      const a = step ? def.chain[step - 1] : def.attack, far = a.shape.kind === 'line' ? Math.min(5, a.range) : a.shape.kind === 'lob' ? 9 : a.shape.kind === 'burrow' ? 0.8 : Math.min(a.range, 2.6) * 0.9;
      const begin = () => { fresh(); const e = foe(def.id, Math.max(def.radius + 0.45, far), 0, true, def); e.def = { ...def, hp: 1e9, speed: 1e-6, poise: 1e9, evade: 0, phase: undefined, splits: undefined }; e.hp = e.poise = 1e9; settle(40); e.yaw = e.prevYaw = Math.PI; p.mercyT = -1; e.step = step; sim.lockTarget = e.index; for (let i = 0; i < 30; i++) frame(); log.length = 0; if (a.shape.kind === 'burrow') e.buried = false; e.beginAttack(); return e; };
      let e = begin(); const n0 = K.n, m = eye(), b0 = parts(e, m); let seen = 0, hit = 0, d = null, rec = 0, free = 0; const wind = []; for (let k = 1; k < 260; k++) { p.mercyT = -1; p.hp = 100; p.vel.x = p.vel.z = 0; frame(); if (!hit) { const q = parts(e, m); let mx = 0; for (const j in q) mx = Math.max(mx, Math.hypot(q[j][0] - b0[j][0], q[j][1] - b0[j][1])); wind.push(mx); if (!seen && mx > 20) seen = k; } if (!hit && log.some((q) => q.type === 'hurt' || (q.type === 'impact'))) { hit = k; d = near(e); if (!log.some((q) => q.type === 'hurt')) d = 'did not reach'; } if (!rec && e.state === 'recover') rec = k; if (rec && !free && e.state === 'chase') { free = k; break; } if (e.state === 'dead' || (hit && step < (def.chain?.length ?? 0) && e.step !== step)) { free = -k; break; } }
      // Walk sideways a quarter of a second after it starts, never dodging.
      const stroll = [0.5, 1].map((s) => { const e = begin(); let h = false, k = 0; const ax = p.pos.x, az = p.pos.z; sim.steer = (i) => { if (k > 15) { i.moveX = s; } }; for (; k < a.telegraph * 60 + 40; k++) { frame(); if (log.some((q) => q.type === 'hurt')) { h = true; break; } } sim.steer = null; return h ? 'hit' : 'safe'; });
      out[name] = { shape: a.shape.kind, damage: a.damage, windup: hit, active: 1, body20px: seen, bodyPeak_px: r(Math.max(0, ...wind), 0), bodyToHeroAtHit_cm: typeof d === 'number' ? r(d * 100, 0) : d, recoverFrom: rec, freeAgain: free > 0 ? free : 'goes into next', tuning: `${Math.round(a.telegraph * 60)} + 1 + 12 + ${Math.round(a.recover * 60)}`, strollAway: `walk ${stroll[0]}, run ${stroll[1]}` };
    };
    for (const def of Object.values(EN.ENEMIES)) { run(def.name, def, 0); (def.chain ?? []).forEach((_, i) => run(`${def.name}, follow-up ${i + 1}`, def, i + 1)); }
    for (const def of Object.values(RG.BOSSES)) { run(def.name, def, 0); def.chain.forEach((_, i) => run(`${def.name}, follow-up ${i + 1}`, def, i + 1)); const two = { ...def, ...def.phase.next }; two.chain.forEach((_, i) => run(`${def.name}, second half, follow-up ${i + 1}`, two, i + 1)); }
    return out;
  },

  /** Hit-stop, lost buttons while frozen, and whether the game is the same game at 30, 60 and 144 frames a second. */
  clock: () => {
    const { p, sim, log, fresh, foe, key, frame, settle, r, PL, F, crits } = K, out = { freeze: {}, windup: {}, whileFrozen: {}, rates: {} };
    const frozen = (name, go) => { fresh(); settle(40); go(); let hit = 0, still = 0, camMoved = 0, shader = 0; for (let k = 0; k < 90; k++) { const t0 = sim.time, y0 = wb.rig.yaw; wb.input.mx += 10; frame(); const f = sim.time === t0; if (log.some((e) => ['hit', 'hurt', 'blocked'].includes(e.type))) hit++; if (hit && f) { still++; if (wb.rig.yaw !== y0) camMoved++; } if (hit > 25) break; } out.freeze[name] = `${still} frames with nothing simulated; camera still turned in ${camMoved} of them`; };
    const sw = (w, c, heavy) => () => { p.setWeapon(w); foe('fluffmite', 1.35); log.length = 0; p.guaranteedCrit = c; if (heavy) p.beginMove(p.weapon.heavy, PL.idleIntent(), 0, true); else { key('Mouse0', true); frame(); key('Mouse0', false); } };
    frozen('sword light', sw('sword', false)); frozen('sword critical', sw('sword', true)); frozen('sword heavy', sw('sword', false, true)); frozen('claws heavy (5 hits)', sw('claws', false, true)); frozen('hammer light', sw('hammer', false)); frozen('being hit', () => { const e = foe('fluffmite', 1.35); e.beginAttack(); });
    // Does hitting one enemy hold up everybody else's attack?
    for (const w of ['none', 'sword', 'claws', 'hammer']) for (const c of w === 'none' ? [false] : [false, true]) { const got = []; for (let s = 0; s < 6; s++) { fresh(w === 'none' ? 'sword' : w); settle(40); const a = foe('fluffmite', 1.35), b = foe('silkblade', 1.6, 1.8); if (c) { let q = 11 + s * 101; sim.rng.next = () => ((q = (q * 48271) % 2147483647) / 2147483647); } sim.steer = (i) => { if (w !== 'none') i.attackPressed = Math.floor(K.n) % 3 === 0; }; sim.lockTarget = a.index; for (let i = 0; i < 30 + s * 3; i++) frame(); b.yaw = Math.atan2(p.pos.x - b.pos.x, p.pos.z - b.pos.z); log.length = 0; p.mercyT = -1; b.beginAttack(); const n0 = K.n; for (let k = 0; k < 120; k++) { frame(); const e = log.find((q) => q.type === 'impact'); if (e) { got.push(K.n - n0); break; } } sim.steer = null; } out.windup[`${w}${c ? ', criticals on' : ''}`] = got.join(' '); }
    // Buttons while frozen.
    const during = (name, codes, want) => { fresh(); settle(40); foe('fluffmite', 1.35); key('Mouse0', true); frame(); key('Mouse0', false); for (let k = 0; k < 40; k++) { frame(); if (log.some((e) => e.type === 'hit')) break; } log.length = 0; const n0 = K.n; const seen = []; let was = p.state, wasT = p.stateT; for (const c of codes) { key(c, true); } frame(); for (const c of codes) key(c, false); for (let k = 0; k < 45; k++) { frame(); if (p.state !== was || p.stateT < wasT) seen.push(`${p.state}@${K.n - n0}`); was = p.state; wasT = p.stateT; } out.whileFrozen[name] = seen.join(' ') || 'nothing'; };
    during('dodge tapped', ['ShiftLeft']); during('jump tapped', ['Space']); during('attack tapped', ['Mouse0']); during('dodge and attack together', ['Mouse0', 'ShiftLeft']);
    // One script of presses, in real milliseconds, at three frame rates.
    const script = [[300, 'Mouse0', 60], [560, 'Mouse0', 60], [820, 'Mouse0', 60], [1500, 'ShiftLeft', 50], [2050, 'Mouse0', 60], [2700, 'Space', 80], [2950, 'Mouse0', 50], [3900, 'Mouse0', 60], [4133, 'Mouse0', 60], [4500, 'ShiftLeft', 40]];
    for (const fps of [30, 60, 144]) { fresh(); settle(40); wb.loop.reset(); foe('silkblade', 1.6); const e = foe('fluffmite', 1.35, 1.2); log.length = 0; let ms = 0, dup = 0, all = 0, last = null; const t0 = sim.time, ev = script.flatMap(([t, c, h]) => [[t, c, true], [t + h, c, false]]).sort((a, b) => a[0] - b[0]); const wall = []; while (ms < 5600) { const d = 1000 / fps; while (ev.length && ev[0][0] <= ms) { const [, c, dn] = ev.shift(); key(c, dn); } const c0 = log.length; ms += d; frame(d); for (const q of log.slice(c0)) if (['hit', 'dodge', 'jump', 'slamLand'].includes(q.type)) wall.push(`${q.type}@${Math.round(ms)}`); if (p.state === 'attack') { const h = wb.hero, a = h.n.handR.getWorldPosition(new wb.THREE.Vector3()).sub(h.root.position).applyAxisAngle(new wb.THREE.Vector3(0, 1, 0), -h.yaw); if (last) { all++; if (a.distanceTo(last) < 2e-3) dup++; } last = a; } else last = null; } out.rates[fps] = { events_ms: wall.join(' '), attackFramesWithNoNewPose: `${dup} of ${all}` }; }
    // Script cost of a frame with eight enemies awake. No drawing.
    { fresh(); for (let i = 0; i < 8; i++) { const e = foe(['fluffmite', 'dartmoth', 'puffspitter', 'kettleback'][i % 4], 5, i - 4, false); } p.maxHp = 1e6; p.hp = 1e6; settle(60); const a = []; for (let i = 0; i < 400; i++) { if (i % 20 === 0) key('Mouse0', true); if (i % 20 === 3) key('Mouse0', false); const t = performance.now(); frame(); a.push(performance.now() - t); } a.sort((x, y) => x - y); p.maxHp = 100; out.scriptCost_ms = { median: r(a[200]), p95: r(a[380]), worst: r(a[399]) }; }
    return out;
  },

  /** Players who do one thing. A hard game should beat all of them. */
  bots: (only) => {
    const { p, sim, log, fresh, raw, r, RG, EN } = K, out = {}, yawOf = (x, z) => Math.atan2(x, z);
    const fight = (mode, make, seed, weapon) => { fresh(weapon); let s = seed * 7919 + 1; sim.rng.next = () => ((s = (s * 48271) % 2147483647) / 2147483647); p.hp = p.maxHp = 100; const es = make(); log.length = 0; const left = () => es.filter((e) => e.targetable && !e.yielded); let k = 0; for (; k < 60 * 120 && p.alive && left().length; k++) { const e = left().sort((a, b) => Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z) - Math.hypot(b.pos.x - p.pos.x, b.pos.z - p.pos.z))[0], dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z, d = Math.hypot(dx, dz), i = { camYaw: yawOf(dx, dz) }; if (d - e.def.radius > (weapon === 'staff' ? 7 : 1)) { i.moveX = dx / d; i.moveZ = dz / d; }
        if (mode === 'mash attack') i.attackPressed = k % 4 === 0; else if (mode === 'mash dodge, attack between') { i.dodgePressed = k % 54 === 0; i.attackPressed = k % 54 === 28; i.moveX = -dz / d + dx / d * 0.6; i.moveZ = dx / d + dz / d * 0.6; } else if (mode === 'hold attack') { i.attackHeld = k % 42 < 38; i.attackPressed = k % 42 === 0; }
        raw(i); } return { win: !left().length && p.alive, secs: k / 60, hp: Math.round(p.hp), hurt: log.filter((q) => q.type === 'hurt').length }; };
    const kinds = { Sable: () => { const e = sim.spawn({ type: 'silkblade', x: 0, z: 7 }, p.pos.x, p.pos.z, -1, true); e.become(RG.BOSSES.sable); return [e]; }, 'The Ship\'s Boiler': () => { const e = sim.spawn({ type: 'kettleback', x: 0, z: 8 }, p.pos.x, p.pos.z, -1, true); e.become(RG.BOSSES.boiler); return [e]; }, Silkblade: () => [sim.spawn({ type: 'silkblade', x: 0, z: 7 }, p.pos.x, p.pos.z, -1, true)], '4 Fluffmites and a Dartmoth': () => [0, 1, 2, 3, 4].map((i) => sim.spawn({ type: i < 4 ? 'fluffmite' : 'dartmoth', x: i * 1.5 - 3, z: 7 }, p.pos.x, p.pos.z, -1, true)) };
    for (const [who, make] of Object.entries(kinds).filter((_, i) => only === undefined || i === only)) for (const mode of ['mash attack', 'hold attack', 'mash dodge, attack between']) for (const w of ['sword', 'claws', 'hammer', 'staff']) { const a = Array.from({ length: 10 }, (_, s) => fight(mode, make, s + 1, w)), v = a.filter((q) => q.win); (out[who] ??= {})[`${mode}, ${w}`] = `${v.length}/10 wins${v.length ? `, ${r(v.reduce((q, e) => q + e.secs, 0) / v.length, 0)} s, ${r(v.reduce((q, e) => q + e.hp, 0) / v.length, 0)} health left` : ''}, hit ${r(a.reduce((q, e) => q + e.hurt, 0) / 10, 1)} times`; }
    return out;
  },

  /** Sets up one moment for a picture: the frame the damage lands. */
  still: (which) => {
    const { p, log, fresh, foe, key, frame, settle, PL, WP } = K, [w, mv] = [['sword', 0], ['sword', 2], ['sword', 'heavy'], ['hammer', 'heavy'], ['claws', 2], ['hammer', 0]][which], m = mv === 'heavy' ? WP.WEAPONS[w].heavy : WP.WEAPONS[w].light[mv], dist = 0.5 + 0.6 * (m.area ? m.area.ahead + m.area.radius : m.reach); document.querySelector('#hud').style.visibility = 'hidden';
    fresh(w); settle(60); foe('fluffmite', dist); for (let i = 0; i < 40; i++) frame(); log.length = 0; if (mv === 'heavy') p.beginMove(p.weapon.heavy, PL.idleIntent(), 0, true); else { p.nextCombo = mv; p.comboT = 0; key('Mouse0', true); }
    let k = 1; for (; k < 70; k++) { frame(); if (k === 3) key('Mouse0', false); if (log.some((e) => e.type === 'hit')) break; }
    delete wb.renderer.render; if (!wb.renderer.render) wb.renderer.render = K.draw; const g = wb.sim.terrain.heightAt(p.pos.x, p.pos.z);
    wb.step(0.01, (c) => { c.clearViewOffset(); c.fov = 38; c.position.set(p.pos.x - 6, g + 1.5, p.pos.z + 1.2); c.lookAt(p.pos.x, g + 0.95, p.pos.z + 1.2); c.updateProjectionMatrix(); c.updateMatrixWorld(); });
    return `${w} ${mv} damage frame ${k}, enemy at ${dist.toFixed(2)} m`;
  },

  /** When each recording actually starts to be heard. */
  sound: async () => {
    const cuts = (await import(/* @vite-ignore */ '/src/audio/rec/sprite.json')).default, a = wb.audio; a.unlock(); for (let i = 0; i < 200 && !a.rec?.ready; i++) await new Promise((r) => setTimeout(r, 50));
    const s = a.rec.sheet, d = s.getChannelData(0), sr = s.sampleRate, out = { baseLatency_ms: Math.round(a.ctx.baseLatency * 1e4) / 10 };
    for (const c of ['swing', 'heave', 'cut', 'thud', 'clang', 'lid', 'steel', 'ring', 'chime', 'land', 'lint', 'strap', 'cloth', 'roll', 'wings', 'twist', 'pop', 'stones', 'crack', 'boom', 'drum']) out[c] = cuts[c].map(([t, len]) => { const from = Math.max(0, Math.floor((t + a.rec.slip) * sr)), to = from + Math.floor(len * sr); let top = 0; for (let i = from; i < to; i++) top = Math.max(top, Math.abs(d[i])); let on = from; while (on < to && Math.abs(d[on]) < top * 0.25) on++; let pk = from; while (pk < to && Math.abs(d[pk]) < top * 0.98) pk++; return `${Math.round(((on - from) / sr) * 1000)}/${Math.round(((pk - from) / sr) * 1000)}ms of ${Math.round(len * 1000)}`; }).join('  ');
    return out;
  },
};

(async () => {
  const { createServer } = await import('vite'), root = path.resolve(__dirname, '../..');
  const server = await createServer({ root, logLevel: 'error', server: { port: 0, hmr: false, watch: null }, cacheDir: path.join(require('os').tmpdir(), `vite-combat-${part}${only ?? ''}`) }); await server.listen();
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] }), p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  p.on('pageerror', (e) => console.error('PAGE', e.message)); await p.goto(`http://localhost:${server.httpServer.address().port}/#debug,plain`); await p.waitForFunction('window.wb', null, { timeout: 90000 });
  console.error(part, JSON.stringify(await p.evaluate(kit))); const v = await p.evaluate(PARTS[part], only && +only); if (part === 'still') await p.screenshot({ path: out, clip: { x: 480, y: 200, width: 960, height: 720 }, timeout: 60000 }); const s = JSON.stringify(v, null, 1); if (out && part !== 'still') fs.writeFileSync(out, s); else console.log(s);
  await b.close(); await server.close(); process.exit(0);
})().catch((e) => { console.error('FAILED', part, e.message.slice(0, 900)); process.exit(1); });
