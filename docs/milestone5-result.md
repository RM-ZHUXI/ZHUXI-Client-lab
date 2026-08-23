# Milestone 5 Result — Controller Intent Boundary

## Control path

Before:

`RoboControl.vue` keyboard/mouse handlers and accumulators → `createControlFrame()` → `emitControlFrame()` (75 Hz / 250 ms neutral heartbeat) → `Dashboard.vue:handleRoboControlFrame()` → `publishKeyboardMouseControl()` → `api-shim.ts:encodeKeyboardMouseControlPayload()` → Tauri `mqtt_publish`.

After:

`RoboControl.vue` keyboard/mouse handlers and accumulators → `keyboardMouseInputToControlIntent()` → `ControlIntent` → `Dashboard.vue:handleRoboControlIntent()` → `controlIntentToSeason2026Payload()` → unchanged `publishKeyboardMouseControl()` → unchanged `api-shim.ts:encodeKeyboardMouseControlPayload()` → Tauri `mqtt_publish`.

`RoboControl.vue` still owns input collection and scheduling. `keyboardMouseControl.ts` contains the device-to-intent adapter and the 2026 compatibility mapping. `Dashboard.vue` and `api-shim.ts` retain MQTT publishing and protobuf byte encoding respectively.

## Files changed

- Added `src/domain/control/ControlIntent.ts`.
- Added `src/domain/control/keyboardMouseControl.ts`.
- Added `src/domain/control/__tests__/keyboardMouseControl.spec.ts`.
- Updated `src/components/RoboControl.vue` to emit `ControlIntent` while retaining its existing scheduler and state-change rules.
- Updated `src/views/Dashboard.vue` to convert the intent to the existing 2026 payload immediately before the unchanged publisher.

## Characterization and verification

- Controller characterization: 24 tests passed. The suite covers neutral input, all existing keyboard bits, simultaneous/shared modifiers, mouse direction/rounding/wheel/buttons, int32 payload bounds, and intent-to-2026 payload compatibility.
- Robot characterization: 4 tests passed.
- SeasonProtocolProfile characterization: 6 tests passed.
- `vue-tsc --noEmit`: passed.
- `npm run build`: passed.
- Tauri smoke: `Dashboard → Settings → Telemetry → Dashboard` passed in the live WebView.
- Live W hold: mean/median interval 13.0 ms (about 77 Hz), consistent with the unchanged `1000 / 75` interval.
- Live neutral frames after key release: 259.7 ms and 259.5 ms apart, consistent with the unchanged 250 ms heartbeat quantized by the control timer.
- Live disconnected MQTT state: `connected: false`; control frames made zero publish calls. Two warnings were observed 3118.9 ms apart, consistent with the unchanged 3000 ms throttle and heartbeat quantization.
- Live mouse sample: X `12.6`, raw Y `7.6`, wheel delta `+240`, and all three buttons became intent X `12.6`, Y `-7.6`, wheel `-2`, and all three buttons down. The 2026 adapter retains the previous integer payload rounding.

## Runtime result

Runtime behavior change: **NONE**. The 75 Hz scheduler, 250 ms neutral heartbeat, 3 s warning throttle, keyboard mapping, mouse mapping, neutral payload, disconnected behavior, MQTT topic/QoS, in-flight merge behavior, and protobuf encoder are unchanged.

No Rust, protobuf, protocol-profile, robot-roster, Telemetry, controller transport, video, UDP, Map, AI, or TeamLink runtime files were changed. No dependency was added.

## Intentionally not implemented

RoboMaster 2027 Custom Controller support is **NOT implemented**. `ControlPolicy`, deadman behavior, stale-input timeout, window-focus safety, disconnect neutralization, and device-health logic remain deferred to a later milestone.
