"""`vbase validate`: edit_plan.json -> storyboard.json (frames) + validate_report.json (every repair) (§9.3).

The AI picks word ids; this code turns them into frames and repairs everything it safely can.
Only a missing *required* prop goes back to the AI, for that one beat (max 2 tries), then the recipe's fallback.
"""
from __future__ import annotations

import copy
import re
from pathlib import Path

from ..core import paths
from ..core.media import FPS
from ..core.project import read_json
from ..core.schemas import errors as schema_errors
from ..cut.tighten import build_edl, energy_minimizer, expand_ids, speech_edges
from ..recipes import registry

WID = re.compile(r"^w\d+$")


class Report:
    def __init__(self):
        self.repairs: list[dict] = []
        self.warnings: list[str] = []
        self.beat_errors: dict[str, list[str]] = {}

    def fix(self, beat: str | None, what: str, **kw):
        self.repairs.append({"beat": beat, "what": what, **kw})

    def warn(self, msg: str):
        self.warnings.append(msg)


def grammar() -> dict:
    return read_json(paths.RULES / "layout_grammar.json")


def rules() -> dict:
    return read_json(paths.RULES / "timing_rules.json")


def canon_purpose(p: str) -> str:
    return grammar()["purpose_aliases"].get(p, p)


def validate(vup: dict, plan: dict, *, look: dict, wav: Path | None = None, tries: dict | None = None,
             split_enabled: bool = False, max_tries: int = 2) -> tuple[dict, dict]:
    G, R = grammar(), rules()
    rep = Report()
    tries = tries or {}
    plan = copy.deepcopy(plan)
    for e in schema_errors("edit_plan", plan)[:20]:
        rep.warn(f"schema: {e}")
    words = vup["words"]
    all_ids = [w["id"] for w in words]
    wmap = {w["id"]: w for w in words}

    # ---------- 1. keep / cut ----------
    drop = expand_ids(plan.get("keep", {}).get("drop_word_ids", []), all_ids)
    unknown = [x for x in plan.get("keep", {}).get("drop_word_ids", []) if x.split("-")[0] not in wmap]
    if unknown:
        rep.fix(None, "ignored unknown drop ids", ids=unknown)
    for w in words:  # safety net: auto-drop hard fillers/retakes the plan forgot
        if w["id"] not in drop and set(w.get("flags", [])) & {"filler", "retake"}:
            drop.add(w["id"])
            rep.fix(None, "dropped flagged word the plan kept", word=w["id"], text=w["text"], flags=w["flags"])
    dram = plan.get("keep", {}).get("dramatic_pause_after")
    if dram and (dram not in wmap or dram in drop):
        rep.fix(None, "dramatic pause word not kept; ignored", word=dram)
        dram = None
    edl = build_edl(words, drop, dramatic_after=dram, hoist=plan.get("keep", {}).get("hook_hoist"),
                    duration=vup["source"]["duration"], energy_min=energy_minimizer(wav) if wav else None,
                    edges=speech_edges(wav) if wav else None)
    out_words = edl["words"]
    total = edl["frames"]
    kept_ids = [w["id"] for w in out_words]
    pos = {wid: i for i, wid in enumerate(kept_ids)}
    owmap = {w["id"]: w for w in out_words}

    # ---------- 2. beats: ids exist, map to kept words, contiguous cover ----------
    beats = []
    for b in plan.get("beats", []):
        b = copy.deepcopy(b)
        b["purpose"] = canon_purpose(b.get("purpose", "explanation"))
        fa, ta = b.get("from") in wmap, b.get("to") in wmap
        if not fa and not ta:
            rep.fix(b.get("id"), "beat word ids do not exist; removed", **{"from": b.get("from"), "to": b.get("to")})
            continue
        if not fa or not ta:
            known = b["from"] if fa else b["to"]
            rep.fix(b.get("id"), "unknown word id; beat clamped to its known edge", **{"from": known, "to": known})
            b["from"] = b["to"] = known
        ids = _range(all_ids, b.get("from"), b.get("to"))
        kept_in = [i for i in ids if i in pos]
        if not kept_in:
            rep.fix(b.get("id"), "beat has no kept words; removed")
            continue
        if kept_in[0] != b.get("from") or kept_in[-1] != b.get("to"):
            rep.fix(b["id"], "moved edges onto kept words", **{"from": kept_in[0], "to": kept_in[-1]})
        b["from"], b["to"] = min(kept_in, key=pos.get), max(kept_in, key=pos.get)
        beats.append(b)
    beats.sort(key=lambda b: pos[b["from"]])
    # remove overlaps (later beat starts after earlier ends)
    clean = []
    for b in beats:
        if clean and pos[b["from"]] <= pos[clean[-1]["to"]]:
            if pos[b["to"]] <= pos[clean[-1]["to"]]:
                rep.fix(b["id"], "beat inside another beat; removed")
                continue
            nf = kept_ids[pos[clean[-1]["to"]] + 1]
            rep.fix(b["id"], "overlapping start moved", **{"from": nf})
            b["from"] = nf
        clean.append(b)
    beats = clean
    if not beats:
        beats = [{"id": "b1", "from": kept_ids[0], "to": kept_ids[-1], "purpose": "hook", "layout": "AROLL_FULL", "visual": {"recipe": None}}]
        rep.fix("b1", "plan had no usable beats; one A-roll beat created")
    # fill gaps by extending the previous beat (or the first beat backwards)
    if pos[beats[0]["from"]] > 0:
        rep.fix(beats[0]["id"], "extended back to cover the first words", **{"from": kept_ids[0]})
        beats[0]["from"] = kept_ids[0]
    for a, b in zip(beats, beats[1:]):
        if pos[b["from"]] > pos[a["to"]] + 1:
            nt = kept_ids[pos[b["from"]] - 1]
            rep.fix(a["id"], "extended to fill an uncovered gap", to=nt)
            a["to"] = nt
    if pos[beats[-1]["to"]] < len(kept_ids) - 1:
        rep.fix(beats[-1]["id"], "extended to the last word", to=kept_ids[-1])
        beats[-1]["to"] = kept_ids[-1]

    # ---------- 3. frames ----------
    def frames_of(bs):
        for i, b in enumerate(bs):
            b["f0"] = 0 if i == 0 else owmap[b["from"]]["f0"]
        for i, b in enumerate(bs):
            b["f1"] = bs[i + 1]["f0"] if i + 1 < len(bs) else total

    frames_of(beats)

    # ---------- 4. merge beats shorter than 0.6 s ----------
    min_f = int(R["min_beat_s"] * FPS)
    changed = True
    while changed and len(beats) > 1:
        changed = False
        for i, b in enumerate(beats):
            if b["f1"] - b["f0"] < min_f:
                j = i - 1 if i > 0 else i + 1
                keep, gone = (beats[j], b) if j < i else (beats[j], b)
                if j < i:
                    keep["to"] = b["to"]
                else:
                    keep["from"] = b["from"]
                keep.setdefault("emphasis", []).extend(b.get("emphasis", []))
                rep.fix(b["id"], f"shorter than {R['min_beat_s']}s; merged into {keep['id']}")
                beats.pop(i)
                frames_of(beats)
                changed = True
                break

    # ---------- 5. layout grammar + recipes + props ----------
    text_cards = 0
    for b in beats:
        allowed = G["allowed"].get(b["purpose"], ["AROLL_FULL"])
        if b.get("layout") == "SPLIT" and not split_enabled:
            rep.fix(b["id"], "SPLIT is off unless asked for; swapped", layout=allowed[0])
            b["layout"] = allowed[0]
        if b.get("layout") not in allowed and b.get("layout") != "BROLL_WITH_VOICE_CAPTIONS":
            rep.fix(b["id"], f"layout {b.get('layout')} not allowed for {b['purpose']}; swapped", layout=allowed[0])
            b["layout"] = allowed[0]
        vis = b.setdefault("visual", {"recipe": None})
        rid = vis.get("recipe")
        if b["purpose"] in G["face_required"] and b["layout"] not in ("AROLL_FULL", "AROLL_PUNCHIN", "AROLL_TEXT_BEHIND"):
            rep.fix(b["id"], "face must be on screen for the hook/CTA", layout="AROLL_FULL")
            b["layout"] = "AROLL_FULL"
        if rid:
            rid = _resolve_recipe(b, rid, rep, tries, max_tries)
            vis["recipe"] = rid
        if rid:
            r = registry.get(rid)
            if r.get("text_card"):
                text_cards += 1
                if text_cards > R["max_text_cards"]:
                    fb = r.get("fallback")
                    rep.fix(b["id"], "more than one text-only card; swapped to fallback", recipe=fb)
                    vis["recipe"] = fb
        if b["layout"] in ("FULL_GRAPHIC", "FULL_BROLL") and not vis.get("recipe") and not vis.get("loop"):
            loop = (look.get("scene_loops") or [None])[0]
            if loop:
                vis["loop"] = loop
                b["layout"] = "BROLL_WITH_VOICE_CAPTIONS" if b["layout"] == "FULL_BROLL" else b["layout"]
                rep.fix(b["id"], "full-screen beat had no visual; gave it the look's scene loop", loop=loop)
            else:
                b["layout"] = "AROLL_PUNCHIN"
                rep.fix(b["id"], "full-screen beat had no visual; made it a punch-in")

    # ---------- 5b. human-edit rules (anti "AI look") ----------
    beats = _human_rules(beats, vup, edl, plan, rep, frames_of)

    # ---------- 6. duration clamp to recipe range ----------
    i = 0
    while i < len(beats):
        b = beats[i]
        rid = b["visual"].get("recipe")
        if rid:
            lo, hi = registry.get(rid)["duration"]
            dur = (b["f1"] - b["f0"]) / FPS
            if dur > hi + 0.05:
                # end the recipe at the last word boundary inside its max; the rest becomes an A-roll punch-in
                ids = _range(kept_ids, b["from"], b["to"])
                cut_at = None
                for wid in ids[1:]:
                    if (owmap[wid]["f0"] - b["f0"]) / FPS <= hi:
                        cut_at = wid
                if cut_at and cut_at != ids[0]:
                    rest = {"id": f"{b['id']}r", "from": cut_at, "to": b["to"], "purpose": "personal_story",
                            "layout": "AROLL_PUNCHIN", "visual": {"recipe": None}, "emphasis": []}
                    b["to"] = kept_ids[pos[cut_at] - 1]
                    beats.insert(i + 1, rest)
                    frames_of(beats)
                    rep.fix(b["id"], f"longer than {rid}'s max {hi}s; ended at a word boundary, rest is a punch-in", split_at=cut_at)
            elif dur < lo - 0.05:
                rep.warn(f"{b['id']}: {dur:.2f}s is shorter than {rid}'s minimum {lo}s (kept; the recipe compresses)")
        i += 1

    # ---------- 7. emphasis (one per sentence) + behind-head ----------
    emph_by_sent: dict[str, str] = {}
    for b in beats:
        for wid in b.get("emphasis", []) or []:
            if wid in owmap:
                s = owmap[wid]["sentence"]
                if s not in emph_by_sent:
                    emph_by_sent[s] = wid
                else:
                    rep.fix(b["id"], "second emphasis word in a sentence ignored", word=wid)
    cands = vup.get("prosody", {}).get("emphasis_candidates", {})
    for s in {w["sentence"] for w in out_words}:
        if s not in emph_by_sent:
            pick = next((c for c in cands.get(s, []) if c in owmap), None)
            if pick:
                emph_by_sent[s] = pick
                rep.fix(None, "sentence had no emphasis; took the prosody candidate", sentence=s, word=pick)
    emph = set(emph_by_sent.values())
    behind = set()
    for b in beats:
        for wid in b.get("behind_head", []) or []:
            if wid in owmap and b["layout"] == "AROLL_TEXT_BEHIND":
                behind.add(wid)
                emph.add(wid)
    for w in out_words:
        w["emphasis"] = w["id"] in emph
        w["behind_head"] = w["id"] in behind

    # ---------- 8. pacing: first cutaway, max gap without a visual event ----------
    beats = _pacing(beats, kept_ids, owmap, total, emph, rep, frames_of)

    # ---------- 9. captions ----------
    hide_layouts = set(look.get("captions", {}).get("hide_on", ["FULL_GRAPHIC"]))
    caps = _captions(out_words, beats, hide_layouts, look)
    low_overlays = {"ovl.lower_label", "ovl.side_callout"}
    for c in caps:  # a lower-third / callout owns the lower band while it is up: captions would collide
        b = next((x for x in beats if x["f0"] <= c["f0"] < x["f1"]), None)
        if b and (b["layout"] == "AROLL_LOWER_LABEL" or b["visual"].get("recipe") in low_overlays):
            c["hidden"] = True
    for c in caps:  # a full-screen live recipe carries its own words: voice captions would collide with it
        b = next((x for x in beats if x["f0"] <= c["f0"] < x["f1"]), None)
        if b and b["layout"] == "FULL_BROLL" and b["visual"].get("recipe"):
            c["hidden"] = True

    # ---------- 10. title card + CTA ----------
    title = None
    tc = plan.get("title_card")
    if tc and tc.get("text"):
        until = tc.get("until_word")
        f1 = owmap[until]["f1"] + 6 if until in owmap else min(total, int(3.0 * FPS))
        n_words = len(tc["text"].split())
        if not 6 <= n_words <= 9:
            rep.warn(f"title card has {n_words} words (rule: 6-9)")
        hook_text = " ".join(w["text"].lower().strip(".,!?") for w in out_words if w["f0"] < f1)
        overlap = _overlap(tc["text"], hook_text)
        if overlap > 0.6:
            rep.warn(f"title card repeats {overlap:.0%} of the spoken hook (rule: never the same words)")
        props = {"text": tc["text"], **(tc.get("props") or {})}
        if "hook.title_card" in registry.all_recipes():
            props = {**registry.map_props("hook.title_card", props), **{k: v for k, v in (tc.get("props") or {}).items()}}
        title = {"text": tc["text"], "f0": 0, "f1": max(int(1.2 * FPS), f1), "recipe": "hook.title_card", "props": props}
    cta = None
    pc = plan.get("cta") or {}
    if pc.get("type"):
        start = owmap[pc["from"]]["f0"] if pc.get("from") in owmap else max(0, total - int(3.0 * FPS))
        rid = {"comment": "cta.comment_card", "follow": "cta.follow_card", "qr": "cta.qr_card"}[pc["type"]]
        props = {"text": pc.get("text"), "handle": pc.get("handle"), "url": pc.get("url"), **(pc.get("props") or {})}
        if rid in registry.all_recipes():
            props = registry.map_props(rid, props)
            props, errs = registry.props_for(rid, props)
            if errs:
                rep.warn(f"CTA props for {rid}: {errs[0]}")
        card_in = min(total - int(1.0 * FPS), start + int(0.5 * FPS))  # let the CTA's emphasis word land first
        cta = {"type": pc["type"], "f0": card_in, "f1": total, "recipe": rid, "props": props, "sentence_f0": start}
        for c in caps:  # the CTA card holds the message; any caption under it would collide
            if c["f1"] > card_in and c["f0"] >= start:
                if c["f0"] >= card_in:
                    c["hidden"] = True
                else:
                    c["f1"] = min(c["f1"], card_in)
        # the CTA beat keeps the face on screen
        for b in beats:
            if b["f0"] <= start < b["f1"] and b["layout"] not in ("AROLL_FULL", "AROLL_PUNCHIN"):
                if (b["f1"] - start) / max(1, b["f1"] - b["f0"]) > 0.5:
                    rep.fix(b["id"], "CTA needs the face on screen", layout="AROLL_FULL")
                    b["layout"], b["visual"] = "AROLL_FULL", {"recipe": None}

    # ---------- 11. key moments, matte needs, treatments ----------
    for b in beats:
        b["needs_matte"] = b["layout"] in G["matte_layouts"]
        b["treatment"] = {"AROLL_PUNCHIN": "punch_in", "AROLL_TEXT_BEHIND": "push_in_slow"}.get(b["layout"])
        rid0 = b["visual"].get("recipe")
        if rid0 and rid0 in registry.all_recipes() and registry.get(rid0).get("kind") == "aroll":
            b["treatment"] = rid0.split(".", 1)[1]
        props = b["visual"].get("props") or {}
        key = {}
        for k, v in props.items():
            if isinstance(v, str) and WID.match(v):
                if v in owmap:
                    key[k] = round(max(0.0, (owmap[v]["f0"] - b["f0"]) / FPS), 3)
                else:
                    rep.fix(b["id"], f"prop {k} points at a cut word; key moment uses the default", word=v)
        b["key"] = key
        b["spoken"] = " ".join(owmap[w]["text"] for w in _range(kept_ids, b["from"], b["to"]))
        b["text_card"] = bool(b["visual"].get("recipe") and registry.get(b["visual"]["recipe"]).get("text_card"))

    events = _events(beats, out_words, caps, title)
    metrics = _metrics(beats, out_words, caps, events, total, edl, title)
    sb = {
        "fps": FPS, "width": 1080, "height": 1920, "frames": total, "duration": round(total / FPS, 3),
        "look": None, "look_candidates": plan.get("theme", {}).get("look_candidates", []),
        "accent_override": plan.get("theme", {}).get("accent_override"),
        "segments": edl["segments"], "cuts": edl["cuts"], "words": out_words,
        "beats": [{k: b.get(k) for k in ("id", "purpose", "layout", "f0", "f1", "from", "to", "needs_matte", "treatment",
                                         "key", "spoken", "text_card")}
                  | {"emphasis": b.get("emphasis") or [], "behind_head": b.get("behind_head") or []}
                  | {"recipe": b["visual"].get("recipe"), "props": b["visual"].get("props") or {}, "loop": b["visual"].get("loop")}
                  for b in beats],
        "captions": caps, "title_card": title, "cta": cta, "visual_events": events,
        "dramatic_pause": {"after": dram} if dram and edl.get("dramatic_used") else None,
        "metrics": metrics,
    }
    report = {"ok": not rep.beat_errors, "repairs": rep.repairs, "warnings": rep.warnings,
              "beat_errors": rep.beat_errors, "metrics": metrics}
    return sb, report


