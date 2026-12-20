"""Word-level transcript (§13.1): WhisperX -> faster-whisper -> HyperFrames transcribe.

Rules learned the hard way (gotchas.md):
- Always pass the device explicitly ("cpu" unless the tier says cuda); "auto" picks CUDA on NVIDIA PCs and
  dies on a missing cuBLAS DLL.
- Verbatim prompt so fillers are written down instead of silently dropped.
- WhisperX VAD must be silero (pyannote is gated); never enable diarization.
- Drop words that start inside the final silence (Whisper invents "Thank you." over silence).
"""
from __future__ import annotations

import json
import re
from pathlib import Path

from ..core import paths
from ..core.log import log
from ..core.proc import hf

# Short on purpose: a long "verbatim" prompt made Whisper skip the whole opening sentence (gotchas.md).
VERBATIM_PROMPT = "Um, uh, so, like, you know."


def _platform() -> dict:
    try:
        return json.loads(paths.platform_file().read_text())
    except (FileNotFoundError, json.JSONDecodeError):
        return {}


def model_for_tier() -> tuple[str, str, str]:
    p = _platform()
    tier = p.get("tier", "mid")
    device = "cuda" if p.get("gpu", {}).get("kind") == "cuda" else "cpu"
    model = {"low": "small.en", "mid": "medium.en", "high": "medium.en"}.get(tier, "small.en")
    model = p.get("whisper_model", model)
    compute = "float16" if device == "cuda" else "int8"
    return model, device, compute


def _clean_text(t: str) -> str:
    return t.strip()


def _words_from_segments(segments) -> list[dict]:
    words = []
    for seg in segments:
        for w in (seg.get("words") if isinstance(seg, dict) else seg.words) or []:
            if isinstance(w, dict):
                text, start, end, conf = w.get("word", w.get("text", "")), w.get("start"), w.get("end"), w.get("score", w.get("probability", 1.0))
            else:
                text, start, end, conf = w.word, w.start, w.end, w.probability
            text = _clean_text(text)
            if not text or start is None or end is None:
                continue
            words.append({"text": text, "start": round(float(start), 3), "end": round(float(end), 3),
                          "conf": round(float(conf if conf is not None else 1.0), 3)})
    return words


def via_whisperx(wav: Path, model: str, device: str, compute: str) -> list[dict]:
    import whisperx  # optional extra

    audio = whisperx.load_audio(str(wav))
    m = whisperx.load_model(model, device, compute_type=compute, language="en", vad_method="silero",
                            asr_options={"initial_prompt": VERBATIM_PROMPT, "suppress_numerals": False},
                            download_root=str(paths.models_dir() / "whisper"))
    res = m.transcribe(audio, batch_size=8, language="en")
    align_model, meta = whisperx.load_align_model(language_code="en", device=device,
                                                  model_dir=str(paths.models_dir() / "align"))
    aligned = whisperx.align(res["segments"], align_model, meta, audio, device, return_char_alignments=False)
    return _words_from_segments(aligned["segments"])


def via_faster_whisper(wav: Path, model: str, device: str, compute: str, prompt: str | None = VERBATIM_PROMPT) -> list[dict]:
    from faster_whisper import WhisperModel

    m = WhisperModel(model, device=device, compute_type=compute, download_root=str(paths.models_dir() / "whisper"))
    segments, _info = m.transcribe(str(wav), language="en", word_timestamps=True, vad_filter=False,
                                   initial_prompt=prompt, condition_on_previous_text=False, beam_size=5)
    return _words_from_segments(list(segments))


def uncovered_speech(words: list[dict], speech: list[list[float]]) -> float:
    """Seconds of VAD speech with no transcribed word over them (dropped sentences show up here)."""
    total = 0.0
    for s, e in speech:
        covered = sum(max(0.0, min(e, w["end"] + 0.15) - max(s, w["start"] - 0.15)) for w in words)
        total += max(0.0, (e - s) - covered)
    return total


def via_hyperframes(wav: Path, model: str, workdir: Path) -> list[dict]:
    workdir.mkdir(parents=True, exist_ok=True)
    out = hf(["transcribe", str(wav), "--model", model, "--json"], cwd=workdir, json_out=True, timeout=1800)
    path = out.get("path") or out.get("transcript") or str(workdir / "assets" / "transcript.json")
    data = json.loads(Path(path).read_text())
    items = data if isinstance(data, list) else data.get("words", [])
    return [{"text": w["text"].strip(), "start": float(w["start"]), "end": float(w["end"]), "conf": float(w.get("confidence", 1.0))}
            for w in items if w.get("text", "").strip()]


def transcribe(wav: Path, workdir: Path, speech_end: float | None = None, prefer: str | None = None,
               speech: list[list[float]] | None = None) -> tuple[list[dict], str]:
    model, device, compute = model_for_tier()
    order = ["whisperx", "faster-whisper", "hyperframes"]
    if prefer in order:
        order.remove(prefer)
        order.insert(0, prefer)
    last_err = None
    for name in order:
        try:
            if name == "whisperx":
                words = via_whisperx(wav, model, device, compute)
            elif name == "faster-whisper":
                words = via_faster_whisper(wav, model, device, compute)
                if speech and uncovered_speech(words, speech) > 1.0:
                    alt = via_faster_whisper(wav, model, device, compute, prompt=None)
                    if uncovered_speech(alt, speech) < uncovered_speech(words, speech):
                        log.warning("prompted transcript dropped speech; using the unprompted one")
                        words = alt
            else:
                words = via_hyperframes(wav, model, workdir / "hf_transcribe")
            words = postprocess(words, speech_end)
            return words, f"{name}:{model}:{device}"
        except ImportError as e:
            log.info("transcriber %s not installed (%s)", name, e)
            last_err = e
        except Exception as e:  # noqa: BLE001 - fall through to the next transcriber
            log.exception("transcriber %s failed", name)
            last_err = e
    raise RuntimeError(f"all transcribers failed: {last_err}")


_PUNCT_SPLIT = re.compile(r"^(.*?)([.,!?;:…]+)?$")


def postprocess(words: list[dict], speech_end: float | None) -> list[dict]:
    out = []
    for w in words:
        if speech_end is not None and w["start"] > speech_end + 0.25:
            continue  # hallucination over a silent tail
        if w["end"] <= w["start"]:
            w["end"] = round(w["start"] + 0.05, 3)
        if out and w["start"] < out[-1]["end"]:
            w["start"] = out[-1]["end"]
            w["end"] = max(w["end"], w["start"] + 0.04)
        out.append(w)
    for i, w in enumerate(out, 1):
        w["id"] = f"w{i}"
        w.setdefault("flags", [])
    return out


def sentences(words: list[dict], pauses_after: dict[str, float] | None = None, long_pause: float = 0.7) -> list[dict]:
    """Split on terminal punctuation, or a long pause when the transcriber gave no punctuation."""
    pauses_after = pauses_after or {}
    sents, cur = [], []
    for w in words:
        cur.append(w)
        end_punct = w["text"].rstrip().endswith((".", "!", "?", "…"))
        if end_punct or pauses_after.get(w["id"], 0) >= long_pause:
            sents.append(cur)
            cur = []
    if cur:
        sents.append(cur)
    out = []
    for i, s in enumerate(sents, 1):
        sid = f"s{i}"
        for w in s:
            w["sentence"] = sid
        out.append({"id": sid, "from": s[0]["id"], "to": s[-1]["id"], "text": " ".join(w["text"] for w in s),
                    "start": s[0]["start"], "end": s[-1]["end"]})
    return out
