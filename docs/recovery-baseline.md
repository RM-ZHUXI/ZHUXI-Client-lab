# Recovery Baseline

建立日期：2026-09-17（Recovery Finalization checkpoint）
性质：当前项目基线状态的权威快照。新 Agent 开始任何工作前，先读 `AGENTS.md` → `PROJECT_RECOVERY.md` → 本文件。

```text
Status:
2027 Pre-Protocol Stable Baseline
（2026 客户端基线已验证 + 5 个 2027 迁移边界就位：SeasonProtocolProfile /
 RobotIdentity·Roster / ControlIntent / ControlSafetyPolicy / FieldProfile，
 全部 runtime 使用中，由原有 64 个 characterization 测试与新增 2 个 IPC 契约测试锁定行为）

Branch:
season-2027（新仓库默认分支；本同步工作区跟踪 zhuxi/season-2027，保留原 origin/upstream）

HEAD:
本 commit（M7 acceptance harness 对齐，2026-09-19）
Runtime 基线：3b551f9（stale 鼠标按钮复活修复，M7 runtime VERIFIED）
前一基线：3815c85（docs: close runtime p0 stabilization phase，2026-09-18）

Last Confirmed Milestone:
M9（UDP 视频传输验收，PASS，evidence：docs/milestone9-video-transport-result.md
 + scripts/video-acceptance/）

Partial:
无——M7 hidden 分支已于 2026-09-19 复验收口。复验中发现并修复了真实
安全缺口（stale 鼠标按钮复活），并取证确认：本平台（WebView2/Tauri）
最小化只触发可信 blur，不触发 visibilitychange（document.visibilityState
保持 visible），「最小化 ⇒ document.hidden」属旧验收前提错误；安全不变量
经 blur 路径实机闭环，M7 = VERIFIED。详见下方「M7 复验记录（2026-09-19）」。

Waiting Gates:
WAIT_PROTOCOL（2027 官方 wire schema / topics / protobuf 未发布）
WAIT_RULES（2027 官方规则未发布）

Runtime P0（已确认）:
1. ~~src/api-shim.ts invoke('get_robot_config_by_name') 调用了 Rust 端
   不存在且未注册的 Tauri command~~ —— 已修复（2026-09-17）：经审计确认为
   继承自上游的死 API（全仓库零调用者，真实消费者均使用 get_robot_config
   全量拉取 + 前端按名查找），已删除该 shim 条目，并新增
   src/__tests__/tauri-command-contract.spec.ts 契约回归测试锁定
   「前端不得 invoke 未注册 command」。
2. ~~视频解码路径存在 expect + panic=abort（video_decoder.rs:177/240/284，
   Cargo.toml panic="abort"）：一次解码失败可导致整客户端闪退~~ ——
   已修复（2026-09-18）：YuvFrame::to_jpeg / SmartDecoder::new /
   switch_to_cpu 全部 Result 化，错误语义区分 decoder init failure /
   decode failure / JPEG encode failure；udp_bridge.rs 调用层收到错误后
   计数 + 丢帧 + continue（单帧失败不退出 worker），h265 worker 线程
   spawn 失败降级为「关闭 H.265 解码、保留 JPEG 直通」而非 abort。
   新增 5 个 Rust 单元测试锁定错误路径不 panic（本机因系统级缺陷
   无法运行测试 exe，见下方验证记录）。
3. ~~gpu.rs 对 FFmpeg 子进程 stdin 的 write_all 无写超时：ffmpeg 卡死可
   挂死 h265 worker，进而挂死 UDP 接收循环收尾~~ —— 已修复
   （2026-09-18）：gpu.rs 新增 BoundedStdinWriter——专属 writer 线程持有
   管道 + capacity-1 有界交接（try_send deadline 轮询，1s 超时；注：
   当前工具链 rustc 1.97 中 SyncSender::send_timeout 已不稳定）。
   超时/写失败 → kill 子进程（OS 保证解除 writer 线程阻塞的 write_all，
   无线程泄漏）→ 返回错误 → SmartDecoder 按既有策略 fallback 到 CPU。
   GpuDecoder::drop 先 kill 再 join writer/reader，stop/drop 路径均有界。
   新增 4 个 Rust 测试（含真实不读 stdin 子进程的 kill-unblock 全链路
   回归），项目内编译通过；因已知系统缺陷无法在项目测试 exe 中运行，
   已以独立 rustc --test 程序实机验证 4/4 PASS（29.3s）。

**Runtime P0: all resolved**（P0-1 / P0-2 / P0-3 均已修复并 commit）。

**Runtime P0 phase: CLOSED**（2026-09-18 closure audit）：
- 三个 commit（d2c85a3 / ae15258 / 48a1406）范围复审通过，无越界修改。
- 视频生命周期全链复审（worker → SmartDecoder → GpuDecoder → stdin writer
  → FFmpeg → Y4M reader → JPEG → stop/drop）：stdin writer 超时/写失败路径
  kill 先于一切 join，无无限等待；stdout/Y4M reader 线程的阻塞 read 仅
  阻塞自身（decode_to_yuv 走非阻塞 try_recv），kill 后管道关闭必然返回，
  不拖死任何 stop/drop/join 路径——无新 P0。
- 视频 runtime 路径 panic 复搜：残留 unwrap 均为内部不变量（spawn 后
  piped take、锁中毒二阶场景、SystemTime 前置纪元）或测试专用，
  无外部输入可触发的进程级 abort 路径。
- 契约测试 tauri-command-contract.spec.ts 复审：动态解析 api-shim 全部
  invoke 并比对 lib.rs generate_handler，api-shim 仍为全前端唯一
  invoke 使用点，覆盖完整。
- closure audit 验证：Vitest 66/66、cargo check、vue-tsc、npm build 全 PASS；
  cargo test 仍因已知系统缺陷无法运行（见 P0-2 验证记录）。
- 遗留（非 P0）：无——M7 hidden / visibilityState 已于 2026-09-19 复验收口
  （见下方「M7 复验记录」）。

Known Functional Gaps（已知缺口，非丢失前正在做的任务）:
- Telemetry 页纯 Mock（initSampleRobots 随机游走，零 MQTT 连接）
- 复活指令（MessageWindow.vue 三按钮 TODO）
- 远程买弹（Dashboard.vue:2595 TODO）
- 兵种特殊指令（Dashboard.vue:2763-2798，7 个 handler 全 TODO）
- HUD 编辑部分功能（属性编辑/组件编辑模式/全局图形创建 TODO）
- mapConfig 五函数空 stub（api-shim.ts:618-624，USIng.xml 无消费者）
- mqttConfig 不持久化（重启回默认 mqtt://192.168.12.1:3333）

Do Not Implement Yet（官方资料发布前禁止）:
2027 wire schema / topics / robot IDs / Heavy / aerial robot / TeamLink
（依据：docs/2027-change-boundary.md、docs/adr/ADR-002~004、2027-backlog.md）
```

