"""Captions sub-composition (§0, §12.3): 1-3 white words at a time, word by word; one emphasis word per sentence
in a huge condensed all-caps font; behind-head words go to a separate layer under the person matte.

Placement: centred in the chest band (y 950-1300) unless the look says otherwise; pushed below the chin when the
face would be covered; never below y 1470 (safe zone). Groups are absolutely positioned (never a flex column,
which reflows), each with a hard kill after its exit (HyperFrames captions rule).
"""
from __future__ import annotations

import html
import json

from ..core.media import FPS

def text_width(text: str, family: str, size: float) -> float:
    """Real advance width of `text` in px, measured with the actual font file (never estimated)."""
    from functools import lru_cache

    from PIL import ImageFont

    from ..core import paths
    from .fonts import families

    @lru_cache(maxsize=32)
    def font(fam: str):
        f = families().get(fam)
        return ImageFont.truetype(str(paths.FONTS / f["file"]), 200) if f else None

    ft = font(family)
    if ft is None:
        return len(text) * size * 0.6
    return ft.getlength(text) * size / 200.0


def fit_emphasis(word: str, family: str, base: float, max_w: float = 918) -> float:
    """Largest size <= base at which the word fits max_w (85% of the frame width, room for the slam)."""
    w = text_width(word, family, base)
    return round(base if w <= max_w else base * max_w / w, 1)


def fam(spec: str) -> tuple[str, int]:
    parts = spec.rsplit(" ", 1)
    if len(parts) == 2 and parts[1].isdigit():
        return parts[0], int(parts[1])
    return spec, 400


def caption_y(look: dict, face_chin_px: float | None) -> float:
    cap = look.get("captions", {})
    y = float(cap.get("y_center", 1120))
    size = float(cap.get("size_px", 78))
    if face_chin_px is not None:
        y = max(y, face_chin_px + 0.06 * 1920 + size / 2)
    return min(y, 1470 - size * 0.7)


def case(t: str, mode: str) -> str:
    return t.upper() if mode == "upper" else t.lower() if mode == "lower" else t


