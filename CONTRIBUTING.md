# 贡献指南

请从 `season-2027` 开始开发，并向该分支提交 Pull Request。`main` 是上游基线，`wip/milestone-8-field-profile` 是历史存档。

## 开始前

按顺序阅读 [AGENTS.md](AGENTS.md)、[PROJECT_RECOVERY.md](PROJECT_RECOVERY.md)、[当前基线](docs/recovery-baseline.md) 和 [源码阅读顺序](docs/files-to-read-first.md)。PROJECT_RECOVERY 是 2026-09-17 的历史审计，后续修复与验收以 recovery-baseline 为准。

较大改动请先在 [Issues](https://github.com/RM-ZHUXI/ZHUXI-Client-lab/issues) 说明目标、复现步骤和范围。不要把代码里的 TODO 当作自动获准的开发任务。

## 开发约束

- 遵守存储策略，大型依赖、临时文件与 Rust target 写入 D: 固定目录。
- 冻结 `UDP-MQTT Server/proto/` 与 `src/generated/mqtt-proto.json`，不得猜测 2027 协议。先阅读 [变更边界](docs/2027-change-boundary.md) 与 [ADR](docs/adr/)。
- 协议、机器人名单、控制意图、安全策略和场地模块有行为回归测试；修改时说明行为差异及依据。
- 涉及输入、失焦或发布链的修改，需要复验真实 Alt+Tab / 原生最小化 / stale 输入抑制路径。
- 保留上游署名、第三方源码许可头及 GPL-3.0 许可。
- 不提交凭据、运行日志、模型缓存、node_modules、Python 虚拟环境或构建产物。AI 源码发行包由 Git LFS 管理。

## 提交与验证

```powershell
git switch season-2027
git pull --ff-only
git switch -c codex/your-change
npm ci
npm test
npm run typecheck
npm run build
cargo check --locked --offline --manifest-path src-tauri/Cargo.toml
```

执行前先按 README 设置存储和 GNU 工具链变量。离线检查失败且缺少依赖时，先核对缓存路径，再联网补齐依赖；不要把下载重定向回 C:。

提交聚焦一个目标。PR 说明应包括问题、行为变化、验证结果和未验证部分；测试未运行时写明原因。MQTT / 视频修改使用 [MQTT 验收包](scripts/mqtt-acceptance/README.md) / [视频验收包](scripts/video-acceptance/README.md) 补充真实链路证据。

报告安全问题请先阅读 [SECURITY.md](SECURITY.md)。

自动 CI 与上述必需检查对齐，并运行 Rust 测试；rustfmt / clippy 保留在 workflow_dispatch 的手动审计中。当前基线已有格式差异，格式债不应通过无关功能提交进行全仓混排。
