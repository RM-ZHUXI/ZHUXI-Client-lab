//! H.265/HEVC video decoder with auto GPU/CPU backend switching.
//!
//! `SmartDecoder` selects the best available backend on construction and
//! transparently falls back when one fails:
//!   1. Internal libavcodec (in-process, only when `internal-ffmpeg` feature is built).
//!   2. GPU subprocess via FFmpeg `-hwaccel` (D3D11VA / VAAPI / VideoToolbox).
//!   3. CPU libde265 software fallback.
//!
//! Submodules:
//! - [`native`] — libde265 software decoder (always available).
//! - [`gpu`]    — FFmpeg subprocess + Y4M parser.
//!
//! The optional `internal-ffmpeg` backend lives in the top-level
//! `video_decoder_internal` module under a feature gate.

mod gpu;
mod native;

use tracing::{info, warn};

use self::gpu::{describe_ffmpeg_candidates, find_ffmpeg, GpuDecoder};
use self::native::NativeDecoder;

// ==================== Decoded Frame Types ====================

/// Raw YUV420P decoded frame (planar, BT.709 limited range is assumed).
///
/// Layout in `data`:
///   [ Y (w*h) | U (w/2 * h/2) | V (w/2 * h/2) ]
///
/// Ships across IPC as-is — the frontend WebGL renderer uploads each plane
/// to a luminance texture and performs the color conversion on GPU.
#[derive(Clone)]
pub struct YuvFrame {
    pub width: u32,
    pub height: u32,
    pub data: Vec<u8>,
}

pub struct EncodedJpegFrame {
    pub width: u32,
    pub height: u32,
    pub data: Vec<u8>,
}

impl YuvFrame {
    #[inline]
    pub fn expected_size(width: u32, height: u32) -> usize {
        let w = width as usize;
        let h = height as usize;
        w * h + (w * h) / 2
    }

