# RoboMaster 自定义客户端项目恢复审计

审计日期：2026-09-04  
审计性质：只读恢复审计；除本报告外未修改源码、测试、依赖、协议或 Git 历史。

# 一句话结论

项目停在“2026 客户端仍为默认运行基线，M3–M8 的兼容架构已真实接入 runtime，但 2027 专属功能尚未开始”的阶段；本地 Git 与 GitHub 同步，Rust 当前可检查通过，但因 `node_modules` 已不存在，本轮无法重跑前端测试、构建、Tauri 与失焦/地图实机验证，所以整体审计结论为 **PARTIAL**。

# 当前 Git 状态

- Primary Workspace：`D:\Users\Desktop\rm-client-lab`
- 这是三个历史候选路径中唯一仍存在且包含目标 Git 仓库的目录。
- 不存在：`D:\Users\Desktop\所有\My 开源\rm-client-lab`
- 不存在：`D:\Dev\robomaster\rm-client-lab`
- 不存在：`D:\rm-lab-copy`
- Remote：`origin = https://github.com/Rain-dust/rm-client-lab.git`
- Upstream：`upstream = https://github.com/JNU-SHARK/SharkClient.git`
- Tag：无。
- Stash：无。
- 本轮未 merge、pull、reset、rebase、clean 或 push。

# 当前主分支

`season-2027`，跟踪 `origin/season-2027`。

仓库同时存在：

- `main`：`e3be0ee`，跟踪 `upstream/main`。
- `wip/milestone-8-field-profile`：`db26d18`，跟踪同名 origin 分支。

# 当前 HEAD

`baf6d372b6b70a2ed46deba70662bd6a1446ba4a`  
提交：`refactor(field): centralize 2026 field profile`  
提交时间：2026-08-25 17:45:32 +08:00。

# GitHub 同步状态

首次直连 `git fetch origin --prune` 收到 `Empty reply from server`。按历史配置只对单次命令使用 `http://127.0.0.1:10808` 后 fetch 成功，没有修改全局代理。

- `season-2027...origin/season-2027`：ahead 0 / behind 0，**SYNCED**。
- `wip/milestone-8-field-profile...origin/wip/milestone-8-field-profile`：ahead 0 / behind 0，**SYNCED**。
- 当前没有未 push commit。
- fetch 后 origin 只发现 `season-2027` 与 `wip/milestone-8-field-profile` 两条相关远程分支；没有只存在远程、尚未纳入本地的相关分支。
- `main` 对应的是 `upstream/main`，不是 origin 分支；本地 `main` 与上游基线均为 `e3be0ee`。

# Milestone 恢复时间线

| Milestone | 可恢复的时间/提交 | 本轮判定 | 核心事实 |
| --- | --- | --- | --- |
| M0 Baseline Runtime | 上游 `e3be0ee`；文档记录 2026-08-17 runtime | **BLOCKED** | 2026 SharkClient 基线源码完整，当前 Rust check 通过；但前端依赖缺失，无法重新验证完整 baseline runtime。 |
| M1 2026 Codebase Archaeology | 文档产物后由 `6ce6615` 纳入；另有 2026-08-19 的旧未跟踪稿 | **VERIFIED** | 架构图、数据流、控制链、假设清单和风险锚点实际存在，并能与当前源码互相印证。 |
| M2 2027 Migration Design | `6ce6615` | **VERIFIED** | 设计、ADR、backlog、迁移矩阵存在；它是设计里程碑，本来就不应实现 2027 runtime。 |
| M3 Season Protocol Profile | `517ccd8`（2026-08-19） | **BLOCKED** | Profile 已进入 Dashboard 和 topic 解析 runtime；本轮测试/前端构建因依赖缺失无法重跑。 |
| M4 Robot Identity / Roster | `228cbd2`（2026-08-23） | **BLOCKED** | Roster 已进入 MQTT store 和 Telemetry；当前自动化验证被环境阻断。 |
| M5 ControlIntent | `19e6ce0`（2026-08-23） | **BLOCKED** | 键鼠→Intent→2026 encoder→Dashboard publisher 的真实链路存在；当前测试/运行无法重跑。 |
| M6 ControlSafetyPolicy | `9facecc`（2026-08-23） | **BLOCKED** | Policy 位于 Intent 与编码/发布之间，不是 dead abstraction；当前验证被环境阻断。 |
| M7 Focus Loss Safety | `51a6767`（2026-08-23） | **BLOCKED** | blur/focus/visibility runtime 处理与强制 neutral 队列存在；本轮无法做要求的真实 Alt+Tab 测试。 |
| M8 Field Profile Foundation | WIP `571abe8` → `db26d18`；主线等价提交 `baf6d37` | **BLOCKED** | `field2026` 已接入 MiniMap；本轮无法启动 UI 目视验证。 |
| M9+ | 无提交 | **NOT_PRESENT** | 只有规划文档和旧依赖名，不存在任何 2027 专属 runtime 实现。 |

