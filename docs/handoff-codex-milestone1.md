# HANDOFF → Codex：Milestone 1 - 2026 Codebase Archaeology & Assumption Inventory

> 本文档是交给 Codex（或任何新 Agent 会话）的完整任务书。
> 你不需要访问之前的任何对话记录，本文件自包含。
> 仓库内 `AGENTS.md` 是强制约束（存储保护），必须先读并遵守。

---

## 0. 项目背景

我们在为 **RoboMaster 2027** 开发自定义客户端，但**不是从零开始**：
基于 **RoboMaster 2026 开源客户端 SharkClient（JNU-SHARK/SharkClient v1.0.0）** 做二次开发。
当前阶段只做**理解与盘点**，严禁任何 2027 功能开发。

已完成：
- **Milestone 0**（Open Source Baseline）：clone、构建、文档、架构地图 —— 完成
- **Milestone 0.5**（Runtime Verification）：Tauri 窗口实际启动、UI 验证、5 分钟稳定性 —— 完成，基线判定 **VERIFIED**

当前任务：**Milestone 1 - Codebase Archaeology（代码考古）& Assumption Inventory（假设清单）**。

## 1. 当前状态速览

| 项 | 值 |
| --- | --- |
| 仓库路径 | `D:\Users\Desktop\rm-client-lab` |
| 分支 | `season-2027`（禁止在 main 开发） |
| 上游 commit | `e3be0ee1109a4db80fb0647f8963bd3627b18560`（JNU-SHARK/SharkClient） |
| 许可证 | GPL-3.0（不得修改 LICENSE / 版权 / attribution） |
| 协议基线 | `UDP-MQTT Server/proto/messages.proto` + `src/generated/mqtt-proto.json`（冻结，不得猜测修改） |
| npm install | PASS（278 packages） |
| npm run build | PASS（vite 242 modules） |
| cargo check / build | PASS（GNU 工具链 + `-g0`） |
| tauri dev | PASS（窗口启动，Dashboard/Settings/Telemetry 验证通过） |
| 上游源码修改 | **零**（理想状态，必须保持） |

仓库现有文档（都值得先读）：
- `AGENTS.md` — 存储保护强制规则（必读）
- `docs/codebase-map.md` — 架构地图（Milestone 0 产出）
- `docs/upstream-baseline.md` — 上游基线记录
- `docs/local-setup.md` — 本机构建运行环境
- `docs/baseline-risks.md` — 风险清单
- `docs/2027-change-boundary.md` — 2027 变更边界
- `docs/storage-policy.md` — 磁盘存储策略

## 2. 本机环境（Windows，无 MSVC）

```text
Node.js  v24.14.0
npm      11.9.0
Rust     1.97.1 stable-x86_64-pc-windows-gnu（GNU host 工具链，本机无 MSVC）
MinGW    gcc/g++ 8.1.0（D:\mingw64\bin，已在 PATH）
WebView2 Runtime 151.x（已装）
```

### 每次新开终端必须设置的会话环境变量

```powershell
$env:PATH="D:\Dev\caches\cargo\bin;$env:USERPROFILE\.cargo\bin;$env:PATH"
$env:CARGO_HOME="D:\Dev\caches\cargo"
$env:CARGO_TARGET_DIR="D:\Dev\caches\cargo-target"
$env:RUSTUP_TOOLCHAIN="stable-x86_64-pc-windows-gnu"
$env:CFLAGS="-g0"; $env:CXXFLAGS="-g0"        # 必须：gcc 8.1 DWARF-2 ICE bug
$env:TAURI_DEV_HOST="127.0.0.1"               # 必须：否则 vite 只监听 ::1，tauri dev 卡死
```

### 启动命令（已验证可用）

```powershell
npm run tauri dev    # 增量 ~35s；首次冷启动 ~4.5min
```

### 存储保护（最高优先级，违反即事故）

