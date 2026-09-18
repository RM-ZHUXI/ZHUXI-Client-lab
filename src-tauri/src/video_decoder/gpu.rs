//! GPU-accelerated H.265 decoder via FFmpeg subprocess (`-hwaccel auto`).
//!
//! Spawns an external `ffmpeg` and pipes raw HEVC into stdin, parses the
//! resulting `yuv4mpegpipe` (Y4M) stream from stdout. Per-platform hwaccel
//! probing tries d3d11va/dxva2/qsv/cuda on Windows, vaapi/qsv/cuda on Linux,
//! videotoolbox on macOS. Falls back to "auto" if none enumerated.

use std::collections::VecDeque;
use std::io::{BufWriter, Read, Write};
use std::path::PathBuf;
use std::process::{Child, ChildStdout, Command, Stdio};
use std::sync::mpsc::{self, Receiver, Sender, SyncSender, sync_channel};
use std::sync::{Arc, Mutex, OnceLock};
use std::thread::JoinHandle;
use std::time::{Duration, Instant};

use tracing::{debug, error, info};

use super::YuvFrame;

/// Spawn `Command` without flashing a console window on Windows.
/// Sets `CREATE_NO_WINDOW` (0x08000000); no-op on other platforms.
#[inline]
fn no_window(cmd: &mut Command) -> &mut Command {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    cmd
}

fn ffmpeg_binary_name() -> &'static str {
    if cfg!(windows) {
        "ffmpeg.exe"
    } else {
        "ffmpeg"
    }
}

fn node_ffmpeg_platform_dir() -> &'static str {
    if cfg!(all(windows, target_arch = "x86_64")) {
        "win32-x64"
    } else if cfg!(all(windows, target_arch = "x86")) {
        "win32-ia32"
    } else if cfg!(all(target_os = "linux", target_arch = "x86_64")) {
        "linux-x64"
    } else if cfg!(all(target_os = "linux", target_arch = "x86")) {
        "linux-ia32"
    } else if cfg!(all(target_os = "linux", target_arch = "arm")) {
        "linux-arm"
    } else if cfg!(all(target_os = "linux", target_arch = "aarch64")) {
        "linux-arm64"
    } else if cfg!(all(target_os = "macos", target_arch = "x86_64")) {
        "darwin-x64"
    } else if cfg!(all(target_os = "macos", target_arch = "aarch64")) {
        "darwin-arm64"
    } else {
        ""
    }
}

fn verify_ffmpeg_candidate(candidate: PathBuf) -> Option<String> {
    if !candidate.is_file() {
        return None;
    }

    let status = no_window(&mut Command::new(&candidate))
        .arg("-version")
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status()
        .ok()?;

    if status.success() {
        Some(candidate.to_string_lossy().into_owned())
    } else {
        None
    }
}

fn push_candidate(candidates: &mut Vec<PathBuf>, path: PathBuf) {
    if !candidates.iter().any(|existing| existing == &path) {
        candidates.push(path);
    }
}

fn push_root_ffmpeg_candidates(
    candidates: &mut Vec<PathBuf>,
    root: &std::path::Path,
    binary_name: &str,
    platform_dir: &str,
) {
    push_candidate(candidates, root.join(binary_name));
    push_candidate(candidates, root.join("ffmpeg").join(binary_name));
    push_candidate(candidates, root.join("resources").join(binary_name));
    push_candidate(
        candidates,
        root.join("resources").join("ffmpeg").join(binary_name),
    );
    push_candidate(
        candidates,
        root.join("src-tauri").join("resources").join(binary_name),
    );
    push_candidate(
        candidates,
        root.join("src-tauri")
            .join("resources")
            .join("ffmpeg")
            .join(binary_name),
    );

    if !platform_dir.is_empty() {
        push_candidate(
            candidates,
            root.join("node_modules")
                .join("@ffmpeg-installer")
                .join(platform_dir)
                .join(binary_name),
        );
        push_candidate(
            candidates,
            root.join("UDP-MQTT Server")
                .join("node_modules")
                .join("@ffmpeg-installer")
                .join(platform_dir)
                .join(binary_name),
        );
    }
}

