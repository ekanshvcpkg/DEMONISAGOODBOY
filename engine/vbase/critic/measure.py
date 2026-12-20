"""`vbase critic-measure` (§14.1): pass/fail with numbers. Timeline from storyboard.json (exact), layout from
the compositor's real element boxes (`hyperframes snapshot --elements`), post-render checks from the rendered file.
"""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np

from ..core import paths
from ..core.log import log, progress
from ..core.media import FPS
from ..core.proc import hf
from ..core.project import Project, read_json, write_json

R = lambda: read_json(paths.RULES / "timing_rules.json")  # noqa: E731
SAFE = read_json(paths.RULES / "safe_zones.json")["9:16"]


def _chk(name, ok, value, target, beat=None):
    return {"check": name, "ok": bool(ok), "value": value, "target": target, **({"beat": beat} if beat else {})}


def timeline(sb: dict) -> list[dict]:
    r, m = R(), sb["metrics"]
    out = [
        _chk("first_word_s", m["first_word_s"] is not None and m["first_word_s"] <= r["first_word_max_s"], m["first_word_s"], f"<= {r['first_word_max_s']}"),
        _chk("title_card_in_s", m["title_card_in_s"] is not None and m["title_card_in_s"] <= r["title_card_by_s"], m["title_card_in_s"], f"<= {r['title_card_by_s']}"),
        _chk("first_cutaway_s", m["first_cutaway_s"] is not None and m["first_cutaway_s"] <= r["first_cutaway_max_s"], m["first_cutaway_s"], f"<= {r['first_cutaway_max_s']}"),
        _chk("max_static_gap_s", m["max_static_gap_s"] is not None and m["max_static_gap_s"] <= r["max_static_gap_s"] + 0.05, m["max_static_gap_s"], f"<= {r['max_static_gap_s']}"),
        _chk("wpm", r["wpm_accept"][0] <= m["wpm"] <= r["wpm_accept"][1], m["wpm"], f"{r['wpm_accept'][0]}-{r['wpm_accept'][1]}"),
        _chk("caption_words", 1 <= m["caption_words_max"] <= r["caption_words"][1], m["caption_words_max"], f"1-{r['caption_words'][1]}"),
        _chk("emphasis_per_sentence", m["emphasis_rate"] >= 0.99, m["emphasis_rate"], "1 per sentence"),
        _chk("text_cards", m["text_cards"] <= r["max_text_cards"], m["text_cards"], f"<= {r['max_text_cards']}"),
        _chk("no_split", "SPLIT" not in m["layouts"], m["layouts"].get("SPLIT", 0), "0 unless enabled"),
    ]
    # long pauses: gaps between consecutive kept words > 0.4 s
    w = sb["words"]
    long = sum(1 for a, b in zip(w, w[1:]) if (b["f0"] - a["f1"]) / FPS > r["long_pause_s"])
    out.append(_chk("long_pauses", long <= r["max_long_pauses"], long, f"<= {r['max_long_pauses']}"))
    return out


