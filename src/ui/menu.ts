import { hop, lay, settle, stamp } from './motion';
import { VIEW } from '../core/view';
import type { RegionId } from '../data/world';
import { ACTION_LABELS, ACTIONS, codeName, keyName, DEFAULT_BINDINGS, type Action } from '../data/bindings';
import { TEXT } from '../data/text';
import { SPELL_IDS, SPELLS, type SpellId } from '../data/spells';
import { WEAPON_IDS, WEAPONS, type WeaponId } from '../data/weapons';
import { SPELL_ICON, WEAPON_ICON } from './icons';
import { Book, top, type Page } from './book';
import type { PlayLog } from '../save/playlog';
import { CHARM_IDS, CHARMS, WORN, type CharmId } from '../data/charms';
import { MASTERY } from '../data/mastery';
import { lessons, owns } from '../story/pockets';
import { CHARM_ART, ICON, WICK } from './art';
import type { Bench, Story } from '../story/story';
import type { UpgradeId } from '../story/state';
import { rebind, type Input } from '../input/input';
import { DEFAULT_SETTINGS, type SaveData, type Settings } from '../save/save';

/** Each weapon's feel, off its own numbers: what a hit does, how many a second, how far, and how hard it shoves. */
const FEEL = Object.fromEntries(WEAPON_IDS.map((w) => { const d = WEAPONS[w], l = d.light; return [w, [d.power, 3 / l.reduce((t, m) => t + m.comboAt, 0), l[0].shot ? 6 : Math.max(l[0].reach, l[1].reach), d.heavy.stagger]]; })) as unknown as Record<WeaponId, [number, number, number, number]>;

type NumKey = 'shake' | 'sensitivity' | 'master' | 'sfx' | 'music';
const SLIDERS: [NumKey, string, number, number][] = [
  ['shake', 'Screen shake', 0, 1.5], ['sensitivity', 'Look sensitivity', 0.2, 3], ['master', 'Master volume', 0, 1], ['sfx', 'Effects volume', 0, 1], ['music', 'Music volume', 0, 1],
];

/** A phone has nothing to rebind, so it gets told what the thumbs do. */
const thumbs = (swap: boolean) => `<section><h3>Controls</h3><dl class="thumbs"><dt>${swap ? 'Right' : 'Left'} side</dt><dd>Drag to move. Push further to gallop.</dd><dt>${swap ? 'Left' : 'Right'} side</dt><dd>Drag to look, even from a button.</dd><dt>Attack</dt><dd>Tap for quick swings. Hold to charge. In the air, slam.</dd><dt>Parry</dt><dd>Press as a blue blow lands, when it chimes.</dd><dt>Dodge</dt><dd>Roll the way you are moving.</dd><dt>Lock</dt><dd>Keep facing one enemy. Swipe to change which.</dd><dt>Weapon</dt><dd>Tap the picture of it to swap.</dd><dt>Bag</dt><dd>Choose weapons and spells.</dd><dt>In a scene</dt><dd>Tap for the next line. Hold to skip.</dd></dl><div class="row" style="margin-top:12px"><button id="defaults">Reset settings</button></div></section>`;

const WARPS = [['meadow', '1 Meadow'], ['amberwood', '2 Amberwood'], ['hollows', '3 Hollows'], ['lowtide', '4 Coast'], ['harbour', '5 Harbour'], ['sail', 'Sail'], ['climb', 'Climb'], ['rescue', 'Rescue'], ['group', 'New fight'], ['big', 'Next big one']] as const;