fn collect_ffmpeg_candidates() -> Vec<PathBuf> {
    let mut candidates = Vec::new();
    let binary_name = ffmpeg_binary_name();
    let platform_dir = node_ffmpeg_platform_dir();

    if let Ok(explicit_path) = std::env::var("SHARK_FFMPEG_PATH") {
        let trimmed = explicit_path.trim();
        if !trimmed.is_empty() {
            push_candidate(&mut candidates, PathBuf::from(trimmed));
        }
    }

    if let Ok(current_dir) = std::env::current_dir() {
        for root in current_dir.ancestors().take(8) {
            push_root_ffmpeg_candidates(&mut candidates, root, binary_name, platform_dir);
        }
    }

    if let Ok(current_exe) = std::env::current_exe() {
        if let Some(exe_dir) = current_exe.parent() {
            for root in exe_dir.ancestors().take(10) {
                push_root_ffmpeg_candidates(&mut candidates, root, binary_name, platform_dir);
            }
        }
    }

    let manifest_dir = PathBuf::from(env!("CARGO_MANIFEST_DIR"));
    for root in manifest_dir.ancestors().take(8) {
        push_root_ffmpeg_candidates(&mut candidates, root, binary_name, platform_dir);
    }

    candidates
}

pub(super) fn describe_ffmpeg_candidates() -> String {
    collect_ffmpeg_candidates()
        .into_iter()
        .map(|path| path.to_string_lossy().into_owned())
        .collect::<Vec<_>>()
        .join(" | ")
}

fn find_ffmpeg_uncached() -> Option<String> {
    for candidate in collect_ffmpeg_candidates() {
        if let Some(path) = verify_ffmpeg_candidate(candidate) {
            return Some(path);
        }
    }

    let names = if cfg!(windows) {
        vec!["ffmpeg.exe", "ffmpeg"]
    } else {
        vec!["ffmpeg"]
    };
    for name in &names {
        if Command::new(name)
            .arg("-version")
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .status()
            .map(|status| status.success())
            .unwrap_or(false)
        {
            return Some(name.to_string());
        }
    }

    None
}

/// Find FFmpeg binary in PATH, env override, or bundled project resources.
pub(super) fn find_ffmpeg() -> Option<String> {
    static FFMPEG_PATH_CACHE: OnceLock<Option<String>> = OnceLock::new();
    FFMPEG_PATH_CACHE.get_or_init(find_ffmpeg_uncached).clone()
}

// ==================== Bounded FFmpeg stdin writer ====================
//
// `ChildStdin::write_all` is synchronous: if FFmpeg stops consuming input
// (stuck, pipe buffer full), the calling worker thread blocks forever, which
// drags down `H265Worker::stop()`'s join and the whole UDP video lifecycle
// (Runtime P0-3).
//
// Fix: a dedicated writer thread owns the pipe; callers hand data over
// through a capacity-1 channel with a deadline (a `try_send` poll loop —
// `send_timeout` is unstable on the current toolchain). On timeout
// the caller kills the child — OS semantics guarantee that closing the
// child's pipe ends breaks the writer's blocked `write_all`, so the thread
// always terminates. No path ever joins a writer that can still be blocked.

/// Deadline for handing one H.265 access unit to the writer thread. A
/// healthy FFmpeg consumes stdin within milliseconds; one second already
/// costs ~30 frames, so anything slower is treated as a stuck child.
const FFMPEG_STDIN_WRITE_TIMEOUT: Duration = Duration::from_millis(1000);

/// Poll granularity of the bounded handoff while the writer thread is busy
/// with the previous chunk. Only hit when the writer lags; the healthy path
/// never sleeps.
const HANDOFF_POLL_INTERVAL: Duration = Duration::from_millis(2);

/// Writer-thread body: drain the handoff channel into `sink` until the
/// sender disconnects or a write fails.
fn stdin_writer_loop<W: Write + Send + 'static>(
    mut sink: W,
    rx: Receiver<Vec<u8>>,
    error_slot: Arc<Mutex<Option<String>>>,
) {
    while let Ok(data) = rx.recv() {
        if let Err(e) = sink.write_all(&data).and_then(|()| sink.flush()) {
            let mut slot = error_slot.lock().unwrap_or_else(|p| p.into_inner());
            *slot = Some(format!("stdin write failed: {}", e));
            break;
        }
    }
}

/// Bounded handoff to the FFmpeg stdin writer thread.
struct BoundedStdinWriter {
    tx: Option<SyncSender<Vec<u8>>>,
    thread: Option<JoinHandle<()>>,
    error_slot: Arc<Mutex<Option<String>>>,
    /// Latched after a timeout/disconnect: all later writes fail fast
    /// without touching the channel.
    failed: bool,
    timeout: Duration,
}

