import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import './duel.css';
import { shared } from '../assets/materials';
import { assets } from '../assets/registry';
import { lerp } from '../core/math';
import { figures } from './bodies';
import { Beat, Duel, type Act, type DuelEvent } from './duel';
import { Fx } from './fx';
import { Hands } from './hands';
import type { Attack } from './keeper';
import { Panel } from './panel';
import { Eye, room } from './room';
import { Sound } from './sound';

const KEEP = 'whiskerbound-room', settings = { volume: 0.8, sens: 1, shake: 1, speed: 1, timing: true, shapes: false, flash: true, only: '' as '' | Attack['name'] };
try { Object.assign(settings, JSON.parse(localStorage.getItem(KEEP) ?? '{}')); } catch { /* nothing saved, or not allowed to */ }

async function boot() {
  await assets.preload();
  const canvas = document.querySelector<HTMLCanvasElement>('#view')!, menu = document.querySelector<HTMLElement>('#menu')!, hud = document.querySelector<HTMLElement>('#hud')!;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene(), duel = new Duel((Date.now() & 0xffff) + 1), view = figures(scene, duel), eye = new Eye(), fx = new Fx(scene, duel, view), sound = new Sound(duel), panel = new Panel(hud, duel); room(scene);
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 })), bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.26, 0.45, 1.0); composer.addPass(new RenderPass(scene, eye.camera)); composer.addPass(bloom); composer.addPass(new OutputPass());
  let scale = 1; const resize = () => { const w = innerWidth, h = innerHeight, r = Math.min(devicePixelRatio, 1.5) * scale; renderer.setPixelRatio(r); renderer.setSize(w, h, false); composer.setPixelRatio(r); composer.setSize(w, h); eye.camera.aspect = w / h; eye.camera.updateProjectionMatrix(); }; addEventListener('resize', resize); resize();

  /** What the camera does about it. Ordinary cuts hardly move it. */
  const look = (e: DuelEvent) => { if (e.type === 'cut') eye.kick(e.heavy ? 0.03 : 0.008); else if (e.type === 'blow') { if (e.ruling === 'perfect') eye.kick(e.last ? 0.045 : 0.03, e.n % 2 ? -0.7 : 0.7, 0.5); else if (e.ruling === 'guard') eye.kick(0.04); else if (e.ruling === 'hit') eye.kick(0.09, 0.5, -0.8); } else if (e.type === 'floor') eye.kick(0.05); else if (e.type === 'won') eye.kick(0.08); };
  const hear = () => { for (const e of duel.events) { fx.handle(e); sound.handle(e); panel.handle(e); look(e); } duel.events.length = 0; };
  let moveX = 0, moveZ = 0; const step = (press: Act[]) => { duel.tick({ x: moveX, z: moveZ, press }); view.wick.tick(); view.keeper.tick(); hear(); };
  const beat = new Beat(step), hands = new Hands(canvas, beat); let paused = true, time = 0, last = 0;
  const begin = () => { duel.begin(); view.wick.tick(true); view.keeper.tick(true); beat.clear(); hear(); eye.snap(duel); };
  const again = () => { if (panel.ready) begin(); };
  hands.onRetry = () => { if (duel.ended >= 0) again(); else begin(); }; hands.onLock = () => { duel.wick.lock = !duel.wick.lock; panel.hint(duel.wick.lock ? 'Locked on' : 'Lock off. The mouse or right stick turns the view', 2.5); };
  // The press that ends a fight must not begin the next one.
  hands.onAny = () => { sound.wake(); if (duel.ended > (duel.result === 'won' ? 130 : 60)) again(); };
  hud.addEventListener('click', (e) => { if ((e.target as HTMLElement).closest('.end button')) { again(); hands.grab(); } });

  const apply = () => { sound.level(settings.volume); hands.sens = settings.sens; eye.shakeScale = settings.shake; beat.speed = settings.speed; panel.timing = settings.timing; fx.show = settings.shapes; fx.reduced = !settings.flash; duel.keeper.only = settings.only || null; try { localStorage.setItem(KEEP, JSON.stringify(settings)); } catch { /* not allowed here */ } };
  const page = (first: boolean) => {
    const touch = matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches, key = (n: string, k: string[], p: string) => `<div>${n}<span>${k.map((x) => `<kbd>${x}</kbd>`).join('')} or <kbd>${p}</kbd></span></div>`, range = (id: string, n: string, lo: number, hi: number, st: number) => `<label>${n}<input type="range" data-k="${id}" min="${lo}" max="${hi}" step="${st}" value="${settings[id as 'volume']}"></label>`, tick = (id: string, n: string) => `<label class="tick"><input type="checkbox" data-k="${id}" ${settings[id as 'timing'] ? 'checked' : ''}>${n}</label>`;
    menu.innerHTML = `<div class="card"><h1>${first ? 'Combat test room' : 'Paused'}</h1><p>${touch ? 'This room needs a keyboard and mouse, or a gamepad. It has no touch buttons yet.' : first ? 'One man, two attacks. Parry just before the blow lands, then hit him while he recovers.' : 'The fight waits for you.'}</p>
      <div class="keys">${key('Attack, three in a row', ['Left click', 'J'], 'X')}${key('Parry', ['Right click', 'F', 'K'], 'LB')}${key('Dodge', ['Space', 'Shift', 'L'], 'B')}${key('Move', ['W A S D'], 'Left stick')}${key('Lock on, or let go', ['Q', 'Tab'], 'R3')}${key('Start the fight over', ['R'], 'Y')}</div>
      <div class="opts">${range('volume', 'Sound', 0, 1, 0.05)}${range('shake', 'Camera shake', 0, 1, 0.1)}${range('sens', 'Mouse and stick speed', 0.3, 2.5, 0.1)}${tick('timing', 'Show parry timing')}${tick('shapes', 'Show hit shapes')}${tick('flash', 'White flash when struck')}</div>
      <div class="opts"><div>His attacks<div class="pick" data-p="only">${[['', 'Both'], ['Knock', 'Only Knock'], ['Two-Step', 'Only Two-Step']].map(([v, n]) => `<button data-v="${v}" class="${settings.only === v ? 'on' : ''}">${n}</button>`).join('')}</div></div><div>Game speed<div class="pick" data-p="speed">${[1, 0.75, 0.5, 0.25].map((v) => `<button data-v="${v}" class="${settings.speed === v ? 'on' : ''}">${v * 100}%</button>`).join('')}</div></div></div>
      <div class="row"><button class="go">${first ? 'Fight' : 'Carry on'} </button></div></div>`;
    menu.classList.add('on'); hud.classList.add('off'); (menu.querySelector('.go') as HTMLElement).focus();
  };
  menu.addEventListener('input', (e) => { const i = e.target as HTMLInputElement, k = i.dataset.k; if (!k) return; Object.assign(settings, { [k]: i.type === 'checkbox' ? i.checked : Number(i.value) }); apply(); });
  const pause = () => { if (paused) return; paused = true; hands.live = false; hands.release(); sound.sleep(true); page(false); };
  const go = (grab: boolean) => { paused = false; hands.live = true; menu.classList.remove('on'); hud.classList.remove('off'); sound.wake(); sound.sleep(false); beat.rest(); canvas.focus(); if (grab) hands.grab(); };
  menu.addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest('button'); if (!b) return; const p = b.parentElement!.dataset.p; if (p) { Object.assign(settings, { [p]: p === 'speed' ? Number(b.dataset.v) : b.dataset.v }); for (const o of b.parentElement!.children) o.classList.toggle('on', o === b); apply(); } else if (b.classList.contains('go')) go(e.detail > 0); });
  let escT = 0; hands.onPause = () => { const n = performance.now(); if (!paused) { pause(); escT = n; } else if (n - escT > 250 && hud.childElementCount && !menu.querySelector('.wait')) go(false); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

  const draw = (alpha: number, dt: number) => {
    time += dt; shared.uTime.value = time; const w = duel.wick, k = duel.keeper; view.wick.update(alpha, dt, time); view.keeper.update(alpha, dt, time); eye.update(dt, duel, view.wick.root.position, view.keeper.root.position, hands.lookX, hands.lookY); hands.lookX = hands.lookY = 0; fx.update(dt, eye.camera);
    shared.uHero.value.copy(view.wick.root.position).y += 0.6; panel.update(dt, w.hp, k.hp, hands.device); const c = eye.camera; c.getWorldDirection(ahead); sound.listen(c.position, ahead); composer.render(dt);
  }; const ahead = new THREE.Vector3();
  const steer = () => { const y = eye.yaw + (duel.wick.lock && duel.keeper.standing ? eye.side : 0), s = Math.sin(y), c = Math.cos(y); moveX = -hands.x * c + hands.z * s; moveZ = hands.x * s + hands.z * c; };
  // If the machine cannot keep up, draw fewer pixels, never fewer ticks.
  let slow = 0, quick = 0;
  const frame = (now: number) => {
    requestAnimationFrame(frame); if (lab.held) return; const dt = Math.min((now - last) / 1000, 0.1); last = now; hands.poll(dt, now);
    if (paused) { draw(1, 0); return; } steer(); beat.advance(now); draw(beat.alpha, dt);
    if (dt > 0.0205 && dt < 0.09) { slow++; quick = 0; } else { quick++; slow = Math.max(0, slow - 0.4); } if (slow > 24 && scale > 0.55) { scale = Math.max(0.55, scale - 0.15); slow = 0; resize(); } else if (quick > 1500 && scale < 1) { scale = Math.min(1, scale + 0.15); quick = 0; resize(); }
  };
  /** For the tools: hold the clock and move it by hand. */
  const lab = { held: false, duel, view, eye, beat, hands, sound, scene, renderer, settings, panel, draw, apply, go, begin, step(n = 1, press: Act[] = [], x = 0, z = 0) { moveX = x; moveZ = z; for (let i = 0; i < n; i++) step(i ? [] : press); }, lerp };
  (window as unknown as { lab: typeof lab }).lab = lab;
  begin(); apply(); page(true); last = performance.now(); requestAnimationFrame(frame);
}
boot().catch((err: unknown) => { document.querySelector('#menu')!.textContent = `The room did not load: ${String(err)}`; console.error(err); });