export class Menu {
  screen: 'title' | 'pause' | 'loadout' | 'book' | 'none' = 'none';
  private slot = 0;
  onGear: () => void = () => {};
  /** For trying the fight before the story reaches it. To be taken out when the summit is built. */ onFight: () => void = () => {}; /** The same, from the last blow on. Temporary too. */ onEnding: () => void = () => {};
  /** Temporary: look at any chapter without touching the save. */ onWarp: (to: RegionId | 'home' | 'light' | 'sail' | 'climb' | 'rescue' | 'group' | 'big') => void = () => {}; visiting: () => boolean = () => false;
  /** Out on the water there is nothing to lose by not rowing it twice. */ canSkip: () => boolean = () => false; onSkip: () => void = () => {}; skipName: () => string = () => 'Skip';
  onPlay: () => void = () => {}; onChange: () => void = () => {}; onReset: () => void = () => {}; onSound: () => void = () => {};
  /** The next time the journal is opened, it opens here. */
  praise(id: string) { this.pages.praise(id); }
  constructor(private readonly root: HTMLElement, private readonly save: SaveData, private readonly input: Input) { this.pages = new Book({ root, story: () => this.story(), save, input, close: () => this.onPlay(), bag: () => this.loadout(), sound: () => this.onSound(), kept: () => this.onKept() }); }
  /** The map, and everything else that is written down. */ private readonly pages: Book; story: () => Story | null = () => null; onKept: () => void = () => {}; /** Wake in the lantern again. */ onLife: () => void = () => {}; canLive: () => boolean = () => false;
  get page() { return this.screen === 'book' ? this.pages.page : null; }
  book(page: Page, bench: Bench | null = null, made: UpgradeId | null = null) { this.input.cancelCapture(); this.screen = 'book'; this.pages.show(page, bench, made); }

  /** How long things have taken, for whoever is playing to read or pass on. */ plog: PlayLog | null = null;
  private log(fromTitle: boolean) {
    const l = this.plog!; l.save(); this.root.innerHTML = `<div class="panel kit nap" role="dialog" aria-label="Play log"><header><h2>Play log</h2><div class="row"><button class="main" id="logback">Back</button></div></header><p class="note">How long things took. It is kept on this device and never sent anywhere.</p><pre class="log" tabindex="0"></pre><div class="row" style="margin-top:12px"><button id="logcopy">Copy it</button><button id="logclear">Start it again</button></div></div>`;
    const pre = this.root.querySelector<HTMLElement>('.log')!; pre.textContent = l.report; this.on('logback', () => this.pause(fromTitle));
    this.on('logcopy', (b) => { const pick = () => { const r = document.createRange(); r.selectNodeContents(pre); const s = getSelection(); s?.removeAllRanges(); s?.addRange(r); b.textContent = document.execCommand('copy') ? 'Copied' : 'Selected. Copy it now'; }; if (navigator.clipboard) navigator.clipboard.writeText(l.report).then(() => { b.textContent = 'Copied'; }, pick); else pick(); });
    this.on('logclear', (b) => { if (b.dataset.sure) { l.clear(); this.log(fromTitle); } else { b.dataset.sure = '1'; b.textContent = 'Lose the log? Press again'; } });
  }
  close() { this.pages.mind(); this.screen = 'none'; this.root.className = ''; this.root.innerHTML = ''; this.input.cancelCapture(); }

  private woken = false;
  /** The first press only wakes the title up. The one after that can choose something. */
  wake() {
    if (this.woken) return; this.woken = true;
    setTimeout(() => { if (this.screen !== 'title') return; this.root.classList.remove('waiting'); this.root.querySelector<HTMLElement>('.title-box')!.inert = false; this.root.querySelector<HTMLElement>('#play')?.focus({ preventScroll: true }); }, 320);
  }
  title() {
    this.screen = 'title'; this.root.className = 'on title';
    this.root.innerHTML = `<div class="title-box"><h1>${TEXT.title}</h1><p class="any">${this.input.device === 'touch' ? 'Tap to begin' : 'Press any button'}</p><p>${TEXT.tagline}</p><div class="row"><button class="main" id="play">${this.save.progress.lanternLit || this.save.progress.camps.length || this.save.story.step.meadow ? 'Continue' : 'Play'}</button><button id="settings">Settings</button></div></div>`;
    this.on('play', () => this.onPlay()); this.on('settings', () => this.pause(true));
    // Browsers allow no sound before the first press, and the title is better with its music.
    const box = this.root.querySelector<HTMLElement>('.title-box')!; if (this.woken) box.querySelector<HTMLElement>('#play')!.focus({ preventScroll: true }); else { this.root.classList.add('waiting'); box.inert = true; }
  }

