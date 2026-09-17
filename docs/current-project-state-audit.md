# Current Project State Audit

审计日期：2026-09-08，Asia/Shanghai。范围：恢复实际项目状态；未开发功能、修复源码、修改协议、升级依赖、commit 或 push。

后续更新（2026-09-09）：用户批准整理验收包后，已新增 `scripts/mqtt-acceptance/` 并实测原生 Alt+Tab 的 neutral/stale/fresh 链。hidden 仍未复验，中间一次 fresh-input 超时完整保留。详见 [后续验收记录](milestone8.5-acceptance-result.md)。以下正文保留 9 月 8 日的历史结论，不回写当日判定。

## Audit Status

**COMPLETE**：调查及可执行验证已完成，限制项明确保留。COMPLETE 不代表所有里程碑 VERIFIED，也不代表比赛可用。

结论：当前是经过 M3–M8 架构整理的 SharkClient 2026 客户端。最后提交仍为 M8；M8.5 有未提交历史报告、仓库外工具，且本轮已独立复现真实本机 MQTT 双向链路及断线恢复。没有发现 M9 或 2027 专属功能实现。M7 的实际失焦恢复链本轮 NOT_REVERIFIED。

## Primary Workspace / GitHub

| 项目 | 本轮证据 |
| --- | --- |
| Primary workspace | `D:\Users\Desktop\rm-client-lab`，存在 `.git` |
| Current branch | `season-2027` |
| HEAD | `baf6d372b6b70a2ed46deba70662bd6a1446ba4a` |
| Last commit | `refactor(field): centralize 2026 field profile` |
| Author / commit time | 均为 2026-08-25 17:45:32 +0800 |
| origin | `https://github.com/Rain-dust/rm-client-lab.git` |
| upstream | `https://github.com/JNU-SHARK/SharkClient.git` |
| Origin sync | **SYNCED**，ahead 0 / behind 0 |
| Stash / staged | 均为空 |
| Worktrees | 仅当前工作区 |

候选 `D:\Users\Desktop\所有\My 开源\rm-client-lab`、`D:\Dev\robomaster\rm-client-lab` 不存在。`D:\Dev\temp\rm-mqtt-test` 存在，但没有 `.git`，是测试工具目录。没有移动、删除、同步候选目录。上述范围及 Git worktree 列表中未发现第二个有效仓库；未声称遍历全盘。

执行了 `git status`、`status --short`、`branch -a -vv`、`rev-parse HEAD`、`log --oneline --decorate --graph -30`、`remote -v`、`stash list`。`git fetch origin` exit 0；额外直连 `ls-remote` 超时，使用单次 `git -c http.proxy=http://127.0.0.1:10808 ls-remote --heads origin` 成功，未改全局代理。

远端实际仅两个 branch：

- `origin/season-2027` → `baf6d372b6b70a2ed46deba70662bd6a1446ba4a`。
- `origin/wip/milestone-8-field-profile` → `db26d18a6f7734ab8d62b29c7692c18726b481a0`，本地同名 branch 相同，已 push。

WIP 与主分支历史分叉，`rev-list --left-right --count` 为 1 / 2，但两者最终 tree 无 diff。WIP 两提交是 2026-08-25 16:47 的 `571abe8` 与 17:45:00 的 `db26d18`，不是 M8 之后的新功能。不应因分叉数量误判有未合入功能。无远端独有 branch，无上述本地开发分支未 push 提交。`main` 停留上游基线 `e3be0ee`；本轮没有 fetch upstream，不宣称它等于今天的上游最新 HEAD。

## Latest Development / 真实时间线

**baf6d37 之后的新 commit：NO**（所有现存本地 refs 与已获取的 origin refs）。本地未提交工作的时间戳只能辅助定位，不能证明作者或精确执行时间。

