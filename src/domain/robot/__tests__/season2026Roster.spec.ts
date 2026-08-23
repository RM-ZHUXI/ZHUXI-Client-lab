import { describe, expect, it } from 'vitest'
import {
  SEASON_2026_ROBOTS_PER_TEAM,
  getSeason2026RobotIdByHealthIndex,
  getSeason2026RobotTeam,
  season2026RobotRoster,
  season2026TelemetryRoster
} from '../season2026Roster'

describe('season2026RobotRoster', () => {
  it('defines the seven health slots for each team', () => {
    expect(season2026RobotRoster).toHaveLength(14)
    expect(season2026RobotRoster.filter(({ team }) => team === 'red').map(({ id }) => id)).toEqual([
      1, 2, 3, 4, 5, 6, 7
    ])
    expect(season2026RobotRoster.filter(({ team }) => team === 'blue').map(({ id }) => id)).toEqual([
      101, 102, 103, 104, 105, 106, 107
    ])
    expect(new Set(season2026RobotRoster.map(({ id }) => id)).size).toBe(14)
    expect(SEASON_2026_ROBOTS_PER_TEAM).toBe(7)
  })

  it('assigns the established 2026 roles to both teams', () => {
    expect(season2026RobotRoster.map(({ role }) => role)).toEqual([
      'hero', 'engineer', 'infantry', 'infantry', 'infantry', 'drone', 'sentry',
      'hero', 'engineer', 'infantry', 'infantry', 'infantry', 'drone', 'sentry'
    ])

    expect(season2026RobotRoster.find(({ id }) => id === 1)?.role).toBe('hero')
    expect(season2026RobotRoster.find(({ id }) => id === 101)?.role).toBe('hero')
    expect(season2026RobotRoster.find(({ id }) => id === 2)?.role).toBe('engineer')
    expect(season2026RobotRoster.find(({ id }) => id === 102)?.role).toBe('engineer')
    expect(season2026RobotRoster.find(({ id }) => id === 6)?.role).toBe('drone')
    expect(season2026RobotRoster.find(({ id }) => id === 106)?.role).toBe('drone')
  })

  it('preserves the current telemetry labels and slot-five omission', () => {
    expect(season2026TelemetryRoster.map(({ displayId }) => displayId)).toEqual([
      'R1', 'R2', 'R3', 'R4', 'R6', 'R7',
      'B1', 'B2', 'B3', 'B4', 'B6', 'B7'
    ])
  })

  it('centralizes the legacy team and health-index mappings', () => {
    expect(getSeason2026RobotTeam(1)).toBe('red')
    expect(getSeason2026RobotTeam(101)).toBe('blue')
    expect(Array.from({ length: 14 }, (_, index) => getSeason2026RobotIdByHealthIndex(index))).toEqual([
      1, 2, 3, 4, 5, 6, 7, 101, 102, 103, 104, 105, 106, 107
    ])
  })
})
