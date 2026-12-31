import { Sim } from '../src/core/sim';
import { distXZ } from '../src/core/math';
import { mapOf } from '../src/data/regions';
import { LANTERN, MAP, setMap, type RegionId } from '../src/data/world';
import { idleIntent, type Intent } from '../src/player/player';
import { Story } from '../src/story/story';
import { BLOW, type Climb } from '../src/story/climb';
import { MOOR, type Crossing } from '../src/story/crossing';
import type { Option } from '../src/story/script';
import { freshStory, type Flame, type StoryState } from '../src/story/state';
import type { Terrain } from '../src/world/terrain';

/** Shortest dry route on a 1.25 m grid. Returns nothing when there is no way through. */
const CELL = 1.25, N = 128, idx = (v: number) => Math.min(N - 1, Math.max(0, Math.round(v / CELL) + N / 2)), pos = (i: number) => (i - N / 2) * CELL;
export function route(t: Terrain, from: { x: number; z: number }, to: { x: number; z: number }, slack = 1.6): { x: number; z: number }[] | null {
  const low = MAP?.sea?.low ?? -99, block = new Uint8Array(N * N);
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) if (Math.hypot(pos(x), pos(z)) > 76.5 || t.heightAt(pos(x), pos(z)) < low - 0.6 || t.slopeAt(pos(x), pos(z)) > 1.1) block[z * N + x] = 1;
  const solid = [...t.props.map((p) => [p.x, p.z, p.radius] as const), [LANTERN.x, LANTERN.z, 1.9] as const];
  for (const [px, pz, r] of solid) { const m = r + 0.55; for (let z = idx(pz - m); z <= idx(pz + m); z++) for (let x = idx(px - m); x <= idx(px + m); x++) if (Math.hypot(pos(x) - px, pos(z) - pz) < m) block[z * N + x] = 1; }
  const start = idx(from.z) * N + idx(from.x), prev = new Int32Array(N * N).fill(-1), q = [start]; prev[start] = start;
  let end = -1;
  for (let h = 0; h < q.length; h++) {
    const c = q[h]!, x = c % N, z = (c / N) | 0;
    if (Math.hypot(pos(x) - to.x, pos(z) - to.z) < slack) { end = c; break; }
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
      const nx = x + dx, nz = z + dz; if (nx < 0 || nz < 0 || nx >= N || nz >= N) continue;
      const k = nz * N + nx; if (prev[k] !== -1 || block[k] || dx && dz && (block[z * N + nx] || block[nz * N + x])) continue;
      prev[k] = c; q.push(k);
    }
  }
  if (end < 0) return null;
  const out = []; for (let c = end; c !== start; c = prev[c]!) out.push({ x: pos(c % N), z: pos((c / N) | 0) });
  return out.reverse();
}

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

export interface Policy { flame: (r: RegionId) => Flame; choose?: (o: Option[]) => number | undefined; jobs?: boolean; until?: (s: StoryState) => boolean; minutes?: number }
export interface Log { region: RegionId; step: string; secs: number; deaths: number }

