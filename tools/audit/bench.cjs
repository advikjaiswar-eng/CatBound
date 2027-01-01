/**
 * Having something made, in every chapter: `npx vite build && node tools/audit/bench.cjs <outdir> [region] [who] [WxH] [touch]`.
 * Talks to the smith, buys from the page that opens, sits through the work, and checks the page comes back with it done.
 */
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), root = path.resolve(__dirname, '../../dist'), [out, only = 'all', who = 'marrow', size = '960x540', touch] = process.argv.slice(2), [W, H] = size.split('x').map(Number);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.mp3': 'audio/mpeg' }, server = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split(/[?#]/)[0]), f = path.join(root, u === '/' ? 'index.html' : u); if (!f.startsWith(root) || !fs.existsSync(f)) { r.writeHead(404).end(); return; } r.writeHead(200, { 'content-type': types[path.extname(f)] ?? 'application/octet-stream' }).end(fs.readFileSync(f)); });
const R = ['meadow', 'amberwood', 'hollows', 'lowtide', 'harbour'], U = { marrow: 'edge', moss: 'well', hob: 'road' }[who]; let bad = 0; const check = (n, ok, v = '') => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${n}${ok ? '' : ` ${JSON.stringify(v)}`}`); };
(async () => {
  fs.mkdirSync(out, { recursive: true }); await new Promise((r) => server.listen(0, r)); const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  for (const at of R.filter((r) => only === 'all' || only.split(',').includes(r))) {
    const c = await b.newContext({ viewport: { width: W, height: H }, hasTouch: !!touch, isMobile: !!touch }), p = await c.newPage(), errs = [], on = (e, a) => p.evaluate(e, a); p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 300)); });
    await p.addInitScript(({ at, R, who }) => { const f = who === 'moss' ? 'ember' : 'blaze', st = { v: 4, region: at, step: {}, flags: { joined: true, friends: true, saved: true, veil: true }, lanterns: {}, camps: {}, taken: [], petals: 900 }; for (const r of R) { st.step[r] = 99; st.lanterns[r] = { now: f, first: f }; st.flags[`seen-${r}`] = true; } if (!localStorage.getItem('whiskerbound.save')) localStorage.setItem('whiskerbound.save', JSON.stringify({ version: 1, settings: { quality: 'medium' }, story: st })); }, { at, R, who });
    await p.goto(`http://localhost:${server.address().port}/#debug`); await p.waitForFunction('window.wb', null, { timeout: 90000 });
    await on((t) => { const draw = wb.renderer.render; wb.renderer.render = () => {}; wb.step(16.6); wb.play(); wb.input.onPause = () => {}; if (t) wb.input.setDevice('touch'); window.look = () => { wb.renderer.render = draw; wb.step(0.01); wb.renderer.render = () => {}; }; window.run = (s, until) => { for (let i = 0; i < s * 30; i++) { if (until?.()) return true; wb.step(33.3); } return !until || !!until(); }; run(2.5); for (let i = 0; i < 40 && wb.story.scene; i++) { wb.story.skip(); run(0.3); } for (const e of wb.sim.enemies) if (e.active) e.takeHit(1e9, 0, 0, 0); }, !!touch);
    let n = 0; const shot = async (name) => { await on('look()'); await p.screenshot({ path: path.join(out, `${at}-${++n}-${name}.png`), timeout: 90000 }); };
    const open = await on((who) => { const m = wb.story.npcs.find((q) => q.id === who); wb.sim.player.spawn(m.x + Math.sin(m.yaw) * 1.6, m.z + Math.cos(m.yaw) * 1.6, m.yaw + 3.14); run(1.2); const poll = wb.input.poll.bind(wb.input); let since = 0; wb.input.poll = (...a) => { poll(...a); if (!wb.story.scene && ++since > 20 && !document.querySelector('.panel')) { since = 0; wb.input.intent.interactPressed = true; } }; return run(60, () => { const t = wb.story.talk; if (t) { t.age = 1; const o = t.options; wb.story.advance(true, 0, o ? Math.max(0, o.findIndex((q) => q.act === `bench:${who}`)) : -1); } return !!document.querySelector('.panel.book[data-page=craft]'); }); }, who);
    check(`${at}: talking to ${who} opens the bench`, open, await on('JSON.stringify(wb.story.talk && { t: wb.story.talk.text, o: wb.story.talk.options })'));
    if (open) {
      await p.locator(`[data-pick=${U}]`).first().click().catch(() => {}); await p.waitForTimeout(300); await p.screenshot({ path: path.join(out, `${at}-0-page.png`) }); await p.locator(`[data-buy=${U}]`).first().click({ timeout: 5000 });
      check(`${at}: the page closes and the work starts`, await on(() => run(4, () => wb.story.making && !!wb.story.talk)) && !(await p.locator('.panel').count()));
      let last = -1; for (let i = 0; i < 30; i++) { const k = await on(() => wb.story.talk?.n ?? null); if (k === null) break; if (k !== last) { last = k; await on('run(0.95)'); await shot('work'); } else await on('run(0.3)'); }
      check(`${at}: it is done, and shown`, await on((U) => run(3, () => !!document.querySelector('.panel.book[data-page=craft]')) && !wb.story.making && wb.save.story?.upgrades?.[U] !== 0, U)); await p.waitForTimeout(900); await p.screenshot({ path: path.join(out, `${at}-9-made.png`) });
    }
    check(`${at}: no errors`, !errs.length, errs.slice(0, 4)); await c.close();
  }
  await b.close(); server.close(); process.exit(bad ? 1 : 0);
})().catch((e) => { console.log('FAIL', e.message.slice(0, 700)); process.exit(1); });
