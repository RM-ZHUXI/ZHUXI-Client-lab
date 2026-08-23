# Baseline Risks（基线风险清单）

> Milestone 0 只报告、不修改。每项给出：现状 → 风险 → 影响。
> 基线：上游 `e3be0ee`（RoboMaster 2026，v1.0.0）。

## 1. 协议耦合风险

| # | 检查项 | 现状 | 风险等级 |
| --- | --- | --- | --- |
| R1 | 协议是否写死 | `UDP-MQTT Server/proto/messages.proto` 定义全部消息；前端按 **topic 末段 = proto 消息名** 解码（`src/mqtt/mqttPayloadDecoder.ts`）；上行按 `messageType` 用 protobufjs 编码（`src/api-shim.ts`） | 中 |
| R2 | MQTT topic 是否写死 | `src/components/Dashboard/constants.ts` 硬编码 27 个订阅主题（GameStatus…AirSupportStatusSync），主题名无前缀、直接用消息名 | 中 |
| R3 | UDP header 是否写死 | `src-tauri/src/udp_bridge.rs`：8 字节帧头 `[frame_number(2B) \| fragment_index(2B) \| total_size(4B)]`；IPC 4 字节 `[type \| keyframe \| reserved]`；发送端与接收端必须一致 | 中 |
| R4 | 是否有自动 publish / retry | Rust：`auto_reconnect` 默认 true，指数退避 1s→30s（`mqtt_client.rs`）；前端：clientId 变化自动重连（`Dashboard.vue`）；MQTT keep-alive 10s。**无**上行消息自动重发/重试队列 | 低-中 |
| R5 | UI 与协议强耦合 | `mqtt_data.ts` 按消息名 switch 分发；常量表与消息字段一一对应；新增消息需要同步改 store/类型/常量 | 高（2027 扩展时） |

## 2. 环境配置写死风险

| # | 检查项 | 现状 | 风险等级 |
| --- | --- | --- | --- |
| R6 | IP / port 是否写死 | `DEFAULT_MQTT_CONFIG.brokerUrl = mqtt://192.168.12.1:3333`；`DEFAULT_UDP_CONFIG` port 3334、host 0.0.0.0；`DETECTION_WS_URL = ws://127.0.0.1:8000/ws/detect`；`DEFAULT_IP_ADDRESS = 192.168.1.10`；`DEFAULT_SERIAL_PORT = COM3`（均在 `src/components/Dashboard/constants.ts`） | 中（可配置但默认值指向特定比赛网络） |
| R7 | 本机路径写死 | `DEFAULT_VIDEO_FILE_PATH = 'e:\\download\\QQ20251121-132437.mp4'`（开发者本机文件） | 低（仅调试兜底） |

## 3. 赛季规则写死风险（2026 特定）

| # | 检查项 | 现状 | 风险等级 |
| --- | --- | --- | --- |
| R8 | 2026 robot type 是否写死 | `resources/RobotConfig.yaml`：7 种 robotTypes（hero/infantry/sentry/engineer/drone/balance/radar）+ ID 映射（红 1-99 / 蓝 101-199）；`src/store/modules/mqtt_data.ts` 内 `ROBOT_TYPE_TO_ID` 默认表、`getRobotTeam()`（id<100=红）、`ROBOTS_PER_TEAM = 7` | 高（2027 兵种变化时） |
| R9 | hero / engineer 是否作为固定兵种写死 | `resources/CustomByteBlockConfigs/{hero,infantry,engineer,drone,sentry,balance,radar}.proto` 按 2026 兵种定义自定义数据；`RoboSelect.yaml` 选择面板 | 高（2027 兵种调整时） |
| R10 | 地图是否写死 | `resources/Map.png` + `resources/MapConfig/USIng.xml`（单地图标定）；小地图交互与雷达点叠加依赖该标定 | 中 |
| R11 | 2026 数值默认值写死 | `mqtt_data.ts`：默认血量 600 / 热量 240 / 底盘能量 150 / 缓冲 60 / 功率 45 / 基地 5000 / 前哨站 1500 / 每队 7 台；`constants.ts` 默认比赛时长 600s 等 | 中（服务器会覆盖，但服务器缺消息时 UI 显示 2026 默认值） |

## 4. 其他风险

| # | 检查项 | 现状 | 风险等级 |
| --- | --- | --- | --- |
| R12 | 视频实时性假设 | 组帧超时 120ms 即丢弃残缺帧（`udp_bridge.rs`）；解码主动丢旧帧；依赖“LAN 低丢包”假设 | 低（设计意图） |
| R13 | 前端解码依赖浏览器特性 | 默认 WebCodecs 解码；低性能机器回退 Rust libde265 软解（`video_decoder/native.rs`，vendored 源码） | 低 |
| R14 | 协议源文件编码 | `messages.proto` 注释为 GBK 编码（非 UTF-8），若用工具重新生成可能产生乱码；当前 protobufjs 解析正常（注释被跳过） | 低（改 proto 时注意） |
| R15 | 生成脚本耦合 | `scripts/generate-mqtt-proto-json.mjs` 硬编码路径 `UDP-MQTT Server/proto/messages.proto`（带空格目录）；`predev`/`prebuild` 依赖该文件存在 | 低 |

## 结论

- **2027 扩展最需要先动手的**：R5（协议-UI 解耦）、R8/R9（兵种参数化）、R2（topic 配置外置）。
- **本阶段（Milestone 0）**：全部保持现状，仅记录。
