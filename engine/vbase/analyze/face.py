"""Face and body tracking at 10 fps (§13.1, §12.3). MediaPipe Face Landmarker (Apache 2.0), OpenCV Haar fallback.

All coordinates are normalised 0..1 of the analysed frame. Per sample:
  box       face box [x0,y0,x1,y1]
  eye_chin  [y_eyes, y_chin]   -> the band captions/cards must never cover (plus a 6% margin)
  head_top  estimated top of the head (forehead landmark minus hair allowance); refined from the matte later
"""
from __future__ import annotations

from pathlib import Path

import numpy as np

from ..core import paths
from ..core.log import log

FACE_MODEL = "mediapipe/face_landmarker.task"
POSE_MODEL = "mediapipe/pose_landmarker_lite.task"


def _open_landmarker():
    model = paths.models_dir() / FACE_MODEL
    if not model.exists():
        return None
    from mediapipe.tasks.python import BaseOptions, vision

    opts = vision.FaceLandmarkerOptions(base_options=BaseOptions(model_asset_path=str(model)),
                                        running_mode=vision.RunningMode.IMAGE, num_faces=2)
    return vision.FaceLandmarker.create_from_options(opts)


def _haar():
    import cv2

    return cv2.CascadeClassifier(str(Path(cv2.data.haarcascades) / "haarcascade_frontalface_default.xml"))


def track(video: Path, fps: float = 10.0, max_side: int = 640) -> dict:
    import cv2

    cap = cv2.VideoCapture(str(video))
    src_fps = cap.get(cv2.CAP_PROP_FPS) or 30
    n = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
    step = max(1, int(round(src_fps / fps)))
    lm = None
    try:
        lm = _open_landmarker()
    except Exception:  # noqa: BLE001
        log.exception("face landmarker failed to load")
    haar = None if lm else _haar()
    detector = "mediapipe_face_landmarker" if lm else "opencv_haar"
    track = []
    i = 0
    while True:
        ok = cap.grab()
        if not ok:
            break
        if i % step == 0:
            ok, frame = cap.retrieve()
            if not ok:
                break
            h, w = frame.shape[:2]
            s = max_side / max(h, w)
            small = cv2.resize(frame, (int(w * s), int(h * s))) if s < 1 else frame
            rec = {"t": round(i / src_fps, 3), "found": False}
            if lm:
                import mediapipe as mp

                img = mp.Image(image_format=mp.ImageFormat.SRGB, data=cv2.cvtColor(small, cv2.COLOR_BGR2RGB))
                res = lm.detect(img)
                if res.face_landmarks:
                    # biggest face = the speaker; other faces are noted for other_voice heuristics
                    faces = sorted(res.face_landmarks, key=lambda L: -(max(p.x for p in L) - min(p.x for p in L)))
                    L = faces[0]
                    xs, ys = np.array([p.x for p in L]), np.array([p.y for p in L])
                    x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max()
                    eyes = (L[159].y + L[386].y) / 2
                    chin = L[152].y
                    forehead = L[10].y
                    rec.update(found=True, box=[round(float(v), 4) for v in (x0, y0, x1, y1)],
                               eye_chin=[round(float(eyes), 4), round(float(chin), 4)],
                               head_top=round(float(max(0.0, forehead - 0.35 * (chin - forehead))), 4),
                               faces=len(res.face_landmarks))
            else:
                gray = cv2.cvtColor(small, cv2.COLOR_BGR2GRAY)
                det = haar.detectMultiScale(gray, 1.1, 5, minSize=(int(small.shape[1] * 0.08),) * 2)
                if len(det):
                    x, y, fw, fh = max(det, key=lambda d: d[2] * d[3])
                    H_, W_ = small.shape[:2]
                    x0, y0, x1, y1 = x / W_, y / H_, (x + fw) / W_, (y + fh) / H_
                    rec.update(found=True, box=[round(float(v), 4) for v in (x0, y0, x1, y1)],
                               eye_chin=[round(float(y0 + 0.40 * (y1 - y0)), 4), round(float(y1 + 0.05 * (y1 - y0)), 4)],
                               head_top=round(float(max(0.0, y0 - 0.18 * (y1 - y0))), 4), faces=len(det))
            track.append(rec)
        i += 1
    cap.release()
    if lm:
        lm.close()
    return {"fps": fps, "detector": detector, "track": track, "summary": summarise(track, n / src_fps if src_fps else 0)}


