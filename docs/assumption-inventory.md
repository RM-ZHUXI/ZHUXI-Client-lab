# RoboMaster 2026 Assumption Inventory

> 基线：当前 `season-2027` 工作树的 2026 客户端实现；盘点日期：2026-08-19。本文只记录代码事实，不推测 2027 协议。`UNKNOWN` 表示必须等待官方资料或运行验证。

## 摘要

- 共 51 条：协议 10、UDP/视频 12、网络默认值 4、赛季领域 8、资源/地图 4、运行时/架构 9、构建/存储 4。
- 状态：KEEP 13、MODIFY 20、ADD 1、UNKNOWN 16、LOCAL ONLY 1。
- 每条 baseline risk R1–R15 均已建立对应关系，见文末交叉核对。

## 协议与消息

### A-001 Topic 末段决定 protobuf 消息名
- 假设内容: MQTT topic 按 `/` 取最后一段，再按 `.` 取最后一段，结果必须能在 schema 中找到同名 message。
- 证据位置: `src/mqtt/mqttPayloadDecoder.ts:68-86`
- 2026 语义: `GameStatus`、`prefix.GameStatus`、`x/GameStatus` 都按 `GameStatus` 解码。
- 2027 影响: 若 topic 命名不再等同消息名，全部下行解码失败。
- 验证方式: 对照 2027 topic 表与 proto；用真实 broker 抓包回放。
- 状态: UNKNOWN

### A-002 mqtt-proto.json 是 MQTT 编解码唯一运行时 schema
- 假设内容: 下行 worker 与通用上行编码都从 `src/generated/mqtt-proto.json` 创建 protobufjs Root。
- 证据位置: `src/mqtt/mqttPayloadDecoder.ts:1-24`; `src/api-shim.ts:169-183,322-337`
- 2026 语义: `.proto` 本身不在运行时直接加载，JSON 必须与其同步。
- 2027 影响: 新字段/消息若未重新生成 JSON，UI 无法正确收发。
- 验证方式: 官方 proto 发布后生成 JSON，并做 message/field diff 与往返编码测试。
- 状态: MODIFY

### A-003 默认订阅列表固定为 26 个 topic
- 假设内容: Dashboard 默认订阅 26 个 PascalCase 无前缀主题。
- 证据位置: `src/components/Dashboard/constants.ts:84-118`
- 2026 语义: 列表覆盖 2026 下行消息及少量通知/通用命令。
- 2027 影响: 新消息不会自动订阅，改名消息会静默缺失。
- 验证方式: 与 2027 官方订阅清单逐项集合对比。
- 状态: MODIFY

### A-004 内部 MessageType 映射表必须同步协议
- 假设内容: topic 先经 `PASCAL_TO_MESSAGE_TYPE` 映射为 snake_case union，未知项变成 `unknown`。
- 证据位置: `src/utils/mqtt_protocol.ts:507-539,596-641,652-749`
- 2026 语义: UI 不直接以 proto message name 分发。
- 2027 影响: 仅更新 proto 不足以让新消息进入 store。
- 验证方式: 对 schema message 集、默认 topic 集、映射表做三方一致性测试。
- 状态: MODIFY

### A-005 Store 只显式消费 18 类消息
- 假设内容: `handleMessage()` switch 仅处理比赛/机器人/判罚/雷达/哨兵/能量机关/空援等 18 类，其余默认忽略。
- 证据位置: `src/store/modules/mqtt_data.ts:1137-1232`
- 2026 语义: 默认订阅中的部分 sync/command 消息虽可解码，但不会更新 store。
- 2027 影响: 新机制即使收到也不会显示。
- 验证方式: 建立 topic→MessageType→handler 覆盖矩阵并用 fixture 逐条驱动。
- 状态: ADD

### A-006 Protobuf 失败可回退 UTF-8 JSON
- 假设内容: protobuf decode 异常后，把 payload 当 UTF-8 JSON；再失败才标记不可解码。
- 证据位置: `src/mqtt/mqttPayloadDecoder.ts:83-125`
- 2026 语义: 兼容调试 broker 的 JSON 消息，但也可能掩盖 schema/topic 不匹配。
- 2027 影响: 协议迁移错误可能表现为部分“成功”的 JSON 而非硬失败。
- 验证方式: 分别回放合法 protobuf、合法 JSON、随机字节并检查 parseSuccess。
- 状态: KEEP

