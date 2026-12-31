import * as THREE from 'three';
import { shared } from '../assets/materials';
import { assets } from '../assets/registry';
import { lerp } from '../core/math';
import { air, clean, dusk } from './air';
import { figures } from './bodies';
import { court } from './court';
import { Beat, Duel, parried, type Act, type DuelEvent } from './duel';
import { BELL, LIGHTS, type Moment } from './ending';
import { Eye } from './eye';
import { Fx } from './fx';
import { loadPaint } from './fxkit';
import { gauge, words, type Reading, type Rig } from './gauge';
import { BINDS, Hands, mend, nameOf, type Binds, type Job } from './hands';
import { ALL, MOVES, type Name } from './keeper';
import { Lens, TIERS, type Quality } from './lens';
import { Panel, WAITS, type Waits } from './panel';
import { POWER_IDS, POWERS, TRICK_IDS, TRICKS } from './powers';
import { Parting } from './parting';
import { Warn } from './warn';
import { Props } from './props';
import { ARMS } from './arms';
import { WEAPON_IDS, type WeaponId } from '../data/weapons';
import { LANTERN } from './court';
import { TALE } from './tale';
import { calibrate, controls } from './settings';
import { Sound } from './sound';
import { Thumbs } from './thumbs';

const FRESH = { volume: 0.8, music: 0.8, /** How plainly his blows are told ahead. */ warn: 'full' as Warn['level'], sens: 1, shake: 1, speed: 1, practice: false, shapes: false, calm: false, quality: 'medium' as Quality, only: '' as '' | Name, offset: 0, arm: 'sword' as WeaponId, ability: 'purr' as Waits, /** Which list of controls was saved. */ story: true, /** The entrance, each time a fight is started from the menu. */ film: true, version: 3, binds: BINDS as Binds };
/** What the story game brings to the fight, and what it wants to be told. */
export interface Host { arm: WeaponId; volume: number; music: number; shake: number; sens: number; quality: Quality; touch: boolean; swap: boolean; size: () => { w: number; h: number }; /** Play his entrance first. */ film: boolean; /** The fight is over and won, or the player has walked away from it. */ done: (how: 'won' | 'left', arm: WeaponId) => void }

function remembered(KEEP: string) {
  const settings = structuredClone(FRESH); try { const old = JSON.parse(localStorage.getItem(KEEP) ?? 'null') as Partial<typeof settings> | null; if (old) { const version = old.version ?? 1; Object.assign(settings, old, { version: 3, binds: mend(old.binds, version) }); } } catch { /* nothing saved, or not allowed to */ }
  if (!WEAPON_IDS.includes(settings.arm)) settings.arm = 'sword';
  if (settings.only && !(settings.only in MOVES)) settings.only = ''; settings.offset = Math.max(-60, Math.min(60, Number(settings.offset) || 0)); return settings;
}

const words60 = (n: number) => n === 0 ? 'none' : `${Math.abs(n)} ms ${n > 0 ? 'earlier' : 'later'}`;
/** His snuffer is dark iron near the floor and catches the sky as he lifts it, so a raised arm is always the brightest thing about him. */
const LIFT = 'outgoingLight *= mix(0.42, 1.0, smoothstep(0.8, 1.9, wP.y));';

