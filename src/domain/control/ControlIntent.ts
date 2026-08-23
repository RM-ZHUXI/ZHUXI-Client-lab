export type ControlIntentControl =
  | 'forward'
  | 'backward'
  | 'left'
  | 'right'
  | 'shift'
  | 'control'
  | 'q'
  | 'e'
  | 'r'
  | 'f'
  | 'g'
  | 'z'
  | 'x'
  | 'c'
  | 'v'
  | 'b'

export interface ControlIntent {
  readonly aimDeltaX: number
  readonly aimDeltaY: number
  readonly wheelDelta: number
  readonly primaryButtonDown: boolean
  readonly secondaryButtonDown: boolean
  readonly middleButtonDown: boolean
  readonly pressedControls: readonly ControlIntentControl[]
}

export function createNeutralControlIntent(): ControlIntent {
  return {
    aimDeltaX: 0,
    aimDeltaY: 0,
    wheelDelta: 0,
    primaryButtonDown: false,
    secondaryButtonDown: false,
    middleButtonDown: false,
    pressedControls: []
  }
}
