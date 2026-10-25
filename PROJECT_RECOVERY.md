# PROJECT_RECOVERY — RoboMaster 自定义客户端项目恢复报告

> 历史审计快照（2026-09-17）。后续 Runtime P0 修复、M7 实机验收及工作区状态已更新；开始开发请以 [docs/recovery-baseline.md](docs/recovery-baseline.md) 为准。2026-10-25 仓库同步说明见 [repository-migration.md](docs/repository-migration.md)。

恢复审计日期：2026-09-17（Asia/Shanghai）
审计性质：只读恢复 + 本轮复验（仅运行测试与 cargo check，未修改任何生产代码）
背景：原 Codex 账号丢失，全部对话与开发上下文失联。本报告以代码仓库本身为最可信事实来源，结合 Git 历史与 docs/ 下 42 份既有文档重建项目状态。

---

## 1. 项目简介

这是**逐曦战队 RoboMaster 2027 赛季自定义客户端**（雷达/操作手客户端）项目，fork 自 JNU-SHARK/SharkClient v1.0.0（RoboMaster 2026 开源客户端，上游 commit `e3be0ee`）。

当前真实状态一句话：**一个已验证可运行的 2026 赛季客户端基线，加上为 2027 赛季预留的 5 个架构边界（协议/机器人名单/控制意图/控制安全/场地档案），但 2027 专属功能实现为 0%**。所有 2027 功能被「等待官方协议」闸门（`WAIT_PROTOCOL`）正确挡住，无越界猜测实现。

- 仓库：`https://github.com/Rain-dust/rm-client-lab.git`（origin），上游 `https://github.com/JNU-SHARK/SharkClient.git`
- 分支：`season-2027`（主开发分支，与 origin 同步），`main`（=上游基线，不动），`wip/milestone-8-field-profile`（M8 半成品存档，主线已有等价提交 `baf6d37`）
- 许可：GPL-3.0，不得更改 attribution

## 2. 技术栈

| 层 | 技术 |
| --- | --- |
| 桌面壳 | Tauri 2（Rust ↔ Vue 通过 IPC command + event） |
| 前端 | Vue 3（Composition API + `<script setup>`）+ Pinia + TypeScript + Vite 6 |
| 后端 | Rust（tokio 异步运行时）+ rumqttc（MQTT）+ socket2（UDP） |
| 协议 | Protobuf（`UDP-MQTT Server/proto/messages.proto` → 生成 `src/generated/mqtt-proto.json`，**冻结基线不得改**），前端 protobufjs + Web Worker 后台解码 |
| 视频解码 | 三后端自动降级：internal-ffmpeg（feature 关闭，当前不可构建）→ GPU FFmpeg 子进程（d3d11va/dxva2/qsv/cuda，Y4M 管道）→ CPU libde265（vendored 静态编译，默认兜底）；输出强制 MJPEG 经本机 HTTP 服务器给 `<img>` |
| AI 检测 | 外置 Python 进程（pipe_server）+ Named Pipe/UDS + Windows 共享内存传图 |
| 测试 | Vitest（6 文件 64 用例，characterization 风格锁定 2026 行为） |
| 构建环境 | Windows 无 MSVC → Rust GNU 工具链（stable-x86_64-pc-windows-gnu + MinGW gcc 8.1，`CFLAGS=-g0` 必设） |

## 3. 项目目录结构

