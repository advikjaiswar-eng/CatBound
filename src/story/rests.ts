import type { RegionId } from '../data/world';
import { beside, has } from './script';
import type { Beat, Who } from './script';
import type { StoryState } from './state';

/** One place in each region with a cushion, a cup and a view. Nothing happens there. That is what it is for. */
export interface Rest { x: number; z: number; /** The way you face. */ yaw: number; name: string }
export const RESTS: Record<RegionId, Rest> = {
  meadow: { x: -22, z: -30, yaw: 0.63, name: 'Tansy\'s Cushion' }, amberwood: { x: 30, z: -24, yaw: -1.83, name: 'Above the Plums' }, hollows: { x: -26, z: 0, yaw: 1.71, name: 'The Quiet Root' },
  lowtide: { x: -16, z: -4, yaw: 0, name: 'The Dry Bit' }, harbour: { x: -4, z: 22, yaw: 0.9, name: 'The Far End' },
};
interface Thought { id: string; who: Who; text: string; then?: string; when?: (s: StoryState) => boolean }
const with_ = (s: StoryState) => beside(s), alone = (s: StoryState) => !with_(s), lit = (r: RegionId, f?: 'blaze' | 'ember') => (s: StoryState) => with_(s) && !!s.lanterns[r] && (!f || s.lanterns[r]!.now === f);
/** Said once each, in this order, as soon as they are true. After that it is only the view. */
const THOUGHTS: Record<RegionId, readonly Thought[]> = {
  meadow: [
    { id: 'm1', who: '*', text: 'One cushion, one cup, and the whole meadow. Somebody comes here to be by themselves.', when: alone },
    { id: 'm2', who: '*', text: 'The cup has a chip in it, about the size of a small tooth.', when: alone },
    { id: 'm3', who: 'flicker', text: 'I counted nine hills. Then one of them was a sheep.', when: with_ },
    { id: 'm4', who: 'flicker', text: 'It\'s very bright. No, I like it.', then: 'I\'ve got dust in my eyes. It\'s my own dust.', when: lit('meadow', 'blaze') },
    { id: 'm5', who: 'flicker', text: 'That\'s the first star I\'ve looked at from underneath.', then: 'It\'s a lot further up than I\'ve been telling people.', when: lit('meadow', 'ember') },
  ],
  amberwood: [
    { id: 'a1', who: '*', text: 'Plums, hot iron, and somebody humming two streets away.', when: alone },
    { id: 'a2', who: 'flicker', text: 'Mrs Quince saw me take the jam, you know.', then: 'She turned round ever so slowly. So I\'d have time.', when: with_ },
    { id: 'a3', who: 'flicker', text: 'Marrow puts two bowls out. Have you noticed?', then: 'He only fills one.', when: lit('amberwood') },
  ],
  hollows: [
    { id: 'h1', who: 'flicker', text: 'Say something. No, don\'t. It\'ll keep it.', when: with_ },
    { id: 'h2', who: 'flicker', text: 'I had a tree when I was small. I told it everything.', then: 'I wonder who\'s standing next to it now.', when: with_ },
    { id: 'h3', who: 'flicker', text: 'Ros said the dark was only hungry.', then: 'I keep thinking about that when I\'m eating.', when: lit('hollows') },
  ],
  lowtide: [
    { id: 'l1', who: 'flicker', text: 'It goes all the way out, and then it comes back. Nobody even asks it to.', when: with_ },
    { id: 'l2', who: 'flicker', text: 'Can you swim? I can float.', then: 'It\'s not the same. It\'s not on purpose.', when: with_ },
    { id: 'l3', who: 'flicker', text: 'Two kinds of handwriting in that book. One of them put little tails on the sevens.', then: 'I know somebody who does that.', when: (s) => lit('lowtide')(s) && has(s, 'answered') },
  ],
  harbour: [
    { id: 'b1', who: 'flicker', text: 'If they\'re all going to shout, I wish they\'d do it one at a time.', then: 'I can\'t hear what any of them are frightened of.', when: with_ },
    { id: 'b2', who: 'flicker', text: 'I could have gone with them. I did think about it.', then: 'Then I thought, who\'d carry your jam?', when: (s) => has(s, 'ship-gone') },
    { id: 'b3', who: 'flicker', text: 'Somebody used to hum me that. What the bells do.', then: 'Up, and then halfway home again.', when: (s) => has(s, 'answered') },
  ],
};
/** What gets said this time, if there is anything left to say. */
export const thought = (s: StoryState, r: RegionId) => THOUGHTS[r].find((t) => !has(s, `rest-${t.id}`) && (!t.when || t.when(s))) ?? null;

export function sit(s: StoryState, r: RegionId): Beat[] {
  const q = RESTS[r], sx = Math.sin(q.yaw), sz = Math.cos(q.yaw), at = (f: number, right: number): [number, number] => [q.x + sx * f - sz * right, q.z + sz * f + sx * right], [ax, az] = at(-3.1, 1.5), [lx, lz] = at(9, -0.6), [bx, bz] = at(-7.2, 2.6), [mx, mz] = at(14, -1);
  const near = [ax, 1.25, az, lx, 1.0, lz, sx * 0.05, 0.015, sz * 0.05, 46] as const, far = [bx, 2.7, bz, mx, 1.6, mz, -sx * 0.06, 0.05, -sz * 0.06, 50] as const, t = thought(s, r);
  const said: Beat[] = t ? [[t.who, t.text, { cam: near, hero: 'sit', do: 'look' }], ...(t.then ? [[t.who, t.then, { cam: near, hero: 'sit', do: 'down' }] as Beat] : []), { act: `rest-${t.id}` }] : [];
  return [{ show: { cam: near, hero: 'sit', secs: 3.4, sfx: 'cloth' } }, ...said, { show: { cam: far, hero: 'sit', secs: Infinity } }];
}
