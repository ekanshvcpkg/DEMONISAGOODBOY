"""Intake (§7.1 stop 1): every input is checked as it arrives — format, length, resolution, audio quality —
and a problem is reported straight away with a fix. `vbase new` creates the project from the checked inputs.
"""
from __future__ import annotations

import shutil
from pathlib import Path

from ..core import paths
from ..core.errors import InputError
from ..core.media import probe
from ..core.project import Project, hash_files, now_iso, write_json
from ..core.schemas import check

VIDEO_EXT = {".mp4", ".mov", ".m4v", ".mkv", ".webm", ".avi"}
IMAGE_EXT = {".png", ".jpg", ".jpeg", ".webp"}


def check_file(path: Path, kind: str = "video") -> dict:
    """Check one input. Returns {ok, problems[], warnings[], facts{}}; problems block, warnings only inform."""
    path = Path(path).expanduser()
    res = {"file": str(path), "kind": kind, "ok": True, "problems": [], "warnings": [], "facts": {}}
    if kind == "ref" and str(path).startswith(("http://", "https://")):
        if "instagram.com" in str(path):
            res["problems"].append("Instagram links can't be downloaded in v1. Save the reel to your computer and give the file instead.")
        res["ok"] = not res["problems"]
        res["facts"]["url"] = str(path)
        return res
    if not path.exists():
        res["ok"] = False
        res["problems"].append(f"File not found: {path}. Check the path (drag the file into the terminal to paste it).")
        return res
    ext = path.suffix.lower()
    if kind == "image":
        if ext not in IMAGE_EXT:
            res["problems"].append(f"{path.name} is not a PNG/JPG/WebP image.")
        else:
            from PIL import Image

            with Image.open(path) as im:
                res["facts"] = {"width": im.width, "height": im.height}
                if min(im.size) < 300:
                    res["warnings"].append(f"{path.name} is small ({im.width}x{im.height}); it will look soft on screen.")
        res["ok"] = not res["problems"]
        return res
    if ext not in VIDEO_EXT:
        res["ok"] = False
        res["problems"].append(f"{path.name} is not a video file VBase reads (mp4, mov, mkv, webm).")
        return res
    try:
        p = probe(path)
    except Exception:  # noqa: BLE001
        res["ok"] = False
        res["problems"].append(f"{path.name} could not be read. Re-export it as MP4 (H.264) and try again.")
        return res
    dw, dh = p.display_size
    res["facts"] = {"duration": round(p.duration, 2), "width": dw, "height": dh, "fps": round(p.fps, 2), "vcodec": p.vcodec,
                    "has_audio": p.has_audio, "acodec": p.acodec, "sample_rate": p.sample_rate, "audio_bitrate": p.audio_bitrate}
    if kind == "video":
        if not p.has_audio:
            res["problems"].append("This video has no sound. VBase edits talking videos; record with the microphone on.")
        if p.duration < 8:
            res["problems"].append(f"The video is only {p.duration:.1f} s. Give at least 10 s of talking.")
        if p.duration > 150:
            res["problems"].append(f"The video is {p.duration:.0f} s. VBase makes shorts from up to ~2 minutes of talking; trim it first.")
        elif p.duration > 75:
            res["warnings"].append(f"The video is {p.duration:.0f} s; the short will be cut to about a minute.")
        if min(dw, dh) < 720:
            res["warnings"].append(f"The picture is {dw}x{dh}. Under 1080p it will look soft, and punch-ins are limited.")
        if dw > dh:
            res["warnings"].append("The video is horizontal. VBase will crop a vertical frame that follows your face; film vertically for best results.")
        if p.sample_rate and p.sample_rate < 22050 or (p.audio_bitrate and p.audio_bitrate < 64000):
            res["warnings"].append("The sound looks compressed (low sample rate or bitrate), like a file sent through WhatsApp. "
                                   "Send the original file from the phone or camera.")
        try:
            res["facts"]["audio_quality"] = _quick_audio(path)
            res["warnings"] += res["facts"]["audio_quality"].pop("warnings", [])
        except Exception:  # noqa: BLE001
            pass
    if kind == "ref" and p.duration > 180:
        res["warnings"].append("The reference is long; VBase studies the first 3 minutes.")
    res["warnings"] = list(dict.fromkeys(res["warnings"]))
    res["ok"] = not res["problems"]
    return res