- 历史教训：2026-08-16 构建产物写入 C: 导致系统盘爆满（仅剩 5.8 GB），已修复。
- 任何 >500 MB 的下载/构建/缓存**禁止落 C:**，一律重定向 `D:\Dev`。
- 用户级环境变量已持久化：`CARGO_HOME`、`CARGO_TARGET_DIR`、`PIP_CACHE_DIR`、`PLAYWRIGHT_BROWSERS_PATH`。
- 构建前后可运行 `powershell -ExecutionPolicy Bypass -File scripts/storage-preflight.ps1` 检查。
- 大构建后检查：`C:` 剩余空间不应异常下降。

## 3. Milestone 1 任务定义

**目标：把 2026 基线"读透"，并把代码中所有隐含假设显式化，为 2027 修改提供依据清单。**
**全程只读考古：不修改任何源码（包括 Cargo.toml / vite.config.ts / tauri.conf.json），只允许新增 docs/ 文档。**

### 任务 A：链路级代码考古

对以下每条链路，沿真实代码路径走一遍，找出**每个环节的文件、函数、数据结构、事件名/命令名**，并更新 `docs/codebase-map.md`（补充"函数级地图"小节，不要推翻原有结构）：

1. **MQTT 下行链**：Rust `src-tauri/src/mqtt_client.rs`（mqtt_connect 事件循环、批量事件）→ Tauri 事件 `mqtt-message-batch` → 前端 `src/api-shim.ts`（监听/队列/worker）→ `src/mqtt/mqttDecoder.worker.ts` / `mqttPayloadDecoder.ts`（protobufjs 解码）→ `src/store/modules/mqtt_data.ts`（handleMessage 分发）→ Vue 组件。记录：batch 间隔、容量常量、topic→消息名映射规则。
2. **MQTT 上行链**：UI 组件（RoboControl.vue 等）→ `encodeMqttCommandPayload`（api-shim.ts）→ `mqtt_publish` 命令 → rumqttc publish。记录：有哪些上行消息类型被实际发送、KeyboardMouseControl 的 75Hz 发送循环在哪、发送失败处理。
3. **UDP 视频链**：`src-tauri/src/udp_bridge.rs`（udp_stream_start、8 字节帧头 `[frame_number(2B)|fragment_index(2B)|total_size(4B)]`）→ `udp_bridge/assembly.rs`（组帧，120ms 超时）→ `codec_detect.rs`（H.265/MJPEG 嗅探）→ Tauri Channel 4 字节 IPC 头 → 前端 `dispatchChannelFrame` → 解码/显示。记录：所有协议常量、缓冲池大小、丢帧策略。
4. **解码链**：`video_decoder.rs`（后端选择）→ `video_decoder/native.rs`（libde265）/ `gpu.rs` / `video_decoder_internal.rs`（ffmpeg feature，默认关闭）→ 前端 WebCodecs 路径。记录：后端切换逻辑在哪触发、默认选择是什么、`get_decode_capabilities` 返回什么。
5. **配置资源链**：`src-tauri/src/config.rs`（get_setting/read_yaml_config/hud 模板等命令）→ `resources/*.yaml/xml` 各文件分别被谁读取、影响什么。
6. **启动时序**：Rust `lib.rs run()`（窗口创建、frontend-ready 信号、各 State 初始化）→ 前端 `main.ts` / `App.vue` → `Dashboard.vue onMounted`（MQTT 自动连接、UDP 状态检查、HUD 模板加载）。记录真实顺序与失败容忍。

### 任务 B：Assumption Inventory（核心交付物）

创建 `docs/assumption-inventory.md`，把代码中隐含的 **2026 赛季假设**逐条显式化。每条格式：

```text
### A-### 假设名称
- 假设内容: <代码实际假设了什么>
- 证据位置: <文件路径:行号或函数名>
- 2026 语义: <在 2026 规则下的含义>
- 2027 影响: <若 2027 变化会怎样；不确定就写 UNKNOWN>
- 验证方式: <如何确认该假设（读代码/跑测试/看官方文档）>
- 状态: KEEP / MODIFY / ADD / UNKNOWN
```

至少覆盖以下类别（参考 `docs/baseline-risks.md` 的 R1-R15，每条风险必须有对应假设条目）：

