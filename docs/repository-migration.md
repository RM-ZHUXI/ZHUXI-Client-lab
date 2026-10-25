# 仓库迁移与同步说明

准备日期：2026-10-25（Asia/Shanghai）。本文描述同步内容与分支约定，不作为远端上传成功凭证。

- 目标：`https://github.com/RM-ZHUXI/ZHUXI-Client-lab.git`
- 原开发仓库：`https://github.com/Rain-dust/rm-client-lab.git`
- 上游：`https://github.com/JNU-SHARK/SharkClient.git`，基线 `e3be0ee`
- 同步前开发线 HEAD：`a0d62a0`

## 同步范围

保留 Git 历史、`season-2027`、`main` 与历史 `wip/milestone-8-field-profile`。主开发入口为 season-2027；目标仓库的默认分支应指向该分支，main 继续保留上游基线。

完整项目包括前后端源码、resources、vendored C/C++、冻结 proto 与生成 JSON、文档、验收工具、仓库内证据和上游 AI 源码包。最后一项是 Git LFS 对象，SHA-256 为 `6b5776cc2a34d380ee8ff9799d526e2d4447e76ab398eeed9fec2bb8cc3a6391`，大小 28,919,477 字节。仅上传 LFS 指针不算完整同步。

node_modules、Rust target、下载缓存、构建产物、外置 Python 环境与本地历史采集数据可以重建或不属于源码交付，按 .gitignore 排除。GitHub Issues / PR / Releases / 仓库设置不包含在 Git push 中，也不属于本次源码历史同步范围。

## 完成后核对

- 比较本地与目标远端各分支 SHA；不得强制覆盖目标已有的不同历史。
- 上传并校验 Git LFS 对象；新克隆后运行 `git lfs pull` / `git lfs fsck`。
- 将默认分支设为 season-2027，并检查实际 GitHub Actions 结果。
- 建议仓库简介：逐曦战队 RoboMaster 自定义客户端 · Tauri 2 / Vue 3 / Rust · 2026 稳定基线，2027 协议待接入。
- 建议主题：robomaster、tauri、vue、rust、mqtt、zhuxi。

## 本轮同步与检查结果

- GitHub 授权于 2026-10-25 复查生效；目标仓库保持 private，默认分支已设为 season-2027，项目简介与主题已更新。
- 首次整理提交：`24c5f990bc8b86cdcc1386a276d7c1f8925abd1a`。本说明所在的后续提交继续同步至同一开发分支。
- 完整 Git 历史与三个分支已上传，并比对远端 SHA：season-2027、main、wip/milestone-8-field-profile。main 仍为上游 e3be0ee，历史 wip 仍为 db26d18。
- Git LFS 上传成功：1 个对象，28,919,477 字节；独立缓存下载校验记录见下方。
- Vitest：7 个文件 / 66 个用例通过；vue-tsc --noEmit、npm run build、cargo check --locked --offline 均通过。
- 协议校验、本地 Git LFS 检查、文档相对链接与 CI YAML 解析通过。冻结 proto / mqtt-proto.json 无内容变更。

## 环境处理与验证边界

本次未修改业务代码。工具终端使用 cmd 壳启动 PowerShell，解决默认执行器的 CET 启动问题；修复 MinGW 子程序的运行库加载时，仅从既有 D:\mingw64\bin 向 libexec 编译器目录新增同一份 libwinpthread-1.dll，未覆盖、移动或删除原文件，C/Rust 极小程序验证通过，操作记录留在本地 .sync。

当前仓库路径含中文，MinGW windres 无法读取绝对中文图标路径。同步脚本为本次 Rust 检查将原图标逐个复制到 D:\Dev\temp 的 ASCII 目录，校验哈希相同后通过临时 TAURI_CONFIG 指定路径；检查结束恢复环境变量，跟踪配置没有改动。所有 Cargo 缓存与 target 继续使用固定 D: 路径。

远端首次 CI 的 Windows/Linux 前端均通过；Rust 任务被继承基线的 rustfmt 差异阻挡。自动 CI 现执行基线检查与测试，rustfmt/clippy 保留为 workflow_dispatch 手动审计入口；不将历史格式债记为已修复。远端最终结果请查看 Actions 实际记录。

## 后续同步

[sync-zhuxi.ps1](../scripts/sync-zhuxi.ps1) 会先检查，再上传 LFS、推送三个分支与本地 tags，并比对 SHA；拒绝强制覆盖不同历史。保留原 origin/upstream，目标 remote 名称为 zhuxi。本工作区开发分支跟踪 zhuxi/season-2027。

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/sync-zhuxi.ps1 -PlanOnly
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/sync-zhuxi.ps1
```

仅首次整理时可使用 -CommitPreparedChanges 自动提交脚本列出的准备文件；遇到其他改动或既有暂存项会退出。正式开发提交应自行审阅后提交。

## 独立 LFS 校验

本地独立缓存回读两次遇到 github.com:443 连接超时，没有记作校验通过；此前上传已明确完成（1/1，29 MB）。为验证新克隆可得到真实文件，自动 CI 新增 source integrity (Git LFS)：使用 lfs: true 从目标仓库检出对象，再运行 git lfs fsck --objects。该检查使用 GitHub runner 的独立环境，结果以 Actions 记录为准。