| 时间 / commit | 由 diff、源码及文档交叉确认的内容 |
| --- | --- |
| 上游 `e3be0ee`，2026-05-21 | SharkClient 2026 v1.0.0 基线；MQTT、视频、HUD、配置等原有代码。M0 是接管/构建基线，不是新增 2027 代码。 |
| `517ccd8`，2026-08-19 | M3：提取 season2026 profile，constants / topic mapping 接入，6 个测试。 |
| `228cbd2`，2026-08-23 | M4：RobotIdentity / roster，MQTT health-index/team 与 Telemetry 样本身份接入，4 个测试。 |
| `6ce6615`，2026-08-23 | M1/M2 的代码考古、风险、迁移设计、ADR 与存储规则落入 Git。提交顺序晚于 M3/M4，不能按 milestone 名称伪造提交先后。另有 8 月 19 日未跟踪考古/交接草稿。 |
| `19e6ce0`，2026-08-23 | M5：RoboControl 输出 ControlIntent，Dashboard 统一转回 2026 payload，24 个测试。 |
| `9facecc`，2026-08-23 | M6：发送前加入 safety policy 边界；原始范围只是保持行为的 pass-through。 |
| `51a6767`，2026-08-23 | M7：失焦/hidden 清输入、neutralize、旧 key repeat / mouse buttons 防恢复、强制 neutral 队列。 |
| `baf6d37`，2026-08-25 | M8：field2026 接 MiniMap，移除 HUD XML 对地图路径的重复覆盖，9 个测试。 |
| 2026-09-04 / 09-05，未跟踪报告 | 历史恢复审计及依赖恢复复验；本轮实际依赖可用。 |
| 2026-09-05，未跟踪 M8.5 报告及外部工具 | Aedes / mqtt.js / CDP 工具支持真实 MQTT 测试；没有对应 commit 或 push。 |

`git diff e3be0ee HEAD -- src src-tauri` 显示后续生产源码改动仅在上述前端边界及消费者；Rust transport 没有本项目后续改动。M8.5 验证的是已有 transport，不是新实现 transport。

## Milestone Verdicts

评级针对各 milestone 原定范围。文档里程碑 M1/M2 按提供的等级归为 DOCUMENTED_ONLY，不意味着缺少所要求文档。

| Milestone | Verdict | 本轮依据及限制 |
| --- | --- | --- |
| M0 | VERIFIED | 2026 基线可 typecheck、build、cargo check，并从当前源码编译启动真实窗口；不含真机器人/视频源验收。 |
| M1 | DOCUMENTED_ONLY | 考古文件、调用链及假设清单在 Git，抽查与源码一致；是文档成果。 |
| M2 | DOCUMENTED_ONLY | 迁移设计、ADR、backlog 在 Git；不是 2027 功能。 |
| M3 | VERIFIED | profile 在运行默认配置、topic mapping 使用，6 tests PASS；本轮 26 topic 实际订阅。 |
| M4 | VERIFIED | roster 被 store、Telemetry 使用，4 tests PASS；Telemetry 页面可运行但机器人运动仍是模拟。 |
| M5 | VERIFIED | 24 tests PASS，实际 CDP 键盘输入通过 RoboControl → intent → Dashboard → Rust → broker 外部订阅端。 |
| M6 | VERIFIED | 12 tests PASS，policy 位于真实控制发送前；仅证明边界与当前规则，不代表完整安全系统。 |
| M7 | TESTED | 当前源码接入、9 个 focus tests PASS；失焦/hidden/refocus/stale/fresh 的真实窗口链本轮 NOT_REVERIFIED。 |
| M8 | VERIFIED | 9 tests PASS，真实 MiniMap canvas、地图图像及 profile 调用链已核对。 |
| M8.5 | VERIFIED | 本轮真实本机双向收发、decode/store、malformed、断线重连与重新订阅均有当前运行证据。范围仅 localhost。 |
| M9+ | NOT_PRESENT | 无后续提交、源码或测试实现；相关未来功能只见规划。 |

## Runtime Used：结构不是空壳

所有以下边界均为 **RUNTIME_USED**。TS interface/type 编译后擦除，评价其实现和消费者，而非声称 type 本身是 JS 运行对象。