### A-007 CustomByteBlock 选择依赖当前机器人与 RobotConfig
- 假设内容: 当前机器人名称映射到 type，再从 `customDataProto` 选择兵种 proto。
- 证据位置: `src/store/modules/mqtt_data.ts:997-1059`; `resources/RobotConfig.yaml:5-20`
- 2026 语义: 七种兵种各有一个自定义字节块 schema。
- 2027 影响: 兵种或数据布局变化必须同步 RobotConfig 与 proto 资源。
- 验证方式: 对每个选择项发送对应 CustomByteBlock fixture。
- 状态: MODIFY

### A-008 CustomByteBlock 实际解析 API 尚未落地
- 假设内容: Store 调 `window.api.parseCustomData()`，但 api-shim 当前只返回 null，Rust handler 也未注册解析命令。
- 证据位置: `src/store/modules/mqtt_data.ts:1090-1131`; `src/api-shim.ts:572-575`; `src-tauri/src/lib.rs:231-288`
- 2026 语义: 配置链存在，当前 Tauri 实现不能证明自定义块被真实解析。
- 2027 影响: 任何 2027 自定义数据扩展都缺少可用基线。
- 验证方式: 运行时注入非空 fixture 并检查 store；当前预期得到 null，需人类确认是否另有注入层。
- 状态: UNKNOWN

### A-009 实际可触发 10 类上行命令
- 假设内容: 命令面板可发 KeyboardMouseControl、CustomControl、MapClickInfoNotify、AssemblyCommand、RobotPerformanceSelectionCommand、HeroDeployModeEventCommand、RuneActivateCommand、DartCommand、SentryCtrlCommand、AirSupportCommand。
- 证据位置: `src/components/MqttCommandPanel.vue:349-393`
- 2026 语义: topic 与 messageType 都直接使用 proto message 名。
- 2027 影响: 删除/改名/字段变化会使 verify 或 broker 路由失败。
- 验证方式: 用测试 broker 记录十个 topic 与二进制解码结果。
- 状态: UNKNOWN

### A-010 上行 publish 没有重试队列
- 假设内容: rumqttc publish 失败直接返回错误；前端只显示/节流日志，不重发业务命令。
- 证据位置: `src-tauri/src/mqtt_client.rs:415-450`; `src/views/Dashboard.vue:2672-2703`; `src/components/MqttCommandPanel.vue:317-339`
- 2026 语义: 控制消息偏实时，允许失败而不补发。
- 2027 影响: 若新增必须可靠送达的交易/协同命令，需要不同语义。
- 验证方式: 断网、断 broker、QoS 0/1 场景下观测消息次数。
- 状态: MODIFY

## UDP 与视频

### A-011 UDP 帧头固定为 8 字节
- 假设内容: 每个数据报使用 `[frame_number:u16|fragment_index:u16|total_frame_size:u32]`。
- 证据位置: `src-tauri/src/udp_bridge.rs:128-145,646-657`
- 2026 语义: 头中没有 payload 长度、总分片数、codec、校验和或版本号。
- 2027 影响: 发送端头格式任何变化都会导致误组帧或全部丢弃。
- 验证方式: 与 2027 视频发送端协议逐字节对照并抓包解析。
- 状态: UNKNOWN

### A-012 UDP 数值字段使用大端序
- 假设内容: 帧号、分片序号与总大小均用 `from_be_bytes`。
- 证据位置: `src-tauri/src/udp_bridge.rs:653-657`
- 2026 语义: 发送端必须使用 network byte order。
- 2027 影响: 若改小端，数值将严重失真并触发大小检查。
- 验证方式: 抓取首包，手工按大/小端双解并与完整帧长度比对。
- 状态: UNKNOWN

