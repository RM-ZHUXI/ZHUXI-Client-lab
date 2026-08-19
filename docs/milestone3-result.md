# Milestone 3 Result — Extract the 2026 Season Protocol Profile

## Goal

Move existing 2026 protocol assumptions behind a small readonly profile without changing runtime behavior or adding any 2027 contract.

## Actual Changes

- Added `SeasonProtocolProfile` with readonly MQTT, UDP and message-name mapping fields.
- Added frozen `season2026` data containing the exact existing endpoint values, ordered 26 topics and mapping.
- Kept `DEFAULT_MQTT_CONFIG`, `DEFAULT_UDP_CONFIG` and `parseTopicType()` as compatibility entry points.
- Added six Vitest characterization tests and the minimal test script/dependency.

## Characterization

| Item | Before | After | Diff |
|---|---|---|---|
| MQTT endpoint | `mqtt://192.168.12.1:3333`, port 3333 | same | NONE |
| UDP endpoint | `0.0.0.0:3334` | same | NONE |
| Topics | 26, existing order/set | 26, same order/set | NONE |
| Direct message mapping | 41 existing name→`MessageType` entries | same 41 entries | NONE |
| Prefix/snake compatibility | existing `parseTopicType()` fallbacks | unchanged | NONE |

## Verification

- Protocol unit tests: PASS (1 file, 6 tests).
- Strict TypeScript check: PASS.
- Frontend production build: PASS (243 modules).
- Cargo check: PASS.
- Tauri smoke: PASS, 137 seconds.
- Dashboard → Settings → Telemetry → Dashboard: PASS.
- No broker: MQTT `error`, `connected=false`, matching baseline.
- UDP/video idle: `running=false`, zero frames/errors, video paused with no source.

## Behavior

Runtime behavior change: **NONE**.

No 2027 profile, protocol, Heavy Robot, controller, TeamLink, map, store, Rust, video, control or AI change was introduced.
