"""Recipe tests and the gallery (§10.4).

`vbase recipes test [id...]`: each recipe x its 3 test_props x 2 looks is built into a small HyperFrames
project and checked: lint 0 errors, the scene mounts, snapshots are not blank, and every text box sits
inside the safe zone (measured by `snapshot --elements`, not guessed).
`vbase recipes gallery`: a labelled contact sheet (gallery.jpg) and a reel (gallery.mp4) of every recipe
and loop under 2 looks, for the owner review at the end of Phase 5.
"""
from __future__ import annotations

import json
import shutil
import time
from pathlib import Path

import numpy as np

from ..core import paths
from ..core.log import log, progress
from ..core.proc import ffmpeg, hf
from ..core.project import read_json, write_json
from ..compose.looks import load_look
from . import registry

TEST_LOOKS = ["redroom", "constellation"]
SAFE = read_json(paths.RULES / "safe_zones.json")["9:16"]


def index_html(cid: str, duration: float, bg: str, layout: str, extra_body: str = "") -> str:
    return f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<script src="https://cdn.jsdelivr.net/npm/gsap@3.14.2/dist/gsap.min.js"></script>
<style>html,body{{margin:0;width:1080px;height:1920px;overflow:hidden;background:{bg};}}
#stand-in{{position:absolute;inset:0;background:radial-gradient(60% 40% at 50% 40%,#3a3a40,#111114);}}</style></head>
<body>
<div id="root" data-composition-id="main" data-start="0" data-duration="{duration:.3f}" data-width="1080" data-height="1920">
  {'<div id="stand-in" data-layout-ignore></div>' if layout.startswith("AROLL") else ''}
  <div id="{cid}" data-composition-id="{cid}" data-composition-src="compositions/{cid}.html" data-start="0"
       data-duration="{duration:.3f}" data-track-index="1" data-track-kind="graphics" data-width="1080" data-height="1920"
       style="position:absolute;inset:0;z-index:5"></div>
  {extra_body}
