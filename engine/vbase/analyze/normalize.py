"""Normalize to constant 30 fps / 48 kHz, then reframe to 9:16 with a face-tracked crop when needed (§13.1).

Constant frame rate first, everything downstream counts frames on this file:
  ffmpeg -vf fps=30 ... -fps_mode cfr -r 30, audio 48 kHz, keyframe every 1 s (seek-friendly for HyperFrames).
"""
from __future__ import annotations

from pathlib import Path

import numpy as np

from ..core.log import log
from ..core.media import FPS, H, SR, W, count_frames, probe
from ..core.proc import ffmpeg

MAX_SRC_H = 2160  # keep 4K for punch-in headroom; never upscale here


def normalize(src: Path, dst: Path) -> dict:
    pr = probe(src)
    dw, dh = pr.display_size
    scale = ""
    long_side = max(dw, dh)
    if long_side > 3840:
        f = 3840 / long_side
        scale = f",scale={int(dw*f)//2*2}:{int(dh*f)//2*2}:flags=lanczos"
    vf = f"fps={FPS}{scale},format=yuv420p"
    args = ["-i", str(src), "-map", "0:v:0", "-vf", vf, "-fps_mode", "cfr", "-r", str(FPS),
            "-c:v", "libx264", "-preset", "veryfast", "-crf", "14", "-g", str(FPS), "-bf", "0"]
    if pr.has_audio:
        args += ["-map", "0:a:0", "-c:a", "aac", "-b:a", "256k", "-ar", str(SR), "-ac", "1"]
    else:
        args += ["-f", "lavfi", "-i", f"anullsrc=r={SR}:cl=mono", "-map", "1:a", "-shortest", "-c:a", "aac"]
    ffmpeg([*args, "-movflags", "+faststart", str(dst)], what="normalize to 30 fps")
    n = count_frames(dst)
    out = probe(dst)
    return {"orig": {"path": str(src), "width": dw, "height": dh, "fps": pr.fps, "duration": pr.duration,
                     "vcodec": pr.vcodec, "acodec": pr.acodec, "sample_rate": pr.sample_rate,
                     "audio_bitrate": pr.audio_bitrate, "video_bitrate": pr.video_bitrate, "has_audio": pr.has_audio},
            "path": str(dst), "frames": n, "width": out.width, "height": out.height, "duration": n / FPS}


def crop_track(face_track: list[dict], src_w: int, src_h: int, n_frames: int) -> list[int]:
    """Per-frame crop-window x (left edge, px) for a 9:16 window following the face, heavily smoothed.

    The window is as tall as the source. Its centre follows the face centre with a dead zone (no jitter on
    small moves) and a critically-damped follow, so it never whips. No face -> centre.
    """
    cw = int(round(src_h * 9 / 16)) // 2 * 2
    cw = min(cw, src_w)
    if cw >= src_w:
        return [0] * n_frames
    ts = np.array([f["t"] for f in face_track]) if face_track else np.array([0.0])
    cx = np.array([((f["box"][0] + f["box"][2]) / 2) if f.get("found") else np.nan for f in face_track]) if face_track else np.array([np.nan])
    if np.all(np.isnan(cx)):
        return [(src_w - cw) // 2] * n_frames
    good = ~np.isnan(cx)
    cx = np.interp(ts, ts[good], cx[good])
    frame_t = np.arange(n_frames) / FPS
    target = np.interp(frame_t, ts, cx) * src_w
    dead = 0.06 * cw
    x = np.empty(n_frames)
    pos = target[0]
    vel = 0.0
    k, d = 0.012, 0.22  # spring stiffness, damping per frame
    for i, tgt in enumerate(target):
        err = tgt - pos
        if abs(err) > dead:
            vel += k * (err - np.sign(err) * dead)
        vel *= (1 - d)
        pos += vel
        x[i] = pos
    left = np.clip(np.round(x - cw / 2), 0, src_w - cw).astype(int)
    return [int(v) // 2 * 2 for v in left]


def reframe(src_cfr: Path, dst: Path, face_track: list[dict], work: Path) -> dict:
    """Make the 1080x1920 working A-roll. 9:16 sources are just scaled; others get the face-tracked crop.

    The moving crop is done with ffmpeg sendcmd on a crop filter (one command per frame where x changes),
    so it is frame-exact and needs no Python frame loop.
    """
    pr = probe(src_cfr)
    n = count_frames(src_cfr)
    ratio = pr.width / pr.height
    upscaled = pr.height < H
    if abs(ratio - 9 / 16) < 0.01:
        vf = f"scale={W}:{H}:flags=lanczos,setsar=1"
        crop = None
    else:
        xs = crop_track(face_track, pr.width, pr.height, n)
        cw = min(int(round(pr.height * 9 / 16)) // 2 * 2, pr.width)
        cmd_file = work / "crop_cmds.txt"
        lines, last = [], None
        for i, x in enumerate(xs):
            if x != last:
                lines.append(f"{i / FPS:.4f} crop x {x};")
                last = x
        cmd_file.write_text("\n".join(lines) + "\n", encoding="utf-8")
        cmd_path = str(cmd_file).replace("\\", "/").replace(":", "\\:")
        vf = f"sendcmd=f='{cmd_path}',crop=w={cw}:h={pr.height}:x={xs[0]}:y=0,scale={W}:{H}:flags=lanczos,setsar=1"
        crop = {"mode": "face_tracked" if any(f.get("found") for f in face_track) else "center",
                "window_w": cw, "src_w": pr.width, "src_h": pr.height, "x_min": min(xs), "x_max": max(xs),
                "upscale": round(H / pr.height, 3)}
    ffmpeg(["-i", str(src_cfr), "-vf", vf, "-c:v", "libx264", "-preset", "veryfast", "-crf", "14", "-g", str(FPS),
            "-bf", "0", "-c:a", "copy", "-movflags", "+faststart", str(dst)], what="reframe to 9:16")
    n2 = count_frames(dst)
    if n2 != n:
        log.warning("reframe changed frame count %s -> %s", n, n2)
    return {"path": str(dst), "frames": n2, "crop": crop, "upscaled": upscaled,
            "punch_in_headroom": round(max(1.0, pr.height / H), 3)}
