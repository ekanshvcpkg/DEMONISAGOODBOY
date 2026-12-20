"""`vbase setup` (§7.2): detect -> check tools (print the exact install line, stop) -> Python env (uv) ->
models + libraries (checksummed, resumable) -> bench -> 5 s self-test render -> READY.

`vbase setup --check` changes nothing; `vbase update` re-reads the manifests and fetches only what changed.
"""
from __future__ import annotations

import json
import shutil
import subprocess
import sys
import time
from pathlib import Path

from ..core import paths
from ..core.errors import ToolMissing, VBaseError
from ..core.log import log, progress
from . import detect, downloads


def write_platform(info: dict) -> Path:
    f = paths.platform_file()
    f.parent.mkdir(parents=True, exist_ok=True)
    cur = {}
    if f.exists():
        try:
            cur = json.loads(f.read_text())
        except json.JSONDecodeError:
            cur = {}
    cur.update(info)
    f.write_text(json.dumps(cur, indent=2))
    return f


def commands_for(info: dict) -> dict:
    """The exact commands for this machine (recorded in .platform.json)."""
    os_kind = info["os"]["kind"]
    vbase = str(paths.PLUGIN_ROOT / "bin" / ("vbase.cmd" if os_kind == "windows" else "vbase"))
    return {"vbase": vbase, "python": str(paths.PLUGIN_ROOT / ".venv" / ("Scripts/python.exe" if os_kind == "windows" else "bin/python")),
            "node": shutil.which("node"), "ffmpeg": shutil.which("ffmpeg"), "hyperframes": str(paths.HF_BIN),
            "uv_sync": f"uv sync --project \"{paths.PLUGIN_ROOT}\"" + (" --extra align" if info["gpu"]["kind"] != "none" else ""),
            "torch_index": detect.torch_index(info["gpu"]["kind"])}


def prefetch(item: dict, tier: str) -> None:
    kind = item["prefetch"]
    md = paths.models_dir()
    if kind.startswith("faster_whisper:"):
        from faster_whisper import WhisperModel

        WhisperModel(kind.split(":", 1)[1], device="cpu", compute_type="int8", download_root=str(md / "whisper"))
    elif kind == "silero":
        from silero_vad import load_silero_vad

        load_silero_vad()
    elif kind == "hyperframes_remove_background":
        from PIL import Image

        from ..core.proc import hf

        tmp = md / "u2net"
        tmp.mkdir(parents=True, exist_ok=True)
        Image.new("RGB", (64, 64), (128, 128, 128)).save(tmp / "probe.png")
        hf(["remove-background", str(tmp / "probe.png"), "-o", str(tmp / "probe_out.png")], cwd=tmp, check=False, timeout=900)
    elif kind.startswith("whisperx_align"):
        import whisperx  # optional extra

        whisperx.load_align_model(language_code="en", device="cpu", model_dir=str(md / "align"))
    elif kind.startswith("speechbrain:"):
        from speechbrain.inference.speaker import EncoderClassifier  # optional extra

        EncoderClassifier.from_hparams(source=kind.split(":", 1)[1], savedir=str(md / "ecapa"))
    elif kind == "deepfilternet":
        from df.enhance import init_df  # optional extra

        init_df()


def ensure_python_env(info: dict) -> dict:
    py = paths.PLUGIN_ROOT / ".venv" / ("Scripts/python.exe" if info["os"]["kind"] == "windows" else "bin/python")
    if py.exists():
        return {"venv": str(py), "created": False}
    uv = shutil.which("uv")
    if not uv:
        raise ToolMissing("uv (the Python installer VBase uses) is missing.", f"Run: {detect.INSTALL[info['os']['kind']]['uv']}", code="uv_missing")
    progress("Creating the Python environment (uv, Python 3.11)")
    subprocess.run([uv, "sync", "--project", str(paths.PLUGIN_ROOT), "--python", "3.11"], check=True)
    return {"venv": str(py), "created": True}


def ensure_node_deps() -> None:
    if paths.HF_BIN.exists():
        return
    npm = shutil.which("npm")
    if not npm:
        raise ToolMissing("npm (comes with Node.js) is missing.", "Install Node.js 22+ and run `vbase setup` again.", code="npm_missing")
    progress("Installing the HyperFrames renderer (pinned)")
    subprocess.run([npm, "ci" if (paths.PLUGIN_ROOT / "package-lock.json").exists() else "install", "--no-audit", "--no-fund"],
                   cwd=paths.PLUGIN_ROOT, check=True, shell=sys.platform.startswith("win"))


