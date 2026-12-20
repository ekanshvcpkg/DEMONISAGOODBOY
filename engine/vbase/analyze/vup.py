"""`vbase analyze`: build the Video Understanding Package (vup.json) for a project (§13).

Steps run in parallel where they don't depend on each other; each is timed into vup.timings.
Several input videos are normalised, then joined in order (one recording session split into files).
"""
from __future__ import annotations

import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from ..core.errors import InputError
from ..core.log import progress
from ..core.media import FPS, extract_wav, probe
from ..core.proc import ffmpeg
from ..core.project import Project, write_json
from ..core.schemas import check
from . import audio_quality, face, flags, normalize, prosody, speech, transcript, visual


class _Timer(dict):
    def run(self, name, fn, *a, **kw):
        t0 = time.perf_counter()
        try:
            return fn(*a, **kw)
        finally:
            self[name] = round(time.perf_counter() - t0, 2)


def _join(parts: list[Path], dst: Path) -> None:
    lst = dst.with_suffix(".txt")
    lst.write_text("".join(f"file '{p.as_posix()}'\n" for p in parts), encoding="utf-8")
    ffmpeg(["-f", "concat", "-safe", "0", "-i", str(lst), "-vf", f"setpts=N/{FPS}/TB", "-af", "asetpts=PTS-STARTPTS",
            "-fps_mode", "cfr", "-r", str(FPS), "-c:v", "libx264", "-crf", "14", "-preset", "veryfast", "-g", str(FPS),
            "-bf", "0", "-c:a", "aac", "-b:a", "256k", str(dst)], what="join input videos")


def analyze(pr: Project, prefer_transcriber: str | None = None) -> dict:
    cfg = pr.config
    videos = [Path(v) for v in cfg["videos"]]
    for v in videos:
        if not v.exists():
            raise InputError(f"Video not found: {v}", "Check the path, then run `vbase analyze` again.", code="video_missing")
    T = _Timer()
    work = pr.p("work")
    sheets = pr.p("analysis", "sheets")
    sheets.mkdir(parents=True, exist_ok=True)

    progress("Normalising to 30 fps / 48 kHz")
    norms = []
    for i, v in enumerate(videos):
        norms.append(T.run(f"normalize_{i}", normalize.normalize, v, work / f"src_norm_{i}.mp4"))
    norm_path = work / "src_norm.mp4"
    if len(norms) == 1:
        Path(norms[0]["path"]).replace(norm_path)
    else:
        T.run("join", _join, [Path(n["path"]) for n in norms], norm_path)
    np_ = probe(norm_path)

    progress("Tracking the face and reframing to 9:16")
    face_src = T.run("face_src", face.track, norm_path)
    ref = T.run("reframe", normalize.reframe, norm_path, work / "src_cfr.mp4", face_src["track"], work)
    src = Path(ref["path"])
    wav = work / "audio.wav"

    with ThreadPoolExecutor(max_workers=4) as ex:
        f_face = ex.submit(T.run, "face", (lambda: face_src) if not ref["crop"] else face.track, *([] if not ref["crop"] else [src]))
        f_wav = ex.submit(T.run, "extract_audio", extract_wav, src, wav)
        f_wav.result()
        f_vad = ex.submit(T.run, "vad", speech.vad, wav)
        f_scn = ex.submit(T.run, "scenes", visual.scenes, src)
        f_vq = ex.submit(T.run, "visual_quality", visual.quality, src)
        f_sheet = ex.submit(T.run, "contact_sheet", visual.contact_sheet, src, sheets / "aroll.jpg")
        speech_ivals, vad_kind = f_vad.result()
        speech_end = speech_ivals[-1][1] if speech_ivals else None
        progress("Transcribing (word timings)")
        f_tr = ex.submit(T.run, "transcript", transcript.transcribe, wav, work, speech_end, prefer_transcriber, speech_ivals)
        f_aq = ex.submit(T.run, "audio_quality", audio_quality.measure, wav, speech_ivals, norms[0]["orig"])
        words, transcriber = f_tr.result()
        face_res, scenes, vq, aq = f_face.result(), f_scn.result(), f_vq.result(), f_aq.result()
        f_sheet.result()

    progress("Flagging fillers, pauses and retakes; reading prosody")
    pauses_after = {}
    for a, b in zip(words, words[1:]):
        pauses_after[a["id"]] = b["start"] - a["end"]
    sents = transcript.sentences(words, pauses_after)
    T.run("flags", flags.flag_fillers, words)
    flags.flag_low_conf(words)
    takes = T.run("retakes", flags.flag_retakes, words)
    gaps = T.run("gap_sounds", flags.gap_sounds, words, wav, speech_ivals)
    pros = T.run("prosody", prosody.analyse, words, sents, wav)
    duration = ref["frames"] / FPS
    pz = speech.pauses(words, duration)

    vup = {
        "version": 1,
        "source": {"path": str(src), "hash": pr.config.get("input_hash", ""), "duration": round(duration, 3), "fps": FPS,
                   "frames": ref["frames"], "width": 1080, "height": 1920, "orig": norms[0]["orig"],
                   "crop": ref["crop"], "upscaled": ref["upscaled"], "punch_in_headroom": ref["punch_in_headroom"],
                   "normalized_size": [np_.width, np_.height]},
        "transcriber": transcriber,
        "vad": vad_kind,
        "words": words,
        "sentences": sents,
        "takes": takes,
        "speech": speech_ivals,
        "pauses": pz,
        "gap_sounds": gaps,
        "prosody": pros,
        "audio_quality": aq,
        "face": face_res,
        "scenes": scenes,
        "shots": face.shots(face_res.get("track", []), duration, scenes),
        "visual": vq,
        "sheets": {"aroll": str(sheets / "aroll.jpg")},
        "timings": dict(T),
    }
    check("vup", vup, "vup.json")
    write_json(pr.p("analysis", "vup.json"), vup)
    return vup
