import type { ControlIntent, ControlIntentControl } from './ControlIntent'

const INT32_MIN = -2147483648
const INT32_MAX = 2147483647

// Lettered controls retain their current names because the application has no
// stronger domain meaning for them yet. DOM key codes remain in this adapter.
const CONTROL_BY_CODE = new Map<string, ControlIntentControl>([
  ['KeyW', 'forward'],
  ['KeyS', 'backward'],
  ['KeyA', 'left'],
  ['KeyD', 'right'],
  ['ShiftLeft', 'shift'],
  ['ShiftRight', 'shift'],
  ['ControlLeft', 'control'],
  ['ControlRight', 'control'],
  ['KeyQ', 'q'],
  ['KeyE', 'e'],
  ['KeyR', 'r'],
  ['KeyF', 'f'],
  ['KeyG', 'g'],
  ['KeyZ', 'z'],
  ['KeyX', 'x'],
  ['KeyC', 'c'],
  ['KeyV', 'v'],
  ['KeyB', 'b']
])

const SEASON_2026_KEYBOARD_BIT_BY_CONTROL: Readonly<Record<ControlIntentControl, number>> = {
  forward: 1 << 0,
  backward: 1 << 1,
  left: 1 << 2,
  right: 1 << 3,
  shift: 1 << 4,
  control: 1 << 5,
  q: 1 << 6,
  e: 1 << 7,
  r: 1 << 8,
  f: 1 << 9,
  g: 1 << 10,
  z: 1 << 11,
  x: 1 << 12,
  c: 1 << 13,
  v: 1 << 14,
  b: 1 << 15
}

export interface KeyboardMouseInputState {
  readonly mouseDeltaX: number
  readonly mouseDeltaY: number
  readonly wheelDelta: number
  readonly leftButtonDown: boolean
  readonly rightButtonDown: boolean
  readonly middleButtonDown: boolean
  readonly pressedCodes: ReadonlySet<string>
}

export interface Season2026KeyboardMouseControlPayload {
  readonly mouseX: number
  readonly mouseY: number
  readonly mouseZ: number
  readonly leftButtonDown: boolean
  readonly rightButtonDown: boolean
  readonly midButtonDown: boolean
  readonly keyboardValue: number
}

function clampInt32(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.max(INT32_MIN, Math.min(INT32_MAX, Math.round(value)))
}

export function isKeyboardMouseControlCode(code: string): boolean {
  return CONTROL_BY_CODE.has(code)
}

export function keyboardMouseInputToControlIntent(input: KeyboardMouseInputState): ControlIntent {
  const pressedControls = new Set<ControlIntentControl>()
  const aimDeltaY = input.mouseDeltaY === 0 ? 0 : -input.mouseDeltaY

  for (const code of input.pressedCodes) {
    const control = CONTROL_BY_CODE.get(code)
    if (control) pressedControls.add(control)
  }

  return {
    aimDeltaX: input.mouseDeltaX,
    aimDeltaY,
    wheelDelta: input.wheelDelta,
    primaryButtonDown: input.leftButtonDown,
    secondaryButtonDown: input.rightButtonDown,
    middleButtonDown: input.middleButtonDown,
    pressedControls: [...pressedControls]
  }
}

export function controlIntentToSeason2026Payload(
  intent: ControlIntent
): Season2026KeyboardMouseControlPayload {
  let keyboardValue = 0

  for (const control of intent.pressedControls) {
    keyboardValue |= SEASON_2026_KEYBOARD_BIT_BY_CONTROL[control]
  }

  return {
    mouseX: clampInt32(intent.aimDeltaX),
    mouseY: clampInt32(intent.aimDeltaY),
    mouseZ: clampInt32(intent.wheelDelta),
    leftButtonDown: intent.primaryButtonDown,
    rightButtonDown: intent.secondaryButtonDown,
    midButtonDown: intent.middleButtonDown,
    keyboardValue
  }
}
