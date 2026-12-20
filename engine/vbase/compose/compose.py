"""`vbase compose`: storyboard + built assets -> a HyperFrames project in <project>/hf/ (§17 compositor).

Stacking (z-index):
   0  #aroll-wrap (untimed wrapper; punch-ins, cut punches and push-ins are GSAP transforms on it)
        aroll <video> (graded, muted)  ->  behind-head words  ->  person matte <video> (AROLL_TEXT_BEHIND only)
  10  beat scenes (recipes / scene loops) on lane 1, back to back
  20  title card + CTA overlays on lane 2
  30  captions (one host, data-track-kind=captions) on lane 4
  99  safe-zone guide (only with --safe; never in a delivery render)
Audio: one <audio id="mix"> (voice+music+sfx mix); `vbase finish` replaces it with the mastered track.
"""
from __future__ import annotations

import json
from pathlib import Path

from ..core import paths
from ..core.media import FPS
from ..core.project import Project, read_json, write_json
from ..core.schemas import check
from . import captions as caps_mod
from .fonts import copy_fonts, font_faces
from .looks import load_look, with_accent

SAFE = read_json(paths.RULES / "safe_zones.json")["9:16"]
AROLL_VISIBLE = {"AROLL_FULL", "AROLL_PUNCHIN", "AROLL_TEXT_BEHIND", "AROLL_TOP_CARD", "AROLL_LOWER_LABEL"}


def safe_overlay() -> str:
    s = SAFE
    band = "position:absolute;background:rgba(255,0,0,.28);"
    return (f'<div id="safe-guide" data-layout-ignore style="position:absolute;inset:0;z-index:99;pointer-events:none">'
            f'<div style="{band}left:0;top:0;width:1080px;height:{s["top"]}px"></div>'
            f'<div style="{band}left:0;top:{s["bottom_y"]}px;width:1080px;height:{1920 - s["bottom_y"]}px"></div>'
            f'<div style="{band}left:0;top:{s["top"]}px;width:{s["left"]}px;height:{s["bottom_y"] - s["top"]}px"></div>'
            f'<div style="{band}left:{1080 - s["right"]}px;top:{s["top"]}px;width:{s["right"]}px;height:{s["bottom_y"] - s["top"]}px"></div>'
            f'<div style="{band}left:{s["right_rail"]["x_from"]}px;top:{s["right_rail"]["y_from"]}px;width:{1080 - s["right_rail"]["x_from"] - s["right"]}px;'
            f'height:{s["bottom_y"] - s["right_rail"]["y_from"]}px"></div></div>')


def loop_scene(cid: str, src: str, duration: float, scrim: float = 0.25) -> str:
    """A scene that is only a recoloured scene loop (+ a light scrim so captions read)."""
    return f"""<template>
<style>#root{{position:absolute;inset:0;overflow:hidden;background:#000;}}
#root video{{position:absolute;left:0;top:0;width:1080px;height:1920px;object-fit:cover;}}
#{cid}-scrim{{position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,{scrim}) 0%,rgba(0,0,0,0) 30%,rgba(0,0,0,0) 55%,rgba(0,0,0,{scrim + 0.2}) 100%);}}</style>
<div id="root" data-composition-id="{cid}" data-width="1080" data-height="1920" data-duration="{duration:.3f}">
<video id="{cid}-v" class="clip" data-start="0" data-duration="{duration:.3f}" src="assets/{src}" muted playsinline></video>
<div id="{cid}-scrim" data-layout-ignore></div>
</div>
<script src="https://cdn.jsdelivr.net/npm/gsap@3.14.2/dist/gsap.min.js"></script>
<script>(function(){{var tl=gsap.timeline({{paused:true}});
tl.fromTo("#{cid}-v",{{scale:1.0}},{{scale:1.07,duration:{duration:.3f},ease:"none"}},0);
window.__timelines["{cid}"]=tl;}})();</script>
</template>
"""


