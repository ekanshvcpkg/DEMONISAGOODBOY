# House study — PENDING-INPUT

The owner's 3 reference shorts are in `refs/house/` (copied from V.1.1.1, 720×1280, 23.976–25 fps). In structure
mode they are **not processed** (owner instruction: no real video until "start the workflow").

When the workflow starts:
1. `vbase study-ref --house refs/house` → per-reference `measure.json`, 2 fps sheets and motion strips here, plus
   `targets.json` (the eval targets, §15). All timings are in seconds; caption sizes are scaled 720 → 1080 (×1.5).
2. The style-study agent reads it and writes `STYLE.md` (Vocabulary + pacing profile) and updates
   `looks/redroom/style.json` from placeholder to `"status": "measured"` (then the other house looks).

Until then the looks are placeholders built from the plan's numbers, and the eval scores against the plan's targets
(marked PENDING-INPUT in every eval report).
