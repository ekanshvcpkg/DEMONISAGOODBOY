import json

from vbase.core import paths
from vbase.recipes import registry


def test_every_recipe_manifest_valid():
    bad = {rid: registry.check_manifest(r) for rid, r in registry.all_recipes().items()}
    bad = {k: v for k, v in bad.items() if v}
    assert not bad, bad


def test_library_size_and_categories():
    rs = registry.all_recipes()
    assert len(rs) >= 30
    cats = {r["category"] for r in rs.values()}
    assert {"chapter", "data", "place", "diag", "aroll"} <= cats


def test_fallbacks_never_text_cards_and_exist():
    rs = registry.all_recipes()
    for rid, r in rs.items():
        fb = r.get("fallback")
        if fb:
            assert fb in rs, (rid, fb)
            assert not rs[fb].get("text_card"), (rid, fb)


def test_test_props_valid_for_every_recipe():
    for rid, r in registry.all_recipes().items():
        tp = json.loads((paths.RECIPES / r["category"] / rid.split(".", 1)[1] / "test_props.json").read_text())
        assert len(tp) >= 2, rid
        for p in tp:
            _, errs = registry.props_for(rid, p)
            assert not errs, (rid, p, errs)


def test_menu_under_6k_tokens(tmp_path):
    m = registry.write_menu(tmp_path / "menu.json")
    assert m.stat().st_size / 4 <= 6000


def test_map_props_aliases():
    assert registry.map_props("cta.comment_card", {"text": "Which one?", "url": None}) == {"question": "Which one?"}
