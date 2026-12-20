"""HyperFrames contract tests: tiny compositions that pin the renderer behaviour VBase relies on.
Run on every HyperFrames version bump (gotchas.md #85)."""
import json
import shutil

import pytest

from vbase.core import paths
from vbase.core.proc import hf


def _project(tmp_path, body_script: str, body: str = "") -> str:
    d = tmp_path / "p"
    d.mkdir()
    from vbase.compose.fonts import copy_fonts

    copy_fonts(d)
    kit = (paths.RECIPES / "_kit" / "kit.mjs").read_text()
    motion = kit[kit.index("export const MOTION = `") + len("export const MOTION = `"): kit.index("`;", kit.index("export const MOTION"))]
    motion = motion.replace("\\\\", "\\")
    (d / "index.html").write_text(f"""<!doctype html><html><head><meta charset="utf-8">
<script src="https://cdn.jsdelivr.net/npm/gsap@3.14.2/dist/gsap.min.js"></script>
<style>@font-face{{font-family:"Anton";src:url("assets/fonts/Anton-Regular.ttf")}}
html,body{{margin:0;width:1080px;height:1920px;background:#000;overflow:hidden}}
#n{{position:absolute;top:800px;width:1080px;text-align:center;font:200px "Anton";color:#fff}}</style></head><body>
<div id="root" data-composition-id="main" data-start="0" data-duration="3" data-width="1080" data-height="1920">
<div id="n" class="clip" data-start="0" data-duration="3" data-track-index="0">0</div>{body}</div>
<script>{motion}
var tl=gsap.timeline({{paused:true}});{body_script}window.__timelines["main"]=tl;</script></body></html>""")
    return str(d)


@pytest.mark.slow
def test_lint_clean_and_driver_is_seek_safe(tmp_path):
    d = _project(tmp_path, 'VB.countRoll(tl, document.getElementById("n"), 0.2, {to: 100, d: 1.0});')
    lint = hf(["lint", "--json"], cwd=tmp_path / "p", json_out=True, check=False)
    assert not [f for f in (lint.get("findings") or []) if f.get("severity") == "error"]
    el = tmp_path / "el.json"
    # jump straight to t=2.5 (after the roll): a seek, not a play
    hf(["snapshot", "--at", "2.5", "--no-end", "--output", str(tmp_path / "s"), "--elements", str(el)], cwd=tmp_path / "p", check=False)
    frames = json.loads(el.read_text())["frames"]
    texts = [e.get("label") for e in frames[0]["elements"] if e.get("kind") == "text"]
    assert "100" in texts, texts
