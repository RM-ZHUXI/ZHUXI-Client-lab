# SharkClient 代码地图（Codebase Map）

> 面向新手的项目导览。先读这一份，再动手改代码。
> 版本基线：上游 commit `e3be0ee`（v1.0.0，RoboMaster 2026 赛季）。

## 这是什么项目？

一个**多机器人地面站客户端**：你在电脑上打开它，就能同时看到
机器人的比赛状态（血量、分数、判罚……）、摄像头画面（H.265 视频），
并且可以发送控制指令（键盘鼠标、自定义数据）给机器人。

技术组成（Tauri 2 桌面应用）：

| 层 | 技术 | 位置 |
| --- | --- | --- |
| 界面层 | Vue 3 + Pinia + TypeScript | `src/`（前端） |
| 桌面壳 | Tauri 2（Rust） | `src-tauri/`（后端） |
| 消息通道 | MQTT（rumqttc）+ Protobuf | `src-tauri/src/mqtt_client.rs` + `src/mqtt/` |
| 视频通道 | UDP 分片组帧 + 后端 H.265 解码/MJPEG 输出 | `src-tauri/src/udp_bridge/` + `video_decoder/` |

一句话概括数据流：**比赛数据走 MQTT，视频走 UDP，前端负责显示，Rust 负责收发。**

---

## 前端骨架（`src/`）

| 路径 | 作用 |
| --- | --- |
| `src/views/Dashboard.vue` | 主页面：视频 + HUD + 控制面板（约 6700 行，最大文件） |
| `src/views/Settings.vue` | 设置页：MQTT / UDP / 解码器 / AI 等配置 |
| `src/views/Telemetry.vue` | 遥测页：机器人数值详情 |
| `src/views/CustomDataConfig.vue` | 自定义数据块配置页 |
| `src/components/` | UI 单元：HUD 元素、控制面板、状态条等 |
| `src/components/Dashboard/` | Dashboard 专用组件（VideoSourceManager 视频源管理等） |
| `src/store/` | Pinia 状态（见下） |
| `src/mqtt/` | MQTT 解码（worker + protobuf 解码器） |
| `src/generated/mqtt-proto.json` | **由 messages.proto 预编译的协议 JSON（已随仓库发布）** |
| `src/utils/mqtt_protocol.ts` | protobuf 类型定义 + 消息类型转换辅助 |
| `src/utils/mqtt_protocol_constants.ts` | 枚举/常量（阶段、状态、罚牌类型……） |
| `src/api-shim.ts` | **前端与 Rust 之间的“总接线板”**：所有 Tauri 命令调用、事件监听、UDP 帧 Channel、MQTT 队列都在这 |

## 后端骨架（`src-tauri/src/`）

| 路径 | 作用 |
| --- | --- |
| `lib.rs` | Tauri 入口：注册全部命令、管理窗口、启动各模块状态 |
| `config.rs` | 配置读写：settings / YAML / Dashboard 布局 / HUD 模板 / 图形 |
| `mqtt_client.rs` | MQTT 客户端（rumqttc）：连接、订阅、发布、批量事件推送 |
| `mqtt_client/local_broker.rs` | 内置本地 MQTT broker（调试用） |
| `udp_bridge.rs` | UDP 接收主循环：socket、组帧调度、H.265 后台解码队列、MJPEG 服务器 |
| `udp_bridge/assembly.rs` | 分片组帧（零分配重排缓冲） |
| `udp_bridge/codec_detect.rs` | H.265 / MJPEG 码流嗅探 |
| `udp_bridge/mjpeg.rs` | MJPEG 服务端（供旧前端显示） |
| `udp_bridge/stats.rs` | 统计计数 |
| `video_decoder.rs` | 解码器选择入口（native / gpu 后端） |
| `video_decoder/native.rs` | libde265 软解（C FFI） |
| `video_decoder/gpu.rs` | GPU 解码路径 |
| `video_decoder_internal.rs` + `ffmpeg_ffi.rs` | 内嵌 FFmpeg 解码（feature `internal-ffmpeg`，默认不编译） |
| `shm_bridge.rs` | AI 检测共享内存 + Named Pipe（可选外置 AI，默认不启动） |
| `main.rs` | 程序入口（仅调用 lib 的 run()） |

## 配置资源（`resources/`）

