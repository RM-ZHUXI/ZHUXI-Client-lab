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

## 项目状态

- 仓库：`JNU-SHARK/SharkClient` v1.0.0（RoboMaster 2026），上游 commit `e3be0ee`。
- 本地分支：`season-2027`（Milestone 0 基线，尚未开发 2027 功能）。
- 协议（`UDP-MQTT Server/proto/messages.proto`、`src/generated/mqtt-proto.json`）为冻结基线，不得猜测修改。
- 本机构建环境：无 MSVC，使用 Rust GNU 工具链 + MinGW gcc 8.1（`D:\mingw64\bin`）。
