"""`vbase` command line (§7.4). Every command prints JSON on stdout (for a UI) and short progress on stderr.

Failures exit non-zero with one plain-English line and a fix; the traceback goes to logs/vbase.log.
"""
from __future__ import annotations

import argparse
import json
import sys
import traceback
from pathlib import Path

from .core import paths
from .core.errors import NeedsInput, VBaseError
from .core.log import attach_file, log


def _out(obj) -> None:
    sys.stdout.write(json.dumps(obj, indent=2, ensure_ascii=False, default=str) + "\n")


def _project(name: str):
    from .core.project import Project

    p = Path(name)
    if not p.is_absolute() and not (p / "project.json").exists():
        cand = paths.default_projects_dir() / name
        if (cand / "project.json").exists():
            p = cand
    return Project.open(p)


# ---------------------------------------------------------------- handlers
def cmd_setup(a):
    from .platform import setup

    return setup.run(check_only=a.check, skip_downloads=a.skip_downloads, tier=a.tier)


def cmd_bench(a):
    from .platform import bench

    return bench.run(quick=a.quick)


def cmd_update(a):
    from .platform import setup

    return setup.update()


def cmd_new(a):
    from .pipeline import intake

    return intake.new_project(a.project, a.videos, mode=a.mode, ref=a.ref, describe=a.describe, cta=a.cta,
                              cta_text=a.cta_text, handle=a.handle, qr_url=a.qr_url, logo=a.logo, profile=a.profile,
                              screenshots=a.screenshot or [], force=a.force)


def cmd_check_input(a):
    from .pipeline import intake

    return intake.check_file(Path(a.file), kind=a.kind)


def cmd_run(a):
    from .pipeline import runner

    return runner.run(_project(a.project), until=a.until, no_ai=a.no_ai)


def cmd_status(a):
    pr = _project(a.project)
    st = pr.state()
    st["timing"] = json.loads(pr.p("timing.json").read_text()) if pr.p("timing.json").exists() else {}
    st["usage"] = json.loads(pr.p("usage.json").read_text()) if pr.p("usage.json").exists() else {}
    return st


def _stage(name):
    def h(a):
        from .pipeline import runner

        return runner.run_stage(_project(a.project), name, force=getattr(a, "force", False), **{
            k: v for k, v in vars(a).items() if k in ("safe", "draft", "no_ai", "round")})
    return h


def cmd_pick(a):
    from .pipeline import runner

    return runner.pick(_project(a.project), a.look)


def cmd_plan_submit(a):
    from .pipeline import runner

    return runner.submit_plan(_project(a.project), Path(a.file))


def cmd_plan_context(a):
    from .plan import context

    return context.write_context(_project(a.project))


def cmd_critic_submit(a):
    from .pipeline import runner

    return runner.submit_fixes(_project(a.project), Path(a.file))


def cmd_notes(a):
    from .pipeline import runner

    return runner.notes(_project(a.project), a.text)


def cmd_usage(a):
    pr = _project(a.project)
    return pr.log_usage(a.stage, chars=a.chars, images=a.images, agent=a.agent)


def cmd_eval(a):
    from .eval import run_eval

    return run_eval.run(clips=Path(a.clips), phase=a.phase, fixtures=a.fixtures, modes=a.modes.split(","))


def cmd_fixtures(a):
    from .eval import fixtures

    return fixtures.make_all()


