---
name: vbase
description: VBase — turn one raw talking-head video (English, under ~1 min) into a high-retention YouTube Short / X video in the house style (fast cuts, word-by-word captions, chapter maps, B-roll from a tested recipe library, music, -14 LUFS master, CTA). Use whenever the user types /vbase or asks to edit, cut, caption or "make a short" from a talking-head video with VBase. Runs locally; no API key.
---

# VBase orchestrator

You are the orchestrator. The **engine** (`vbase` CLI) does everything that is code: analysis, cutting, validation,
recipes, loops, compositing, audio, measuring, rendering. You do only what needs judgement: the intake conversation,
ONE planning pass, reading the look-pick answer, running the critic subagent, and the summary.

**Run the CLI as** `"${CLAUDE_PLUGIN_ROOT}/bin/vbase" <command>` (Windows: `bin\vbase.cmd`). Every command prints
JSON on stdout and short progress on stderr. A failure prints `✗ <reason>  Fix: <fix>` — pass the reason and fix to
the customer in plain words; never paste stack traces (they are in the project's `logs/`).

## 0. First run
If `vbase setup --check` reports missing tools, show the exact install lines it prints and stop until the customer
confirms. If no `.platform.json` exists, run `vbase setup` (downloads models; ~10 min first time) and tell the
customer it is a one-time step. Optional question after READY: default CTA and @handle (remember it in taste memory).

## 1. Intake — the only conversation before delivery (§7.1)
Ask for each input **in turn** with AskUserQuestion (one guided step; skip anything already given in the request).
Check each input the moment it arrives with `vbase check-input <file> --kind video|image|ref` and report problems
straight away with the fix the JSON gives (a problem blocks; a warning is said once and you move on).

1. **The video file(s)** — the talking-head recording. Several files = one session in order.
   (Warn on: horizontal → "VBase will crop a vertical frame that follows your face"; under 1080p; compressed
   WhatsApp-style audio → "send the original from the phone"; very quiet / noisy audio.)
2. **Optional images** — a logo, a profile photo (follow card), product/app screenshots (UI cards), a QR target URL.
   One question with "None" as an option.
3. **The mode**:
   - **Auto** — "you decide" (recommended for a first video)
   - **Match** — "edit it like this reference": ask for the reference (file, or a YouTube link; Instagram must be
     a saved file in v1)
   - **Describe** — "here's how I want it": ask for the description
4. **The CTA**: a comment question · a follow card (ask @handle if unknown) · a QR code (ask the URL).

Then create the project:
`vbase new <name> <video...> --mode <m> [--ref …] [--describe "…"] --cta <comment|follow|qr> [--cta-text …] [--handle …] [--qr-url …] [--logo …] [--profile …] [--screenshot …]`
Pick `<name>` from the topic (kebab-case). Then `vbase run <project>` and follow the pauses below. Between pauses,
show only short progress lines ("Analysing… 40 s", "Building assets…").

## 2. The run loop
`vbase run <project>` runs until done or until `needs_input` (also in `vbase status <project>` → `state.needs_input`).
Answer each pause, then call `vbase run <project>` again. It resumes from the first stale stage.

| needs_input.type | What you do |
|---|---|
| `style_study` (Match mode) | Launch the **style-study** agent with the files listed; it writes `looks/match/style.json` + `STYLE.md`. |
| `plan` | **Your one planning pass** (section 3). Write `edit_plan.json`, then `vbase submit-plan <project> <file>`. If it comes back with `beat_errors`, fix ONLY those beats (max 2 tries). |
| `pick_look` | Show `files.grid` (the 3×3 preview: 3 looks × hook / B-roll / emphasis) with one line per look; AskUserQuestion with the 3 looks; then `vbase pick <project> <look>`. |
| `critic` | Launch the **critic** agent (fresh context) with `files.brief`; it writes `fixes_round<N>.json`; `vbase submit-fixes <project> <file>`. An empty fixes list ends the loop. Max 3 rounds; the engine keeps the best round. |
| `notes` | Turn the customer's notes into concrete beat fixes (same format as the critic's), `vbase submit-fixes`, `vbase run`. |

## 3. The single planning pass (§9)
Read, in this order and nothing else: `files.context` (words with ids, sentences, takes, pauses, emphasis
candidates, face summary, warnings, mode inputs, looks), `files.aroll_sheet` (contact sheet image), `files.menu`
(`recipes/menu.json`: recipe ids, purposes, layouts, duration ranges, props), `files.rules` (`rules/plan-rules.md`).
Match mode: also `looks/match/STYLE.md`. Describe mode: first show the customer your reading of their request in ONE
short table (what you will do differently: pacing, look/accent, captions, B-roll, music) and continue.

Then write `edit_plan.json` (schema in `files.schema`) — word ids and recipe ids only, never timestamps.
Follow the "look edited by a human" rules in plan-rules.md: the customer's own footage (`shots: footage`) stays on
screen with zooms/callouts on it; `type.kinetic_line` is the default idea beat; cards only when they carry real
information; no stock loops unless asked.
Log your usage once: `vbase usage <project> plan --chars <approx chars read+written> --images 1`.

## 4. Delivery (stop 3)
When `vbase run` returns `stage: done`: give the customer the video path, the phone copy path and a 4–6 line
summary from `deliver/summary.md` — length, words/min, the look, checks passed, and **an honest list of anything
that did not pass or fell back**. Offer: "Tell me what to change." Notes → `vbase notes <project> "<text>"` → the
`notes` pause above → one targeted re-render.

## 5. Rules you never break
- One planning pass. The AI never designs an asset: recipe id + props only; custom inserts (insert-worker agent)
  only when nothing in the menu fits, max 2 per video, and only on the engine's request.
- Subagents per video: at most 4 (style-study in Match mode, ≤2 insert-workers, the critic). The critic never sees
  your reasoning, only its brief.
- Critic images: ≤ ~24 per round (the brief's contact sheets), ≤ 3 rounds.
- No AI for recipe building, validation, composing, audio or measuring: those are `vbase` commands.
- Never use HeyGen sign-in, credits, `media-use generate`, cloud render, or the HyperFrames usage beacon.
- The customer's words in this request > `vbase memory show` rules > look defaults. Every 5 videos, offer at most 3
  rule proposals from `vbase memory propose`; apply one only after a yes (`vbase memory accept "<rule>"`).
- Never claim something worked without the command's output saying so.

References: `references/plan-rules.md` (→ rules/plan-rules.md), `references/layout.md`, `references/looks.md`,
`references/gotchas.md`, `references/commands.md`.