def layout(pr: Project, sb: dict) -> tuple[list[dict], dict]:
    """Snapshot the composed project at caption + beat midpoints with --elements; check boxes vs safe zone and face."""
    times = sorted({round((b["f0"] + b["f1"]) / 2 / FPS, 2) for b in sb["beats"]} |
                   {round((c["f0"] + min(c["f1"], c["f0"] + 12)) / 2 / FPS, 2) for c in sb["captions"][::2] if not c["hidden"]})
    times = [t for t in times if t < sb["frames"] / FPS - 0.05][:40]
    snap = pr.p("critic", "layout_snaps")
    el_file = pr.p("critic", "elements.json")
    hf(["snapshot", "--at", ",".join(f"{t:.2f}" for t in times), "--no-end", "--output", str(snap), "--elements", str(el_file)],
       cwd=pr.p("hf"), check=False, timeout=900)
    out = []
    if not el_file.exists():
        return [_chk("layout_measured", False, "no elements.json", "snapshot --elements")], {}
    el = json.loads(el_file.read_text())
    vup = read_json(pr.p("analysis", "vup.json"))
    lay = read_json(pr.p("hf", "layout.json"))
    from ..compose.aroll import out_to_src_time
    from ..analyze.face import window as face_window

    outside, over_face = [], []
    for fr in el.get("frames", []):
        t = fr["time"]
        f = int(t * FPS)
        beat = next((b for b in sb["beats"] if b["f0"] <= f < b["f1"]), None)
        fw = None
        if beat and beat["layout"] in ("AROLL_FULL", "AROLL_PUNCHIN", "AROLL_TEXT_BEHIND", "AROLL_TOP_CARD", "AROLL_LOWER_LABEL"):
            st = out_to_src_time(sb["segments"], f)
            fw = face_window(vup.get("face", {}).get("track", []), st - 0.15, st + 0.15)
        for e in fr.get("elements", []):
            if e.get("kind") != "text":
                continue
            x0, y0, x1, y1 = e["box"]
            X0, Y0, X1, Y1 = x0 * 1080, y0 * 1920, x1 * 1080, y1 * 1920
            if (X1 - X0) < 6 or (Y1 - Y0) < 6:
                continue
            bad = Y0 < SAFE["top"] - 4 or Y1 > SAFE["bottom_y"] + 4 or X0 < SAFE["left"] - 4 or X1 > 1080 - SAFE["right"] + 4 or \
                (X1 > SAFE["right_rail"]["x_from"] + 4 and Y1 > SAFE["right_rail"]["y_from"])
            if bad:
                outside.append({"t": t, "text": str(e.get("label", ""))[:30], "box": [round(X0), round(Y0), round(X1), round(Y1)]})
            if fw and not str(e.get("selector", "")).startswith("#bh"):
                m = SAFE["face_margin"]
                fx0, fy0, fx1, fy1 = fw["box"][0] - m, fw["eye_chin"][0] - m, fw["box"][2] + m, fw["eye_chin"][1] + m
                # punch-in scales the face about the wrap origin
                sc = lay.get("punch_scale", 1.0) if beat["layout"] == "AROLL_PUNCHIN" else 1.0
                ox, oy = lay["face"]["origin"][0] / 1080, lay["face"]["origin"][1] / 1920
                fx0, fx1 = ox + (fx0 - ox) * sc, ox + (fx1 - ox) * sc
                fy0, fy1 = oy + (fy0 - oy) * sc, oy + (fy1 - oy) * sc
                ix = max(0, min(x1, fx1) - max(x0, fx0))
                iy = max(0, min(y1, fy1) - max(y0, fy0))
                if ix * iy > 0.15 * (x1 - x0) * (y1 - y0):
                    over_face.append({"t": t, "text": str(e.get("label", ""))[:30], "beat": beat["id"]})
    # Persistence: an entrance in flight (a slam from scale 1.9) is not a layout fault. Re-measure each finding
    # 0.35 s later; only findings that persist count (same rule as `hyperframes check`).
    if outside or over_face:
        later = sorted({round(x["t"] + 0.35, 2) for x in outside + over_face})
        el2 = pr.p("critic", "elements_persist.json")
        hf(["snapshot", "--at", ",".join(f"{t:.2f}" for t in later), "--no-end", "--output", str(pr.p("critic", "persist_snaps")),
            "--elements", str(el2)], cwd=pr.p("hf"), check=False, timeout=600)
        still = {}
        if el2.exists():
            for fr in json.loads(el2.read_text()).get("frames", []):
                still[round(fr["time"] - 0.35, 2)] = {str(e.get("label", ""))[:30]: e["box"] for e in fr.get("elements", []) if e.get("kind") == "text"}

        def persists(f, face=False):
            box = still.get(round(f["t"], 2), {}).get(f["text"])
            if box is None:
                return False
            X0, Y0, X1, Y1 = box[0] * 1080, box[1] * 1920, box[2] * 1080, box[3] * 1920
            if face:
                return True  # re-checked conservatively: a text still on screen near the face counts
            return Y0 < SAFE["top"] - 4 or Y1 > SAFE["bottom_y"] + 4 or X0 < SAFE["left"] - 4 or X1 > 1080 - SAFE["right"] + 4 or \
                (X1 > SAFE["right_rail"]["x_from"] + 4 and Y1 > SAFE["right_rail"]["y_from"])

        transient = [f for f in outside if not persists(f)] + [f for f in over_face if not persists(f, True)]
        outside = [f for f in outside if persists(f)]
        over_face = [f for f in over_face if persists(f, True)]
    else:
        transient = []
    out.append(_chk("text_inside_safe_zone", not outside, len(outside), "0 outside (persisting)"))
    out.append(_chk("text_off_face", not over_face, len(over_face), "0 over the eye-chin band"))
    vis = []
    for b in lay.get("behind_head", []):
        S, top, ht = b["size"], b["top"], b["head_top"]
        cap_top, cap_bot = top + 0.1 * S, top + 0.82 * S
        frac = max(0.0, min(1.0, (ht - cap_top) / max(1, cap_bot - cap_top)))
        vis.append(round(frac, 2))
    if vis:
        out.append(_chk("behind_head_visible", min(vis) >= R()["behind_head_min_visible"] - 0.05, min(vis), ">= 0.70"))
    return out, {"outside": outside, "over_face": over_face, "transient_ignored": transient, "behind_visible": vis, "snap_dir": str(snap)}


