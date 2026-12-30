import { SIM } from '../data/tuning';
import { BOSSES, EARS, placeOf, RAFTERS, type GateDef, type NpcSpot, type SpotDef } from '../data/regions';
import { CAMPS, LANTERN, type RegionId, REGION_IDS } from '../data/world';
import { HERO } from '../data/tuning';
import { distXZ, yawOf } from '../core/math';
import type { Sim } from '../core/sim';
import type { SimEvent } from '../core/events';
import type { Enemy } from '../enemies/enemy';
import type { Intent } from '../player/player';
import { BARKS, CHOOSE, CHOSEN, IDLE, JOBS, LANTERN_NAMES, STEPS, type Beat, type Option, type Step, type Who } from './script';
import { hasteOf, powerOf, priceOf, UPGRADE_IDS, UPGRADES, type Flame, type StoryState, type UpgradeId } from './state';

export interface Talk { who: Who; text: string; options: Option[] | null; cursor: number; age: number }
export type Arrive = 'start' | 'lantern' | 'gate';
export interface Hooks {
  save: () => void;
  travel: (to: RegionId, arrive: Arrive) => void;
  bark?: (who: Who, text: string) => void;
  /** Something worth a banner. */
  title?: (big: string, small: string) => void;
}
type Reach = { kind: 'npc'; npc: NpcSpot } | { kind: 'spot'; spot: SpotDef } | { kind: 'gate'; gate: GateDef; open: boolean } | { kind: 'lantern' };

/** Runs the chapters. It never touches the screen, so the tests can play the whole act. */
export class Story {
  talk: Talk | null = null;
  private queue: Beat[] = [];
  private done: (() => void) | null = null;
  /** What the interact button would do now. */
  reach: Reach | null = null;
  /** Who is being spoken to, for the camera. */
  facing: { x: number; z: number } | null = null;

  /** Flicker, while she is still a thief. */
  thief: { x: number; z: number; stop: number; moving: boolean } | null = null;
  private boss: Enemy | null = null; private bossSeen = false;
  hold = { on: false, t: 0, wave: 0, inside: false };
  /** 0 to 1 while standing still beside an old tree. */
  listening = 0;
  private wait = 0; private said = new Map<string, number>(); private entered = -1; private tideWas = false;

  constructor(readonly s: StoryState, private readonly sim: Sim, private readonly hooks: Hooks) { this.apply(); }

  get region() { return this.s.region; }
  get steps() { return STEPS[this.region]; }
  get step(): Step { return this.steps[Math.min(this.s.step[this.region], this.steps.length - 1)]!; }
  get flame(): Flame | null { return this.s.lanterns[this.region]?.now ?? null; }
  get place() { return placeOf(this.region); }
  has(f: string) { return this.s.flags[f] === true; }
  get npcs(): readonly NpcSpot[] { return this.place.npcs.filter((n) => !n.when || n.when(this.s)); }
  get bossEnemy(): Enemy | null { return this.boss?.active && this.boss.state !== 'dead' ? this.boss : null; }

  /** Is the first lantern in this region past being lit? */
  static litIn(s: StoryState, r: RegionId) { const k = STEPS[r].findIndex((q) => q.do === 'kindle'); return s.step[r] > k; }

  // --- what to do next ------------------------------------------------------

  get job() { const f = this.flame; return f && this.step.do === 'free' ? JOBS[this.region][f] : null; }
  private jobKey(k: 'ask' | 'paid') { return `${k}:${this.region}:${this.flame}`; }

