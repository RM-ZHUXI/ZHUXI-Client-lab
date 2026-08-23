# ADR-003: Controller Boundary

- Status: Proposed
- Date: 2026-08-19
- Decision scope: architecture only; official controller/wire protocol unknown

## Context

The current keyboard/mouse path is operational: pointer capture, state accumulation, 75 Hz active cadence, 250 ms neutral heartbeat, coalescing and neutral on lifecycle events. It also couples input bits directly to `KeyboardMouseControl` and keeps publish/safety logic in Dashboard. 2027 confirms controller/client fusion but not the device or wire contract.

## Decision

Preserve input capture and introduce a linear boundary:

```text
Input Adapter -> Input State -> ControlIntent
              -> ControlSession/Policy -> Season Encoder -> Transport
```

`ControlIntent` is an app-level, timestamped description of motion/aim/actions/neutral with source and sequence. It contains no protobuf fields, MQTT topic, role ID or 2027 bit allocation.

`ControlSession` owns active input source, neutral deduplication and freshness. `ControlPolicy` decides whether an intent may be sent. A scheduler owns frequency/coalescing. The season encoder owns wire representation. Transport only sends approved bytes and reports status.

## Safety Events

- Blur, capture loss, page switch, application exit and input-device disconnect create a forced-neutral transition.
- MQTT disconnect inhibits sending and clears stale queued intent; reconnect begins neutral/current-state, never replay.
- Intent older than the configured app-level deadline is rejected before encoding.
- Only one source holds control authority at a time.
- Side-effect commands do not enter the continuous-control queue.

## Alternatives Rejected

- **Rewrite RoboControl for the unknown custom controller:** discards working behavior without a device contract.
- **Let every input device encode MQTT:** duplicates safety and season coupling.
- **Put safety in Rust MQTT transport:** transport cannot know page state, authority, capabilities or side-effect semantics.
- **One universal publish queue:** stale control and reliable side effects require incompatible policies.

## Consequences

Existing keyboard/mouse behavior can remain while future device adapters share intent/policy. The cost is a new lifecycle owner; neutral generation must be carefully characterized to avoid gaps or repeated ownership.

## Validation

Use fake clocks and fake transport to test active cadence, idle heartbeat, blur, page switch, device disconnect, MQTT disconnect/reconnect, stale intent, authority transfer and application exit. Byte-level 2026 encoder fixtures prove no wire regression.
