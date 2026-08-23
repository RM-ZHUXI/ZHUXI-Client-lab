# Files to Read First

Read in this order; stop after the named first slice before following details.

1. **`docs/2026-assumption-inventory.md`** — The evidence-backed migration baseline. Read Executive Summary, Fifteen Required Answers, and High-Risk Areas first; skip low-risk configuration notes initially.
2. **`docs/2027-migration-matrix.md`** — Separates confirmed changes, unknown contracts, and actions. Read all P0/WAIT rows first; skip P2 until architecture is stable.
3. **`src/views/Dashboard.vue`** — Main composition root for MQTT, video, controls, menus, AI, and panels. First read imports/state, `connectMqtt`, `publishKeyboardMouseControl`, lifecycle hooks, and the template component wiring; skip CSS.
4. **`src/store/modules/mqtt_data.ts`** — Canonical live match/robot state and message dispatch. First read constants/default state, team/ID helpers, update functions, and `handleMessage`; skip compatibility getters.
5. **`src-tauri/src/mqtt_client.rs`** — MQTT ownership, batching, reconnect, and publish behavior. First read constants, `mqtt_connect` event loop, and `publish_internal`; skip DTO boilerplate.
6. **`src/api-shim.ts`** — Frontend/Tauri contract, protobuf encoding, worker queue, and several placeholders. First read MQTT payload encoder/publish/listeners plus SHM and map/custom-data APIs; skip unrelated config wrappers.
7. **`src/components/RoboControl.vue`** — Complete present-day control source and lifecycle. Read constants, state, `emitControlFrame`, timer, reset, and capture lifecycle; skip styles.
8. **`UDP-MQTT Server/proto/messages.proto`** — Frozen 2026 wire source. First locate GameStatus, GlobalUnitStatus, KeyboardMouseControl, role commands, and module status; skip comments/unused messages until official diffing.
9. **`src-tauri/src/udp_bridge.rs`** — UDP framing, buffering, codec route, and forced MJPEG output. First read constants/config/start, packet parse/reassembly, and decoder loop; defer loopback-server details.
10. **`resources/RobotConfig.yaml` + `resources/RoboSelect.yaml`** — Role names, IDs, assets, and selection mismatch. Compare the two complete small files; then defer individual role resources.
11. **`src/components/Dashboard/MiniMap.vue`** — Live map image and coordinate conversion. First read map path, field dimensions, `worldToCanvas`, and robot source; skip drawing cosmetics.
12. **`src/components/Dashboard/DetectionService.vue` + `src-tauri/src/shm_bridge.rs`** — AI boundary and supervision. First read frame capture/request/result-store flow and SHM public commands; skip performance logging details.
