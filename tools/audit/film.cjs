/**
 * Contact sheets of scenes: `npx vite build && node tools/audit/film.cjs <out> film 2,5,9` for the opening at those seconds,
 * or `node tools/audit/film.cjs <out> <region>:<step>[:flags] [lines]` to start that step and photograph every line of its scene. A third argument is page script to run instead of walking up to somebody.
 */
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const out = path.resolve(process.argv[2]), what = process.argv[3], arg = process.argv[4], root = path.resolve(__dirname, '../../dist'); fs.mkdirSync(out, { recursive: true });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm' };
const server = http.createServer((q, r) => { const f = path.join(root, q.url.split(/[?#]/)[0] === '/' ? 'index.html' : decodeURIComponent(q.url.split(/[?#]/)[0])); if (!f.startsWith(root) || !fs.existsSync(f)) { r.writeHead(404).end(); return; } r.writeHead(200, { 'content-type': types[path.extname(f)] ?? 'application/octet-stream' }).end(fs.readFileSync(f)); });
const R = ['meadow', 'amberwood', 'hollows', 'lowtide', 'harbour'];
(async () => {
  await new Promise((r) => server.listen(0, r)); const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: Number(process.env.W ?? 800), height: Number(process.env.W ?? 800) * 9 / 16 } }); p.on('pageerror', (e) => console.log('PAGE ERROR', e.message)); p.on('console', (m) => { if (m.type() === 'error') console.log('console', m.text().slice(0, 300)); });
  const [region, step, flags] = what.split(':'), url = `http://localhost:${server.address().port}/#debug`, name = what.replace(/:/g, '-');
  if (what !== 'film') await p.addInitScript(([region, step, flags, R]) => {
    const i = R.indexOf(region), F = { joined: i > 1 }, st = { v: 4, region, step: {}, camps: {}, lanterns: {}, flags: F, taken: [], petals: 60 }; R.forEach((r, k) => { st.step[r] = k < i ? 99 : 0; if (k < i) st.lanterns[r] = { now: k % 2 ? 'blaze' : 'ember', first: 'ember' }; });
    for (const f of (flags ?? '').split(',').filter(Boolean)) { if (f === 'blaze' || f === 'ember') st.lanterns[region] = { now: f, first: f }; else F[f] = true; } st.step[region] = window.__n = Number(step); localStorage.setItem('whiskerbound.save', JSON.stringify({ version: 1, story: st }));
  }, [region, step, flags, R]);
  await p.goto(url); await p.waitForFunction('window.wb', null, { timeout: 90000 });
  await p.evaluate(() => { const draw = wb.renderer.render; wb.renderer.render = () => {}; wb.step(16.7); wb.play(); wb.input.onPause = () => {}; window.run = (s) => { for (let i = 0; i < Math.round(s * 60); i++) wb.step(16.6); }; window.shoot = () => { wb.renderer.render = draw; wb.step(0.01); wb.renderer.render = () => {}; }; });
  let k = 0; const shot = async (tag) => { await p.evaluate('shoot()'); await p.screenshot({ path: path.join(out, `${name}-${String(k++).padStart(2, '0')}.png`), timeout: 90000 }); console.log(k - 1, tag); };
  if (what === 'film') { let at = 0; await p.evaluate('run(0.4)'); at = await p.evaluate('wb.story.film.t'); for (const s of arg.split(',').map(Number)) { await p.evaluate(`run(${s - at})`); at = (await p.evaluate('wb.story.film?.t')) ?? s; await shot(`${s}s`); } }
  else {
    if (process.argv[5]) await p.evaluate(process.argv[5]);
    // Stand near whoever the step wants, and press the button once.
    else await p.evaluate(() => { const s = wb.story, m = s.marks[0]; if (m) { const a = Math.atan2(-m.x, -m.z), y = m.yaw ?? a; wb.sim.player.spawn(m.x + Math.sin(y) * 2.1, m.z + Math.cos(y) * 2.1, y + Math.PI); wb.rig.snap(wb.sim.player.pos, y + Math.PI); } run(0.3); });
    for (let i = 0; i < 12 && !(await p.evaluate('!!wb.story.talk')); i++) await p.evaluate('wb.input.intent.interactPressed = true; run(0.5)');
    const max = Number(arg || 40); for (let i = 0; i < max; i++) { const t = await p.evaluate('wb.story.talk && { n: wb.story.talk.n, text: wb.story.talk.text.slice(0, 50), who: wb.story.talk.who, ask: !!wb.story.talk.options, secs: Math.min(wb.story.talk.secs, 9), shot: wb.story.talk.cue.shot }'); if (!t && !k) { await shot('no scene'); break; } if (!t) { console.log('scene over at', await p.evaluate('wb.story.step.id')); break; }
      await p.evaluate(`run(${t.ask ? 1 : Math.min(1.1, t.secs * 0.6)})`); await shot(JSON.stringify(t)); await p.evaluate(`(() => { const s = wb.story; if (!s.talk) return; s.talk.age = 1; if (s.talk.options) s.advance(true); else s.next(); })()`); }
  }
  await b.close(); server.close();
})();
