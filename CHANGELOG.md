# 变更记录

本文件记录逐曦开发线的主要变化。`1.0.0` 是继承的上游版本号，不表示已发布逐曦 2027 正式版。详细历史以 Git 提交为准。

## 2026-10-25 · 仓库迁移与文档完善

- 面向 `RM-ZHUXI/ZHUXI-Client-lab` 更新 README、项目元数据与文档入口。
- 补齐 GPL-3.0 / LGPL-3.0 许可文本、第三方来源说明、贡献与安全报告指南。
- 对齐 npm 测试 / 类型检查入口与 CI；保留现有 runtime、冻结协议和分支历史。
- 完整上传三个分支及 AI 源码包 LFS 对象，默认分支为 season-2027，并补充项目简介与主题。
- 自动 CI 执行基线验证；继承代码的格式 / lint 审计保留为手动入口。
- 本机四项必需检查通过；同步脚本兼容中文路径下 MinGW windres 的图标限制。

## 2026-09-19 · M7 失焦安全收口

- `3b551f9`：修复失焦后 stale 鼠标按钮复活。
- `a0d62a0`：验收按 WebView2 原生最小化语义验证可信失焦、持续 neutral、stale 抑制与 fresh 恢复。

## 2026-09-17 至 2026-09-18 · Runtime P0

- `ea3ce42`：恢复基线 checkpoint。
- `d2c85a3`：移除未注册机器人配置 command 的死 API，加入 IPC 契约测试。
- `ae15258`：解码初始化、解码与 JPEG 错误改为可恢复路径。
- `48a1406`：FFmpeg stdin 写入有界化，超时终止子进程并回退。
- `3815c85`：Runtime P0 阶段审计收口。

## 2026-08 至 2026-09 · 2026 基线与迁移边界

建立 SeasonProtocolProfile、RobotIdentity/Roster、ControlIntent、ControlSafetyPolicy 与 FieldProfile；完成 MQTT 回环与 UDP 视频验收。2027 专属功能保持等待。

## 上游 v1.0.0

基于 JNU-SHARK/SharkClient 的 `e3be0ee`（包含外置 AI 源码发行包）。保留上游提交历史与署名，详见 [上游基线](docs/upstream-baseline.md)。
