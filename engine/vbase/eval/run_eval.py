"""`vbase eval` (§15): every clip end to end, metrics vs house targets, compare sheets, time + usage per stage,
comparison with the previous phase. Writes demos/<phase>/eval/.

Targets come from looks/house-study/targets.json (the house reference study). Until refs/house is measured the
targets fall back to the plan's numbers and the report marks them PENDING-INPUT.
The rubric score (a fresh critic subagent scoring 5 sample beats per video) is requested via eval/rubric_request.json
and filled by the orchestrator (Claude Code) — code never fakes it.
"""
from __future__ import annotations

import json
import shutil
import time
from pathlib import Path

from ..core import paths
from ..core.errors import NeedsInput
from ..core.log import log, progress
from ..core.project import Project, read_json, write_json

PLAN_TARGETS = {"first_cut_s": 4.0, "change_interval_median_s": 2.0, "change_interval_p25_s": 1.5, "change_interval_p75_s": 2.5,
                "wpm": 210, "broll_share": 0.45, "caption_words_max": 3, "emphasis_rate": 1.0, "lufs": -14.0}


def targets() -> tuple[dict, str]:
    f = paths.LOOKS / "house-study" / "targets.json"
    if f.exists():
        t = json.loads(f.read_text())
        merged = {**PLAN_TARGETS, **{k: v for k, v in t.items() if v is not None and k in PLAN_TARGETS}}
        return merged, "house-study"
    return dict(PLAN_TARGETS), "plan (PENDING-INPUT: refs/house not measured)"


def score_metric(name: str, value, target) -> float | None:
    """1.0 at the target, falling linearly to 0 at +-100% (or +-1 LU for LUFS)."""
    if value is None or target is None:
        return None
    if name == "lufs":
        return max(0.0, 1 - abs(value - target) / 1.0 * 0.5)
    if target == 0:
        return 1.0 if value == 0 else 0.0
    return round(max(0.0, 1 - abs(value - target) / abs(target)), 3)


def clip_metrics(pr: Project) -> dict:
    import numpy as np

    sb = read_json(pr.p("validate", "storyboard.json"))
    m = sb["metrics"]
    iv = [x for x in m["change_intervals_s"] if x > 0]
    meas = read_json(pr.p("critic", "measure.json"), default={})
    lufs = next((c["value"] for c in meas.get("post_render", []) if c["check"] == "loudness_lufs"), None)
    return {"first_cut_s": m["first_cutaway_s"], "change_interval_median_s": round(float(np.median(iv)), 2) if iv else None,
            "change_interval_p25_s": round(float(np.percentile(iv, 25)), 2) if iv else None,
            "change_interval_p75_s": round(float(np.percentile(iv, 75)), 2) if iv else None,
            "wpm": m["wpm"], "broll_share": m["broll_share"], "caption_words_max": m["caption_words_max"],
            "emphasis_rate": m["emphasis_rate"], "lufs": lufs, "text_cards": m["text_cards"],
            "fallbacks": len(read_json(pr.p("assets", "manifest.json"), default={}).get("fallbacks", [])),
            "repairs": len(read_json(pr.p("validate", "validate_report.json"), default={}).get("repairs", [])),
            "measured_passed": meas.get("passed"), "measured_total": meas.get("total"),
            "timing": read_json(pr.p("timing.json"), default={}), "usage": read_json(pr.p("usage.json"), default={}).get("totals")}


def compare_sheet(pr: Project, dst: Path) -> Path | None:
    """VBase output next to the house references at matching relative times (internal only, never shipped)."""
    from ..core.proc import ffmpeg

    vid = pr.p("deliver", f"{pr.config['name']}.mp4")
    refs = sorted((paths.PLUGIN_ROOT / "refs" / "house").glob("*.mp4"))
    if not vid.exists():
        return None
    rows = [vid] + refs[:3]
    tmp = dst.parent / "_cmp"
    tmp.mkdir(parents=True, exist_ok=True)
    lines = []
    for i, v in enumerate(rows):
        out = tmp / f"row{i}.jpg"
        ffmpeg(["-i", str(v), "-vf", "fps=1/2,scale=120:-2,tile=12x1:padding=2", "-frames:v", "1", "-q:v", "5", str(out)], what="compare row")
        lines.append(out)
    inputs = sum([["-i", str(l)] for l in lines], [])
    ffmpeg([*inputs, "-filter_complex", "".join(f"[{i}:v]" for i in range(len(lines))) + f"vstack=inputs={len(lines)}", str(dst)],
           what="compare sheet") if len(lines) > 1 else shutil.copy2(lines[0], dst)
    shutil.rmtree(tmp, ignore_errors=True)
    return dst