## 里程碑验证总表

| 里程碑 | 状态 |
| --- | --- |
| M0 基线接管/运行时 | VERIFIED |
| M1 代码考古 | DOCUMENTED_ONLY |
| M2 2027 迁移设计 | DOCUMENTED_ONLY |
| M3 协议档案 | VERIFIED |
| M4 机器人名单 | VERIFIED |
| M5 ControlIntent | VERIFIED |
| M6 ControlSafetyPolicy | VERIFIED |
| M7 失焦安全 | **VERIFIED**（2026-09-19 实机复验收口；最小化在本平台走 blur 路径，详见 M7 复验记录） |
| M8 场地档案 | VERIFIED |
| M8.5 MQTT 回环验收 | VERIFIED（localhost 范围；原 hidden 项为错误验收前提，已随 M7 复验纠正） |
| M9 UDP 视频验收 | VERIFIED（本机 2026 链路） |
| M9+ / 2027 专属功能 | NOT_PRESENT（被 WAIT_PROTOCOL 有意挡住，非烂尾） |

## 恢复后的开发轨迹（高可信）

M8.5 MQTT 验收（2026-09-09，67b44c5）→ M9 UDP 视频验收（2026-09-10，8ce8a37）→ 等待 checkpoint（本 commit 完成）→ Runtime P0-1 修复 `get_robot_config_by_name` 前后端契约不一致（2026-09-17，d2c85a3）→ Runtime P0-2 视频解码链 panic=abort 修复（2026-09-18，ae15258）→ Runtime P0-3 FFmpeg stdin 有界写入修复（2026-09-18，本 commit）→ Runtime P0 全部完成 → M7 hidden 分支复验 + stale 鼠标按钮复活修复 + 文档收口（2026-09-19，本 commit）；下一步：Known Functional Gaps（均需明确任务指派后进行）。

## M7 复验记录（2026-09-19）

目标：验证「窗口最小化/隐藏后控制必须安全 neutral」，并判定 visibilitychange
未触发是 runtime bug、平台语义还是旧验收前提错误。基线 3815c85（Runtime P0
closure），分支 season-2027，真实验收 harness（scripts/mqtt-acceptance -Focus：
真实 Tauri 客户端 + 本地 Aedes broker + CDP 附着，OS 转换由原生 UI 自动化执行）。

### 发现并修复的真实缺口（情况 3：stale input 复活）
- 现象（首轮复验取证，证据 D:\Dev\temp\rm-mqtt-acceptance\20260919-144354-683）：
  alt-tab 失焦期间 neutral 正确；恢复后验证脚本仅派发携带按钮位的 mouseMoved
  （无新 mousedown），leftButtonDown 复活并持续发布。
- 根因：`acceptMouseButtonsFromMovement` 门槛（51a6767 引入）存在两条
  「零按钮观察」重开路径（handleMouseMove / handleMouseUp 的 buttons===0
  分支）。恢复窗口时操作手任何真实零按钮鼠标活动即可重开门槛，随后 move
  事件携带的（失焦前持住的）按钮位即复活 stale 按钮，无需新按。
