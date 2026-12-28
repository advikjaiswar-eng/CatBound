export const ACTIONS = ['forward', 'back', 'left', 'right', 'attack', 'jump', 'dodge', 'lock', 'interact', 'pause'] as const;
export type Action = (typeof ACTIONS)[number];
/** `kb` holds a KeyboardEvent.code or MouseN; `pad` holds a standard-mapping PadN. */
export type Bindings = Record<Action, { kb: string; pad: string }>;

export const ACTION_LABELS: Record<Action, string> = {
  forward: 'Move forward', back: 'Move back', left: 'Move left', right: 'Move right',
  attack: 'Attack (hold to charge)', jump: 'Jump', dodge: 'Dodge (hold to gallop)',
  lock: 'Lock on', interact: 'Interact', pause: 'Pause',
};

/** Movement on a pad is always the left stick; the d-pad is a fallback. */
export const DEFAULT_BINDINGS: Bindings = {
  forward: { kb: 'KeyW', pad: 'Pad12' }, back: { kb: 'KeyS', pad: 'Pad13' },
  left: { kb: 'KeyA', pad: 'Pad14' }, right: { kb: 'KeyD', pad: 'Pad15' },
  attack: { kb: 'Mouse0', pad: 'Pad2' }, jump: { kb: 'Space', pad: 'Pad0' },
  dodge: { kb: 'ShiftLeft', pad: 'Pad1' }, lock: { kb: 'Tab', pad: 'Pad11' },
  interact: { kb: 'KeyC', pad: 'Pad3' }, pause: { kb: 'Escape', pad: 'Pad9' },
};

const PAD_NAMES = ['A / Cross', 'B / Circle', 'X / Square', 'Y / Triangle', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'L3', 'R3', 'D-pad up', 'D-pad down', 'D-pad left', 'D-pad right', 'Home'];
const KEY_NAMES: Record<string, string> = {
  Mouse0: 'Left click', Mouse1: 'Middle click', Mouse2: 'Right click', ShiftLeft: 'Left Shift', ShiftRight: 'Right Shift',
  ControlLeft: 'Left Ctrl', ControlRight: 'Right Ctrl', AltLeft: 'Left Alt', AltRight: 'Right Alt', Escape: 'Esc',
};
export function codeName(code: string): string {
  if (code.startsWith('Pad')) return PAD_NAMES[Number(code.slice(3))] ?? code;
  return KEY_NAMES[code] ?? code.replace(/^Key|^Digit/, '').replace(/^Arrow/, 'Arrow ');
}
