import { slide, stamp } from './motion';
import { CHARMS, type CharmId } from '../data/charms';
import { MASTERY } from '../data/mastery';
import { learned, lessons } from '../story/pockets';
import * as THREE from 'three';
import { keyName, type Action, type Bindings, type Device } from '../data/bindings';
import { TEXT } from '../data/text';
import { VIEW } from '../core/view';
import { CAMPS, MAP } from '../data/world';
import { COMMANDS } from '../story/flicker';
import { LANTERN_NAMES, NAMES, type Who } from '../story/script';
import { Bells, BELLS } from '../story/missions';
import { Clear, Knock } from '../story/errands';
import { placeOf } from '../data/regions';
import type { Story } from '../story/story';
import { SPELLS, type SpellId } from '../data/spells';
import { ICON } from './art';
import { COMMAND_ICON, PETAL, SPELL_ICON, WEAPON_ICON } from './icons';
import { clamp, lerp } from '../core/math';
import type { Sim } from '../core/sim';
import type { SimEvent } from '../core/events';
import type { CameraRig } from '../camera/rig';

const el = (tag: string, cls: string, parent: HTMLElement, html = '') => { const e = document.createElement(tag); e.className = cls; e.innerHTML = html; parent.append(e); return e; };
const PAW = '<svg viewBox="0 0 50 50"><circle cx="25" cy="25" r="22" fill="#ffb52e" stroke="#2b1d42" stroke-width="4"/><g fill="#fff4dc"><ellipse cx="25" cy="31" rx="9" ry="7.5"/><circle cx="14.5" cy="22" r="4"/><circle cx="21" cy="15.5" r="4.3"/><circle cx="29" cy="15.5" r="4.3"/><circle cx="35.5" cy="22" r="4"/></g></svg>';

export class Hud {
  private readonly fill: HTMLElement; private readonly ghost: HTMLElement; private readonly hpText: HTMLElement;
  private readonly goal: HTMLElement; private readonly hint: HTMLElement; private readonly prompt: HTMLElement; private readonly banner: HTMLElement;
  private readonly vig: HTMLElement; private readonly zen: HTMLElement; private readonly fade: HTMLElement; private readonly fpsEl: HTMLElement; private readonly lock: HTMLElement;
  private readonly nums: { e: HTMLElement; t: number; life: number; p: THREE.Vector3; dx: number; big: number }[] = [];
  private readonly bars: { e: HTMLElement; f: HTMLElement; on: boolean }[] = []; private readonly warns: HTMLElement[] = [];
  private nextNum = 0; private hurtT = 0; private zenT = 0; private bannerT = 0; private hintT = 40; private readonly v = new THREE.Vector3();
  private lastGoal = ''; private lastHp = -1; private lastPrompt = '';
  private readonly mana: HTMLElement; private readonly manaBox: HTMLElement; private readonly gear: HTMLElement; private slots: { e: HTMLElement; cd: HTMLElement; id: SpellId; k: number; poor: boolean }[] = []; private manaT = 0; private lastMana = -1; private gearKey = '';
  /** What the story adds to the screen. Null in the bare game. */
  story: Story | null = null; private readonly toldOf = new Map<CharmId, number>();
  private readonly deed: HTMLElement; private lastDeed = ''; private pinKey: string[] = [];
  private readonly petals: HTMLElement; private readonly boss: HTMLElement; private readonly bossFill: HTMLElement; private readonly pins: { e: HTMLElement; d: HTMLElement }[] = []; private readonly barkEl: HTMLElement; private barkT = 0; private readonly moth: HTMLElement; private mothSlots: { e: HTMLElement; cd: HTMLElement; k: number }[] = []; private mothKey = ''; private lastPetals = -1; private readonly tide: HTMLElement; private readonly tune: HTMLElement; private lastTune = ''; private lastTide = '';
  showNumbers = true; device: Device = 'kb';

