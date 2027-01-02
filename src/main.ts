import { ELITES } from './data/elites';
import { Bells } from './story/missions';
import * as THREE from 'three';
import './ui/style.css';
import { MOTION } from './ui/motion';
import { shared } from './assets/materials';
import { assets } from './assets/registry';
import { Audio } from './audio/audio';
import { CameraRig } from './camera/rig';
import { FixedLoop } from './core/loop';
import { clamp, damp, lerp, smooth } from './core/math';
import { Sim } from './core/sim';
import type { SimEvent } from './core/events';
import { mapOf, placeOf } from './data/regions';
import { CAMPS, LANTERN, MAP, REGION_IDS, setMap, START, type RegionId } from './data/world';
import { TEXT } from './data/text';
import { HIT } from './data/tuning';
import { EnemyViews } from './enemies/enemyView';
import { Input } from './input/input';
import { HeroView } from './player/heroView';
import { freshSave, loadSave, writeSave } from './save/save';
import { Actors, bodyFor } from './story/actors';
import { Director } from './story/director';
import { Film } from './story/film';
import { FAR, type Sign } from './story/crossing';
import { MOUNT } from './world/mount';
import { ClimbView } from './story/climbView';
import type { ClimbSign } from './story/climb';
import { CrossingView } from './story/crossingView';
import { Story, type Arrive, type Bench } from './story/story';
import { NAMES, STEPS } from './story/script';
import { CHARM_ART, face as portrait, ICON } from './ui/art';
import { CHARMS } from './data/charms';
import { artOf } from './ui/book';
import { nameOf } from './ui/sheet';
import { PlayLog } from './save/playlog';
import { finished, QUEST } from './story/quests';
import { Clear } from './story/errands';
import { lampsOf } from './story/pace';
import { another, freshStory, type StoryState, type UpgradeId } from './story/state';
import { keepsakes } from './story/quests';
import { Journey } from './road/journey';
import { JourneyView } from './road/journeyView';
import { Hud } from './ui/hud';
import { Menu } from './ui/menu';
import { TalkBox } from './ui/talk';
import { Cinema } from './vfx/cinema';
import { Vfx } from './vfx/vfx';
import { PHONE } from './core/device';
import { measure, VIEW } from './core/view';
import { Thumbs } from './ui/thumbs';
import { Arrival } from './story/arrival';
import { RESTS } from './story/rests';
import { recording, sceneMusic, type Mood } from './audio/score';
import { idleIntent } from './player/player';
import { distXZ } from './core/math';
import { initPhysics } from './world/physics';
import { PlaceView, type Scenery } from './world/place';
import { WorldView } from './world/worldView';

/** `#debug,plain` runs the bare meadow without the story, for the locked reference screenshots. */
const FLAGS = location.hash.slice(1).split(','), PLAIN = FLAGS.includes('plain');
/** One lit meadow at noon, or most of an evening: how far an Ember lantern lifts the first region. */
const EMBER_MOOD = 0.18;
const WARM = { fluffmite: 7, dartmoth: 4, puffspitter: 3, kettleback: 2, dustbunny: 2, fizzbug: 2, snagmole: 2, hushbell: 1, knitwitch: 1, silkblade: 1 } as const;

