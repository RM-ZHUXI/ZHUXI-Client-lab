# AGENTS.md

本文件为在此仓库工作的 Agent（Codex / DSH / 任何 AI 编码助手）的强制约束。

## Storage Policy（磁盘保护，最高优先级）

背景：2026-08-16 因构建产物写入 C: 导致系统盘爆满（C: 剩 5.8 GB）。
修复后开发存储已全部重定向到 D: 盘。**任何 Agent 不得再次把大型产物写回 C:。**

### Large Artifact Rule

任何预计超过 **500 MB** 的安装、下载、构建、模型、SDK、缓存或临时文件：

- 如果目标位置在 `C:`（包括 `%USERPROFILE%`、`%LOCALAPPDATA%`、`%TEMP%`、仓库若在 C:）：
  **禁止直接执行**，必须重定向到 `D:\Dev` 对应目录。
- 如果必须安装在 C:：先说明原因与预计空间，并确认 C: 剩余空间 > 20 GB。

### 固定路径（不得改动）

```text
CARGO_HOME           = D:\Dev\caches\cargo          （用户级环境变量）
CARGO_TARGET_DIR     = D:\Dev\caches\cargo-target   （用户级环境变量）
npm cache            = D:\Dev\caches\npm            （npm config --global）
PIP_CACHE_DIR        = D:\Dev\caches\pip            （用户级环境变量）
PLAYWRIGHT_BROWSERS_PATH = D:\Dev\caches\ms-playwright
TEMP / TMP           = D:\Users\Temp
```

### Rust 构建前必须确认

```powershell
# 新终端中环境变量可能未刷新，先显式设置：
$env:CARGO_HOME = 'D:\Dev\caches\cargo'
$env:CARGO_TARGET_DIR = 'D:\Dev\caches\cargo-target'
$env:RUSTUP_TOOLCHAIN = 'stable-x86_64-pc-windows-gnu'   # 本机无 MSVC，使用 GNU 工具链
$env:CFLAGS = '-g0'; $env:CXXFLAGS = '-g0'               # gcc 8.1 需要关闭调试信息
```

或先运行 `powershell -ExecutionPolicy Bypass -File scripts/storage-preflight.ps1` 检查。

### 禁止事项

- 禁止删除：`.rustup`、`.cargo\bin`、`.cache\codex-runtimes`、用户文档/桌面/下载、
  应用数据（JianyingPro/Tencent/QQ/Chrome/Obsidian 等）、`C:\Windows`、`C:\Program Files*`、
  `C:\ProgramData`。
- 禁止把 `CARGO_TARGET_DIR` 指回 C: 或仓库内路径（仓库在 D: 时仓库内 target 也避免，
  统一走 `D:\Dev\caches\cargo-target`）。
- 禁止移动/删除正在使用的 Rust toolchain（.rustup 内）。
- 清理前确认对象可再生成（构建产物/缓存），并保留删除记录。

## 项目背景

- RoboMaster 2027 赛季「逐曦战队」自定义客户端（操作手/雷达客户端）。
- 同步目标：`RM-ZHUXI/ZHUXI-Client-lab`；原开发仓库 `Rain-dust/rm-client-lab`，上游 `JNU-SHARK/SharkClient` v1.0.0（RoboMaster 2026，commit `e3be0ee`），GPL-3.0。
- 主开发分支：`season-2027`；`main` = 上游基线不动；`wip/milestone-8-field-profile` = 历史半成品存档（主线已有等价提交）。
- 协议（`UDP-MQTT Server/proto/messages.proto`、`src/generated/mqtt-proto.json`）为冻结基线，不得猜测修改。
- 官方 2027 协议发布前，禁止实现任何 2027 专属功能（TeamLink/Heavy/新场地等），见 `docs/2027-change-boundary.md` 与 ADR-002/003/004。

## 项目架构（一句话）

