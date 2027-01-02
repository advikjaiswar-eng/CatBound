import { CHARM_IDS, CHARMS, WORN, type CharmId } from '../data/charms';
import { MASTERY } from '../data/mastery';
import { WEAPON_IDS, WEAPONS, type WeaponId } from '../data/weapons';
import { learned, lying, owns } from './pockets';
import { RESTS, sit } from './rests';
import { SIM } from '../data/tuning';
import { BOSSES, EARS, placeOf, RAFTERS, type GateDef, type NpcSpot, type SpotDef } from '../data/regions';
import { CAMPS, LANTERN, type RegionId, REGION_IDS } from '../data/world';
import { HERO } from '../data/tuning';
import { distXZ, yawOf } from '../core/math';
import type { Sim } from '../core/sim';
import type { SimEvent } from '../core/events';
import type { Enemy } from '../enemies/enemy';
import { idleIntent, type Intent } from '../player/player';
import { Crossing, MOOR, STEP_OFF } from './crossing';
import { Climb, LEDGES } from './climb';
import { FOLK, STOPS, TALK, type FolkId, type FolkSpot } from '../data/folk';
import { clearing, route, smoothed, Walker } from '../world/route';
import type { ErrandWork } from './errands';
import { keepsakes, QUEST, type Look, type Quest } from './quests';
import { cartWay, gateTowards, Ride, stopOf } from './ride';
import { clock, Side } from './side';
import { review, type Feat } from './feats';
import { leftIn, settled } from './pace';
import { Lair } from './lair';
import { ELITES } from '../data/elites';
import { begin, type Mission } from './missions';
import { isSmith, station, working, type Making, type Smith, type Station } from './bench';
import { AFTER, BARKS, beside, CHOOSE, CHOSEN, FRIENDS, IDLE, JOBS, RESCUE, STEPS, type Beat, type Cue, type Option, type Step, type Who } from './script';
import { barredBy, cellAt, GRID, hasteOf, MAKERS, perksOf, powerOf, priceOf, UPGRADE_IDS, UPGRADES, type Flame, type StoryState, type UpgradeId } from './state';

export interface Talk { who: Who; text: string; options: Option[] | null; cursor: number; age: number; cue: Cue; /** How long it holds before the scene moves on by itself. */ secs: number; /** Which moment of the scene this is. */ n: number }
const NONE: Cue = {};
/** Long enough to read twice at an easy pace, plus a breath. */
const readTime = (t: string) => Math.max(1.8, 1.15 + t.length / 15.5);
export type Arrive = 'start' | 'lantern' | 'gate' | 'cart';
export type Bench = Smith | 'map';
/** Somebody who lives here and has things to do. */
interface Person extends NpcSpot { spot: FolkSpot | null; home: { x: number; z: number; yaw: number }; rest: number; at: number; walk: Walker | null; ways: Map<number, Walker['way'] | null> }
export interface Hooks {
  save: () => void;
  travel: (to: RegionId, arrive: Arrive) => void;
  bark?: (who: Who, text: string) => void;
  /** Wick has reached the top. Whoever is listening calls `fought` when it is over. */
  summit?: () => void;
  /** Somebody is showing what they can do for you, or the map is wanted. */
  bench?: (at: Bench, /** Fresh off it. */ made?: UpgradeId) => void;
  /** Something worth a banner. */
  title?: (big: string, small: string) => void;
  /** Something for a pocket, that came from a favour or from doing something well. */
  charm?: (got: readonly CharmId[]) => void;
  /** Something earned. All at once, if an old save has just been given credit for what it had done. */
  feat?: (got: readonly Feat[]) => void;
  /** Somebody already helped has more to say, somewhere Wick has been. */
  word?: (q: Quest) => void;
}
type Reach = { kind: 'npc'; npc: NpcSpot } | { kind: 'spot'; spot: SpotDef } | { kind: 'gate'; gate: GateDef; open: boolean } | { kind: 'lantern' } | { kind: 'rest' } | { kind: 'task' } | { kind: 'thing'; spot: SpotDef & { beats: Look['beats']; q: Quest } } | { kind: 'boat' };

/** Runs the chapters. It never touches the screen, so the tests can play the whole act. */
export class Story {
  talk: Talk | null = null;
  private queue: Beat[] = [];
  private done: (() => void) | null = null;
  /** What the interact button would do now. */
  reach: Reach | null = null;
  /** Who is being spoken to, for the camera. */
  facing: { x: number; z: number } | null = null;
  /** Where everyone has been put, for as long as the scene lasts. */
  readonly blocking = new Map<Who, { x: number; z: number }>();
  /** The frame the scene is laid out in: its middle, and which way Wick was looking. */
  frame = { x: 0, z: 0, ux: 0, uz: 1 };
  /** Wick is walking to their mark. */
  staging: { x: number; z: number; at: { x: number; z: number }; t: number; then: () => void } | null = null;
  /** The opening film, while it runs. */
  film: { t: number } | null = null;
  /** Out on the water. The player has the oars and nothing else is running. */
  cross: Crossing | null = null;
  /** On the mountain, and at the top of it. */
  climb: Climb | null = null; summit = false; /** Flicker has just made herself scarce. */ private hid = false;
  /** The main road's own work. */ private chore: Mission | null = null;
  /** Whatever is being done with the paws, for the story or for somebody else. */
  get mission(): Mission | ErrandWork | null { return this.chore ?? (this.side.paused ? null : this.side.work); }
  /** The main road wants something done right now. */ get chosen() { return !!this.chore; }
  /** Favours. */ readonly side: Side;
  /** On the cart. */ ride: Ride | null = null; /** Where it stands while it waits. */ readonly cart: { x: number; z: number; yaw: number };
  private readonly people: Person[] = []; private readonly declined = new Set<string>(); private helloAt = 8; private readonly greeted = new Map<string, number>(); private readonly chats = new Map<string, number>(); private spare = 0;
  private count = 0;

  /** Flicker, while she is still a thief. */
  thief: { x: number; z: number; stop: number; moving: boolean } | null = null;
  private boss: Enemy | null = null; private bossSeen = false;
  /** Somebody is at their bench, and Wick is watching. */ making: Making | null = null; private made = 0; private madeBy = ''; /** Who the player has asked to be shown to. */ seek: string | null = null;
  /** Sitting down, with nothing to do. */
  resting = false;
  hold = { on: false, t: 0, wave: 0, inside: false };
  /** 0 to 1 while standing still beside an old tree. */
  listening = 0;
  private wait = 0; private said = new Map<string, number>(); private entered = -1; private tideWas = false;

  constructor(readonly s: StoryState, private readonly sim: Sim, private readonly hooks: Hooks) {
    // Whoever lit the first lantern before he stood in front of it was saved off the page.
    if (Story.litIn(s, 'meadow')) s.flags.joined = true;
    this.side = new Side({ s, sim, bark: (w, x) => this.hooks.bark?.(w, x), earn: (n) => this.earn(n), save: () => this.hooks.save(), title: (a, b) => this.hooks.title?.(a, b), npcs: () => this.npcs, home: (id) => [...this.place.npcs, ...this.people].find((n) => n.id === id && (!('when' in n) || !n.when || n.when(s))) });
    // Whoever beat some of them for Marrow before they had anything to give has it coming.
    QUEST.grown!.parts.slice(0, s.quests.grown ?? 0).forEach((q) => { if (q.do === 'task') { s.flags[`big-${q.at}`] = true; s.tally[`big:${q.at}`] ||= 1; } });
    this.lair = new Lair({ s, sim, bark: (w, x) => this.hooks.bark?.(w, x), friend: () => this.friend, asked: () => this.wanted });
    this.cart = stopOf(sim, s.region); this.settle(); this.apply(); sim.steer = (i) => this.steer(i); if (s.going === s.region) s.going = null;
  }
  /** Everyone finds somewhere to stand that is not already somebody else's. */
  private settle() {
    const taken: { x: number; z: number }[] = [...this.place.npcs, ...this.place.gates, ...this.place.spots], t = this.sim.terrain, free = (q: { x: number; z: number }) => taken.every((o) => Math.hypot(o.x - q.x, o.z - q.z) > 2.4) && Math.hypot(this.cart.x - q.x, this.cart.z - q.z) > 2.6;
    FOLK[this.region].forEach((f, i) => { const c = clearing(t, f, 0.9, free); taken.push(c); this.people.push({ id: f.id, ...c, yaw: f.yaw, key: `${f.id}${i}`, ...(f.when ? { when: f.when } : {}), ...(f.work ? { work: f.work } : {}), spot: f, home: { ...c, yaw: f.yaw }, rest: 4 + i * 3, at: 0, walk: null, ways: new Map() }); });
    const a = STOPS[this.region].yaw, h = clearing(t, { x: this.cart.x + Math.cos(a) * 2.3, z: this.cart.z - Math.sin(a) * 2.3 }, 0.7); this.people.push({ id: 'hob', ...h, yaw: a + 1.2, key: 'hob', when: (q) => !!q.lanterns.meadow, spot: null, home: { ...h, yaw: a + 1.2 }, rest: 1e9, at: 0, walk: null, ways: new Map() });
  }
  get carted() { return !!this.s.lanterns.meadow; }

