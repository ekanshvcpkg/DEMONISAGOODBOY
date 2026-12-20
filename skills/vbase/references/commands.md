# vbase commands (§7.4)

```
vbase setup [--check] [--skip-downloads] [--tier low|mid|high]   vbase bench   vbase update
vbase check-input <file> --kind video|image|ref
vbase new <project> <video...> --mode match|auto|describe [--ref <file|url>] [--describe "<text>"]
          --cta comment|follow|qr [--cta-text ..] [--handle ..] [--qr-url ..] [--logo ..] [--profile ..] [--screenshot ..]
vbase run <project> [--until <stage>] [--no-ai]      # resumes; pauses only at needs_input
vbase status <project>                                # state.json + timing + usage (JSON)
vbase analyze | validate | previews | assets | compose [--safe] | critic-measure | render [--draft] | finish <project> [--force]
vbase study-ref [<project>] [--file <ref> --out <dir>] [--house refs/house]
vbase plan-context <project>     vbase submit-plan <project> <edit_plan.json>
vbase pick <project> <look>      vbase submit-fixes <project> <fixes.json>
vbase notes <project> "<customer notes>"
vbase usage <project> <stage> --chars N --images N [--agent name]
vbase recipes list|menu|test [ids]|gallery     vbase loops list|build [ids]|verify     vbase looks
vbase memory show|propose|accept "<rule>"|log '<json>'
vbase eval [--clips test-clips/] [--fixtures] [--phase Pn] [--modes auto,match]
vbase fixtures make
```

UI contract: `<project>/state.json` = {stage, progress 0..1, needs_input: null | {type, options?, files?, message,
answer_with}}; `<project>/events.jsonl` append-only. A UI answers with `vbase pick` / `submit-plan` /
`submit-fixes` / `notes`, then `vbase run` again. The engine never depends on chat (`--no-ai` runs it end to end).
