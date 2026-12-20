"""Keep/drop by word IDs -> a frame-exact edit decision list (§11.2).

Rules:
- Cut only inside silences (between words), never inside a word.
- Gap caps: inside a sentence 0.12 s, between sentences 0.20 s, plus at most one dramatic pause of 0.5-0.8 s.
- When a gap is shortened, keep 60% of the cap after the earlier word and 40% before the next (cartoon-ad
  method): the tail of a word needs more room than the breath before the next one.
- Speech starts on frame 0: the first kept word begins within 0.15 s.
- Frames per span = round(end*fps) - round(start*fps) on absolute times, so rounding never accumulates.
"""
from __future__ import annotations

from ..core import paths
from ..core.media import FPS
from ..core.project import read_json

LEAD_S = 0.04
TAIL_S = 0.45


def expand_ids(ids: list[str], all_ids: list[str]) -> set[str]:
    """Expand "w40-w47" ranges into single ids."""
    idx = {w: i for i, w in enumerate(all_ids)}
    out = set()
    for x in ids:
        if "-" in x:
            a, b = x.split("-", 1)
            if a in idx and b in idx:
                out.update(all_ids[idx[a]: idx[b] + 1])
        elif x in idx:
            out.add(x)
    return out


def build_edl(words: list[dict], drop: set[str], *, dramatic_after: str | None = None, hoist: dict | None = None,
              duration: float, energy_min=None, edges=None) -> dict:
    r = read_json(paths.RULES / "timing_rules.json")
    cap_intra, cap_inter = r["gap_intra_max_s"], r["gap_inter_max_s"]
    dram_lo, dram_hi = r["dramatic_pause_s"]
    order = [w for w in words if w["id"] not in drop]
    if hoist:
        ids = [w["id"] for w in order]
        if hoist.get("from") in ids and hoist.get("to") in ids:
            i, j = ids.index(hoist["from"]), ids.index(hoist["to"])
            order = order[i:j + 1] + order[:i] + order[j + 1:]
    if not order:
        return {"segments": [], "words": [], "frames": 0}

    # Build source time spans [t0, t1) per run of words, deciding each boundary.
    spans: list[list] = []  # [t0, t1, [word ids]]
    first_on = order[0]["start"]
    if edges:
        first_on = min(first_on, edges[1](first_on, max(0.0, first_on - 0.25)))
    cur = [max(0.0, first_on - LEAD_S), None, [order[0]["id"]]]
    dramatic_used = False
    for a, b in zip(order, order[1:]):
        contiguous = words.index(b) == words.index(a) + 1 or all(
            w["id"] in drop for w in words[words.index(a) + 1: words.index(b)]) and words.index(b) > words.index(a)
        a_end_true, b_on_true = a["end"], b["start"]
        if edges:
            nxt_any = words[words.index(a) + 1]["start"] if words.index(a) + 1 < len(words) else duration
            prv_any = words[words.index(b) - 1]["end"] if words.index(b) > 0 else 0.0
            a_end_true = max(a["end"], edges[0](a["end"], min(nxt_any, a["end"] + 0.35)))
            b_on_true = min(b["start"], edges[1](b["start"], max(prv_any, b["start"] - 0.25)))
        natural_gap = b_on_true - a_end_true
        same_sentence = a.get("sentence") == b.get("sentence")
        cap = cap_intra if same_sentence else cap_inter
        if dramatic_after == a["id"] and not dramatic_used:
            cap = min(dram_hi, max(dram_lo, natural_gap)) if natural_gap >= dram_lo else dram_lo
            dramatic_used = True
        directly_adjacent = words.index(b) == words.index(a) + 1
        if directly_adjacent and natural_gap <= cap:
            cur[2].append(b["id"])  # keep the natural gap untouched, no cut
            continue
        # cut: tail after a, head before b
        tail = 0.6 * cap
        head = 0.4 * cap
        if directly_adjacent:
            tail = min(tail, natural_gap / 2)
            head = min(head, natural_gap / 2)
            if cap > natural_gap:  # dramatic pause longer than the natural gap: hold silence after a (pad later)
                tail = natural_gap / 2
                head = natural_gap / 2
        a_end = a_end_true + tail
        b_start = b_on_true - head
        if energy_min:  # nudge each cut to the quietest 10 ms, but never back into the word
            a_end = max(a_end_true + 0.01, energy_min(a_end_true, a_end + 0.03, a_end))
            b_start = min(b_on_true - 0.01, energy_min(b_start - 0.03, b_on_true, b_start))
        cur[1] = a_end
        spans.append(cur)
        cur = [max(0.0, b_start), None, [b["id"]]]
        _ = contiguous
    last_end = order[-1]["end"]
    if edges:
        last_end = max(last_end, edges[0](last_end, min(duration, last_end + 0.5)))
    cur[1] = min(duration, last_end + TAIL_S)
    spans.append(cur)

    # Frames: absolute rounding per boundary.
    segs, out_f = [], 0
    wmap = {w["id"]: w for w in words}
    out_words = []
    for t0, t1, ids in spans:
        f0, f1 = int(round(t0 * FPS)), int(round(t1 * FPS))
        if f1 - f0 < 2:  # pieces under ~0.07 s are dropped (they click and flash)
            continue
        seg = {"src_f0": f0, "src_f1": f1, "out_f0": out_f, "words": ids, "xfade_ms": r["crossfade_ms"]}
        segs.append(seg)
        for wid in ids:
            w = wmap[wid]
            wf0 = out_f + max(0, int(round(w["start"] * FPS)) - f0)
            wf1 = out_f + min(f1 - f0, int(round(w["end"] * FPS)) - f0)
            out_words.append({"id": wid, "text": w["text"], "f0": wf0, "f1": max(wf0 + 1, wf1), "sentence": w.get("sentence", "")})
        out_f += f1 - f0
    # Insert a held pause for a dramatic beat longer than the natural silence (rare): handled as extra hold frames.
    total_words = len(out_words)
    minutes = out_f / FPS / 60
    return {"segments": segs, "words": out_words, "frames": out_f, "duration": round(out_f / FPS, 3),
            "wpm": round(total_words / minutes, 1) if minutes else 0.0, "dramatic_used": dramatic_used,
            "cuts": [s["out_f0"] for s in segs[1:]]}


