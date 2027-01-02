export const ACTIONS = ['forward', 'back', 'left', 'right', 'attack', 'parry', 'jump', 'dodge', 'lock', 'interact',
  'spell1', 'spell2', 'spell3', 'spell4', 'swap', 'dazzle', 'veil', 'lift', 'loadout', 'map', 'journal', 'craft', 'pause'] as const;
export type Action = (typeof ACTIONS)[number];
/** `kb` holds a KeyboardEvent.code or MouseN; `pad` holds a standard-mapping PadN. */
export type Bindings = Record<Action, { kb: string; pad: string }>;

export const ACTION_LABELS: Record<Action, string> = {
  forward: 'Move forward', back: 'Move back', left: 'Move left', right: 'Move right',
  attack: 'Attack (hold to charge)', parry: 'Parry', jump: 'Jump', dodge: 'Dodge (hold to gallop)',
  lock: 'Lock on', interact: 'Interact', spell1: 'Spell 1', spell2: 'Spell 2', spell3: 'Spell 3', spell4: 'Spell 4',
  swap: 'Next weapon', dazzle: 'Flicker: Dazzle', veil: 'Flicker: Dust Veil', lift: 'Flicker: Lift', loadout: 'Weapons and spells', map: 'Map', journal: 'Journal', craft: 'Upgrades', pause: 'Pause',
};

/** Movement on a pad is always the left stick. The d-pad belongs to Flicker. */
export const DEFAULT_BINDINGS: Bindings = {
  forward: { kb: 'KeyW', pad: '' }, back: { kb: 'KeyS', pad: '' },
  left: { kb: 'KeyA', pad: '' }, right: { kb: 'KeyD', pad: '' },
  attack: { kb: 'Mouse0', pad: 'Pad2' }, /** The button it is against the Snuffer. */ parry: { kb: 'Mouse2', pad: 'Pad4' }, jump: { kb: 'Space', pad: 'Pad0' },
  dodge: { kb: 'ShiftLeft', pad: 'Pad1' }, lock: { kb: 'Tab', pad: 'Pad11' },
  interact: { kb: 'KeyC', pad: 'Pad3' }, pause: { kb: 'Escape', pad: 'Pad9' },
  spell1: { kb: 'KeyQ', pad: 'Pad13' }, spell2: { kb: 'KeyE', pad: 'Pad5' }, spell3: { kb: 'KeyR', pad: 'Pad6' }, spell4: { kb: 'KeyF', pad: 'Pad7' },
  dazzle: { kb: 'Digit1', pad: 'Pad12' }, veil: { kb: 'Digit2', pad: 'Pad14' }, lift: { kb: 'Digit3', pad: 'Pad15' },
  swap: { kb: 'KeyX', pad: 'Pad10' }, loadout: { kb: 'KeyI', pad: '' }, map: { kb: 'KeyM', pad: 'Pad8' }, journal: { kb: 'KeyJ', pad: '' }, craft: { kb: 'KeyU', pad: '' },
};

export type Device = 'kb' | 'pad' | 'touch';
/** What each button on a phone screen is called. */
const TOUCH_NAMES: Record<Action, string> = {
  forward: 'Left side', back: 'Left side', left: 'Left side', right: 'Left side', attack: 'Attack', parry: 'Parry', jump: 'Jump', dodge: 'Dodge', lock: 'Lock', interact: 'Tap',
  spell1: 'Spell 1', spell2: 'Spell 2', spell3: 'Spell 3', spell4: 'Spell 4', swap: 'Weapon', dazzle: 'Dazzle', veil: 'Veil', lift: 'Lift', loadout: 'Bag', map: 'Map', journal: 'Map', craft: 'Map', pause: 'Pause',
};
export const keyName = (b: Bindings, a: Action, d: Device) => (d === 'touch' ? TOUCH_NAMES[a] : codeName(b[a][d]));

const PAD_NAMES = ['A / Cross', 'B / Circle', 'X / Square', 'Y / Triangle', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'L3', 'R3', 'D-pad up', 'D-pad down', 'D-pad left', 'D-pad right', 'Home'];
const KEY_NAMES: Record<string, string> = {
  Mouse0: 'Left click', Mouse1: 'Middle click', Mouse2: 'Right click', ShiftLeft: 'Left Shift', ShiftRight: 'Right Shift',
  ControlLeft: 'Left Ctrl', ControlRight: 'Right Ctrl', AltLeft: 'Left Alt', AltRight: 'Right Alt', Escape: 'Esc',
};
export function codeName(code: string): string {
  if (!code) return 'Not set';
  if (code.startsWith('Pad')) return PAD_NAMES[Number(code.slice(3))] ?? code;
  return KEY_NAMES[code] ?? code.replace(/^Key|^Digit/, '').replace(/^Arrow/, 'Arrow ');
}