### A-013 单帧上限为 16 MiB
- 假设内容: `total_frame_size` 必须在 1..16 MiB，超出即错误并丢包。
- 证据位置: `src-tauri/src/udp_bridge.rs:144-145,659-662`
- 2026 语义: 防止恶意/损坏头导致巨量分配。
- 2027 影响: 更高分辨率或低压缩关键帧可能被拒绝。
- 验证方式: 统计真实 2027 流的 P99/Pmax access-unit 大小。
- 状态: UNKNOWN

### A-014 单帧最多跟踪 16,384 个分片
- 假设内容: `fragment_index >= 16384` 不写入组帧。
- 证据位置: `src-tauri/src/udp_bridge/assembly.rs:14-20,83-90`
- 2026 语义: 给 1080p H.265 大 IDR 留出很高的分片上限。
- 2027 影响: 若 datagram 载荷极小或帧极大，可能永远不完整。
- 验证方式: 用发送端 MTU 与最大帧大小计算最坏分片数。
- 状态: KEEP

### A-015 残帧 120 ms 后丢弃
- 假设内容: 组帧从首片起 120 ms 超时，20 ms 周期清扫。
- 证据位置: `src-tauri/src/udp_bridge.rs:152-155,633-643`; `src-tauri/src/udp_bridge/assembly.rs:248-270`
- 2026 语义: 假设局域网低抖动，优先实时性而非完整性。
- 2027 影响: 无线链路、跨网段或更大帧可能提高误丢率。
- 验证方式: 采集分片到达跨度分布，并做 60/120/240 ms 回放对比。
- 状态: MODIFY

### A-016 最多保留 16 个并行残帧并丢最旧
- 假设内容: 新 frame_number 到来且 map 已满时，删除 `frame_order` 最旧项。
- 证据位置: `src-tauri/src/udp_bridge.rs:139-142,707-719`
- 2026 语义: 内存有界，重排序窗口最多 16 帧。
- 2027 影响: 抖动跨越更多帧会系统性丢旧帧。
- 验证方式: 注入跨 17 帧乱序包，核对 dropped 统计。
- 状态: MODIFY

### A-017 组帧池容量固定为 8
- 假设内容: 完成/丢弃帧的 Vec 最多回收到 8 个 buffer。
- 证据位置: `src-tauri/src/udp_bridge.rs:136-142,445-450`; `src-tauri/src/udp_bridge/assembly.rs:194-231`
- 2026 语义: 以少量常驻大 buffer 换取热路径少分配。
- 2027 影响: 更高并发组帧可能增加重新分配但不改变协议正确性。
- 验证方式: profile allocation 次数与常驻内存。
- 状态: KEEP

### A-018 H.265 解码队列容量为 6
- 假设内容: 压缩 access unit 只保留一个短、有界、连续的 FIFO。
- 证据位置: `src-tauri/src/udp_bridge.rs:147-169,461-470`
- 2026 语义: 以丢帧限制积压延迟。
- 2027 影响: 更高 FPS/分辨率下解码吞吐不足会频繁重同步。
- 验证方式: 压测不同码率并记录 queue depth、dropped old、waiting keyframe。
- 状态: MODIFY

### A-019 H.265 恢复依赖 IRAP 关键帧
- 假设内容: 初始/溢出/解码错误后跳过 delta frame，直到 NAL type 16..21。
- 证据位置: `src-tauri/src/udp_bridge/codec_detect.rs:80-84`; `src-tauri/src/udp_bridge.rs:505-578,1003-1068`
- 2026 语义: 假设码流周期性提供可独立重启的 IRAP。
- 2027 影响: 长 GOP 或关键帧标识变化会导致长时间黑屏。
- 验证方式: 统计 GOP 长度并从随机时间点开始解码。
- 状态: UNKNOWN

### A-020 Tauri Channel IPC 头固定为 4 字节
- 假设内容: fallback Channel 是 `[type:u8,keyframe:u8,0,0]+payload`，type 0/1/2/255 分别为 JPEG/H264/H265/unknown。
- 证据位置: `src-tauri/src/udp_bridge.rs:828-847,917-959`; `src/api-shim.ts:120-152`
- 2026 语义: 无时间戳、尺寸、序列号，前后端靠固定位置解释。
- 2027 影响: 扩展头字段必须同时升级两端。
- 验证方式: 构造四种 type code 的 Channel fixture。
- 状态: KEEP

