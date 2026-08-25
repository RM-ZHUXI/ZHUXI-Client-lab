import type { FieldProfile, FieldScreenPoint } from './FieldProfile'

export const field2026 = Object.freeze({
  id: '2026',
  mapResource: '/Map.png',
  widthMeters: 28,
  heightMeters: 15
} as const satisfies FieldProfile)

// Center origin; world +X points right and world +Y points up while screen +Y points down.
export function worldToField2026Screen(
  worldX: number,
  worldY: number,
  screenWidth: number,
  screenHeight: number
): FieldScreenPoint {
  return {
    x: ((worldX + field2026.widthMeters / 2) / field2026.widthMeters) * screenWidth,
    y: ((field2026.heightMeters / 2 - worldY) / field2026.heightMeters) * screenHeight
  }
}
