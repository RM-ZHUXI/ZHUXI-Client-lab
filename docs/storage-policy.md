# Storage Policy（开发存储策略）

> 本文件是仓库的**磁盘使用宪法**。任何涉及大型产物（构建、缓存、下载）的操作必须遵守。
> 背景：2026-08-16 环境事故——Rust/Node 构建默认写入 C: 导致 C: 仅剩 5.8 GB。

## 开发盘与路径（2026-08-16 生效）

| 项目 | 路径 |
| --- | --- |
| 开发盘 (DEV_DRIVE) | `D:` |
| 开发根 (DEV_ROOT) | `D:\Dev` |
| 仓库位置 | `D:\Users\Desktop\rm-client-lab`（非 C:，无需迁移） |
| Cargo target | `D:\Dev\caches\cargo-target`（环境变量 `CARGO_TARGET_DIR`，用户级） |
| Cargo home（registry 等） | `D:\Dev\caches\cargo`（环境变量 `CARGO_HOME`，用户级） |
| npm cache | `D:\Dev\caches\npm`（`npm config set cache`，全局配置） |
| pip cache | `D:\Dev\caches\pip`（环境变量 `PIP_CACHE_DIR`，用户级） |
| Playwright 浏览器 | `D:\Dev\caches\ms-playwright`（环境变量 `PLAYWRIGHT_BROWSERS_PATH`，用户级） |
| 系统临时目录 | `D:\Users\Temp`（`TEMP`/`TMP`，已由系统配置重定向） |
| 工具目录 | `D:\Dev\tools`（npm 全局包如迁移至此） |

## 允许自动清理（可再生成）

```text
<repo>/src-tauri/target            （已重定向到 D:\Dev\caches\cargo-target）
<repo>/dist  /build                （vite 产物，npm run build 可重建）
<repo>/node_modules                （npm install 可重建；repo 在 D: 无需删）
D:\Dev\caches\*                    （各 cache，可重新下载）
%TEMP% 内容                        （D:\Users\Temp）
C:\Users\Administrator\AppData\Local\Temp 内容
C:\Windows\Temp 内容
CrashDumps / CachedExtensionVSIXs 等明确缓存
```

## 禁止自动清理

```text
C:\Windows   C:\Program Files   C:\Program Files (x86)   C:\ProgramData
Visual Studio / Build Tools / Windows SDK / MSVC
.rustup（Rust toolchain，正在使用）
.cargo\bin（rustup/cargo 可执行文件；CARGO_HOME 已重定向但 bin 保留原处）
C:\Users\Administrator\.cache\codex-runtimes（Agent 运行时）
用户 Documents / Desktop / Pictures / Downloads 中用途不明的文件
应用数据：JianyingPro / Tencent / QQ / Chrome 用户数据 / Obsidian 等
pagefile.sys / hiberfil.sys（系统管理，需管理员+重启，不自动处理）
```

## 规则

1. **Large Artifact Rule**：任何预计超过 **500 MB** 的安装/下载/构建/模型/SDK/缓存，
   若将写入 C:，禁止直接执行；必须重定向到 `D:\Dev`（见 AGENTS.md）。
2. Rust 构建一律确认 `CARGO_TARGET_DIR` 指向 `D:\Dev\caches\cargo-target` 后再执行。
3. npm 相关操作确认 `npm config get cache` 返回 `D:\Dev\caches\npm`。
4. 每次大型构建前后运行 `scripts/storage-preflight.ps1` 检查磁盘。
5. 新开终端时环境变量可能未刷新：先用 `storage-preflight.ps1` 校验。
