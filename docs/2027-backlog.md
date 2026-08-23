# 2027 Backlog by Dependency

## NOW

- Milestone 3: extract and characterize the read-only 2026 season protocol profile.
- Add protocol decode/encode fixture inventory around current behavior before adapters change.
- Define normalized robot domain types and dynamic-roster contract on paper/tests before store migration.
- Define ControlIntent and lifecycle invariants with fake-clock tests before touching input wiring.
- Define `field2026` golden coordinate cases before moving MiniMap constants.
- Keep Telemetry clearly classified as UI prototype in design/review material.
- Preserve experimental battlefield-control, victory-ending and rebuild ideas outside formal development scope.

## AFTER_OFFICIAL_PROTOCOL

- Generate a separate 2027 protobuf JSON artifact and verify it against official source.
- Add `season2027` profile/adapter; do not overwrite 2026.
- Implement official topic, endpoint, robot ID/roster and custom-data mappings.
- Model Heavy as role plus official capabilities/state for assembly, module rights, 42 mm and transformation.
- Model the official air-robot roster, sortie, return and charging state.
- Implement official controller input adapter and season encoder.
- Add 2027 FieldProfile resource, dimensions, coordinates, Tunnel and High Ground semantics.
- Decide continuous-control versus side-effect command reliability from official requirements.

## AFTER_SINGLE_CLIENT_STABLE

- Validate the full 2027 single-client event/control path under disconnect and lifecycle faults.
- Confirm TeamLink limits, topology, trust and deployment requirements.
- Compare candidate LAN transports without assuming official MQTT reuse.
- Implement TeamLink behind an opt-in Tauri service with typed allowlisted messages.
- Add peer health, observability, version/freshness enforcement and no-control invariant tests.
- Connect Telemetry to Dynamic Robot Roster only after the real store contract is stable; retain or remove demo mode explicitly.

## OPTIONAL

- Advanced tactical/observation overlays based only on allowed client-shared data.
- Map diagnostics or a lightweight profile inspector; not a GIS/editor.
- Video decoder/MJPEG performance work when measurements on target 2027 streams justify it.
- Rich protocol/TeamLink trace viewer for field debugging.
- Additional gamepad/HID adapters after the official controller path works.

## Permanently Excluded Until Promoted by Official Evidence

- Battlefield Control.
- Victory-point ending branches.
- Base/outpost rebuild experimental concepts.