### A-021 Codec 嗅探只识别 JPEG 与 Annex-B H.264/H.265
- 假设内容: JPEG 依赖 SOI `FF D8`，视频依赖 3/4 字节 Annex-B start code。
- 证据位置: `src-tauri/src/udp_bridge/codec_detect.rs:16-167`
- 2026 语义: 不识别 length-prefixed NAL、容器格式、AV1 等。
- 2027 影响: 码流封装变化会落入 unknown。
- 验证方式: 对首帧/关键帧字节做格式检测测试。
- 状态: UNKNOWN

### A-022 当前显示链强制后端 MJPEG
- 假设内容: `udp_stream_start()` 忽略请求的输出 codec 并固定为 `mjpeg`；前端压缩帧解码已移除。
- 证据位置: `src-tauri/src/udp_bridge.rs:298-319`; `src/views/Dashboard.vue:1655-1693,2071-2097`
- 2026 语义: H.265 在 Rust 解码、转 JPEG，由 loopback HTTP `<img>` 显示。
- 2027 影响: 码率/分辨率上升会增加 CPU JPEG 编码与本机传输成本。
- 验证方式: 运行真实视频，检查 decoderBackend、MJPEG URL、CPU/FPS。
- 状态: MODIFY

## 网络默认值

### A-023 MQTT 默认 broker 是 192.168.12.1:3333
- 假设内容: 首次 Dashboard 自动连接 `mqtt://192.168.12.1:3333`。
- 证据位置: `src/components/Dashboard/constants.ts:84-86`; `src/views/Dashboard.vue:3066-3069`
- 2026 语义: 默认指向 2026 比赛网络。
- 2027 影响: 网络规划变化会产生 5 秒失败等待。
- 验证方式: 对照现场网络表，并在设置持久化前做冷启动测试。
- 状态: MODIFY

### A-024 UDP 默认绑定 0.0.0.0:3334 且缓冲 4 MiB
- 假设内容: 用户启动 UDP 时监听所有 IPv4 interface 的 3334 端口。
- 证据位置: `src/components/Dashboard/constants.ts:60-66`; `src-tauri/src/udp_bridge.rs:254-290`
- 2026 语义: 接受任意来源，除非配置 sourceHost。
- 2027 影响: 端口/网卡/安全要求变化需调整。
- 验证方式: 对照发送端目标端口并用 `udp_stream_get_status` 验证 bind。
- 状态: MODIFY

### A-025 检测服务默认 ws://127.0.0.1:8000/ws/detect
- 假设内容: 检测 WebSocket 固定 loopback 8000 路径。
- 证据位置: `src/components/Dashboard/constants.ts:8-16`
- 2026 语义: AI 服务被假定在本机且手动启动。
- 2027 影响: 外置主机、TLS 或新 API 会失效。
- 验证方式: 以部署方案和服务 health check 核对。
- 状态: UNKNOWN

### A-026 其他设备默认值是 192.168.1.10 与 COM3
- 假设内容: 通用 IP 与串口默认分别为 `192.168.1.10`、`COM3`。
- 证据位置: `src/components/Dashboard/constants.ts:13-21`
- 2026 语义: 开发环境便利默认，不保证现场正确。
- 2027 影响: 设备寻址变化时误导首次配置。
- 验证方式: 搜索实际消费者并在硬件联调确认。
- 状态: UNKNOWN

## 赛季领域模型

### A-027 每队固定 7 台机器人
- 假设内容: 全局血量数组前 7 项映射红 1..7，后 7 项映射蓝 101..107。
- 证据位置: `src/store/modules/mqtt_data.ts:54-55,735-745`
- 2026 语义: 数组位置隐含队伍与 ID。
- 2027 影响: 队伍规模或数组排序变化会把血量写到错误机器人。
- 验证方式: 对照 2027 GlobalUnitStatus 字段说明与 fixture。
- 状态: MODIFY

