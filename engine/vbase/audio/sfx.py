"""SFX (§11.5): a self-made pack (synthesised by this code -> VBase owns it, CC0-equivalent) plus placement.

Sounds: whoosh_short, whoosh_long, pop, click, riser, hit, typewriter, swoosh_up, shutter, soft_impact.
No sparkle, chime or ping. Placement: cutaway entrances, chapter-map changes, emphasis slams; at most 4 per 10 s;
always under the voice; snapped to a beat within 80 ms when that does not break word sync.
"""
from __future__ import annotations

import csv
import zlib
from pathlib import Path

import numpy as np

from ..core import paths
from ..core.media import FPS, SR

NAMES = ["whoosh_short", "whoosh_long", "pop", "click", "riser", "hit", "typewriter", "swoosh_up", "shutter", "soft_impact"]


def _noise(n, rng):
    return rng.standard_normal(n).astype(np.float32)


def _bandsweep(x, f0, f1, sr=SR):
    """Crude time-varying band-pass via FFT blocks: moves a resonant band from f0 to f1."""
    out = np.zeros_like(x)
    blk = 1024
    for i in range(0, len(x), blk):
        seg = x[i:i + blk]
        F = np.fft.rfft(seg, n=blk)
        freqs = np.fft.rfftfreq(blk, 1 / sr)
        c = f0 + (f1 - f0) * (i / max(1, len(x)))
        resp = np.exp(-((np.log(freqs + 1) - np.log(c)) ** 2) / 0.35)
        out[i:i + blk] = np.fft.irfft(F * resp, n=blk)[: len(seg)]
    return out


