"""Synthetic fixtures for building and testing VBase without real footage (BUILD MODE: STRUCTURE FIRST).

`vbase fixtures make` writes tests/fixtures/generated/:
  synth_talk_9x16.mp4   1080x1920 30 fps test-pattern "talking head" with a TTS voice (macOS `say`)
                        or a tone voice where no TTS exists. The script has fillers, one retake,
                        a number, a list and places, so every analysis step has something to find.
  synth_talk_16x9.mp4   the same at 1920x1080 (exercises the 9:16 crop path)
  synth_bad_audio.mp4   8 kHz telephone-band, quiet copy (exercises the compressed-input warning)
  synth_music_bed.wav   a self-made 120 BPM bed (exercises fit, ducking and the master)
  script.json           the spoken script with the labelled fillers/retake (ground truth for tests)
"""
from __future__ import annotations

import json
import shutil
import subprocess
import sys
from pathlib import Path

import numpy as np

from ..core import paths
from ..core.media import SR
from ..core.proc import ffmpeg

OUT = paths.PLUGIN_ROOT / "tests" / "fixtures" / "generated"

# (text, kind). Silences are "[[slnc ms]]" for macOS say. kind marks ground truth for the golden test.
SCRIPT = [
    ("Three skills that will pay you one lakh a month in twenty twenty six.", "hook"),
    ("[[slnc 450]]", "pause"),
    ("Um,", "filler"),
    ("[[slnc 300]]", "pause"),
    ("most people learn the wrong things.", "line"),
    ("[[slnc 250]]", "pause"),
    ("Number one is Excel.", "list"),
    ("[[slnc 200]]", "pause"),
    ("You can learn it in thirty minutes every day.", "stat"),
    ("[[slnc 350]]", "pause"),
    ("Number two is", "retake_abandoned"),
    ("[[slnc 600]]", "pause"),
    ("Number two is SQL, the language of every data team.", "list"),
    ("[[slnc 200]]", "pause"),
    ("Uh,", "filler"),
    ("[[slnc 250]]", "pause"),
    ("number three is Python.", "list"),
    ("[[slnc 300]]", "pause"),
    ("Companies in Bangalore, Dubai and London are hiring for all three right now.", "place"),
    ("[[slnc 700]]", "pause"),
    ("Comment which one you are starting with.", "cta"),
]


def _say_available() -> bool:
    return sys.platform == "darwin" and shutil.which("say") is not None


