# Glossary

## Tauri

The desktop shell and privileged backend. Rust owns sockets, process-local IPC, and OS-facing work, while Vue calls it through commands/events.

## Dashboard

The main operational Vue page in `src/views/Dashboard.vue`. It composes video, MQTT state, control capture, robot panels, HUD, and AI overlay, so it currently acts as a large integration boundary.

## Topic

An MQTT routing string. This client assumes the final topic segment is also the protobuf message name, which is convenient but makes topic naming part of the decoder contract.

## Protobuf

The binary message schema used for MQTT payloads. Runtime JavaScript uses generated `src/generated/mqtt-proto.json`, while the `.proto` file is the frozen human-readable source baseline.

## MessageType

A handwritten snake_case discriminator used by the frontend store. It is mapped from protobuf-style PascalCase names and is a second protocol projection that must stay synchronized.

## GameStatus

The match-state/time protobuf message and its decoded frontend model. It traverses MQTT batching, worker decoding, type mapping, and store dispatch before the UI sees it.

## GlobalUnitStatus

A match message containing team-wide unit/building status. Current code interprets robot-health array positions as seven red and seven blue robot IDs, so array ordering is a domain assumption.

## RoboControl

The Vue component that captures keyboard and mouse input. It samples on a 75 Hz timer, emits active frames conditionally, and emits a neutral heartbeat every 250 ms while idle.

## Control frame

A normalized snapshot of keyboard bits, mouse deltas, buttons, and reserved values sent as `KeyboardMouseControl`. Current frames use a lossy realtime policy: QoS 0, one publish in flight, coalescing, and no retry.

## Neutral frame

A control frame with no input asserted. It is sent on capture/focus loss and periodically while idle so the receiver can converge toward a stopped state.

## Capture

The mode in which Dashboard owns pointer/keyboard control input. Menus, HUD editing, blur, and explicit exit affect capture and therefore are safety-relevant lifecycle events.

## MQTT worker

The browser worker that decodes queued MQTT payloads away from the UI thread. It uses the generated protobuf JSON and returns parse provenance/results through the shim.

## UDP frame assembly

The Rust process of joining datagram fragments into one compressed image/video access unit. The current header, endian order, timeout, and size limits are custom sender-contract assumptions.

## MJPEG

A stream of individually encoded JPEG images. The current backend forces decoded video into MJPEG and serves it through a loopback URL for the frontend to display.

## SmartDecoder

The Rust video decoder selection layer. It tries enabled internal support and external decoder backends, while queue and keyframe policies limit latency and aid recovery.

## MiniMap

The Dashboard map component backed by `/Map.png`. It currently assumes a centered 28 m × 15 m field and draws robots from the live MQTT store.

## Telemetry page

The separate `src/views/Telemetry.vue` screen. Despite its name, it currently animates locally generated sample robots and does not represent the MQTT telemetry path.

## RobotConfig

The YAML registry that associates 2026 role types, IDs, images, physics, and custom-data proto resources. It is only one of several role-model copies and is not fully consistent with RoboSelect.

## RoboSelect

The YAML list of selectable red/blue operator roles. Its 14 entries omit some mappings present in RobotConfig, so it must not be treated as a complete roster source.

## CustomByteBlock

A role-specific opaque data payload intended to be decoded with a selected proto resource. The selection chain exists, but the current API-shim parser returns null, so runtime parsing is not proven.

## SHM bridge

The historical name for the local AI IPC module. Its current practical path is a named pipe on Windows or Unix socket, using length-prefixed JSON requests and responses.

## DetectionService

The Vue service component that captures a video frame, requests local inference, and stores detections for overlays/statistics. It is advisory and has no inspected edge into motion or firing commands.

## Client link

The proposed architectural boundary for confirmed 2027 wired client-to-client communication. It does not yet exist; topology, security, reliability, and wire format remain unknown.

## Heavy

The confirmed 2027 role direction replacing the 2026 Hero + Engineer split. This term records a migration boundary only; permissions, modules, IDs, and protobuf fields must wait for official evidence.

## Evidence level

The confidence attached to a 2027 statement: CONFIRMED_2027, DIRECTION_ONLY, EXPERIMENTAL, or UNKNOWN. Evidence level controls whether a fact may shape architecture, only remain a note, or block implementation.

## WAIT_PROTOCOL

An action marker meaning implementation would require guessing an official wire/rule contract. The correct work is to define an adapter/test seam and wait, not invent fields or topics.
