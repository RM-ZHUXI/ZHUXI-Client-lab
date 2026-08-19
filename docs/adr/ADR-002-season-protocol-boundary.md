# ADR-002: Season Protocol Boundary

- Status: Accepted
- Date: 2026-08-19
- Decision scope: architecture only; no runtime change in Milestone 2

## Context

2026 protocol assumptions appear in endpoint defaults, 26 subscription topics, topic-suffix lookup, generated protobuf JSON, handwritten TypeScript mapping, store dispatch and command encoding. Official 2027 topic/protobuf details are unknown. Modifying the 2026 chain in place would destroy a working regression baseline.

## Decision

Introduce two small concepts:

- `SeasonProtocolProfile`: immutable season-owned network/topic/schema identity and compatibility flags.
- `SeasonProtocolAdapter`: a narrow encode/decode/identify boundary that converts wire events to app events and app commands to publish requests.

The default `season2026` profile and adapter preserve every current literal and behavior. A future `season2027` profile/adapter and generated schema are added alongside them. The Rust MQTT transport remains season-agnostic and does not depend on either concept.

The first compatible envelope may retain `MessageType + payload + parse provenance`; normalized domain DTOs are introduced only for messages whose 2027 meaning differs. This avoids a large rewrite.

## Current and Target Flow

```text
Current: MQTT -> suffix mapping -> protobuf -> MessageType -> store
Target:  MQTT -> active SeasonProtocolAdapter -> app event -> store
```

## Alternatives Rejected

- **Replace 2026 proto/mappings in place:** loses executable baseline and makes dual-season regression impossible.
- **Move protocol interpretation into Rust:** expands the migration surface and mixes transport with domain semantics.
- **Generic plugin/DI protocol framework:** too much boilerplate for one developer and two known season versions.
- **Normalize every message immediately:** high-risk store/UI rewrite without 2027 evidence.

## Consequences

Positive: official 2027 proto should affect only the new schema/profile/adapter, fixtures, and genuine domain differences. Negative: during transition a compatibility adapter and legacy exports coexist; tests must prevent two sources of truth.

## Guardrails

- 2026 profile values are characterized before moving imports.
- No guessed 2027 fields, topics, addresses or schema files.
- Exactly one active adapter per application session.
- Adapter errors expose season, topic, schema identity and parse provenance.
- Transport accepts bytes/publish metadata only; it does not branch on season.

## Validation

Assert the 26-topic set, defaults, GameStatus decode/type result, unknown-topic behavior, JSON fallback, and KeyboardMouseControl encoded bytes. Run the existing frontend build only with storage policy-compliant environment when implementation begins.

## Implementation

Milestone 3 implemented the first, deliberately narrow slice of this decision. `SeasonProtocolProfile` is a readonly data contract. `season2026` is the sole owner of the existing MQTT endpoint, UDP bind/port, ordered 26-topic subscription list, and direct message-name mapping. Existing Dashboard constants and `parseTopicType()` remain compatibility exports/entry points and derive from `season2026`.

The full encode/decode adapter is intentionally deferred. No `season2027`, runtime profile selection, schema abstraction, store normalization, or Rust change was added.

## Files

- Added `src/protocol/SeasonProtocolProfile.ts`.
- Added `src/protocol/season2026.ts`.
- Added `src/protocol/__tests__/season2026.spec.ts`.
- Modified `src/components/Dashboard/constants.ts` and `src/utils/mqtt_protocol.ts` only to retain their public API while delegating ownership.
- Added the `test:protocol` script and Vitest development dependency.

## Tests

- `npm run test:protocol`: PASS, 6 tests.
- `npm exec vue-tsc -- --noEmit`: PASS.
- `npm run build`: PASS, 243 modules.
- `cargo check --manifest-path src-tauri/Cargo.toml`: PASS with the known MinGW `.drectve` warning.
- `tauri dev` smoke: PASS for launch, Dashboard, Settings, Telemetry, return to Dashboard, no-broker MQTT state, inactive UDP, and idle video over 137 seconds.

## Compatibility

MQTT stayed at `mqtt://192.168.12.1:3333`; UDP stayed at `0.0.0.0:3334`; topic count/order/set and direct mapping are unchanged. The compatibility exports return the same mutable config shapes while the protocol-owned profile and nested data are frozen. No generated protobuf, Rust, video, control, store, map, Telemetry implementation, or AI behavior changed.
