import type { SpellId } from '../data/spells';
import { WEAPON_IDS, type WeaponId } from '../data/weapons';
import { angleDelta, approachAngle, clamp, Rng, v3, yawOf, type V3 } from '../core/math';
import { ARMS, type Arm } from './arms';
import { Body } from './body';
import type { Mood } from './director';
import { Feet } from './feet';
import { KEEPER, ringAt, type Answer, type Blow, type Name } from './keeper';
import { mix, onBlade, REST, sample, set, toPost, type Pose, type Track } from './pose';
import { EFFECT, MANA, POWER_IDS, POWERS, TRICK_IDS, TRICKS, VEIL, type Trick } from './powers';
import { Keeper } from './snuffer';
import { Ending, type Moment } from './ending';
import { NOBODY, type AshMoment, type Past } from './ash';
import { Vigil, type Light, type VigilMoment } from './vigil';
import { Entrance } from './entrance';
import { Summit, Woken, type Opening } from './summit';
import { Tale } from './tale';
import { DASH, DEAD, dodgeTrack, DRINK, HURT, JUMP, slipTrack, WICK, type Bolt, type Hit, type Kind, type Swing } from './wick';

export { Keeper };

export type Act = 'attack' | 'parry' | 'dodge' | 'jump' | 'heavy' | 'mark' | 'drink' | SpellId | Trick | WeaponId | 'swap';
export interface Cmd {
  /** Where to go, in the world, up to 1 long. */ x: number; z: number; press: readonly Act[]; /** Frames ago a parry was really pressed or let go, for a player whose screen runs behind. */ ago?: number;
  /** What is being kept down. Left out, every press is a tap. */ hold?: readonly Act[]; /** Left or right on the screen, for choosing between two things. */ side?: number;
}
/** `sharp` and `clean` are both parries: the first is the last few frames before contact, the second only just in time. */
export type Ruling = 'sharp' | 'clean' | 'guard' | 'hit' | 'dodged' | 'jumped';
export { parried } from './wick';
/** Why he is standing there helpless: frozen, blinded, or off his feet. */
export type Held = 'ice' | 'dust' | 'trip';
export type DuelEvent =
  | { type: 'swing'; n: number; kind: Kind; arm: WeaponId } | { type: 'cut'; at: V3; damage: number; n: number; heavy: boolean; kind: Kind; arm: WeaponId; crit: boolean; /** Something thrown, and not the weapon in his hand. */ shot: boolean }
  | { type: 'parry' } | { type: 'miss' } | { type: 'dodge' } | { type: 'jump' } | { type: 'land' } | { type: 'step'; who: 'wick' | 'keeper'; run: boolean }
  /** What one of his blows came to. `early` is frames between the press and the blow, or null if there was no press. */
  | { type: 'blow'; ruling: Ruling; early: number | null; at: V3; n: number; /** It ends the whole string, and leaves him open. */ last: boolean; many: boolean; attack: Name; damage: number; answer: Answer; ring: boolean; /** Sparks it took with it. */ stole: number; /** Off a parry that was held back and let go. */ loosed: boolean }
  | { type: 'late'; by: number } | { type: 'wind'; attack: Name; /** Straight out of the last move. */ on: boolean } | { type: 'heave'; attack: Name; n: number } | { type: 'floor'; at: V3; attack: Name }
  | { type: 'ring'; at: V3 } | { type: 'leap' } | { type: 'mood'; mood: Mood } | { type: 'scrape'; at: V3; hard: boolean }
  | { type: 'reel'; /** The longer one. */ broken: boolean } | { type: 'dead' } | { type: 'won' } | { type: 'begin' }
  | { type: 'charged' } | { type: 'brace' } | { type: 'loose' } | { type: 'drink' } | { type: 'gulp'; heal: number } | { type: 'swap'; arm: WeaponId }
  | { type: 'mark' } | { type: 'waxed'; at: V3; sparks: number } | { type: 'pop'; at: V3; damage: number } | { type: 'slip' } | { type: 'quake'; by: 'hammer' | 'star'; at: V3; radius: number } | { type: 'bolt'; at: V3; big: boolean }
  | { type: 'cast'; spell: SpellId } | { type: 'spell'; spell: SpellId; at: V3; yaw: number } | { type: 'fail'; act: Act; why: 'mana' | 'wait' | 'sparks' | 'far' | 'empty' | 'air' | 'full' } | { type: 'purrStop'; broken: boolean }
  | { type: 'singe'; by: SpellId | 'burn' | 'storm'; at: V3; damage: number } | { type: 'zap'; from: V3; to: V3 } | { type: 'fire' } | { type: 'held'; why: Held; frames: number } | { type: 'free'; why: Held; shattered: boolean; at: V3 }
  | { type: 'trick'; trick: Trick; at: V3 } | { type: 'decoy'; at: V3; yaw: number }
  /** The first meeting. */
  | { type: 'say'; who: 'him' | 'moth'; text: string } | { type: 'pin' } | { type: 'knock'; at: V3; /** Which third of the candles it lights. Only at the summit. */ ring?: number } | { type: 'save' } | { type: 'kindle'; at: V3 } | { type: 'lantern' } | { type: 'wake' }
  /** The entrance: all is quiet, two candles go out, the pole goes round, and it is over. */
  | { type: 'hush' } | { type: 'puff'; n: number } | { type: 'whirl' } | { type: 'crater'; at: V3 } | { type: 'entered'; skipped: boolean }
  /** The summit: he is up there, a letter of his name (or all of it, at -1), and iron on stone. */ | { type: 'summit' } | { type: 'name'; n: number } | { type: 'clang'; at: V3 } | { type: 'shower'; at: V3 }
  /** How he dies, one moment at a time. */ | { type: 'end'; what: Moment; n: number; at: V3 }
  /** What happens at the lamp after that, on the mountain. */ | { type: 'vigil'; what: VigilMoment; n: number; at: V3 } | { type: 'ash'; what: AshMoment; n: number };

const A = v3(), B = v3(), tmp: Pose = { ...REST };
/** Fills in a pose for a part of a frame. */
export type Posed = (out: Pose, f: number) => unknown;
const ARENA = 9;
const inside = (h: Hit, f: number) => f >= h.on[0] && f <= h.on[1];
const isPower = (a: Act): a is SpellId => (POWER_IDS as readonly string[]).includes(a), isTrick = (a: Act): a is Trick => (TRICK_IDS as readonly string[]).includes(a), isArm = (a: Act): a is WeaponId => (WEAPON_IDS as readonly string[]).includes(a);
const none = () => Object.fromEntries([...POWER_IDS, ...TRICK_IDS, 'mark'].map((k) => [k, 0])) as Record<SpellId | Trick | 'mark', number>;