  get region() { return this.s.region; }
  get steps() { return STEPS[this.region]; }
  get step(): Step { return this.steps[Math.min(this.s.step[this.region], this.steps.length - 1)]!; }
  get flame(): Flame | null { return this.s.lanterns[this.region]?.now ?? null; }
  get place() { return placeOf(this.region); }
  has(f: string) { return this.s.flags[f] === true; }
  get npcs(): readonly NpcSpot[] { const q = this.step, off = this.side.job?.part.away ?? this.side.late?.away; return [...this.place.npcs, ...this.people].filter((n) => (!n.when || n.when(this.s)) && !(this.ride && n.id === 'hob') && !(q.do === 'task' && q.away?.includes(n.id)) && !off?.includes(n.id)); }
  /** Anything is on that the player only watches or answers. */
  /** Where the cat is, for the map. */ get hero() { const p = this.sim.player; return { x: p.pos.x, z: p.pos.z, yaw: p.yaw }; }
  get scene() { return !!this.talk || !!this.staging || !!this.film || !!this.cross || !!this.climb || !!this.ride || this.summit; }
  /** Flicker is here. */ get friend() { return beside(this.s) && !this.hid; }
  get bossEnemy(): Enemy | null { return this.boss?.active && this.boss.state !== 'dead' ? this.boss : this.lair.fighting; }
  /** The old thing that sometimes sleeps here. */ readonly lair: Lair;

  /** Is the first lantern in this region past being lit? */
  static litIn(s: StoryState, r: RegionId) { const k = STEPS[r].findIndex((q) => q.do === 'kindle'); return s.step[r] > k; }

  // --- what to do next ------------------------------------------------------

  get job() { const f = this.flame; return f && this.step.do === 'free' ? JOBS[this.region][f] : null; }
  private jobKey(k: 'ask' | 'paid') { return `${k}:${this.region}:${this.flame}`; }

  /** Act 1 is over, and this road has already been walked. */ private get strolling() { return this.after && this.step.do === 'free' && !(this.has(this.jobKey('ask')) && !this.has(this.jobKey('paid'))); }
  get goal(): string {
    if (this.strolling) return 'The islands are yours to walk';
    const q = this.step, n = (k: number, of: number) => `${q.goal}: ${k} of ${of}`;
    switch (q.do) {
      case 'camps': return n(q.camps.filter((c) => this.campClear(c)).length, q.camps.length);
      case 'take': return n(q.spots.filter((i) => this.s.taken.includes(i)).length, q.spots.length);
      case 'listen': return n(EARS.filter((e) => this.s.taken.includes(e.id)).length, EARS.length);
      case 'talk': return q.npcs.length > 1 ? n(q.npcs.filter((i) => this.heard(i)).length, q.npcs.length) : q.goal;
      case 'hold': return this.hold.on ? (this.hold.inside ? `Hold the quay: ${Math.ceil(q.secs - this.hold.t)}` : 'Get back to the winch') : q.goal;
      case 'free': {
        const j = this.job;
        if (j && this.has(this.jobKey('ask')) && !this.has(this.jobKey('paid'))) { const k = j.spots.filter((i) => this.s.taken.includes(i)).length; return k < j.spots.length ? `${j.goal}: ${k} of ${j.spots.length}` : 'Take them back'; }
        if (!this.onRoad) return this.leftHere;
        return q.goal;
      }
      case 'task': return this.chore ? `${q.goal}: ${this.chore.tally}` : q.goal;
      default: return this.sim.objective === 'ambush' ? 'Defend the lantern!' : q.goal;
    }
  }
  /** The way on. Nobody mentions it until most of what is here has been done. */
  get onRoad() { return this.step.do === 'free' && settled(this.s, this.region); }
  private get leftHere() { const { kind: [a, b], nests: [c, d] } = leftIn(this.s, this.region), n = this.place.name.replace(/^The /, 'the '); return a < b ? `Help people in ${n}: ${a} of ${b}` : `Clear the nests: ${c} of ${d}`; }
  private get shortBy() { const { kind: [a, b], nests: [c, d] } = leftIn(this.s, this.region), k = a < b ? b - a : d - c; return a < b ? `Help ${k} more ${k === 1 ? 'person' : 'people'} here` : `Clear ${k} more ${k === 1 ? 'nest' : 'nests'} here`; }
  /** What has been promised to somebody, under the main thing. */
  get favour() { return this.cross || this.climb || this.ride ? null : this.side.goal; }
  /** Pins for that, in a colour of their own. */
  get sideMarks() { if (this.cross || this.climb || this.ride || this.chore) return []; const n = this.seek && !this.side.work ? this.npcs.find((q) => q.id === this.seek) : null; return n ? [{ x: n.x, z: n.z }, ...this.side.marks] : this.side.marks; }
  /** Walking somewhere on purpose: the next gate on the way, if it is open. */
  get wayMarks(): { x: number; z: number }[] { const to = this.s.going; if (!to || to === this.region) return []; const g = gateTowards(this.region, to); return g.back || this.onRoad ? [{ x: g.x, z: g.z }] : []; }
  /** People with something on their mind. */
  get wanting(): Set<string> { const w = new Set<string>(); if (this.scene || !this.idle) return w; for (const q of this.side.offers()) w.add(q.by); for (const n of this.people) if (this.side.wordFor(n.id)) w.add(n.id); return w; }
  /** Nothing in the main story needs both paws. */
  /** Room to get on with a favour. Having a lantern to light does not stop anybody laying a table. */
  private get roomy() { return !this.chore && !this.boss && !this.hold.on && !['film', 'chase', 'cross', 'climb'].includes(this.step.do); }
  get idle() { return ['free', 'talk', 'camps', 'take', 'listen', 'cross'].includes(this.step.do); }
  /** Places worth marking on the way, nearest first. */
  get marks(): { x: number; z: number }[] {
    if (this.strolling) return []; const q = this.step, at = (list: readonly { x: number; z: number }[]) => list.map((p) => ({ x: p.x, z: p.z }));
    switch (q.do) {
      case 'talk': return at(this.npcs.filter((n) => q.npcs.includes(n.id) && !this.heard(n.id)));
      case 'camps': return at(CAMPS.filter((c) => q.camps.includes(c.id) && !this.campClear(c.id)));
      case 'listen': return at(EARS.filter((e) => !this.s.taken.includes(e.id)));
      case 'take': return at(this.spots.filter((p) => q.spots.includes(p.id)));
      case 'chase': return this.thief ? [{ x: this.thief.x, z: this.thief.z }] : [];
      case 'task': return this.chore?.marks ?? [];
      case 'boss': case 'hold': case 'cross': return [{ x: q.x, z: q.z }];
      case 'kindle': case 'choose': return [LANTERN];
      case 'free': {
        const j = this.job; if (!j) return [];
        if (this.has(this.jobKey('ask')) && !this.has(this.jobKey('paid'))) { const s = this.spots.filter((p) => j.spots.includes(p.id)); return s.length ? at(s) : at(this.npcs.filter((n) => n.id === j.npc)); }
        if (!this.onRoad) { const l = leftIn(this.s, this.region), who = new Set<string>(this.side.offers().map((o) => o.by)); if (!this.has(this.jobKey('ask'))) who.add(j.npc); return l.kind[0] < l.kind[1] ? at(this.npcs.filter((n) => who.has(n.id))) : at(CAMPS.filter((c) => !this.campClear(c.id))); }
        return at(this.place.gates.filter((g) => !g.back));
      }
      default: return [];
    }
  }
  private campClear(id: string) { const i = CAMPS.findIndex((c) => c.id === id); return this.s.camps[this.region].includes(id) || !!this.sim.campDone[i]; }
  private heard(id: string) { return this.s.taken.includes(`${this.region}:${this.step.id}:${id}`); }

