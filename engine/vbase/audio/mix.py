"""Mix (§11.6): voice chain -> music fit + duck -> SFX -> mix.wav. Mastering is `finish/master.py`.

Voice chain: high-pass 80 Hz, de-ess, compression 3:1 around -18 dB, limiter (ffmpeg filters).
Ducking: music at -18 dB (look's duck_db) under speech, back up in gaps longer than 0.4 s.
The voice must be measurably louder than the music in every speech window (checked here and by the critic).
"""
from __future__ import annotations

from pathlib import Path

import numpy as np

from ..core import paths
from ..core.media import FPS, SR, load_wav
from ..core.proc import ffmpeg
from ..core.project import Project, read_json
from . import music, sfx


def voice_chain(src: Path, dst: Path, needs_cleanup: bool = False) -> Path:
    chain = ["highpass=f=80", "deesser=i=0.4:m=0.5:f=0.5", "acompressor=threshold=-18dB:ratio=3:attack=8:release=120:makeup=4",
             "alimiter=limit=0.89:attack=4:release=40"]
    if needs_cleanup:
        chain.insert(1, "afftdn=nf=-30")  # DeepFilterNet3 replaces this when installed (cleanup extra)
    ffmpeg(["-i", str(src), "-af", ",".join(chain), "-ar", str(SR), "-ac", "1", "-c:a", "pcm_s24le", str(dst)], what="voice chain")
    return dst


def speech_mask(voice: np.ndarray, release_gap: float = 0.0) -> np.ndarray:
    """10 ms frames where the (processed) voice is speaking."""
    hop = int(0.01 * SR)
    n = len(voice) // hop  # whole frames only: an empty tail frame is NaN and poisons the percentile
    rms = np.sqrt(np.mean(voice[: n * hop].reshape(n, hop) ** 2, axis=1) + 1e-12)
    db = 20 * np.log10(rms)
    sp = db > (np.percentile(db, 90) - 24)
    sp = np.append(sp, sp[-1:] if len(sp) else [False])
    if release_gap:
        gap = int(release_gap / 0.01)
        idx = np.where(sp)[0]
        for a, b in zip(idx, idx[1:]):
            if 1 < b - a <= gap:
                sp[a:b] = True
    return sp


def lufs(x: np.ndarray) -> float:
    import pyloudnorm as pyln

    v = pyln.Meter(SR).integrated_loudness(x)
    return float(v) if np.isfinite(v) else -70.0


def duck_curve(voice: np.ndarray, duck_db: float, release_gap: float = 0.4) -> np.ndarray:
    hop = int(0.01 * SR)
    speech = speech_mask(voice, release_gap)
    # gains relative to a music bed already levelled to (voice LUFS - 4): under speech the music sits at
    # duck_db (e.g. -18 dB) below the voice, in gaps > 0.4 s it rises back to -4 dB below it
    target = np.where(speech, duck_db + 4.0, 0.0)
    # smooth: 60 ms attack, 250 ms release
    g = np.empty_like(target)
    cur = target[0]
    for i, t in enumerate(target):
        k = 0.4 if t < cur else 0.04
        cur += (t - cur) * k
        g[i] = cur
    lin = 10 ** (g / 20)
    return np.repeat(lin, hop)[: len(voice)]


def build_mix(pr: Project, sb: dict, look: dict, voice_wav: Path, out: Path) -> dict:
    import soundfile as sf

    vup = read_json(pr.p("analysis", "vup.json"))
    work = pr.p("assets")
    vproc = voice_chain(voice_wav, work / "voice_proc.wav", vup.get("audio_quality", {}).get("needs_cleanup", False))
    v, _ = load_wav(vproc, sr=SR)
    n = int(round(sb["frames"] / FPS * SR))
    v = np.pad(v, (0, max(0, n - len(v))))[:n]
    duration = n / SR
    hook_end = (sb["title_card"]["f1"] / FPS) if sb.get("title_card") else 3.0
    res = {"music": None, "sfx": 0}
    bed = np.zeros((n, 2), np.float32)
    beat_times: list[float] = []
    ch = music.choose(look)
    if ch:
        track, info = ch
        m = music.fit(track, info, duration, hook_end)
        v_lufs = lufs(v)
        m_lufs = lufs(m)
        m = m * 10 ** (((v_lufs - 4.0) - m_lufs) / 20)  # level the bed to 4 dB under the voice before ducking
        curve = duck_curve(v, look.get("music", {}).get("duck_db", -18))[:, None]
        bed = m[:n] * curve[: len(m)]
        res["music"] = {"file": track.name, "tempo": info.get("tempo")}
        off = max(0.0, (info.get("downbeats") or [hook_end])[0] - hook_end)
        beat_times = [b - off for b in info.get("beats", []) if 0 <= b - off <= duration]
    sfx.ensure_pack()
    events = sfx.place(sb, beat_times, look.get("sfx", {}).get("max_per_10s", 4))
    gain_db = look.get("sfx", {}).get("gain_db", -8)
    sp = speech_mask(v)
    hop = int(0.01 * SR)
    sp_samples = np.repeat(sp, hop)[: len(v)]
    voice_rms = float(np.sqrt(np.mean(v[sp_samples[: len(v)]] ** 2))) if sp_samples.any() else 0.05
    fx = np.zeros(n, np.float32)
    durs = {}
    for e in events:
        y, _ = load_wav(paths.SFX / f"{e['name']}.wav", sr=SR)
        durs[e["name"]] = len(y) / SR
        active = np.abs(y) > 0.05 * np.abs(y).max()
        sfx_rms = float(np.sqrt(np.mean(y[active] ** 2))) if active.any() else 1e-3
        gain = voice_rms * 10 ** (gain_db / 20) / sfx_rms  # SFX always sits gain_db under the speech level
        s = int(e["t"] * SR)
        e_end = min(n, s + len(y))
        if s < n:
            fx[s:e_end] += y[: e_end - s] * gain
    sfx.lanes(events, durs)
    res["sfx"] = len(events)
    res["sfx_events"] = events
    mix = bed + (v + fx)[:, None]
    peak = np.abs(mix).max()
    if peak > 0.98:
        mix *= 0.98 / peak
    sf.write(str(out), mix.astype(np.float32), SR, subtype="PCM_24")
    res["voice_over_music_db"] = voice_over_music(v, bed.mean(axis=1))
    return res


def voice_over_music(v: np.ndarray, m: np.ndarray) -> dict:
    """Voice minus music level (dB) in speech windows (0.5 s, voice active in >= 60% of it). Every one must be > 0."""
    win = int(0.5 * SR)
    diffs = []
    sp = speech_mask(v)
    for i in range(0, min(len(v), len(m)) - win, win):
        a, b = i // int(0.01 * SR), (i + win) // int(0.01 * SR)
        if sp[a:b].mean() < 0.6:
            continue
        vv = np.sqrt(np.mean(v[i:i + win] ** 2) + 1e-12)
        mm = np.sqrt(np.mean(m[i:i + win] ** 2) + 1e-12)
        diffs.append(20 * np.log10(vv / mm))
    return {"min_db": round(float(min(diffs)), 1) if diffs else None, "median_db": round(float(np.median(diffs)), 1) if diffs else None,
            "windows": len(diffs), "ok": bool(diffs) and min(diffs) > 0}