type WickState = 'move' | 'attack' | 'parry' | 'deflect' | 'block' | 'dodge' | 'jump' | 'hurt' | 'dead' | 'drink' | 'mark' | 'slip' | 'cast' | 'pounce' | /** The story has him. */ 'scene';
export class Wick extends Body {
  readonly feet = new Feet({ side: 0.1, stride: [0.9, 2.15], ground: [0.6, 0.34], lift: 0.17, reach: 0.44, top: WICK.run, quick: 5 });
  state: WickState = 'move'; /** Frames into it. */ f = 0; /** What is in his paws. It stays the same from one fight to the next. */ arm: Arm = ARMS.sword; private want: WeaponId | null = null;
  move: Swing = ARMS.sword.light[0]!; n = 0; private next = 0; private track: Track[] = ARMS.sword.parry[0]!; /** Hits of this swing that are over. */ private spent = 0; /** Frames this heavy swing has been held back. */ charge = 0;
  /** The newest press, and how long ago. */ held: Act | null = null; age = 0; private keeps: readonly Act[] = [];
  /** Which side the blade goes to next. */ side: 0 | 1 = 0; tier = 0; private missed = -999; get missedAt() { return this.missed; } /** The frame the weapon really came up for the newest parry. A press that starts nothing never moves this. */ raised = -999; /** How long ago the newest parry press really was. */ private ago = 0; private guarded = -999; private judged = true; sparks = 0;
  /** The parry button is still down, and the blade is still up. */ braced = false; /** This parry was held back and let go. */ loosed = false; private sharpAt = -999;
  /** Health that comes back if nothing else lands. */ frayed = 0; private frayT = 0;
  mana: number = MANA.start; cups: number = WICK.drink.cups; readonly cool = none(); /** Frames of purring left. */ purr = 0; /** Frames left in which a dodge leaves the dust cat behind. */ veil = 0; private spell: SpellId = 'purr'; /** Chance of a critical hit saved up by scratching. */ luck = 0;
  lock = true; private dx = 0; private dz = 0; private pushX = 0; private pushZ = 0; private goal = 0; /** What is left of the step into this swing. */ private reach = 0; private far = 0; private turn = 0; private flight = 1; /** Frames he has been running. */ private fast = 0;
  constructor() { super(ARMS.sword.ready); this.hp = WICK.hp; }

  reset(x: number, z: number, yaw: number) {
    this.place(x, z, yaw); this.state = 'move'; this.f = 0; this.hp = WICK.hp; this.frayed = 0; this.held = null; this.tier = 0; this.missed = this.raised = this.guarded = this.sharpAt = -999; this.sparks = 0; this.next = 0; this.pushX = this.pushZ = 0; this.judged = true;
    this.braced = this.loosed = false; this.mana = MANA.start; this.cups = WICK.drink.cups; Object.assign(this.cool, none()); this.purr = this.veil = this.luck = this.fast = this.charge = 0; this.want = null;
  }

  get window() { return this.loosed ? Math.min(WICK.hold.window, WICK.parry.windows[this.tier]!) : WICK.parry.windows[this.tier]!; }
  /** Nothing at all can touch him: round, through or past. */
  get gone() { return (this.state === 'mark' && this.f >= WICK.mark.safe[0] && this.f <= WICK.mark.safe[1]) || (this.state === 'slip' && this.f >= WICK.slip.safe[0] && this.f <= WICK.slip.safe[1]) || this.state === 'pounce'; }
  get safe() { return this.gone || (this.state === 'dodge' && this.f >= WICK.dodge.safe[0] && this.f <= WICK.dodge.safe[1]); }
  get striking() { return this.state === 'attack' && this.move.hits.some((h) => !h.shot && inside(h, this.f)); }
  /** The heavy swing is all the way back. */
  get full() { return this.charge >= WICK.charge.full; }
  /** Off a sharp parry, there is still time to choose. */
  choosing(d: Duel) { return this.state === 'deflect' && d.t - this.sharpAt <= WICK.choose; }

  /** May this begin right now? */
  can(a: Act): boolean {
    const f = this.f + 1, last = this.move.hits.at(-1)!.on[1], swings = a === 'attack' || a === 'heavy', calm = swings || a === 'drink' || isPower(a);
    switch (this.state) {
      case 'move': case 'deflect': return true;
      case 'attack': return this.move.kind === 'riposte' ? f >= this.move.next : swings ? f >= this.move.next : calm ? f > last : this.move.kind !== 'vault' && !this.move.hits.some((h) => inside(h, f)) || f > last + 4;
      case 'parry': return !this.braced && f > WICK.parry.recover;
      case 'block': return f >= (calm ? WICK.block.attack : WICK.block.act);
      case 'dodge': return f >= (a === 'dodge' ? WICK.dodge.total : a === 'parry' || a === 'jump' ? WICK.dodge[a] : a === 'attack' ? WICK.dodge.slash : WICK.dodge.attack);
      case 'jump': return f >= WICK.jump.act || (a === 'attack' && f >= WICK.stab[0] && f <= WICK.stab[1]);
      case 'mark': return f >= WICK.mark.act;
      case 'slip': return f >= WICK.slip.act;
      // Anything quick gets him out of a spell before it goes off, and that costs nothing.
      case 'cast': return calm || a === 'mark' ? f > POWERS[this.spell].cast + 5 : true;
      case 'hurt': return f >= (calm ? WICK.hurt.total : WICK.hurt.act);
      case 'pounce': case 'drink': case 'dead': case 'scene': return false;
    }
  }

  /** Back on his feet, easing out of whatever the last pose was. */
  private walk() { this.state = 'move'; this.f = 0; }
  private enter(s: WickState, t: Track[]) { set(this.from, this.pose); this.state = s; this.f = 0; this.track = t; this.stop = 0; this.braced = this.loosed = false; }

  /** The story moves him, for this many frames. */
  play(t: Track[], frames: number) { this.enter('scene', t); this.sceneFor = frames; this.held = null; this.judged = true; this.vx = this.vz = this.pushX = this.pushZ = 0; } private sceneFor = 0; /** Off the floor, while the story has him. */ high = 0;
  stand() { if (this.state === 'scene') { set(this.from, this.pose); this.walk(); } } face(yaw: number) { this.yaw = yaw; }

