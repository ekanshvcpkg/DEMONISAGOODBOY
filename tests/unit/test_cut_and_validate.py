import json

from vbase.core.media import FPS
from vbase.cut.tighten import build_edl, expand_ids


def words(spec):
    """spec: list of (text, start, end, sentence)."""
    return [{"id": f"w{i+1}", "text": t, "start": s, "end": e, "sentence": sid, "flags": []} for i, (t, s, e, sid) in enumerate(spec)]


W = words([("Three", 0.10, 0.40, "s1"), ("skills", 0.45, 0.80, "s1"), ("pay.", 0.85, 1.20, "s1"),
           ("Um,", 1.90, 2.20, "s2"), ("Excel", 2.80, 3.20, "s2"), ("is", 3.25, 3.40, "s2"), ("first.", 3.45, 3.90, "s2"),
           ("Comment", 5.50, 5.90, "s3"), ("now.", 5.95, 6.30, "s3")])


def test_expand_ranges():
    ids = [w["id"] for w in W]
    assert expand_ids(["w2-w4", "w9", "w99"], ids) == {"w2", "w3", "w4", "w9"}


def test_edl_caps_gaps_and_is_frame_exact():
    e = build_edl(W, {"w4"}, duration=7.0)
    assert e["words"][0]["f0"] <= int(0.15 * FPS)  # speech on frame 0
    assert e["frames"] == sum(s["src_f1"] - s["src_f0"] for s in e["segments"])
    out = {w["id"]: w for w in e["words"]}
    # inter-sentence gap capped at 0.20 s (+1 frame rounding)
    assert (out["w5"]["f0"] - out["w3"]["f1"]) <= int(0.20 * FPS) + 2
    assert (out["w8"]["f0"] - out["w7"]["f1"]) <= int(0.20 * FPS) + 2
    assert "w4" not in out


def test_dramatic_pause_kept_once():
    e = build_edl(W, {"w4"}, dramatic_after="w7", duration=7.0)
    out = {w["id"]: w for w in e["words"]}
    gap = (out["w8"]["f0"] - out["w7"]["f1"]) / FPS
    assert 0.45 <= gap <= 0.85 and e["dramatic_used"]


def _vup():
    return {"source": {"duration": 7.0}, "words": json.loads(json.dumps(W)),
            "prosody": {"emphasis_candidates": {"s1": ["w2"], "s2": ["w5"], "s3": ["w8"]}}}


def test_validate_repairs_and_metrics():
    from vbase.compose.looks import load_look
    from vbase.validate.validate import validate

    plan = {"keep": {"drop_word_ids": ["w4"]}, "theme": {"look_candidates": ["redroom"]},
            "title_card": {"text": "THE ONE SKILL EMPLOYERS PAY MORE FOR", "until_word": "w3"},
            "beats": [{"id": "b1", "from": "w1", "to": "w3", "purpose": "hook", "layout": "FULL_GRAPHIC", "visual": {"recipe": None}},
                      {"id": "b2", "from": "w5", "to": "w7", "purpose": "stat", "layout": "SPLIT",
                       "visual": {"recipe": "data.big_number", "props": {"value": 1, "land_at": "w5", "bogus": 1}}},
                      {"id": "b3", "from": "w99", "to": "w99", "purpose": "cta", "layout": "AROLL_FULL", "visual": {"recipe": None}}],
            "cta": {"type": "comment", "text": "Which one?", "from": "w8"}}
    sb, rep = validate(_vup(), plan, look=load_look("redroom"))
    whats = " | ".join(r["what"] for r in rep["repairs"])
    assert "not allowed for hook" in whats or "face must be on screen" in whats  # hook forced to A-roll
    assert "do not exist; removed" in whats           # unknown ids never expand to the whole video
    assert "SPLIT is off" in whats                      # split swapped
    assert "unknown keys dropped" in whats or "props repaired" in whats
    b = {x["id"]: x for x in sb["beats"]}
    assert b["b1"]["layout"].startswith("AROLL")
    assert b["b2"]["key"]["land_at"] >= 0
    assert sb["beats"][0]["f0"] == 0 and sb["beats"][-1]["f1"] == sb["frames"]
    for a, c in zip(sb["beats"], sb["beats"][1:]):
        assert a["f1"] == c["f0"]                        # contiguous
    assert all(1 <= len(c["words"]) <= 3 for c in sb["captions"])
    assert sb["cta"]["props"]["question"] == "Which one?"
    sents = {w["sentence"] for w in sb["words"]}
    assert {w["sentence"] for w in sb["words"] if w["emphasis"]} == sents  # one emphasis per sentence


def test_text_card_limit():
    from vbase.recipes import registry
    from vbase.compose.looks import load_look
    from vbase.validate.validate import validate

    tc = [rid for rid, r in registry.all_recipes().items() if r.get("text_card")]
    if not tc:
        return  # no text-only cards in the library at all (allowed)
    rid = tc[0]
    plan = {"keep": {"drop_word_ids": []}, "theme": {"look_candidates": ["redroom"]},
            "beats": [{"id": f"b{i}", "from": f"w{i}", "to": f"w{i}", "purpose": "explanation", "layout": "FULL_GRAPHIC",
                       "visual": {"recipe": rid, "props": {}}} for i in range(1, 10)],
            "cta": {"type": "comment"}}
    sb, _ = validate(_vup(), plan, look=load_look("redroom"))
    assert sum(1 for b in sb["beats"] if b.get("text_card")) <= 1
