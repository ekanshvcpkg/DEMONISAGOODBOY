# VBase

VBase turns one raw talking-head video into a high-retention YouTube Short / X video — on your own computer, inside
your own Claude Code, with no API key.

You give it a video of one person talking to camera (English, up to about a minute). VBase:
- cuts the pauses, fillers and retakes (fast, ~210 words per minute, one deliberate dramatic pause allowed);
- opens with your hook in the first 3 seconds, with a title card on top;
- adds word-by-word captions, one huge emphasis word per sentence, some words behind your head;
- brings back a chapter map at every list item;
- cuts away every 1.5–2.5 s to full-screen B-roll: data cards, maps, fake UI cards, diagrams, 3D scenes, mood scenes;
- grades the picture (dark, desaturated, one accent colour), adds a music bed and sound effects, and masters loud and
  clean (−14 LUFS);
- ends with your call to action: a comment question, a follow card or a QR code.

## How it works (3 stops)
1. **Tell it what you have** — `/vbase` asks for your video, optional images (logo, profile photo, screenshots, QR
   link), the mode, and the call to action. Every file is checked as it arrives.
   - **Auto**: VBase decides. **Match**: give a reference short ("edit it like this"). **Describe**: say how you want it.
2. **Pick a look** — you see 3 looks side by side (hook, a B-roll moment, an emphasis word) and pick one.
3. **Get the video** — the full-quality file, a phone copy (1080×1920, under 30 MB) and a short summary that
   honestly lists anything that did not come out right. Tell it what to change; it fixes that part and re-renders.

## Requirements
- **Minimum**: macOS 13+ or Windows 10 22H2+/11 · 4-core CPU · 8 GB RAM · 12 GB free disk (models, music and scene
  library) · Node.js 22+ · ffmpeg · a current Claude Code.
- **Recommended**: 16 GB RAM · Apple Silicon, or an NVIDIA GPU with 6 GB+.
- No GPU is needed. With one, VBase uses it (faster transcription, live 3D instead of the CSS-3D versions).
- First run: `vbase setup` checks your machine, installs what is missing (it prints the exact install line), downloads
  the models and libraries once (~10 minutes), measures your machine and renders a 5-second test. Then it says READY.

## Time
Under 20 minutes for a 1-minute video on a normal laptop with no GPU (quality comes first).

## Good to know (v1)
- **No real stock footage in v1.** Places become stylised maps and code-made scenes, not real city footage. Your own
  references may use real footage; VBase's version will look more designed and less documentary.
- English only. Vertical 9:16 only (16:9 comes later).
- Instagram reference links can't be downloaded: save the reel and give the file. YouTube links work (needs yt-dlp).
- Compressed audio (e.g. a video sent through WhatsApp), very quiet or noisy recordings are detected at intake; VBase
  tells you before it starts. Send the original file for the best result. See `docs/filming-guide.md`.
- Everything runs locally. Your video never leaves your computer (Claude Code sees text summaries and a few contact
  sheets of frames during planning and review).

## Licences
VBase ships only permissively licensed parts; see `docs/licenses.md`. ffmpeg is not bundled — you install it.
