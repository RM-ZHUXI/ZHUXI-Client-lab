# RoboMaster 环境恢复与独立复验

复验日期：2026-09-05（Asia/Shanghai）  
结果：**COMPLETE**  
范围：恢复既有 lockfile 依赖，独立复验 M0、M3–M8。未开发新功能，未开始 M9。

本报告补充并更新 `docs/project-recovery-audit.md` 中截至 2026-09-04 的环境阻塞结论；旧报告保留为历史记录。下述 VERIFIED 只针对各里程碑原定范围，不代表已完成 2027 功能或机器人实机端到端验证。

## 1. 仓库身份与 Git 状态

| 项目 | 本次确认 |
| --- | --- |
| Path | `D:\Users\Desktop\rm-client-lab`，存在 `.git`，纯 ASCII 路径 |
| Branch | `season-2027` |
| HEAD | `baf6d372b6b70a2ed46deba70662bd6a1446ba4a` |
| HEAD 提交 | `refactor(field): centralize 2026 field profile` |
| origin | `https://github.com/Rain-dust/rm-client-lab.git` |
| upstream | `https://github.com/JNU-SHARK/SharkClient.git` |
| origin sync | **SYNCED**，ahead 0 / behind 0 |

安装前已核对路径、remote、branch、完整 HEAD，全部符合任务要求。通过单次 `git -c http.proxy=http://127.0.0.1:10808 fetch origin` 更新远程信息后比较，结果为 0/0。未修改全局代理，未 push、merge、rebase、reset 或创建副本。

## 2. 存储检查与依赖恢复

完整读取 `AGENTS.md`、`docs/storage-policy.md`、`scripts/storage-preflight.ps1` 和 `docs/local-setup.md`，安装前后都运行了现有存储预检。

| 项目 | 安装/构建前 | 复验结束 |
| --- | --- | --- |
| C: 剩余空间 | 21.58 GB | 21.57 GB |
| D: 剩余空间 | 235.46 GB | 235.52 GB |
| CARGO_HOME | `D:\Dev\caches\cargo` | 相同 |
| CARGO_TARGET_DIR | `D:\Dev\caches\cargo-target` | 相同 |
| npm cache | `D:\Dev\caches\npm` | 相同 |
| TEMP / TMP（执行会话） | `D:\Users\Temp` | 相同 |
| node_modules | 未恢复 | 已恢复，预检统计约 0.17 GB |

磁盘剩余量是两个时点的读数，可能包含其他进程活动；未进行磁盘清理。Tauri 的 WebView 用户数据实际位于 `D:\Dev\caches\cargo-target\debug\Cache\WebView\EBWebView`。

项目使用 npm、lockfileVersion 3；当前 `package.json` 与 lockfile root 均为 1.0.0，dependencies 和 devDependencies 声明完全一致。使用现有的工作区 lockfile，保留其中审计前已经存在的 root version 元数据变化。

实际恢复命令：

```text
npm ci --cache D:\Dev\caches\npm --no-audit --no-fund
```

结果：**PASS，exit 0，added 313 packages in 4m**。没有运行 upgrade/update，也没有修改 lockfile；未全局安装 Tauri CLI。

恢复后的部分本地包版本：Vitest 3.2.4、vue-tsc 2.2.12、Tauri CLI 2.10.1、Vite 6.4.2、Vue 3.5.32。这些是现有 lockfile 的解析版本，并非本次升级结果。

## 3. 实际命令与自动化结果

`package.json` 没有通用 `test` 或 `typecheck` script；正式测试 script 为 `test:protocol`，只覆盖协议测试。因此本次使用已恢复的项目本地 Vitest 直接运行所有现有测试。`build` 为 `vite build`，会先运行既有的 protobuf 生成脚本；`tauri` 为项目本地 `tauri` CLI。