Tauri 2 桌面应用 = Vue3+Pinia 前端（`src/`）+ Rust 后端（`src-tauri/`）。比赛数据走 MQTT（protobuf，26 topics，`mqtt-message-batch` 批量事件 → Worker 解码 → Pinia），视频走 UDP（8 字节大端分片头 → 组帧 → H.265 解码 → 后端 MJPEG HTTP → `<img>`），键鼠控制 75Hz 上行（ControlIntent → SafetyPolicy → 编码 → mqtt_publish）。详细数据流见 `PROJECT_RECOVERY.md` §4。

## Agent 修改代码前必读（按顺序）

1. `AGENTS.md`（本文件）
2. `PROJECT_RECOVERY.md`（仓库根目录）— 完整项目状态、模块清单、技术债、下一步建议。
3. `docs/recovery-baseline.md` — 当前基线状态的权威快照（阶段/HEAD/未复验项/禁实现清单）。
4. `docs/files-to-read-first.md` — 源码阅读顺序。
5. `docs/2027-change-boundary.md` + `docs/adr/` — 什么不能改。
6. `src/protocol/season2026.ts` — 协议单一所有权，改它必须同步相关回归测试（当前全套 66 个）。

### Agent 行为红线

- 当前处于 **2027 Pre-Protocol Stable Baseline**：`WAIT_PROTOCOL` / `WAIT_RULES` 闸门生效，官方资料发布前禁止实现任何 2027 wire schema / topics / robot IDs / Heavy / 空中机器人 / TeamLink。
- **不得看到 TODO 就自动实现**。代码中的 TODO（兵种指令/复活/买弹/Telemetry 等）是 Known Functional Gaps，需要明确任务指派才处理。
- M7 已于 2026-09-19 实机复验收口；本机最小化走可信 blur 路径。涉及焦点安全逻辑的改动需重跑 Alt+Tab / 原生最小化与 stale 输入验收，见 `docs/recovery-baseline.md`。
- 不得猜测官方 2027 协议；无法从代码确认的事项标记「无法从当前仓库确认」。

## 不能随便修改的模块

- `UDP-MQTT Server/proto/`、`src/generated/mqtt-proto.json`（冻结）。
- `src/protocol/season2026.ts`、`src/domain/**`（M3–M8 迁移边界，有 characterization 测试锁定，行为变更需明示理由）。
- `src-tauri/src/udp_bridge.rs` 的 8 字节分片协议（与机器人端固件契约）。
- 存储策略固定路径（见上）。

## 构建与测试（改动后必须全绿）

```powershell
# 环境变量先按上文 Storage Policy 设置
node_modules\.bin\vitest.cmd run            # 66 个测试，必须全过
node_modules\.bin\vue-tsc.cmd --noEmit     # 类型检查
npm run build                              # 前端构建
cargo check --locked --offline --manifest-path src-tauri\Cargo.toml
```

`npm run tauri dev` 可实机运行（增量 ~35s）。验收复现工具：`scripts/mqtt-acceptance/`、`scripts/video-acceptance/`（各自 README 有步骤）。

## 当前开发状态（2026-10-25 文档核对；运行基线见 recovery-baseline）

- 工作区同步前 HEAD：`a0d62a0`，主开发分支 `season-2027`。仓库同步不实现新 runtime 功能。
- M0、M3–M9（含 M8.5）已完成相应验证；M7 已于 2026-09-19 完成真实 Alt+Tab、原生最小化、stale 输入抑制与 fresh 恢复验收。M1/M2 为文档/设计成果。
- Runtime P0 三项已修复，阶段 CLOSED；早期 PROJECT_RECOVERY 的未提交文件、P0 与 M7 结论是历史快照，后续状态以 `docs/recovery-baseline.md` 为准。
- 当前前端回归为 7 个测试文件 / 66 用例。本机 cargo test 曾因系统加载缺陷无法运行，不能将编译通过视为测试运行通过。
- 2026 基线可运行，2027 专属功能仍为 0%（有意等待官方资料）。
- 已知半成品：Telemetry 页纯 Mock、兵种特殊指令/复活/买弹全 TODO、mqttConfig 不持久化、`globalState` 死层。不得在本次仓库同步中自动实现。