  constructor(private readonly root: HTMLElement, private readonly sim: Sim, private readonly rig: CameraRig, private readonly binds: () => Bindings) {
    this.vig = el('div', 'vig', root); this.zen = el('div', 'zen', root);
    for (let i = 0; i < 12; i++) { const e = el('div', 'ebar', root, '<i></i>'); this.bars.push({ e, f: e.firstElementChild as HTMLElement, on: false }); }
    for (let i = 0; i < 4; i++) this.warns.push(el('div', 'warn', root, '<svg viewBox="0 0 32 32"><path d="M16 3 29 27 16 21 3 27Z" fill="#ff5d57" stroke="#2b1d42" stroke-width="3" stroke-linejoin="round"/></svg>'));
    this.lock = el('div', 'lock', root, '<svg viewBox="0 0 40 40" fill="none" stroke-linecap="round"><g stroke="#2b1d42" stroke-width="8"><path d="M20 3v6M20 31v6M3 20h6M31 20h6"/></g><g stroke="#ffcf4d" stroke-width="4"><path d="M20 3v6M20 31v6M3 20h6M31 20h6"/></g></svg>');
    for (let i = 0; i < 44; i++) this.nums.push({ e: el('div', 'num', root), t: 1, life: 1, p: new THREE.Vector3(), dx: 0, big: 1 });
    const hp = el('div', 'hp', root, `${PAW}<div class="bar"><i class="ghost"></i><i class="fill"></i><b></b></div><div class="mana"><i></i></div>`);
    this.manaBox = hp.querySelector('.mana')!; this.mana = hp.querySelector('.mana i')!; this.gear = el('div', 'gear', root);
    this.ghost = hp.querySelector('.ghost')!; this.fill = hp.querySelector('.fill')!; this.hpText = hp.querySelector('b')!;
    for (let i = 0; i < 12; i++) { const e = el('div', 'pin', root, '<svg viewBox="0 0 24 24"><path d="M12 2 21 12 12 22 3 12Z" fill="#ffcf4d" stroke="#2b1d42" stroke-width="3" stroke-linejoin="round"/></svg><span></span>'); this.pins.push({ e, d: e.lastElementChild as HTMLElement }); }
    this.petals = el('div', 'petals', root, `${PETAL}<b>0</b>`); this.tide = el('div', 'tide', root); this.tune = el('div', 'tune', root); this.boss = el('div', 'boss', root, '<span></span><div><i></i></div>'); this.bossFill = this.boss.querySelector('i')!; this.barkEl = el('div', 'bark', root, '<b></b><span></span>'); this.moth = el('div', 'moth', root);
    this.goal = el('div', 'goal', root); this.deed = el('div', 'deed-now', root); this.hint = el('div', 'hint', root); this.prompt = el('div', 'prompt', root);
    this.banner = el('div', 'banner', root, '<strong></strong><span></span>'); this.fade = el('div', 'fade', root); this.fpsEl = el('div', 'fps', root);
    this.toastEl = el('div', 'toast', root); this.toastEl.setAttribute('role', 'status');
    this.satchel = document.createElement('button'); this.satchel.id = 'satchel'; this.satchel.type = 'button'; this.satchel.setAttribute('aria-label', 'Open the book: map, journal, upgrades, people and weapons'); this.satchel.innerHTML = `${ICON.book}<b>Book</b><kbd></kbd><i></i>`; this.satchel.onclick = () => { this.satchel.blur(); this.onBook(); }; root.append(this.satchel);
    this.refreshKeys();
  }
  /** The map, the journal and the rest, one press away. */ private readonly satchel: HTMLButtonElement; onBook: () => void = () => {}; onReady: (n: number) => void = () => {}; private readyT = 0; private readyN = -1;

