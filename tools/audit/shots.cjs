/**
 * Ten repeatable screenshots for the art pass: same seed, same steps, same cameras.
 *   npx vite build && node tools/audit/shots.cjs <out-folder> [shot,shot...]
 * Cameras are world positions, so "before" and "after" line up exactly.
 */
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const out = path.resolve(process.argv[2] ?? 'audit/before'), only = process.argv[3]?.split(',');
const root = path.resolve(__dirname, '../../dist');
fs.mkdirSync(out, { recursive: true });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm' };
const server = http.createServer((q, r) => {
  const f = path.join(root, q.url.split(/[?#]/)[0] === '/' ? 'index.html' : decodeURIComponent(q.url.split(/[?#]/)[0]));
  if (!f.startsWith(root) || !fs.existsSync(f)) { r.writeHead(404).end(); return; }
  r.writeHead(200, { 'content-type': types[path.extname(f)] ?? 'application/octet-stream' }).end(fs.readFileSync(f));
});

/** cam: [x, height above ground, z, look x, look height, look z, fov]. `prep` runs in the page. */
const hideHud = "document.querySelector('#hud').style.visibility='hidden'";
const at = (x, z, yaw) => `wb.sim.player.spawn(${x}, ${z}, ${yaw}); wb.rig.snap(wb.sim.player.pos, ${yaw});`;
const foe = (t, x, z) => `(() => { const e = wb.sim.spawn({ type: '${t}', x: ${x}, z: ${z} }, 0, 0, -1, true); e.yaw = e.prevYaw = Math.PI; window.__foe = e; return e; })()`;
const SHOTS = {
  '01-hero': { prep: `${hideHud};${at(0, -15, 0)}`, steps: 40, cam: [1.1, 1.0, -12.9, 0, 0.72, -15, 40] },
  '02-enemy': { prep: `${hideHud};${at(0, -30, 0)};${foe('fluffmite', 0, -14)}.cooldown = 1e9`, steps: 25, follow: [0.7, 1.25, -2.1, 0.55] },
  '03-lantern': { prep: `${hideHud};${at(0, -15, 0)}`, steps: 20, cam: [-9, 3.2, -24, 0, 2.6, 0, 55] },
  '04-kettle-rise': { prep: `${hideHud};${at(0, -15, 0)}`, steps: 20, cam: [-8, 3.4, 40, 6, 1.4, 58, 55] },
  '05-woods-and-cliff': { prep: `${hideHud};${at(0, -15, 0)}`, steps: 20, cam: [-10, 2.2, 30, -34, 1.6, 46, 55] },
  '06-combat': { prep: `${at(0, -15, 0)}${foe('fluffmite', 0.4, -13.2)};${foe('fluffmite', -2.2, -12.4)};${foe('dartmoth', 3, -10)};${foe('kettleback', 0, -9)}`, steps: 30, attack: 13 },
  '07-boss-stand-in': { prep: `${at(14, -57, 0)}(() => { const e = wb.sim.enemies.find((q) => q.active && q.def.id === 'silkblade'); e.noticeHero(); wb.sim.lockTarget = e.index; })()`, steps: 100 },
  '08-hud': { prep: at(0, -15, 0), steps: 60 },
  '09-menu': { prep: `${at(0, -15, 0)}`, steps: 20, menu: 'pause' },
  '10-death': { prep: `${at(0, -15, 0)}${foe('fluffmite', 0, -13)}`, steps: 80, kill: true },
  // Kettle Rise, the room being brought to final quality.
  'k1-room-from-path': { prep: `${hideHud};${at(3, 38, 0)}`, steps: 20, cam: [1, 3.2, 33, 6, 1.6, 58, 50] },
  'k2-room-hero': { prep: `${hideHud};${at(6, 48, Math.PI)}`, steps: 40, cam: [7.1, 1.0, 45.9, 6, 0.72, 48, 40] },
  'k3-room-enemy': { prep: `${hideHud};${at(6, 40, 0)};${foe('fluffmite', 6, 54)}.cooldown = 1e9`, steps: 25, follow: [0.7, 1.25, -2.1, 0.55] },
  'k4-room-combat': { prep: `${at(6, 47, 0)}${foe('fluffmite', 6.4, 48.8)};${foe('fluffmite', 3.8, 49.6)}`, steps: 30, attack: 13 },
  'k5-room-low': { prep: `${hideHud};${at(-3, 52, 1)}`, steps: 20, cam: [-7, 1.3, 50, 8, 1.8, 62, 50] },
  // Poses, for checking movement. `move` runs forward; `attack` counts steps after the button.
  'p1-face': { prep: `${hideHud};${at(6, 48, Math.PI)}`, steps: 70, cam: [5.5, 0.95, 46.2, 6, 0.8, 48, 36] },
  'p2-run': { prep: `${hideHud};${at(6, 46, 0)}`, steps: 44, move: true, chase: [-2.6, 0.9, 0.6, 0.6] },
  'p3-run': { prep: `${hideHud};${at(6, 46, 0)}`, steps: 50, move: true, chase: [-2.6, 0.9, 0.6, 0.6] },
  'p4-swing-early': { prep: `${hideHud};${at(6, 48, 0)}`, steps: 40, attack: 5, chase: [-2.2, 1.1, 2, 0.6] },
  'p5-swing-late': { prep: `${hideHud};${at(6, 48, 0)}`, steps: 40, attack: 14, chase: [-2.2, 1.1, 2, 0.6] },
  'p6-hearth': { prep: `${hideHud};${at(3, 60, 0)}`, steps: 30, cam: [3.6, 1.7, 61.2, -1.4, 0.75, 67, 50] },
  // LOCKED reference set for the story expansion: `node tools/audit/shots.cjs audit/reference r`. Do not move these cameras.
  'r01-start': { prep: at(0, -15, 0), steps: 40 },
  'r02-hero': { prep: `${hideHud};${at(0, -15, 0)}`, steps: 40, cam: [1.1, 1.0, -12.9, 0, 0.72, -15, 40] },
  'r03-lantern-dark': { prep: `${hideHud};${at(0, -15, 0)}`, steps: 20, cam: [-9, 3.2, -24, 0, 2.6, 0, 55] },
  'r04-lantern-lit': { prep: `${hideHud};${at(0, -15, 0)}wb.sim.objective = 'lit';`, steps: 420, cam: [-9, 3.2, -24, 0, 2.6, 0, 55] },
  'r05-lint-hollow': { prep: `${hideHud};${at(0, -15, 0)}`, steps: 20, cam: [15, 3.4, 15, 27, 1.2, 27, 55] },
  'r06-dustbowl-warren': { prep: `${hideHud};${at(0, -15, 0)}`, steps: 20, cam: [25, 3.4, -7, 40, 1.2, -12, 55] },
  'r07-unravelling': { prep: `${hideHud};${at(0, -15, 0)}`, steps: 20, cam: [-25, 3.4, 14, -40, 1.2, 22, 55] },
  'r08-hushed-chapel': { prep: `${hideHud};${at(0, -15, 0)}`, steps: 20, cam: [-27, 3.4, -15, -42, 1.2, -24, 55] },
  'r09-kettle-rise': { prep: `${hideHud};${at(0, -15, 0)}`, steps: 20, cam: [-8, 3.4, 40, 6, 1.4, 58, 55] },
  'r10-knitting-circle': { prep: `${hideHud};${at(0, -15, 0)}`, steps: 20, cam: [10, 3.4, -36, 14, 1.2, -52, 55] },
  '11-loadout-extra': { prep: at(0, -15, 0), steps: 20, menu: 'loadout' },
  '12-title-extra': { title: true },
};

(async () => {
  await new Promise((r) => server.listen(0, r));
  const url = `http://localhost:${server.address().port}/#debug,plain`;
  const names = Object.keys(SHOTS).filter((n) => !only || only.some((o) => n.startsWith(o)));
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const one = async (name) => {
    const s = SHOTS[name], p = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: Number(process.env.DSF ?? 1.5) });
    p.on('pageerror', (e) => console.log(name, 'PAGE ERROR', e.message));
    p.on('console', (m) => { if (m.type() === 'error') console.log(name, 'console', m.text().slice(0, 300)); });
    await p.addInitScript(() => { let s = 7; Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647; Date.now = () => 1700000000000; });
    await p.goto(url); await p.waitForFunction('window.wb', null, { timeout: 90000 });
    if (s.title) await p.waitForTimeout(1500);
    else await p.evaluate(([s]) => {
      // Skip drawing while the simulation runs up to the shot; only the last frames are rendered.
      const draw = wb.renderer.render; wb.renderer.render = () => {};
      wb.step(16.7); wb.play(); const pause = wb.input.onPause; wb.input.onPause = () => {};
      (0, eval)(s.prep);
      if (s.move) window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', key: 'w', bubbles: true }));
      for (let i = 0; i < s.steps; i++) wb.step(16.7);
      if (s.kill) { wb.sim.player.hp = 9; wb.sim.player.takeHit(9, { x: 0, y: 0, z: -13 }); for (let i = 0; i < 34; i++) wb.step(16.7); }
      if (s.attack) { wb.input.intent.attackPressed = true; for (let i = 0; i < s.attack; i++) wb.step(16.7); }
      wb.renderer.render = draw;
      if (s.menu === 'pause') pause(); else if (s.menu) wb.input.onLoadout();
    }, [s]);
    if (!s.title) await p.evaluate(([s]) => {
      const g = (x, z) => wb.sim.terrain.heightAt(x, z);
      const e = s.follow && window.__foe;
      const h = wb.sim.player.pos, c = s.cam ?? (s.chase && [h.x + s.chase[0], s.chase[1], h.z + s.chase[2], h.x, s.chase[3], h.z, 45]) ?? (e && [e.pos.x + s.follow[0], s.follow[1], e.pos.z + s.follow[2], e.pos.x, s.follow[3], e.pos.z, 40]);
      wb.step(0.01, c && ((cam) => { cam.clearViewOffset(); cam.fov = c[6]; cam.position.set(c[0], g(c[0], c[2]) + c[1], c[2]); cam.lookAt(c[3], g(c[3], c[5]) + c[4], c[5]); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); }));
    }, [s]);
    await p.screenshot({ path: path.join(out, `${name}.png`), timeout: 90000 });
    console.log(name, await p.evaluate(() => JSON.stringify({ calls: wb.renderer.info.render.calls, tris: wb.renderer.info.render.triangles })));
    await p.close();
  };
  for (let i = 0; i < names.length; i += 3) await Promise.all(names.slice(i, i + 3).map((n) => one(n).catch((e) => console.log(n, 'FAILED', e.message.slice(0, 300)))));
  await b.close(); server.close();
})();