/** A mediocre player who reads the goal, walks to the marker and presses the buttons a person would. */
export function playStory(seed: number, policy: Policy, s = freshStory()) {
  const log: Log[] = [], tally: Record<string, number> = {}, lines: string[] = [], barks: string[] = [];
  let total = 0, sim!: Sim, story!: Story, went: RegionId | null = null, saves = 0;
  const enter = (r: RegionId) => {
    sim?.dispose(); s.region = r; setMap(mapOf(r));
    sim = new Sim({ seed, told: true, lit: Story.litIn(s, r), cleared: s.camps[r], quiet: s.lanterns[r]?.now === 'blaze' });
    story = new Story(s, sim, { save: () => { saves++; }, travel: (to) => { went = to; }, bark: (_, t) => barks.push(t) });
  };
  enter(s.region);
  let path: { x: number; z: number }[] | null = null, aim = '', hold = 0, step = '', since = 0, deaths = 0, stuck = 0; const last = { x: 0, z: 0 };
  let k = 0;
  for (; k < 3600 * (policy.minutes ?? 60); k++) {
    if (policy.until?.(s)) break;
    if (went) { enter(went); went = null; path = null; aim = ''; }
    const here = `${s.region}/${story.step.id}`;
    if (here !== step) { if (step) log.push({ region: step.split('/')[0] as RegionId, step: step.split('/')[1]!, secs: Math.round(since / 60), deaths }); step = here; since = 0; deaths = 0; }
    since++;
    if (since > 3600 * 8) throw new Error(`stuck at ${here}: ${story.goal}, hero ${sim.player.pos.x.toFixed(1)},${sim.player.pos.z.toFixed(1)} marks ${JSON.stringify(story.marks)} foes ${sim.enemies.filter((e) => e.targetable && e.engaged).map((e) => `${e.def.name}@${e.pos.x.toFixed(0)},${e.pos.z.toFixed(0)}`)}`);
    if (story.film) { story.endFilm(); continue; }
    if (story.talk) {
      const t = story.talk; t.age += 1 / 60;
      if (t.age > 0.3) {
        if (t.options) {
          const q = t.options, f = q.findIndex((o) => o.act === policy.flame(s.region)), leave = q.findIndex((o) => o.act === 'none');
          const buy = q.findIndex((o) => o.act?.startsWith('buy:') && +o.label.match(/(\d+) petals/)![1]! <= s.petals);
          const c = policy.choose?.(q) ?? (f >= 0 ? f : q.some((o) => o.act?.startsWith('shop')) ? q.findIndex((o) => o.act?.startsWith('shop')) : buy >= 0 ? buy : leave >= 0 ? leave : 0);
          lines.push(`> ${q[c]!.label}`); story.advance(false, 0, c);
        } else { lines.push(`${t.who}: ${t.text}`); story.advance(true); }
      }
      continue;
    }
    total++;
    if (story.cross) { story.tick({ ...idleIntent(), ...rower(story.cross) }); continue; }
    if (story.climb) { story.tick({ ...idleIntent(), ...climber(story.climb) }); continue; }
    const p = sim.player, i: Intent = idleIntent(), act = story.step.do;
    let e = null, best = act === 'listen' || act === 'chase' ? 12 : 20;
    for (const q of sim.enemies) if (q.targetable && (q.engaged || q.camp < 0 || act === 'camps' && !sim.calm.has(q.def.id)) && !(sim.calm.has(q.def.id) && !q.engaged) && distXZ(q.pos, p.pos) < best) { best = distXZ(q.pos, p.pos); e = q; }
    const job = story.job, done = !job || s.flags[`paid:${s.region}:${story.flame}`], gate = story.place.gates.find((g) => !g.back);
    if (act === 'free' && !gate && done) break;
    const near = (l: { x: number; z: number }[]) => l.reduce((a, b) => (distXZ(b, p.pos) < distXZ(a, p.pos) ? b : a), l[0]!);
    let goal: { x: number; z: number } = near(story.marks.length ? story.marks : [LANTERN]);
    if (act === 'free' && policy.jobs && !done) goal = s.flags[`ask:${s.region}:${story.flame}`] ? goal : story.npcs.find((n) => n.id === job!.npc)!; else if (act === 'free' && gate) goal = gate;
    const sea = MAP?.sea, wet = sea && sea.high > sea.low && (goal.z > 14 || p.pos.z > 14) && !e;
    if (wet && p.pos.z < 14 && !(sim.sea < sea!.low + 0.05 && sim.tideIn > 30)) goal = { x: 2, z: 6 };
    const task = story.mission, helm = task?.helm; if (task) goal = helm ?? { x: p.pos.x, z: p.pos.z };
    if (e) goal = e.pos;
    const d = distXZ(goal, p.pos) || 1; let mx = (goal.x - p.pos.x) / d, mz = (goal.z - p.pos.z) / d;
    if ((!e || d > 6) && d > 0.5 && !(task?.kind === 'herd' && d < 4)) {
      const key = `${Math.round(goal.x / 2)},${Math.round(goal.z / 2)}`;
      if (key !== aim || k % 240 === 0) { path = route(sim.terrain, p.pos, goal, distXZ(goal, LANTERN) < 1 ? 3.3 : act === 'listen' && !e ? 4 : task?.kind === 'herd' ? 1 : 1.7); aim = key; if (!path && !e) throw new Error(`no route in ${here} from ${p.pos.x.toFixed(1)},${p.pos.z.toFixed(1)} to ${goal.x.toFixed(1)},${goal.z.toFixed(1)}`); }
      while (path?.length && distXZ(path[0]!, p.pos) < 1.1) path.shift();
      const w = path?.[0]; if (w) { const q = distXZ(w, p.pos) || 1; mx = (w.x - p.pos.x) / q; mz = (w.z - p.pos.z) / q; }
    }
    if (k % 60 === 0) { stuck = distXZ(last, p.pos) < 0.4 && d > 3.4 ? 40 : 0; last.x = p.pos.x; last.z = p.pos.z; }
    if (stuck-- > 0) [mx, mz] = [mz, -mx];
    const danger = sim.telegraphs.pool.find((m) => m.active && m.fill > 0.72 && m.contains(p.pos));
    i.camYaw = Math.atan2(mx, mz);
    if (danger && p.dodgeReady && sim.rng.next() < 0.14) { i.dodgePressed = true; mx = -mz; mz = mx; hold = 0; }
    const reach = e ? e.def.radius + 1.6 : act === 'listen' ? 4.1 : act === 'hold' ? 2 : distXZ(goal, LANTERN) < 1 ? 3 : task?.kind === 'herd' ? 0.3 : task?.kind === 'lead' ? 0.5 : task?.kind === 'bells' ? 1.2 : 1.6;
    if (d > reach) { i.moveX = mx; i.moveZ = mz; }
    if (e && d < reach + 0.5) {
      if (hold > 0) { hold--; i.attackHeld = hold > 0; } else if (e.shielded) { hold = 44; i.attackPressed = i.attackHeld = true; } else if (k % 16 === 0) i.attackPressed = true;
    } else hold = 0;
    if (e && d < 9 && k % 30 === 0) i.command = (k / 30) % 3;
    if (e && d < 6 && k % 70 === 0) i.castSlot = Math.floor(k / 70) % 4;
    i.interactPressed = k % 20 === 0 && (sim.canKindle || story.reach?.kind === 'task' && !!helm && distXZ(helm, p.pos) < 1.7 || !!story.reach && story.reach.kind !== 'task' && story.reach.kind !== 'rest' && !(story.reach.kind === 'npc' && distXZ(goal, story.reach.npc) > 3) && !e && !(story.reach.kind === 'lantern' && act !== 'choose') && !(story.reach.kind === 'gate' && !(act === 'free' && !story.reach.gate.back)) && !(story.reach.kind === 'npc' && !(act === 'talk' ? story.marks.some((m) => distXZ(m, story.reach!.kind === 'npc' ? story.reach!.npc : m) < 0.1) : act === 'free' && policy.jobs && !done)));
    sim.tick(i);
    for (const v of sim.events) { tally[v.type] = (tally[v.type] ?? 0) + 1; if (v.type === 'death') deaths++; story.handle(v); }
    sim.events.length = 0;
    story.tick(i);
  }
  log.push({ region: s.region, step: story.step.id, secs: Math.round(since / 60), deaths });
  const out = { s, log, tally, lines, barks, saves, minutes: total / 3600, sim, story };
  sim.dispose(); setMap(null);
  return out;
}