说明：M0、M3–M8 的 `BLOCKED` 不表示静态代码证据失败，而是严格遵守本项目证据等级：本轮环境无法完成其必须的当前测试或实机 runtime 验证，不能把旧文档中的 PASS 直接升级为本次 VERIFIED/TESTED。

# 每个 Milestone 的证据

## M0 — Baseline Runtime

- `main`、`upstream/main` 都指向开源基线 `e3be0ee`。
- 2026 Dashboard、Settings、Telemetry、MQTT、UDP、视频、Tauri/Rust 代码仍在仓库中。
- 本轮 `cargo check --manifest-path src-tauri/Cargo.toml` 在明确设置 GNU toolchain、`CFLAGS/CXXFLAGS=-g0` 和 D: target 后 PASS。
- `docs/upstream-baseline.md` 与 `docs/local-setup.md` 声称 2026-08-17 做过 Tauri/UI/稳定性验证；这是历史证据，不是本轮实测。
- 当前缺少 Node 依赖，因此本轮 M0 为 BLOCKED。

## M1 — Codebase Archaeology

- `docs/codebase-map.md`、`docs/dataflow-map.md`、`docs/control-path.md`、`docs/2026-assumption-inventory.md`、`docs/baseline-risks.md` 等均真实存在。
- 本轮抽查 MQTT、robot、control、field 的源码调用关系，与这些文档的主要链路一致。
- 旧的未跟踪 `docs/assumption-inventory.md` 是更长的历史工作稿，不等同于当前跟踪文件；不能静默覆盖或删除。

## M2 — 2027 Migration Design

- `docs/milestone2-migration-design.md`、`docs/proposed-architecture.md`、ADR-002/003/004、迁移矩阵与 backlog 均存在。
- 设计明确要求 2026/2027 并存、未知协议不猜、TeamLink 等待协议、Field 先包住 2026 常量。
- 这是规划成果，不应按“没有 2027 代码”判失败。

## M3 — Protocol Boundary

- `src/protocol/SeasonProtocolProfile.ts` 与 `src/protocol/season2026.ts` 存在。
- `src/components/Dashboard/constants.ts` 的 MQTT broker、port、26 topics、UDP host/port 均直接读取 `season2026`。
- `src/utils/mqtt_protocol.ts` 的 `parseTopicType()` 直接使用 `SEASON_2026_MESSAGE_TYPE_BY_NAME`。
- 旧 constants/parser 仍作为兼容入口，并未绕过 profile 再维护另一套 MQTT/UDP 默认值。
- 分类：`SeasonProtocolProfile = RUNTIME_USED`。
- 限制：只抽取了 profile 和映射；完整 `SeasonProtocolAdapter`、runtime season selection、normalized store adapter 尚未实现。

## M4 — Robot Model

- `RobotIdentity.ts` 定义 team、role、slot、displayId；`season2026Roster.ts` 集中定义红 1–7、蓝 101–107。
- Hero 1/101、Engineer 2/102、Drone 6/106 等角色由集中 roster 定义。
- `mqtt_data.ts` 使用集中 helper 做 team 和 health-index 映射。
- `Telemetry.vue` 使用 `season2026TelemetryRoster` 生成其演示 roster。
- 分类：`RobotIdentity = RUNTIME_USED`。
- 限制：这仍是固定 2026 roster；Telemetry 仍含模拟状态，不是 2027 dynamic roster/capability model。

## M5 — ControlIntent