| 检查 | 实际命令 | 结果 |
| --- | --- | --- |
| 全部单元测试 | `node_modules\.bin\vitest.cmd run` | **PASS，exit 0** |
| Typecheck | `node_modules\.bin\vue-tsc.cmd --noEmit` | **PASS，exit 0**，无诊断输出 |
| 前端构建 | `npm run build` | **PASS，exit 0**，248 modules，3.02 s |
| Rust check | `cargo check --locked --offline --manifest-path src-tauri\Cargo.toml` | **PASS，exit 0**，0.88 s |
| 标准桌面启动 | `npm run tauri dev` | **PASS**，真实窗口创建并渲染 |

测试实跑结果：**6 files，64 tests，64 passed，0 failed，0 skipped**。

| 测试文件 | 通过 |
| --- | ---: |
| `src/protocol/__tests__/season2026.spec.ts` | 6 |
| `src/domain/robot/__tests__/season2026Roster.spec.ts` | 4 |
| `src/domain/control/__tests__/keyboardMouseControl.spec.ts` | 24 |
| `src/domain/control/__tests__/ControlSafetyPolicy.spec.ts` | 12 |
| `src/domain/control/__tests__/focusLossSafety.spec.ts` | 9 |
| `src/domain/field/__tests__/field2026.spec.ts` | 9 |

前端 build 无错误、无 warning；prebuild 输出 Generated 37 messages。虽然现有 prebuild/predev 脚本会重新写生成文件，但生成后的 `src/generated/mqtt-proto.json` 与本次开始时 **SHA-256 完全相同**，没有协议内容变化。

Rust/Tauri 会话明确使用：

```text
CARGO_HOME=D:\Dev\caches\cargo
CARGO_TARGET_DIR=D:\Dev\caches\cargo-target
RUSTUP_TOOLCHAIN=stable-x86_64-pc-windows-gnu
CFLAGS=-g0
CXXFLAGS=-g0
TAURI_DEV_HOST=127.0.0.1
TEMP/TMP=D:\Users\Temp
```

## 4. Tauri 真实运行验证

本次运行的是当前源码编译得到的 `D:\Dev\caches\cargo-target\debug\SharkClientRustVersion.exe`，不是沿用旧可执行文件，也不是仅在独立浏览器里打开 Vite。

第一轮通过 `npm run tauri dev` 启动，52.73 s 完成编译；真实窗口约从 14:02:42 运行到 14:05:17（约 2 分 35 秒）。确认 Dashboard 已渲染后正常关闭，CLI exit 0。

为观测 WebView，第二轮调用同一个项目本地 CLI，沿用原窗口配置，仅通过 `dev --config <内联 JSON>` 增加 `additionalBrowserArgs: --remote-debugging-port=9222`。配置对象只在启动参数中存在，没有编辑或新增 Tauri 配置文件。第二轮编译 33.73 s，约从 14:06:22 运行到 14:19:44（约 13 分 22 秒），正常关闭，CLI exit 0。

桌面技能能枚举和激活真实窗口、发送 Alt+Tab、读取窗口文本，但本机 Windows.Graphics.Capture 报 `SetIsBorderRequired ... 0x80004002`，基于几何的鼠标点击也不可用。因此页面 smoke 通过真实 Tauri WebView 内的现有页签 DOM click handler 执行，视觉检查使用同一个 WebView 的 CDP 截图；真实 OS 焦点切换仍由桌面输入完成。

| 实际检查 | 结果与证据 |
| --- | --- |
| Window Created | PASS，原生窗口标题 SharkClientRustVersion；WebView 标题 Shark Client；`window.__TAURI_INTERNALS__` 存在 |
| Dashboard opens | PASS，实际截图可见 HUD、控制模式、状态及小地图 |
| Settings opens | PASS，DOM 当前页面 Settings，实际截图可见系统设置、外置 AI 服务、窗口设置 |
| Telemetry opens | PASS，DOM 当前页面 Telemetry，实际截图及文本显示双方各 6 个机器人标签 |
| Returns to Dashboard | PASS，页面恢复 Dashboard，HUD 和 MiniMap 仍在 |
| Startup crash / Rust panic | 本次两轮均未观察到；进程持续响应，最终正常退出 |
| JavaScript uncaught exception | 观测会话 `Runtime.exceptionThrown` 为 0 |