```
rm-client-lab/
├── src/                     # Vue 前端
│   ├── main.ts / App.vue    # 入口；手写 4-Tab 路由（Dashboard/Telemetry/CustomData/Settings），无 vue-router
│   ├── views/               # Dashboard.vue（5000+ 行主战场）、Settings.vue、Telemetry.vue（纯 Mock）、CustomDataConfig.vue
│   ├── store/               # Pinia：dashboard.ts（全局配置）、mqtt_data.ts（全部赛场数据，handleMessage 16 类分发）
│   ├── mqtt/                # mqttDecoder.worker.ts + mqttPayloadDecoder.ts（后台 protobuf 解码）
│   ├── api-shim.ts          # window.api 全部 IPC 封装 + MQTT 编码（手写 protobuf wire format）+ 消息队列限流
│   ├── protocol/            # SeasonProtocolProfile.ts + season2026.ts（26 topics、broker、UDP 端点唯一所有权）
│   ├── domain/              # control/（ControlIntent、ControlSafetyPolicy、键鼠编码）、field/（field2026）、robot/（season2026Roster）
│   └── components/          # RoboControl、MiniMap、VideoSourceManager、MqttCommandPanel（debug）、DetectionService 等
├── src-tauri/               # Rust 后端
│   └── src/
│       ├── lib.rs           # 入口 + 44 个 tauri command 注册
│       ├── mqtt_client.rs   # MQTT 连接/发布/订阅/指数退避重连 + mqtt-message-batch 事件（64条/16ms）
│       ├── mqtt_client/local_broker.rs  # ⚫ stub（打包版不内嵌 broker）
│       ├── udp_bridge.rs    # UDP 视频接收、8字节分片协议、H265 worker、MJPEG 服务器
│       ├── video_decoder*.rs / video_decoder/{gpu,native}.rs  # SmartDecoder 三后端
│       ├── shm_bridge.rs    # AI Python 管道 IPC + Windows 共享内存
│       └── config.rs        # settings.json + resources/ 下 XML/YAML 配置 CRUD
├── UDP-MQTT Server/proto/messages.proto   # 冻结协议基线
├── resources/               # HUD 面板 XML、机器人 CustomByteBlock proto/xml、VehiclePhysics、MessageMQTTConfig.yaml
├── scripts/                 # mqtt-acceptance/、video-acceptance/（可复现验收包）+ 打包/构建脚本
├── docs/                    # 42 份里程碑/审计/设计文档（本项目的重要资产）
└── AGENTS.md                # Agent 强制约束（存储保护 + 项目背景）
```

## 4. 系统架构（数据流）

```
【MQTT 下行（比赛数据）】
裁判服务器 MQTT broker → mqtt_client.rs 事件循环（rumqttc）
  → "mqtt-message-batch"（64条/16ms 批量 Tauri event）
  → api-shim.ts createMqttMessageQueue（4096 有界队列丢旧 + Worker）
  → mqttDecoder.worker.ts → mqttPayloadDecoder.ts（protobufjs，topic 末段=消息名）
  → parseTopicType（season2026 查表）→ Dashboard.vue 两级限流（RAF 6ms/48条，可合并类型只留最新）
  → mqtt_data.ts handleMessage → 16 个 update 函数 → Pinia state
  → StatusBar / WeaponStatus / MessageWindow / PanelWidgetContainer / MiniMap 等 12 处组件消费

【控制上行（键鼠控制）】
RoboControl.vue（75Hz 采样 + 失焦清零）→ ControlIntent（域类型）
  → Dashboard.handleRoboControlIntent → applyControlSafetyPolicy（失焦/隐藏→强制 neutral）
  → controlIntentToSeason2026Payload → publishKeyboardMouseControl（未连丢弃+3s节流、in-flight=1 帧合并）
  → api-shim 手写 protobuf 编码 → mqtt_publish IPC → rumqttc → broker

【UDP 视频链路】
机器人端 UDP:3334 → 8字节大端头 [frame:u16|frag:u16|total:u32]
  → udp_bridge.rs 组帧（16 并行/16KiB 分片上限/120ms 超时/缓冲池）
  → codec_detect（JPEG SOI / Annex-B H.265，IRAP 关键帧门控；H.264 直接丢弃）
  → H265 队列（容量 6）→ worker 线程 SmartDecoder（internal>GPU>CPU 降级）
  → YuvFrame.to_jpeg（BT.601，≤720p，q48，30FPS 限速）
  → MjpegBroadcaster → MjpegStreamServer（127.0.0.1:随机端口/udp.mjpg）
  → 前端 <img src=mjpegStreamUrl>

【AI 检测】
DetectionService.vue 抓视频帧 → shm_detect_latest_mjpeg（直接复用 UDP 最新 JPEG，零拷贝）
  → Windows 共享内存 / Linux base64 → Named Pipe JSON → 外置 Python pipe_server → 检测框回显
```

五个 2027 迁移边界（M3–M8 成果，全部 RUNTIME_USED）：