# ---------------------------------------------------------------- helpers
FULL_COVER = ("FULL_GRAPHIC", "FULL_BROLL", "BROLL_WITH_VOICE_CAPTIONS")
OVERLAY_KINDS = ("aroll",)
OVERLAY_CATS = ("ovl", "cta", "hook", "aroll", "type")


def footage_share(b: dict, vup: dict, segments: list[dict]) -> float:
    """Share of a beat (output frames) that lands on the customer's own footage (no-face shots)."""
    from ..compose.aroll import out_to_src_time

    shots = [s for s in vup.get("shots", []) if s["kind"] == "footage"]
    if not shots or b["f1"] <= b["f0"]:
        return 0.0
    n = hit = 0
    for f in range(b["f0"], b["f1"], 3):
        t = out_to_src_time(segments, f)
        n += 1
        hit += any(s["start"] <= t < s["end"] for s in shots)
    return hit / max(1, n)


def _human_rules(beats, vup, edl, plan, rep, frames_of):
    """Rules that stop the edit looking machine-made (owner review of the first real edit):
    1. the customer's own footage (screen recordings, phone, B-roll) is never covered by stock loops or full-screen
       cards: it stays on screen; only overlays / callouts / zooms go on it;
    2. scene loops are opt-in (constraints.loops): a loop-only beat becomes real footage (punch-in);
    3. no template twice within 20 s (the chapter map is the one recurring template by design)."""
    cons = plan.get("constraints") or {}
    allow_loops = bool(cons.get("loops"))
    for b in beats:
        vis = b["visual"]
        rid = vis.get("recipe")
        cat = rid.split(".", 1)[0] if rid else None
        if footage_share(b, vup, edl["segments"]) > 0.5 and b["layout"] in FULL_COVER:
            rep.fix(b["id"], "beat lies on the customer's own footage: kept the footage on screen (no full-screen cover)",
                    was=b["layout"], recipe=rid)
            b["layout"] = "AROLL_FULL"
            vis["loop"] = None
            if rid and cat not in OVERLAY_CATS:
                vis["recipe"], vis["props"] = None, {}
            b["purpose"] = b["purpose"] if b["purpose"] in ("cta", "hook") else "personal_story"
        if not vis.get("recipe") and vis.get("loop") and not allow_loops:
            rep.fix(b["id"], "stock scene loops are opt-in; used the real footage with a punch-in instead", loop=vis["loop"])
            vis["loop"] = None
            b["layout"] = "AROLL_PUNCHIN"
            if b["purpose"] in ("mood", "place", "proof", "product", "explanation"):
                b["purpose"] = "personal_story"
    last_seen: dict[str, int] = {}
    for b in beats:
        rid = b["visual"].get("recipe")
        if not rid or rid.startswith("chapter.") or rid.startswith("aroll."):
            continue
        prev = last_seen.get(rid)
        if prev is not None and b["f0"] - prev < 20 * FPS:
            fb = registry.get(rid).get("fallback")
            if fb and fb != rid and (last_seen.get(fb) is None or b["f0"] - last_seen[fb] >= 20 * FPS):
                props, errs = registry.props_for(fb, registry.map_props(fb, b["visual"].get("props") or {}))
                if not errs and b["layout"] in registry.get(fb)["layouts"]:
                    rep.fix(b["id"], f"{rid} was used less than 20 s ago; swapped to {fb}")
                    b["visual"]["recipe"], b["visual"]["props"] = fb, props
                    last_seen[fb] = b["f0"]
                    continue
            rep.fix(b["id"], f"{rid} was used less than 20 s ago; replaced by a punch-in on the footage")
            b["visual"] = {"recipe": None}
            b["layout"] = "AROLL_PUNCHIN"
            continue
        last_seen[rid] = b["f0"]
    frames_of(beats)
    return beats


