"""Input audio quality (§11.1): loudness, peak, noise floor, SNR, bandwidth -> warnings at intake.

99% spectral rolloff below ~8 kHz on speech = compressed / messaging-app audio (WhatsApp, phone calls).
"""
from __future__ import annotations

from pathlib import Path

import numpy as np

from ..core.media import load_wav


def measure(wav: Path, speech: list[list[float]] | None = None, orig: dict | None = None) -> dict:
    import librosa
    import pyloudnorm as pyln

    y, sr = load_wav(wav)
    warnings = []
    lufs = None
    if len(y) > sr * 0.5:
        try:
            lufs = float(pyln.Meter(sr).integrated_loudness(y))
            if not np.isfinite(lufs):
                lufs = None
        except ValueError:
            lufs = None
    peak_db = float(20 * np.log10(np.max(np.abs(y)) + 1e-9))
    # speech vs non-speech RMS
    mask = np.zeros(len(y), bool)
    for s, e in speech or []:
        mask[int(s * sr): int(e * sr)] = True
    noise = y[~mask] if (~mask).sum() > sr * 0.2 else None
    sp = y[mask] if mask.sum() > sr * 0.2 else y
    noise_db = float(20 * np.log10(np.sqrt(np.mean(noise ** 2)) + 1e-9)) if noise is not None else None
    speech_db = float(20 * np.log10(np.sqrt(np.mean(sp ** 2)) + 1e-9))
    snr = round(speech_db - noise_db, 1) if noise_db is not None else None
    # bandwidth on speech frames only
    roll = librosa.feature.spectral_rolloff(y=sp[: sr * 60], sr=sr, roll_percent=0.99, n_fft=4096, hop_length=2048)[0]
    roll99 = float(np.median(roll)) if roll.size else None
    orig = orig or {}
    src_sr = orig.get("sample_rate") or sr
    abr = orig.get("audio_bitrate")
    compressed = bool((roll99 is not None and roll99 < 8000) or src_sr < 22050 or (abr is not None and abr < 64000))
    quiet = bool(lufs is not None and lufs < -35)
    noisy = bool(snr is not None and snr < 15)
    if compressed:
        warnings.append(f"The audio sounds compressed (bandwidth ~{(roll99 or 0)/1000:.1f} kHz, source {src_sr} Hz"
                        + (f", {abr//1000} kbps" if abr else "") + "). Messaging apps do this. Send the original file from the phone or camera.")
    if quiet:
        warnings.append(f"The audio is very quiet ({lufs:.0f} LUFS). Record closer to the mic; VBase will raise it but noise rises too.")
    if noisy:
        warnings.append(f"Background noise is high (speech is only {snr:.0f} dB above it). VBase will clean it, which can sound processed.")
    if peak_db > -0.3:
        warnings.append("The recording clips (peaks hit 0 dB). Lower the input gain next time; clipped words cannot be repaired.")
    return {"lufs": None if lufs is None else round(lufs, 1), "peak_db": round(peak_db, 1),
            "noise_floor_db": None if noise_db is None else round(noise_db, 1), "snr_db": snr,
            "rolloff99_hz": None if roll99 is None else round(roll99), "compressed": compressed, "quiet": quiet,
            "noisy": noisy, "needs_cleanup": noisy, "warnings": warnings}
