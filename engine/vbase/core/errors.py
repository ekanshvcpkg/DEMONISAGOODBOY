"""Plain-English errors. Every command exits non-zero with one line: what failed and how to fix it.

Raw stack traces go to logs/ (see core.log), never to the customer.
"""
from __future__ import annotations


class VBaseError(Exception):
    """A failure the customer can act on.

    reason: one line, plain English, what went wrong.
    fix:    one line, the exact next step.
    code:   stable machine code for a UI (e.g. "ffmpeg_missing").
    """

    exit_code = 2

    def __init__(self, reason: str, fix: str = "", code: str = "error"):
        super().__init__(reason)
        self.reason = reason
        self.fix = fix
        self.code = code

    def line(self) -> str:
        return f"✗ {self.reason}" + (f"  Fix: {self.fix}" if self.fix else "")

    def as_dict(self) -> dict:
        return {"ok": False, "code": self.code, "reason": self.reason, "fix": self.fix}


class InputError(VBaseError):
    exit_code = 3


class ToolMissing(VBaseError):
    exit_code = 4


class NeedsInput(Exception):
    """Raised by `vbase run` when the pipeline pauses for the customer or the orchestrator.

    Not an error: state.json carries needs_input and the command exits 0.
    """

    def __init__(self, kind: str, payload: dict):
        super().__init__(kind)
        self.kind = kind
        self.payload = payload
