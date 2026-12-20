"""Critic inputs (§14.2): one contact sheet per beat (start / middle / end) + a 4 fps hook strip, labelled,
at most ~24 images per round. Built from snapshots of the composed project (pre-render) or from the render.
Also writes critic/brief.json: style.json, each beat's purpose + spoken text + recipe. NOT the planner's reasoning.
"""
from __future__ import annotations

import shutil
from pathlib import Path

from ..core import paths
from ..core.media import FPS
from ..core.proc import ffmpeg, hf
from ..core.project import Project, read_json, write_json

MAX_IMAGES = 24


def _font(size):
    from PIL import ImageFont

    f = paths.FONTS / "Inter-Variable.ttf"
    return ImageFont.truetype(str(f), size) if f.exists() else ImageFont.load_default()


def _tile(images: list[Path], labels: list[str], dst: Path, title: str, w: int = 360) -> Path:
    from PIL import Image, ImageDraw

    h = int(w * 16 / 9)
    sheet = Image.new("RGB", (w * len(images), h + 70), (14, 14, 16))
    d = ImageDraw.Draw(sheet)
    d.text((10, 8), title[:120], fill=(240, 240, 240), font=_font(22))
    for i, (p, lab) in enumerate(zip(images, labels)):
        im = Image.open(p).convert("RGB").resize((w, h))
        sheet.paste(im, (i * w, 70))
        d.text((i * w + 8, 42), lab, fill=(200, 200, 200), font=_font(18))
    sheet.save(dst, quality=86)
    return dst


def build(pr: Project, round_no: int = 1, from_render: Path | None = None, only: list[str] | None = None) -> dict:
    sb = read_json(pr.p("validate", "storyboard.json"))
    out = pr.p("critic", f"round{round_no}")
    shutil.rmtree(out, ignore_errors=True)
    raw = out / "raw"
    raw.mkdir(parents=True)
    beats = [b for b in sb["beats"] if not only or b["id"] in only][: MAX_IMAGES - 1]
    times = []
    for b in beats:
        t0, t1 = b["f0"] / FPS, b["f1"] / FPS
        times += [min(t0 + 0.3, (t0 + t1) / 2 - 0.05), (t0 + t1) / 2, max(t0 + 0.35, t1 - 0.1)]
    hook = [round(i / 4, 2) for i in range(0, 12)]
    all_t = sorted(set(round(t, 2) for t in times + hook))
    frames: dict[float, Path] = {}
    if from_render:
        for t in all_t:
            p = raw / f"at-{t:.2f}.png"
            ffmpeg(["-ss", f"{t:.3f}", "-i", str(from_render), "-frames:v", "1", "-vf", "scale=540:960", str(p)], what="critic frame")
            frames[t] = p
    else:
        hf(["snapshot", "--at", ",".join(f"{t:.2f}" for t in all_t), "--no-end", "--keep", "--output", str(raw)],
           cwd=pr.p("hf"), check=False, timeout=900)
        for t in all_t:
            name = f"at-{('%.2f' % t).rstrip('0').rstrip('.')}s.png"
            p = raw / name
            if p.exists():
                frames[t] = p
    imgs = []
    for b in beats:
        t0, t1 = b["f0"] / FPS, b["f1"] / FPS
        ts = [round(t, 2) for t in (min(t0 + 0.3, (t0 + t1) / 2 - 0.05), (t0 + t1) / 2, max(t0 + 0.35, t1 - 0.1))]
        ps = [frames[t] for t in ts if t in frames]
        if len(ps) == 3:
            title = f"{b['id']} · {b['purpose']} · {b['layout']} · {b.get('recipe') or b.get('loop') or 'a-roll'} · \"{b.get('spoken', '')[:70]}\""
            imgs.append(str(_tile(ps, [f"start {ts[0]:.2f}s", f"mid {ts[1]:.2f}s", f"end {ts[2]:.2f}s"], out / f"{b['id']}.jpg", title)))
    hp = [frames[t] for t in hook if t in frames]
    if hp:
        imgs.append(str(_tile(hp, [f"{t:.2f}s" for t in hook if t in frames], out / "hook_strip.jpg", "HOOK 0-3 s at 4 fps", w=200)))
    look = read_json(pr.p("assets", "manifest.json")).get("look")
    from ..compose.looks import load_look

    brief = {"round": round_no, "style": load_look(look, project_looks=pr.p("looks")) if look else None,
             "beats": [{"id": b["id"], "purpose": b["purpose"], "layout": b["layout"], "recipe": b.get("recipe"),
                        "props": b.get("props"), "spoken": b.get("spoken"), "seconds": [round(b["f0"] / FPS, 2), round(b["f1"] / FPS, 2)]}
                       for b in beats],
             "measured": read_json(pr.p("critic", "measure.json"), default={}).get("failed", []),
             "images": imgs, "write_fixes_to": str(pr.p("critic", f"fixes_round{round_no}.json")),
             "schema": str(paths.SCHEMAS / "fixes.schema.json")}
    write_json(out / "brief.json", brief)
    return {"brief": str(out / "brief.json"), "images": len(imgs)}