- 最小修复（仅 src/components/RoboControl.vue，复用既有安全链）：删除两条
  零按钮观察重开路径；门槛仅在可信 fresh mousedown（handleMouseDown）时
  重开；enterCapture 亦不再无条件重开。统一语义：「失焦/捕获重入后，
  move 携带的按钮位只有在新按下后才可信」。未改控制协议、MQTT 编码、
  ControlIntent 数据模型。

### 实机复验结果（修复后，证据 20260919-150343-041）
- alt-tab 周期 PASS：失焦后 offscreen 全部帧 neutral；恢复后 stale 键盘/鼠标
  按钮全零（fresh movement 产生的鼠标增量仍正常——移动是 fresh 输入，
  按住状态必须新按才恢复）；fresh keydown+mousedown 后控制正常恢复。
- hidden 周期：最小化 120 秒内 document.visibilityState 始终 visible、
  visibilitychange 未触发（harness 的 hidden 门槛按其自身前提记录
  NOT_REVERIFIED）；但可信 blur 稳定触发，最小化期间全部帧 neutral
  （leftButtonDown=false、keyboardValue=0），W+左键持住状态被清除。

### visibilityState 结论：平台语义 + 旧验收前提错误
- 最小化实际事件：trusted blur（focus=false）；无 visibilitychange；
  document.visibilityState 保持 visible。WebView2/Tauri 在宿主窗口最小化时
  不会将页面置为 hidden——非本仓库 runtime bug。
- 为什么事件差异不影响安全保证：客户端在 alt-tab 与最小化两种场景收到的事件
  序列完全相同（仅 trusted blur），走同一 syncControlInputTrust → 清状态 →
  forced neutral → 既有 publish 链；「最小化期间持续 neutral」与「恢复后
  stale 不复活」均已实机取证（后者经与最小化完全相同的 blur 恢复路径验证）。
  hidden 分支（visibilitychange / documentVisible）仍作为纵深防御保留
  （Dashboard 发布链 applyControlSafetyPolicy + focusLossSafety.spec 锁定）。
- 未为通过测试修改 runtime 或 harness；「最小化 ⇒ document.hidden 必须触发」
  分类为错误验收前提（scripts/mqtt-acceptance 的 hidden 门槛在本平台永不可
  满足，属已记录的平台差异）。

### 验证
- Vitest：66/66 PASS；vue-tsc --noEmit：PASS；npm run build：PASS；
  cargo check --locked --offline：PASS。
- cargo test：仍为已知系统级缺陷（0xC0000139，见 P0-2 验证记录），仅记录。
- build / 验收造成的 mqtt-proto.json、Cargo.toml 纯行尾变化已恢复。

## M7 Acceptance Harness 对齐（2026-09-19）

- M7 runtime VERIFIED；本轮仅修正验收工具与说明，未修改 runtime。
- Windows + Tauri 2 + WebView2 原生最小化不保证 `visibilityState=hidden`；
  `hidden` 场景改名为 `minimize`，PASS 依据 focus-loss safety invariant：
  可信失焦、持续 neutral、键盘/鼠标按钮清零、恢复后 stale 抑制与 fresh 恢复。
  visibilityState / document.hidden / visibilitychange 保留为 diagnostic。
- 最新 real-machine acceptance：**PASS**，transport、Alt+Tab、native minimize、
  stale suppression、fresh resume 全部通过；原生动作由 choreo.log 记录。
  Evidence：`D:\Dev\temp\rm-mqtt-acceptance\20260919-163513-254`。
- CDP mouse move 使用 `button: none`；stale 探针必须实际到达页面；
  arm 最多两次（每次等待 8 秒），OS phase 等待 120 秒，避免无限重试。

## P0-3 验证记录（2026-09-18）

- Vitest：66/66 PASS
- vue-tsc --noEmit：PASS
- npm run build：PASS
- cargo check --locked --offline：PASS
- cargo test：**无法在本机执行**（同 P0-2 已取证的系统级缺陷：本机 kernel32
  不导出 WakeByAddressSingle，项目链接产物无法加载；与本次修改无关）。
  测试编译通过（Finished test profile）。
- 替代验证：将 BoundedStdinWriter 及 4 个测试原样提取为独立 rustc --test
  程序（纯 std 链接，不受项目链接集影响），实机运行 4/4 PASS（29.3s，
  含真实不读 stdin 子进程的 write 超时 + kill 解除阻塞 + join 正常返回）。

## P0-2 验证记录（2026-09-18）

- Vitest：66/66 PASS
- vue-tsc --noEmit：PASS
- npm run build：PASS
- cargo check --locked --offline：PASS
- cargo test：**无法在本机执行**（编译通过，测试 exe 启动即 0xC0000139）。取证：本机
  kernel32.dll 不导出 WakeByAddressSingle/WaitOnAddress（GetProcAddress=0，
  kernelbase.dll 正常导出，Sleep 等常规导出正常——疑似修改版 Windows 镜像），
  而 shark-client 链接产物（测试 exe 与主程序 exe 均含 KERNEL32!WakeByAddressSingle
  导入）因此无法加载。最小 hello-world GNU 工具链二进制可正常运行，证明工具链本身
  无问题；该缺陷先于 P0-2 存在，与本次修改无关。
