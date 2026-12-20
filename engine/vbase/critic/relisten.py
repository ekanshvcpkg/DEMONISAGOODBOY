"""Re-listen check (§14.1, hook-stack method): re-transcribe the rendered audio around every cut and compare with
the planned words. Two failure classes: planned words not heard (clipped) and words heard that were not planned
(restarts / leftover fillers). Window: whole sentences touching a cut (±0.5 s windows are too short for Whisper;
see gotchas.md), plus a librosa onset check for a hard onset right at the cut edge.
"""
from __future__ import annotations

import difflib
import re
from pathlib import Path

import numpy as np

from ..core.media import FPS, SR, extract_wav, load_wav

CONTRACTIONS = {"gonna": "going to", "wanna": "want to", "gotta": "got to", "lack": "lakh"}
NUM = {"0": "zero", "1": "one", "2": "two", "3": "three", "4": "four", "5": "five", "6": "six", "7": "seven", "8": "eight",
       "9": "nine", "10": "ten", "20": "twenty", "30": "thirty", "40": "forty", "50": "fifty", "100": "hundred"}


def _norm(t: str) -> list[str]:
    out = []
    for x in re.sub(r"[^a-z0-9' ]", " ", t.lower()).split():
        x = CONTRACTIONS.get(x, NUM.get(x, x))
        out += x.split()
    return out


def _match(planned: list[str], got: list[str]) -> tuple[float, list[str], list[str]]:
    """Word alignment where two words match at char similarity >= 0.8 (Whisper spelling drift is not a clip)."""
    sm = difflib.SequenceMatcher(a=planned, b=got, autojunk=False)
    missing, extra = [], []
    hits = 0
    for tag, i1, i2, j1, j2 in sm.get_opcodes():
        if tag == "equal":
            hits += i2 - i1
            continue
        a, b = planned[i1:i2], got[j1:j2]
        for k, w in enumerate(a):
            if k < len(b) and difflib.SequenceMatcher(a=w, b=b[k]).ratio() >= 0.8:
                hits += 1
            else:
                missing.append(w)
        extra += b[len(a):] if len(b) > len(a) else []
    return hits / max(1, len(planned)), missing, extra


def _baseline(src_y, vup_words: dict, ws: list[dict], m, sr: int) -> list[str]:
    """The same sentence transcribed from the uncut source (only its kept words' spans, joined)."""
    parts = []
    for w in ws:
        v = vup_words.get(w["id"])
        if v:
            parts.append(src_y[int(max(0, v["start"] - 0.04) * sr): int((v["end"] + 0.06) * sr)])
    if not parts:
        return []
    seg = np.concatenate(parts)
    return _norm(" ".join(x.text for x in m.transcribe(seg, language="en", beam_size=5, vad_filter=False,
                                                       condition_on_previous_text=False)[0]))


def relisten(pr, sb: dict, video: Path) -> dict:
    from ..analyze.transcript import model_for_tier

    wav = pr.p("critic", "render_audio.wav")
    extract_wav(video, wav, sr=16000)
    y, sr = load_wav(wav, sr=16000)
    words = sb["words"]
    sent_ids: dict[str, list[dict]] = {}
    for w in words:
        sent_ids.setdefault(w["sentence"], []).append(w)
    cut_f = sorted(set(sb.get("cuts", [])))
    check_sents = [s for s, ws in sent_ids.items() if any(ws[0]["f0"] - 3 <= c <= ws[-1]["f1"] + 3 for c in cut_f)]
    from faster_whisper import WhisperModel
    from ..core import paths

    from ..core.project import read_json

    vup_words = {w["id"]: w for w in read_json(pr.p("analysis", "vup.json"))["words"]}
    src_y, _ = load_wav(pr.p("work", "audio.wav"), sr=16000)
    model, device, compute = model_for_tier()
    m = WhisperModel(model, device=device, compute_type=compute, download_root=str(paths.models_dir() / "whisper"))
    problems = []
    for s in check_sents:
        ws = sent_ids[s]
        nxt = next((w for w in words if w["f0"] >= ws[-1]["f1"] and w["sentence"] != s), None)
        prv = [w for w in words if w["f1"] <= ws[0]["f0"] and w["sentence"] != s]
        a = max(0, (prv[-1]["f1"] / FPS + 0.02) if prv else ws[0]["f0"] / FPS - 0.25)
        b = min((nxt["f0"] / FPS - 0.02) if nxt else 1e9, ws[-1]["f1"] / FPS + 0.35)
        seg = y[int(a * sr): int(b * sr)]
        heard = " ".join(x.text for x in m.transcribe(seg, language="en", beam_size=5, vad_filter=False,
                                                       condition_on_previous_text=False)[0])
        planned = _norm(" ".join(w["text"] for w in ws))
        got = _norm(heard)
        ratio, missing, extra = _match(planned, got)
        if ratio < 0.85 or len(extra) >= 2:
            # Differential check: words the recogniser also misses in the uncut source are recogniser limits,
            # not clips. Only words heard in the source window but lost in the render count.
            base = _baseline(src_y, vup_words, ws, m, sr)
            _, base_missing, _ = _match(planned, base)
            clipped = [w for w in missing if w not in base_missing]
            if clipped or len(extra) >= 2:
                problems.append({"sentence": s, "planned": " ".join(planned), "heard": " ".join(got), "source": " ".join(base),
                                 "ratio": round(ratio, 2), "clipped": clipped[:5], "extra": extra[:5]})
    # Primary, deterministic: speech energy in the SOURCE just outside every kept span (30 ms past each cut edge)
    # means a word was cut. ASR mismatches above are only "suspects" unless an edge next to them fails too.
    hop = 80
    nn = len(src_y) // hop
    sdb = 20 * np.log10(np.sqrt(np.mean(src_y[: nn * hop].reshape(nn, hop) ** 2, axis=1)) + 1e-12)
    thr = max(np.percentile(sdb, 10) + 10, np.percentile(sdb, 95) - 30)
    edge_fail = []
    segs = sb["segments"]
    for k, sgm in enumerate(segs):
        for side, t in (("in", sgm["src_f0"] / FPS), ("out", sgm["src_f1"] / FPS)):
            if (side == "in" and k == 0) or (side == "out" and k == len(segs) - 1):
                continue
            i = int(t * 200)
            win = sdb[i:i + 6] if side == "out" else sdb[max(0, i - 6):i]
            if win.size and float(win.max()) > thr:
                edge_fail.append({"segment": k, "side": side, "src_t": round(t, 3), "db": round(float(win.max()), 1),
                                  "words": sgm["words"][-1:] if side == "out" else sgm["words"][:1]})
    edge_words = {w for e in edge_fail for w in e["words"]}
    suspects = problems
    problems = [p for p in suspects if any(w in edge_words for w in [x["id"] for x in sent_ids[p["sentence"]]])] + \
        [{"edge": e} for e in edge_fail if not any(e["words"][0] in [x["id"] for x in sent_ids[p["sentence"]]] for p in suspects)]
    # hard onset exactly at a cut edge (a word starting inside the crossfade = clipped attack)
    import librosa

    onsets = librosa.onset.onset_detect(y=y, sr=sr, units="time", backtrack=False)
    edge = []
    for c in cut_f:
        t = c / FPS
        near = onsets[(onsets > t - 0.012) & (onsets < t + 0.012)]
        if near.size:
            edge.append(round(t, 3))
    return {"checked_sentences": len(check_sents), "problems": problems, "asr_suspects": suspects,
            "edge_energy_fail": edge_fail, "edge_threshold_db": round(float(thr), 1), "onset_at_cut": edge}