impl BoundedStdinWriter {
    const HANDOFF_CAPACITY: usize = 1;

    fn with_timeout<W: Write + Send + 'static>(
        sink: W,
        timeout: Duration,
    ) -> Result<Self, String> {
        let (tx, rx) = sync_channel(Self::HANDOFF_CAPACITY);
        let error_slot = Arc::new(Mutex::new(None));
        let error_slot_writer = Arc::clone(&error_slot);
        let thread = std::thread::Builder::new()
            .name("ffmpeg-stdin-writer".into())
            .spawn(move || stdin_writer_loop(sink, rx, error_slot_writer))
            .map_err(|e| format!("failed to spawn ffmpeg stdin writer thread: {}", e))?;
        Ok(Self {
            tx: Some(tx),
            thread: Some(thread),
            error_slot,
            failed: false,
            timeout,
        })
    }

    /// Hand one buffer to the writer thread. Never blocks longer than the
    /// configured timeout.
    ///
    /// Implemented as a `try_send` deadline loop: a healthy writer accepts
    /// the chunk immediately (no sleep); a stuck writer makes the caller
    /// poll at [`HANDOFF_POLL_INTERVAL`] until the deadline trips.
    fn write(&mut self, data: &[u8]) -> Result<(), String> {
        if self.failed {
            return Err("stdin writer previously failed; decoder must be recreated".into());
        }
        let Some(tx) = self.tx.as_ref() else {
            return Err("stdin writer already shut down".into());
        };
        let deadline = Instant::now() + self.timeout;
        let mut payload = data.to_vec();
        loop {
            match tx.try_send(payload) {
                Ok(()) => return Ok(()),
                Err(mpsc::TrySendError::Full(back)) => {
                    payload = back;
                    if Instant::now() >= deadline {
                        self.failed = true;
                        return Err(format!(
                            "stdin write timeout after {}ms: ffmpeg is not consuming input",
                            self.timeout.as_millis()
                        ));
                    }
                    std::thread::sleep(HANDOFF_POLL_INTERVAL);
                }
                Err(mpsc::TrySendError::Disconnected(_)) => {
                    self.failed = true;
                    let detail = self
                        .error_slot
                        .lock()
                        .unwrap_or_else(|p| p.into_inner())
                        .clone();
                    return Err(match detail {
                        Some(e) => format!("stdin writer exited: {}", e),
                        None => "stdin writer exited (ffmpeg exited)".to_string(),
                    });
                }
            }
        }
    }

    /// Disconnect the sender and join the writer thread. The caller must
    /// have killed the child (or otherwise unblocked the sink) beforehand —
    /// `GpuDecoder::drop` kills first, so this join is always bounded.
    fn shutdown(&mut self) {
        self.tx.take(); // writer's recv() returns immediately once disconnected
        if let Some(thread) = self.thread.take() {
            let _ = thread.join();
        }
    }
}

/// GPU-accelerated H.265 decoder using FFmpeg subprocess.
///
/// Per-platform hwaccel probing order (first working one wins):
///   - Windows: d3d11va → dxva2 → qsv → cuda
///   - Linux:   vaapi  → qsv   → cuda
///   - macOS:   videotoolbox
///   - Fallback: "auto" (lets FFmpeg pick, may go to software)
///
/// Outputs **YUV4MPEG2 (Y4M)** raw YUV420P stream so the frontend WebGL
/// renderer can upload planes directly — no JPEG re-encode on the CPU.
pub(super) struct GpuDecoder {
    child: Child,
    stdin_writer: BoundedStdinWriter,
    frame_rx: Receiver<YuvFrame>,
    reader_thread: Option<JoinHandle<()>>,
    pending_frames: VecDeque<YuvFrame>,
    frame_count: u64,
    active_hwaccel: String,
}

unsafe impl Send for GpuDecoder {}

/// Preferred hwaccel list per platform. The first successfully-spawned
/// and still-alive FFmpeg process wins.
fn preferred_hwaccels() -> &'static [&'static str] {
    if cfg!(target_os = "windows") {
        // D3D11VA is the modern default on Windows; DXVA2 covers older GPUs.
        // qsv / cuda require vendor-specific drivers but give lower CPU.
        &["d3d11va", "dxva2", "qsv", "cuda", "auto"]
    } else if cfg!(target_os = "macos") {
        &["videotoolbox", "auto"]
    } else {
        // Linux: vaapi is the universal choice (Intel/AMD/NVIDIA via nouveau/egl).
        // qsv for Intel Media SDK, cuda for NVENC-capable NVIDIA cards.
        &["vaapi", "qsv", "cuda", "auto"]
    }
}

