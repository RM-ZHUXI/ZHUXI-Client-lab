# Milestone 3 Proposal — Extract the 2026 Season Protocol Profile

## One Coding Milestone

Create a read-only `SeasonProtocolProfile` boundary and a single `season2026` instance. Move ownership—not values—of current MQTT endpoint, UDP port, the 26 default subscriptions, and topic-name-to-internal-type compatibility mapping behind that profile. Keep the default fixed to 2026.

This is intentionally smaller than implementing the full protocol adapter. It creates a concrete seam and tests it without changing worker/store/Rust behavior or adding 2027 placeholders.

## Scope

### ADD

- `src/protocol/SeasonProtocolProfile.ts` — minimal types and helper signatures.
- `src/protocol/season2026.ts` — exact current literals and topic mapping.
- `src/protocol/__tests__/season2026.spec.ts` — characterization tests.

### MODIFY

- `src/components/Dashboard/constants.ts` — construct current defaults from `season2026`; preserve exported shapes.
- `src/utils/mqtt_protocol.ts` — re-export/use the 2026 mapping from its new owner while keeping public behavior.
- Test configuration only if the repository lacks a runnable TypeScript unit-test entry; prefer the existing toolchain and avoid adding a framework solely for this milestone.

### KEEP

- `src/views/Dashboard.vue`
- `src/api-shim.ts`
- `src/mqtt/mqttPayloadDecoder.ts`
- `src/mqtt/mqttDecoder.worker.ts`
- `src/store/modules/mqtt_data.ts`
- all `src-tauri/`, `resources/`, protobuf and generated schema files

## Exact Profile Surface

```text
SeasonProtocolProfile
  id: "2026"
  mqtt: { url, topics }
  udp: { bindHost, port }
  identifyMessage(topic): existing MessageType result
```

Do not add speculative 2027 options, generic plugin registries, runtime auto-detection or schema loading abstraction. If moving `MessageType` creates a cycle, keep the type in its current file and let `season2026` import it; do not refactor the type hierarchy in this milestone.

## Acceptance Criteria

1. Default MQTT URL remains exactly `mqtt://192.168.12.1:3333`.
2. UDP remains exactly `0.0.0.0:3334`.
3. Subscription set and order remain exactly the existing 26 items.
4. All existing PascalCase/prefix/snake compatibility mapping fixtures return the same result.
5. Dashboard/store/Rust/video/control runtime source is otherwise unchanged.
6. Frontend build passes; if tests can be added with existing tooling, tests pass.
7. Git diff contains no protobuf/generated-schema/resource changes.

## Runtime Behavior Change

NONE.

## Risk

LOW. Main risks are circular imports and accidental change in array order/export shape. Snapshot/characterization assertions catch both.

## Solo Developer Test

Three small modules/import changes, one narrow test file, no new runtime dependency, no official information needed, and independently revertible. Expected effort fits one or two Agent sessions including review.

## Stop Condition

Stop after the 2026 profile is the single owner of these literals and all characterization/build checks pass. Do not add `season2027`, full adapters, roster changes, ControlIntent, FieldProfile or TeamLink in Milestone 3.