  /** Which half of the bag is open, and which charm was looked at last. */ private half = 0; private charm: CharmId | null = null;
  /** What the weapon in hand has been taught, and what is in his pockets. */
  private pockets(st: Story, w: WeaponId) {
    const s = st.s, m = MASTERY[w], n = lessons(s, w), busy = st.fighting, off = busy ? 'disabled' : '', tap = this.input.device === 'touch' ? 'tap' : 'click', had = CHARM_IDS.filter((c) => owns(s, c)), c = this.charm ?? s.worn[0] ?? had[0] ?? CHARM_IDS[0]!, mine = owns(s, c);
    return `<div class="roll rack pock"><section class="learn"><div class="arms">${WEAPON_IDS.map((o) => `<button class="${w === o ? 'on' : ''}" aria-pressed="${w === o}" aria-label="${WEAPONS[o].name}" data-w="${o}">${WEAPON_ICON[o]}<b>${o[0]!.toUpperCase() + o.slice(1)}</b></button>`).join('')}</div>
      <p class="how"><b>A lesson:</b> ${m.well.toLowerCase()}. One from each creature, three from the big ones.</p>
      ${m.rows.map((r, i) => { const open = n >= r.at; return `<h4>${r.what}<em>${open ? 'choose one, or none' : `${n} of ${r.at} lessons`}</em></h4>${open ? '' : `<div class="bar"><i style="width:${(100 * n) / r.at}%"></i></div>`}<div class="picks ${open ? '' : 'shut'}">${r.picks.map((p, k) => { const on = open && s.styles[w][i as 0 | 1] === k + 1; return `<button class="${on ? 'on' : ''}" aria-pressed="${on}" data-pick="${i}.${k + 1}" ${open ? off : 'disabled'}><b>${p.name}</b><small>${p.does}</small></button>`; }).join('')}</div>`; }).join('')}</section>
      <section class="magic"><h3 class="title">Charms <em>${had.length} of ${CHARM_IDS.length} found</em></h3><div class="sockets">${Array.from({ length: WORN }, (_, i) => { const q = s.worn[i]; return q ? `<button class="full" aria-label="Take off ${CHARMS[q].name}" data-slot="${q}" data-charm="${q}" ${off}>${CHARM_ART(q)}</button>` : '<span class="empty"></span>'; }).join('')}<p>${busy ? 'Not while somebody is swinging at you.' : `Wear three. ${tap[0]!.toUpperCase() + tap.slice(1)} one to put it on, and again to take it off.`}</p><p class="what"><b>${mine ? CHARMS[c].name : 'Not found yet'}</b> ${mine ? CHARMS[c].does : `${CHARMS[c].hint}.`}</p></div>
      <div class="label charm">${mine ? CHARM_ART(c) : '<i>?</i>'}<div><b>${mine ? CHARMS[c].name : 'Not found yet'}</b><small>${mine ? CHARMS[c].does : `${CHARMS[c].hint}.`}</small></div></div>
      <div class="charms">${CHARM_IDS.map((q) => { const got = owns(s, q), on = s.worn.includes(q); return `<button class="${on ? 'on' : ''} ${got ? '' : 'dark'} ${q === c ? 'held' : ''}" aria-pressed="${on}" aria-label="${got ? CHARMS[q].name : 'Not found yet'}" data-home="${q}" data-charm="${q}" ${got ? off : ''}>${CHARM_ART(q)}</button>`; }).join('')}</div></section></div>`;
  }
  /** Pick a slot, then a spell. A spell already equipped elsewhere swaps places. */
  loadout(focus = '#resume') {
    if (this.story()?.fresh) { this.half = 1; this.story()!.fresh = false; }
    const was = this.screen === 'loadout' ? this.root.querySelector('.roll')?.scrollTop ?? 0 : 0;
    this.screen = 'loadout'; this.root.className = 'on pause';
    const g = this.save.gear, key = (i: number) => (this.input.device === 'touch' ? String(i + 1) : keyName(this.save.bindings, `spell${i + 1}` as Action, this.input.device));
    const w = g.weapon, q = g.spells[this.slot]!, touch = this.input.device === 'touch', st = this.story(), max = (k: 0 | 1 | 2 | 3) => Math.max(...WEAPON_IDS.map((o) => FEEL[o][k])), bar = (name: string, k: 0 | 1 | 2 | 3) => `<div class="feel"><small>${name}</small><span>${Array.from({ length: 10 }, (_, i) => `<i class="${i < Math.round((FEEL[w][k] / max(k)) * 10) ? 'on' : ''}"></i>`).join('')}</span></div>`;
    this.root.innerHTML = `<div class="panel loadout kit" data-page="bag" role="dialog" aria-label="Weapons and spells">${st ? top('bag', this.save, touch, st.s.petals, st.affordable, st.fresh) : `<header class="top"><h2>Weapons and spells</h2><div class="ends"><button class="main" id="resume">${ICON.shut}<b>Close</b></button></div></header>`}
      ${st ? `<div class="halves">${['Weapons and spells', 'Moves and charms'].map((t, i) => `<button class="${i === this.half ? 'on' : ''}" aria-pressed="${i === this.half}" data-half="${i}">${t}</button>`).join('')}</div>` : ''}${st && this.half ? this.pockets(st, w) : `<div class="roll rack"><section class="stand"><div class="wick"><img src="${WICK[w]}" alt="" draggable="false"><div class="plinth"></div></div><div class="arm"><small>${w[0]!.toUpperCase() + w.slice(1)}</small><h3>${WEAPONS[w].name}</h3><p class="why">${WEAPONS[w].blurb}</p>${bar('Damage', 0)}${bar('Speed', 1)}${bar('Reach', 2)}${bar('Knocks over', 3)}</div>
      <div class="arms">${WEAPON_IDS.map((o) => `<button class="${w === o ? 'on' : ''}" aria-pressed="${w === o}" aria-label="${WEAPONS[o].name}" data-w="${o}">${WEAPON_ICON[o]}<b>${o[0]!.toUpperCase() + o.slice(1)}</b></button>`).join('')}</div></section>
      <section class="magic"><h3 class="title">Spells <em>${touch ? 'tap' : 'click'} a slot, then a spell</em></h3><div class="sockets">${g.spells.map((o, i) => `<button class="${i === this.slot ? 'on' : ''}" aria-pressed="${i === this.slot}" aria-label="Slot ${i + 1}: ${SPELLS[o].name}" data-slot="${o}" data-s="${i}" style="--c:#${SPELLS[o].color.toString(16).padStart(6, '0')}">${SPELL_ICON[o]}<kbd>${key(i)}</kbd></button>`).join('')}</div>
      <div class="spells">${SPELL_IDS.map((o) => `<button class="${q === o ? 'on' : ''}" aria-pressed="${q === o}" data-home="${o}" data-q="${o}" style="--c:#${SPELLS[o].color.toString(16).padStart(6, '0')}">${SPELL_ICON[o]}<b>${SPELLS[o].name}</b>${g.spells.includes(o) ? `<i>${g.spells.indexOf(o) + 1}</i>` : ''}</button>`).join('')}</div>
      <div class="label spell" style="--c:#${SPELLS[q].color.toString(16).padStart(6, '0')}">${SPELL_ICON[q]}<div><b>${SPELLS[q].name}</b><small>${SPELLS[q].blurb}</small></div><dl><dt>Mana</dt><dd>${SPELLS[q].mana}</dd><dt>Wait</dt><dd>${SPELLS[q].cooldown} s</dd></dl></div></section></div>`}</div>`;
    this.on('resume', () => this.onPlay()); this.root.querySelectorAll<HTMLButtonElement>('[data-page]').forEach((b) => { b.onclick = () => { this.onSound(); if (b.dataset.page !== 'bag') this.book(b.dataset.page as Page); }; });
    const each = (sel: string, f: (b: HTMLButtonElement) => string) => this.root.querySelectorAll<HTMLButtonElement>(sel).forEach((b) => { b.onclick = () => { this.onSound(); const from = lay(this.root), arm = g.weapon, styles = st ? [...st.s.styles[w]].join() : '', half = this.half, at = f(b); this.onGear(); this.loadout(at); if (half !== this.half) { this.root.querySelector('.roll')!.scrollTop = 0; return; } settle(this.root, from); const now = this.root.querySelector<HTMLElement>(at); if (g.weapon !== arm) { stamp(now?.querySelector('svg'), { slot: now }); hop(this.root.querySelector('.wick img')); this.root.querySelectorAll('.feel i.on').forEach((i, n) => hop(i, (n % 10) * 22)); } else if (b.dataset.pick) { if (st!.s.styles[w].join() !== styles && now?.classList.contains('on')) stamp(now, { slot: now }); } else hop(this.root.querySelector('.label > svg')); }; });
    each('[data-half]', (b) => { this.half = Number(b.dataset.half); return `[data-half="${this.half}"]`; });
    each('[data-pick]', (b) => { const [r, n] = b.dataset.pick!.split('.').map(Number) as [0 | 1, number]; st!.choose(w, r, n); return `[data-pick="${r}.${n}"]`; });
    each('[data-charm]', (b) => { const c = b.dataset.charm as CharmId; this.charm = c; if (owns(st!.s, c)) st!.wear(c); return `[data-charm="${c}"]`; });
    each('[data-w]', (b) => { g.weapon = b.dataset.w as WeaponId; return `[data-w="${g.weapon}"]`; });
    each('[data-s]', (b) => { this.slot = Number(b.dataset.s); return `[data-s="${this.slot}"]`; });
    each('[data-q]', (b) => {
      const q = b.dataset.q as SpellId, was = g.spells.indexOf(q);
      if (was >= 0) g.spells[was] = g.spells[this.slot]!;
      g.spells[this.slot] = q; return `[data-q="${q}"]`;
    });
    this.root.querySelector('.roll')!.scrollTop = was; this.root.querySelector<HTMLElement>(focus)?.focus({ preventScroll: true });
  }

