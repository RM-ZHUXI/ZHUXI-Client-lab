# Milestone 8.5 — Real MQTT Transport Closed-Loop Verification

- 日期：2026-09-05
- 分支：`season-2027`
- 判定：**VERIFIED**（Outbound 与 Inbound 双向真实链路均成功）
- Production Source Changed：**NO**（git 工作区与本轮开始前完全一致，仅遗留既有的 version-bump diff 与未跟踪文档）

## 1. 目标与范围

验证真实 MQTT 传输链路（非 mock、非 stub）能否完整跑通：

- **Outbound**：真实 SharkClient UI → api-shim → Tauri IPC → Rust rumqttc → 本地真实 Broker
- **Inbound**：外部 Publisher → Broker → Rust rumqttc → worker protobuf decode → Pinia Store

不开发 M9 / TeamLink / 2027 protocol，不修改 protobuf，不连接真实裁判系统或机器人。

## 2. 测试环境

| 项 | 值 |
|---|---|
| Broker | aedes 1.1.2（Node.js，项目外 `D:\Dev\temp\rm-mqtt-test`） |
| Host / Port | 127.0.0.1:1884（仅本机回环） |
| MQTT version | 3.1.1 |
| Authentication | 无 |
| 客户端库 | rumqttc（Rust，项目现有依赖，未升级） |
| 外部 pub/sub 工具 | mqtt.js 5.15.2（项目外临时目录） |
| 应用启动方式 | vite (1420) + `cargo run --no-default-features`，`TAURI_CONFIG` 内联覆盖 `additionalBrowserArgs` 开启 CDP 9222（等效 `tauri dev --config`，不改仓库文件） |
| UI 驱动 | CDP Runtime.evaluate 触发**真实 DOM 事件**（KeyP keydown、tab click、native input setter + input event、按钮 click） |

## 3. 链路确认（源码级，非仅文档）

- Connect：Dashboard 设置模态框（KeyP 打开 → 网络 tab → Broker 地址输入框 `#mqtt-broker` → "连接" 按钮）→ `connectMqtt()` → `window.api.mqtt.connect`（api-shim）→ Tauri command `mqtt_connect` → `mqtt_client.rs` rumqttc `AsyncClient`
- Outbound：MqttCommandPanel（debug 模式）"遥控" 表单 → `sendMqttCommand` → protobuf 编码 → `window.api.mqtt.publish` → `mqtt_publish` → broker
- Inbound：broker → rumqttc eventloop → Tauri event `mqtt-message-batch` → api-shim → mqttDecoder.worker → protobuf decode → `mqtt_data.ts` `handleMessage` → store

## 4. Broker 自验（前置）

独立 publisher + subscriber 在 aedes 上收发 `m85/selftest`：
- 发送 `"milestone8.5-broker-selftest-payload-12345"`（42 bytes）
- 订阅端收到 hex `6d696c…3435` 与 utf8 内容**逐字节一致**
- **PASS**

## 5. Outbound 验证（SharkClient → Broker → 外部 Subscriber）

**实际链路**：MqttCommandPanel UI（遥控 tab，mouseX=11 / mouseY=22 / keyboardValue=5）→ `window.api.mqtt.publish` → protobuf 编码 → Tauri IPC `mqtt_publish` → rumqttc → aedes → 外部 mqtt.js subscriber

**证据**（外部 subscriber 真实收到）：

```
[subscriber] #1 topic=KeyboardMouseControl qos=1 retain=false bytes=14
[subscriber] #1 hex=080b101618002000280030053800
```

UI 状态："已发送 KeyboardMouseControl"。hex 按 `messages.proto` KeyboardMouseControl 逐字段解码：

| 字段 | wire | 值 | UI 输入 |
|---|---|---|---|
| mouse_x (1) | `08 0b` | 11 | 11 ✓ |
| mouse_y (2) | `10 16` | 22 | 22 ✓ |
| mouse_z (3) | `18 00` | 0 | 0 ✓ |
| left_button_down (4) | `20 00` | false | false ✓ |
| right_button_down (5) | `28 00` | false | false ✓ |
| keyboard_value (6) | `30 05` | 5 | 5 ✓ |
| mid_button_down (7) | `38 00` | false | false ✓ |

**结果：PASS**（UI 输入 → protobuf → 真实 broker 投递，逐字段一致）

## 6. Inbound 验证（外部 Publisher → Broker → Rust → Decode → Store）

**实际链路**：外部 publisher（手写 protobuf varint 编码，字段全部来自冻结的 `messages.proto`）→ aedes → rumqttc → `mqtt-message-batch` → mqttDecoder.worker → `updateGameStatus` → Pinia `mqttData.gameStatus`

**第一条**（`08021003180a2014280430ac023878`）：

| 字段 | 发送 | Store 收到 |
|---|---|---|
| currentRound | 2 | 2 ✓ |
| totalRounds | 3 | 3 ✓ |
| redScore | 10 | 10 ✓ |
| blueScore | 20 | 20 ✓ |
| currentStage | 4 | 4 ✓ |
| stageCountdownSec | 300 | 300 ✓ |
| stageElapsedSec | 120 | 120 ✓ |
| isPaused | false | false ✓ |

