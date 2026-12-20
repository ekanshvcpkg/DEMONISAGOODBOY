"""A-roll for the compositor: assembled from the EDL, then graded with the look's LUT (ffmpeg lut3d, never CSS).

Also: output-frame -> source-time mapping (face data lives in source time).
"""
from __future__ import annotations

from pathlib import Path

from ..core.media import FPS
from ..core.proc import ffmpeg


def grade(src: Path, lut: Path, dst: Path, vignette: float = 0.0, preview: bool = False) -> Path:
    lut_s = str(lut).replace("\\", "/").replace(":", "\\:")
    vf = f"lut3d=file='{lut_s}'"
    if vignette > 0:
        # angle ~ PI/5 at 0.45 strength; scale strength into the angle (wider = stronger)
        vf += f",vignette=angle={0.35 + 0.6 * vignette:.3f}"
    vf += ",format=yuv420p"
    if preview:  # look previews: half resolution, fastest encode (the page scales it back up)
        vf = vf.replace(",format=yuv420p", ",scale=540:960,format=yuv420p")
    ffmpeg(["-i", str(src), "-vf", vf, "-an", "-c:v", "libx264", "-preset", "ultrafast" if preview else "veryfast",
            "-crf", "20" if preview else "14", "-g", str(FPS),
            "-bf", "0", "-movflags", "+faststart", str(dst)], what="grade A-roll")
    return dst


def out_to_src_time(segments: list[dict], out_f: int) -> float:
    for s in segments:
        n = s["src_f1"] - s["src_f0"]
        if s["out_f0"] <= out_f < s["out_f0"] + n:
            return (s["src_f0"] + (out_f - s["out_f0"])) / FPS
    last = segments[-1]
    return last["src_f1"] / FPS


def src_window(segments: list[dict], f0: int, f1: int) -> tuple[float, float]:
    return out_to_src_time(segments, f0), out_to_src_time(segments, max(f0, f1 - 1))
