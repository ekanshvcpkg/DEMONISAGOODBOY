"""Person matte for selected beats only (§13.2): AROLL_TEXT_BEHIND beats are cut from the assembled A-roll
with 0.5 s padding and run through `hyperframes remove-background` (u2net_human_seg, Apache-2.0, local).

The frame count of every matte is verified against its sub-clip; a mismatch means the matte would drift.
Head top for behind-head words is then measured from the matte alpha (threshold 128) per caption window.
"""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np

from ..core.errors import VBaseError
from ..core.log import log
from ..core.media import FPS, count_frames
from ..core.proc import ffmpeg, hf

PAD = 0.5


def make(aroll: Path, beat: dict, total_frames: int, out_dir: Path, device: str = "auto") -> dict:
    f0 = max(0, beat["f0"] - int(PAD * FPS))
    f1 = min(total_frames, beat["f1"] + int(PAD * FPS))
    sub = out_dir / f"sub_{beat['id']}.mp4"
    ffmpeg(["-i", str(aroll), "-vf", f"select='between(n\\,{f0}\\,{f1 - 1})',setpts=N/{FPS}/TB", "-an", "-fps_mode", "cfr",
            "-r", str(FPS), "-c:v", "libx264", "-crf", "12", "-preset", "veryfast", "-frames:v", str(f1 - f0), str(sub)],
           what="cut matte sub-clip")
    dst = out_dir / f"matte_{beat['id']}.webm"
    hf(["remove-background", str(sub), "-o", str(dst), "--device", device, "--quality", "balanced", "--json"],
       cwd=out_dir, json_out=True, timeout=1800)
    n_sub, n_matte = count_frames(sub), count_frames(dst)
    if abs(n_sub - n_matte) > 0:
        raise VBaseError(f"The cut-out for {beat['id']} has {n_matte} frames, its clip has {n_sub}.",
                         "Re-run `vbase assets`; if it repeats, the text-behind effect is skipped for this beat.", code="matte_frames")
    return {"beat": beat["id"], "path": str(dst), "f0": f0, "f1": f1, "frames": n_matte}


def head_tops(matte: Path, f_from: int, times: list[int], width: int = 1080, height: int = 1920) -> list[float | None]:
    """Head top (px, frame coords) at given absolute output frames, from the matte alpha (threshold 128)."""
    import cv2

    cap = cv2.VideoCapture(str(matte))
    out = []
    for f in times:
        cap.set(cv2.CAP_PROP_POS_FRAMES, max(0, f - f_from))
        ok, frame = cap.read()
        if not ok:
            out.append(None)
            continue
        # VP9 alpha is not exposed by OpenCV; fall back to ffmpeg alphaextract for this frame
        out.append(_alpha_top_ffmpeg(matte, max(0, f - f_from), width, height))
    cap.release()
    return out


def _alpha_top_ffmpeg(matte: Path, idx: int, width: int, height: int) -> float | None:
    import subprocess

    from ..core.proc import which

    cmd = [which("ffmpeg"), "-v", "error", "-c:v", "libvpx-vp9", "-i", str(matte), "-vf",
           f"select='eq(n\\,{idx})',alphaextract,scale={width // 4}:{height // 4}", "-frames:v", "1", "-f", "rawvideo",
           "-pix_fmt", "gray", "-"]
    cp = subprocess.run(cmd, capture_output=True)
    if cp.returncode != 0 or not cp.stdout:
        log.debug("alpha extract failed: %s", cp.stderr[-300:])
        return None
    a = np.frombuffer(cp.stdout, np.uint8).reshape(height // 4, width // 4)
    rows = np.where((a > 128).sum(axis=1) > 3)[0]
    return float(rows[0] * 4) if rows.size else None


def write_index(mattes: list[dict], dst: Path) -> None:
    dst.write_text(json.dumps(mattes, indent=2))