/// Probe whether a specific hwaccel is enumerated by the FFmpeg binary.
/// Runs `ffmpeg -hide_banner -hwaccels` once and caches the output indirectly
/// by only calling it inside the retry loop (cost amortized across a decoder's lifetime).
fn ffmpeg_lists_hwaccel(ffmpeg: &str, name: &str) -> bool {
    static HWACCEL_LIST_CACHE: OnceLock<Vec<String>> = OnceLock::new();
    let listing = HWACCEL_LIST_CACHE.get_or_init(|| {
        let output = no_window(&mut Command::new(ffmpeg))
            .args(["-hide_banner", "-hwaccels"])
            .stdout(Stdio::piped())
            .stderr(Stdio::null())
            .output();

        match output {
            Ok(out) if out.status.success() => String::from_utf8_lossy(&out.stdout)
                .lines()
                .map(str::trim)
                .filter(|line| !line.is_empty())
                .map(ToOwned::to_owned)
                .collect(),
            _ => Vec::new(),
        }
    });
    listing.iter().any(|line| line == name)
}

impl GpuDecoder {
    /// Try to create a GPU decoder. Returns Err if FFmpeg is not available,
    /// or if every probed hwaccel failed to start.
    pub(super) fn try_new() -> Result<Self, String> {
        let ffmpeg = find_ffmpeg().ok_or_else(|| "FFmpeg not found in PATH".to_string())?;

        let mut last_err = String::from("no hwaccel attempted");
        for hwaccel in preferred_hwaccels() {
            // "auto" is always worth trying even when not enumerated.
            if *hwaccel != "auto" && !ffmpeg_lists_hwaccel(&ffmpeg, hwaccel) {
                continue;
            }
            match Self::spawn_with_hwaccel(&ffmpeg, hwaccel) {
                Ok(decoder) => return Ok(decoder),
                Err(e) => {
                    debug!(%hwaccel, error = %e, "hwaccel attempt failed");
                    last_err = format!("{} (last hwaccel: {})", e, hwaccel);
                }
            }
        }
        Err(last_err)
    }