| 文件 | 作用 |
| --- | --- |
| `RobotConfig.yaml` | 机器人显示元数据 + ID 映射 + 自定义数据 proto 路径 |
| `RoboSelect.yaml` | 机器人选择面板 |
| `MessageMQTTConfig.yaml` | MQTT 消息弹窗通知规则 |
| `MessageMQTTConfig` 之外的 `MapConfig/` `Map.png` | 地图标定与底图 |
| `HUDPanel/` `CustomElement/` | HUD 面板与元素 XML 描述 |
| `CustomByteBlockConfigs/` `CustomData/` | 各兵种自定义字节块 proto |
| `DashboardConfig/` | Dashboard 布局预设 |

---

# 三条核心链路

## A. 比赛状态数据（MQTT 下行）

```
RoboMaster Event Server（裁判系统 / 官方服务器）
        ↓ MQTT 发布（broker 默认 mqtt://192.168.12.1:3333）
Rust: src-tauri/src/mqtt_client.rs
        （rumqttc 订阅，16ms 批量或 64 条一包，emit 事件 "mqtt-message-batch"）
        ↓ Tauri event（Rust → 前端）
前端: src/api-shim.ts
        （listen("mqtt-message-batch") → 入队 → 派发给 decoder worker）
        ↓ worker 线程
前端: src/mqtt/mqttDecoder.worker.ts + src/mqtt/mqttPayloadDecoder.ts
        （protobufjs 用 src/generated/mqtt-proto.json 解码；
          topic 末段就是消息名，如 GameStatus；失败时回退 JSON 解析）
        ↓ 回调
Pinia: src/store/modules/mqtt_data.ts
        （handleMessage() 按消息类型分发 → updateGameStatus / updateRobotDynamicStatus …）
        ↓ 响应式
Vue UI: src/views/Dashboard.vue（状态栏 / HUD / 血量…）、MessageWindow 与 Dashboard 子组件
```

`src/views/Telemetry.vue` 是独立的本地模拟页面，不消费这条 MQTT/Pinia 链路。

**订阅哪些主题**：`src/components/Dashboard/constants.ts` 的 `DEFAULT_MQTT_CONFIG.topics`
（GameStatus、GlobalUnitStatus、RobotStaticStatus、CustomByteBlock 等 26 个，
主题名 = proto 消息名，无前缀）。

## B. 视频（UDP → H.265 → UI）

```
RoboMaster 视频发送端（机器人图传）
        ↓ UDP 分片（默认端口 3334）
Rust: src-tauri/src/udp_bridge.rs（udp_stream_start 命令）
        ↓ 帧头解析：8 字节 [frame_number(2B) | fragment_index(2B) | total_size(4B)]
Frame Assembly: src-tauri/src/udp_bridge/assembly.rs
        （分片按序写入预分配缓冲，乱序一次重排，超时 120ms 丢弃残缺帧）
        ↓ 整帧数据
Codec Detect: src-tauri/src/udp_bridge/codec_detect.rs
        （识别 H.265 / MJPEG，标关键帧）
        ↓ 4 字节 IPC 头 [type(1B) | keyframe(1B) | reserved(2B)] + 载荷
Tauri Channel（Rust → 前端二进制通道，api-shim.ts 的 frameChannel）
        ↓
前端: src/api-shim.ts（dispatchChannelFrame → 分发给解码/显示）
        ↓
Decoder（当前实现）：
        · `udp_stream_start` 强制 `output_codec = "mjpeg"`，压缩码流不再交给前端 WebCodecs
        · H.265 在 Rust `SmartDecoder` 中解码：启用 feature 时 internal FFmpeg 优先；
          默认构建则外部 FFmpeg/GPU 优先，失败回退 libde265 CPU
        ↓ YUV → JPEG → 后端本机 MJPEG HTTP 流（极少数情况走 JPEG Channel）
Video UI: src/views/Dashboard.vue 内 `<img>`/Canvas 渲染，HUD 在其上叠加
        ↓
画面显示（HUD 叠加：准星 / 血量 / 边框，由 resources/HUDPanel + CustomElement XML 描述）
```

## C. 上行消息（UI → MQTT 发布）

项目**已有完整实现**（proto 内定义 KeyboardMouseControl / CustomControl /
MapClickInfo / MapClickInfoNotify 等上行消息）：