| 结构 | 文件 | runtime 消费者 |
| --- | --- | --- |
| SeasonProtocolProfile | `src/protocol/season2026.ts` | Dashboard constants、topic 解析 |
| RobotIdentity/Roster | `src/domain/robot/season2026Roster.ts` | mqtt_data store、Telemetry |
| ControlIntent | `src/domain/control/ControlIntent.ts` | RoboControl、Dashboard 发布链 |
| ControlSafetyPolicy | `src/domain/control/ControlSafetyPolicy.ts` | Dashboard 编码前强制层 |
| FieldProfile | `src/domain/field/field2026.ts` | MiniMap 图片+坐标变换 |

## 5. 模块状态

| 模块 | 状态 | 依据 |
| --- | --- | --- |
| Tauri 桌面壳/窗口生命周期 | ✅ | lib.rs 44 command；2026-09-05 实机验证窗口创建+页面往返 PASS |
| MQTT 连接/重连/批量下发 | ✅ | mqtt_client.rs 指数退避 1s→30s、64条/16ms 批量；M8.5 真实 aedes broker 回环验收 PASS（docs/mqtt-acceptance-20260909-result.json） |
| MQTT 前端解码链（Worker） | ✅ | api-shim 队列 + worker 解码 + Dashboard RAF 限流，逐行验证 |
| 键鼠控制发布链 + 失焦安全 | 🟡 TESTED / PARTIAL VERIFIED | 75Hz/QoS0/in-flight=1 合并；Alt+Tab/blur 路径、stale input 不恢复、fresh input 均已真实验收（M8.5 evidence）；**hidden/visibilityState 分支 NOT_REVERIFIED**（最小化窗口时 visibilitychange 不触发，M8.5 验收整体 exit 1 的唯一原因） |
| UDP 视频接收/组帧/解码/显示 | ✅ | M9 实测：3760 分片帧、0 错误、180.6s 连续播放、停源 7s 恢复、坏包注入存活 |
| CPU libde265 解码 | ✅ | vendored 静态编译，M9 实测 `cpu-libde265` 后端工作 |
| GPU FFmpeg 子进程解码 | 🟡 | 代码完整，依赖外部 ffmpeg.exe 路径，本轮未实测 |
| internal-ffmpeg 解码 | 🔴 | 代码完整但 feature 默认关闭 + `vendor/ffmpeg-static/` 缺失（需 scripts/build-ffmpeg-minimal.ps1 生成） |
| 本地 MQTT broker | ⚫ | local_broker.rs 三 command 均为 stub，明确注释「打包版不内嵌 broker」 |
| AI 检测桥（shm_bridge） | 🟡 | 代码完整且前后端接通，依赖外置 Python 进程与模型，未见本仓验收记录 |
| Dashboard 主页集成 | 🟡 | 视频/MQTT/HUD/面板链路真实；但兵种特殊指令全 TODO（见 §9） |
| HUD 面板/模板/图元系统 | ✅ | hud-templates store + config.rs CRUD + 拖拽注册表；HUD 编辑器三处 TODO |
| Telemetry 遥测页 | 🔴 | **纯 Mock**：initSampleRobots 随机数据 + 500ms 随机游走，零 MQTT 连接（Telemetry.vue:54-131） |
| 机器人特殊指令（部署/装配/复活/买弹/飞镖等） | 🔴 | 7 个 handler 全部 console.log + TODO（Dashboard.vue:2763-2798） |
| MqttCommandPanel 调试面板 | ✅ | 10 类指令手动发送可用；仅 debugMode 可见；**不经过 SafetyPolicy** |
| 配置持久化 | 🟡 | settings.json/XML CRUD 完整；但前端 mqttConfig 改动不持久化（重启丢失回 192.168.12.1） |
| WebRTC/TeamLink/信令 | ⚫ | 前后端均为空实现占位（规划中功能） |
| 2027 专属功能 | 🔴 | season2027/Heavy/新空中机器人/TeamLink/新场地 — 全部无实现（正确，等官方协议） |

图例：✅ 已完成（核心链路闭环且有验证证据） 🟡 基本完成/待验证 🟠 部分完成 🔴 未完成/纯占位 ⚫ 疑似废弃或有意 stub

## 6. 当前可运行状态

本轮（2026-09-17）实测：

| 检查 | 命令 | 结果 |
| --- | --- | --- |
| 单元测试 | `node_modules\.bin\vitest.cmd run` | **PASS，6 files / 64/64 tests，575ms** |
| Rust 检查 | `cargo check --locked --offline`（GNU 工具链 + D: 缓存） | **PASS，0.32s** |