  /** Things that were only looked at, or opened, or uncovered. They are still there. */
  get relics(): { id: string; x: number; z: number; look: SpotDef['look'] }[] { return [...this.place.spots.filter((p) => this.s.taken.includes(p.id) && /^(Look|Open|Uncover)/.test(p.label)), ...this.side.seen]; }
  /** Things lying about that can be picked up now. */
  get spots(): SpotDef[] {
    const q = this.step, j = this.job, want = new Set<string>();
    if (q.do === 'take') for (const i of q.spots) want.add(i);
    if (j && this.has(this.jobKey('ask')) && !this.has(this.jobKey('paid'))) for (const i of j.spots) want.add(i);
    if (this.flame === 'ember') want.add('m-cache');
    return [...this.place.spots.filter((p) => want.has(p.id) && !this.s.taken.includes(p.id)), ...(this.step.do === 'film' ? [] : this.charms)];
  }

  // --- conversation ---------------------------------------------------------

  /** Open a scene. `then` runs when the last line has been read. */
  open(beats: readonly Beat[], then: () => void = () => {}) {
    const p = this.sim.player, f = this.facing, d = f ? Math.hypot(f.x - p.pos.x, f.z - p.pos.z) : 0;
    this.blocking.clear(); this.count = 0;
    this.frame = f && d > 0.2 ? { x: f.x, z: f.z, ux: (f.x - p.pos.x) / d, uz: (f.z - p.pos.z) / d } : { x: p.pos.x, z: p.pos.z, ux: Math.sin(p.yaw), uz: Math.cos(p.yaw) };
    this.queue = [...beats]; this.done = then; this.talk = null; this.next();
  }

  /** Walk to a good spot in front of somebody, face them, and only then start. */
  private meet(at: { x: number; z: number; yaw?: number }, gap: number, then: () => void, now = false) {
    this.facing = at; const m = this.markFor(at, gap); this.reach = null; this.sim.lockTarget = -1;
    this.staging = { ...m, at, t: now ? 9 : 0, then }; if (now) this.stage(0);
  }
  /** Level, dry and clear ground at arm's length, as near as possible to where Wick already is. */
  private markFor(at: { x: number; z: number; yaw?: number }, gap: number) {
    const p = this.sim.player.pos, t = this.sim.terrain, from = Math.atan2(p.x - at.x, p.z - at.z), h = t.heightAt(at.x, at.z);
    let best = { x: p.x, z: p.z }, score = Infinity;
    for (let i = 0; i < 24; i++) {
      const a = from + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.26, x = at.x + Math.sin(a) * gap, z = at.z + Math.cos(a) * gap, turn = Math.abs(Math.atan2(Math.sin(a - from), Math.cos(a - from)));
      let s = turn; if (at.yaw !== undefined) { const off = Math.abs(Math.atan2(Math.sin(a - at.yaw), Math.cos(a - at.yaw))); s += 2.2 * Math.max(0, off - 0.9); }
      if (t.props.some((q) => Math.hypot(q.x - x, q.z - z) < q.radius + 0.55) || at !== LANTERN && Math.hypot(LANTERN.x - x, LANTERN.z - z) < 2.5) s += 20;
      if (this.npcs.some((n) => n !== at && Math.hypot(n.x - x, n.z - z) < 1.1)) s += 10;
      s += 3 * Math.max(0, Math.abs(t.heightAt(x, z) - h) - 0.35); if (t.heightAt(x, z) < this.sim.sea - 0.3) s += 8;
      if (s < score) { score = s; best = { x, z }; }
    }
    return best;
  }
  /** While staging, Wick's paws are not the player's. */
  private steer(i: Intent) {
    const g = this.staging; if (!g) return;
    const p = this.sim.player.pos, d = distXZ(g, p), cam = i.camYaw; Object.assign(i, idleIntent()); i.camYaw = cam;
    if (d > 0.12) { const v = Math.min(0.62, 0.16 + d * 0.5); i.moveX = ((g.x - p.x) / d) * v; i.moveZ = ((g.z - p.z) / d) * v; }
  }
  private stage(dt: number) {
    const g = this.staging!, p = this.sim.player; g.t += dt;
    if (distXZ(g, p.pos) > 0.22 && g.t < 1.5) return;
    // Round the back of a cart, or stuck on a step: the cut covers it.
    if (distXZ(g, p.pos) > 0.22) p.carry(g.x, g.z);
    p.vel.x = p.vel.z = 0; p.yaw = p.prevYaw = yawOf(g.at.x - p.pos.x, g.at.z - p.pos.z); p.prev.x = p.pos.x; p.prev.z = p.pos.z; p.prev.y = p.pos.y;
    this.staging = null; g.then();
  }

  /** Straight to the next question, or to the end. */
  skip() { for (let k = 0; k < 200 && this.talk && !this.talk.options; k++) this.next(); }
  endFilm() { if (!this.film) return; this.film = null; this.advanceStep(); }

  private spot([right, ahead]: readonly [number, number]) { const f = this.frame; return { x: f.x + f.ux * ahead - f.uz * right, z: f.z + f.uz * ahead + f.ux * right }; }
  private say(who: Who, text: string, options: Option[] | null, cue: Cue, secs: number) {
    for (const [k, v] of Object.entries(cue.put ?? {})) this.blocking.set(k as Who, this.spot(v)); for (const k of cue.out ?? []) this.blocking.delete(k);
    this.talk = { who, text, options, cursor: 0, age: 0, cue, secs, n: this.count++ };
  }

  next() {
    for (;;) {
      const b = this.queue.shift();
      if (!b) { this.talk = null; const f = this.done; this.done = null; f?.(); if (!this.talk && !this.staging) { this.facing = null; this.blocking.clear(); } return; }
      if ('act' in b) { this.act(b.act); continue; }
      if ('show' in b) { this.say('*', '', null, b.show, b.show.secs ?? 2); return; }
      // A question sits under the line before it.
      if ('ask' in b) { this.say(this.talk?.who ?? '*', this.talk?.text ?? '', b.ask, { shot: 'hero' }, Infinity); return; }
      this.say(b[0], b[1], null, b[2] ?? NONE, Math.max(b[2]?.secs ?? 0, readTime(b[1]))); return;
    }
  }
  /** Buttons, while a scene is open. */
  advance(go: boolean, move = 0, pick = -1) {
    const t = this.talk; if (!t || t.age < 0.22) return;
    if (!t.options) { if (go) this.next(); return; }
    if (move) t.cursor = (t.cursor + move + t.options.length) % t.options.length;
    if (pick >= 0 && pick < t.options.length) { t.cursor = pick; go = true; }
    if (!go) return;
    const o = t.options[t.cursor]!;
    if (o.flag) this.s.flags[o.flag] = true;
    if (o.then) this.queue.unshift(...o.then);
    if (o.act) this.queue.unshift({ act: o.act });
    // Wick answers with their whole body, and the scene waits to see it.
    if (o.do) this.queue.unshift({ show: { shot: 'hero', hero: o.do, secs: 1.15 } });
    this.next();
  }

  private act(a: string) {
    const [k, v] = a.split(':') as [string, string | undefined];
    if (k === 'blaze' || k === 'ember') { this.setFlame(k); this.queue.unshift(...CHOSEN[k](this.s)); }
    else if (k === 'join') { this.s.flags.joined = this.s.flags.friends = true; this.hooks.title?.('Flicker joins you', 'Dazzle: dust in the eyes. Stops every attack near your target.'); }
    else if (k === 'hide') this.hid = true;
    else if (k === 'rescue') this.rescued();
    else if (k === 'veil') { this.s.flags.veil = true; this.hooks.title?.('Flicker learned Dust Veil', 'Your next dodge leaves a cat made of dust. Enemies attack that.'); }
    else if (k === 'lift') { this.s.flags.lift = true; this.hooks.title?.('Flicker learned Lift', 'Throws light enemies in the air, where they take more damage.'); }
    else if (k === 'bench') { this.queue = []; this.done = () => { this.hooks.save(); this.hooks.bench?.(v as Bench); }; return; }
    else if (k === 'quest') { this.side.accept(v!); return; }
    else if (k === 'later') { this.declined.add(v!); return; }
    else if (k === 'favour') { this.queue.push(...this.asking(QUEST[v!]!)); return; }
    else if (k === 'rides') { this.queue.push(...this.rides()); return; }
    else if (k === 'ride') { const to = v as RegionId; this.queue = []; this.done = () => this.setOff(to); return; }
    else if (k === 'ring') { this.queue = []; this.done = () => { this.side.ring(); }; return; }
    else if (k === 'again') { const [id, i] = v!.split('.'); this.queue = []; this.done = () => this.side.repeat(id!, Number(i)); return; }
    else if (k === 'stop') { this.side.stop(); return; }
    else if (k === 'shutters') { this.queue.push(...CHOOSE(this.s)); return; }
    else if (k !== 'none') { this.s.flags[a] = true; }
    this.apply();
  }

