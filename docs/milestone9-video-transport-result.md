# Milestone 9 Status

**VERIFIED — 本机 2026 H.265 → UDP → 真实 Tauri Dashboard 链路。**

2026-09-10，branch `season-2027`，HEAD `67b44c5cad4ca9c354cce1a2418c48b856ef93e2`。本轮无 commit / push。结论限于下面的源码、输入、运行环境与观察时长，不包含长期性能认证。

Precheck 已执行 git status / branch / HEAD / diff --check 及 storage-preflight。C: 可用 17.88 GB，D: 251.63 GB；Cargo target/cache、npm cache、测试媒体与构建输出均在 D:。仅新增 `scripts/video-acceptance/` 和本报告。

# Video Architecture

`VideoSourceManager.handleSourceTypeChange` → `Dashboard.connect` → `startUdpStream` → `api-shim.ts udpStream.start` → `udp_bridge.rs udp_stream_start` → `udp_receive_loop` → `FrameAssembly.write_fragment/finalize` → `detect_frame_type` → `send_frame_to_frontend` / H.265 worker → `SmartDecoder.decode_to_yuv` → `YuvFrame.to_jpeg` → `MjpegBroadcaster.publish` / `MjpegStreamServer` → Dashboard `<img class="udp-mjpeg-stream">`。

源码位置：`src/components/Dashboard/VideoSourceManager.vue`、`src/views/Dashboard.vue`（connect 2295，startUdpStream 1709，stopUdpStream 1870 附近，img 3537）、`src/api-shim.ts`、`src-tauri/src/udp_bridge.rs`（start 225，status 376，header parse 654，worker 505）、`src-tauri/src/udp_bridge/{assembly,codec_detect,mjpeg,stats}.rs`、`src-tauri/src/video_decoder.rs`。

默认地址来自 `src/protocol/season2026.ts`：`0.0.0.0:3334`。本次内存配置改为 `127.0.0.1:3334`，sourceHost 也为 loopback。源码解析明确为大端 `u16 frame_number / u16 fragment_index / u32 total_frame_size`，8 字节头；最多 16 MiB/帧、16 个在途组装、120 ms 超时、H.265 队列容量 6。当前后端强制输出 MJPEG；旧文档中的默认前端 WebCodecs 路径不是本次实际链路。

存在 UDP、camera、file 模式；后两种为调试用途。初始选中 UDP 不会自动启动 receiver：实测 running=false。调用现有 Dashboard.connect 后启动；stopUdpStream/cleanup 关闭 receiver 和 MJPEG。停止后 running=false、URL=null；重新连接得到新 MJPEG 端口和真实新帧。仅调用现有 source selector 切换到 file 时 running 仍为 true；源码 `handleVideoConnected(false)` 只更新状态，未做 cleanup。本次记录该行为，不修复；未播放文件或打开摄像头。

# Test Source

Source: 本机现有 FFmpeg 9.0.1 `lavfi testsrc2`，仓库未找到 sample / SharkTestServer；未下载或增加依赖。

Codec: H.265/HEVC Main、yuv420p、Annex B、AUD、每秒关键帧及重复参数集、无 B 帧。

Resolution: 640×360。FPS: 生成和发送均为 20；裸流 ffprobe r_frame_rate=20/1，avg_frame_rate=25/1 是裸流解复用默认值，不代表发送速率。

UDP target: 127.0.0.1:3334；发送器也只绑定 127.0.0.1。每包最多 1200 字节 payload，所有合法帧都分片。

Duration: 10 秒/200 AU 的 1,262,915 字节源循环播放。启动客户端前，ffprobe 读取 200 帧；FFmpeg 独立完整解码生成 200 个变化的 framemd5，exit 0。源有效。最初手动生成，随后 prepare.ps1 成功复验；PowerShell stderr 处理的一次打包脚本试跑失败保留在工作记录中，未用失败源启动客户端。

# UDP

Socket: Windows endpoint 实测 `127.0.0.1:3334`，OwningProcess 6368，真实 `SharkClientRustVersion.exe`。

Packets: 连续播放结束累计成功发送 **21,737 包 / 23,921,447 bytes / 3,760 分片帧**。Rust 无 packet counter；其 `totalBytes=23,921,447` 与发送端完全一致，配合解码输出证明到达和处理。不能把发送计数伪称 Rust 独立收包计数。

Frame assembly: 3,736 个已解码/发布帧，droppedFrames=0，droppedOldFrames=24，errors=0，decodeQueueDepth=0。`receivedFrames` 在 H.265 worker 解码成功且通过限帧后增加，不是压缩 AU 接收计数。24 个旧帧/限帧丢弃约占输入 0.64%，不能称为零丢帧。

Result: PASS。

# End-to-End Video

Rust processing: 实测 `cpu-libde265`，decoded/output 均 640×360。未覆盖 GPU/internal-ffmpeg。

Frontend receive: 真实 WebView `<img>` 消费 `http://127.0.0.1:54225/udp.mjpg`，naturalWidth=640、naturalHeight=360、display 可见。

Visible video: CDP 获取实际 Dashboard 截图并检查，HUD 背后是测试图；从真实 img 绘制的图像已保存。视频内容未被替换，也未用测试动画替代。

Continuous playback: 首帧证据后再持续 **180.638 秒**，38 次显示图像采样、38 个不同 SHA-256。另有开始前 8 秒播放。10 秒源循环意味着部分跨周期图像重复是预期；连续区间采样均变化。没有观察到持续冻结或解码损坏，截图不是完整逐帧视觉质量认证。

