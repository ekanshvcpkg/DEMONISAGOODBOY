"""`vbase run`: the whole pipeline, resumable, pausing only at needs_input (§5, §7.3, §7.4).

    analyze -> [study_ref] -> plan* -> validate -> previews -> pick* -> assets -> compose -> critic* (<=3 rounds)
            -> render -> post_check (<=1 targeted fix + re-render) -> finish -> deliver
    (* = may pause with state.needs_input; in Claude Code the orchestrator answers, in a UI the user does)

Every stage writes stages/<name>.done with the hash of its inputs; a stage re-runs only when missing or stale.
`--no-ai` replaces the orchestrator's plan with the rule-based planner, auto-picks the first look and skips the
vision critic (measured checks still run) — for CI, the walking skeleton and a UI without a chat.
"""
from __future__ import annotations

import copy
import json
import shutil
from pathlib import Path

from ..core import paths
from ..core.errors import InputError, NeedsInput, VBaseError
from ..core.log import log, progress
from ..core.media import FPS
from ..core.project import Project, Timer, hash_files, read_json, write_json
from ..core.schemas import check, errors as schema_errors

ORDER = ["analyze", "study_ref", "plan", "validate", "previews", "pick", "assets", "compose", "critic", "render",
         "post_check", "finish"]
PROGRESS = {"analyze": 0.22, "study_ref": 0.26, "plan": 0.32, "validate": 0.36, "previews": 0.46, "pick": 0.48,
            "assets": 0.62, "compose": 0.66, "critic": 0.76, "render": 0.9, "post_check": 0.94, "finish": 1.0}
CODE_VERSION = "0.1.0"


def _h(pr: Project, *files: str, extra=None) -> str:
    return hash_files([pr.p(f) for f in files], extra={"v": CODE_VERSION, "x": extra})


def _done(pr, stage, h, outputs, t, **extra):
    pr.mark_done(stage, h, outputs, t.s, **extra)
    pr.set_state(stage=stage, progress=PROGRESS[stage], needs_input=None, message=f"{stage} done")
    pr.event("stage_done", stage=stage, seconds=round(t.s, 2))


def _pause(pr: Project, stage: str, kind: str, payload: dict):
    pr.set_state(stage=stage, needs_input={"type": kind, **payload}, message=payload.get("message", ""))
    pr.event("needs_input", stage=stage, type=kind)
    raise NeedsInput(kind, payload)


# ---------------------------------------------------------------- stages
def st_analyze(pr: Project, force=False, **_):
    from ..analyze.vup import analyze

    h = _h(pr, *[str(Path(v).relative_to(pr.root)) if str(v).startswith(str(pr.root)) else v for v in pr.config["videos"]])
    if not force and pr.is_fresh("analyze", h):
        return
    t = Timer()
    pr.set_state(stage="analyze", progress=0.05, needs_input=None, message="Analysing the video")
    vup = analyze(pr)
    warns = vup["audio_quality"].get("warnings", []) + vup.get("visual", {}).get("warnings", [])
    if warns:
        pr.event("input_warnings", warnings=warns)
    _done(pr, "analyze", h, ["analysis/vup.json"], t, warnings=warns)


def st_study_ref(pr: Project, force=False, **_):
    if pr.config["mode"] != "match":
        return
    from ..study import study_ref

    h = _h(pr, extra=pr.config.get("ref"))
    if not force and pr.is_fresh("study_ref", h) and pr.p("looks", "match", "style.json").exists():
        return
    t = Timer()
    meas = pr.p("analysis", "ref_study", "measure.json")
    if not meas.exists() or force:
        study_ref.study_project(pr)
    if not pr.p("looks", "match", "style.json").exists():
        _pause(pr, "study_ref", "style_study", {
            "message": "Run the style-study agent on the measured reference, then `vbase run` again.",
            "files": {"measure": str(meas), "sheets": str(pr.p("analysis", "ref_study")),
                      "write_style_to": str(pr.p("looks", "match", "style.json")),
                      "write_style_md_to": str(pr.p("looks", "match", "STYLE.md")), "schema": str(paths.SCHEMAS / "style.schema.json")}})
    check("style", read_json(pr.p("looks", "match", "style.json")), "match style.json")
    _done(pr, "study_ref", h, ["looks/match/style.json"], t)


