# Control Path

## Current Exact Path

1. `src/components/RoboControl.vue:32-52` maps W/S/A/D, Shift/Ctrl, Q/E/R/F/G/Z/X/C/V/B to a bit field. Mouse movement accumulates X/Y deltas and mouse buttons form a second bit field (`:54-72,249-326`).
2. Pointer capture is entered/exited in `enterCapture()`/`exitCapture()` (`:388-413`). Window blur and exit reset state and emit neutral; menus and HUD edit mode disable capture (`:343-347,415-425`; `src/views/Dashboard.vue:420-430,4873-4877`).
3. A `1000/75` ms interval calls `emitControlFrame()` (`RoboControl.vue:25-27,156-203`). Frames are emitted only for accumulated motion, held controls, state change, or a 250 ms neutral heartbeat. Therefore 75 Hz is the maximum callback/emission cadence under active input; idle traffic is approximately 4 Hz.
4. Dashboard receives `@control-frame` in `handleRoboControlFrame()` and calls `publishKeyboardMouseControl()` (`Dashboard.vue:2647-2710`). It allows one publish in flight and merges newer queued deltas/state while busy (`:2662-2701`).
5. The command uses topic and message type `KeyboardMouseControl`, QoS 0 (`:2674-2679`). `src/api-shim.ts:322-337` uses a dedicated validated protobuf encoder for its seven fields, then `:787-809` invokes Tauri.
6. `src-tauri/src/mqtt_client.rs:415-450` is the transport gateway: it checks current connection state and calls rumqttc publish. Publish failure returns an error; there is no application retry.

## Failure Handling

- **MQTT disconnected:** Dashboard returns before publish. While a key remains held or mouse motion continues, RoboControl can call that guard at about 75 Hz; the warning is emitted at most once per 3 seconds (`Dashboard.vue:2651-2659`). So “75 Hz console warning” is inaccurate: there may be ~75 Hz rejected attempts under active input, but warnings are throttled.
- **Publish already in flight:** newest frames are coalesced, limiting backlog and stale motion. This sacrifices individual samples intentionally.
- **Publish error/exception:** warning is throttled to once per second; no retry (`:2681-2695`).
- **Loss of focus/capture:** local state resets and neutral is emitted. Dashboard also forces neutral on capture loss (`:2716-2721`), so two neutral frames may occur.
- **Idle capture:** neutral heartbeat every 250 ms, not 75 Hz.
- **No controller device fallback:** no Gamepad/WebHID/serial abstraction was found. Keyboard and mouse are the only implemented control source.

## 2027 Boundary

Controller/client fusion is **CONFIRMED_2027**, but device APIs and command format are **UNKNOWN**. Introduce an input-source interface (keyboard/mouse and official controller implementations), normalize into a protocol-independent control intent, pass it through one safety/rate/authority policy, and only then encode for a selected transport. Do not encode guessed controller fields or merge reliable commands into the lossy motion queue.

Required safety invariants before implementation: single active authority, monotonic/freshness check, explicit fail-neutral, route/deactivation cleanup, bounded rate, separate realtime versus reliable command classes, and observable rejection reasons.
