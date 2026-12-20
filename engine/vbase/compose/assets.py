"""`vbase assets`: everything the compositor needs, built mostly by code, in parallel where possible (§5 stage 4).

  A-roll assembled from the EDL and graded   -> hf/assets/aroll.mp4
  person matte for AROLL_TEXT_BEHIND beats    -> hf/assets/matte_<beat>.webm   (+ head tops for behind-head words)
  scene loops recoloured to the look          -> hf/assets/loops/<beat>__<loop>.mp4
  recipe scenes built from props              -> hf/compositions/<beat>.html, title.html, cta.html
  music fit + SFX + ducking + voice chain     -> hf/assets/mix.wav            (audio.mix)
"""
from __future__ import annotations

import hashlib
import json
import shutil
import threading
import zlib
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from ..core.log import log, progress
from ..core.media import FPS, count_frames
from ..core.project import Project, read_json, write_json
from ..cut.assemble import assemble
from ..loops import library
from ..recipes import registry
from . import aroll as aroll_mod
from . import matte as matte_mod
from .looks import apply_footage_palette, ensure_luts, footage_palette, load_look, with_accent


_AROLL_LOCK = threading.Lock()


def ensure_aroll(pr: Project, sb: dict, vup: dict) -> dict:
    """Assemble the clean A-roll once per EDL (cached by the segments' hash). Thread-safe: look previews build in
    parallel and must never write the shared file at the same time."""
    work = pr.p("assets")
    with _AROLL_LOCK:
        seg_key = hashlib.sha256(json.dumps(sb["segments"], sort_keys=True).encode()).hexdigest()[:16]
        cached = read_json(work / "aroll.key.json", default={}) if (work / "aroll.mp4").exists() else {}
        want = sum(x["src_f1"] - x["src_f0"] for x in sb["segments"])
        if cached.get("key") == seg_key and (work / "aroll_voice.wav").exists() and count_frames(work / "aroll.mp4") == want:
            return {"video": str(work / "aroll.mp4"), "voice": str(work / "aroll_voice.wav")}
        progress("Assembling the A-roll (frame-exact)")
        a = assemble(Path(vup["source"]["path"]), pr.p("work", "audio.wav"), sb["segments"], work)
        write_json(work / "aroll.key.json", {"key": seg_key})
        return a


def face_geometry(vup: dict, upscaled: bool, headroom: float) -> dict:
    summ = vup.get("face", {}).get("summary", {})
    if summ.get("found_ratio", 0) > 0.3:
        bx = summ["median_box"]
        origin = [(bx[0] + bx[2]) / 2 * 1080, (bx[1] + bx[3]) / 2 * 1920]
        chin = summ["eye_chin_median"][1] * 1920
        head_top = summ["head_top_median"] * 1920
    else:
        origin, chin, head_top = [540, 760], None, None
    punch = 1.10 if upscaled else min(1.22, 1.12 + 0.06 * max(0.0, headroom - 1.0))
    return {"origin": origin, "chin_px": chin, "head_top_px": head_top, "punch_scale": round(punch, 3),
            "found": summ.get("found_ratio", 0) > 0.3}