  setVisible(v: boolean) { this.root.classList.toggle('off', !v); }
  private key(a: Action) { return `<kbd>${keyName(this.binds(), a, this.device)}</kbd>`; }
  refreshKeys() {
    const move = this.device === 'pad' ? '<kbd>Left stick</kbd>' : ['forward', 'left', 'back', 'right'].map((a) => this.key(a as Action)).join('');
    this.hint.innerHTML = this.device === 'touch' ? `<span>${VIEW.swap ? 'Right' : 'Left'} thumb moves. Push further to gallop.</span><span>${VIEW.swap ? 'Left' : 'Right'} thumb looks around.</span><span>Hold Attack to charge it.</span>` : [`${move} move`, `${this.key('attack')} attack, hold to charge`, `${this.key('parry')} parry, blue attacks`, `${this.key('dodge')} dodge, hold to gallop`, `${this.key('jump')} jump, attack in the air to slam`, `${this.key('lock')} lock on`, `${['spell1', 'spell2', 'spell3', 'spell4'].map((a) => this.key(a as Action)).join('')} spells, paid for by light hits`, `${this.key('swap')} next weapon`, `${this.key('loadout')} weapons and spells`, `${this.key('map')} map, journal, upgrades`].map((s) => `<span>${s}</span>`).join('');
    this.satchel.querySelector('kbd')!.textContent = keyName(this.binds(), 'map', this.device); this.lastPrompt = ''; this.gearKey = this.mothKey = '';
  }
  /** Said without stopping anything. */
  bark(who: Who, text: string) { this.barkEl.children[0]!.textContent = NAMES[who]; this.barkEl.children[1]!.innerHTML = text.replace(/\S+\u00a0\{\w+\}/g, (m) => `<span class="pair">${m}</span>`).replace(/\{(\w+)\}/g, (_, a: string) => this.key(a as Action)); this.barkEl.classList.toggle('low', text.includes('\u00a0{') || this.sim.director.busy > 0); this.barkEl.classList.add('on'); this.barkT = 2.4 + text.length * 0.045; }
  hush() { this.barkT = 0; this.barkEl.classList.remove('on'); }
  /** What the weapon is holding: a parry to answer, a temper, or sparks on the ground. */ private pips: HTMLElement[] = []; private pipN = 0;
  private buildGear() {
    const p = this.sim.player;
    this.gear.innerHTML = `<div class="wpn" data-act="swap">${WEAPON_ICON[p.weapon.id]}<span>${p.weapon.name}</span>${this.key('swap')}<em class="pips">${'<i></i>'.repeat(p.held[1])}</em></div><div class="slots">${p.loadout.map((id, i) => `<div class="slot" data-act="spell${i + 1}" style="--c:#${SPELLS[id].color.toString(16).padStart(6, '0')}">${SPELL_ICON[id]}<u></u><em>${p.cost(id)}</em>${this.key(`spell${i + 1}` as Action)}</div>`).join('')}</div>`;
    this.pips = [...this.gear.querySelectorAll<HTMLElement>('.pips i')]; this.pipN = 0;
    this.slots = [...this.gear.querySelectorAll<HTMLElement>('.slot')].map((e, i) => ({ e, cd: e.querySelector('u')!, id: p.loadout[i]!, k: -1, poor: false }));
  }
  /** Things worth knowing that can wait their turn: one at a time, and never over somebody talking. */
  private readonly waiting: { art: string; small: string; big: string; cls: string }[] = []; private readonly toastEl: HTMLElement; private toastT = 0; onToast: () => void = () => {};
  toast(art: string, small: string, big: string, cls = '') { this.waiting.push({ art, small, big, cls }); }
  private toasts(dt: number) {
    if (this.toastT > 0) { this.toastT -= dt; if (this.toastT < 0.5) this.toastEl.classList.remove('on'); return; } const q = this.waiting[0]; if (!q || this.bannerT > 0 || this.root.classList.contains('bossy') || this.root.classList.contains('off') || this.root.classList.contains('talking')) return; this.waiting.shift();
    this.toastEl.className = `toast ${q.cls}`; this.toastEl.innerHTML = `<span>${q.art}</span><div><small></small><b></b></div>`; this.toastEl.querySelector('small')!.textContent = q.small; this.toastEl.querySelector('b')!.textContent = q.big; void this.toastEl.offsetWidth; this.toastEl.classList.add('on'); this.toastT = 4.6; this.onToast();
  }
  say(title: string, sub = '', time = 3) {
    this.banner.children[0]!.textContent = title; this.banner.children[1]!.textContent = sub; this.banner.classList.add('on'); this.bannerT = time;
  }

