# VBase license ledger (§19)

Every license in this file was checked from a primary source on 2026-12-12. The sources were the GitHub license API (`gh api repos/<o>/<r>/license`), raw Hugging Face model cards and the HF model API, the PyPI JSON API, the npm registry, google/fonts `METADATA.pb`, and the vendors' own license pages. VBase is a paid commercial product, so it ships only permissive parts. Model weights are downloaded at `vbase setup` and are never committed to git.

Legend for **Ship?**: **Yes** = bundle or download freely. **Yes (download)** = fetch at setup from the upstream URL; do not rehost. **Attrib** = permissive but attribution is required (CC BY 4.0). **No** = do not ship.

| Component | Version/Model | License (verified) | Source URL checked | Ship? | Notes |
|---|---|---|---|---|---|
| HyperFrames CLI | npm `hyperframes` 0.10.37 | Apache-2.0 | https://registry.npmjs.org/hyperframes/latest ; `_reference/hyperframes/packages/cli/package.json` | Yes | Keep LICENSE + NOTICE. Its runtime dependency **GSAP is not OSI-licensed**: see "Do not ship / UNCLEAR". |
| HyperFrames `remove-background` model | `u2net_human_seg.onnx` (175,997,641 B, sha256 `01eb6a29…c73c`), from rembg's GitHub release | Apache-2.0 (U-2-Net); ONNX host rembg is MIT | `_reference/hyperframes/packages/cli/src/background-removal/manager.ts` ; https://github.com/xuebinqin/U-2-Net/blob/master/LICENSE ; https://github.com/danielgatis/rembg/blob/main/LICENSE.txt | Yes (download) | This is the only model the CLI supports (`DEFAULT_MODEL = "u2net_human_seg"`). It was trained on the Supervisely Person dataset. Upstream notes that it gives no hair-level accuracy. |
| U-2-Net (code + u2net / u2net_human_seg weights) | xuebinqin/U-2-Net | Apache-2.0 | https://github.com/xuebinqin/U-2-Net/blob/master/LICENSE | Yes | Same as above. |
| HyperFrames `transcribe`: whisper.cpp | ggml-org/whisper.cpp; default model `small.en` (ggml) from HF `ggerganov/whisper.cpp` @ `5359861c…` | MIT (code), MIT (ggml weights) | https://github.com/ggml-org/whisper.cpp/blob/master/LICENSE ; https://huggingface.co/api/models/ggerganov/whisper.cpp | Yes (download) | `packages/cli/src/whisper/manager.ts`. |
| HyperFrames `transcribe`: sherpa-onnx runner | k2-fsa/sherpa-onnx (PyPI 2.0.4) | Apache-2.0 | https://github.com/k2-fsa/sherpa-onnx/blob/master/LICENSE | Yes | The preferred Parakeet runner (`whisper/sherpa.ts`). |
| HyperFrames `transcribe`: parakeet-mlx runner | senstella/parakeet-mlx (PyPI 0.8.1) | Apache-2.0 | https://github.com/senstella/parakeet-mlx/blob/master/LICENSE ; https://pypi.org/pypi/parakeet-mlx/json | Yes | Apple Silicon only. Uses `mlx-community/parakeet-tdt-0.6b-v3`. |
| NVIDIA Parakeet TDT 0.6B v3 weights | `nvidia/parakeet-tdt-0.6b-v3`; int8 ONNX `csukuangfj/sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8` @ `2bda32ec…`; `mlx-community/parakeet-tdt-0.6b-v3` | **CC-BY-4.0** | https://huggingface.co/nvidia/parakeet-tdt-0.6b-v3/raw/main/README.md ; https://huggingface.co/api/models/csukuangfj/sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8 ; https://huggingface.co/api/models/mlx-community/parakeet-tdt-0.6b-v3 | Attrib (download) | The card says: "This model is ready for commercial/non-commercial use". Attribution is required: put the credit in the buyer README / NOTICE. This is only the second fallback. |
| WhisperX | PyPI `whisperx` 3.8.6 | BSD-2-Clause | https://github.com/m-bain/whisperX/blob/main/LICENSE ; https://pypi.org/pypi/whisperx/json | Yes | Pulls in pyannote-audio (MIT). **Set `vad_method="silero"`**; see the weights caveats. |
| WhisperX English alignment model (default) | torchaudio `WAV2VEC2_ASR_BASE_960H` (= `facebook/wav2vec2-base-960h`) | MIT (fairseq weights, redistributed by torchaudio under MIT); HF card says Apache-2.0 | https://github.com/m-bain/whisperX/blob/main/whisperx/alignment.py (`DEFAULT_ALIGN_MODELS_TORCH["en"]`) ; https://github.com/pytorch/audio/blob/main/src/torchaudio/pipelines/_wav2vec2/impl.py ; https://huggingface.co/api/models/facebook/wav2vec2-base-960h | Yes (download) | Commercially usable. Trained on LibriSpeech (CC BY 4.0, public-domain audiobooks). |
| jonatasgrosman/wav2vec2-large-xlsr-53-english | HF | Apache-2.0 | https://huggingface.co/api/models/jonatasgrosman/wav2vec2-large-xlsr-53-english | Yes (download) | **Not used by default for English.** WhisperX uses jonatasgrosman models only for ja/zh/nl/pt/ar/ru/etc. Fine if it is ever chosen. |
| faster-whisper | PyPI 1.2.1 | MIT | https://github.com/SYSTRAN/faster-whisper/blob/master/LICENSE ; https://pypi.org/pypi/faster-whisper/json | Yes | |
| CTranslate2 | PyPI 4.9.2 | MIT | https://github.com/OpenNMT/CTranslate2/blob/master/LICENSE ; https://pypi.org/pypi/ctranslate2/json | Yes | |
| Whisper weights (OpenAI) | openai/whisper | MIT (code **and** weights) | https://github.com/openai/whisper/blob/main/LICENSE ; README: "Whisper's code and model weights are released under the MIT License." | Yes (download) | HF `openai/whisper-medium.en` is tagged apache-2.0; either way it is permissive. |
| Systran/faster-whisper-medium.en, small.en | HF CTranslate2 conversions | MIT | https://huggingface.co/Systran/faster-whisper-small.en/raw/main/README.md ; https://huggingface.co/api/models/Systran/faster-whisper-medium.en | Yes (download) | |
| Silero VAD | PyPI `silero-vad` 6.3 (weights ship inside the package) | MIT | https://github.com/snakers4/silero-vad/blob/master/LICENSE ; https://pypi.org/pypi/silero-vad/json | Yes | README: "Published under permissive license (MIT)… zero strings attached". (The README badge alt-text still says "CC BY-NC 4.0", which is a stale label. The LICENSE file and the badge value are MIT.) |
| DeepFilterNet (+ DeepFilterNet3 weights) | PyPI `deepfilternet` 0.5.6; `models/DeepFilterNet3.zip`, `DeepFilterNet3_onnx.tar.gz` in the repo | MIT OR Apache-2.0 (dual, at your option) | https://github.com/Rikorose/DeepFilterNet/blob/main/LICENSE (+ LICENSE-MIT, LICENSE-APACHE) ; https://pypi.org/pypi/deepfilternet/json | Yes | The GitHub API reports NOASSERTION because of the dual license. The weights are in the repo under the same terms. |
| SpeechBrain | PyPI 1.1.2 | Apache-2.0 | https://github.com/speechbrain/speechbrain/blob/develop/LICENSE ; https://pypi.org/pypi/speechbrain/json | Yes | |
| speechbrain/spkrec-ecapa-voxceleb | HF | Apache-2.0 (weights) | https://huggingface.co/speechbrain/spkrec-ecapa-voxceleb/raw/main/README.md | Yes (download) | **Caveat:** it was trained on VoxCeleb1+2 (YouTube celebrity interviews). See "Model weights caveats". |
| MediaPipe | PyPI `mediapipe` 1.4.0 | Apache-2.0 | https://github.com/google-ai-edge/mediapipe/blob/master/LICENSE ; https://pypi.org/pypi/mediapipe/json | Yes | |
| MediaPipe Face Landmarker task models | Face Mesh V2, BlazeFace short-range, Blendshape V2 model cards | Apache-2.0 ("LICENSED UNDER Apache License, Version 2.0") | https://storage.googleapis.com/mediapipe-assets/Model%20Card%20MediaPipe%20Face%20Mesh%20V2.pdf ; https://storage.googleapis.com/mediapipe-assets/MediaPipe%20BlazeFace%20Model%20Card%20(Short%20Range).pdf ; https://storage.googleapis.com/mediapipe-assets/Model%20Card%20Blendshape%20V2.pdf | Yes (download) | `.task` bundles come from storage.googleapis.com/mediapipe-models. |
| MediaPipe Pose Landmarker task models | BlazePose GHUM 3D (lite/full/heavy) model card | Apache-2.0 | https://storage.googleapis.com/mediapipe-assets/Model%20Card%20BlazePose%20GHUM%203D.pdf | Yes (download) | |
| OpenCV | `opencv-python` 5.1.0.95 | Apache-2.0 | https://github.com/opencv/opencv/blob/5.x/LICENSE ; https://pypi.org/pypi/opencv-python/json | Yes | The wheels bundle FFmpeg (LGPL) as a shared library. That is acceptable unmodified, with notice. |
| PySceneDetect | PyPI `scenedetect` 0.7.4 | BSD-3-Clause | https://github.com/Breakthrough/PySceneDetect/blob/main/LICENSE ; https://pypi.org/pypi/scenedetect/json | Yes | |
| pyloudnorm | PyPI 0.2.0 | MIT | https://github.com/csteinmetz1/pyloudnorm/blob/master/LICENSE ; https://pypi.org/pypi/pyloudnorm/json | Yes | |
| librosa | PyPI 1.0.1 | ISC | https://github.com/librosa/librosa/blob/main/LICENSE.md ; https://pypi.org/pypi/librosa/json | Yes | |
| ACE-Step 1.5 (code) | GitHub `ACE-Music/ACE-Step-1.5` (was `ace-step/ACE-Step-1.5`; redirects) | MIT | https://github.com/ACE-Music/ACE-Step-1.5/blob/main/LICENSE | Yes | Install from git, not from PyPI: PyPI `ace-step` 0.1.0 is the **v1** package (Apache-2.0). |
| ACE-Step 1.5 weights | `ACE-Step/Ace-Step1.5` (turbo DiT, `acestep-5Hz-lm-1.7B`, VAE, Qwen3-Embedding-0.6B) + `acestep-v15-base/sft/xl-*`, `acestep-5Hz-lm-0.6B/4B` (now under `ACE-Music/`) | MIT (all ACE-Step repos); Qwen3-Embedding-0.6B and Qwen3 bases Apache-2.0; VAE `ace-step-v1.5-1d-vae-stable-audio-format` MIT | https://huggingface.co/ACE-Step/Ace-Step1.5/raw/main/README.md ; https://huggingface.co/api/models/ACE-Step/acestep-v15-base (etc.) ; https://huggingface.co/ACE-Music/ace-step-v1.5-1d-vae-stable-audio-format/raw/main/README.md ; https://huggingface.co/api/models/Qwen/Qwen3-Embedding-0.6B | Yes (download) | **COMMERCIAL-OK**: see "ACE-Step verdict". |
| three.js | npm `three` 0.187.0 | MIT | https://github.com/mrdoob/three.js/blob/dev/LICENSE ; https://registry.npmjs.org/three/latest | Yes | |
| Rapier | npm `@dimforge/rapier3d-compat` 0.21.0 | Apache-2.0 | https://github.com/dimforge/rapier.js/blob/master/LICENSE ; https://registry.npmjs.org/@dimforge/rapier3d-compat/latest | Yes | |
| yt-dlp | PyPI 2026.12.6 | Unlicense (public domain) | https://github.com/yt-dlp/yt-dlp/blob/master/LICENSE ; https://pypi.org/pypi/yt-dlp/json | Yes | The license is fine. Downloaded *content* keeps its own copyright: use it only for the customer's own or reference videos (Match mode). |
| uv | PyPI 0.13.14 | MIT OR Apache-2.0 | https://github.com/astral-sh/uv/blob/main/LICENSE-APACHE ; https://pypi.org/pypi/uv/json | Yes | |
| BiRefNet (alternative matting) | `ZhengPeng7/BiRefNet` (GitHub + HF) | MIT (code and HF weights) | https://github.com/ZhengPeng7/BiRefNet/blob/main/LICENSE ; https://huggingface.co/api/models/ZhengPeng7/BiRefNet | Yes (download), with caveat | See the weights caveats about training sets. **Do not confuse it with BRIA RMBG-2.0**, which is BiRefNet-based but non-commercial. |
| Robust Video Matting | PeterL1n/RobustVideoMatting | **GPL-3.0** (confirmed) | https://github.com/PeterL1n/RobustVideoMatting/blob/master/LICENSE | **No** | |
| video-shotcraft | Vincentwei1021/video-shotcraft (local copy `V.1.1.1/vbase/vendor/video-shotcraft`) | Apache-2.0 | https://github.com/Vincentwei1021/video-shotcraft/blob/main/LICENSE ; local `LICENSE` | Yes (techniques only) | See §3.4 resolution. Its templates require Remotion: do not ship them. |
| lemo-opuscar | lemomo-ai/lemo-opuscar (local copy is identical to upstream LICENSE) | Mixed: code **MIT**; all `*.md` docs and style prompts **CC BY-NC 4.0** + paid commercial licence; films CC BY 4.0 | https://github.com/lemomo-ai/lemo-opuscar/blob/main/LICENSE ; local `LICENSE` | **No** (docs) | See §3.4 resolution. |
| pixelfx | patch-gg/pixelfx (local copy `vendor/pixelfx`) | MIT (except the Patch Pixel font in `gallery/fonts`) | https://github.com/patch-gg/pixelfx/blob/main/LICENSE ; local `LICENSE`, `NOTICE.md` | Yes | Keep the MIT notices for Patch, Hugo Duprez (Sprite Fusion) and rehan-remade (Hollow Crown). |
| Fonts: Inter, Inter Tight, Anton, Bebas Neue, Oswald, League Gothic, JetBrains Mono | google/fonts `ofl/<name>/` | SIL OFL 1.1 (`license: "OFL"` in METADATA.pb; `OFL.txt` present; no Reserved Font Name) | https://github.com/google/fonts/tree/main/ofl/{inter,intertight,anton,bebasneue,oswald,leaguegothic,jetbrainsmono} | Yes | Ship each `OFL.txt` with the fonts. OFL forbids selling the fonts by themselves; bundling them in software is allowed. |
| Font: DM Serif Display | google/fonts `ofl/dmserifdisplay` | SIL OFL 1.1, **Reserved Font Name "Source"** | https://github.com/google/fonts/tree/main/ofl/dmserifdisplay | Yes | Ship it unmodified. If it is subset or modified, the derivative must not be named with "Source". |
| Lucide icons | npm `lucide-static` 1.91.0 | ISC, plus MIT for the Feather-derived icons (listed in LICENSE) | https://github.com/lucide-icons/lucide/blob/main/LICENSE ; https://registry.npmjs.org/lucide-static/latest | Yes | Ship the full LICENSE (both notices). GitHub API shows NOASSERTION because of the dual text. |
| Tabler icons | npm `@tabler/icons` 3.57.0 | MIT | https://github.com/tabler/tabler-icons/blob/main/LICENSE | Yes | |
| Phosphor icons | npm `@phosphor-icons/core` 2.1.1 | MIT | https://github.com/phosphor-icons/core/blob/main/LICENSE | Yes | |
| GSAP (dependency of HyperFrames + catalog blocks) | 3.x (3.14.2 vendored in some blocks) | **GSAP Standard License** (not OSI) | https://gsap.com/standard-license ; `_reference/hyperframes/CREDITS.md` ; `packages/{cli,core,player,studio}/package.json` | **UNCLEAR** | See "Do not ship". |
| mediabunny (HyperFrames studio) | | MPL-2.0 | `_reference/hyperframes/CREDITS.md` | Yes, unmodified | File-level copyleft. Do not modify its files. |
| ffmpeg | | LGPL/GPL builds | (per plan §19) | Not bundled | The customer installs it. |