def build(sb: dict, look: dict, *, cid: str = "captions", face_chin_px: float | None = None,
          behind_ok: set[str] | None = None) -> tuple[str, list[dict]]:
    """Returns (captions scene html, behind-head word specs for the index layer)."""
    from .fonts import font_faces

    cap = look.get("captions", {})
    words = {w["id"]: w for w in sb["words"]}
    cfam, cw = fam(look["fonts"].get("caption", "Inter Tight 800"))
    efam, ew = fam(look["fonts"].get("emphasis", "Anton"))
    size = cap.get("size_px", 78)
    esize = cap.get("emphasis_size_px", 300)
    y = caption_y(look, face_chin_px)
    color = cap.get("color", "#FFFFFF")
    ecolor = cap.get("emphasis_color", color)
    accent = look["palette"]["accent"]
    behind_ok = behind_ok or set()
    D = sb["frames"] / FPS
    groups_html, script, behind = [], [], []
    for gi, g in enumerate(sb["captions"]):
        if g["hidden"]:
            continue
        t0, t1 = g["f0"] / FPS, g["f1"] / FPS
        gid = f"{cid}-g{gi}"
        if g.get("emphasis") and g.get("behind_head") and g["emphasis"] in behind_ok:
            w = words[g["emphasis"]]
            behind.append({"word": w["id"], "text": case(w["text"].strip(".,!?;:"), "upper"), "t0": t0, "t1": t1,
                           "size": fit_emphasis(w["text"], efam, esize * 1.15), "family": efam})
            continue
        if g.get("emphasis"):
            w = words[g["emphasis"]]
            txt = case(w["text"].strip(".,!?;:"), cap.get("emphasis_case", "upper"))
            fs = fit_emphasis(txt, efam, esize)
            # emphasis sits ABOVE the caption band, so the small captions never move (one fixed caption position)
            ey = max(240, y - size * 0.7 - fs * 0.95)
            groups_html.append(
                f'<div id="{gid}" class="vb-cap vb-emph" style="top:{ey:.0f}px;font-size:{fs}px">'
                f'<span id="{gid}-w0" style="color:{ecolor}">{html.escape(txt)}</span></div>')
            script.append(f'tl.fromTo("#{gid}", {{opacity:0, scale:1.3}}, {{opacity:1, scale:1, duration:0.16, ease:"power4.in"}}, {t0:.3f});')
            script.append(f'tl.fromTo("#{gid}-w0", {{y:0}}, {{y:7, duration:0.05, yoyo:true, repeat:1, ease:"none"}}, {t0 + 0.16:.3f});')
        else:
            spans = []
            for k, wid in enumerate(g["words"]):
                w = words[wid]
                spans.append(f'<span id="{gid}-w{k}">{html.escape(case(w["text"], cap.get("case", "lower")))}</span>')
            gy = y - size * 0.6  # fixed for the whole video
            groups_html.append(f'<div id="{gid}" class="vb-cap" style="top:{gy:.0f}px;font-size:{size}px">{" ".join(spans)}</div>')
            script.append(f'tl.set("#{gid}", {{opacity:1}}, {t0:.3f});')
            for k, wid in enumerate(g["words"]):
                wt = max(t0, words[wid]["f0"] / FPS)
                script.append(f'tl.fromTo("#{gid}-w{k}", {{opacity:0, scale:1.22, filter:"blur(12px)"}}, '
                              f'{{opacity:1, scale:1, filter:"blur(0px)", duration:0.14, ease:"power3.out"}}, {wt:.3f});')
        script.append(f'tl.to("#{gid}", {{opacity:0, duration:0.08, ease:"power2.in"}}, {max(t0, t1 - 0.08):.3f});')
        script.append(f'tl.set("#{gid}", {{opacity:0, visibility:"hidden"}}, {t1:.3f});')
    css = f"""
{font_faces([cfam, efam])}
#root{{position:absolute;inset:0;pointer-events:none;}}
#root .vb-cap{{position:absolute;left:0;width:1080px;text-align:center;opacity:0;white-space:nowrap;line-height:1.05;
  font-family:"{cfam}",sans-serif;font-weight:{cw};color:{color};
  text-shadow:0 0 26px rgba(0,0,0,.55),0 5px 20px rgba(0,0,0,.65);}}
#root .vb-cap span{{display:inline-block;}}
#root .vb-emph{{font-family:"{efam}",sans-serif;font-weight:{ew};line-height:.92;letter-spacing:.01em;
  text-shadow:0 0 40px rgba(0,0,0,.5),0 8px 34px rgba(0,0,0,.6);}}
"""
    _ = accent
    html_out = f"""<template>
<style>{css}</style>
<div id="root" data-composition-id="{cid}" data-width="1080" data-height="1920" data-duration="{D:.3f}">
{chr(10).join(groups_html)}
</div>
<script src="https://cdn.jsdelivr.net/npm/gsap@3.14.2/dist/gsap.min.js"></script>
<script>
(function(){{
var tl = gsap.timeline({{paused:true}});
{chr(10).join(script)}
window.__timelines["{cid}"] = tl;
}})();
</script>
</template>
"""
    return html_out, behind


def behind_layer(behind: list[dict], head_top_px: dict[str, float]) -> tuple[str, str, list[dict]]:
    """Markup + GSAP for behind-head words (index.html, inside the A-roll wrapper, under the matte).

    top = head_top - 0.57*S  (baseline ~0.15*S below the head top -> ~70% of each letter shows).
    """
    els, js, boxes = [], [], []
    for i, b in enumerate(behind):
        S = b["size"]
        ht = head_top_px.get(b["word"])
        if ht is None:
            continue
        top = ht - 0.57 * S
        top = max(220, top)
        eid = f"bh{i}"
        els.append(f'<div id="{eid}" class="clip vb-behind" data-start="{b["t0"]:.3f}" data-duration="{max(0.2, b["t1"] - b["t0"]):.3f}" '
                   f'data-track-index="3" data-layout-allow-overlap style="top:{top:.0f}px;font-size:{S}px;font-family:\'{b["family"]}\',sans-serif">'
                   f'<span id="{eid}-t">{html.escape(b["text"])}</span></div>')
        js.append(f'tl.fromTo("#{eid}-t", {{opacity:0, scale:1.25, filter:"blur(18px)"}}, {{opacity:1, scale:1, filter:"blur(0px)", duration:0.2, ease:"power3.out"}}, {b["t0"]:.3f});')
        boxes.append({"word": b["word"], "top": top, "size": S, "head_top": ht})
    return "\n".join(els), "\n".join(js), boxes


def debug_json(sb: dict) -> str:
    return json.dumps(sb["captions"][:5])