def run(clips: Path, phase: str = "P1", fixtures: bool = False, modes: list[str] | None = None) -> dict:
    from ..pipeline import intake, runner

    out = paths.DEMOS / phase / "eval"
    out.mkdir(parents=True, exist_ok=True)
    if fixtures:
        from .fixtures import OUT, make_all

        if not (OUT / "synth_talk_9x16.mp4").exists():
            make_all()
        vids = [OUT / "synth_talk_9x16.mp4", OUT / "synth_talk_16x9.mp4"]
    else:
        vids = sorted([p for p in Path(clips).glob("*") if p.suffix.lower() in (".mp4", ".mov", ".mkv")])
    if not vids:
        return {"ok": False, "status": "PENDING-INPUT", "reason": f"no clips in {clips}", "hint": "use --fixtures in structure mode"}
    T, tsrc = targets()
    rows = []
    for v in vids:
        for mode in modes or ["auto"]:
            name = f"eval_{phase}_{v.stem}_{mode}"
            root = out / "projects" / name
            progress(f"Eval: {v.name} ({mode})")
            t0 = time.perf_counter()
            try:
                intake.new_project(str(root), [str(v)], mode=mode, ref=None, describe=None, cta="comment", force=True)
                pr = Project.open(root)
                res = runner.run(pr, no_ai=True)
                met = clip_metrics(pr)
                scores = {k: score_metric(k, met.get(k), T.get(k)) for k in T}
                valid = [s for s in scores.values() if s is not None]
                rows.append({"clip": v.name, "mode": mode, "ok": True, "seconds": round(time.perf_counter() - t0, 1),
                             "metrics": met, "scores": scores, "score": round(sum(valid) / len(valid), 3) if valid else None,
                             "deliver": res.get("deliver")})
                cs = compare_sheet(pr, out / f"compare_{v.stem}_{mode}.jpg")
                if cs:
                    rows[-1]["compare_sheet"] = str(cs)
            except NeedsInput as n:
                rows.append({"clip": v.name, "mode": mode, "ok": False, "needs_input": n.kind})
            except Exception as e:  # noqa: BLE001
                log.exception("eval clip failed")
                rows.append({"clip": v.name, "mode": mode, "ok": False, "error": str(e)[:300]})
    prev = _previous(phase)
    report = {"phase": phase, "targets": T, "targets_source": tsrc, "clips": rows,
              "mean_score": round(sum(r["score"] for r in rows if r.get("score")) / max(1, sum(1 for r in rows if r.get("score"))), 3),
              "rubric": "PENDING: fresh critic subagent scores 5 beats per video (see rubric_request.json)",
              "previous": prev}
    if prev and prev.get("mean_score") is not None and report["mean_score"] < prev["mean_score"]:
        report["regression"] = f"mean score {report['mean_score']} < {prev['phase']} {prev['mean_score']}: fix or explain in the REPORT"
    write_json(out / "eval.json", report)
    write_json(out / "rubric_request.json", {"instructions": "Run the vbase critic agent in rubric mode on each delivered video: "
                                                              "score 5 sample beats 1-5 (§14.2) and write rubric.json here.",
                                             "videos": [r.get("deliver", {}).get("video") for r in rows if r.get("ok")]})
    return report


def _previous(phase: str) -> dict | None:
    try:
        n = int(phase.lstrip("P"))
    except ValueError:
        return None
    for k in range(n - 1, -1, -1):
        f = paths.DEMOS / f"P{k}" / "eval" / "eval.json"
        if f.exists():
            d = json.loads(f.read_text())
            return {"phase": f"P{k}", "mean_score": d.get("mean_score")}
    return None