  tick(d: Duel, c: Cmd) {
    this.keep(); this.keeps = c.hold ?? []; for (const k in this.cool) { const q = k as keyof typeof this.cool; if (this.cool[q] > 0) this.cool[q]--; }
    if (this.veil > 0) this.veil--; if (this.purr > 0 && this.state !== 'dead') { this.hp = Math.min(WICK.hp, this.hp + EFFECT.purr.heal / EFFECT.purr.time); if (--this.purr === 0) d.emit({ type: 'purrStop', broken: false }); }
    for (const a of c.press) {
      if (isArm(a) || a === 'swap') { this.want = a === 'swap' ? WEAPON_IDS[(WEAPON_IDS.indexOf(this.want ?? this.arm.id) + 1) % WEAPON_IDS.length]! : a; continue; }
      if (isTrick(a)) { this.trick(d, a); continue; }
      if (a === 'parry') { this.ago = c.ago ?? 0; if (d.late(this.ago) <= WICK.parry.late) continue; } this.held = a; this.age = 0;
    }
    if (this.want && this.free) { if (this.want !== this.arm.id) { this.arm = ARMS[this.want]; this.next = 0; this.until = 0; this.luck = 0; if (this.state !== 'move') this.walk(); d.emit({ type: 'swap', arm: this.want }); } this.want = null; }
    // Being held by a blow never costs a press: anything legal lets go of it at once.
    if (this.held && this.can(this.held)) this.begin(d, this.held, c);
    else if (this.held && ++this.age > WICK.buffer) this.held = null;
    if (this.stop > 0) { this.stop--; return; }
    this.f++;
    const foe = d.keeper, to = yawOf(foe.x - this.x, foe.z - this.z), far = Math.hypot(foe.x - this.x, foe.z - this.z), locked = this.lock && foe.standing, m = Math.hypot(c.x, c.z);
    let mx = 0, mz = 0; if (this.state !== 'jump' && this.state !== 'pounce' && !(this.state === 'attack' && this.move.kind === 'vault') && this.y > 0) this.y = Math.max(0, this.y - 0.13); if (this.state === 'scene' && this.high > 0) this.y = this.high;
    if (this.state === 'attack' && this.f >= this.move.walk && m > 0.3) this.walk();
    if ((this.state === 'parry' && this.f > WICK.parry.guard || this.state === 'deflect' && this.f > 6 || this.state === 'dodge' && this.f >= WICK.dodge.walk || this.state === 'jump' && this.f >= WICK.jump.act + 2 || this.state === 'block' && this.f >= WICK.block.attack || this.state === 'slip' && this.f >= WICK.slip.act + 2 || this.state === 'mark' && this.f >= WICK.mark.act + 2 || this.state === 'cast' && this.f > POWERS[this.spell].cast + 8) && m > 0.3) this.walk();
    switch (this.state) {
      case 'move': {
        const top = (locked ? WICK.walk : WICK.run) / 60, want = m > 0.05 ? top : 0, rate = (m > 0.05 ? top / WICK.gather : top / WICK.stop);
        const wx = c.x * want, wz = c.z * want, ex = wx - this.vx, ez = wz - this.vz, e = Math.hypot(ex, ez), k = e > rate ? rate / e : 1;
        this.vx += ex * k; this.vz += ez * k; mx = this.vx; mz = this.vz; this.fast = Math.hypot(mx, mz) * 60 >= WICK.rush.speed && Math.abs(angleDelta(yawOf(mx, mz), to)) < 1 ? this.fast + 1 : 0;
        if (locked) this.yaw = approachAngle(this.yaw, to, 0.24); else if (m > 0.1) this.yaw = approachAngle(this.yaw, yawOf(c.x, c.z), 0.32);
        break;
      }
      case 'attack': {
        this.vx = this.vz = 0; const a = this.move;
        // Held back: the pose waits, the clock on it does not, and he keeps turning to you.
        if (a.at && this.f === a.at + 1 && this.keeps.includes('heavy') && this.charge < WICK.charge.most) { this.f--; if (++this.charge === WICK.charge.full) d.emit({ type: 'charged' }); if (locked) this.goal = to; }
        if (a.kind === 'vault') { const v = WICK.vault, s = (this.f - v.up) / v.air; if (s > 0 && s <= 1) { mx = this.dx; mz = this.dz; this.y = v.high * 4 * s * (1 - s); if (s === 1) { this.y = 0; d.emit({ type: 'land' }); } } if (locked && this.f > v.up + v.air / 2) this.yaw = approachAngle(this.yaw, to, 0.3); }
        else if (this.f < a.on[0]) {
          this.yaw = approachAngle(this.yaw, this.goal, 0.24);
          // Close the gap with a step, and stop short of standing on their toes.
          const near = Math.abs(angleDelta(this.yaw, to)) < 1.1, gap = Math.min(this.reach, near ? Math.max(0, far - (this.arm.near || 2)) : 0.25), left = a.on[0] - this.f, s = Math.min(gap, 0.24 * left) / left; this.reach -= s;
          mx = Math.sin(this.yaw) * s; mz = Math.cos(this.yaw) * s;
        }
        if (this.f >= a.total) this.walk();
        break;
      }
      case 'dodge': { const t = WICK.dodge, s = this.f <= 16 ? (t.far / 16) * 1.45 * (1 - 0.62 * (this.f / 16)) : 0; mx = this.dx * s; mz = this.dz * s; this.vx = this.vz = 0; if (locked) this.yaw = approachAngle(this.yaw, to, 0.12); if (this.f >= t.total) this.walk(); break; }
      case 'jump': {
        const j = WICK.jump, s = (this.f - j.up) / j.air, was = this.y; this.y = s > 0 && s < 1 ? 4 * j.high * s * (1 - s) : 0; if (was > 0 && this.y === 0) d.emit({ type: 'land' });
        if (this.y > 0) { mx = this.dx; mz = this.dz; } this.vx = mx; this.vz = mz; if (locked) this.yaw = approachAngle(this.yaw, to, 0.2); if (this.f >= j.total) this.walk(); break;
      }
      case 'parry': this.vx *= 0.5; this.vz *= 0.5; mx = this.vx; mz = this.vz; if (locked) this.yaw = approachAngle(this.yaw, to, 0.3);
        if (!this.judged && !this.braced && d.t - this.raised > this.window) { if (!this.loosed && this.keeps.includes('parry')) { this.braced = true; d.emit({ type: 'brace' }); } else { this.judged = true; if (this.spared) this.missed = -999; else { this.missed = d.t; d.emit({ type: 'miss' }); } } }
        // Kept down: the blade stays up. Let go of it after long enough, and everything he has goes into it.
        if (this.braced) { this.f = 9; const kept = d.t - this.raised - (c.ago ?? 0); if (!this.keeps.includes('parry') || kept > WICK.hold.most) { this.braced = false; if (kept >= WICK.hold.need && kept <= WICK.hold.most) { this.enter('parry', this.arm.loose[this.side]!); this.loosed = true; this.judged = false; this.raised = d.t - (c.ago ?? 0); this.f = 1; d.emit({ type: 'loose' }); } else { this.judged = true; this.missed = d.t; d.emit({ type: 'miss' }); } } }
        if (this.f >= WICK.parry.total) this.walk(); break;
      case 'deflect': this.vx = this.vz = 0; if (locked) this.yaw = approachAngle(this.yaw, to, 0.2); if (this.f >= 26) this.walk(); break;
      case 'block': this.vx = this.vz = 0; if (this.f >= WICK.block.total) this.walk(); break;
      case 'hurt': this.vx = this.vz = 0; if (this.f >= WICK.hurt.total) this.walk(); break;
      case 'drink': { const q = WICK.drink, v = q.drift / 60; this.vx = this.vz = 0; mx = c.x * v; mz = c.z * v; if (locked) this.yaw = approachAngle(this.yaw, to, 0.08); if (this.f === q.gulp) { this.cups--; const was = this.hp; this.hp = Math.min(WICK.hp, this.hp + q.heal); d.emit({ type: 'gulp', heal: this.hp - was }); } if (this.f >= q.total) this.walk(); break; }
      case 'mark': {
        const q = WICK.mark, n = q.go[1] - q.go[0] + 1; this.vx = this.vz = 0; if (this.f < q.go[0]) this.yaw = approachAngle(this.yaw, to, 0.4); if (this.f >= q.go[0] && this.f <= q.go[1]) { mx = (this.dx * this.far) / n; mz = (this.dz * this.far) / n; }
        if (this.f === q.plant && foe.standing) foe.waxed(d, this.flight); if (this.f > q.go[1] && locked) this.yaw = approachAngle(this.yaw, to, 0.34); if (this.f >= q.total) this.walk(); break;
      }
      case 'slip': {
        // Round him on a circle that closes in, and out behind his shoulder.
        const q = WICK.slip, s = Math.min(1, this.f / q.go), k = 1 - (1 - s) ** 2, r = this.far + (q.near - this.far) * k, a = this.goal + this.turn * k; this.vx = this.vz = 0; if (this.f <= q.go) { mx = foe.x + Math.sin(a) * r - this.x; mz = foe.z + Math.cos(a) * r - this.z; const h = Math.hypot(mx, mz); if (h > 0.42) { mx *= 0.42 / h; mz *= 0.42 / h; } } this.yaw = approachAngle(this.yaw, to, 0.5); if (this.f >= q.total) this.walk(); break;
      }
      case 'cast': { const p = POWERS[this.spell]; this.vx *= 0.7; this.vz *= 0.7; mx = this.vx; mz = this.vz; if (locked) this.yaw = approachAngle(this.yaw, to, 0.2); if (this.f === p.cast) { this.mana -= p.mana; this.cool[p.id] = p.cooldown; if (this.release(d, p.id)) break; } if (this.f >= p.total) this.walk(); break; }
      case 'pounce': {
        const s = Math.min(1, this.f / this.flight), h = far || 1, left = Math.max(0, (foe.standing ? far - EFFECT.thunder.near : 0) / Math.max(1, this.flight - this.f + 1)); this.y = EFFECT.thunder.high * 4 * s * (1 - s); this.yaw = foe.standing ? to : this.yaw; if (foe.standing) { mx = ((foe.x - this.x) / h) * left; mz = ((foe.z - this.z) / h) * left; } else { mx = this.dx; mz = this.dz; }
        if (this.f >= this.flight) { this.y = 0; d.emit({ type: 'land' }); this.walk(); if (foe.standing) foe.shocked(d); } break;
      }
      case 'scene': this.vx = this.vz = 0; if (this.f >= this.sceneFor) this.walk(); break;
      case 'dead': this.vx = this.vz = 0;
    }
    mx += this.pushX; mz += this.pushZ; this.pushX *= 0.72; this.pushZ *= 0.72; if (this.state !== 'move') this.fast = 0;
    this.x += mx; this.z += mz; d.apart(this);
    if (this.frayed > 0 && ++this.frayT >= WICK.fray) { const k = Math.min(this.frayed, 0.5); this.frayed -= k; this.hp = Math.min(WICK.hp, this.hp + k); }
    // Feet follow the ground really covered, so walking into a wall does not skate.
    const gx = this.x - this.px, gz = this.z - this.pz, sp = Math.hypot(gx, gz) * 60;
    if (this.state === 'move') {
      const w = clamp(sp / WICK.run, 0, 1), k = locked ? 0.25 * clamp(sp / WICK.walk, 0, 1) : w; mix(tmp, this.arm.ready, this.arm.run, k);
      const beat = this.feet.phase * Math.PI * 4; tmp.py += Math.cos(beat) * 0.022 * w - 0.01; tmp.twist += Math.sin(this.feet.phase * Math.PI * 2) * 0.12 * w;
      if (sp < 0.5) { const b = Math.sin(d.t * 0.045); tmp.py += b * 0.008; tmp.gy += b * 0.012; tmp.be += b * 0.02; tmp.ly += b * 0.01; }
      else if (locked) { const a = angleDelta(this.yaw, yawOf(gx, gz)); tmp.lean += Math.cos(a) * 0.12 * w; tmp.tip -= Math.sin(a) * 0.14 * w; }
      mix(this.pose, this.pose, tmp, Math.min(0.3, 0.12 + this.f * 0.02));
      if (sp > 0.5) this.feet.walk(this, gx, gz, sp); else this.feet.pose(this, this.arm.ready);
      if (this.feet.landed && sp > 1.5) d.emit({ type: 'step', who: 'wick', run: sp > 5 });
    } else { sample(this.pose, this.track, this.f, this.from); this.feet.pose(this, this.pose); if (this.feet.landed) d.emit({ type: 'step', who: 'wick', run: false }); }
    if (this.state === 'attack') this.strike(d);
  }

