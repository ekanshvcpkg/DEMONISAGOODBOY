"""Music library index and fit (§11.3, §11.4).

Library: instrumental tracks in ~/.vbase/library/music/*.wav|mp3 (downloaded at setup; never in git).
Index (librosa): tempo, beat + downbeat grid, energy curve, sections, loop points, mood tags -> index.json.
Fit: choose a track by the look's moods/bpm, offset it so a downbeat or rise lands at the hook end (~3 s),
loop seamlessly when too short, end on a phrase boundary at the CTA with a fade.
ACE-Step 1.5 (MIT; generated audio commercially usable per its model card) generates at run time only on the
`high` tier when the benchmark says a 60 s track takes < 3 min; otherwise the library is used.
"""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np

from ..core import paths
from ..core.log import log
from ..core.media import SR

DEV_FALLBACK = paths.PLUGIN_ROOT / "tests" / "fixtures" / "generated" / "synth_music_bed.wav"


def library_dir() -> Path:
    return paths.library_dir() / "music"


def index_track(path: Path, moods: list[str] | None = None) -> dict:
    import librosa

    y, sr = librosa.load(str(path), sr=22050, mono=True)
    tempo, beats = librosa.beat.beat_track(y=y, sr=sr, units="time")
    tempo = float(np.atleast_1d(tempo)[0])
    rms = librosa.feature.rms(y=y, hop_length=2048)[0]
    times = librosa.times_like(rms, sr=sr, hop_length=2048)
    # downbeats: every 4th beat starting at the strongest-onset phase
    onset = librosa.onset.onset_strength(y=y, sr=sr)
    ot = librosa.times_like(onset, sr=sr)
    phase_strength = [np.mean([onset[np.argmin(np.abs(ot - b))] for b in beats[p::4]]) if len(beats[p::4]) else 0 for p in range(4)]
    p = int(np.argmax(phase_strength)) if len(beats) >= 4 else 0
    downbeats = [float(b) for b in beats[p::4]]
    # sections: agglomerative clustering on chroma
    try:
        chroma = librosa.feature.chroma_cqt(y=y, sr=sr, hop_length=2048)
        k = max(2, min(8, int(len(y) / sr // 12)))
        bounds = librosa.segment.agglomerative(chroma, k)
        sections = [float(x) for x in librosa.frames_to_time(bounds, sr=sr, hop_length=2048)]
    except Exception:  # noqa: BLE001
        sections = [0.0]
    phrase = 4 * 60.0 / tempo * 4 if tempo > 0 else 8.0
    return {"file": path.name, "duration": round(len(y) / sr, 2), "tempo": round(tempo, 1),
            "beats": [round(float(b), 3) for b in beats], "downbeats": [round(b, 3) for b in downbeats],
            "phrase_s": round(phrase, 3), "sections": [round(s, 2) for s in sections],
            "energy": [round(float(e), 4) for e in rms[:: max(1, len(rms) // 120)]],
            "energy_t": [round(float(t), 2) for t in times[:: max(1, len(rms) // 120)]],
            "loop_points": [round(b, 3) for b in downbeats[:: 4]], "moods": moods or []}


def build_index(src_dir: Path | None = None) -> Path:
    d = src_dir or library_dir()
    d.mkdir(parents=True, exist_ok=True)
    tags = {}
    if (d / "tags.json").exists():
        tags = json.loads((d / "tags.json").read_text())
    tracks = [index_track(f, tags.get(f.name, [])) for f in sorted(d.glob("*.wav")) + sorted(d.glob("*.mp3"))]
    out = d / "index.json"
    out.write_text(json.dumps({"version": 1, "tracks": tracks}, indent=1))
    return out


def choose(look: dict) -> tuple[Path, dict] | None:
    import os

    if os.environ.get("VBASE_NO_MUSIC") == "1":  # customer asked for voice only
        return None
    idx = library_dir() / "index.json"
    if idx.exists():
        tracks = json.loads(idx.read_text())["tracks"]
        moods = set(look.get("music", {}).get("moods", []))
        lo, hi = look.get("music", {}).get("bpm", [80, 140])
        scored = sorted(tracks, key=lambda t: (-len(moods & set(t["moods"])), 0 if lo <= t["tempo"] <= hi else 1, -t["duration"]))
        if scored:
            return library_dir() / scored[0]["file"], scored[0]
    if DEV_FALLBACK.exists():
        log.warning("music library not installed; using the synthetic dev bed (PENDING-INPUT: real library)")
        return DEV_FALLBACK, index_track(DEV_FALLBACK, ["dark", "driving"])
    return None


def fit(track: Path, info: dict, duration: float, hook_end: float) -> np.ndarray:
    """Return a stereo float32 array of exactly `duration` seconds."""
    from ..core.media import load_wav
    import soundfile as sf

    y, sr = sf.read(str(track), dtype="float32", always_2d=True)
    if sr != SR:
        import librosa

        y = np.stack([librosa.resample(y[:, c], orig_sr=sr, target_sr=SR) for c in range(y.shape[1])], axis=1)
    if y.shape[1] == 1:
        y = np.repeat(y, 2, axis=1)
    _ = load_wav
    # offset: a downbeat after ~4 s of track lands at hook_end
    dbs = [d for d in info.get("downbeats", []) if d >= hook_end + 0.5] or [hook_end]
    offset = max(0.0, dbs[0] - hook_end)
    start = int(offset * SR)
    need = int(duration * SR)
    body = y[start:]
    # loop on a loop point with a 1-beat crossfade when too short
    xf = int(SR * 60.0 / max(60.0, info.get("tempo", 120)))
    while len(body) < need + xf:
        lp = int((info.get("loop_points") or [0])[min(1, len(info.get("loop_points") or [0]) - 1)] * SR)
        nxt = y[lp:]
        ramp = np.linspace(0, 1, xf, dtype=np.float32)[:, None]
        body = np.concatenate([body[:-xf], body[-xf:] * (1 - ramp) + nxt[:xf] * ramp, nxt[xf:]])
    out = body[:need].copy()
    fade = int(SR * min(1.5, duration * 0.1))
    out[-fade:] *= np.linspace(1, 0, fade, dtype=np.float32)[:, None]
    out[: int(SR * 0.05)] *= np.linspace(0, 1, int(SR * 0.05), dtype=np.float32)[:, None]
    return out