  get goal(): string {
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
        return q.goal;
      }
      default: return this.sim.objective === 'ambush' ? 'Defend the lantern!' : q.goal;
    }
  }
  /** Places worth marking on the way, nearest first. */
  get marks(): { x: number; z: number }[] {
    const q = this.step, at = (list: readonly { x: number; z: number }[]) => list.map((p) => ({ x: p.x, z: p.z }));
    switch (q.do) {
      case 'talk': return at(this.npcs.filter((n) => q.npcs.includes(n.id) && !this.heard(n.id)));
      case 'camps': return at(CAMPS.filter((c) => q.camps.includes(c.id) && !this.campClear(c.id)));
      case 'listen': return at(EARS.filter((e) => !this.s.taken.includes(e.id)));
      case 'take': return at(this.spots);
      case 'chase': return this.thief ? [{ x: this.thief.x, z: this.thief.z }] : [];
      case 'boss': case 'hold': return [{ x: q.x, z: q.z }];
      case 'kindle': case 'choose': return [LANTERN];
      case 'free': {
        const j = this.job; if (!j) return [];
        if (this.has(this.jobKey('ask')) && !this.has(this.jobKey('paid'))) { const s = this.spots.filter((p) => j.spots.includes(p.id)); return s.length ? at(s) : at(this.npcs.filter((n) => n.id === j.npc)); }
        return at(this.place.gates.filter((g) => !g.back));
      }
      default: return [];
    }
  }
  private campClear(id: string) { const i = CAMPS.findIndex((c) => c.id === id); return this.s.camps[this.region].includes(id) || !!this.sim.campDone[i]; }
  private heard(id: string) { return this.s.taken.includes(`${this.region}:${this.step.id}:${id}`); }

  /** Things lying about that can be picked up now. */
  get spots(): SpotDef[] {
    const q = this.step, j = this.job, want = new Set<string>();
    if (q.do === 'take') for (const i of q.spots) want.add(i);
    if (j && this.has(this.jobKey('ask')) && !this.has(this.jobKey('paid'))) for (const i of j.spots) want.add(i);
    if (this.flame === 'ember') want.add('m-cache');
    return this.place.spots.filter((p) => want.has(p.id) && !this.s.taken.includes(p.id));
  }

  // --- conversation ---------------------------------------------------------

  /** Open a scene. `then` runs when the last line has been read. */
  open(beats: readonly Beat[], then: () => void = () => {}) { this.queue = [...beats]; this.done = then; this.next(); }

  private next() {
    for (;;) {
      const b = this.queue.shift();
      if (!b) { this.talk = null; const f = this.done; this.done = null; f?.(); if (!this.talk) this.facing = null; return; }
      if (Array.isArray(b)) { this.talk = { who: b[0], text: b[1], options: null, cursor: 0, age: 0 }; return; }
      if ('act' in b) { this.act(b.act); continue; }
      // A question sits under the line before it.
      this.talk = { who: this.talk?.who ?? '*', text: this.talk?.text ?? '', options: b.ask, cursor: 0, age: 0 };
      return;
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
    this.next();
  }

  private act(a: string) {
    const [k, v] = a.split(':') as [string, string | undefined];
    if (k === 'blaze' || k === 'ember') { this.setFlame(k); this.queue.unshift(...CHOSEN[k](this.s)); }
    else if (k === 'join') this.s.flags.joined = true;
    else if (k === 'buy') { this.buy(v as UpgradeId); return; }
    else if (k === 'shop') { this.queue.push(...this.shop(v as 'marrow' | 'moss')); return; }
    else if (k === 'shutters') { this.queue.push(...CHOOSE(this.s)); return; }
    else if (k === 'routes') { this.queue.push(...this.routes()); return; }
    else if (k === 'go') { const to = v as RegionId; this.queue = []; this.done = () => this.leave(to, 'lantern'); return; }
    else if (k !== 'none') { this.s.flags[a] = true; if (a === 'act-end') this.hooks.title?.('End of Act 1', 'Light'); }
    this.apply();
  }

  setFlame(f: Flame) {
    const was = this.s.lanterns[this.region];
    this.s.lanterns[this.region] = { now: f, first: was?.first ?? f };
    this.apply(); this.hooks.save();
  }

  /** Push what has been decided into the simulation. */
  apply() {
    const s = this.s, sim = this.sim, p = sim.player, f = this.flame;
    sim.power = powerOf(s); sim.flicker.haste = hasteOf(s);
    sim.flicker.known = this.has('joined') ? (this.has('lift') ? 3 : this.has('veil') ? 2 : 1) : 0;
    const max = HERO.maxHp + 10 * s.upgrades.padding; if (max > p.maxHp) p.hp += max - p.maxHp; p.maxHp = max; p.hp = Math.min(p.hp, max);
    p.regenDelay = HERO.regenDelay - s.upgrades.moss;
    sim.quiet = f === 'blaze';
    sim.calm.clear(); if (f === 'ember') sim.calm.add('dartmoth');
    sim.setNight(f === 'ember' ? this.place.night : null);
  }

  // --- petals ---------------------------------------------------------------

  private earn(n: number, pos = this.sim.player.pos) { if (n <= 0) return; this.s.petals += n; this.sim.emit({ type: 'petals', pos: { ...pos }, amount: n }); }
  private buy(u: UpgradeId) {
    const cost = priceOf(this.s, u), d = UPGRADES[u];
    if (this.s.upgrades[u] >= d.max || this.s.petals < cost) { this.queue.push([d.by, d.by === 'marrow' ? 'You\'re short. I don\'t do credit. I did once.' : 'Not enough petals. I can wait. We are good at it.'], ...this.shop(d.by)); return; }
    this.s.petals -= cost; this.s.upgrades[u]++; this.apply(); this.hooks.save();
    this.queue.push([d.by, d.by === 'marrow' ? 'There. Mind your whiskers on it.' : 'Do not sneeze near that.'], ...this.shop(d.by));
  }
  private shop(by: 'marrow' | 'moss'): Beat[] {
    const s = this.s, list: Option[] = UPGRADE_IDS.filter((u) => UPGRADES[u].by === by && s.upgrades[u] < UPGRADES[u].max)
      .map((u) => ({ label: `${UPGRADES[u].name}: ${priceOf(s, u)} petals`, note: `${UPGRADES[u].effect}. ${s.upgrades[u]} of ${UPGRADES[u].max} so far.`, act: `buy:${u}` }));
    if (!list.length) return [[by, by === 'marrow' ? 'Nothing more I can do to that without making it worse.' : 'You have everything I had. I feel rather light.']];
    return [[by, `You have ${s.petals} petals.`], { ask: [...list, { label: 'Nothing today', act: 'none' }] }];
  }

  // --- roads ----------------------------------------------------------------

  private routes(): Beat[] {
    const to = REGION_IDS.filter((r) => r !== this.region && this.s.lanterns[r]);
    if (!to.length) return [['*', 'No other lantern is lit yet. Light travels between them, and so can you, but it needs somewhere to go.']];
    return [['*', 'Which light do you walk towards?'], { ask: [...to.map((r) => ({ label: placeOf(r).name, note: LANTERN_NAMES[r], act: `go:${r}` })), { label: 'Stay here', act: 'none' }] }];
  }
  private leave(to: RegionId, how: Arrive) { this.s.region = to; this.hooks.save(); this.hooks.travel(to, how); }

  // --- every tick -------------------------------------------------------------

  tick(i: Intent) {
    const dt = SIM.step, sim = this.sim, p = sim.player;
    if (this.talk) return;
    const at = this.s.step[this.region];
    if (this.entered !== at) { this.entered = at; this.enter(this.step); if (this.talk) return; }
    if (p.alive) this.run(this.step, dt);
    if (this.talk) return;

    this.reach = this.findReach();
    if (i.interactPressed && this.reach && p.alive && !sim.canKindle) this.use(this.reach);
    if (sim.tideRising && !this.tideWas && this.has('joined') && p.pos.z > 12) this.bark('tide', 60);
    this.tideWas = sim.tideRising;
    if (this.flame === 'ember' && this.has('joined') && sim.calm.size && sim.enemies.some((e) => e.targetable && sim.calm.has(e.def.id) && !e.engaged && distXZ(e.pos, p.pos) < 6)) this.bark('calm', 1e9);
  }

  private advanceStep() {
    this.s.step[this.region] = Math.min(this.s.step[this.region] + 1, this.steps.length - 1);
    this.wait = 0; this.listening = 0; this.hooks.save();
  }

  private enter(q: Step) {
    this.wait = 0; this.boss = null; this.bossSeen = false; this.hold = { on: false, t: 0, wave: 0, inside: false };
    this.thief = q.do === 'chase' ? { x: RAFTERS[0]![0], z: RAFTERS[0]![1], stop: 0, moving: false } : null;
    if (q.do === 'kindle') this.sim.allowKindle();
  }

  private run(q: Step, dt: number) {
    const sim = this.sim, p = sim.player;
    this.wait += dt;
    switch (q.do) {
      case 'scene':
        if (!sim.inCombat && this.wait > (q.id === 'arrive' ? 1.2 : 0.4)) this.open(q.scene(this.s), () => this.advanceStep());
        break;
      case 'talk': if (q.npcs.every((n) => this.heard(n))) this.advanceStep(); break;
      case 'camps': if (q.camps.every((c) => this.campClear(c)) && this.wait > 0.5) this.advanceStep(); break;
      case 'take': if (q.spots.every((c) => this.s.taken.includes(c))) this.advanceStep(); break;
      case 'listen': {
        const e = EARS.find((o) => !this.s.taken.includes(o.id) && distXZ(o, p.pos) < 4.6);
        this.listening = e && !sim.inCombat && p.speedXZ < 0.4 && p.grounded ? Math.min(1, this.listening + dt / 2.4) : 0;
        if (e && this.listening >= 1) { this.listening = 0; this.s.taken.push(e.id); this.facing = e; this.open(q.scenes[e.id]!(this.s), () => this.hooks.save()); }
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
        else if (!sim.inCombat) { this.facing = { x: t.x, z: t.z }; this.open(q.scene(this.s), () => { this.thief = null; this.advanceStep(); }); }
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
        if (!this.has(met)) { this.facing = { x: q.x, z: q.z }; this.open(q.before(this.s), () => { this.s.flags[met] = true; this.hooks.save(); }); }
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
      case 'kindle': if (sim.objective === 'lit') this.advanceStep(); else if (sim.objective === 'camps') sim.allowKindle(); break;
      case 'choose':
        if (this.wait > 2.4 && !sim.inCombat && distXZ(LANTERN, p.pos) < 9) { this.facing = LANTERN; this.open(CHOOSE(this.s), () => this.advanceStep()); }
        break;
    }
  }

  private afterBoss(q: Extract<Step, { do: 'boss' }>) { this.sim.dismissStrays(); this.earn(20); this.facing = { x: q.x, z: q.z }; this.open(q.after(this.s), () => this.advanceStep()); }

  /** Everything the simulation reports passes through here, once. */
  handle(e: SimEvent) {
    const s = this.s, sim = this.sim;
    switch (e.type) {
      case 'campCleared': { const id = CAMPS[e.index]!.id; if (!s.camps[this.region].includes(id)) s.camps[this.region].push(id); this.earn(6); this.hooks.save(); break; }
      case 'enemyDeath': {
        const foe = sim.enemies[e.enemy]!, moth = e.kind === 'dartmoth' || e.kind === 'silkblade';
        if (moth) { s.moths++; if (this.has('joined')) this.bark(this.said.has('first-moth') ? 'more-moths' : 'first-moth', 45); }
        if (e.kind !== 'dustkit') { if (!s.petals) this.bark('petals', 1e9); this.earn(foe.def.elite ? 6 : 1, e.pos); }
        break;
      }
      case 'blocked': if (!this.has('knows-shield')) this.bark('shield', 9); break;
      case 'shieldBreak': if (!this.has('knows-shield')) { s.flags['knows-shield'] = true; this.bark('lid', 1); } break;
      case 'swept': this.bark('swept', 1); break;
      case 'yield': {
        const q = this.step, foe = sim.enemies[e.enemy]!;
        if (q.do !== 'boss' || foe !== this.boss) break;
        this.boss = null;
        for (const o of sim.enemies) if (o !== foe && o.camp < 0) o.active = false;
        sim.telegraphs.clear(); this.facing = { x: foe.pos.x, z: foe.pos.z }; this.earn(20);
        this.open(q.after(s), () => { if (this.has('sable-dead')) { foe.yielded = false; foe.def = { ...foe.def, yields: false }; foe.takeHit(1e9, 0, 0, 0); } else foe.active = false; this.advanceStep(); });
        break;
      }
      case 'respawn':
        // The fight starts again; the conversation before it does not.
        this.boss = null; this.bossSeen = false; if (this.hold.on) this.hold = { on: false, t: 0, wave: 0, inside: false };
        if (this.step.do === 'boss' || this.step.do === 'hold') sim.dismissStrays();
        break;
    }
  }

  private bark(id: string, gap: number) {
    const t = this.sim.time, last = this.said.get(id);
    if (last !== undefined && t - last < gap) return;
    this.said.set(id, t); const [w, x] = BARKS[id]!; this.hooks.bark?.(w, x);
  }

  // --- the interact button ------------------------------------------------------

  private findReach(): Reach | null {
    const p = this.sim.player.pos, sim = this.sim;
    if (sim.inCombat || sim.canKindle) return null;
    let best: Reach | null = null, d = 2.7;
    for (const npc of this.npcs) { const q = distXZ(npc, p); if (q < d) { d = q; best = { kind: 'npc', npc }; } }
    for (const spot of this.spots) { const q = distXZ(spot, p); if (q < Math.min(d, 2.4)) { d = q; best = { kind: 'spot', spot }; } }
    if (best) return best;
    for (const gate of this.place.gates) if (distXZ(gate, p) < 5) return { kind: 'gate', gate, open: !!gate.back || this.step.do === 'free' };
    if (this.flame && distXZ(LANTERN, p) < LANTERN.interactRange) return { kind: 'lantern' };
    return null;
  }
  get prompt(): string {
    const r = this.reach; if (this.listening > 0) return 'Listening';
    if (!r) return '';
    return r.kind === 'npc' ? 'Talk' : r.kind === 'spot' ? r.spot.label : r.kind === 'lantern' ? 'Tend the lantern' : r.open ? `Take the road to ${r.gate.name}` : '';
  }
  /** Shown instead of a prompt when a road is not open yet. */
  get refusal(): string { const r = this.reach; return r?.kind === 'gate' && !r.open ? 'Not yet. You have things to do here' : ''; }

  private use(r: Reach) {
    if (r.kind === 'gate') { if (r.open) this.leave(r.gate.to, r.gate.back ? 'gate' : 'start'); return; }
    if (r.kind === 'lantern') {
      this.facing = LANTERN;
      this.open([['*', `The ${LANTERN_NAMES[this.region]}, set to ${this.flame === 'blaze' ? 'Blaze' : 'Ember'}.`], { ask: [{ label: 'Travel by lantern light', act: 'routes' }, { label: 'Change the shutters', act: 'shutters' }, { label: 'Leave it as it is', act: 'none' }] }], () => this.hooks.save());
      return;
    }
    if (r.kind === 'spot') {
      const q = this.step, j = this.job; this.s.taken.push(r.spot.id);
      if (q.do === 'take' && q.scenes[r.spot.id]) { this.facing = r.spot; this.open(q.scenes[r.spot.id]!(this.s), () => this.hooks.save()); return; }
      if (r.spot.id === 'm-cache') { this.earn(15); this.open([['*', 'A tin box, buried under a flat stone and wrapped in silk. Someone meant to come back for it. Inside are moon petals, and a kitten\'s mitten.']]); }
      if (j) this.sim.emit({ type: 'petals', pos: { ...this.sim.player.pos }, amount: 0 });
      this.hooks.save(); return;
    }
    this.speak(r.npc);
  }

  private speak(n: NpcSpot) {
    const q = this.step, j = this.job, s = this.s; this.facing = n;
    if (q.do === 'talk' && q.npcs.includes(n.id) && !this.heard(n.id)) {
      const key = `${this.region}:${q.id}:${n.id}`;
      this.open(q.scenes[n.id]!(s), () => { s.taken.push(key); this.hooks.save(); }); return;
    }
    if (j?.npc === n.id && !this.has(this.jobKey('paid'))) {
      const ask = this.jobKey('ask'), paid = this.jobKey('paid');
      if (!this.has(ask)) { this.open(j.ask, () => { s.flags[ask] = true; this.hooks.save(); }); return; }
      if (j.spots.every((i) => s.taken.includes(i))) { this.open(j.done, () => { s.flags[paid] = true; this.earn(j.petals); this.hooks.save(); }); return; }
      this.open([...j.wait, ...this.wares(n)]); return;
    }
    const l = s.lanterns[this.region], turned: Beat[] = l && l.now !== l.first && (n.id === 'tansy' || n.id === 'marrow')
      ? [[n.id, n.id === 'marrow' ? (l.first === 'blaze' ? 'You had it bright, first. I remember that.' : 'Came round in the end, did you.') : `You changed the light. I noticed. I notice more than people think.`]] : [];
    this.open([...IDLE[n.id](s), ...turned, ...this.wares(n)]);
  }
  private wares(n: NpcSpot): Beat[] { return n.id === 'marrow' || n.id === 'moss' ? [{ ask: [{ label: 'See what they have', act: `shop:${n.id}` }, { label: 'Goodbye', act: 'none' }] }] : []; }
}