**第二条**（`08031003183720422805302a38de034001`，不同值验证持续处理）：currentRound=3/redScore=55/blueScore=66/currentStage=5/countdown=42/elapsed=478/isPaused=true —— Store 全部精确更新。

Console 证据：`[MQTT Store] 收到消息: topic=GameStatus, type=game_status`、`[MQTT] 比赛状态更新: 比赛中`。

**结果：PASS**（两条消息、全部字段、零误差）

## 7. 异常测试

### 7a. Malformed payload

向已订阅的 `GameStatus` topic 发送非法 payload（`ffffffffffff`、`deadbeefcafebabe`）：

- 应用**不 crash**，`mqtt_get_status` 保持 `connected`
- decode error 被**记录并丢弃**：`[console.debug] [MQTT] Dropped undecodable message: GameStatus`（`shark.dashboard.verbose=1` 时可见；worker 内 decode 失败 → `parseSuccess=false` → `enqueueDashboardMqttMessage` 丢弃路径）
- 之后发送合法 GameStatus 仍正常解码并更新 store
- **PASS**

### 7b. Broker stop → restart（客户端保持运行）

- 停止 broker：客户端收到 `状态变化: disconnected`（console），无 crash、无异常重连风暴日志
- 重启 broker：客户端**自动重连**（零手动干预），broker 日志显示 `client CONNECT: id=1` 并**自动重新订阅全部 26 个 topic**
- 重连后 `mqtt_get_status` = `connected`，且再次发布 GameStatus 后 store 正常更新
- **PASS**（未修改任何 reconnect 逻辑，为 rumqttc eventloop 原生行为）

## 8. 连接事实记录

- 应用自动订阅全部 **26 个 topic**（GameStatus、RobotPosition、SentryStatusSync 等，与 `season2026` 订阅列表一致）
- clientId = `1`（由选中机器人 ID 派生）
- 连接后 `mqtt_get_status` 返回 `{"status":"connected","connected":true}`
- 默认 broker（`mqtt://192.168.12.1:3333`）自动连接失败路径亦被观察到（超时 → 错误状态），未引发崩溃或死循环；本轮通过**现有 Settings UI** 将 Broker 指向本地隔离实例，**未修改 production 默认值**

## 9. 回归（全部通过）

| 检查 | 结果 |
|---|---|
| `npx vitest run` | 6 files / **64 passed** |
| `npx vue-tsc --noEmit` | exit 0 |
| `npm run build` | 成功（2.72s） |
| `cargo check` | exit 0（0.30s） |

## 10. Risks Found（观察，未修复）

1. **`globalState.mqttStatus`（dashboard store）从不更新**：真实状态存于 Dashboard 组件本地 ref + Rust 端；store 字段是死数据，若未来有代码读它会得到错误状态（本生命周期内 UI 显示正常）。
2. **worker 内 protobuf decode 失败默认完全静默**：丢弃日志仅在 `shark.dashboard.verbose=1` 时输出于主线程；生产默认配置下 malformed 消息无任何可观察痕迹（本次测试中 26 topic 全静默丢弃非法帧，功能正确但可观测性为零）。
3. **`mqttConfig` 不持久化**：每次启动/reload 后 Broker 地址回到默认 `192.168.12.1:3333`，操作员每次需手动改地址（对本轮测试反而是隔离保障，但对真实使用是摩擦点）。
4. **断线状态上报粒度粗**：broker 停止后前端只收到两次 `disconnected`，无法区分"网络断开"与"主动断开"；重连成功也无独立通知（依赖状态轮询/后续消息）。
5. **TRAE 沙箱会拦截 `tauri dev` 子进程写 cargo-target 已存在文件**（os error 5）——环境问题而非代码缺陷，记录在此供后续会话规避（ workaround：直接 `cargo run` 或先删除可再生成的 fingerprint 产物）。

## 11. What This Proves / Does NOT Prove

**证明了**：在 2026 冻结协议下，SharkClient 的 MQTT 传输层（前端 UI → Tauri IPC → Rust rumqttc → 真实 Broker，以及反向）作为一条真实数据通路**完整可用**：真实连接、真实订阅、真实发布、真实 protobuf 编解码、真实 store 更新、断线自动恢复。

**没有证明**：
- 没有真实 RoboMaster 裁判系统（broker 是本机 aedes，不是赛场服务器）
- 没有真实机器人 / 图传 / 赛场网络
- 没有并发、高吞吐、弱网（延迟/丢包/半开连接）下的行为
- 没有 2027 protocol（仍是 2026 冻结 schema）
- QoS 端到端语义（broker 为内存型 aedes，非生产部署形态）

## 12. 测试工件位置（项目外，可随时删除）

`D:\Dev\temp\rm-mqtt-test\`：`broker.js`、`publisher.js`、`subscriber.js`、`cdp.mjs`、`driver.mjs`、`tauri-dev-cdp.json`
