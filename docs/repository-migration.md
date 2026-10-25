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

## 本轮准备与检查结果

- Vitest：7 个文件 / 66 个用例通过。
- vue-tsc --noEmit：通过。
- npm run build：通过（含协议生成；已恢复生成器造成的纯行尾差异，冻结文件无 diff）。
- 协议校验、Git LFS 本地对象检查、文档相对链接与 CI YAML 解析：通过。
- cargo check：未完成；工具受限环境不能写入 D:\Dev\caches\cargo-target，提升权限终端又因 Windows CET 兼容错误无法启动。不是 Rust 编译通过记录。
- GitHub 授权：2026-10-25 已复查生效，目标为私有空仓库，当前账号具有写入与管理权限。
- Git 提交 / 上传：尚未执行；当前工具环境不能创建 .git/index.lock，终端执行器仍报 Windows CET 兼容错误；本机 Git HTTPS 也报 SEC_E_NO_CREDENTIALS。仓库授权已解决，本机执行环境限制尚未解决。

准备的 [sync-zhuxi.ps1](../scripts/sync-zhuxi.ps1) 可在本机正常 PowerShell 环境继续完成检查、提交、LFS 与完整历史同步。默认保留 origin/upstream，增加名为 zhuxi 的目标 remote；不会强制覆盖不同历史。使用 -CommitPreparedChanges 时仅暂存本轮列出的文档、元数据、CI 与同步脚本；检测到其他改动或既有暂存项就退出。

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/sync-zhuxi.ps1 -PlanOnly
# 完成本机 GitHub 登录 / 仓库授权后，在正常终端运行：
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/sync-zhuxi.ps1 -CommitPreparedChanges
```

脚本仅在四项必需检查通过后提交并推送；远端分支 SHA 比较通过才报告源码同步完成。GitHub 默认分支与 About 信息仍需以远端实际状态核对。
