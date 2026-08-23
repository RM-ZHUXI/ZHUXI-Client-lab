# Milestone 2 - 2027 Migration Design

> 本文只定义兼容边界与迁移顺序，不实现 2027 功能。原则是保留可工作的 2026 基线，以小型 wrapper/adapter 将赛季差异包住；所有未知 wire contract 均标记为 `WAIT_PROTOCOL` 或 `WAIT_RULES`。

## Design Constraints

- 单人维护：每个边界优先是 1–3 个直接可读的 TypeScript 模块，不引入 DI 框架、插件系统、ECS 或新状态框架。
- 2026 行为可执行：结构性步骤默认 `Runtime behavior change = NONE`。
- 版本并存：2027 适配器作为新 profile/adapter 加入，2026 adapter 不被原地改造成 2027。
- 传输与业务分离：Rust MQTT 负责连接和字节传输，不负责角色、安全或协议语义。
- 未知不猜：topic、protobuf、ID、端口、设备报文、TeamLink transport、地图坐标均等待正式材料。

## Five Change Sets

### Change Set 1 — Season Protocol Boundary

选择名称：`SeasonProtocolProfile` + `SeasonProtocolAdapter`。Profile 是少量静态配置；Adapter 负责 wire payload 与应用数据之间的转换。避免一个包办网络、业务和 UI 的“大 ProtocolManager”。

当前可原样保留：Rust MQTT event loop/批量事件、前端 worker 队列、protobufjs 解码机制、Pinia store、Vue 组件。需要移入边界的内容：默认 MQTT/UDP 地址、订阅 topic 集、topic→wire message 识别、PascalCase→内部事件映射、generated schema 选择，以及固定赛季协议假设的验证规则。

保持 2026 完全一致的方法：先创建唯一的 `season2026` profile，把现有常量逐字搬入；adapter 仍调用当前 decoder/mapping；默认 profile 固定为 2026；增加 characterization tests，断言 26 个 topic、默认端口、GameStatus 映射及 KeyboardMouseControl 编码字节不变。第一步不重写 store，也不改变 Rust。

2027 proto 发布后增加 `season2027` profile、独立 generated schema 和 `Season2027ProtocolAdapter`。入口根据明确配置选择一个 adapter；不修改或覆盖 `season2026`。两代 adapter 都输出少量 normalized app events，store 只消费这些事件。

```text
CURRENT
MQTT -> topic suffix mapping -> protobuf JSON -> MessageType -> store -> UI

PROPOSED
MQTT -> SeasonProtocolAdapter(2026 | 2027)
     -> normalized app data/events -> store -> UI
```

最小 normalized surface 不需要覆盖所有领域对象。先以现有 `MessageType + decoded payload + provenance` 为兼容 envelope，随后只在确有 2027 差异的消息上引入领域 DTO；避免一次性重写全部 18 个 handler。

### Change Set 2 — Robot Model / Dynamic Roster

最小模型采用数据 + enum/capabilities，不使用继承：

```text
RobotIdentity { id, team, displayName? }
RobotRole     = known role key | unknown
Capability    = stable app-level capability key
RobotState    { identity, role, capabilities, health, position, modules, extension }
RobotRoster   = Map<RobotId, RobotState> + orderedIds
```

`RobotIdentity` 只回答“是谁”；`RobotRole` 回答比赛角色；`Capabilities` 决定 UI/操作是否可见；`RobotState` 存放运行状态。Heavy Robot 首先是一个 **role**，装配、模块使用权、42 mm 模块、升变分别是 **capabilities/state**；具体权限位、状态机与 wire 字段必须等待正式协议。

Dynamic roster 由 season adapter 从官方消息构造/更新，不再由数组 index 或 `<100` 推断全部身份。为保持 2026 行为，2026 adapter 可以继续把 14 个槽位转换成明确的 identity 列表，但这个推断被限制在 adapter 内。

Dashboard 查询 `selectedRobot.capabilities` 决定动作和模块，而不是 `robotType === 1/2/6`。`Telemetry.vue` 将来只接收 `RobotRoster` 的只读 view model；当前仍保留为明确标注的 UI prototype，不在本阶段修改。

### Change Set 3 — Controller Boundary

保留 `RoboControl.vue` 已工作的键鼠采集、pointer lock、75 Hz tick 和 250 ms neutral heartbeat，先把其输出从 wire-shaped frame 提升为 `ControlIntent`：

```text
ControlIntent {
  sourceId
  sequence
  capturedAt
  movementAxes
  aimDelta
  actions: Set<AppAction>
  neutral
}
```

这是应用输入语义，不规定 2027 字段、bit 位或报文。键鼠、未来 custom controller、gamepad/HID 共享 `InputState -> ControlIntent` 之后的 policy/encoder 层；各设备自己的事件读取与归一化留在 input adapter 内。