```
UI 动作（键盘 / 鼠标 / 控制面板按钮）
        ↓
前端: src/components/RoboControl.vue、AmmoPurchaseMenu.vue、src/views/Dashboard.vue 等
        （构造 payload 对象，调用 window.api.mqtt.publish({ messageType, payload })）
        ↓
前端: src/api-shim.ts
        （encodeMqttCommandPayload()：protobufjs 按 mqtt-proto.json 编码为二进制；
          KeyboardMouseControl 有专门编码路径）
        ↓ invoke("mqtt_publish")（Tauri IPC）
Rust: src-tauri/src/mqtt_client.rs（publish_internal → rumqttc publish）
        ↓ MQTT 发布
Event Server（broker 转发到服务器）
```

---

## 新手最容易改错的地方

1. **主题名不能随便改**：前端按“主题末段 = proto 消息名”解码。
2. **协议文件是“冻结基线”**：`UDP-MQTT Server/proto/messages.proto` 与
   `src/generated/mqtt-proto.json` 一一对应；改 proto 必须重新跑
   `npm run generate:mqtt-proto` 并提交新 JSON。
3. **视频 UDP 头是自定义协议**（8 字节帧头），发送端与接收端必须一致。
4. **Dashboard.vue 是巨型文件**（约 6700 行），多数 UI 逻辑都在里面；
   新功能尽量从它里面拆组件，不要继续往里堆。
5. **AI 检测是可选外置进程**（shm_bridge），默认不启动，Milestone 0 不要碰。

---

# 函数级链路附录（Milestone 1）

> 本附录按当前工作树做只读考古。行号对应 2026-08-19 工作树；协议文件未修改。

## 1. MQTT 下行：broker 到 Vue

1. `src/views/Dashboard.vue:1915` `connectMqtt()` 把 `brokerUrl` 拆成 host/port，附上车辆 ID 形成的 `clientId` 与 `DEFAULT_MQTT_CONFIG.topics`，调用 `window.api.mqtt.connect()`；`src/api-shim.ts:785` 转成 `invoke('mqtt_connect')`。
2. `src-tauri/src/mqtt_client.rs:183` `mqtt_connect()` 先终止旧连接，建立容量 50 的 rumqttc client/event loop；ConnAck 后以默认 QoS 1 逐项订阅。首次连接等待 ConnAck 最多 5 秒（`:370-392`），失败会终止任务，不进入无限重连；只有至少成功连接过一次的异常断线才按 1 秒起、最大 30 秒指数退避重连（`:297-357`）。keep-alive 默认 10 秒、clean session 默认 true、auto reconnect 默认 true（`:53-62`, `:156-177`）。
3. 每个 `Incoming::Publish` 形成 `{topic, payload: Vec<u8>}`。`pending_messages` 达 64 条或 16 ms interval 到期时，`emit_mqtt_message_batch()` 发出 Tauri 事件 `mqtt-message-batch`（`mqtt_client.rs:14-15`, `:133-139`, `:238-295`）。
4. `src/api-shim.ts:841` 同时监听兼容事件 `mqtt-message` 与批量事件 `mqtt-message-batch`。`createMqttMessageQueue()` 的 raw/result 队列上限均为 4096，溢出丢最旧项；每次给 worker 最多 128 条，worker 单飞；解码结果在 animation frame 中按 8 ms/32 条预算回调 UI（`:163-167`, `:357-515`）。
5. `src/mqtt/mqttDecoder.worker.ts:13` 顺序调用 `decodeMqttEventPayload()`。`src/mqtt/mqttPayloadDecoder.ts:68` 取 topic 的最后一个 `/` 段、再取最后一个 `.` 段作为 protobuf message name；使用唯一运行时 schema `src/generated/mqtt-proto.json` 解码。protobuf 失败后尝试 UTF-8 JSON；两者都失败则 `parseSuccess=false`（`:73-127`）。
6. `src/utils/mqtt_protocol.ts:596` 的 `PASCAL_TO_MESSAGE_TYPE` 把 PascalCase 消息名映射为 store 的 snake_case `MessageType`；`parseTopicType()` 还保留带前缀、旧 snake_case topic 的兼容规则（`:643-749`）。
7. `src/views/Dashboard.vue:786` 先过滤键鼠回显与解码失败；高频状态类型按 `messageType:topic` 只保留最新值，其余重要消息队列上限 256，再按每帧 6 ms/48 条交给 `handleDashboardMqttMessage()`（`:642-808`）。该函数调用 `src/store/modules/mqtt_data.ts:1137` `handleMessage()`。
8. `handleMessage()` 当前显式处理 18 个内部类型：比赛、全局单位/后勤/特殊机制、事件、静态/动态/位置/模块/受伤/复活、CustomByteBlock、Buff、判罚、雷达、哨兵、能量机关、空中支援（`mqtt_data.ts:1160-1232`）。未处理类型只在 verbose 模式记录。
9. Pinia 的响应式状态由 `Dashboard.vue`、`MessageWindow.vue` 以及 Dashboard 子组件消费；例如全局血量数组由 `updateGlobalUnitStatus()` 按每队 7 个元素映射为红 1..7、蓝 101..107（`mqtt_data.ts:735-745`）。`Telemetry.vue` 是独立的本地模拟页面，不在这条链路上。