1. 协议类：topic 末段=消息名映射、27 个订阅主题清单、上行消息类型、CustomByteBlock 解析依赖 RobotConfig.yaml 的 customDataProto
2. UDP 类：8 字节帧头布局、帧大小上限 16MB、组帧超时 120ms、丢旧帧策略、H265 解码队列容量 6
3. 网络默认值：MQTT broker `mqtt://192.168.12.1:3333`、UDP 端口 3334、DETECTION_WS_URL、DEFAULT_IP_ADDRESS
4. 赛季数值：每队 7 台机器人、ID 规则（红 1-99/蓝 101-199）、默认血量 600/热量 240/底盘 150/缓冲 60/功率 45、基地 5000、前哨站 1500、比赛时长 600s
5. 兵种类：hero/infantry/sentry/engineer/drone/balance/radar 七兵种、RoboSelect.yaml、CustomByteBlockConfigs 各 proto
6. 地图类：Map.png + MapConfig/USIng.xml 单地图标定、雷达点坐标系
7. 运行类：MQTT 连接失败不退出（前端超时 5s 后主动断开）、RoboControl 75Hz 未连接刷警告、UDP 默认不监听、AI 默认不启动、模拟数据（Telemetry 的 HP/坐标）
8. 架构类：protobufjs 前端解码（mqtt-proto.json 是唯一 schema 源）、WebCodecs 为默认解码器、config.rs 是唯一配置入口
9. 存储/构建类：CARGO_TARGET_DIR/CARGO_HOME/npm cache 重定向（本机专属，非上游假设，标注 LOCAL ONLY）

### 任务 C：交叉核对与收尾

1. 对照 `docs/baseline-risks.md`：每条风险（R1-R15）在 assumption-inventory 中都有对应条目，缺失则补。
2. 对照 `docs/2027-change-boundary.md`：每个 MODIFY/ADD 项是否能从假设清单中找到具体修改锚点。
3. 更新 `docs/codebase-map.md`：新增"函数级链路"附录（任务 A 的成果），保持原有新手友好叙述。
4. 统计假设条数，标注哪些是"最可能被 2027 打破"的前 10 条。

## 4. 完成标准

- [ ] `docs/assumption-inventory.md` 存在，假设条目 ≥ 30 条，每条含证据位置（文件:行号）
- [ ] `docs/codebase-map.md` 更新完成（函数级链路附录）
- [ ] 每条 baseline-risks 风险都有对应假设条目
- [ ] `git status` 确认：**除 docs/ 下新增/修改文档外，无任何源码修改**
- [ ] 不执行任何构建（本任务纯读代码；如确需验证请先运行 storage-preflight）

## 5. 禁止事项（红线）

- 禁止开发：2027 重装机器人 / 空中机器人 / 隧道 / 制高点 / 自定义控制器 / 客户端间通信 / TeamBus / 新 MQTT 协议 / 新 protobuf / 新地图 / 新 UI
- 禁止修改：`UDP-MQTT Server/proto/messages.proto`、`src/generated/mqtt-proto.json`、任何 MQTT topic、UDP 协议、源码（.ts/.vue/.rs/.json 配置）
- 禁止：重构、换框架、改 UI、升级依赖、重新初始化 Tauri、安装新工具链（MSVC/新 MinGW/新 SDK）
- 禁止：把大型产物写入 C:（>500 MB 一律 D:\Dev）
- 禁止：删除 .rustup / .cargo\bin / .cache\codex-runtimes / 用户数据 / 应用数据

## 6. 汇报格式（完成后输出）

```text
# Milestone 1 Report

## Deliverables
- docs/assumption-inventory.md（N 条假设，分类统计）
- docs/codebase-map.md（函数级链路附录）

## Top 10 Risk Assumptions（最可能被 2027 打破的假设）
按风险从高到低列出，每条一行：编号 | 一句话 | 证据位置

## Cross-check
- baseline-risks R1-R15 对应情况
- 2027-change-boundary 锚点确认

## Git Status
- 修改文件清单（应只有 docs/）

## Next Step Suggestion
- 例如：Milestone 2 - 候选（等待人类确认，不要自动开始）
```

完成后**停止**，不要自动开始任何 2027 功能开发，等待人类下一步指令。
