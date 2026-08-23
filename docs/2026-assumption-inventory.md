# 2026 Codebase Archaeology & Assumption Inventory

> Baseline: `season-2027` working tree, inspected 2026-08-19. This is an evidence inventory, not a 2027 design. No 2027 wire field, topic, robot ID, or rule value is inferred.

## Executive Summary

The application is a Vue/Tauri desktop client with four materially different data paths: MQTT match data and commands, UDP video, local AI IPC, and configuration resources. The strongest migration hazard is not any single hard-coded value; it is the repeated projection of the 2026 protocol and role model into topic lists, generated schema, handwritten TypeScript types, store dispatch, UI conditions, resource names, and fixed-length arrays.

Known 2027 facts are deliberately separated by evidence level:

- **CONFIRMED_2027:** controller/client fusion; wired client-to-client communication; Hero + Engineer becoming Heavy; major air-robot change; ramp becoming tunnel; helipad becoming high ground.
- **DIRECTION_ONLY:** the direction is public or internally accepted, but an implementable contract is absent.
- **EXPERIMENTAL:** battlefield control, victory-point ending branches, and base/outpost rebuild concepts. These are research notes only and must not enter development plans.
- **UNKNOWN:** official rules, protocol, protobuf, topic table, robot IDs, limits, timing, and Q&A details not yet supplied.

Immediate conclusion: preserve the transport skeletons and bounded queues, but place all 2027 role, controller, client-link, map-semantic, and protocol work behind explicit adapters. Do not edit frozen protocol artifacts until official inputs arrive.

## Network

- MQTT defaults to `mqtt://192.168.12.1:3333` in `src/components/Dashboard/constants.ts:84-86`; `src/views/Dashboard.vue:3066-3069` auto-connects on mount. This is a 2026 deployment default, not a protocol truth. **Action: REVIEW; Risk: HIGH.**
- UDP defaults to `0.0.0.0:3334` in `src/components/Dashboard/constants.ts:60-66`; `src-tauri/src/udp_bridge.rs:254-290` binds and applies the configured receive buffer. Binding all interfaces is convenient but is also a trust-boundary assumption. **Action: REVIEW; Risk: HIGH.**
- Initial MQTT connection waits five seconds; only a connection that was previously established gets exponential reconnect (`src-tauri/src/mqtt_client.rs:238-392`). A late-starting broker can therefore require a manual reconnect. **Action: EXTEND; Risk: MEDIUM.**
- Local AI IPC is loopback/local-machine oriented; it is not a team-client network. **Action: KEEP as local boundary; Risk: LOW.**

## Protocol

- MQTT topic tail is treated as the protobuf message name (`src/mqtt/mqttPayloadDecoder.ts:68-86`). A renamed or namespaced 2027 topic can decode incorrectly even when its payload schema is otherwise valid. **Action: WAIT_PROTOCOL; Risk: CRITICAL.**
- `src/generated/mqtt-proto.json` is the runtime schema for both worker decoding and general command encoding (`src/mqtt/mqttPayloadDecoder.ts:1-24`, `src/api-shim.ts:169-183,322-337`). The source `.proto` is not loaded at runtime. **Action: WAIT_PROTOCOL; Risk: CRITICAL.**
- The default subscription set is a fixed list of 26 topics (`src/components/Dashboard/constants.ts:84-118`), not 27. **Action: WAIT_PROTOCOL; Risk: HIGH.**
- `PASCAL_TO_MESSAGE_TYPE`, the `MessageType` union, and `handleMessage()` form additional handwritten protocol projections (`src/utils/mqtt_protocol.ts:596-749`, `src/store/modules/mqtt_data.ts:1137-1232`). Updating protobuf alone is insufficient. **Action: REPLACE with generated/checked mapping where possible; Risk: CRITICAL.**
- Protobuf decode falls back to UTF-8 JSON (`src/mqtt/mqttPayloadDecoder.ts:83-125`). This is useful for diagnostics but can obscure schema drift unless parse provenance is visible. **Action: KEEP with observability; Risk: MEDIUM.**
- `CustomByteBlock` selects a role-specific proto, but `window.api.parseCustomData()` currently returns `null` and no Rust parse command is registered (`src/store/modules/mqtt_data.ts:997-1131`, `src/api-shim.ts:572-575`, `src-tauri/src/lib.rs:231-288`). **Action: REVIEW; Risk: HIGH.**

## Robot Roles

