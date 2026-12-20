"""The compact input for the orchestrator's ONE planning pass (§9.1), written to plan/context.json.

Contents: words (id, text, start, end, flags), sentences, takes, pauses > 0.3 s, prosody emphasis candidates,
face summary, audio warnings, mode inputs, the recipe menu path and the plan rules path. The orchestrator reads
this + sheets/aroll.jpg + recipes/menu.json + rules/plan-rules.md and writes plan/edit_plan.json.
"""
from __future__ import annotations

import json

from ..core import paths
from ..core.project import Project, read_json, write_json
from ..compose.looks import list_looks, load_look
from ..recipes import registry


def write_context(pr: Project) -> dict:
    vup = read_json(pr.p("analysis", "vup.json"))
    cfg = pr.config
    menu = registry.write_menu()
    words = [[w["id"], w["text"], round(w["start"], 2), round(w["end"], 2)] + ([",".join(w["flags"])] if w.get("flags") else [])
             for w in vup["words"]]
    looks = {}
    for lid in list_looks():
        s = load_look(lid)
        looks[lid] = {"name": s["name"], "topics": s.get("topics", []), "tones": s.get("tones", []), "chapter_map": s.get("chapter_map")}
    ctx = {
        "how_to_read": "words = [id, text, start_s, end_s, flags?]. Pick word ids, never timestamps.",
        "duration_s": vup["source"]["duration"],
        "words": words,
        "sentences": [[s["id"], s["from"], s["to"], s["text"]] for s in vup["sentences"]],
        "takes": vup.get("takes", []),
        "long_pauses": [[p["after"], round(p["dur"], 2)] for p in vup["pauses"] if p["dur"] > 0.3 and p["kind"] in ("intra", "inter")],
        "gap_sounds_after": [g["after"] for g in vup.get("gap_sounds", [])],
        "emphasis_candidates": vup.get("prosody", {}).get("emphasis_candidates", {}),
        "dramatic_pause_candidates": vup.get("prosody", {}).get("dramatic_pause_candidates", []),
        "face": vup.get("face", {}).get("summary", {}),
        "shots": vup.get("shots", []),
        "audio_warnings": vup.get("audio_quality", {}).get("warnings", []),
        "visual_warnings": vup.get("visual", {}).get("warnings", []),
        "mode": cfg["mode"],
        "describe": cfg.get("describe"),
        "match_style": str(pr.p("analysis", "ref_style", "style.json")) if cfg["mode"] == "match" else None,
        "images": cfg.get("images", {}),
        "cta": cfg["cta"],
        "looks": looks,
        "files": {"menu": str(menu), "rules": str(paths.RULES / "plan-rules.md"), "aroll_sheet": vup["sheets"]["aroll"],
                  "schema": str(paths.SCHEMAS / "edit_plan.schema.json"), "write_plan_to": str(pr.p("plan", "edit_plan.json"))},
    }
    write_json(pr.p("plan", "context.json"), ctx)
    size = len(json.dumps(ctx))
    return {"context": str(pr.p("plan", "context.json")), "chars": size, "menu": str(menu), "menu_chars": menu.stat().st_size}