def _quick_audio(path: Path) -> dict:
    import tempfile

    from ..analyze.audio_quality import measure
    from ..analyze.speech import energy_vad
    from ..core.media import extract_wav, load_wav

    with tempfile.TemporaryDirectory() as d:
        wav = Path(d) / "a.wav"
        extract_wav(path, wav)
        y, sr = load_wav(wav, sr=16000)
        sp = energy_vad(y, sr)
        return measure(wav, sp, {"sample_rate": probe(path).sample_rate, "audio_bitrate": probe(path).audio_bitrate})


def new_project(name: str, videos: list[str], *, mode: str, ref: str | None, describe: str | None, cta: str,
                cta_text: str | None = None, handle: str | None = None, qr_url: str | None = None, logo: str | None = None,
                profile: str | None = None, screenshots: list[str] | None = None, force: bool = False) -> dict:
    root = Path(name)
    if not root.is_absolute() and len(root.parts) == 1:
        root = paths.default_projects_dir() / name
    pr = Project(root)
    if pr.exists and not force:
        raise InputError(f"A project already exists at {pr.root}.", "Use another name, or add --force to start it over.", code="project_exists")
    if mode == "match" and not ref:
        raise InputError("Match mode needs a reference video.", "Add --ref <file or YouTube link>.", code="ref_missing")
    if mode == "describe" and not describe:
        raise InputError("Describe mode needs your description of the edit.", 'Add --describe "<how you want it>".', code="describe_missing")
    if cta == "qr" and not qr_url:
        raise InputError("A QR call-to-action needs the link it should open.", "Add --qr-url https://...", code="qr_url_missing")
    checks = [check_file(Path(v), "video") for v in videos]
    for img in [x for x in (logo, profile, *(screenshots or [])) if x]:
        checks.append(check_file(Path(img), "image"))
    if ref:
        checks.append(check_file(Path(ref) if not ref.startswith("http") else ref, "ref"))  # type: ignore[arg-type]
    problems = [p for c in checks for p in c["problems"]]
    if problems:
        raise InputError(problems[0], "Fix the file and run `vbase new` again." if len(problems) == 1 else f"{len(problems)} problems; see the JSON output.",
                         code="bad_input")
    if pr.root.exists() and force:
        shutil.rmtree(pr.root)
    pr.ensure()
    vids = []
    for v in videos:
        src = Path(v).expanduser().resolve()
        dst = pr.p("inputs", src.name)
        try:
            dst.symlink_to(src)
        except OSError:
            shutil.copy2(src, dst)  # Windows without symlink rights
        vids.append(str(dst))
    cfg = {"name": pr.root.name, "created": now_iso(), "videos": vids,
           "images": {"logo": logo, "profile": profile, "screenshots": screenshots or [], "qr_target": qr_url},
           "mode": mode, "ref": ref, "describe": describe,
           "cta": {"type": cta, "text": cta_text, "handle": handle, "url": qr_url}, "aspect": "9:16",
           "intake_report": {"checks": checks}, "input_hash": hash_files([Path(v) for v in vids])}
    check("project", cfg, "project.json")
    pr.save_config(cfg)
    pr.set_state(stage="intake", progress=0.02, needs_input=None, message="Inputs checked")
    pr.event("intake", warnings=[w for c in checks for w in c["warnings"]])
    return {"project": str(pr.root), "warnings": [w for c in checks for w in c["warnings"]], "checks": checks}
