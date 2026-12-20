"""Word flags (§11.2, §13.1): filler, false_start, retake, other_voice, low_conf; plus gap_sounds and takes.

Primary filler detector = sound with no word: VAD speech or RMS energy inside a word gap of 80-900 ms
(Whisper often leaves "um"/"uh" out). Secondary = the filler list in rules/fillers.txt.
Retakes = a repeated n-gram (>= 3 words) within 15 s; the earlier occurrence is the abandoned take.
"""
from __future__ import annotations

import re
from pathlib import Path

import numpy as np

from ..core import paths
from ..core.media import load_wav
from ..core.project import read_json

_norm_re = re.compile(r"[^a-z0-9']+")


def norm(t: str) -> str:
    return _norm_re.sub("", t.lower())


def load_fillers() -> tuple[set[str], list[list[str]]]:
    always, start = set(), []
    for line in (paths.RULES / "fillers.txt").read_text().splitlines():
        line = line.strip()
        if not line or line.startswith("#") or ":" not in line:
            continue
        kind, phrase = (x.strip() for x in line.split(":", 1))
        if kind == "always":
            always.add(phrase)
        else:
            start.append(phrase.split())
    return always, start


def rules() -> dict:
    return read_json(paths.RULES / "timing_rules.json")


def flag_fillers(words: list[dict]) -> None:
    always, start_phrases = load_fillers()
    sent_first: dict[str, int] = {}
    for i, w in enumerate(words):
        sent_first.setdefault(w.get("sentence", ""), i)
    for i, w in enumerate(words):
        if norm(w["text"]) in always:
            _add(w, "filler")
    for sid, i0 in sent_first.items():
        for ph in start_phrases:
            seg = [norm(w["text"]) for w in words[i0:i0 + len(ph)]]
            if seg == ph and len(words) > i0 + len(ph):
                for w in words[i0:i0 + len(ph)]:
                    _add(w, "filler_candidate")  # judged in context by the planner, not auto-dropped


def flag_low_conf(words: list[dict], thresh: float = 0.35) -> None:
    for w in words:
        if w.get("conf", 1.0) < thresh:
            _add(w, "low_conf")


def flag_retakes(words: list[dict]) -> list[dict]:
    """Mark earlier copies of a repeated >=3-word n-gram within 15 s as retake; return takes[]."""
    r = rules()
    n, window = r["retake_ngram"], r["retake_window_s"]
    toks = [norm(w["text"]) for w in words]
    takes = []
    i = 0
    marked = set()
    while i <= len(words) - n:
        gram = toks[i:i + n]
        if not all(gram):
            i += 1
            continue
        for j in range(i + n, len(words) - n + 1):
            if words[j]["start"] - words[i]["start"] > window:
                break
            if toks[j:j + n] == gram:
                # The abandoned take runs from i to the word before j, but only up to the end of i's sentence.
                end = j - 1
                sid = words[i].get("sentence")
                while end > i and words[end].get("sentence") != sid:
                    end -= 1
                for k in range(i, end + 1):
                    if k not in marked:
                        _add(words[k], "retake")
                        marked.add(k)
                takes.append({"id": f"t{len(takes)+1}", "from": words[i]["id"], "to": words[end]["id"],
                              "status": "abandoned", "reason": f"repeated '{' '.join(gram)}' at {words[j]['id']}"})
                break
        i += 1
    # False starts: a word immediately repeated ("the the"), or a stutter fragment ("Ex- Excel").
    for a, b in zip(words, words[1:]):
        na, nb = toks[words.index(a)], toks[words.index(b)]
        if na and (na == nb or (len(na) >= 2 and nb.startswith(na) and a["text"].endswith("-"))):
            if "retake" not in a["flags"]:
                _add(a, "false_start")
    return takes


def gap_sounds(words: list[dict], wav: Path, speech: list[list[float]]) -> list[dict]:
    """Sound inside a word gap of 80-900 ms with no transcribed word = probable filler (um/uh/breath-click)."""
    r = rules()
    lo, hi = (x / 1000 for x in r["filler_gap_sound_ms"])
    y, sr = load_wav(wav, sr=16000)
    hop = int(0.01 * sr)
    nfr = len(y) // hop
    rms = np.sqrt(np.mean(y[: nfr * hop].reshape(nfr, hop) ** 2, axis=1) + 1e-12)
    db = 20 * np.log10(rms)
    speech_db = np.percentile(db, 90)
    out = []
    for a, b in zip(words, words[1:]):
        g0, g1 = a["end"] + 0.06, b["start"] - 0.06  # stay clear of word tails/onsets (Whisper ends early)
        if g1 - g0 < lo:
            continue
        i0, i1 = int(g0 * 100), int(g1 * 100)
        seg = db[i0:i1]
        if len(seg) == 0:
            continue
        voiced = seg > speech_db - 12
        if voiced[:2].any() or voiced[-2:].any():
            continue  # touches an edge = the neighbouring word bleeding in, not a separate sound
        vad_hit = any(s < g1 and e > g0 and min(e, g1) - max(s, g0) >= lo for s, e in speech)
        run = _longest_run(voiced) * 0.01
        if lo <= run <= hi and (vad_hit or run >= 0.15):
            s_idx = i0 + int(np.argmax(voiced))
            out.append({"start": round(s_idx / 100, 3), "end": round(min(g1, s_idx / 100 + max(run, lo)), 3),
                        "after": a["id"], "kind": "filler_sound", "energy_db": round(float(seg.max() - speech_db), 1)})
    return out


def _longest_run(mask: np.ndarray) -> int:
    best = cur = 0
    for v in mask:
        cur = cur + 1 if v else 0
        best = max(best, cur)
    return best


def _add(w: dict, flag: str) -> None:
    w.setdefault("flags", [])
    if flag not in w["flags"]:
        w["flags"].append(flag)
