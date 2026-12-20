"""Subprocess helpers: ffmpeg, ffprobe, node and the pinned HyperFrames CLI.

No shell strings anywhere (Windows paths with spaces), every call is timed and logged.
"""
from __future__ import annotations

import json
import os
import shutil
import subprocess
import time
from pathlib import Path

from . import paths
from .errors import ToolMissing, VBaseError
from .log import log

# Subcommands that reach HeyGen, the cloud or the usage beacon. VBase never runs them.
HF_FORBIDDEN = {"events", "auth", "cloud", "share", "publish", "lambda", "cloudrun", "feedback", "usage", "upgrade"}

HF_ENV = {
    "HYPERFRAMES_NO_TELEMETRY": "1",
    "DO_NOT_TRACK": "1",
    "HYPERFRAMES_SKIP_UPDATE_CHECK": "1",
    "NO_UPDATE_NOTIFIER": "1",
}

INSTALL_HINTS = {
    "ffmpeg": {"darwin": "brew install ffmpeg", "win32": "winget install --id Gyan.FFmpeg -e", "linux": "sudo apt install ffmpeg"},
    "ffprobe": {"darwin": "brew install ffmpeg", "win32": "winget install --id Gyan.FFmpeg -e", "linux": "sudo apt install ffmpeg"},
    "node": {"darwin": "brew install node@22", "win32": "winget install --id OpenJS.NodeJS.LTS -e", "linux": "see https://nodejs.org (Node 22+)"},
}


def install_hint(tool: str) -> str:
    import sys

    key = "darwin" if sys.platform == "darwin" else "win32" if sys.platform.startswith("win") else "linux"
    return INSTALL_HINTS.get(tool, {}).get(key, f"install {tool}")


def which(tool: str) -> str:
    p = shutil.which(tool)
    if not p:
        raise ToolMissing(f"{tool} is not installed or not on PATH.", f"Run: {install_hint(tool)}", code=f"{tool}_missing")
    return p


def run(cmd: list, *, cwd: Path | None = None, env: dict | None = None, timeout: float | None = None,
        check: bool = True, capture: bool = True, what: str = "") -> subprocess.CompletedProcess:
    cmd = [str(c) for c in cmd]
    full_env = os.environ.copy()
    if env:
        full_env.update(env)
    t0 = time.perf_counter()
    try:
        cp = subprocess.run(cmd, cwd=str(cwd) if cwd else None, env=full_env, timeout=timeout,
                            capture_output=capture, text=True, encoding="utf-8", errors="replace")
    except FileNotFoundError as e:
        raise ToolMissing(f"{Path(cmd[0]).name} could not be started.", f"Run: {install_hint(Path(cmd[0]).stem)}") from e
    except subprocess.TimeoutExpired as e:
        raise VBaseError(f"{what or Path(cmd[0]).name} took longer than {timeout:.0f}s and was stopped.",
                         "Re-run the command; if it repeats, run `vbase bench` and check the machine tier.", code="timeout") from e
    dt = time.perf_counter() - t0
    log.debug("run %.2fs rc=%s %s", dt, cp.returncode, " ".join(cmd)[:600])
    if check and cp.returncode != 0:
        tail = (cp.stderr or cp.stdout or "")[-1500:]
        log.debug("command failed: %s\n%s", " ".join(cmd), tail)
        raise VBaseError(f"{what or Path(cmd[0]).name} failed (exit {cp.returncode}).",
                         "See the project's logs/ folder for the full output.", code="subprocess_failed")
    return cp


def ffmpeg(args: list, **kw) -> subprocess.CompletedProcess:
    return run([which("ffmpeg"), "-hide_banner", "-nostdin", "-y", *args], what=kw.pop("what", "ffmpeg"), **kw)


def ffprobe_json(path: Path) -> dict:
    cp = run([which("ffprobe"), "-v", "error", "-print_format", "json", "-show_format", "-show_streams", str(path)],
             what="ffprobe")
    return json.loads(cp.stdout or "{}")


def node() -> str:
    return which("node")


def hf(args: list, *, cwd: Path, timeout: float | None = 1800, check: bool = True, json_out: bool = False):
    """Run the pinned HyperFrames CLI with telemetry off. Refuses network/cloud/beacon subcommands."""
    sub = str(args[0]) if args else ""
    if sub in HF_FORBIDDEN:
        raise VBaseError(f"VBase does not run `hyperframes {sub}` (cloud, sign-in or usage beacon).", code="hf_forbidden")
    if sub == "snapshot" and not any(str(a).startswith("--describe") for a in args):
        args = [*args, "--describe", "false"]
    if not paths.HF_BIN.exists():
        raise ToolMissing("The HyperFrames renderer is not installed.", "Run: vbase setup", code="hyperframes_missing")
    cp = run([node(), paths.HF_BIN, *args], cwd=cwd, env=HF_ENV, timeout=timeout, check=check,
             what=f"hyperframes {sub}")
    if json_out:
        out = cp.stdout.strip()
        start = out.find("{")
        try:
            return json.loads(out[start:]) if start >= 0 else {}
        except json.JSONDecodeError:
            log.error("hyperframes %s returned non-JSON: %s", sub, out[:800])
            return {"ok": False, "raw": out[-2000:]}
    return cp