  setFlame(f: Flame) {
    const was = this.s.lanterns[this.region]; if (was && was.now !== f) this.note('turned');
    this.s.lanterns[this.region] = { now: f, first: was?.first ?? f };
    this.apply(); this.hooks.save();
  }

  /** Push what has been decided into the simulation. */
  apply() {
    const s = this.s, sim = this.sim, p = sim.player, f = this.flame;
    sim.power = powerOf(s); sim.flicker.haste = hasteOf(s);
    sim.flicker.known = this.friend ? (this.has('lift') ? 3 : this.has('veil') ? 2 : 1) : 0;
    for (const w of WEAPON_IDS) for (const k of [0, 1] as const) sim.arts[w][k] = learned(s, w) > k ? s.styles[w][k] : 0;
    sim.worn.clear(); for (const c of s.worn) if (owns(s, c)) sim.worn.add(c);
    Object.assign(sim.perks, perksOf(s)); p.mana = Math.min(p.mana, p.maxMana);
    const max = HERO.maxHp + 10 * s.upgrades.padding; if (max > p.maxHp) p.hp += max - p.maxHp; p.maxHp = max; p.hp = Math.min(p.hp, max);
    p.regenDelay = HERO.regenDelay - s.upgrades.moss;
    sim.quiet = f === 'blaze';
    sim.calm.clear(); if (f === 'ember') sim.calm.add('dartmoth');
    sim.setNight(f === 'ember' ? this.place.night : null);
  }

  // --- petals ---------------------------------------------------------------

