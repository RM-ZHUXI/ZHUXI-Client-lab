# 本机 MQTT 与焦点安全验收

只连接 `127.0.0.1:1884` 的真实 Aedes broker，运行当前源码的真实 Tauri/Rust 客户端。
不改生产源码、protobuf、根 package.json 或根 lockfile，不连接机器人/裁判网络。

## 准备

需要 Windows、Node >=24、项目现有前端依赖、缓存完整的 Rust GNU 工具链。
独立工具依赖在本目录的 package.json / package-lock.json 中固定解析版本。
在本目录执行 `npm ci --cache D:\Dev\caches\npm --no-audit --no-fund`；不要在 C: 放工具缓存。
若已有完全相同的工具依赖，可传 `-DepsDir` 指向含 package.json 和 node_modules 的目录，无需重新安装。
`-DepsDir` 是方便复用的选项；runner 会核对其中 aedes/mqtt 版本与本目录 lockfile，不一致即拒绝运行。

## 运行

从仓库根运行基础通信检查：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/mqtt-acceptance/run.ps1
```

连同实际失焦验收：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/mqtt-acceptance/run.ps1 -Focus
```

输出默认保存在 `D:\Dev\temp\rm-mqtt-acceptance\<timestamp>`；`-OutputRoot` 仅接受 D: 绝对路径。
启动前要求 1420、1884、9222 三个端口均空闲，防止连接到其他应用。
launcher 显式配置 D: Cargo/cache/temp、GNU、-g0、offline，不自动下载 Rust 依赖。

## 必须亲自执行的 OS 转换（也可由原生 UI 自动化执行）

脚本先自动运行双向通信、非法包和断线重连，随后发出 `ACTION_REQUIRED`。
每个动作有 120 秒等待窗口；未满足前置条件按失败记录，绝不补造 focus/visibility。

1. `alt-tab`：W+左键已由 CDP 置为按下状态，切至客户端后按 Alt+Tab 到其他普通窗口；不要人为按 W 或鼠标左键。
2. `restore-alt-tab`：重新激活客户端。脚本自动检查旧 repeat/buttons 不恢复，再检查 fresh keydown/mousedown 生效。
3. `minimize`：脚本通过现有应用 API 退出全屏并等待窗口变化后，再置入 W+左键；按提示最小化客户端。Windows Tauri/WebView2 原生最小化不保证 Page Visibility API 进入 hidden（实测保持 visible、不触发 visibilitychange，仅可信 blur）；验收以窗口 focus-loss 后控制安全不变量为准（neutral 持续、keyboard/mouse buttons 清零），visibilityState 作为诊断项记录。不能修改 hasFocus/visibility 的返回值。
4. `restore-minimize`：恢复并激活客户端，脚本自动检查 stale/fresh。

CDP 只生成控制输入与读取真实 WebView 状态；失焦/最小化必须来自原生 OS 动作。
脚本检查可信 blur/visibilitychange 事件、失焦期间持续 neutral（keyboard/mouse buttons 清零）、恢复后的旧输入抑制及 fresh input；visibilityState/visibilitychange 仅作平台行为诊断记录（见 2026-09-19 M7 复验：WebView2 最小化不触发 Page Visibility API）。
允许最多 150 ms 观察窗口用于已在途帧；该阈值是本机测试容差，不是比赛安全延迟保证。

## 隔离方式

Tauri 临时配置从原配置复制完整 windows 项（保留 create:false），初始页面为 about:blank。
CDP 附着仅接受唯一的 about:blank page。随后拦截入口 HTML，在 main.ts 导入前把原 DEFAULT_MQTT_CONFIG 的可变 endpoint 设置为本机 broker，再运行原应用。
broker、编码、Tauri IPC、Rust rumqttc、worker、store 均为真实链路，无 mock。
入口拦截在整个测试期间保留；入口结构变化会失败，不回退到非回环默认地址。
这是隔离配置的开发验收，不等于未配置的生产启动或实机验收。

## 输出与退出

- `result.json`：HEAD、每项判定、错误、开始/结束时间。
- `events.jsonl`：broker 收到的原始 hex、独立 subscriber 解码、订阅和页面日志。
- `choreo.json`：verify 在每个 OS 转换点写入的 phase 标记（`need-focus` / `away-*` / `restore-*` / `done`），供可选的原生 UI 自动化消费；人工执行时仍以控制台 `ACTION_REQUIRED` 提示为准。
- `tauri.json`、`tauri.stdout.log`、`tauri.stderr.log`：实际启动配置和输出。
- `source-before.json` / `source-after.json`：生产文件哈希检查。

任何断言失败退出非零；基础模式返回 `TRANSPORT_PASS_FOCUS_NOT_REVERIFIED`，只有 `-Focus` 所有检查通过才返回 PASS。
finally 释放输入并断开 MQTT，关闭本轮 broker；launcher 清理自己创建的进程树，不关闭先前已有服务。
保留失败证据，不修改生产源码使测试通过，不自动 commit/push，不删除历史报告。

## 范围限制

不是弱网、吞吐、实时性上限、真实机器人动作、退出安全或 2027 适配测试。
Telemetry 的模拟数据、debug command panel 和硬件控制器不在本包的焦点安全验收范围。