def synth(name: str) -> np.ndarray:
    rng = np.random.default_rng(zlib.crc32(name.encode()))
    t = lambda d: np.arange(int(SR * d)) / SR  # noqa: E731
    if name in ("whoosh_short", "whoosh_long", "swoosh_up"):
        d = {"whoosh_short": 0.35, "whoosh_long": 0.9, "swoosh_up": 0.6}[name]
        n = _noise(int(SR * d), rng)
        f0, f1 = (300, 3500) if name != "swoosh_up" else (200, 6000)
        x = _bandsweep(n, f0, f1)
        env = np.sin(np.pi * t(d) / d) ** (1.5 if name != "swoosh_up" else 0.8)
        y = x * env
    elif name == "pop":
        tt = t(0.12)
        y = np.sin(2 * np.pi * (900 * np.exp(-tt * 40) + 180) * tt) * np.exp(-tt * 45)
    elif name == "click":
        tt = t(0.04)
        y = (_noise(len(tt), rng) * np.exp(-tt * 300) + 0.6 * np.sin(2 * np.pi * 2400 * tt) * np.exp(-tt * 200))
    elif name == "riser":
        d = 1.6
        tt = t(d)
        y = _bandsweep(_noise(len(tt), rng), 200, 8000) * (tt / d) ** 2 + 0.2 * np.sin(2 * np.pi * (110 + 220 * tt / d) * tt) * (tt / d)
    elif name == "hit":
        tt = t(0.7)
        y = np.sin(2 * np.pi * (45 + 90 * np.exp(-tt * 18)) * tt) * np.exp(-tt * 6) + 0.25 * _noise(len(tt), rng) * np.exp(-tt * 30)
    elif name == "soft_impact":
        tt = t(0.5)
        y = np.sin(2 * np.pi * (60 + 40 * np.exp(-tt * 12)) * tt) * np.exp(-tt * 9) * 0.8
    elif name == "typewriter":
        y = np.zeros(int(SR * 0.9), np.float32)
        for k in range(7):
            s = int(SR * (0.05 + k * 0.11 + rng.uniform(-0.01, 0.01)))
            tt = t(0.03)
            y[s:s + len(tt)] += (_noise(len(tt), rng) * np.exp(-tt * 250) * 0.8)[: len(y) - s]
    elif name == "shutter":
        y = np.zeros(int(SR * 0.25), np.float32)
        for s0 in (0.0, 0.09):
            tt = t(0.05)
            s = int(SR * s0)
            y[s:s + len(tt)] += _noise(len(tt), rng) * np.exp(-tt * 120)
    else:
        raise KeyError(name)
    y = y.astype(np.float32)
    fade = min(len(y) // 8, int(0.01 * SR))
    y[-fade:] *= np.linspace(1, 0, fade)
    return y / (np.abs(y).max() + 1e-9) * 0.7


def ensure_pack(dst: Path | None = None) -> Path:
    import soundfile as sf

    dst = dst or paths.SFX
    dst.mkdir(parents=True, exist_ok=True)
    rows = []
    for n in NAMES:
        f = dst / f"{n}.wav"
        if not f.exists():
            sf.write(str(f), synth(n), SR)
        rows.append({"file": f.name, "source": "synthesised by engine/vbase/audio/sfx.py", "author": "VBase",
                     "license": "CC0-1.0 (self-made)", "url": ""})
    with open(dst / "provenance.csv", "w", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=list(rows[0]))
        w.writeheader()
        w.writerows(rows)
    return dst


def place(sb: dict, beat_times: list[float] | None = None, max_per_10s: int = 4) -> list[dict]:
    """Choose SFX events from the storyboard. Returns [{t, name, gain_db}]."""
    ev = []
    prev_layout = None
    for b in sb["beats"]:
        t = b["f0"] / FPS
        if b["layout"] in ("FULL_GRAPHIC", "FULL_BROLL", "BROLL_WITH_VOICE_CAPTIONS") and prev_layout not in ("FULL_GRAPHIC", "FULL_BROLL", "BROLL_WITH_VOICE_CAPTIONS"):
            ev.append({"t": max(0.0, t - 0.12), "name": "whoosh_short", "prio": 2})
        elif b["layout"] == "FULL_GRAPHIC" and (b.get("recipe") or "").startswith("chapter."):
            ev.append({"t": t, "name": "click", "prio": 2})
        elif b["layout"] == "AROLL_PUNCHIN" and prev_layout in ("AROLL_FULL", "AROLL_TEXT_BEHIND"):
            ev.append({"t": t, "name": "soft_impact", "prio": 0})
        for k, kt in (b.get("key") or {}).items():
            ev.append({"t": t + kt, "name": "pop", "prio": 1})
        prev_layout = b["layout"]
    for c in sb["captions"]:
        if c.get("emphasis") and not c.get("hidden"):
            ev.append({"t": c["f0"] / FPS, "name": "hit", "prio": 1})
    if sb.get("title_card"):
        ev.append({"t": 0.0, "name": "swoosh_up", "prio": 3})
    # snap to beats within 80 ms (word sync wins: only events not tied to a word key move)
    if beat_times:
        bt = np.array(beat_times)
        for e in ev:
            if e["name"] in ("whoosh_short", "click", "soft_impact") and len(bt):
                j = int(np.argmin(np.abs(bt - e["t"])))
                if abs(bt[j] - e["t"]) <= 0.08:
                    e["t"] = float(bt[j])
    # density cap: max N per sliding 10 s, keep highest priority
    ev.sort(key=lambda e: (-e["prio"], e["t"]))
    def dense_ok(ts: list[float]) -> bool:
        ts = sorted(ts)
        return all(sum(1 for u in ts if t <= u < t + 10.0) <= max_per_10s and sum(1 for u in ts if t - 10.0 < u <= t) <= max_per_10s
                   for t in ts)

    kept = []
    for e in ev:
        if all(abs(k["t"] - e["t"]) > 0.25 for k in kept) and dense_ok([k["t"] for k in kept] + [e["t"]]):
            kept.append(e)
    kept.sort(key=lambda e: e["t"])
    return [{"t": round(e["t"], 3), "name": e["name"]} for e in kept]


def lanes(events: list[dict], durations: dict[str, float]) -> list[dict]:
    """Lane allocator: overlapping SFX go on separate tracks (Studio editability; HyperFrames lanes)."""
    ends: list[float] = []
    for e in events:
        d = durations.get(e["name"], 0.5)
        for i, end in enumerate(ends):
            if end <= e["t"]:
                e["lane"] = i
                ends[i] = e["t"] + d
                break
        else:
            e["lane"] = len(ends)
            ends.append(e["t"] + d)
    return events