    fn spawn_with_hwaccel(ffmpeg: &str, hwaccel: &str) -> Result<Self, String> {
        // Optional downscale cap to control IPC bandwidth.
        //   Raw YUV420P at 1080p = 1920*1080*1.5 ≈ 3.1 MB/frame → 90 MB/s at 30 FPS.
        //   Capping at 720p cuts this by ~55% while remaining visually acceptable for
        //   a HUD overlay. User can override via env var SHARK_VIDEO_MAX_HEIGHT:
        //     - 0 or "none": disable scaling (full source resolution)
        //     - N (positive integer): cap height to N, width auto (even-aligned)
        let max_height: u32 = std::env::var("SHARK_VIDEO_MAX_HEIGHT")
            .ok()
            .and_then(|v| {
                let trimmed = v.trim().to_ascii_lowercase();
                if trimmed == "none" || trimmed == "0" {
                    Some(0)
                } else {
                    trimmed.parse::<u32>().ok()
                }
            })
            .unwrap_or(720);
        // Build: only downscale if source > max_height; never upscale.
        // Both dimensions MUST be even for yuv420p (chroma is subsampled 2x2).
        // `-2` in scale= means "auto, multiple of 2", but combined with
        // force_original_aspect_ratio it can still produce odd widths in edge
        // cases. We therefore wrap the output width in `trunc(.../2)*2` and
        // always follow up with a `pad` that rounds up to an even size.
        let scale_clause: Option<String> = if max_height > 0 {
            Some(format!(
                "scale=w='trunc(min(iw,iw*{h}/ih)/2)*2':h='trunc(min(ih,{h})/2)*2'",
                h = max_height
            ))
        } else {
            // No downscale — still enforce even dimensions just in case.
            Some("scale=w='trunc(iw/2)*2':h='trunc(ih/2)*2'".into())
        };

        // VAAPI needs an explicit render device on Linux.
        // Also: when HW frames are used, we must download them back to system
        // memory (`format=nv12` + sws → yuv420p) before Y4M mux can accept them.
        let mut extra_hw_args: Vec<String> = Vec::new();
        let mut filter_chain: Vec<String> = Vec::new();
        if hwaccel == "vaapi" && cfg!(target_os = "linux") {
            let device = std::env::var("SHARK_VAAPI_DEVICE")
                .unwrap_or_else(|_| "/dev/dri/renderD128".to_string());
            extra_hw_args.push("-vaapi_device".to_string());
            extra_hw_args.push(device);
            // VAAPI returns frames in GPU memory — download, then convert to yuv420p.
            filter_chain.push("hwdownload".into());
            filter_chain.push("format=nv12".into());
        } else if hwaccel == "qsv" || hwaccel == "cuda" {
            // Intel QSV / NVDEC also keep frames on GPU — pull back to system memory.
            filter_chain.push("hwdownload".into());
            filter_chain.push("format=nv12".into());
        }
        // d3d11va / dxva2 / videotoolbox / auto: FFmpeg auto-downloads by default.
        if let Some(scale) = scale_clause {
            filter_chain.push(scale);
        }
        filter_chain.push("format=yuv420p".into());
        let filter_expr = filter_chain.join(",");

        let mut cmd = Command::new(ffmpeg);
        no_window(&mut cmd);
        cmd.args([
            "-fflags",
            "nobuffer",
            "-flags",
            "low_delay",
            "-probesize",
            "32",
            "-analyzeduration",
            "0",
            "-use_wallclock_as_timestamps",
            "1",
        ]);
        for arg in &extra_hw_args {
            cmd.arg(arg);
        }
        cmd.args([
            "-hwaccel", hwaccel, "-f", "hevc", "-i", "pipe:0", "-vsync", "0",
        ]);
        cmd.args(["-vf", &filter_expr]);
        cmd.args([
            "-f",
            "yuv4mpegpipe",
            "-pix_fmt",
            "yuv420p",
            "-strict",
            "-1", // Allow odd dims (Y4M requires even for 4:2:0 but we never send odd)
            "-an",
            "-v",
            "error",
            "pipe:1",
        ]);

        let mut child = cmd
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::null())
            .spawn()
            .map_err(|e| format!("Failed to spawn FFmpeg: {}", e))?;

        let stdin = child.stdin.take().unwrap();
        let stdout = child.stdout.take().unwrap();
        let (frame_tx, frame_rx) = mpsc::channel();
        let stdin_writer =
            match BoundedStdinWriter::with_timeout(BufWriter::new(stdin), FFMPEG_STDIN_WRITE_TIMEOUT)
            {
                Ok(w) => w,
                Err(e) => {
                    // Thread exhaustion: fail this hwaccel attempt cleanly so
                    // the caller can fall back — never leak the spawned child.
                    let _ = child.kill();
                    let _ = child.wait();
                    return Err(e);
                }
            };
        let reader_thread = Some(spawn_ffmpeg_y4m_reader(stdout, frame_tx));

        // Short settle delay so immediate spawn failures surface via try_wait.
        std::thread::sleep(std::time::Duration::from_millis(40));
        if let Ok(Some(status)) = child.try_wait() {
            return Err(format!("FFmpeg exited immediately (status: {})", status));
        }

        info!(
            path = %ffmpeg,
            %hwaccel,
            "FFmpeg started (output=Y4M/YUV420P)"
        );

