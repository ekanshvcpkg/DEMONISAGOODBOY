import numpy as np


def test_emphasis_fits_width():
    from vbase.compose.captions import fit_emphasis, text_width

    for w in ["COMMENT", "EVERYTHING", "2026", "UNDERSTANDING"]:
        s = fit_emphasis(w, "Anton", 300)
        assert text_width(w, "Anton", s) <= 941


def test_sfx_density_and_lanes():
    from vbase.audio.sfx import lanes, place

    sb = {"beats": [{"f0": i * 30, "f1": i * 30 + 30, "layout": "FULL_GRAPHIC" if i % 2 else "AROLL_FULL",
                     "recipe": "chapter.red_room_cards", "key": {"land_at": 0.3}} for i in range(20)],
          "captions": [{"f0": i * 15, "emphasis": "w1", "hidden": False} for i in range(40)], "title_card": {"f0": 0}}
    ev = place(sb, None, 4)
    ts = sorted(e["t"] for e in ev)
    for t in [x / 10 for x in range(0, 700)]:  # every 10 s window, sliding in 0.1 s steps
        assert sum(1 for u in ts if t <= u < t + 10.0) <= 4
    out = lanes([dict(e) for e in ev], {"whoosh_short": 0.35, "pop": 0.12, "click": 0.04, "hit": 0.7, "swoosh_up": 0.6, "soft_impact": 0.5})
    assert all("lane" in e for e in out)


def test_sfx_pack_synthesis_deterministic():
    from vbase.audio.sfx import NAMES, synth

    for n in NAMES:
        a, b = synth(n), synth(n)
        assert np.allclose(a, b) and np.abs(a).max() <= 0.71


def test_voice_over_music_metric():
    from vbase.audio.mix import voice_over_music
    from vbase.core.media import SR

    t = np.arange(SR * 4) / SR
    v = (0.3 * np.sin(2 * np.pi * 200 * t)).astype(np.float32)
    m = (0.03 * np.sin(2 * np.pi * 60 * t)).astype(np.float32)
    r = voice_over_music(v, m)
    assert r["ok"] and r["min_db"] > 15


def test_detect_gpu_paths_mocked():
    from vbase.platform.detect import check_tools, gpu_info, torch_index

    assert gpu_info("windows", "amd64", nvidia_smi="NVIDIA GeForce RTX 3060, 12288")["kind"] == "cuda"
    assert gpu_info("windows", "amd64", nvidia_smi="")["kind"] == "none"
    assert gpu_info("linux", "x86_64", nvidia_smi="")["kind"] == "none"
    assert gpu_info("macos", "arm64")["kind"] == "mps"
    assert gpu_info("macos", "x86_64")["kind"] == "none"
    assert "cu12" in torch_index("cuda") and "cpu" in torch_index("none")
    tools = check_tools("windows", {"ffmpeg": None, "ffprobe": None, "node": "20.1.0", "uv": "0.5.0"})
    bad = {t["tool"]: t for t in tools if not t["ok"]}
    assert set(bad) == {"ffmpeg", "ffprobe", "node"}
    assert bad["ffmpeg"]["install"].startswith("winget")


def test_bench_tiers():
    from vbase.platform.bench import settings_for, tier_from

    assert tier_from(32, "cuda", 12, 8, 40, True, 40) == "high"
    assert tier_from(16, "none", 8, 3, 20, True, 5) == "mid"
    assert tier_from(8, "none", 2, 0.8, 5, False, 0) == "low"
    assert settings_for("low", "none", 4, False)["whisper_model"] == "small.en"


def test_hf_wrapper_refuses_beacon_and_forces_describe_false(monkeypatch):
    from vbase.core import proc
    from vbase.core.errors import VBaseError

    try:
        proc.hf(["events", "--skill=x"], cwd=proc.paths.PLUGIN_ROOT)
        assert False
    except VBaseError as e:
        assert e.code == "hf_forbidden"
    seen = {}

    def fake_run(cmd, **kw):
        seen["cmd"] = cmd

        class R:
            stdout, stderr, returncode = "{}", "", 0
        return R()

    monkeypatch.setattr(proc, "run", fake_run)
    proc.hf(["snapshot", "--at", "1"], cwd=proc.paths.PLUGIN_ROOT)
    assert "--describe" in seen["cmd"] and seen["cmd"][seen["cmd"].index("--describe") + 1] == "false"


def test_relisten_matching():
    from vbase.critic.relisten import _match, _norm

    assert _norm("Number 1 is Excel.") == ["number", "one", "is", "excel"]
    r, miss, extra = _match(["number", "three", "is", "python"], ["number", "three", "is", "pithon"])
    assert r == 1.0 and not miss


def test_gradient_map_lut(tmp_path):
    from vbase.compose.looks import gradient_map_lut

    p = gradient_map_lut(["#000000", "#FF0000", "#FFFFFF"], tmp_path / "g.cube")
    lines = [l for l in p.read_text().splitlines() if l and l[0].isdigit()]
    assert len(lines) == 33 ** 3
    assert lines[0].split() == ["0.000000", "0.000000", "0.000000"] and lines[-1].split() == ["1.000000", "1.000000", "1.000000"]


def test_taste_memory_cycle(tmp_path, monkeypatch):
    monkeypatch.setenv("VBASE_HOME", str(tmp_path))
    from vbase.memory import taste

    taste.log_event({"kind": "notes", "text": "make the captions bigger please", "project": "a"})
    taste.log_event({"kind": "notes", "text": "bigger captions again", "project": "b"})
    props = taste.propose()["proposals"]
    assert props and "bigger" in props[0]["rule"].lower()
    taste.accept(props[0]["rule"])
    assert props[0]["rule"] in taste.rules()
