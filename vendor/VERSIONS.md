# Pinned versions (recorded 2026-12-12)

## Node (package.json / package-lock.json)
| Package | Version | License | Role |
|---|---|---|---|
| hyperframes (CLI) | 0.10.37 | Apache-2.0 | render, lint/check, snapshot, remove-background, transcribe (fallback) |
| three | 0.187.0 | MIT | live 3D recipes (high tier) + scene-loop build |
| @dimforge/rapier3d-compat | 0.21.0 | Apache-2.0 | baked physics for loops |
| lucide-static | 1.91.0 | ISC | icons (copied to assets/icons/lucide) |
| world-atlas | 2.0.2 | ISC (Natural Earth, public domain) | map geometry (assets/geo) |
| d3-geo | 3.1.2 | ISC | map projections at recipe build time |
| topojson-client | 3.1.0 | ISC | map geometry decoding |
| GSAP (served by HyperFrames from its vendored copy) | 3.14.2 | GSAP standard license (see docs/licenses.md) | motion |

## HyperFrames skills (vendor/hyperframes-skills)
heygen-com/hyperframes @ 336a9cf6acd4 · heygen-com/hyperframes-community-skills @ ba7a0bb6d356

## Python (uv.lock, Python 3.11)
- numpy 1.26.4
- librosa 0.11.0
- pyloudnorm 0.2.0
- opencv-python-headless 4.11.0.86
- faster-whisper 1.1.0
- mediapipe 1.4.0
- scenedetect 0.7.4
- silero-vad 6.3
- jsonschema 4.26.0
- torch 2.15.0
- ctranslate2 4.4.0
- Pillow 13.0.0
- scipy 1.17.1
- soundfile 0.14.0

## Models (downloaded by `vbase setup`, see engine/vbase/platform/manifest.json)
faster-whisper small.en / medium.en (MIT) · Silero VAD 5 (MIT) · MediaPipe Face Landmarker + Pose Lite (Apache-2.0) ·
u2net_human_seg via HyperFrames remove-background (Apache-2.0) · optional: WhisperX align (WAV2VEC2_ASR_BASE_960H),
SpeechBrain ECAPA, DeepFilterNet3.
