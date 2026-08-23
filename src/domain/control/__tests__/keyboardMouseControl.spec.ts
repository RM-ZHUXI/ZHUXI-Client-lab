import { describe, expect, it } from 'vitest'
import { createNeutralControlIntent, type ControlIntent } from '../ControlIntent'
import {
  controlIntentToSeason2026Payload,
  keyboardMouseInputToControlIntent,
  type KeyboardMouseInputState
} from '../keyboardMouseControl'

function payloadFor(
  pressedCodes: readonly string[],
  overrides: Partial<KeyboardMouseInputState> = {}
) {
  const intent = keyboardMouseInputToControlIntent({
    mouseDeltaX: 0,
    mouseDeltaY: 0,
    wheelDelta: 0,
    leftButtonDown: false,
    rightButtonDown: false,
    middleButtonDown: false,
    pressedCodes: new Set(pressedCodes),
    ...overrides
  })

  return { intent, payload: controlIntentToSeason2026Payload(intent) }
}

describe('keyboard/mouse ControlIntent compatibility', () => {
  it('keeps no input neutral', () => {
    const { intent, payload } = payloadFor([])

    expect(intent).toEqual(createNeutralControlIntent())
    expect(payload).toEqual({
      mouseX: 0,
      mouseY: 0,
      mouseZ: 0,
      leftButtonDown: false,
      rightButtonDown: false,
      midButtonDown: false,
      keyboardValue: 0
    })
  })

  it.each([
    ['W', 'KeyW', 1],
    ['S', 'KeyS', 2],
    ['A', 'KeyA', 4],
    ['D', 'KeyD', 8],
    ['left Shift', 'ShiftLeft', 16],
    ['right Shift', 'ShiftRight', 16],
    ['left Control', 'ControlLeft', 32],
    ['right Control', 'ControlRight', 32],
    ['Q', 'KeyQ', 64],
    ['E', 'KeyE', 128],
    ['R', 'KeyR', 256],
    ['F', 'KeyF', 512],
    ['G', 'KeyG', 1024],
    ['Z', 'KeyZ', 2048],
    ['X', 'KeyX', 4096],
    ['C', 'KeyC', 8192],
    ['V', 'KeyV', 16384],
    ['B', 'KeyB', 32768]
  ])('keeps %s keyboard semantics', (_label, code, keyboardValue) => {
    expect(payloadFor([code]).payload.keyboardValue).toBe(keyboardValue)
  })

  it('keeps simultaneous key and shared modifier semantics', () => {
    const { payload } = payloadFor(['KeyW', 'KeyD', 'ShiftLeft', 'ShiftRight', 'KeyQ'])

    expect(payload.keyboardValue).toBe(1 | 8 | 16 | 64)
  })

  it('keeps mouse rounding, Y direction, wheel, and button semantics', () => {
    const { intent, payload } = payloadFor([], {
      mouseDeltaX: 12.6,
      mouseDeltaY: 7.6,
      wheelDelta: -2.4,
      leftButtonDown: true,
      rightButtonDown: true,
      middleButtonDown: false
    })

    expect(intent).toMatchObject({
      aimDeltaX: 12.6,
      aimDeltaY: -7.6,
      wheelDelta: -2.4,
      primaryButtonDown: true,
      secondaryButtonDown: true,
      middleButtonDown: false
    })
    expect(payload).toEqual({
      mouseX: 13,
      mouseY: -8,
      mouseZ: -2,
      leftButtonDown: true,
      rightButtonDown: true,
      midButtonDown: false,
      keyboardValue: 0
    })
  })

  it('maps ControlIntent to the unchanged 2026 payload values', () => {
    const intent: ControlIntent = {
      aimDeltaX: -9,
      aimDeltaY: 11,
      wheelDelta: 3,
      primaryButtonDown: false,
      secondaryButtonDown: true,
      middleButtonDown: true,
      pressedControls: ['forward', 'right', 'control', 'b']
    }

    expect(controlIntentToSeason2026Payload(intent)).toEqual({
      mouseX: -9,
      mouseY: 11,
      mouseZ: 3,
      leftButtonDown: false,
      rightButtonDown: true,
      midButtonDown: true,
      keyboardValue: 1 | 8 | 32 | 32768
    })
  })

  it('keeps 32-bit rounding and bounds in the 2026 payload adapter', () => {
    const intent: ControlIntent = {
      aimDeltaX: Number.POSITIVE_INFINITY,
      aimDeltaY: 2147483647.6,
      wheelDelta: -2147483648.6,
      primaryButtonDown: false,
      secondaryButtonDown: false,
      middleButtonDown: false,
      pressedControls: []
    }

    expect(controlIntentToSeason2026Payload(intent)).toMatchObject({
      mouseX: 0,
      mouseY: 2147483647,
      mouseZ: -2147483648
    })
  })

  it('maps a neutral ControlIntent to the unchanged neutral payload', () => {
    expect(controlIntentToSeason2026Payload(createNeutralControlIntent())).toEqual({
      mouseX: 0,
      mouseY: 0,
      mouseZ: 0,
      leftButtonDown: false,
      rightButtonDown: false,
      midButtonDown: false,
      keyboardValue: 0
    })
  })
})
