"""Media probing and small ffmpeg jobs shared by several stages."""
from __future__ import annotations

from dataclasses import dataclass
from fractions import Fraction
from pathlib import Path

import numpy as np

from .proc import ffmpeg, ffprobe_json

FPS = 30          # VBase works at a constant 30 fps internally (§13.1)
SR = 48000        # and 48 kHz audio
W, H = 1080, 1920  # 9:16 v1 canvas


@dataclass
class Probe:
    path: Path
    duration: float
    width: int
    height: int
    fps: float
    vcodec: str
    has_audio: bool
    acodec: str | None
    sample_rate: int | None
    audio_bitrate: int | None
    video_bitrate: int | None
    rotation: int
    frames: int | None

    @property
    def portrait(self) -> bool:
        w, h = (self.height, self.width) if self.rotation in (90, 270) else (self.width, self.height)
        return h > w

    @property
    def display_size(self) -> tuple[int, int]:
        return (self.height, self.width) if self.rotation in (90, 270) else (self.width, self.height)


def probe(path: Path) -> Probe:
    j = ffprobe_json(path)
    v = next((s for s in j.get("streams", []) if s.get("codec_type") == "video"), None)
    a = next((s for s in j.get("streams", []) if s.get("codec_type") == "audio"), None)
    fmt = j.get("format", {})
    fps = 0.0
    rot = 0
    if v:
        try:
            fps = float(Fraction(v.get("avg_frame_rate") or v.get("r_frame_rate") or "0/1"))
        except (ZeroDivisionError, ValueError):
            fps = 0.0
        for sd in v.get("side_data_list", []) or []:
            if "rotation" in sd:
                rot = abs(int(sd["rotation"])) % 360
        rot = rot or abs(int((v.get("tags") or {}).get("rotate", 0))) % 360
    return Probe(
        path=Path(path),
        duration=float(fmt.get("duration") or (v or a or {}).get("duration") or 0),
        width=int(v["width"]) if v else 0,
        height=int(v["height"]) if v else 0,
        fps=fps,
        vcodec=(v or {}).get("codec_name", ""),
        has_audio=a is not None,
        acodec=(a or {}).get("codec_name"),
        sample_rate=int(a["sample_rate"]) if a and a.get("sample_rate") else None,
        audio_bitrate=int(a["bit_rate"]) if a and a.get("bit_rate") else None,
        video_bitrate=int(v["bit_rate"]) if v and v.get("bit_rate") else None,
        rotation=rot,
        frames=int(v["nb_frames"]) if v and str(v.get("nb_frames", "")).isdigit() else None,
    )


def count_frames(path: Path) -> int:
    """Exact decoded frame count (slow but exact; used to verify assembly and mattes)."""
    from .proc import run, which

    cp = run([which("ffprobe"), "-v", "error", "-count_frames", "-select_streams", "v:0",
              "-show_entries", "stream=nb_read_frames", "-of", "csv=p=0", str(path)], what="ffprobe count")
    return int(cp.stdout.strip().split(",")[0] or 0)


def extract_wav(src: Path, dst: Path, sr: int = SR, mono: bool = True) -> Path:
    args = ["-i", str(src), "-vn", "-ac", "1" if mono else "2", "-ar", str(sr), "-c:a", "pcm_s16le", str(dst)]
    ffmpeg(args, what="extract audio")
    return dst


def load_wav(path: Path, sr: int | None = None) -> tuple[np.ndarray, int]:
    import soundfile as sf

    y, file_sr = sf.read(str(path), dtype="float32", always_2d=False)
    if y.ndim > 1:
        y = y.mean(axis=1)
    if sr and sr != file_sr:
        import librosa

        y = librosa.resample(y, orig_sr=file_sr, target_sr=sr)
        file_sr = sr
    return y, file_sr


def sec_to_frame(t: float, fps: int = FPS) -> int:
    return int(round(t * fps))


def frame_to_sec(f: int, fps: int = FPS) -> float:
    return f / fps
