# Milestone 6 Result — Controller Safety Boundary Foundation

## Control path

Before:

`RoboControl.vue` handlers and accumulators → `keyboardMouseInputToControlIntent()` → `ControlIntent` → `Dashboard.vue:handleRoboControlIntent()` → `controlIntentToSeason2026Payload()` → `publishKeyboardMouseControl()` → `api-shim.ts` protobuf encoder → Tauri MQTT.

After:

`RoboControl.vue` handlers and accumulators → `keyboardMouseInputToControlIntent()` → `ControlIntent` → `Dashboard.vue:encodeApprovedControlIntent()` → `applyLegacy2026ControlSafetyPolicy()` → allowed original intent → `controlIntentToSeason2026Payload()` → unchanged publisher and protobuf encoder → Tauri MQTT.

The capture-loss neutral frame follows the same pass-through seam before encoding. The pre-existing raw `KeyboardMouseControl` debug publisher is outside the `RoboControl` intent path and is not claimed as policy-covered by this milestone.

## Policy implementation

- `ControlSafetyContext` contains only the existing `transportConnected` signal.
- `ControlSafetyResult` has one possible Milestone 6 decision: `allow`.
- `applyLegacy2026ControlSafetyPolicy()` is pure, returns the exact input intent reference, and ignores connection state intentionally.
- It owns no timer, queue, transport, encoder, or lifecycle behavior.
- No block, neutralize, deadman, focus, freshness, device-health, or disconnect transition is active.

## Files changed

- Added `src/domain/control/ControlSafetyPolicy.ts`.
- Added `src/domain/control/__tests__/ControlSafetyPolicy.spec.ts`.
- Added `docs/controller-safety-plan.md`.
- Added `docs/milestone6-result.md`.
- Updated `src/views/Dashboard.vue` to apply the pass-through policy immediately before the existing 2026 encoder.

## Characterization and verification

- Controller intent characterization: 24 tests passed.
- Controller safety characterization: 12 tests passed, including identity, non-mutation, disconnected pass-through, and representative 2026 payload equivalence.
- Robot characterization: 4 tests passed.
- SeasonProtocolProfile characterization: 6 tests passed.
- `vue-tsc --noEmit`: passed.
- `npm run build`: passed (247 modules transformed).
- Tauri smoke: `Dashboard → Settings → Telemetry → Dashboard` passed in the live WebView.
- Live W hold: 34 held frames; mean interval 12.994 ms, median 13.0 ms, observed rate 76.959 Hz. Milestone 5 baseline was about 13.0 ms / 77 Hz.
- Live neutral heartbeat: gaps 261.0 ms and 259.1 ms, mean 260.05 ms. Milestone 5 baseline gaps were 259.7 ms and 259.5 ms.
- Live mouse sample: intent X `12.6`, Y `-7.6`, wheel `-2`, and all three buttons down, matching the Milestone 5 characterization.
- Live disconnected state: `{ status: 'error', connected: false }` before and after a 6.8 s control hold; MQTT publish calls remained zero.
- Live warning throttle: two warnings, 3003.3 ms apart. Milestone 5 baseline was 3118.9 ms; both preserve the existing greater-than-3000 ms throttle.

## Runtime result

Runtime behavior change: **NONE**. The policy is an identity seam. Scheduler ownership, 75 Hz tick, 250 ms neutral heartbeat, keyboard/mouse mappings, capture entry/exit neutral behavior, disconnected drop behavior, warning throttle, publisher queue, MQTT topic/QoS, and protobuf encoding remain unchanged.

No Rust, protobuf, protocol-profile, season-roster, Telemetry, controller transport, video, UDP, Map, AI, or TeamLink runtime file changed. No dependency was added.

## Future rules intentionally deferred

Window focus loss, stale input, input-device disconnect, application exit, controller-health failure, MQTT disconnect neutralization/lock, and active queue handling are documented in `docs/controller-safety-plan.md`; every one is **NOT IMPLEMENTED**.