def _range(ids: list[str], a: str | None, b: str | None) -> list[str]:
    if a not in ids:
        a = ids[0]
    if b not in ids:
        b = ids[-1]
    i, j = ids.index(a), ids.index(b)
    return ids[min(i, j): max(i, j) + 1]


def _resolve_recipe(b: dict, rid: str, rep: Report, tries: dict, max_tries: int) -> str | None:
    seen = set()
    while rid and rid not in seen:
        seen.add(rid)
        try:
            r = registry.get(rid)
        except Exception:  # noqa: BLE001
            rep.fix(b["id"], f"unknown recipe {rid}; layout kept, no recipe")
            return None
        if b["layout"] not in r["layouts"]:
            alt = next((l for l in r["layouts"] if l in grammar()["allowed"].get(b["purpose"], [])), None)
            if alt:
                rep.fix(b["id"], f"{rid} cannot do {b['layout']}; used {alt}", layout=alt)
                b["layout"] = alt
            else:
                rep.fix(b["id"], f"{rid} does not fit {b['purpose']}/{b['layout']}; trying fallback {r.get('fallback')}")
                rid = r.get("fallback")
                continue
        props, errs = registry.props_for(rid, b["visual"].get("props") or {})
        missing = [e for e in errs if "required" in e]
        other = [e for e in errs if "required" not in e]
        if other:
            # repairable: drop unknown keys, truncate long strings, then re-check
            props = _repair_props(r["props"], props)
            props, errs = registry.props_for(rid, props)
            missing = [e for e in errs if "required" in e]
            if errs and not missing:
                rep.fix(b["id"], f"props still invalid for {rid}: {errs[0]}; trying fallback")
                rid = r.get("fallback")
                continue
            rep.fix(b["id"], "props repaired (unknown keys dropped / long text trimmed)")
        if missing:
            n = tries.get(b["id"], 0)
            if n < max_tries:
                rep.beat_errors[b["id"]] = [f"{rid}: {e}" for e in missing]
                return rid
            rep.fix(b["id"], f"required props still missing after {n} tries; fallback {r.get('fallback')}")
            rid = r.get("fallback")
            continue
        b["visual"]["props"] = props
        return rid
    return None


