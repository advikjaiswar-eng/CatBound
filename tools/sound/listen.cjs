/**
 * Plays a fight at Kettle Rise in real time and records what comes out of the mixer.
 *   npx vite build && node tools/sound/listen.cjs <out-folder> [seconds]
 * Prints peaks, repeats and contact timing. It measures; it cannot tell you whether it sounds good.
 */
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const out = path.resolve(process.argv[2]), secs = Number(process.argv[3] ?? 60), root = path.resolve(__dirname, '../../dist'); fs.mkdirSync(out, { recursive: true });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.wav': 'audio/wav', '.mp3': 'audio/mpeg' };
const server = http.createServer((q, r) => { const f = path.join(root, q.url.split(/[?#]/)[0] === '/' ? 'index.html' : decodeURIComponent(q.url.split(/[?#]/)[0])); if (!f.startsWith(root) || !fs.existsSync(f)) return r.writeHead(404).end(); r.writeHead(200, { 'content-type': types[path.extname(f)] ?? 'application/octet-stream' }).end(fs.readFileSync(f)); });
(async () => {
  await new Promise((r) => server.listen(0, r));
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] }), p = await b.newPage({ viewport: { width: 320, height: 180 } });
  p.on('pageerror', (e) => console.log('PAGE ERROR', e.message)); p.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|GL Driver/.test(m.text())) console.log('console', m.text().slice(0, 300)); });
  await p.addInitScript(() => {
    const con = AudioNode.prototype.connect; window.pcm = [];
    AudioNode.prototype.connect = function (to, ...a) {
      if (to === this.context.destination && !window.tap) { const c = this.context, t = window.tap = c.createScriptProcessor(4096, 2, 2); window.ac = c; t.onaudioprocess = (e) => { if (window.rec) window.pcm.push([e.playbackTime, e.inputBuffer.getChannelData(0).slice(), e.inputBuffer.getChannelData(1).slice()]); }; con.call(this, t); con.call(t, c.destination); }
      return con.call(this, to, ...a);
    };
  });
  await p.goto(`http://localhost:${server.address().port}/#debug`); await p.waitForFunction('window.wb', null, { timeout: 90000 }); await p.mouse.click(5, 5);
  const res = await p.evaluate(async (secs) => {
    wb.renderer.render = () => {}; wb.step(16.7); wb.play(); wb.input.onPause = () => {}; const s = wb.sim, pl = s.player;
    pl.spawn(6, 48, 0); wb.rig.snap(pl.pos, 0); wb.audio.unlock?.();
    for (let i = 0; i < 100 && !wb.audio.rec?.ready; i++) await new Promise((r) => setTimeout(r, 100));
    if (!wb.audio.rec?.ready) return { fail: 'recordings never loaded' };
    const ev = [], h = wb.audio.handle.bind(wb.audio); wb.audio.handle = (e) => { ev.push({ t: window.ac.currentTime, type: e.type, kind: s.enemies[e.enemy]?.def.id }); h(e); };
    window.rec = true; const t0 = window.ac.currentTime; let n = 0, wait = 0;
    await new Promise((done) => { let last = performance.now(); const id = setInterval(() => {
      const now = performance.now(), dt = Math.min(now - last, 50); last = now; n++;
      pl.hp = Math.max(pl.hp, 60); const near = s.enemies.filter((e) => e.active && e.def.id === 'fluffmite' && Math.hypot(e.pos.x - pl.pos.x, e.pos.z - pl.pos.z) < 14);
      if (near.length < 2) { const a = n * 1.7; s.spawn({ type: 'fluffmite', x: pl.pos.x + Math.sin(a) * 4, z: pl.pos.z + Math.cos(a) * 4 }, 0, 0, -1, true).noticeHero(); }
      const I = wb.input.intent; wait -= dt; if (wait < 0) { wait = 330 + (n * 7919 % 500); if (n % 9 === 0) I.dodgePressed = true; else I.attackPressed = true; }
      wb.step(dt); if (Math.hypot(pl.pos.x - 6, pl.pos.z - 54) > 12) pl.spawn(6, 48, 0);
      if (window.ac.currentTime - t0 > secs) { clearInterval(id); done(); }
    }, 16); });
    window.rec = false; return { t0, steps: n, ev, log: wb.audio.rec.log, rate: window.ac.sampleRate };
  }, secs);
  if (res.fail) { console.log(res.fail); await b.close(); server.close(); return; }
  const b64 = await p.evaluate(() => { const L = pcm.reduce((a, c) => a + c[1].length, 0), x = new Int16Array(L * 2); let o = 0; window.over = 0; window.peak = 0; for (const [, l, r] of pcm) for (let i = 0; i < l.length; i++) { for (const v of [l[i], r[i]]) { const a = Math.abs(v); if (a > peak) peak = a; if (a >= 1) over++; x[o++] = Math.max(-1, Math.min(1, v)) * 32767; } } const u = new Uint8Array(x.buffer); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); });
  const { over, peak, first } = await p.evaluate(() => ({ over, peak, first: pcm[0][0] })), data = Buffer.from(b64, 'base64'), hd = Buffer.alloc(44);
  hd.write('RIFF', 0); hd.writeUInt32LE(36 + data.length, 4); hd.write('WAVEfmt ', 8); hd.writeUInt32LE(16, 16); hd.writeUInt16LE(1, 20); hd.writeUInt16LE(2, 22); hd.writeUInt32LE(res.rate, 24); hd.writeUInt32LE(res.rate * 4, 28); hd.writeUInt16LE(4, 32); hd.writeUInt16LE(16, 34); hd.write('data', 36); hd.writeUInt32LE(data.length, 40);
  fs.writeFileSync(path.join(out, 'combat.wav'), Buffer.concat([hd, data]));
  const x = new Int16Array(data.buffer.slice(data.byteOffset, data.byteOffset + data.length)); let sq = 0; for (const v of x) sq += (v / 32768) ** 2;
  console.log(`steps/s ${(res.steps / secs).toFixed(0)}, peak ${peak.toFixed(2)}, samples at or over full scale ${over}, average level ${(10 * Math.log10(sq / x.length)).toFixed(1)} dBFS`);
  const last = {}, cnt = {}; let twice = 0; for (const l of res.log) { if (last[l.cut] === l.i) twice++; last[l.cut] = l.i; (cnt[l.cut] ??= {})[l.i] = (cnt[l.cut][l.i] ?? 0) + 1; }
  console.log('same clip twice in a row:', twice); for (const k in cnt) console.log(' ', k, 'plays', Object.values(cnt[k]).reduce((a, c) => a + c), 'different', Object.keys(cnt[k]).length);
  const ec = {}; for (const e of res.ev) ec[e.type] = (ec[e.type] ?? 0) + 1; console.log('events', JSON.stringify(ec));
  const hits = res.ev.filter((e) => e.type === 'hit' && e.kind === 'fluffmite'), late = hits.map((e) => { const c = res.log.filter((l) => l.cut === 'cut' && l.t >= e.t - 0.001).map((l) => l.t - e.t); return c.length ? Math.min(...c) * 1000 : 999; });
  console.log('hit to sound start, worst ms:', late.length ? Math.max(...late).toFixed(1) : 'no hits');
  await b.close(); server.close();
})();
