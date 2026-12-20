"""Scene-loop library (§4.2, §10.3).

Build time (vendor machine, time does not matter): each loop source in loops/sources/<group>/<name>.html is a
HyperFrames composition (WebGPU / WebGL / three.js / canvas). It is rendered at 1080x1920, made seamless by
crossfading its tail into its head, converted to neutral greyscale and encoded (H.264; VP9+alpha for overlays).
The manifest records sha256 + bytes; `vbase setup` downloads the rendered set with checksums.

Edit time (customer machine): `recolor()` maps luminance to the look's palette with a gradient-map LUT
(ffmpeg lut3d), loops it to the beat length, and the live recipe goes on top. One loop serves every look.
"""
from __future__ import annotations

import hashlib
import json
import shutil
from pathlib import Path

from ..core import paths
from ..core.log import log, progress
from ..core.media import FPS, probe
from ..core.proc import ffmpeg, hf
from ..core.project import write_json

MANIFEST = paths.LOOPS / "manifest.json"
SEAM_S = 1.0


def manifest() -> dict:
    return json.loads(MANIFEST.read_text())


def rendered_dir() -> Path:
    return paths.library_dir() / "loops"


def loop_file(loop_id: str) -> Path | None:
    m = next((l for l in manifest()["loops"] if l["id"] == loop_id), None)
    if not m:
        return None
    ext = "webm" if m.get("alpha") else "mp4"
    for base in (rendered_dir(), paths.LOOPS / "rendered"):
        f = base / f"{loop_id}.{ext}"
        if f.exists():
            return f
    return None


def _render_source(src: Path, raw: Path, duration: float, alpha: bool) -> None:
    proj = raw.parent / f"_proj_{src.stem}"
    shutil.rmtree(proj, ignore_errors=True)
    proj.mkdir(parents=True)
    shutil.copy2(src, proj / "index.html")
    assets = src.parent / "assets"
    if assets.exists():
        shutil.copytree(assets, proj / "assets", dirs_exist_ok=True)
    vendor = proj / "assets" / "vendor"
    vendor.mkdir(parents=True, exist_ok=True)
    for f in ("three.module.js", "three.core.js"):
        p = paths.NODE_MODULES / "three" / "build" / f
        if p.exists():
            shutil.copy2(p, vendor / f)
    args = ["render", str(proj), "-o", str(raw), "--quality", "high", "--fps", str(FPS)]
    if alpha:
        args += ["--format", "webm"]
    hf(args, cwd=proj, timeout=7200)
    shutil.rmtree(proj, ignore_errors=True)


def make_seamless(raw: Path, dst: Path, duration: float, alpha: bool) -> None:
    """Crossfade the last SEAM_S seconds into the first: output length = duration - SEAM_S, loops with no seam."""
    out_len = duration - SEAM_S
    grey = "format=gray,format=yuv420p" if not alpha else "format=yuva420p"
    fc = (f"[0:v]split[a][b];"
          f"[a]trim=start={SEAM_S}:end={duration},setpts=PTS-STARTPTS[body];"
          f"[b]trim=start=0:end={SEAM_S},setpts=PTS-STARTPTS[head];"
          f"[body]split[body1][body2];"
          f"[body1]trim=start=0:end={out_len - SEAM_S},setpts=PTS-STARTPTS[main];"
          f"[body2]trim=start={out_len - SEAM_S}:end={out_len},setpts=PTS-STARTPTS[tail];"
          f"[tail][head]blend=all_expr='A*(1-T/{SEAM_S})+B*(T/{SEAM_S})'[seam];"
          f"[main][seam]concat=n=2:v=1[cat];[cat]{grey}[v]")
    codec = ["-c:v", "libvpx-vp9", "-b:v", "0", "-crf", "32", "-pix_fmt", "yuva420p"] if alpha else \
            ["-c:v", "libx264", "-preset", "slow", "-crf", "20", "-pix_fmt", "yuv420p", "-g", str(FPS)]
    ffmpeg(["-i", str(raw), "-filter_complex", fc, "-map", "[v]", "-an", *codec, "-r", str(FPS), str(dst)], what="seamless loop")