def _repair_props(sch: dict, props: dict) -> dict:
    out = {}
    for k, v in props.items():
        spec = (sch.get("properties") or {}).get(k)
        if spec is None and sch.get("additionalProperties") is False:
            continue
        if isinstance(v, str) and spec and spec.get("maxLength"):
            v = v[: spec["maxLength"]]
        if isinstance(v, list) and spec and spec.get("maxItems"):
            v = v[: spec["maxItems"]]
        out[k] = v
    return out


def _pacing(beats, kept_ids, owmap, total, emph, rep, frames_of):
    R = rules()
    cut_l = set(grammar()["cutaway_layouts"])
    first_ok = int(R["first_cutaway_max_s"] * FPS)
    first = next((b for b in beats[1:] if b["layout"] in cut_l), None)
    if (first is None or first["f0"] > first_ok) and total > first_ok + FPS:
        # split the beat that covers ~4.0 s at the nearest word boundary; the second half becomes a punch-in
        target = int(4.0 * FPS)
        host = next((b for b in beats if b["f0"] < target < b["f1"]), None)
        if host and host["layout"] in ("AROLL_FULL", "AROLL_TEXT_BEHIND", "AROLL_PUNCHIN"):
            ids = _range(kept_ids, host["from"], host["to"])
            cand = min(ids[1:] or ids, key=lambda w: abs(owmap[w]["f0"] - target)) if len(ids) > 1 else None
            if cand and owmap[cand]["f0"] - host["f0"] >= int(0.6 * FPS):
                new = {"id": f"{host['id']}p", "from": cand, "to": host["to"], "purpose": host["purpose"],
                       "layout": "AROLL_PUNCHIN", "visual": {"recipe": None}, "emphasis": []}
                host["to"] = kept_ids[kept_ids.index(cand) - 1]
                beats.insert(beats.index(host) + 1, new)
                frames_of(beats)
                rep.fix(host["id"], "first cutaway came after 4.5 s; punch-in inserted", at=cand)
    # max gap without a visual event: split long A-roll beats into alternating full/punch-in at word boundaries
    max_gap = int(R["max_static_gap_s"] * FPS)
    i = 0
    while i < len(beats):
        b = beats[i]
        if b["layout"] in ("AROLL_FULL", "AROLL_PUNCHIN", "AROLL_TEXT_BEHIND") and b["f1"] - b["f0"] > max_gap:
            ids = _range(kept_ids, b["from"], b["to"])
            # emphasis slams inside the beat already count as events
            ev = sorted([b["f0"]] + [owmap[w]["f0"] for w in ids if w in emph] + [b["f1"]])
            gaps = [(y - x) for x, y in zip(ev, ev[1:])]
            if max(gaps) > max_gap:
                target = b["f0"] + int(2.0 * FPS)
                cand = [w for w in ids[1:] if owmap[w]["f0"] - b["f0"] >= int(0.6 * FPS) and b["f1"] - owmap[w]["f0"] >= int(0.6 * FPS)]
                if cand:
                    w = min(cand, key=lambda x: abs(owmap[x]["f0"] - target))
                    nl = "AROLL_FULL" if b["layout"] == "AROLL_PUNCHIN" else "AROLL_PUNCHIN"
                    new = {"id": f"{b['id']}s", "from": w, "to": b["to"], "purpose": b["purpose"], "layout": nl,
                           "visual": {"recipe": None}, "emphasis": [x for x in b.get("emphasis", []) if x in ids[ids.index(w):]]}
                    b["to"] = kept_ids[kept_ids.index(w) - 1]
                    beats.insert(i + 1, new)
                    frames_of(beats)
                    rep.fix(b["id"], "over 2.5 s without a visual change; alternated punch-in", at=w)
                    continue
        i += 1
    return beats


