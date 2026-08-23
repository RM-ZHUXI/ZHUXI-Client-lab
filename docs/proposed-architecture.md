# Proposed Architecture

## Match Data

```text
Official Event Server
        |
       MQTT
        |
Rust MQTT Transport  (connection, batching, bytes only)
        |
SeasonProtocolAdapter
   +--------------------------+
   | Season2026Adapter        |---- 2026 generated schema/profile
   | Season2027Adapter [WAIT] |---- official 2027 schema/profile
   +--------------------------+
        |
Normalized App Events
        |
     Pinia Store
        |
   Domain View Models
        |
        UI
```
## Control

```text
Keyboard/Mouse     Custom Controller [WAIT]     Gamepad/HID [future]
      |                       |                         |
      +--------------- Input Adapters ----------------+
                              |
                         Input State
                              |
                         ControlIntent
                              |
                 ControlPolicy / Safety
          authority | stale | session | neutral | rate
                              |
                  Season Protocol Encoder
                              |
                       MQTT Transport
```

Neutral events originate from device disconnect, blur, capture exit, page switch and app exit. The control session deduplicates them; policy decides permission/freshness; scheduler owns rate; transport never makes business decisions.

## Robot / Roster

```text
Season Protocol Adapter
          |
   RobotIdentity + RobotRole
          |          |
          |     Capabilities
          +----------+
          |
      RobotState
          |
 Dynamic RobotRoster (Map by ID)
          |
 Dashboard / Telemetry view models
```

Heavy is a role. Assembly, module rights, 42 mm availability and transformation are capabilities/state whose official representations remain unknown.

## TeamLink

```text
App Domain Data
  | roles | observations | alerts | client health
  v
TeamLink API
  | allowlist + version + freshness
  v
[TBD LAN Transport -- WAIT_PROTOCOL]
  |
Other Custom Client

DENY: raw input, ControlIntent, robot packet,
      arbitrary MQTT topic, OfficialPublishRequest
```

TeamLink is parallel to official MQTT and crosses machines; it is not Tauri IPC. Rust/Tauri will own the eventual socket, while the frontend consumes typed events.

## Field Profile

```text
FieldProfile
  +-- imageResource
  +-- worldBounds / axes
  +-- coordinate transform
  +-- zones[]
  +-- landmarks[]
  +-- capabilities[]
          |
          v
MiniMap renderer / Telemetry view

field2026: Map.png + 28m x 15m + current transform
field2027: [WAIT_RESOURCE / WAIT_RULES]
             examples: tunnel, high ground
```

## Publish Safety Classes

```text
Continuous Control ------> drop stale / coalesce / fail neutral
Side-effect Command -----> authorize / deduplicate / result semantics
                                      |
                               CommandGateway
                                      |
                              Protocol Encoder
                                      |
                                  Transport
```