def st_plan(pr: Project, force=False, no_ai=False, **_):
    plan_f = pr.p("plan", "edit_plan.json")
    h = _h(pr, "analysis/vup.json")
    if not force and plan_f.exists() and pr.is_fresh("plan", h):
        return
    t = Timer()
    if plan_f.exists() and not force:
        errs = schema_errors("edit_plan", read_json(plan_f))
        if errs:
            _pause(pr, "plan", "plan", {"message": f"edit_plan.json is invalid: {errs[0]}", "files": {"plan": str(plan_f)}})
        _done(pr, "plan", h, ["plan/edit_plan.json"], t, source="submitted")
        return
    if no_ai:
        from ..plan import heuristic

        vup = read_json(pr.p("analysis", "vup.json"))
        cands = _auto_looks(pr)
        p = heuristic.plan(vup, pr.config, cands)
        write_json(plan_f, p)
        _done(pr, "plan", h, ["plan/edit_plan.json"], t, source="heuristic")
        return
    from ..plan.context import write_context

    ctx = write_context(pr)
    _pause(pr, "plan", "plan", {"message": "Write the edit plan (one pass), then `vbase submit-plan`.",
                                "files": {"context": ctx["context"], "menu": ctx["menu"], "rules": str(paths.RULES / "plan-rules.md"),
                                          "aroll_sheet": str(pr.p("analysis", "sheets", "aroll.jpg")),
                                          "schema": str(paths.SCHEMAS / "edit_plan.schema.json"),
                                          "write_plan_to": str(plan_f)}, "answer_with": f"vbase submit-plan {pr.root} <file>"})


def _auto_looks(pr: Project) -> list[str]:
    cfg = pr.config
    if cfg["mode"] == "match" and pr.p("looks", "match", "style.json").exists():
        v = [x for x in ("match_v1", "match_v2") if pr.p("looks", x, "style.json").exists()]
        return ["match", *v, "redroom", "slate"][:3]
    return ["redroom", "constellation", "atlas"]


def st_validate(pr: Project, force=False, no_ai=False, **_):
    from ..compose.looks import load_look
    from ..validate.validate import validate

    tries = read_json(pr.p("validate", "tries.json"), default={})
    h = _h(pr, "analysis/vup.json", "plan/edit_plan.json", extra=tries)
    if not force and pr.is_fresh("validate", h):
        return
    t = Timer()
    plan = read_json(pr.p("plan", "edit_plan.json"))
    vup = read_json(pr.p("analysis", "vup.json"))
    cands = plan["theme"]["look_candidates"]
    ov = (plan.get("constraints") or {}).get("style_overrides")
    if ov:
        # Describe mode: the customer's words become a project look = base look + overrides, offered first
        from ..compose.looks import deep_merge

        base = load_look(cands[0], project_looks=pr.p("looks"))
        desc = deep_merge(base, ov) | {"id": "describe", "name": f"{base['name']} (as described)", "status": "customer"}
        check("style", desc, "describe style")
        write_json(pr.p("looks", "describe", "style.json"), desc)
        if "describe" not in cands:
            cands = ["describe", *cands][:3]
            plan["theme"]["look_candidates"] = cands
    look = load_look(cands[0], project_looks=pr.p("looks"))
    sb, rep = validate(vup, plan, look=look, wav=pr.p("work", "audio.wav"), tries=tries,
                       split_enabled=bool((plan.get("constraints") or {}).get("split")), max_tries=0 if no_ai else 2)
    if rep["beat_errors"]:
        for b in rep["beat_errors"]:
            tries[b] = tries.get(b, 0) + 1
        write_json(pr.p("validate", "tries.json"), tries)
        write_json(pr.p("validate", "validate_report.json"), rep)
        _pause(pr, "validate", "plan", {"message": "Some beats are missing required props. Fix ONLY these beats in edit_plan.json "
                                                   "and submit again.", "beat_errors": rep["beat_errors"],
                                        "files": {"plan": str(pr.p("plan", "edit_plan.json"))},
                                        "answer_with": f"vbase submit-plan {pr.root} <file>"})
    prev = read_json(pr.p("validate", "storyboard.json"), default={})
    sb["look"] = prev.get("look") if prev.get("look") in cands else None
    check("storyboard", sb, "storyboard.json")
    write_json(pr.p("validate", "storyboard.json"), sb)
    write_json(pr.p("validate", "validate_report.json"), rep)
    _done(pr, "validate", h, ["validate/storyboard.json"], t, repairs=len(rep["repairs"]))


