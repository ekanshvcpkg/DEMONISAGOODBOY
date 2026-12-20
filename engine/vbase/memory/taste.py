"""Taste memory (§16): ~/.vbase/memory/feedback.jsonl (events) + taste.md (the customer's confirmed rules).

- Every look pick, note, accepted / rejected fix is logged with context (look, recipe, purpose).
- Every 5 videos (or on request) `propose()` suggests at most 3 rule changes from the log; they are applied only
  after the customer says yes (`accept`). VBase never edits its own skill files from feedback.
- Precedence: the customer's words in the current request > taste.md rules > look defaults.
"""
from __future__ import annotations

import json
import re
from collections import Counter
from datetime import datetime, timezone

from ..core import paths


def _dir():
    d = paths.memory_dir()
    d.mkdir(parents=True, exist_ok=True)
    return d


def log_event(ev: dict) -> dict:
    ev = {"t": datetime.now(timezone.utc).isoformat(timespec="seconds"), **ev}
    with open(_dir() / "feedback.jsonl", "a", encoding="utf-8") as f:
        f.write(json.dumps(ev, ensure_ascii=False) + "\n")
    return {"ok": True, "logged": ev}


def events() -> list[dict]:
    f = _dir() / "feedback.jsonl"
    if not f.exists():
        return []
    return [json.loads(l) for l in f.read_text(encoding="utf-8").splitlines() if l.strip()]


def rules() -> list[str]:
    f = _dir() / "taste.md"
    if not f.exists():
        return []
    return [l[2:].strip() for l in f.read_text(encoding="utf-8").splitlines() if l.startswith("- ")]


def show() -> dict:
    ev = events()
    videos = len({e.get("project") for e in ev if e.get("project")} | {e["t"][:16] for e in ev if e.get("kind") == "look_pick"})
    return {"rules": rules(), "events": len(ev), "videos": videos, "proposal_due": videos > 0 and videos % 5 == 0}


PATTERNS = [
    (r"\b(bigger|larger) caption", "Captions one size bigger (size_px +12)."),
    (r"\b(smaller) caption", "Captions one size smaller (size_px -10)."),
    (r"\bno (music|bgm)\b", "No music bed."),
    (r"\b(less|fewer) (sfx|sound effects|whoosh)", "At most 2 sound effects per 10 s."),
    (r"\bno serif", "Never use serif fonts."),
    (r"\b(slower|calmer)\b", "Slower pacing: change every 2.0-3.0 s."),
    (r"\b(faster|more cuts)\b", "Faster pacing: change every 1.2-2.0 s."),
    (r"accent (?:=|is|to|should be) ?(#[0-9a-fA-F]{6}|\w+)", "Accent colour = {0}."),
]


def propose(max_rules: int = 3) -> dict:
    ev = events()
    counts: Counter = Counter()
    examples: dict[str, str] = {}
    for e in ev:
        if e.get("kind") == "notes":
            for pat, rule in PATTERNS:
                m = re.search(pat, e.get("text", ""), re.I)
                if m:
                    r = rule.format(*m.groups()) if "{0}" in rule else rule
                    counts[r] += 1
                    examples.setdefault(r, e["text"])
        if e.get("kind") == "look_pick":
            counts[f"Prefer the look '{e['look']}' when it fits."] += 0.5
    have = set(rules())
    props = [{"rule": r, "evidence": n, "example": examples.get(r, "")} for r, n in counts.most_common() if r not in have and n >= 1][:max_rules]
    return {"proposals": props, "note": "Apply only after the customer says yes: `vbase memory accept \"<rule>\"`."}


def accept(rule: str | None) -> dict:
    if not rule:
        return {"ok": False, "reason": "no rule given"}
    f = _dir() / "taste.md"
    cur = f.read_text(encoding="utf-8") if f.exists() else "# Taste rules (confirmed by the customer)\n\n"
    if rule not in rules():
        cur += f"- {rule}\n"
        f.write_text(cur, encoding="utf-8")
    log_event({"kind": "rule_accepted", "rule": rule})
    return {"ok": True, "rules": rules()}