  pause(fromTitle = false) {
    this.screen = 'pause'; this.root.className = 'on pause';
    const s = this.save.settings;
    this.root.innerHTML = `<div class="panel kit nap" role="dialog" aria-label="Pause menu"><header><h2>${fromTitle ? 'Settings' : 'Cat nap'}</h2><div class="row"><button class="main" id="resume">${fromTitle ? 'Back' : 'Resume'}</button>${fromTitle ? '' : this.canSkip() ? `<button id="skip">${this.skipName()}</button>` : ''}</div></header>${fromTitle || this.canSkip() || !this.story() ? '' : `<div class="row wrap pages">${([['map', 'Map'], ['journal', 'Journal'], ['craft', 'Upgrades'], ['people', 'People'], ['bag', 'Weapons']] as const).map(([p, n]) => `<button class="t-${p}" data-page="${p}">${ICON[p]}<b>${n}</b></button>`).join('')}</div>`}${fromTitle ? '' : `<div class="row" style="flex-wrap: wrap; margin-bottom: 14px">${this.canSkip() ? '' : '<button id="fight">Test: the Snuffer</button>'}<button id="ending">Test: the ending</button></div>${this.canSkip() && !this.visiting() ? '' : `<div class="row warps"><span>${this.visiting() ? 'Looking round. Nothing is saved.' : 'Test: go to'}</span>${WARPS.map(([id, name]) => `<button data-warp="${id}">${name}</button>`).join('')}${this.visiting() ? '<button data-warp="light">Change the light</button><button class="main" data-warp="home">Back to my game</button>' : ''}</div>`}`}
      <div class="cols"><section><h3>Settings</h3>
      ${this.input.device === 'touch' ? `<label class="set">Screen<select id="set-screen"><option value="auto" ${s.screen === 'auto' ? 'selected' : ''}>Turns with phone</option><option value="wide" ${s.screen === 'wide' ? 'selected' : ''}>Always sideways</option></select></label>
      <label class="set">Control pad<select id="set-pad"><option value="left" ${s.pad === 'left' ? 'selected' : ''}>Left</option><option value="right" ${s.pad === 'right' ? 'selected' : ''}>Right</option></select></label>` : ''}
      ${SLIDERS.map(([k, label, lo, hi]) => `<label class="set">${label}<input type="range" id="set-${k}" min="${lo}" max="${hi}" step="0.05" value="${s[k]}"><output id="out-${k}">${Math.round(s[k] * 100)}%</output></label>`).join('')}
      <label class="set">Invert look<input type="checkbox" id="set-invertY" ${s.invertY ? 'checked' : ''}></label>
      <label class="set">Damage numbers<input type="checkbox" id="set-damageNumbers" ${s.damageNumbers ? 'checked' : ''}></label>
      <label class="set">Scenes play by themselves<input type="checkbox" id="set-autoplay" ${s.autoplay ? 'checked' : ''}></label>
      <label class="set">Graphics<select id="set-quality"><option value="high" ${s.quality === 'high' ? 'selected' : ''}>High</option><option value="low" ${s.quality === 'low' ? 'selected' : ''}>Low</option></select></label>
      <p class="note">Resolution drops automatically if the frame rate falls.</p>
      <div class="row" style="margin-top:14px">${this.canLive() ? '<button id="life" class="main">Begin another life</button>' : ''}<button id="progress">Restart adventure</button><button id="plog">Play log</button></div>${this.canLive() ? '<p class="note">Wake in the lantern again. Keep your upgrades, petals and keepsakes. Everything fights harder.</p>' : ''}</section>
      ${this.input.device === 'touch' ? thumbs(s.pad === 'right') : `<section><h3>Controls</h3><div class="keys">${ACTIONS.map((a) => `<div>${ACTION_LABELS[a]}<button data-a="${a}" data-d="kb">${codeName(this.save.bindings[a].kb)}</button><button data-a="${a}" data-d="pad">${codeName(this.save.bindings[a].pad)}</button></div>`).join('')}</div>
      <p class="note">Select a control, then press the new key or button. Left stick moves and right stick looks.</p><div class="row" style="margin-top:12px"><button id="defaults">Reset to defaults</button></div></section>`}</div></div>`;
    const back = () => (fromTitle ? this.title() : this.onPlay());
    this.on('resume', back);
    for (const [k] of SLIDERS) {
      const i = this.root.querySelector<HTMLInputElement>(`#set-${k}`)!;
      i.oninput = () => { s[k] = Number(i.value); this.root.querySelector(`#out-${k}`)!.textContent = `${Math.round(s[k] * 100)}%`; this.onChange(); };
      i.onchange = () => this.onSound();
      // Browsers only follow a finger that slides across the glass, which on a turned page is up and down the slider.
      i.addEventListener('touchstart', (e) => { if (VIEW.turned) e.preventDefault(); }, { passive: false });
      const slide = (e: PointerEvent) => { if (!VIEW.turned || e.pointerType === 'mouse') return; const r = i.getBoundingClientRect(), f = Math.min(1, Math.max(0, (e.clientY - r.top - 9) / (r.height - 18))); i.value = String(Number(i.min) + f * (Number(i.max) - Number(i.min))); i.dispatchEvent(new Event('input')); };
      i.addEventListener('pointerdown', slide); i.addEventListener('pointermove', slide); i.addEventListener('pointerup', () => { if (VIEW.turned) this.onSound(); });
    }
    for (const k of ['invertY', 'damageNumbers', 'autoplay'] as const) { const i = this.root.querySelector<HTMLInputElement>(`#set-${k}`)!; i.onchange = () => { s[k] = i.checked; this.onChange(); }; }
    const q = this.root.querySelector<HTMLSelectElement>('#set-quality')!; q.onchange = () => { s.quality = q.value as Settings['quality']; this.onChange(); };
    const pick = (id: string, set: (v: string) => void) => { const e = this.root.querySelector<HTMLSelectElement>(id); if (e) e.onchange = () => { set(e.value); this.onChange(); this.pause(fromTitle); this.root.querySelector<HTMLElement>(id)?.focus({ preventScroll: true }); }; };
    pick('#set-screen', (v) => { s.screen = v as Settings['screen']; }); pick('#set-pad', (v) => { s.pad = v as Settings['pad']; });
    this.root.querySelectorAll<HTMLButtonElement>('[data-warp]').forEach((b) => { b.onclick = () => this.onWarp(b.dataset.warp as RegionId); });
    this.root.querySelectorAll<HTMLButtonElement>('[data-page]').forEach((b) => { b.onclick = () => { this.onSound(); if (b.dataset.page === 'bag') this.loadout(); else this.book(b.dataset.page as Page); }; });
    this.on('life', (b) => { if (b.dataset.sure) this.onLife(); else { b.dataset.sure = '1'; b.textContent = 'Start again? Press again'; } });
    this.on('fight', () => this.onFight()); this.on('ending', () => this.onEnding()); this.on('skip', () => this.onSkip());
    this.on('defaults', () => { Object.assign(s, DEFAULT_SETTINGS); Object.assign(this.save.bindings, structuredClone(DEFAULT_BINDINGS)); this.onChange(); this.pause(fromTitle); });
    this.on('plog', () => this.log(fromTitle));
    this.on('progress', (b) => { if (b.dataset.sure) this.onReset(); else { b.dataset.sure = '1'; b.textContent = 'Lose progress? Press again'; } });
    this.root.querySelectorAll<HTMLButtonElement>('.keys button').forEach((b) => {
      b.onclick = () => {
        this.root.querySelectorAll('.wait').forEach((o) => { o.classList.remove('wait'); });
        b.classList.add('wait'); b.textContent = 'Press…';
        const pad = b.dataset.d === 'pad';
        // Listen from the next frame, so the click or button that opened this is not captured.
        requestAnimationFrame(() => this.input.captureNext((code) => {
          if (code.startsWith('Pad') === pad && !(code === 'Escape' && b.dataset.a !== 'pause')) { rebind(this.save.bindings, b.dataset.a as Action, code); this.onChange(); }
          const { a, d } = b.dataset; this.pause(fromTitle);
          this.root.querySelector<HTMLElement>(`[data-a="${a}"][data-d="${d}"]`)?.focus();
        }));
      };
    });
    this.root.querySelector<HTMLElement>('#resume')!.focus({ preventScroll: true });
  }