  /** Nothing is happening that putting one weapon down and picking up another would spoil. */
  private get free() { const f = this.f; return this.state === 'move' || this.state === 'deflect' && f > 3 || this.state === 'attack' && f > this.move.hits.at(-1)!.on[1] + 3 && this.y === 0 || this.state === 'parry' && !this.braced && this.judged && f > 14 || this.state === 'dodge' && f > WICK.dodge.safe[1] + 5 || this.state === 'block' && f > 8 || this.state === 'slip' && f > WICK.slip.go || this.state === 'mark' && f > WICK.mark.safe[1] + 3; }
  /** Jump to the pose the blow belongs to, so that is the one the hit-stop holds. */
  private show(f: number) { this.f = f; sample(this.pose, this.track, f, this.from); }

  private begin(d: Duel, a: Act, c: Cmd) {
    const foe = d.keeper, to = yawOf(foe.x - this.x, foe.z - this.z), far = Math.hypot(foe.x - this.x, foe.z - this.z), m = Math.hypot(c.x, c.z), was = this.state, choose = foe.standing && this.choosing(d); this.held = null;
    if (a === 'attack' || a === 'heavy' || (a === 'jump' && choose)) {
      const kind: Kind = a === 'jump' ? 'vault' : a === 'heavy' ? 'heavy' : choose ? 'riposte' : was === 'dodge' ? 'roll' : was === 'jump' && this.y > 0 ? 'stab' : was === 'move' && this.fast >= WICK.rush.frames && far > WICK.rush.far && this.arm.near ? 'run' : 'light';
      if (kind === 'light') { this.n = was === 'attack' && this.move.kind === 'light' ? (this.n + 1) % 3 : was === 'move' && d.t < this.until ? this.next : 0; this.next = (this.n + 1) % 3; this.move = this.arm.light[this.n]!; } else { this.n = 0; this.next = 0; this.move = this.arm.more[kind]; }
      this.spent = this.charge = 0; this.reach = this.move.step; this.until = d.t + this.move.total + 8;
      const face = this.lock && foe.standing || far < 3 && Math.abs(angleDelta(this.yaw, to)) < WICK.turnMax ? to : m > 0.3 ? yawOf(c.x, c.z) : this.yaw;
      this.goal = this.yaw + clamp(angleDelta(this.yaw, face), -WICK.turnMax, WICK.turnMax);
      if (kind === 'vault') { const v = WICK.vault, s = (far + v.past) / v.air; this.dx = Math.sin(to) * s; this.dz = Math.cos(to) * s; this.yaw = to; d.emit({ type: 'jump' }); }
      this.enter('attack', this.move.keys); d.emit({ type: 'swing', n: this.n, kind, arm: this.arm.id });
    } else if (a === 'parry') {
      // Trying again soon after a miss shrinks the window. A proper wait, or a success, opens it again.
      this.tier = d.t - this.missed <= WICK.parry.again ? Math.min(2, this.tier + 1) : 0; this.raised = d.t - this.ago;
      this.judged = this.spared = false; this.side = this.side ? 0 : 1; this.enter('parry', this.arm.parry[this.side]!); d.emit({ type: 'parry' });
    } else if (a === 'jump') {
      const v = WICK.jump.drift / 60; this.dx = c.x * v; this.dz = c.z * v; this.enter('jump', JUMP); d.emit({ type: 'jump' });
    } else if (a === 'dodge' && choose) {
      // Behind him: whichever way round the stick asks for, or the shorter.
      this.goal = yawOf(this.x - foe.x, this.z - foe.z); this.far = far; const r = angleDelta(this.goal, foe.yaw + Math.PI), s = m > 0.3 ? -Math.sign(c.x * Math.cos(to) - c.z * Math.sin(to)) || 1 : Math.sign(r) || 1; this.turn = Math.sign(r) === s || Math.abs(r) > 2.6 ? s * (Math.sign(r) === s ? Math.abs(r) : Math.PI * 2 - Math.abs(r)) : r; this.enter('slip', slipTrack(s)); d.emit({ type: 'slip' });
    } else if (a === 'dodge') {
      const yaw = m > 0.3 ? yawOf(c.x, c.z) : this.yaw + Math.PI, r = angleDelta(this.yaw, yaw); this.dx = Math.sin(yaw); this.dz = Math.cos(yaw);
      if (this.veil > 0) { this.veil = 0; d.decoy = { x: this.x, z: this.z, yaw: this.yaw, t: d.t }; d.emit({ type: 'decoy', at: { x: this.x, y: 0, z: this.z }, yaw: this.yaw }); }
      if (!this.lock && m > 0.3) this.yaw = yaw; const q = this.lock ? r : 0;
      this.enter('dodge', dodgeTrack(Math.sin(q), Math.cos(q))); d.emit({ type: 'dodge' });
    } else if (a === 'mark') {
      const n = Math.floor(this.sparks); if (n < 1 || !foe.standing) { d.emit({ type: 'fail', act: a, why: 'sparks' }); return; } if (this.cool.mark > 0) { d.emit({ type: 'fail', act: a, why: 'wait' }); return; } if (far > WICK.mark.reach) { d.emit({ type: 'fail', act: a, why: 'far' }); return; }
      this.sparks -= n; this.flight = n; this.cool.mark = WICK.mark.wait; this.dx = Math.sin(to); this.dz = Math.cos(to); this.far = far + WICK.mark.past; this.enter('mark', DASH); d.emit({ type: 'mark' });
    } else if (a === 'drink') {
      if (this.cups < 1) { d.emit({ type: 'fail', act: a, why: 'empty' }); return; } if (this.hp >= WICK.hp) { d.emit({ type: 'fail', act: a, why: 'full' }); return; } this.enter('drink', DRINK); d.emit({ type: 'drink' });
    } else if (isPower(a)) {
      const p = POWERS[a]; if (this.cool[a] > 0) { d.emit({ type: 'fail', act: a, why: 'wait' }); return; } if (this.mana < p.mana) { d.emit({ type: 'fail', act: a, why: 'mana' }); return; }
      if (a === 'purr' && this.hp >= WICK.hp) { d.emit({ type: 'fail', act: a, why: 'full' }); return; }
      this.spell = a; this.enter('cast', p.keys); d.emit({ type: 'cast', spell: a });
    }
  }
  /** The combo carries on if the next swing begins before this tick. */ private until = 0;