def build(ids: list[str] | None = None, force: bool = False) -> dict:
    man = manifest()
    out_dir = rendered_dir()
    out_dir.mkdir(parents=True, exist_ok=True)
    tmp = out_dir / "_tmp"
    tmp.mkdir(exist_ok=True)
    done, failed = [], []
    for l in man["loops"]:
        if ids and l["id"] not in ids:
            continue
        src = paths.LOOPS / l["source"]
        if not src.exists():
            l["status"] = "pending"
            continue
        ext = "webm" if l.get("alpha") else "mp4"
        dst = out_dir / f"{l['id']}.{ext}"
        if dst.exists() and not force and l.get("sha256") == _sha(dst):
            done.append(l["id"])
            continue
        progress(f"Rendering loop {l['id']}")
        try:
            raw = tmp / f"{l['id']}_raw.{ext}"
            _render_source(src, raw, l["duration"] + SEAM_S, bool(l.get("alpha")))
            make_seamless(raw, dst, l["duration"] + SEAM_S, bool(l.get("alpha")))
            l.update(status="rendered", file=dst.name, sha256=_sha(dst), bytes=dst.stat().st_size,
                     **_stats(dst))
            done.append(l["id"])
            _preview(l["id"], dst)
        except Exception as e:  # noqa: BLE001
            log.exception("loop %s failed", l["id"])
            failed.append({"id": l["id"], "error": str(e)[:200]})
    shutil.rmtree(tmp, ignore_errors=True)
    write_json(MANIFEST, man)
    total = sum(l.get("bytes") or 0 for l in man["loops"])
    return {"rendered": len(done), "failed": failed, "total_mb": round(total / 1e6, 1),
            "pending": [l["id"] for l in man["loops"] if l.get("status") != "rendered"]}


def _sha(p: Path) -> str:
    h = hashlib.sha256()
    with open(p, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def _stats(p: Path) -> dict:
    """brightness (0-1), motion energy (mean abs frame diff, 0-1) and the darkest third (best text-safe area)."""
    import cv2
    import numpy as np

    cap = cv2.VideoCapture(str(p))
    lum, diffs, prev = [], [], None
    thirds = np.zeros(3)
    i = 0
    while True:
        ok, f = cap.read()
        if not ok:
            break
        if i % 6 == 0:
            g = cv2.cvtColor(cv2.resize(f, (108, 192)), cv2.COLOR_BGR2GRAY).astype(np.float32) / 255
            lum.append(g.mean())
            thirds += [g[:64].mean(), g[64:128].mean(), g[128:].mean()]
            if prev is not None:
                diffs.append(np.abs(g - prev).mean())
            prev = g
        i += 1
    cap.release()
    k = int(np.argmin(thirds))
    return {"brightness": round(float(np.mean(lum)), 3) if lum else None,
            "motion_energy": round(float(np.mean(diffs)) * 10, 3) if diffs else None,
            "text_safe": [[0, 0, 1, 0.34], [0, 0.33, 1, 0.67], [0, 0.66, 1, 1]][k]}


def _preview(loop_id: str, f: Path) -> None:
    from ..compose.looks import ensure_luts, load_look

    prev = rendered_dir() / "previews"
    prev.mkdir(exist_ok=True)
    for look_id in ("redroom", "constellation"):
        luts = ensure_luts(load_look(look_id), prev / "_luts")
        lut = luts["gmap"].replace("\\", "/").replace(":", "\\:")
        ffmpeg(["-ss", "2", "-i", str(f), "-vf", f"format=rgb24,lut3d=file='{lut}'", "-frames:v", "1",
                str(prev / f"{loop_id}__{look_id}.png")], what="loop preview")


def recolor(loop_id: str, gmap_lut: Path, duration: float, dst: Path, grade_lut: Path | None = None) -> Path:
    """Loop to `duration`, gradient-map to the look's palette. Falls back to a generated gradient field if the
    loop file is not installed (so a missing library never breaks a render; the manifest records it)."""
    src = loop_file(loop_id)
    lut = str(gmap_lut).replace("\\", "/").replace(":", "\\:")
    dst.parent.mkdir(parents=True, exist_ok=True)
    if src is None:
        # fallback: slow drifting gradient field (cheap lavfi source), then the same gradient map
        ffmpeg(["-f", "lavfi", "-i", f"gradients=s=540x960:r={FPS}:d={duration + 0.5:.2f}:c0=0x050505:c1=0x8a8a8a:c2=0x262626:"
                f"x0=0:y0=0:x1=540:y1=960:nb_colors=3:speed=0.012:seed=7",
                "-vf", f"scale=1080:1920:flags=bicubic,format=rgb24,lut3d=file='{lut}',format=yuv420p",
                "-t", f"{duration:.3f}", "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-g", str(FPS), str(dst)],
               what="fallback loop")
        return dst
    alpha = src.suffix == ".webm"
    vf = f"format=rgb24,lut3d=file='{lut}',format={'yuva420p' if alpha else 'yuv420p'}"
    codec = ["-c:v", "libvpx-vp9", "-b:v", "0", "-crf", "30"] if alpha else ["-c:v", "libx264", "-preset", "veryfast", "-crf", "18"]
    ffmpeg(["-stream_loop", "-1", "-i", str(src), "-vf", vf, "-t", f"{duration:.3f}", "-an", *codec, "-g", str(FPS),
            "-r", str(FPS), str(dst)], what="recolour loop")
    return dst


def verify() -> dict:
    bad, ok, missing = [], 0, []
    for l in manifest()["loops"]:
        f = loop_file(l["id"])
        if f is None:
            missing.append(l["id"])
            continue
        if l.get("sha256") and _sha(f) != l["sha256"]:
            bad.append(l["id"])
        else:
            ok += 1
    return {"ok": ok, "bad_checksum": bad, "missing": missing}
