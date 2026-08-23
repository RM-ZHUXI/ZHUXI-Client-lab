# Controller Safety Plan

## Implemented foundation

Milestone 6 inserts `applyLegacy2026ControlSafetyPolicy()` between `ControlIntent` and the 2026 payload adapter. Its only decision is `allow`, it returns the original intent reference, and it does not generate frames or own timing.

The current context contains only a real runtime signal: whether the existing transport is connected. The legacy policy intentionally ignores that signal so the existing Dashboard disconnected guard and warning throttle remain authoritative.

## Existing behavior retained

- `RoboControl.vue:handleWindowBlur()` already resets input state and emits neutral while capture remains active. No policy-owned focus state exists.
- Capture entry/exit neutral frames, the 75 Hz scheduler, and the 250 ms neutral heartbeat remain owned by `RoboControl.vue`.
- MQTT disconnect still drops frames in `Dashboard.vue:publishKeyboardMouseControl()` and does not create a new neutral transition.

## Future candidate rules

| Candidate rule | Future signal source | Status |
| --- | --- | --- |
| Policy-owned window blur/focus loss → neutral | A lifecycle owner supplying focus state | **NOT IMPLEMENTED** |
| Stale input → neutral | Input adapter or scheduler supplies `lastInputAt`; it must not come from MQTT | **NOT IMPLEMENTED** |
| Input-device disconnect → neutral | A future controller adapter supplies device availability | **NOT IMPLEMENTED** |
| Application exit → neutral | Application lifecycle integration | **NOT IMPLEMENTED** |
| Controller health failure → neutral or block | A future device-health signal | **NOT IMPLEMENTED** |
| MQTT disconnect → neutral or controller lock | Existing connection state | **NOT IMPLEMENTED** |

No Gamepad, WebHID, serial, custom-controller detection, freshness timer, focus listener, authority manager, or new safety transition is added by Milestone 6.

Milestone 7 activation must also account for the existing in-flight queue: queued items are already encoded 2026 frames, so an active neutralize/block rule would need an explicit queue-clear or revalidation decision. That work is **NOT IMPLEMENTED** here.