默认订阅的 26 个 topic（`src/components/Dashboard/constants.ts:84-118`）：`GameStatus`, `GlobalUnitStatus`, `GlobalLogisticsStatus`, `GlobalSpecialMechanism`, `Event`, `RobotInjuryStat`, `RobotRespawnStatus`, `RobotStaticStatus`, `RobotDynamicStatus`, `RobotModuleStatus`, `RobotPosition`, `Buff`, `PenaltyInfo`, `RobotPathPlanInfo`, `RadarInfoToClient`, `CustomByteBlock`, `TechCoreMotionStateSync`, `RobotPerformanceSelectionSync`, `DeployModeStatusSync`, `RuneStatusSync`, `SentryStatusSync`, `DartSelectTargetStatusSync`, `SentryCtrlResult`, `AirSupportStatusSync`, `MapClickInfoNotify`, `CommonCommand`。

## 2. MQTT 上行：UI 到 broker

1. 生产键鼠路径：`src/components/RoboControl.vue:25-27` 以 75 Hz timer 调 `emitControlFrame()`；只有鼠标运动、按键/按钮保持、状态变化，或空闲 250 ms 心跳到期才 emit（`:156-195`）。`Dashboard.vue:2709` 接收 `control-frame`。
2. `Dashboard.vue:2647` `publishKeyboardMouseControl()` 要求 MQTT 状态为 connected；未连接时不发送并最多每 3 秒警告一次。只允许 1 个 publish in-flight，拥塞时合并为一个 queued frame；发布失败最多每秒警告一次，不自动重试。释放捕获时强制发送全零帧（`:2647-2721`）。
3. 调用参数固定为 topic/messageType `KeyboardMouseControl`、QoS 0（`Dashboard.vue:635-640`, `:2674-2679`）。
4. `src/api-shim.ts:322` `encodeMqttCommandPayload()` 对 KeyboardMouseControl 走手写 protobuf varint 编码（字段 1..7，含 int32/uint32 校验）；其他类型由 `mqtt-proto.json` 的 `lookupType/verify/fromObject/encode` 编码（`:236-337`）。
5. `src/api-shim.ts:787` 调 `invoke('mqtt_publish')`；`src-tauri/src/mqtt_client.rs:415` `publish_internal()` 要求 client 存在，再调用 rumqttc `AsyncClient.publish(topic, qos, retain, payload)`。失败作为 `Publish failed` 返回；无重试队列（`:415-450`）。
6. 调试/命令面板 `src/components/MqttCommandPanel.vue:349-393` 实际可触发 10 类上行：`KeyboardMouseControl`, `CustomControl`, `MapClickInfoNotify`, `AssemblyCommand`, `RobotPerformanceSelectionCommand`, `HeroDeployModeEventCommand`, `RuneActivateCommand`, `DartCommand`, `SentryCtrlCommand`, `AirSupportCommand`。`src/components/Dashboard/RoboModeSettings.vue:222-239` 也发 `RobotPerformanceSelectionCommand`。Dashboard 的远程购弹及若干兵种动作仍是 TODO，不构成实际上行（`Dashboard.vue:2584-2586`, `:2728-2759`）。

## 3. UDP 视频：数据报到画面

