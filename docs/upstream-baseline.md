# Upstream Baseline

```text
Upstream Repository
JNU-SHARK/SharkClient

Upstream Commit
e3be0ee1109a4db80fb0647f8963bd3627b18560

Upstream License
GPL-3.0

Baseline Season
RoboMaster 2026

Purpose
RoboMaster 2027 custom client development baseline
```
## Notes

- Upstream version tag: `v1.0.0` (released 2026-05-17).
- Last upstream commit before branching: `e3be0ee` "添加SharkVisionLiteServer开源包".
- Local development branch: `season-2027` (created from upstream `main`).
- We do NOT modify upstream `LICENSE`, copyright, or attribution.
- Protocol files (`UDP-MQTT Server/proto/messages.proto`, generated
  `src/generated/mqtt-proto.json`) are treated as frozen baseline input for this
  milestone. No protocol modifications in Milestone 0.

## Runtime Verification

```text
Runtime Verification:
PASS

Verified On:
当前 Windows 环境（Win x64，Node v24.14.0 / npm 11.9.0 / Rust 1.97.1 GNU toolchain + MinGW gcc 8.1，无 MSVC）

Verified 2026-08-17:
- npm run tauri dev 成功启动（增量 ~35s）
- 窗口创建并完整渲染 Dashboard / Settings / Telemetry，页面往返切换无 crash
- 无 RoboMaster 数据（无 MQTT broker / UDP 流）时稳定运行 ≥ 5 分钟
- 内存稳定（~492 MB 进程树）、CPU 空闲态 ~8% 单核、C: 无异常写入
- 详细启动命令与环境变量见 docs/local-setup.md
```