def st_previews(pr: Project, force=False, no_ai=False, **_):
    sb = read_json(pr.p("validate", "storyboard.json"))
    looks = [l for l in sb.get("look_candidates", []) if l][:3]
    if len(looks) <= 1 or no_ai:
        return
    h = _h(pr, "validate/storyboard.json", extra=looks)
    if not force and pr.is_fresh("previews", h):
        return
    t = Timer()
    from . import previews

    progress("Rendering look previews")
    previews.build(pr, looks)
    _done(pr, "previews", h, ["previews/grid.jpg"], t)


def st_pick(pr: Project, no_ai=False, **_):
    sb = read_json(pr.p("validate", "storyboard.json"))
    if sb.get("look"):
        return
    looks = [l for l in sb.get("look_candidates", []) if l][:3]
    if len(looks) <= 1 or no_ai:
        pick(pr, looks[0] if looks else "redroom", run_after=False)
        return
    pv = read_json(pr.p("previews", "previews.json"), default={})
    _pause(pr, "pick", "pick_look", {"message": "Pick a look.", "options": looks, "lines": pv.get("lines", {}),
                                     "files": {"grid": pv.get("grid")}, "answer_with": f"vbase pick {pr.root} <look>"})


def st_assets(pr: Project, force=False, **_):
    from ..compose import assets

    h = _h(pr, "validate/storyboard.json", "analysis/vup.json")
    if not force and pr.is_fresh("assets", h):
        return
    t = Timer()
    pr.set_state(stage="assets", progress=0.5, needs_input=None, message="Building assets")
    res = assets.build(pr)
    _done(pr, "assets", h, ["assets/manifest.json", "hf/assets/aroll.mp4"], t, fallbacks=res["fallbacks"])


def st_compose(pr: Project, force=False, safe=False, **_):
    from ..compose import compose

    h = _h(pr, "validate/storyboard.json", "assets/manifest.json", extra=safe)
    if not force and pr.is_fresh("compose", h):
        return
    t = Timer()
    res = compose.compose(pr, safe=safe)
    from ..core.proc import hf

    lint = hf(["lint", "--json"], cwd=pr.p("hf"), json_out=True, check=False)
    errs = [f for f in (lint.get("findings") or []) if f.get("severity") == "error"]
    write_json(pr.p("hf", "lint.json"), lint)
    if errs:
        log.error("lint errors: %s", errs[:5])
        raise VBaseError(f"The composed video has {len(errs)} HyperFrames lint error(s): {errs[0].get('code')}.",
                         "See hf/lint.json; this is a compositor/recipe bug, send logs/vbase.log.", code="lint_errors")
    _done(pr, "compose", h, ["hf/index.html"], t, lint_errors=0, scenes=res["scenes"])