def build(pr: Project, *, with_audio: bool = True, look_id: str | None = None, hf_dir: Path | None = None,
          preview: bool = False) -> dict:
    """preview=True: low-res A-roll, no matte, no audio, into hf_dir (look previews, §8.3)."""
    sb = read_json(pr.p("validate", "storyboard.json"))
    vup = read_json(pr.p("analysis", "vup.json"))
    look_id = look_id or sb.get("look") or (sb.get("look_candidates") or ["redroom"])[0]
    look = load_look(look_id, project_looks=pr.p("looks"))
    if not sb.get("accent_override") and look.get("status") not in ("customer",):
        # colours come from the footage (an app's own brand colour, the room's light), never a fixed neon accent
        pal_f = pr.p("assets", "footage_palette.json")
        if pal_f.exists():
            fpal = read_json(pal_f)
        else:
            fpal = footage_palette(Path(vup["source"]["path"]), [s for s in vup.get("shots", []) if s["kind"] == "footage"])
            write_json(pal_f, fpal or {})
        look = apply_footage_palette(look, fpal or None)
    look = with_accent(look, sb.get("accent_override"))
    man_palette = look["palette"]
    hf = hf_dir or pr.p("hf")
    if preview:
        with_audio = False
    (hf / "assets" / "loops").mkdir(parents=True, exist_ok=True)
    (hf / "compositions").mkdir(parents=True, exist_ok=True)
    work = pr.p("assets")
    luts = ensure_luts(look, work / "luts")
    man: dict = {"look": look_id, "scenes": {}, "mattes": [], "behind_ok": [], "head_top_px": {}, "fallbacks": []}

    a = ensure_aroll(pr, sb, vup)
    graded = aroll_mod.grade(Path(a["video"]), Path(luts["grade"]), hf / "assets" / "aroll.mp4", look["grade"].get("vignette", 0),
                             preview=preview)
    man["aroll"] = graded.name
    man["palette"] = man_palette
    # blurred, darkened copy of the real footage: the backdrop of every full-screen beat (never a black canvas)
    backdrop = hf / "assets" / "aroll_backdrop.mp4"
    from ..core.proc import ffmpeg as _ff

    _ff(["-i", str(graded), "-vf", "scale=270:480,boxblur=6:2,scale=1080:1920,eq=brightness=-0.10:saturation=0.85,format=yuv420p",
         "-an", "-c:v", "libx264", "-preset", "ultrafast" if preview else "veryfast", "-crf", "24", "-g", str(FPS), "-bf", "0",
         str(backdrop)], what="footage backdrop")
    man["backdrop"] = backdrop.name
    shutil.copy2(a["voice"], hf / "assets" / "voice.wav")
    man["voice"] = "voice.wav"
    geo = face_geometry(vup, bool(vup["source"].get("upscaled")), float(vup["source"].get("punch_in_headroom", 1.0)))
    man["face"] = {k: geo[k] for k in ("origin", "chin_px", "head_top_px", "found")}
    man["punch_scale"] = geo["punch_scale"]

    def do_mattes():
        out = []
        for b in sb["beats"]:
            if not b.get("needs_matte") or preview:
                continue
            try:
                m = matte_mod.make(hf / "assets" / "aroll.mp4", b, sb["frames"], work)
                shutil.copy2(m["path"], hf / "assets" / Path(m["path"]).name)
                out.append({"beat": b["id"], "src": Path(m["path"]).name, "f0": m["f0"], "f1": m["f1"], "path": m["path"]})
            except Exception as e:  # noqa: BLE001
                log.exception("matte for %s failed", b["id"])
                man["fallbacks"].append(f"{b['id']}: no matte ({str(e)[:80]}); behind-head words shown in front")
        return out

    def do_loops():
        res = {}
        for b in sb["beats"]:
            loop = b.get("loop")
            r = registry.get(b["recipe"]) if b.get("recipe") else None
            if not loop and r and r.get("loop_bg") and b["layout"] in ("FULL_GRAPHIC", "FULL_BROLL") and library.loop_file(r["loop_bg"]):
                loop = r["loop_bg"]
            if not loop:
                if b["layout"] in ("FULL_GRAPHIC", "FULL_BROLL", "BROLL_WITH_VOICE_CAPTIONS"):
                    # the beat's own slice of the blurred footage sits behind the graphic (recipes switch to a scrim)
                    dst = hf / "assets" / "loops" / f"{b['id']}__backdrop.mp4"
                    _ff(["-i", str(backdrop), "-vf", f"select='between(n\\,{b['f0']}\\,{b['f1'] - 1})',setpts=N/{FPS}/TB",
                         "-an", "-c:v", "libx264", "-preset", "veryfast", "-crf", "24", "-g", str(FPS), str(dst)],
                        what="beat backdrop")
                    res[b["id"]] = f"loops/{dst.name}"
                continue
            dst = hf / "assets" / "loops" / f"{b['id']}__{loop.replace('.', '_')}.mp4"
            if library.loop_file(loop) is None:
                man["fallbacks"].append(f"{b['id']}: loop {loop} not installed; generated gradient field used")
            library.recolor(loop, Path(luts["gmap"]), (b["f1"] - b["f0"]) / FPS + 0.1, dst)
            res[b["id"]] = f"loops/{dst.name}"
        return res

    progress("Building mattes, loops and recipe scenes")
    with ThreadPoolExecutor(max_workers=3) as ex:
        fm = ex.submit(do_mattes)
        fl = ex.submit(do_loops)
        loops = fl.result()
        jobs = []
        for b in sb["beats"]:
            dur = (b["f1"] - b["f0"]) / FPS
            if b.get("recipe"):
                jobs.append({"recipe": b["recipe"], "cid": b["id"], "props": b.get("props") or {}, "duration": round(dur, 3),
                             "layout": b["layout"], "style": look, "key": b.get("key") or {},
                             "loop": {"src": loops[b["id"]]} if b["id"] in loops else None, "seed": zlib.crc32(b["id"].encode()) % 10000})
                man["scenes"][b["id"]] = {"recipe": b["recipe"]}
            elif b["id"] in loops:
                man["scenes"][b["id"]] = {"loop_only": True, "loop_src": loops[b["id"]]}
        for key, spec in (("title", sb.get("title_card")), ("cta", sb.get("cta"))):
            if spec and spec.get("recipe") in registry.all_recipes():
                dur = (spec["f1"] - spec["f0"]) / FPS
                jobs.append({"recipe": spec["recipe"], "cid": key, "props": registry.props_for(spec["recipe"], spec.get("props") or {})[0],
                             "duration": round(dur, 3), "layout": "AROLL_FULL", "style": look, "key": {}, "loop": None, "seed": 3})
                man["scenes"][key] = {"recipe": spec["recipe"], "t0": spec["f0"] / FPS, "dur": dur}
            elif spec:
                man["fallbacks"].append(f"{key}: recipe {spec.get('recipe')} not in the library yet; skipped")
        for j in jobs:
            r = registry.get(j["recipe"])
            from ..recipes.harness import copy_runtime_files

            copy_runtime_files(r, hf)
        if jobs:
            registry.build_scenes(jobs, hf)
        man["mattes"] = fm.result()

    # freezes (aroll.freeze_label): a still of the graded A-roll at the key word, shown until the beat ends
    man["freezes"] = []
    for b in sb["beats"]:
        if b.get("recipe") == "aroll.freeze_label":
            at = (b.get("key") or {}).get("at", 0.25 * (b["f1"] - b["f0"]) / FPS)
            t_abs = b["f0"] / FPS + at
            still = hf / "assets" / f"freeze_{b['id']}.jpg"
            from ..core.proc import ffmpeg as _ff

            _ff(["-ss", f"{t_abs:.3f}", "-i", str(hf / "assets" / "aroll.mp4"), "-frames:v", "1", "-q:v", "2", "-vf", "scale=1080:1920", str(still)],
                what="freeze still")
            man["freezes"].append({"beat": b["id"], "src": still.name, "t0": round(t_abs, 3), "dur": round(b["f1"] / FPS - t_abs, 3)})

    # head tops for behind-head words, measured on the matte over each word's own window
    words = {w["id"]: w for w in sb["words"]}
    for m in man["mattes"]:
        for c in sb["captions"]:
            wid = c.get("emphasis")
            if not (c.get("behind_head") and wid):
                continue
            if not (m["f0"] <= c["f0"] < m["f1"]):
                continue
            frames = [c["f0"], (c["f0"] + c["f1"]) // 2, max(c["f0"], c["f1"] - 1)]
            tops = [t for t in matte_mod.head_tops(Path(m["path"]), m["f0"], frames) if t is not None]
            if len(tops) >= 2 and (max(tops) - min(tops)) / 1920 <= 0.04:
                man["head_top_px"][wid] = min(tops)
                man["behind_ok"].append(wid)
            else:
                man["fallbacks"].append(f"{wid}: head moves >4% or no matte top; word placed in front")
    _ = words

    if with_audio:
        progress("Fitting music, placing SFX, mixing")
        try:
            from ..audio import mix

            mres = mix.build_mix(pr, sb, look, hf / "assets" / "voice.wav", hf / "assets" / "mix.wav")
            man["mix"] = "mix.wav"
            man["audio"] = mres
        except Exception as e:  # noqa: BLE001
            log.exception("audio mix failed")
            man["fallbacks"].append(f"audio: mix failed ({str(e)[:80]}); voice only")
    write_json(hf / "manifest.json" if preview else pr.p("assets", "manifest.json"), man)
    return {"look": look_id, "scenes": len(man["scenes"]), "mattes": len(man["mattes"]), "loops": len(loops),
            "fallbacks": man["fallbacks"]}
