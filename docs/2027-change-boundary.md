# 2027 Change Boundary

> 本文件只列出 RoboMaster 2027 二次开发的**潜在修改位置**，不做任何实现。
> 基线：上游 `e3be0ee`（RoboMaster 2026 协议 / v1.0.0）。
> 标注规则：`KEEP`（大概率保留）/ `MODIFY`（大概率修改）/ `ADD`（新增）/ `UNKNOWN`（等待官方协议）。

---

## 1. Protocol（协议层）

**Current 2026 implementation:**
- 主协议：`UDP-MQTT Server/proto/messages.proto`（下行+上行消息，`robomaster` 包）
- 编译产物：`src/generated/mqtt-proto.json`（前端 protobufjs 使用）
- 生成脚本：`scripts/generate-mqtt-proto-json.mjs`
- 兵种自定义数据协议：`resources/CustomByteBlockConfigs/{hero,infantry,engineer,drone,sentry,balance,radar}.proto`
- 解码/编码：`src/mqtt/mqttPayloadDecoder.ts`、`src/api-shim.ts`（encodeMqttCommandPayload）

**Possible 2027 change:**
- 2027 官方发布新裁判系统/自定义客户端消息协议后，替换或扩展 `messages.proto`，
  重新生成 `mqtt-proto.json`；兵种自定义字节块协议随兵种变化调整。
- 已有迹象的 2027 新增机制（重装机器人、无人机、隧道、制高点）对应新消息字段/新消息类型。

**Action:**
- `MODIFY`（协议字段必须等官方 2027 协议发布后才能动手）
- **UNKNOWN - waiting for official protocol**（2027 字段一律不得猜测）

---

## 2. UI / Domain State（界面与领域状态）

**Current 2026 implementation:**
- 视图：`src/views/Dashboard.vue`（主界面，约 6700 行）、`Settings.vue`、`Telemetry.vue`、`CustomDataConfig.vue`
- 状态：`src/store/modules/mqtt_data.ts`（比赛/机器人/判罚/雷达/哨兵/能量机关/空中支援）
- 常量：`src/components/Dashboard/constants.ts`（默认 MQTT 配置、UDP 配置、检测配置）
- HUD：`src/components/`（HudPanel、WeaponStatus、VehicleAttitude 等）+ `resources/HUDPanel/`、`resources/CustomElement/`
- 通知规则：`resources/MessageMQTTConfig.yaml`

**Possible 2027 change:**
- 新增 2027 机制对应的状态切片与 HUD 元素（隧道状态、制高点状态、重装进度、无人机视角等）；
- `mqtt_data.ts` 中硬编码的 2026 数值（血量 600、热量 240、7 台机器人等）需参数化或由服务器字段取代。

**Action:**
- `KEEP`：store 架构（Pinia 切片 + handleMessage 分发）、HUD 渲染框架
- `MODIFY`：`mqtt_data.ts` 领域模型、`constants.ts` 默认值、MessageMQTTConfig 通知规则
- `ADD`：2027 新机制的视图/组件/状态切片（待官方协议确认字段后）

---

## 3. Custom Controller Input（自定义控制器输入）

**Current 2026 implementation:**
- 协议：`KeyboardMouseControl`（75Hz 键鼠）、`CustomControl`（自定义数据，proto 内注释“最大 50 字节”）
- 前端输入：`src/components/RoboControl.vue` 等控制组件 → `src/api-shim.ts` 编码
- 编码：`encodeKeyboardMouseControlPayload`（api-shim.ts 内专路）

**Possible 2027 change:**
- 融合自定义控制器（手柄/自制设备）→ 新增或扩展现有上行消息；
- `CustomControl.data` 的字节布局随 2027 自定义数据规范变化。

**Action:**
- `KEEP`：上行编码管线（protobuf encode → mqtt_publish）
- `MODIFY`：输入设备适配层（键鼠 → 多控制器），`CustomControl` 载荷定义
- `UNKNOWN`：融合控制器的具体协议格式 - waiting for official protocol

---

## 4. Inter-client Wired Communication（客户端间有线通信）

**Current 2026 implementation:**
- 相关消息：`MapClickInfo` / `MapClickInfoNotify`（地图点击标定，支持指定客户端/除操作手/含哨兵的范围选择）
- 消息配置：`resources/MessageMQTTConfig.yaml` 中的 `is_send_all`、`robot_id` 列表字段
- 客户端 ID：`src/views/Dashboard.vue`（mqtt clientId 协商逻辑）

**Possible 2027 change:**
- 若 2027 需要“操作手/雷达手/哨兵位”之间的点对点协同（地图标记、目标分配），
  基于现有 `MapClickInfoNotify` 范围语义扩展，或新增专门消息。
- 团队内部任务分配（TeamBus 类需求）当前**无**对应实现，属全新能力。

**Action:**
- `KEEP`：MapClickInfoNotify 的范围分发模型（可能作为 2027 协同的基础）
- `ADD`：客户端间协同消息（若官方协议包含；TeamBus 为自定义方案，需自行设计）
- `UNKNOWN`：官方是否定义客户端间消息 - waiting for official protocol

---

## 5. Robot Roles（机器人角色）

**Current 2026 implementation:**
- 兵种硬编码点：
  - `resources/RobotConfig.yaml`：robotTypes（hero/infantry/sentry/engineer/drone/balance/radar）+
    robotMappings（红方 1-99 / 蓝方 101-199 的 ID 规则）
  - `src/store/modules/mqtt_data.ts`：`ROBOT_TYPE_TO_ID` 默认映射、`getRobotTeam()`（<100 红 / ≥100 蓝）、
    `ROBOTS_PER_TEAM = 7`
  - `resources/RoboSelect.yaml`：机器人选择面板
  - `src/utils/mqtt_protocol_constants.ts`：兵种相关枚举

**Possible 2027 change:**
- 2027 兵种配置（如重装机器人、无人机升级）→ 更新 RobotConfig.yaml / RoboSelect.yaml /
  ROBOT_TYPE_TO_ID；若兵种 ID 规则变化，`getRobotTeam()` 与 `ROBOTS_PER_TEAM` 需同步修改。

**Action:**
- `KEEP`：配置驱动（yaml → 前端映射）的加载架构
- `MODIFY`：`RobotConfig.yaml`、`RoboSelect.yaml`、`mqtt_data.ts` 中 ID/兵种常量
- `UNKNOWN`：2027 兵种构成与 ID 规则 - waiting for official protocol

---

## 6. Map / Field（地图与场地）

**Current 2026 implementation:**
- 地图底图：`resources/Map.png`
- 标定：`resources/MapConfig/USIng.xml`
- 地图交互：Dashboard 内小地图（点选目标 → MapClickInfo 上行）
- 雷达点显示：`src/store/modules/mqtt_data.ts` 的 radarDetections

**Possible 2027 change:**
- 2027 场地（含隧道/制高点）→ 新底图 + 新标定 XML；地图交互扩展
  （隧道入口、制高点区域、可攀爬区域标注）。

**Action:**
- `KEEP`：Map.png + MapConfig XML 的资源驱动模式
- `MODIFY`：地图资源本身（新赛季场地）
- `ADD`：2027 地图元素（隧道/制高点）的 UI 与交互（待官方场地参数公布）

---

## 全局备注

- **不要猜测 2027 协议字段**：所有 `UNKNOWN` 项在官方 `messages.proto`
  （或等价协议文档）发布前保持原样。
- 本仓库已包含 `UDP-MQTT Server/proto/messages.proto`（开源版自带），
  它是 2026 基线协议的权威来源，2027 版本未发布前不要改动。
