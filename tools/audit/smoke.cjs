/** Plays the built game through the real page: `npx vite build && node tools/audit/smoke.cjs`. Exits 1 on any failure. */
const { chromium } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path'), root = path.resolve(__dirname, '../../dist');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.mp3': 'audio/mpeg' };
const server = http.createServer((q, r) => { const f = path.join(root, q.url.split(/[?#]/)[0] === '/' ? 'index.html' : decodeURIComponent(q.url.split(/[?#]/)[0])); if (!f.startsWith(root) || !fs.existsSync(f)) { r.writeHead(404).end(); return; } r.writeHead(200, { 'content-type': types[path.extname(f)] ?? 'application/octet-stream' }).end(fs.readFileSync(f)); });
let bad = 0; const check = (n, ok, extra = '') => { if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', n, extra); };
(async () => {
  await new Promise((r) => server.listen(0, r)); const url = `http://localhost:${server.address().port}/#debug`;
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = async (save) => { const c = await b.newContext({ viewport: { width: 400, height: 240 } }), p = await c.newPage(); p.errs = []; p.on('pageerror', (e) => p.errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') p.errs.push(m.text().slice(0, 200)); }); if (save) await p.addInitScript((s) => { if (!localStorage.getItem('whiskerbound.save')) localStorage.setItem('whiskerbound.save', s); }, JSON.stringify(save)); await p.goto(url); await p.waitForFunction('window.wb', null, { timeout: 90000 }); return p; };
  // One press per page: a slow frame must not turn one press into two.
  const toChoice = async (p) => { for (let k = 0; k < 20 && !(await p.evaluate('wb.story.talk?.options')); k++) { const t = await p.evaluate('wb.story.talk?.text'); await p.waitForTimeout(500); await p.keyboard.press('KeyC'); await p.waitForFunction((t) => wb.story.talk?.text !== t || wb.story.talk?.options, t, { timeout: 8000 }).catch(() => {}); } };
  const fresh = async () => {
    const p = await page(); check('new game offers Play', /Play|Start|Begin/i.test(await p.textContent('#menu')), (await p.textContent('#menu')).slice(0, 60));
    await p.evaluate("document.querySelector('#menu button').click()"); await p.waitForFunction('wb.story.film', null, { timeout: 60000 });
    check('the film starts by itself', true); await p.waitForFunction("wb.story.film && wb.story.film.t > 3", null, { timeout: 60000 }); check('the film has subtitles and no box', /lanterns never went out/.test(await p.textContent('#talk .sub')) && !(await p.$('#talk .page')));
    await p.keyboard.down('KeyC'); await p.waitForFunction('!wb.story.film', null, { timeout: 30000 }).catch(() => {}); await p.keyboard.up('KeyC'); check('holding the button skips it', await p.evaluate('wb.story.step.id') === 'tansy');
    await p.evaluate('wb.sim.player.spawn(3.2, -9, 0.6)'); await p.waitForTimeout(700); for (let k = 0; k < 12 && !(await p.evaluate('!!wb.story.talk')); k++) { await p.keyboard.press('KeyC'); await p.waitForTimeout(300); } check('C talks to Tansy', await p.evaluate("wb.story.talk?.who") === 'tansy');
    await toChoice(p);
    await p.waitForTimeout(500); { // The pointer is captured, so pushing the mouse moves the highlight and a click takes it.
      const locked = await p.evaluate('wb.input.locked'); console.log('      pointer locked:', locked); let y = 100; await p.mouse.move(200, y);
      for (let k = 0; k < 12 && (await p.evaluate('wb.story.talk.cursor')) !== 1; k++) { y += 70; await p.mouse.move(200, y); await p.waitForTimeout(400); }
      await p.mouse.down(); await p.waitForTimeout(300); await p.mouse.up(); } await p.waitForFunction("/leaning on the door/.test(wb.story.talk?.text ?? '')", null, { timeout: 25000 }).catch(() => {}); check('mouse picks an answer', /leaning on the door/.test(await p.evaluate('wb.story.talk?.text ?? ""')), await p.evaluate('wb.story.talk?.text ?? ""'));
    await p.reload(); await p.waitForFunction('window.wb', null, { timeout: 90000 }); check('reload keeps the chapter', await p.evaluate("wb.story.step.id") === 'tansy'); check('menu says Continue', /Continue/.test(await p.textContent('#menu')));
    check('no page errors (new game)', !p.errs.length, p.errs.join(' | ')); await p.close();
  };
  const old = async () => {
    const p = await page({ version: 1, progress: { lanternLit: true, camps: ['lint', 'warren', 'unravel', 'chapel', 'kettle', 'circle'] }, gear: { weapon: 'sword' } });
    check('old save opens at the shutters', await p.evaluate("wb.story.step.id") === 'choose'); await p.evaluate("document.querySelector('#menu button').click()"); await p.evaluate('wb.sim.player.spawn(0, -5, 0)');
    // Drawn in software at full quality, the arrival alone takes about a minute. Nothing is looked at until it ends, so nothing is drawn.
    await p.evaluate('window.__draw = wb.renderer.render; wb.renderer.render = () => {}'); const t0 = Date.now(); await p.waitForFunction('wb.story.talk', null, { timeout: 60000 }); console.log('      arrival and walk', ((Date.now() - t0) / 1000).toFixed(1), 's'); await p.evaluate('wb.renderer.render = window.__draw');
    await toChoice(p); console.log('     ', (await p.evaluate("[...document.querySelectorAll('#talk button')].map(b=>b.innerText.replace(/\\n/g,' ')).join(' / ')")));
    await p.waitForTimeout(400); await p.keyboard.press('Digit2'); await p.waitForFunction("wb.story.flame === 'ember'", null, { timeout: 25000 }).catch(() => {}); check('shutters set from the keyboard', await p.evaluate("wb.story.flame") === 'ember', await p.evaluate("wb.story.flame"));
    check('no page errors (old save)', !p.errs.length, p.errs.join(' | ')); await p.close();
  };
  const roads = async () => {
    const step = {}, lanterns = {}; for (const r of ['meadow', 'amberwood', 'hollows', 'lowtide', 'harbour']) { step[r] = 99; lanterns[r] = { now: 'ember', first: 'blaze' }; }
    const p = await page({ version: 1, settings: { quality: 'low' }, story: { region: 'meadow', step, lanterns, flags: { joined: true }, camps: {}, taken: [] } }); await p.evaluate("document.querySelector('#menu button').click()"); await p.waitForTimeout(500);
    await p.waitForFunction("document.querySelector('#arrive .name').classList.contains('on')", null, { timeout: 60000 }); check('Continue arrives with a name', /Lantern Meadow/.test(await p.textContent('#arrive .name'))); await p.keyboard.press('KeyC');
    await p.waitForFunction('!wb.arrival.on', null, { timeout: 60000 }); check('one press moves it on, and the game is there', !(await p.evaluate("document.querySelector('#hud').classList.contains('off')")));
    const mem = []; for (const [to, how] of [['amberwood', 'start'], ['hollows', 'lantern'], ['lowtide', 'gate'], ['harbour', 'lantern'], ['meadow', 'lantern'], ['amberwood', 'start'], ['meadow', 'gate']]) {
      await p.evaluate(([to, how]) => { wb.save.story.region = to; window.__was = wb.audio.score.log.length; return wb.travel(how); }, [to, how]); const first = !mem.some((m) => m[0] === to) && to !== 'meadow'; check(`music for ${to}`, await p.waitForFunction((n) => wb.audio.score.log.slice(window.__was).some((q) => q.name === n), first ? `a_${to}` : 's_place', { timeout: 60000 }).then(() => true, () => false));
      const s = await p.evaluate(() => { const q = wb.sim.player.pos; return { r: wb.story.region, x: q.x, z: q.z, y: q.y - wb.sim.terrain.heightAt(q.x, q.z), g: wb.renderer.info.memory.geometries, t: wb.renderer.info.memory.textures, busy: wb.travelling, ok: !document.querySelector('#curtain').classList.contains('on') }; }); mem.push([s.r, s.g, s.t]);
      check(`arrive ${to} (${how})`, s.r === to && !s.busy && s.ok && Math.abs(s.y) < 0.6 && Math.hypot(s.x, s.z) < 80, `at ${s.x.toFixed(1)}, ${s.z.toFixed(1)}`);
    }
    console.log('      geometries/textures', JSON.stringify(mem)); check('memory settles', mem[5][1] < mem[0][1] * 1.15 && mem[5][2] < mem[0][2] + 12); check('no page errors (roads)', !p.errs.length, p.errs.join(' | ')); await p.close();
  };
  await Promise.all([fresh, old, roads].filter((f) => !process.argv[2] || f.name === process.argv[2]).map((f) => f().catch((e) => check(f.name, false, e.message.slice(0, 300))))); await b.close(); server.close(); console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
})();
