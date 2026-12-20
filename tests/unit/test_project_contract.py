import json


def test_state_events_stage_cache(tmp_path):
    from vbase.core.project import Project, hash_files
    from vbase.core.schemas import errors

    pr = Project(tmp_path / "p").ensure()
    pr.save_config({"name": "p", "videos": ["x.mp4"], "mode": "auto", "cta": {"type": "comment"}})
    st = pr.set_state(stage="plan", progress=0.3, needs_input={"type": "pick_look", "options": ["a", "b", "c"]})
    assert not errors("state", {k: v for k, v in st.items() if k != "updated"} | {"updated": st["updated"]})
    pr.event("x", a=1)
    pr.event("y", b=2)
    assert [e["kind"] for e in pr.events()] == ["x", "y"]
    f = pr.p("inputs", "a.txt")
    f.write_text("1")
    h = hash_files([f])
    pr.mark_done("analyze", h, ["inputs/a.txt"], 1.0)
    assert pr.is_fresh("analyze", h)
    f.write_text("2")
    assert not pr.is_fresh("analyze", hash_files([f]))


def test_write_json_numpy(tmp_path):
    import numpy as np

    from vbase.core.project import read_json, write_json

    write_json(tmp_path / "a.json", {"b": np.bool_(True), "f": np.float32(1.5), "arr": np.arange(3)})
    assert read_json(tmp_path / "a.json") == {"b": True, "f": 1.5, "arr": [0, 1, 2]}


def test_intake_rejects_bad_inputs(tmp_path):
    from vbase.pipeline.intake import check_file

    r = check_file(tmp_path / "missing.mp4")
    assert not r["ok"] and "not found" in r["problems"][0]
    (tmp_path / "a.txt").write_text("x")
    assert not check_file(tmp_path / "a.txt")["ok"]
    assert not check_file("https://www.instagram.com/reel/abc", "ref")["ok"]
