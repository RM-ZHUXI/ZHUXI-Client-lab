# Milestone 8 Result — Field Profile Foundation

## Field ownership before

- `src/components/Dashboard/MiniMap.vue` owned the active `/Map.png` fallback, `28` m × `15` m dimensions, and centered world-to-canvas formula.
- `resources/HUDPanel/MiniMap.xml` normally overrode that fallback with the same `/Map.png` literal.
- `src/views/Telemetry.vue` is a separate 0–100 normalized simulation and does not use the MiniMap metric transform.
- `resources/MapConfig/USIng.xml` and the terrain data have no discovered runtime consumer.

## Field ownership after

- `src/domain/field/FieldProfile.ts` defines the minimal read-only profile shape.
- `src/domain/field/field2026.ts` owns the current profile values and exact 2026 world-to-screen projection.
- `MiniMap.vue` retains its existing `worldToCanvas()` caller seam and delegates to the 2026 field helper.
- The HUD template no longer overrides the profile-backed default map resource. Its sizing and all rendering behavior are unchanged.
- Telemetry remains deliberately separate and unchanged.

## Current 2026 profile

- ID: `2026`
- Map resource: `/Map.png`
- Field dimensions: `28` m × `15` m
- Coordinates: origin at field center; world +X points right; world +Y points up; screen +Y points down.
- Transform remains unclamped and has no screen-to-world inverse.
- No zones or landmarks exist as runtime domain objects; field features remain baked into the unchanged bitmap.

Both tracked map copies remain byte-identical at 1,164,109 bytes with SHA-256 `AACFA09B256C1524969BD0A529DAE8979030D88553B6B9615CD79F22E0495EB7`.

## Characterization

Using the existing 420 × 225 HUD size:

- Origin `(0, 0)` → `(210, 112.5)`.
- Corners `(-14, 7.5)`, `(14, 7.5)`, `(-14, -7.5)`, `(14, -7.5)` → `(0, 0)`, `(420, 0)`, `(0, 225)`, `(420, 225)`.
- Interior `(7, 3.75)` → `(315, 56.25)`.
- Existing no-clamp behavior `(28, 15)` → `(630, -112.5)`.
- The profile is readonly in TypeScript, frozen at runtime, and unchanged by projection calls.

## Verification

- Field characterization: 9 tests passed.
- Controller intent: 24 tests passed.
- Controller safety: 12 tests passed.
- Focus-loss safety: 9 tests passed.
- Robot characterization: 4 tests passed.
- SeasonProtocolProfile characterization: 6 tests passed.
- `vue-tsc --noEmit`: passed.
- `npm run build`: passed (248 modules transformed).
- Live Tauri smoke: pending because the desktop launch approval was unavailable; no alternate launch path was used.

## Runtime result

Expected runtime behavior change: **NONE**. Automated tests and production build preserve the current path. No 2027 field, map selector, tunnel/high-ground data, semantic zones, inverse transform, or Telemetry rewrite was added.
