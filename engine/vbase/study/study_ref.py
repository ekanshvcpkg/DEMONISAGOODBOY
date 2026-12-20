"""`vbase study-ref` (§6.1, §8.2): measure a reference short. Code measures; the style-study agent interprets.

Outputs (<out>/):
  measure.json   duration, fps, cuts + shot lengths, change intervals, words/min, caption boxes (size, y, words per
                 group, case), palette (Lab k-means, k=8, seed 7) + region samples, time per layout mode, face share
  sheets/        2 fps contact sheets (6x3 per 9 s), motion strips (12 native frames around motion moments)
Scaling: a 720-wide reference is measured in its own pixels and reported scaled to 1080 wide (×1.5).
Timings are always in seconds (references come at 24/25/30 fps).
Never copied: footage, frames, music, voice, logos, handle, words or textures. Only the visual language.
"""
from __future__ import annotations

import json
import re
from pathlib import Path

import numpy as np

from ..core.log import log, progress
from ..core.media import extract_wav, probe
from ..core.proc import ffmpeg
from ..core.project import Project, write_json

CUT_DIFF = 8.0       # mean abs luma diff (0-255) that can be a hard cut
CUT_RATIO = 3.0      # and > 3x the median of +-6 neighbours + 2
MIN_CUT_GAP = 0.15


def _frames_gray(video: Path, fps_sample: float, width: int = 180):
    import cv2

    cap = cv2.VideoCapture(str(video))
    src_fps = cap.get(cv2.CAP_PROP_FPS) or 30
    step = max(1, int(round(src_fps / fps_sample))) if fps_sample else 1
    i, out = 0, []
    while True:
        ok = cap.grab()
        if not ok:
            break
        if i % step == 0:
            ok, f = cap.retrieve()
            if not ok:
                break
            h, w = f.shape[:2]
            small = cv2.resize(f, (width, int(h * width / w)))
            out.append((i / src_fps, small))
        i += 1
    cap.release()
    return out, src_fps


def cuts(frames) -> list[float]:
    import cv2

    g = [cv2.cvtColor(f, cv2.COLOR_BGR2GRAY).astype(np.float32) for _, f in frames]
    d = np.array([0.0] + [float(np.abs(a - b).mean()) for a, b in zip(g, g[1:])])
    out = []
    for i in range(1, len(d)):
        nb = np.concatenate([d[max(1, i - 6): i], d[i + 1: i + 7]])
        med = float(np.median(nb)) if nb.size else 0.0
        if d[i] > CUT_DIFF and d[i] > CUT_RATIO * med + 2:
            t = frames[i][0]
            if not out or t - out[-1] >= MIN_CUT_GAP:
                out.append(round(t, 3))
    return out


