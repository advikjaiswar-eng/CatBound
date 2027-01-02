import { Sim } from '../src/core/sim';
import { distXZ } from '../src/core/math';
import { mapOf } from '../src/data/regions';
import { LANTERN, MAP, setMap, type RegionId } from '../src/data/world';
import { idleIntent, type Intent } from '../src/player/player';
import { Story, type Arrive } from '../src/story/story';
import { UPGRADE_IDS } from '../src/story/state';
import { REGION_IDS } from '../src/data/world';
import { Race } from '../src/story/errands';
import { BLOW, type Climb } from '../src/story/climb';
import { MOOR, type Crossing } from '../src/story/crossing';
import type { Option } from '../src/story/script';
import { freshStory, type Flame, type StoryState } from '../src/story/state';
import { leftIn, lampsOf } from '../src/story/pace';
import { route } from '../src/world/route';
export { route };

/** Rows for the clear water, swings at what comes, and points at the waves. */
export function rower(c: Crossing): Partial<Intent> {
  const wave = c.rollers.find((r) => !r.met && r.z - c.z < 9), row = c.rocks.filter((r) => r.z > c.z + 1 && r.z < c.z + 15); let best = c.x, cost = Infinity;
  for (let x = MOOR.x - 12; x <= MOOR.x + 12; x += 0.5) { const near = Math.min(9, ...row.map((r) => Math.abs(r.x - x) - r.r)), q = Math.abs(x - c.x) * 0.35 + Math.abs(x - MOOR.x) * 0.05 + 4 * Math.max(0, 2.6 - near); if (q < cost) { cost = q; best = x; } }
  const foe = c.foes.some((f) => (f.state === 'rear' && f.t > 0.4 || f.state === 'swim') && Math.hypot(f.x, f.z) < 3.4) || c.junk.some((j) => j.gone < 0 && Math.hypot(j.x - c.x, j.z - c.z) < 2.6);
  return { moveZ: 1, moveX: wave ? 0 : Math.max(-1, Math.min(1, (best - c.x) * 0.5 - c.blowing * c.gustDir * 0.5)), attackPressed: foe && c.swing < 0 };
}
/** The way up, as somebody would find it: where to go, and where to jump. */
const WAY: readonly [u: number, v: number, jump?: 1][] = [
  [11, 6], [11, 14.9], [11, 15], [5.9, 15], [2.6, 15, 1], [1.6, 15], [1.6, 25], [-2.6, 25], [-2.6, 32], [-2.6, 32.4], [4.2, 32.4], [4.2, 41], [3.4, 41], [3.4, 47.3], [3.4, 49.6, 1], [3.4, 56], [2.8, 56], [2.8, 65.2], [0.7, 65.2], [-2.8, 65, 1], [-3.6, 71],
  [-4.4, 71], [-4.4, 78.9], [-3.7, 78.9], [-0.6, 79, 1], [0.4, 79], [0.4, 88], [1, 88], [1, 94.5], [-2.4, 94.5], [-2.4, 98.6], [-1.4, 98.6], [1, 98.6, 1], [1.8, 98.8], [1.8, 105], [-0.8, 105], [-9, 110],
];
export function climber(c: Climb): Partial<Intent> {
  // The furthest leg that starts where Wick is now.
  let leg = 0, near = Infinity; for (let i = 0; i < WAY.length; i++) { const a = i ? WAY[i - 1]! : [-1.4, 1] as const, b = WAY[i]!, dx = b[0] - a[0], dy = b[1] - a[1], k = Math.max(0, Math.min(1, ((c.u - a[0]) * dx + (c.v - a[1]) * dy) / (dx * dx + dy * dy || 1))), d = Math.hypot(a[0] + dx * k - c.u, a[1] + dy * k - c.v) + (Math.abs(b[0] - c.u) < 0.22 && Math.abs(b[1] - c.v) < 0.22 ? 0.6 : 0); if (d < near - 0.01) { near = d; leg = i; } }
  const b = WAY[leg]!, a = leg ? WAY[leg - 1]! : [-1.4, 1] as const, dx = b[0] - c.u, dy = b[1] - c.v, windy = c.windT > BLOW.warn - (b[2] ? 1.2 : 0.3) && c.windT < BLOW.warn + BLOW.blow, side = Math.abs(dx) > 0.12 ? Math.sign(dx) : 0, up = Math.abs(dy) > 0.1 ? Math.sign(dy) : 0;
  if (b[2]) { const far = Math.abs(b[0] - a[0]) > 0.4; return { moveX: far ? Math.sign(b[0] - a[0]) : 0, moveZ: 1, jumpPressed: c.state !== 'air' && !windy }; }
  if (windy && c.state !== 'air' && !c.resting) return { braceHeld: true };
  const stone = c.stones.find((s) => s.t > 0.4 && s.v > c.v && Math.abs(s.u - c.u) < 0.95); if (stone && c.state === 'climb') return { moveX: c.u >= stone.u ? 1 : -1 };
  return { moveX: c.state === 'stand' && up > 0 && !side ? 0 : side * (c.state === 'climb' && Math.abs(dy) > 0.6 ? Math.min(1, Math.abs(dx)) : 1), moveZ: up || (c.state === 'climb' ? 1 : 0) };
}