1. 用户选择 UDP 视频源后，`Dashboard.vue:2285` `connect()` 才调用 `startUdpStream()`；启动时先解析 codec 能力、注册 frame/stats listener，再由 `src/api-shim.ts:721-738` 创建 Tauri binary `Channel` 并 `invoke('udp_stream_start')`。默认不会监听 UDP。
2. `src-tauri/src/udp_bridge.rs:225` `udp_stream_start()` 串行化 start/stop、停止旧任务、重置统计，以 `host:port` bind UDP socket。接收缓冲取 UI 值，否则 4 MiB；默认 UI 为 `0.0.0.0:3334` 与 4 MiB（`constants.ts:60-66`; `udp_bridge.rs:254-296`）。当前后端无条件把输出 codec 强制为 `mjpeg` 并启动 loopback MJPEG server（`udp_bridge.rs:298-319`）。
3. 接收循环使用 65,536 B 数据报缓冲、最多 16 个并行组帧、8 个复用 frame buffer（`udp_bridge.rs:431-450`）。每个数据报前 8 B 按网络字节序解析为 `[frame_number:u16 | fragment_index:u16 | total_frame_size:u32]`（`:646-657`）。帧大小必须为 1..16 MiB（`:659-675`）。
4. 单包完整帧直接嗅探；多分片帧由 `FrameAssembly::write_fragment()` 写入预分配缓冲。重复分片跳过，最多 16,384 个 fragment；乱序只在 finalize 时按 index 重排（`assembly.rs:19`, `:80-185`）。并行帧满 16 时丢最旧帧；残帧 120 ms 超时，检查间隔 20 ms（`udp_bridge.rs:142-155`, `:633-643`, `:707-719`）。
5. `codec_detect.rs:133` 先识别 JPEG SOI；否则扫描 Annex-B NAL。H.265 IRAP 16..21、H.264 IDR 5 被标为关键帧（`:80-167`）。未知类型仍进入后续兜底/丢弃逻辑。
6. H.265 进入容量 6 的连续解码队列；初始与错误恢复时必须等关键帧。溢出策略保持短延迟并在需要时清队列等待下一关键帧；解码错误清空队列并重置 decoder（`udp_bridge.rs:147-169`, `:505-578`, `:962-1068`）。后台发布还受 `MJPEG_FALLBACK_MAX_FPS` 节流，过快的已解码帧记为 dropped old（`:478-518`）。
7. JPEG 输入直接 passthrough；H.265 由 `SmartDecoder` 解成 YUV，再编码 JPEG 并发布到本机 MJPEG broadcaster（`udp_bridge.rs:980-1003`, `:525-550`）。若没有 broadcaster，才通过 Channel 发送 4 B IPC 头 `[type, keyframe, 0, 0] + payload`（`:828-847`, `:917-959`）。
8. 前端 Channel 兜底由 `src/api-shim.ts:128` `dispatchChannelFrame()` 去掉 4 B 头并映射 type code；`Dashboard.vue:1658` 仅显示 JPEG，收到 H.264/H.265 压缩帧会警告并丢弃。正常当前路径是 `<img>` 直接消费后端 MJPEG URL（`Dashboard.vue:1739-1824`）。

## 4. 解码器选择

1. `src-tauri/src/video_decoder.rs:208` `SmartDecoder::new()` 的优先级是：若构建启用 `internal-ffmpeg`，先尝试内嵌 libavcodec；否则/失败后尝试外部 FFmpeg GPU backend；再失败则创建 vendored libde265 CPU backend（`:208-245`）。`src-tauri/Cargo.toml:18-25` 默认 features 为空，因此默认构建不会编译 internal FFmpeg。
2. GPU/进程死亡或解码错误会切到 CPU 并对当前输入重试；CPU 路径失败直接向上返回（`video_decoder.rs:248-286`）。libde265 使用最多 4 个 worker thread，并抑制 faulty pictures（`video_decoder/native.rs:87-123`）。
3. `get_decode_capabilities()` 返回：native 总是 true、是否找到外部 FFmpeg、internal feature 是否启用、支持 `[h265,mjpeg]`、三种 backend 的 availability/description，以及当前选择策略字符串（`video_decoder.rs:301-332`）。
4. `Dashboard.vue:2071` 无论用户选 `auto`/`h265`/`h264`，当前都解析为 `mjpeg` renderer；H.264 前端解码已移除。因此旧文档中“WebCodecs 默认解码”不是当前代码事实。

## 5. 配置与资源

