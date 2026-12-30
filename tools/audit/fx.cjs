/**
 * Looks at the fight's effects, one frame at a time, always from the same start and the same dice.
 *   node tools/audit/fx.cjs sheet <moment> <out.jpg> [cam] [quality]        a contact sheet of the frames that matter
 *   node tools/audit/fx.cjs slow <moment> <out.jpg> [cam] [quality]         every quarter frame round the contact, as at 25% speed
 *   node tools/audit/fx.cjs shot <moment>:<frame>[:cam[:candles]],... <out folder> [WxH] [quality] [off]
 *   node tools/audit/fx.cjs flash                                           how much of the screen the effects make brighter, and the most in one second
 *   node tools/audit/fx.cjs cost [moment:frame] [quality]                   what each effect adds to one frame, as a share of it
 * cam: eye (the player's), side, low, near. off: the same picture with no effects.
 */
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'); const [part, a1, a2, a3, a4, a5] = process.argv.slice(2);
const range = (a, b, s = 1) => Array.from({ length: Math.floor((b - a) / s) + 1 }, (_, i) => a + i * s);
const all = (hits, end) => { const o = new Set(range(4, end, 5)); for (const h of hits) for (const d of [-16, -10, -6, -4, -3, -2, -1, 0, 1, 2, 4, 7]) o.add(h + d); return [...o].filter((f) => f > 0).sort((a, b) => a - b); };
const MOMENTS = {
  knock: { far: 2.6, foe: 'Knock', press: { 31: 'parry' }, at: [6, 12, 18, 20, 24, 30, 32, 33, 34, 35, 36, 37, 38, 40, 42, 45, 50, 60, 90, 150], hit: 34 },
  clean: { far: 2.6, foe: 'Knock', press: { 27: 'parry' }, at: [6, 12, 18, 20, 24, 30, 32, 33, 34, 35, 36, 37, 38, 40, 42, 45, 50, 60, 90, 150], hit: 34 },
  falseknock: { far: 2.6, foe: 'False Knock', press: { 55: 'parry' }, at: all([34, 58], 90), hit: 58 },
  floor: { far: 5.6, foe: 'Knock', at: [30, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 43, 46, 50, 56, 66, 90, 130, 200, 300], hit: 37 },
  twostep: { far: 2.6, foe: 'Two-Step', press: { 27: 'parry', 45: 'parry' }, at: [8, 14, 17, 22, 27, 29, 30, 31, 32, 34, 38, 40, 44, 46, 47, 48, 49, 50, 52, 55, 60, 70, 100, 160, 220], hit: 48 },
  through: { far: 5.6, foe: 'Two-Step', at: [22, 25, 26, 27, 28, 29, 30, 31, 32, 33, 35, 38, 42, 44, 45, 46, 47, 48, 49, 50, 52, 55, 58, 62, 70], hit: 30 },
  walk: { far: 4, foe: 'Long Walk', press: { 27: 'parry', 43: 'parry', 59: 'parry', 85: 'parry' }, at: [6, 14, 20, 24, 27, 29, 30, 31, 34, 40, 43, 45, 46, 47, 50, 55, 59, 61, 62, 63, 66, 70, 74, 78, 82, 84, 86, 87, 88, 89, 92, 97, 104, 114, 130], hit: 88 },
  sweep: { far: 2.4, foe: 'Low Sweep', press: { 31: 'jump' }, at: all([40], 90), hit: 40 }, swept: { far: 2.4, foe: 'Low Sweep', at: all([40], 70), hit: 40 },
  shoulder: { far: 1.7, foe: 'Shoulder', press: { 25: 'parry' }, at: all([28], 70), hit: 28 },
  snuff: { far: 2.4, foe: 'Snuff', press: { 47: 'dodge' }, x: 1, at: all([52], 110), hit: 52 }, snuffed: { far: 2.4, foe: 'Snuff', at: all([52], 80), hit: 52 },
  drop: { far: 3.2, foe: 'Bell Drop', press: { 50: 'dodge', 78: 'jump' }, z: -1, at: all([56, 84], 130), hit: 56 },
  swat: { far: 2, foe: 'Swat', press: { 25: 'parry' }, at: all([28], 60), hit: 28 },
  hit: { far: 2.6, foe: 'Knock', at: [32, 33, 34, 35, 36, 37, 38, 40, 42, 45, 50, 60, 80, 120, 200], hit: 34 }, guard: { far: 2.6, foe: 'Knock', press: { 18: 'parry' }, at: [32, 33, 34, 35, 36, 37, 38, 40, 42, 45, 50, 60, 80, 120, 200], hit: 34 },
  light: { far: 2.1, press: { 1: 'attack', 15: 'attack', 29: 'attack' }, at: [5, 6, 7, 8, 9, 10, 11, 12, 14, 18, 21, 22, 23, 24, 25, 26, 28, 34, 36, 38, 40, 41, 42, 43, 44, 46, 50, 58, 80, 140], hit: 8 },
  heavy: { far: 2.1, press: { 1: 'attack', 15: 'attack', 29: 'attack' }, at: [30, 32, 34, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 48, 52, 58, 70, 100, 200], hit: 40 },
  air: { far: 6, press: { 1: 'attack', 15: 'attack', 29: 'attack' }, at: [6, 7, 8, 9, 10, 11, 12, 14, 16, 20, 21, 22, 23, 24, 26, 30, 37, 38, 39, 40, 41, 42, 43, 44, 46, 48, 52, 58, 70, 100], hit: 40 },
  dodge: { far: 3, foe: 'Knock', press: { 27: 'dodge' }, x: 1, at: range(26, 45), hit: 34 },
  quiet: { far: 2.8, at: [60], hit: 60 },
};
const kit = ({ m, cam, lit = 6, off, calm }) => {
  const L = lab, d = L.duel, w = d.wick, k = d.keeper; L.held = true; document.querySelector('#menu').classList.remove('on'); document.querySelector('#hud').style.display = 'none'; let s = 7; Math.random = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  window.real ??= L.renderer.render.bind(L.renderer); window.eye0 ??= L.eye.update.bind(L.eye); L.renderer.render = () => {}; L.settings.calm = !!calm; L.settings.shake = 1; L.apply(); L.fx.clear();
  L.eye.update = (...a) => { eye0(...a); if (cam === 'eye') return; const c = L.eye.camera, x = (w.x + k.x) / 2, z = (w.z + k.z) / 2, [p, q] = { side: [[x + 4.3, 1.35, z - 0.7], [x, 1.0, z]], low: [[x - 2.3, 0.62, z - 3.4], [x + 0.2, 1.2, z + 0.4]], near: [[x + 1.9, 1.15, z - 1.1], [x, 0.95, z]] }[cam]; c.position.set(...p); c.lookAt(...q); };
  L.begin(); k.still = true; w.place(0, -m.far / 2, 0); k.place(0, m.far / 2, Math.PI); k.vx = k.vz = 0; L.view.wick.tick(true); L.view.keeper.tick(true); L.eye.snap(d); L.court.candles.set(lit); if (off) for (const [, f] of L.fx.switches) f(false);
  for (let i = 0; i < 70; i++) { L.step(1); L.draw(1, 1 / 60); } if (m.foe) k.strike(d, m.foe); let f = 0;
  // hold: leave the last frame undrawn, so the pictures inside it come in the order a screen would show them.
  window.K = { to(n, hold) { while (f < n) { f++; L.step(1, m.press?.[f] ? [m.press[f]] : [], ...(m.press?.[f] === 'dodge' ? [m.x ?? 0, m.z ?? 0] : [0, 0])); if (!hold || f < n) L.draw(1, 1 / 60); } }, show(alpha = 1, dt = 0) { L.renderer.render = real; L.draw(alpha, dt); L.renderer.render = () => {}; return L.renderer.domElement; } };
};
const RUN = {
  sheet: async ({ at, sub, cols }) => { const W = 480, H = 300, n = at.length * sub, C = document.createElement('canvas'); C.width = cols * W; C.height = Math.ceil(n / cols) * H; const g = C.getContext('2d'); g.font = '16px sans-serif'; let i = 0; for (const f of at) { K.to(f, sub > 1); for (let q = 1; q <= sub; q++) { const v = K.show(q / sub, sub > 1 ? 1 / 60 / sub : 0), x = (i % cols) * W, y = Math.floor(i / cols) * H; g.drawImage(v, x, y, W, H); g.fillStyle = '#fff'; g.fillText(String(f - 1 + q / sub), x + 8, y + 20); i++; } } return C.toDataURL('image/jpeg', 0.88); },
  shot: ({ f }) => { K.to(f); return K.show(1).toDataURL('image/png'); },
  // One still frame, drawn with and without each effect in turn. Drawing and reading back, so the clock stops when the pixels are done.
  cost: async ({ f, each }) => { K.to(f); const L = lab, gl = L.renderer.getContext(), px = new Uint8Array(4), once = () => { const t = performance.now(); K.show(1); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return performance.now() - t; }, mid = (a) => [...a].sort((x, y) => x - y)[a.length >> 1]; for (let i = 0; i < 4; i++) once(); const all = L.fx.switches, base = [], out = [], list = [['nothing at all (how far off these readings can be)', () => {}], ...all, ['all of them together', (v) => { for (const [, s] of all) s(v); }]], got = list.map(() => []);
    for (let k = 0; k < each; k++) for (const [i, [, set]] of list.entries()) { const flip = (k + i) % 2; let a, b; if (flip) { a = once(); set(false); b = once(); set(true); } else { set(false); b = once(); set(true); a = once(); } base.push(a); got[i].push(a - b); await new Promise((r) => setTimeout(r, 0)); } const whole = mid(base); list.forEach(([n], i) => out.push([n, mid(got[i]) / whole, mid(got[i])])); return { whole, out }; },
  // Relative luminance before and after, the way the web's flashing rules measure it: a tenth brighter, where the darker of the two is under 0.8.
  flash: ({ from, to }) => { const off = window.dark; window.dark = null;  const c = document.createElement('canvas'); c.width = 320; c.height = 180; const g = c.getContext('2d', { willReadFrequently: true }), lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }, lum = () => { g.drawImage(K.show(1), 0, 0, 320, 180); const p = g.getImageData(0, 0, 320, 180).data, o = new Float32Array(57600); for (let i = 0; i < o.length; i++) o[i] = 0.2126 * lin(p[i * 4]) + 0.7152 * lin(p[i * 4 + 1]) + 0.0722 * lin(p[i * 4 + 2]); return o; }; const got = []; for (let f = from + 1; f <= to; f++) { K.to(f); got.push(lum()); } if (!off) { window.dark = got; return null; } let worst = 0, at = 0; got.forEach((n, j) => { let k = 0; const base = off[j]; for (let i = 0; i < n.length; i++) if (n[i] - base[i] >= 0.1 && base[i] < 0.8) k++; if (k > worst) { worst = k; at = from + 1 + j; } }); return [worst / 57600, at]; },
};
(async () => {
  const root = path.resolve(__dirname, '../..'), { createServer } = await import(path.join(root, 'node_modules/vite/dist/node/index.js')), srv = await createServer({ root, logLevel: 'error', server: { port: 0, hmr: false, watch: null } }); await srv.listen();
  const shot = part === 'shot', q = (part === 'cost' ? a2 : a4) ?? 'medium', [W, H] = shot ? (a3 ?? '1280x800').split('x').map(Number) : part === 'flash' || part === 'cost' ? [640, 360] : [640, 400];
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: W, height: H } }), errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => /error|warning/.test(m.type()) && !/GPU stall|GL Driver/.test(m.text()) && errs.push(m.text().slice(0, 1500)));
  await p.addInitScript((v) => { try { localStorage.setItem('whiskerbound-room', JSON.stringify({ quality: v })); } catch { /* */ } }, q); await p.goto(`http://localhost:${srv.httpServer.address().port}/combat.html`); await p.waitForFunction("window.lab || /did not load/.test(document.querySelector('#menu')?.textContent)", null, { timeout: 40000 }); if (!(await p.evaluate(() => !!window.lab))) { console.log('NOT UP', errs.slice(0, 4), await p.textContent('#menu')); process.exit(1); }
  const save = (f, u) => { fs.mkdirSync(path.dirname(path.resolve(f)), { recursive: true }); fs.writeFileSync(f, Buffer.from(u.split(',')[1], 'base64')); };
  if (part === 'sheet' || part === 'slow') { const m = MOMENTS[a1]; await p.evaluate(kit, { m, cam: a3 ?? 'eye' }); save(a2, await p.evaluate(RUN.sheet, part === 'slow' ? { at: range(m.hit - 2, m.hit + 6), sub: 4, cols: 6 } : { at: m.at, sub: 1, cols: 5 })); }
  else if (shot) for (const s of a1.split(',')) { const [m, f, cam = 'eye', lit = '6'] = s.split(':'); await p.evaluate(kit, { m: MOMENTS[m], cam, lit: Number(lit), off: a5 === 'off' }); save(path.join(a2, `${m}-${f}-${cam}${a5 === 'off' ? '-off' : ''}.png`), await p.evaluate(RUN.shot, { f: Number(f) })); }
  else if (part === 'cost') { const [m, f] = (a1 ?? 'twostep:51').split(':'); await p.evaluate(kit, { m: MOMENTS[m], cam: 'eye', lit: 24 }); const r = await p.evaluate(RUN.cost, { f: Number(f), each: 15 }); console.log(`${m}, frame ${f}, ${q}: whole frame ${r.whole.toFixed(0)} ms in software`); for (const [n, k, ms] of r.out) console.log(`${(k * 100).toFixed(1).padStart(6)}%  ${ms.toFixed(1).padStart(6)} ms  ${n}`); }
  else for (const [n, m, from, to] of [['sharp parry', 'knock', 32, 44], ['clean parry', 'clean', 32, 44], ['last parry of a string', 'twostep', 46, 60], ['heavy hit', 'heavy', 38, 50], ['blow on the floor', 'floor', 35, 46], ['landing and its wave', 'drop', 54, 70], ['hit taken', 'hit', 32, 44]]) for (const calm of [false, true]) { await p.evaluate(kit, { m: MOMENTS[m], cam: 'eye', calm, off: true }); await p.evaluate(RUN.flash, { from, to }); await p.evaluate(kit, { m: MOMENTS[m], cam: 'eye', calm }); const [k, at] = await p.evaluate(RUN.flash, { from, to }); console.log(`${n}${calm ? ', reduced' : ''}: at most ${(k * 100).toFixed(2)}% of the screen gets a tenth brighter, on frame ${at}`); }
  if (errs.length) { console.log('PROBLEMS', [...new Set(errs)].slice(0, 6).join('\n')); process.exitCode = 1; } await b.close(); await srv.close();
})();
