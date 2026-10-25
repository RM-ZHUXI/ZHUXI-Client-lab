# 逐曦战队 · ZHUXI Client Lab

RoboMaster 自定义客户端开发仓库，面向操作手与雷达客户端。基于 [JNU-SHARK/SharkClient](https://github.com/JNU-SHARK/SharkClient) v1.0.0 二次开发，采用 **Tauri 2 + Vue 3 + TypeScript + Rust**。

> **当前阶段：2027 Pre-Protocol Stable Baseline。** 当前实现沿用冻结的 **2026 协议与场地基线**，已完成迁移边界与本机传输验收；2027 专属功能尚未实现。仓库继续执行 `WAIT_PROTOCOL` / `WAIT_RULES`，变更需先核对官方资料。
>
> 主开发分支为 **`season-2027`**。`main` 保留上游基线；最新状态以 [recovery-baseline.md](docs/recovery-baseline.md) 为准，早期审计报告保留为历史记录。

[快速开始](#快速开始) · [项目状态](#项目状态) · [文档导航](docs/README.md) · [贡献指南](CONTRIBUTING.md) · [变更记录](CHANGELOG.md)

## 项目状态

| 能力 | 当前情况 |
| --- | --- |
| 桌面应用、Dashboard、HUD 与配置资源 | 已有可运行基线，支持 XML 面板与布局配置 |
| MQTT 比赛数据 | Protobuf + 26 个订阅主题；Rust 批量事件 → Worker 解码 → Pinia；已有本机真实 broker 回环验收 |
| 键鼠控制 | 75 Hz 上行，带失焦清零、neutral 与 stale 输入抑制；Alt+Tab 和原生最小化验收已于 2026-09-19 收口 |
| UDP 图传 | 8 字节大端分片头 → 组帧 → H.265 解码 / JPEG 直通 → 本机 MJPEG HTTP → 前端显示；已有连续播放与停源恢复验收 |
| 赛季迁移边界 | ProtocolProfile、RobotIdentity/Roster、ControlIntent、SafetyPolicy、FieldProfile 已接入运行链路 |
| GPU / AI | GPU FFmpeg 子进程解码与外置 Python AI 桥接代码已有；不代表本仓已完成实机验收 |
| 2027 专属功能 | 尚未实现，等待官方协议与规则核对 |

本机历史验收覆盖 2026 链路，不等同于赛事现场验收或所有平台兼容保证。已知缺口：

- Telemetry 页面仍使用 Mock 数据。
- 复活、远程买弹、兵种特殊指令及部分 HUD 编辑操作仍为 TODO。
- MQTT 配置尚未持久化；重启后恢复默认值。
- 本地内嵌 MQTT broker 为 stub，需要独立 broker。
- 当前视频输出固定为 MJPEG；H.264 输入不受支持。`internal-ffmpeg` 默认关闭，所需静态库未随源码提供。

## 快速开始

### 1. 环境

本机已验证的开发环境为 Windows x64、Node.js 24、npm、Rust GNU 工具链、MinGW-w64 与 WebView2。其他机器也需要平台对应的 Tauri 2 / C++ 构建依赖。Linux 构建脚本保留在仓库中，尚未在本次同步中复验。

本仓包含一个约 **28.9 MB 的 Git LFS 对象**：上游外置 AI 后端源码包。克隆前安装 [Git LFS](https://git-lfs.com/)，避免只拿到指针文件。

```powershell
git lfs install
git clone --branch season-2027 https://github.com/RM-ZHUXI/ZHUXI-Client-lab.git D:\Dev\projects\ZHUXI-Client-lab
cd D:\Dev\projects\ZHUXI-Client-lab
git lfs pull
git lfs fsck
```

### 2. 存储与工具链

本开发环境要求大型下载、缓存、编译产物写入 **D:**。固定目录见 [AGENTS.md](AGENTS.md) 与 [存储策略](docs/storage-policy.md)；不要把 Cargo target 放回系统盘。

在本机每个新 PowerShell 会话中设置：

```powershell
$env:CARGO_HOME = 'D:\Dev\caches\cargo'
$env:CARGO_TARGET_DIR = 'D:\Dev\caches\cargo-target'
$env:RUSTUP_TOOLCHAIN = 'stable-x86_64-pc-windows-gnu'
$env:CFLAGS = '-g0'
$env:CXXFLAGS = '-g0'
$env:TEMP = 'D:\Users\Temp'
$env:TMP = 'D:\Users\Temp'
$env:TAURI_DEV_HOST = '127.0.0.1'
# PATH 需要包含 cargo/rustup 与 MinGW bin，详见 docs/local-setup.md
npm config get cache   # 本机应为 D:\Dev\caches\npm
powershell -ExecutionPolicy Bypass -File scripts/storage-preflight.ps1
```

本机 MinGW gcc 8.1 需要 `CFLAGS/CXXFLAGS=-g0` 规避调试信息生成故障。更完整的环境记录与排障见 [local-setup.md](docs/local-setup.md)。

### 3. 安装、运行、构建

```powershell
npm ci
npm run tauri dev
```

仅调试前端可运行 `npm run dev`，但浏览器预览不具备完整的 Tauri 桌面后端能力。默认 MQTT 地址为 `mqtt://192.168.12.1:3333`，UDP 图传监听默认值为 `0.0.0.0:3334`；请在客户端界面按实际链路配置。

```powershell
npm run build              # 前端产物：dist/
npm run tauri build        # 桌面构建；本机 Rust 产物写入 D: 的 CARGO_TARGET_DIR
```

## 验证

提交前执行以下检查；本地离线 Rust 检查需要预先备齐依赖缓存：

```powershell
npm test
npm run typecheck
npm run build
cargo check --locked --offline --manifest-path src-tauri/Cargo.toml
```

当前前端基线为 **7 个测试文件 / 66 个用例**。真实链路验收需要客户端、独立 broker / 视频发送端：

- [MQTT 与焦点安全验收](scripts/mqtt-acceptance/README.md)
- [UDP 视频验收](scripts/video-acceptance/README.md)
- [当前权威基线及验证限制](docs/recovery-baseline.md)

本机历史 `cargo test` 存在 Windows 系统导出符号导致的可执行文件加载故障，不能把编译通过写成测试运行通过，详情见基线记录。GitHub Actions 的远端结果需以实际运行记录为准。自动 CI 执行 LFS 下载完整性校验、前端测试、类型检查、构建、冻结协议核对及 Rust 检查/测试；手动运行还会审计 rustfmt / clippy。当前基线存在历史格式差异，尚未做全仓格式整理。

## 架构与目录

```text
MQTT → Rust rumqttc → mqtt-message-batch → Web Worker → Pinia → HUD
键鼠 → ControlIntent → SafetyPolicy → 2026 编码 → mqtt_publish
UDP  → 分片组帧 → H.265 解码 / JPEG → 127.0.0.1 MJPEG HTTP → <img>
AI   → 外置 Python 服务 ↔ Named Pipe / UDS ↔ Rust 帧桥接
```

| 路径 | 内容 |
| --- | --- |
| `src/` | Vue 视图、HUD 组件、Pinia、MQTT Worker 与 Tauri API shim |
| `src/protocol/`、`src/domain/` | 协议、机器人、控制与场地的赛季边界及回归测试 |
| `src-tauri/` | Rust MQTT、UDP、视频解码、配置与 AI 桥接 |
| `src-tauri/vendor/` | libde265 等随仓分发的 C/C++ 源码 |
| `UDP-MQTT Server/proto/messages.proto` | 已随仓提交的冻结 2026 协议源 |
| `src/generated/mqtt-proto.json` | 前端使用的预生成 Protobuf 描述 |
| `resources/` | HUD / 机器人 XML、YAML、地图与物理参数 |
| `scripts/` | 协议生成、存储检查、验收与可选打包工具 |
| `docs/` | 基线、设计决策、里程碑、验收与历史审计 |
| `SharkVisionLiteServer-open-source-v1.0.0-20260519.zip` | 上游 AI 后端源码发行包，使用 Git LFS |

## 协议与可选依赖

`messages.proto` 与 `mqtt-proto.json` 均已随仓提供；`predev` / `prebuild` 会执行协议生成。当前两者均为冻结基线，禁止自行猜测 2027 字段、主题或机器人 ID；生成结果不应带来语义变化。

```powershell
npm run generate:mqtt-proto
npm run verify:mqtt-proto
```

- **CPU 视频**：默认构建包含 vendored libde265，不依赖外置 AI 服务。
- **GPU 视频**：可通过 `SHARK_FFMPEG_PATH` 指向外部 `ffmpeg.exe`，当前本仓 GPU 路径验收状态见基线。
- **嵌入式 FFmpeg**：需先生成静态库，再启用 `internal-ffmpeg`；入口为 `scripts/build-ffmpeg-minimal.ps1` / `.sh`。
- **AI 检测**：外置 Python 服务，默认不启动；从 LFS 源码包中按其 README 配置。可用 `SHARK_AI_ROOT` 指定服务目录；模型、Python 虚拟环境和运行缓存不纳入客户端 Git 历史。
- **打包**：保留 `build:lite`、`build:mini`、`build:single`、Linux 与 Flatpak 工具；这些是可选脚本，不代表已发布或已验证的逐曦发行包。

## 分支、来源与许可证

| 分支 | 用途 |
| --- | --- |
| `season-2027` | 当前主开发线与完整项目状态，贡献从此分支开始 |
| `main` | 上游 `e3be0ee` 基线，保留历史，不作为当前开发入口 |
| `wip/milestone-8-field-profile` | 历史半成品存档，主开发线已有等价成果 |

本项目延续上游 **GPL-3.0** 许可与 JNU-Shark 署名，许可证全文见 [LICENSE](LICENSE)。上游基线为 `e3be0ee1109a4db80fb0647f8963bd3627b18560`；逐曦的改动与验收历史通过 Git 保留。第三方源码、字体与外置 AI 包遵循各自许可，见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。软件不提供担保。

感谢 JNU-SHARK / SharkClient 及 Tauri、Vue、libde265、rumqttc、protobuf.js 等开源项目。
