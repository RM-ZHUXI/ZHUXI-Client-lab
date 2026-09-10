# Video transport acceptance

M9 observational test tooling only. No production dependencies, protocol changes, decoder overrides, robot connections, commit, or push. Uses Node built-ins and existing FFmpeg. The MQTT harness `cdp.mjs` and `start-tauri.ps1` are imported read-only.

Run from the repository in PowerShell, with a **fresh D: output directory**:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/video-acceptance/prepare.ps1 -OutputRoot D:\Dev\temp\rm-video-test\new-run
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/video-acceptance/run.ps1 -OutputRoot D:\Dev\temp\rm-video-test\new-run
```

`prepare.ps1 -Ffmpeg <absolute-path>` supports another existing FFmpeg installation with libx265 and sibling ffprobe. It independently decodes 200 changing frames before recording a source hash. On failure, stop; do not attribute it to the client. Raw HEVC has no container clock: generation and sender pacing are 20 FPS; ffprobe's raw demuxer `avg_frame_rate=25/1` is not the sender rate.

The runner requires ports 1420/9222 and UDP 3334 free, launches real Tauri using D: build/cache paths, and cleans up only its launcher process tree. Its temporary complete window configuration starts at `about:blank`. CDP replaces only the entry HTML response in memory and guards existing MQTT/UDP API calls against nonloopback destinations. The current hard-coded Dashboard IP overrides MQTT defaults during startup; the guard blocks that attempted call before Rust. MQTT is intentionally disconnected for this test.

The test uses the real Dashboard Vue instance's existing `connect`, `stopUdpStream`, and source-selector handler, not simulated video or a substituted receiver. H.265 access units are split at verified AUD NALs; every UDP datagram carries the existing big-endian `u16 frame / u16 fragment / u32 total size` header and at most 1200 payload bytes. Target is fixed to 127.0.0.1:3334. The 10-second source loops for over 3 minutes; restarting begins at a keyframe with repeated parameter sets.

Outputs: sender counts, real Rust status, DOM image dimensions/visibility, canvas hashes of the actual MJPEG image, screenshots, interruption/recovery, 3 invalid/incomplete datagrams, explicit stop/restart and source-selection characterization. This is an observation tool; exit 0 alone is not a milestone verdict. Review frame continuity and regressions. No received-packet counter exists in Rust: use `totalBytes` equality with successful sends during the valid-only interval as supporting evidence, and label packet counts as sender counts.

CPU/memory observations and regression commands were collected separately in the M9 run. Future runs should sample the actual Tauri PID **and its WebView descendants**, using `Get-Process` CPU seconds, WorkingSet64 and PrivateMemorySize64 at 5-second intervals. Normalize CPU deltas by elapsed seconds (100% means one core), and exclude unrelated WebViews. CDP image capture affects timing and memory; do not call this a leak test.

Run existing regression checks after closing Tauri:

```powershell
node_modules\.bin\vitest.cmd run
node_modules\.bin\vue-tsc.cmd --noEmit
npm run build -- --outDir D:\Dev\temp\rm-video-test\new-run\build
# Use the same D: GNU Rust environment documented in run.ps1 / AGENTS.md.
cargo check --locked --offline --manifest-path src-tauri/Cargo.toml
```

The checked-in evidence is a compact summary and two real image samples. Full M9 evidence remains at `D:\Dev\temp\rm-video-test`, including original events, process samples and regression logs. Source generation was run manually before the first runtime; the subsequently packaged prepare script was independently exercised successfully in `prepare-check-2`. Launcher preflight was tightened after that run; the 3-minute runtime script itself is unchanged from the executed version. This package does not claim out-of-order/loss/fuzz/GPU/real-network coverage.