def aroll_motion(sb: dict, origin: tuple[float, float], punch_scale: float, cut_punch: float) -> list[str]:
    """GSAP lines for #aroll-wrap: base scale per beat, cut punch at every cut where the A-roll shows, push-ins,
    plus A-roll treatment recipes (aroll.*: punch / push / whip / freeze)."""
    from ..recipes import registry

    js = []
    beats = sb["beats"]
    prev_vis = None
    cut_frames = set(sb.get("cuts", []))
    for b in beats:
        t0, t1 = b["f0"] / FPS, b["f1"] / FPS
        vis = b["layout"] in AROLL_VISIBLE
        base = punch_scale if b["layout"] == "AROLL_PUNCHIN" else 1.0
        js.append(f'tl.set("#aroll-wrap",{{opacity:{1 if vis else 0}}},{t0:.3f});')  # full-cover beats hide the A-roll: a hard cut
        if not vis:
            prev_vis = False
            continue
        rec = registry.get(b["recipe"]) if b.get("recipe") and b["recipe"] in registry.all_recipes() else None
        tr = (rec or {}).get("treatment", {}).get("type") if rec and rec.get("kind") == "aroll" else None
        props = b.get("props") or {}
        origin_css = f"{origin[0]:.0f}px {origin[1]:.0f}px"
        js.append(f'tl.set("#aroll-wrap",{{transformOrigin:"{origin_css}"}},{t0:.3f});')
        if tr == "punch":
            base = min(float(props.get("scale", punch_scale)), punch_scale + 0.08)
        if tr == "zoom":
            fx, fy = float(props.get("focus_x", 0.5)) * 1080, float(props.get("focus_y", 0.5)) * 1920
            at = float((b.get("key") or {}).get("at", 0.25 * (t1 - t0)))
            z = float(props.get("scale", 1.6))
            js.append(f'tl.set("#aroll-wrap",{{transformOrigin:"{fx:.0f}px {fy:.0f}px", scale:1}},{t0:.3f});')
            js.append(f'tl.to("#aroll-wrap",{{scale:{z:.3f},duration:0.45,ease:"power3.inOut"}},{t0 + max(0.0, at - 0.2):.3f});')
            js.append(f'tl.to("#aroll-wrap",{{scale:{z * 1.03:.3f},duration:{max(0.2, t1 - t0 - at - 0.3):.3f},ease:"none"}},{t0 + at + 0.25:.3f});')
            prev_vis = True
            continue
        if tr == "push":
            js.append(f'tl.fromTo("#aroll-wrap",{{scale:{base:.3f}}},{{scale:{base * float(props.get("to", 1.07)):.3f},duration:{max(0.2, t1 - t0):.3f},ease:"none"}},{t0:.3f});')
        elif tr == "whip":
            d = -1 if props.get("direction", "left") == "left" else 1
            js.append(f'tl.set("#aroll-wrap",{{scale:{base:.3f},x:0}},{t0:.3f});')
            js.append(f'tl.to("#aroll-wrap",{{x:{d * 1100},duration:0.3,ease:"power2.in"}},{max(t0, t1 - 0.3):.3f});')
            js.append(f'tl.set("#aroll-wrap",{{x:0}},{t1:.3f});')
        elif b["layout"] == "AROLL_TEXT_BEHIND" or b.get("treatment") == "push_in_slow":
            js.append(f'tl.fromTo("#aroll-wrap",{{scale:{base:.3f}}},{{scale:{base * 1.06:.3f},duration:{max(0.2, t1 - t0):.3f},ease:"none"}},{t0:.3f});')
        else:
            js.append(f'tl.set("#aroll-wrap",{{scale:{base:.3f}}},{t0:.3f});')
        if prev_vis is False or b["layout"] == "AROLL_PUNCHIN":
            js.append(f'tl.fromTo("#aroll-wrap",{{scale:{base * cut_punch:.3f}}},{{scale:{base:.3f},duration:0.3,ease:"power2.out"}},{t0:.3f});')
        for c in sorted(cut_frames):
            if b["f0"] < c < b["f1"] and c - b["f0"] > 9 and b["layout"] != "AROLL_TEXT_BEHIND":
                js.append(f'tl.fromTo("#aroll-wrap",{{scale:{base * cut_punch:.3f}}},{{scale:{base:.3f},duration:0.3,ease:"power2.out"}},{c / FPS:.3f});')
        prev_vis = True
    return js


