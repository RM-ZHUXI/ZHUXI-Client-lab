# ADR-004: Client Link Boundary

- Status: Proposed
- Date: 2026-08-19
- Decision scope: interface and safety boundary only; transport remains TBD

## Context

2027 confirms wired communication among custom clients. The repository has no peer-client transport: Tauri IPC is local, official MQTT is server-mediated, UDP is video input, and SHM signaling functions are stubs. Official transport, topology, port, format and limits are unknown.

## Decision

Reserve the name `TeamLink` for a typed, allowlisted boundary between normalized app/domain data and a future LAN transport. Tauri/Rust will own the eventual network resource; Vue will consume typed events/commands through the shim.

Allowed initial data categories: client health, role/identity summary, timestamped map observations, alerts and other non-control status. Explicitly forbidden: raw keyboard input, `ControlIntent`, robot control packets, arbitrary MQTT topics and `OfficialPublishRequest`.

No transport is selected in this ADR. TCP, UDP, QUIC and WebSocket may be compared after official limits and deployment topology are known.

## Rationale

Placing TeamLink after domain normalization prevents it from depending on official protobuf or impersonating the event server. An allowlist prevents a convenient status channel from silently becoming a robot-control bypass.

## Alternatives Rejected

- **Reuse official MQTT topics:** conflates two authorities and assumes broker routing/permissions.
- **Expose raw sockets to Vue:** weak lifecycle, security and observability on desktop.
- **Forward ControlIntent:** bypasses official encoding/authority/safety, and network replay can actuate stale input.
- **Choose a transport now:** requirements needed to evaluate reliability, discovery and congestion are absent.

## Consequences

TeamLink implementation is delayed until a single-client 2027 path is stable. Domain messages require version, source client, timestamp/freshness and size limits when specified. The implementation must expose peer health and reject unknown/unallowlisted message kinds.

## Validation Before Adoption

Official constraints documented; threat/trust model reviewed; no-control invariant tested; disconnect/reconnect and duplicate/out-of-order cases covered; opt-in feature can be disabled without affecting official MQTT or control.
