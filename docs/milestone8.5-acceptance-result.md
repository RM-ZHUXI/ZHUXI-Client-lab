# M8.5 可复现验收包与 M7 焦点复验

日期：2026-09-09。HEAD 保持 `baf6d372b6b70a2ed46deba70662bd6a1446ba4a`，分支 `season-2027`。本轮是用户批准的验收包整理，不开发 M9 / 2027 功能，不改生产源码或冻结协议，不 commit/push。

## 结论

验收包已放入 `scripts/mqtt-acceptance/`，可从仓库运行，包含独立依赖 lockfile、启动器、CDP 客户端、真实 Aedes broker、外部 subscriber、断言及失败日志。使用方式见该目录 README。

**本机 MQTT 全链通过；真实 Alt+Tab → neutral → refocus → stale input 不恢复 → fresh input 生效已实测通过。hidden 分支仍未复验，不能把整个 M7 提升为无条件 VERIFIED。**

本轮最小化确实引发了原生 blur 和 `document.hasFocus()=false`，但 WebView 的 `document.visibilityState` 始终为 visible，未出现可信 visibilitychange 到 hidden。保留前置条件失败，不用合成事件、覆写 hasFocus/visibility 或生命周期仿真替代原生隐藏。

## 新增文件职责

| 文件 | 职责 |
| --- | --- |
| `scripts/mqtt-acceptance/run.ps1` | 端口占用拒绝、D: 存储/GNU/offline 环境、完整 Tauri 窗口配置覆盖、生产文件哈希、清理本轮进程树。 |
| `start-tauri.ps1` | 从正确仓库执行 tauri dev。 |
| `cdp.mjs` | 仅连接唯一 about:blank 测试 WebView；请求超时及 socket 关闭处理。 |
| `verify.mjs` | 真实 broker、外部订阅端、冻结 schema 解码、双向/异常/重连和焦点断言；原始 hex、原生事件、分项结果。 |
| `package.json` / `package-lock.json` | 与应用根依赖独立，使用 Aedes 1.1.2 / mqtt.js 5.15.2 的既有解析版本；复用外部依赖时强制版本匹配。 |
| `README.md` | 准备、运行、原生 OS 操作、隔离原理及结果解释。 |

启动前将原配置的完整 windows 项复制到 D: 临时配置，保留 create:false，初始页 about:blank，开启 CDP。入口 HTML 在 main.ts 导入前仅覆盖原 DEFAULT_MQTT_CONFIG 的 endpoint 为 127.0.0.1:1884，随后执行原应用。原 publish、IPC、Rust、decoder、store 都没有 mock。入口拦截在测试运行期间保留，入口变化直接失败，不回退非回环地址。

## 运行记录

基础模式：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/mqtt-acceptance/run.ps1 -DepsDir D:\Dev\temp\rm-mqtt-test
```

焦点模式在以上命令后加 `-Focus`，按 ACTION_REQUIRED 提示执行原生切换/最小化/恢复。

本轮复用既有外部 node_modules，没有下载安装依赖。Node v24.14.0，Aedes 1.1.2，mqtt.js 5.15.2。所有 broker 仅监听 127.0.0.1:1884。

| 外部证据目录后缀（位于 D:\Dev\temp\rm-mqtt-acceptance） | 结果 |
| --- | --- |
| `20260909-230618-399` | 双向/异常/重连 PASS；原生 Alt+Tab 全链 PASS；hidden 前置条件 120 秒超时，整体 exit 1。 |
| `20260909-231224-276` | 基础模式 exit 0，`TRANSPORT_PASS_FOCUS_NOT_REVERIFIED`。生产哈希 168 个文件，0 改变。 |
| `20260909-231302-645` | 双向/异常/重连 PASS；焦点恢复后 fresh frame 15 秒超时，exit 1。原生工具期间报告窗口有其他输入变化；当时日志不足以确定具体原因，不能说应用已修好或该失败不存在。 |
| `20260909-231630-879` | 增加稳定焦点等待与分阶段状态记录后的最终复验；Alt+Tab 全链 PASS，hidden 仍未满足前置条件。结果副本见 `mqtt-acceptance-20260909-result.json`。 |

没有删除中间失败结果，也没有通过修改应用来使它通过。最后一次仅改进了测试工具的稳定焦点检查和失败诊断；不以最后成功掩盖前次超时。

仓库内同时保存 `mqtt-acceptance-20260909-result.json`（最终原始结果）、`mqtt-acceptance-20260909-history.json`（此前三次原始结果）及 `mqtt-acceptance-20260909-events.jsonl.gz`（最终运行完整事件日志，无删节 gzip 压缩）。压缩后解压逐字节比对通过；无需依赖外部临时目录即可审查本轮主要证据。

## 关键实测证据

- 真实自动订阅的 26 topic 与运行中的 season2026 列表逐项相同。
- W+左键经 RoboControl / ControlIntent / SafetyPolicy / encoder / Tauri / Rust / Aedes，独立订阅端收到 `0800100018002001280030013800`；释放后为 `0800100018002000280030003800`。
- 两组 GameStatus 入站全部字段与预期对象深度相等。
- 两组 malformed 后 store 完全不变，后续合法包仍能更新。
- broker 停止后 Rust=`reconnecting`、shim=`disconnected`；重启无需手动 connect，26 topic 全部重订阅，入站恢复。
- 最终 Alt+Tab：原生可信 blur、focus=false / visible=visible；失焦持续窗口观察到 6 条 canonical neutral。恢复并稳定 1 秒后，旧 key repeat / mouse buttons 保持无按键；新 keydown/mousedown 再次得到 W+左键帧。
- 允许 150 ms 的已在途包观察容差；这只是本机测试阈值，不是实机停止延迟保证。
- hidden：原生最小化后 focus=false，但 visible=visible；没有覆盖 hidden policy 的真实事件路径。

## 验证与变更边界

- 原有单元测试：6 files / 64 tests / 64 passed / 0 failed / 0 skipped。
- 新 JS 工具通过 `node --check`，独立 manifest/lock 的依赖映射一致。
- 当前应用经 tauri dev 实际编译启动，生产文件哈希未变化；保留已有 GNU linker `.drectve` warning。
- 所有工具输出、Cargo、npm cache、TEMP 都在 D:；预检 C: 剩余约 18.07 GB，本轮未向 C: 安装大型产物。
- 根 package.json / lockfile 的原有 dirty 元数据保留；其他旧报告不覆盖，新增本记录与结果副本。
- 只有工具与文档新增，没有修复生产 bug，没有创建 2027 schema、TeamLink 或控制器功能。

## 当前判定

M8.5 本机通信：**VERIFIED**。Alt+Tab 子场景：**VERIFIED（本轮测试范围）**。M7 总体仍 **TESTED / runtime 部分已复验**，因为 hidden 尚未验证、且保留一次 fresh-input 超时观察。

验收包交付完成；全部焦点场景验收仍为 **PARTIAL**。进一步定位 hidden 通知为何不发生应作为独立问题处理，本轮不改生产实现。