def st_critic(pr: Project, no_ai=False, force=False, **_):
    """Rounds on snapshots: measure -> sheets -> (vision critic) -> fixes for failing beats only -> rebuild. Best kept."""
    from ..critic import measure, sheets

    state = read_json(pr.p("critic", "rounds.json"), default={"rounds": [], "done": False})
    h = _h(pr, "validate/storyboard.json", "assets/manifest.json")
    if state.get("done") and not force and pr.is_fresh("critic", h):
        return
    t = Timer()
    R = read_json(paths.RULES / "timing_rules.json")
    rnd = len(state["rounds"]) + 1
    pending = pr.p("critic", f"fixes_round{rnd - 1}.json") if rnd > 1 else None
    if pending and pending.exists() and not state["rounds"][-1].get("applied"):
        _apply_round(pr, state, rnd - 1)
        rnd = len(state["rounds"]) + 1
    if rnd > R["max_critic_rounds"] or (state["rounds"] and state["rounds"][-1].get("clean")):
        _finish_critic(pr, state, h, t)
        return
    m = measure.run(pr, layout_check=True, video=None)
    sh = sheets.build(pr, rnd)
    pr.log_usage("critic", images=sh["images"], agent="critic")
    state["rounds"].append({"round": rnd, "measured_failed": [f["check"] for f in m["failed"]], "images": sh["images"],
                            "storyboard": _snapshot_sb(pr, rnd)})
    write_json(pr.p("critic", "rounds.json"), state)
    if no_ai:
        state["rounds"][-1].update(clean=True, applied=True, score=None)
        _finish_critic(pr, state, h, t)
        return
    _pause(pr, "critic", "critic", {"message": f"Critic round {rnd}: run the critic agent on the brief, then submit its fixes "
                                               "(an empty fixes list ends the loop).", "round": rnd,
                                    "files": {"brief": sh["brief"], "measure": str(pr.p("critic", "measure.json"))},
                                    "answer_with": f"vbase submit-fixes {pr.root} <fixes.json>"})


def _snapshot_sb(pr: Project, rnd: int) -> str:
    dst = pr.p("critic", f"round{rnd}", "storyboard.json")
    dst.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(pr.p("validate", "storyboard.json"), dst)
    return str(dst)


def _apply_round(pr: Project, state: dict, rnd: int):
    from ..recipes import registry

    fx = read_json(pr.p("critic", f"fixes_round{rnd}.json"))
    check("fixes", fx, "fixes.json")
    cur = state["rounds"][rnd - 1]
    scores = fx.get("scores", {})
    cur["score"] = round(sum(scores.values()) / len(scores), 2) if scores else None
    cur["fixes"] = len(fx["fixes"])
    cur["applied"] = True
    if not fx["fixes"]:
        cur["clean"] = True
        write_json(pr.p("critic", "rounds.json"), state)
        return
    sb = read_json(pr.p("validate", "storyboard.json"))
    beats = {b["id"]: b for b in sb["beats"]}
    applied = []
    for f in fx["fixes"]:
        b = beats.get(f["beat"])
        if not b:
            continue
        if f["fix"] == "props" and f.get("set"):
            words = {w["id"]: w for w in sb["words"]}
            props = {**(b.get("props") or {}), **f["set"]}
            if b.get("recipe"):
                props, errs = registry.props_for(b["recipe"], props)
                if errs:
                    continue
            b["props"] = props
            for k, v in f["set"].items():
                if isinstance(v, str) and v in words:
                    b.setdefault("key", {})[k] = round(max(0.0, (words[v]["f0"] - b["f0"]) / FPS), 3)
        elif f["fix"] == "recipe" and f.get("recipe") in registry.all_recipes():
            props, errs = registry.props_for(f["recipe"], {**(b.get("props") or {}), **(f.get("set") or {})})
            if errs:
                continue
            b["recipe"], b["props"] = f["recipe"], props
            lays = registry.get(f["recipe"])["layouts"]
            if b["layout"] not in lays:
                b["layout"] = f.get("layout") if f.get("layout") in lays else lays[0]
        elif f["fix"] == "layout" and f.get("layout"):
            b["layout"] = f["layout"]
            if f["layout"].startswith("AROLL") and f["layout"] not in ("AROLL_TOP_CARD", "AROLL_LOWER_LABEL"):
                b["recipe"], b["props"] = None, {}
        if b["layout"].startswith("AROLL"):
            b["loop"] = None  # back on the A-roll: drop any scene loop the validator added
        applied.append(f["beat"])
    cur["applied_beats"] = applied
    # a layout/recipe change moves the caption rules: recompute hidden flags for captions in changed beats
    from ..compose.looks import load_look

    hide = set(load_look(sb["look"], project_looks=pr.p("looks")).get("captions", {}).get("hide_on", ["FULL_GRAPHIC"]))
    for c in sb["captions"]:
        b = next((x for x in sb["beats"] if x["f0"] <= c["f0"] < x["f1"]), None)
        if b and b["id"] in applied:
            c["hidden"] = b["layout"] in hide or (b["layout"] == "FULL_BROLL" and bool(b.get("recipe")))
    write_json(pr.p("validate", "storyboard.json"), sb)
    write_json(pr.p("critic", "rounds.json"), state)
    pr.invalidate("assets", "compose")
    st_assets(pr)
    st_compose(pr)