  /** The spell goes off. True if it has taken him somewhere else. */
  private release(d: Duel, id: SpellId): boolean {
    const foe = d.keeper; d.emit({ type: 'spell', spell: id, at: { x: this.x, y: 0, z: this.z }, yaw: this.yaw }); if (id === 'purr') { this.purr = EFFECT.purr.time; return false; }
    if (id !== 'thunder') { d.conjure(id); return false; }
    const T = EFFECT.thunder, far = Math.hypot(foe.x - this.x, foe.z - this.z), to = this.yaw; this.flight = clamp(Math.ceil((foe.standing ? far - T.near : 5) / T.speed), T.least, 22); this.dx = Math.sin(to) * T.speed; this.dz = Math.cos(to) * T.speed; this.enter('pounce', DASH); return true;
  }
  /** Flicker does it, so his paws are free the whole time. */
  private trick(d: Duel, t: Trick) {
    if (this.state === 'dead' || !d.keeper.standing || d.tale?.alone) return; if (this.cool[t] > 0) { d.emit({ type: 'fail', act: t, why: 'wait' }); return; } const k = d.keeper;
    if (t === 'veil') this.veil = VEIL; else if (k.y > 0.05) { d.emit({ type: 'fail', act: t, why: 'air' }); return; }
    this.cool[t] = TRICKS[t].cooldown; const o = t === 'veil' ? this : k; d.emit({ type: 'trick', trick: t, at: { x: o.x, y: 0, z: o.z } }); if (t !== 'veil') k.hold(d, t === 'dazzle' ? 'dust' : 'trip', TRICKS[t].time);
  }

  /** Whatever this frame of the swing can hurt. */
  private strike(d: Duel) {
    const k = d.keeper, a = this.move, h = a.hits[this.spent]; if (!h) return; if (this.f > h.on[1]) { this.spent++; this.strike(d); return; } if (this.f < h.on[0]) return; const arm = this.arm, full = this.full && a.full ? a.full : a.damage;
    if (h.shot) { this.spent++; onBlade(A, this, this.pose, arm.blade[1]); d.shoot(A, this.yaw, h.shot, full, a, this.n); return; }
    if (h.area) {
      this.spent++; const x = this.x + Math.sin(this.yaw) * h.area.ahead, z = this.z + Math.cos(this.yaw) * h.area.ahead; d.emit({ type: 'quake', by: 'hammer', at: { x, y: 0, z }, radius: h.area.radius }); if (!k.standing || k.y > 0.6 || Math.hypot(k.x - x, k.z - z) > h.area.radius + KEEPER.radius) return;
      const r = Math.hypot(k.x - x, k.z - z) || 1; d.touch.x = k.x - ((k.x - x) / r) * Math.min(r, KEEPER.radius); d.touch.z = k.z - ((k.z - z) / r) * Math.min(r, KEEPER.radius); d.touch.y = 0.5; this.land(d, full, a, this.n, false); return;
    }
    if (!k.standing) return; const posed: Posed = (o, f) => sample(o, this.track, f, this.from), hit = (left: boolean) => d.crosses(this, posed, this.f, arm.blade, arm.thick, k.x, k.z, KEEPER.radius, 0.15 + k.y, KEEPER.height + k.y, left);
    if (!(h.hand === 'l' ? hit(true) : h.hand === 'b' ? hit(false) || hit(true) : hit(false))) return; this.spent++; this.stop = arm.stop; this.land(d, full, a, this.n, false);
  }
  /** Something of his has reached the other man. */
  land(d: Duel, damage: number, a: Swing, n: number, shot: boolean) {
    const k = d.keeper, arm = this.arm, at = { ...d.touch }; let crit = false;
    if (arm.crit) { crit = d.rng.next() < 0.08 + this.luck; this.luck = crit ? 0 : this.luck + arm.crit; if (crit) damage *= 1.8; }
    const sure = a.kind === 'riposte' || a.kind === 'vault', heavy = a.kind === 'heavy' ? a.hits.length === 1 : sure || damage >= 12 || (a.kind === 'light' && n === 2 && a.hits.length === 1), got = k.struck(d, this, damage, { sure: a.kind === 'vault' ? KEEPER.over : 0, heavy, rude: arm.rude, stop: Math.min(arm.stop, 3) });
    this.mana = Math.min(MANA.max, this.mana + arm.mana * MANA.gain * got.share); d.emit({ type: 'cut', at, damage: got.damage, n, heavy: heavy || crit, kind: a.kind, arm: arm.id, crit, shot });
  }

