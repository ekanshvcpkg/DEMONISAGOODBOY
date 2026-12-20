"""A VBase project folder and the UI contract (§7.3, §7.4).

    <project>/
      project.json        intake: videos, images, mode, ref, describe, cta
      state.json          {stage, progress 0..1, needs_input, ...}   <- a UI polls this
      events.jsonl        append-only event log                       <- a UI tails this
      usage.json          Claude usage per stage (text chars + image count) §4.3
      stages/<name>.done  {"input_hash": ..., "outputs": [...], "seconds": ...}
      timing.json         seconds per stage
      inputs/ work/ analysis/ plan/ validate/ previews/ assets/ hf/ critic/ render/ deliver/ logs/
"""
from __future__ import annotations

import hashlib
import json
import os
import tempfile
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterable

from .errors import InputError

SUBDIRS = ["inputs", "work", "analysis", "plan", "validate", "previews", "assets", "hf", "critic", "render",
           "deliver", "logs", "stages"]


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def _jsonable(o):
    """numpy scalars/arrays and Paths -> plain JSON types."""
    if hasattr(o, "tolist") and getattr(o, "ndim", 0) > 0:
        return o.tolist()
    if hasattr(o, "item") and callable(o.item):
        return o.item()
    if isinstance(o, Path):
        return str(o)
    raise TypeError(f"not JSON serializable: {type(o).__name__}")


def write_json(path: Path, data: Any) -> None:
    """Atomic JSON write so a UI never reads a half-written file."""
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=path.parent, prefix=path.name, suffix=".tmp")
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2, ensure_ascii=False, default=_jsonable)
    os.replace(tmp, path)


def read_json(path: Path, default: Any = None) -> Any:
    try:
        return json.loads(Path(path).read_text(encoding="utf-8"))
    except FileNotFoundError:
        if default is not None:
            return default
        raise


def hash_files(paths: Iterable[Path], extra: Any = None) -> str:
    """Content hash of input files (size+mtime fast path for big media, full bytes for small files)."""
    h = hashlib.sha256()
    for p in sorted(Path(x) for x in paths):
        h.update(str(p.name).encode())
        if not p.exists():
            h.update(b"<missing>")
            continue
        st = p.stat()
        if st.st_size > 8 * 1024 * 1024:
            h.update(f"{st.st_size}:{hash_head_tail(p)}".encode())
        else:
            h.update(p.read_bytes())
    if extra is not None:
        h.update(json.dumps(extra, sort_keys=True, default=str).encode())
    return h.hexdigest()[:20]


def hash_head_tail(p: Path, n: int = 1 << 20) -> str:
    h = hashlib.sha256()
    with open(p, "rb") as f:
        h.update(f.read(n))
        f.seek(max(0, p.stat().st_size - n))
        h.update(f.read(n))
    return h.hexdigest()


class Project:
    def __init__(self, root: Path):
        self.root = Path(root).resolve()

    # ---------- layout ----------
    def p(self, *parts: str) -> Path:
        return self.root.joinpath(*parts)

    @property
    def exists(self) -> bool:
        return self.p("project.json").exists()

    def ensure(self) -> "Project":
        for d in SUBDIRS:
            self.p(d).mkdir(parents=True, exist_ok=True)
        return self

    @classmethod
    def open(cls, root: Path) -> "Project":
        pr = cls(root)
        if not pr.exists:
            raise InputError(f"No VBase project at {pr.root}.", "Create one with: vbase new <project> <video> --mode auto --cta comment",
                             code="no_project")
        return pr.ensure()

    @property
    def config(self) -> dict:
        return read_json(self.p("project.json"))

    def save_config(self, cfg: dict) -> None:
        write_json(self.p("project.json"), cfg)

    # ---------- state + events (UI contract) ----------
    def state(self) -> dict:
        return read_json(self.p("state.json"), default={"stage": "new", "progress": 0.0, "needs_input": None})

    def set_state(self, **fields) -> dict:
        st = self.state()
        st.update(fields)
        st["updated"] = now_iso()
        write_json(self.p("state.json"), st)
        return st

    def event(self, kind: str, **data) -> None:
        rec = {"t": now_iso(), "kind": kind, **data}
        with open(self.p("events.jsonl"), "a", encoding="utf-8") as f:
            f.write(json.dumps(rec, ensure_ascii=False) + "\n")

    def events(self) -> list[dict]:
        try:
            return [json.loads(l) for l in self.p("events.jsonl").read_text(encoding="utf-8").splitlines() if l.strip()]
        except FileNotFoundError:
            return []

    # ---------- stage cache ----------
    def stage_done(self, stage: str) -> dict | None:
        return read_json(self.p("stages", f"{stage}.done"), default={}) or None

    def is_fresh(self, stage: str, input_hash: str) -> bool:
        d = self.stage_done(stage)
        if not d or d.get("input_hash") != input_hash:
            return False
        return all(self.p(o).exists() for o in d.get("outputs", []))

    def mark_done(self, stage: str, input_hash: str, outputs: list[str], seconds: float, **extra) -> None:
        write_json(self.p("stages", f"{stage}.done"),
                   {"stage": stage, "input_hash": input_hash, "outputs": outputs, "seconds": round(seconds, 2),
                    "at": now_iso(), **extra})
        timing = read_json(self.p("timing.json"), default={})
        timing[stage] = round(seconds, 2)
        write_json(self.p("timing.json"), timing)

    def invalidate(self, *stages: str) -> None:
        for s in stages:
            f = self.p("stages", f"{s}.done")
            if f.exists():
                f.unlink()

    # ---------- Claude usage (§4.3) ----------
    def log_usage(self, stage: str, *, chars: int = 0, images: int = 0, agent: str = "orchestrator") -> dict:
        u = read_json(self.p("usage.json"), default={"stages": {}, "agents": [], "totals": {"chars": 0, "images": 0}})
        s = u["stages"].setdefault(stage, {"chars": 0, "images": 0, "calls": 0})
        s["chars"] += int(chars)
        s["images"] += int(images)
        s["calls"] += 1
        if agent != "orchestrator" and agent not in u["agents"]:
            u["agents"].append(agent)
        u["totals"]["chars"] += int(chars)
        u["totals"]["images"] += int(images)
        write_json(self.p("usage.json"), u)
        return u


class Timer:
    def __init__(self):
        self.t0 = time.perf_counter()

    @property
    def s(self) -> float:
        return time.perf_counter() - self.t0
