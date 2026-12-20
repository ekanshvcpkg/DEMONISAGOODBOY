"""Logging: short progress lines to stderr, everything (incl. tracebacks) to a log file."""
from __future__ import annotations

import logging
import sys
from pathlib import Path

log = logging.getLogger("vbase")
log.setLevel(logging.DEBUG)
log.propagate = False

_console = logging.StreamHandler(sys.stderr)
_console.setLevel(logging.WARNING)
# Customers see one plain line per failure; tracebacks/exception dumps go to the log file only.
_console.addFilter(lambda r: not r.exc_info and r.levelno < logging.ERROR)
_console.setFormatter(logging.Formatter("%(message)s"))
log.addHandler(_console)

_file_handler: logging.Handler | None = None


def attach_file(log_dir: Path) -> Path:
    """Send the full debug log of this command to <log_dir>/vbase.log."""
    global _file_handler
    log_dir.mkdir(parents=True, exist_ok=True)
    path = log_dir / "vbase.log"
    if _file_handler is not None:
        log.removeHandler(_file_handler)
    _file_handler = logging.FileHandler(path, encoding="utf-8")
    _file_handler.setLevel(logging.DEBUG)
    _file_handler.setFormatter(logging.Formatter("%(asctime)s %(levelname)s %(message)s"))
    log.addHandler(_file_handler)
    return path


def progress(msg: str) -> None:
    """A short progress line for the customer (stderr, so stdout stays clean JSON)."""
    print(f"· {msg}", file=sys.stderr, flush=True)
    log.info(msg)
