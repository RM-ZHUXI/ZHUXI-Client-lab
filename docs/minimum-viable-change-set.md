# Minimum Viable Change Set

## Target

第一版 “2027-compatible architecture” 不等于具备 2027 功能；它只需要让正式协议到达后能新增 adapter，而不用破坏 2026 baseline 或重写实时链。

## The Minimum

1. **Season protocol seam**：一个 `SeasonProtocolProfile` 保存 endpoint/topic/schema identity，一个 `SeasonProtocolAdapter` 将 wire event 转为兼容 app event。保留 `season2026` 原值和行为。
2. **Small robot domain**：`RobotIdentity + RobotRole + Capability + RobotState`，roster 以 ID 为 key；2026 固定数组推断封装在 2026 adapter 内。
3. **Control intent seam**：键鼠采集保留，但输出稳定的 `ControlIntent`，经过 policy seam 后才编码。wire format 不进入 intent。
4. **Field profile**：把 `/Map.png`、场地尺寸、transform 放进 `field2026`；渲染实现保持不动。
5. **Reserved TeamLink boundary**：只定义允许/禁止的数据类别与前端/Tauri ownership；正式 transport 等单客户端和官方约束稳定后再实现。

## Explicitly Not Required

- 新 protobuf/topic、Heavy/四无人机 UI、TeamLink transport、新地图资源、地图编辑器。
- 重写 Dashboard/store、Rust MQTT、UDP/video/MJPEG、Vue routing、Tauri shell。
- 把全部 2026 消息一次性转换为“完美领域模型”。只适配真实差异点。
- Battlefield Control、胜利点终局分支、基地/前哨重建实验方案。

## Completion Test

- 默认仍选择 2026 profile，UI 和网络行为无变化。
- 2026 protocol/profile/field/roster/control characterization fixtures 全部通过。
- 新增一个空的未来 adapter 不需要改 Rust transport或 Vue 页面。
- 任意未知 2027 contract 都有明确 WAIT 标记，而非占位字段。