def compose(pr: Project, safe: bool = False, hf_dir: Path | None = None) -> dict:
    sb = read_json(pr.p("validate", "storyboard.json"))
    hf = hf_dir or pr.p("hf")
    man = read_json(hf / "manifest.json" if hf_dir else pr.p("assets", "manifest.json"))
    look = with_accent(load_look(man["look"], project_looks=pr.p("looks")), sb.get("accent_override"))
    if man.get("palette"):
        look["palette"] = man["palette"]  # the footage-derived palette chosen in the assets stage
    (hf / "compositions").mkdir(parents=True, exist_ok=True)
    copy_fonts(hf)
    _grain(hf / "assets" / "grain.png")
    D = sb["frames"] / FPS
    face = man.get("face", {})
    origin = face.get("origin", [540, 760])
    chin = face.get("chin_px")
    punch = man.get("punch_scale", 1.15)
    cut_punch = look.get("motion", {}).get("cut_punch", 1.05)

    cap_html, behind = caps_mod.build(sb, look, face_chin_px=chin, behind_ok=set(man.get("behind_ok", [])))
    (hf / "compositions" / "captions.html").write_text(cap_html, encoding="utf-8")
    behind_html, behind_js, behind_boxes = caps_mod.behind_layer(behind, man.get("head_top_px", {}))

    hosts = []
    for b in sb["beats"]:
        scene = man["scenes"].get(b["id"])
        if not scene:
            continue
        if scene.get("loop_only"):
            (hf / "compositions" / f"{b['id']}.html").write_text(
                loop_scene(b["id"], scene["loop_src"], (b["f1"] - b["f0"]) / FPS), encoding="utf-8")
        hosts.append(_host(b["id"], b["f0"] / FPS, (b["f1"] - b["f0"]) / FPS, lane=1, z=10))
    for key, lane in (("title", 2), ("cta", 2)):
        sc = man["scenes"].get(key)
        if sc:
            hosts.append(_host(key, sc["t0"], sc["dur"], lane=lane, z=20))
    hosts.append(_host("captions", 0, D, lane=4, z=30, kind="captions"))

    mattes = []
    for m in man.get("mattes", []):
        mattes.append(f'<video id="matte-{m["beat"]}" class="clip" data-start="{m["f0"] / FPS:.3f}" data-duration="{(m["f1"] - m["f0"]) / FPS:.3f}" '
                      f'data-track-index="5" src="assets/{m["src"]}" muted playsinline data-layout-allow-occlusion '
                      f'style="position:absolute;left:0;top:0;width:1080px;height:1920px;z-index:4"></video>')
    for fz in man.get("freezes", []):
        mattes.append(f'<img id="freeze-{fz["beat"]}" class="clip" data-start="{fz["t0"]:.3f}" data-duration="{fz["dur"]:.3f}" '
                      f'data-track-index="6" src="assets/{fz["src"]}" style="position:absolute;left:0;top:0;width:1080px;height:1920px;z-index:2">')
    audio_src = man.get("mix") or man.get("voice")
    motion = aroll_motion(sb, tuple(origin), punch, cut_punch)
    behind_fams = sorted({b["family"] for b in behind})
    html = f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=1080, height=1920">
