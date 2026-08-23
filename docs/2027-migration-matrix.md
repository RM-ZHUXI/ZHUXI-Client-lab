# 2027 Migration Matrix

> Priority means architectural/operational importance, not delivery schedule. `WAIT` means an official contract is required before implementation.

| Area | 2026 implementation | 2027 situation | Action | Dependency | Priority |
|---|---|---|---|---|---|
| MQTT endpoint | `192.168.12.1:3333` default | Network plan unknown | REVIEW | Official network sheet | WAIT |
| MQTT topics | Fixed 26-topic list; tail=message name | Formal list unknown | WAIT_PROTOCOL | Official topic table | WAIT |
| Protobuf schema | Frozen `messages.proto` + generated JSON | Formal schema unknown | WAIT_PROTOCOL | Official proto/Q&A | WAIT |
| Protocol adapters | Handwritten mappings and interfaces | Must absorb schema change | REPLACE | Official schema, fixtures | P0 |
| Store dispatch | 18 explicit message cases | Coverage unknown | EXTEND | Adapter contract | P0 |
| Publish safety | Transport checks; command-specific behavior | Fused control needs central policy | EXTEND | Safety requirements | P0 |
| Controller input | Keyboard/mouse component, 75 Hz timer | Controller/client fusion confirmed | REPLACE | Device and command contract | P0 |
| Control reliability | QoS 0, coalesce, no retry | Command classes unknown | REVIEW | Reliability semantics | P0 |
| Client link | No implemented peer transport | Wired client-to-client confirmed | EXTEND | Topology, wire, trust contract | P0 |
| Role model | Seven named types and fixed IDs | Hero+Engineer→Heavy confirmed | REPLACE | Official roster/IDs/capabilities | P0 |
| Heavy commands | Hero deploy + Engineer assembly split | Heavy details unknown | WAIT_PROTOCOL | Official rules/proto | WAIT |
| Air robot | Drone type 6 actions | Major change confirmed | REPLACE | Official role/capability spec | P0 |
| Roster arrays | 7 slots/team, index-derived IDs | Roster/layout unknown | REPLACE | Official GlobalUnitStatus semantics | P0 |
| Module status | Fixed 10 fields | Heavy/air module set unknown | EXTEND | Official telemetry fields | P1 |
| Custom byte block | Role proto selection; parser stub | Layout unknown | REVIEW | Official custom-data schemas | WAIT |
| Map asset | Hard-coded `/Map.png` | New season geometry confirmed | REPLACE | Official map asset/dimensions | P0 |
| Map semantics | 28×15 transform; no zone model | Ramp→tunnel, helipad→high ground | REPLACE | Official geometry/interaction rules | P0 |
| Telemetry page | Local random simulation | Must not masquerade as live data | REMOVE or isolate as demo | Product decision | P1 |
| UDP video header | 8-byte big-endian custom header | Sender contract unknown | WAIT_PROTOCOL | Official sender spec/captures | WAIT |
| Video backpressure | Bounded assembly/decode queues | Still necessary | KEEP | Load tests | P1 |
| Video output | Forced backend MJPEG | 2027 performance target unknown | REVIEW | Target hardware/stream profile | P1 |
| AI IPC | Local named pipe/socket, advisory overlay | No confirmed actuation role | KEEP | Deployment/runtime validation | P2 |
| AI safety | No actuation path today | Any future actuation is high risk | EXTEND | Explicit authority/safety spec | P0 |
| Config resolution | Central Rust resource path resolver | Season resources will change | KEEP | Packaging tests | P2 |
| Experimental rules | Not implemented | Concepts only | REMOVE from plans | Formal confirmation | WAIT |