| 结构 | 实际消费者 |
| --- | --- |
| `SeasonProtocolProfile` / `season2026` | `src/components/Dashboard/constants.ts:63`、`:87` 读取 UDP/MQTT 配置；store → Dashboard connect；`src/utils/mqtt_protocol.ts:599`、`:610` 读取消息名映射，worker decoder 调用 parseTopicType。 |
| `RobotIdentity` / `season2026RobotRoster` | `src/store/modules/mqtt_data.ts:720`、`:741` 使用 team / health-index helper；`src/views/Telemetry.vue:66`、`:83` 从派生 roster 创建两队样本。用户所称 season2026Roster 实际文件如此命名，导出名有 Robot / Telemetry 区分。 |
| `ControlIntent` / `keyboardMouseControl` | `RoboControl.vue:68` 读取真实事件累计状态并 emit；`Dashboard.vue:2743` 接收并送 policy / encoder。 |
| `ControlSafetyPolicy` | `Dashboard.vue:631` 传入 transport/focus/visibility，先执行 policy 再编码。 |
| `FieldProfile` / `field2026` | `MiniMap.vue:36` 默认地图来源、`:94` 坐标变换；Dashboard 注册组件并由 HUD template 实例化。 |

### 控制链与 M7

`Keyboard/Mouse DOM events → RoboControl handlers/accumulators → keyboardMouseInputToControlIntent → control-frame emit → Dashboard.handleRoboControlIntent → applyControlSafetyPolicy → controlIntentToSeason2026Payload → publishKeyboardMouseControl → api-shim.encodeMqttCommandPayload → Tauri mqtt_publish → Rust rumqttc → broker`。

源码确认：

- `RoboControl.vue:153` 清 pressedCodes、三轴累计量、三个鼠标按键及鼠标坐标；`:168` 在实际失去 trust 且捕获中调用 reset + emitNeutralFrame。
- blur/focus/visibilitychange 监听已在 onMounted 注册，onUnmounted 清理。焦点恢复只更新 trust，不复原 pressedCodes。
- key repeat 且 code 已不在 pressedCodes 时拒绝；失焦后 mousemove 不能凭旧 buttons 位恢复按键，须释放或 fresh mousedown。
- policy 在 focus=false 或 hidden 时返回新的 canonical neutral；Dashboard 清待发旧帧，强制 neutral 优先。已 in-flight publish 无法撤回。
- `transportConnected` 未在 policy 内产生断线 neutral 行为；publisher 不连接时直接丢帧。无 freshness/deadman/authority/device health/exit handshake 完整机制。
- 调试 `MqttCommandPanel` 直接发命令，不经过 RoboControl safety policy；M6 范围从未覆盖它。

**本轮 M7 runtime：NOT_REVERIFIED。** 仓库外 `focus.mjs` 先在真实连接下使 W+左键产生 `0800100018002001280030013800`，再通过现有 `window.api.minimize()` 尝试制造失焦。500 ms 后 `document.hasFocus()` 仍 true、visibility 仍 visible，故测试在前置条件断言失败。没有观察到有效 native blur/hidden，不能推断安全实现失败，更不能把后续 refocus / stale / fresh 标 PASS。随后用 Backspace 退出捕获清理输入。没有以合成 blur 或覆写 hasFocus 伪造通过；未实际完成 Alt+Tab 操作。

### Field 链

field2026 为 `/Map.png`、28 m × 15 m。中心原点，世界 +Y 向上、屏幕 +Y 向下：`x=(worldX+14)/28*screenWidth`，`y=(7.5-worldY)/15*screenHeight`，保留不 clamp 行为。

真实 Dashboard 的 `.mini-map-canvas` 大小 772×382，CSS 386×191，像素非空；截图可见地图。`/Map.png` HTTP 200 / 1,164,109 bytes。`public/Map.png` 与 `resources/Map.png` SHA-256 均为 `AACFA09B256C1524969BD0A529DAE8979030D88553B6B9615CD79F22E0495EB7`。

Telemetry 仍直接读 `/Map.png`，使用独立 0–100 坐标与随机样本模拟；没有全局统一场地坐标。没有 field2027、Tunnel / HighGround 语义对象，此项是 M8 明确不做的范围，不判 M8 失败。

## M8.5 MQTT Status

### 历史证据可信度

