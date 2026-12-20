"""Prosody with librosa (§11.3): per-word pitch / loudness / stretch -> emphasis and dramatic-pause candidates."""
from __future__ import annotations

import re
from pathlib import Path

import numpy as np

from ..core.media import load_wav

STOP = set("""a an the and or but so to of in on at for with from by is are was were be been am it its this that these those
i you he she we they me him her us them my your our their as if then than not no yes do does did have has had will would
can could should just very really also there here what which who whom whose when where why how all any some""".split())

NUMWORDS = set("""zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen
eighteen nineteen twenty thirty forty fifty sixty seventy eighty ninety hundred thousand million billion lakh crore percent""".split())


def _z(x: np.ndarray) -> np.ndarray:
    s = np.nanstd(x)
    return (x - np.nanmean(x)) / (s if s > 1e-9 else 1.0)


def analyse(words: list[dict], sentences: list[dict], wav: Path) -> dict:
    y, sr = load_wav(wav, sr=16000)
    hop = 160  # 10 ms
    import librosa

    f0 = librosa.yin(y, fmin=70, fmax=400, sr=sr, frame_length=1024, hop_length=hop)
    rms = librosa.feature.rms(y=y, frame_length=1024, hop_length=hop)[0]
    rms_db = 20 * np.log10(rms + 1e-9)
    voiced = rms_db > np.percentile(rms_db, 60) - 15
    f0 = np.where(voiced[: len(f0)], f0, np.nan)

    feats = []
    for w in words:
        i0, i1 = int(w["start"] * 100), max(int(w["start"] * 100) + 1, int(w["end"] * 100))
        p = f0[i0:i1]
        p = p[~np.isnan(p)] if p.size else p
        clean = re.sub(r"[^a-z0-9]", "", w["text"].lower())
        feats.append({
            "pitch": float(np.median(p)) if p.size else np.nan,
            "rms": float(np.max(rms_db[i0:i1])) if i1 > i0 else np.nan,
            "stretch": (w["end"] - w["start"]) / max(1, len(clean)),
            "content": 0.0 if clean in STOP else 1.0,
            "number": 1.0 if (clean.isdigit() or clean in NUMWORDS) else 0.0,
            "proper": 1.0 if w["text"][:1].isupper() and words.index(w) > 0 and not words[words.index(w) - 1]["text"].rstrip().endswith((".", "?", "!")) else 0.0,
            "long": min(1.0, len(clean) / 8),
        })
    P = _z(np.array([f["pitch"] for f in feats], float))
    R = _z(np.array([f["rms"] for f in feats], float))
    S = _z(np.array([f["stretch"] for f in feats], float))
    per_word, cand, pause_cand = {}, {}, []
    for k, (w, f) in enumerate(zip(words, feats)):
        flagged = bool(set(w.get("flags", [])) & {"filler", "retake", "false_start"})
        score = (0.8 * np.nan_to_num(P[k]) + 1.0 * np.nan_to_num(R[k]) + 0.6 * np.nan_to_num(S[k])
                 + 1.6 * f["content"] + 1.4 * f["number"] + 0.9 * f["proper"] + 0.5 * f["long"])
        if flagged or not f["content"] and not f["number"]:
            score -= 5
        per_word[w["id"]] = {"pitch": None if np.isnan(f["pitch"]) else round(f["pitch"], 1),
                             "rms_db": None if np.isnan(f["rms"]) else round(f["rms"], 1),
                             "stretch": round(f["stretch"], 4), "score": round(float(score), 3)}
    for s in sentences:
        ids = _ids_between(words, s["from"], s["to"])
        ranked = sorted(ids, key=lambda i: per_word[i]["score"], reverse=True)
        cand[s["id"]] = [i for i in ranked[:2] if per_word[i]["score"] > -2]
        # dramatic pause: sentence end with falling pitch + strong last stressed word
        last = ids[-1]
        idx = [w["id"] for w in words].index(last)
        tail = [per_word[w["id"]]["pitch"] for w in words[max(0, idx - 3): idx + 1] if per_word[w["id"]]["pitch"]]
        if len(tail) >= 2 and tail[-1] < tail[0] * 0.92:
            pause_cand.append((per_word[last]["score"], last))
    pause_cand = [w for _, w in sorted(pause_cand, reverse=True)[:3]]
    return {"words": per_word, "emphasis_candidates": cand, "dramatic_pause_candidates": pause_cand}


def _ids_between(words: list[dict], a: str, b: str) -> list[str]:
    ids = [w["id"] for w in words]
    i, j = ids.index(a), ids.index(b)
    return ids[i:j + 1]
