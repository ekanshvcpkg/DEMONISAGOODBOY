"""`vbase bench` (§7.2): ~60 s. Measures transcription speed, live-recipe render fps, WebGL/three.js and
(only with a GPU) an ACE-Step probe, then writes the machine tier (low | mid | high) to .platform.json.

The tier picks: Whisper model, live three.js vs the CSS-3D fallbacks, ACE-Step on/off, render workers.
"""
from __future__ import annotations

import json
import shutil
import time
from pathlib import Path

import numpy as np

from ..core import paths
from ..core.log import log, progress
from ..core.proc import hf


def _transcribe_speed() -> dict:
    """Seconds of audio per second of compute for small.en int8 on CPU (10 s of synthetic speech-like audio)."""
    try:
        from faster_whisper import WhisperModel

        sr = 16000
        t = np.arange(sr * 10) / sr
        y = (0.2 * np.sin(2 * np.pi * 180 * t) * (np.sin(2 * np.pi * 3 * t) > 0)).astype(np.float32)
        m = WhisperModel("small.en", device="cpu", compute_type="int8", download_root=str(paths.models_dir() / "whisper"))
        t0 = time.perf_counter()
        list(m.transcribe(y, language="en", beam_size=5)[0])
        dt = time.perf_counter() - t0
        return {"realtime_x": round(10 / max(dt, 1e-3), 2), "seconds": round(dt, 2)}
    except Exception as e:  # noqa: BLE001
        log.exception("transcribe bench failed")
        return {"realtime_x": None, "error": str(e)[:120]}


def _render_fps(webgl: bool) -> dict:
    d = paths.user_home() / "bench" / ("webgl" if webgl else "dom")
    shutil.rmtree(d, ignore_errors=True)
    d.mkdir(parents=True)
    if webgl:
        body = """<canvas id="c" width="1080" height="1920" class="clip" data-start="0" data-duration="2" data-track-index="0"></canvas>
<script>var gl=document.getElementById('c').getContext('webgl');window.__webgl=!!gl;
var tl=gsap.timeline({paused:true});var o={v:0};
tl.to(o,{v:1,duration:2,ease:'none',onUpdate:function(){if(gl){gl.clearColor(o.v,0.2,0.3,1);gl.clear(gl.COLOR_BUFFER_BIT);}}},0);
window.__timelines['main']=tl;</script>"""
    else:
        body = """<div id="b" class="clip" data-start="0" data-duration="2" data-track-index="0" style="position:absolute;left:100px;top:600px;width:880px;height:500px;border-radius:40px;background:linear-gradient(#333,#111);box-shadow:0 30px 80px #000"></div>
<script>var tl=gsap.timeline({paused:true});tl.fromTo('#b',{scale:.8,opacity:0},{scale:1,opacity:1,duration:2},0);window.__timelines['main']=tl;</script>"""
    (d / "index.html").write_text(f"""<!doctype html><html><head><meta charset="utf-8">
<script src="https://cdn.jsdelivr.net/npm/gsap@3.14.2/dist/gsap.min.js"></script>
<style>html,body{{margin:0;width:1080px;height:1920px;background:#000;overflow:hidden}}</style></head><body>
<div id="root" data-composition-id="main" data-start="0" data-duration="2" data-width="1080" data-height="1920">{body}</div></body></html>""")
    t0 = time.perf_counter()
    try:
        hf(["render", str(d), "-o", str(d / "out.mp4"), "--quality", "draft"], cwd=d, timeout=300)
        dt = time.perf_counter() - t0
        return {"fps": round(60 / dt, 1), "seconds": round(dt, 1), "ok": True}
    except Exception as e:  # noqa: BLE001
        return {"fps": 0.0, "ok": False, "error": str(e)[:120]}


def tier_from(ram_gb: float, gpu: str, cores: int, tx: float | None, dom_fps: float, webgl_ok: bool, webgl_fps: float) -> str:
    if gpu in ("cuda", "mps") and ram_gb >= 16 and (tx or 0) >= 4 and dom_fps >= 25 and webgl_ok and webgl_fps >= 20:
        return "high"
    if ram_gb >= 8 and cores >= 4 and (tx or 0) >= 1.5 and dom_fps >= 10:
        return "mid"
    return "low"


def settings_for(tier: str, gpu: str, cores: int, webgl_ok: bool) -> dict:
    return {
        "tier": tier,
        "whisper_model": {"low": "small.en", "mid": "medium.en", "high": "medium.en"}[tier],
        "live_3d": tier == "high" and webgl_ok,
        "ace_step": False,  # enabled only after its own probe: 60 s track < 3 min (high tier + GPU)
        "render_workers": {"low": 1, "mid": max(1, min(3, cores // 3)), "high": max(2, min(6, cores // 2))}[tier],
        "matte_device": "coreml" if gpu == "mps" else "cuda" if gpu == "cuda" else "cpu",
    }


def run(quick: bool = False, write: bool = True, force_tier: str | None = None) -> dict:
    from . import detect
    from .setup import write_platform

    info = detect.detect(paths.user_home())
    progress("Benchmark: transcription")
    tr = _transcribe_speed()
    progress("Benchmark: live recipe render")
    dom = _render_fps(False)
    progress("Benchmark: WebGL")
    gl = _render_fps(True)
    tier = force_tier or tier_from(info["ram_gb"], info["gpu"]["kind"], info["cpu"]["cores"], tr.get("realtime_x"),
                                    dom.get("fps", 0), gl.get("ok", False), gl.get("fps", 0))
    st = settings_for(tier, info["gpu"]["kind"], info["cpu"]["cores"], gl.get("ok", False))
    res = {"transcribe": tr, "dom_render": dom, "webgl_render": gl, **st,
           "ace_step_probe": "skipped (no GPU)" if info["gpu"]["kind"] == "none" else "PENDING (ACE-Step not installed in v1 build)"}
    if write:
        write_platform({"bench": res, **st, "benched_at": time.strftime("%Y-%m-%d %H:%M")})
    return res