def _captions(out_words, beats, hide_layouts, look) -> list[dict]:
    lo, hi = look.get("captions", {}).get("words_per_group", [1, 3])
    groups, cur = [], []

    def flush():
        if cur:
            groups.append(list(cur))
            cur.clear()

    for i, w in enumerate(out_words):
        if w["emphasis"]:
            flush()
            groups.append([w])
            continue
        cur.append(w)
        nxt = out_words[i + 1] if i + 1 < len(out_words) else None
        end_sent = w["text"].rstrip().endswith((".", "!", "?")) or (nxt and nxt["sentence"] != w["sentence"])
        pause = nxt and (nxt["f0"] - w["f1"]) >= 5
        if len(cur) >= hi or end_sent or pause or (nxt and nxt["emphasis"]):
            flush()
    flush()
    caps = []
    EMPH_MIN = 15  # an emphasis word stays at least 0.5 s (readable); the next groups stack below it meanwhile
    emph_until = -1
    for gi, g in enumerate(groups):
        f0 = g[0]["f0"]
        nxt0 = groups[gi + 1][0]["f0"] if gi + 1 < len(groups) else None
        f1 = min(nxt0, g[-1]["f1"] + 9) if nxt0 is not None else g[-1]["f1"] + 9
        f1 = max(f1, f0 + 6)
        is_emph = len(g) == 1 and g[0]["emphasis"]
        if is_emph:
            f1 = max(f1, f0 + EMPH_MIN)
            nxt_emph = next((gg[0]["f0"] for gg in groups[gi + 1:] if len(gg) == 1 and gg[0]["emphasis"]), None)
            if nxt_emph is not None:
                f1 = min(f1, nxt_emph)
        layout = next((b["layout"] for b in beats if b["f0"] <= f0 < b["f1"]), "AROLL_FULL")
        caps.append({"f0": f0, "f1": f1, "words": [w["id"] for w in g],
                     "emphasis": g[0]["id"] if is_emph else None,
                     "behind_head": bool(len(g) == 1 and g[0]["behind_head"]), "hidden": layout in hide_layouts,
                     "below_emphasis": bool(not is_emph and f0 < emph_until)})
        if is_emph:
            emph_until = f1
    return caps