        Ok(Self {
            child,
            stdin_writer,
            frame_rx,
            reader_thread,
            pending_frames: VecDeque::with_capacity(8),
            frame_count: 0,
            active_hwaccel: hwaccel.to_string(),
        })
    }

    /// Which hwaccel is this instance actually using?
    #[allow(dead_code)]
    pub(super) fn active_hwaccel(&self) -> &str {
        &self.active_hwaccel
    }

    /// Feed H.265 data and try to read a decoded YUV frame.
    ///
    /// Latency strategy: if FFmpeg has produced multiple frames since the last
    /// call, we DROP all but the newest. Showing stale frames from a backlog
    /// would only increase glass-to-glass latency.
    pub(super) fn decode_to_yuv(&mut self, h265_data: &[u8]) -> Result<Option<YuvFrame>, String> {
        self.collect_ready_frames();

        // Feed H.265 NAL data to FFmpeg stdin through the bounded writer — a
        // stuck FFmpeg can never block this worker longer than the write
        // timeout (Runtime P0-3).
        if let Err(e) = self.stdin_writer.write(h265_data) {
            // Kill the child: closing its pipe ends breaks the writer
            // thread's blocked write and the reader's blocked read, so both
            // threads are guaranteed to terminate when this decoder drops.
            let _ = self.child.kill();
            return Err(format!("FFmpeg stdin write failed: {}", e));
        }

        self.collect_ready_frames();
        // Drain all but newest.
        if self.pending_frames.len() > 1 {
            let drop_count = self.pending_frames.len() - 1;
            for _ in 0..drop_count {
                let _ = self.pending_frames.pop_front();
            }
        }
        Ok(self.pending_frames.pop_front())
    }

    fn collect_ready_frames(&mut self) {
        loop {
            match self.frame_rx.try_recv() {
                Ok(frame) => {
                    self.frame_count += 1;
                    self.pending_frames.push_back(frame);
                }
                Err(std::sync::mpsc::TryRecvError::Empty) => break,
                Err(std::sync::mpsc::TryRecvError::Disconnected) => break,
            }
        }
    }

    /// Check if the FFmpeg process is still running.
    pub(super) fn is_alive(&mut self) -> bool {
        matches!(self.child.try_wait(), Ok(None))
    }
}

impl Drop for GpuDecoder {
    fn drop(&mut self) {
        // Kill the child FIRST: closing its pipe ends unblocks both the
        // stdin writer thread and the stdout reader thread, so the joins
        // below can never hang.
        let _ = self.child.kill();
        let _ = self.child.wait();
        self.stdin_writer.shutdown();
        if let Some(reader_thread) = self.reader_thread.take() {
            let _ = reader_thread.join();
        }
    }
}

// ==================== Y4M Stream Parser ====================
//
// YUV4MPEG2 format (FFmpeg `-f yuv4mpegpipe`):
//   Stream header: "YUV4MPEG2 W<w> H<h> F<n>:<d> Ip A<a>:<b> C420<variant>\n"
//   Per frame:     "FRAME[ <param1> <param2> ...]\n<Y bytes><U bytes><V bytes>"
//
// The stream header is sent once. Each FRAME line ends with '\n' and is
// immediately followed by a fixed-length payload derived from W/H.

struct Y4mReaderState {
    width: u32,
    height: u32,
    frame_size: usize, // Y + U + V planar bytes per frame
    header_parsed: bool,
}

impl Y4mReaderState {
    fn new() -> Self {
        Self {
            width: 0,
            height: 0,
            frame_size: 0,
            header_parsed: false,
        }
    }
}

/// Find the index just past the next '\n' in `buf`, or None if missing.
fn find_line_end(buf: &[u8]) -> Option<usize> {
    buf.iter().position(|&b| b == b'\n').map(|i| i + 1)
}

/// Parse a YUV4MPEG2 stream header. Returns Err if the signature is wrong.
fn parse_y4m_header(line: &str) -> Result<(u32, u32), String> {
    if !line.starts_with("YUV4MPEG2 ") {
        return Err(format!(
            "not a Y4M stream: {:?}",
            line.chars().take(40).collect::<String>()
        ));
    }

    let mut w: Option<u32> = None;
    let mut h: Option<u32> = None;
    for token in line.split_ascii_whitespace().skip(1) {
        match token.as_bytes().first() {
            Some(b'W') => w = token[1..].parse::<u32>().ok(),
            Some(b'H') => h = token[1..].parse::<u32>().ok(),
            _ => {}
        }
    }

    match (w, h) {
        (Some(w), Some(h)) if w > 0 && h > 0 => Ok((w, h)),
        _ => Err(format!("invalid Y4M header: {}", line.trim())),
    }
}

