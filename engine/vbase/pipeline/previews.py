"""Look previews (§8.3): 3 candidate looks x (hook mid, first B-roll mid, an emphasis word) -> a labelled 3x3
grid, plus one line per look. Stills only, no full render; budget <= 90 s total.
"""
from __future__ import annotations

import shutil
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from ..core import paths
from ..core.media import FPS
from ..core.proc import hf
from ..core.project import Project, read_json, write_json
from ..compose import assets as assets_mod
from ..compose import compose as compose_mod
from ..compose.looks import load_look


def sample_times(sb: dict) -> list[tuple[str, float]]:
    hook = sb["beats"][0]
    t_hook = (hook["f0"] + min(hook["f1"], hook["f0"] + 75)) / 2 / FPS
    cut = ("FULL_GRAPHIC", "FULL_BROLL", "BROLL_WITH_VOICE_CAPTIONS", "AROLL_TOP_CARD")
    # prefer a live-recipe beat (always available) over a loop-only beat (needs the downloaded loop library)
    br = next((b for b in sb["beats"] if b["layout"] in cut and b.get("recipe")), None) or \
        next((b for b in sb["beats"] if b["layout"] in cut), None)
    t_br = ((br["f0"] + br["f1"]) / 2 / FPS) if br else sb["frames"] / FPS * 0.4
    em = next((c for c in sb["captions"] if c.get("emphasis") and not c.get("hidden") and c["f0"] > hook["f1"]), None) or \
        next((c for c in sb["captions"] if c.get("emphasis") and not c.get("hidden")), None)
    t_em = (em["f0"] + 6) / FPS if em else sb["frames"] / FPS * 0.7
    return [("hook", round(t_hook, 2)), ("b-roll", round(t_br, 2)), ("emphasis", round(t_em, 2))]


def build(pr: Project, looks: list[str]) -> dict:
    t0 = time.perf_counter()
    sb = read_json(pr.p("validate", "storyboard.json"))
    times = sample_times(sb)
    root = pr.p("previews")
    out = {}

    def one(look_id: str):
        d = root / look_id
        shutil.rmtree(d, ignore_errors=True)
        (d / "assets").mkdir(parents=True)
        assets_mod.build(pr, look_id=look_id, hf_dir=d, preview=True)
        compose_mod.compose(pr, hf_dir=d)
        snap = d / "snaps"
        hf(["snapshot", "--at", ",".join(str(t) for _, t in times), "--no-end", "--keep", "--output", str(snap)], cwd=d,
           check=False, timeout=300)
        files = []
        for _, t in times:
            f = snap / f"at-{('%.2f' % t).rstrip('0').rstrip('.')}s.png"
            files.append(f if f.exists() else None)
        return look_id, files

    assets_mod.ensure_aroll(pr, sb, read_json(pr.p("analysis", "vup.json")))  # once, before the fan-out
    with ThreadPoolExecutor(max_workers=3) as ex:
        for look_id, files in ex.map(one, looks):
            out[look_id] = files
    grid = _grid(out, times, root / "grid.jpg")
    lines = {l: load_look(l, project_looks=pr.p("looks")).get("description", "") for l in looks}
    res = {"grid": str(grid), "looks": looks, "lines": lines, "times": times, "seconds": round(time.perf_counter() - t0, 1)}
    write_json(root / "previews.json", res)
    return res


def _grid(frames: dict, times, dst: Path) -> Path:
    from PIL import Image, ImageDraw, ImageFont

    w, h = 360, 640
    looks = list(frames)
    font = ImageFont.truetype(str(paths.FONTS / "Inter-Variable.ttf"), 24) if (paths.FONTS / "Inter-Variable.ttf").exists() else ImageFont.load_default()
    sheet = Image.new("RGB", (w * 3 + 200, h * len(looks) + 50), (12, 12, 14))
    d = ImageDraw.Draw(sheet)
    for j, (lab, t) in enumerate(times):
        d.text((200 + j * w + 10, 12), f"{lab} · {t:.1f}s", fill=(220, 220, 220), font=font)
    for i, l in enumerate(looks):
        d.text((12, 50 + i * h + h // 2 - 12), f"{i + 1}. {l}", fill=(240, 240, 240), font=font)
        for j, f in enumerate(frames[l]):
            if f:
                sheet.paste(Image.open(f).convert("RGB").resize((w, h)), (200 + j * w, 50 + i * h))
    sheet.save(dst, quality=88)
    return dst
