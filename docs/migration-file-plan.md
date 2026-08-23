# Migration File Plan

> 以下均是未来计划，不代表本里程碑创建 runtime 文件。风险指实现该文件变更的风险。

## Change Set 1 — Protocol Boundary

| Action | Planned file | Why | Risk |
|---|---|---|---|
| ADD | `src/protocol/SeasonProtocolProfile.ts` | 小型 profile 类型，持有 endpoint/topics/schema identity。 | LOW |
| ADD | `src/protocol/season2026.ts` | 原样承载当前默认值和 26 topics。 | LOW |
| ADD | `src/protocol/SeasonProtocolAdapter.ts` | 定义 decode/encode/identify 的窄接口。 | MEDIUM |
| ADD | `src/protocol/Season2026ProtocolAdapter.ts` | 包装现有 decoder/mapping，不重写。 | MEDIUM |
| ADD | `src/protocol/__tests__/season2026.spec.ts` | characterization fixtures，锁定现有行为。 | LOW |
| MODIFY | `src/components/Dashboard/constants.ts` | 从 2026 profile 读取网络默认值/topics。 | LOW |
| MODIFY | `src/mqtt/mqttPayloadDecoder.ts` | 将 topic identity 交给 adapter；首步可只导入兼容函数。 | MEDIUM |
| MODIFY | `src/utils/mqtt_protocol.ts` | 把映射表所有权逐步移入 2026 adapter，保留兼容 export。 | MEDIUM |
| MODIFY | `src/api-shim.ts` | 未来按 active adapter 选择 encoder/schema；Milestone 3 暂不改。 | HIGH |
| KEEP | `src-tauri/src/mqtt_client.rs` | 字节 transport 不含赛季业务语义。 | LOW |
| KEEP | `src/mqtt/mqttDecoder.worker.ts` | worker/queue 模式可继续使用。 | LOW |
| WAIT | `src/generated/mqtt-proto-2027.json` | 只由官方 2027 proto 生成。 | HIGH |

## Change Set 2 — Robot Model / Dynamic Roster

| Action | Planned file | Why | Risk |
|---|---|---|---|
| ADD | `src/domain/robot.ts` | 定义 identity/role/capability/state/roster 数据类型。 | LOW |
| ADD | `src/protocol/season2026/robotAdapter.ts` | 将固定 14 槽和 ID 规则封装为显式 2026 mapping。 | MEDIUM |
| ADD | `src/store/selectors/robotRoster.ts` | 为 Dashboard/Telemetry 提供稳定只读 view。 | MEDIUM |
| MODIFY | `src/store/modules/mqtt_data.ts` | 逐步以 Map-backed roster 更新，保留现有 getter。 | HIGH |
| MODIFY | `src/components/RobotActionHint.vue` | 最终按 capability 显示动作，不按 role number。 | HIGH |
| MODIFY | `src/components/Dashboard/RobotStatus/RobotModuleStatus.vue` | 消费 module/capability view model。 | MEDIUM |
| MODIFY | `src/views/Telemetry.vue` | 单客户端稳定后接 roster，保留/隔离 demo source。 | MEDIUM |
| KEEP | `resources/RobotConfig.yaml` | 作为 2026 profile 资源保留，不原地改成 2027。 | LOW |
| WAIT | 2027 robot resources | IDs、角色资源与 custom data 等官方材料。 | HIGH |

## Change Set 3 — Controller Boundary

| Action | Planned file | Why | Risk |
|---|---|---|---|
| ADD | `src/control/ControlIntent.ts` | 稳定的应用输入语义，不含 wire bit fields。 | LOW |
| ADD | `src/control/ControlSession.ts` | 统一 neutral、sequence、freshness 和 device ownership。 | HIGH |
| ADD | `src/control/ControlPolicy.ts` | authority/session/stale/connection/capability 判定边界。 | HIGH |
| ADD | `src/control/KeyboardMouseInputAdapter.ts` | 包装当前键鼠 state→intent。 | MEDIUM |
| MODIFY | `src/components/RoboControl.vue` | 保留采集/timer，改为 emit intent。 | HIGH |
| MODIFY | `src/views/Dashboard.vue` | 从直接 publish 改为调用 control session/gateway。 | HIGH |
| MODIFY | `src/api-shim.ts` | 只接收批准后的 wire request；不承担安全。 | MEDIUM |
| KEEP | `src-tauri/src/mqtt_client.rs` | Transport 不做业务安全。 | LOW |
| WAIT | Custom controller adapter | 输入设备/报文正式定义。 | HIGH |

## Change Set 4 — Client-to-Client Boundary

| Action | Planned file | Why | Risk |
|---|---|---|---|
| ADD | `src/team-link/TeamLinkTypes.ts` | 定义允许的 domain envelope 与禁止类别。 | MEDIUM |
| ADD | `src/team-link/TeamLinkClient.ts` | 前端窄 API；不暴露 socket 或 arbitrary topic。 | MEDIUM |
| ADD | `src/store/modules/team_link.ts` | 保存 peer health/共享观察，不含控制状态。 | MEDIUM |
| ADD | `src-tauri/src/team_link.rs` | 最终由 Rust 管理 LAN transport。 | HIGH |
| MODIFY | `src-tauri/src/lib.rs` | 最终注册 TeamLink commands/events。 | MEDIUM |
| MODIFY | `src/api-shim.ts` | 最终暴露 typed TeamLink API。 | MEDIUM |
| KEEP | `src-tauri/src/mqtt_client.rs` | Official MQTT 与 TeamLink 平行。 | LOW |
| WAIT | transport/schema/config files | 等官方限制与单客户端稳定，不选 TCP/UDP/QUIC/WebSocket。 | HIGH |

## Change Set 5 — Field / Map Model

| Action | Planned file | Why | Risk |
|---|---|---|---|
| ADD | `src/field/FieldProfile.ts` | 小型场地数据结构和 transform contract。 | LOW |
| ADD | `src/field/field2026.ts` | 原样封装 Map.png、28×15 和当前轴定义。 | LOW |
| ADD | `src/field/__tests__/field2026.spec.ts` | golden coordinate tests。 | LOW |
| MODIFY | `src/components/Dashboard/MiniMap.vue` | 从 active field profile 读取资源/transform。 | MEDIUM |
| MODIFY | `src/views/Telemetry.vue` | 后续复用同一 transform；本阶段不改。 | MEDIUM |
| KEEP | `public/Map.png`（或当前静态位置） | 保留 2026 field asset。 | LOW |
| WAIT | `field2027` resources/zones | 地图、坐标、Tunnel/High Ground 规则待正式资料。 | HIGH |

## Cross-Cutting Safety (Not Immediate)

| Action | Planned file | Why | Risk |
|---|---|---|---|
| ADD | `src/commands/CommandGateway.ts` | 区分 continuous 与 side-effect command。 | HIGH |
| ADD | `src/commands/PublishPolicy.ts` | 集中授权、stale、duplicate、ack semantics。 | HIGH |
| MODIFY | `src/components/MqttCommandPanel.vue` | 最终不再直接走通用 publish。 | HIGH |
| MODIFY | `src/views/Dashboard.vue` | 控制和副作用命令统一进入对应 policy。 | HIGH |
| KEEP | Rust MQTT publish primitive | 仍只做 transport。 | LOW |
