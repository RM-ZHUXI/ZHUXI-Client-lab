import { createNeutralControlIntent, type ControlIntent } from './ControlIntent'

export interface ControlSafetyContext {
  readonly transportConnected: boolean
  readonly operatorFocused: boolean
  readonly documentVisible: boolean
}

export interface ControlSafetyResult {
  readonly decision: 'allow' | 'neutralize'
  readonly intent: ControlIntent
}

export function applyControlSafetyPolicy(
  intent: ControlIntent,
  context: ControlSafetyContext
): ControlSafetyResult {
  if (!context.operatorFocused || !context.documentVisible) {
    return { decision: 'neutralize', intent: createNeutralControlIntent() }
  }

  return { decision: 'allow', intent }
}
