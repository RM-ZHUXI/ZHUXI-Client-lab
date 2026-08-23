# Milestone 7 Result — Focus Loss Safety Activation

## Safety rule activated

Focus loss or a non-visible document neutralizes continuous keyboard/mouse control. No other safety rule is active.

The runtime trust signal is `document.hasFocus() && document.visibilityState === 'visible'`. `window` blur/focus and document `visibilitychange` feed one deduplicated transition handler. An actual Tauri Alt+Tab produced `blur` while visibility remained `visible`, confirming blur is the primary signal and visibility is the hidden/minimized fallback. No Rust window-event plumbing was required.

## Before

Before Milestone 7, `RoboControl.vue` already cleared its local keyboard/mouse state and emitted a neutral intent on `window.blur`. A live pre-change Alt+Tab confirmed that simple path was synchronous and did not resurrect W after refocus. However, the safety policy still returned `allow` for every intent, document-hidden state was not observed, and blur neutral used the ordinary encoded queue. An in-flight/queued frame could therefore merge stale mouse movement into the neutral transition.

## After

The runtime path is:

`input state` → `ControlIntent` → focus/visibility `ControlSafetyContext` → `applyControlSafetyPolicy()` → allowed or canonical neutral intent → existing 2026 encoder → existing publisher.

Focused and visible input retains its original object reference and payload. Unfocused or hidden input returns `decision: 'neutralize'` and the existing `createNeutralControlIntent()` representation. Transport connection remains context only and does not trigger neutralization.

## Input reset and focus restore

- Keyboard codes, all three mouse buttons, mouse movement/wheel accumulators, and last pointer coordinates are cleared before the focus-loss neutral is emitted.
- Blur plus hidden transitions are deduplicated. Capture and the existing timer remain active.
- Focus restore only re-enables trusted input; it never rebuilds cleared state.
- An orphan repeated keydown cannot recreate a key cleared by focus loss.
- `mousemove.buttons` cannot recreate stale buttons until all buttons are observed released; an explicit fresh mousedown controls only its own button.
- Fresh non-repeat keydown and fresh mousedown resume normal control immediately.

The component-local state is intentionally not extracted into a new state-machine abstraction merely for unit testing. The reset/refocus invariants were verified in the real Tauri WebView.

## Forced-neutral queue ordering

Policy neutralization clears the ordinary queued frame and publishes neutral through the existing forced path. Forced and ordinary frames now use separate pending slots, with forced neutral dequeued first. A delayed-publish race probe observed payload order `W (1) → neutral (0) → fresh D (8)`, proving quick refocus input cannot merge into or replace the safety neutral.

An already in-flight frame cannot be recalled; neutral is the next publish. A permanently unresolved transport publish remains an existing limitation.

## Tests

- Controller intent: 24 tests passed.
- Controller safety compatibility: 12 tests passed.
- Focus-loss policy: 9 tests passed.
- Robot characterization: 4 tests passed.
- SeasonProtocolProfile characterization: 6 tests passed.
- `vue-tsc --noEmit`: passed.
- `npm run build`: passed (247 modules transformed).

The focus suite covers focused neutral/forward/mouse pass-through, unfocused forward/combined/mouse-button neutralization, hidden-document neutralization, non-mutation, and exact 2026 neutral payload encoding. The compatibility suite confirms disconnected-but-focused input is still allowed by policy.

## Live Tauri characterization

- Pre-change Alt+Tab: local input reset and neutral already occurred in the same blur dispatch; policy remained unconditional allow.
- Post-change Alt+Tab with W held: first unfocused intent and first observed publish payload were exact neutral; no forward frame followed focus loss.
- Local application focus-loss-to-neutral safety-state latency: effectively synchronous, less than 1 ms in the WebView event observer (neutral ran 0.1 ms before the later-registered blur probe).
- Refocus without input: zero stale non-neutral frames over 650 ms.
- Orphan W repeat after refocus: zero forward frames; fresh non-repeat W produced 14 forward frames.
- Mouse held across focus loss: first unfocused intent/payload exact neutral; zero stale button frames after refocus; stale `mousemove.buttons` produced zero button frames; fresh click produced 10 button-down frames.
- Focused W cadence: mean 13.003 ms, median 12.9 ms, observed 76.906 Hz.
- Neutral heartbeat: 259.3 ms and 260.7 ms, mean 260.0 ms.
- Disconnected hold: zero MQTT publish calls; three warnings with 3002.3 ms and 3003.8 ms gaps.

The bundled Rust build reports its local broker feature disabled. To observe payload order without changing repository code, the live WebView test temporarily substituted an in-memory `window.api.mqtt.publish` recorder and controlled the existing Dashboard status ref. Real OS focus changes, component events, policy evaluation, queueing, encoding, and publisher scheduling remained the application runtime paths under test; all instrumentation was restored before shutdown.

The less-than-1-ms measurement is strictly **local application safety-state latency**: it covers the WebView focus event reaching the local neutral-intent path. It does not include MQTT transport, network delivery, the downstream controller, robot firmware, or actuator response. **End-to-end focus-loss-to-robot-neutral latency was not measured, and no less-than-1-ms end-to-end claim is made.**

## Runtime behavior

Intentional behavior change: **YES — focus loss or hidden document now forces policy-owned neutral control state.**

The 75 Hz scheduler, 250 ms neutral heartbeat, greater-than-3-second warning throttle, MQTT disconnected drop behavior, topic/QoS, 2026 encoder, and protobuf encoding remain unchanged. No stale-input watchdog, MQTT-disconnect neutralization, controller/device safety, or application-exit handshake was added.