fn spawn_ffmpeg_y4m_reader(mut stdout: ChildStdout, frame_tx: Sender<YuvFrame>) -> JoinHandle<()> {
    std::thread::spawn(move || {
        let mut read_buf = vec![0u8; 65536];
        let mut buf: Vec<u8> = Vec::with_capacity(1024 * 1024);
        let mut state = Y4mReaderState::new();

        loop {
            match stdout.read(&mut read_buf) {
                Ok(0) => break,
                Ok(n) => {
                    buf.extend_from_slice(&read_buf[..n]);

                    // Parse stream header (runs once).
                    if !state.header_parsed {
                        let header_end = match find_line_end(&buf) {
                            Some(idx) => idx,
                            None => continue, // wait for more bytes
                        };
                        let header_str = match std::str::from_utf8(&buf[..header_end - 1]) {
                            Ok(s) => s,
                            Err(_) => {
                                error!("Y4M stream header is not valid UTF-8");
                                return;
                            }
                        };
                        match parse_y4m_header(header_str) {
                            Ok((w, h)) => {
                                state.width = w;
                                state.height = h;
                                state.frame_size = YuvFrame::expected_size(w, h);
                                state.header_parsed = true;
                                info!(
                                    width = w,
                                    height = h,
                                    frame_size = state.frame_size,
                                    "Y4M stream header parsed"
                                );
                            }
                            Err(e) => {
                                error!(error = %e, "Y4M header parse failed");
                                return;
                            }
                        }
                        buf.drain(..header_end);
                    }

                    // Extract as many complete frames as possible.
                    while let Some(frame_hdr_end) = find_line_end(&buf) {
                        // Expect the line to start with "FRAME".
                        if !buf.starts_with(b"FRAME") {
                            // Resync — scan forward to the next "FRAME" token.
                            if let Some(pos) = buf.windows(5).position(|w| w == b"FRAME") {
                                buf.drain(..pos);
                                continue;
                            }
                            // No FRAME token anywhere — drop everything but keep last 4 bytes
                            // in case a split "FRAM|E" straddles the chunk boundary.
                            let keep = buf.len().saturating_sub(4);
                            buf.drain(..keep);
                            break;
                        }

                        let total_needed = frame_hdr_end + state.frame_size;
                        if buf.len() < total_needed {
                            break; // wait for more payload bytes
                        }

                        let frame_data = buf[frame_hdr_end..total_needed].to_vec();
                        buf.drain(..total_needed);

                        let yuv = YuvFrame {
                            width: state.width,
                            height: state.height,
                            data: frame_data,
                        };
                        if frame_tx.send(yuv).is_err() {
                            return;
                        }
                    }
                }
                Err(_) => break,
            }
        }
    })
}

// ==================== Tests ====================

#[cfg(test)]
mod tests {
    use super::*;
    use std::io;
    use std::sync::mpsc;
    use std::time::Instant;

    /// Short deadline so the tests stay fast; production uses
    /// [`FFMPEG_STDIN_WRITE_TIMEOUT`].
    const TEST_TIMEOUT: Duration = Duration::from_millis(150);

    /// Sink simulating an FFmpeg that accepted the pipe but never consumes
    /// it: each write blocks until the gate channel is released.
    struct GatedSink {
        gate: mpsc::Receiver<()>,
    }

    impl Write for GatedSink {
        fn write(&mut self, buf: &[u8]) -> io::Result<usize> {
            match self.gate.recv() {
                Ok(()) => Ok(buf.len()),
                Err(_) => Err(io::Error::new(io::ErrorKind::BrokenPipe, "gate closed")),
            }
        }
        fn flush(&mut self) -> io::Result<()> {
            Ok(())
        }
    }

    /// A stuck sink must surface as a timeout error within the deadline —
    /// never as an indefinitely blocked caller (Runtime P0-3).
    #[test]
    fn write_timeout_returns_err_and_latches() {
        let (gate_tx, gate_rx) = mpsc::channel::<()>();
        let mut writer =
            BoundedStdinWriter::with_timeout(GatedSink { gate: gate_rx }, TEST_TIMEOUT)
                .expect("spawn writer");

        // #1 buffers; the writer picks it up and blocks inside the sink.
        writer.write(b"frame1").expect("first handoff accepted");
        // #2 takes the last channel slot while the writer is stuck on #1.
        writer.write(b"frame2").expect("second handoff accepted");
        // #3 cannot be handed off — must time out.
        let start = Instant::now();
        let result = writer.write(b"frame3");
        let elapsed = start.elapsed();
        let err = result.expect_err("third write must time out");
        assert!(err.contains("timeout"), "unexpected error: {}", err);
        assert!(
            elapsed < Duration::from_secs(5),
            "write call must be bounded, took {:?}",
            elapsed
        );

        // Latched: later writes fail fast without touching the channel.
        assert!(writer.write(b"frame4").is_err());

        // Release the gate so the writer thread can exit; shutdown then joins.
        drop(gate_tx);
        writer.shutdown();
    }