  private number(text: string, cls: string, x: number, y: number, z: number, life: number) {
    const n = this.nums[this.nextNum]!; this.nextNum = (this.nextNum + 1) % this.nums.length;
    n.e.textContent = text; n.e.className = `num ${cls}`; n.e.style.display = 'block'; n.t = 0; n.life = life; n.p.set(x, y, z); n.dx = (Math.random() - 0.5) * 70; n.big = cls === 'crit' ? 1.9 : cls === 'heavy' ? 1.6 : 1.35;
  }

  handle(e: SimEvent) {
    switch (e.type) {
      case 'hit': if (this.showNumbers) this.number(`${e.damage}${e.crit ? '!' : ''}`, e.crit ? 'crit' : e.heavy ? 'heavy' : '', e.pos.x, e.pos.y + 0.6, e.pos.z, e.crit ? 1 : 0.75); break;
      case 'dot': if (this.showNumbers) this.number(String(e.damage), `dot ${e.element}`, e.pos.x, e.pos.y + 0.4, e.pos.z, 0.55); break;
      case 'enemyHeal': this.number(`+${e.amount}`, 'heal', e.pos.x, e.pos.y + 0.3, e.pos.z, 0.9); break;
      case 'castFail': { this.manaT = e.reason === 'mana' ? 1 : 0; const q = this.sim.player.pos; this.number(e.reason === 'mana' ? TEXT.noMana : TEXT.cooling, 'word', q.x, q.y + 1.5, q.z, 0.7); break; }
      case 'shatter': this.number('Shatter!', 'crit', e.pos.x, e.pos.y + 2, e.pos.z, 1); break;
      case 'tornado': this.number('Fire tornado!', 'crit', e.pos.x, e.pos.y + 3, e.pos.z, 1.2); break;
      case 'purrStop': if (e.broken) { const q = this.sim.player.pos; this.number('Purr interrupted', 'word', q.x, q.y + 1.8, q.z, 0.9); } break;
      case 'blocked': this.number('Blocked', 'word', e.pos.x, e.pos.y + 0.6, e.pos.z, 0.8); break;
      case 'charm': { const q = this.sim.player.pos, t = this.sim.time; if (t - (this.toldOf.get(e.id) ?? -9) > 2.5) { this.toldOf.set(e.id, t); this.number(CHARMS[e.id].name, 'word', q.x, q.y + 2.1, q.z, 1); } break; }
      // Counted here one early: the story writes it down a moment later.
      case 'lesson': { const s = this.story?.s, row = s && MASTERY[e.weapon].rows[learned(s, e.weapon)]; if (row) this.number(`Lesson ${lessons(s, e.weapon) + 1} of ${row.at}`, 'word', e.pos.x, e.pos.y + 1.9, e.pos.z, 1.1); break; }
      case 'parry': this.number(e.sharp ? 'Sharp parry' : 'Parry', e.sharp ? 'crit' : 'word', e.pos.x, e.pos.y + 0.9, e.pos.z, 0.8); break;
      case 'guard': if (this.showNumbers && e.damage) this.number(`-${e.damage}`, 'hurt', e.pos.x, e.pos.y + 1.5, e.pos.z, 0.9); this.number('Too early', 'word', e.pos.x, e.pos.y + 1.9, e.pos.z, 0.9); break;
      case 'shieldBreak': this.number('Lid off!', 'word', e.pos.x, e.pos.y + 1.2, e.pos.z, 1.2); break;
      case 'shrug': if (this.showNumbers) this.number(`-${e.damage}`, 'hurt', e.pos.x, e.pos.y + 1.5, e.pos.z, 0.9); this.hurtT = Math.max(this.hurtT, 0.5); break;
      case 'hurt': this.hurtT = 1; if (this.showNumbers) this.number(`-${e.damage}`, 'hurt', e.pos.x, e.pos.y + 1.5, e.pos.z, 0.9); break;
      case 'crust': this.number(`+${e.amount}`, 'heal', e.pos.x, e.pos.y + 1.7, e.pos.z, 1.1); break;
      case 'spared': this.say('One life more', 'That should have been the last.', 2.6); break;
      case 'perfectDodge': this.zenT = 1; this.number('Purrfect!', 'crit', e.pos.x, e.pos.y + 1.7, e.pos.z, 1.1); break;
      case 'campCleared': this.say(`${CAMPS[e.index]!.name} cleared`, CAMPS[e.index]!.done ?? TEXT.campCleared[e.index], 2.8); break;
      case 'lanternReady': this.say('The way is clear', 'Something in the old lantern is stirring.', 3.4); break;
      case 'ambush': this.say('Ambush!', 'The Hollow Night would like a word.', 2.6); break;
      case 'lanternLit': this.say(`${LANTERN_NAMES[MAP?.id ?? 'meadow']} relit`, MAP ? '' : TEXT.litSub, MAP ? 3.4 : 6.5); break;
      case 'death': this.say('Eight lives left', TEXT.deaths[Math.floor(Math.random() * TEXT.deaths.length)], 2.4); break;
    }
  }