def make_voice(dst_wav: Path) -> str:
    """TTS voice via macOS `say` (rate ~200 wpm); else a syllable-rate tone voice."""
    text = " ".join(t for t, _ in SCRIPT)
    if _say_available():
        aiff = dst_wav.with_suffix(".aiff")
        subprocess.run(["say", "-r", "205", "-o", str(aiff), text], check=True)
        ffmpeg(["-i", str(aiff), "-af", "apad=pad_dur=0.6", "-ac", "1", "-ar", str(SR), "-c:a", "pcm_s16le", str(dst_wav)],
               what="tts convert")
        aiff.unlink(missing_ok=True)
        return "macos_say"
    # Tone voice: 4 syllables/s, pitch-modulated, with the script's silences. No words to transcribe,
    # so transcription-dependent steps fall back (recorded in vup.transcriber).
    import soundfile as sf

    chunks = []
    rng = np.random.default_rng(7)
    for t, kind in SCRIPT:
        if t.startswith("[[slnc"):
            ms = int(t.split()[1].rstrip("]"))
            chunks.append(np.zeros(int(SR * ms / 1000), np.float32))
            continue
        n_syl = max(2, len(t) // 4)
        for _ in range(n_syl):
            d = 0.22
            tt = np.arange(int(SR * d)) / SR
            f0 = 140 + 30 * rng.standard_normal()
            env = np.sin(np.pi * tt / d) ** 2
            chunks.append((0.3 * env * np.sin(2 * np.pi * f0 * tt) + 0.1 * env * np.sin(4 * np.pi * f0 * tt)).astype(np.float32))
    y = np.concatenate(chunks + [np.zeros(int(SR * 0.6), np.float32)])
    sf.write(str(dst_wav), y, SR)
    return "tone"


def make_music_bed(dst: Path, seconds: float = 75.0, bpm: float = 120.0) -> None:
    """A dark driving bed: sub drone + kick on the beat + hat offbeats + a 4-bar riser. Self-made, CC0."""
    import soundfile as sf

    n = int(SR * seconds)
    t = np.arange(n) / SR
    beat = 60.0 / bpm
    y = 0.08 * np.sin(2 * np.pi * 55 * t) + 0.04 * np.sin(2 * np.pi * 82.4 * t)
    kick_len = int(0.25 * SR)
    kt = np.arange(kick_len) / SR
    kick = (np.sin(2 * np.pi * (50 + 120 * np.exp(-kt * 30)) * kt) * np.exp(-kt * 12)).astype(np.float32) * 0.6
    rng = np.random.default_rng(3)
    hat = (rng.standard_normal(int(0.04 * SR)) * np.exp(-np.arange(int(0.04 * SR)) / SR * 90)).astype(np.float32) * 0.08
    k = 0
    while k * beat < seconds:
        i = int(k * beat * SR)
        y[i:i + kick_len] += kick[: max(0, min(kick_len, n - i))]
        j = int((k + 0.5) * beat * SR)
        if j + len(hat) < n:
            y[j:j + len(hat)] += hat
        k += 1
    bar = 4 * beat
    phase = (t % (4 * bar)) / (4 * bar)
    y += 0.03 * phase * rng.standard_normal(n)
    fade = int(SR * 1.5)
    y[-fade:] *= np.linspace(1, 0, fade)
    stereo = np.stack([y, y], axis=1).astype(np.float32)
    sf.write(str(dst), stereo / max(1e-6, np.abs(stereo).max()) * 0.7, SR)


def make_video(dst: Path, voice: Path, w: int, h: int) -> None:
    """Dark studio-ish test pattern with a 'head' disc that sways (so face/motion paths have input)."""
    from ..core.media import load_wav

    y, _ = load_wav(voice)
    dur = len(y) / SR
    cx, cy, r = w // 2, int(h * 0.38), int(min(w, h) * 0.16)
    vf = (
        f"geq=lum='if(lt(hypot(X-({cx}+40*sin(T*0.9)),Y-{cy}),{r}),200,"
        f"if(lt(hypot(X-({cx}+30*sin(T*0.9)),Y-({cy}+{int(r*2.6)})),{int(r*1.7)}),120,30+20*Y/H))':cb=128:cr=134"
    )
    ffmpeg(["-f", "lavfi", "-i", f"color=c=black:s={w}x{h}:r=30:d={dur:.3f}", "-i", str(voice),
            "-vf", vf, "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p",
            "-g", "30", "-c:a", "aac", "-b:a", "192k", "-shortest", str(dst)], what="fixture video")


def make_all(out: Path = OUT) -> dict:
    out.mkdir(parents=True, exist_ok=True)
    voice = out / "voice.wav"
    voice_kind = make_voice(voice)
    make_video(out / "synth_talk_9x16.mp4", voice, 1080, 1920)
    make_video(out / "synth_talk_16x9.mp4", voice, 1920, 1080)
    ffmpeg(["-i", str(out / "synth_talk_9x16.mp4"), "-c:v", "copy",
            "-af", "lowpass=f=3400,highpass=f=300,volume=-20dB,aresample=8000", "-c:a", "aac", "-b:a", "24k", "-ar", "8000",
            str(out / "synth_bad_audio.mp4")], what="fixture bad audio")
    make_music_bed(out / "synth_music_bed.wav")
    truth = {"voice": voice_kind, "script": [{"text": t, "kind": k} for t, k in SCRIPT]}
    (out / "script.json").write_text(json.dumps(truth, indent=2))
    return {"out": str(out), "voice": voice_kind, "files": sorted(p.name for p in out.iterdir())}