真实 runtime 链为：

`RoboControl.vue 键盘/鼠标事件` → `keyboardMouseInputToControlIntent()` → `ControlIntent` → `Dashboard.handleRoboControlIntent()` → `applyControlSafetyPolicy()` → `controlIntentToSeason2026Payload()` → `publishKeyboardMouseControl()` → `api-shim` protobuf 编码 → Tauri MQTT publish。

- `ControlIntent` 是组件 emit 的真实类型，不是 test-only DTO。
- 2026 bit mapping 已从 Vue 组件移入 `keyboardMouseControl.ts`。
- 分类：`ControlIntent = RUNTIME_USED`。

## M6 — ControlSafetyPolicy

- `Dashboard.vue:631` 附近在编码前调用 `applyControlSafetyPolicy()`。
- SafetyContext 当前真实 signal 只有：MQTT transport connected、document focus、document visibility。
- transport disconnected 当前只进入 context，不会自动 neutral；实际 publish 层仍负责断线丢弃。
- Policy 没有 freshness、authority、device health、exit handshake 或 disconnect neutralization。
- 分类：`ControlSafetyPolicy = RUNTIME_USED`，但只是有限安全边界，不是完整控制安全系统。

## M7 — Focus Safety

- `RoboControl.vue` 注册 `window blur`、`window focus` 与 `document visibilitychange`。
- 信任条件为 `document.hasFocus() && document.visibilityState === 'visible'`。
- 进入不可信状态时清除 keys、三个鼠标按钮、移动/滚轮累积、最后指针位置，然后 emit canonical neutral。
- 恢复焦点只恢复输入信任，不重建旧按键；repeat keydown 和 `mousemove.buttons` 有防 stale 处理。
- `Dashboard.vue` 对 neutralized 结果清空普通/强制 pending slot，并走 forced publish。
- 静态链路满足预期，但本轮没有真实 Tauri Alt+Tab 观察，故不能判 VERIFIED。

## M8 — Field Profile

- `FieldProfile.ts`、`field2026.ts` 存在；值为 `/Map.png`、28 m × 15 m。
- `MiniMap.vue` 的默认图片与 world→screen 变换均委托给 `field2026`。
- `resources/HUDPanel/MiniMap.xml` 不再给 MiniMap 提供第二个运行时图片覆盖，仅注释仍提到 Map.png/28:15。
- `public/Map.png`、`resources/Map.png` 与现存旧 `dist/Map.png` 的 SHA-256 均为 `aacfa09b256c1524969bd0a529dae8979030d88553b6b9615cd79f22e0495eb7`。
- MiniMap runtime 内没有残留 28/15/转换公式的重复所有权。
- `Telemetry.vue` 仍单独硬编码 `/Map.png` 并使用自身模拟坐标，这是文档明确排除在 M8 之外的遗留边界。
- 分类：`FieldProfile = RUNTIME_USED`。

# 当前真实架构

```text
2026 MQTT profile/constants
        ↓
Rust MQTT transport → Tauri events → frontend decoder/topic mapping → Pinia store → Dashboard/Telemetry

Keyboard/Mouse → ControlIntent → Focus/Visibility SafetyPolicy
               → 2026 keyboard/mouse encoder → MQTT publisher

field2026 profile → MiniMap image + world-to-screen projection
season2026 roster → MQTT store identity mapping + Telemetry demo roster
```

五个要求检查的核心结构均为 `RUNTIME_USED`：

| 结构 | 分类 | 主要 runtime consumer |
| --- | --- | --- |
| SeasonProtocolProfile | RUNTIME_USED | Dashboard constants、MQTT topic parser |
| RobotIdentity | RUNTIME_USED | 2026 roster、MQTT store、Telemetry |
| ControlIntent | RUNTIME_USED | RoboControl、Dashboard publisher |
| ControlSafetyPolicy | RUNTIME_USED | Dashboard 编码/发布前置层 |
| FieldProfile | RUNTIME_USED | Dashboard MiniMap |

# 当前真实功能

## A. 原 SharkClient 2026 能力

