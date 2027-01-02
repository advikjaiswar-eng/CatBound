import { CAMERA } from '../data/tuning';
import { ACTIONS, type Action, type Bindings, type Device } from '../data/bindings';
import { Touch } from './touch';
import { VIEW } from '../core/view';
import { PHONE } from '../core/device';
import type { Settings } from '../save/save';
import { clamp } from '../core/math';
import { idleIntent, type Intent } from '../player/player';

/** Radial deadzone with rescale, so diagonals and small tilts feel right. */
export function stick(x: number, y: number, dead = 0.18): [number, number] {
  const m = Math.hypot(x, y);
  if (m < dead) return [0, 0];
  const k = Math.min(1, (m - dead) / (0.95 - dead)) / m;
  return [x * k, y * k];
}

export class Input {
  /** Persistent: held state refreshes per frame, edges stay set until a sim tick reads them. */
  readonly intent: Intent = idleIntent();
  lookX = 0; lookY = 0;
  device: Device = PHONE ? 'touch' : 'kb';
  /** A question is open, so a tap on nothing should do nothing. */
  asking = false; readonly touch: Touch;
  playing = false;
  /** A conversation is open: buttons turn pages instead of swinging swords. */
  talking = false; readonly talk = { go: false, move: 0, pick: -1, /** Seconds the button has stayed down since it was pressed here. */ held: 0 }; private holding = false; private talkArmed = true;
  onPause: () => void = () => {};
  onLoadout: () => void = () => {}; onBook: (page: 'map' | 'journal' | 'craft') => void = () => {};
  onDevice: () => void = () => {};
  onFirstGesture: () => void = () => {};

  private readonly held = new Set<string>();
  private readonly pressed = new Set<string>();
  private padHeld = new Set<string>();
  private mx = 0; private my = 0;
  private cursorX = 0.5; private cursorY = 0.5;
  private everLocked = false;
  /** Used where the browser refuses pointer lock, such as some embedded frames. */
  private freeLook = false;
  private flick = 0;
  private flickArmed = true;
  private capture: ((code: string) => void) | null = null;

  constructor(private readonly el: HTMLElement, private bindings: () => Bindings, private settings: () => Settings) {
    addEventListener('keydown', (e) => {
      this.onFirstGesture();
      if (this.capture) { e.preventDefault(); this.finishCapture(e.code); return; }
      if (this.playing && (e.code === 'Tab' || e.code === 'Space' || e.code.startsWith('Arrow') || e.code.startsWith('Alt'))) e.preventDefault();
      if (e.repeat) return;
      this.setDevice('kb');
      this.held.add(e.code); this.pressed.add(e.code);
    });
    addEventListener('keyup', (e) => this.held.delete(e.code));
    this.touch = new Touch({ playing: () => this.playing, talking: () => this.talking, asking: () => this.asking, touched: () => this.setDevice('touch'), gesture: () => this.onFirstGesture() });
    addEventListener('mousedown', (e) => {
      if (this.touch.recent) return;
      this.onFirstGesture();
      if (this.capture) { e.preventDefault(); this.finishCapture(`Mouse${e.button}`); return; }
      if (!this.playing) return;
      this.setDevice('kb');
      if (!this.locked && !this.freeLook) { this.grab(); return; }
      this.held.add(`Mouse${e.button}`); this.pressed.add(`Mouse${e.button}`);
    });
    addEventListener('mouseup', (e) => this.held.delete(`Mouse${e.button}`));
    addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('mousemove', (e) => {
      if (!this.playing || this.touch.recent) return;
      this.cursorX = e.clientX / innerWidth; this.cursorY = e.clientY / innerHeight;
      if (!this.locked && !this.freeLook) return;
      // Some drivers report a huge bogus delta right after locking.
      this.mx += clamp(e.movementX, -250, 250); this.my += clamp(e.movementY, -250, 250);
    });
    addEventListener('blur', () => { this.held.clear(); this.touch.clear(); if (this.playing) this.onPause(); });
    document.addEventListener('pointerlockchange', () => {
      if (this.locked) { this.everLocked = true; this.freeLook = false; }
      else if (this.playing && !this.freeLook) this.onPause();
    });
    document.addEventListener('pointerlockerror', () => this.lockRefused());
  }

  get locked() { return document.pointerLockElement === this.el; }