def cmd_recipes(a):
    from .recipes import harness, registry

    if a.action == "list":
        return {rid: {"purpose": r["purpose"], "layouts": r["layouts"], "gpu": r["gpu"]} for rid, r in registry.all_recipes().items()}
    if a.action == "menu":
        p = registry.write_menu()
        return {"path": str(p), "bytes": p.stat().st_size, "approx_tokens": p.stat().st_size // 4}
    if a.action == "test":
        out = Path(a.out or paths.DEMOS / "recipes" / "tests")
        rep = harness.test(a.ids or None, out, max_props=a.props)
        return {"passed": rep["passed"], "total": rep["total"], "report": str(out / "report.json"),
                "failed": {k: v for k, v in rep["recipes"].items() if not v["ok"]}}
    if a.action == "gallery":
        return harness.gallery(paths.DEMOS / "recipes", Path(a.out or paths.DEMOS / "recipes" / "tests"))
    raise VBaseError(f"unknown recipes action {a.action}")


def cmd_loops(a):
    from .loops import library

    if a.action == "list":
        return library.manifest()
    if a.action == "build":
        return library.build(a.ids or None, force=a.force)
    if a.action == "verify":
        return library.verify()
    raise VBaseError(f"unknown loops action {a.action}")


def cmd_looks(a):
    from .compose import looks

    return {lid: {k: looks.load_look(lid)[k] for k in ("name", "status", "description")} for lid in looks.list_looks()}


def cmd_study_ref(a):
    from .study import study_ref

    if a.house:
        return study_ref.study_house(Path(a.house))
    if a.project:
        return study_ref.study_project(_project(a.project))
    return study_ref.study_file(Path(a.file), Path(a.out))


def cmd_memory(a):
    from .memory import taste

    if a.action == "show":
        return taste.show()
    if a.action == "propose":
        return taste.propose()
    if a.action == "accept":
        return taste.accept(a.text)
    if a.action == "log":
        return taste.log_event(json.loads(a.text))
    raise VBaseError(f"unknown memory action {a.action}")


# ---------------------------------------------------------------- parser
def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(prog="vbase", description="VBase: talking-head video -> high-retention short.")
    sub = p.add_subparsers(dest="cmd", required=True)

    s = sub.add_parser("setup", help="first-run setup: detect machine, check tools, download models and libraries")
    s.add_argument("--check", action="store_true", help="only check, change nothing")
    s.add_argument("--skip-downloads", action="store_true")
    s.add_argument("--tier", choices=["low", "mid", "high"])
    s.set_defaults(fn=cmd_setup)
    s = sub.add_parser("bench", help="measure this machine and write its tier")
    s.add_argument("--quick", action="store_true")
    s.set_defaults(fn=cmd_bench)
    sub.add_parser("update", help="download only what changed in models and libraries").set_defaults(fn=cmd_update)

    s = sub.add_parser("new", help="create a project from the intake")
    s.add_argument("project")
    s.add_argument("videos", nargs="+")
    s.add_argument("--mode", choices=["match", "auto", "describe"], default="auto")
    s.add_argument("--ref")
    s.add_argument("--describe")
    s.add_argument("--cta", choices=["comment", "follow", "qr"], default="comment")
    s.add_argument("--cta-text")
    s.add_argument("--handle")
    s.add_argument("--qr-url")
    s.add_argument("--logo")
    s.add_argument("--profile")
    s.add_argument("--screenshot", action="append")
    s.add_argument("--force", action="store_true")
    s.set_defaults(fn=cmd_new)
    s = sub.add_parser("check-input", help="check one input file as it arrives (intake)")
    s.add_argument("file")
    s.add_argument("--kind", choices=["video", "image", "ref"], default="video")
    s.set_defaults(fn=cmd_check_input)

    s = sub.add_parser("run", help="run or resume the whole pipeline; pauses only at needs_input")
    s.add_argument("project")
    s.add_argument("--until")
    s.add_argument("--no-ai", action="store_true", help="use the rule-based planner and skip the vision critic (UI/CI)")
    s.set_defaults(fn=cmd_run)
    s = sub.add_parser("status", help="project state as JSON")
    s.add_argument("project")
    s.set_defaults(fn=cmd_status)

    for name, helptext in [("analyze", "build vup.json"), ("validate", "validate + repair edit_plan -> storyboard"),
                           ("previews", "3-look preview grid"), ("assets", "build recipes, loops, matte, music"),
                           ("compose", "write the HyperFrames project"), ("critic-measure", "measured checks"),
                           ("render", "render the video"), ("finish", "master audio, deliver")]:
        s = sub.add_parser(name, help=helptext)
        s.add_argument("project")
        s.add_argument("--force", action="store_true")
        if name == "compose":
            s.add_argument("--safe", action="store_true", help="draw the safe-zone guide (previews only)")
        if name == "render":
            s.add_argument("--draft", action="store_true")
        if name == "validate":
            s.add_argument("--no-ai", action="store_true")
        s.set_defaults(fn=_stage(name.replace("-", "_")))

    s = sub.add_parser("study-ref", help="measure a reference video (Match mode / house looks)")
    s.add_argument("project", nargs="?")
    s.add_argument("--file")
    s.add_argument("--out")
    s.add_argument("--house", help="folder of house reference shorts -> looks/house-study")
    s.set_defaults(fn=cmd_study_ref)
    s = sub.add_parser("plan-context", help="write the compact planning input for the orchestrator")
    s.add_argument("project")
    s.set_defaults(fn=cmd_plan_context)
    s = sub.add_parser("submit-plan", help="hand the orchestrator's edit_plan.json to the engine")
    s.add_argument("project")
    s.add_argument("file")
    s.set_defaults(fn=cmd_plan_submit)
    s = sub.add_parser("pick", help="answer the look pick")
    s.add_argument("project")
    s.add_argument("look")
    s.set_defaults(fn=cmd_pick)
    s = sub.add_parser("submit-fixes", help="hand the critic's fixes.json to the engine")
    s.add_argument("project")
    s.add_argument("file")
    s.set_defaults(fn=cmd_critic_submit)
    s = sub.add_parser("notes", help="customer notes -> targeted fix + re-render")
    s.add_argument("project")
    s.add_argument("text")
    s.set_defaults(fn=cmd_notes)
    s = sub.add_parser("usage", help="log Claude usage for a stage (§4.3)")
    s.add_argument("project")
    s.add_argument("stage")
    s.add_argument("--chars", type=int, default=0)
    s.add_argument("--images", type=int, default=0)
    s.add_argument("--agent", default="orchestrator")
    s.set_defaults(fn=cmd_usage)

    s = sub.add_parser("eval", help="run the eval harness (§15)")
    s.add_argument("--clips", default=str(paths.PLUGIN_ROOT / "test-clips"))
    s.add_argument("--phase", default="P1")
    s.add_argument("--fixtures", action="store_true", help="use the synthetic fixtures (structure mode)")
    s.add_argument("--modes", default="auto")
    s.set_defaults(fn=cmd_eval)
    s = sub.add_parser("fixtures", help="generate synthetic test fixtures")
    s.add_argument("action", choices=["make"])
    s.set_defaults(fn=cmd_fixtures)

    s = sub.add_parser("recipes", help="recipe library: list | menu | test [ids] | gallery")
    s.add_argument("action", choices=["list", "menu", "test", "gallery"])
    s.add_argument("ids", nargs="*")
    s.add_argument("--out")
    s.add_argument("--props", type=int, default=3)
    s.set_defaults(fn=cmd_recipes)
    s = sub.add_parser("loops", help="scene-loop library: list | build [ids] | verify")
    s.add_argument("action", choices=["list", "build", "verify"])
    s.add_argument("ids", nargs="*")
    s.add_argument("--force", action="store_true")
    s.set_defaults(fn=cmd_loops)
    sub.add_parser("looks", help="list looks").set_defaults(fn=cmd_looks)
    s = sub.add_parser("memory", help="taste memory: show | propose | accept <rule> | log <json>")
    s.add_argument("action", choices=["show", "propose", "accept", "log"])
    s.add_argument("text", nargs="?")
    s.set_defaults(fn=cmd_memory)
    return p


def main(argv=None) -> int:
    args = build_parser().parse_args(argv)
    log_dir = paths.user_home() / "logs"
    if getattr(args, "project", None):
        try:
            log_dir = _project(args.project).p("logs")
        except VBaseError:
            pass
    attach_file(log_dir)
    try:
        res = args.fn(args)
        if res is not None:
            _out(res)
        return 0
    except NeedsInput as n:
        _out({"ok": True, "needs_input": {"type": n.kind, **n.payload}})
        return 0
    except VBaseError as e:
        log.debug(traceback.format_exc())
        print(e.line(), file=sys.stderr)
        _out(e.as_dict())
        return e.exit_code
    except KeyboardInterrupt:
        print("✗ Stopped.", file=sys.stderr)
        return 130
    except Exception as e:  # noqa: BLE001
        log.debug(traceback.format_exc())
        print(f"✗ Unexpected error: {type(e).__name__}: {str(e)[:200]}  Fix: see {log_dir / 'vbase.log'} and send it to support.",
              file=sys.stderr)
        _out({"ok": False, "code": "unexpected", "reason": f"{type(e).__name__}: {e}"})
        return 1


if __name__ == "__main__":
    sys.exit(main())