/** Everything the fight needs, in one page or laid over another. */
export async function room(root: Document | ShadowRoot, host: Host | null = null) {
  const KEEP = host ? 'whiskerbound-fight' : 'whiskerbound-room', settings = remembered(KEEP), over = new AbortController(), { signal } = over, size = host?.size ?? (() => ({ w: innerWidth, h: innerHeight }));
  if (host) Object.assign(settings, { arm: host.arm, volume: host.volume, music: host.music, shake: host.shake, sens: host.sens, story: false, only: '', speed: 1, practice: false, shapes: false });
  await Promise.all([host ? null : assets.preload(), loadPaint()]);
  const canvas = root.querySelector<HTMLCanvasElement>('#view')!, menu = root.querySelector<HTMLElement>('#menu')!, hud = root.querySelector<HTMLElement>('#hud')!;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene(), duel = new Duel((Date.now() & 0xffff) + 1), view = figures(scene, duel), eye = new Eye(), props = new Props(scene, duel, view), parting = new Parting(scene, duel, view.keeper, props.coat), warp = new THREE.Scene(), fx = new Fx(scene, warp, duel, view), warn = new Warn(scene, duel, view), sound = new Sound(duel), panel = new Panel(hud, duel);
  // Both fighters stand under the same sky as the stones, with the light behind them on their edges.
  const movers = [...scene.children]; for (const m of movers) {
    const his = m === view.keeper.root || m === view.keeper.cloth; m.userData.moves = true; const under = (o: THREE.Object3D | null, r: THREE.Object3D) => { for (; o; o = o.parent) if (o === r) return true; return false; };
    // Weapons first: a material is only treated once, and these must shine more than the hands that hold them.
    for (const arms of [true, false]) m.traverse((o) => { const q = (o as THREE.Mesh).material as THREE.Material | undefined, armed = under(o, view.wick.rack) || under(o, view.keeper.pole); if (q && 'isMeshStandardMaterial' in q && armed === arms) dusk(q, armed ? { rim: his ? 2.6 : 1.5, thin: his ? 1.8 : 3, fill: his ? 6 : 2, gain: his ? 5 : 2.6, body: 0.4, still: true, extra: his ? LIFT : '' } : his ? { rim: 1.3, fill: 0.3, dim: 0.8, body: 1, still: true } : q.userData.craft?.key?.startsWith('fur') ? { rim: 1.1, thin: 5, fill: 0.5, dim: [0.42, 0.55, 0.92], body: 1, still: true } : { rim: 1.2, thin: 3.6, fill: 0.6, dim: 0.8, body: 1, still: true }); });
  }
  if (!(settings.quality in TIERS)) settings.quality = 'medium'; const yard = court(scene, renderer, { floor: TIERS[settings.quality].floor, aniso: TIERS[settings.quality].aniso, quick: settings.quality === 'low' }), lens = new Lens(renderer, scene, eye.camera, air.uWarm, warp); yard.update(0, 0, eye.camera.position, view.wick.root.position, view.keeper.root.position); yard.around(); clean(scene);
  const furs: THREE.InstancedBufferGeometry[] = []; for (const m of movers) m.traverse((o) => { if (o.name === 'fur') furs.push((o as THREE.Mesh).geometry as THREE.InstancedBufferGeometry); });
  let scale = 1; const resize = () => { lens.quality = settings.quality; lens.scale = scale; const { w, h } = size(); lens.size(w, h, Math.min(devicePixelRatio, 1.5)); eye.camera.aspect = w / h; eye.camera.updateProjectionMatrix(); const T = TIERS[settings.quality]; for (const g of furs) g.instanceCount = T.fur; (yard.flakes.geometry as THREE.InstancedBufferGeometry).instanceCount = T.ash; }; addEventListener('resize', resize, { signal }); resize();

  /** The court answers how well you are doing. A sharp parry lights a candle; a hit blows out two. */
  const ring = (e: DuelEvent) => { if (e.type === 'begin') yard.candles.set(0); else if (e.type === 'hush') yard.candles.set(24); else if (e.type === 'puff') { yard.candles.snuff(2, Math.atan2(LANTERN.x, LANTERN.z)); } else if (e.type === 'entered') { yard.candles.set(0); if (e.skipped) { view.wick.tick(true); view.keeper.tick(true); eye.snap(duel); } } else if (e.type === 'end') dies(e.what, e.n); else if (e.type === 'blow' && e.ruling === 'sharp') yard.candles.light(eye.yaw); else if (e.type === 'blow' && e.ruling === 'hit') yard.candles.snuff(2, eye.yaw); };
  /** He takes every light with him when he gets up. His own bell gives them back, eight at a time, and at the end they go out by themselves. */
  const dies = (what: Moment, n: number) => { const C = yard.candles, L = Math.atan2(LANTERN.x, LANTERN.z); if (what === 'cut') { view.wick.tick(true); view.keeper.tick(true); eye.snap(duel); if (duel.ending?.part === 'rise' && C.count < 12) C.set(24); if (duel.ending?.part === 'alone') C.set(24); if (duel.ending?.skipped) C.set(0); } else if (what === 'gather') C.snuff(2, L + Math.PI); else if (what === 'bell') { for (let i = 0; i < 8; i++) C.light([L, L + 2.1, L - 2.1][(n + i) % 3]!); } else if (what === 'out') C.snuff(2, Math.PI);
    const j = ({ fell: 0.12, break: 0.4, stuck: 0.16, knees: 0.05, bell: 0.04 + 0.03 * n, knock: 0.012 } as Partial<Record<Moment, number>>)[what]; if (j) eye.kick(j, what === 'break' ? 0.7 : 0, 1); };
  /** What the camera does about it. Ordinary cuts hardly move it. */
  const look = (e: DuelEvent) => { ring(e); if (e.type === 'cut') eye.kick(e.heavy ? 0.03 : 0.008); else if (e.type === 'blow') { if (parried(e.ruling)) eye.kick(e.ruling === 'clean' ? 0.016 : e.last ? 0.045 : 0.03, e.n % 2 ? -0.7 : 0.7, 0.5); else if (e.ruling === 'guard') eye.kick(0.04); else if (e.ruling === 'hit') eye.kick(0.09, 0.5, -0.8); } else if (e.type === 'floor') eye.kick(duel.entrance ? 0.3 : e.attack === 'Bell Drop' ? 0.12 : 0.05); else if (e.type === 'leap') eye.kick(0.03, 0, 1); else if (e.type === 'quake') eye.kick(e.by === 'star' ? 0.12 : 0.05, 0, 1); else if (e.type === 'pop') eye.kick(0.09); else if (e.type === 'singe' && e.by === 'thunder') eye.kick(0.07); else if (e.type === 'won' && !duel.ending) eye.kick(0.08); else if (e.type === 'pin') eye.kick(0.14); else if (e.type === 'knock') eye.kick(0.02, 0, 1); else if (e.type === 'save') eye.kick(0.06, 0.6, 0.4); };
  fx.onSound = (c, who) => sound.cue(c.cut, c.take, c.gain, who);
  /** Fewer grey flakes while the lantern is dead, and every one there is once it burns. */
  const ash = () => { (yard.flakes.geometry as THREE.InstancedBufferGeometry).instanceCount = duel.tale ? duel.tale.burning ? 420 : Math.round(TIERS[settings.quality].ash * 0.4) : TIERS[settings.quality].ash; };
  const story = () => { const T = duel.tale; if (!T) return; if (T.phase === 'pin' && T.f % 10 === 0 && T.f > TALE.lower) yard.candles.snuff(2, eye.yaw); else if (T.burning && T.f % 4 === 0) yard.candles.light(eye.yaw); if (T.phase === 'lit' && T.f === TALE.reach) { ash(); eye.kick(0.05, 0, 1); settings.story = false; save(); } };
  const hear = () => { for (const e of duel.events) { fx.handle(e); sound.handle(e); panel.handle(e); props.handle(e); parting.handle(e); look(e); if (e.type === 'swap' && settings.arm !== e.arm) { settings.arm = e.arm; save(); } } duel.events.length = 0; };
  let moveX = 0, moveZ = 0; const step = (press: Act[], ago = 0, hold: readonly Act[] = []) => { duel.tick({ x: moveX, z: moveZ, press, ago, hold }); view.wick.tick(); view.keeper.tick(); hear(); story(); fx.tick(); sound.tick(); beat.speed = settings.speed * (duel.ending?.pace ?? 1); };
  const beat = new Beat(step), hands = new Hands(canvas, beat, root, signal), thumbs = new Thumbs(hud, hands, signal, () => !!host?.swap); if (host?.touch) hands.device = 'touch'; hands.anyKey = () => !!duel.entrance; let paused = true, time = 0, last = 0;
  const begin = (film = false) => { duel.story = settings.story && !settings.only; duel.finale = !settings.only; duel.begin(film); beat.speed = settings.speed; if (duel.tale?.alone && (TRICK_IDS as readonly string[]).includes(settings.ability)) choose('purr'); ash(); view.wick.tick(true); view.keeper.tick(true); beat.clear(); hear(); eye.snap(duel); };
  const again = () => { if (!panel.ready) return; if (host && duel.result === 'won') leave('won'); else begin(); };
  let gone = false; const leave = (how: 'won' | 'left') => { if (gone) return; gone = true; paused = true; hands.live = false; hands.release(); host!.done(how, settings.arm); };
  /** Straight to how he dies, with both of them where a fight would leave them. For looking at, and to be taken out later. */ const finale = () => { begin(); duel.story = false; duel.tale = null; duel.finale = true; duel.wick.place(0, -0.7, 0); duel.keeper.place(0, 0.9, Math.PI); view.wick.tick(true); view.keeper.tick(true); yard.candles.set(16); duel.keeper.hp = 0; duel.over('won'); eye.snap(duel); hear(); };
  hands.onRetry = () => { if (duel.ending && !duel.ending.done) { duel.ending.skip(duel); hear(); return; } if ((duel.ended >= 0 && !duel.tale) || (host && duel.result === 'won')) again(); else begin(); }; const choose = (a: Waits) => { panel.chosen = settings.ability = a; hands.chosen = a; }; choose(WAITS.includes(settings.ability) ? settings.ability : 'purr'); const hers = (a: Waits) => !!duel.tale?.alone && (TRICK_IDS as readonly string[]).includes(a); hands.onPick = (by) => { let i = WAITS.indexOf(settings.ability); do i = (i + by + WAITS.length) % WAITS.length; while (hers(WAITS[i]!)); choose(WAITS[i]!); save(); };
  hands.onLock = () => { duel.wick.lock = !duel.wick.lock; panel.hint(duel.wick.lock ? 'Locked on' : 'Lock off. The mouse or right stick turns the view', 2.5); };
  // The press that ends a fight must not begin the next one.
  hands.onAny = () => { sound.wake(); if (duel.ended > (duel.result === 'won' ? 130 : 60)) again(); };
  hud.addEventListener('click', (e) => { if ((e.target as HTMLElement).closest('.end button')) { again(); if (hands.live && hands.device !== 'touch') hands.grab(); } });

  const save = () => { try { localStorage.setItem(KEEP, JSON.stringify(settings)); } catch { /* not allowed here */ } };
  const apply = () => { sound.level(settings.volume); sound.music(settings.music); warn.level = panel.warn = settings.warn; warn.calm = settings.calm; hands.sens = settings.sens; eye.shakeScale = settings.shake; beat.speed = settings.speed; beat.lead = settings.offset; panel.hosted = !!host; duel.grace = beat.grace; hands.bind(settings.binds); panel.retry = { keys: nameOf(settings.binds.retry[0]!), pad: nameOf(settings.binds.retry[2]!) }; panel.timing = settings.practice; fx.show = settings.shapes; fx.reduced = yard.candles.reduced = settings.calm; if (lens.quality !== settings.quality) { scale = 1; resize(); } duel.keeper.only = settings.only || null; panel.keys(settings.binds); duel.wick.arm = ARMS[settings.arm]; save(); };
  const page = (first: boolean) => {
    const range = (id: string, n: string, lo: number, hi: number, st: number) => `<label>${n}<input type="range" data-k="${id}" min="${lo}" max="${hi}" step="${st}" value="${settings[id as 'volume']}"></label>`, tick = (id: string, n: string) => `<label class="tick"><input type="checkbox" data-k="${id}" ${settings[id as 'practice'] ? 'checked' : ''}>${n}</label>`;
    const key = (n: string, jobs: Job[]) => `<div>${n}<span>${jobs.flatMap((j) => settings.binds[j].slice(0, jobs.length > 1 ? 1 : 2)).filter(Boolean).map((c) => `<kbd>${nameOf(c)}</kbd>`).join('')} or <kbd>${jobs[0] === 'forward' ? 'Left stick' : nameOf(settings.binds[jobs[0]!][2]!)}</kbd></span></div>`;
    const pick = (p: 'warn' | 'only' | 'speed' | 'quality' | 'arm' | 'tale', n: string, l: [string | number, string][]) => `<div>${n}<div class="pick" data-p="${p}">${l.map(([v, t]) => `<button data-v="${v}" class="${(p === 'tale' ? settings.story ? 'first' : 'again' : settings[p]) === v ? 'on' : ''}">${t}</button>`).join('')}</div></div>`;
    menu.innerHTML = `<div class="card"><h1>${first ? 'The Court of the First Lantern' : 'Paused'}</h1><p>${first ? (settings.story ? 'Combat test. Somebody is standing between you and the dead lantern.' : 'Combat test, the rematch. Flicker is with you from the start.') + ' His weapon shows what to do: <b class="w-parry">blue, parry</b> <b class="w-jump">green, jump</b> <b class="w-dodge">pink, dodge</b> Press when the ring closes on Wick\'s feet. Every weapon parries the same.' : 'The fight waits for you.'}</p>
      <div class="keys">${key('Attack, three in a row', ['attack'])}${key('Heavy, hold to charge', ['heavy'])}${key('Parry', ['parry'])}${key('Drink, heals 40', ['drink'])}${key('Healing Purr', ['purr'])}${key('Wax mark, spends Sparks', ['mark'])}${key('Jump', ['jump'])}${key('Dodge', ['dodge'])}${key('Next weapon', ['swap'])}${key('Pick ability', ['next', 'prev'])}${key('Use ability', ['use'])}${key('Walk', ['forward', 'left', 'back', 'right'])}${key('Lock on, or let go', ['lock'])}${key('Start the fight over', ['retry'])}</div>
      <details class="how"><summary>Spells, tricks and the wax mark</summary><ul>
        <li><b>Spells</b> cost mana, the green bar. Every cut that lands gives some back. ${POWER_IDS.map((id) => `<kbd>${nameOf(settings.binds[id][0]!)}</kbd> ${POWERS[id].name}`).join(', ')}. On a pad, hold LT and press a button.</li>
        <li><b>After a sharp parry</b>, for a third of a second: attack to strike back hard, dodge to slip behind him, jump to go over his head.</li>
        <li><b>Hold parry</b> for half a second and let go just before the last blow of a string. He stays off his feet longer.</li>
        <li><b>The mark</b> dashes through him and leaves wax. Your next sharp parry sets it off: 40 for each Spark, and everything scorched.</li>
        ${settings.story ? '' : `<li><b>Flicker</b>: ${TRICK_IDS.map((id) => `<kbd>${nameOf(settings.binds[id][0]!)}</kbd> ${TRICKS[id].name}`).join(', ')}. ${TRICKS.dazzle.blurb} ${TRICKS.veil.blurb}</li>`}</ul></details>
      <div class="row act"><button class="go">${first ? 'Fight' : 'Carry on'}</button><button class="binds plain">Change controls</button><button class="tap plain">Set timing by tapping</button>${host ? '<button class="leave plain">Leave the fight</button>' : '<button class="time plain">Time this computer</button><button class="finale plain">Test: see the ending</button>'}</div><div class="reading" aria-live="polite"></div>
      <div class="opts">${range('volume', 'Sound', 0, 1, 0.05)}${range('music', 'Music', 0, 1, 0.05)}${range('shake', 'Camera shake', 0, 1, 0.1)}${range('sens', 'Mouse and stick speed', 0.3, 2.5, 0.1)}<label><span>Parry timing offset: <output>${words60(settings.offset)}</output></span><input type="range" data-k="offset" min="-60" max="60" step="5" value="${settings.offset}"></label>${host ? '' : tick('practice', 'Show my parry timing') + tick('shapes', 'Show hit shapes')}${tick('calm', 'Reduce flashes and flicker')}${host ? '' : tick('film', 'Play his entrance')}</div>
      <div class="opts wide">${host ? '' : pick('tale', 'Which fight', [['first', 'The first meeting'], ['again', 'Rematch, with Flicker']])}${pick('arm', 'Weapon', WEAPON_IDS.map((id): [string, string] => [id, `${{ sword: 'Sword', claws: 'Claws', hammer: 'Hammer', staff: 'Staff' }[id]}`]))}<p class="blurb">${ARMS[settings.arm].blurb}</p>${pick('warn', 'His warnings', [['full', 'Colours, ring and words'], ['ring', 'Colours and ring'], ['colour', 'Colours only']])}${host ? '' : pick('only', 'His attacks', [['', 'All of them'], ...ALL.map((m): [string, string] => [m.name, `Only ${m.name}`])])}</div><div class="opts">${host ? '' : pick('speed', 'Game speed', [1, 0.75, 0.5, 0.25].map((v) => [v, `${v * 100}%`]))}${pick('quality', 'Picture', [['low', 'Low'], ['medium', 'Medium'], ['high', 'High']])}</div></div>`;
    fresh = first; menu.classList.add('on'); menu.classList.toggle('touch', hands.device === 'touch'); hud.classList.add('off'); (menu.querySelector('.go') as HTMLElement).focus();
  };
  menu.addEventListener('input', (e) => { const i = e.target as HTMLInputElement, k = i.dataset.k; if (!k) return; Object.assign(settings, { [k]: i.type === 'checkbox' ? i.checked : Number(i.value) }); if (k === 'offset') menu.querySelector('output')!.textContent = words60(settings.offset); apply(); });
  const back = () => { hands.catch = null; page(duel.t < 2); };
  const pause = () => { if (paused) return; paused = true; hands.live = false; hands.release(); thumbs.clear(); sound.sleep(true); page(false); };
  /** Only from the first page: carrying on, and trying again, go straight back to the fight. */ let fresh = false;
  const go = (grab: boolean, end = false) => { /* Before anything happens, or the first of it is not heard. */ sound.wake(); if (end) finale(); else if (fresh && settings.film && !settings.only) begin(true); fresh = false; paused = false; hands.live = true; menu.classList.remove('on'); hud.classList.remove('off'); sound.sleep(false); beat.rest(); canvas.focus(); if (grab) hands.grab(); };
  /** Times this computer and says so in plain words, with a copy to paste. */
  let timing = false, halt = false; const measure = async () => {
    if (timing) { halt = true; return; } timing = true; halt = false; const box = menu.querySelector<HTMLElement>('.reading')!, b = menu.querySelector<HTMLElement>('.time')!, was = scale; b.textContent = 'Stop'; scale = 1; resize(); hud.style.display = 'none';
    const say = (n: number) => { box.textContent = `Drawing the fight as fast as it can. ${Math.round(n * 100)}% done`; }; say(0); const furry = (on: boolean) => { for (const m of movers) m.traverse((o) => { if (o.name === 'fur') o.visible = on; }); };
    const rig: Rig = { renderer, lens, now: settings.quality, step, draw: (dt) => draw(1, dt), start: () => { duel.story = false; duel.begin(); view.wick.tick(true); view.keeper.tick(true); beat.clear(); hear(); eye.snap(duel); }, swing: () => { duel.wick.hp = 100; duel.wick.place(0, -1.3, 0); duel.keeper.place(0, 1.3, Math.PI); duel.keeper.slow = 1; duel.keeper.strike(duel, 'Two-Step'); }, busy: () => { rig.swing(); for (let f = 1; f <= 51; f++) { step(f === 27 || f === 45 ? ['parry'] : []); if (f === 40) { duel.wick.x = 0; duel.wick.z = -1.3; } } }, quality: () => undefined, candles: (n) => yard.candles.set(n),
      switches: [['Dark corners (AO)', (v) => { lens.on.ao = v; }], ['Glow round flames', (v) => { lens.on.bloom = v; }], ['Light shafts', (v) => { lens.on.shafts = v; }], ['Edge smoothing', (v) => { lens.on.smooth = v; }], ['Fighters\' shadows', (v) => { renderer.shadowMap.autoUpdate = v; }], ['Fur', furry], ['Ash', (v) => { yard.flakes.visible = v; }], ['Sea mist', (v) => { yard.mist.visible = v; }], ['Flames', (v) => { yard.candles.flames.visible = v; }], ['Stone floor', (v) => { yard.pave.mesh.visible = v; }], ...fx.switches, ['All the fight\'s effects together', (v) => { for (const [, f] of fx.switches) f(v); }]] };
    let r: Reading | null = null; try { r = await gauge(rig, say, () => halt || !paused); } catch (err) { box.textContent = `Could not time it: ${String(err)}`; } for (const [, set] of rig.switches) set(true); scale = was; resize(); hud.style.display = ''; begin(); timing = false; last = performance.now(); if (!b.isConnected) return; b.textContent = 'Time this computer'; if (!r) { if (halt) box.textContent = 'Stopped.'; return; }
    const ok = r.mean < 13 && r.slow < 0.05 ? `${r.quality[0]!.toUpperCase()}${r.quality.slice(1)} holds 60 frames a second here.` : r.mean < 16.7 ? 'Close to 60 frames a second here, with some slower frames. It will draw fewer pixels when it has to.' : `Too slow for 60 frames a second at this setting${r.quality === 'low' ? '' : '. Try a lower one'}.`;
    box.replaceChildren(Object.assign(document.createElement('strong'), { textContent: ok }), Object.assign(document.createElement('pre'), { textContent: words(r) })); const c = document.createElement('button'); c.className = 'plain'; c.textContent = 'Copy these numbers'; c.onclick = () => { navigator.clipboard?.writeText(words(r!)).then(() => { c.textContent = 'Copied'; }, () => { getSelection()?.selectAllChildren(box.querySelector('pre')!); c.textContent = 'Selected. Press Ctrl+C'; }) ?? getSelection()?.selectAllChildren(box.querySelector('pre')!); }; box.append(c);
  };
  menu.addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest('button'); if (!b) return; if (b.classList.contains('time')) { void measure(); return; } if (b.classList.contains('binds') && !timing) { controls(menu, hands, settings, apply, back); return; } if (b.classList.contains('tap') && !timing) { calibrate(menu, hands, sound, settings, apply, back); return; } if (b.classList.contains('leave')) { leave('left'); return; } if (timing) halt = true; const p = b.parentElement!.dataset.p; if (p === 'tale') { const on = b.dataset.v === 'first'; if (on !== settings.story) { settings.story = on; duel.result = null; begin(); apply(); page(true); } } else if (p) { Object.assign(settings, { [p]: p === 'speed' ? Number(b.dataset.v) : b.dataset.v }); for (const o of b.parentElement!.children) o.classList.toggle('on', o === b); if (p === 'only') { duel.result = null; begin(); } if (p === 'arm') menu.querySelector('.blurb')!.textContent = ARMS[settings.arm].blurb; apply(); } else if (b.classList.contains('finale') && !timing) go(e.detail > 0, true); else if (b.classList.contains('go') && !timing) go(e.detail > 0); });
  let escT = 0; hands.onPause = () => { const n = performance.now(); if (!paused) { pause(); escT = n; } else if (n - escT > 250 && hud.childElementCount && menu.querySelector('.go')) go(false); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); }, { signal });

  const draw = (alpha: number, dt: number) => {
    eye.part = alpha; time += dt; shared.uTime.value = time; const w = duel.wick, k = duel.keeper; view.wick.update(alpha, dt, time); view.keeper.update(alpha, dt, time); view.moth.update(dt, time, view.wick, view.keeper, eye.camera, duel.tale, LANTERN, !!duel.entrance || (!!duel.ending && duel.ending.part !== 'fell')); warn.update(alpha); props.update(alpha, dt, time, settings.calm); parting.update(alpha, time, settings.calm); eye.update(dt, duel, view.wick.root.position, view.keeper.root.position, hands.lookX, hands.lookY); hands.lookX = hands.lookY = 0; fx.update(alpha, eye.camera, lens);
    shared.uHero.value.copy(view.wick.root.position).y += 0.6; panel.update(dt, w.hp, k.hp, hands.device); const c = eye.camera; c.getWorldDirection(ahead); sound.listen(c.position, ahead); yard.update(dt, time, c.position, view.wick.root.position, view.keeper.root.position); lean += ((duel.ending?.ash ?? 1) - lean) * Math.min(1, dt * 1.6); drift += dt * lean; (yard.flakes.material as THREE.ShaderMaterial).uniforms.uTime!.value = drift; yard.fit(view.wick.root.position, view.keeper.root.position, TIERS[settings.quality].shadow); lens.render();
  }; const ahead = new THREE.Vector3(); /** The ash has a clock of its own, that the bell can stop and turn back. */ let lean = 1, drift = 0;
  const steer = () => { if (duel.ending?.flying) { moveX = hands.x; moveZ = hands.z; return; } const y = eye.yaw + (duel.wick.lock && duel.keeper.standing ? eye.side : 0), s = Math.sin(y), c = Math.cos(y); moveX = -hands.x * c + hands.z * s; moveZ = hands.x * s + hands.z * c; };
  // If the machine cannot keep up, draw fewer pixels, never fewer ticks.
  let slow = 0, quick = 0;
  let raf = 0; const frame = (now: number) => {
    raf = requestAnimationFrame(frame); hud.classList.toggle('touch', hands.device === 'touch'); if (lab.held || timing) return; const dt = Math.min((now - last) / 1000, 0.1); last = now; hands.poll(dt, now);
    if (paused) { draw(1, 0); return; } steer(); beat.advance(now); draw(beat.alpha, dt);
    if (dt > 0.0205 && dt < 0.09) { slow++; quick = 0; } else { quick++; slow = Math.max(0, slow - 0.4); } if (slow > 24 && scale > 0.6) { scale = Math.max(0.6, scale - 0.1); slow = 0; resize(); } else if (quick > 1500 && scale < 1) { scale = Math.min(1, scale + 0.1); quick = 0; resize(); }
  };
  /** For the tools: hold the clock and move it by hand. */
  const lab = { held: false, warn, court: yard, lens, air, measure, fx, duel, view, eye, beat, hands, sound, props, scene, renderer, settings, panel, draw, apply, go, begin, finale, LIGHTS, BELL, step(n = 1, press: Act[] = [], x = 0, z = 0, hold: Act[] = []) { moveX = x; moveZ = z; for (let i = 0; i < n; i++) step(i ? [] : press, 0, hold); }, lerp };
  if (!host || location.hash.includes('debug')) (window as unknown as { lab: typeof lab }).lab = lab;
  begin(); apply(); if (!host) page(true); else { if (host.film) begin(true); draw(1, 0); } last = performance.now(); raf = requestAnimationFrame(frame);
  /** Hands the graphics memory, the sound and every listener back. */
  return { ...lab, lab, enter: () => { fresh = false; go(!host?.touch); }, close: () => { over.abort(); cancelAnimationFrame(raf); hands.release(); sound.close(); renderer.dispose(); renderer.forceContextLoss(); } };
}
