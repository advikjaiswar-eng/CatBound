// node look.cjs <out.png> <models> <views json> : contact sheet of sculpts through the game's own material
const { chromium } = require('playwright'); const { createServer } = require('module').createRequire(__dirname + '/../../package.json')('vite');
(async () => { const v = await createServer({ root: __dirname + '/../..', logLevel: 'error', server: { port: 5199 + Math.floor(Math.random() * 500) } }); await v.listen();
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }); const p = await b.newPage({ viewport: { width: 1500, height: 700 } });
  p.on('console', (m) => m.type() === 'error' && console.log(m.text().slice(0, 900))); p.on('pageerror', (e) => console.log(e.message));
  await p.goto(`${v.resolvedUrls.local[0]}tools/sculpt/view.html?m=${process.argv[3]}&v=${process.argv[4]}`); await p.waitForFunction("document.title==='ok'", null, { timeout: 60000 }).catch((e) => console.log(e.message)); await p.screenshot({ path: process.argv[2] }); await b.close(); await v.close(); process.exit(); })();