历史报告为 `docs/milestone8.5-mqtt-transport-verification.md`，未跟踪。仓库外目录仍有 broker.js、publisher.js、subscriber.js、cdp.mjs、driver.mjs、tauri-dev-cdp.json 与已安装 node_modules。脚本使用真实 net/Aedes、mqtt.js，端点为 127.0.0.1:1884；publisher 有按冻结 schema 手写的 GameStatus varint payload，driver 操作 DOM 并读取 Pinia，具备复现基础。未发现独立保留下来的 9 月 5 日原始日志文件；报告嵌入的日志摘录不是独立证据。因此单靠历史材料不足以重发 VERIFIED，本轮重新执行了核心链路。

历史报告的若干叙述需更正（只记录，未改旧文档）：

- Rust 本来就有应用层 exponential backoff / rebuild eventloop / resubscribe，不只是 rumqttc 自发重连。
- `mqttPayloadDecoder.ts` decode + JSON fallback 都失败后有 console.warn；不能说默认完全静默。主线程 drop debug log 另受 verbose flag 控制。
- raw Rust 状态会报告 `reconnecting`，api-shim normalize 将其压为 `disconnected`；这是本轮实际观察到的差异。
- `driver.mjs wait-connected` 读取 dashboard.globalState.mqttStatus，而真实连接状态在组件 ref / Rust；这一步工具存在不可靠判断点，本轮直接读取真实 API。

### 本轮运行隔离与复现

使用原有依赖，无安装下载。外部审计目录 `D:\Dev\temp\rm-audit-20260908` 保留配置、驱动、日志、截图，供追溯。

`npm run tauri dev -- --config D:/Dev/temp/rm-audit-20260908/tauri-audit.json`：临时配置复制完整原 windows 配置（尤其 create:false），仅将初始 URL 设 about:blank 并打开 CDP 9222，防止应用先自动连历史默认非回环地址。外部 bootstrap.mjs 通过 CDP 拦截一次入口 HTML 响应，在原 main.ts 导入前将可变 DEFAULT_MQTT_CONFIG 的 endpoint 设置为 `mqtt://127.0.0.1:1884` / 1884，再载入完全相同的应用源码。随后关闭拦截。

这是测试配置注入，不改生产文件，不替代 publish、IPC、Rust、decoder 或 store。不是不加配置的生产启动验收。没有启动 UDP 视频、AI 或连接真实 RoboMaster 地址。

| 项目 | 本轮结果 |
| --- | --- |
| Broker | Aedes 1.1.2，MQTT 3.1.1，127.0.0.1:1884，无认证；日志确认仅 loopback 监听。 |
| Outbound | PASS；CDP Input.dispatchKeyEvent W 经真实键鼠链，独立 mqtt.js subscriber 收到 20 条 `0800100018002000280030013800`，keyup 后收到 canonical neutral `0800100018002000280030003800`。另观察到 W+左键帧。 |
| Inbound | PASS；外部 mqtt.js 发布两条实际 protobuf GameStatus，经 broker / Rust 进入前端。 |
| Decode/store | 第一条：round 2、total 3、red 10、blue 20、stage 4、countdown 300、elapsed 120、paused false；第二条：3、3、55、66、5、42、478、true。完整 store 值与预期一致。 |
| Malformed payload | 向已订阅 GameStatus 发 `ffffffffffff` 与 `deadbeefcafebabe`；每条后 store 与此前合法状态完全相同、连接仍 connected；之后合法消息成功更新，无页面 exception。 |
| Disconnect | 停止本轮创建的 broker PID，raw `mqtt_get_status` 为 reconnecting / connected=false，shim 为 disconnected / false；客户端继续运行。 |
| Reconnect | 启动同一 loopback broker，无 UI reconnect 操作，应用恢复 connected；broker 日志出现 clientId=1 重连及 26 topic 重新订阅。 |
| Reconnect inbound | 重启后外部 publisher.js gametest 再次送达，store 回到第一条预期值。 |
| Production source changed | NO。相对上游 Rust transport 无后续 commit diff；本轮 377 个既有跟踪及非忽略未跟踪文件 SHA-256 全部不变。 |
| 最终判断 | **VERIFIED**，仅本机基础链路及上述异常范围。 |

