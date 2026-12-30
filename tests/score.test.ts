import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Score } from '../src/audio/score';

/** A clock that moves only when told to, and files that arrive only when told to. */
const studio = () => {
  const node = () => { const n = { gain: { value: 1, setTargetAtTime() {} }, frequency: { value: 0, setTargetAtTime() {} }, Q: { value: 0 }, type: '', buffer: null, connect: (to: unknown) => to, start() {}, stop() {} }; return n; };
  const ctx = { currentTime: 10, createBiquadFilter: node, createGain: node, createBufferSource: node, decodeAudioData: async () => ({ duration: 9 }) };
  let arrive = () => {}; const file = new Promise<void>((r) => { arrive = r; });
  vi.stubGlobal('document', { baseURI: 'http://localhost/' }); vi.stubGlobal('fetch', async () => { await file; return { ok: true, arrayBuffer: async () => new ArrayBuffer(8) }; });
  return { ctx, arrive, score: new Score(ctx as unknown as AudioContext, node() as unknown as AudioNode, node() as unknown as AudioNode) };
};
const settle = () => new Promise((r) => setTimeout(r, 0));

describe('a short phrase', () => {
  let s: ReturnType<typeof studio>; const heard = () => s.score.log.map((q) => q.name);
  beforeEach(() => { s = studio(); }); afterEach(() => { vi.unstubAllGlobals(); });

  it('is heard when it is loaded, however long the frame that asks for it takes to draw', async () => {
    s.arrive(); await s.score.load('a_amberwood');
    s.score.sting('a_amberwood'); s.ctx.currentTime += 4; await settle();
    expect(heard()).toEqual(['a_amberwood']);
  });
  it('is heard once when its file comes a little late', async () => {
    s.score.sting('a_amberwood'); s.ctx.currentTime += 1; s.arrive(); await settle();
    expect(heard()).toEqual(['a_amberwood']);
  });
  it('is left out when its file comes long after the moment', async () => {
    s.score.sting('a_amberwood'); s.ctx.currentTime += 4; s.arrive(); await settle();
    expect(heard()).toEqual([]);
  });
});