  /** Must be called from a user gesture. */
  grab() {
    if (this.locked || this.device === 'touch') return;
    try {
      const r = this.el.requestPointerLock() as unknown as Promise<void> | undefined;
      r?.catch(() => this.lockRefused());
    } catch { this.lockRefused(); }
  }
  /** Browsers also refuse briefly after Esc, so only fall back if locking has never worked. */
  private lockRefused() { if (!this.everLocked) this.freeLook = true; }
  release() { if (this.locked) document.exitPointerLock(); }

  captureNext(done: (code: string) => void) { this.capture = done; }
  cancelCapture() { this.capture = null; }
  private finishCapture(code: string) { const c = this.capture; this.capture = null; c?.(code); }

  private setDevice(d: Device) { if (d !== this.device) { this.device = d; this.onDevice(); } }

  clear() {
    this.held.clear(); this.pressed.clear(); this.touch.clear();
    this.mx = this.my = this.lookX = this.lookY = 0;
    Object.assign(this.intent, idleIntent());
  }

  poll(dt: number, camYaw: number, lockedOn: boolean) {
    const b = this.bindings(), s = this.settings();
    const now = new Set<string>();
    let lx = 0, ly = 0, rx = 0, ry = 0;
    for (const pad of navigator.getGamepads?.() ?? []) {
      if (!pad?.connected || pad.mapping !== 'standard') continue;
      pad.buttons.forEach((q, i) => { if (q.pressed || q.value > 0.4) now.add(`Pad${i}`); });
      [lx, ly] = stick(pad.axes[0] ?? 0, pad.axes[1] ?? 0);
      [rx, ry] = stick(pad.axes[2] ?? 0, pad.axes[3] ?? 0);
      break;
    }
    const padDown = new Set([...now].filter((c) => !this.padHeld.has(c)));
    this.padHeld = now;
    if (padDown.size || lx || ly || rx || ry) this.setDevice('pad');
    if (this.capture && padDown.size) { this.finishCapture([...padDown][0]!); padDown.clear(); }

    const tc = this.touch, isHeld = (a: Action) => this.held.has(b[a].kb) || now.has(b[a].pad) || tc.held.has(a);
    const wasPressed = (a: Action) => this.pressed.has(b[a].kb) || padDown.has(b[a].pad) || tc.pressed.has(a);
    this.menuPressed = { any: new Set(padDown) };
    if (wasPressed('pause')) { this.pressed.clear(); tc.clear(); this.onPause(); return; }
    if (wasPressed('loadout')) { this.pressed.clear(); tc.clear(); this.onLoadout(); return; }
    for (const a of ['map', 'journal', 'craft'] as const) if (wasPressed(a)) { this.pressed.clear(); tc.clear(); this.onBook(a); return; }
    if (this.talking) {
      const hit = (...c: string[]) => c.some((k) => this.pressed.has(k) || padDown.has(k));
      const up = ly < -0.6 || hit('KeyW', 'ArrowUp', 'Pad12'), down = ly > 0.6 || hit('KeyS', 'ArrowDown', 'Pad13');
      this.talk.move = (up || down) && this.talkArmed ? (down ? 1 : -1) : 0;
      // The pointer is captured while playing, so a push of the mouse moves the highlight.
      this.flick = this.flick * Math.exp(-6 * dt) + (this.locked ? this.my : 0);
      if (Math.abs(this.flick) > 55) { this.talk.move = Math.sign(this.flick); this.flick = 0; }
      this.talkArmed = Math.abs(ly) < 0.3;
      this.talk.pick = [1, 2, 3, 4, 5].findIndex((n) => hit(`Digit${n}`)); if (tc.pick >= 0) this.talk.pick = tc.pick;
      this.talk.go = hit('Space', 'Enter', 'Mouse0', 'Pad0', 'Pad2') || wasPressed('interact') || tc.tap;
      if (this.talk.go) this.holding = true;
      const down2 = isHeld('interact') || ['Space', 'Enter', 'Mouse0'].some((k) => this.held.has(k)) || now.has('Pad0') || now.has('Pad2') || tc.resting;
      this.holding &&= down2; this.talk.held = this.holding ? this.talk.held + dt : 0;
      this.pressed.clear(); tc.spent(); this.mx = this.my = this.lookX = this.lookY = 0; Object.assign(this.intent, idleIntent()); return;
    }
    this.holding = false; this.talk.held = 0;
    if (!this.playing) { this.pressed.clear(); tc.spent(); this.mx = this.my = 0; return; }

    let x = lx + Number(isHeld('right')) - Number(isHeld('left')) + tc.x;
    let y = -ly + Number(isHeld('forward')) - Number(isHeld('back')) - tc.y;
    const m = Math.hypot(x, y);
    if (m > 1) { x /= m; y /= m; }
    // Camera space to world space. Screen right is (-cos yaw, sin yaw).
    const sn = Math.sin(camYaw), cs = Math.cos(camYaw), i = this.intent;
    i.moveX = sn * y - cs * x; i.moveZ = cs * y + sn * x;
    i.camYaw = camYaw;
    i.attackHeld = isHeld('attack'); i.gallopHeld = isHeld('dodge') || tc.gallop; i.braceHeld = isHeld('dodge');
    i.attackPressed ||= wasPressed('attack'); i.jumpPressed ||= wasPressed('jump');
    i.dodgePressed ||= wasPressed('dodge'); i.interactPressed ||= wasPressed('interact');
    i.lockPressed ||= wasPressed('lock'); i.parryPressed ||= wasPressed('parry');
    i.swapPressed ||= wasPressed('swap');
    (['spell1', 'spell2', 'spell3', 'spell4'] as const).forEach((a, k) => { if (wasPressed(a)) i.castSlot = k; });
    (['dazzle', 'veil', 'lift'] as const).forEach((a, k) => { if (wasPressed(a)) i.command = k; });
    // A thumb crosses a small screen in a short swipe, so the smaller the screen the more each pixel turns.
    const gain = clamp(1150 / Math.min(VIEW.w, VIEW.h), 1.4, 3.2); this.mx += tc.lookX * gain; this.my += tc.lookY * gain * 0.8;
    const lean = this.device === 'touch' && !tc.looking && !lockedOn ? tc.x : 0;
    this.pressed.clear(); tc.spent();

    if (this.freeLook && !this.locked && this.device === 'kb') {
      const edge = (c: number) => (c < 0.06 ? -1 : c > 0.94 ? 1 : 0);
      this.mx += edge(this.cursorX) * 900 * dt; this.my += edge(this.cursorY) * 350 * dt;
    }
    const inv = s.invertY ? -1 : 1;
    const curve = (v: number) => v * Math.abs(v) ** 0.6;
    const turn = this.mx * CAMERA.mouseSens * s.sensitivity + curve(rx) * CAMERA.stickSens * s.sensitivity * dt;
    // Nobody has a third thumb: running sideways brings the camera round by itself.
    this.lookX = turn + lean * Math.abs(lean) * 0.85 * dt;
    this.lookY = (this.my * CAMERA.mouseSens * s.sensitivity + curve(ry) * CAMERA.stickSens * 0.7 * s.sensitivity * dt) * inv;
    // While locked on, a flick of the mouse or stick changes target.
    if (lockedOn) {
      this.flick = this.flick * Math.exp(-10 * dt) + this.mx;
      if (Math.abs(rx) < 0.3) this.flickArmed = true;
      if (Math.abs(this.flick) > 160) { i.lockSwitch = Math.sign(this.flick); this.flick = 0; }
      else if (this.flickArmed && Math.abs(rx) > 0.7) { i.lockSwitch = Math.sign(rx); this.flickArmed = false; }
    } else this.flick = 0;
    this.mx = this.my = 0;
  }
  /** Raw pad presses this frame, for menu navigation. */
  menuPressed: { any: Set<string> } = { any: new Set() };

  /** Call after every sim tick: an edge is seen by exactly one tick. */
  consumeEdges() {
    const i = this.intent;
    i.attackPressed = i.jumpPressed = i.dodgePressed = i.interactPressed = i.lockPressed = i.swapPressed = i.parryPressed = false;
    i.castSlot = i.command = -1;
    i.lockSwitch = 0;
  }
}

/** Swap on conflict, so no action is ever left without a key. */
export function rebind(b: Bindings, action: Action, code: string) {
  const slot = code.startsWith('Pad') ? 'pad' : 'kb';
  for (const other of ACTIONS) if (other !== action && b[other][slot] === code) b[other][slot] = b[action][slot];
  b[action][slot] = code;
}
