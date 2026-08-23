import { describe, expect, it } from 'vitest'
import { createNeutralControlIntent, type ControlIntent } from '../ControlIntent'
import {
  applyControlSafetyPolicy,
  type ControlSafetyContext
} from '../ControlSafetyPolicy'
import { controlIntentToSeason2026Payload } from '../keyboardMouseControl'

const TRUSTED_CONTEXT: ControlSafetyContext = {
  transportConnected: true,
  operatorFocused: true,
  documentVisible: true
}

const UNFOCUSED_CONTEXT: ControlSafetyContext = {
  ...TRUSTED_CONTEXT,
  operatorFocused: false
}

const HIDDEN_CONTEXT: ControlSafetyContext = {
  ...TRUSTED_CONTEXT,
  documentVisible: false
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

function expectNeutralized(intent: ControlIntent, context: ControlSafetyContext): void {
  const result = applyControlSafetyPolicy(intent, context)

  expect(result.decision).toBe('neutralize')
  expect(result.intent).toEqual(createNeutralControlIntent())
  expect(result.intent).not.toBe(intent)
}

describe('focus-loss control safety', () => {
  it('allows focused neutral intent unchanged', () => {
    const intent = createNeutralControlIntent()
    const result = applyControlSafetyPolicy(intent, TRUSTED_CONTEXT)

    expect(result).toEqual({ decision: 'allow', intent })
    expect(result.intent).toBe(intent)
  })

  it('allows focused forward intent unchanged', () => {
    const intent = createIntent({ pressedControls: ['forward'] })
    const result = applyControlSafetyPolicy(intent, TRUSTED_CONTEXT)

    expect(result.decision).toBe('allow')
    expect(result.intent).toBe(intent)
  })

  it('allows focused mouse intent unchanged', () => {
    const intent = createIntent({
      aimDeltaX: 12.6,
      aimDeltaY: -7.6,
      wheelDelta: -2,
      primaryButtonDown: true
    })
    const result = applyControlSafetyPolicy(intent, TRUSTED_CONTEXT)

    expect(result.decision).toBe('allow')
    expect(result.intent).toBe(intent)
  })

  it('neutralizes forward intent when operator focus is lost', () => {
    expectNeutralized(createIntent({ pressedControls: ['forward'] }), UNFOCUSED_CONTEXT)
  })

  it('neutralizes combined keyboard intent when operator focus is lost', () => {
    expectNeutralized(
      createIntent({ pressedControls: ['forward', 'right', 'shift', 'q'] }),
      UNFOCUSED_CONTEXT
    )
  })

  it('neutralizes mouse and button intent when operator focus is lost', () => {
    expectNeutralized(
      createIntent({
        aimDeltaX: 21,
        aimDeltaY: -9,
        wheelDelta: 2,
        primaryButtonDown: true,
        secondaryButtonDown: true,
        middleButtonDown: true
      }),
      UNFOCUSED_CONTEXT
    )
  })

  it('neutralizes active intent when the document is hidden', () => {
    expectNeutralized(
      createIntent({ pressedControls: ['forward', 'right'], primaryButtonDown: true }),
      HIDDEN_CONTEXT
    )
  })

  it('does not mutate the original active intent or safety context', () => {
    const intent: ControlIntent = Object.freeze({
      ...createIntent({ aimDeltaX: 4 }),
      pressedControls: Object.freeze(['forward'] as const)
    })
    const context = Object.freeze(UNFOCUSED_CONTEXT)
    const intentBefore = JSON.stringify(intent)
    const contextBefore = JSON.stringify(context)

    applyControlSafetyPolicy(intent, context)

    expect(JSON.stringify(intent)).toBe(intentBefore)
    expect(JSON.stringify(context)).toBe(contextBefore)
  })

  it('encodes neutralized output as the exact existing 2026 neutral payload', () => {
    const result = applyControlSafetyPolicy(
      createIntent({ pressedControls: ['forward'], primaryButtonDown: true }),
      UNFOCUSED_CONTEXT
    )

    expect(controlIntentToSeason2026Payload(result.intent)).toEqual({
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
