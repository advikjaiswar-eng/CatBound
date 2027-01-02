import { Sim } from '../src/core/sim';
import { Rng } from '../src/core/math';
import { distXZ, yawOf, angleDelta } from '../src/core/math';
import { CAMPS, setMap } from '../src/data/world';
import { GROUP } from '../src/data/troupe';
import { idleIntent } from '../src/player/player';
import type { Answer } from '../src/data/enemies';

/** Who is playing. `late` seconds to see a warning, `wobble` either side of the right moment, `miss` is how often they do nothing at all. */
export interface Style { late: number; wobble: number; miss: number; answers: boolean; mash?: boolean; heals?: boolean; parryMash?: boolean; flees?: boolean }
export const STYLES = {
  ordinary: { late: 0.25, wobble: 0.07, miss: 0.2, answers: true, heals: true },
  slow: { late: 0.35, wobble: 0.1, miss: 0.35, answers: true, heals: true },
  sharp: { late: 0.2, wobble: 0.03, miss: 0.04, answers: true, heals: true },
  masher: { late: 0.25, wobble: 0, miss: 1, answers: false, mash: true },
  parryMasher: { late: 0.25, wobble: 0, miss: 1, answers: false, parryMash: true },
} satisfies Record<string, Style>;
/** How long before the blow each answer wants to be pressed. */
const WHEN: Record<Answer, number> = { parry: 0.11, jump: 0.28, dodge: 0.2 };

/** The Kettle Rise group against somebody with no upgrades. */
export function bout(seed: number, style: Style, opts: { secs?: number; weapon?: 'sword' | 'claws' | 'hammer' | 'staff'; each?: (s: Sim) => void } = {}) {
  setMap(null); const sim = new Sim({ seed, empty: true }), c = CAMPS.find((q) => q.id === 'kettle')!, k = CAMPS.indexOf(c), rng = new Rng(seed * 7 + 3), p = sim.player;
  for (const s of c.spawns) sim.spawn(s, c.x, c.z, k); p.carry(c.x, c.z - 14); if (opts.weapon) p.setWeapon(opts.weapon); p.mana = 60; if (style.heals) p.loadout[3] = 'purr';
  const plan = new Map<number, { at: number; do: Answer | 'none'; seen: number }>(), log = { most: 0, near: Infinity, unseen: 0, calls: 0, parries: 0, sharp: 0, guards: 0, hurt: 0, dodged: 0, blind: 0, by: {} as Record<string, number>, used: {} as Record<string, number>, rage: 0, panic: 0, lost: 0, heals: 0, warn: Infinity };
  const calledAt = new Map<number, number>(), landed: number[] = []; let hold = 0, tick = 0, hp = p.hp;
  for (; tick < 60 * (opts.secs ?? 180); tick++) {
    const i = idleIntent(), foes = sim.enemies.filter((e) => e.targetable && !e.buried); if (!sim.enemies.some((e) => e.targetable) || !p.alive) break;
    const order = ['puffspitter', 'dartmoth', 'snagmole', 'kettleback'], near = foes.slice().sort((a, b) => distXZ(a.pos, p.pos) - distXZ(b.pos, p.pos) + (order.indexOf(a.def.id) - order.indexOf(b.def.id)) * 0.6)[0];
    i.camYaw = near ? yawOf(near.pos.x - p.pos.x, near.pos.z - p.pos.z) : sim.camYaw;
    let acted = false;
    for (const m of sim.telegraphs.pool) {
      if (!m.active || m.tone !== 'danger') continue; let q = plan.get(m.id);
      if (!q) { const quick = m.t + style.late; q = { at: Math.max(quick, m.duration - WHEN[m.answer ?? 'dodge'] + (rng.next() * 2 - 1) * style.wobble), do: style.answers && rng.next() >= style.miss ? m.answer ?? 'dodge' : 'none', seen: tick }; plan.set(m.id, q); }
      if (q.do === 'none' || m.t < q.at || !m.contains(p.pos)) continue; acted = true; q.at = Infinity;
      if (q.do === 'parry') i.parryPressed = true; else if (q.do === 'jump') i.jumpPressed = true; else { i.dodgePressed = true; const a = yawOf(p.pos.x - m.pos.x, p.pos.z - m.pos.z) + 0.6; i.moveX = Math.sin(a); i.moveZ = Math.cos(a); }
    }
    if (style.parryMash && tick % 12 === 0) { i.parryPressed = true; acted = true; }
    const soon = style.answers && sim.telegraphs.pool.some((m) => m.active && m.tone === 'danger' && m.t > style.late && m.left < 0.55 && m.contains(p.pos) && plan.get(m.id)?.do !== 'none');
    if (!acted && near) {
      const d = distXZ(near.pos, p.pos), dx = (near.pos.x - p.pos.x) / d, dz = (near.pos.z - p.pos.z) / d;
      if (style.heals && p.hp < 45 && p.mana >= p.cost('purr') && sim.magic.cooldown.purr <= 0 && !soon) { const s = p.loadout.indexOf('purr'); if (s >= 0) { i.castSlot = s; log.heals++; } }
      else if (d > near.def.radius + 1.5 && !soon) { i.moveX = dx; i.moveZ = dz; hold = 0; }
      else if (!soon || style.mash) { if (hold > 0) { hold--; i.attackHeld = hold > 0; } else if (near.shielded && !style.mash && Math.abs(angleDelta(near.yaw, yawOf(-dx, -dz))) < 1.2) { hold = 44; i.attackPressed = i.attackHeld = true; } else if (tick % 14 === 0) i.attackPressed = true; }
    }
    sim.tick(i); opts.each?.(sim);
    log.most = Math.max(log.most, sim.director.busy);
    for (const e of sim.events) {
      if (e.type === 'telegraph') { const f = sim.enemies[e.enemy]!; if (!f.troupe) continue; const id = `${f.def.id}:${f.move!.id}`; if (f.step === 0) log.used[id] = (log.used[id] ?? 0) + 1; log.warn = Math.min(log.warn, f.atk.telegraph);
        if (f.step === 0 && !f.buried && Math.abs(angleDelta(i.camYaw, yawOf(f.pos.x - p.pos.x, f.pos.z - p.pos.z))) > GROUP.side + 0.05 && tick - (calledAt.get(e.enemy) ?? -1e9) > 200) log.unseen++; }
      else if (e.type === 'call') { log.calls++; calledAt.set(e.enemy, tick); } else if (e.type === 'parry') { log.parries++; if (e.sharp) log.sharp++; } else if (e.type === 'guard') log.guards++; else if (e.type === 'perfectDodge') log.dodged++;
      else if (e.type === 'hurt') { log.hurt++; } else if (e.type === 'rage' || e.type === 'panic' || e.type === 'lost') log[e.type]++;
      if (e.type === 'impact' || e.type === 'parry') landed.push(sim.director.clock);
    }
    sim.events.length = 0; hp = p.hp;
  }
  for (let n = 1; n < landed.length; n++) log.near = Math.min(log.near, landed[n]! - landed[n - 1]!);
  const left = sim.enemies.filter((e) => e.targetable).length; sim.dispose();
  return { won: !left && hp > 0, hp, secs: tick / 60, left, ...log };
}
