"""Assemble the clean constant-frame-rate A-roll from the EDL (§11.2, §13.1).

Video: one ffmpeg pass selecting exact source frames (select=between(n,a,b-1)+..., setpts=N/30/TB),
       so the output has exactly sum(src_f1 - src_f0) frames.
Audio: built in numpy with equal-power crossfades of 20-30 ms centred on every cut; the output has exactly
       frames/30*48000 samples, so word frames from the EDL stay true.
The frame count is verified from the file, never assumed.
"""
from __future__ import annotations

from pathlib import Path

import numpy as np

from ..core.errors import VBaseError
from ..core.media import FPS, SR, count_frames, load_wav
from ..core.proc import ffmpeg


def build_audio(wav: Path, segments: list[dict], dst: Path) -> Path:
    import soundfile as sf

    y, sr = load_wav(wav, sr=SR)
    spf = SR // FPS  # 1600 samples per frame
    total = sum(s["src_f1"] - s["src_f0"] for s in segments) * spf
    out = np.zeros(total, np.float32)
    pos = 0
    for i, s in enumerate(segments):
        xf = int(SR * s.get("xfade_ms", 25) / 1000)
        h = xf // 2
        a, b = s["src_f0"] * spf, s["src_f1"] * spf
        n = b - a
        # take h extra samples on each side for the crossfade overlap
        lo, hi = max(0, a - h), min(len(y), b + h)
        piece = y[lo:hi].copy()
        pre = a - lo
        start = pos - pre
        if i > 0 and pre:
            ramp = np.sin(np.linspace(0, np.pi / 2, 2 * pre, dtype=np.float32)) ** 2
            piece[: 2 * pre] *= ramp[: len(piece[: 2 * pre])]
        post = hi - b
        if i < len(segments) - 1 and post:
            ramp = np.cos(np.linspace(0, np.pi / 2, 2 * post, dtype=np.float32)) ** 2
            piece[-2 * post:] *= ramp[-len(piece[-2 * post:]):]
        s0 = max(0, start)
        p0 = s0 - start
        e = min(total, start + len(piece))
        out[s0:e] += piece[p0: p0 + (e - s0)]
        pos += n
    sf.write(str(dst), np.clip(out, -1, 1), SR, subtype="PCM_24")
    return dst


def build_video(src: Path, segments: list[dict], dst: Path, audio: Path) -> dict:
    expr = "+".join(f"between(n\\,{s['src_f0']}\\,{s['src_f1'] - 1})" for s in segments)
    want = sum(s["src_f1"] - s["src_f0"] for s in segments)
    # Inline, not a script file: ffmpeg 7+ dropped -filter_complex_script and 6.x lacks -/filter_complex.
    # ~30 chars per segment keeps this far below the Windows 32k command-line limit.
    graph = f"[0:v]select='{expr}',setpts=N/{FPS}/TB,format=yuv420p[v]"
    ffmpeg(["-i", str(src), "-i", str(audio), "-filter_complex", graph, "-map", "[v]", "-map", "1:a",
            "-fps_mode", "cfr", "-r", str(FPS), "-c:v", "libx264", "-preset", "veryfast", "-crf", "14", "-g", str(FPS),
            "-bf", "0", "-c:a", "aac", "-b:a", "256k", "-ar", str(SR), "-frames:v", str(want), "-movflags", "+faststart",
            str(dst)], what="assemble A-roll")
    got = count_frames(dst)
    if got != want:
        raise VBaseError(f"The assembled A-roll has {got} frames, expected {want}.",
                         "This is a bug; send logs/vbase.log to support.", code="frame_count_mismatch")
    return {"path": str(dst), "frames": got}


def assemble(src_video: Path, src_wav: Path, segments: list[dict], out_dir: Path) -> dict:
    out_dir.mkdir(parents=True, exist_ok=True)
    wav = build_audio(src_wav, segments, out_dir / "aroll_voice.wav")
    vid = build_video(src_video, segments, out_dir / "aroll.mp4", wav)
    return {"video": vid["path"], "voice": str(wav), "frames": vid["frames"]}
