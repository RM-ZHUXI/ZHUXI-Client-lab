# 来源与第三方许可说明

## SharkClient 上游

本项目基于 [JNU-SHARK/SharkClient](https://github.com/JNU-SHARK/SharkClient) v1.0.0，基线提交 `e3be0ee1109a4db80fb0647f8963bd3627b18560`。保留原有 JNU-Shark 署名、源码和提交历史；逐曦二次开发沿用仓库既有的 GPL-3.0 许可声明，全文补齐于 [LICENSE](LICENSE)。

## 随仓源码与资源

| 内容 | 来源 / 许可依据 |
| --- | --- |
| `src-tauri/vendor/libde265/` | struktur AG / Dirk Farin 等；源文件声明 LGPL-3.0-or-later。许可正文见 [LGPL-3.0](LICENSES/LGPL-3.0.txt)，其引用的 GPLv3 正文见根 LICENSE |
| `src-tauri/vendor/extra/win32cond.*` | DOC software / Douglas C. Schmidt 及研究团队；保留源文件中的许可与版权声明 |
| `src/assets/fonts/` | 上游附带的 Orbitron、Share Tech Mono 字体；补充 Google Fonts 官方字体目录中的 SIL Open Font License，见 [Orbitron](LICENSES/Orbitron-OFL.txt) / [Share Tech Mono](LICENSES/ShareTechMono-OFL.txt)；本地字体具体版本未重新取证 |
| `resources/`、图标与地图 | 继承自上游；本仓未提供逐项资源权属清单，不另行推定其许可 |
| `SharkVisionLiteServer-open-source-v1.0.0-20260519.zip` | 上游外置 AI 后端发行包；Git LFS 管理，内部代码、模型与数据应分别查阅包内说明，不自动视为客户端统一许可 |

## 包管理依赖

npm / Cargo 依赖以 `package-lock.json`、`src-tauri/Cargo.lock` 锁定。各依赖遵循各自随包分发的许可证；本文件不是完整依赖 SBOM。对外发布二进制时，应按实际包含的依赖和可选 FFmpeg / AI 组件核对并附带所需许可与来源。

补充的许可文本直接取自 GNU 官方 [GPLv3](https://www.gnu.org/licenses/gpl-3.0.txt) 与 [LGPLv3](https://www.gnu.org/licenses/lgpl-3.0.txt)，未改写正文。