  private tell(st: Story, dt: number, w: number, h: number) {
    const s = this.sim, talk = !!st.talk; if ((this.readyT -= dt) < 0) { this.readyT = 0.5; const n = st.affordable + (st.fresh ? 1 : 0); if (n !== this.readyN) { if (n > this.readyN) stamp(this.satchel.querySelector('svg')); this.readyN = n; this.satchel.lastElementChild!.textContent = n ? String(n) : ''; this.onReady(n); } } this.satchel.classList.toggle('off', st.scene);
    if (st.s.petals !== this.lastPetals) { if (this.lastPetals >= 0) this.petals.animate([{ scale: 1.16 }, { scale: 1 }], 200); this.lastPetals = st.s.petals; this.petals.lastElementChild!.textContent = String(st.s.petals); this.petals.style.display = st.s.petals || st.has('joined') ? 'flex' : 'none'; }
    if (this.barkT > 0) { this.barkT -= dt; if (this.barkT <= 0) this.barkEl.classList.remove('on'); }
    const ck = st.side.work instanceof Clear ? st.side.work.chief : null, b = st.bossEnemy ?? (ck?.active && ck.state !== 'dead' ? ck : null); this.boss.classList.toggle('on', !!b && !talk); this.root.classList.toggle('bossy', !!b && !talk); if (b) { this.boss.firstElementChild!.textContent = b.def.name; this.bossFill.style.transform = `scaleX(${Math.max(0, b.hp / b.def.hp)})`; }
    // Goal markers, clamped to the edge of the screen when the goal is behind you.
    // Gold is the story, teal is a promise, white is a road being walked. While there is work in hand, only that is shown.
    const busy = !!st.side.work && !st.side.paused && st.idle && !st.chosen, calm = !(talk || s.inCombat && st.step.do !== 'hold'), marks = !calm ? [] : [...(busy ? [] : st.marks.slice(0, 6).map((m) => ({ ...m, c: '' }))), ...st.sideMarks.slice(0, 6).map((m) => ({ ...m, c: 'side' })), ...(busy ? [] : st.wayMarks.map((m) => ({ ...m, c: 'way' })))], p = s.player.pos;
    const f2 = talk ? null : st.favour, dk = f2 ? `${f2.name}|${f2.text}` : st.s.going && st.wayMarks.length ? `|${st.s.going}` : ''; if (dk !== this.lastDeed && !document.querySelector('#menu .kit')) { this.lastDeed = dk; this.deed.innerHTML = ''; if (f2) { const b = document.createElement('b'); b.textContent = f2.name; this.deed.append(b, document.createTextNode(f2.text)); } else if (st.s.going && dk) { const b = document.createElement('b'); b.textContent = 'On the road'; this.deed.append(b, document.createTextNode(`to ${placeOf(st.s.going).name}`)); } this.deed.classList.toggle('on', !!dk); if (dk) slide(this.deed); }
    this.pins.forEach((q, i) => {
      const m = marks[i]; if (!m) { q.e.style.display = 'none'; return; } if (this.pinKey[i] !== m.c) { this.pinKey[i] = m.c; q.e.className = `pin ${m.c}`; }
      const d = Math.hypot(m.x - p.x, m.z - p.z), y = s.terrain.heightAt(m.x, m.z) + 2.3, ok = this.project(m.x, y, m.z, w, h); let x = this.v.x, Y = this.v.y;
      // Never over the buttons along the bottom.
      const low = this.device === 'touch' ? Math.min(120, h * 0.2) : 150; if (!ok || x < 40 || x > w - 40 || Y < 70 || Y > h - low) { const a = -this.rig.bearing({ x: m.x, y: 0, z: m.z }), sx = Math.sin(a), sy = -Math.cos(a), R = Math.min((w / 2 - 44) / Math.max(1e-3, Math.abs(sx)), (h / 2 - (sy > 0 ? low + 16 : 84)) / Math.max(1e-3, Math.abs(sy))); x = w / 2 + sx * R; Y = h / 2 + sy * R; }
      // Nor over his health and what he is meant to be doing.
      const [cw, ch] = this.device === 'touch' ? [Math.min(310, w * 0.66), 142] : [410, 172]; if (!document.body.classList.contains('swap') && x < cw && Y < ch) Y = ch;
      q.e.style.display = d < 3 ? 'none' : 'block'; q.e.style.transform = `translate(${x}px,${Y}px)`; q.d.textContent = `${Math.round(d)} m`;
    });
    const sea = MAP?.sea, t = sea && sea.high > sea.low && p.z > 2 ? (s.tideRising ? 'The tide is coming in' : s.sea < sea.low + 0.05 ? `Low tide for ${Math.ceil(s.tideIn)} s` : 'High tide. Wait for it to turn') : ''; if (t !== this.lastTide) this.tide.textContent = this.lastTide = t; this.tide.classList.toggle('soon', s.tideRising || s.tideIn < 12 && s.sea < 0);
    // The call to ring, in order: what is done, what is next, or what is being hummed.
    const bells = !talk && st.mission instanceof Bells && st.mission.phase !== 'done' ? st.mission : null, humming = bells?.phase !== 'play'; let tk = bells ? `${bells.round}|${bells.at}|${bells.hum}|${humming}` : '';
    const kn = !talk && !bells && st.mission instanceof Knock && (st.mission.phase === 'show' || st.mission.phase === 'play') ? st.mission : null; if (kn) tk = `k${kn.round}|${kn.phase}|${kn.beat}`;
    if (tk !== this.lastTune && (kn || this.lastTune.startsWith('k') && !bells)) { this.lastTune = tk; this.tune.classList.toggle('on', !!kn); if (kn) this.tune.innerHTML = `<span>${kn.phase === 'show' ? 'Listen' : 'Knock'}</span>${kn.beats.map((t, i) => `<i class="beat ${i < kn.beat ? 'done' : i === kn.beat ? 'now' : ''}" style="margin-left:${i ? Math.round(Math.max(0, (t - kn.beats[i - 1]!) * 38 - 8)) : 0}px"></i>`).join('')}`; }
    else if (tk !== this.lastTune) { this.lastTune = tk; this.tune.classList.toggle('on', !!bells); if (bells) this.tune.innerHTML = `<span>${humming ? 'Listen' : 'Ring'}</span>${bells.tune.map((b, i) => `<i class="${humming ? (i === bells.hum ? 'now' : '') : i < bells.at ? 'done' : i === bells.at ? 'now' : ''}" style="--c:#${BELLS[b]!.color.toString(16).padStart(6, '0')}">${b + 1}</i>`).join('')}`; }
    const f = s.flicker, mk = String(f.known); if (mk !== this.mothKey) { this.mothKey = mk; this.moth.innerHTML = COMMANDS.slice(0, f.known).map((c) => `<div class="slot" data-act="${c}">${COMMAND_ICON[c]}<u></u>${this.key(c)}</div>`).join(''); this.mothSlots = [...this.moth.querySelectorAll<HTMLElement>('.slot')].map((e) => ({ e, cd: e.querySelector('u')!, k: -1 })); }
    this.mothSlots.forEach((q, i) => { const c = COMMANDS[i]!, k = Math.ceil(f.wait(c) * 60) / 60; if (k !== q.k) { if (k === 0 && q.k > 0) q.e.animate([{ scale: 1.2 }, { scale: 1 }], 220); q.k = k; q.cd.style.background = k ? `conic-gradient(rgb(30 18 52 / .78) ${k * 360}deg, transparent 0)` : 'none'; } q.e.classList.toggle('armed', c === 'veil' && f.veilT > 0); });
  }