### A-028 robotId 小于 100 即红方
- 假设内容: `getRobotTeam()` 只用 `<100` 判断红/蓝；配置约定红 1–99、蓝 101–199。
- 证据位置: `src/store/modules/mqtt_data.ts:714-720`; `resources/RobotConfig.yaml:22-42`
- 2026 语义: 队伍信息编码在 ID 区间。
- 2027 影响: 新实体或 ID 分配变化会误分类。
- 验证方式: 对照 2027 ID 表并遍历边界值测试。
- 状态: MODIFY

### A-029 七种兵种/角色集合固定
- 假设内容: hero、infantry、sentry、engineer、drone、balance、radar 是 RobotConfig 的完整 type 集合。
- 证据位置: `resources/RobotConfig.yaml:5-20`; `resources/CustomByteBlockConfigs/`
- 2026 语义: UI/自定义数据按七类组织。
- 2027 影响: 重装机器人或新无人机角色会缺配置、图片和协议。
- 验证方式: 与 2027 参赛手册及官方 ID/type 枚举比对。
- 状态: MODIFY

### A-030 RoboSelect 只列 14 个红蓝操作位
- 假设内容: 选择列表含英雄、两台步兵、工程、无人机、哨兵、雷达的红蓝项，不含 balance，也不含 5 号步兵。
- 证据位置: `resources/RoboSelect.yaml:1-14`; `resources/RobotConfig.yaml:27-42`
- 2026 语义: 可选择操作位是配置子集，与 RobotConfig mappings 也并非完全一致。
- 2027 影响: 新操作位不会获得 clientId/当前机器人上下文。
- 验证方式: 做 RoboSelect 与 robotMappings 双向集合 diff。
- 状态: MODIFY

### A-031 机器人缺消息时使用 600/240/150/60/45 默认上限
- 假设内容: maxHealth/maxHeat/maxChassisEnergy/maxBufferEnergy/maxPower 默认为 600/240/150/60/45，之后期待 RobotStaticStatus 覆盖。
- 证据位置: `src/store/modules/mqtt_data.ts:400-437,663-688`
- 2026 语义: 断流或静态消息迟到时 UI 仍显示 2026 风格比例。
- 2027 影响: 新数值体系下启动画面可能错误。
- 验证方式: 冷启动无 broker、仅动态消息、完整静态消息三场景截图比较。
- 状态: MODIFY

### A-032 基地/前哨默认血量为 5000/1500
- 假设内容: 全局状态初值与 reset 值写死为基地 5000、前哨 1500。
- 证据位置: `src/store/modules/mqtt_data.ts:180-199,1270-1287`
- 2026 语义: 服务器消息到达前提供占位赛季数值。
- 2027 影响: 建筑规则变化时状态条初始值错误。
- 验证方式: 与 2027 规则及 GlobalUnitStatus fixture 核对。
- 状态: MODIFY

### A-033 默认比赛时长为 600 秒
- 假设内容: 本地默认 match duration 为 `10*60`。
- 证据位置: `src/components/Dashboard/constants.ts:318-323`
- 2026 语义: 无 GameStatus 时使用十分钟语义。
- 2027 影响: 赛制时长变化会影响本地倒计时/进度表现。
- 验证方式: 对照赛制并测试服务器同步前后切换。
- 状态: UNKNOWN

### A-034 MapClickInfoNotify 目标数组按 7 字节初始化
- 假设内容: 命令面板以 `Uint8Array(7)` 表示目标 robot_id。
- 证据位置: `src/components/MqttCommandPanel.vue:254-265`
- 2026 语义: 与每队 7 台的范围分发模型耦合。
- 2027 影响: 客户端/机器人数量变化会截断或多余。
- 验证方式: 对照 proto 字段长度语义与服务端验收。
- 状态: UNKNOWN

## 地图与资源

### A-035 Map.png 是唯一直接加载的 2D 底图
- 假设内容: MiniMap 与 Telemetry 都硬编码 `/Map.png`，没有赛场选择参数。
- 证据位置: `src/components/Dashboard/MiniMap.vue:35`; `src/views/Telemetry.vue:379`
- 2026 语义: 单地图部署。
- 2027 影响: 新场地必须替换或引入资源选择。
- 验证方式: 检查打包静态资源与页面 network 请求。
- 状态: MODIFY