近期间接证据（2026-09-05/10 完整复验，本轮未重跑）：

| 检查 | 结果 |
| --- | --- |
| `vue-tsc --noEmit` | PASS |
| `npm run build` | PASS（248 modules，~3s） |
| `npm run tauri dev` | PASS（真实窗口，Dashboard/Settings/Telemetry 页面往返，无 JS 异常） |
| MQTT 回环（aedes broker） | PASS（出站字节级验证、入站全字段深比较、断线自动重连+重订阅） |
| UDP 视频 | PASS（FFmpeg testsrc2 H.265 → Dashboard 显示，180s 连续） |

依赖情况：`node_modules` 已恢复（313 包）；Rust 走 D: 缓存离线编译；无 MSVC，必须 GNU 工具链（见 AGENTS.md 存储策略）。

## 7. Git 开发历史（恢复的时间线）

```
2026-05  上游 JNU-SHARK/SharkClient v1.0.0（e3be0ee，2026 赛季客户端）
   ↓
2026-08-16/17  M0 接管：clone、构建链打通、实机验证（此前的 C 盘 SharkClientRust 前史见 docs/project-memory-and-chat-recovery.md）
   ↓
2026-08-19  M3 协议档案（517ccd8）：SeasonProtocolProfile + season2026 冻结
   ↓          M1/M2 代码考古 + 2027 迁移设计 + ADR（6ce6615，08-23 补提交）
2026-08-23  M4 机器人名单（228cbd2）→ M5 ControlIntent（19e6ce0）→ M6 控制安全（9facecc）→ M7 失焦安全（51a6767）
   ↓
2026-08-25  M8 场地档案（baf6d37；同日 wip 分支 571abe8/db26d18 存档半成品）
   ↓  ── 8 月底～9 月初：Codex 账号异常，上下文开始不可靠 ──
2026-09-04  只读恢复审计（docs/project-recovery-audit.md，当时结论 PARTIAL）
2026-09-05  环境恢复 + 独立复验（docs/project-reverification.md 判 M0/M3–M8 VERIFIED；其中 M7 后经 2026-09-09 M8.5 验收发现 hidden/visibilityState 分支 NOT_REVERIFIED，实际为 PARTIAL）
             同日：M8.5 MQTT 回环验收启动（D:\Dev\temp\rm-mqtt-test 搭建 aedes broker）
   ↓
2026-09-09  M8.5 验收包入库（67b44c5：scripts/mqtt-acceptance + docs/mqtt-acceptance-20260909-*；Alt+Tab 全链 PASS，hidden 分支 NOT_REVERIFIED）
   ↓
2026-09-10  M9 视频传输验收（8ce8a37：scripts/video-acceptance；报告 docs/milestone9-video-transport-result.md，结论 PASS）
   ↓
2026-09-10 之后  【无任何 commit】← 上下文丢失点。M9 报告原计划的「独立 checkpoint」未执行
   ↓
2026-09-17（今天）本次恢复审计
```

## 8. 最近正在开发的内容（高可信恢复）

**高可信判断：丢失 Codex 对话前的最后工作是把 M8.5/M9 两个「真实传输验收」做完并入库，项目停在一个干净的已验证等待点上。**