- Tauri 桌面壳、Dashboard/Settings/Telemetry 页面。
- MQTT 收发与 protobuf 前端解码链。
- UDP 视频接收、组帧与多种解码相关代码。
- HUD、机器人状态、遥测演示、配置资源与 AI 外部服务入口。
- 这些能力的“当前整机可运行性”本轮没有完全重验。

## B. 后来真正改过的基础架构

- 2026 protocol profile。
- 2026 robot identity/roster。
- ControlIntent 与 2026 encoder 分层。
- ControlSafetyPolicy 插入真实发布链。
- 2026 FieldProfile 插入真实 MiniMap 链。

## C. 已新增的真实行为

- M7 的失焦/隐藏页面控制 neutralization 是唯一明确新增的 runtime 行为。
- M3、M4、M5、M6、M8 主要是保持 2026 行为不变的架构抽取。

## D. 2027 专属功能

**无已实现项。** 当前分支名字叫 `season-2027`，不代表已经实现 2027 协议或比赛功能。

## E. 尚未完成或尚未验证

- 完整 season adapter、2027 profile/schema 与 runtime season selection。
- dynamic roster/capability model。
- 完整 command gateway、freshness、authority、device/disconnect/app-exit safety。
- TeamLink、2027 controller、2027 field model。
- 本轮当前前端测试、build、Tauri、focus 与 MiniMap 实机验证。

# 尚未完成的 2027 功能

源码和 Rust runtime 中未发现以下实现：

- TeamLink / client-to-client LAN transport。
- `season2027` 或 2027 protobuf/profile/adapter。
- Heavy / HeavyRobot 角色与能力。
- 2027 空中机器人机制。
- custom controller、Gamepad、WebHID 输入适配器。
- Tunnel、High Ground、2027 zones/landmarks/map resource。
- 2027 正式裁判系统端到端集成。

这些名称只出现在设计、backlog、ADR 或等待协议的说明中。`package.json` 的 `simple-peer` 是开源基线 WebRTC/视频相关依赖线索，源码没有把它实现成 TeamLink，不能据此声称已有 peer/LAN 功能。

# 测试结果

## 测试体系盘点

- `package.json` 唯一正式 test script：`npm run test:protocol`。
- 仓库共有 6 个 `*.spec.ts` 测试文件。
- 按当前源码中的普通用例与参数化用例展开，共 64 个预期 test case：protocol 6、robot 4、ControlIntent/键鼠 24、ControlSafetyPolicy 12、focus safety 9、field 9。

## 本轮执行结果

| 项目 | 结果 | 事实 |
| --- | --- | --- |
| Storage preflight | PASS | C: 23.76 GB、D: 235.38 GB；Cargo/npm cache 均在 D:。 |
| `npm run test:protocol` | BLOCKED_BY_ENVIRONMENT | `vitest` 命令不存在。 |
| `npx --no-install vitest run` | BLOCKED_BY_ENVIRONMENT | 本地包不存在；按约束未下载安装。 |
| `npx --no-install vue-tsc --noEmit` | BLOCKED_BY_ENVIRONMENT | 本地包不存在；按约束未下载安装。 |
| `npm run build` | BLOCKED_BY_ENVIRONMENT | prebuild 找不到 `protobufjs`，尚未进入 Vite 编译。 |
| `cargo check --manifest-path src-tauri/Cargo.toml` | PASS | GNU `stable-x86_64-pc-windows-gnu` + `-g0`，6.86 s。 |

第一次 cargo check 因环境变量设置语法未实际切换工具链，错误使用 MSVC host 并报 `link.exe not found`；纠正为本项目规定的 GNU toolchain 后立即 PASS。它是环境调用错误，不是仓库 Rust 代码失败。

本轮没有安装依赖，也没有为了通过测试修改任何文件。

# Tauri 运行结果

- `npm run tauri dev`：**BLOCKED_BY_ENVIRONMENT**，本地 `tauri` CLI 包不存在。
- 当前 D: Cargo target 中有一个 2026-08-25 17:30 的旧 `SharkClientRustVersion.exe`，它早于当前 M8 HEAD，不可拿来证明当前代码 runtime PASS，因此未把它计作本轮验证。
- Window Created、Dashboard、Settings、Telemetry、页面往返：本轮 **NOT_VERIFIED_RUNTIME**。
- Focus safety Alt+Tab 链：本轮 **NOT_VERIFIED_RUNTIME**。
- Field/MiniMap 可见性与像素表现：本轮 **NOT_VERIFIED_RUNTIME**。
- 历史 result 文档记录这些项目曾 PASS，但本次审计不把文档陈述当作当前运行事实。