入站 payload：第一条 `08021003180a2014280430ac023878`（15 bytes），第二条 `08031003183720422805302a38de034001`。Outbound 是更直接的 RoboControl 键盘链；本轮未重复旧报告的调试表单 mouseX=11/mouseY=22 输入案例。

这不证明真实裁判/机器人链路、真实图传、持续负载、弱网、并发、时延上限、QoS 端到端执行语义或 2027 协议适配。

## M8.5 之后的关键词调查

结合全 refs history、工作区 diff、src/src-tauri/resources 及 docs 搜索，而非仅依据关键词。

| 候选 | 分类 / 结论 |
| --- | --- |
| TeamLink / client-to-client / 新 peer LAN | DOCUMENT_ONLY；ADR-004 和迁移设计预留，没有 service/store/transport 实现。 |
| season2027、Heavy / HeavyRobot、新 Aerial | DOCUMENT_ONLY；无 runtime profile、角色能力或新协议 adapter，亦无专项 tests。 |
| CustomController / Gamepad / HID | DOCUMENT_ONLY；没有输入设备适配器。既有 CustomControl / CustomByteBlock 是 2026 protobuf 命令，不能等同控制器硬件。 |
| field2027 / Tunnel / HighGround | DOCUMENT_ONLY；无新地图或场地语义实现。 |
| Drone / AirSupport | RUNTIME_IMPLEMENTED（2026 遗留身份、资源和部分命令/UI）；不能算新空中机器人功能；Dashboard 某些动作仍 TODO。 |
| peer / LAN 原有命中 | simple-peer 依赖、视频 RTCPeerConnection 容器/清理、UDP 局域网组帧注释、signaling stub；不是客户端互联成果。 |
| pitch | RUNTIME_IMPLEMENTED（原有 PitchIndicator 显示）；Dashboard gimbalPitch 初始化 0，不能据此证明真实 pitch telemetry 已接通。 |
| pitch_offset / compensation / ballistic | 无新增 runtime 或专项 test 实现，不把原有俯仰显示当弹道补偿。 |

无发现仅测试实现的 2027 功能（TEST_ONLY），也无后续新功能提交。冻结的 `messages.proto` 与 generated schema 未发生语义修改。

## Current Verification / 环境

| 检查 | 实际命令 / 结果 |
| --- | --- |
| Tests | `node_modules\.bin\vitest.cmd run`，exit 0；Files 6 / Tests 64 / Passed 64 / Failed 0 / Skipped 0。分布：protocol 6、robot 4、intent 24、policy 12、focus 9、field 9。 |
| Typecheck | `node_modules\.bin\vue-tsc.cmd --noEmit`，exit 0，无诊断。 |
| Build | `npm run build -- --outDir D:/Dev/temp/rm-audit-20260908/dist`，exit 0；248 modules，2.70 s；prebuild 生成 37 messages，既有 generated 文件 SHA-256 未变。只有 outDir 位于仓库外、不自动清空的 Vite 提示。 |
| Cargo | `cargo check --locked --offline --manifest-path src-tauri/Cargo.toml`，exit 0，0.89 s。 |
| Tauri | 当前源码通过 tauri dev 编译并出现窗口；进程 22492 / 非零 MainWindowHandle，Responding=true；Dashboard → Settings → Telemetry → Dashboard 实际 DOM 按钮点击、截图确认。运行超过 6 分钟。 |
| Focus Safety | NOT_REVERIFIED；最小化未产生真实 focus/visibility 改变，不能宣称失焦清理与 fresh-input 链 PASS。 |
| Field/MiniMap | PASS：profile调用、9 tests、真实 canvas、地图 HTTP 200、截图与资源 hash。 |

Tauri 首次临时覆盖 windows 数组遗漏 create:false，使 Tauri 自动建窗后 setup 再建 main，产生 `a webview with label main already exists` / exit 101。此为本轮外部测试配置错误；保留完整原配置后启动成功，无相同 panic。成功启动有 GNU linker `corrupt .drectve at end of def file` warning，但完成链接与运行；未修复。不能写成“整个审计从未出现 Rust panic”。

