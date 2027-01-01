import { LEAD, warning, type Warn } from './warn';
import type { Ending } from './ending';
import type { SpellId } from '../data/spells';
import { COMMAND_ICON, SPELL_ICON, WEAPON_ICON } from '../ui/icons';
import { parried, type Duel, type DuelEvent } from './duel';
import { nameOf, type Binds, type Device, type Job } from './hands';
import { MANA, POWER_IDS, POWERS, TRICK_IDS, TRICKS, type Trick } from './powers';
import { TALE } from './tale';
import type { Light, Vigil } from './vigil';
import { WICK } from './wick';

const el = (cls: string, html = '') => { const d = document.createElement('div'); d.className = cls; d.innerHTML = html; return d; };
/** The same choice as every other lantern, in its own order: left and right. */
const FORK = [['blaze', 'Blaze', 'Open the shutters wide'], ['ember', 'Ember', 'Leave them half closed']] as const;
const f = (n: number) => `${n} frame${n === 1 ? '' : 's'}`;

const MARK = '<svg viewBox="0 0 40 40" stroke="#2b1d42" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path fill="#f2e2b4" d="M8 24c0-6 5-10 12-10s12 4 12 10-3 5-4 9-3 3-4 0-6-1-7 2-4 2-4-2-5-3-5-9Z"/><path fill="#ffb52e" d="M20 3c1 4 5 5 5 9a5 5 0 0 1-10 0c0-4 4-5 5-9Z"/></svg>', CUP = '<svg viewBox="0 0 40 40" stroke="#2b1d42" stroke-width="3" stroke-linejoin="round" aria-hidden="true"><path fill="none" d="M28 14h4a4 4 0 0 1 0 11h-4"/><path fill="#2f9c95" d="M8 10h20v14a7 7 0 0 1-7 7h-6a7 7 0 0 1-7-7Z"/></svg>';
/** Round the ring from the top, the way a clock goes. */
export const WAITS = [...POWER_IDS, 'mark', ...TRICK_IDS] as const, NAMES: Record<string, string> = { mark: 'Wax mark' };
export type Waits = (typeof WAITS)[number];
const WHY = { mana: 'Not enough mana', wait: 'Not ready yet', sparks: 'No Sparks. A sharp parry earns one', far: 'Too far away for that', empty: 'No cups left', full: 'Already at full health', air: 'He is in the air' } as const;
/** Two health bars, mana, his cups, Wick's three Sparks, what he can use, and for practice only, a line that says when you pressed. */
export class Panel {
  private readonly me: HTMLElement; private readonly frayed: HTMLElement; private readonly him: HTMLElement; private readonly ghost: HTMLElement; private readonly burnt: HTMLElement; private readonly pips: HTMLElement[]; private readonly say: HTMLElement; private readonly pin: HTMLElement; private readonly win: HTMLElement; private readonly end: HTMLElement; private readonly note: HTMLElement;
  private shown = 0; private lag = 1; readonly tally = { sharp: 0, clean: 0, guard: 0, hit: 0, dodged: 0, jumped: 0, start: 0 }; private killer = ''; private noteT = 0; private lit = -1; /** What retry is on, by device. */ retry: Record<string, string> = { keys: 'R', pad: 'Y' }; /** The story goes on after this one, so there is no fighting again. */ hosted = false;
  constructor(private readonly root: HTMLElement, private readonly duel: Duel) {
    root.append(el('him', `<div class="track"><i class="ghost"></i><i class="fill"></i><i class="burnt"></i></div>`), el('me', '<div class="sparks"><i></i><i></i><i></i></div><div class="who"><b>You</b><span class="cups"></span></div><div class="track"><i class="fray"></i><i class="fill"></i></div><div class="track mana"><i class="fill"></i></div>'), el('kit', `<div class="arm"><span></span><kbd></kbd></div><div class="ring">${WAITS.map((id, n) => `<div data-id="${id}" style="--a:${n * 36}deg" title="${NAMES[id] ?? (id in POWERS ? POWERS[id as SpellId].name : TRICKS[id as Trick].name)}"><span>${id === 'mark' ? MARK : id in POWERS ? SPELL_ICON[id as SpellId] : COMMAND_ICON[id as Trick]}</span><i></i><em></em><kbd></kbd></div>`).join('')}<div class="hub"><span></span><i></i><em></em><kbd></kbd></div><b class="name"></b></div>`),
      el('judge', `<p></p><div class="strip"><i class="g"></i><i class="p"></i><i class="s"></i><i class="zero"></i><i class="pin"></i><span class="l">early</span><span class="r">late</span></div>`), el('end'), el('note'), el('said'), el('bars'), el('skip'), el('plea'), el('warn'), el('vow'), el('fork', FORK.map(([id, name, note]) => `<button data-light="${id}" tabindex="-1"><b>${name}</b><span>${note}</span></button>`).join('') + '<p></p>'));
    this.vow = root.querySelector<HTMLElement>('.vow')!; this.fork = root.querySelector<HTMLElement>('.fork')!; this.fork.addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-light]'); if (b) this.onLight(b.dataset.light as Light); }); this.root.querySelector('.skip')!.textContent = 'Any button skips'; this.dim = el('dim', '<i></i><i></i>'); root.prepend(this.dim);
    const q = (s: string) => root.querySelector<HTMLElement>(s)!; this.me = q('.me .fill'); this.frayed = q('.me .fray'); this.him = q('.him .fill'); this.ghost = q('.him .ghost'); this.burnt = q('.him .burnt'); this.pips = [...root.querySelectorAll<HTMLElement>('.sparks i')]; this.say = q('.judge p'); this.pin = q('.pin'); this.win = q('.strip .p'); this.end = q('.end'); this.note = q('.note'); this.manaBar = q('.mana .fill'); this.cups = q('.cups'); this.arm = q('.kit .arm span'); this.hub = q('.hub'); this.kit = [...root.querySelectorAll<HTMLElement>('.kit [data-id]')].map((o) => ({ id: o.dataset.id as Waits, o, bar: o.querySelector('i')!, left: o.querySelector('em')!, was: '' }));
    // The line runs from 30 frames early to 12 late.
    const at = (n: number) => `${((30 - n) / 42) * 100}%`; for (const [s, a, b] of [['.g', WICK.parry.guard, 0], ['.p', WICK.parry.windows[0], 0], ['.s', WICK.parry.sharp, 0]] as const) { const o = q(`.strip ${s}`); o.style.left = at(a); o.style.right = `calc(100% - ${at(b)})`; } q('.zero').style.left = at(0);
  }
  /** Two eyes in the black, where his are about to be. */ gaze(open: number, x: number, y: number) { const s = this.dim.style; s.setProperty('--o', open.toFixed(3)); if (open > 0) { s.setProperty('--x', `${x.toFixed(2)}%`); s.setProperty('--y', `${y.toFixed(2)}%`); } }
  private readonly dim: HTMLElement; private saidT = 0; private asked = 0; private alone: boolean | null = null;
  private readonly manaBar: HTMLElement; private readonly cups: HTMLElement; private readonly arm: HTMLElement; private readonly kit: { id: Waits; o: HTMLElement; bar: HTMLElement; left: HTMLElement; was: string }[]; private held = ''; private cupsWas = -1; private labels: Binds | null = null; private on: Device | '' = '';
  private readonly hub: HTMLElement; private hubWas = ''; /** The one the wheel has stopped at. */ chosen: Waits = 'purr';
  /** What each one is on, so the row can say so. */ keys(b: Binds) { this.labels = b; this.on = ''; }
  private label(device: Device) { this.on = device; const i = device === 'pad' ? 2 : 0, of = (j: Job) => nameOf(this.labels![j][i] ?? '').replace('Not set', '-').replace(' + ', '+'); for (const k of this.kit) k.o.querySelector('kbd')!.textContent = of(k.id); this.root.querySelector('.arm kbd')!.textContent = of('swap'); this.hub.querySelector('kbd')!.textContent = of('use').replace('Middle click', 'Press wheel'); }
  set timing(v: boolean) { this.root.classList.toggle('quiet', !v); }
  hint(t: string, secs = 4) { this.note.textContent = t; this.note.classList.add('on'); this.noteT = secs; }
  private judge(text: string, kind: string, early: number | null) { this.say.textContent = text; this.say.className = kind; this.shown = 2.6; this.pin.style.opacity = early === null ? '0' : '1'; if (early !== null) this.pin.style.left = `${((30 - Math.min(30, early)) / 42) * 100}%`; this.pin.className = `pin ${kind}`; this.say.parentElement!.classList.add('on'); }
  /** A shutter was pressed. */ onLight: (l: Light) => void = () => {}; private readonly vow: HTMLElement; private readonly fork: HTMLElement; private vowWas = ''; private forkWas = '';
  handle(e: DuelEvent) {
    if (e.type === 'vigil') { if (e.what === 'wake' || e.what === 'cut') { this.root.querySelector('.skip')!.textContent = this.on === 'touch' ? '' : `${this.retry[this.on || 'keys']} skips`; this.note.classList.remove('on'); this.noteT = 0; this.say.parentElement!.classList.remove('on'); } return; }
    if (e.type === 'end') { if (e.what === 'fell') this.root.querySelector('.skip')!.textContent = this.on === 'touch' ? '' : `${this.retry[this.on || 'keys']} skips`; return; } if (e.type === 'pin') this.saidT = 0.001; if (e.type === 'begin') { this.root.querySelector('.skip')!.textContent = 'Any button skips'; this.saidT = 0; this.asked = 0; this.root.querySelector('.said')!.classList.remove('on'); this.note.classList.remove('on'); } else if (e.type === 'say') { const o = this.root.querySelector('.said')!; o.textContent = e.text; o.className = `said on by-${e.who}`; this.saidT = 2.8; }
    if (e.type === 'begin') { Object.assign(this.tally, { sharp: 0, clean: 0, guard: 0, hit: 0, dodged: 0, jumped: 0, start: this.duel.t }); this.end.className = 'end'; this.end.textContent = ''; this.shown = 0; this.say.parentElement!.classList.remove('on'); }
    else if (e.type === 'blow') {
      this.tally[e.ruling]++; const n = e.early; if (e.damage) this.killer = e.attack;
      if (parried(e.ruling)) this.judge(`${e.ruling === 'sharp' ? 'Sharp' : 'Clean'}, ${n ? `${f(n)} before contact` : 'on the exact frame'}`, e.ruling, n);
      else if (e.ruling === 'guard') this.judge(`Guard. ${f(n! - WICK.parry.windows[0])} too early`, 'guard', n);
      else if (e.ruling === 'dodged') this.judge('Dodged through it', 'dodged', null); else if (e.ruling === 'jumped') this.judge('Jumped it', 'dodged', null);
      else if (e.answer !== 'parry') this.judge(`Hit. ${e.ring ? 'The wave' : e.attack} cannot be parried. ${e.answer === 'jump' ? 'Jump it' : 'Dodge it'}`, 'hit', null);
      else this.judge(n === null ? 'Hit. Nothing was up to stop it' : `Hit. Pressed ${f(n)} before contact, ${n > WICK.parry.guard ? 'too early' : 'but the window had shrunk or he was behind you'}`, 'hit', n);
    } else if (e.type === 'fail') this.hint(WHY[e.why], 1.3); else if (e.type === 'swap') this.hint({ sword: 'Sword', claws: 'Claws', hammer: 'Hammer', staff: 'Staff' }[e.arm], 1.2); else if (e.type === 'late') this.judge(`Hit. Pressed ${f(e.by)} late`, 'hit', -e.by);
  }
  update(dt: number, wickHp: number, his: number, device: Device) {
    const d = this.duel, w = d.wick, k = d.keeper; this.me.style.transform = `scaleX(${wickHp / WICK.hp})`; this.frayed.style.transform = `scaleX(${Math.min(1, (wickHp + w.frayed) / WICK.hp)})`; const h = his / k.full; this.him.style.transform = `scaleX(${h})`; this.lag = h > this.lag ? h : Math.max(h, this.lag - dt * 0.35); this.ghost.style.transform = `scaleX(${this.lag})`;
    this.burnt.style.left = `${Math.max(0, (his - k.scorch) / k.full) * 100}%`; this.burnt.style.width = `${(Math.min(k.scorch, his) / k.full) * 100}%`;
    if (this.lit !== w.sparks) { this.pips.forEach((p, i) => { p.className = w.sparks >= i + 1 ? 'on' : w.sparks > i ? 'half' : ''; }); this.lit = w.sparks; }
    this.win.style.left = `${((30 - WICK.parry.windows[w.tier]!) / 42) * 100}%`; if (this.shown > 0 && (this.shown -= dt) <= 0) this.say.parentElement!.classList.remove('on'); if (this.noteT > 0 && (this.noteT -= dt) <= 0) this.note.classList.remove('on');
    this.manaBar.style.transform = `scaleX(${w.mana / MANA.max})`; if (this.cupsWas !== w.cups) { this.cupsWas = w.cups; this.cups.innerHTML = Array.from({ length: WICK.drink.cups }, (_, i) => `<i class="${i < w.cups ? '' : 'out'}">${CUP}</i>`).join(''); } if (this.held !== w.arm.id) { this.held = w.arm.id; this.arm.innerHTML = WEAPON_ICON[w.arm.id]; } if (this.on !== device && this.labels) this.label(device);
    for (const q of this.kit) { const all = q.id === 'mark' ? WICK.mark.wait : q.id in POWERS ? POWERS[q.id as SpellId].cooldown : TRICKS[q.id as Trick].cooldown, c = w.cool[q.id], can = q.id === 'mark' ? w.sparks >= 1 : q.id in POWERS ? w.mana >= POWERS[q.id as SpellId].mana : true, active = (q.id === 'purr' && w.purr > 0) || (q.id === 'veil' && w.veil > 0) || (q.id === 'mark' && k.marked > 0), now = `${active ? 'live' : c > 0 ? 'wait' : can ? 'ready' : 'poor'} ${Math.ceil(c / 60)}`; if (c > 0) q.bar.style.transform = `scaleY(${c / all})`; if (now !== q.was) { q.was = now; q.o.className = now.split(' ')[0]!; q.left.textContent = c > 0 ? String(Math.ceil(c / 60)) : ''; if (c <= 0) q.bar.style.transform = 'scaleY(0)'; }
      if (q.id !== this.chosen) continue; const hub = this.hub; if (this.hubWas !== q.id) { this.hubWas = q.id; for (const o of this.kit) o.o.toggleAttribute('data-on', o === q); hub.querySelector('span')!.innerHTML = q.o.querySelector('span')!.innerHTML; this.root.querySelector('.name')!.textContent = q.o.title; }
      hub.className = `hub ${now.split(' ')[0]}`; hub.querySelector('em')!.textContent = q.left.textContent; hub.querySelector('i')!.style.transform = q.bar.style.transform; }
    this.root.classList.toggle('show', !!d.entrance && !d.entrance.coat || !!d.ending?.film || !!d.vigil?.film); const T = d.tale, Z = d.ending, E = d.vigil, dark = d.entrance ? d.entrance.dark ?? 0 : T ? T.dark(d) * 0.9 : Z ? Z.dark : E ? E.dark : d.summit && d.result === 'dead' ? 0.9 * Math.min(1, Math.max(0, (d.ended - 24) / 56)) : 0; this.plea(Z ? Z.asks(d) : E ? E.asks(d) : null, device); this.vigil(E, Z?.speech ?? E?.fallen?.speech ?? null, device); this.tell(device); this.dim.style.opacity = dark.toFixed(3); this.dim.style.visibility = dark > 0.004 ? 'inherit' : 'hidden'; if (this.saidT > 0 && (this.saidT -= dt) <= 0) this.root.querySelector('.said')!.classList.remove('on');
    if (this.alone !== !!T?.alone) { this.alone = !!T?.alone; this.root.classList.toggle('alone', this.alone); this.root.classList.toggle('mild', k.mild); } const story = !!T && !['falter', 'wake', 'fight'].includes(T.phase); this.root.classList.toggle('film', story || !!d.entrance || !!Z || !!E); this.root.classList.toggle('after', !!Z?.done); this.root.classList.toggle('bare', !!d.entrance || !!Z || !!E || !!T && ['rush', 'pin', 'lit'].includes(T.phase));
    // Two things to do, each asked for once she has made room for it, and asked again if nothing happens.
    if (T && (T.phase === 'blind' && T.f > TALE.rise || T.phase === 'after' && T.f > TALE.ready) && this.noteT <= 0 && d.t > this.asked) { const hit = device === 'touch' ? 'Attack' : nameOf(this.labels?.attack[device === 'pad' ? 2 : 0] ?? 'Mouse0'); this.hint(T.phase === 'blind' ? `He can't see you. ${hit}` : T.nearLamp(d) ? `Light the lantern. ${hit}` : 'Go to the lantern', 1.2); this.asked = d.t + 20; }
    const wait = d.result === 'won' ? Z ? Z.done && Z.f > 40 ? 0 : 1e9 : E ? 1e9 : T ? T.done ? 0 : 1e9 : 100 : 45;
    if (d.ended > wait && !this.end.textContent) {
      const t = this.tally, key = device === 'touch' ? '' : `<kbd>${this.retry[device]} or attack</kbd>`, secs = ((d.t - d.ended - t.start) / 60).toFixed(0);
      this.end.innerHTML = d.result === 'won' ? `<strong>${T ? 'The First Lantern burns' : Z ? 'He is gone' : 'You won'}</strong><p>${secs} seconds. ${t.sharp} sharp, ${t.clean} clean, ${t.guard} guarded, ${t.hit} hit${t.hit === 1 ? '' : 's'} taken.</p><button>${this.hosted ? 'Go on' : 'Fight again'} ${key}</button>` : `<strong>${this.killer}</strong><button>Retry ${key}</button>`; this.end.className = `end on ${d.result}`;
    }
  }
  /** How plainly his blows are told. */ warn: Warn['level'] = 'full'; private warnWas = '';
  /** The word for the ring that is closing, in its colour. It swells when it is time. */
  private tell(device: Device) {
    const w = this.warn === 'full' && this.labels ? warning(this.duel) : null, a = w && w.left <= LEAD ? w.answer : null, now = a ? `${a} ${device} ${w!.left <= 0}` : ''; if (now === this.warnWas) return; const o = this.root.querySelector('.warn')!;
    if (a && !this.warnWas.startsWith(`${a} ${device}`)) o.innerHTML = `${{ parry: 'Parry', jump: 'Jump', dodge: 'Dodge' }[a]}${device === 'touch' ? '' : ` <kbd>${nameOf(this.labels![a][device === 'pad' ? 2 : 0] ?? '')}</kbd>`}`; this.warnWas = now; o.className = `warn${a ? ` on w-${a}${w!.left <= 0 ? ' now' : ''}` : ''}`;
  }
  /** The one thing there is to do, and the button for it. */ private pleaWas = '';
  private plea(a: ReturnType<Ending['asks']> | ReturnType<Vigil['asks']>, device: Device) {
    if (a === 'choose') a = null; if (a === 'lamp' || a === 'hold') { const tap = this.duel.tapHold, key = !this.labels ? '' : a === 'lamp' ? device === 'touch' ? 'Left thumb' : device === 'pad' ? 'Left stick' : (['forward', 'left', 'back', 'right'] as const).map((j) => nameOf(this.labels![j][0]!)).join(' ') : device === 'touch' ? '' : nameOf(this.labels.attack[device === 'pad' ? 2 : 0]!), now = `${a} ${key} ${tap}`; if (now === this.pleaWas) return; this.pleaWas = now; const o = this.root.querySelector('.plea')!; o.classList.add('on'); o.innerHTML = `${a === 'lamp' ? 'Go to the lamp' : tap ? 'Tap' : 'Hold'}${key ? ` <kbd>${key}</kbd>` : ''}`; return; }
    const key = !a || !this.labels ? '' : device === 'touch' ? a === 'walk' || a === 'steer' ? 'Left thumb' : a === 'parry' ? 'Parry' : 'Attack' : a === 'walk' || a === 'steer' ? device === 'pad' ? 'Left stick' : (['forward', 'left', 'back', 'right'] as const).map((j) => nameOf(this.labels![j][0]!)).join(' ') : nameOf(this.labels[a === 'parry' ? 'parry' : 'attack'][device === 'pad' ? 2 : 0]!), now = `${a} ${key}`; if (now === this.pleaWas) return; this.pleaWas = now;
    const o = this.root.querySelector('.plea')!; o.classList.toggle('on', !!a); if (a) o.innerHTML = `${{ parry: 'Parry', walk: 'Go to his bell', ring: 'Ring it', letgo: 'Let him go', steer: 'Fly. Gather the lights', knock: 'Once more' }[a]} <kbd>${key}</kbd>`;
  }
  /** His words, one at a time, and the two ways to leave the shutters. */
  private vigil(E: Vigil | null, s: Ending['speech'], device: Device) {
    this.root.classList.toggle('vigil', !!E); const now = s ? `${s.text} ${s.words} ${s.on}` : '';
    if (now !== this.vowWas) { if (s && !this.vowWas.startsWith(s.text)) this.vow.replaceChildren(...s.text.split(' ').flatMap((w) => [Object.assign(document.createElement('span'), { textContent: w }), ' '])); if (s) [...this.vow.children].forEach((o, i) => o.classList.toggle('out', i < s.words)); this.vow.classList.toggle('on', !!s?.on); this.vowWas = now; }
    const ask = E?.asks(this.duel) === 'choose', f = `${ask} ${E?.at} ${device}`; if (f === this.forkWas) return; this.forkWas = f; this.fork.classList.toggle('on', ask); for (const b of this.fork.querySelectorAll<HTMLElement>('button')) b.classList.toggle('at', b.dataset.light === E?.at);
    if (ask && this.labels) this.fork.querySelector('p')!.innerHTML = device === 'touch' ? '' : device === 'pad' ? `<kbd>Left stick</kbd> <kbd>${nameOf(this.labels.attack[2]!)}</kbd>` : `<kbd>${nameOf(this.labels.left[0]!)}</kbd> <kbd>${nameOf(this.labels.right[0]!)}</kbd> then <kbd>${nameOf(this.labels.attack[0]!)}</kbd>`;
  }
  get ready() { return !!this.end.textContent; }
}