async function boot() {
  const canvas = document.querySelector<HTMLCanvasElement>('#view')!, hudRoot = document.querySelector<HTMLElement>('#hud')!, curtain = document.querySelector<HTMLElement>('#curtain')!;
  await Promise.all([initPhysics(), assets.preload()]);
  const save = loadSave();
  /** While looking round from the test buttons, the real story waits here, and nothing done meanwhile is written down. */
  let home: StoryState | null = null;
  const keep = () => { writeSave(home ? { ...save, story: home, progress: homeDone } : save); }; let homeDone = save.progress;

  /** Seconds left of a title that belongs to a scene, so it shows over the picture. */
  let titled = 0;
  /** The refugee ship can still be seen until the mountain is climbed. */
  const offing = (s: Story) => ['after', 'kindle', 'choose', 'glow', 'boat', 'sail', 'climb'].includes(s.step.id);
  /** Everything that belongs to the region the hero is standing in. Travelling throws it away and builds the next one. */
  const build = (arrive: Arrive | null) => {
    const st = save.story, region = PLAIN ? 'meadow' : st.region;
    setMap(mapOf(region));
    const sim = PLAIN ? new Sim({ seed: (Date.now() & 0xffff) + 1, lit: save.progress.lanternLit, cleared: save.progress.camps })
      : new Sim({ seed: (Date.now() & 0xffff) + 1, told: true, tough: st.life, lamps: lampsOf(st), lit: Story.litIn(st, region), cleared: st.camps[region], quiet: st.lanterns[region]?.now === 'blaze' });
    sim.player.setWeapon(save.gear.weapon); sim.player.loadout = [...save.gear.spells];
    const loop = new FixedLoop(() => { if (arrival.on) { if (arrival.wick && arrival.walk) sim.tick(Object.assign(idleIntent(), { moveX: Math.sin(sim.player.yaw) * 0.4, moveZ: Math.cos(sim.player.yaw) * 0.4, camYaw: sim.player.yaw })); return; } if (story?.talk || story?.film) return; if (story?.cross || story?.climb || story?.summit || story?.ride) { if (story.climb) input.intent.moveX *= -1; story.tick(input.intent); if (story.climb) input.intent.moveX *= -1; input.consumeEdges(); return; } sim.tick(input.intent); story?.tick(input.intent); input.consumeEdges(); });
    sim.onHitStop = (s) => loop.hitStop(s);
    const scene = new THREE.Scene(), rig = new CameraRig(sim);
    const story: Story | null = PLAIN ? null : new Story(st, sim, { save: () => keep(), travel: (_, how) => { void travel(how); }, bark: (who, text) => hud.bark(who, text), bench: (at, made) => { page(at === 'map' ? 'map' : 'craft', at, made); }, summit: () => { void top(); }, title: (big, small) => { hud.say(big, small, 6); titled = 6; }, word: (q) => hud.toast(portrait(q.by), `In ${nameOf(q.at)}`, `${NAMES[q.by]} wants a word`, 'word'), charm: (got) => { if (got.length > 2) hud.toast(CHARM_ART(got[0]!), 'Look under Weapons', `${got.length} charms to wear`); else for (const c of got) hud.toast(CHARM_ART(c), 'A charm to wear', CHARMS[c].name); }, feat: (got) => { const last = got[got.length - 1]!; menu.praise(last.id); if (got.length > 3) hud.toast(ICON.cup, 'For what you had already done', `${got.length} advancements`, 'long'); else for (const f of got) hud.toast(artOf(f.art), f.rank === 'crown' ? 'The end of a branch!' : f.rank === 'long' ? 'A long one, done!' : f.hidden ? 'A secret, found!' : 'Advancement made!', f.name, f.rank ?? ''); } });
    // Where the last road, or the light, puts you down.
    if (story && arrive !== null || st.step.meadow === 0 && !PLAIN) {
      let { x, z, yaw } = START;
      if (arrive === 'lantern') { const a = Math.atan2(START.x - LANTERN.x, START.z - LANTERN.z); x = LANTERN.x + Math.sin(a) * 3.8; z = LANTERN.z + Math.cos(a) * 3.8; /* Side on, or the lantern stands between him and the camera. */ yaw = a + 1.9; }
      else if (arrive === 'gate') { const g = placeOf(region).gates.find((q) => !q.back); if (g) { const d = Math.hypot(g.x, g.z), k = (d - 6.5) / d; x = g.x * k; z = g.z * k; yaw = Math.atan2(-g.x, -g.z); } }
      // Chapter 1 opens with a cat climbing out of a lantern.
      else if (region === 'meadow' && st.step.meadow === 0) { x = LANTERN.x; z = LANTERN.z - 3; yaw = Math.PI; }
      sim.player.spawn(x, z, yaw);
    }
    // The game was closed on the quay, or out on the water. Either way the boat is where it was.
    if (story?.step.do === 'cross') sim.player.spawn(9.6, 23, 0);
    let film: Film | null = null;
    const flame = () => st.lanterns[region]?.now ?? null;
    const world: Scenery = MAP ? new PlaceView(scene, sim, flame) : new WorldView(scene, sim.terrain, () => (film?.on ? film.lit : sim.objective === 'lit'), () => film?.on ? 1 : (!PLAIN && flame() === 'ember' ? EMBER_MOOD : 1));
    if (world instanceof PlaceView) world.sail(story!.has('ship-gone'), true, offing(story!));
    const hero = new HeroView(sim, scene), enemies = new EnemyViews(sim, scene); enemies.warm(WARM);
    const vfx = new Vfx(scene, sim), actors = story ? new Actors(scene, sim, story) : null, director = story ? new Director(sim, story, actors!) : null;
    film = story && region === 'meadow' && st.step.meadow === 0 ? new Film(scene, sim, story, actors!) : null;
    const water = story && actors && world instanceof PlaceView && region === 'harbour' ? new CrossingView(scene, sim, story, world, actors) : null;
    hudRoot.replaceChildren(); const hud = new Hud(hudRoot, sim, rig, () => save.bindings); hud.story = story; hud.onBook = () => page('map'); hud.onReady = (n) => thumbs.note(n);
    hud.onToast = () => { audio.foley('ring', 0.34, 1.5); audio.foley('chime', 0.3, 1.2); };
    const wall = water && world instanceof PlaceView ? new ClimbView(scene, sim, story!, world, actors!, water.moth) : null;
    // The cliff takes a moment to cut, so it is cut while the curtain is down if it is going to be needed soon.
    if (wall && (story!.step.id === 'sail' || story!.step.id === 'climb') && world instanceof PlaceView) world.cling();
    if (wall) wall.planted = (hand) => audio.foley(Math.random() < 0.2 ? 'stones' : 'soil', hand ? 0.2 : 0.1, 1 + Math.random() * 0.35);
    // Blows at the bench: sparks where the metal is, and the sound of it.
    if (actors) actors.shop.struck = (what, at) => {
      const add = (n: number, up: number, out: number, size: number, life: number, color: number, o: { grav?: number; stretch?: number; glow?: number; end?: number } = {}) => { for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, v = out * (0.35 + Math.random() * 0.8); vfx.parts.add({ x: at.x, y: at.y + 0.03, z: at.z, vx: Math.sin(a) * v, vz: Math.cos(a) * v, vy: up * (0.3 + Math.random() * 0.8), life: life * (0.6 + Math.random() * 0.7), size: size * (0.6 + Math.random() * 0.7), color, ...o }); } };
      if (what === 'blow') { add(16, 2.6, 2.3, 0.017, 0.5, 0xffb04a, { grav: 8, stretch: 0.9, glow: 1.5 }); audio.foley('clang', 0.42, 1.12 + Math.random() * 0.12); audio.foley('steel', 0.16, 0.8); }
      else if (what === 'grind') { add(5, 0.7, 0.25, 0.05, 0.9, 0x9fe8d0, { grav: -0.2, stretch: -1, end: 0.14 }); audio.foley('stones', 0.2, 1.35 + Math.random() * 0.2); }
      else if (what === 'pull') audio.foley(Math.random() < 0.5 ? 'strap' : 'twist', 0.34, 1 + Math.random() * 0.2);
      else if (what === 'dip') { add(26, 1.9, 0.5, 0.12, 1.3, 0xf4f8ff, { grav: -0.5, stretch: -1, end: 0.42 }); audio.foley('fire', 0.35, 1.9); audio.foley('drip', 0.4); }
      else if (what === 'splash') { add(14, 2.1, 0.9, 0.022, 0.6, 0xe8506a, { grav: 7, stretch: 0.5 }); audio.foley('drip', 0.5, 0.8 + Math.random() * 0.3); audio.foley('cloth', 0.2, 0.9); }
      else if (what === 'honey') { add(2, 0.2, 0.1, 0.02, 0.5, 0xffb52e, { grav: 3 }); audio.foley('drip', 0.16, 0.55 + Math.random() * 0.1); }
      else if (what === 'tick') audio.foley(Math.random() < 0.7 ? 'lid' : 'steel', 0.13, 1.9 + Math.random() * 0.5);
      else if (what === 'flour') { add(9, 0.7, 0.7, 0.07, 0.9, 0xfff6e4, { grav: 0.3, stretch: -1, end: 0.2 }); audio.foley('thud', 0.2, 1.25 + Math.random() * 0.2); audio.foley('cloth', 0.14, 0.8); }
      else if (what === 'buff') { add(5, 0.9, 0.9, 0.014, 0.5, 0xffc04a, { grav: 4, stretch: 0.6, glow: 1.3 }); audio.foley('stones', 0.11, 1.7 + Math.random() * 0.3); }
      else if (what === 'shave') { add(4, 1.1, 0.7, 0.035, 0.9, 0xecd0a0, { grav: 5 }); audio.foley('crack', 0.12, 1.5 + Math.random() * 0.4); audio.foley('cloth', 0.12, 1.5); }
      else if (what === 'cloth') audio.foley('cloth', 0.26, 1 + Math.random() * 0.25);
      else if (what === 'puff') { add(7, 1.3, 0.4, 0.016, 0.9, 0xff9a3c, { grav: -0.6, glow: 1.5 }); audio.foley('gust', 0.16, 1.5); audio.foley('ember', 0.25, 0.9); }
      else if (what === 'pour') { add(12, 0.9, 0.18, 0.08, 1.5, 0xf4f8ff, { grav: -0.35, stretch: -1, end: 0.3 }); audio.foley('drip', 0.34, 1.2); audio.foley('cup', 0.14, 1.1); }
      else if (what === 'sift') { add(6, 0.1, 0.35, 0.014, 0.5, 0xe6d09a, { grav: 6 }); audio.foley('soil', 0.18, 1.5 + Math.random() * 0.3); }
      else if (what === 'daub') { add(2, 0.8, 0.4, 0.016, 0.5, [0xe0384a, 0xffb52e, 0x4b84d6, 0x6fae62][Math.floor(Math.random() * 4)]!, { grav: 5 }); audio.foley('splat', 0.06, 1.9 + Math.random() * 0.3); }
      else if (what === 'knot') { audio.foley('strap', 0.34, 0.85 + Math.random() * 0.2); audio.foley('twist', 0.16, 1.2); }
      else if (what === 'rub') audio.foley('cloth', 0.16, 1.6 + Math.random() * 0.3);
      else if (what === 'string') audio.foley('pluck', 0.26, [1, 1.122, 1.26, 1.498, 1.682][Math.floor(Math.random() * 5)]!);
      else { add(10, 1, 0.6, 0.02, 0.8, 0xffe6a0, { grav: 0.6, glow: 1.4 }); audio.foley('chime', 0.22); }
    };
    return { at: region as RegionId, wall, sim, loop, scene, rig, story, world, hero, enemies, vfx, actors, director, film, water, hud };
  };
  type Level = ReturnType<typeof build>;
  const discard = (l: Level) => {
    l.sim.dispose();
    l.scene.traverse((o) => { const m = o as THREE.Mesh; if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose(); if (m.geometry) m.geometry.dispose(); if (m.material) for (const q of Array.isArray(m.material) ? m.material : [m.material]) { q.dispose(); for (const t of Object.values(q) as { isDataTexture?: boolean; isCanvasTexture?: boolean; dispose(): void }[]) if (t?.isDataTexture || t?.isCanvasTexture) t.dispose(); } (o as THREE.SkinnedMesh).skeleton?.dispose(); });
    l.world.sun.shadow.map?.dispose();
  };

  const arrival = new Arrival(document.querySelector('#arrive')!);
  const input = new Input(canvas, () => save.bindings, () => save.settings), thumbs = new Thumbs(document.querySelector('#touch')!, input.touch);
  document.body.classList.toggle('touch', input.device === 'touch');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.info.autoReset = false;
  let L = build(null);
  const audio = new Audio(() => save.settings, L.sim);
  const menu = new Menu(document.querySelector('#menu')!, save, input), talkBox = new TalkBox(document.querySelector('#talk')!, () => save.bindings);

  /** Everything on these pages goes through one lens, whether it is being played or watched. */
  const cinema = new Cinema(renderer), stage0 = { scene: L.scene as THREE.Scene, camera: L.rig.camera as THREE.PerspectiveCamera };

  // --- quality and dynamic resolution ---
  let scale = 1;
  const resize = () => {
    // A finger that was down before the phone turned is now somewhere else.
    if (measure(input.device === 'touch', save.settings.screen === 'wide', save.settings.pad === 'right')) input.touch.clear();
    const { w, h } = VIEW, high = save.settings.quality === 'high', cap = PHONE ? (high ? 2 : 1.5) : high ? 1.5 : 1;
    const ratio = Math.min(devicePixelRatio, cap) * scale, cam = L.rig.camera;
    renderer.setPixelRatio(ratio); renderer.setSize(w, h, false);
    cinema.size(w, h, ratio);
    cam.aspect = w / h; cam.updateProjectionMatrix();
  };
  const applySettings = () => {
    const s = save.settings, high = s.quality === 'high', { world, rig, hud } = L;
    cinema.quality = high ? 'high' : 'low'; world.grassScale = high ? 1 : 0.4; world.grassRange = high ? 62 : 36;
    const size = high ? 2048 : 1024;
    if (world.sun.shadow.mapSize.x !== size) { world.sun.shadow.mapSize.set(size, size); world.sun.shadow.map?.dispose(); world.sun.shadow.map = null; }
    rig.shakeScale = s.shake; hud.showNumbers = s.damageNumbers; audio.applyVolumes(); resize(); hud.device = input.device; hud.refreshKeys(); keep();
  };
  addEventListener('resize', resize);
  // Phones report the new size late when they are turned.
  addEventListener('orientationchange', () => { setTimeout(resize, 120); setTimeout(resize, 450); });

  // --- flow ---
  let playing = false, intro = true, travelling = false;
  const arriveBanner = () => {
    const { hud, sim } = L; hud.say(sim.objective === 'lit' ? 'Welcome back' : 'Lantern Meadow', sim.objective === 'lit' ? 'The lantern kept your spot warm.' : TEXT.intro, 5);
  };
  /** The whole screen where the phone allows it, and held sideways if asked. iPhones allow neither, so `measure` turns the page instead. */
  const wide = () => {
    if (input.device !== 'touch' || !PHONE) return;
    const o = screen.orientation as unknown as { lock?: (o: string) => Promise<void>; unlock?: () => void } | undefined;
    const hold = () => { try { if (save.settings.screen === 'wide') void o?.lock?.('landscape')?.catch(() => {}); else o?.unlock?.(); } catch { /* not here */ } };
    if (document.fullscreenElement) hold(); else try { void document.documentElement.requestFullscreen?.({ navigationUI: 'hide' })?.then(hold).catch(() => {}); } catch { /* not here */ }
  };
  const play = () => {
    wide();
    playing = input.playing = true; menu.close(); L.hud.setVisible(!intro && !arrival.on && !trip); input.clear(); audio.unlock(); input.grab(); canvas.focus({ preventScroll: true });
    // The game was closed somewhere on the way to Act 2, or the save is from before there was one.
    if (intro && L.story?.bound && !trip) { intro = false; L.rig.snap(L.sim.player.pos, L.sim.player.yaw); playing = input.playing = false; void embark().catch((e: unknown) => { console.error(e); }).then(play); return; }
    if (intro) { if (L.story) arrival.begin(L.story.s, { short: false, lead: 1.1, walk: false, film: L.story.step.do === 'film' }); else { intro = false; L.hud.setVisible(true); L.rig.snap(L.sim.player.pos, L.sim.player.yaw); arriveBanner(); } }
  };
  // --- a private note of how long things take, for whoever is playing ---
  const plog = new PlayLog((() => { try { return localStorage; } catch { return null; } })()); menu.plog = plog; let duelling = true;
  for (const e of ['keydown', 'pointerdown', 'pointermove', 'touchstart', 'wheel'] as const) document.addEventListener(e, () => plog.touch(), { passive: true });
  addEventListener('pagehide', () => plog.save()); document.addEventListener('visibilitychange', () => { if (document.hidden) plog.save(); });
  /** Places looked at with the test buttons are not play. */
  const note = (real: number) => {
    const s = L.story; if (!s || home || real > 1 || document.hidden || L.sim.player.speedXZ > 0.5 && (plog.touch(), false)) return; const st = s.s, p = L.sim.player, reading = menu.screen === 'book';
    if (away) { const d = away.lab.lab.duel; duelling = d.wick.hp > 0; } else duelling = true; if (!playing && !reading && !away && !trip) return;
    const job = s.side.job?.q.id ?? st.track, near = () => { const c = [...CAMPS].map((o) => ({ o, d: Math.hypot(o.x - p.pos.x, o.z - p.pos.z) })).sort((a, b) => a.d - b.d)[0]; return c && c.d < 30 ? c.o.name : `loose ones in ${nameOf(st.region)}`; };
    const fight = away ? 'the Snuffer' : L.sim.inCombat ? (s.side.work instanceof Clear && s.side.work.wave >= 0 ? `${s.side.job ? QUEST[s.side.job.q.id]!.name : 'Marrow\'s ring'}` : near()) : null;
    plog.tick(real, { region: st.region, place: nameOf(st.region), reached: s.reached, step: s.step.id, quest: job, done: Object.keys(st.quests).filter((q) => QUEST[q] && finished(st, q)), fight, alive: away ? duelling : p.alive, x: p.pos.x, z: p.pos.z, kind: fight ? 'fighting' : reading ? 'reading' : s.talk || s.staging ? 'talking' : trip || s.film || arrival.on ? 'watching' : 'walking' });
  };
  const pause = () => { if (!playing || travelling || leaving) return; playing = input.playing = false; input.clear(); input.release(); menu.pause(); };
  const openLoadout = () => { if (travelling || L.story?.scene) return; if (playing) { playing = input.playing = false; input.clear(); input.release(); menu.loadout(); } else if (menu.screen === 'loadout') play(); };
  input.onLoadout = openLoadout;
  const page = (p: 'map' | 'journal' | 'craft', bench: Bench | null = null, made: UpgradeId | null = null) => {
    if (travelling || !L.story || !bench && L.story.scene || arrival.on || intro) return; if (menu.page === p) { play(); return; } if (!playing && menu.screen !== 'book' && menu.screen !== 'loadout') return;
    if (playing) { playing = input.playing = false; input.clear(); input.release(); } menu.book(p, bench, made);
  };
  input.onBook = page; menu.story = () => (intro ? null : L.story); menu.onKept = () => keep();
  menu.canLive = () => !home && !intro && (save.story.flags.journey === true || L.story?.after === true); menu.onLife = () => { save.story = another(save.story, keepsakes(save.story).map((q) => q.id)); save.progress = freshSave().progress; keep(); location.reload(); };
  menu.onGear = () => { L.sim.player.setWeapon(save.gear.weapon); L.sim.player.loadout = [...save.gear.spells]; keep(); };
  input.onPause = () => { if (playing) pause(); else if (menu.screen === 'pause' || menu.screen === 'loadout' || menu.screen === 'book') document.querySelector<HTMLElement>('#resume')?.click(); };
  input.onDevice = () => { document.body.classList.toggle('touch', input.device === 'touch'); resize(); L.hud.device = input.device; L.hud.refreshKeys(); };
  input.onFirstGesture = () => { if (!away) audio.unlock(); menu.wake(); };
  menu.onPlay = play; menu.onChange = applySettings; menu.onSound = () => audio.ui(); MOTION.lock = (hard) => { if (!playing) audio.lock(hard); };
  menu.onReset = () => { const f = freshSave(); save.progress = f.progress; save.story = f.story; keep(); location.reload(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

  const connect = () => {
    const { hero, world, vfx } = L;
    hero.onSettle = () => audio.settle(); world.kettle.onRattle = (at, f) => audio.rattle(at, f);
    hero.onStep = (g) => { audio.step(g); vfx.footstep(g); };
    audio.follow(L.sim);
  };
  connect();

  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  /** The Snuffer. The combat test's own fight, laid over this page while everything here stands still. */
  let away: Awaited<ReturnType<typeof import('./duel/mount').mount>> | null = null, leaving = false;
  const fight = async (film: boolean, met?: () => void, resume = false, felled?: () => void, blow = false, chose?: (l: 'blaze' | 'ember') => void, set: 'blaze' | 'ember' | null = null) => {
    if (away || leaving) return null; leaving = true; playing = input.playing = false; input.clear(); menu.close(); L.hud.setVisible(false); curtain.classList.add('on');
    try {
      const [{ mount }] = await Promise.all([import('./duel/mount'), wait(720)]); audio.away(true); const s = save.settings, touch = input.device === 'touch';
      return await new Promise<{ how: 'won' | 'left'; light: 'blaze' | 'ember' | null }>((done, bad) => { mount({ arm: save.gear.weapon, volume: s.master * (0.35 + 0.65 * s.sfx), music: Math.min(1, s.music * 1.6), shake: Math.min(1, s.shake), sens: s.sensitivity, quality: s.quality === 'low' ? 'low' : 'medium', touch, swap: touch && s.pad === 'right', size: () => VIEW, film, met, resume, felled, last: blow, chose, set, past: L.story ? { blaze: Object.values(L.story.s.lanterns).filter((l) => l?.now === 'blaze').length, ship: L.story.has('helped') ? 'helped' : L.story.has('silent') ? 'silent' : 'spoke' } : undefined, sea: recording('amb-sea'),
        done: (how, arm, light) => { if (save.gear.weapon !== arm) { save.gear.weapon = arm; L.sim.player.setWeapon(arm); } keep(); curtain.classList.add('on'); void wait(720).then(() => { away?.close(); away = null; done({ how, light }); }); } }).then((r) => { away = r; curtain.classList.remove('on'); r.enter(); }, bad); });
    } finally { leaving = false; audio.away(false); last = performance.now(); curtain.classList.remove('on'); }
  };
  /** The lamp at the top, and who is standing beside it. He is met once: after that the player goes straight to the fight. */
  const top = async () => {
    const s = L.story!; try { const r = await fight(!s.has('faced') && !s.has('felled'), () => { s.s.flags.faced = true; keep(); }, s.has('felled'), () => { s.s.flags.faced = s.s.flags.felled = true; keep(); }, false, (l) => { delete s.s.flags['mount-blaze']; delete s.s.flags['mount-ember']; s.s.flags[`mount-${l}`] = true; keep(); }, s.has('mount-blaze') ? 'blaze' : s.has('mount-ember') ? 'ember' : null), won = r?.how === 'won'; s.fought(won, r?.light ?? null); if (won) { L.rig.snap(L.sim.player.pos, L.sim.player.yaw); await embark(); } } catch (e) { console.error(e); s.fought(false); } play();
  };
  /** The road to Act 2, over whatever is standing behind it. It starts in the dark, so the curtain can go up on nothing. */
  let trip: { J: Journey; view: JourneyView; /** From the test button: nothing is kept. */ test: boolean } | null = null;
  const embark = async (test = false) => {
    if (trip || !L.story) return; leaving = true; curtain.classList.add('on'); await wait(400);
    try { const view = new JourneyView(); view.calm = save.settings.shake === 0 || matchMedia('(prefers-reduced-motion: reduce)').matches; view.onStep = () => audio.foley('soil', 0.16, 0.9 + Math.random() * 0.2); void audio.score?.load('journey'); view.scene.traverse((o) => { o.userData.was = o.visible; o.visible = true; }); await renderer.compileAsync(view.scene, view.camera).catch(() => {}); view.scene.traverse((o) => { o.visible = o.userData.was as boolean; }); L.hud.setVisible(false); trip = { J: new Journey(), view, test }; stage0.scene = view.scene; stage0.camera = view.camera; }
    finally { leaving = false; last = performance.now(); curtain.classList.add('cut'); curtain.classList.remove('on'); void curtain.offsetWidth; curtain.classList.remove('cut'); }
  };
  /** Home again, and it is still coming down. */
  const ashore = () => {
    const t = trip; if (!t) return; trip = null; audio.trip = null; if (!t.test) { L.story!.sailed(); if (L.story!.region === 'harbour') L.sim.player.spawn(8, 12, Math.atan2(LANTERN.x - 8, LANTERN.z - 12)); } stage0.scene = L.scene; stage0.camera = L.rig.camera; t.view.dispose(); input.clear(); L.hud.setVisible(true); L.rig.snap(L.sim.player.pos, L.sim.player.yaw); L.rig.update(0, pos.set(L.sim.player.pos.x, L.sim.player.pos.y, L.sim.player.pos.z), null, 0, 0); arrival.corner(L.story!.place.name); audio.score?.sting('s_place', 0.5, 5);
  };
  /** One frame of it. The islands stand still underneath. */
  const passage = (dt: number) => {
    const { J, view, test } = trip!; input.talking = playing; input.asking = false; input.poll(dt, 0, false); menu.pad(input.menuPressed.any); const held = input.talk.held;
    if (playing) { if (J.card) { if (!test && !L.story!.after) L.story!.sailed(); if (input.talk.go) J.go(); } else if (held > 0.75) J.skip(); J.update(dt); for (const c of J.cues) audio.foley(c.cut, c.gain, c.rate); if (J.done) { ashore(); return; } }
    view.update(J, playing ? dt : 0); view.camera.aspect = VIEW.w / VIEW.h; view.camera.updateProjectionMatrix(); fit(view.camera, dt, false); audio.trip = J.heard; view.camera.getWorldDirection(face); audio.listen(view.camera.position, face); audio.update({ ...mood(0), over: playing && J.t < 94 && !J.card ? 'journey' : null, from: J.t, combat: false, talk: false, room: 0 }, dt, J.t, playing);
    talkBox.update(null, input.device, playing, J.card ? 0 : clamp(held / 0.75, 0, 1), { line: '', dark: J.dark, alone: true, card: J.card, title: J.card ? { big: 'Act 2 is coming', small: 'The islands are still there.' } : J.title ? { big: 'ACT TWO: ASH', small: '' } : false }); hudRoot.classList.add('talking'); document.body.classList.remove('rowing', 'climbing'); thumbs.update(false, input.touch.held, false); aimTrip(view, J, dt); cinema.render(stage0.scene, stage0.camera, dt);
  };
  menu.canSkip = () => !!trip && !trip.J.card || L.story?.cross?.steering === true || L.story?.climb?.steering === true; menu.skipName = () => (trip ? 'Skip the journey' : L.story?.climb ? 'Skip to the next ledge' : 'Skip the crossing'); menu.onSkip = () => { trip?.J.skip(); L.story?.cross?.skip(); L.story?.climb?.skip(); play(); };
  // The test button touches nothing in the story: no flag is set, and the choice made there is thrown away. Seen through, it goes on into the journey, the way the story does.
  menu.onEnding = () => { fight(false, undefined, false, undefined, true).then((r) => (r?.how === 'won' ? embark(true) : undefined)).then(play).catch((e: unknown) => { console.error(e); curtain.classList.remove('on'); menu.pause(); }); };
  menu.onFight = () => { fight(true).then(play).catch((e: unknown) => { console.error(e); curtain.classList.remove('on'); menu.pause(); }); };
  // Test buttons: stand in any chapter, see it in each light, and go home to find nothing changed.
  const visit = (to: RegionId, how: Arrive = 'start', light: 'blaze' | 'ember' | null = null, at = 0, spot?: { x: number; z: number }, then?: () => void) => {
    if (travelling || trip || away) return; if (!home) { home = save.story; homeDone = structuredClone(save.progress); } const k = REGION_IDS.indexOf(to), s = freshStory(); s.region = to; s.petals = 60; s.upgrades = { ...home.upgrades };
    REGION_IDS.forEach((r, i) => { s.step[r] = i < k ? 99 : 0; if (i <= k) s.flags[`seen-${r}`] = true; if (i < k) s.lanterns[r] = { now: i % 2 ? 'ember' : 'blaze', first: 'ember' }; }); if (k > 1) s.flags.joined = true;
    // The very first step is the opening film, and the steps after the lamp are for walking about in.
    s.step[to] = light ? 99 : at || (to === 'meadow' ? 1 : 0); if (light) { s.lanterns[to] = { now: light, first: light }; if (k > 0) s.flags.joined = true; } if (at) s.flags['ship-gone'] = s.flags.spoke = true; save.story = s; play(); void travel(how).then(() => { if (spot) { L.sim.player.carry(spot.x, spot.z); L.sim.player.yaw = L.sim.player.prevYaw = 0; L.rig.snap(L.sim.player.pos, 0); } then?.(); });
  };
  let bigs = 0;
  menu.onWarp = (w) => {
    if (w === 'home') { if (!home || travelling) return; save.story = home; save.progress = homeDone; home = null; play(); void travel(Story.litIn(save.story, save.story.region) ? 'lantern' : 'start'); }
    else if (w === 'light') { const r = save.story.region, now = save.story.lanterns[r]?.now; visit(r, 'lantern', !now ? 'blaze' : now === 'blaze' ? 'ember' : null); }
    // Kettle Rise, with the other nests left alone, a few steps from the barricade.
    else if (w === 'group') visit('meadow', 'start', null, STEPS.meadow.findIndex((q) => q.id === 'camps'), { x: 6, z: 40 });
    // The old one in each place in turn, at home, with Wick a little way off.
    else if (w === 'big') { const r = REGION_IDS[bigs++ % REGION_IDS.length]!, q = ELITES[r]; visit(r, 'start', 'blaze', 0, { x: q.x, z: q.z - 15 }, () => L.story?.lair.come()); }
    else if (w === 'rescue') visit('meadow', 'start', null, STEPS.meadow.findIndex((q) => q.id === 'kindle'));
    else if (w === 'sail' || w === 'climb') visit('harbour', 'start', null, STEPS.harbour.findIndex((q) => q.id === w));
    else visit(w);
  };
  menu.visiting = () => !!home;
  /** The save already says where we are going. Draw the curtain, build it, and open again. */
  const travel = async (arrive: Arrive) => {
    if (travelling) return; const from = L.at;
    travelling = true; input.clear(); const to = save.story.region, seen = save.story.flags[`seen-${to}`] === true; save.story.flags[`seen-${to}`] = true;
    curtain.classList.add('on'); const music = audio.score?.ready(to);
    try {
      await wait(720);
      const old = L; L = build(arrive); connect(); if (arrive === 'cart') { L.story!.arrive(from); L.actors!.cart.update(0, time, new THREE.Vector3().copy(L.sim.player.pos)); L.actors!.cart.camera(0, L.rig.camera, 0, 0); } stage0.scene = L.scene; stage0.camera = L.rig.camera; applySettings();
      L.rig.snap(L.sim.player.pos, L.sim.player.yaw); line = -1; voice = '';
      L.world.update(0, time, new THREE.Vector3().copy(L.sim.player.pos), L.rig.camera, camp, false);
      await renderer.compileAsync(L.scene, L.rig.camera).catch(() => {});
      discard(old); L.hud.setVisible(false); await Promise.race([music, wait(2500)]);
    } catch (err) { fail(err); return; }
    last = performance.now(); travelling = false;
    // On the cart nothing stops for a title. The name goes by in the corner.
    if (arrive === 'cart') { L.hud.setVisible(true); arrival.corner(L.story!.place.name); audio.score?.sting('s_place', 0.6, 4); curtain.classList.remove('on'); return; }
    arrival.begin(save.story, { short: seen, lead: 0, walk: arrive !== 'lantern' }); arrival.update(0, 0); curtain.classList.add('cut'); curtain.classList.remove('on'); void curtain.offsetWidth; curtain.classList.remove('cut');
  };

  const handle = (e: SimEvent) => {
    const { hero, enemies, vfx, hud, rig, world, story, sim } = L;
    audio.handle(e); vfx.handle(e); hero.handle(e); enemies.handle(e); hud.handle(e); story?.handle(e);
    switch (e.type) {
      case 'hit': rig.shake(e.crit ? HIT.shakeCrit : e.heavy ? HIT.shakeHeavy : HIT.shakeLight); rig.kick(e.dx, e.dz, e.crit || e.heavy ? 0.22 : 0.09); break;
      case 'blocked': rig.shake(0.2); break;
      case 'parry': rig.shake(e.sharp ? 0.42 : 0.25); rig.kick(-e.dx, -e.dz, 0.12); break; case 'guard': rig.shake(0.25); break; case 'rage': rig.shake(0.3); break;
      case 'slamLand': rig.shake(0.5); world.kettle.shock(e.pos.x, e.pos.z, 0.9); break;
      case 'hurt': rig.shake(HIT.shakeHurt); rig.kick(e.dx, e.dz, 0.3); break;
      case 'impact': rig.shake(0.12); world.kettle.shock(e.pos.x, e.pos.z, 0.4); break;
      case 'areaHit': rig.shake(e.heavy ? 0.55 : 0.3); world.kettle.shock(e.pos.x, e.pos.z, e.heavy ? 1 : 0.6); break;
      case 'shatter': case 'blast': case 'phase': rig.shake(0.5); break;
      case 'starLand': rig.shake(1); break;
      case 'spell': case 'dazzle': case 'lift': rig.shake(0.15); break;
      case 'weapon': if (save.gear.weapon !== e.id) { save.gear.weapon = e.id; keep(); } break;
      // `progress` is what older versions of the game read, and it only ever meant the meadow.
      case 'campCleared': if (!MAP) { const id = CAMPS[e.index]!.id; if (!save.progress.camps.includes(id)) save.progress.camps.push(id); keep(); } break;
      case 'respawn': rig.snap(e.pos, sim.player.yaw); break;
      case 'swept': rig.snap(sim.player.pos, sim.player.yaw); break;
      case 'lanternLit': rig.shake(0.6); world.ignite(); if (!MAP) save.progress.lanternLit = true; keep(); break;
    }
  };

  let line = -1, voice = '';
  const ground = (x: number, z: number) => Math.max(L.sim.terrain.heightAt(x, z), L.sim.sea ?? -1e9);
  /** Small names, once each, before the trouble starts. */
  const corners = () => {
    const { story, sim } = L; if (!story || story.scene || sim.inCombat || story.step.do === 'boss') return; const p = sim.player.pos, r = RESTS[story.region];
    const say = (id: string, name: string) => { const k = `at-${story.region}-${id}`; if (story.has(k)) return false; story.s.flags[k] = true; arrival.corner(name); audio.score?.sting('s_place', 0.7, 3.4); return true; };
    if (distXZ(r, p) < 7 && say('rest', r.name)) return; for (const c of CAMPS) if (distXZ(c, p) < c.radius + 11 && say(c.id, c.name)) return;
  };
  /** What the music should be doing, from what the story is doing. */
  let boss = false, flameWas: string | null = null, regionWas = '', coda = 0, stepWas = '';
  const mood = (dt: number): Mood => {
    const { story, sim } = L, region = story?.region ?? 'meadow', flame = story?.flame ?? (sim.objective === 'lit' ? 'blaze' : null), talk = !!story?.talk && !arrival.on, m = audio.score, fight = !!story?.bossEnemy && !story.scene, step = `${region}:${story?.step.id}`;
    if (region !== regionWas) { regionWas = region; flameWas = flame; boss = false; stepWas = step; }
    if (flame !== flameWas) { flameWas = flame; if (flame) m?.sting(flame === 'blaze' ? 's_blaze' : 's_ember', 1, 6); }
    if (boss && !story?.bossEnemy && sim.player.alive) m?.sting('s_win', 1, 7); boss = !!story?.bossEnemy && (boss || sim.inCombat);
    if (step !== stepWas) { if (story && ['yarn', 'jars', 'strays', 'bells', 'seek', 'hold', 'trail', 'pages'].includes(stepWas.split(':')[1]!)) m?.sting('s_done', 0.9, 3); stepWas = step; }
    const scene = story && talk && !story.resting ? sceneMusic(region, story.step.id) : null;
    // The last piece of the act is allowed to finish after people stop talking.
    if (scene === 'end') coda = 40; else if (sim.inCombat || arrival.on || story?.cross || story?.climb) coda = 0; else coda = Math.max(0, coda - dt);
    const over = intro && !arrival.on ? 'menu' : L.film?.on && playing ? 'film' : arrival.on ? null : story?.resting && story.talk ? 'rest' : fight && sim.inCombat ? 'boss' : scene ?? (coda > 0 ? 'end' : null);
    return { region, flame, combat: sim.inCombat && playing, over, from: over === 'film' ? story!.film?.t ?? 0 : 0, talk, still: !playing && !intro, faint: sim.player.hp < sim.player.maxHp * 0.3 && sim.player.alive, hushed: !!story?.after, room: story?.cross ? 1 - smooth(0.02, 0.3, story.cross.along) : story?.climb || story?.summit ? 0 : 1 };
  };

  // Debug builds can step frames by hand and place the camera; see README.
  let manual = false, debugView: ((c: THREE.Camera) => void) | null = null;
  const face = new THREE.Vector3(), pos = new THREE.Vector3(), lockPos = new THREE.Vector3(); const camp: boolean[] = [];
  let last = performance.now(), time = 0, fps = 60, slow = 0, quick = 0;
  /** On a tall screen the same lens would show a keyhole, so it opens up. The shots themselves are planned as before. */
  let rise = 0;
  const fit = (cam: THREE.PerspectiveCamera, dt: number, up: boolean) => {
    // Held upright, the thumbs cover the bottom half, so everything worth seeing moves above them.
    rise += ((up && cam.aspect < 0.9 ? 0.15 : 0) - rise) * damp(5, dt); if (rise > 0.002) cam.setViewOffset(VIEW.w, VIEW.h, 0, VIEW.h * rise, VIEW.w, VIEW.h);
    if (cam.aspect >= 1.25) return; const v = cam.fov, k = clamp(1.25 / cam.aspect, 1, 1.6); cam.fov = 2 * THREE.MathUtils.radToDeg(Math.atan(Math.tan(THREE.MathUtils.degToRad(v) / 2) * k)); cam.updateProjectionMatrix(); cam.fov = v; };
  /** What the sea sounds like, one thing at a time. */
  const sea = (s: Sign, c: NonNullable<Story['cross']>) => {
    const w = L.water!;
    switch (s) {
      case 'stroke': audio.stroke(0.5 + 0.35 * c.pull); break; case 'pull': audio.stroke(1); audio.foley('swing', 0.3, 0.8); break;
      case 'knock': audio.knock({ x: pos.x + (FAR.x - pos.x) * 0.1, y: pos.y + 5, z: pos.z + 13 }); break;
      case 'fold': audio.foley('paper', 0.28); break; case 'afloat': w.launch(); audio.foley('drip', 0.35); break; case 'aground': audio.foley('creak', 0.5, 0.9); break;
      case 'swing': audio.foley('swing', 0.55, 0.85); break; case 'whack': audio.foley('thud', 0.7, 1.1); audio.foley('cloth', 0.4); w.bump(0.2); break; case 'sunk-foe': audio.foley('thud', 0.7, 1.25); audio.foley('splat', 0.5, 0.8); w.bump(0.25); break;
      case 'smash': audio.foley('crack', 0.7, 0.9); w.bump(0.2); L.sim.emit({ type: 'petals', pos: { ...L.sim.player.pos }, amount: 2 }); L.story!.s.petals += 2; break;
      case 'scrape': audio.foley('crack', 0.8, 0.7); audio.foley('creak', 0.7, 0.8); w.bump(1); break; case 'bite': audio.foley('thud', 0.8, 0.8); audio.foley('creak', 0.5); w.bump(0.8); break;
      case 'swamp': audio.foley('splat', 0.9, 0.6); audio.foley('boom', 0.5, 0.8); w.bump(1.2); break; case 'ride': audio.foley('splat', 0.45, 0.7); w.bump(0.35); break; case 'wave': audio.foley('boom', 0.28, 0.6); tip('wave'); break;
      case 'gust': audio.foley('gust', 0.75, 0.8); tip('lean'); break; case 'rear': audio.foley('drip', 0.8, 0.8); tip('oar'); break; case 'wash': audio.foley('boom', 0.6, 0.6); audio.foley('splat', 0.8, 0.5); break; case 'find': audio.foley('ring', 0.3, 1); break; case 'under': break;
    }
  };
  /** And the rock. */
  const rock = (s: ClimbSign, c: NonNullable<Story['climb']>) => {
    const w = L.wall!;
    switch (s) {
      case 'step': break; case 'reach': break; case 'jump': audio.foley('cloth', 0.5, 1.1); break; case 'land': audio.foley('land', 0.5); w.chips(5); break; case 'grab': audio.foley('soil', 0.5, 0.9); w.chips(4); break;
      case 'slip': audio.foley('stones', 0.6); w.chips(12); w.bump(0.8); break; case 'fell': audio.foley('yowl', 0.35); audio.foley('gust', 0.5, 1.2); break; case 'gust': audio.foley('gust', 0.95, 0.7); tip('hold'); break;
      case 'trickle': audio.foley('stones', 0.42, 1.5); tip('stone'); break; case 'stone': audio.foley('swing', 0.4, 0.6); break; case 'struck': audio.foley('thud', 0.9, 0.9); audio.foley('stones', 0.7); w.chips(14); w.bump(1.4); break;
      case 'crumble': audio.foley('crack', 0.6, 0.8); audio.foley('stones', 0.6, 0.8); w.pop(c.u, c.v - 0.4); break; case 'rest': audio.foley('fire', 0.2, 1.2); break;
      case 'haul': audio.foley('cloth', 0.6, 0.85); audio.foley('soil', 0.5, 0.8); w.chips(6); break; case 'snap': audio.foley('crack', 0.95, 1.1); audio.foley('stones', 0.8); audio.foley('yowl', 0.3, 1.2); w.chips(18); w.bump(1.5); break; case 'saved': audio.foley('soil', 0.6); audio.foley('cloth', 0.5, 1.2); break;
      case 'knock': audio.knock({ x: MOUNT.x, y: Math.max(pos.y + 6, MOUNT.high - 30), z: pos.z + 6 }, 0.55 + 1.1 * c.high); if (c.v > 80) w.bump(0.25); break;
    }
  };
  // --- small instructions, each said the first time it matters and not after ---
  const told = new Set<string>(); let tipNow = '', tipT = 0;
  const tip = (id: string) => { if (told.has(id)) return; told.add(id); tipNow = id; tipT = 4.2; };
  const tips = (dt: number) => {
    const c = L.story?.cross, u = L.story?.climb; tipT = Math.max(0, tipT - (playing ? dt : 0));
    if (c?.steering) { if (c.rowed < 2.5 && c.t < 14 && c.along < 0.1) return 'row'; if (c.rocks.some((r) => r.z > c.z && r.z < c.z + 15)) tip('pull'); if (c.junk.some((j) => j.gone < 0 && Math.hypot(j.x - c.x, j.z - c.z) < 4.5)) tip('oar'); }
    if (u?.steering) { if (u.rest === 0 && u.moved < 2.5) return 'climb'; if (u.rest === 0 && u.v >= 14.9 && u.u < 7.2 && u.u > 5) tip('leap'); if (u.v > 41.3) tip('wax'); if (u.v > 64.2 && u.v < 71 && u.u < -2) tip('loose'); }
    return (c?.steering || u?.steering) && tipT > 0 ? tipNow : '';
  };
  const planks = document.createElement('div'); planks.id = 'hull'; planks.setAttribute('aria-label', 'Boat'); planks.innerHTML = '<b>Boat</b><i></i><i></i><i></i><i></i><i></i>'; document.querySelector('#touch')!.before(planks); let hullKey = '';
  const hull = (c: Story['cross']) => { const on = !!c && playing && (c.phase === 'row' || c.phase === 'wash') && c.along > 0.1, key = `${on}|${c?.hull}`; if (key === hullKey) return; const was = Number(hullKey.split('|')[1]); hullKey = key; planks.classList.toggle('on', on); if (!c) return; planks.querySelectorAll('i').forEach((e, i) => e.classList.toggle('off', i >= c.hull)); planks.classList.remove('hit'); if (c.hull < was) { void planks.offsetWidth; planks.classList.add('hit'); } };
  let shown: unknown = null, turnX = 0, turnY = 0, afloat = false, riding = false, rut = 1;
  /** What is in focus. While somebody is playing, everything is. In a scene, whoever is in it. */
  const sharp = { near: 0, far: 60, blur: 0, film: 0 }, sunAt = new THREE.Vector3(), eye = new THREE.Vector3(), ahead = new THREE.Vector3();
  const focus = (near: number, far: number, blur: number, film: number, dt: number, cut = false) => {
    const k = cut ? 1 : damp(6, dt), L0 = cinema.look; sharp.near = lerp(sharp.near, near, k); sharp.far = lerp(sharp.far, far, k); sharp.blur = lerp(sharp.blur, blur, k); sharp.film = lerp(sharp.film, film, cut ? 1 : damp(4, dt)); L0.near = sharp.near; L0.far = sharp.far; L0.blur = sharp.blur; L0.film = sharp.film;
  };
  let seenCut = -1;
  const aimLens = (dt: number) => {
    const { world, story, rig, film, actors, director } = L, l = cinema.look, cam = rig.camera; cam.getWorldPosition(eye); cam.getWorldDirection(ahead); const room = world.room;
    sunAt.copy(world.sun.position).sub(world.sun.target.position).normalize(); l.sun = sunAt; l.tint.copy(world.sun.color); l.rays = 0.34 * (1 - 0.6 * room); l.glow = 0.34 * (1 - 0.7 * room);
    if (film?.on) { const d = film.aim.distanceTo(eye), cut = film.cut !== seenCut; seenCut = film.cut; focus(d * 0.62, d * 1.3 + 0.4, 0.95 * (1 - smooth(9, 16, d)), 1, dt, cut); l.glow = 0.5; l.rays = 0.6; return; }
    seenCut = -1; const k = director?.k ?? 0; if (k <= 0 || !actors) { focus(Math.min(sharp.near, 2), Math.max(sharp.far, 30), 0, arrival.on && !intro ? 0.7 : 0, dt); return; }
    let a = 1e9, b = 0; const see = (p: THREE.Vector3) => { const d = face.copy(p).sub(eye).dot(ahead), out = face.length(); if (d > 0.3 && d > out * 0.8 && d < 14) { a = Math.min(a, d); b = Math.max(b, d); } };
    for (const h of actors.heads()) see(h.at); see(pos2.set(pos.x, pos.y + 0.9, pos.z)); if (b > 0 && director!.aiming) see(director!.aiming);
    if (b > 0 && story?.talk) focus(a * 0.72 - 0.2, b * 1.16 + 0.5, 0.9 * k * (1 - smooth(7, 13, b)), k, dt); else focus(sharp.near, sharp.far, 0, k, dt); l.glow = lerp(l.glow, 0.45 * (1 - 0.5 * room), k);
  };
  const pos2 = new THREE.Vector3(); let placeWas = '';
  const aimTrip = (view: JourneyView, J: Journey, dt: number) => {
    const s = J.shot, l = cinema.look, d = Math.hypot(s.ax - s.x, s.ay - s.y, s.az - s.z), cut = J.place !== placeWas; placeWas = J.place; l.sun = J.place === 'sand' ? view.sun0 : null; l.tint.setRGB(1, 0.82, 0.55); l.rays = 0.5; l.glow = J.place === 'deep' ? 0.3 : 0.5;
    focus(J.place === 'deep' ? 0.3 : d * 0.55, J.place === 'deep' ? 1.1 : d * 1.35 + 0.4, 0.85 * (1 - smooth(5, 12, d)), 1, dt, cut);
  };
  const frame = (now: number) => {
    const real = Math.max(0, (now - last) / 1000), dt = Math.min(real, 0.1); last = now; if (!travelling) note(real);
    if (travelling || away) { if (!manual) requestAnimationFrame(frame); return; }
    if (trip) { renderer.info.reset(); if (dt > 0) fps = lerp(fps, 1 / Math.max(real, 0.001), 0.06); passage(dt); pace(real, dt); if (!manual) requestAnimationFrame(frame); return; }
    shared.uAsh.value = L.story?.after ? 1 : 0;
    const { sim, loop, rig, story, world, hero, enemies, vfx, actors, hud } = L; const apart = !!(story?.cross || story?.climb || story?.summit || story?.ride);
    if (dt > 0) fps = lerp(fps, 1 / Math.max(real, 0.001), 0.06);
    renderer.info.reset();
    input.talking = playing && (arrival.on || !!(story?.talk || story?.film));
    input.asking = !!story?.talk?.options; input.poll(dt, story?.cross || story?.climb ? 0 : rig.yaw, sim.lockEnemy !== null);
    menu.pad(input.menuPressed.any);
    const held = input.talk.held;
    if (playing && arrival.on) {
      if (input.talk.go) arrival.skip(); arrival.update(dt, dt);
      if (intro && !arrival.leaving) { intro = false; rig.snap(sim.player.pos, sim.player.yaw); }
      if (arrival.music) { audio.score?.sting(arrival.music, 1, arrival.music === 's_place' ? 3 : 10.5); arrival.music = null; }
      if (!arrival.on) { hud.setVisible(true); input.clear(); }
    } else if (playing) {
      arrival.update(0, dt); corners();
      // Bristle has just pointed at them, so look that way.
      const job = story?.mission ?? null; if (job !== shown && !story?.talk) { shown = job; if (job instanceof Bells) rig.snap(sim.player.pos, Math.atan2(job.mid.x - sim.player.pos.x, job.mid.z - sim.player.pos.z)); }
    }
    if (playing && story?.talk) {
      const t = story.talk; t.age += dt; story.advance(input.talk.go, input.talk.move, input.talk.pick);
      // Lines move on by themselves. Pictures always do.
      if (story.talk === t && !t.options) { if (held > 0.75) story.skip(); else if (t.age > t.secs && (save.settings.autoplay || !t.text)) story.next(); }
    }
    if (story?.talk) {
      if (story.talk.n !== line) { const t = story.talk; line = t.n; hud.hush(); if (t.cue.sfx) audio.foley(t.cue.sfx); if (t.text && !t.options && t.who !== voice) audio.speak(voice = t.who); if (t.options) audio.page(); }
    } else { line = -1; voice = ''; }
    const wasFrozen = loop.frozen;
    if (playing && !story?.talk && !story?.film) loop.advance(dt);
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
      const off = VIEW.w > VIEW.h * 1.25 && VIEW.w > 560 ? -VIEW.w * 0.27 : 0; c.setViewOffset(VIEW.w, VIEW.h, off, 0, VIEW.w, VIEW.h);
    } else {
      if (rig.camera.view) { rig.camera.clearViewOffset(); }
      const k = sim.lockEnemy;
      if (k) lockPos.set(lerp(k.prev.x, k.pos.x, a), lerp(k.prev.y, k.pos.y, a) + k.def.height * 0.4, lerp(k.prev.z, k.pos.z, a));
      if (playing && !apart) rig.update(dt, pos, k ? lockPos : null, input.lookX, input.lookY);
      if (apart) { turnX = playing ? input.lookX : 0; turnY = playing ? input.lookY : 0; }
      input.lookX = input.lookY = 0;
      if (story?.talk && story.facing && playing) { const want = Math.atan2(story.facing.x - pos.x, story.facing.z - pos.z), d = Math.atan2(Math.sin(want - p.yaw), Math.cos(want - p.yaw)); p.yaw += d * damp(8, dt); p.prevYaw = p.yaw; }
      if (playing && !apart) L.director?.update(dt, pos, rig.camera);
    }
    if (!intro && playing) arrival.camera(rig.camera, pos, p.yaw, ground);
    const film = L.film; let showing = false;
    if (film && actors) {
      if (film.on && playing) {
        if (story!.film!.t === 0 && world instanceof WorldView) world.setMood(1);
        film.update(dt, time, rig.camera); if (film.on && held > 0.75) film.finish();
        for (const c of film.sounds) audio.foley(c.cut, c.gain, c.rate); film.sounds = [];
        if (!film.on) { arrival.corner(story!.place.name); audio.score?.sting('s_place', 0.8, 4); pos.set(p.pos.x, p.pos.y, p.pos.z); rig.snap(p.pos, p.yaw); rig.update(0, pos, null, 0, 0); if (world instanceof WorldView) world.setMood(0); }
        else pos.set(p.pos.x, p.pos.y, p.pos.z);
      }
      showing = film.on; actors.snowNow = showing ? film.snow : null;
    }
    // The cart, and then whoever is on it.
    const ride = story?.ride ?? null; if (ride) { if (actors!.wick.emote !== 'sit') actors!.wick.play('sit'); if (playing && input.intent.interactPressed && ride.t > 0.6) { input.intent.interactPressed = false; ride.skip(); } } else if (riding) { actors?.wick.play('none'); rig.snap(p.pos, p.yaw); rig.update(0, pos.set(p.pos.x, p.pos.y, p.pos.z), null, 0, 0); }
    if (ride && !riding) audio.foley('creak', 0.4); riding = !!ride;
    // The boat first, then whoever is in it.
    const water = L.water, rowing = story?.cross ?? null, wall = L.wall, up = story?.climb ?? null; if (water && !apart && afloat) { rig.snap(p.pos, p.yaw); rig.update(0, pos.set(p.pos.x, p.pos.y, p.pos.z), null, 0, 0); } water?.update(playing || intro ? dt : 0, loop.alpha); if (rowing) pos.copy(water!.hero); wall?.update(playing || intro ? dt : 0, loop.alpha); if (up) pos.copy(wall!.hero); if (ride) { const c = actors!.cart; c.update(playing ? dt : 0, time, pos, loop.alpha); pos.copy(c.seat); p.yaw = p.prevYaw = ride.walk.yaw; } hero.on = wall?.paws ?? null; hero.blown = up ? wall!.wind : null;
    if (rowing && !afloat) audio.oars(); afloat = !!rowing || !!up; audio.afloat = rowing ? 1 - rowing.dark : 0; hero.bare = afloat || !!ride; audio.height = up ? up.high : -1; audio.squall = up ? up.blowing + 0.25 * up.warning : rowing ? rowing.blowing * 0.8 : 0;
    const stage = showing ? film!.focus : pos; hero.acting = story && (story.scene || !actors?.wick.idle) ? actors!.wick : null;
    const animDt = frozen ? 0 : intro ? dt : live;
    hero.update(animDt, playing || intro ? dt : 0, time, pos, intro ? 1 : showing ? (film!.wick ? 1 : 0) : lerp(rig.heroVisibility, 1, L.director?.k ?? 0));
    enemies.eye = rig.camera.position; enemies.update(animDt * sim.enemyScale, live, time, a, frozen);
    CAMPS.forEach((_, i) => { camp[i] = !showing && sim.objective === 'camps' && !sim.campDone[i]; }); camp.length = CAMPS.length;
    if (actors) { const c = rig.camera; c.getWorldDirection(face); actors.lens = { x: c.position.x, z: c.position.z, dx: face.x, dz: face.z }; }
    actors?.update(playing || intro ? dt : 0, time, stage);
    if (ride) { const c = actors!.cart; c.camera(playing ? dt : 0, rig.camera, turnX, turnY); turnX = turnY = 0; if (playing && (rut -= dt * ride.speed) < 0) { rut = 2.2 + Math.random() * 2; audio.foley(Math.random() < 0.3 ? 'creak' : 'soil', 0.14, 0.7 + Math.random() * 0.3); if (Math.random() < 0.07) audio.foley('sheep', 0.25, 0.9); } }
    if (story && world instanceof PlaceView) world.sail(story.has('ship-gone'), false, offing(story));
    water?.play(playing ? dt : 0, time, hero.paws, rig.camera);
    if (rowing) {
      water!.camera(playing ? dt : 0, rig.camera, turnX, turnY); turnX = turnY = 0; if (water!.folded) { water!.folded = false; audio.foley('paper', 0.22, 1.15); }
      for (const s of rowing.signs) sea(s, rowing);
    }
    wall?.play(playing ? dt : 0, time, rig.camera);
    if (up) { wall!.camera(playing ? dt : 0, rig.camera, turnX, turnY); turnX = turnY = 0; for (const s of up.signs) rock(s, up); up.signs.splice(0); }
    rowing?.signs.splice(0);
    debugView?.(rig.camera); fit(rig.camera, dt, input.device === 'touch' && !intro && !arrival.on && (!story?.scene || !!rowing?.steering || !!up?.steering));
    world.update(dt, time, stage, rig.camera, camp, sim.objective === 'kindle');
    vfx.feet.x = pos.x; vfx.feet.z = pos.z; vfx.update(playing || intro ? (frozen ? dt * 0.35 : dt) : 0, hero, p.guaranteedCrit, sim.objective === 'lit');
    rig.camera.getWorldDirection(face); audio.listen(rig.camera.position, face);
    audio.update(mood(dt), dt, time, playing);
    hud.update(live, a, fps); talkBox.update(story, input.device, playing, clamp(held / 0.75, 0, 1), showing ? film : ride ? { line: ride.line?.text ?? '', who: ride.line ? 'Hob' : '', dark: 0, title: false, hint: ride.t > 1.2 ? 'ride' : '' } : water && (apart || water.dark > 0) ? { line: '', dark: Math.max(rowing || !apart ? water.dark : 0, wall!.dark), title: false, hint: tips(dt) } : null); hull(rowing); hudRoot.classList.toggle('talking', !!story?.scene); titled = Math.max(0, titled - dt); hudRoot.classList.toggle('titled', titled > 0 || !!story?.talk?.cue.cam);
    thumbs.job(up ? 'Grip' : rowing ? 'Pull' : 'Dodge'); thumbs.update(input.device === 'touch' && playing && !input.talking && (!story?.scene || !!rowing?.steering || !!up?.steering) && !arrival.on, input.touch.held, sim.lockEnemy !== null); document.body.classList.toggle('rowing', afloat); document.body.classList.toggle('climbing', !!up);
    aimLens(dt); cinema.render(stage0.scene, stage0.camera, dt);

    // Step resolution down after a sustained slow spell; creep back up only when there is headroom.
    pace(real, dt);
    if (!manual) requestAnimationFrame(frame);
  };
  const pace = (real: number, dt: number) => {
    if (playing) {
      slow = real > 1 / 50 && real < 0.2 ? slow + dt : Math.max(0, slow - dt * 2); quick = real < 1 / 58 ? quick + dt : 0;
      if (slow > 1.2 && scale > (PHONE ? 0.65 : 0.55)) { scale = Math.max(PHONE ? 0.65 : 0.55, scale - 0.12); slow = 0; quick = 0; resize(); }
      else if (quick > 12 && scale < 1) { scale = Math.min(1, scale + 0.06); quick = 0; resize(); }
    }
  };

  applySettings(); L.hud.setVisible(false); menu.title();
  // Compile shaders before the first frame, including hidden pooled models.
  await renderer.compileAsync(L.scene, L.rig.camera).catch(() => {});
  if (import.meta.env.DEV || FLAGS.includes('debug')) {
    const wb = { bodyFor, assets, renderer, cinema, input, arrival, enter: play, pause, embark, get trip() { return trip; }, /** Straight in, without the arrival. */ play: () => { play(); if (arrival.on) { arrival.finish(); if (intro) { intro = false; L.rig.snap(L.sim.player.pos, L.sim.player.yaw); } L.hud.setVisible(true); } }, audio, save, travel, scale: () => scale, THREE,
      step: (ms: number, view?: (c: THREE.Camera) => void) => { manual = true; debugView = view ?? null; frame(last + ms); }, resume: () => { manual = false; debugView = null; last = performance.now(); requestAnimationFrame(frame); } };
    // Regions are rebuilt when travelling, so these always point at the current one.
    for (const k of ['sim', 'rig', 'hero', 'loop', 'world', 'story', 'actors', 'scene', 'director', 'film', 'water', 'wall'] as const) Object.defineProperty(wb, k, { get: () => L[k], enumerable: true });
    Object.defineProperty(wb, 'travelling', { get: () => travelling }); Object.defineProperty(wb, 'duel', { get: () => away?.lab.lab ?? null }); Object.assign(wb, { fight }); Object.assign(window, { wb });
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
