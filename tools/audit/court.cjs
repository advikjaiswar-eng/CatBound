/**
 * Checks on the Court of the First Lantern. Each part stands alone, so they can run side by side.
 *   node tools/audit/court.cjs candles | timing | edges <out.jpg> | gauge [low|medium|high] [WxH] | smooth <out folder>
 */
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'); const [part, a1, a2] = process.argv.slice(2);
const SIZE = { candles: [320, 180], timing: [320, 180], edges: [640, 360], gauge: (a2 ?? '1280x720').split('x').map(Number), smooth: [1280, 720] }[part];
const RUN = {
  candles: () => {
    const L = lab, d = L.duel, w = d.wick, k = d.keeper, c = L.court.candles, out = [], t = (n, p = []) => { for (let i = 0; i < n; i++) { L.step(1, i ? [] : p); L.draw(1, 1 / 60); } }, set = () => { w.place(0, -1.3, 0); k.place(0, 1.3, Math.PI); k.vx = k.vz = 0; }; L.renderer.render = () => {};
    L.begin(); k.still = true; k.slow = 1; out.push(['a new fight starts dark', c.count === 0]); let want = 0; for (let i = 0; i < 26; i++) { set(); w.hp = 100; k.strike(d, 'Knock'); t(30); t(80, ['parry']); want = Math.min(24, want + 1); if (c.count !== want) { out.push([`parry ${i + 1} should leave ${want} lit, not ${c.count}`, false]); break; } } out.push(['24 sharp parries light all 24, and more change nothing', c.count === 24]); out.push(['the court is fully gold', L.air.uWarm.value > 0.9, L.air.uWarm.value.toFixed(2)]);
    set(); w.hp = 100; k.strike(d, 'Knock'); t(110); out.push(['a hit blows out two', c.count === 22, c.count]); set(); w.hp = 100; w.f = 0; k.strike(d, 'Knock'); t(16); t(94, ['parry']); out.push(['a guard changes nothing', c.count === 22, c.count]);
    // How bright each candle gets as it catches, with and without the flash.
    const peak = (calm) => { L.settings.calm = calm; L.apply(); L.begin(); t(2); c.light(0); const i = c.lit.indexOf(true); let hi = 0; for (let j = 0; j < 60; j++) { t(1); hi = Math.max(hi, c.strip.image.data[i * 4]); } return hi; }; const a = peak(false), b = peak(true); out.push(['reduced flashes: no leap when a candle catches', b <= 1.001 && a > 1.1, `${a.toFixed(2)} against ${b.toFixed(2)}`]);
    const flick = (calm) => { L.settings.calm = calm; L.apply(); c.set(24); let lo = 9, hi = 0; for (let j = 0; j < 180; j++) { t(1); const v = c.strip.image.data[0]; lo = Math.min(lo, v); hi = Math.max(hi, v); } return hi - lo; }; out.push(['reduced flashes: candles burn steadily', flick(true) < 0.001 && flick(false) > 0.02]); L.begin(); out.push(['starting over puts them all out', c.count === 0]); return out;
  },
  timing: () => {
    const L = lab, d = L.duel, w = d.wick, k = d.keeper, B = L.beat, real = L.renderer.render.bind(L.renderer), fxH = L.fx.handle.bind(L.fx), fxU = L.fx.update.bind(L.fx), fxT = L.fx.tick.bind(L.fx), out = [], log = [];
    const see = L.panel.handle.bind(L.panel); L.panel.handle = (e) => { if (e.type === 'blow' || e.type === 'cut') log.push(`${d.t - t0}:${e.type}:${e.ruling ?? e.damage ?? ''}`); see(e); }; let t0 = 0;
    const PRESS = [[31, 'parry'], [70, 'attack'], [84, 'attack'], [147, 'parry'], [165, 'parry']];
    const go = (fps, effects, pixels) => {
      log.length = 0; L.renderer.render = pixels ? real : () => {}; L.fx.handle = effects ? fxH : () => {}; L.fx.update = effects ? fxU : () => {}; L.fx.tick = effects ? fxT : () => {}; L.begin(); k.still = true; k.slow = 1; w.place(0, -1.2, 0); k.place(0, 1.2, Math.PI); k.vx = k.vz = 0; w.hp = 100; B.rest(); B.clear(); B.advance(0); t0 = d.t; const n = Math.round(fps * 4.2), sent = new Set(); let struck = 0;
      const inner = d.tick.bind(d); d.tick = (i) => { const f = d.t - t0; if (f === 0 && struck === 0) { struck = 1; w.place(0, -1.2, 0); k.place(0, 1.2, Math.PI); k.strike(d, 'Knock'); } if (f === 120 && struck === 1) { struck = 2; w.place(0, -1.2, 0); k.place(0, 1.2, Math.PI); k.strike(d, 'Two-Step'); } inner(i); };
      for (let i = 1; i <= n; i++) { const now = (i * 1000) / fps; for (const [f, a] of PRESS) if (!sent.has(f) && now >= ((f + 0.4) * 1000) / 60) { sent.add(f); B.press(a, ((f + 0.4) * 1000) / 60); } B.advance(now); L.draw(B.alpha, 1 / fps); } d.tick = inner; return log.join(' ');
    };
    const base = go(60, true, false); out.push(['blows were seen', base.split(' ').length >= 4, base]); for (const fps of [30, 60, 144]) for (const fx of [true, false]) { const s = go(fps, fx, false); out.push([`${fps} FPS, effects ${fx ? 'on' : 'off'}`, s === base, s === base ? 'same frames' : s]); }
    const drawn = go(30, true, true); out.push(['30 FPS with every pixel really drawn', drawn === base, drawn === base ? 'same frames' : drawn]); return out;
  },
  edges: () => {
    const L = lab, d = L.duel, w = d.wick, k = d.keeper, real = L.renderer.render.bind(L.renderer), C = document.createElement('canvas'), W = 480, H = 270; C.width = W * 4; C.height = H * 4; const g = C.getContext('2d'); document.querySelector('#hud').style.display = 'none';
    for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, s = Math.sin(a), c = Math.cos(a); L.renderer.render = () => {}; L.begin(); k.still = true; k.slow = 1; w.place(s * 8.9, c * 8.9, a + Math.PI); k.place(s * 6.2, c * 6.2, a); k.vx = k.vz = 0; L.view.wick.tick(true); L.view.keeper.tick(true); L.eye.snap(d); for (let j = 0; j < 40; j++) { L.step(1); L.draw(1, 1 / 60); } L.renderer.render = real; L.draw(1, 0); g.drawImage(L.renderer.domElement, (i % 4) * W, Math.floor(i / 4) * H, W, H); }
    return C.toDataURL('image/jpeg', 0.85);
  },
};
(async () => {
  const root = path.resolve(__dirname, '../..'), { createServer } = await import(path.join(root, 'node_modules/vite/dist/node/index.js')), srv = await createServer({ root, logLevel: 'error', server: { port: 0, hmr: false, watch: null } }); await srv.listen();
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), errs = [], open = async (q) => { const p = await b.newPage({ viewport: { width: SIZE[0], height: SIZE[1] } }); p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text().slice(0, 400))); await p.addInitScript((v) => { try { localStorage.setItem('whiskerbound-room', JSON.stringify({ quality: v, story: false, film: false })); } catch { /* */ } }, q); await p.goto(`http://localhost:${srv.httpServer.address().port}/combat.html`); await p.waitForFunction('window.lab', null, { timeout: 30000 }); return p; };
  const p = await open(part === 'gauge' ? a1 ?? 'medium' : part === 'edges' ? 'medium' : 'low');
  if (part === 'gauge') { await p.click('.time'); await p.waitForFunction("document.querySelector('.reading pre') || /Could not/.test(document.querySelector('.reading').textContent)", null, { timeout: 280000 }); console.log(await p.textContent('.reading')); if (process.argv[5]) await p.screenshot({ path: process.argv[5] }); }
  else { await p.evaluate(() => { lab.held = true; document.querySelector('#menu').classList.remove('on'); }); const v = await p.evaluate(RUN[part]); if (part === 'edges') fs.writeFileSync(a1, Buffer.from(v.split(',')[1], 'base64')); else for (const [n, ok, x = ''] of v) { console.log(ok ? 'ok  ' : 'FAIL', n, x); if (!ok) process.exitCode = 1; } }
  if (errs.length) { console.log('ERRORS', [...new Set(errs)].slice(0, 5)); process.exitCode = 1; } await b.close(); await srv.close();
})();