  private spared = false;
  /** A blow fell short of him, now. If he had it right, that was no miss: he could not have known. It pays nothing either. */
  short(d: Duel) { const early = d.t - this.raised; if (this.state === 'parry' && early >= 0 && early <= this.window) this.spared = true; }

  /** One of his blows has reached Wick. `at` is the frame it touched, which is before now only for a player whose screen runs behind. */
  meet(d: Duel, blow: Blow, n: number, last: boolean, many: boolean, attack: Name, at = d.t, ring = false): Ruling {
    const k = d.keeper, front = Math.abs(angleDelta(this.yaw, yawOf(k.x - this.x, k.z - this.z))) <= (WICK.parry.arc / 2) * (Math.PI / 180), early = at - this.raised, up = this.state === 'parry' && early >= 0;
    let stole = 0, loosed = false; const say = (ruling: Ruling, damage: number) => { d.emit({ type: 'blow', ruling, early: early >= 0 && early <= 45 ? early : null, at: { ...d.touch }, n, last, many, attack, damage, answer: blow.answer, ring, stole, loosed }); return ruling; };
    if (this.gone || (blow.answer === 'jump' ? this.y >= WICK.jump.clear : this.safe)) return say(blow.answer === 'jump' ? 'jumped' : 'dodged', 0);
    // Only a weapon that is up can turn a blow, counted from the frame it came up. A press still waiting its turn is worth nothing.
    const fx = Math.sin(k.yaw), fz = Math.cos(k.yaw);
    if (front && up && blow.answer === 'parry' && !this.braced && early <= this.window) {
      loosed = this.loosed; const how = early <= WICK.parry.sharp ? 'sharp' : 'clean', [spark, scorch] = WICK.earn[how];
      this.judged = true; this.tier = 0; this.missed = -999; this.held = null; this.side = n % 2 ? 1 : 0; this.enter('deflect', this.arm.deflect[this.side]!); this.show(1); onBlade(d.touch, this, this.pose, this.arm.meet); this.loosed = loosed; if (how === 'sharp') this.sharpAt = d.t;
      this.stop = WICK.stop_[how]; const back = 0.05 + (blow.shove ?? 0) * 0.28; this.pushX = fx * back; this.pushZ = fz * back; this.sparks = Math.min(WICK.sparks, this.sparks + spark); k.scorch = Math.min(k.hp, WICK.scorch, k.scorch + scorch); k.scorchT = 0;
      say(how, 0); if (how === 'sharp' && k.marked > 0) k.pop(d); return how;
    }
    if (front && up && blow.answer === 'parry' && this.tier === 0 && this.raised - this.guarded > WICK.parry.again && early <= WICK.parry.guard) {
      const half = (blow.damage * d.keeper.soft) / 2; this.judged = true; this.hp -= half; this.frayed += half; this.frayT = 0; this.missed = -999; /* Not a miss, so the window stays as it was. But there is no second Guard to hide behind. */ this.guarded = d.t; this.enter('block', this.arm.block); this.show(2); this.stop = WICK.stop_.guard; const q = (WICK.block.push + (blow.shove ?? 0)) * 0.28; this.pushX = fx * q; this.pushZ = fz * q;
      if (this.hp <= 0) this.fall(d); return say('guard', half);
    }
    if (this.state === 'parry') this.missed = d.t; this.judged = true; this.hp -= blow.damage * d.keeper.soft; this.frayed = 0; this.frayT = 0; this.held = null; if (blow.steals) { stole = this.sparks; this.sparks = 0; }
    const q = WICK.hurt.push * 0.28; this.enter('hurt', HURT); this.show(2); this.stop = WICK.stop_.hurt; this.pushX = fx * q; this.pushZ = fz * q;
    if (this.hp <= 0) this.fall(d); return say('hit', blow.damage);
  }
  private fall(d: Duel) { this.hp = 0; this.frayed = 0; this.purr = 0; this.enter('dead', DEAD); this.stop = 6; d.over('dead'); }
}

/** Something thrown, on its way. */
export interface Shot { x: number; y: number; z: number; px: number; py: number; pz: number; vx: number; vy: number; vz: number; left: number; damage: number; radius: number; big: boolean; from: Swing; n: number }

/** The staff is feeble from nearer than this. */
export const CLOSE = { under: 2.7, worth: 0.45 } as const;

