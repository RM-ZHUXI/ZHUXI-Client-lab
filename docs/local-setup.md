# Local Setup（本机构建与运行记录）

> 本文件记录在本机（Windows 10/11 x64，无 MSVC 环境）构建与运行 SharkClient 的全部
> 实际可用命令、环境要求与已知问题。所有 workaround 均为环境级配置，**不修改上游源码**。

## 环境概况（2026-08-16 验证）

| 组件 | 版本 / 路径 |
| --- | --- |
| OS | Windows（C: 系统盘 / D: 开发盘） |
| Node.js | v24.14.0 |
| npm | 11.9.0 |
| Rust | 1.97.1，**stable-x86_64-pc-windows-gnu**（GNU host 工具链） |
| C 编译器 | MinGW-W64 gcc/g++ 8.1.0（`D:\mingw64\bin`，在 PATH） |
| MSVC | **未安装**（本机无 Visual Studio / Build Tools） |
| WebView2 | 已安装（Edge WebView2 Runtime 151.x） |

## 为什么用 GNU 工具链（而非 MSVC）

本机没有 MSVC 工具链。Rust 默认 host（msvc）在编译 build scripts 时需要 `link.exe`，
会直接失败；且 `src-tauri/build.rs` 用 `cc` crate 编译 vendored libde265（C++），
msvc target 下找不到 `cl.exe`。安装 GNU host 工具链后，build scripts 与 libde265
都用 MinGW gcc/g++ 编译链接，全链路可用。

## 必需环境变量（每次新终端运行前设置）

```powershell
$env:PATH            = "D:\Dev\caches\cargo\bin;$env:USERPROFILE\.cargo\bin;$env:PATH"
$env:CARGO_HOME      = "D:\Dev\caches\cargo"          # registry 等（防 C: 爆满）
$env:CARGO_TARGET_DIR= "D:\Dev\caches\cargo-target"   # 构建产物（防 C: 爆满）
$env:RUSTUP_TOOLCHAIN= "stable-x86_64-pc-windows-gnu" # 使用 GNU 工具链
$env:CFLAGS          = "-g0"   # 必需：gcc 8.1 在 -gdwarf-2 下有 ICE bug
$env:CXXFLAGS        = "-g0"   # 同上
$env:TAURI_DEV_HOST  = "127.0.0.1"  # 必需：否则 vite 监听 ::1，tauri CLI 探测不到
```

> 用户级已持久化：CARGO_HOME / CARGO_TARGET_DIR / PIP_CACHE_DIR /
> PLAYWRIGHT_BROWSERS_PATH（见 `docs/storage-policy.md`）。
> `RUSTUP_TOOLCHAIN` / `CFLAGS` / `CXXFLAGS` / `TAURI_DEV_HOST` 为会话级，需每次设置
> （或写入 PowerShell `$PROFILE`）。

## CFLAGS=-g0 是否真的需要？

**需要。** MinGW gcc 8.1.0 在生成 DWARF-2 调试信息时存在内部编译器错误
（`internal compiler error: in based_loc_descr, at dwarf2out.c:14264`），
`aws-lc-sys` 等 C 依赖编译必然触发。`-g0` 关闭调试信息后编译通过；
本机已验证 `cargo check` / `cargo build` / `tauri dev` 全链路可用。

## 验证通过的构建命令

```powershell
# 前端（含 predev 的 proto 生成）
npm install                       # PASS（278 packages）
npm run build                     # PASS（vite 242 modules, 3.3s）
npm run generate:mqtt-proto       # PASS（37 messages，产物与仓库一致）

# 后端
cargo check --manifest-path src-tauri/Cargo.toml   # PASS（GNU 工具链 + -g0）
cargo build  --manifest-path src-tauri/Cargo.toml  # PASS（首次全量 ~3.5min）

# 完整桌面开发模式
npm run tauri dev                 # PASS（见下）
```

## 实际可用的启动命令

```powershell
$env:PATH="D:\Dev\caches\cargo\bin;$env:USERPROFILE\.cargo\bin;$env:PATH"
$env:CARGO_HOME="D:\Dev\caches\cargo"; $env:CARGO_TARGET_DIR="D:\Dev\caches\cargo-target"
$env:RUSTUP_TOOLCHAIN="stable-x86_64-pc-windows-gnu"
$env:CFLAGS="-g0"; $env:CXXFLAGS="-g0"; $env:TAURI_DEV_HOST="127.0.0.1"
npm run tauri dev
```

首次启动耗时（冷缓存）：**前端 ~0.3s + cargo 全量编译 ~3.5min + 链接 ~1min**。
增量启动（已编译）：**~35s**（cargo 增量链接）。

## UI 验证（2026-08-16）

通过 WebView2 远程调试（CDP）验证了真实运行中的窗口：

- [x] 应用窗口正常创建（SharkClientRustVersion.exe，主窗口标题 "Shark Client"）
- [x] Dashboard（图传页）完整渲染：比分、血量/热量/弹药、模块状态、HUD 刻度盘、
      快捷键提示、导航栏（图传/遥测/自定义数据/设置/比赛状态）
- [x] Settings 页面可进入：系统设置、AI 检测服务（未启动）、窗口设置、
      调试选项、版本信息（Tauri v2.0.0）
- [x] Telemetry（遥测）页面可进入：红蓝队 HP/坐标（无服务器时为模拟数据）
- [x] 页面切换往返不 crash（图传 → 设置 → 遥测 → 图传）
- [x] 无 RoboMaster 数据时应用保持运行
- [x] 无无限错误弹窗（仅 console 日志警告，见下）
- [x] 窗口级资源稳定（详见运行验证）

## 已知问题 / 观察记录（不修改，仅记录）

1. **MQTT 默认连接**：启动后前端自动尝试连接默认 broker
   `mqtt://192.168.12.1:3333`（`src/components/Dashboard/constants.ts`）。
   无服务器时 ~5s 超时报 `[MQTT] 连接错误` 一次，随后断开，应用不退出。
2. **RoboControl 断线保护**：MQTT 未连接且持续有输入时，75Hz 控制循环可能反复命中
   发送保护，但 `[RoboControl] MQTT 未连接，键鼠控制帧未发送` warning 最多每 3 秒一次。
3. **UDP**：默认不启动监听；仅用户在 UI 选择视频源后才调用 `udp_stream_start`
   （默认端口 3334）。无数据时安全。
4. **Video decoder**：无输入流时保持空闲，无解码线程占用（video 元素存在但无流）。
5. **AI 子系统**：默认不启动（日志确认 `AI backend: external Python script
   (manual start)`）；Settings 页显示"未启动（需手动启动）"。
6. **无无限 MQTT 重连**：前端连接超时后主动断开（Rust 日志 `aborting MQTT event loop`），
   Rust 端 auto_reconnect 仅在已连接后断线时生效。
7. **WebView2 调试端口**（可选，验证 UI 用）：可通过额外 Tauri config 添加
   `additionalBrowserArgs: "--remote-debugging-port=9222"`；该调试配置不是项目运行依赖。
8. **gcc 8.1 警告**：链接时有 `corrupt .drectve at end of def file` 警告，
   无害（MinGW 静态库与 MSVC def 文件的已知噪音）。

## 磁盘保护

所有大型产物已重定向到 D:（见 `docs/storage-policy.md` 与 `scripts/storage-preflight.ps1`）。
验证：`tauri dev` 全程 C: 剩余空间无异常下降（波动 < 0.1 GB），
WebView2 用户数据目录位于 `D:\Dev\caches\cargo-target\debug\Cache`。