本次未提供真实 broker 或 UDP 视频流。实际 MQTT 自动连接等待 broker acknowledgement 超时，随后状态为 `error`；日志包含一次对应连接错误和节流后的未连接警告。该现象符合无 broker 基线，不计为应用启动失败。

额外记录：GNU 链接时出现 `corrupt .drectve at end of def file`，构建继续成功；两轮正常关闭时 WebView 输出 `Failed to unregister class Chrome_WidgetWin_0. Error = 1412`，CLI 仍 exit 0。这些日志已记录，没有修改代码消除它们。

## 5. M3–M8 独立复验证据

### M3：SeasonProtocolProfile — VERIFIED

源码引用、6 个协议测试和当前 runtime 配置一致：

- `src/components/Dashboard/constants.ts:62`、`:86` 读取 `season2026`。
- `src/utils/mqtt_protocol.ts:598` 的映射使用 `SEASON_2026_MESSAGE_TYPE_BY_NAME`。
- 实例中实际 Dashboard MQTT broker 为 `mqtt://192.168.12.1:3333`，26 个 topics 的首项为 GameStatus、末项为 CommonCommand，顺序与测试一致。
- 实例中 UDP 配置为 host `0.0.0.0`、port `3334`。
- 无 profile 相关 runtime exception。无 broker 的超时不代表 profile 错误。

### M4：RobotIdentity / 2026 Roster — VERIFIED

- `src/store/modules/mqtt_data.ts:720`、`:741` 使用集中 team/health-index 映射。
- `src/views/Telemetry.vue:4`、`:66`、`:83` 使用集中 roster 创建显示名单。
- 4 个 roster 测试全部通过，覆盖红 1–7、蓝 101–107 及角色分配。
- 实际 Telemetry 页面显示 R1/R2/R3/R4/R6/R7、B1/B2/B3/B4/B6/B7，符合既有 slot 5 不显示的行为。
- 这仍是 Telemetry 的模拟数据页面；没有因此把它判为真实裁判遥测或动态 roster 完成。

### M5：ControlIntent — VERIFIED

真实调用链：

```text
RoboControl DOM 键鼠 listener
→ keyboardMouseInputToControlIntent
→ Vue control-frame 事件
→ Dashboard.handleRoboControlIntent
→ applyControlSafetyPolicy
→ controlIntentToSeason2026Payload
→ window.api.mqtt.publish
→ api-shim 的既有 protobuf 兼容编码
→ Tauri IPC 请求边界（本次在此截获）
```

24 个键鼠/Intent 测试通过。本次在真实 WebView 中产生测试键鼠事件，观察到 `pressedControls=['forward']` 和三按钮 held，传入 MQTT API 的 payload 为 keyboardValue 1、三按钮 true，并观察到编码后的字节，而非仅检查类型或直接调用 encoder。

### M6：ControlSafetyPolicy — VERIFIED

12 个兼容测试通过。`src/views/Dashboard.vue:631`–`:640` 的真实调用顺序为 policy 后 encoder。SafetyContext 来自当前 MQTT 状态、`document.hasFocus()` 和 visibility。

为了独立证明 policy 在运行中发挥作用，在真实 unfocused 状态下，通过当前 Dashboard handler 提交一个带 W、三个按钮、非零鼠标移动和滚轮的 intent；IPC 边界收到的仍是精确 neutral 字节。这避免仅凭 RoboControl 先清空输入来推断 policy 有效。

范围限制：`transportConnected` 仍不触发 policy neutralization；完整断线、freshness、authority、device health 和 app-exit safety 不属于已实现范围。

### M7：Focus Safety — VERIFIED（本地应用范围）

9 个现有 policy 单元测试通过，并完成下列真实 Tauri 运行测试：

