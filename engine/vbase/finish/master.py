"""Render + finish (§11.6, §14.3).

render: `hyperframes render` of <project>/hf at 30 fps (draft or delivery quality); the output's frame count and
        size are verified with ffprobe, never assumed.
finish: two-pass ffmpeg loudnorm of the mix to -14 LUFS integrated, true peak <= -1.0 dBTP, measured again with
        pyloudnorm afterwards; muxed with the rendered picture. Delivery = full file (crf 16) + phone copy
        (1080x1920, crf ~21, < 30 MB, never 720p).
"""
from __future__ import annotations

import json
import shutil
from pathlib import Path

from ..core.errors import VBaseError
from ..core.log import progress
from ..core.media import FPS, SR, count_frames, load_wav, probe
from ..core.proc import ffmpeg, hf, run, which
from ..core.project import Project, read_json


def render(pr: Project, draft: bool = False, workers: str | None = None) -> dict:
    out = pr.p("render", "draft.mp4" if draft else "render.mp4")
    sb = read_json(pr.p("validate", "storyboard.json"))
    plat = {}
    try:
        from ..core import paths

        plat = json.loads(paths.platform_file().read_text())
    except (FileNotFoundError, json.JSONDecodeError):
        pass
    args = ["render", str(pr.p("hf")), "-o", str(out), "--fps", str(FPS), "--quality", "draft" if draft else "high",
            "--workers", str(workers or plat.get("render_workers", "auto"))]
    if not draft:
        args += ["--crf", "16"]
    progress(f"Rendering {'draft' if draft else 'final'} ({sb['frames'] / FPS:.1f} s)")
    cp = hf(args, cwd=pr.p("hf"), timeout=3 * 3600)
    if not out.exists() or out.stat().st_size == 0:
        raise VBaseError("The render produced no file.", "See logs/vbase.log; run `vbase compose` then `vbase render` again.", code="render_empty")
    n = count_frames(out)
    p = probe(out)
    if abs(n - sb["frames"]) > 1 or (p.width, p.height) != (1080, 1920):
        raise VBaseError(f"The render has {n} frames at {p.width}x{p.height}; expected {sb['frames']} at 1080x1920.",
                         "Run `vbase compose` again; if it repeats send logs/vbase.log.", code="render_mismatch")
    summary = (cp.stdout or "").strip().splitlines()[-3:]
    return {"path": str(out), "frames": n, "size_mb": round(out.stat().st_size / 1e6, 2), "summary": summary}


def loudnorm_two_pass(src_wav: Path, dst_wav: Path, target: float = -14.0, tp: float = -1.0, lra: float = 11.0) -> dict:
    cp = run([which("ffmpeg"), "-hide_banner", "-nostdin", "-i", str(src_wav), "-af",
              f"loudnorm=I={target}:TP={tp}:LRA={lra}:print_format=json", "-f", "null", "-"], what="loudnorm pass 1")
    txt = cp.stderr
    meas = json.loads(txt[txt.rfind("{"): txt.rfind("}") + 1])
    af = (f"loudnorm=I={target}:TP={tp}:LRA={lra}:measured_I={meas['input_i']}:measured_TP={meas['input_tp']}:"
          f"measured_LRA={meas['input_lra']}:measured_thresh={meas['input_thresh']}:offset={meas['target_offset']}:linear=true,"
          f"alimiter=limit={10 ** ((tp - 0.3) / 20):.4f}:level=disabled")
    ffmpeg(["-i", str(src_wav), "-af", af, "-ar", str(SR), "-ac", "2", "-c:a", "pcm_s24le", str(dst_wav)], what="loudnorm pass 2")
    return meas


def measure_loudness(wav: Path) -> dict:
    import numpy as np
    import pyloudnorm as pyln
    import soundfile as sf

    y, sr = sf.read(str(wav), dtype="float64", always_2d=True)
    lufs = pyln.Meter(sr).integrated_loudness(y)
    # true peak: 4x oversampled peak
    from scipy.signal import resample_poly

    over = resample_poly(y, 4, 1, axis=0)
    tp = 20 * np.log10(np.abs(over).max() + 1e-12)
    return {"lufs": round(float(lufs), 2), "true_peak_db": round(float(tp), 2)}


def finish(pr: Project) -> dict:
    render_mp4 = pr.p("render", "render.mp4")
    if not render_mp4.exists():
        raise VBaseError("There is no final render yet.", "Run `vbase render <project>` first.", code="no_render")
    man = read_json(pr.p("assets", "manifest.json"))
    mix = pr.p("hf", "assets", man.get("mix") or man["voice"])
    master = pr.p("deliver", "master.wav")
    pr.p("deliver").mkdir(exist_ok=True)
    progress("Mastering to -14 LUFS / -1 dBTP")
    loudnorm_two_pass(mix, master)
    meas = measure_loudness(master)
    name = pr.config.get("name", "vbase")
    full = pr.p("deliver", f"{name}.mp4")
    phone = pr.p("deliver", f"{name}_phone.mp4")
    ffmpeg(["-i", str(render_mp4), "-i", str(master), "-map", "0:v:0", "-map", "1:a:0", "-c:v", "copy", "-c:a", "aac",
            "-b:a", "256k", "-ar", str(SR), "-shortest", "-movflags", "+faststart", str(full)], what="mux master")
    crf = 21
    for _ in range(4):
        ffmpeg(["-i", str(full), "-c:v", "libx264", "-preset", "slow", "-crf", str(crf), "-vf", "scale=1080:1920",
                "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", str(phone)], what="phone copy")
        if phone.stat().st_size < 30e6:
            break
        crf += 2
    shutil.copy2(pr.p("validate", "storyboard.json"), pr.p("deliver", "storyboard.json"))
    return {"video": str(full), "phone": str(phone), "phone_mb": round(phone.stat().st_size / 1e6, 2), "phone_crf": crf,
            "loudness": meas, "loudness_ok": abs(meas["lufs"] + 14) <= 1.0 and meas["true_peak_db"] <= -1.0}
