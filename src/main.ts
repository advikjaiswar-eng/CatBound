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
import { damp, lerp, smooth } from './core/math';
import { Sim } from './core/sim';
import type { SimEvent } from './core/events';
import { mapOf, placeOf } from './data/regions';
import { CAMPS, LANTERN, MAP, setMap, START } from './data/world';
import { TEXT } from './data/text';
import { HIT } from './data/tuning';
import { EnemyViews } from './enemies/enemyView';
import { Input } from './input/input';
import { HeroView } from './player/heroView';
import { freshSave, loadSave, writeSave } from './save/save';
import { Actors } from './story/actors';
import { Story, type Arrive } from './story/story';
import { Hud } from './ui/hud';
import { Menu } from './ui/menu';
import { TalkBox } from './ui/talk';
import { Vfx } from './vfx/vfx';
import { initPhysics } from './world/physics';
import { PlaceView, type Scenery } from './world/place';
import { WorldView } from './world/worldView';

/** `#debug,plain` runs the bare meadow without the story, for the locked reference screenshots. */
const FLAGS = location.hash.slice(1).split(','), PLAIN = FLAGS.includes('plain');
/** One lit meadow at noon, or most of an evening: how far an Ember lantern lifts the first region. */
const EMBER_MOOD = 0.18;
const WARM = { fluffmite: 7, dartmoth: 4, puffspitter: 3, kettleback: 2, dustbunny: 2, dustkit: 6, fizzbug: 2, snagmole: 2, hushbell: 1, knitwitch: 1, silkblade: 1 } as const;

