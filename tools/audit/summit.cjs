/**
 * The meeting at the top of the mountain, as contact sheets: `npm run build:single && node tools/audit/summit.cjs <enter|wake|around|ending> <out.jpg> [frames] [WxH]`.
 */
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), root = path.resolve(__dirname, '../../dist-single'), [part, out, list, size = '640x360'] = process.argv.slice(2), [W, H] = size.split('x').map(Number);
const types = { '.html': 'text/html', '.mp3': 'audio/mpeg' }, server = http.createServer((q, r) => { const f = path.join(root, q.url.split(/[?#]/)[0] === '/' ? 'index.html' : decodeURIComponent(q.url.split(/[?#]/)[0])); if (!f.startsWith(root) || !fs.existsSync(f)) { r.writeHead(404).end(); return; } r.writeHead(200, { 'content-type': types[path.extname(f)] ?? 'application/octet-stream' }).end(fs.readFileSync(f)); });
const AT = { enter: '1,60,90,130,165,200,240,270,310,350,390,420,450,480,515,540,570,590,610,650,672,690,712,730,744,760,768,800,820,826', wake: '4,20,36,50,70,90,102,112,122', around: '0,1,2,3,4,5,6,7', ending: 'fell:60,rise:70,break:50,kneel:40,bell:200,moth:180,away:50,flight:200,flight:560,flight:760,alone:80,last:70' };
(async () => {
  await new Promise((r) => server.listen(0, r)); const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: W, height: H } }), errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 400)); });
  await p.addInitScript(() => localStorage.setItem('whiskerbound.save', JSON.stringify({ version: 1, settings: { quality: 'medium' }, gear: { weapon: 'sword' }, story: { v: 2, region: 'meadow', step: { meadow: 1 }, flags: {}, lanterns: {}, camps: {}, taken: [] } })));
  await p.goto(`http://localhost:${server.address().port}/#debug`); await p.waitForFunction('window.wb', null, { timeout: 90000 }); await p.evaluate(() => { wb.renderer.render = () => {}; wb.play(); wb.input.onPause(); document.querySelector('#fight').click(); }); await p.waitForFunction('wb.duel', null, { timeout: 90000 }); await p.evaluate(() => { window.L = wb.duel; L.held = true; L.settings.quality = 'medium'; L.apply(); });
  const at = (list || AT[part]).split(','), cols = W > H ? 5 : 8, dir = path.join(path.dirname(path.resolve(out)), `.${path.basename(out)}`); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  await p.evaluate(() => { const real = L.lens.render.bind(L.lens); window.show = false; L.lens.render = () => { if (show) real(); }; window.one = (press = [], x = 0, z = 0) => { L.step(1, press, x, z); L.draw(1, 1 / 60); }; });
  await p.evaluate((part) => { window.n = 0; if (part === 'enter') L.begin(true); else if (part === 'ending') L.finale(); else { L.begin(); if (part === 'wake') { L.duel.result = 'dead'; L.begin(); } } }, part);
  for (const [i, q] of at.entries()) {
    await p.evaluate(([part, q]) => {
      if (part === 'around') { for (let i = 0; i < 40; i++) one(); const a = (+q / 8) * Math.PI * 2, d = L.duel; d.keeper.still = true; d.wick.place(-Math.sin(a) * 2, -Math.cos(a) * 2, a); d.keeper.place(Math.sin(a) * 2, Math.cos(a) * 2, a + Math.PI); L.view.wick.tick(true); L.view.keeper.tick(true); L.eye.snap(d); for (let i = 0; i < 4; i++) one(); }
      else if (part === 'ending') { const [w, f] = q.split(':'), D = L.duel; for (let g = 0; g < 6000 && !(D.ending.part === w && D.ending.f >= +f); g++) { const E = D.ending, a = E.asks(D); let press = [], x = 0, z = 0; if (a === 'parry' && E.f > 24) press = ['parry']; else if (a === 'walk') { x = -1.05 - D.wick.x; z = -0.1 - D.wick.z; const h = Math.hypot(x, z); x /= h; z /= h; } else if (a === 'ring' || a === 'knock' || a === 'letgo') press = ['attack']; one(press, x, z); } }
      else while (n < +q) { one(); n++; }
      show = true; L.draw(1, 0); show = false;
    }, [part, q]); await p.waitForTimeout(60); await p.screenshot({ path: path.join(dir, `${String(i).padStart(2, '0')}-${q.replace(':', '-')}.png`), timeout: 90000 });
  }
  const info = await p.evaluate(() => ({ entrance: !!L.duel.entrance, f: L.duel.entrance?.f, wick: [L.duel.wick.x, L.duel.wick.z], him: [L.duel.keeper.x, L.duel.keeper.z], fov: L.eye.camera.fov })); console.log(JSON.stringify(info), errs.length ? errs.join('\n') : 'no errors');
  await b.close(); server.close(); require('child_process').execFileSync('python3', ['-c', `
import sys,glob,os
from PIL import Image,ImageDraw
d,o,c=sys.argv[1],sys.argv[2],int(sys.argv[3]); fs=sorted(glob.glob(d+'/*.png')); ims=[Image.open(f).convert('RGB') for f in fs]; w,h=ims[0].size; s=min(1,480/w) if w>h else min(1,240/w); w,h=int(w*s),int(h*s)
S=Image.new('RGB',(w*c,h*((len(ims)+c-1)//c)))
for i,(f,m) in enumerate(zip(fs,ims)):
  m=m.resize((w,h)); ImageDraw.Draw(m).text((5,4),os.path.basename(f)[3:-4],fill='white'); S.paste(m,((i%c)*w,(i//c)*h))
S.save(o,quality=90)`, dir, path.resolve(out), String(cols)]); process.exit(errs.length ? 1 : 0);
})().catch((e) => { console.log('FAIL', e.message.slice(0, 600)); process.exit(1); });