def _finish_critic(pr: Project, state: dict, h: str, t: Timer):
    scored = [r for r in state["rounds"] if r.get("score") is not None]
    if scored:
        best = max(scored, key=lambda r: r["score"])
        last = state["rounds"][-1]
        if best is not last and best.get("storyboard") and Path(best["storyboard"]).exists():
            shutil.copy2(best["storyboard"], pr.p("validate", "storyboard.json"))
            pr.invalidate("assets", "compose")
            st_assets(pr)
            st_compose(pr)
        state["best_round"] = best["round"]
    state["done"] = True
    write_json(pr.p("critic", "rounds.json"), state)
    _done(pr, "critic", _h(pr, "validate/storyboard.json", "assets/manifest.json"), ["critic/rounds.json"], t)


def st_render(pr: Project, force=False, draft=False, **_):
    from ..finish import master

    comp = sorted(pr.p("hf", "compositions").glob("*.html"))
    h = _h(pr, "hf/index.html", *[str(c.relative_to(pr.root)) for c in comp], extra=draft)
    if not force and pr.is_fresh("render", h):
        return
    t = Timer()
    pr.set_state(stage="render", progress=0.8, needs_input=None, message="Rendering")
    r = master.render(pr, draft=draft)
    _done(pr, "render", h, ["render/render.mp4" if not draft else "render/draft.mp4"], t, frames=r["frames"])


def st_post_check(pr: Project, force=False, **_):
    from ..critic import measure
    from ..finish import master

    h = _h(pr, "render/render.mp4")
    if not force and pr.is_fresh("post_check", h):
        return
    t = Timer()
    master.finish(pr)  # master first so loudness is measured on the delivered mix
    m = measure.run(pr, layout_check=False, video=pr.p("render", "render.mp4"))
    tried = read_json(pr.p("critic", "post_fix.json"), default={"tried": False})
    fixable = [f for f in m["failed"] if f["check"] in ("no_blank_frames", "cut_frames_clean")]
    if fixable and not tried["tried"]:
        # one targeted fix + one re-render: rebuild scenes from scratch (most blank frames are late-mounting scenes)
        write_json(pr.p("critic", "post_fix.json"), {"tried": True, "failed": [f["check"] for f in fixable]})
        pr.invalidate("assets", "compose", "render")
        st_assets(pr, force=True)
        st_compose(pr, force=True)
        st_render(pr, force=True)
        master.finish(pr)
        m = measure.run(pr, layout_check=False, video=pr.p("render", "render.mp4"))
    _done(pr, "post_check", _h(pr, "render/render.mp4"), ["critic/measure.json"], t, failed=[f["check"] for f in m["failed"]])


