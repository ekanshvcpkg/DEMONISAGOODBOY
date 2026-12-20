"""Rule-based planner (no AI). Used by the walking skeleton, `vbase run --no-ai`, CI and a UI without a chat.

It is deliberately simple and safe: drop flagged words, hook = first sentence (text behind head), list
sentences -> the look's chapter map, numbers -> a data card, known cities -> a map, other sentences
alternate scene loops and punch-ins, last sentence -> CTA. Validation repairs the rest. The orchestrator's
plan replaces it whenever Claude is available.
"""
from __future__ import annotations

import json
import re

from ..core import paths
from ..compose.looks import load_look
from ..recipes import registry

ORD = {"one": 1, "first": 1, "two": 2, "second": 2, "three": 3, "third": 3, "four": 4, "fourth": 4, "five": 5, "fifth": 5}
NUMW = {"one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "seven": 7, "eight": 8, "nine": 9, "ten": 10,
        "twenty": 20, "thirty": 30, "forty": 40, "fifty": 50, "sixty": 60, "hundred": 100}


def _clean(t: str) -> str:
    return re.sub(r"[^\w₹$€%'.-]", "", t).strip(".")


def _cities() -> dict[str, str]:
    p = paths.ASSETS / "geo" / "cities.json"
    if not p.exists():
        return {}
    out = {}
    data = json.loads(p.read_text())
    for c in (data["cities"] if isinstance(data, dict) else data):
        for n in [c["name"], *c.get("aliases", [])]:
            out[n.lower()] = c["name"]
    return out


def _has(rid: str) -> bool:
    return rid in registry.all_recipes()


def _props_for(rid: str, wanted: dict) -> dict:
    return registry.map_props(rid, wanted)


def plan(vup: dict, cfg: dict, look_candidates: list[str] | None = None) -> dict:
    words = vup["words"]
    wmap = {w["id"]: w for w in words}
    drop = [w["id"] for w in words if set(w.get("flags", [])) & {"filler", "retake", "false_start", "other_voice"}]
    dset = set(drop)
    sents = []
    for s in vup["sentences"]:
        ids = [w["id"] for w in words if w.get("sentence") == s["id"] and w["id"] not in dset]
        if ids:
            sents.append({"id": s["id"], "ids": ids, "text": " ".join(wmap[i]["text"] for i in ids)})
    looks = look_candidates or ["redroom", "constellation", "atlas"]
    look = load_look(looks[0])
    chapter = look.get("chapter_map") if _has(look.get("chapter_map", "")) else None
    loops = look.get("scene_loops", [])
    cities = _cities()
    emph = vup.get("prosody", {}).get("emphasis_candidates", {})

    # list items: sentences starting "number N" / "first", item = first capitalised word after "is"
    items, item_sent = [], {}
    for s in sents:
        toks = [_clean(wmap[i]["text"]).lower() for i in s["ids"]]
        if len(toks) >= 2 and ((toks[0] == "number" and toks[1] in ORD) or toks[0] in ("first", "second", "third", "fourth", "fifth")):
            n = ORD.get(toks[1] if toks[0] == "number" else toks[0], len(items) + 1)
            after = s["ids"][toks.index("is") + 1:] if "is" in toks else s["ids"][2:]
            name = next((_clean(wmap[i]["text"]) for i in after if wmap[i]["text"][:1].isupper()), _clean(wmap[after[0]]["text"]) if after else f"#{n}")
            items.append(name)
            item_sent[s["id"]] = (len(items), next((i for i in after if _clean(wmap[i]["text"]) == name), s["ids"][-1]))

    beats = []
    loop_i = 0
    for k, s in enumerate(sents):
        bid = f"b{len(beats) + 1}"
        e = [c for c in emph.get(s["id"], []) if c in s["ids"]][:1]
        base = {"id": bid, "from": s["ids"][0], "to": s["ids"][-1], "emphasis": e}
        toks = [_clean(wmap[i]["text"]) for i in s["ids"]]
        nums = [(i, t) for i, t in zip(s["ids"], toks) if re.fullmatch(r"[₹$€]?\d[\d,.]*[kKLM%]?", t)]
        found_cities = [cities[t.lower()] for t in toks if t.lower() in cities]
        if k == 0:
            beats.append({**base, "purpose": "hook", "layout": "AROLL_TEXT_BEHIND", "visual": {"recipe": None},
                          "behind_head": e})
        elif k == len(sents) - 1:
            beats.append({**base, "purpose": "cta", "layout": "AROLL_FULL", "visual": {"recipe": None}})
        elif s["id"] in item_sent and chapter:
            active, at = item_sent[s["id"]]
            beats.append({**base, "purpose": "list_item", "layout": "FULL_GRAPHIC", "emphasis": [at],
                          "visual": {"recipe": chapter, "props": _props_for(chapter, {"items": items, "active": active, "land_at": at})}})
        elif nums and _has("data.big_number"):
            wid, t = nums[0]
            nxt = s["ids"][s["ids"].index(wid) + 1] if s["ids"].index(wid) + 1 < len(s["ids"]) else None
            unit = _clean(wmap[nxt]["text"]).upper()[:10] if nxt else ""
            rest = " ".join(_clean(wmap[i]["text"]) for i in s["ids"][s["ids"].index(wid) + 2:])[:28]
            beats.append({**base, "purpose": "stat", "layout": "FULL_GRAPHIC", "emphasis": [wid],
                          "visual": {"recipe": "data.big_number", "props": {"value": t, "unit": unit, "label": rest.lower(), "land_at": wid}}})
        elif len(found_cities) >= 1 and _has("place.city_pin_map"):
            beats.append({**base, "purpose": "place", "layout": "FULL_BROLL",
                          "visual": {"recipe": "place.city_pin_map", "props": _props_for("place.city_pin_map", {"cities": found_cities[:4]})}})
        elif loops and k % 2 == 1:
            beats.append({**base, "purpose": "mood", "layout": "FULL_BROLL", "visual": {"recipe": None, "loop": loops[loop_i % len(loops)]}})
            loop_i += 1
        else:
            beats.append({**base, "purpose": "personal_story", "layout": "AROLL_PUNCHIN", "visual": {"recipe": None}})

    hook_words = [_clean(wmap[i]["text"]) for i in sents[0]["ids"]] if sents else []
    key = [w for w in hook_words if re.fullmatch(r"[₹$€]?\d[\d,.]*\w*", w) or (w[:1].isupper() and len(w) > 3)][:3]
    title = " ".join(x.upper() for x in key) or "WATCH THIS"
    title = (f"{title} — what nobody tells you").split()
    title = " ".join(title[:9]) if len(title) >= 6 else " ".join(title + ["before", "you", "start", "anything"])[:60]
    last = sents[-1]["ids"][0] if sents else words[-1]["id"]
    cta = cfg.get("cta", {"type": "comment"})
    return {
        "keep": {"drop_word_ids": drop, "dramatic_pause_after": (vup.get("prosody", {}).get("dramatic_pause_candidates") or [None])[0],
                 "hook_hoist": None},
        "theme": {"topic": sents[0]["text"][:80] if sents else "", "tone": "urgent", "accent_override": None, "look_candidates": looks[:3]},
        "title_card": {"text": title, "until_word": sents[0]["ids"][-1]} if sents else None,
        "beats": beats,
        "cta": {"type": cta.get("type", "comment"), "text": cta.get("text") or "Which one are you starting with?",
                "from": last, **({"handle": cta["handle"]} if cta.get("handle") else {}), **({"url": cta["url"]} if cta.get("url") else {})},
        "summary": "rule-based plan (no AI)",
    }
