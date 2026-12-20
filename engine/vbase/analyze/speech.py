"""Speech map (Silero VAD) and the pause list (§13.1)."""
from __future__ import annotations

from pathlib import Path

import numpy as np

from ..core.log import log
from ..core.media import load_wav


def vad(wav: Path) -> tuple[list[list[float]], str]:
    """Speech intervals in seconds. Silero VAD (MIT); energy-based fallback if it cannot load."""
    y, sr = load_wav(wav, sr=16000)
    try:
        import torch
        from silero_vad import get_speech_timestamps, load_silero_vad

        model = load_silero_vad()
        ts = get_speech_timestamps(torch.from_numpy(y), model, sampling_rate=16000, threshold=0.45,
                                   min_speech_duration_ms=60, min_silence_duration_ms=60, speech_pad_ms=10,
                                   return_seconds=True)
        return [[round(t["start"], 3), round(t["end"], 3)] for t in ts], "silero"
    except Exception:  # noqa: BLE001
        log.exception("silero VAD failed, using energy VAD")
        return energy_vad(y, sr), "energy"


def energy_vad(y: np.ndarray, sr: int, hop: float = 0.01, thresh_db: float = -40.0) -> list[list[float]]:
    n = int(sr * hop)
    frames = len(y) // n
    rms = np.sqrt(np.mean(y[: frames * n].reshape(frames, n) ** 2, axis=1) + 1e-12)
    db = 20 * np.log10(rms)
    ref = np.percentile(db, 95)
    on = db > max(thresh_db, ref - 30)
    out, start = [], None
    for i, v in enumerate(on):
        if v and start is None:
            start = i
        elif not v and start is not None:
            if (i - start) * hop >= 0.06:
                out.append([round(start * hop, 3), round(i * hop, 3)])
            start = None
    if start is not None:
        out.append([round(start * hop, 3), round(frames * hop, 3)])
    return out


def pauses(words: list[dict], duration: float) -> list[dict]:
    """Every gap between consecutive words, labelled intra- or inter-sentence; plus lead and tail."""
    out = []
    if words and words[0]["start"] > 0.02:
        out.append({"after": None, "before": words[0]["id"], "start": 0.0, "end": words[0]["start"],
                    "dur": round(words[0]["start"], 3), "kind": "lead"})
    for a, b in zip(words, words[1:]):
        gap = b["start"] - a["end"]
        if gap <= 0.0:
            continue
        kind = "inter" if a.get("sentence") != b.get("sentence") else "intra"
        out.append({"after": a["id"], "before": b["id"], "start": a["end"], "end": b["start"], "dur": round(gap, 3), "kind": kind})
    if words and duration - words[-1]["end"] > 0.02:
        out.append({"after": words[-1]["id"], "before": None, "start": words[-1]["end"], "end": duration,
                    "dur": round(duration - words[-1]["end"], 3), "kind": "tail"})
    return out