def hf_audit(pr: Project) -> tuple[list[dict], dict]:
    """HyperFrames' own browser audit, gated (owner review: collisions, clipped headlines and frozen holds made the
    first real edit look machine-made). Persisting findings only (single-sample entrances are info in `check`)."""
    rep = hf(["check", "--json", "--no-contrast", "--samples", "24"], cwd=pr.p("hf"), json_out=True, check=False, timeout=1200)

    def find(section, codes, sev=("error", "warning")):
        items = ((rep.get(section) or {}).get("findings") or [])
        return [{"code": f.get("code"), "t": f.get("time") or f.get("sampleTime"), "text": str(f.get("message", ""))[:120],
                 "selector": f.get("selector")} for f in items if f.get("code") in codes and f.get("severity") in sev]

    # collisions that read as mistakes: two text blocks overlapping, or a caption hidden under a card/label.
    # (Occlusion inside one recipe — a card deck, a decorative echo — is that recipe's design, tested in its harness.)
    collide = [f for f in find("layout", {"content_overlap"}, ("error",))
               if not str(f.get("selector") or "").startswith(("#bh", "#matte"))]
    collide += [f for f in find("layout", {"text_occluded"}, ("error",)) if str(f.get("selector") or "").startswith("#captions")]
    clipped = find("layout", {"canvas_overflow", "text_clipped"})
    frozen = find("craft", {"dead_stretch"}) + find("motion", {"motion_frozen"})
    out = [
        _chk("no_text_collisions", not collide, len(collide), "0 overlapping text boxes (captions vs cards, labels)"),
        _chk("text_fits_frame", not clipped, len(clipped), "0 headlines clipped by the frame"),
        _chk("no_frozen_holds", not frozen, len(frozen), "no stretch without motion"),
    ]
    return out, {"collisions": collide[:20], "clipped": clipped[:20], "frozen": frozen[:20], "browser_skipped": rep.get("browserSkipped")}


