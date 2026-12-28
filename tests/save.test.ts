import { expect, it } from 'vitest';
import { DEFAULT_BINDINGS } from '../src/data/bindings';
import { rebind, stick } from '../src/input/input';
import { freshSave, parseSave } from '../src/save/save';

it('round-trips and survives damaged data', () => {
  const s = freshSave(); s.settings.shake = 0.3; s.bindings.jump.kb = 'KeyX'; s.progress.lanternLit = true;
  expect(parseSave(JSON.stringify(s))).toEqual(s);
  for (const bad of [null, '', '{', '[]', 'null', '{"version":9}', '{"version":1,"settings":{"shake":"x","master":99},"bindings":{"jump":{"kb":5,"pad":"zz"}}}']) {
    const r = parseSave(bad);
    expect(r.bindings).toEqual(DEFAULT_BINDINGS); expect(r.settings.shake).toBe(1); expect(r.settings.master).toBeLessThanOrEqual(1);
  }
});
it('rebinding onto a used key swaps, so nothing is left unbound', () => {
  const b = freshSave().bindings; rebind(b, 'jump', 'KeyC');
  expect(b.jump.kb).toBe('KeyC'); expect(b.interact.kb).toBe('Space');
  rebind(b, 'jump', 'Pad2'); expect(b.jump.pad).toBe('Pad2'); expect(b.attack.pad).toBe('Pad0'); expect(b.jump.kb).toBe('KeyC');
});
it('stick deadzone is radial and reaches full tilt', () => {
  expect(stick(0.1, 0.1)).toEqual([0, 0]); expect(Math.hypot(...stick(0.7, 0.7))).toBeCloseTo(1, 5);
});
