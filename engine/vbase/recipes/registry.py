"""Recipe library (§10): load recipe.json files, validate props, build scenes, write the planner's menu.

The AI never designs an asset: it picks a recipe id + props; this module (plain code) builds it.
"""
from __future__ import annotations

import json
import tempfile
from functools import lru_cache
from pathlib import Path

from ..core import paths
from ..core.errors import VBaseError
from ..core.proc import node, run
from ..core.schemas import errors as schema_errors
from ..core.schemas import validate_props


@lru_cache(maxsize=1)
def all_recipes() -> dict[str, dict]:
    out = {}
    for f in sorted(paths.RECIPES.glob("*/*/recipe.json")):
        r = json.loads(f.read_text(encoding="utf-8"))
        r["_dir"] = str(f.parent)
        out[r["id"]] = r
    return out


def get(rid: str) -> dict:
    r = all_recipes().get(rid)
    if not r:
        raise VBaseError(f"Unknown recipe '{rid}'.", "Pick an id from recipes/menu.json.", code="unknown_recipe")
    return r


def check_manifest(r: dict) -> list[str]:
    clean = {k: v for k, v in r.items() if not k.startswith("_")}
    errs = schema_errors("recipe", clean)
    d = Path(r["_dir"])
    for f in ("build.mjs", "test_props.json"):
        if not (d / f).exists():
            errs.append(f"missing {f}")
    if r.get("fallback") and r["fallback"] not in all_recipes():
        errs.append(f"fallback {r['fallback']} does not exist")
    if r.get("css3d_fallback") and r["css3d_fallback"] not in all_recipes():
        errs.append(f"css3d_fallback {r['css3d_fallback']} does not exist")
    return errs


def props_for(rid: str, props: dict) -> tuple[dict, list[str]]:
    r = get(rid)
    return validate_props(r["props"], props)


ALIASES = {
    "items": ["items", "labels", "steps", "cities", "stops", "points", "rows"],
    "active": ["active", "active_index", "index"],
    "value": ["value", "to", "number"], "unit": ["unit", "suffix"], "label": ["label", "caption", "title"],
    "land_at": ["land_at", "key_at", "highlight_at", "press_at"],
    "cities": ["cities", "items", "places", "pins"],
    "text": ["text", "question", "title", "headline", "line"],
    "handle": ["handle"], "url": ["url", "qr_text"],
}


def map_props(rid: str, wanted: dict) -> dict:
    """Map generic engine-side names (text, items, value, ...) onto this recipe's own prop names.

    Unknown names are dropped, lists are trimmed to maxItems, list items become objects when the schema says so.
    """
    sch = get(rid)["props"].get("properties", {})
    out: dict = {}
    for k, v in wanted.items():
        if v is None:
            continue
        for cand in ALIASES.get(k, [k]):
            if cand in sch and cand not in out:
                spec = sch[cand]
                if spec.get("type") == "array" and isinstance(v, list):
                    it = spec.get("items", {})
                    if it.get("type") == "object":
                        keyname = next((x for x in ("label", "name", "city", "text", "title") if x in it.get("properties", {})), None)
                        if keyname:
                            v = [x if isinstance(x, dict) else {keyname: x} for x in v]
                    if spec.get("maxItems"):
                        v = v[: spec["maxItems"]]
                elif isinstance(v, str) and spec.get("maxLength"):
                    v = v[: spec["maxLength"]]
                out[cand] = v
                break
    return out


def build_scenes(jobs: list[dict], hf_dir: Path) -> list[dict]:
    """jobs: [{recipe, cid, props, duration, layout, style, key, loop, seed}] -> compositions/<cid>.html."""
    payload = []
    for j in jobs:
        r = get(j["recipe"])
        ctx = {k: v for k, v in j.items() if k != "recipe"}
        payload.append({"recipe_dir": r["_dir"], "out": str(hf_dir / "compositions" / f"{j['cid']}.html"), "ctx": ctx})
    with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False, encoding="utf-8") as f:
        json.dump(payload, f)
        jobs_file = f.name
    cp = run([node(), paths.RECIPES / "_kit" / "build.mjs", jobs_file], check=False, what="build recipes")
    Path(jobs_file).unlink(missing_ok=True)
    try:
        rep = json.loads(cp.stdout or "[]")
    except json.JSONDecodeError as e:
        raise VBaseError("The recipe builder crashed.", "See logs/vbase.log.", code="recipe_build_crash") from e
    bad = [x for x in rep if not x["ok"]]
    if bad:
        raise VBaseError(f"Recipe build failed for {Path(bad[0]['out']).stem}: {bad[0]['error'].splitlines()[0]}",
                         "Run `vbase recipes test <id>` to reproduce.", code="recipe_build_failed")
    return rep


def write_menu(dst: Path | None = None) -> Path:
    """recipes/menu.json: compact menu for the single planning pass (<= 6k tokens, §9.1)."""
    dst = dst or (paths.RECIPES / "menu.json")
    items = []
    for rid, r in all_recipes().items():
        items.append({"id": rid, "for": r["purpose"], "layouts": r["layouts"], "dur": r["duration"],
                      "props": r.get("props_hint") or _hint(r["props"]), "tags": r["tags"][:5],
                      **({"text_card": True} if r.get("text_card") else {})})
    loops = []
    man = paths.LOOPS / "manifest.json"
    if man.exists():
        for l in json.loads(man.read_text())["loops"]:
            if l.get("alpha"):
                continue
            loops.append({"id": l["id"], "moods": l.get("moods", [])[:4]})
    menu = {"recipes": items, "loops": loops,
            "notes": "Pick recipe ids and props; never timestamps. land_at/key props take word ids. "
                     "Prefer type.kinetic_line for ideas and aroll.screen_zoom on the customer's own footage; cards only "
                     "when they carry real information. Loops (visual.loop) are opt-in via constraints.loops."}
    dst.write_text(json.dumps(menu, separators=(",", ":"), ensure_ascii=False), encoding="utf-8")
    return dst


def _hint(sch: dict) -> str:
    req = set(sch.get("required", []))
    parts = []
    for k, v in (sch.get("properties") or {}).items():
        t = v.get("type", "any")
        t = "|".join(t) if isinstance(t, list) else t
        parts.append(f"{k}{'' if k in req else '?'}:{t}")
    return ", ".join(parts)