- `resources/RobotConfig.yaml:5-42` defines hero, infantry, sentry, engineer, drone, balance, and radar, with 2026 red/blue ID mappings. `resources/RoboSelect.yaml:1-14` exposes a smaller selection set and omits balance and infantry 5. The role model is already inconsistent across resources. **Action: REPLACE after official role/ID evidence; Risk: CRITICAL.**
- Hero and Engineer behavior is explicit in `src/components/RobotActionHint.vue:90-171`: robot type 1 toggles deploy; type 2 opens assembly flow. `resources/CustomByteBlockConfigs/hero.proto` and `engineer.proto`, plus separate vehicle-physics XML files, repeat that split. **CONFIRMED_2027 known change:** Hero + Engineer become Heavy. **Action: REPLACE role capability model; Risk: CRITICAL.**
- The protocol/UI model has a `bigShooter` module (`src/utils/mqtt_protocol.ts:196-209`, `RobotModuleStatus.vue:54-64`) but no explicit repository-wide 42 mm permission/unlock/upgrade domain model was found. Do not infer Heavy behavior from the label alone. **Action: WAIT_PROTOCOL; Risk: HIGH.**
- Drone actions are role-number hard-coded in `RobotActionHint.vue:112-155`. **CONFIRMED_2027 known change:** the air robot changes substantially. **Action: REPLACE with capability-driven actions after evidence; Risk: CRITICAL.**

## Controller

- `src/components/RoboControl.vue:25-52` hard-codes 75 Hz and keyboard bit assignments; mouse delta and buttons are accumulated in component-local state. No Gamepad, WebHID, serial-controller, or controller device abstraction was found. **CONFIRMED_2027 known change:** controller and client fuse. **Action: REPLACE input boundary, KEEP frame timing concept until protocol evidence; Risk: CRITICAL.**
- `emitControlFrame()` (`RoboControl.vue:156-176`) emits on motion, held controls, state changes, or a 250 ms neutral heartbeat. The timer callback is 75 Hz (`:193-203`), but idle traffic is about 4 Hz, not 75 Hz.
- Blur, capture exit, and menu transitions reset local state and emit neutral frames (`RoboControl.vue:205-215,343-347,388-425`). Dashboard also forces a neutral on capture loss (`Dashboard.vue:2716-2721`), so duplicate neutral frames are possible and harmless only if the receiver treats them as idempotent.
- Dashboard allows one publish in flight, coalesces queued frames, publishes QoS 0, and does not retry (`Dashboard.vue:2647-2703`). This is sensible for real-time motion but not for reliable state-changing commands.
- With MQTT disconnected, Dashboard returns before publish; while controls are held the component can call this path at approximately 75 Hz, but the console warning is throttled to once per three seconds (`Dashboard.vue:2651-2659`). The root cause is continuous frame generation plus a disconnected guard—not a 75 Hz warning loop.

## Client-to-Client

- No implemented 2026 client-to-client transport exists. Tauri IPC is process-local, UDP is an inbound video stream, MQTT is server-mediated, and `src-tauri/src/shm_bridge.rs:901-915` signaling functions are stubs.
- **CONFIRMED_2027 known change:** wired client-to-client communication exists as a product requirement. Its message format, topology, reliability, discovery, authentication, and ownership are **UNKNOWN**.
- Best boundary: a new Tauri-owned `client_link` service parallel to MQTT/UDP/SHM, exposing typed commands and events through `src-tauri/src/lib.rs` and `src/api-shim.ts`, then normalizing into a protocol-independent frontend store. Do not tunnel it invisibly through MQTT and do not expose raw sockets to Vue. **Action: EXTEND architecture, WAIT_PROTOCOL for wire contract; Risk: CRITICAL.**

## Video

- UDP reassembly assumes an 8-byte big-endian header, 16 MiB max frame, 16 in-flight frames, 16,384 max fragments, and 120 ms stale-frame timeout (`src-tauri/src/udp_bridge.rs:128-155,646-719`; `assembly.rs:14-20`). These are sender-contract and LAN-latency assumptions. **Action: WAIT_PROTOCOL/REVIEW; Risk: HIGH.**
- Codec sniffing recognizes JPEG and Annex-B H.264/H.265 (`codec_detect.rs:16-167`). The H.265 queue is bounded at six and resynchronizes on IRAP (`udp_bridge.rs:147-169,461-578`). **Action: KEEP bounded backpressure, REVIEW codec contract; Risk: HIGH.**
- Current runtime output is forcibly MJPEG regardless of requested output (`udp_bridge.rs:298-319`). Dashboard consumes the loopback MJPEG stream; compressed frontend decode is not the active path (`Dashboard.vue:1655-1693,2071-2206`). **Action: REVIEW performance, do not describe WebCodecs as current default; Risk: HIGH.**

## Map