Result: PASS。

# Interruption

Source stopped: 停止发送 10 秒（先等待 2 秒，再观察 8 秒）。

Client behavior: receiver 保持 running，帧数停在 3,736，图像哈希不变；保留最后一帧，API 继续响应。

Source restarted: 同一源在重复参数集的关键帧处恢复。Recovery: 无需重连，7 秒内帧数到 3,876，显示图像改变。显式 stop/start 另测通过，重启后 5 秒发布 95 帧。

# Invalid UDP

Result: PASS，最小 3 包，无 fuzz：3 字节短头、全零 8 字节头（total_size=0）、合法头声明 100 字节但只给 4 字节 payload 的不完整帧。实测 droppedFrames +3、errors +1；短头在 totalBytes 增加前被丢弃，因此此后发送/接收字节差 3 符合源码。

合法流随后恢复，帧数升至 3,995、图像变化，receiver/API 无失联。errors=1 是明确注入的非法长度错误，不能写成全过程零错误。

# Runtime Stability

Duration: 连续段 180.638 秒，全流程约 220 秒。

CPU: 实际 Tauri 的 7 个 WebView 后代，连续段 36 个样本，累计 CPU 增量约 **38.1% 单核**（100%=一个 CPU 核，不是任务管理器全机百分比），无持续 CPU 饱和。Rust 进程累计约 35.44 CPU 秒/约 194 秒；直接 CPU/内存采样仅末段约 25 秒。

Memory: WebView working set 501.9–527.7 MiB（首 518.0 → 末 510.3）；private memory 首 600.4 → 末 709.1 MiB，范围 600.4–735.7。**private memory 有增长，未证实泄漏，也不能断言内存完全稳定。** CDP canvas/PNG 采样和 Vite 开发环境影响该指标。Rust 末段 working set 30.7–32.0 MiB、private 10.8–12.1 MiB；初始采样正则漏掉 Rust 名称，因此不声称有完整 3 分钟 Rust 内存趋势。

Rust errors: 合法连续段视频 errors=0；注入后 errors=1。全流程 API 可响应，无观察到 panic/crash。Windows GUI 程序未把 tracing 明细写入重定向 cargo 日志，因此不能声称完整 Rust 日志扫描无错误。清理拥有的进程树后 cargo 记录 exit 0xffffffff，发生在 completed 之后，是验收清理终止，不是运行中崩溃。前端只有预期的非 loopback MQTT 请求被测试守卫拦截，无 Runtime.exceptionThrown。

# Regression

Tests: PASS，6 files、64/64 tests，exit 0。

Typecheck: `vue-tsc --noEmit` PASS，exit 0。

Build: `npm run build -- --outDir D:\Dev\temp\rm-video-test\build` PASS，exit 0，2.72 秒。

Cargo: `cargo check --locked --offline --manifest-path src-tauri/Cargo.toml` PASS，exit 0；D: GNU 工具链与缓存配置。未重跑 MQTT acceptance，文件哈希确认未改。

# Production Source Changed

**NO。** 389 个本轮开始前存在的 tracked / nonignored 文件逐一 SHA-256 比对，changed=[]。范围包含 production source、协议、root dependencies、M8.5 工具与所有旧 dirty 文档。生成 protobuf JSON 的 predev/prebuild 未改变文件字节。git diff --check PASS（既有 LF/CRLF 提示保留）。

旧 dirty 原样保留：package.json、package-lock.json、src-tauri/Cargo.toml、src/generated/mqtt-proto.json；未跟踪的 docs/assumption-inventory.md、current-project-state-audit.md、handoff-codex-milestone1.md、milestone8.5-mqtt-transport-verification.md、project-recovery-audit.md、project-reverification.md。未 stage、commit、push。

新增测试目录仅 Node 内置模块/PowerShell、README 和小型 evidence，无 node_modules / dist / dependency lock。测试媒体、完整日志、临时 Tauri 配置、构建输出均在 D: 外部目录。测试拥有的应用进程及监听端口已清理。

# What This Proves

现有客户端能把符合已核对分片格式的本地 H.265 视频真正接收、拼帧、解码并显示在 Dashboard；持续运行、停源恢复和少量坏包后继续工作，现有 64 项回归仍通过。

紧凑证据：`scripts/video-acceptance/evidence/summary.json`、`first-frame.png`、`recovered.png`。完整证据：`D:\Dev\temp\rm-video-test\` 下 events.jsonl、dashboard-first.png、source.framemd5、probe.json、socket.json、performance.jsonl、owned-performance.jsonl、regression-*.json、tests.log、typecheck.log、build.log、cargo-check.log、all-files-after.json。复现步骤见 `scripts/video-acceptance/README.md`。

# What This Does NOT Prove

没有真实机器人，没有真实裁判系统，没有赛场弱网，没有 2027 video/protocol 保证。未覆盖真实硬件编码器、1080p、高帧率、GPU 解码、乱序/随机丢包、所有坏包或文件/摄像头播放。未排除长期 WebView 内存增长，未取得完整 3 分钟 Rust 内存序列；此为短期传输可用性验证。

# Recommended Next Step

审阅并确认本 M9 报告、验收工具与 evidence 后，再做独立 checkpoint；本轮不执行。