### A-036 USIng.xml 标定资源当前没有消费者
- 假设内容: `resources/MapConfig/USIng.xml` 存在，但 src/src-tauri 无读取调用，mapConfig shim 为空实现。
- 证据位置: `resources/MapConfig/USIng.xml:1-28`; `src/api-shim.ts:618-623`
- 2026 语义: 不能据文件存在断言运行中的小地图使用该标定。
- 2027 影响: 新地图若只替换 XML 可能完全不生效。
- 验证方式: 加入只读调用追踪或运行时 network/IPC 观察。
- 状态: UNKNOWN

### A-037 HUD 由 HUDPanel XML 与 CustomElement XML 驱动
- 假设内容: HUDPanel 枚举模板，CustomElement 分 Basic/Dynamic/Fix，前端 store/菜单解析内容。
- 证据位置: `src-tauri/src/config.rs:403-535`; `src/store/modules/hud-templates.ts:264-371`; `src/components/HudContextMenu.vue:65`
- 2026 语义: HUD 布局元素可通过资源扩展。
- 2027 影响: 新机制可复用框架，但需新增字段绑定与资源。
- 验证方式: 枚举所有 XML，检查 parser 与 componentMap 覆盖。
- 状态: KEEP

### A-038 所有配置资源经单一 get_resource_dir 搜索
- 假设内容: Rust 依次尝试 Tauri resource、exe 相对路径、cwd 相对路径，最后回退 `resources`。
- 证据位置: `src-tauri/src/config.rs:29-63`
- 2026 语义: dev 与 packaged 模式共享一套搜索入口。
- 2027 影响: 新资源放错目录时会因运行模式不同而失效。
- 验证方式: dev/release 两种模式输出实际 resolved path。
- 状态: KEEP

## 运行时与架构

### A-039 首次 MQTT 连接只等 5 秒
- 假设内容: 初次 ConnAck 超过 5 秒即停止旧连接并返回 error。
- 证据位置: `src-tauri/src/mqtt_client.rs:370-392`
- 2026 语义: 无 broker 时不无限阻塞/重连。
- 2027 影响: 高延迟认证或启动慢 broker 会被误判失败。
- 验证方式: 代理注入 4/6 秒 ConnAck 延迟。
- 状态: KEEP

### A-040 自动重连只覆盖“曾成功后断线”
- 假设内容: 首次连接错误直接退出；成功后断线才按 1 秒起、30 秒封顶指数退避。
- 证据位置: `src-tauri/src/mqtt_client.rs:238-357`
- 2026 语义: 冷启动失败等待用户/前端再次连接，运行中断线可恢复。
- 2027 影响: 现场 broker 晚启动时客户端不会自行持续发现。
- 验证方式: 分别测试 broker 晚启动与连接后重启。
- 状态: UNKNOWN

### A-041 键鼠采样 timer 为 75 Hz，但空闲仅 250 ms 心跳
- 假设内容: 控制循环每 13.33 ms 检查；无输入/变化时不每 tick 发送，只每 250 ms 发中性帧。
- 证据位置: `src/components/RoboControl.vue:25-27,156-195`
- 2026 语义: 活跃控制满足 75 Hz 采样意图，同时降低空闲流量。
- 2027 影响: 若官方要求严格固定 75 Hz 心跳，当前节流不符合。
- 验证方式: 捕获 10 秒活跃/空闲 topic 时间戳分布。
- 状态: UNKNOWN

### A-042 KeyboardMouseControl 最多一个 in-flight
- 假设内容: 发布拥塞时合并输入到一个 queued frame，旧的离散运动量可能被合并/覆盖。
- 证据位置: `src/views/Dashboard.vue:639,662-704`
- 2026 语义: 防止 IPC backlog，以最新控制优先。
- 2027 影响: 若控制语义改为不可合并事件，会丢动作。
- 验证方式: 人为延迟 publish，比较输入事件与 broker payload。
- 状态: KEEP

### A-043 UDP 默认不监听
- 假设内容: Dashboard mount 只查询 UDP 状态；只有用户选择/连接 UDP 视频源才调用 start。
- 证据位置: `src/views/Dashboard.vue:2285-2304,2951-2958`
- 2026 语义: 冷启动不占 3334 端口。
- 2027 影响: 若要求开机即收流，需要明确生命周期变化。
- 验证方式: 冷启动检查端口，再点击连接检查状态。
- 状态: KEEP

