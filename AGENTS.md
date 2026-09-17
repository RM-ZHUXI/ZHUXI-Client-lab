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
- 仓库：origin `Rain-dust/rm-client-lab`，上游 `JNU-SHARK/SharkClient` v1.0.0（RoboMaster 2026，commit `e3be0ee`），GPL-3.0。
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
6. `src/protocol/season2026.ts` — 协议单一所有权，改它必须同步 64 个测试。

### Agent 行为红线

- 当前处于 **2027 Pre-Protocol Stable Baseline**：`WAIT_PROTOCOL` / `WAIT_RULES` 闸门生效，官方资料发布前禁止实现任何 2027 wire schema / topics / robot IDs / Heavy / 空中机器人 / TeamLink。
- **不得看到 TODO 就自动实现**。代码中的 TODO（兵种指令/复活/买弹/Telemetry 等）是 Known Functional Gaps，需要明确任务指派才处理。
- M7 hidden/visibilityState 分支 NOT_REVERIFIED——涉及焦点安全逻辑的改动需先复验该分支。
- 不得猜测官方 2027 协议；无法从代码确认的事项标记「无法从当前仓库确认」。

## 不能随便修改的模块

- `UDP-MQTT Server/proto/`、`src/generated/mqtt-proto.json`（冻结）。
- `src/protocol/season2026.ts`、`src/domain/**`（M3–M8 迁移边界，有 characterization 测试锁定，行为变更需明示理由）。
- `src-tauri/src/udp_bridge.rs` 的 8 字节分片协议（与机器人端固件契约）。
- 存储策略固定路径（见上）。

## 构建与测试（改动后必须全绿）

```powershell
# 环境变量先按上文 Storage Policy 设置
node_modules\.bin\vitest.cmd run            # 64 个测试，必须全过
node_modules\.bin\vue-tsc.cmd --noEmit     # 类型检查
npm run build                              # 前端构建
cargo check --locked --offline --manifest-path src-tauri\Cargo.toml
```

`npm run tauri dev` 可实机运行（增量 ~35s）。验收复现工具：`scripts/mqtt-acceptance/`、`scripts/video-acceptance/`（各自 README 有步骤）。

## 当前开发状态（2026-09-17 恢复审计后）

- 里程碑验证状态：M0、M3–M6、M8、M8.5、M9 已完成相应验证（含真实 MQTT 回环、UDP 视频验收）；**M7 为 TESTED / PARTIAL VERIFIED —— Alt+Tab 路径已验证，hidden/visibilityState 仍 NOT_REVERIFIED**；M1/M2 为文档/设计成果。2026 基线可运行，2027 功能 0%（有意等待官方协议）。
- 遗留待办（P0）：① M9 checkpoint（6 份未跟踪 docs + package.json 意外元数据待处理）；② 前端调用了不存在的 `get_robot_config_by_name` 命令；③ 解码路径 `expect` 在 panic=abort 下会闪退；④ M7 hidden（最小化）分支未复验。详见 `PROJECT_RECOVERY.md` §10–11。
- 已知半成品：Telemetry 页纯 Mock、兵种特殊指令/复活/买弹全 TODO、mqttConfig 不持久化、`globalState` 死层。
