"""Scenes (PySceneDetect), visual quality (OpenCV) and contact sheets (ffmpeg)."""
from __future__ import annotations

from pathlib import Path

import numpy as np

from ..core.log import log
from ..core.media import probe
from ..core.proc import ffmpeg


def scenes(video: Path) -> list[dict]:
    try:
        from scenedetect import ContentDetector, detect

        lst = detect(str(video), ContentDetector(threshold=27.0, min_scene_len=15))
        return [{"start": round(a.get_seconds(), 3), "end": round(b.get_seconds(), 3)} for a, b in lst]
    except Exception:  # noqa: BLE001
        log.exception("scene detection failed")
        return []


def quality(video: Path, samples: int = 24) -> dict:
    import cv2

    cap = cv2.VideoCapture(str(video))
    n = int(cap.get(cv2.CAP_PROP_FRAME_COUNT)) or 1
    sharp, luma, cast_a, cast_b = [], [], [], []
    for k in range(samples):
        cap.set(cv2.CAP_PROP_POS_FRAMES, int((k + 0.5) * n / samples))
        ok, f = cap.read()
        if not ok:
            continue
        g = cv2.cvtColor(f, cv2.COLOR_BGR2GRAY)
        sharp.append(cv2.Laplacian(g, cv2.CV_64F).var())
        luma.append(g.mean())
        lab = cv2.cvtColor(f, cv2.COLOR_BGR2LAB).astype(np.float32)
        cast_a.append(lab[..., 1].mean() - 128)
        cast_b.append(lab[..., 2].mean() - 128)
    cap.release()
    pr = probe(video)
    out = {
        "sharpness": round(float(np.median(sharp)), 1) if sharp else None,
        "exposure_mean": round(float(np.mean(luma)), 1) if luma else None,
        "color_cast_ab": [round(float(np.mean(cast_a)), 2), round(float(np.mean(cast_b)), 2)] if cast_a else None,
        "resolution": [pr.width, pr.height],
        "warnings": [],
    }
    if out["sharpness"] is not None and out["sharpness"] < 40:
        out["warnings"].append("The picture is soft or out of focus; punch-ins will look blurry.")
    if out["exposure_mean"] is not None and (out["exposure_mean"] < 45 or out["exposure_mean"] > 200):
        out["warnings"].append("The picture is badly exposed (too dark or too bright).")
    return out


def contact_sheet(video: Path, dst: Path, cols: int = 6, rows: int = 4, width: int = 240) -> Path:
    pr = probe(video)
    n = cols * rows
    step = max(pr.duration / n, 0.1)
    ffmpeg(["-i", str(video), "-vf", f"fps=1/{step:.4f},scale={width}:-2,tile={cols}x{rows}:padding=4:margin=4",
            "-frames:v", "1", "-q:v", "4", str(dst)], what="contact sheet")
    return dst