### A-044 AI 默认不自动启动
- 假设内容: mount 只查询 pipe status，Rust 诊断明确 external Python manual start。
- 证据位置: `src/views/Dashboard.vue:2940-2947`; `src-tauri/src/lib.rs:167-191`
- 2026 语义: 无 AI 服务时 UI 继续运行。
- 2027 影响: 若 AI 成为比赛必需能力，启动与故障策略需改变。
- 验证方式: 冷启动观察子进程、pipe 状态与日志。
- 状态: KEEP

### A-045 模拟数据默认关闭且仅按用户/视频触发
- 假设内容: RobotStateManager `enableSimulation` 默认 false，热量模拟也先检查该开关。
- 证据位置: `src/components/Dashboard/RobotStateManager.vue:68-74`; `src/views/Dashboard.vue:1154-1167,2350-2353`
- 2026 语义: 正常冷启动不应主动伪造状态。
- 2027 影响: Telemetry 看到的占位/默认值不能当真实比赛数据。
- 验证方式: 无 broker 冷启动检查 store 更新来源。
- 状态: KEEP

### A-046 前端 MQTT 队列采用有界丢旧策略
- 假设内容: 解码前/后各最多 4096；Dashboard 重要消息最多 256，高频类型只留最新。
- 证据位置: `src/api-shim.ts:163-167,392-405`; `src/views/Dashboard.vue:642-808`
- 2026 语义: UI 卡顿时优先恢复实时状态，而非保证每条事件可见。
- 2027 影响: 需要审计/交易语义的新消息可能被丢。
- 验证方式: burst 压测并核对 dropped log 与事件完整率。
- 状态: MODIFY

### A-047 解码器默认优先外部 FFmpeg/GPU，再回退 libde265
- 假设内容: default Cargo features 为空，internal FFmpeg 不编译；SmartDecoder 先试 GpuDecoder，失败才 CPU。
- 证据位置: `src-tauri/Cargo.toml:18-25`; `src-tauri/src/video_decoder.rs:196-286`
- 2026 语义: WebCodecs 不是当前默认；外部 FFmpeg 是否存在影响实际 backend。
- 2027 影响: 部署包未带 FFmpeg 时性能依赖 CPU libde265。
- 验证方式: 调 `get_decode_capabilities` 并检查真实 `decoderBackend`。
- 状态: KEEP

## 构建、生成与本机存储

### A-048 本机大型构建/缓存必须落 D:\Dev（LOCAL ONLY）
- 假设内容: CARGO_HOME、CARGO_TARGET_DIR、npm/pip/Playwright cache 与 TEMP 已重定向；大于 500 MB 禁止写 C:。
- 证据位置: `AGENTS.md:5-43`; `docs/storage-policy.md:7-49`; `docs/local-setup.md:23-39`
- 2026 语义: 这是本机事故防护，不是上游产品协议。
- 2027 影响: 不影响赛季功能，但所有后续构建仍必须遵守。
- 验证方式: 构建前运行 `scripts/storage-preflight.ps1`；本 Milestone 不执行构建。
- 状态: LOCAL ONLY

### A-049 messages.proto 注释编码与生成工具链耦合
- 假设内容: 基线记录指出 proto 注释为 GBK，生成脚本必须能跳过/处理；运行时依赖已生成 JSON。
- 证据位置: `docs/baseline-risks.md:38`; `scripts/generate-mqtt-proto-json.mjs:7-10`
- 2026 语义: 当前 JSON 可用，但重新生成有乱码/工具兼容风险。
- 2027 影响: 官方新 proto 编码变化或自动转换可能污染注释/生成结果。
- 验证方式: 在隔离副本生成并做语义 JSON diff，不覆盖冻结基线。
- 状态: UNKNOWN

