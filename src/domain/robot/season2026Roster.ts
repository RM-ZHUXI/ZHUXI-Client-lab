import type { RobotIdentity, RobotRole, RobotRoster, RobotTeam } from './RobotIdentity'

export const SEASON_2026_ROBOTS_PER_TEAM = 7

const SLOT_ROLES: readonly RobotRole[] = [
  'hero',
  'engineer',
  'infantry',
  'infantry',
  'infantry',
  'drone',
  'sentry'
]

function createTeamRoster(team: RobotTeam): RobotIdentity[] {
  const idOffset = team === 'red' ? 0 : 100
  const displayPrefix = team === 'red' ? 'R' : 'B'

  return SLOT_ROLES.map((role, index) => {
    const slot = index + 1
    return Object.freeze({
      id: idOffset + slot,
      team,
      role,
      slot,
      displayId: `${displayPrefix}${slot}`
    })
  })
}

export const season2026RobotRoster: RobotRoster = Object.freeze([
  ...createTeamRoster('red'),
  ...createTeamRoster('blue')
])

// The current Telemetry prototype intentionally omits infantry slot 5.
export const season2026TelemetryRoster: RobotRoster = Object.freeze(
  season2026RobotRoster.filter((robot) => robot.slot !== 5)
)

export function getSeason2026RobotTeam(robotId: number): RobotTeam {
  return robotId < 100 ? 'red' : 'blue'
}

export function getSeason2026RobotIdByHealthIndex(index: number): number {
  return index < SEASON_2026_ROBOTS_PER_TEAM
    ? index + 1
    : index - SEASON_2026_ROBOTS_PER_TEAM + 101
}