    /// Encode YUV420P → JPEG using BT.601 color conversion.
    /// Returns JPEG bytes at the given quality (0–100).
    ///
    /// Hot path: uses fixed-point integer arithmetic (no per-pixel floats) and
    /// shares one (u, v) pair across 2×2 luma blocks, which is ~4–6× faster than
    /// the naive float implementation in debug builds.
    ///
    /// Returns `Err` on malformed frames (data length mismatch or JPEG encoder
    /// failure) instead of panicking — a bad frame is dropped, the app survives.
    #[allow(dead_code)]
    pub fn to_jpeg(&self, quality: u8) -> Result<EncodedJpegFrame, String> {
        use image::{codecs::jpeg::JpegEncoder, ColorType};
        use std::sync::OnceLock;

        static MJPEG_MAX_HEIGHT: OnceLock<u32> = OnceLock::new();

        let w = self.width as usize;
        let h = self.height as usize;
        let expected = Self::expected_size(self.width, self.height);
        if self.data.len() < expected {
            return Err(format!(
                "yuv frame data too short: {} bytes < expected {} for {}x{}",
                self.data.len(),
                expected,
                self.width,
                self.height
            ));
        }
        let uv_w = w / 2;
        let uv_size = uv_w * (h / 2);
        let y_plane = &self.data[..w * h];
        let u_plane = &self.data[w * h..w * h + uv_size];
        let v_plane = &self.data[w * h + uv_size..];
        let max_height = *MJPEG_MAX_HEIGHT.get_or_init(|| {
            std::env::var("SHARK_MJPEG_MAX_HEIGHT")
                .ok()
                .and_then(|value| {
                    let value = value.trim().to_ascii_lowercase();
                    if value == "0" || value == "none" {
                        Some(0)
                    } else {
                        value.parse::<u32>().ok()
                    }
                })
                .unwrap_or(720)
        });

        fn even_at_least_2(value: usize) -> usize {
            value.max(2) & !1
        }

        let (out_w, out_h) = if max_height > 0 && self.height > max_height {
            let out_h = even_at_least_2(max_height as usize).min(h);
            let out_w = even_at_least_2((w * out_h) / h).min(w);
            (out_w, out_h)
        } else {
            (w, h)
        };

        // BT.601 in Q15 fixed point.
        //   R = Y + 1.402   * (V-128)
        //   G = Y - 0.344136*(U-128) - 0.714136*(V-128)
        //   B = Y + 1.772   * (U-128)
        const R_V: i32 = 45940; // 1.402   << 15
        const G_U: i32 = 11276; // 0.344136<<15
        const G_V: i32 = 23401; // 0.714136<<15
        const B_U: i32 = 58065; // 1.772   << 15

        #[inline(always)]
        fn clamp_u8(v: i32) -> u8 {
            if v < 0 {
                0
            } else if v > 255 {
                255
            } else {
                v as u8
            }
        }

        let mut rgb = vec![0u8; out_w * out_h * 3];
        if out_w == w && out_h == h {
            for row in 0..h {
                let y_row = row * w;
                let uv_row = (row / 2) * uv_w;
                let out_row = row * w * 3;
                for col_pair in 0..(w / 2) {
                    let col = col_pair * 2;
                    let u = u_plane[uv_row + col_pair] as i32 - 128;
                    let v = v_plane[uv_row + col_pair] as i32 - 128;
                    let r_off = R_V * v;
                    let g_off = G_U * u + G_V * v;
                    let b_off = B_U * u;

                    // Pixel 0
                    let y0 = y_plane[y_row + col] as i32;
                    let i0 = out_row + col * 3;
                    rgb[i0] = clamp_u8(y0 + (r_off >> 15));
                    rgb[i0 + 1] = clamp_u8(y0 - (g_off >> 15));
                    rgb[i0 + 2] = clamp_u8(y0 + (b_off >> 15));

                    // Pixel 1
                    let y1 = y_plane[y_row + col + 1] as i32;
                    let i1 = i0 + 3;
                    rgb[i1] = clamp_u8(y1 + (r_off >> 15));
                    rgb[i1 + 1] = clamp_u8(y1 - (g_off >> 15));
                    rgb[i1 + 2] = clamp_u8(y1 + (b_off >> 15));
                }
            }
        } else {
            for out_y in 0..out_h {
                let src_y = out_y * h / out_h;
                let y_row = src_y * w;
                let uv_row = (src_y / 2) * uv_w;
                let out_row = out_y * out_w * 3;

                for out_x in 0..out_w {
                    let src_x = out_x * w / out_w;
                    let uv_col = src_x / 2;
                    let u = u_plane[uv_row + uv_col] as i32 - 128;
                    let v = v_plane[uv_row + uv_col] as i32 - 128;
                    let r_off = R_V * v;
                    let g_off = G_U * u + G_V * v;
                    let b_off = B_U * u;
                    let y = y_plane[y_row + src_x] as i32;
                    let out_idx = out_row + out_x * 3;

                    rgb[out_idx] = clamp_u8(y + (r_off >> 15));
                    rgb[out_idx + 1] = clamp_u8(y - (g_off >> 15));
                    rgb[out_idx + 2] = clamp_u8(y + (b_off >> 15));
                }
            }
        }

        let mut out = Vec::with_capacity(out_w * out_h / 8);
        JpegEncoder::new_with_quality(&mut out, quality)
            .encode(&rgb, out_w as u32, out_h as u32, ColorType::Rgb8.into())
            .map_err(|e| format!("JPEG encode failed: {}", e))?;
        Ok(EncodedJpegFrame {
            width: out_w as u32,
            height: out_h as u32,
            data: out,
        })
    }
}

// ==================== Smart Decoder (Auto GPU/CPU Switch) ====================

/// Decoder backend selection.
enum DecoderBackend {
    #[cfg(feature = "internal-ffmpeg")]
    Internal(crate::video_decoder_internal::InternalDecoder),
    Gpu(GpuDecoder),
    Cpu(NativeDecoder),
}

/// Smart decoder that automatically selects the best available backend.
///
/// Priority order:
///   1. Internal libavcodec (in-process, only when `internal-ffmpeg` feature is built in).
///   2. GPU subprocess via FFmpeg hwaccel (D3D11VA / VAAPI / VideoToolbox).
///   3. CPU libde265 software fallback.
pub struct SmartDecoder {
    backend: DecoderBackend,
}

unsafe impl Send for SmartDecoder {}