  private earn(n: number, pos = this.sim.player.pos) {
    if (n <= 0) return; this.spare += n * 0.1 * this.s.upgrades.pockets; const more = Math.floor(this.spare); this.spare -= more; n += more;
    this.s.petals += n; this.sim.emit({ type: 'petals', pos: { ...pos }, amount: n });
  }
  /** Things people gave you, which is how others know you can be trusted with the better work. */
  get keepsakes() { return keepsakes(this.s).length; }
  /** Where the cart goes. */ private roads: { x: number; z: number }[] | null = null;
  private readonly shops = new Map<string, Station | null>();
  /** Every bench with somebody here to work at it. */
  get benches(): Station[] { const o: Station[] = []; for (const n of [...this.place.npcs, ...this.people]) { if (!isSmith(n.id) || n.when && !n.when(this.s)) continue; const q = this.benchOf(n); if (q) o.push(q); } return o; }
  private benchOf(n: NpcSpot): Station | null {
    const h = this.people.find((p) => p === n)?.home ?? n, k = `${n.id}${h.x.toFixed(1)}`, had = this.shops.get(k); if (had !== undefined) return had; const r = RESTS[this.region];
    const keep: [{ x: number; z: number }, number][] = [[LANTERN, 3.6], [this.cart, 3], [r, 2.6], ...this.place.gates.map((g): [{ x: number; z: number }, number] => [g, 4]), ...this.place.spots.map((g): [{ x: number; z: number }, number] => [g, 0.9]), ...this.place.npcs.map((g): [{ x: number; z: number }, number] => [g, 0.5]), ...this.people.flatMap((g) => [g.home, ...(g.spot?.beat ?? []).map(([x, z]) => ({ x, z }))].map((q): [{ x: number; z: number }, number] => [q, 0.5])), ...[...this.shops.values()].filter((q) => q).map((q): [{ x: number; z: number }, number] => [q!, 2])];
    const way = (a: { x: number; z: number }, b: { x: number; z: number }, q: { x: number; z: number }) => { const dx = b.x - a.x, dz = b.z - a.z, f = Math.min(1, Math.max(0, ((q.x - a.x) * dx + (q.z - a.z) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(a.x + dx * f - q.x, a.z + dz * f - q.z); }, legs = this.people.flatMap((g) => { const p = [g.home, ...(g.spot?.beat ?? []).map(([x, z]) => ({ x, z }))]; return p.length > 1 ? p.map((q, i) => [q, p[(i + 1) % p.length]!] as const) : []; });
    this.roads ??= this.place.gates.flatMap((g) => { const d = Math.hypot(g.x, g.z), f = (d - 3) / d; return cartWay(this.sim, this.cart, { x: g.x * f, z: g.z * f }); });
    const s = station(this.sim.terrain, n.id as Smith, h, (q, wide) => this.roads!.every((o) => distXZ(o, q) > wide + 0.5) && keep.every(([o, d]) => distXZ(o, q) > d + wide) && legs.every(([a, b]) => way(a, b, q) > wide)); this.shops.set(k, s); return s;
  }
  /** They walk over to it, Wick sits down, and it gets made while you watch. Nothing is made without somebody there to make it. */
  make(u: UpgradeId): boolean {
    const by = UPGRADES[u].by, p = this.sim.player, n = this.npcs.filter((q) => q.id === by && distXZ(q, p.pos) < 14).sort((a, b) => distXZ(a, p.pos) - distXZ(b, p.pos))[0], at = n ? this.benchOf(n) : null; if (!n || this.scene || !this.buy(u) || !at) return false;
    const again = this.madeBy === by && distXZ(at.seat, p.pos) < 1, go = () => this.blocking.set(by, at.worker); this.madeBy = by; this.making = { u, by, at }; this.facing = at; this.reach = null; this.sim.lockTarget = -1; this.resting = true; go();
    this.staging = { ...at.seat, at, t: -1.3, then: () => { this.open(working(this.making!, this.made++, again), () => { this.note('watched'); this.making = null; this.resting = false; this.hooks.bench?.(by, u); }); go(); } }; return true;
  }
  /** How many things could be made today, by somebody Wick has met. */
  get affordable() { const n = this.keepsakes, s = this.s; return UPGRADE_IDS.filter((u) => this.has(`met-${UPGRADES[u].by}`) && !barredBy(s, u, n)).length; }
  buy(u: UpgradeId): boolean { if (barredBy(this.s, u, this.keepsakes)) return false; this.s.petals -= priceOf(this.s, u); this.s.upgrades[u]++; this.apply(); this.hooks.save(); return true; }

  // --- roads ----------------------------------------------------------------

  /** Everywhere Wick has walked to already. Nowhere is known before the lantern on the road to it is lit. */
  get reached(): RegionId[] { return REGION_IDS.filter((r, i) => r === this.region || this.s.step[r] > 0 || !!this.s.lanterns[r] || this.has(`seen-${r}`) && (!i || !!this.s.lanterns[REGION_IDS[i - 1]!])); }
  /** The one place further on that is not on the map yet, once the road to it is open. */
  get onward(): RegionId | null { const k = REGION_IDS.findIndex((r) => !this.reached.includes(r)), last = REGION_IDS[k - 1]; if (k < 1 || !last) return null; const q = STEPS[last]; return q[Math.min(this.s.step[last], q.length - 1)]!.do === 'free' && settled(this.s, last) ? REGION_IDS[k]! : null; }
  /** Where the cart goes: the next place first, then back the way Wick came. */
  get stops(): RegionId[] { const on = this.onward; return [...(on ? [on] : []), ...this.reached.filter((r) => r !== this.region)]; }
  private rides(): Beat[] {
    const to = this.stops;
    if (!to.length) return [['hob', 'I only go where you\'ve been. Roads are funny like that.', { do: 'shrug' }]];
    return [['hob', 'Where to?', { shot: 'two', do: 'nod' }], { ask: [...to.map((r) => ({ label: this.reached.includes(r) ? placeOf(r).name : 'Somewhere new', note: placeOf(r).chapter.split(':')[0]!, act: `ride:${r}` })), { label: 'I\'ll walk', act: 'none' }] }];
  }
  /** Up on the seat, and away down the road. */
  setOff(to: RegionId) { if (to === this.region || this.ride || !this.stops.includes(to)) return; this.side.drop(); this.note('ride'); this.sim.lockTarget = -1; this.reach = null; this.s.going = null; this.ride = new Ride(this.sim, this.region, 'out', to, this.trips()); }
  /** And in at the other end. */
  arrive(from: RegionId) { this.ride = new Ride(this.sim, this.region, 'in', from, this.trips()); this.sit(); }
  private trips() { return this.s.petals + this.s.camps.meadow.length + this.keepsakes; }
  private sit() { const r = this.ride!, p = this.sim.player, w = r.walk; p.carry(w.x, w.z); p.yaw = p.prevYaw = w.yaw; }
  private drive(dt: number) {
    const r = this.ride!, p = this.sim.player; r.tick(dt); this.sit(); if (!r.over) return; this.ride = null;
    if (r.phase === 'out') { this.leave(r.other, 'cart'); return; }
    const a = this.cart.yaw, c = clearing(this.sim.terrain, { x: this.cart.x - Math.cos(a) * 2.1, z: this.cart.z + Math.sin(a) * 2.1 }, 0.6); p.carry(c.x, c.z);
  }
  private leave(to: RegionId, how: Arrive) { this.s.region = to; this.hooks.save(); this.hooks.travel(to, how); }

  // --- every tick -------------------------------------------------------------

  tick(i: Intent) {
    const dt = SIM.step, sim = this.sim, p = sim.player;
    if (this.cross) { this.row(i, dt); return; } if (this.climb) { this.up(i, dt); return; } if (this.ride) { this.drive(dt); return; } if (this.summit) return; if (this.talk || this.film) return;
    if (this.staging) { this.stage(dt); return; }
    const at = this.s.step[this.region];
    if (this.entered !== at) { this.entered = at; this.enter(this.step); if (this.talk) return; }
    if (p.alive) this.run(this.step, dt);
    if (this.scene) return;
    this.lair.tick(dt, this.step.do === 'free' && this.roomy && !this.resting); if (this.trophy) { if (sim.time - this.trophy.at < 1.4 || !p.alive) return; const r = this.trophy.r; this.trophy = null; this.claim(r, true); return; }
    // Marrow is not going to ask twice about one that has already been seen to.
    const g = QUEST.grown!; if (this.wanted && this.lair.beaten) { this.side.advance(g); return; }
    const done = this.side.tick(dt, this.roomy); if (done) { const { q, part } = done, big = part.task.do === 'clear' && part.task.elite, end = () => { if (big) this.take(big); this.side.advance(q); }; if (part.after) { this.facing = null; this.open(big && this.friend ? [...part.after, ['flicker', ELITES[big].flicker, { shot: 'moth', do: 'look' }] as Beat] : part.after, end); return; } end(); }
    this.ink(); this.reckon(dt); this.potter(dt); if (this.carted) { const c = this.cart, d = distXZ(c, p.pos); if (d < 1.35 && d > 1e-3) { const k = 1.35 / d, v = { ...p.vel }; p.carry(c.x + (p.pos.x - c.x) * k, c.z + (p.pos.z - c.z) * k); Object.assign(p.vel, v); } }
    for (const c of this.side.solid) { const d = distXZ(c, p.pos); if (c.on && d < c.r && d > 1e-3) { const k = c.r / d, v = { ...p.vel }; p.carry(c.x + (p.pos.x - c.x) * k, c.z + (p.pos.z - c.z) * k); Object.assign(p.vel, v); } }
    for (const c of this.benches) { const d = distXZ(c, p.pos); if (d < 0.85 && d > 1e-3) { const k = 0.85 / d, v = { ...p.vel }; p.carry(c.x + (p.pos.x - c.x) * k, c.z + (p.pos.z - c.z) * k); Object.assign(p.vel, v); } }

    this.reach = this.findReach();
    if (i.interactPressed && this.reach && p.alive && !sim.canKindle) this.use(this.reach);
    if (sim.tideRising && !this.tideWas && this.friend && p.pos.z > 12) this.bark('tide', 60);
    this.tideWas = sim.tideRising;
    if (this.flame === 'ember' && this.friend && sim.calm.size && sim.enemies.some((e) => e.targetable && sim.calm.has(e.def.id) && !e.engaged && distXZ(e.pos, p.pos) < 6)) { this.s.tally.calm = 1; this.bark('calm', 1e9); }
  }

  /** What can be seen from here goes on the map. */
  private inked = -1;
  private ink() {
    const p = this.sim.player.pos, at = cellAt(p.x, p.z), t = this.s.trod[this.region]; if (at === this.inked || t[0] === -1) return; this.inked = at;
    const far = 5 + 4 * this.s.upgrades.whistle; for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) { if (i * i + j * j > far) continue; const x = (at % GRID) + i, z = Math.floor(at / GRID) + j; if (x < 0 || z < 0 || x >= GRID || z >= GRID) continue; const c = z * GRID + x; if (!t.includes(c)) t.push(c); }
  }

  /** People going about, and saying so. */
  private potter(dt: number) {
    const p = this.sim.player, t = this.sim.terrain;
    for (const n of this.people) {
      const beat = n.spot?.beat, near = distXZ(n, p.pos); delete n.pace; if (!beat) continue;
      if (n.walk) { if (near < 3.4) continue; n.walk.step(1.35 * dt); n.x = n.walk.x; n.z = n.walk.z; n.yaw = n.walk.yaw; n.pace = 1.35; if (n.walk.over) { n.walk = null; n.rest = 7 + (n.at * 3.7) % 6; if (!n.at) n.yaw = n.home.yaw; } continue; }
      if ((n.rest -= dt) > 0 || near < 4 || near > 60) continue; const from = n.at, to = (from + 1) % (beat.length + 1); let way = n.ways.get(from);
      if (way === undefined) { const q = to ? clearing(t, { x: beat[to - 1]![0], z: beat[to - 1]![1] }) : n.home, r = route(t, n, q, 1.3, 0.7); way = r ? smoothed([{ x: n.x, z: n.z }, ...r, { x: q.x, z: q.z }]) : null; n.ways.set(from, way); }
      n.at = to; if (way && distXZ(way[0]!, n) < 1) n.walk = new Walker(way); else n.rest = 1e9;
    }
    this.helloAt -= dt; if (this.helloAt > 0 || this.sim.inCombat || this.mission || p.speedXZ < 1) return;
    for (const n of this.people) { if (distXZ(n, p.pos) > 5.2 || n.when && !n.when(this.s) || this.sim.time - (this.greeted.get(n.id) ?? -999) < 75) continue; this.greeted.set(n.id, this.sim.time); this.s.flags[`met-${n.id}`] = true; this.helloAt = 15; this.hooks.bark?.(n.id, this.line(n.id as FolkId)); return; }
  }
  /** The next thing this person has to say. */
  private line(id: FolkId) { const f = this.flame, l = TALK[id], k = this.chats.get(id) ?? 0; this.chats.set(id, k + 1); if (this.after) return l.after; const list = (f ? l[f] : l.dark) ?? l.blaze; return list[k % list.length]!; }

  private board() { this.sim.lockTarget = -1; this.reach = null; this.cross = new Crossing(); this.blocking.set('bristle', { x: 10.6, z: 27.6 }); }
  /** Wick goes where the boat goes. */
  private row(i: Intent, dt: number) {
    const c = this.cross!, p = this.sim.player; c.tick(i, dt); p.vel.x = p.vel.y = p.vel.z = 0;
    if (!c.over) return;
    this.cross = null; this.blocking.clear(); this.s.flags.crossed = true; this.advanceStep(); this.start();
  }
  /** On to the mountain, from the last place Wick rested. */
  private start() { this.sim.lockTarget = -1; this.reach = null; let k = 0; LEDGES.forEach((_, i) => { if (this.has(`ledge-${i}`)) k = i; }); this.climb = new Climb(k); }
  private up(i: Intent, dt: number) {
    const c = this.climb!, p = this.sim.player; c.tick(i, dt); p.vel.x = p.vel.y = p.vel.z = 0;
    if (c.rest && !this.has(`ledge-${c.rest}`)) { this.s.flags[`ledge-${c.rest}`] = true; this.hooks.save(); }
    if (!c.over) return;
    this.climb = null; this.summit = true; if (this.hooks.summit) this.hooks.summit(); else this.fought(true);
  }
  /** Back from the top: down in the harbour, or on the last ledge. */
  fought(won: boolean, /** How the shutters of the mountain lamp were left. Its own choice: the town's lantern keeps the one it was given. */ light: 'blaze' | 'ember' | null = null) {
    if (!this.summit) return; this.summit = false; if (!won) { this.start(); return; }
    this.sim.player.spawn(8, 12, Math.atan2(LANTERN.x - 8, LANTERN.z - 12)); this.s.flags.summit = true; if (light) this.s.flags[`mount-${light}`] = true; this.advanceStep();
  }

  /** The dark has nearly won, or has nearly lost: either way Wick goes down, with what is left of it standing over him. Every player sees this once. */
  private pinned() {
    const sim = this.sim, p = sim.player, at = clearing(sim.terrain, p.pos, 2.6), yaw = Math.atan2(LANTERN.x - at.x, LANTERN.z - at.z) + Math.PI; sim.fated = false; sim.dismissStrays(); sim.lockTarget = -1;
    p.carry(at.x, at.z); p.yaw = p.prevYaw = yaw; p.hp = Math.max(1, Math.min(p.hp, 0.12 * p.maxHp));
    for (const [type, a, r] of [['kettleback', 0, 2.3], ['fluffmite', 1.15, 1.9], ['fluffmite', -1.15, 1.9]] as const) { const e = sim.spawn({ type, x: Math.sin(yaw + a) * r, z: Math.cos(yaw + a) * r }, at.x, at.z, -1, true); if (e) { e.there = true; e.yaw = e.prevYaw = yaw + a + Math.PI; e.hp *= 0.4; } }
    this.facing = { x: at.x + Math.sin(yaw) * 2.3, z: at.z + Math.cos(yaw) * 2.3 }; this.open(RESCUE(this.s), () => { this.facing = null; this.hooks.save(); });
  }
  /** Dust in all their eyes at once. The last blows are the player's. */
  private rescued() {
    const sim = this.sim, p = sim.player; this.s.flags.saved = this.s.flags.joined = true; this.apply(); p.hp = Math.max(p.hp, 0.7 * p.maxHp);
    sim.emit({ type: 'dazzle', pos: { ...p.pos }, radius: 5.5 }); for (const e of sim.enemies) if (e.targetable && e.camp < 0) e.dazzle(5);
  }

  /** The mountain is lit, and the journey that follows it has not been seen. */
  get bound() { return this.has('summit') && !this.has('journey'); }
  /** Everything after that. */
  get after() { return this.has('journey'); }
  /** Seen, or skipped. Either way it only happens once. */
  sailed() { this.s.flags.journey = true; this.hooks.save(); }

  private advanceStep() {
    this.s.step[this.region] = Math.min(this.s.step[this.region] + 1, this.steps.length - 1);
    this.wait = 0; this.listening = 0; this.hooks.save();
  }

  private enter(q: Step) {
    this.wait = 0; this.boss = null; this.bossSeen = false; this.hold = { on: false, t: 0, wave: 0, inside: false };
    this.thief = q.do === 'chase' ? { x: RAFTERS[0]![0], z: RAFTERS[0]![1], stop: 0, moving: false } : null;
    if (q.do === 'kindle') { this.sim.allowKindle(); this.sim.fated = this.region === 'meadow' && !this.has('saved'); }
    const was = this.sim.flicker.known > 0; this.hid = false; this.apply(); if (this.region === 'meadow' && was !== this.friend && (was || q.do === 'free')) this.bark(was ? 'hides' : 'back', 1e9);
    this.chore = q.do === 'task' ? begin(this.sim, q.task, (id, gap = 0) => this.bark(id, gap)) : null; const kept = this.s.bits[`${this.region}/${q.id}`]; if (kept) (this.chore as Mission | null)?.resume?.(kept);
    if (q.do === 'task') { const hint = { herd: 'yarn-start', carry: 'jar-start', lead: '', bells: 'bells-start', seek: '' }[q.task.do]; if (hint) this.bark(hint, 1); }
  }

  private run(q: Step, dt: number) {
    const sim = this.sim, p = sim.player;
    this.wait += dt;
    switch (q.do) {
      case 'scene':
        if (sim.inCombat || !p.grounded || this.wait < (q.id === 'arrive' ? 0.9 : 0.35)) break;
        { const who = q.with && this.npcs.find((n) => n.id === q.with), go = () => this.open(q.scene(this.s), () => this.advanceStep()); if (who) this.meet(who, this.gapTo(who.id), go); else go(); }
        break;
      case 'film': this.film ??= { t: 0 }; break;
      case 'climb': this.start(); break;
      case 'task':
        if (this.chore && this.side.carryOn(this.chore, `${this.region}/${q.id}`, dt)) { delete this.s.bits[`${this.region}/${q.id}`]; if (q.task.do === 'carry' || q.task.do === 'herd') this.side.linger(this.chore); if (q.task.do === 'lead') this.s.flags.led = true; this.earn(10); this.chore = null; this.advanceStep(); }
        break;
      case 'talk': if (q.npcs.every((n) => this.heard(n))) this.advanceStep(); break;
      case 'camps': if (q.camps.every((c) => this.campClear(c)) && this.wait > 0.5) this.advanceStep(); break;
      case 'take': if (q.spots.every((c) => this.s.taken.includes(c))) this.advanceStep(); break;
      case 'listen': {
        const e = EARS.find((o) => !this.s.taken.includes(o.id) && distXZ(o, p.pos) < 4.6);
        this.listening = e && !sim.inCombat && p.speedXZ < 0.4 && p.grounded ? Math.min(1, this.listening + dt / 2.4) : 0;
        if (e && this.listening >= 1) { this.listening = 0; this.s.taken.push(e.id); this.meet(e, 3.1, () => this.open(q.scenes[e.id]!(this.s), () => this.hooks.save())); }
        else if (EARS.every((o) => this.s.taken.includes(o.id))) this.advanceStep();
        break;
      }
      case 'chase': {
        const t = this.thief!, [gx, gz] = RAFTERS[t.stop]!, d = Math.hypot(gx - t.x, gz - t.z), v = 12 * dt;
        t.moving = d > v;
        if (t.moving) { t.x += ((gx - t.x) / d) * v; t.z += ((gz - t.z) / d) * v; break; }
        t.x = gx; t.z = gz;
        if (distXZ(t, p.pos) > 3.4) break;
        if (t.stop < RAFTERS.length - 1) { t.stop++; this.bark(`taunt${t.stop}`, 1); }
        else if (!sim.inCombat) this.meet({ x: t.x, z: t.z }, 1.5, () => this.open(q.scene(this.s), () => { this.thief = null; this.advanceStep(); }));
        break;
      }
      case 'boss': {
        if (this.boss) { if (!this.boss.active || this.boss.state === 'dead') { this.boss = null; this.afterBoss(q); } break; }
        const met = `met:${q.boss}`;
        if (distXZ(q, p.pos) > 11 || sim.inCombat && !this.bossSeen) break;
        const start = () => {
          this.bossSeen = true;
          const e = sim.spawn({ type: BOSSES[q.boss].id, x: q.x, z: q.z }, 0, 0, -1, true);
          if (!e) return;
          e.become(BOSSES[q.boss]); e.yaw = e.prevYaw = yawOf(p.pos.x - q.x, p.pos.z - q.z); e.cooldown = 1.6;
          this.boss = e; sim.emit({ type: 'enemySpawn', pos: { ...e.pos } });
        };
        start();
        // Nothing moves while people talk, so the boss can stand there and say its piece.
        if (!this.has(met)) this.meet({ x: q.x, z: q.z }, 5, () => this.open(q.before(this.s), () => { this.s.flags[met] = true; this.hooks.save(); }), true);
        break;
      }
      case 'hold': {
        const h = this.hold;
        if (!h.on) { h.on = true; h.t = 0; h.wave = 0; }
        h.inside = distXZ(q, p.pos) < q.r;
        if (h.inside && h.t < q.secs) h.t = Math.min(q.secs, h.t + dt);
        const w = q.waves[h.wave];
        if (w && h.t >= w.at && (h.wave === 0 ? h.inside : true)) {
          h.wave++;
          // A kindness from three days ago arrives, and takes half the last wave with it.
          const help = h.wave === q.waves.length && this.has('sable-spared');
          sim.spawnFoes(help ? w.foes.slice(0, 2) : w.foes, q.x, q.z); if (help) this.bark('sable-help', 1);
        }
        if (h.t >= q.secs && h.wave >= q.waves.length && sim.strays === 0 && !sim.inCombat) { h.on = false; this.advanceStep(); }
        break;
      }
      case 'kindle':
        if (sim.objective === 'ambush' && sim.fated && p.grounded && (p.hp <= 1 || sim.strays <= 3)) { this.pinned(); break; }
        if (sim.objective === 'lit') this.advanceStep(); else if (sim.objective === 'camps') sim.allowKindle(); break;
      case 'choose':
        if (this.wait > 2.4 && !sim.inCombat && distXZ(LANTERN, p.pos) < 9) if (this.has('saved') && !this.has('friends')) this.meet(LANTERN, 3.5, () => this.open(FRIENDS(this.s), () => { this.wait = 1.6; this.hooks.save(); })); else this.meet(LANTERN, 3.5, () => this.open(CHOOSE(this.s), () => this.advanceStep()));
        break;
    }
  }

  private afterBoss(q: Extract<Step, { do: 'boss' }>) { this.sim.dismissStrays(); this.earn(20); this.meet({ x: q.x, z: q.z }, 2.6, () => this.open(q.after(this.s), () => this.advanceStep())); }

  /** Things done that nothing else writes down. */
  private note(k: string, n = 1) { this.s.tally[k] = Math.min(999999, (this.s.tally[k] ?? 0) + n); }
  private keepCount(e: SimEvent) {
    switch (e.type) {
      case 'enemyDeath': this.note('won'); this.note(`k:${e.kind}`); this.note(`w:${this.sim.player.weapon.id}`); break;
      case 'perfectDodge': this.note('perfect'); break; case 'slamLand': this.note('slam'); break; case 'spell': this.note(`s:${e.spell}`); break; case 'shatter': this.note('shatter'); break;
      case 'heal': this.note('healed', Math.round(e.amount)); break; case 'decoy': this.note('decoy'); break; case 'lift': this.note('lift'); break; case 'death': this.note('lost'); break;
      case 'jump': this.note('jump'); break; case 'swept': this.note('wet'); break; case 'yield': this.note('yield'); break;
    }
  }
  /** Once a second, when nothing else is going on: has anything been earned, and does anybody want a word? */
  private tallyT = 0;
  private reckon(dt: number) {
    if ((this.tallyT -= dt) > 0) return; this.tallyT = 1; const pocket = CHARM_IDS.filter((c) => !this.s.tally[`h:${c}`] && owns(this.s, c)); if (pocket.length) { for (const c of pocket) this.note(`h:${c}`); this.fresh = true; this.hooks.charm?.(pocket); this.hooks.save(); }
    const got = review(this.s); if (got.length) { this.hooks.feat?.(got); this.hooks.save(); }
    if (!this.idle || this.chore) return; const on = this.onRoad && !this.has(`road-${this.region}`) && this.place.gates.find((g) => !g.back);
    if (on) { this.s.flags[`road-${this.region}`] = true; this.hooks.save(); if (!this.s.step[on.to]) { this.hooks.title?.('The road is open', 'They hit harder out there. See Marrow first.'); return; } }
    for (const r of this.reached) for (const q of this.side.offers(r)) { const k = `word:${q.id}`; if (!q.from || this.s.tally[k]) continue; this.note(k); this.hooks.word?.(q); this.hooks.save(); return; }
  }
  /** Everything the simulation reports passes through here, once. */
  /** Is the one that sleeps here the next on Marrow's list? */
  private get wanted() { const p = this.side.part(QUEST.grown!); return p?.do === 'task' && p.at === this.region; }
  /** Beaten, and not yet looked at. */ private trophy: { r: RegionId; at: number } | null = null;
  /** What it was keeping, what she makes of it, and what he takes home. */
  private claim(r: RegionId, petals: boolean) { const q = ELITES[r]; this.facing = null; this.open([['*', q.find, { shot: 'hero', hero: 'down' }], ...(this.friend ? [['flicker', q.flicker, { shot: 'moth', do: 'look' }] as Beat] : [])], () => { this.take(r); if (petals) this.earn(30); }); }
  private take(r: RegionId) { const q = ELITES[r]; this.s.flags[`big-${r}`] = true; this.note(`big:${r}`); this.apply(); this.hooks.title?.(q.prize.name, q.prize.does); this.hooks.save(); }

  handle(e: SimEvent) {
    const s = this.s, sim = this.sim; this.keepCount(e);
    switch (e.type) {
      case 'own': this.lair.own(e.move); break;
      case 'lesson': this.lesson(e.weapon); break;
      case 'campCleared': { const id = CAMPS[e.index]!.id; if (s.camps[this.region].includes(id)) break; s.camps[this.region].push(id); this.earn(6); this.hooks.save(); break; }
      case 'enemyDeath': {
        const foe = sim.enemies[e.enemy]!, moth = e.kind === 'dartmoth' || e.kind === 'silkblade';
        if (moth) { s.moths++; if (this.friend) this.bark(this.said.has('first-moth') ? 'more-moths' : 'first-moth', 45); }
        if (foe === this.lair.foe) this.trophy = { r: this.region, at: sim.time };
        if (!foe.crumb) { if (!s.petals) this.bark('petals', 1e9); this.earn(foe.def.elite ? 6 : 1, e.pos); }
        break;
      }
      case 'blocked': if (!this.has('knows-shield')) this.bark('shield', 9); break;
      case 'shieldBreak': if (!this.has('knows-shield')) { s.flags['knows-shield'] = true; this.bark('lid', 1); } break;
      case 'swept': this.bark('swept', 1); break;
      // Said as the first of them winds up, and until he has done it a few times.
      case 'telegraph': if (!this.has('knows-parry') && !sim.enemies[e.enemy]!.move?.own) this.bark('answers', 40); break;
      case 'guard': if (!this.has('knows-parry')) this.bark('parry-early', 12); break;
      case 'parry': if (++this.parries >= 3) s.flags['knows-parry'] = true; break;
      case 'yield': {
        const q = this.step, foe = sim.enemies[e.enemy]!;
        if (q.do !== 'boss' || foe !== this.boss) break;
        this.boss = null;
        for (const o of sim.enemies) if (o !== foe && o.camp < 0) o.active = false;
        sim.telegraphs.clear(); this.earn(20);
        this.meet({ x: foe.pos.x, z: foe.pos.z }, 2.5, () => this.open(q.after(s), () => { if (this.has('sable-dead')) { foe.yielded = false; foe.def = { ...foe.def, yields: false }; foe.takeHit(1e9, 0, 0, 0); } else foe.active = false; this.advanceStep(); }));
        break;
      }
      case 'respawn':
        // The fight starts again; the conversation before it does not.
        this.boss = null; this.bossSeen = false; if (this.hold.on) this.hold = { on: false, t: 0, wave: 0, inside: false };
        if (this.step.do === 'boss' || this.step.do === 'hold') sim.dismissStrays();
        break;
    }
  }

  private parries = 0;
  /** One more thing learned, from using it properly. */
  private lesson(w: WeaponId) {
    const was = learned(this.s, w); this.note(`m:${w}`); if (learned(this.s, w) === was) return;
    const row = MASTERY[w].rows[was]!; this.fresh = true; this.hooks.title?.(`${WEAPONS[w].name}: something new`, `${row.what}. Choose one of three, under Weapons.`); this.hooks.save();
  }
  /** Something has been learned or found, and not yet looked at. */ fresh = false;
  get fighting() { return this.sim.inCombat; }
  /** Take it up, or put it back. Not while somebody is swinging at him. */
  choose(w: WeaponId, row: 0 | 1, n: number) { if (this.sim.inCombat || learned(this.s, w) <= row) return; this.s.styles[w][row] = this.s.styles[w][row] === n ? 0 : n; this.apply(); this.hooks.save(); }
  wear(id: CharmId) { const a = this.s.worn; if (this.sim.inCombat || !owns(this.s, id)) return; if (a.includes(id)) a.splice(a.indexOf(id), 1); else { if (a.length >= WORN) a.shift(); a.push(id); } this.apply(); this.hooks.save(); }
  private finds: ReturnType<typeof lying> | null = null;
  /** Small things on the ground that nobody has missed. */
  get charms() { return this.finds ??= lying(this.s, this.region).map((q) => ({ ...q, ...clearing(this.sim.terrain, q, 1.1) })); }

  private bark(id: string, gap: number) {
    const t = this.sim.time, last = this.said.get(id);
    if (last !== undefined && t - last < gap) return;
    this.said.set(id, t); const [w, x] = BARKS[id]!; this.hooks.bark?.(w, x);
  }

  // --- the interact button ------------------------------------------------------

  private findReach(): Reach | null {
    const p = this.sim.player.pos, sim = this.sim;
    if (sim.inCombat || sim.canKindle) return null;
    if (this.mission?.prompt) return { kind: 'task' };
    if (this.step.do === 'cross' && distXZ(this.step, p) < 2.6) return { kind: 'boat' };
    let best: Reach | null = null, d = 2.7;
    for (const npc of this.npcs) { const q = distXZ(npc, p); if (q < d) { d = q; best = { kind: 'npc', npc }; } }
    for (const spot of this.spots) { const q = distXZ(spot, p); if (q < Math.min(d, 2.4)) { d = q; best = { kind: 'spot', spot }; } }
    for (const spot of this.side.spots) { const q = distXZ(spot, p); if (q < Math.min(d, 2.4)) { d = q; best = { kind: 'thing', spot }; } }
    if (best) return best;
    for (const gate of this.place.gates) if (distXZ(gate, p) < 5) return { kind: 'gate', gate, open: !!gate.back || this.onRoad };
    if (this.flame && distXZ(LANTERN, p) < LANTERN.interactRange) return { kind: 'lantern' };
    if (distXZ(RESTS[this.region], p) < 2.2) return { kind: 'rest' };
    return null;
  }
  get prompt(): string {
    const r = this.reach; if (this.listening > 0) return 'Listening';
    if (!r) return '';
    return r.kind === 'boat' ? 'Take the oars' : r.kind === 'task' ? this.mission?.prompt ?? '' : r.kind === 'npc' ? 'Talk' : r.kind === 'spot' || r.kind === 'thing' ? r.spot.label : r.kind === 'lantern' ? 'Tend the lantern' : r.kind === 'rest' ? 'Sit for a while' : r.open ? (this.reached.includes(r.gate.to) ? `Take the road to ${r.gate.name}` : 'See where it goes') : '';
  }
  /** Shown instead of a prompt when a road is not open yet. */
  get refusal(): string { const r = this.reach; return r?.kind === 'gate' && !r.open ? this.step.do === 'free' ? `Not yet. ${this.shortBy}` : 'Not yet. You have things to do here' : ''; }

  private use(r: Reach) {
    if (r.kind === 'task') { this.mission?.use(); return; }
    if (r.kind === 'boat') { this.facing = MOOR; this.staging = { ...STEP_OFF, at: MOOR, t: 0, then: () => { this.facing = null; this.board(); } }; this.reach = null; return; }
    if (r.kind === 'rest') { this.sitDown(); return; }
    if (r.kind === 'gate') { if (r.open) this.leave(r.gate.to, r.gate.back ? 'gate' : 'start'); return; }
    if (r.kind === 'lantern') {
      this.meet(LANTERN, 3.5, () => this.open([{ show: { shot: 'low', hero: 'up', secs: 0.9 } }, { ask: [{ label: 'Look at the map', act: 'bench:map' }, { label: 'Change the shutters', act: 'shutters' }, { label: 'Leave it as it is', act: 'none' }] }], () => this.hooks.save()));
      return;
    }
    if (r.kind === 'thing') { const q = r.spot; this.meet(q, 1.1, () => this.open(q.beats, () => this.side.looked(q.id, q.q))); return; }
    if (r.kind === 'spot') {
      const c = this.charms.find((o) => o.id === r.spot.id);
      if (c) { this.meet(c, 1.1, () => this.open([{ show: { shot: 'thing', hero: 'kneel', secs: 1.3 } }, ['*', c.line, { shot: 'hero', hero: 'tilt' }]], () => { this.note(`c:${c.charm}`); this.note(`h:${c.charm}`); this.finds = null; this.fresh = true; this.hooks.title?.(CHARMS[c.charm].name, CHARMS[c.charm].does); this.hooks.save(); })); return; }
      const q = this.step, j = this.job, got = () => { if (!this.s.taken.includes(r.spot.id)) this.s.taken.push(r.spot.id); };
      // It stays where it is until it has been looked at. Leaving halfway leaves it there too.
      if (q.do === 'take' && q.scenes[r.spot.id]) { this.meet(r.spot, 1.1, () => this.open(q.scenes[r.spot.id]!(this.s), () => { got(); this.hooks.save(); })); return; }
      if (r.spot.id === 'm-cache') { this.meet(r.spot, 1.1, () => this.open([{ show: { shot: 'thing', hero: 'kneel', secs: 1.6 } }, ['*', 'Moon petals, wrapped in silk. And under them, one kitten\'s mitten.', { shot: 'hero', hero: 'tilt' }]], () => { got(); this.earn(15); this.hooks.save(); })); return; }
      got();
      if (j) this.sim.emit({ type: 'petals', pos: { ...this.sim.player.pos }, amount: 0 });
      this.hooks.save(); return;
    }
    this.speak(r.npc);
  }

  private sitDown() {
    const q = RESTS[this.region], at = { x: q.x + Math.sin(q.yaw) * 2, z: q.z + Math.cos(q.yaw) * 2 }, p = this.sim.player; this.note(`r:${this.region}`); this.facing = at; this.reach = null; this.sim.lockTarget = -1; this.resting = true;
    this.staging = { x: q.x, z: q.z, at, t: 0, then: () => { p.hp = p.maxHp; this.open(sit(this.s, this.region), () => { this.resting = false; this.hooks.save(); }); } };
  }

  private speak(n: NpcSpot) {
    this.meet(n, this.gapTo(n.id), () => this.chat(n));
  }
  /** Big cats need more room. Small ones need you closer. */
  private gapTo(id: string) { return id === 'marrow' ? 1.75 : id === 'pip' ? 1.2 : id === 'moss' ? 1.35 : 1.45; }
  private chat(n: NpcSpot) {
    const q = this.step, j = this.job, s = this.s; s.flags[`met-${n.id}`] = true; if (this.seek === n.id) this.seek = null;
    if (q.do === 'talk' && q.npcs.includes(n.id) && !this.heard(n.id)) {
      const key = `${this.region}:${q.id}:${n.id}`;
      this.open(q.scenes[n.id]!(s), () => { s.taken.push(key); this.hooks.save(); }); return;
    }
    const word = this.side.wordFor(n.id); if (word) { this.open(word.part.beats, () => this.side.advance(word.q)); return; }
    const offer = this.idle ? this.side.offerOf(n.id) : null; if (offer && !this.declined.has(offer.id)) { this.open(this.asking(offer)); return; }
    if (j?.npc === n.id && !this.has(this.jobKey('paid'))) {
      const ask = this.jobKey('ask'), paid = this.jobKey('paid');
      if (!this.has(ask)) { this.open(j.ask, () => { s.flags[ask] = true; this.hooks.save(); }); return; }
      if (j.spots.every((i) => s.taken.includes(i))) { this.open(j.done, () => { s.flags[paid] = true; this.earn(j.petals); this.hooks.save(); }); return; }
      this.open([...j.wait, ...this.wares(n)]); return;
    }
    const l = s.lanterns[this.region], turned: Beat[] = l && l.now !== l.first && (n.id === 'tansy' || n.id === 'marrow')
      ? [[n.id, n.id === 'marrow' ? (l.first === 'blaze' ? 'You had it bright, first. I remember that.' : 'Came round in the end, did you.') : `You changed the light. I noticed. I notice more than people think.`]] : [];
    const folk = TALK[n.id as FolkId]; if (folk) { this.open([[n.id, this.line(n.id as FolkId)], ...this.wares(n)]); return; }
    const grey = this.after ? AFTER[n.id] : undefined; this.open([...(grey ? [[n.id, grey, { do: 'down' }] as Beat] : IDLE[n.id]?.(s) ?? []), ...(grey ? [] : turned), ...this.wares(n)]);
  }
  /** What they want, and a chance to say not now. */
  private asking(q: Quest): Beat[] { return [...q.ask, { ask: [{ label: 'Nod', note: q.parts[0]!.goal, act: `quest:${q.id}`, do: 'nod' }, { label: 'Not now', act: `later:${q.id}`, do: 'shake' }] }]; }
  private wares(n: NpcSpot): Beat[] {
    const o: Option[] = [], q = this.idle ? this.side.offerOf(n.id) : null; if (q) o.push({ label: 'About that favour', note: q.name, act: `favour:${q.id}` });
    if (n.id === 'hob') o.push({ label: 'Ride with him', act: 'rides' }); if (isSmith(n.id)) o.push({ label: n.id === 'hob' ? 'See what he carries' : 'See what they can make', note: MAKERS[n.id].does, act: `bench:${n.id}` });
    if (this.side.playing) o.push({ label: 'That\'s enough for now', act: 'stop' });
    else if (this.idle) { if (n.id === 'marrow' && this.sim.campDone.some(Boolean)) o.push({ label: 'Practise in the ring', note: this.s.best.ring ? `Best: ${this.s.best.ring} waves` : 'It does not stop', act: 'ring' }); for (const a of this.side.again(n.id)) { const k = `${a.q.id}.${a.i}`, b = this.s.best[k]; o.push({ label: `Again: ${a.q.parts[a.i]!.goal.toLowerCase()}`, note: b ? `Best: ${clock(b)}` : 'For the fun of it', act: `again:${k}` }); } }
    return o.length ? [{ ask: [...o.slice(0, 5), { label: 'Goodbye', act: 'none' }] }] : [];
  }
}
