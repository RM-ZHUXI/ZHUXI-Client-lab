# Dataflow Map

## Match Data

`MQTT broker` → `src-tauri/src/mqtt_client.rs:mqtt_connect` (event loop, max 64 messages or 16 ms batch) → Tauri `mqtt-message-batch` → `src/api-shim.ts` listener/queue → `src/mqtt/mqttDecoder.worker.ts` → `src/mqtt/mqttPayloadDecoder.ts:decodeMqttEventPayload` → `src/utils/mqtt_protocol.ts:parseTopicType` → `src/store/modules/mqtt_data.ts:handleMessage` → Vue computed state/panels.

GameStatus specifically terminates at `mqtt_data.ts:updateGameStatus`. The topic tail must resolve to `GameStatus`, generated JSON must contain that message, the Pascal mapping must yield `game_status`, and the store switch must retain its handler; all four gates matter.

## Video

`UDP sender` → `src-tauri/src/udp_bridge.rs:udp_stream_start` → 8-byte header parse/reassembly (`udp_bridge/assembly.rs`) → codec detection (`udp_bridge/codec_detect.rs`) → `src-tauri/src/video_decoder.rs:SmartDecoder` for compressed input → JPEG encoding/MJPEG loopback server → `src/views/Dashboard.vue` MJPEG `<img>` and canvas → detection/overlay and display.

The fallback Tauri Channel format is parsed in `src/api-shim.ts:120-152`, but the normal current output is forced backend MJPEG by `udp_bridge.rs:298-319`.

## Control

`Keyboard + mouse` → `src/components/RoboControl.vue:emitControlFrame` → `src/views/Dashboard.vue:handleRoboControlFrame/publishKeyboardMouseControl` → `src/api-shim.ts:encodeMqttCommandPayload` → `window.__TAURI__.core.invoke('mqtt_publish')` → `src-tauri/src/mqtt_client.rs:mqtt_publish/publish_internal` → `MQTT broker`.

Other manual commands originate in `src/components/MqttCommandPanel.vue` and converge only at the generic shim/Rust transport gateway. There is no common business-safety policy before convergence.

## Telemetry

`Robot/field protobuf messages` → Match Data chain → `src/store/modules/mqtt_data.ts` update functions (`updateGlobalUnitStatus`, `updateRobotModuleStatus`, etc.) → Dashboard robot status components such as `src/components/Dashboard/RobotStatus/RobotModuleStatus.vue` and `src/components/Dashboard/MiniMap.vue`.

`src/views/Telemetry.vue` is a separate local simulation: it seeds random R/B robots, animates them, uses normalized 0–100 coordinates, and loads `/Map.png`. It is not downstream of the MQTT telemetry store.

## AI Advisory Data

`Dashboard video element/canvas or backend latest MJPEG` → `src/components/Dashboard/DetectionService.vue:captureFrame/tick` → `window.api.shm.detectLatestMjpeg` or `sendProtocolData` → `src-tauri/src/shm_bridge.rs` → external local detector → mapped detections → Pinia `updateDetections` → Dashboard overlay/statistics.

There is no detection→control or detection→MQTT edge in the inspected implementation.