def _events(beats, words, caps, title) -> list[dict]:
    ev = []
    for b in beats:
        ev.append({"f": b["f0"], "kind": f"beat:{b['layout']}", "beat": b["id"]})
        for k, t in (b.get("key") or {}).items():
            ev.append({"f": b["f0"] + int(round(t * FPS)), "kind": f"key:{k}", "beat": b["id"]})
    for c in caps:
        if c["emphasis"] and not c["hidden"]:
            ev.append({"f": c["f0"], "kind": "emphasis", "beat": ""})
    if title:
        ev.append({"f": title["f0"], "kind": "title_in", "beat": ""})
        ev.append({"f": title["f1"], "kind": "title_out", "beat": ""})
    ev.sort(key=lambda e: e["f"])
    return ev


def _metrics(beats, words, caps, events, total, edl, title) -> dict:
    G = grammar()
    cut_l = set(G["cutaway_layouts"])
    first_cut = next((b["f0"] for b in beats[1:] if b["layout"] in cut_l), None)
    fs = sorted({e["f"] for e in events} | {total})
    gaps = [(y - x) / FPS for x, y in zip(fs, fs[1:])]
    full = sum(b["f1"] - b["f0"] for b in beats if b["layout"] in G["full_cover_layouts"])
    sents = {w["sentence"] for w in words}
    emph_s = {w["sentence"] for w in words if w["emphasis"]}
    return {
        "duration_s": round(total / FPS, 2),
        "first_word_s": round(words[0]["f0"] / FPS, 3) if words else None,
        "title_card_in_s": round(title["f0"] / FPS, 3) if title else None,
        "first_cutaway_s": round(first_cut / FPS, 2) if first_cut is not None else None,
        "max_static_gap_s": round(max(gaps), 2) if gaps else None,
        "change_intervals_s": [round(g, 2) for g in gaps],
        "wpm": edl["wpm"],
        "broll_share": round(full / total, 3) if total else 0,
        "caption_words_max": max((len(c["words"]) for c in caps), default=0),
        "emphasis_rate": round(len(emph_s) / max(1, len(sents)), 2),
        "text_cards": sum(1 for b in beats if b.get("text_card")),
        "beats": len(beats),
        "layouts": {l: sum(1 for b in beats if b["layout"] == l) for l in {b["layout"] for b in beats}},
    }


def _overlap(a: str, b: str) -> float:
    ta = {t for t in re.findall(r"[a-z0-9]+", a.lower()) if len(t) > 2}
    tb = set(re.findall(r"[a-z0-9]+", b.lower()))
    return len(ta & tb) / max(1, len(ta))