| 阶段 | 本次观察 |
| --- | --- |
| Focus SharkClient | 真实 `document.hasFocus() === true`，visibility visible，captured true |
| 建立 active input | 测试 DOM keydown W，加左/中/右 mousedown；Intent 为 forward + 三按钮 held；观察到对应非 neutral 编码帧 |
| 真实 Alt+Tab | 桌面输入发送 Alt+Tab；原生 blur，`hasFocus() === false`，visibility 仍为 visible |
| 失焦后清零 | 首个 unfocused Intent 的键盘、按钮、鼠标/滚轮量全部 neutral；首个编码帧也是 neutral；整个选定失焦阶段非 neutral 帧为 0 |
| 返回窗口，无新输入 | 恢复真实焦点；至少等待 700 ms，旧按键/按钮未恢复，非 neutral 帧为 0 |
| 陈旧事件 | W repeat=true、mousemove buttons=7 均未重新建立 held 状态；非 neutral 帧为 0 |
| fresh input | 释放后产生新的 D keydown 和左键 mousedown；250 ms 观察窗内 20 个编码帧，keyboardValue 8、仅左键 true |
| 最终释放 | 新按键和按钮释放后，再次收到 neutral，队列和 in-flight 均为空 |

关键字节记录（topic 均为 KeyboardMouseControl，QoS 0，retain false）：

```text
W + 三按钮： [8,0,16,0,24,0,32,1,40,1,48,1,56,1]
失焦 neutral：[8,0,16,0,24,0,32,0,40,0,48,0,56,0]
新 D + 左键： [8,0,16,0,24,0,32,1,40,0,48,8,56,0]
```

观测方法与边界：

- OS Alt+Tab 和 focus/blur 是真实窗口事件；held 键鼠输入由 WebView 测试事件生成，不是物理控制器硬件测试。
- 真实 broker 处于断线状态；测试中临时将 Dashboard 前端 MQTT status 设为 connected，以走完整本地发布/编码路径。每个关键阶段均核对该值，没有循环强制覆盖 native status。
- 没有改动 Tauri 不可写的 invoke 或任何 safety 函数。临时内存 wrapper 记录 Vue 事件和 API payload，并在 `fetch`/WebView postMessage 的 mqtt_publish IPC 边界返回测试成功响应；其他请求继续走原函数。
- 因此真实的 `api-shim` protobuf 编码和 Tauri invoke 请求构造均执行，但 Rust `mqtt_publish`、网络传输、接收方固件和执行器没有接收本次测试控制帧。
- 首次尝试受窗口输入变化影响，刷新状态后重新做了可归因的 Alt+Tab 流程；结论依据后者，不把状态不明的尝试算作 PASS。
- 本次没有测量端到端机器人 neutral 延迟，也没有重做传输 promise 永久挂起/拥塞的队列竞态覆盖。
- 清理时确认 in-flight=0、queued=null、forced=null；恢复原 MQTT error 状态、所有原函数和事件 handler，移除新增监听器及测试 global，然后正常退出应用。

### M8：FieldProfile / MiniMap — VERIFIED

9 个 field 测试通过，实际 Tauri Dashboard 的小地图图像已通过 WebView 截图目视确认可见、非空白；未做历史截图逐像素 A/B，因此不声称像素零差异。

运行证据：

- `MiniMap.vue:21` 引入 field2026；`:36` 默认图片直接来自 profile；`:94` 调用集中坐标转换。
- 实例 mapImageSrc 为 `/Map.png`；实际资源 HTTP 200，1,164,109 bytes。
- 资源 SHA-256：`aacfa09b256c1524969bd0a529dae8979030d88553b6b9615cd79f22e0495eb7`，与仓库 baseline map 相同。
- 实例 `mapImage.complete=true`，自然图像大小 1338×755。
- 本机现有 HUD 布局下，canvas CSS 大小 386×191，实际像素 772×382（DPR=2）；未更改用户 HUD 大小。
- 在当前实例调用真实 MiniMap projection：420×225 参考画布上，原点→(210,112.5)，四角→(0,0)/(420,0)/(0,225)/(420,225)，(7,3.75)→(315,56.25)。符合 28 m×15 m、中心原点、Y 轴翻转的既有行为。
- 页面往返后 MiniMap 仍存在，未发现地图 runtime exception 或资源加载失败。

