/**
 * Story regions, for looking at: `npx vite build && node tools/audit/regions.cjs <out> [filter]`.
 * Each shot sets up a save, loads it, places the hero and steps the game by hand.
 */
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const out = path.resolve(process.argv[2]), only = process.argv[3]?.split(','), root = path.resolve(__dirname, '../../dist'); fs.mkdirSync(out, { recursive: true });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm' };
const server = http.createServer((q, r) => { const f = path.join(root, q.url.split(/[?#]/)[0] === '/' ? 'index.html' : decodeURIComponent(q.url.split(/[?#]/)[0])); if (!f.startsWith(root) || !fs.existsSync(f)) { r.writeHead(404).end(); return; } r.writeHead(200, { 'content-type': types[path.extname(f)] ?? 'application/octet-stream' }).end(fs.readFileSync(f)); });
// region, step, flame ('' is unlit), hero [x, z, yaw], camera [x, up, z, look x, up, z, fov] or null for the game camera, extra page script
const S = JSON.parse(fs.readFileSync(path.join(__dirname, 'regions.json'), 'utf8'));
(async () => {
  await new Promise((r) => server.listen(0, r)); const url = `http://localhost:${server.address().port}/#debug`;
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const one = async ([name, region, step, flame, hero, cam, extra, steps = 30, before]) => {
    const p = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    p.on('pageerror', (e) => console.log(name, 'PAGE ERROR', e.message)); p.on('console', (m) => { if (m.type() === 'error') console.log(name, 'console', m.text().slice(0, 400)); });
    await p.addInitScript(([region, step, flame, before]) => { let s = 7; Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647; if (localStorage.getItem('whiskerbound.save')) return; const R = ['meadow', 'amberwood', 'hollows', 'lowtide', 'harbour'], i = R.indexOf(region), story = { region, step: {}, camps: {}, lanterns: {}, flags: { joined: i > 1 || (i === 1 && step > 5) }, taken: [], petals: 24, upgrades: {}, moths: 0, ...before }; R.forEach((r, k) => { story.step[r] = k < i ? 99 : k === i ? step : 0; if (k < i) story.lanterns[r] = { now: flame || 'blaze', first: flame || 'blaze' }; }); if (flame) story.lanterns[region] = { now: flame, first: flame }; localStorage.setItem('whiskerbound.save', JSON.stringify({ version: 1, story })); }, [region, step, flame, before ?? {}]);
    await p.goto(url); await p.waitForFunction('window.wb', null, { timeout: 90000 });
    const info = await p.evaluate(([hero, cam, extra, steps]) => {
      const draw = wb.renderer.render; wb.renderer.render = () => {}; wb.step(16.7); wb.play(); wb.input.onPause = () => {}; const g = (x, z) => Math.max(wb.sim.terrain.heightAt(x, z), wb.sim.sea ?? -99);
      if (hero) { wb.sim.player.spawn(...hero); wb.rig.snap(wb.sim.player.pos, hero[2]); } if (cam) document.querySelector('#hud').style.visibility = 'hidden';
      window.skip = () => { for (let i = 0; i < 400 && wb.story.talk; i++) { wb.story.talk.age = 1; wb.story.advance(true); } };
      if (extra) (0, eval)(extra); for (let i = 0; i < steps; i++) wb.step(16.7); wb.renderer.render = draw;
      wb.step(0.01, cam && ((c) => { c.clearViewOffset(); c.fov = cam[6]; c.position.set(cam[0], g(cam[0], cam[2]) + cam[1], cam[2]); c.lookAt(cam[3], g(cam[3], cam[5]) + cam[4], cam[5]); c.updateProjectionMatrix(); c.updateMatrixWorld(); }));
      return JSON.stringify({ calls: wb.renderer.info.render.calls, tris: wb.renderer.info.render.triangles, step: wb.story.step.id });
    }, [hero, cam, extra, steps]);
    await p.waitForTimeout(400); await p.screenshot({ path: path.join(out, `${name}.png`), timeout: 90000 }); console.log(name, info); await p.close();
  };
  const list = S.filter((s) => !only || only.some((o) => s[0].startsWith(o)));
  for (let i = 0; i < list.length; i += 4) await Promise.all(list.slice(i, i + 4).map((s) => one(s).catch((e) => console.log(s[0], 'FAILED', e.message.slice(0, 400)))));
  await b.close(); server.close();
})();