# 已知风险

1. `node_modules` 已缺失，前端的 64 个测试、类型检查、构建和 Tauri smoke 当前都不可复现。
2. M7 只保证本地 WebView 状态进入 neutral/publish 队列；未证明端到端“机器人执行 neutral”的延迟或可靠性。
3. SafetyPolicy 不处理 MQTT 断开、输入 freshness、controller health、authority 与 app exit；不能把 M6/M7理解成完整比赛安全系统。
4. 2027 正式协议、机器人 roster/capability、地图和 controller contract 均未实现；现在仍是 2026 客户端。
5. `Telemetry.vue` 仍是模拟/独立坐标原型，并未完全纳入 FieldProfile 与真实 dynamic roster。

# 当前 Dirty Files

审计开始前已有：

| 文件 | 分类 | 证据/处理 |
| --- | --- | --- |
| `package-lock.json` | UNKNOWN / ROOT_METADATA_ONLY | 仅 root package version `0.1.0 → 1.0.0` 两处；未判断归属，未修改。 |
| `src-tauri/Cargo.toml` | LINE_ENDING_ONLY | Git 报 modified，但普通 diff、忽略行尾/空白 diff 均无内容；未修改。 |
| `src/generated/mqtt-proto.json` | LINE_ENDING_ONLY / FROZEN | Git 报 modified，但无内容 diff；冻结协议文件未修改。 |
| `docs/assumption-inventory.md` | KNOWN_OLD_DIRTY / UNKNOWN OWNERSHIP | 2026-08-19 未跟踪旧工作稿，与跟踪的 `2026-assumption-inventory.md` 并不相同；保留。 |
| `docs/handoff-codex-milestone1.md` | TEMPORARY OLD HANDOFF | 2026-08-19 未跟踪交接任务书；保留。 |

本报告 `docs/project-recovery-audit.md` 是本轮唯一新增文件。没有 staged change。

# 不受本轮证据支持的旧结论

以下不是已证明为“虚假”，而是**当前无法复验**：

- `docs/local-setup.md` 中“当前环境 npm install/前端 build/Tauri 全链可用”的现时性；今天 `node_modules` 已不存在。
- M0、M3–M8 result 文档中的历史 Tauri 页面 smoke、精确控制帧频率、Alt+Tab 行为、MiniMap 像素零差异等运行结论。
- M8 文档所依赖的 ASCII repo 副本今天已不存在；当前主路径本身是 ASCII 路径，因此旧 windres 中文路径问题不是本次直接阻塞原因。

# 进度估算

这些百分比表示不同维度，不能相加：

| 维度 | 估算 | 依据 |
| --- | ---: | --- |
| 开源项目接管程度 | 85% | 架构/链路文档较完整，Git 基线清楚；但当前整机 runtime 无法重验。 |
| 2026 baseline 整理程度 | 90% | M3–M8 已把关键协议、roster、control、field 假设集中并接入 runtime；仍有 Telemetry 与更完整 adapter/gateway 边界未收口。 |
| 2027-compatible 架构准备程度 | 45% | 已有五个小边界和迁移设计，但 season adapter、dynamic roster/capability、CommandGateway、TeamLink 边界代码尚未落地。 |
| 2027 实际功能实现程度 | 0% | 未发现任何可运行的 2027 protocol、Heavy、aerial、controller、TeamLink 或 field 功能。 |
| 比赛可用程度 | 20% | 有 2026 客户端基线与局部安全行为，但当前构建/runtime 未复验，且 2027 正式链路完全缺失。 |

# 下一步建议

**只做一次“现有环境恢复与验证”里程碑：在已确认位于 D: 的 npm cache/仓库中恢复 lockfile 对应依赖，然后不改源码地重跑全部 64 tests、vue-tsc、production build、Tauri 页面 smoke、Alt+Tab focus safety 与 MiniMap 目视检查；只有这一步全绿后，才决定是否进入任何新 Milestone。**

