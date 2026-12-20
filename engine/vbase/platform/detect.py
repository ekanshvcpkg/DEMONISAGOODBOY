"""Machine detection (§7.2): OS, CPU, RAM, GPU (CUDA / Apple MPS / none), free disk, tool versions.

Pure functions with injectable probes so the Windows/Linux code paths are unit-tested with mocks on any OS.
"""
from __future__ import annotations

import os
import platform
import re
import shutil
import subprocess
import sys
from pathlib import Path


def _run(cmd: list[str]) -> str:
    try:
        return subprocess.run(cmd, capture_output=True, text=True, timeout=20).stdout.strip()
    except (OSError, subprocess.TimeoutExpired):
        return ""


def os_info(sysname: str | None = None) -> dict:
    s = sysname or sys.platform
    kind = "macos" if s == "darwin" else "windows" if s.startswith("win") else "linux"
    ver = platform.mac_ver()[0] if kind == "macos" else platform.version() if kind == "windows" else platform.release()
    return {"kind": kind, "version": ver, "arch": platform.machine().lower()}


def ram_gb() -> float:
    try:
        if sys.platform == "darwin":
            return round(int(_run(["sysctl", "-n", "hw.memsize"]) or 0) / 2**30, 1)
        if sys.platform.startswith("win"):
            out = _run(["powershell", "-NoProfile", "-Command", "(Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory"])
            return round(int(out or 0) / 2**30, 1)
        with open("/proc/meminfo") as f:
            return round(int(f.readline().split()[1]) / 2**20, 1)
    except (ValueError, OSError):
        return 0.0


def cpu_info() -> dict:
    name = ""
    if sys.platform == "darwin":
        name = _run(["sysctl", "-n", "machdep.cpu.brand_string"])
    elif sys.platform.startswith("win"):
        name = platform.processor()
    else:
        try:
            name = next((l.split(":", 1)[1].strip() for l in open("/proc/cpuinfo") if l.startswith("model name")), "")
        except OSError:
            pass
    return {"name": name, "cores": os.cpu_count() or 1}


def gpu_info(os_kind: str, arch: str, nvidia_smi: str | None = None) -> dict:
    """cuda if nvidia-smi reports a GPU; mps on Apple Silicon; else none. VRAM in GB when known."""
    if os_kind in ("windows", "linux"):
        out = nvidia_smi if nvidia_smi is not None else _run(["nvidia-smi", "--query-gpu=name,memory.total", "--format=csv,noheader,nounits"])
        if out:
            name, mem = (x.strip() for x in out.splitlines()[0].split(",")[:2])
            return {"kind": "cuda", "name": name, "vram_gb": round(float(mem) / 1024, 1)}
        return {"kind": "none"}
    if os_kind == "macos" and arch in ("arm64", "aarch64"):
        return {"kind": "mps", "name": "Apple Silicon"}
    return {"kind": "none"}


def free_disk_gb(path: Path) -> float:
    path.mkdir(parents=True, exist_ok=True)
    return round(shutil.disk_usage(path).free / 2**30, 1)


def tool_version(cmd: str, args: list[str] | None = None) -> str | None:
    exe = shutil.which(cmd)
    if not exe:
        return None
    out = _run([exe, *(args or ["-version"])])
    m = re.search(r"(\d+\.\d+(?:\.\d+)?)", out)
    return m.group(1) if m else "unknown"


INSTALL = {
    "macos": {"ffmpeg": "brew install ffmpeg", "node": "brew install node@22", "uv": "brew install uv",
              "brew": '/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"'},
    "windows": {"ffmpeg": "winget install --id Gyan.FFmpeg -e", "node": "winget install --id OpenJS.NodeJS.LTS -e",
                "uv": "winget install --id astral-sh.uv -e"},
    "linux": {"ffmpeg": "sudo apt install -y ffmpeg", "node": "see https://nodejs.org (Node 22+)",
              "uv": "curl -LsSf https://astral.sh/uv/install.sh | sh"},
}


def check_tools(os_kind: str, versions: dict | None = None) -> list[dict]:
    """Return [{tool, ok, version, need, install}] for ffmpeg, ffprobe, node (22+), uv."""
    v = versions if versions is not None else {
        "ffmpeg": tool_version("ffmpeg"), "ffprobe": tool_version("ffprobe"),
        "node": tool_version("node", ["--version"]), "uv": tool_version("uv", ["--version"])}
    out = []
    for tool, need in (("ffmpeg", "5.0"), ("ffprobe", "5.0"), ("node", "22.19"), ("uv", "0.4")):
        ver = v.get(tool)
        ok = ver is not None and (ver == "unknown" or _ge(ver, need))
        out.append({"tool": tool, "ok": ok, "version": ver, "need": f">= {need}",
                    "install": INSTALL[os_kind].get("ffmpeg" if tool == "ffprobe" else tool)})
    return out


def _ge(a: str, b: str) -> bool:
    pa = [int(x) for x in re.findall(r"\d+", a)[:3]]
    pb = [int(x) for x in re.findall(r"\d+", b)[:3]]
    return pa + [0] * (3 - len(pa)) >= pb + [0] * (3 - len(pb))


def torch_index(gpu_kind: str) -> str:
    """Which torch wheel index uv should use: CPU by default, CUDA when an NVIDIA GPU exists."""
    return {"cuda": "https://download.pytorch.org/whl/cu124"}.get(gpu_kind, "https://download.pytorch.org/whl/cpu")


def detect(home: Path) -> dict:
    o = os_info()
    return {"os": o, "cpu": cpu_info(), "ram_gb": ram_gb(), "gpu": gpu_info(o["kind"], o["arch"]),
            "disk_free_gb": free_disk_gb(home), "python": sys.version.split()[0], "tools": check_tools(o["kind"])}