/** Two fighters and a floor. No drawing, no clock but its own, and the same result every time for the same presses. */
export class Duel {
  t = 0; readonly wick = new Wick(); readonly keeper = new Keeper(); readonly events: DuelEvent[] = []; readonly touch = v3(); rng: Rng;
  /** How many frames a blow waits for a parry from a player whose screen runs behind. 0 for everybody else. */ grace = 0;
  lastHit = -999; slipped = -999; /** Frames since somebody lost, or -1. */ ended = -1; result: 'dead' | 'won' | null = null; began = 0;
  /** Set to play the first meeting instead of the plain fight. */ story = false; tale: Tale | null = null; entrance: Opening | null = null; /** On the mountain, in the story: his other entrance, and the coat after every loss. The fight between them is the same. */ summit = false;
  /** Set to play how he dies when he loses. Never in the first meeting: he gets up from that one. */ finale = false; ending: Ending | null = null; /** On the mountain the ending is not the end. The lamp is still dark. */ vigil: Vigil | null = null; /** Press once to hold on, and once to let go. */ tapHold = false; /** What the story remembers. */ past: Past = NOBODY;
  constructor(seed = 1) { this.rng = new Rng(seed); this.begin(); }
  emit(e: DuelEvent) { this.events.push(e); }
  /** Nothing left in the air. */ clear() { this.ring = this.storm = this.star = this.decoy = null; this.shots.length = 0; }
  /** The entrance is over: on with whichever fight it was. */ entered() { this.entrance = null; this.began = this.t; if (this.story) this.tale = new Tale(this, false); else this.keeper.resume(this); }
  /** `film`: with the entrance in front of it. */
  begin(film = false) { const woken = this.result === 'dead' && !film; this.tale = this.entrance = this.ending = this.vigil = null; this.keeper.fixed = false; if (woken) this.keeper.won++; this.ended = -1; this.result = null; this.began = this.t; this.lastHit = -999; this.ring = this.storm = this.star = this.decoy = null; this.shots.length = 0; this.wick.reset(0, -2.6, 0); this.keeper.reset(0, 1.6, Math.PI); this.emit({ type: 'begin' }); if (film) this.entrance = this.summit ? new Summit(this) : new Entrance(this); else if (this.summit && woken) this.entrance = new Woken(this); else if (this.story) this.tale = new Tale(this, woken); }
  over(r: 'dead' | 'won') { if (this.result) return; this.result = r; this.ended = 0; this.emit({ type: r }); if (r === 'won' && this.finale && !this.tale) this.ending = new Ending(this); }
  /** Won on another day, and left before the lamp was lit: straight to the cat by himself. */ resume(set: Light | null = null) { this.begin(); this.keeper.hp = 0; this.result = 'won'; this.ended = 0; this.vigil = new Vigil(this, true, set); }
  /** In the story he has no magic yet, only what is in his paws and what is in the cups. */ private bare(c: Cmd): Cmd { return c.press.some((a) => isPower(a) || a === 'mark') ? { ...c, press: c.press.filter((a) => !isPower(a) && a !== 'mark') } : c; }
  tick(c: Cmd) { this.t++; if (this.keeper.mild) c = this.bare(c); if (this.ended >= 0) this.ended++; if (this.entrance) c = this.entrance.tick(this, c); else if (this.ending) { c = this.ending.tick(this, c); if (this.summit && this.ending.done) { this.ending = null; this.vigil = new Vigil(this); } } else if (this.vigil) c = this.vigil.tick(this, c); else if (this.tale) c = this.tale.tick(this, c); this.wick.tick(this, c); if (this.decoy && this.t - this.decoy.t > TRICKS.veil.time) this.decoy = null; this.keeper.tick(this); this.wave(); this.fly(); this.sky(); }
  /** Frames since a blow that this press was meant for, or a big number. */
  late(ago: number) { const by = this.t - ago - this.lastHit; if (by <= 0 || by > 12) return 999; this.emit({ type: 'late', by }); this.lastHit = -999; return by; }

  /** Did the weapon, on its way from the last frame to this one, go through this body? */
  crosses(b: Body, posed: Posed, f: number, part: readonly [number, number], thick: number, x: number, z: number, r: number, lo: number, hi: number, left = false): boolean {
    for (let i = 1; i <= 6; i++) {
      const k = i / 6, at = { x: b.px + (b.x - b.px) * k, z: b.pz + (b.z - b.pz) * k, y: b.oy + (b.y - b.oy) * k, yaw: b.pyaw + (b.yaw - b.pyaw) * k }; posed(tmp, f - 1 + k); onBlade(A, at, tmp, part[0], left); onBlade(B, at, tmp, part[1], left);
      if (toPost(A, B, x, z, lo, hi) <= r + thick) {
        let best = 1e9; for (let q = 0; q <= 10; q++) { const e = q / 10, ax = A.x + (B.x - A.x) * e, ay = A.y + (B.y - A.y) * e, az = A.z + (B.z - A.z) * e, h = Math.hypot(ax - x, az - z); if (h < best) { best = h; const o = Math.min(1, r / (h || 1)); this.touch.x = x + (ax - x) * o; this.touch.y = clamp(ay, lo + 0.15, hi); this.touch.z = z + (az - z) * o; } }
        return true;
      }
    }
    return false;
  }

  /** The wave a heavy landing sends through the stone. It has to be jumped. */
  ring: { x: number; z: number; t: number; blow: Blow; attack: Name } | null = null;
  /** Frames until it reaches Wick where he stands now. */
  get ringDue() { const r = this.ring; if (!r) return null; const far = Math.hypot(this.wick.x - r.x, this.wick.z - r.z); let k = this.t - r.t; while (ringAt(k) < far && k < 99) k++; return k - (this.t - r.t); }
  private wave() {
    const r = this.ring; if (!r) return; const k = this.t - r.t, w = this.wick, far = Math.hypot(w.x - r.x, w.z - r.z); if (ringAt(k) > ARENA * 2) { this.ring = null; return; } if (k < 1 || ringAt(k) < far) return;
    this.ring = null; if (w.state === 'dead') return; this.touch.x = w.x; this.touch.y = 0.12; this.touch.z = w.z; if (w.meet(this, r.blow, 1, true, true, r.attack, this.t, true) === 'hit') this.lastHit = -999;
  }

  /** What he goes for: the cat, or the one made of dust. */
  get quarry(): { x: number; z: number } { return this.decoy ?? this.wick; } decoy: { x: number; z: number; yaw: number; t: number } | null = null;

  readonly shots: Shot[] = [];
  shoot(at: V3, yaw: number, b: Bolt, damage: number, from: Swing, n: number) {
    const k = this.keeper, w = this.wick, aim = k.standing && Math.abs(angleDelta(yaw, yawOf(k.x - w.x, k.z - w.z))) < 0.7, far = Math.hypot(k.x - w.x, k.z - w.z), dx = aim ? k.x - at.x : Math.sin(yaw), dy = aim ? k.y + 1.15 - at.y : 0, dz = aim ? k.z - at.z : Math.cos(yaw), h = Math.hypot(dx, dy, dz) || 1, v = b.speed / h;
    this.shots.push({ x: at.x, y: at.y, z: at.z, px: at.x, py: at.y, pz: at.z, vx: dx * v, vy: dy * v, vz: dz * v, left: Math.ceil(b.range / b.speed), damage: damage * (far < CLOSE.under ? CLOSE.worth : 1), radius: b.radius, big: b.big, from, n }); this.emit({ type: 'bolt', at: { ...at }, big: b.big });
  }
  private fly() {
    const k = this.keeper; for (let i = 0; i < this.shots.length; i++) {
      const s = this.shots[i]!, sp = Math.hypot(s.vx, s.vy, s.vz); s.px = s.x; s.py = s.y; s.pz = s.z;
      if (k.standing) { const dx = k.x - s.x, dy = k.y + 1.15 - s.y, dz = k.z - s.z, h = Math.hypot(dx, dy, dz) || 1; if ((dx * s.vx + dz * s.vz) > 0) { s.vx += ((dx / h) * sp - s.vx) * 0.07; s.vy += ((dy / h) * sp - s.vy) * 0.07; s.vz += ((dz / h) * sp - s.vz) * 0.07; } }
      s.x += s.vx; s.y += s.vy; s.z += s.vz; let gone = --s.left <= 0 || Math.hypot(s.x, s.z) > ARENA + 3 || s.y < 0;
      if (k.standing) { const dx = s.x - k.x, dz = s.z - k.z, h = Math.hypot(dx, dz) || 1; if (h < KEEPER.radius + s.radius && s.y > k.y && s.y < k.y + KEEPER.height + 0.2) { this.touch.x = k.x + (dx / h) * KEEPER.radius; this.touch.z = k.z + (dz / h) * KEEPER.radius; this.touch.y = s.y; this.wick.land(this, s.damage, s.from, s.n, true); gone = true; } }
      if (gone) this.shots.splice(i--, 1);
    }
  }