def palette(frames, k: int = 8) -> dict:
    import cv2

    px = np.concatenate([cv2.cvtColor(f, cv2.COLOR_BGR2LAB).reshape(-1, 3)[::7] for _, f in frames[:: max(1, len(frames) // 40)]]).astype(np.float32)
    crit = (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 30, 0.5)
    cv2.setRNGSeed(7)
    _, labels, centers = cv2.kmeans(px, k, None, crit, 3, cv2.KMEANS_PP_CENTERS)
    counts = np.bincount(labels.ravel(), minlength=k) / len(labels)
    out = []
    for c, share in sorted(zip(centers, counts), key=lambda x: -x[1]):
        L, a, b = c[0] * 100 / 255, c[1] - 128, c[2] - 128
        rgb = cv2.cvtColor(np.uint8([[c]]), cv2.COLOR_LAB2RGB)[0, 0]
        chroma = float(np.hypot(a, b))
        tag = "light" if L > 85 else "dark" if L < 18 else "accent" if chroma > 30 else "mid"
        out.append({"hex": "#%02X%02X%02X" % tuple(int(x) for x in rgb), "share": round(float(share), 3), "L": round(float(L), 1),
                    "chroma": round(chroma, 1), "tag": tag})
    acc = [p for p in out if p["tag"] == "accent"]
    return {"clusters": out, "accent": acc[0]["hex"] if acc else None, "bg": next((p["hex"] for p in out if p["tag"] == "dark"), out[0]["hex"])}


def regions(frames) -> dict:
    """Mean colour of top / middle / bottom thirds (where text and faces usually sit)."""
    out = {}
    for name, sl in (("top", slice(0, 1 / 3)), ("middle", slice(1 / 3, 2 / 3)), ("bottom", slice(2 / 3, 1))):
        vals = []
        for _, f in frames[:: max(1, len(frames) // 30)]:
            h = f.shape[0]
            vals.append(f[int(sl.start * h): int(sl.stop * h)].reshape(-1, 3).mean(axis=0))
        b, g, r = np.mean(vals, axis=0)
        out[name] = "#%02X%02X%02X" % (int(r), int(g), int(b))
    return out


def text_boxes(video: Path, times: list[float], scale_to_1080: float) -> list[dict]:
    """Large bright text regions per sampled frame (caption size / position estimate; MSER-free morphological method)."""
    import cv2

    cap = cv2.VideoCapture(str(video))
    out = []
    for t in times:
        cap.set(cv2.CAP_PROP_POS_MSEC, t * 1000)
        ok, f = cap.read()
        if not ok:
            continue
        g = cv2.cvtColor(f, cv2.COLOR_BGR2GRAY)
        _, th = cv2.threshold(g, 225, 255, cv2.THRESH_BINARY)
        th = cv2.morphologyEx(th, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_RECT, (25, 9)))
        n, _, stats, _ = cv2.connectedComponentsWithStats(th)
        H, W = g.shape
        for i in range(1, n):
            x, y, w, h, area = stats[i]
            if w > W * 0.12 and 0.01 * H < h < 0.3 * H and area / (w * h) > 0.25:
                out.append({"t": round(t, 2), "y_center": round((y + h / 2) * scale_to_1080), "height": round(h * scale_to_1080),
                            "width": round(w * scale_to_1080), "x_center": round((x + w / 2) * scale_to_1080)})
    cap.release()
    return out


def layout_modes(frames, face_track: list[dict]) -> dict:
    """Seconds per coarse layout: face visible (A-roll), no face (B-roll / graphic)."""
    if not face_track:
        return {"unknown": round(frames[-1][0], 1) if frames else 0}
    found = [t for t in face_track if t.get("found")]
    share = len(found) / max(1, len(face_track))
    dur = frames[-1][0] if frames else 0
    big = sum(1 for t in found if (t["box"][2] - t["box"][0]) > 0.45)
    return {"aroll_s": round(dur * share, 1), "broll_or_graphic_s": round(dur * (1 - share), 1),
            "punch_in_share_of_aroll": round(big / max(1, len(found)), 2)}


def sheets(video: Path, out: Path, duration: float) -> list[str]:
    out.mkdir(parents=True, exist_ok=True)
    res = []
    n = int(np.ceil(duration / 9))
    for k in range(n):
        dst = out / f"sheet_{k:02d}.jpg"
        ffmpeg(["-ss", f"{k * 9:.2f}", "-t", "9", "-i", str(video), "-vf", "fps=2,scale=200:-2,tile=6x3:padding=3",
                "-frames:v", "1", "-q:v", "4", str(dst)], what="reference sheet")
        res.append(str(dst))
    return res


def motion_strips(video: Path, cut_times: list[float], frames, out: Path) -> list[str]:
    import cv2

    g = [cv2.cvtColor(f, cv2.COLOR_BGR2GRAY).astype(np.float32) for _, f in frames]
    energy = np.array([0.0] + [float(np.abs(a - b).mean()) for a, b in zip(g, g[1:])])
    moments = []
    for i in np.argsort(-energy):
        t = frames[i][0]
        if all(abs(t - m) >= 1.5 for m in moments) and all(abs(t - c) > 0.2 for c in cut_times):
            moments.append(t)
        if len(moments) >= 8:
            break
    res = []
    for j, t in enumerate(sorted(moments)):
        dst = out / f"motion_{j:02d}.jpg"
        ffmpeg(["-ss", f"{max(0, t - 0.2):.2f}", "-i", str(video), "-vf", "scale=160:-2,tile=12x1:padding=2", "-frames:v", "1",
                "-q:v", "4", str(dst)], what="motion strip")
        res.append(str(dst))
    return res


def study_file(video: Path, out: Path, transcribe: bool = True) -> dict:
    out.mkdir(parents=True, exist_ok=True)
    pr = probe(video)
    w, h = pr.display_size
    scale = 1080 / w if w else 1.0
    progress(f"Studying {video.name} ({pr.duration:.1f} s, {w}x{h}, {pr.fps:.2f} fps)")
    frames, src_fps = _frames_gray(video, fps_sample=0)  # every frame: cuts need native fps
    ct = cuts(frames)
    shot = np.diff([0.0] + ct + [pr.duration]) if pr.duration else np.array([])
    face = {}
    try:
        from ..analyze.face import track

        face = track(video, fps=5)
    except Exception:  # noqa: BLE001
        log.exception("face track on reference failed")
    words, wpm = [], None
    if transcribe:
        try:
            from ..analyze.transcript import via_faster_whisper

            wav = out / "audio.wav"
            extract_wav(video, wav, sr=16000)
            words = via_faster_whisper(wav, "small.en", "cpu", "int8")
            speech_s = (words[-1]["end"] - words[0]["start"]) if words else 0
            wpm = round(len(words) / (speech_s / 60), 1) if speech_s else None
            wav.unlink(missing_ok=True)
        except Exception:  # noqa: BLE001
            log.exception("reference transcription failed")
    sample_t = list(np.arange(0.5, pr.duration, 0.5))
    boxes = text_boxes(video, sample_t, scale)
    caps = [b for b in boxes if 700 <= b["y_center"] <= 1600]
    big = [b for b in boxes if b["height"] >= 140]
    meas = {
        "file": video.name, "duration_s": round(pr.duration, 2), "fps": round(pr.fps, 3), "size": [w, h], "scaled_to_1080_by": round(scale, 3),
        "cuts_s": ct, "shot_lengths_s": [round(float(x), 2) for x in shot],
        "first_cut_s": ct[0] if ct else None,
        "change_interval_s": {"median": round(float(np.median(shot)), 2) if shot.size else None,
                              "p25": round(float(np.percentile(shot, 25)), 2) if shot.size else None,
                              "p75": round(float(np.percentile(shot, 75)), 2) if shot.size else None},
        "wpm": wpm, "words": len(words),
        "captions": {"samples": len(caps), "median_height_px": round(float(np.median([b["height"] for b in caps])), 1) if caps else None,
                     "median_y_center_px": round(float(np.median([b["y_center"] for b in caps])), 1) if caps else None,
                     "emphasis_samples": len(big),
                     "emphasis_median_height_px": round(float(np.median([b["height"] for b in big])), 1) if big else None},
        "palette": palette(frames), "regions": regions(frames),
        "layout": layout_modes(frames, face.get("track", [])), "face": face.get("summary", {}),
        "never_copied": "footage, frames, music, voice, logos, handle, words, textures",
    }
    meas["sheets"] = sheets(video, out / "sheets", pr.duration)
    meas["motion_strips"] = motion_strips(video, ct, frames[:: max(1, int(src_fps // 10))], out / "sheets")
    write_json(out / "measure.json", meas)
    return meas


def aggregate(measures: list[dict]) -> dict:
    """House targets for the eval (§15): medians across the house references."""
    def med(vals):
        v = [x for x in vals if x is not None]
        return round(float(np.median(v)), 2) if v else None

    return {
        "first_cut_s": med([m["first_cut_s"] for m in measures]),
        "change_interval_median_s": med([m["change_interval_s"]["median"] for m in measures]),
        "change_interval_p25_s": med([m["change_interval_s"]["p25"] for m in measures]),
        "change_interval_p75_s": med([m["change_interval_s"]["p75"] for m in measures]),
        "wpm": med([m["wpm"] for m in measures]),
        "broll_share": med([m["layout"].get("broll_or_graphic_s", 0) / max(1, m["duration_s"]) for m in measures]),
        "caption_height_px": med([m["captions"]["median_height_px"] for m in measures]),
        "caption_y_px": med([m["captions"]["median_y_center_px"] for m in measures]),
        "emphasis_height_px": med([m["captions"]["emphasis_median_height_px"] for m in measures]),
        "accents": [m["palette"]["accent"] for m in measures],
        "n": len(measures),
    }


def study_house(folder: Path, out: Path | None = None) -> dict:
    from ..core import paths

    out = out or paths.LOOKS / "house-study"
    vids = sorted([p for p in Path(folder).iterdir() if p.suffix.lower() in (".mp4", ".mov", ".mkv", ".webm")])
    if not vids:
        from ..core.errors import InputError

        raise InputError(f"No reference videos in {folder}.", "Put the house reference shorts there (PENDING-INPUT).", code="no_refs")
    ms = [study_file(v, out / re.sub(r"\W+", "_", v.stem)) for v in vids]
    targets = aggregate(ms)
    write_json(out / "targets.json", targets)
    return {"studied": [m["file"] for m in ms], "targets": targets, "out": str(out),
            "next": "run the style-study agent on looks/house-study to write STYLE.md and update looks/redroom/style.json"}


def study_project(pr: Project) -> dict:
    ref = pr.config.get("ref")
    if not ref:
        from ..core.errors import InputError

        raise InputError("Match mode needs a reference.", "Run `vbase new` again with --ref.", code="ref_missing")
    src = Path(ref)
    if str(ref).startswith("http"):
        src = _download(ref, pr.p("inputs"))
    return study_file(src, pr.p("analysis", "ref_study"))


def _download(url: str, dst_dir: Path) -> Path:
    """YouTube via yt-dlp (Unlicense) when installed; Instagram must be uploaded as a file in v1."""
    import shutil
    import subprocess

    from ..core.errors import InputError

    if "instagram.com" in url:
        raise InputError("Instagram links can't be downloaded in v1.", "Save the reel and pass the file with --ref.", code="instagram")
    ytdlp = shutil.which("yt-dlp")
    if not ytdlp:
        raise InputError("Downloading a reference link needs yt-dlp.", "Install it (brew install yt-dlp / winget install yt-dlp) or pass the file.",
                         code="ytdlp_missing")
    out = dst_dir / "reference.mp4"
    subprocess.run([ytdlp, "-f", "mp4[height<=1920]/best", "-o", str(out), url], check=True)
    return out