def speech_edges(wav_path):
    """Return (true_end, true_onset) finders on 5 ms RMS frames.

    true_end(t, limit): first time >= t where the signal stays below the silence threshold for 40 ms (the real end
    of a word, past Whisper's early end time and through unvoiced tails like "-thon"), capped at `limit`.
    true_onset(t, limit): last time <= t where the signal rises from silence (the real start of the word), floored at `limit`.
    Threshold = noise floor (10th percentile) + 10 dB, at most 30 dB under the speech level.
    """
    import numpy as np

    from ..core.media import load_wav

    y, sr = load_wav(wav_path, sr=16000)
    hop = 80
    n = len(y) // hop
    db = 20 * np.log10(np.sqrt(np.mean(y[: n * hop].reshape(n, hop) ** 2, axis=1) + 1e-12))
    thr = max(np.percentile(db, 10) + 10, np.percentile(db, 95) - 30)
    quiet = db < thr
    hold = 8  # 8 x 5 ms = 40 ms of silence

    def true_end(t: float, limit: float) -> float:
        i, lim = int(t * 200), min(n, int(limit * 200))
        while i < lim:
            if quiet[i:i + hold].all():
                return i / 200
            i += 1
        return lim / 200

    def true_onset(t: float, limit: float) -> float:
        i, lim = min(n - 1, int(t * 200)), max(0, int(limit * 200))
        while i > lim:
            if quiet[max(0, i - hold):i].all():
                return i / 200
            i -= 1
        return lim / 200

    return true_end, true_onset


def energy_minimizer(wav_path):
    """Return f(lo, hi, default) -> time of minimum RMS in [lo, hi] (cut in the quietest 10 ms)."""
    import numpy as np

    from ..core.media import load_wav

    y, sr = load_wav(wav_path, sr=16000)
    hop = 160
    n = len(y) // hop
    rms = np.sqrt(np.mean(y[: n * hop].reshape(n, hop) ** 2, axis=1) + 1e-12)

    def f(lo: float, hi: float, default: float) -> float:
        i0, i1 = int(max(0, lo) * 100), int(max(0, hi) * 100)
        if i1 - i0 < 2:
            return default
        i = i0 + int(np.argmin(rms[i0:i1]))
        return i / 100

    return f
