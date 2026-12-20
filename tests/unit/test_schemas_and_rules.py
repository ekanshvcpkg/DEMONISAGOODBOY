import json

from vbase.core import paths
from vbase.core.schemas import errors, schema, validate_props


def test_all_schemas_load():
    for f in paths.SCHEMAS.glob("*.schema.json"):
        assert schema(f.name.replace(".schema.json", ""))["type"] == "object"


def test_rules_files_consistent():
    t = json.loads((paths.RULES / "timing_rules.json").read_text())
    assert t["gap_intra_max_s"] == 0.12 and t["gap_inter_max_s"] == 0.20
    assert t["first_cutaway_max_s"] == 4.5 and t["max_static_gap_s"] == 2.5
    g = json.loads((paths.RULES / "layout_grammar.json").read_text())
    assert g["allowed"]["hook"][0] == "AROLL_TEXT_BEHIND" and g["allowed"]["list_item"] == ["FULL_GRAPHIC"]
    s = json.loads((paths.RULES / "safe_zones.json").read_text())["9:16"]
    assert (s["top"], s["bottom_y"], s["left"], s["right_rail"]["y_from"]) == (220, 1470, 35, 1155)


def test_looks_valid():
    from vbase.compose.looks import list_looks, load_look

    looks = list_looks()
    assert len(looks) >= 5
    for l in looks:
        s = load_look(l)
        assert not errors("style", s)
        assert s["palette"]["accent"].startswith("#")


def test_props_defaults_filled():
    sch = {"type": "object", "required": ["v"], "properties": {"v": {"type": "number"}, "u": {"type": "string", "default": "X"}}}
    p, e = validate_props(sch, {"v": 3})
    assert p == {"v": 3, "u": "X"} and not e
    _, e = validate_props(sch, {})
    assert any("required" in x for x in e)
