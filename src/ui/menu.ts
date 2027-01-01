import { VIEW } from '../core/view';
import type { RegionId } from '../data/world';
import { ACTION_LABELS, ACTIONS, codeName, keyName, DEFAULT_BINDINGS, type Action } from '../data/bindings';
import { TEXT } from '../data/text';
import { SPELL_IDS, SPELLS, type SpellId } from '../data/spells';
import { WEAPON_IDS, WEAPONS, type WeaponId } from '../data/weapons';
import { SPELL_ICON, WEAPON_ICON } from './icons';
import { Book, tabs, type Page } from './book';
import type { Bench, Story } from '../story/story';
import { rebind, type Input } from '../input/input';
import { DEFAULT_SETTINGS, type SaveData, type Settings } from '../save/save';

type NumKey = 'shake' | 'sensitivity' | 'master' | 'sfx' | 'music';
const SLIDERS: [NumKey, string, number, number][] = [
  ['shake', 'Screen shake', 0, 1.5], ['sensitivity', 'Look sensitivity', 0.2, 3], ['master', 'Master volume', 0, 1], ['sfx', 'Effects volume', 0, 1], ['music', 'Music volume', 0, 1],
];

/** A phone has nothing to rebind, so it gets told what the thumbs do. */
const thumbs = (swap: boolean) => `<section><h3>Controls</h3><dl class="thumbs"><dt>${swap ? 'Right' : 'Left'} side</dt><dd>Drag to move. Push further to gallop.</dd><dt>${swap ? 'Left' : 'Right'} side</dt><dd>Drag to look, even from a button.</dd><dt>Attack</dt><dd>Tap for quick swings. Hold to charge. In the air, slam.</dd><dt>Dodge</dt><dd>Roll the way you are moving.</dd><dt>Lock</dt><dd>Keep facing one enemy. Swipe to change which.</dd><dt>Weapon</dt><dd>Tap the picture of it to swap.</dd><dt>Bag</dt><dd>Choose weapons and spells.</dd><dt>In a scene</dt><dd>Tap for the next line. Hold to skip.</dd></dl><div class="row" style="margin-top:12px"><button id="defaults">Reset settings</button></div></section>`;

const WARPS = [['meadow', '1 Meadow'], ['amberwood', '2 Amberwood'], ['hollows', '3 Hollows'], ['lowtide', '4 Coast'], ['harbour', '5 Harbour'], ['sail', 'Sail'], ['climb', 'Climb']] as const;

export class Menu {
  screen: 'title' | 'pause' | 'loadout' | 'book' | 'none' = 'none';
  private slot = 0;
  onGear: () => void = () => {};
  /** For trying the fight before the story reaches it. To be taken out when the summit is built. */ onFight: () => void = () => {}; /** The same, from the last blow on. Temporary too. */ onEnding: () => void = () => {}; /** And the first one, where Flicker comes down. Temporary too. */ onMeeting: () => void = () => {};
  /** Temporary: look at any chapter without touching the save. */ onWarp: (to: RegionId | 'home' | 'light' | 'sail' | 'climb') => void = () => {}; visiting: () => boolean = () => false;
  /** Out on the water there is nothing to lose by not rowing it twice. */ canSkip: () => boolean = () => false; onSkip: () => void = () => {}; skipName: () => string = () => 'Skip';
  onPlay: () => void = () => {}; onChange: () => void = () => {}; onReset: () => void = () => {}; onSound: () => void = () => {};
  constructor(private readonly root: HTMLElement, private readonly save: SaveData, private readonly input: Input) { this.pages = new Book({ root, story: () => this.story(), save, input, close: () => this.onPlay(), bag: () => this.loadout(), sound: () => this.onSound(), kept: () => this.onKept() }); }
  /** The map, and everything else that is written down. */ private readonly pages: Book; story: () => Story | null = () => null; onKept: () => void = () => {}; /** Wake in the lantern again. */ onLife: () => void = () => {}; canLive: () => boolean = () => false;
  get page() { return this.screen === 'book' ? this.pages.page : null; }
  book(page: Page, bench: Bench | null = null) { this.input.cancelCapture(); this.screen = 'book'; this.pages.show(page, bench); }

  close() { this.screen = 'none'; this.root.className = ''; this.root.innerHTML = ''; this.input.cancelCapture(); }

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