  private on(id: string, f: (b: HTMLButtonElement) => void) { const b = this.root.querySelector<HTMLButtonElement>(`#${id}`); if (b) b.onclick = () => { this.onSound(); f(b); }; }

  /** D-pad or face-button navigation. */
  pad(pressed: Set<string>) {
    if (this.screen === 'none' || !pressed.size) return;
    const list = [...this.root.querySelectorAll<HTMLElement>('button,input,select')], i = list.indexOf(document.activeElement as HTMLElement);
    const go = (d: number) => list[(i + d + list.length) % list.length]?.focus();
    const cur = list[i];
    if (pressed.has('Pad13')) go(1); if (pressed.has('Pad12')) go(-1);
    if (cur instanceof HTMLInputElement && cur.type === 'range' && (pressed.has('Pad14') || pressed.has('Pad15'))) { if (pressed.has('Pad15')) cur.stepUp(2); else cur.stepDown(2); cur.dispatchEvent(new Event('input')); }
    if (pressed.has('Pad0')) { if (cur) cur.click(); else list[0]?.focus(); }
    if (pressed.has('Pad4') || pressed.has('Pad5')) { const t = [...this.root.querySelectorAll<HTMLElement>('.tabs button')], n = t.findIndex((b) => b.classList.contains('on')); if (n >= 0) { t[(n + (pressed.has('Pad5') ? 1 : -1) + t.length) % t.length]!.click(); return; } }
    if (pressed.has('Pad1')) this.root.querySelector<HTMLElement>('#resume')?.click();
  }
}