Rust 使用 `CARGO_HOME=D:\Dev\caches\cargo`、`CARGO_TARGET_DIR=D:\Dev\caches\cargo-target`、`RUSTUP_TOOLCHAIN=stable-x86_64-pc-windows-gnu`、`CFLAGS/CXXFLAGS=-g0`、PATH 含 D:\mingw64\bin；Tauri 使用 TAURI_DEV_HOST=127.0.0.1、CARGO_NET_OFFLINE=true。

storage-preflight 前后均执行：C: 21.77 → 21.75 GB，D: 232.83 → 232.80 GB；用户 Cargo 路径及 npm cache 均在 D:，TEMP/TMP 为 D:\Users\Temp，pip / Playwright cache 在 D:。会话 Cargo 路径初始未显示，因此每次 Rust 命令显式设定。WebView 数据也在 D:\Dev\caches\cargo-target\debug\Cache\WebView。未安装大依赖，未发现本轮大型产物写回 C:；这不是全盘缓存清查。

## Dirty Files

没有 staged 文件。审计开始时 4 modified、5 untracked；结束仅额外增加本报告。377 个开始时既有文件的 SHA-256 前后完全相同。

| 状态 | 文件 | 分类 | 判断依据 |
| --- | --- | --- | --- |
| modified | `package-lock.json` | KNOWN_OLD_DIRTY | root version 两处 0.1.0 → 1.0.0，旧 9 月 4/5 日报告已有；依赖集合未改变。 |
| modified | `package.json` | UNKNOWN | 新增 description/main/directories/repository/keywords/license/bugs/homepage 元数据；时间戳 9 月 5 日 16:00；无依赖或 script 改动，无法独立确认作者及目的。 |
| modified | `src-tauri/Cargo.toml` | UNKNOWN（仅 status 标记） | 当前普通 diff 为空；hash-object 与 HEAD 同为 49dbe62d8709caa2dd7e0ebd448c359e2c767882。旧报告称 LINE_ENDING_ONLY，但当前 index / worktree 均 LF，不重复断言发生行尾差异。 |
| modified | `src/generated/mqtt-proto.json` | GENERATED（仅 status 标记） | 当前 diff 为空，index/worktree 均 LF，hash-object 与 HEAD 同为 6e65ee449650926726aa4e020c7886cf92b59ff9；无 schema 内容差异，本轮 prebuild/predev 重生成后字节不变。 |
| untracked | `docs/assumption-inventory.md` | KNOWN_OLD_DIRTY | 8 月 19 日旧考古稿，旧审计已列出；未合并到跟踪版。 |
| untracked | `docs/handoff-codex-milestone1.md` | KNOWN_OLD_DIRTY | 8 月 19 日旧交接稿，旧审计已列出。 |
| untracked | `docs/project-recovery-audit.md` | LATER_LEGITIMATE_WORK | 9 月 4 日恢复审计，记录当时依赖缺失；不能用它替代本次环境结果。 |
| untracked | `docs/project-reverification.md` | LATER_LEGITIMATE_WORK | 9 月 5 日依赖恢复及独立复验报告，当前可运行提供部分佐证。 |
| untracked | `docs/milestone8.5-mqtt-transport-verification.md` | LATER_LEGITIMATE_WORK | 9 月 5 日真实通信报告，有外部工具且本轮核心链复现；细节错误已在本报告注明。 |
| untracked（本轮新增） | `docs/current-project-state-audit.md` | LATER_LEGITIMATE_WORK | 用户明确授权的唯一新增仓库文件。 |

两个仓库外测试目录归 TEMP_TEST；旧 `rm-mqtt-test` 全部保留。没有 reset/clean/删除旧 dirty 文件。未把 status-only 文件强行“修干净”。

## Actual Project Stage / 功能地图

A. 原 SharkClient 2026：已有桌面壳、Dashboard/HUD、MQTT/protobuf、键鼠控制、视频/UDP/AI 接口、机器人配置与命令面板；存在 stub/TODO，不能把菜单存在当完整功能。

B. 真正完成的架构改造：2026 协议配置、机器人身份、输入意图、安全策略入口、场地配置集中化，附 64 个单元测试和迁移文档。