```text
Input Device -> Input State -> ControlIntent
             -> ControlPolicy/Safety -> Season Protocol Encoder -> MQTT Transport
```

职责：

- neutral 的**事实**由输入源断开、window blur、capture 退出、page switch、app exit 触发；统一 control session 将它合并成一次强制 neutral intent。
- 是否允许发送由 `ControlPolicy` 决定：authority、连接状态、页面/会话有效性、staleness、目标机器人 capability。
- 发送频率与 coalescing 由 control scheduler 决定；transport 只发已经批准和编码的 bytes。
- MQTT 断开时 policy 进入 inhibited，并保留可观察原因；重连不得回放 stale intent，必须从 neutral/current state 重新开始。

### Change Set 4 — Client-to-Client Boundary

暂定应用名称 `TeamLink`。它表示不同操作位电脑之间的有线 LAN 数据边界：

```text
App Domain Data -> TeamLink API -> [TBD transport] -> Other Client
```

`TeamLink != Tauri IPC`：Tauri IPC 只跨前端/Rust 进程边界。`TeamLink != official MQTT`：官方赛事消息和自定义客户端共享数据有不同所有权、信任与演进节奏。

允许的默认类别：角色摘要、客户端健康状态、时间戳化地图观察、告警、非控制状态。禁止 raw keyboard input、`ControlIntent`、机器人控制 packet、任意 MQTT topic 和 `OfficialPublishRequest`。

TeamLink 最合理插在 normalized app/domain 数据层之后、LAN transport 之前。这样它不理解 protobuf，也不能成为机器人控制旁路。transport、port、discovery、topology、message format、认证、频率和容量全部 `WAIT_PROTOCOL`；可以在后续 ADR 中比较 TCP/UDP/QUIC/WebSocket，但本阶段不选择。

### Change Set 5 — Field / Map Model

增加一个小型 `FieldProfile` 数据对象，不做地图编辑器或 GIS：

```text
FieldProfile {
  id
  imageResource
  worldBounds { width, height, origin, axis }
  transform
  zones[]
  landmarks[]
  capabilities[]
}
```

第一步只建立 `field2026`，值与 `/Map.png`、28 m × 15 m 和当前坐标变换完全一致，并让 MiniMap 从 profile 读取。Tunnel / High Ground 只作为未来 element kind 示例；位置、几何、遮挡和交互均 `WAIT_RULES/WAIT_PROTOCOL`。Telemetry prototype 最终复用同一 transform/view model，但不在第一步改写。

## Do Not Touch Zone

| Module | Classification | Reason |
|---|---|---|
| Tauri shell / command registration | KEEP_WITH_WRAPPER | 新边界通过窄 command/event 接入；不替换壳层。 |
| Vue routing / keep-alive structure | KEEP | 与赛季协议无直接关系。 |
| Rust MQTT transport | KEEP | 已有连接、批量、重连与 publish；协议 adapter 放在其上。 |
| UDP receiver | KEEP | 未知 2027 video contract 前不动。 |
| UDP frame assembly | KEEP | 工作中的有界实时链，不因规则变化重写。 |
| Video decoder selection | REVIEW_LATER | 仅在真实 2027 stream/profile 或性能证据出现后评估。 |
| MJPEG bridge | REVIEW_LATER | 当前可用；性能优化不是迁移前置。 |
| Settings page | KEEP_WITH_WRAPPER | 将来只增加 profile 选择/诊断入口，避免整页重构。 |
| AI external service boundary | KEEP | 保持 advisory，不与控制耦合。 |
| Pinia / Vue framework | KEEP | 不做状态管理或框架替换。 |
| HUD template mechanism | KEEP_WITH_WRAPPER | 新字段绑定走 normalized data，不重写模板系统。 |

## Telemetry Special Case

`Telemetry.vue` 是 UI prototype，不是 existing real telemetry system。未来数据入口应是 `RobotRosterView`，由真实 protocol adapter/store 维护；页面只遍历 roster 并使用 FieldProfile 转换坐标。迁移时先增加清晰的 demo/live source 标识，再切换数据源；当前不修复或重写该页面。

## Safety Boundary

未来定义一个小型 `CommandGateway`，内部使用 `PublishPolicy`，但不在本轮或 Milestone 3 实现。

```text
continuous control -> freshness/authority/rate/coalesce/fail-neutral policy
side-effect command -> authorization/idempotency/ack-or-result/duplicate policy
                                              |
                                              v
                                   protocol encoder -> transport
```

连续控制允许丢弃旧帧，不重放 stale input；带副作用命令不能默认套用 QoS 0 + coalesce，需要按命令类别决定确认与重复语义。Transport 不判断“该不该发”，只报告连接和发送结果。

## Migration Sequence

