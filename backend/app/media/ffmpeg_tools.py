"""Pembungkus FFmpeg/FFprobe."""
import json
import re
import shutil
import subprocess
from pathlib import Path


class FFmpegError(RuntimeError):
    pass


def ensure_ffmpeg():
    for b in ("ffmpeg", "ffprobe"):
        if shutil.which(b) is None:
            raise FFmpegError(f"'{b}' tidak ditemukan di PATH. Install FFmpeg dulu.")


def run(cmd: list[str]) -> str:
    """Jalankan perintah, kembalikan stderr+stdout; lempar FFmpegError bila gagal."""
    p = subprocess.run(cmd, capture_output=True, text=True)
    if p.returncode != 0:
        raise FFmpegError(f"{' '.join(cmd[:3])} gagal:\n{p.stderr[-1500:]}")
    return p.stderr + p.stdout


def probe(path: Path) -> dict:
    """Durasi, fps, resolusi, ada audio atau tidak."""
    out = run(["ffprobe", "-v", "error", "-print_format", "json", "-show_format", "-show_streams", str(path)])
    info = json.loads(out)
    v = next((s for s in info["streams"] if s["codec_type"] == "video"), None)
    if v is None:
        raise FFmpegError("File tidak berisi stream video.")
    num, _, den = v.get("avg_frame_rate", "25/1").partition("/")
    fps = float(num) / float(den or 1) if float(den or 1) else 25.0
    if fps <= 0:
        fps = 25.0
    return {
        "duration": float(info["format"].get("duration") or v.get("duration") or 0),
        "fps": fps,
        "width": int(v["width"]),
        "height": int(v["height"]),
        "has_audio": any(s["codec_type"] == "audio" for s in info["streams"]),
    }


def cut_clip(src: Path, dst: Path, start: float, duration: float, has_audio: bool):
    """Potong satu langkah jadi klip referensi (kualitas tinggi, CRF 18).
    Keyframe dipaksa di detik 0 sehingga klip bisa diputar mandiri.
    Audio dinormalisasi loudness (EBU R128, -16 LUFS) agar volume narasi konsisten."""
    cmd = ["ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
           "-ss", f"{start:.3f}", "-i", str(src), "-t", f"{duration:.3f}",
           "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p",
           "-force_key_frames", "0"]
    if has_audio:
        cmd += ["-af", "loudnorm=I=-16:TP=-1.5:LRA=11", "-ar", "48000", "-c:a", "aac", "-b:a", "128k"]
    else:
        cmd += ["-an"]
    cmd += [str(dst)]
    run(cmd)


# CRF & bitrate audio per tinggi video (mengikuti proses.ps1)
def quality_for(height: int) -> tuple[int, str]:
    if height <= 240:
        return 30, "48k"
    return 28, "64k"


def encode_rendition(ref: Path, dst_mp4: Path, height: int, fps: float, seg_seconds: int, has_audio: bool):
    """Encode ke H.264 mode CRF. GOP = fps * durasi segmen, tanpa scene-cut,
    supaya batas segmen HLS selalu jatuh tepat di keyframe (sejajar GOP)."""
    crf, abr = quality_for(height)
    gop = max(1, round(fps * seg_seconds))
    cmd = ["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", str(ref),
           "-vf", f"scale=-2:{height}", "-c:v", "libx264", "-preset", "veryfast", "-crf", str(crf),
           "-pix_fmt", "yuv420p", "-g", str(gop), "-keyint_min", str(gop), "-sc_threshold", "0"]
    if has_audio:
        cmd += ["-c:a", "aac", "-b:a", abr, "-ar", "48000"]
    else:
        cmd += ["-an"]
    cmd += [str(dst_mp4)]
    run(cmd)


def package_hls_encrypted(src_mp4: Path, out_dir: Path, seg_seconds: int, keyinfo: Path):
    """Kemas MP4 jadi HLS (.ts) terenkripsi AES-128 (CBC) tanpa re-encode."""
    out_dir.mkdir(parents=True, exist_ok=True)
    run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", str(src_mp4),
         "-c", "copy", "-f", "hls", "-hls_time", str(seg_seconds), "-hls_playlist_type", "vod",
         "-hls_key_info_file", str(keyinfo),
         "-hls_segment_filename", str(out_dir / "seg_%03d.ts"),
         str(out_dir / "index.m3u8")])


_PSNR = re.compile(r"average:([0-9.]+|inf)")
_SSIM = re.compile(r"All:([0-9.]+)")


def _compare(distorted: Path, ref: Path, w: int, h: int, flt: str) -> str:
    return run(["ffmpeg", "-hide_banner", "-i", str(distorted), "-i", str(ref),
                "-lavfi", f"[1:v]scale={w}:{h}:flags=bicubic[r];[0:v][r]{flt}",
                "-f", "null", "-"])


def psnr_ssim(distorted: Path, ref: Path, w: int, h: int) -> tuple[float | None, float | None]:
    """Bandingkan rendition dengan klip referensi (diskalakan ke ukuran rendition)."""
    psnr = ssim = None
    m = _PSNR.search(_compare(distorted, ref, w, h, "psnr"))
    if m:
        psnr = 100.0 if m.group(1) == "inf" else float(m.group(1))
    m = _SSIM.search(_compare(distorted, ref, w, h, "ssim"))
    if m:
        ssim = float(m.group(1))
    return psnr, ssim


def dir_size(path: Path, pattern: str = "*") -> int:
    return sum(f.stat().st_size for f in path.glob(pattern) if f.is_file())
