import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import './ui/style.css';
import { shared } from './assets/materials';
import { assets } from './assets/registry';
import { Audio } from './audio/audio';
import { CameraRig } from './camera/rig';
import { FixedLoop } from './core/loop';
import { lerp } from './core/math';
import { Sim } from './core/sim';
import type { SimEvent } from './core/events';
import { CAMPS } from './data/world';
import { TEXT } from './data/text';
import { HIT } from './data/tuning';
import { EnemyViews } from './enemies/enemyView';
import { Input } from './input/input';
import { HeroView } from './player/heroView';
import { freshSave, loadSave, writeSave } from './save/save';
import { Hud } from './ui/hud';
import { Menu } from './ui/menu';
import { Vfx } from './vfx/vfx';
import { initPhysics } from './world/physics';
import { WorldView } from './world/worldView';

async function boot() {
  const canvas = document.querySelector<HTMLCanvasElement>('#view')!;
  await Promise.all([initPhysics(), assets.preload()]);

  const save = loadSave();
  const sim = new Sim({ seed: (Date.now() & 0xffff) + 1, lit: save.progress.lanternLit, cleared: save.progress.camps });
  const applyGear = () => { sim.player.setWeapon(save.gear.weapon); sim.player.loadout = [...save.gear.spells]; };
  applyGear();
  const loop = new FixedLoop(() => { sim.tick(input.intent); input.consumeEdges(); });
  sim.onHitStop = (s) => loop.hitStop(s);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.info.autoReset = false;
  const scene = new THREE.Scene();
  const rig = new CameraRig(sim);
  const input = new Input(canvas, () => save.bindings, () => save.settings);
  const audio = new Audio(() => save.settings, sim);
  const world = new WorldView(scene, sim.terrain, () => sim.objective === 'lit');
  const hero = new HeroView(sim, scene);
  const enemies = new EnemyViews(sim, scene);
  enemies.warm({ fluffmite: 7, dartmoth: 4, puffspitter: 3, kettleback: 2, dustbunny: 2, dustkit: 6, fizzbug: 2, snagmole: 2, hushbell: 1, knitwitch: 1, silkblade: 1 });
  const vfx = new Vfx(scene, sim);
  const hud = new Hud(document.querySelector('#hud')!, sim, rig, () => save.bindings);
  const menu = new Menu(document.querySelector('#menu')!, save, input);

  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.26, 0.45, 1.0);
  composer.addPass(new RenderPass(scene, rig.camera)); composer.addPass(bloom); composer.addPass(new OutputPass());

  // --- quality and dynamic resolution ---
  let scale = 1;
  const resize = () => {
    const w = innerWidth, h = innerHeight, cap = save.settings.quality === 'high' ? 1.5 : 1;
    const ratio = Math.min(devicePixelRatio, cap) * scale;
    renderer.setPixelRatio(ratio); renderer.setSize(w, h, false);
    composer.setPixelRatio(ratio); composer.setSize(w, h);
    rig.camera.aspect = w / h; rig.camera.updateProjectionMatrix();
  };
  const applySettings = () => {
    const s = save.settings, high = s.quality === 'high';
    bloom.enabled = high; world.grassScale = high ? 1 : 0.4; world.grassRange = high ? 62 : 36;
    const size = high ? 2048 : 1024;
    if (world.sun.shadow.mapSize.x !== size) { world.sun.shadow.mapSize.set(size, size); world.sun.shadow.map?.dispose(); world.sun.shadow.map = null; }
    rig.shakeScale = s.shake; hud.showNumbers = s.damageNumbers; hud.refreshKeys(); audio.applyVolumes(); resize(); writeSave(save);
  };
  addEventListener('resize', resize);

  // --- flow ---
  let playing = false, intro = true;
  const play = () => {
    playing = input.playing = true; menu.close(); hud.setVisible(true); input.clear(); audio.unlock(); input.grab(); canvas.focus({ preventScroll: true });
    if (intro) { intro = false; rig.snap(sim.player.pos, 0); hud.say(sim.objective === 'lit' ? 'Welcome back' : 'Lantern Meadow', sim.objective === 'lit' ? 'The lantern kept your spot warm.' : TEXT.intro, 5); }
  };
  const pause = () => { if (!playing) return; playing = input.playing = false; input.clear(); input.release(); menu.pause(); };
  const openLoadout = () => { if (playing) { playing = input.playing = false; input.clear(); input.release(); menu.loadout(); } else if (menu.screen === 'loadout') play(); };
  input.onLoadout = openLoadout; menu.onGear = () => { applyGear(); writeSave(save); };
  input.onPause = () => { if (playing) pause(); else if (menu.screen === 'pause' || menu.screen === 'loadout') document.querySelector<HTMLElement>('#resume')?.click(); };
  input.onDevice = () => { hud.device = input.device; hud.refreshKeys(); };
  input.onFirstGesture = () => audio.unlock();
  menu.onPlay = play; menu.onChange = applySettings; menu.onSound = () => audio.ui();
  menu.onReset = () => { save.progress = freshSave().progress; writeSave(save); location.reload(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

  hero.onSettle = () => audio.settle(); world.kettle.onRattle = (at, f) => audio.rattle(at, f);
  hero.onStep = (g) => { audio.step(g); vfx.footstep(g); };
  const handle = (e: SimEvent) => {
    audio.handle(e); vfx.handle(e); hero.handle(e); enemies.handle(e); hud.handle(e);
    switch (e.type) {
      case 'hit': rig.shake(e.crit ? HIT.shakeCrit : e.heavy ? HIT.shakeHeavy : HIT.shakeLight); rig.kick(e.dx, e.dz, e.crit || e.heavy ? 0.22 : 0.09); break;
      case 'blocked': rig.shake(0.2); break;
      case 'slamLand': rig.shake(0.5); world.kettle.shock(e.pos.x, e.pos.z, 0.9); break;
      case 'hurt': rig.shake(HIT.shakeHurt); rig.kick(e.dx, e.dz, 0.3); break;
      case 'impact': rig.shake(0.12); world.kettle.shock(e.pos.x, e.pos.z, 0.4); break;
      case 'areaHit': rig.shake(e.heavy ? 0.55 : 0.3); world.kettle.shock(e.pos.x, e.pos.z, e.heavy ? 1 : 0.6); break;
      case 'shatter': rig.shake(0.5); break;
      case 'blast': rig.shake(0.5); break;
      case 'starLand': rig.shake(1); break;
      case 'spell': rig.shake(0.15); break;
      case 'weapon': if (save.gear.weapon !== e.id) { save.gear.weapon = e.id; writeSave(save); } break;
      case 'campCleared': save.progress.camps.push(CAMPS[e.index]!.id); writeSave(save); break;
      case 'respawn': rig.snap(e.pos, 0); break;
      case 'lanternLit': rig.shake(0.6); world.ignite(); save.progress.lanternLit = true; writeSave(save); break;
    }
  };

  // Debug builds can step frames by hand and place the camera; see README.
  let manual = false, debugView: ((c: THREE.Camera) => void) | null = null;
  const face = new THREE.Vector3(), pos = new THREE.Vector3(), lockPos = new THREE.Vector3(), camp: boolean[] = CAMPS.map(() => true);
  let last = performance.now(), time = 0, fps = 60, slow = 0, quick = 0;
  const frame = (now: number) => {
    const real = Math.max(0, (now - last) / 1000), dt = Math.min(real, 0.1); last = now;
    if (dt > 0) fps = lerp(fps, 1 / Math.max(real, 0.001), 0.06);
    renderer.info.reset();
    input.poll(dt, rig.yaw, sim.lockEnemy !== null);
    menu.pad(input.menuPressed.any);
    const wasFrozen = loop.frozen;
    if (playing) loop.advance(dt);
    for (const e of sim.events) handle(e);
    sim.events.length = 0;

    const p = sim.player, a = loop.alpha, frozen = loop.frozen || wasFrozen, live = playing ? dt : 0;
    if (playing || intro) time += dt;
    shared.uTime.value = time;
    pos.set(lerp(p.prev.x, p.pos.x, a), lerp(p.prev.y, p.pos.y, a), lerp(p.prev.z, p.pos.z, a));
    shared.uHero.value.set(pos.x, pos.y + 0.7, pos.z);

    if (intro) {
      // Title: slow drift around the hero, who is kept to the right of the logo.
      const t = 0.5 + Math.sin(time * 0.12) * 0.3, c = rig.camera;
      c.position.set(pos.x + Math.sin(t) * 3.4, pos.y + 0.85, pos.z + Math.cos(t) * 3.4);
      c.position.y = Math.max(c.position.y, sim.terrain.heightAt(c.position.x, c.position.z) + 0.5);
      c.lookAt(pos.x, pos.y + 0.98, pos.z);
      const off = innerWidth > 800 ? -innerWidth * 0.27 : 0; c.setViewOffset(innerWidth, innerHeight, off, 0, innerWidth, innerHeight);
    } else {
      if (rig.camera.view) { rig.camera.clearViewOffset(); }
      const k = sim.lockEnemy;
      if (k) lockPos.set(lerp(k.prev.x, k.pos.x, a), lerp(k.prev.y, k.pos.y, a) + k.def.height * 0.4, lerp(k.prev.z, k.pos.z, a));
      if (playing) rig.update(dt, pos, k ? lockPos : null, input.lookX, input.lookY);
      input.lookX = input.lookY = 0;
    }
    const animDt = frozen ? 0 : intro ? dt : live;
    hero.update(animDt, playing || intro ? dt : 0, time, pos, intro ? 1 : rig.heroVisibility);
    enemies.update(animDt * sim.enemyScale, live, time, a, frozen);
    CAMPS.forEach((_, i) => { camp[i] = sim.objective === 'camps' && !sim.campDone[i]; });
    debugView?.(rig.camera);
    world.update(dt, time, pos, rig.camera, camp, sim.objective === 'kindle');
    vfx.update(playing || intro ? (frozen ? dt * 0.35 : dt) : 0, hero, p.guaranteedCrit, sim.objective === 'lit');
    rig.camera.getWorldDirection(face); audio.listen(rig.camera.position, face);
    audio.update(sim.inCombat && playing, dt, time, playing);
    hud.update(live, a, fps);
    bloom.strength = 0.26 * (1 - world.room);
    composer.render(dt);

    // Step resolution down after a sustained slow spell; creep back up only when there is headroom.
    if (playing) {
      slow = real > 1 / 50 && real < 0.2 ? slow + dt : Math.max(0, slow - dt * 2); quick = real < 1 / 58 ? quick + dt : 0;
      if (slow > 1.2 && scale > 0.55) { scale = Math.max(0.55, scale - 0.12); slow = 0; quick = 0; resize(); }
      else if (quick > 12 && scale < 1) { scale = Math.min(1, scale + 0.06); quick = 0; resize(); }
    }
    if (!manual) requestAnimationFrame(frame);
  };

  applySettings(); hud.setVisible(false); menu.title();
  // Compile shaders before the first frame, including hidden pooled models.
  await renderer.compileAsync(scene, rig.camera).catch(() => {});
  if (import.meta.env.DEV || location.hash === '#debug') Object.assign(window, { wb: { sim, rig, renderer, input, hero, loop, play, world, audio, scale: () => scale, THREE,
    step: (ms: number, view?: (c: THREE.Camera) => void) => { manual = true; debugView = view ?? null; frame(last + ms); }, resume: () => { manual = false; debugView = null; last = performance.now(); requestAnimationFrame(frame); } } });
  last = performance.now();
  requestAnimationFrame(frame);
}

boot().catch((err: unknown) => {
  console.error(err);
  const m = document.querySelector<HTMLElement>('#menu')!;
  m.className = 'on pause';
  const panel = document.createElement('div'); panel.className = 'panel';
  const h = document.createElement('h2'); h.textContent = 'The game could not start';
  const q = document.createElement('p'); q.textContent = `This browser may have 3D graphics (WebGL 2) turned off. Details: ${err instanceof Error ? err.message : String(err)}`;
  panel.append(h, q); m.replaceChildren(panel);
});
