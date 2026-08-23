import type { ControlIntent } from './ControlIntent'

export interface ControlSafetyContext {
  readonly transportConnected: boolean
}

export interface ControlSafetyResult {
  readonly decision: 'allow'
  readonly intent: ControlIntent
}

export function applyLegacy2026ControlSafetyPolicy(
  intent: ControlIntent,
  _context: ControlSafetyContext
): ControlSafetyResult {
  return { decision: 'allow', intent }
}