def st_finish(pr: Project, force=False, **_):
    h = _h(pr, "render/render.mp4", "deliver/master.wav")
    if not force and pr.is_fresh("finish", h) and pr.p("deliver", "summary.md").exists():
        return
    t = Timer()
    from ..finish import master

    name = pr.config["name"]
    if not pr.p("deliver", f"{name}.mp4").exists():
        master.finish(pr)
    summary = write_summary(pr)
    _done(pr, "finish", h, ["deliver/summary.md"], t)
    pr.set_state(stage="done", progress=1.0, needs_input=None, message="Delivered", deliver=summary)


STAGES = {"analyze": st_analyze, "study_ref": st_study_ref, "plan": st_plan, "validate": st_validate,
          "previews": st_previews, "pick": st_pick, "assets": st_assets, "compose": st_compose, "critic": st_critic,
          "render": st_render, "post_check": st_post_check, "finish": st_finish}


def run(pr: Project, until: str | None = None, no_ai: bool = False) -> dict:
    for name in ORDER:
        try:
            STAGES[name](pr, no_ai=no_ai)
        except (NeedsInput, InputError):
            raise
        except VBaseError as e:
            pr.set_state(stage=name, error=e.as_dict(), message=e.reason)
            pr.event("error", stage=name, **e.as_dict())
            raise
        if until and name == until:
            break
    st = pr.state()
    return {"ok": True, "stage": st["stage"], "progress": st["progress"], "deliver": st.get("deliver"),
            "timing": read_json(pr.p("timing.json"), default={})}


def run_stage(pr: Project, name: str, force: bool = False, **kw) -> dict:
    if name == "critic_measure":
        from ..critic import measure

        return measure.run(pr)
    if name == "finish":
        from ..finish import master

        return master.finish(pr)
    fn = STAGES[name]
    fn(pr, force=force, **kw)
    return {"ok": True, "stage": name, "done": pr.stage_done(name)}


# ---------------------------------------------------------------- answers (UI contract)
def pick(pr: Project, look: str, run_after: bool = False) -> dict:
    sb = read_json(pr.p("validate", "storyboard.json"))
    if look not in sb.get("look_candidates", []) and look not in _all_looks(pr):
        raise InputError(f"'{look}' is not one of the looks.", f"Pick one of: {', '.join(sb.get('look_candidates', []))}", code="bad_look")
    sb["look"] = look
    write_json(pr.p("validate", "storyboard.json"), sb)
    pr.event("pick_look", look=look)
    try:
        from ..memory import taste

        taste.log_event({"kind": "look_pick", "look": look, "options": sb.get("look_candidates", [])})
    except Exception:  # noqa: BLE001
        pass
    pr.set_state(stage="pick", progress=PROGRESS["pick"], needs_input=None, message=f"Look: {look}")
    return {"ok": True, "look": look}


def _all_looks(pr: Project) -> list[str]:
    from ..compose.looks import list_looks

    extra = [p.parent.name for p in pr.p("looks").glob("*/style.json")]
    return list_looks() + extra


def submit_plan(pr: Project, file: Path) -> dict:
    plan = read_json(file)
    errs = schema_errors("edit_plan", plan)
    if errs:
        raise InputError(f"edit_plan.json is invalid: {errs[0]}", "Fix it and submit again.", code="plan_invalid")
    if Path(file).resolve() != pr.p("plan", "edit_plan.json").resolve():
        write_json(pr.p("plan", "edit_plan.json"), plan)
    pr.invalidate("plan", "validate")
    pr.event("plan_submitted", beats=len(plan["beats"]))
    pr.set_state(needs_input=None, message="Plan received")
    return {"ok": True, "beats": len(plan["beats"])}