impl SmartDecoder {
    /// Create a new SmartDecoder. Picks the first backend that initializes.
    ///
    /// Returns `Err` only when every backend fails to initialize (e.g. libde265
    /// cannot allocate its decoder context) — the caller should treat this as
    /// a stream-level error, not abort the process.
    pub fn new() -> Result<Self, String> {
        #[cfg(feature = "internal-ffmpeg")]
        {
            // Prefer the in-process decoder whenever the internal FFmpeg feature is built.
            match crate::video_decoder_internal::InternalDecoder::try_new() {
                Ok(d) => {
                    info!(hwaccel = %d.active_hwaccel(), "using internal libavcodec decoder");
                    return Ok(Self {
                        backend: DecoderBackend::Internal(d),
                    });
                }
                Err(e) => {
                    warn!(error = %e, "internal decoder init failed");
                }
            }
        }

        match GpuDecoder::try_new() {
            Ok(gpu) => {
                info!(hwaccel = %gpu.active_hwaccel(), "using GPU hardware decode");
                Ok(Self {
                    backend: DecoderBackend::Gpu(gpu),
                })
            }
            Err(e) => {
                info!(
                    error = %e,
                    candidates = %describe_ffmpeg_candidates(),
                    "GPU unavailable, using CPU (libde265)"
                );
                let cpu = NativeDecoder::new()
                    .map_err(|e| format!("decoder init failure: all backends unavailable, CPU (libde265) init failed: {}", e))?;
                Ok(Self {
                    backend: DecoderBackend::Cpu(cpu),
                })
            }
        }
    }

    /// Decode H.265 data to raw YUV420P. Auto-switches backend on failure.
    ///
    /// A backend failure first tries the CPU fallback; if the fallback itself
    /// cannot be initialized, the error is returned as a frame-level failure —
    /// the caller drops the frame and may retry on the next one.
    pub fn decode_to_yuv(&mut self, h265_data: &[u8]) -> Result<Option<YuvFrame>, String> {
        match &mut self.backend {
            #[cfg(feature = "internal-ffmpeg")]
            DecoderBackend::Internal(d) => match d.decode_to_yuv(h265_data) {
                Ok(r) => Ok(r),
                Err(e) => {
                    warn!(error = %e, "internal decode error, switching to CPU");
                    self.switch_to_cpu()?;
                    self.decode_to_yuv(h265_data)
                }
            },
            DecoderBackend::Gpu(gpu) => {
                // Check if FFmpeg process died
                if !gpu.is_alive() {
                    warn!("FFmpeg process died, switching to CPU");
                    self.switch_to_cpu()?;
                    return self.decode_to_yuv(h265_data);
                }

                match gpu.decode_to_yuv(h265_data) {
                    Ok(result) => Ok(result),
                    Err(e) => {
                        warn!(error = %e, "GPU decode error, switching to CPU");
                        self.switch_to_cpu()?;
                        self.decode_to_yuv(h265_data)
                    }
                }
            }
            DecoderBackend::Cpu(cpu) => cpu.decode_to_yuv(h265_data),
        }
    }

    /// Switch from GPU to CPU backend.
    ///
    /// Returns `Err` when the CPU (libde265) decoder cannot be initialized —
    /// no backend is left, so the caller must surface a stream-level error.
    fn switch_to_cpu(&mut self) -> Result<(), String> {
        info!("falling back to CPU (libde265)");
        let cpu = NativeDecoder::new().map_err(|e| {
            format!(
                "decoder init failure: CPU (libde265) fallback init failed after backend error: {}",
                e
            )
        })?;
        self.backend = DecoderBackend::Cpu(cpu);
        Ok(())
    }

    /// Get the current backend name.
    pub fn backend_name(&self) -> &'static str {
        match &self.backend {
            #[cfg(feature = "internal-ffmpeg")]
            DecoderBackend::Internal(_) => "internal (libavcodec, in-process)",
            DecoderBackend::Gpu(_) => "gpu (ffmpeg hwaccel)",
            DecoderBackend::Cpu(_) => "cpu (libde265)",
        }
    }
}

// ==================== Capability Query ====================