## Model weights caveats

- **WhisperX English alignment is fine.** For `en`, `whisperx/alignment.py` uses torchaudio `WAV2VEC2_ASR_BASE_960H`. torchaudio documents it as "Originally published by the authors of wav2vec 2.0 under MIT License and redistributed with the same license." It was trained on LibriSpeech. The jonatasgrosman XLSR models are Apache-2.0 and are only used for other languages.
- **WhisperX VAD.** By default (`vad_method="pyannote"`) WhisperX loads a bundled `whisperx/assets/pytorch_model.bin` (pyannote/segmentation, HF card MIT, but gated on HF). Always pass `vad_method="silero"` (MIT). That also reuses the Silero VAD that VBase runs anyway.
- **WhisperX diarization: never enable it.** `pyannote/speaker-diarization-community-1` is **CC-BY-4.0, gated**, and needs an HF token. VBase uses SpeechBrain ECAPA for the second-voice check instead.
- **Parakeet (HyperFrames transcribe fallback) is CC-BY-4.0.** Commercial use is explicitly allowed, but attribution is mandatory. Add to NOTICE: "Parakeet TDT 0.6B v3 by NVIDIA, CC BY 4.0, https://huggingface.co/nvidia/parakeet-tdt-0.6b-v3". Or pin `--engine whisper` so it is never downloaded.
- **SpeechBrain ECAPA / VoxCeleb.** The weights are Apache-2.0. The training data is VoxCeleb1+2: audio of celebrities scraped from YouTube. The VGG page licenses only the *metadata* ("licensed under a Creative Commons Attribution-ShareAlike 4.0 International License", https://www.robots.ox.ac.uk/~vgg/data/voxceleb/vox2.html), and the underlying audio's copyright stays with the uploaders. The industry treats the trained weights as usable, and SpeechBrain releases them under Apache-2.0. Residual risk is low because VBase only produces an internal "is there a second voice" signal. Download the weights at setup from HF; do not rehost them. Record this caveat for the owner.
- **u2net_human_seg** was trained on the Supervisely Person dataset. The weights are released by the U-2-Net authors under the repo's Apache-2.0. Quality limit: no hair-level detail.
- **BiRefNet.** The weights are MIT, but the "general use" checkpoints list training sets that include research-only datasets (e.g. P3M-10k, DIS5K). The license on the weights is MIT, and that is what governs distribution, but flag it to the owner if BiRefNet replaces u2net. Do **not** use BRIA RMBG-1.4/2.0 (non-commercial).
- **MediaPipe task models.** Each model card states "LICENSED UNDER Apache License, Version 2.0" (Face Mesh V2, BlazeFace, Blendshape V2, BlazePose GHUM 3D).
- **ACE-Step LM** is fine-tuned from Qwen3 (0.6B/1.7B/4B). Qwen3 is Apache-2.0 and the ACE-Step fine-tunes are MIT, so it is permissive end to end. The bundled VAE is ACE-Step's own Oobleck-architecture VAE (MIT). It is *not* Stability's Stable Audio Open VAE, which would have been under the Stability Community License; the architecture class name alone does not bring in Stability's terms.
- **Whisper / faster-whisper weights**: MIT for both the OpenAI originals and the Systran CTranslate2 conversions.

## ACE-Step verdict

**COMMERCIAL-OK** for code, weights and generated audio.

- Code: MIT. "MIT License / Copyright (c) 2026 ACEStep" (https://github.com/ACE-Music/ACE-Step-1.5/blob/main/LICENSE). The README says "This project is licensed under [MIT](./LICENSE)".
- Weights: every ACE-Step 1.5 HF repo carries `license: mit`: `Ace-Step1.5`, `acestep-v15-base`, `-sft`, `-xl-turbo`, `-xl-sft`, `acestep-5Hz-lm-0.6B`, `-4B`, and the VAE repo. The bundled Qwen3-Embedding-0.6B is Apache-2.0.
- Generated audio, from the HF model card (https://huggingface.co/ACE-Step/Ace-Step1.5/raw/main/README.md):
  > "**💰 Commercial-Ready:** Unlike many models trained on ambiguous datasets, ACE-Step v1.5 is designed for creators. You can strictly use the generated music for **commercial purposes**."
  >
  > "**📚 Safe & Robust Training Data:** The model is trained on a massive, legally compliant dataset consisting of: Licensed Data… Royalty-Free / No-Copyright Data… Synthetic Data: High-quality audio generated via advanced MIDI-to-Audio conversion."
- Caveats (they do not block shipping):
  - The training-data claims are the authors' own statements and have not been independently audited.
  - The GitHub disclaimer warns of "potential risks such as unintentional copyright infringement due to stylistic similarity" and says "The authors are not responsible for any misuse".
  - VBase should therefore generate **instrumental tracks only**, without "in the style of <artist>" prompts. It should record the prompt, seed, model id and revision for each track in `provenance.csv`, and run a quick similarity / ear check before adding a track to the library.
- Consequence for §11.4: **Source A (vendor-generated ACE-Step library) is allowed.** CC0 tracks (Source B) are still recommended as a fallback.

## Unknown repos (§3.4) resolved

| Name | URL | License | What it does | Verdict |
|---|---|---|---|---|
| video-shotcraft | https://github.com/Vincentwei1021/video-shotcraft (local: `V.1.1.1/vbase/vendor/video-shotcraft`, Apache-2.0 LICENSE present) | Apache-2.0 (code and docs). Remotion has its own company license. Freesound SFX keep their per-file licenses. | A Claude Code skill for cinematic product promos: 124+ "shot recipe cards", 2.5D page camera moves, beat sync and sound design, implemented in **Remotion**. | **USE (techniques only).** Turn the shot recipe cards into VBase HyperFrames recipes, crediting the source in each recipe's provenance and keeping the Apache NOTICE. Do **not** ship its Remotion templates or components (Remotion is "Not used" per §19), and do not ship its downloaded Freesound audio unless each file is CC0. |
| lemo-opuscar | https://github.com/lemomo-ai/lemo-opuscar (local copy matches upstream LICENSE) | Code MIT. **All docs and style prompts (`*.md`, STYLE.md, prompts) are CC BY-NC 4.0**, and "putting them, whole, in part or adapted, into a product or service run for commercial advantage… needs a commercial licence". Films CC BY 4.0. Clawd and third-party marks are excluded. | A toolbox of 99 code-made film styles (a style prompt plus a demo film per style). | **DROP.** The useful part is the style docs, which are non-commercial and need a paid licence to go into a product. The MIT code in `core/` and `tools/` could legally be reused, but it is not worth the confusion. Do not copy or adapt any STYLE.md text into VBase looks. If the owner wants it, email lemomo.studio@gmail.com for a commercial licence. |
| pixelfx | https://github.com/patch-gg/pixelfx (local: `vendor/pixelfx`) | MIT. Exception: the Patch Pixel font in `gallery/fonts` is proprietary. NOTICE credits Sprite Fusion (MIT) and Hollow Crown (MIT). | 244 procedural pixel-art VFX (explosions, lightning, magic) written as small JS effects, plus a Claude Code skill. | **USE.** Effects can become recipes or scene loops. Keep LICENSE + NOTICE.md and exclude `gallery/fonts`. It is of limited stylistic fit for talking-head edits, so take only a few effects. |

## CC0 media sources

| Source | License | How to filter and record provenance | Notes |
|---|---|---|---|
| **Freesound** (https://freesound.org/help/faq/) | Per file: CC0, CC BY or CC BY-NC | Use only `license:"Creative Commons 0"` in the API filter. Store the sound id, URL, author, license and download date in `provenance.csv`. | The best SFX source (whoosh, pop, click, riser, hit, typewriter, shutter). It also has CC0 music loops and pads. The FAQ warns that "Some sounds you cannot use commercially": never take BY-NC. |
| **Kenney.nl** (https://kenney.nl/support) | All CC0 | Pack name, URL and version. | "all game assets on the asset pages are public domain licensed (CC0). You're free to use them, even in commercial projects." Audio packs: interface-sounds, ui-audio, impact-sounds, digital-audio, sci-fi-sounds, music-jingles. Good for clicks, pops and impacts; little long-form music. |
| **OpenGameArt.org** (https://opengameart.org/content/faq) | Per item: CC0, CC BY, CC BY-SA, GPL, OGA-BY | Filter by license = CC0 only and record the item URL and author per file. Re-check the license on each item page. | Has CC0 music collections (e.g. "Musics Like CC0 1.0"). Quality varies, so curate by ear. |
| **Free Music Archive** (https://freemusicarchive.org/License_Guide) | Per track, including CC0 | Take only tracks marked CC0 (public-domain dedication). Record the track URL, artist and license snapshot date. | Active (© 2026 Tribe of Noise). Most of the catalogue is CC BY / BY-NC, so filter strictly. |
| **ACE-Step 1.5 (self-generated)** | Output usable commercially (see verdict) | Record the prompt, seed, model and revision per track. | The primary music source per §11.4 Source A. |

**Not CC0 (do not use for the shipped library):**
- **Pixabay.** It uses its own Content License, not CC0. That license forbids selling or distributing content "on a Standalone basis" where "no creative effort has been applied", which is exactly what a downloadable music/SFX library would be (https://pixabay.com/service/license-summary/).
- **Mixkit** (Envato's own licence).
- **ZapSplat** and the **Sonniss GDC bundles**: royalty-free, but not redistributable as a library.
- **Incompetech**: CC BY.
- **FreePD.com** used to be public domain, but it is **closed**. The site says "[freepd.com] is now permanently closed", 2008–2025.

## Do not ship

- **Robust Video Matting**: GPL-3.0.
- **lemo-opuscar docs and style prompts**: CC BY-NC 4.0, and commercial use needs a paid licence.
- **tenfoldmarc** video-edit, reel-style-match, hook-stack, cartoon-ad-studio, self-improve and script-studio: no license; study only (§3.2).
- **Remotion** and video-shotcraft's Remotion templates and components (company license).
- **pyannote speaker-diarization-community-1**: CC-BY-4.0, gated. Not needed.
- **BRIA RMBG-1.4/2.0**: non-commercial.
- **Pixabay / Mixkit / ZapSplat / Sonniss / CC BY / BY-NC media**: anything that is not CC0 or self-made.
- **Patch Pixel font** (`pixelfx/gallery/fonts`): proprietary.
- **ffmpeg**: not bundled; the customer installs it.
- **UNCLEAR (owner decision): GSAP.** GSAP is an npm dependency of HyperFrames (`packages/cli`, `core`, `player`, `studio`) and is used throughout the catalog blocks. It is under the GSAP Standard License, not an OSI license. That license allows commercial use but excludes "tools that allow users to build visual animations without code that… competes with Webflow's visual animation building capabilities." VBase outputs rendered video, not web animations, so this is probably fine. GSAP's FAQ says niche tools are OK and that you should contact GSAP if unsure. VBase should not vendor GSAP itself: rely on HyperFrames' dependency and keep `GSAP-NOTICE.txt` where blocks vendor it. Ask the owner whether to email GSAP for written confirmation.
- **Catalog blocks with third-party assets**: check them one by one before turning them into recipes. Per HyperFrames CREDITS.md, the CARTO/OSM map (ODbL + CC BY, credit must stay visible) and the "origin to be confirmed" textures in canopy-part-title, glass-shard-title and frost-sequence-camera-orbit are unresolved. Do not ship those assets.

## VBase-made assets (owned by VBase, shipped)

| Asset | How it is made | License |
|---|---|---|
| SFX pack (`assets/sfx/*.wav`, 10 sounds) | Synthesised by `engine/vbase/audio/sfx.py` (noise/sine synthesis); `provenance.csv` records it | Self-made (CC0-equivalent) |
| Look LUTs (`.cube`) and gradient maps | Generated by code from each look's numbers (`compose/looks.py`) | Self-made |
| Recipes (`recipes/**`) | VBase code; catalog blocks studied/adapted are credited in each `recipe.json` → `source` (Apache-2.0) | VBase + Apache-2.0 attributions |
| Scene loops (`loops/sources/**`, rendered library) | Rendered by the vendor at build time from VBase sources (some adapted from Apache-2.0 catalog blocks, credited in each file) | Self-made + Apache-2.0 attributions |
| `assets/geo/cities.json` | City names and coordinates (facts) written for VBase | Self-made |
| Synthetic test fixtures (`tests/fixtures/generated`) | macOS `say` TTS + ffmpeg test pattern; dev-only, never shipped | n/a (not shipped) |