def post_render(pr: Project, sb: dict, video: Path) -> tuple[list[dict], dict]:
    import cv2

    out, detail = [], {}
    cap = cv2.VideoCapture(str(video))
    n = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))

    def frame(i):
        cap.set(cv2.CAP_PROP_POS_FRAMES, max(0, min(n - 1, i)))
        ok, f = cap.read()
        return f if ok else None

    blank = []
    for i in range(0, n, 15):
        f = frame(i)
        if f is None or cv2.cvtColor(f, cv2.COLOR_BGR2GRAY).std() < 3:
            blank.append(round(i / FPS, 2))
    out.append(_chk("no_blank_frames", not blank, len(blank), "0"))
    detail["blank_at"] = blank
    bad_cuts = []
    for c in sb.get("cuts", []) + [b["f0"] for b in sb["beats"][1:]]:
        a, b = frame(c - 1), frame(c)
        if a is None or b is None:
            continue
        ga, gb = (cv2.cvtColor(x, cv2.COLOR_BGR2GRAY).astype(np.float32) for x in (a, b))
        if gb.std() < 3 or ga.std() < 3 or (gb.mean() > 235):
            bad_cuts.append(round(c / FPS, 2))
    out.append(_chk("cut_frames_clean", not bad_cuts, len(bad_cuts), "0 blank/flash frames at cuts"))
    detail["bad_cuts"] = bad_cuts
    # face visible through hook + CTA
    vup = read_json(pr.p("analysis", "vup.json"))
    if vup.get("face", {}).get("summary", {}).get("found_ratio", 0) > 0.3:
        from ..analyze.face import _haar, _open_landmarker

        lm = _open_landmarker()
        det = lm or _haar()
        windows = [(0, min(sb["frames"], int(3 * FPS)))]
        if sb.get("cta"):
            windows.append((sb["cta"]["f0"], sb["frames"]))
        miss = []
        for f0, f1 in windows:
            for i in range(f0, f1, 10):
                f = frame(i)
                if f is None:
                    continue
                small = cv2.resize(f, (360, 640))
                if lm:
                    import mediapipe as mp

                    found = bool(lm.detect(mp.Image(image_format=mp.ImageFormat.SRGB, data=cv2.cvtColor(small, cv2.COLOR_BGR2RGB))).face_landmarks)
                else:
                    found = len(det.detectMultiScale(cv2.cvtColor(small, cv2.COLOR_BGR2GRAY), 1.1, 5)) > 0
                if not found:
                    miss.append(round(i / FPS, 2))
        out.append(_chk("face_visible_hook_cta", len(miss) <= 2, len(miss), "<= 2 sampled misses"))
        detail["face_missing_at"] = miss
    else:
        out.append(_chk("face_visible_hook_cta", True, "skipped", "no face in source (synthetic/no-face input)"))
    cap.release()
    deliver = pr.p("deliver", "master.wav")
    if deliver.exists():
        from ..finish.master import measure_loudness

        m = measure_loudness(deliver)
        out.append(_chk("loudness_lufs", abs(m["lufs"] - R()["lufs_target"]) <= R()["lufs_tolerance"], m["lufs"], "-14 ± 1"))
        out.append(_chk("true_peak", m["true_peak_db"] <= R()["true_peak_max"] + 0.05, m["true_peak_db"], "<= -1.0"))
    man = read_json(pr.p("assets", "manifest.json"))
    vom = (man.get("audio") or {}).get("voice_over_music_db")
    if vom:
        out.append(_chk("voice_above_music", vom["ok"], vom["min_db"], "> 0 dB in every speech window"))
    try:
        from .relisten import relisten

        rl = relisten(pr, sb, video)
        out.append(_chk("no_clipped_words", not rl["problems"], len(rl["problems"]), "0"))
        detail["relisten"] = rl
    except Exception as e:  # noqa: BLE001
        log.exception("relisten failed")
        out.append(_chk("no_clipped_words", False, f"check failed: {str(e)[:60]}", "0"))
    return out, detail


def run(pr: Project, *, layout_check: bool = True, video: Path | None = None) -> dict:
    sb = read_json(pr.p("validate", "storyboard.json"))
    progress("Measuring the timeline rules")
    res = {"timeline": timeline(sb)}
    detail = {}
    if layout_check and pr.p("hf", "index.html").exists():
        progress("Measuring layout boxes")
        res["layout"], detail["layout"] = layout(pr, sb)
        audit, detail["audit"] = hf_audit(pr)
        res["layout"] += audit
    video = video or (pr.p("render", "render.mp4") if pr.p("render", "render.mp4").exists() else None)
    if video:
        progress("Checking the rendered frames and audio")
        res["post_render"], detail["post_render"] = post_render(pr, sb, video)
    allc = [c for v in res.values() for c in v]
    out = {"ok": all(c["ok"] for c in allc), "passed": sum(c["ok"] for c in allc), "total": len(allc),
           "failed": [c for c in allc if not c["ok"]], **res, "detail": detail}
    write_json(pr.p("critic", "measure.json"), out)
    return out