M8 没有实现 2027 地图、隧道、制高点或 zones；Telemetry 的独立模拟坐标也仍保留。

## 6. 更新后的里程碑结论

| Milestone | 上轮状态 | 本轮状态 | 范围 |
| --- | --- | --- | --- |
| M0 | BLOCKED | **VERIFIED** | 2026 桌面基线可构建，实际窗口及页面 smoke 通过 |
| M3 | BLOCKED | **VERIFIED** | 2026 profile、配置和映射 |
| M4 | BLOCKED | **VERIFIED** | 2026 identity/roster 基础，包含既有模拟 Telemetry |
| M5 | BLOCKED | **VERIFIED** | 键鼠→Intent→编码→IPC 请求边界 |
| M6 | BLOCKED | **VERIFIED** | 真实链上的有限安全策略 |
| M7 | BLOCKED | **VERIFIED** | 本地 WebView 失焦清零、旧输入抑制、新输入恢复 |
| M8 | BLOCKED | **VERIFIED** | 2026 地图资源、投影和 MiniMap runtime |

M1/M2 的既有审计/设计结论不变；本轮没有新增 M9+ 或 2027 专属功能。

## 7. 文件完整性与清理

安装前记录 `src/`、`src-tauri/`、`resources/`、`package.json`、`package-lock.json` 共 **306 个受保护文件**的 SHA-256。安装后以及构建/runtime 测试后复核，**内容改变文件为 0**。

工作区 lockfile 的安装前/后 SHA-256 都是：

```text
aa58e43aa6b3c686b966ec37846d24052b1efb7c818a3bbe3aeb7cb9f057589f
```

`node_modules` 由 Git ignore。`dist`、Vite cache、D: Cargo target 与 WebView cache 是本次授权恢复/构建/运行的正常产物；未修改依赖声明、lockfile、runtime source、测试或资源。

原有 dirty 项保持：

- `package-lock.json`：旧 root version 0.1.0→1.0.0 两处；本轮哈希不变。
- `src-tauri/Cargo.toml`、`src/generated/mqtt-proto.json`：原有 Git modified 标记/行尾警告；本轮字节不变。
- 未跟踪的 `docs/assumption-inventory.md`、`docs/handoff-codex-milestone1.md`、`docs/project-recovery-audit.md`：保留。

本轮唯一新增的仓库交付文件是本报告 `docs/project-reverification.md`。没有 staged changes。

## 8. 剩余风险

1. 真实 MQTT broker、Rust publish 到接收方/机器人的端到端控制链本次未验证；IPC mock 的成功响应不能替代该证据。
2. Focus safety 没有覆盖物理控制器、真实执行器、传输永久挂起，以及完整断线/freshness/authority/app-exit 安全策略。
3. Telemetry 仍使用模拟数据，真实裁判数据和动态 roster 接入未完成。
4. 当前无 UDP 视频源，视频接收/解码/延迟及场地网络稳定性未实测。
5. 2027 protocol、Heavy、空中机器人、自定义控制器、TeamLink 和新场地功能均未实现；具体契约需要先取得并核验正式资料。

## 9. 现在项目到底到哪一步

2026 客户端的开发环境已恢复，它能通过现有全部测试、编译并打开真实桌面窗口。后来做的协议、机器人名单、控制意图、安全策略和地图整理已经实际接入程序；失焦时清空控制输入的行为也已重新测到。现在可以在这条已验证的 2026 基线上继续工作，但还没有任何 2027 专属比赛功能，不能把本次通过理解为已经能参加 2027 比赛。

## 10. 唯一下一步建议（本轮不执行）

**使用现有 2026 协议，在隔离的真实 MQTT broker 上做一次发布/订阅回环集成验证，补齐本次 IPC 截获之后的 Rust transport、字节发送与接收证据。**

本轮到此停止。