1. 所有 Rust 配置命令先由 `src-tauri/src/config.rs:29` `get_resource_dir()` 搜索 Tauri resource dir、可执行文件相对目录、cwd 相对目录，均失败才回退 `resources/`。
2. `get_setting/save_setting` 读写 `get_cache_dir()/settings.json`；cache 可由 `SHARK_CACHE_DIR` 覆盖，否则在 bundle root 的 `Cache`（`config.rs:141-219`）。
3. `read_yaml_config(filename)` 是通用 YAML 入口（`:222-237`）。`get_robot_config()` 固定读 `RobotConfig.yaml`，被 Dashboard 与 MQTT store 使用：加载名称→ID/team/type 映射及 `customDataProto`；`get_robot_types()` 固定读 `RoboSelect.yaml`，供 Dashboard 选择列表使用（`:611-619`; `Dashboard.vue:3042-3064`; `mqtt_data.ts:254-273`, `:1013-1059`）。
4. `CustomByteBlock` 的 `data` 先经 RobotConfig 选择兵种 proto，再调用 `window.api.parseCustomData()`（`mqtt_data.ts:1090-1131`）。但当前 `api-shim.ts:572-575` 的 `parseCustomData` 是返回 null 的占位实现，Rust invoke handler 也没有对应解析命令；这是“配置存在但解析链未落地”的事实，不应误写成已完成解析。
5. `MessageMQTTConfig.yaml` 由 `MessageWindow.vue:353-365` 通过 `read_yaml_config` 加载，决定通知规则与展示参数；失败回退空规则。
6. `HUDPanel/*.xml` 由 `hud_get_templates()` 枚举并由 Pinia `hud-templates` store 解析；保存/改名/删除后发 `hud-template-changed`（`config.rs:89-100`, `:403-499`; `hud-templates.ts:264-371`）。
7. `CustomElement/{Basic,Dynamic,Fix}/*.xml` 由 `graphic_get_all_categories()` 读取；DrawingLayer 对 `Fix` 分类执行列表/保存/删除（`config.rs:500-608`; `HudContextMenu.vue:65`; `DrawingLayer.vue:1774-1865`）。
8. `DashboardConfig/*.xml` 由 list/load/save/delete/check-panel-usage 命令管理，并由 `DashboardConfigManager.vue` 应用布局（`config.rs:240-385`; `DashboardConfigManager.vue:228-436`）。
9. `Map.png` 被 `Telemetry.vue:379` 与 `Dashboard/MiniMap.vue:35` 直接以 `/Map.png` 使用。`MapConfig/USIng.xml` 在当前 `src/`/`src-tauri/` 没有读取调用；`api-shim.ts:618-623` 的 mapConfig API 仍为空占位。因此它是现有资源而非当前生效的标定链。
10. `VehiclePhysics/*.xml` 有前端 loader，但 `api-shim.ts:776-777` 的相关 API 仍是空/null；`resources/physics/terrain_data.json` 在当前源码无消费者。`robots_pic` 路径由 `RobotStateManager.vue:186-187` 构造，但仓库资源只有一个 hero 图片，需按实际打包静态目录验证。

## 6. 启动时序与失败容忍

1. `src-tauri/src/main.rs` 调 `lib::run()`；`run()` 依次安装 panic hook、初始化 tracing、打印诊断，然后向 Tauri builder 注入 `UdpBridgeState`、`MqttState`、`PipeServerState`、`PipeClientState`（`lib.rs:196-207`）。
2. setup 用配置创建隐藏主窗口，WebView 数据目录指向 `Cache/WebView`，随后设全屏。Rust 监听 `frontend-ready` 后 show/focus；若前端 JS 未发信号，2 秒后兜底显示（`lib.rs:108-119`, `:207-229`）。
3. `src/main.ts:31` 动态加载 `api-shim`，创建 Vue、安装 Pinia、mount `App`，再 emit `frontend-ready`；非 Tauri 环境的 emit 失败被静默忽略（`:31-53`）。
4. `App.vue` 默认当前页是 Dashboard，`keep-alive` 挂载该组件；其 `onMounted` 顺序为：加载 HUD 模板→nextTick 后加载面板组件→只查询外置 AI pipe 状态→查询 UDP 状态→注册 UDP/MQTT 监听→查询 MQTT 与本地 broker 初态→注册快捷键/枚举摄像头→加载 RobotConfig/RoboSelect→尝试 MQTT 自动连接→再次加载 HUD 模板（`Dashboard.vue:2927-3073`）。HUD 被加载两次是当前事实。
5. 失败容忍：HUD/config/设备/MQTT/UDP 查询大多 catch 后记录并继续；AI 默认只查询、不启动；UDP 只查询、不自动 bind；MQTT 会自动连默认 broker，但首次 ConnAck 5 秒超时后 Rust 主动停止连接任务，应用继续运行（`Dashboard.vue:2940-3069`; `mqtt_client.rs:370-392`）。
6. Dashboard 卸载会注销 UDP/MQTT listener、清队列和资源；因 App 使用 keep-alive，切页通常触发 `onDeactivated()`，它只移除按键监听并 cleanup 视频，不销毁 MQTT listener（`Dashboard.vue:3075-3133`）。
