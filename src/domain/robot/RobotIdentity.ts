export type RobotTeam = 'red' | 'blue'

export type RobotRole =
  | 'hero'
  | 'engineer'
  | 'infantry'
  | 'drone'
  | 'sentry'
  | 'radar'
  | 'balance'

export interface RobotIdentity {
  readonly id: number
  readonly team: RobotTeam
  readonly role: RobotRole
  readonly slot: number
  readonly displayId: string
}

export type RobotRoster = readonly RobotIdentity[]