/// Tauri command: query decode capabilities for the frontend.
#[tauri::command]
pub fn get_decode_capabilities() -> serde_json::Value {
    let internal_available = cfg!(feature = "internal-ffmpeg");
    let gpu_available = find_ffmpeg().is_some();
    let strategy = if internal_available {
        "Internal FFmpeg first, auto-fallback to CPU"
    } else {
        "GPU first, auto-fallback to CPU"
    };
    serde_json::json!({
        "nativeDecodeAvailable": true,
        "gpuDecodeAvailable": gpu_available,
        "backendFfmpegAvailable": gpu_available,
        "internalFfmpegAvailable": internal_available,
        "supportedCodecs": ["h265", "mjpeg"],
        "backends": {
            "internal": {
                "available": internal_available,
                "description": "in-process libavcodec decoder"
            },
            "gpu": {
                "available": gpu_available,
                "description": "FFmpeg hwaccel (D3D11VA/DXVA2/VAAPI/VideoToolbox)"
            },
            "cpu": {
                "available": true,
                "description": "libde265 software decode (WPP multi-threaded)"
            }
        },
        "strategy": strategy
    })
}

// ==================== Tests ====================

#[cfg(test)]
mod tests {
    use super::*;

    /// Build a valid gray YUV420P frame of the given size.
    fn make_yuv_frame(width: u32, height: u32) -> YuvFrame {
        let size = YuvFrame::expected_size(width, height);
        YuvFrame {
            width,
            height,
            data: vec![128u8; size],
        }
    }

    /// JPEG encode failure must surface as `Err`, never panic — the release
    /// profile uses `panic = "abort"`, so a panic here would kill the client.
    #[test]
    fn to_jpeg_truncated_data_returns_err_not_panic() {
        let frame = YuvFrame {
            width: 64,
            height: 64,
            data: vec![0u8; 16], // far shorter than expected_size(64, 64)
        };
        let result = frame.to_jpeg(75);
        match result {
            Err(msg) => assert!(
                msg.contains("too short"),
                "error should carry the length-mismatch semantics: {}",
                msg
            ),
            Ok(_) => panic!("truncated frame must not encode"),
        }
    }

    /// Zero-dimension frames are rejected by the JPEG encoder as an error
    /// instead of an encoding panic.
    #[test]
    fn to_jpeg_zero_dimensions_returns_err_not_panic() {
        let frame = YuvFrame {
            width: 0,
            height: 0,
            data: Vec::new(),
        };
        assert!(frame.to_jpeg(75).is_err());
    }

    /// A well-formed frame encodes to a valid JPEG (SOI magic) at full size.
    #[test]
    fn to_jpeg_valid_frame_encodes() {
        let frame = make_yuv_frame(64, 64);
        let jpeg = frame.to_jpeg(75).expect("valid frame must encode");
        assert_eq!(jpeg.width, 64);
        assert_eq!(jpeg.height, 64);
        assert!(jpeg.data.len() > 2);
        assert_eq!(&jpeg.data[..2], &[0xFF, 0xD8], "JPEG SOI marker");
    }

    /// Decoder initialization returns `Result` — success on this machine means
    /// at least the CPU (libde265) backend came up; failure (e.g. out of
    /// memory) is an `Err` the caller can handle, not a process abort.
    #[test]
    fn smart_decoder_new_returns_result() {
        let result = SmartDecoder::new();
        assert!(result.is_ok(), "test env should provide the CPU backend");
    }

    /// Feeding garbage into the decoder yields a frame-level `Err`/`Ok(None)`
    /// (decoder resyncs), never a panic — the worker keeps running.
    #[test]
    fn smart_decoder_decode_garbage_is_not_fatal() {
        let mut dec = SmartDecoder::new().expect("CPU backend available in test env");
        let garbage = [0xFFu8, 0xFF, 0xFF, 0xFF, 0x00, 0x00, 0x00, 0x01, 0x26, 0x01];
        // Any outcome is acceptable; the assertion is that we get here at all.
        let _ = dec.decode_to_yuv(&garbage);
        // A second call must still work — single-frame failure must not kill
        // the decoder.
        let _ = dec.decode_to_yuv(&garbage);
    }
}
