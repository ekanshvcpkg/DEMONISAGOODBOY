"""Golden test on the synthetic TTS fixture (structure mode). The real golden tests on hand-labelled clips are
PENDING-INPUT (§20 P2); this one proves the detectors and the cut engine end to end on known ground truth."""
import json

import pytest

from tests.conftest import GEN


@pytest.mark.slow
def test_fillers_and_retake_found(fixture_vup):
    w = fixture_vup["words"]
    flagged = {x["text"].lower().strip(",.") for x in w if "filler" in x.get("flags", [])}
    assert {"um", "uh"} <= flagged or len(fixture_vup.get("gap_sounds", [])) >= 1
    retake = [x["text"].lower().strip(",.") for x in w if "retake" in x.get("flags", [])]
    assert retake[:3] == ["number", "two", "is"]
    # the hook sentence is transcribed (guards the prompt-drops-first-sentence bug)
    assert w[0]["text"].lower().startswith("three")


@pytest.mark.slow
def test_cut_engine_wpm_and_no_speech_at_edges(fixture_vup):
    from pathlib import Path

    from vbase.cut.tighten import build_edl, energy_minimizer, speech_edges

    drop = {x["id"] for x in fixture_vup["words"] if set(x.get("flags", [])) & {"filler", "retake"}}
    wav = Path(fixture_vup["_wav"])
    e = build_edl(fixture_vup["words"], drop, duration=fixture_vup["source"]["duration"],
                  energy_min=energy_minimizer(wav), edges=speech_edges(wav))
    assert 195 <= e["wpm"] <= 230
    import numpy as np

    from vbase.core.media import load_wav

    y, sr = load_wav(wav, sr=16000)
    hop = 80
    n = len(y) // hop
    db = 20 * np.log10(np.sqrt(np.mean(y[: n * hop].reshape(n, hop) ** 2, axis=1)) + 1e-12)
    thr = max(np.percentile(db, 10) + 10, np.percentile(db, 95) - 30)
    for k, s in enumerate(e["segments"][:-1]):
        i = int(s["src_f1"] / 30 * 200)
        assert db[i:i + 6].max() < thr, f"speech right after cut {k}"