async function boot() {
  const canvas = document.querySelector<HTMLCanvasElement>('#view')!, hudRoot = document.querySelector<HTMLElement>('#hud')!, curtain = document.querySelector<HTMLElement>('#curtain')!, dark = document.querySelector<HTMLElement>('#dark')!;
  await Promise.all([initPhysics(), assets.preload()]);
  const save = loadSave();

  /** Everything that belongs to the region the hero is standing in. Travelling throws it away and builds the next one. */
  const build = (arrive: Arrive | null) => {
    const st = save.story, region = PLAIN ? 'meadow' : st.region;
    setMap(mapOf(region));
    const sim = PLAIN ? new Sim({ seed: (Date.now() & 0xffff) + 1, lit: save.progress.lanternLit, cleared: save.progress.camps })
      : new Sim({ seed: (Date.now() & 0xffff) + 1, told: true, lit: Story.litIn(st, region), cleared: st.camps[region], quiet: st.lanterns[region]?.now === 'blaze' });
    sim.player.setWeapon(save.gear.weapon); sim.player.loadout = [...save.gear.spells];
    const loop = new FixedLoop(() => { if (story?.talk) return; sim.tick(input.intent); story?.tick(input.intent); input.consumeEdges(); });
    sim.onHitStop = (s) => loop.hitStop(s);
    const scene = new THREE.Scene(), rig = new CameraRig(sim);
    const story: Story | null = PLAIN ? null : new Story(st, sim, { save: () => writeSave(save), travel: (_, how) => { void travel(how); }, bark: (who, text) => hud.bark(who, text), title: (big, small) => hud.say(big, small, 6) });
    // Where the last road, or the light, puts you down.
    if (story && arrive !== null || st.step.meadow === 0 && !PLAIN) {
      let { x, z, yaw } = START;
      if (arrive === 'lantern') { const a = Math.atan2(START.x - LANTERN.x, START.z - LANTERN.z); x = LANTERN.x + Math.sin(a) * 3.8; z = LANTERN.z + Math.cos(a) * 3.8; yaw = a; }
      else if (arrive === 'gate') { const g = placeOf(region).gates.find((q) => !q.back); if (g) { const d = Math.hypot(g.x, g.z), k = (d - 6.5) / d; x = g.x * k; z = g.z * k; yaw = Math.atan2(-g.x, -g.z); } }
      // Chapter 1 opens with a cat climbing out of a lantern.
      else if (region === 'meadow' && st.step.meadow === 0) { x = LANTERN.x; z = LANTERN.z - 3; yaw = Math.PI; }
      sim.player.spawn(x, z, yaw);
    }
    const flame = () => st.lanterns[region]?.now ?? null;
    const world: Scenery = MAP ? new PlaceView(scene, sim, flame) : new WorldView(scene, sim.terrain, () => sim.objective === 'lit', () => (!PLAIN && flame() === 'ember' ? EMBER_MOOD : 1));
    if (world instanceof PlaceView) world.sail(story!.has('ship-gone'), true);
    const hero = new HeroView(sim, scene), enemies = new EnemyViews(sim, scene); enemies.warm(WARM);
    const vfx = new Vfx(scene, sim), actors = story ? new Actors(scene, sim, story) : null;
    hudRoot.replaceChildren(); const hud = new Hud(hudRoot, sim, rig, () => save.bindings); hud.story = story;
    return { sim, loop, scene, rig, story, world, hero, enemies, vfx, actors, hud };
  };
  type Level = ReturnType<typeof build>;
  const discard = (l: Level) => {
    l.sim.dispose();
    l.scene.traverse((o) => { const m = o as THREE.Mesh; if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose(); if (m.geometry) m.geometry.dispose(); if (m.material) for (const q of Array.isArray(m.material) ? m.material : [m.material]) q.dispose(); });
    l.world.sun.shadow.map?.dispose();
  };

  const input = new Input(canvas, () => save.bindings, () => save.settings);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.info.autoReset = false;
  let L = build(null);
  const audio = new Audio(() => save.settings, L.sim);
  const menu = new Menu(document.querySelector('#menu')!, save, input), talkBox = new TalkBox(document.querySelector('#talk')!, () => save.bindings);

  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.26, 0.45, 1.0), pass = new RenderPass(L.scene, L.rig.camera);
  composer.addPass(pass); composer.addPass(bloom); composer.addPass(new OutputPass());

  // --- quality and dynamic resolution ---
  let scale = 1;
  const resize = () => {
    const w = innerWidth, h = innerHeight, cap = save.settings.quality === 'high' ? 1.5 : 1;
    const ratio = Math.min(devicePixelRatio, cap) * scale, cam = L.rig.camera;
    renderer.setPixelRatio(ratio); renderer.setSize(w, h, false);
    composer.setPixelRatio(ratio); composer.setSize(w, h);
    cam.aspect = w / h; cam.updateProjectionMatrix();
  };
  const applySettings = () => {
    const s = save.settings, high = s.quality === 'high', { world, rig, hud } = L;
    bloom.enabled = high; world.grassScale = high ? 1 : 0.4; world.grassRange = high ? 62 : 36;
    const size = high ? 2048 : 1024;
    if (world.sun.shadow.mapSize.x !== size) { world.sun.shadow.mapSize.set(size, size); world.sun.shadow.map?.dispose(); world.sun.shadow.map = null; }
    rig.shakeScale = s.shake; hud.showNumbers = s.damageNumbers; hud.device = input.device; hud.refreshKeys(); audio.applyVolumes(); resize(); writeSave(save);
  };
  addEventListener('resize', resize);

  // --- flow ---
  let playing = false, intro = true, travelling = false;
  const arriveBanner = () => {
    const { hud, sim, story } = L;
    if (!story) { hud.say(sim.objective === 'lit' ? 'Welcome back' : 'Lantern Meadow', sim.objective === 'lit' ? 'The lantern kept your spot warm.' : TEXT.intro, 5); return; }
    if (story.step.id !== 'wake') hud.say(story.place.name, story.place.chapter, 4.5);
  };
  const play = () => {
    playing = input.playing = true; menu.close(); L.hud.setVisible(true); input.clear(); audio.unlock(); input.grab(); canvas.focus({ preventScroll: true });
    if (intro) { intro = false; L.rig.snap(L.sim.player.pos, L.sim.player.yaw); arriveBanner(); }
  };
  const pause = () => { if (!playing || travelling) return; playing = input.playing = false; input.clear(); input.release(); menu.pause(); };
  const openLoadout = () => { if (travelling || L.story?.talk) return; if (playing) { playing = input.playing = false; input.clear(); input.release(); menu.loadout(); } else if (menu.screen === 'loadout') play(); };
  input.onLoadout = openLoadout;
  menu.onGear = () => { L.sim.player.setWeapon(save.gear.weapon); L.sim.player.loadout = [...save.gear.spells]; writeSave(save); };
  input.onPause = () => { if (playing) pause(); else if (menu.screen === 'pause' || menu.screen === 'loadout') document.querySelector<HTMLElement>('#resume')?.click(); };
  input.onDevice = () => { L.hud.device = input.device; L.hud.refreshKeys(); };
  input.onFirstGesture = () => audio.unlock();
  menu.onPlay = play; menu.onChange = applySettings; menu.onSound = () => audio.ui();
  menu.onReset = () => { const f = freshSave(); save.progress = f.progress; save.story = f.story; writeSave(save); location.reload(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

  const connect = () => {
    const { hero, world, vfx } = L;
    hero.onSettle = () => audio.settle(); world.kettle.onRattle = (at, f) => audio.rattle(at, f);
    hero.onStep = (g) => { audio.step(g); vfx.footstep(g); };
    audio.follow(L.sim);
  };
  connect();

  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  /** The save already says where we are going. Draw the curtain, build it, and open again. */
  const travel = async (arrive: Arrive) => {
    if (travelling) return;
    travelling = true; input.clear(); const to = placeOf(save.story.region);
    curtain.children[0]!.textContent = to.name; curtain.children[1]!.textContent = to.chapter; curtain.classList.add('on');
    try {
      await wait(320);
      const old = L; L = build(arrive); connect(); pass.scene = L.scene; pass.camera = L.rig.camera; applySettings();
      L.rig.snap(L.sim.player.pos, L.sim.player.yaw); talkK = 0; spoken = null;
      L.world.update(0, time, new THREE.Vector3().copy(L.sim.player.pos), L.rig.camera, camp, false);
      await renderer.compileAsync(L.scene, L.rig.camera).catch(() => {});
      discard(old); L.hud.setVisible(true); await wait(700);
    } catch (err) { fail(err); return; }
    last = performance.now(); travelling = false; curtain.classList.remove('on'); arriveBanner();
  };

  const handle = (e: SimEvent) => {
    const { hero, enemies, vfx, hud, rig, world, story, sim } = L;
    audio.handle(e); vfx.handle(e); hero.handle(e); enemies.handle(e); hud.handle(e); story?.handle(e);
    switch (e.type) {
      case 'hit': rig.shake(e.crit ? HIT.shakeCrit : e.heavy ? HIT.shakeHeavy : HIT.shakeLight); rig.kick(e.dx, e.dz, e.crit || e.heavy ? 0.22 : 0.09); break;
      case 'blocked': rig.shake(0.2); break;
      case 'slamLand': rig.shake(0.5); world.kettle.shock(e.pos.x, e.pos.z, 0.9); break;
      case 'hurt': rig.shake(HIT.shakeHurt); rig.kick(e.dx, e.dz, 0.3); break;
      case 'impact': rig.shake(0.12); world.kettle.shock(e.pos.x, e.pos.z, 0.4); break;
      case 'areaHit': rig.shake(e.heavy ? 0.55 : 0.3); world.kettle.shock(e.pos.x, e.pos.z, e.heavy ? 1 : 0.6); break;
      case 'shatter': case 'blast': case 'phase': rig.shake(0.5); break;
      case 'starLand': rig.shake(1); break;
      case 'spell': case 'dazzle': case 'lift': rig.shake(0.15); break;
      case 'weapon': if (save.gear.weapon !== e.id) { save.gear.weapon = e.id; writeSave(save); } break;
      // `progress` is what older versions of the game read, and it only ever meant the meadow.
      case 'campCleared': if (!MAP) { const id = CAMPS[e.index]!.id; if (!save.progress.camps.includes(id)) save.progress.camps.push(id); writeSave(save); } break;
      case 'respawn': rig.snap(e.pos, sim.player.yaw); break;
      case 'swept': rig.snap(sim.player.pos, sim.player.yaw); break;
      case 'lanternLit': rig.shake(0.6); world.ignite(); if (!MAP) save.progress.lanternLit = true; writeSave(save); break;
    }
  };

  // --- the camera during a conversation ---
  let talkK = 0, spoken: object | null = null, pages = 0, side = 1;
  const q1 = new THREE.Quaternion(), shot = { pos: new THREE.Vector3(), look: new THREE.Vector3() }, q0 = new THREE.Quaternion();
  /** Over the hero's shoulder, from whichever side is clear, with both of them in frame. */
  const frameTalk = (hero: THREE.Vector3) => {
    const { story, sim, actors } = L, f = story!.facing;
    // The first thing anyone sees: a small door, and a cat in front of it.
    if (story!.step.id === 'wake') { shot.pos.set(hero.x + 1.9, hero.y + 0.75, hero.z - 3.7); shot.look.set(hero.x - 0.5, hero.y + 0.95, hero.z + 0.6); return true; }
    if (!f) return false;
    const near = Math.hypot(f.x - hero.x, f.z - hero.z), dx = (f.x - hero.x) / (near || 1), dz = (f.z - hero.z) / (near || 1), reach = Math.min(near, 6), who = story!.npcs.find((n) => n.x === f.x && n.z === f.z);
    const h = who ? actors?.headOf(who.id)?.y ?? hero.y + 1 : sim.terrain.heightAt(f.x, f.z) + (f === LANTERN ? 2.4 : 0.8), tall = Math.max(0, h - hero.y - 1.1);
    const mid = { x: hero.x + dx * reach * 0.5, y: hero.y + 0.95, z: hero.z + dz * reach * 0.5 };
    let best = -1;
    for (const s of [side, -side]) {
      const vx = dz * s * 0.86 - dx * 0.52, vz = -dx * s * 0.86 - dz * 0.52, len = 2.5 + reach * 0.42 + tall * 1.2, v = Math.hypot(vx, 0.2, vz), free = sim.physics.cameraSweep(mid, { x: vx / v, y: 0.2 / v, z: vz / v }, len);
      if (free > best + (s === side ? 0 : 0.6)) { best = free; if (actors) actors.aside = s; shot.pos.set(mid.x + (vx / v) * free, mid.y + (0.2 / v) * free, mid.z + (vz / v) * free); if (s !== side) side = s; }
    }
    shot.pos.y = Math.max(shot.pos.y, sim.terrain.heightAt(shot.pos.x, shot.pos.z) + 0.45);
    // Aim a little low, so faces sit above the page.
    shot.look.set(mid.x + dx * reach * 0.12, lerp(hero.y + 0.9, h, 0.5) - (story!.talk?.options ? 0.85 : 0.42), mid.z + dz * reach * 0.12); return true;
  };

  // Debug builds can step frames by hand and place the camera; see README.
  let manual = false, debugView: ((c: THREE.Camera) => void) | null = null;
  const face = new THREE.Vector3(), pos = new THREE.Vector3(), lockPos = new THREE.Vector3(); const camp: boolean[] = [];
  let last = performance.now(), time = 0, fps = 60, slow = 0, quick = 0;
  const frame = (now: number) => {
    const real = Math.max(0, (now - last) / 1000), dt = Math.min(real, 0.1); last = now;
    if (travelling) { if (!manual) requestAnimationFrame(frame); return; }
    const { sim, loop, rig, story, world, hero, enemies, vfx, actors, hud } = L;
    if (dt > 0) fps = lerp(fps, 1 / Math.max(real, 0.001), 0.06);
    renderer.info.reset();
    input.talking = playing && !!story?.talk;
    input.poll(dt, rig.yaw, sim.lockEnemy !== null);
    menu.pad(input.menuPressed.any);
    if (playing && story?.talk) {
      story.talk.age += dt; story.advance(input.talk.go, input.talk.move, input.talk.pick);
      if (story.talk && story.talk !== spoken) { pages++; hud.hush(); audio.page(); }
    }
    if (story && story.talk !== spoken) { if (!spoken) { pages = 0; if (story.talk) audio.page(); } spoken = story.talk; }
    const wasFrozen = loop.frozen;
    if (playing && !story?.talk) loop.advance(dt);
    for (const e of sim.events) handle(e);
    sim.events.length = 0;

    const p = sim.player, a = loop.alpha, frozen = loop.frozen || wasFrozen, live = playing ? dt : 0;
    if (playing || intro) time += dt;
    shared.uTime.value = time;
    pos.set(lerp(p.prev.x, p.pos.x, a), lerp(p.prev.y, p.pos.y, a), lerp(p.prev.z, p.pos.z, a));
    shared.uHero.value.set(pos.x, pos.y + 0.7, pos.z);

    if (intro) {
      // Title: slow drift around the hero, who is kept to the right of the logo.
      const t = 0.5 + Math.sin(time * 0.12) * 0.3 + (story ? p.yaw : 0), c = rig.camera;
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
      if (story && playing) {
        const talking = !!story.talk && frameTalk(pos); talkK += ((talking ? 1 : 0) - talkK) * damp(talking ? 5 : 7, dt);
        // The hero turns to whoever is speaking. The simulation is paused, so this costs nothing in a fight.
        if (story.talk && story.facing) { const want = Math.atan2(story.facing.x - pos.x, story.facing.z - pos.z), d = Math.atan2(Math.sin(want - p.yaw), Math.cos(want - p.yaw)); p.yaw += d * damp(8, dt); p.prevYaw = p.yaw; }
      }
      if (talkK > 0.002) {
        const c = rig.camera, k2 = story?.step.id === 'wake' ? 1 : smooth(0, 1, talkK); q0.copy(c.quaternion); c.position.lerp(shot.pos, k2); c.lookAt(shot.look); q1.copy(c.quaternion); c.quaternion.copy(q0).slerp(q1, k2);
      }
    }
    dark.classList.toggle('on', !!story && !intro && story.step.id === 'wake' && (!story.talk || pages < 2));
    const animDt = frozen ? 0 : intro ? dt : live;
    hero.update(animDt, playing || intro ? dt : 0, time, pos, intro ? 1 : lerp(rig.heroVisibility, 1, talkK));
    enemies.update(animDt * sim.enemyScale, live, time, a, frozen);
    CAMPS.forEach((_, i) => { camp[i] = sim.objective === 'camps' && !sim.campDone[i]; }); camp.length = CAMPS.length;
    actors?.update(playing || intro ? dt : 0, time, pos);
    if (story && world instanceof PlaceView) world.sail(story.has('ship-gone'), false);
    debugView?.(rig.camera);
    world.update(dt, time, pos, rig.camera, camp, sim.objective === 'kindle');
    vfx.update(playing || intro ? (frozen ? dt * 0.35 : dt) : 0, hero, p.guaranteedCrit, sim.objective === 'lit');
    rig.camera.getWorldDirection(face); audio.listen(rig.camera.position, face);
    audio.low = story?.flame === 'ember'; audio.update(sim.inCombat && playing, dt, time, playing);
    hud.update(live, a, fps); talkBox.update(story, input.device, playing); hudRoot.classList.toggle('talking', !!story?.talk);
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

  applySettings(); L.hud.setVisible(false); menu.title();
  // Compile shaders before the first frame, including hidden pooled models.
  await renderer.compileAsync(L.scene, L.rig.camera).catch(() => {});
  if (import.meta.env.DEV || FLAGS.includes('debug')) {
    const wb = { renderer, input, play, audio, save, travel, scale: () => scale, THREE,
      step: (ms: number, view?: (c: THREE.Camera) => void) => { manual = true; debugView = view ?? null; frame(last + ms); }, resume: () => { manual = false; debugView = null; last = performance.now(); requestAnimationFrame(frame); } };
    // Regions are rebuilt when travelling, so these always point at the current one.
    for (const k of ['sim', 'rig', 'hero', 'loop', 'world', 'story', 'actors', 'scene'] as const) Object.defineProperty(wb, k, { get: () => L[k], enumerable: true });
    Object.defineProperty(wb, 'travelling', { get: () => travelling }); Object.assign(window, { wb });
  }
  last = performance.now();
  requestAnimationFrame(frame);
}

const fail = (err: unknown) => {
  console.error(err);
  const m = document.querySelector<HTMLElement>('#menu')!;
  m.className = 'on pause';
  const panel = document.createElement('div'); panel.className = 'panel';
  const h = document.createElement('h2'); h.textContent = 'The game could not start';
  const q = document.createElement('p'); q.textContent = `This browser may have 3D graphics (WebGL 2) turned off. Details: ${err instanceof Error ? err.message : String(err)}`;
  panel.append(h, q); m.replaceChildren(panel);
};
boot().catch(fail);