</div>
<script>window.__timelines = window.__timelines || {{}}; window.__timelines["main"] = gsap.timeline({{paused:true}});</script>
</body></html>
"""


def copy_fonts(hf_dir: Path) -> None:
    dst = hf_dir / "assets" / "fonts"
    dst.mkdir(parents=True, exist_ok=True)
    for f in paths.FONTS.glob("*.ttf"):
        if not (dst / f.name).exists():
            shutil.copy2(f, dst / f.name)


def copy_runtime_files(recipe: dict, hf_dir: Path) -> list[str]:
    """recipe.json "runtime_files": plugin-relative paths copied to <project>/assets/vendor/<basename>."""
    out = []
    for rel in recipe.get("runtime_files", []) or []:
        src = paths.PLUGIN_ROOT / rel
        if src.exists():
            dst = hf_dir / "assets" / "vendor" / src.name
            dst.parent.mkdir(parents=True, exist_ok=True)
            if not dst.exists():
                shutil.copy2(src, dst)
            out.append(f"assets/vendor/{src.name}")
    return out


def make_case(rid: str, props: dict, look_id: str, out: Path, layout: str | None = None, duration: float | None = None) -> dict:
    r = registry.get(rid)
    look = load_look(look_id)
    layout = layout or r["layouts"][0]
    dmin, dmax = r["duration"]
    duration = duration or round(min(dmax, max(dmin, 2.5)), 2)
    cid = "t" + rid.replace(".", "_")
    filled, errs = registry.props_for(rid, props)
    if errs:
        return {"ok": False, "errors": [f"props: {e}" for e in errs]}
    hf_dir = out
    (hf_dir / "compositions").mkdir(parents=True, exist_ok=True)
    copy_fonts(hf_dir)
    copy_runtime_files(r, hf_dir)
    key = {}
    if r.get("key_moment_prop"):
        key[r["key_moment_prop"]] = round(duration * 0.3, 3)
    registry.build_scenes([{"recipe": rid, "cid": cid, "props": filled, "duration": duration, "layout": layout,
                            "style": look, "key": key, "loop": None, "seed": 7}], hf_dir)
    (hf_dir / "index.html").write_text(index_html(cid, duration, look["palette"]["bg"], layout), encoding="utf-8")
    (hf_dir / "hyperframes.json").write_text(json.dumps({"paths": {"assets": "assets"}}), encoding="utf-8")
    return {"ok": True, "dir": str(hf_dir), "cid": cid, "duration": duration, "layout": layout}


def check_case(case: dict, snap_times: list[float]) -> dict:
    d = Path(case["dir"])
    res = {"lint_errors": [], "safe_violations": [], "blank_frames": [], "snapshots": []}
    lint = hf(["lint", "--json"], cwd=d, json_out=True, check=False)
    for f in lint.get("findings", []) or lint.get("errors", []) or []:
        sev = f.get("severity", "error")
        if sev == "error":
            res["lint_errors"].append(f"{f.get('code') or f.get('rule')}: {f.get('message', '')[:160]}")
    snap_dir = d / "snaps"
    elements = d / "elements.json"
    hf(["snapshot", "--at", ",".join(f"{t:.2f}" for t in snap_times), "--no-end", "--output", str(snap_dir),
        "--elements", str(elements), "--json"], cwd=d, json_out=True, check=False, timeout=300)
    pngs = sorted(snap_dir.glob("*.png"))
    res["snapshots"] = [str(p) for p in pngs]
    from PIL import Image

    for p in pngs:
        a = np.asarray(Image.open(p).convert("L"), dtype=np.float32)
        if a.std() < 2.0:
            res["blank_frames"].append(p.name)
    if elements.exists():
        el = json.loads(elements.read_text())
        for fr in el.get("frames", []):
            for e in fr.get("elements", []):
                if e.get("kind") not in ("text", "textBlock", "text-block") and "text" not in str(e.get("kind", "")):
                    continue
                x0, y0, x1, y1 = e["box"]
                X0, Y0, X1, Y1 = x0 * 1080, y0 * 1920, x1 * 1080, y1 * 1920
                bad = []
                if Y0 < SAFE["top"] - 2:
                    bad.append(f"top {Y0:.0f}<{SAFE['top']}")
                if Y1 > SAFE["bottom_y"] + 2:
                    bad.append(f"bottom {Y1:.0f}>{SAFE['bottom_y']}")
                if X0 < SAFE["left"] - 2 or X1 > 1080 - SAFE["right"] + 2:
                    bad.append(f"sides {X0:.0f}-{X1:.0f}")
                if X1 > SAFE["right_rail"]["x_from"] + 2 and Y1 > SAFE["right_rail"]["y_from"]:
                    bad.append("right rail")
                if bad and (X1 - X0) > 4 and (Y1 - Y0) > 4:
                    res["safe_violations"].append(f"t={fr.get('time')} '{str(e.get('label',''))[:30]}' {', '.join(bad)}")
    res["ok"] = not res["lint_errors"] and not res["blank_frames"] and not res["safe_violations"] and bool(pngs)
    return res


def test(rids: list[str] | None, out_root: Path, looks: list[str] = TEST_LOOKS, max_props: int = 3) -> dict:
    rids = rids or sorted(registry.all_recipes())
    report = {"started": time.strftime("%Y-%m-%d %H:%M:%S"), "recipes": {}}
    for rid in rids:
        r = registry.get(rid)
        man_errs = registry.check_manifest(r)
        tp = json.loads((Path(r["_dir"]) / "test_props.json").read_text())[:max_props]
        cases = []
        plan = [(look, pi, props, r["layouts"][0]) for look in looks for pi, props in enumerate(tp)]
        # every extra layout the recipe declares is tested too (first props set, first look)
        plan += [(looks[0], 0, tp[0], lay) for lay in r["layouts"][1:]] if tp else []
        for look, pi, props, lay in plan:
                case_dir = out_root / rid / (f"{look}_{pi}" if lay == r["layouts"][0] else f"{look}_{pi}_{lay.lower()}")
                shutil.rmtree(case_dir, ignore_errors=True)
                t0 = time.perf_counter()
                try:
                    c = make_case(rid, props, look, case_dir, layout=lay)
                    if not c["ok"]:
                        cases.append({"look": look, "props": pi, "layout": lay, "ok": False, "errors": c["errors"]})
                        continue
                    d = c["duration"]
                    ts = [d * 0.15, d * 0.55, d * 0.92]
                    if r.get("key_moment_prop"):  # also catch the key moment itself (land - 0.2 s and land + 0.15 s)
                        ts += [max(0.05, d * 0.3 - 0.2), min(d - 0.05, d * 0.3 + 0.15)]
                    chk = check_case(c, sorted(ts))
                    cases.append({"look": look, "props": pi, "layout": lay, **chk, "seconds": round(time.perf_counter() - t0, 1)})
                except Exception as e:  # noqa: BLE001
                    log.exception("recipe test %s failed", rid)
                    cases.append({"look": look, "props": pi, "layout": lay, "ok": False, "errors": [str(e)[:300]]})
        ok = not man_errs and all(c.get("ok") for c in cases)
        report["recipes"][rid] = {"ok": ok, "manifest_errors": man_errs, "cases": cases}
        progress(f"{'PASS' if ok else 'FAIL'} {rid}")
    report["passed"] = sum(1 for v in report["recipes"].values() if v["ok"])
    report["total"] = len(report["recipes"])
    # merge into the library-wide report (per-recipe entries; parallel runs on different ids don't clobber each other)
    lib = read_json(out_root / "report.json", default={"recipes": {}})
    lib.setdefault("recipes", {}).update(report["recipes"])
    lib["passed"] = sum(1 for v in lib["recipes"].values() if v["ok"])
    lib["total"] = len(lib["recipes"])
    lib["updated"] = time.strftime("%Y-%m-%d %H:%M:%S")
    write_json(out_root / "report.json", lib)
    return report


def gallery(out_dir: Path, test_root: Path) -> dict:
    """Tile the middle snapshot of every recipe case (2 looks) into gallery.jpg, plus loops; reel into gallery.mp4."""
    from PIL import Image, ImageDraw, ImageFont

    out_dir.mkdir(parents=True, exist_ok=True)
    tiles = []
    for rid in sorted(registry.all_recipes()):
        for look in TEST_LOOKS:
            case = test_root / rid / f"{look}_0" / "snaps"
            pngs = sorted(case.glob("*.png"))
            if pngs:
                tiles.append((f"{rid} · {look}", pngs[len(pngs) // 2]))
    man = paths.LOOPS / "manifest.json"
    if man.exists():
        for l in json.loads(man.read_text())["loops"]:
            if l.get("status") != "rendered":
                continue
            for look in TEST_LOOKS:
                prev = paths.library_dir() / "loops" / "previews" / f"{l['id']}__{look}.png"
                if prev.exists():
                    tiles.append((f"{l['id']} · {look}", prev))
    if not tiles:
        return {"ok": False, "reason": "no snapshots; run `vbase recipes test` first"}
    tw, th, cols = 270, 480, 8
    rows = (len(tiles) + cols - 1) // cols
    sheet = Image.new("RGB", (cols * tw, rows * (th + 28)), (12, 12, 14))
    font_path = paths.FONTS / "Inter-Variable.ttf"
    font = ImageFont.truetype(str(font_path), 15) if font_path.exists() else ImageFont.load_default()
    frames_dir = out_dir / "_frames"
    shutil.rmtree(frames_dir, ignore_errors=True)
    frames_dir.mkdir()
    for i, (label, png) in enumerate(tiles):
        im = Image.open(png).convert("RGB")
        im.thumbnail((tw, th))
        x, y = (i % cols) * tw, (i // cols) * (th + 28)
        sheet.paste(im, (x, y + 28))
        ImageDraw.Draw(sheet).text((x + 6, y + 6), label[:38], fill=(230, 230, 230), font=font)
        big = Image.open(png).convert("RGB").resize((1080, 1920))
        ImageDraw.Draw(big).text((40, 1840), label, fill=(255, 255, 255), font=ImageFont.truetype(str(font_path), 40) if font_path.exists() else font)
        big.save(frames_dir / f"{i:04d}.jpg", quality=88)
    sheet.save(out_dir / "gallery.jpg", quality=88)
    ffmpeg(["-framerate", "1", "-i", str(frames_dir / "%04d.jpg"), "-vf", "fps=30,format=yuv420p", "-c:v", "libx264",
            "-crf", "20", str(out_dir / "gallery.mp4")], what="gallery reel")
    shutil.rmtree(frames_dir, ignore_errors=True)
    return {"ok": True, "tiles": len(tiles), "jpg": str(out_dir / "gallery.jpg"), "mp4": str(out_dir / "gallery.mp4")}