  /** Pick a slot, then a spell. A spell already equipped elsewhere swaps places. */
  loadout(focus = '#resume') {
    const top = this.screen === 'loadout' ? this.root.querySelector('.panel')?.scrollTop ?? 0 : 0;
    this.screen = 'loadout'; this.root.className = 'on pause';
    const g = this.save.gear, key = (i: number) => (this.input.device === 'touch' ? String(i + 1) : keyName(this.save.bindings, `spell${i + 1}` as Action, this.input.device));
    this.root.innerHTML = `<div class="panel loadout" role="dialog" aria-label="Weapons and spells"><header>${this.story() ? tabs('bag') : '<h2>Weapons and spells</h2>'}<div class="row"><button class="main" id="resume">Close</button></div></header>
      <h3>Weapon</h3><div class="cards">${WEAPON_IDS.map((w) => `<button class="card ${g.weapon === w ? 'on' : ''}" aria-pressed="${g.weapon === w}" data-w="${w}">${WEAPON_ICON[w]}<b>${WEAPONS[w].name}<i>${w[0]!.toUpperCase() + w.slice(1)}</i></b><small>${WEAPONS[w].blurb}</small></button>`).join('')}</div>
      <h3>Spells: choose a slot, then a spell</h3><div class="picks">${g.spells.map((q, i) => `<button class="${i === this.slot ? 'on' : ''}" aria-pressed="${i === this.slot}" data-s="${i}">${key(i)} ${SPELL_ICON[q]}</button>`).join('')}</div>
      <div class="cards">${SPELL_IDS.map((q) => `<button class="card ${g.spells[this.slot] === q ? 'on' : ''}" aria-pressed="${g.spells[this.slot] === q}" data-q="${q}">${SPELL_ICON[q]}<b>${SPELLS[q].name}<i>${SPELLS[q].mana} mana, ${SPELLS[q].cooldown} s</i></b><small>${SPELLS[q].blurb}</small></button>`).join('')}</div></div>`;
    this.on('resume', () => this.onPlay()); this.root.querySelectorAll<HTMLButtonElement>('[data-page]').forEach((b) => { b.onclick = () => { this.onSound(); if (b.dataset.page !== 'bag') this.book(b.dataset.page as Page); }; });
    const each = (sel: string, f: (b: HTMLButtonElement) => string) => this.root.querySelectorAll<HTMLButtonElement>(sel).forEach((b) => { b.onclick = () => { this.onSound(); const at = f(b); this.onGear(); this.loadout(at); }; });
    each('[data-w]', (b) => { g.weapon = b.dataset.w as WeaponId; return `[data-w="${g.weapon}"]`; });
    each('[data-s]', (b) => { this.slot = Number(b.dataset.s); return `[data-s="${this.slot}"]`; });
    each('[data-q]', (b) => {
      const q = b.dataset.q as SpellId, was = g.spells.indexOf(q);
      if (was >= 0) g.spells[was] = g.spells[this.slot]!;
      g.spells[this.slot] = q; return `[data-q="${q}"]`;
    });
    this.root.querySelector('.panel')!.scrollTop = top; this.root.querySelector<HTMLElement>(focus)?.focus({ preventScroll: true });
  }

  pause(fromTitle = false) {
    this.screen = 'pause'; this.root.className = 'on pause';
    const s = this.save.settings;
    this.root.innerHTML = `<div class="panel" role="dialog" aria-label="Pause menu"><header><h2>${fromTitle ? 'Settings' : 'Cat nap'}</h2><div class="row"><button class="main" id="resume">${fromTitle ? 'Back' : 'Resume'}</button>${fromTitle ? '' : this.canSkip() ? `<button id="skip">${this.skipName()}</button>` : ''}</div></header>${fromTitle || this.canSkip() || !this.story() ? '' : `<div class="row wrap pages">${([['map', 'Map'], ['journal', 'Journal'], ['craft', 'Upgrades'], ['people', 'People']] as const).map(([p, n]) => `<button data-page="${p}">${n}</button>`).join('')}<button data-page="bag">Weapons</button></div>`}${fromTitle ? '' : `<div class="row" style="flex-wrap: wrap; margin-bottom: 14px">${this.canSkip() ? '' : '<button id="meeting">Test: the rescue</button><button id="fight">Test: the Snuffer</button>'}<button id="ending">Test: the ending</button></div>${this.canSkip() && !this.visiting() ? '' : `<div class="row warps"><span>${this.visiting() ? 'Looking round. Nothing is saved.' : 'Test: go to'}</span>${WARPS.map(([id, name]) => `<button data-warp="${id}">${name}</button>`).join('')}${this.visiting() ? '<button data-warp="light">Change the light</button><button class="main" data-warp="home">Back to my game</button>' : ''}</div>`}`}
      <div class="cols"><section><h3>Settings</h3>
      ${this.input.device === 'touch' ? `<label class="set">Screen<select id="set-screen"><option value="auto" ${s.screen === 'auto' ? 'selected' : ''}>Turns with phone</option><option value="wide" ${s.screen === 'wide' ? 'selected' : ''}>Always sideways</option></select></label>
      <label class="set">Control pad<select id="set-pad"><option value="left" ${s.pad === 'left' ? 'selected' : ''}>Left</option><option value="right" ${s.pad === 'right' ? 'selected' : ''}>Right</option></select></label>` : ''}
      ${SLIDERS.map(([k, label, lo, hi]) => `<label class="set">${label}<input type="range" id="set-${k}" min="${lo}" max="${hi}" step="0.05" value="${s[k]}"><output id="out-${k}">${Math.round(s[k] * 100)}%</output></label>`).join('')}
      <label class="set">Invert look<input type="checkbox" id="set-invertY" ${s.invertY ? 'checked' : ''}></label>
      <label class="set">Damage numbers<input type="checkbox" id="set-damageNumbers" ${s.damageNumbers ? 'checked' : ''}></label>
      <label class="set">Scenes play by themselves<input type="checkbox" id="set-autoplay" ${s.autoplay ? 'checked' : ''}></label>
      <label class="set">Graphics<select id="set-quality"><option value="high" ${s.quality === 'high' ? 'selected' : ''}>High</option><option value="low" ${s.quality === 'low' ? 'selected' : ''}>Low</option></select></label>
      <p class="note">Resolution drops automatically if the frame rate falls.</p>
      <div class="row" style="margin-top:14px">${this.canLive() ? '<button id="life" class="main">Begin another life</button>' : ''}<button id="progress">Restart adventure</button></div>${this.canLive() ? '<p class="note">Wake in the lantern again. Keep your upgrades, petals and keepsakes. Everything fights harder.</p>' : ''}</section>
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
    this.on('meeting', () => this.onMeeting()); this.on('fight', () => this.onFight()); this.on('ending', () => this.onEnding()); this.on('skip', () => this.onSkip());
    this.on('defaults', () => { Object.assign(s, DEFAULT_SETTINGS); Object.assign(this.save.bindings, structuredClone(DEFAULT_BINDINGS)); this.onChange(); this.pause(fromTitle); });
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
