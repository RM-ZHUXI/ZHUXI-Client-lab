# 文档导航

## 当前入口

| 文档 | 用途 |
| --- | --- |
| [项目 README](../README.md) | 项目定位、克隆、运行、验证与已知缺口 |
| [AGENTS.md](../AGENTS.md) | Agent 强制约束与磁盘保护 |
| [recovery-baseline.md](recovery-baseline.md) | 当前权威状态；包含 Runtime P0 修复与 M7 最小化验收收口 |
| [local-setup.md](local-setup.md) | 本机 Windows / GNU / MinGW 配置与排障记录 |
| [storage-policy.md](storage-policy.md) | D: 固定缓存与构建路径 |
| [files-to-read-first.md](files-to-read-first.md) | 源码阅读顺序 |
| [贡献指南](../CONTRIBUTING.md) | 分支策略、改动边界、验证与提交要求 |

## 设计与协议

- [上游来源](upstream-baseline.md)、[代码地图](codebase-map.md)、[数据流](dataflow-map.md)、[控制路径](control-path.md)
- [2026 假设盘点](2026-assumption-inventory.md)、[2027 迁移矩阵](2027-migration-matrix.md)、[变更边界](2027-change-boundary.md)、[Backlog](2027-backlog.md)
- [协议边界 ADR-002](adr/ADR-002-season-protocol-boundary.md)、[控制边界 ADR-003](adr/ADR-003-controller-boundary.md)、[客户端通信边界 ADR-004](adr/ADR-004-client-link-boundary.md)

设计文档中的 Proposed / UNKNOWN / WAIT 项不代表已实现。2027 官方资料核对前，继续执行仓库的 WAIT_PROTOCOL / WAIT_RULES 闸门。

## 验收与历史

- [MQTT / 焦点安全复现工具](../scripts/mqtt-acceptance/README.md)、[UDP 图传复现工具](../scripts/video-acceptance/README.md)
- [M8.5 MQTT 报告](milestone8.5-mqtt-transport-verification.md)、[M9 视频报告](milestone9-video-transport-result.md)
- [PROJECT_RECOVERY](../PROJECT_RECOVERY.md) 为 2026-09-17 恢复审计快照；其中未提交文件、P0、M7 的旧结论已有后续更新，请先查 recovery-baseline。
- [变更记录](../CHANGELOG.md)、[仓库迁移说明](repository-migration.md)

历史证据中的绝对路径是当时验收机上的目录；不保证已归档到 Git。已提交的证据以仓库中实际文件为准。