    /// A writer whose pipe write fails (e.g. FFmpeg exited) must surface as
    /// an error carrying the write failure, and shutdown must join cleanly.
    #[test]
    fn writer_exit_surfaces_write_error() {
        struct FailingSink;

        impl Write for FailingSink {
            fn write(&mut self, _buf: &[u8]) -> io::Result<usize> {
                Err(io::Error::new(io::ErrorKind::BrokenPipe, "broken pipe"))
            }
            fn flush(&mut self) -> io::Result<()> {
                Ok(())
            }
        }

        let mut writer = BoundedStdinWriter::with_timeout(FailingSink, TEST_TIMEOUT)
            .expect("spawn writer");
        writer.write(b"frame1").expect("first handoff accepted");

        // Poll (bounded) until the writer thread has exited and the channel
        // reports disconnection.
        let mut surfaced = None;
        for _ in 0..100 {
            match writer.write(b"poll") {
                Ok(()) => std::thread::sleep(Duration::from_millis(10)),
                Err(e) => {
                    surfaced = Some(e);
                    break;
                }
            }
        }
        let err = surfaced.expect("writer exit must surface as an error");
        assert!(err.contains("stdin write failed"), "unexpected error: {}", err);

        writer.shutdown();
    }

    /// Healthy path: a consuming sink accepts writes and the data lands.
    #[test]
    fn healthy_sink_accepts_writes() {
        struct Sink(Arc<Mutex<Vec<u8>>>);

        impl Write for Sink {
            fn write(&mut self, buf: &[u8]) -> io::Result<usize> {
                self.0
                    .lock()
                    .unwrap_or_else(|p| p.into_inner())
                    .extend_from_slice(buf);
                Ok(buf.len())
            }
            fn flush(&mut self) -> io::Result<()> {
                Ok(())
            }
        }

        let sink_buf = Arc::new(Mutex::new(Vec::new()));
        let mut writer =
            BoundedStdinWriter::with_timeout(Sink(Arc::clone(&sink_buf)), TEST_TIMEOUT)
                .expect("spawn writer");
        for i in 0..10 {
            writer
                .write(format!("chunk{}", i).as_bytes())
                .expect("healthy write accepted");
        }

        // Bounded wait for the writer thread to drain all chunks.
        let expected: Vec<u8> = (0..10)
            .flat_map(|i| format!("chunk{}", i).into_bytes())
            .collect();
        let deadline = Instant::now() + Duration::from_secs(2);
        loop {
            let done = *sink_buf.lock().unwrap_or_else(|p| p.into_inner()) == expected;
            if done || Instant::now() > deadline {
                break;
            }
            std::thread::sleep(Duration::from_millis(5));
        }
        assert_eq!(
            *sink_buf.lock().unwrap_or_else(|p| p.into_inner()),
            expected,
            "writer thread must deliver all chunks in order"
        );

        writer.shutdown();
    }

    /// Full lifecycle against a REAL child that never reads stdin (the exact
    /// P0-3 hazard): writes eventually time out, and killing the child
    /// unblocks the stuck writer so shutdown's join terminates.
    #[test]
    fn kill_unblocks_stuck_stdin_writer() {
        if !cfg!(windows) {
            return; // uses a Windows-only child command
        }

        // `ping` never reads stdin, so the pipe buffer fills and the writer
        // thread blocks in write_all — exactly the stuck-FFmpeg scenario.
        let mut child = no_window(&mut Command::new("cmd"))
            .args(["/c", "ping -n 30 127.0.0.1 > nul"])
            .stdin(Stdio::piped())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .spawn()
            .expect("spawn cmd");
        let stdin = child.stdin.take().expect("piped stdin");
        let mut writer =
            BoundedStdinWriter::with_timeout(BufWriter::new(stdin), TEST_TIMEOUT)
                .expect("spawn writer");

        // Keep writing until the deadline trips (child never consumes).
        let payload = vec![0u8; 256 * 1024];
        let mut timed_out = false;
        for _ in 0..8 {
            if let Err(e) = writer.write(&payload) {
                assert!(e.contains("timeout"), "unexpected error: {}", e);
                timed_out = true;
                break;
            }
        }
        assert!(timed_out, "writes to a non-reading child must time out");

        // The P0-3 guarantee: kill breaks the blocked write, so this join
        // returns instead of hanging the worker / stop path forever.
        let _ = child.kill();
        let _ = child.wait();
        writer.shutdown();
    }
}
