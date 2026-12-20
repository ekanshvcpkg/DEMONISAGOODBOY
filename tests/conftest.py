import json
import os
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
GEN = ROOT / "tests" / "fixtures" / "generated"


def pytest_configure(config):
    config.addinivalue_line("markers", "slow: needs the synthetic fixture video + models (minutes)")


@pytest.fixture(scope="session")
def fixture_vup(tmp_path_factory):
    """Analyse the synthetic TTS fixture once per session (cached next to the fixture)."""
    cache = GEN / "vup_cache.json"
    if cache.exists():
        return json.loads(cache.read_text())
    from vbase.analyze.vup import analyze
    from vbase.core.project import Project
    from vbase.eval.fixtures import make_all

    if not (GEN / "synth_talk_9x16.mp4").exists():
        make_all()
    pr = Project(tmp_path_factory.mktemp("proj")).ensure()
    pr.save_config({"name": "t", "videos": [str(GEN / "synth_talk_9x16.mp4")], "mode": "auto", "cta": {"type": "comment"}})
    vup = analyze(pr)
    vup["_wav"] = str(pr.p("work", "audio.wav"))
    import shutil

    shutil.copy2(pr.p("work", "audio.wav"), GEN / "vup_cache_audio.wav")
    vup["_wav"] = str(GEN / "vup_cache_audio.wav")
    cache.write_text(json.dumps(vup))
    return vup