<script src="https://cdn.jsdelivr.net/npm/gsap@3.14.2/dist/gsap.min.js"></script>
<style>
{font_faces(behind_fams)}
html,body{{margin:0;width:1080px;height:1920px;overflow:hidden;background:{look['palette']['bg']};}}
#stage-under{{position:absolute;inset:0;background:radial-gradient(70% 45% at 50% 42%, {_rgba(look['palette']['accent'], 0.22)}, rgba(0,0,0,0) 70%),
  radial-gradient(140% 90% at 50% 50%, {look['palette']['bg']} 40%, #000 100%);}}
#aroll-wrap{{position:absolute;left:0;top:0;width:1080px;height:1920px;transform-origin:{origin[0]:.0f}px {origin[1]:.0f}px;}}
#aroll{{position:absolute;left:0;top:0;width:1080px;height:1920px;object-fit:cover;z-index:1;}}
.vb-behind{{position:absolute;left:0;width:1080px;text-align:center;line-height:.9;color:#fff;z-index:3;white-space:nowrap;
  text-shadow:0 6px 30px rgba(0,0,0,.45);}}
.vb-behind span{{display:inline-block;}}
</style>
</head>
<body>
<div id="root" data-composition-id="main" data-start="0" data-duration="{D:.3f}" data-width="1080" data-height="1920">
{('<video id="stage-under" class="clip" data-start="0" data-duration="%.3f" data-track-index="7" src="assets/%s" muted playsinline data-layout-ignore style="position:absolute;left:0;top:0;width:1080px;height:1920px;object-fit:cover"></video>' % (D, man["backdrop"])) if man.get("backdrop") else '<div id="stage-under" data-layout-ignore></div>'}
<div id="aroll-wrap">
<video id="aroll" class="clip" data-start="0" data-duration="{D:.3f}" data-track-index="0" src="assets/{man['aroll']}" muted playsinline></video>
{behind_html}
{chr(10).join(mattes)}
</div>
{chr(10).join(hosts)}
{('<audio id="mix" class="clip" data-start="0" data-duration="%.3f" data-track-index="8" data-volume="1" src="assets/%s"></audio>' % (D, audio_src)) if audio_src else ''}
<div id="grain" data-layout-ignore style="position:absolute;left:-120px;top:-120px;width:1320px;height:2160px;z-index:95;pointer-events:none;
  opacity:.07;mix-blend-mode:overlay;background-image:url('assets/grain.png');background-size:330px 330px"></div>
{safe_overlay() if safe else ''}
</div>
<script>
window.__timelines = window.__timelines || {{}};
var tl = gsap.timeline({{paused:true}});
{chr(10).join(motion)}
{behind_js}
// film grain: a fixed noise tile jumping position 12x a second (seek-safe stepped tween), never static
tl.fromTo("#grain", {{x:0, y:0}}, {{x:-110, y:-90, duration:{D:.3f}, ease:"steps({max(1, int(D * 12))})"}}, 0);
window.__timelines["main"] = tl;
</script>
</body>
</html>
"""
    (hf / "index.html").write_text(html, encoding="utf-8")
    (hf / "hyperframes.json").write_text(json.dumps({"paths": {"blocks": "compositions", "assets": "assets"}}), encoding="utf-8")
    layout = {"behind_head": behind_boxes, "caption_y": caps_mod.caption_y(look, chin), "face": face, "safe": SAFE,
              "punch_scale": punch, "beats": [{k: b[k] for k in ("id", "layout", "f0", "f1")} for b in sb["beats"]]}
    write_json(hf / "layout.json", layout)
    return {"hf": str(hf), "duration": round(D, 3), "scenes": len(hosts), "mattes": len(mattes), "safe_guide": safe}


def _grain(dst: Path) -> None:
    if dst.exists():
        return
    import numpy as np
    from PIL import Image

    rng = np.random.default_rng(11)
    g = np.clip(128 + rng.normal(0, 46, (330, 330)), 0, 255).astype(np.uint8)
    Image.fromarray(g, "L").save(dst)


def _rgba(hex_: str, a: float) -> str:
    h = hex_.lstrip("#")
    return f"rgba({int(h[0:2], 16)},{int(h[2:4], 16)},{int(h[4:6], 16)},{a})"


def _host(cid: str, start: float, dur: float, lane: int, z: int, kind: str = "graphics") -> str:
    return (f'<div id="{cid}" data-composition-id="{cid}" data-composition-src="compositions/{cid}.html" '
            f'data-start="{start:.3f}" data-duration="{max(0.04, dur):.3f}" data-track-index="{lane}" data-track-kind="{kind}" '
            f'data-width="1080" data-height="1920" style="position:absolute;inset:0;z-index:{z}"></div>')
