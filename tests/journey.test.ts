// @ts-expect-error no node types in this project; the tests run in node
import { existsSync, readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import lengths from '../src/audio/score.json';
import sprite from '../src/audio/rec/sprite.json';
import { sceneMusic } from '../src/audio/score';
import { distXZ } from '../src/core/math';
import { Sim } from '../src/core/sim';
import { mapOf, placeOf } from '../src/data/regions';
import { CAMPS, LANTERN, REGION_IDS, setMap, type RegionId } from '../src/data/world';
import { idleIntent } from '../src/player/player';
import { RESTS, thought } from '../src/story/rests';
import { STEPS } from '../src/story/script';
import { Story } from '../src/story/story';
import { freshStory } from '../src/story/state';
import { initPhysics } from '../src/world/physics';

beforeAll(() => initPhysics());
const enter = (r: RegionId) => { const s = freshStory(); s.region = r; s.step[r] = STEPS[r].length - 1; s.flags.joined = true; setMap(mapOf(r)); const sim = new Sim({ seed: 3, told: true, lit: true, cleared: CAMPS.map((c) => c.id) }); return { s, sim, story: new Story(s, sim, { save: () => {}, travel: () => {} }) }; };

describe('somewhere to sit', () => {
  for (const r of REGION_IDS) it(`${r}: dry, level, clear, and out of the way`, () => {
    const { sim } = enter(r), q = RESTS[r], t = sim.terrain;
    expect(t.slopeAt(q.x, q.z)).toBeLessThan(0.35); expect(t.heightAt(q.x, q.z)).toBeGreaterThan(sim.sea + 0.5);
    for (const p of t.props) expect(distXZ(p, q)).toBeGreaterThan(p.radius + 1.5);
    for (const c of CAMPS) expect(distXZ(c, q)).toBeGreaterThan(c.radius + 8);
    for (const n of [...placeOf(r).npcs, ...placeOf(r).spots, ...placeOf(r).gates, LANTERN]) expect(distXZ(n, q)).toBeGreaterThan(5);
    sim.dispose(); setMap(null);
  });
  it('heals, says something new each time, and lasts until you get up', () => {
    const { s, sim, story } = enter('amberwood'), q = RESTS.amberwood, p = sim.player; const heard: string[] = [];
    for (let visit = 0; visit < 4; visit++) {
      p.spawn(q.x + 1, q.z, 0); p.hp = 5; for (let k = 0; k < 20 && !story.talk; k++) for (let n = 0; n < 10; n++) { const i = idleIntent(); i.interactPressed = n === 5; sim.tick(i); story.tick(i); }
      expect(story.resting).toBe(true); expect(p.hp).toBe(p.maxHp);
      for (let k = 0; k < 9 && story.talk && story.talk.secs !== Infinity; k++) { if (story.talk.text) heard.push(story.talk.text); story.next(); }
      expect(story.talk?.secs).toBe(Infinity); story.next(); expect(story.talk).toBeNull(); expect(story.resting).toBe(false);
    }
    expect(heard.length).toBeGreaterThan(1); expect(new Set(heard).size).toBe(heard.length); expect(thought(s, 'amberwood')).toBeNull();
    sim.dispose(); setMap(null);
  });
});

describe('sound', () => {
  it('has a file for every piece, and the page asks for nothing else', () => {
    for (const n of Object.keys(lengths)) expect(existsSync(`public/sound/${n}.mp3`), n).toBe(true);
    for (const r of REGION_IDS) { expect(lengths).toHaveProperty(`a_${r}`); const [b, l, f] = (['bed', 'lead', 'fight'] as const).map((k) => lengths[`${r}-${k}`]); expect(l).toBe(b); expect(f).toBe(b); }
    for (const m of readFileSync('src/audio/audio.ts', 'utf8').matchAll(/'(amb-\w+)'/g)) expect(existsSync(`public/sound/${m[1]}.mp3`), m[1]).toBe(true);
  });
  it('scores only scenes that exist', () => {
    let n = 0; for (const r of REGION_IDS) for (const q of STEPS[r]) if (sceneMusic(r, q.id)) n++;
    expect(n).toBe([...readFileSync('src/audio/score.ts', 'utf8').matchAll(/'\w+:\w+': '/g)].length);
  });
  it('makes no sound with an oscillator', () => { for (const f of ['audio', 'score', 'recordings']) expect(readFileSync(`src/audio/${f}.ts`, 'utf8')).not.toMatch(/createOscillator|createBufferSource\(\)[^;]*noise/i); expect(sprite.ring.length).toBe(4); });
});