  /** Gale Tail's wind, and the star on its way down. */
  storm: { x: number; z: number; t: number; till: number; fire: boolean } | null = null; /** `dx`, `dz`: the way it is coming from, which is past him, where Wick is looking. */ star: { x: number; z: number; t: number; dx: number; dz: number } | null = null;
  conjure(id: SpellId) {
    const { wick: w, keeper: k } = this, dx = k.x - w.x, dz = k.z - w.z, far = Math.hypot(dx, dz) || 1, on = k.standing;
    if (id === 'flame') { if (on && k.y < 1 && far <= EFFECT.flame.radius + KEEPER.radius) { k.burn = EFFECT.flame.burn.time; k.singe(this, 'flame', EFFECT.flame.damage); } }
    else if (id === 'frost') { if (on && far <= EFFECT.frost.reach + KEEPER.radius && Math.abs(angleDelta(w.yaw, yawOf(dx, dz))) < (EFFECT.frost.arc / 2) * (Math.PI / 180) + 0.15) { k.singe(this, 'frost', EFFECT.frost.damage); k.chilled(this); } }
    else if (id === 'gale') { const e = on ? EFFECT.gale.behind : 0, x = (on ? k.x : w.x + Math.sin(w.yaw) * 2.2) + (dx / far) * e, z = (on ? k.z : w.z + Math.cos(w.yaw) * 2.2) + (dz / far) * e, r = Math.hypot(x, z), q = r > ARENA - 1.2 ? (ARENA - 1.2) / r : 1; this.storm = { x: x * q, z: z * q, t: this.t, till: this.t + EFFECT.gale.time, fire: false }; }
    else if (id === 'star') this.star = { x: on ? k.x : w.x + Math.sin(w.yaw) * 5, z: on ? k.z : w.z + Math.cos(w.yaw) * 5, t: this.t, dx: Math.sin(w.yaw), dz: Math.cos(w.yaw) };
  }
  private sky() {
    const k = this.keeper, s = this.storm, q = this.star;
    if (s) { const n = this.t - s.t, near = k.standing && Math.hypot(k.x - s.x, k.z - s.z) < EFFECT.gale.radius; if (near && k.burn > 0 && !s.fire) { s.fire = true; s.till = this.t + EFFECT.gale.fire.time; this.emit({ type: 'fire' }); } if (near && n % EFFECT.gale.every === 0) k.singe(this, 'storm', s.fire ? EFFECT.gale.fire.damage : EFFECT.gale.damage); if (this.t >= s.till) this.storm = null; }
    if (q && this.t - q.t >= EFFECT.star.fall) { this.star = null; this.emit({ type: 'quake', by: 'star', at: { x: q.x, y: 0, z: q.z }, radius: EFFECT.star.radius }); if (k.standing && Math.hypot(k.x - q.x, k.z - q.z) <= EFFECT.star.radius + KEEPER.radius) k.singe(this, 'star', EFFECT.star.damage); }
  }

  /** Bodies do not share a spot, and nobody leaves the ring. */
  apart(b: Body) {
    if (this.entrance || (this.vigil && this.vigil.part !== 'walk')) return;
    const o = b === this.wick ? this.keeper : this.wick; if (Math.abs(o.y - b.y) < 1 && !this.wick.gone && !(this.wick.state === 'mark' && this.wick.f <= WICK.mark.go[1])) this.part(b, o); const r = Math.hypot(b.x, b.z), edge = ARENA - 0.5; if (r > edge) { b.x *= edge / r; b.z *= edge / r; }
  }
  private part(b: Body, o: Body) {
    const dx = b.x - o.x, dz = b.z - o.z, h = Math.hypot(dx, dz) || 1e-3, need = 0.92; if (h < need) { b.x = o.x + (dx / h) * need; b.z = o.z + (dz / h) * need; }
  }
}

/**
 * Real time in, whole ticks out. A press is given to the tick it happened in, by its own timestamp, so the same thumb gets
 * the same parry at 30, 60 or 144 frames a second.
 */
export class Beat {
  private ticks = 0; private offset: number | null = null; private readonly queue: { t: number; a: Act; ago: number; up?: boolean; /** The same moment on the game's clock, once it has come. */ g?: number }[] = [];
  /** How far into the next tick we are, for drawing. */ alpha = 0;
  /** 1 is full speed. */ speed = 1; private game = 0; private last = 0;
  /** Milliseconds a parry is moved by. Above 0 it counts as pressed earlier than it was, for a screen that runs behind. Below 0, later. */ lead = 0;
  constructor(private readonly step: (press: Act[], ago: number, hold: readonly Act[]) => void) {}
  /** How long a blow has to wait for such a press, in frames. */ get grace() { return Math.ceil((Math.max(0, this.lead) * 60 * this.speed) / 1000); }
  press(a: Act, ms: number) { const early = a === 'parry' ? this.lead : 0; this.queue.push({ t: ms - Math.min(0, early), a, ago: Math.max(0, early) }); this.queue.sort((p, q) => p.t - q.t); }
  /** Let go of. A parry that was held back counts from this moment, so it is moved by the same amount. */
  release(a: Act, ms: number) { const early = a === 'parry' ? this.lead : 0; this.queue.push({ t: ms - Math.min(0, early), a, ago: Math.max(0, early), up: true }); this.queue.sort((p, q) => p.t - q.t); }
  private readonly down = new Set<Act>();
  clear() { this.queue.length = 0; }
  /** Forget the time that has gone by, after a pause. */
  rest() { this.offset = null; this.queue.length = 0; this.down.clear(); }
  advance(ms: number) {
    if (this.offset === null) { this.offset = ms; this.last = ms; }
    // After a long stall, carry on from now instead of rushing to catch up.
    const real = Math.min(ms - this.last, 100), from = this.game, start = ms - real; this.game += real * this.speed; this.last = ms;
    const T = 1000 / 60, at = (t: number) => from + Math.max(0, t - start) * this.speed;
    for (const q of this.queue) if (q.g === undefined && q.t <= ms) q.g = at(q.t);
    while ((this.ticks + 1) * T <= this.game + 1e-6) {
      this.ticks++; const end = this.ticks * T + 1e-6, now: Act[] = []; let ago = 0;
      while (this.queue.length && this.queue[0]!.g !== undefined && this.queue[0]!.g <= end) { const q = this.queue.shift()!; if (q.up) this.down.delete(q.a); else { now.push(q.a); this.down.add(q.a); } if (q.a === 'parry' && q.ago) ago = Math.max(0, this.ticks - Math.ceil((q.g! - q.ago * this.speed) / T - 1e-6)); }
      this.step(now, ago, [...this.down]);
    }
    this.alpha = clamp((this.game - this.ticks * T) / T, 0, 1);
  }
}