  /** Project to pixels. Returns false when behind the camera. */
  private project(x: number, y: number, z: number, w: number, h: number) { this.v.set(x, y, z).project(this.rig.camera); this.v.x = (this.v.x * 0.5 + 0.5) * w; this.v.y = (0.5 - this.v.y * 0.5) * h; return this.v.z < 1; }

  update(dt: number, alpha: number, fps: number) {
    const s = this.sim, p = s.player, w = VIEW.w, h = VIEW.h;
    if (p.hp !== this.lastHp) { this.lastHp = p.hp; const k = p.hp / p.maxHp; this.fill.style.transform = this.ghost.style.transform = `scaleX(${k})`; this.hpText.textContent = String(Math.ceil(p.hp)); }
    if (p.mana !== this.lastMana) { this.lastMana = p.mana; this.mana.style.transform = `scaleX(${p.mana / p.maxMana})`; }
    this.manaT = Math.max(0, this.manaT - dt * 3); this.manaBox.style.translate = `${Math.sin(this.manaT * 20) * 6 * this.manaT}px`;
    const gk = `${p.weapon.id}|${p.loadout.join()}|${s.perks.purrcost}`; if (gk !== this.gearKey) { this.buildGear(); this.gearKey = gk; } const held = p.held[0]; if (held !== this.pipN) { this.pipN = held; this.pips.forEach((q, i) => q.classList.toggle('on', i < held)); }
    for (const q of this.slots) {
      const k = Math.ceil((s.magic.cooldown[q.id] / (SPELLS[q.id].cooldown * s.perks.cool * (s.worn.has('shell') ? 2 : 1))) * 60) / 60, poor = !p.pays(q.id);
      if (k !== q.k) { if (k === 0 && q.k > 0) q.e.animate([{ scale: 1.22 }, { scale: 1 }], 220); q.k = k; q.cd.style.background = k ? `conic-gradient(rgb(30 18 52 / .78) ${k * 360}deg, transparent 0)` : 'none'; }
      if (poor !== q.poor) { q.poor = poor; q.e.classList.toggle('poor', poor); }
    }
    const st = this.story; if (st) this.tell(st, dt, w, h);
    const g = st ? st.goal : s.objective === 'camps' ? TEXT.camps(CAMPS.length - s.campsLeft) : TEXT[s.objective];
    if (g !== this.lastGoal) { this.goal.textContent = this.lastGoal = g; if (g) slide(this.goal); }
    const pr = s.canKindle ? `${this.key('interact')} ${TEXT.kindlePrompt}` : st && !st.talk && (st.prompt || st.refusal) ? (st.listening > 0 ? `Listening ${'.'.repeat(1 + Math.floor(st.listening * 3))}` : st.refusal || `${this.key('interact')} ${st.prompt}`) : '';
    if (pr !== this.lastPrompt) { this.lastPrompt = pr; if (pr) this.prompt.innerHTML = pr; this.prompt.style.opacity = pr ? '1' : '0'; if (pr.startsWith('<kbd>')) this.prompt.dataset.act = 'interact'; else delete this.prompt.dataset.act; }
    this.toasts(dt); this.hintT -= this.device === 'touch' && MAP ? 99 : dt; this.hint.style.opacity = this.hintT > 0 ? '1' : '0';
    if (this.bannerT > 0) { this.bannerT -= dt; if (this.bannerT <= 0) this.banner.classList.remove('on'); }
    this.hurtT = Math.max(0, this.hurtT - dt * 2.4); this.zenT = s.enemyScale < 1 ? 1 : Math.max(0, this.zenT - dt * 5);
    const low = p.alive && p.hp < 30 ? 0.35 + 0.12 * Math.sin(s.time * 6) : 0;
    this.vig.style.opacity = String(Math.max(this.hurtT * 0.8, low)); this.zen.style.opacity = String(this.zenT);
    this.fade.style.opacity = String(p.alive ? Math.max(0, Number(this.fade.style.opacity || 0) - dt * 2.5) : clamp((p.stateT - 1.5) / 0.6, 0, 1));
    this.fpsEl.textContent = `${Math.round(fps)} fps`;

    for (const n of this.nums) {
      if (n.t >= n.life) continue;
      n.t += dt; const k = n.t / n.life;
      if (k >= 1 || !this.project(n.p.x, n.p.y, n.p.z, w, h)) { n.e.style.display = 'none'; continue; }
      const pop = k < 0.12 ? lerp(0.4, n.big, k / 0.12) : k < 0.28 ? lerp(n.big, 1, (k - 0.12) / 0.16) : 1;
      n.e.style.transform = `translate(${this.v.x + n.dx * k}px,${this.v.y - 62 * (1 - (1 - k) ** 2) + 20 * k * k}px) translate(-50%,-50%) scale(${pop})`; n.e.style.opacity = k > 0.7 ? String((1 - k) / 0.3) : '1';
    }
    let b = 0, a = 0; const lock = s.lockEnemy; let locked = false;
    for (const e of s.enemies) {
      if (!e.hittable && e.state !== 'telegraph') continue;
      const x = lerp(e.prev.x, e.pos.x, alpha), y = lerp(e.prev.y, e.pos.y, alpha), z = lerp(e.prev.z, e.pos.z, alpha);
      if (e === lock && this.project(x, y + e.def.height * 0.55, z, w, h)) { locked = true; this.lock.style.transform = `translate(${this.v.x - 20}px,${this.v.y - 20}px) rotate(${s.time * 60}deg)`; }
      if (e.engaged && !e.buried && (e.hp < e.def.hp || e === lock) && b < this.bars.length && this.project(x, y + e.def.height + 0.5, z, w, h)) {
        const q = this.bars[b++]!; q.e.style.transform = `translate(${this.v.x - 29}px,${this.v.y - 5}px)`; q.f.style.transform = `scaleX(${Math.max(0, e.hp / e.def.hp)})`; q.e.classList.toggle('elite', !!e.def.elite); if (!q.on) { q.on = true; q.e.style.display = 'block'; }
      }
      // Attacks from outside the view get an arrow, so nothing hits unannounced.
      if ((e.state === 'telegraph' || e.calls) && e.def.role !== 'support' && a < this.warns.length && Math.abs(this.rig.bearing(e.pos)) > 0.75) {
        const q = this.warns[a++]!, r = -this.rig.bearing(e.pos), R = Math.min(w, h) * 0.36;
        q.style.display = 'block'; q.style.transform = `translate(${Math.sin(r) * R}px,${-Math.cos(r) * R}px) rotate(${r}rad) scale(${1 + e.windup * 0.5})`;
      }
    }
    for (; b < this.bars.length; b++) { const q = this.bars[b]!; if (q.on) { q.on = false; q.e.style.display = 'none'; } }
    for (; a < this.warns.length; a++) this.warns[a]!.style.display = 'none';
    this.lock.style.display = locked ? 'block' : 'none';
  }
}