def self_test() -> dict:
    """5 s render of a tiny composition: proves Chrome, fonts, GSAP and ffmpeg work end to end."""
    from ..core.proc import hf
    from ..core.media import probe
    from ..recipes.harness import copy_fonts

    d = paths.user_home() / "selftest"
    shutil.rmtree(d, ignore_errors=True)
    d.mkdir(parents=True)
    copy_fonts(d)
    (d / "index.html").write_text("""<!doctype html><html><head><meta charset="utf-8">
<script src="https://cdn.jsdelivr.net/npm/gsap@3.14.2/dist/gsap.min.js"></script>
<style>@font-face{font-family:"Anton";src:url("assets/fonts/Anton-Regular.ttf")}
html,body{margin:0;width:1080px;height:1920px;background:#0b0b0d;overflow:hidden}
#t{position:absolute;top:800px;width:1080px;text-align:center;font:300px "Anton";color:#f4f1ec}</style></head><body>
<div id="root" data-composition-id="main" data-start="0" data-duration="5" data-width="1080" data-height="1920">
<div id="t" class="clip" data-start="0" data-duration="5" data-track-index="0">READY</div></div>
<script>var tl=gsap.timeline({paused:true});tl.fromTo("#t",{opacity:0,scale:1.4},{opacity:1,scale:1,duration:.4},0.1);
window.__timelines["main"]=tl;</script></body></html>""", encoding="utf-8")
    t0 = time.perf_counter()
    hf(["render", str(d), "-o", str(d / "selftest.mp4"), "--quality", "draft"], cwd=d, timeout=600)
    p = probe(d / "selftest.mp4")
    ok = abs(p.duration - 5) < 0.2 and (p.width, p.height) == (1080, 1920)
    return {"ok": ok, "seconds": round(time.perf_counter() - t0, 1), "file": str(d / "selftest.mp4")}


def run(check_only: bool = False, skip_downloads: bool = False, tier: str | None = None) -> dict:
    home = paths.user_home()
    home.mkdir(parents=True, exist_ok=True)
    info = detect.detect(home)
    out = {"machine": {k: info[k] for k in ("os", "cpu", "ram_gb", "gpu", "disk_free_gb")}, "tools": info["tools"]}
    missing = [t for t in info["tools"] if not t["ok"]]
    if info["ram_gb"] and info["ram_gb"] < 8:
        out.setdefault("warnings", []).append(f"Only {info['ram_gb']} GB RAM; 8 GB is the minimum. Renders will be slow.")
    if info["disk_free_gb"] < 12:
        out.setdefault("warnings", []).append(f"Only {info['disk_free_gb']} GB free; VBase needs ~12 GB for models and libraries.")
    if missing:
        out["ok"] = False
        out["install"] = [f"{t['tool']} {t['need']}: {t['install']}" for t in missing]
        for line in out["install"]:
            print(f"✗ Missing {line}", file=sys.stderr)
        print("Install the above, then run `vbase setup` again.", file=sys.stderr)
        return out
    if check_only:
        out["ok"] = True
        out["installed"] = downloads.installed()
        return out
    out["python_env"] = ensure_python_env(info)
    ensure_node_deps()
    write_platform({"os": info["os"], "cpu": info["cpu"], "ram_gb": info["ram_gb"], "gpu": info["gpu"], "commands": commands_for(info)})
    from ..audio.sfx import ensure_pack

    ensure_pack()
    from .bench import run as bench

    b = bench(quick=True, write=True, force_tier=tier)
    out["bench"] = b
    if not skip_downloads:
        res = downloads.ensure(tier=b["tier"])
        for it in downloads.manifest()["items"]:
            if it["kind"] == "prefetch" and b["tier"] in it.get("tiers", ["low", "mid", "high"]):
                try:
                    progress(f"Preparing {it['id']}")
                    prefetch(it, b["tier"])
                    res["downloaded"].append(it["id"])
                except ImportError:
                    res["skipped"].append(f"{it['id']} (optional extra not installed)")
                except Exception as e:  # noqa: BLE001
                    log.exception("prefetch %s failed", it["id"])
                    if not it.get("optional"):
                        raise VBaseError(f"Could not prepare {it['id']}: {str(e)[:120]}", "Run `vbase setup` again.", code="prefetch_failed") from e
                    res["skipped"].append(f"{it['id']} ({str(e)[:60]})")
        out["downloads"] = res
    out["self_test"] = self_test()
    out["ok"] = out["self_test"]["ok"]
    if out["ok"]:
        print(f"READY · tier {b['tier']} · {info['cpu']['name']} · {info['ram_gb']} GB · GPU {info['gpu']['kind']}", file=sys.stderr)
    return out


def update() -> dict:
    """Re-read the manifests (plugin version, models, libraries) and download only what changed."""
    p = json.loads(paths.platform_file().read_text()) if paths.platform_file().exists() else {}
    res = downloads.ensure(tier=p.get("tier", "mid"))
    return {"ok": True, **res, "verify": downloads.verify()}