def submit_fixes(pr: Project, file: Path) -> dict:
    fx = read_json(file)
    check("fixes", fx, "fixes.json")
    rnd = fx["round"]
    dst = pr.p("critic", f"fixes_round{rnd}.json")
    if Path(file).resolve() != dst.resolve():
        write_json(dst, fx)
    pr.invalidate("critic")
    pr.event("fixes_submitted", round=rnd, fixes=len(fx["fixes"]))
    pr.set_state(needs_input=None, message=f"Critic round {rnd} received")
    return {"ok": True, "round": rnd, "fixes": len(fx["fixes"])}


def notes(pr: Project, text: str) -> dict:
    """Customer notes after delivery -> logged to taste memory; the orchestrator turns them into a targeted fix
    (submit-fixes with a new round or a revised plan) and calls `vbase run` again (one targeted re-render)."""
    try:
        from ..memory import taste

        taste.log_event({"kind": "notes", "text": text, "project": pr.config["name"]})
    except Exception:  # noqa: BLE001
        pass
    state = read_json(pr.p("critic", "rounds.json"), default={"rounds": []})
    rnd = len(state.get("rounds", [])) + 1
    state["done"] = False
    write_json(pr.p("critic", "rounds.json"), state)
    for s in ("critic", "render", "post_check", "finish"):
        pr.invalidate(s)
    payload = {"message": "Turn the customer's notes into concrete beat fixes, then submit them.", "notes": text, "round": rnd,
               "files": {"storyboard": str(pr.p("validate", "storyboard.json")), "schema": str(paths.SCHEMAS / "fixes.schema.json"),
                         "write_fixes_to": str(pr.p("critic", f"fixes_round{rnd}.json"))},
               "answer_with": f"vbase submit-fixes {pr.root} <fixes.json>"}
    pr.set_state(stage="notes", needs_input={"type": "notes", **payload})
    pr.event("notes", text=text)
    return {"ok": True, "needs_input": {"type": "notes", **payload}}


def write_summary(pr: Project) -> dict:
    sb = read_json(pr.p("validate", "storyboard.json"))
    m = read_json(pr.p("critic", "measure.json"), default={})
    timing = read_json(pr.p("timing.json"), default={})
    usage = read_json(pr.p("usage.json"), default={})
    rep = read_json(pr.p("validate", "validate_report.json"), default={})
    man = read_json(pr.p("assets", "manifest.json"), default={})
    name = pr.config["name"]
    vid, phone = pr.p("deliver", f"{name}.mp4"), pr.p("deliver", f"{name}_phone.mp4")
    met = sb["metrics"]
    lines = [f"# {name}", "", f"- Video: `{vid}`", f"- Phone copy: `{phone}`", f"- Look: **{sb.get('look')}**",
             f"- Length {met['duration_s']} s · {met['wpm']} words/min · first cutaway {met['first_cutaway_s']} s · "
             f"B-roll {met['broll_share']:.0%}", ""]
    failed = m.get("failed", [])
    lines.append(f"## Checks: {m.get('passed', 0)}/{m.get('total', 0)} passed")
    for f in failed:
        lines.append(f"- ✗ {f['check']}: {f['value']} (target {f['target']})")
    issues = man.get("fallbacks", []) + rep.get("warnings", [])
    if issues:
        lines += ["", "## Known issues (honest list)"] + [f"- {x}" for x in issues]
    lines += ["", "## Time per stage (s)"] + [f"- {k}: {v}" for k, v in timing.items()]
    if usage:
        lines += ["", f"## Claude usage: {usage.get('totals', {})}"]
    (pr.p("deliver", "summary.md")).write_text("\n".join(lines) + "\n", encoding="utf-8")
    return {"video": str(vid), "phone": str(phone), "summary": str(pr.p("deliver", "summary.md")), "checks_failed": [f["check"] for f in failed]}