export interface Policy { flame: (r: RegionId) => Flame; choose?: (o: Option[]) => number | undefined; jobs?: boolean; /** Does favours, rides the cart and spends petals. */ quests?: boolean; /** Spends petals as they come. */ shop?: boolean; until?: (s: StoryState) => boolean; minutes?: number }
export interface Log { region: RegionId; step: string; secs: number; deaths: number }

/** A mediocre player who reads the goal, walks to the marker and presses the buttons a person would. */
export function playStory(seed: number, policy: Policy, s = freshStory()) {
  const log: Log[] = [], tally: Record<string, number> = {}, lines: string[] = [], barks: string[] = [];
  let total = 0, sim!: Sim, story!: Story, went: RegionId | null = null, how = 'start' as Arrive, saves = 0, rides = 0; const favours: Record<string, number> = {}, used: Record<string, number> = {};
  const enter = (r: RegionId) => {
    sim?.dispose(); s.region = r; setMap(mapOf(r));
    sim = new Sim({ seed, told: true, tough: s.life, lamps: lampsOf(s), lit: Story.litIn(s, r), cleared: s.camps[r], quiet: s.lanterns[r]?.now === 'blaze' });
    story = new Story(s, sim, { save: () => { saves++; }, travel: (to, a) => { went = to; how = a; }, bark: (_, t) => barks.push(t) });
  };
  enter(s.region);
  let path: { x: number; z: number }[] | null = null, aim = '', hold = 0, step = '', since = 0, deaths = 0, stuck = 0; const last = { x: 0, z: 0 };
  let k = 0, was: RegionId = s.region, to: RegionId | null = null;
  for (; k < 3600 * (policy.minutes ?? 60); k++) {
    if (policy.until?.(s)) break;
    if (went) { const from = s.region === went ? was : s.region; enter(went); if ((how as Arrive) === 'cart') { story.arrive(from); rides++; } went = null; path = null; aim = ''; }
    was = s.region;
    const here = `${s.region}/${story.step.id}`;
    if (here !== step) { if (step) log.push({ region: step.split('/')[0] as RegionId, step: step.split('/')[1]!, secs: Math.round(since / 60), deaths }); step = here; since = 0; deaths = 0; }
    since++;
    if (since > 3600 * (policy.quests || story.step.do === 'free' ? 90 : 8)) throw new Error(`stuck at ${here}: ${story.goal}, hero ${sim.player.pos.x.toFixed(1)},${sim.player.pos.z.toFixed(1)} marks ${JSON.stringify(story.marks)} foes ${sim.enemies.filter((e) => e.targetable && e.engaged).map((e) => `${e.def.name}@${e.pos.x.toFixed(0)},${e.pos.z.toFixed(0)}`)}`);
    if (story.film) { story.endFilm(); continue; }
    if (story.talk) {
      const t = story.talk; t.age += 1 / 60;
      if (t.age > 0.3) {
        if (t.options) {
          const q = t.options, f = q.findIndex((o) => o.act === policy.flame(s.region)), leave = q.findIndex((o) => o.act === 'none');
          const find = (a: string) => q.findIndex((o) => o.act?.startsWith(a)), quest = policy.quests || !story.onRoad ? find('quest:') : -1, ride = to ? Math.max(find('rides'), find(`ride:${to}`)) : -1;
          const c = policy.choose?.(q) ?? (f >= 0 ? f : quest >= 0 ? quest : ride >= 0 ? ride : leave >= 0 ? leave : 0);
          lines.push(`> ${q[c]!.label}`); story.advance(false, 0, c);
        } else { lines.push(`${t.who}: ${t.text}`); story.advance(true); }
      }
      continue;
    }
    total++;
    if (story.ride) { to = null; story.tick(idleIntent()); continue; }
    if (story.cross) { story.tick({ ...idleIntent(), ...rower(story.cross) }); continue; }
    if (story.climb) { story.tick({ ...idleIntent(), ...climber(story.climb) }); continue; }
    const p = sim.player, i: Intent = idleIntent(), act = story.step.do, held = act === 'free' && !story.onRoad, left = held ? leftIn(s, s.region) : null, hunt = !!left && left.kind[0] >= left.kind[1];
    let e = null, best = act === 'listen' || act === 'chase' ? 12 : 20;
    for (const q of sim.enemies) if (q.targetable && (q.engaged || q.camp < 0 || (act === 'camps' || hunt) && !sim.calm.has(q.def.id)) && !(sim.calm.has(q.def.id) && !q.engaged) && distXZ(q.pos, p.pos) < best) { best = distXZ(q.pos, p.pos); e = q; }
    const near = (l: { x: number; z: number }[]) => l.reduce((a, b) => (distXZ(b, p.pos) < distXZ(a, p.pos) ? b : a), l[0]!);
    const job = story.job, done = !job || s.flags[`paid:${s.region}:${story.flame}`], gate = story.place.gates.find((g) => !g.back);
    // Favours, once the place has settled down: what is promised here, then whoever asks, then the cart.
    let errand: { x: number; z: number } | null = null; to = null;
    if ((policy.quests || held && !hunt) && act === 'free') {
      if ((policy.quests || policy.shop) && k % 120 === 0 && s.petals) for (const u of [...UPGRADE_IDS].sort((a, b) => s.upgrades[a] - s.upgrades[b])) story.buy(u);
      const side = story.side, mine = side.open.find((q) => side.whereIs(q) === s.region);
      if (mine) { s.track = mine.id; const id = `${mine.id}.${s.quests[mine.id]}`; favours[id] = (favours[id] ?? 0) + 1; if (favours[id]! > 3600 * 6) throw new Error(`stuck on ${id}: ${side.goal?.text} at ${p0(story)}`); if (!side.work) errand = near(side.marks) ?? null; if (side.work && !(used[id])) used[id] = 1; }
      else {
        const ask = side.offers()[0], n = ask && story.npcs.find((q) => q.id === ask.by); if (ask && !n) throw new Error(`${ask.by} is not there to ask for ${ask.id}`); if (n) errand = n;
        else if (done) { const on = REGION_IDS[REGION_IDS.indexOf(s.region) + 1]; to = on && s.step[on] === 0 ? null : story.reached.find((q) => q !== s.region && (side.open.some((o) => side.whereIs(o) === q) || side.offers(q).length > 0)) ?? null; if (to) errand = story.npcs.find((q) => q.id === 'hob') ?? null; }
      }
    }
    if (act === 'free' && !gate && done && !errand && !story.mission && !(policy.quests && story.side.open.some((q) => story.side.whereIs(q) === s.region))) break;
    if (act === 'free' && policy.quests && done && !errand && !story.mission && gate && s.step[gate.to] > 0 && !story.side.open.length) break;
    let goal: { x: number; z: number } = near(story.marks.length ? story.marks : [LANTERN]);
    if (act === 'free' && policy.jobs && !done) goal = s.flags[`ask:${s.region}:${story.flame}`] ? goal : story.npcs.find((n) => n.id === job!.npc)!; else if (act === 'free' && gate && !held) goal = gate;
    if (errand && (done || !policy.jobs)) goal = errand;
    const sea = MAP?.sea, wet = sea && sea.high > sea.low && (goal.z > 14 || p.pos.z > 14) && !e;
    if (wet && p.pos.z < 14 && !(sim.sea < sea!.low + 0.05 && sim.tideIn > 30)) goal = { x: 2, z: 6 };
    const task = story.mission, helm = task?.helm; if (task) goal = helm ?? { x: p.pos.x, z: p.pos.z };
    if (e) goal = e.pos;
    const d = distXZ(goal, p.pos) || 1; let mx = (goal.x - p.pos.x) / d, mz = (goal.z - p.pos.z) / d;
    if ((!e || d > 6) && d > 0.5 && !((task?.kind === 'herd' || task?.kind === 'flock') && d < 5)) {
      const key = `${Math.round(goal.x / 2)},${Math.round(goal.z / 2)}`;
      if (key !== aim || k % 240 === 0) { path = route(sim.terrain, p.pos, goal, distXZ(goal, LANTERN) < 1 ? 3.3 : act === 'listen' && !e ? 4 : task?.kind === 'herd' ? 1 : task?.kind === 'place' ? 2 : 1.7); aim = key; if (!path && !e) throw new Error(`no route in ${here} from ${p.pos.x.toFixed(1)},${p.pos.z.toFixed(1)} to ${goal.x.toFixed(1)},${goal.z.toFixed(1)}`); }
      while (path?.length && distXZ(path[0]!, p.pos) < 1.1) path.shift();
      const w = path?.[0]; if (w) { const q = distXZ(w, p.pos) || 1; mx = (w.x - p.pos.x) / q; mz = (w.z - p.pos.z) / q; }
    }
    if (k % 60 === 0) { stuck = distXZ(last, p.pos) < 0.4 && d > 3.4 ? 40 : 0; last.x = p.pos.x; last.z = p.pos.z; }
    if (stuck-- > 0) [mx, mz] = [mz, -mx];
    const danger = sim.telegraphs.pool.find((m) => m.active && m.fill > 0.72 && m.contains(p.pos));
    i.camYaw = Math.atan2(mx, mz);
    if (danger && p.dodgeReady && sim.rng.next() < 0.14) { i.dodgePressed = true; mx = -mz; mz = mx; hold = 0; }
    const reach = e ? e.def.radius + 1.6 : act === 'listen' ? 4.1 : act === 'hold' ? 2 : distXZ(goal, LANTERN) < 1 ? 3 : task?.kind === 'herd' ? 0.3 : task?.kind === 'lead' || task?.kind === 'flock' || task?.kind === 'catch' ? 0.5 : task?.kind === 'bells' ? 1.2 : 1.6;
    if (d > reach) { i.moveX = mx; i.moveZ = mz; }
    if (e && d < reach + 0.5) {
      if (hold > 0) { hold--; i.attackHeld = hold > 0; } else if (e.shielded) { hold = 44; i.attackPressed = i.attackHeld = true; } else if (k % 16 === 0) i.attackPressed = true;
    } else hold = 0;
    if (e && d < 9 && k % 30 === 0) i.command = (k / 30) % 3;
    if (e && d < 6 && k % 70 === 0) i.castSlot = Math.floor(k / 70) % 4;
    i.interactPressed = k % 20 === 0 && (sim.canKindle || story.reach?.kind === 'task' && !!helm && distXZ(helm, p.pos) < 1.7 || !!story.reach && story.reach.kind !== 'task' && story.reach.kind !== 'rest' && !(story.reach.kind === 'npc' && distXZ(goal, story.reach.npc) > 3) && !e && !(story.reach.kind === 'lantern' && act !== 'choose') && !(story.reach.kind === 'gate' && !(act === 'free' && !story.reach.gate.back)) && !(story.reach.kind === 'npc' && !(act === 'talk' ? story.marks.some((m) => distXZ(m, story.reach!.kind === 'npc' ? story.reach!.npc : m) < 0.1) : act === 'free' && policy.jobs && !done)));
    if (errand && story.reach?.kind === 'npc' && distXZ(goal, story.reach.npc) < 0.2 || errand && story.reach?.kind === 'thing') i.interactPressed ||= k % 20 === 0; if (task && 'due' in task) i.interactPressed = !!task.due && story.reach?.kind === 'task'; if (task instanceof Race) i.gallopHeld = true;
    if (sim.inCombat) tally.fighting = (tally.fighting ?? 0) + 1;
    sim.tick(i);
    for (const v of sim.events) { tally[v.type] = (tally[v.type] ?? 0) + 1; if (v.type === 'death') deaths++; if (v.type === 'hurt') tally.damage = (tally.damage ?? 0) + v.damage; story.handle(v); }
    sim.events.length = 0;
    story.tick(i);
  }
  log.push({ region: s.region, step: story.step.id, secs: Math.round(since / 60), deaths });
  const out = { favours, rides, s, log, tally, lines, barks, saves, minutes: total / 3600, sim, story };
  sim.dispose(); setMap(null);
  return out;
}

const p0 = (st: Story) => JSON.stringify({ hero: [st.reach?.kind], marks: st.side.marks, work: st.side.work?.kind, tally: st.side.work?.tally });