def summarise(track: list[dict], duration: float) -> dict:
    found = [t for t in track if t.get("found")]
    if not found:
        return {"found_ratio": 0.0, "note": "no face found; layouts use default bands"}
    boxes = np.array([t["box"] for t in found])
    ec = np.array([t["eye_chin"] for t in found])
    tops = np.array([t["head_top"] for t in found])
    cx = (boxes[:, 0] + boxes[:, 2]) / 2
    return {
        "found_ratio": round(len(found) / max(1, len(track)), 3),
        "median_box": [round(float(v), 4) for v in np.median(boxes, axis=0)],
        "eye_chin_median": [round(float(v), 4) for v in np.median(ec, axis=0)],
        "head_top_median": round(float(np.median(tops)), 4),
        "head_top_range": [round(float(tops.min()), 4), round(float(tops.max()), 4)],
        "center_x_std": round(float(cx.std()), 4),
        "motion_score": round(float(np.abs(np.diff(cx)).mean()) if len(cx) > 1 else 0.0, 4),
        "multi_face_ratio": round(sum(1 for t in found if t.get("faces", 1) > 1) / len(found), 3),
    }


def at(track: list[dict], t: float) -> dict | None:
    """Interpolated face sample at time t (nearest found samples)."""
    found = [x for x in track if x.get("found")]
    if not found:
        return None
    best = min(found, key=lambda x: abs(x["t"] - t))
    return best


def window(track: list[dict], t0: float, t1: float) -> dict | None:
    """Union face box and head-top range over a time window (for layout checks on a caption's own window)."""
    sel = [x for x in track if x.get("found") and t0 - 0.05 <= x["t"] <= t1 + 0.05] or ([at(track, (t0 + t1) / 2)] if at(track, (t0 + t1) / 2) else [])
    if not sel:
        return None
    b = np.array([x["box"] for x in sel])
    tops = [x["head_top"] for x in sel]
    ec = np.array([x["eye_chin"] for x in sel])
    return {"box": [float(b[:, 0].min()), float(b[:, 1].min()), float(b[:, 2].max()), float(b[:, 3].max())],
            "head_top_min": float(min(tops)), "head_top_max": float(max(tops)),
            "eye_chin": [float(ec[:, 0].min()), float(ec[:, 1].max())]}


def shots(track: list[dict], duration: float, scene_cuts: list[dict] | None = None, win: float = 1.0) -> list[dict]:
    """Classify the source into shots: "face" (the speaker on camera) or "footage" (no face: the customer's own
    B-roll / phone or screen recording). Runs of 1 s windows, merged, snapped to scene cuts when they are close.
    The planner must never cover "footage" shots with stock loops or fake UI — that footage IS the B-roll."""
    if duration <= 0:
        return []
    n = max(1, int(round(duration / win)))
    kinds = []
    for i in range(n):
        t0, t1 = i * win, (i + 1) * win
        s = [x for x in track if t0 <= x["t"] < t1]
        ratio = (sum(1 for x in s if x.get("found")) / len(s)) if s else 0.0
        kinds.append("face" if ratio >= 0.4 else "footage")
    # smooth single-window flips
    for i in range(1, n - 1):
        if kinds[i - 1] == kinds[i + 1] != kinds[i]:
            kinds[i] = kinds[i - 1]
    out = []
    for i, k in enumerate(kinds):
        if out and out[-1]["kind"] == k:
            out[-1]["end"] = round(min(duration, (i + 1) * win), 3)
        else:
            out.append({"kind": k, "start": round(i * win, 3), "end": round(min(duration, (i + 1) * win), 3)})
    cuts = [c["start"] for c in (scene_cuts or [])]
    for a, b in zip(out, out[1:]):
        near = [c for c in cuts if abs(c - b["start"]) <= win]
        if near:
            c = min(near, key=lambda x: abs(x - b["start"]))
            a["end"] = b["start"] = round(c, 3)
    return out
