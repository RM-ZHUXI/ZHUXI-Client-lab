# Controller Safety Plan

## Implemented safety boundary

Milestone 6 inserted the policy seam between `ControlIntent` and the 2026 payload adapter. Milestone 7 activates one rule in `applyControlSafetyPolicy()`: focused and visible input is allowed unchanged; loss of operator focus or document visibility returns the canonical neutral `ControlIntent` with a `neutralize` decision.

The context contains only real runtime signals: existing transport connection state, `document.hasFocus()`, and `document.visibilityState`. Transport state remains intentionally ignored by policy, so the existing Dashboard disconnected guard and warning throttle remain authoritative.

`window.blur` is the primary WebView signal because an actual Alt+Tab fires blur while the document remains visible. `window.focus` restores trust, and `visibilitychange` covers hidden/minimized document states. Standard browser/WebView signals are sufficient; no Tauri Rust window plumbing is needed.

## Existing behavior retained

- A trusted-to-untrusted transition clears held keys, mouse buttons, movement/wheel accumulators, and last pointer coordinates before emitting neutral. Blur plus hidden events are deduplicated.
- Returning focus only restores input trust. It never restores cleared state; orphan keyboard repeats and mouse button bits without a fresh button event are ignored.
- Capture entry/exit neutral frames, the 75 Hz scheduler, and the 250 ms neutral heartbeat remain owned by `RoboControl.vue`.
- A neutralized intent clears the ordinary encoded queue and uses the existing forced path. A dedicated forced-frame slot keeps neutral ahead of fresh frames when another publish is already in flight.
- MQTT disconnect still drops frames in `Dashboard.vue:publishKeyboardMouseControl()` and does not create a new neutral transition.

## Future candidate rules

| Candidate rule | Future signal source | Status |
| --- | --- | --- |
| Focus loss or hidden document → neutral | `window` blur/focus plus document visibility | **IMPLEMENTED (Milestone 7)** |
| Stale input → neutral | Input adapter or scheduler supplies `lastInputAt`; it must not come from MQTT | **NOT IMPLEMENTED** |
| Input-device disconnect → neutral | A future controller adapter supplies device availability | **NOT IMPLEMENTED** |
| Application exit → neutral | Application lifecycle integration | **NOT IMPLEMENTED** |
| Controller health failure → neutral or block | A future device-health signal | **NOT IMPLEMENTED** |
| MQTT disconnect → neutral or controller lock | Existing connection state | **NOT IMPLEMENTED** |

No Gamepad, WebHID, serial, custom-controller detection, freshness timer, authority manager, disconnect neutralization, or exit handshake is implemented. An already in-flight control publish cannot be recalled; focus-loss neutral is guaranteed to be the next queued publish. A permanently hung transport promise remains an existing transport limitation.

Safety timing must distinguish the local application transition from robot response. Milestone 7 measured only the WebView focus event reaching the local neutral-intent path (less than 1 ms). End-to-end focus-loss-to-robot-neutral latency also includes MQTT transport, network delivery, the downstream controller, robot firmware, and actuator response; it was not measured and has no less-than-1-ms claim.