- Both live MiniMap and Telemetry hard-code `/Map.png` (`src/components/Dashboard/MiniMap.vue:35`, `src/views/Telemetry.vue:379`). No season/map selector exists. **Action: REPLACE resource selection; Risk: CRITICAL.**
- MiniMap hard-codes a 28 m × 15 m centered coordinate transform (`MiniMap.vue:90-100`). Telemetry instead uses 0–100 normalized coordinates and a draggable quadrilateral (`Telemetry.vue:28-32,236-237,296-322`), so the two pages do not share a coordinate model.
- `resources/MapConfig/USIng.xml` has no discovered runtime consumer; `src/api-shim.ts:618-623` exposes empty map-config stubs. Replacing the XML alone will not change the map.
- **CONFIRMED_2027 known changes:** ramp→tunnel and helipad→high ground. Image, geometry, navigable/occluded regions, labels, and interaction semantics all require review; official dimensions and zone semantics remain **UNKNOWN**. **Action: REPLACE map model; Risk: CRITICAL.**

## Telemetry

- `src/store/modules/mqtt_data.ts:54-55,735-745` assumes 7 robot slots per team and maps array index to red IDs 1–7 and blue IDs 101–107. The number seven comes from the 2026 wire-array interpretation, not a dynamically discovered roster.
- `getRobotTeam()` classifies IDs below 100 as red (`mqtt_data.ts:717-720`). New IDs or neutral entities can be silently misclassified.
- `src/views/Telemetry.vue:52-120` creates local random sample robots with IDs 1,2,3,4,6,7. It does not consume the MQTT store and must not be used as evidence of live telemetry correctness.
- Module status is a fixed ten-field TypeScript/UI projection (`mqtt_protocol.ts:196-209`, `RobotModuleStatus.vue:33-65`). New Heavy or air-robot modules will not appear without coordinated schema, adapter, store, and UI changes.

## UI

- Vue components import protocol-shaped interfaces directly from `src/utils/mqtt_protocol.ts`; the store and panels expose fields such as `bigShooter`, `remainingTime`, and fixed role numbers. The UI is therefore directly coupled to a handwritten mirror of protobuf semantics, even though components do not import the generated JSON themselves.
- `RobotActionHint.vue` emits role-specific actions, but `Dashboard.vue:2728-2759` currently contains TODO handling rather than a complete publish chain. Visible controls must not be interpreted as an implemented command contract.
- Keep-alive and pointer capture deserve lifecycle tests: Dashboard deactivation cleans video/global handlers, while RoboControl is enabled mainly by menu state (`Dashboard.vue:4873-4877`). A route/deactivation safety invariant should be explicit before controller fusion.

## AI Boundary

- `DetectionService.vue:430-473` captures the current video frame or requests the backend's latest MJPEG, sends a local `detect` request through `window.api.shm`, and writes detections to Pinia. Results feed overlays/statistics, not MQTT control.
- `src-tauri/src/shm_bridge.rs:1-16,794-899` implements local named-pipe/Unix-socket JSON framing and latest-MJPEG detection. Signaling server functions are no-ops (`:901-915`).
- Preserve AI as advisory data behind a typed local adapter. Any future use in motion or firing requires an explicit safety authority, freshness deadline, confidence policy, operator override, and fail-neutral behavior. **Action: KEEP boundary, EXTEND safety contract; Risk: CRITICAL if coupled to actuation.**

## Configuration

- `src-tauri/src/config.rs:29-63` is the real resource-directory resolver and can stay. Several API-shim config functions, however, are placeholders; resource presence is not proof of runtime use.
- Build hooks generate `src/generated/mqtt-proto.json` from the path with spaces `UDP-MQTT Server/proto/messages.proto` (`package.json:8-10,32`; `scripts/generate-mqtt-proto-json.mjs:7-10`). The protocol source and generated JSON remain frozen for this milestone.
- Network defaults, role metadata, map dimensions, and module lists are scattered across TS, Vue, YAML, XML, and proto resources. The 2027 migration should establish ownership before consolidating values.

## Safety

- The only unified publish gateway is transport-level: `src/api-shim.ts:787-809` encodes and invokes Rust, while `src-tauri/src/mqtt_client.rs:415-450` checks connection and calls rumqttc. There is no unified business safety layer for authorization, stale-command rejection, rate class, reliable-vs-realtime semantics, or forced-neutral guarantees.
- Keyboard/mouse control has local coalescing and neutralization; other command-panel actions use a separate path. A 2027 fused controller should route all actuation through one policy gateway before transport selection.
- Do not add autonomous action from AI, experimental battlefield-control logic, or guessed Heavy/air-robot commands during archaeology.

## Fifteen Required Answers