证据：
1. 最后两个 commit 均为验收 harness（`67b44c5` test(mqtt) 2026-09-09 23:41、`8ce8a37` test(video) 2026-09-10 15:10），内容与 `docs/mqtt-acceptance-20260909-*`、`docs/milestone9-video-transport-result.md` 一一对应。
2. M9 报告（2026-09-10）结尾明确写着下一步是「审阅并确认本 M9 报告、验收工具与 evidence 后，再做独立 checkpoint；本轮不执行」——这个 checkpoint 至今未做。
3. `D:\Dev\temp\rm-mqtt-test\`（aedes broker 工作目录）至今保留，且今天仍在 IDE 中打开着 `broker.js`。
4. 工作区遗留 4 个未提交修改（package.json 元数据、lockfile version、Cargo.toml/mqtt-proto.json 行尾）+ 6 个未跟踪 docs（历次审计报告），均为此前审计已知项，非新功能半成品。

**未提交修改的性质**（重要）：
- `package.json`：新增 description/repository/homepage 等元数据字段——疑似某次 npm 工具操作意外写入，**非有意开发**，建议审阅后决定保留或还原。
- `package-lock.json`：root version 0.1.0→1.0.0 两处。
- `src-tauri/Cargo.toml`、`src/generated/mqtt-proto.json`：纯行尾（LF/CRLF），无内容 diff。
- 未跟踪 docs：历次审计/交接文档（project-recovery-audit、project-reverification、current-project-state-audit、handoff-codex-milestone1、assumption-inventory 旧稿、milestone8.5 验证记录），有归档价值。

**可能的下一步（按项目自身文档的规划）**：
1. 处理 M9 报告要求的「独立 checkpoint」（提交验收报告/evidence，清理 dirty 状态）。
2. M8.5 遗留的独立问题：最小化窗口时 `visibilitychange` 不触发（hidden 分支未复验）。
3. 之后进入等待状态：**官方 2027 协议发布前，backlog 明确不启动 2027 runtime 开发**（AFTER_OFFICIAL_PROTOCOL 闸门）。

## 9. 未完成工作（Known Functional Gaps）

以下为**已知功能缺口**（设计上尚未实现或留待 2027 协议后处理），**不是**账号丢失前正在做的任务。最后开发轨迹见 §8：M8.5 MQTT 验收 → M9 UDP 视频验收 → 等待 checkpoint。

生产代码 TODO 共 19 处，无 FIXME。按主题归类：

| 主题 | 位置 | 内容 |
| --- | --- | --- |
| 兵种特殊指令（最大缺口） | `Dashboard.vue:2763-2798` | 英雄部署、工程装配（开菜单/开始/取消）、步兵能量机关、无人机空中支援、飞镖发射 — 7 个 handler 全部 TODO |
| 复活指令 | `MessageWindow.vue:280,286,292` | 免费/付费/确认复活按钮无发送逻辑 |
| 远程买弹 | `Dashboard.vue:2595` | 请求发送 TODO |
| store 数据字段缺失 | `PanelWidgetContainer.vue:471,479,483` | techCoreStatus / deployModeStatus / dartTargetStatus 未入 mqtt_data.ts |
| 功率假数据 | `RobotStateManager.vue:127` | `currentPower = computed(() => 0)` |
| HUD 编辑器 | `Dashboard.vue:3311,3407,3467` | 属性编辑面板/组件编辑模式/全局图形创建 |
| 机器人类型匹配 | `Dashboard.vue:392` | selectedRobot 类型匹配 |

占位/Mock 实现（前端 api-shim.ts：545-624）：
- `sendRobotCommand` / `invokeRobot`（仅 console.log）、`getBoundaryCorners`（返 `[]`）、`parseCustomData`（返 null）、`saveTerrainData`/`loadTerrainData`、**mapConfig 五函数全空**（resources/MapConfig/USIng.xml 无消费者）、准星预设三函数空。

结构性半成品：
- Telemetry 页未接真实数据（纯模拟随机游走）。
- `ControlSafetyPolicy` 的 `transportConnected` 传入但决策不使用（实际由 publish 层未连接丢弃兜底，接口语义误导）。
- `dashboard.globalState` 聚合对象整个无消费者（死层）。
- `mqtt.onLocalBrokerStatus` 前端注册了监听，但 api-shim 是 noop（local broker 事件到不了前端）。

## 10. 已发现问题（Bug/风险/技术债）

### P0 级（会实际出错）
1. **前端调用了不存在的 Tauri command**：`api-shim.ts:580 invoke('get_robot_config_by_name')` — Rust 端无此命令（lib.rs 未注册），调用必报 unknown command。
2. **release 闪退风险**：`Cargo.toml` panic=abort，而 `video_decoder.rs:240,284`（SmartDecoder/NativeDecoder 创建）与 `:177`（to_jpeg）用 `expect` — 一次解码失败整客户端闪退。
3. **ffmpeg 子进程可挂死 worker**：gpu.rs `decode_to_yuv` 同步 `stdin.write_all` 无写超时；ffmpeg 卡死 → h265 worker 无限阻塞 → `H265Worker.stop` 的 join 跟着挂死接收循环收尾。

### P1 级（功能/一致性缺陷）
4. MQTT 断线状态粒度粗：raw `reconnecting` 被压成 `disconnected` 上报 UI。
5. mqttConfig 不持久化（重启回默认 `mqtt://192.168.12.1:3333`）。
6. worker decode 失败默认无主线程日志。
7. `globalState.mqttStatus` 死字段 + `setMqttStatus` 无调用者；`globalState` 整层冗余。
8. MqttCommandPanel 调试指令路径**绕过 SafetyPolicy**（debug 工具，接受但需知晓）。
9. H.264 帧识别后直接丢弃（无解码后端）；`get_decode_capabilities` 只报 h265/mjpeg。
10. output_codec 硬编码 "mjpeg"（udp_bridge.rs:299）造成 6 处死代码分支（h265 IPC 直通链路不可达、接收循环级 decoder 残留）。
11. ~~M7 hidden 分支（最小化窗口）始终未复验~~ —— 已复验收口（2026-09-19，见 docs/recovery-baseline.md「M7 复验记录」）：最小化在本平台（WebView2/Tauri）只触发可信 blur、不触发 visibilitychange，属旧验收前提错误；安全不变量经 blur 路径实机闭环，M7 = VERIFIED。
12. UDP `SO_REUSEADDR`（Windows UDP 上允许跨进程静默双绑）；进程退出即 `std::process::exit(0)`，Python AI 子进程可能残留。