C. 真正新增的行为：M7 在真实失焦/hidden 信号下清状态、送 neutral、防旧输入恢复的实现；本轮仅单元测试及源码确认，尚缺有效的窗口失焦实测。

D. 已验证真实通信：前端键盘 → Tauri IPC → Rust → 本机 broker → 外部 subscriber，及外部 publisher → store；非法报文保护和断线恢复。本轮双向实测成立。

E. 2027 专属功能：尚无 season2027、Heavy、新空中机器人、自定义硬件控制器、TeamLink、新场地实现。

F. 真机器人 / 裁判系统联调：本地及 GitHub 证据未证明已完成，本轮没有进行。遥测页的随机样本移动不是实机遥测证据。

所以目前是“可运行、已做迁移准备的 2026 客户端”，尚不是完成适配的 2027 客户端。

## Progress

以下仅是按明确范围估算的工作覆盖度，非测量值、成功概率或官方验收分；误差较大，不合成总百分比。

| 维度 | 粗估 | 分母与限制 |
| --- | --- | --- |
| 2026 baseline takeover | 约 90% | 源码/历史/文档/工具链/桌面/本机通信已接管；视频、AI、硬件及全部基线功能未逐项实测。 |
| 2027 architecture readiness | 约 45% | 五个小边界与迁移设计已有；完整季节 adapter/动态 capability/设备控制/TeamLink 实现均未具备。 |
| Real transport verification | 约 80% | 以本机基础通信验证为分母，双向/解码/异常/重连通过；没有吞吐、弱网、延迟/QoS 执行验证。若分母为实机通信验收则无可确认完成度。 |
| 2027 feature implementation | 0% | 所调查的 2027 专属功能没有实现。 |
| Competition readiness | 无法可靠量化；2027 比赛验收已证明部分为 0% | 未完成 2027 适配与实机/裁判验收，不能将软件基础工作折算成比赛可用百分比。 |

## Biggest Risks

1. M7 真实失焦/hidden/refocus 链本轮未复验；policy 也未覆盖断线、freshness、authority、device health 和退出，不能据现有 tests 保证比赛控制安全。
2. M8.5 报告未提交、工具与原始历史日志不在 Git，旧报告还有重连/日志解释错误；换机器或丢失外部目录会降低复现能力。
3. 2027 协议/角色/控制器/场地未实现，仓库设计里的“confirmed”不等于本轮取得了官方最新契约。
4. localhost 测试不等于裁判系统、机器人、真实视频或弱网联调；Telemetry 仍是模拟，部分 UI 动作仍 TODO。
5. mqttStatus 存在多处状态与映射损失，默认 MQTT endpoint 不持久化，调试命令面板绕开控制 policy；这些是后续使用和验证需界定的边界。

## Recommended Next Step

只建议一项：**将 M8.5 整理成可在 Git 中复现的隔离验收包，并补齐真实 Alt+Tab/hidden/refocus 下由 broker 观测到 neutral、旧输入不恢复、fresh input 生效的控制链证据。** 这不依赖尚未核实的官方 2027 协议，使用冻结 2026 schema 即可。本轮未执行该后续开发或提交工作。

## 本轮证据保存及收尾

仓库外 `D:\Dev\temp\rm-audit-20260908` 的 bootstrap.mjs / verify.mjs / focus.mjs、tauri-audit.json、before-hashes.json、broker*.log、bootstrap-retry.log、verification.log、focus.log、tauri*.log 及三个页面截图是本轮审计证据，保留。focus.log 明确保留前置条件失败，不掩盖。一次末尾额外状态读取因 JS await 表达式语法错误失败，不作为任何验收证据。

已断开本轮 MQTT、结束本轮创建的应用/Vite/broker 进程。尝试删除本轮外部审计目录中的可再生成 dist 构建产物时，自动审批检查以 `blocked by policy` 拒绝整个清理命令，未提供更具体原因；因此 dist 保留，不能记为已删除，也没有生成该被拒命令内的 cleanup.log。未删除旧测试目录或仓库文件。仓库最终仅新增本报告；停止审计，不开展下一里程碑。