| Step | Goal | Files | Runtime behavior change | Risk | Test |
|---:|---|---|---|---|---|
| 1 | 抽取只读 `season2026` protocol profile | ADD `src/protocol/*`; MODIFY constants/decoder mapping imports | NONE | LOW | profile snapshot、26 topics、地址/端口、mapping fixtures、build |
| 2 | 让现有 decoder 经 2026 adapter 返回兼容 envelope | ADD adapter/test; MODIFY worker/decoder seam | NONE | MEDIUM | GameStatus/JSON fallback/unknown topic characterization |
| 3 | 将固定 roster 推断限制在 2026 adapter，store 引入 Map-backed view | ADD robot domain types; MODIFY store selectors | NONE for 2026 | MEDIUM | 14-slot fixtures、unknown ID、现有 Dashboard smoke |
| 4 | FieldProfile 包住 2026 地图常量 | ADD field profile; MODIFY MiniMap imports | NONE | LOW | coordinate golden tests、visual smoke |
| 5 | 从 wire frame 中分离 ControlIntent 和 policy seam | ADD control domain modules; MODIFY RoboControl/Dashboard wiring | NONE | HIGH | 75 Hz active、250 ms idle、blur/disconnect/page exit neutral |
| 6 | 定义 CommandGateway 并分开 traffic classes | ADD gateway/policies; MODIFY publish callers incrementally | NONE initially | HIGH | disconnected/stale/duplicate/side-effect fixtures |
| 7 | 官方 2027 协议到达后增加 2027 adapter/profile/schema | ADD only where possible | 2027 mode only | HIGH | official fixtures、dual-season regression |
| 8 | 单客户端 2027 稳定后实现 TeamLink transport | ADD Tauri/frontend modules | New opt-in feature | HIGH | isolation、schema、network fault、no-control invariant |

每一步必须单独提交并保持 2026 默认启动。步骤 1 是 Milestone 3；本里程碑不执行。

## Required Design Answers

### A. 明天发布 2027 proto，希望只修改哪些模块？

新增 2027 generated schema、`Season2027ProtocolProfile/Adapter`、少量 normalized domain mapping、协议 fixtures；必要时扩展 store 的 normalized handlers 和使用新 capability 的 UI。Rust MQTT transport、worker queue、Tauri shell、视频链和 2026 adapter 不应因 proto 发布而修改。

### B. 哪些 2026 runtime 模块原则上完全不用碰？

Vue routing、Rust MQTT socket/event loop、UDP receiver/reassembly、当前视频 decoder/MJPEG bridge、Tauri shell基础、外部 AI IPC、Pinia/Vue 框架原则上保持不动。Settings/HUD 仅在有明确入口需求时包一层。

### C. Hero + Engineer 合并最小影响哪些代码层？

2027 protocol adapter、robot role/capability/state domain、dynamic roster、角色配置资源、Dashboard action visibility/dispatch、模块状态 view model 和官方命令 encoder。2026 资源与 adapter 保留。

### D. 为什么不能在 Dashboard.vue 增加 Heavy if/else？

这会把未知协议、角色身份、权限、状态机和 UI 再次绑在单个巨大组件中，并与 Hero/Engineer 的 YAML/proto/store 硬编码并存。Heavy 的 role/capability/state 会继续变化，应该由 adapter 和 capability view model 驱动；Dashboard 只渲染可用动作。

### E. 当前 Controller 哪部分可以保留？

键鼠事件采集、pointer capture、delta 累积、75 Hz active tick、250 ms neutral heartbeat、one-in-flight/coalescing 的实时经验和现有 UI 提示可以保留，并用 characterization tests 锁住。

### F. 当前 Controller 哪部分必须重新建立边界？

输入状态到 wire bit field 的直接耦合、Dashboard 内 publish policy、重复 neutral 责任、连接/页面/stale 判定、future device selection，以及 realtime/side-effect command 混用的发布入口。

### G. TeamLink 最合理插在什么层？

插在 normalized app/domain data 与独立 LAN transport 之间，由 Tauri 拥有实际网络资源，前端通过窄 TeamLink API/event 使用。它与 official MQTT adapter 平行。

### H. 为什么 TeamLink 不应直接传 ControlIntent？

否则客户端共享通道会成为绕过官方控制链、authority、时效和安全策略的隐蔽控制旁路；网络故障或重放也可能产生 stale actuation。TeamLink 默认只共享非控制、可丢弃或可验证的状态摘要。

### I. 如何包住 Map.png 而不立即重写地图？

先创建 `field2026`，原样承载图片路径、28×15 尺寸和 transform；MiniMap 只把常量读取改为 profile 读取，渲染代码不变。2027 以后新增 profile，而不是在 Vue 中散落赛季分支。

### J. 第一项真正应该写的代码是什么？

Milestone 3：抽取只读 `SeasonProtocolProfile` 和 `season2026` profile，将现有网络默认值、26 topics 与 topic/message mapping 的所有权集中起来，并用 characterization tests 证明运行行为和编码/解码结果不变。暂不引入 2027 profile、不改 store、不改 Rust。