### P2 级（架构债/安全）
13. 协议四道闸门漂移风险：topic 末段=消息名、生成 JSON、TS 映射、store switch 必须同步（docs 定性 CRITICAL R5）。
14. 赛季模型硬编码：`<100` 红蓝、七兵种散布在 proto/store/UI 多层（2027 Heavy 合并的主要改造点）。
15. `dashboard_config_save/load/delete` 文件名未消毒（hud_/graphic_ 已防，防护不一致；含 `..\` 可越目录）。
16. MJPEG 服务器 `Access-Control-Allow-Origin: *`（仅 127.0.0.1 随机端口，低风险）。
17. `FramePool::acquire` 的 unsafe set_len 依赖「完整帧才 finalize」不变量；`unsafe impl Send for SmartDecoder` 依赖单 worker 前提。
18. GNU 工具链 windres 对非 ASCII 路径失败（历史踩坑，仓库路径已是 ASCII）。

## 11. 下一步开发建议

**P0（恢复后的第一步，先做）**
1. 决定 M9 checkpoint：提交 6 份未跟踪审计 docs + 处理 package.json 意外元数据（还原或确认），把仓库带回 clean 状态。
2. 修 P0 三项：`get_robot_config_by_name`（补 Rust command 或改前端调用）、解码路径 expect→优雅降级、gpu.rs stdin 写超时。
3. 修复/确认 M7 hidden 分支（最小化时 visibilitychange 不触发）——这是 M8.5 验收唯一未闭环项。

**P1（近期）**
4. 补齐比赛必需命令链：复活、远程买弹、兵种特殊指令（需对照官方 2026 协议语义，编码框架已就绪，照 KeyboardMouseControl 模式扩展）。
5. Telemetry 接真实 MQTT 数据（roster/坐标已就位，替换 initSampleRobots）。
6. mqttConfig 持久化 + globalState 死层清理 + 断线状态粒度。
7. 验收 GPU 解码后端与 AI 管道（代码在但无本仓验收证据）。

**P2（后续/等协议）**
8. 官方 2027 协议发布后：按 docs/2027-backlog.md 的 AFTER_OFFICIAL_PROTOCOL 清单推进（season2027 adapter、Heavy、新空中机器人、新场地）——**协议发布前禁止猜测实现**。
9. 死代码清理（udp_bridge h265 直通分支、api-shim 空 mock）、UDP 低延迟计划阶段 2/4 需先决策（与当前强制 MJPEG 现状冲突）。

## 12. 关键代码索引

| 功能 | 文件 | 类/函数（行号） |
| --- | --- | --- |
| 应用启动 | src/main.ts | bootstrap (31) |
| 页面切换 | src/App.vue | selectTab (96) |
| MQTT 连接 | src-tauri/src/mqtt_client.rs | mqtt_connect (182)、事件循环 (238-364) |
| MQTT 批量下发 | 同上 | emit_mqtt_message_batch、64条/16ms (14-15) |
| 前端消息队列 | src/api-shim.ts | createMqttMessageQueue (357) |
| protobuf 解码 | src/mqtt/mqttPayloadDecoder.ts | decodeMqttEventPayload (73) |
| topic→类型 | src/utils/mqtt_protocol.ts | parseTopicType (610)、convertProtobufData (720) |
| 赛场数据分发 | src/store/modules/mqtt_data.ts | handleMessage (1138) |
| 键鼠采集 | src/components/RoboControl.vue | 75Hz emit (122-142) |
| 控制安全 | src/domain/control/ControlSafetyPolicy.ts | applyControlSafetyPolicy (14) |
| 控制发布 | src/views/Dashboard.vue | handleRoboControlIntent (2743)、publishKeyboardMouseControl (2657)、approveAndEncode (631) |
| protobuf 编码 | src/api-shim.ts | encodeKeyboardMouseControlPayload (236) |
| UDP 启动 | src-tauri/src/udp_bridge.rs | udp_stream_start (224)、分片解析 (654) |
| 组帧 | src-tauri/src/udp_bridge/assembly.rs | FrameAssembly::write_fragment (84) |
| 解码调度 | src-tauri/src/video_decoder.rs | SmartDecoder::new (240)、decode_to_yuv |
| MJPEG 服务器 | src-tauri/src/udp_bridge/mjpeg.rs | MjpegStreamServer::start (100) |
| 协议档案 | src/protocol/season2026.ts | season2026 (88) |
| 机器人名单 | src/domain/robot/season2026Roster.ts | — |
| 场地坐标 | src/domain/field/field2026.ts | worldToField2026Screen (18) |
| AI 检测 | src-tauri/src/shm_bridge.rs | shm_detect_latest_mjpeg (873) |
| 配置读写 | src-tauri/src/config.rs | get_setting (178)/save_setting (194) |
| 验收复现 | scripts/mqtt-acceptance/、scripts/video-acceptance/ | README.md 含步骤 |

## 13. 给未来 Coding Agent 的上下文（必读）

**项目是什么**：逐曦战队 RoboMaster 2027 自定义客户端（Tauri 2 = Rust + Vue3），fork 自 JNU-SHARK/SharkClient 2026。比赛数据走 MQTT（protobuf，26 topics），视频走 UDP（H.265 分片→libde265 解码→MJPEG→`<img>`），键鼠控制 75Hz 上行带失焦安全。

**做到哪了**：`season-2027` 分支 = 已验证的 2026 基线 + 5 个架构边界（protocol/roster/ControlIntent/SafetyPolicy/FieldProfile，全部 runtime 使用中，64 个 characterization 测试锁定行为）。**M0、M3–M6、M8、M8.5、M9 已完成相应验证（含真实 MQTT 回环与 UDP 视频验收，evidence 在 docs/ 与 scripts/）；M7 的 Alt+Tab 路径已验证，但 hidden/visibilityState 仍为 NOT_REVERIFIED（TESTED / PARTIAL VERIFIED）。** M1/M2 为文档/设计成果。**2027 专属功能 0%，且按规划被 WAIT_PROTOCOL 闸门有意挡住。**

**最后在做什么**：2026-09-10 完成 M9 视频验收（8ce8a37）后中断；遗留一个未执行的「独立 checkpoint」（提交验收文档、清理 dirty）。

**不能随便改**：
- `UDP-MQTT Server/proto/messages.proto` 与 `src/generated/mqtt-proto.json`：冻结基线。
- 2027 协议相关：官方资料发布前禁止猜测实现（ADR-002/003/004 + 2027-change-boundary.md）。
- `season2026.ts`/roster/field2026：单一所有权，改动需同步测试。
- 存储策略：任何 >500MB 产物必须落 D:（详见 AGENTS.md，最高优先级）。
- GPL-3.0 attribution。

**构建/验证方法**：GNU 工具链环境变量见 AGENTS.md；`node_modules\.bin\vitest.cmd run`（64 测试）、`vue-tsc.cmd --noEmit`、`npm run build`、`cargo check --locked --offline --manifest-path src-tauri\Cargo.toml`。任何改动后这四项必须全绿。

**下一步**：见本报告 §11（P0：checkpoint + 三个 P0 bug + M7 hidden 分支）。