| # | Question | Evidence | Conclusion |
|---:|---|---|---|
| 1 | Default MQTT IP | `constants.ts:84-86` | `192.168.12.1`. |
| 2 | MQTT port | `constants.ts:84-86` | `3333`. |
| 3 | UDP port | `constants.ts:60-66` | `3334`, bound on `0.0.0.0` by default. |
| 4 | Topic definition | `constants.ts:84-118`; `mqttPayloadDecoder.ts:68-86` | Fixed 26-topic subscription list; topic tail is assumed to equal proto message name. |
| 5 | Protobuf mapping | `mqttPayloadDecoder.ts:1-24`; `api-shim.ts:169-183`; `mqtt_protocol.ts:596-749` | Generated JSON decodes/encodes; handwritten Pascal→snake mapping drives store dispatch. |
| 6 | Game Status chain | `mqtt_client.rs:14-15,183-392`; `api-shim.ts:841-851`; `mqttDecoder.worker.ts:13`; `mqttPayloadDecoder.ts:68-125`; `mqtt_data.ts:727,1137-1163` | Broker→Rust batch event→shim queue/worker→protobuf decode→`game_status` mapping→`updateGameStatus()`→reactive UI. |
| 7 | Video chain | `udp_bridge.rs:254-319,646-719`; `video_decoder.rs`; `Dashboard.vue:1655-1693,2071-2206` | UDP bind→reassembly/sniff→Rust decode→JPEG/MJPEG loopback→`<img>`/canvas→overlay; current output is forced MJPEG. |
| 8 | Keyboard/mouse→publish | `RoboControl.vue:32-52,156-203`; `Dashboard.vue:2647-2710`; `api-shim.ts:322-337,787-809`; `mqtt_client.rs:415-450` | Input bits/deltas→control frame→one-in-flight/coalesce→protobuf encode→Tauri invoke→QoS 0 MQTT publish. |
| 9 | 75 Hz location | `RoboControl.vue:25-27,193-203` | Component timer is `1000/75`; emission is conditional, with 250 ms idle heartbeat. |
| 10 | Hero/Engineer hardcoding | `RobotConfig.yaml:5-20`; `RobotActionHint.vue:90-171`; role proto/XML resources | Role names, IDs, capabilities, custom schemas, and physics are split and hard-coded in multiple layers. |
| 11 | Why R1–R7/B1–B7 = 7 | `mqtt_data.ts:54-55,735-745` | `ROBOTS_PER_TEAM=7` maps a 14-element health array by index; it is a 2026 array-layout assumption. |
| 12 | Map hardcoded? | `MiniMap.vue:35,90-100`; `Telemetry.vue:379`; `api-shim.ts:618-623` | Yes: image path and live-map dimensions are hard-coded; XML config is not wired. |
| 13 | UI direct proto dependency? | `RobotModuleStatus.vue:21`; `mqtt_protocol.ts:196-209`; store handlers | Yes, through handwritten protocol-shaped TS interfaces/store fields, though not by importing generated JSON in each component. |
| 14 | Unified publish safety layer? | `Dashboard.vue:2647-2703`; `MqttCommandPanel.vue:317-393`; `api-shim.ts:787-809`; `mqtt_client.rs:415-450` | No. There is a shared transport gateway but no shared business-safety policy. |
| 15 | Best client-to-client boundary | `lib.rs` service registration pattern; `api-shim.ts`; absence of client link; SHM signaling stubs | New Tauri-owned typed service parallel to MQTT/UDP/SHM, with normalized frontend events/store; wire details wait for official evidence. |

## 2027 High-Risk Areas

1. Protocol/topic/schema multi-copy drift.
2. Heavy role replacing Hero + Engineer across IDs, capabilities, resources, commands, and UI.
3. Controller/client fusion without a device abstraction or central safety policy.
4. New wired client link without an official trust/reliability contract.
5. Air-robot redesign embedded in role-number UI actions.
6. New tunnel/high-ground semantics applied to a single hard-coded bitmap and inconsistent coordinate systems.
7. Fixed 7-per-team and `<100` team classification.
8. Video sender header/codec/latency contract changes.
9. AI output accidentally crossing from advisory overlay into actuation.
10. Placeholder config/custom-data APIs being mistaken for completed functionality.

## Things That Can Probably Stay

- Tauri as the privileged transport/device boundary and Vue as presentation.
- Bounded MQTT batching, worker decoding, and bounded video queues.
- Protocol generation/verification workflow, once pointed at official 2027 inputs.
- Fail-fast payload validation and explicit parse-success reporting.
- Resource-directory resolution in `config.rs`.
- Local AI IPC as a separately supervised advisory service.
- HUD template infrastructure, subject to new data bindings.

## Things We Must Not Touch Yet

- `UDP-MQTT Server/proto/messages.proto` and `src/generated/mqtt-proto.json`.
- MQTT topic names, UDP header, robot IDs, field numbers, limits, or timing without official 2027 evidence.
- Heavy, air-robot, tunnel, or high-ground implementation details beyond recording confirmed change boundaries.
- Experimental battlefield control, victory-point endings, and base/outpost rebuild concepts.
- A speculative TeamBus or client-to-client wire protocol.
- AI-driven actuation or automatic command generation.
