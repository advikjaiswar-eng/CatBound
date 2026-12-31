/**
 * The same five cameras and poses every time, so lighting can be compared.
 *   node tools/audit/views.cjs <out folder> [1..5|all] [candles lit] [low|medium|high] [WxH]
 */
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'); const [dir, which = 'all', lit = '0', quality = 'medium', size = '1600x900'] = process.argv.slice(2); const [W, H] = size.split('x').map(Number);
const VIEWS = {
  1: { name: 'fight', wick: [0, -1.35, 0], keeper: [0, 1.35, Math.PI], eye: null },
  2: { name: 'windup-low', wick: [0, -1.25, 0], keeper: [0, 1.25, Math.PI], foe: 'Knock', at: 26, eye: [-2.3, 0.62, -3.3], look: [0.35, 1.75, 1.6] },
  3: { name: 'parry-side', wick: [0, -1.3, 0], keeper: [0, 1.3, Math.PI], foe: 'Knock', press: 31, at: 35, eye: [5.0, 1.35, -0.9], look: [0, 1.15, 0.05] },
  4: { name: 'reverse', wick: [0, 1.35, Math.PI], keeper: [0, -1.35, 0], foe: 'Two-Step', at: 22, eye: null },
  5: { name: 'wide', wick: [0, -1.6, 0], keeper: [0, 1.6, Math.PI], eye: [-8.6, 5.4, -10.2], look: [1.2, 1.7, 3.2] },
};
(async () => {
  const root = path.resolve(__dirname, '../..'), { createServer } = await import(path.join(root, 'node_modules/vite/dist/node/index.js')), srv = await createServer({ root, logLevel: 'error', server: { port: 0, hmr: false, watch: null } }); await srv.listen();
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: W, height: H } }), errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => /error|warning/.test(m.type()) && !/GPU stall|GL Driver/.test(m.text()) && errs.push(m.text().slice(0, 900)));
  await p.addInitScript((q) => { try { localStorage.setItem('whiskerbound-room', JSON.stringify({ quality: q, story: false, film: false })); } catch { /* */ } window.HOLD = true; }, quality);
  await p.goto(`http://localhost:${srv.httpServer.address().port}/combat.html`); await p.waitForFunction("window.lab || /did not load/.test(document.querySelector('#menu')?.textContent)", null, { timeout: 25000 }).then(() => p.evaluate(() => { if (!window.lab) throw new Error('boot'); })).catch(async () => { console.log('NOT UP', errs.slice(0, 4), await p.textContent('#menu')); process.exit(1); });
  fs.mkdirSync(dir, { recursive: true });
  for (const [k, v] of Object.entries(VIEWS)) {
    if (which !== 'all' && !which.split(',').includes(k)) continue;
    const url = await p.evaluate(({ v, lit }) => {
      const L = lab, d = L.duel, w = d.wick, k = d.keeper; L.held = true; let s = 7; Math.random = () => ((s = (s * 16807) % 2147483647) / 2147483647); document.querySelector('#menu').classList.remove('on'); document.querySelector('#hud').style.display = 'none';
      window.realRender ??= L.renderer.render.bind(L.renderer); L.renderer.render = () => {}; window.realEye ??= L.eye.update.bind(L.eye);
      L.eye.update = (...a) => { realEye(...a); if (v.eye) { L.eye.camera.position.set(...v.eye); L.eye.camera.lookAt(...v.look); } };
      L.begin(); k.still = true; k.slow = 1; w.place(...v.wick); k.place(...v.keeper); k.vx = k.vz = 0; L.view.wick.tick(true); L.view.keeper.tick(true); L.eye.snap(d); L.court?.candles.set(Number(lit));
      for (let i = 0; i < 90; i++) { L.step(1); L.draw(1, 1 / 60); }
      if (v.foe) { k.strike(d, v.foe); for (let i = 1; i <= v.at; i++) { L.step(1, i === v.press ? ['parry'] : []); L.draw(1, 1 / 60); } }
      L.renderer.render = realRender; L.draw(1, 0); const pic = L.renderer.domElement.toDataURL('image/png');
      // Then the same moment in flat colour: red Wick, yellow sword, green keeper, blue snuffer.
      const back = [], M = L.view.wick.root.children[0].children[0].material?.constructor, paint = (o, c) => { if (!o.isMesh) return; back.push([o, o.material, o.visible]); if (c === null) { o.visible = false; return; } o.material = flat[c] ??= new BASIC({ color: c, side: 2 }); }, flat = {}; let BASIC; L.scene.traverse((o) => { if (o.material?.isMeshBasicMaterial) BASIC = o.material.constructor; }); void M;
      const inside = (o, r) => { for (; o; o = o.parent) if (o === r) return true; return false; }, sword = L.view.wick.rack ?? L.view.wick.sword, pole = L.view.keeper.pole, him = L.view.keeper, me = L.view.wick, mine = new Set([me.tail?.mesh, ...(me.scarf ?? []).map((q) => q.mesh)]);
      const all = []; L.scene.traverse((o) => all.push(o)); for (const o of all) { if (!o.isMesh) continue; const m = o.material; paint(o, inside(o, sword) ? 0xffff00 : inside(o, pole) ? 0x0000ff : inside(o, me.root) || mine.has(o) || mine.has(o.parent) ? (o.name === 'fur' ? null : 0xff0000) : inside(o, him.root) || o === him.rag.mesh ? 0x00ff00 : m.transparent || o.name === 'sky' || o.name === 'cliffs' || o.isInstancedMesh ? null : 0x000000); }
      const T = L.renderer; T.setRenderTarget(null); const was = T.shadowMap.enabled; T.shadowMap.enabled = false; T.autoClear = true; const bg = L.scene.background; L.scene.background = null; T.setClearColor(0, 1); T.render(L.scene, L.eye.camera); const mask = T.domElement.toDataURL('image/png'); L.scene.background = bg; T.shadowMap.enabled = was; for (const [o, m, v] of back) { o.material = m; o.visible = v; } return [pic, mask];
    }, { v, lit });
    const name = `${k}-${v.name}${lit === '0' ? '' : `-lit${lit}`}`; fs.writeFileSync(path.join(dir, `${name}.png`), Buffer.from(url[0].split(',')[1], 'base64')); fs.mkdirSync(path.join(dir, 'mask'), { recursive: true }); fs.writeFileSync(path.join(dir, 'mask', `${name}.png`), Buffer.from(url[1].split(',')[1], 'base64'));
  }
  if (errs.length) { console.log('PROBLEMS', [...new Set(errs)].slice(0, 6).join('\n')); process.exitCode = 1; } await b.close(); await srv.close();
})();
