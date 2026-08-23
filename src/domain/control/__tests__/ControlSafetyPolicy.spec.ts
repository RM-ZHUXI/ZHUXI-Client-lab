import { describe, expect, it } from 'vitest'
import { createNeutralControlIntent, type ControlIntent } from '../ControlIntent'
import {
  applyControlSafetyPolicy,
  type ControlSafetyContext
} from '../ControlSafetyPolicy'
import {
  controlIntentToSeason2026Payload,
  keyboardMouseInputToControlIntent
} from '../keyboardMouseControl'

const CONNECTED_CONTEXT: ControlSafetyContext = {
  transportConnected: true,
  operatorFocused: true,
  documentVisible: true
}
const DISCONNECTED_CONTEXT: ControlSafetyContext = {
  ...CONNECTED_CONTEXT,
  transportConnected: false
}

function createIntent(overrides: Partial<ControlIntent> = {}): ControlIntent {
  return {
    aimDeltaX: 0,
    aimDeltaY: 0,
    wheelDelta: 0,
    primaryButtonDown: false,
    secondaryButtonDown: false,
    middleButtonDown: false,
    pressedControls: [],
    ...overrides
  }
}

function expectAllowedUnchanged(
  intent: ControlIntent,
  context: ControlSafetyContext = CONNECTED_CONTEXT
): void {
  const result = applyControlSafetyPolicy(intent, context)

  expect(result.decision).toBe('allow')
  expect(result.intent).toBe(intent)
  expect(result.intent).toEqual(intent)
}

const mouseIntent = keyboardMouseInputToControlIntent({
  mouseDeltaX: 12.6,
  mouseDeltaY: 7.6,
  wheelDelta: -2.4,
  leftButtonDown: true,
  rightButtonDown: true,
  middleButtonDown: false,
  pressedCodes: new Set()
})

const representativeIntents: Array<[string, ControlIntent]> = [
  ['neutral', createNeutralControlIntent()],
  ['forward', createIntent({ pressedControls: ['forward'] })],
  ['backward', createIntent({ pressedControls: ['backward'] })],
  [
    'combined keyboard',
    createIntent({ pressedControls: ['forward', 'right', 'shift', 'q'] })
  ],
  ['mouse', mouseIntent]
]

describe('focused control safety policy compatibility', () => {
  it('allows a neutral intent unchanged', () => {
    expectAllowedUnchanged(createNeutralControlIntent())
  })

  it('allows a forward intent unchanged', () => {
    expectAllowedUnchanged(createIntent({ pressedControls: ['forward'] }))
  })

  it('allows a backward intent unchanged', () => {
    expectAllowedUnchanged(createIntent({ pressedControls: ['backward'] }))
  })

  it('allows combined keyboard input unchanged', () => {
    const intent = createIntent({ pressedControls: ['forward', 'right', 'shift', 'q'] })
    const result = applyControlSafetyPolicy(intent, CONNECTED_CONTEXT)

    expect(result.intent).toBe(intent)
    expect(controlIntentToSeason2026Payload(result.intent).keyboardValue).toBe(89)
  })

  it('allows mouse-derived input unchanged', () => {
    const result = applyControlSafetyPolicy(mouseIntent, CONNECTED_CONTEXT)

    expect(result.intent).toBe(mouseIntent)
    expect(controlIntentToSeason2026Payload(result.intent)).toEqual({
      mouseX: 13,
      mouseY: -8,
      mouseZ: -2,
      leftButtonDown: true,
      rightButtonDown: true,
      midButtonDown: false,
      keyboardValue: 0
    })
  })

  it('does not mutate frozen intent or context objects', () => {
    const intent: ControlIntent = Object.freeze({
      ...createIntent(),
      aimDeltaX: 4,
      pressedControls: Object.freeze(['forward', 'right'] as const)
    })
    const context: ControlSafetyContext = Object.freeze({
      transportConnected: false,
      operatorFocused: true,
      documentVisible: true
    })
    const intentBefore = JSON.stringify(intent)
    const contextBefore = JSON.stringify(context)

    const result = applyControlSafetyPolicy(intent, context)

    expect(result.intent).toBe(intent)
    expect(JSON.stringify(intent)).toBe(intentBefore)
    expect(JSON.stringify(context)).toBe(contextBefore)
  })

  it('still allows intent when transport is disconnected', () => {
    const intent = createIntent({ pressedControls: ['forward'] })

    expectAllowedUnchanged(intent, DISCONNECTED_CONTEXT)
  })

  it.each(representativeIntents)(
    'keeps the %s 2026 payload equivalent',
    (_label, intent) => {
      const result = applyControlSafetyPolicy(intent, CONNECTED_CONTEXT)

      expect(controlIntentToSeason2026Payload(result.intent)).toEqual(
        controlIntentToSeason2026Payload(intent)
      )
    }
  )
})
