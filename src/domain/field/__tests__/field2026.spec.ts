import { describe, expect, it } from 'vitest'
import { field2026, worldToField2026Screen } from '../field2026'

const SCREEN_WIDTH = 420
const SCREEN_HEIGHT = 225

describe('2026 field profile', () => {
  it('preserves the current field dimensions and map resource', () => {
    expect(field2026).toMatchObject({
      id: '2026',
      mapResource: '/Map.png',
      widthMeters: 28,
      heightMeters: 15
    })
  })

  it('keeps the field origin at the center of the screen', () => {
    expect(worldToField2026Screen(0, 0, SCREEN_WIDTH, SCREEN_HEIGHT)).toEqual({
      x: 210,
      y: 112.5
    })
  })

  it.each([
    { name: 'top-left', world: [-14, 7.5], screen: { x: 0, y: 0 } },
    { name: 'top-right', world: [14, 7.5], screen: { x: 420, y: 0 } },
    { name: 'bottom-left', world: [-14, -7.5], screen: { x: 0, y: 225 } },
    { name: 'bottom-right', world: [14, -7.5], screen: { x: 420, y: 225 } }
  ])('preserves the $name boundary conversion', ({ world, screen }) => {
    expect(worldToField2026Screen(world[0], world[1], SCREEN_WIDTH, SCREEN_HEIGHT)).toEqual(
      screen
    )
  })

  it('preserves scale and the world-up to screen-down Y conversion', () => {
    expect(worldToField2026Screen(7, 3.75, SCREEN_WIDTH, SCREEN_HEIGHT)).toEqual({
      x: 315,
      y: 56.25
    })
  })

  it('preserves the existing unclamped projection outside field bounds', () => {
    expect(worldToField2026Screen(28, 15, SCREEN_WIDTH, SCREEN_HEIGHT)).toEqual({
      x: 630,
      y: -112.5
    })
  })

  it('is frozen and is not mutated by projection callers', () => {
    const before = { ...field2026 }

    expect(Object.isFrozen(field2026)).toBe(true)
    expect(
      Reflect.set(
        field2026 as unknown as Record<string, unknown>,
        'widthMeters',
        99
      )
    ).toBe(false)

    worldToField2026Screen(1, 2, SCREEN_WIDTH, SCREEN_HEIGHT)
    expect(field2026).toEqual(before)
  })
})