### A-050 生成脚本硬编码带空格的 proto 路径
- 假设内容: 生成入口固定读取 `UDP-MQTT Server/proto/messages.proto`，predev/prebuild 依赖该位置存在。
- 证据位置: `scripts/generate-mqtt-proto-json.mjs:7-10`; `package.json:8-10,32`
- 2026 语义: 目录布局是构建契约的一部分。
- 2027 影响: 协议目录改名/外置会让构建前置步骤失败。
- 验证方式: 静态检查 package scripts 与生成脚本；不得在本 Milestone 执行生成。
- 状态: KEEP

### A-051 开发者本机视频路径是调试兜底
- 假设内容: 默认视频文件路径硬编码为 `e:\download\QQ20251121-132437.mp4`。
- 证据位置: `src/components/Dashboard/constants.ts:33-36`
- 2026 语义: 仅原开发机可能存在，不能作为发布资源。
- 2027 影响: 不应让它进入验收流程或自动播放。
- 验证方式: 新机器冷启动选择文件模式，确认需用户显式选择。
- 状态: MODIFY

## 最可能被 2027 打破的 Top 10

| 排名 | 编号 | 假设 | 证据位置 |
| --- | --- | --- | --- |
| 1 | A-001 | topic 末段仍等于 proto 消息名 | `mqttPayloadDecoder.ts:68-86` |
| 2 | A-003 | 默认 26 个订阅 topic 足够 | `constants.ts:84-118` |
| 3 | A-005 | 18 个 store handler 覆盖全部需展示状态 | `mqtt_data.ts:1137-1232` |
| 4 | A-027 | 每队仍固定 7 台且血量数组顺序不变 | `mqtt_data.ts:54-55,735-745` |
| 5 | A-028 | 红蓝 ID 仍按 `<100` 分界 | `mqtt_data.ts:714-720` |
| 6 | A-029 | 仍是七种兵种/角色集合 | `RobotConfig.yaml:5-20` |
| 7 | A-007 | CustomByteBlock 仍按兵种 proto 解释 | `mqtt_data.ts:997-1059` |
| 8 | A-011 | UDP 仍使用固定 8 字节帧头 | `udp_bridge.rs:128-145,646-657` |
| 9 | A-035 | 单一 Map.png 足以表达 2027 场地 | `MiniMap.vue:35`; `Telemetry.vue:379` |
| 10 | A-009 | 现有 10 类上行命令仍与服务端契约一致 | `MqttCommandPanel.vue:349-393` |

## baseline-risks R1–R15 交叉核对

| 风险 | 对应假设 |
| --- | --- |
| R1 协议写死 | A-001, A-002, A-004, A-009 |
| R2 topic 写死 | A-003 |
| R3 UDP/IPC header 写死 | A-011, A-012, A-020 |
| R4 自动 publish/retry | A-010, A-039, A-040 |
| R5 UI 与协议强耦合 | A-004, A-005, A-007, A-008 |
| R6 IP/port 写死 | A-023, A-024, A-025, A-026 |
| R7 本机路径写死 | A-051 |
| R8 robot type/ID 写死 | A-027, A-028, A-029, A-030 |
| R9 hero/engineer 等固定兵种 | A-007, A-029 |
| R10 地图写死 | A-035, A-036 |
| R11 2026 数值默认值 | A-031, A-032, A-033, A-034 |
| R12 视频实时性假设 | A-015, A-016, A-018, A-019 |
| R13 浏览器/解码器依赖 | A-022, A-047（并修正旧描述：当前非 WebCodecs） |
| R14 proto 源文件编码 | A-049 |
| R15 生成脚本耦合 | A-050 |

## 2027 Change Boundary 锚点

| 边界项 | MODIFY/ADD 的具体锚点 |
| --- | --- |
| Protocol | A-001–A-005, A-007–A-010, A-049–A-050 |
| UI / Domain State | A-004–A-005, A-027–A-034, A-037, A-046 |
| Custom Controller Input | A-009–A-010, A-041–A-042 |
| Inter-client Communication | A-009, A-034；官方是否有新消息仍 UNKNOWN |
| Robot Roles | A-007, A-027–A-030 |
| Map / Field | A-035–A-036；新元素可复用 A-037 的资源框架 |

结论：所有 MODIFY/ADD 区域均有文件/函数级锚点；任何新字段、消息或 2027 规则仍必须等待官方协议，不应从本清单反向猜测实现。
