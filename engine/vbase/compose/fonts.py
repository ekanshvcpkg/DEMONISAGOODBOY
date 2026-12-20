"""@font-face rules from assets/fonts/fonts.json (local OFL files; nothing is fetched at render time)."""
from __future__ import annotations

import json
import shutil
from functools import lru_cache
from pathlib import Path

from ..core import paths


@lru_cache(maxsize=1)
def families() -> dict:
    return json.loads((paths.FONTS / "fonts.json").read_text())["families"]


def font_faces(names: list[str], prefix: str = "assets") -> str:
    out, seen = [], set()
    for n in names:
        f = families().get(n)
        if not f or n in seen:
            continue
        seen.add(n)
        out.append(f'@font-face{{font-family:"{n}";src:url("{prefix}/fonts/{f["file"]}") format("truetype");'
                   f'font-weight:{f["weight"]};font-style:normal;font-display:block;}}')
    return "\n".join(out)


def copy_fonts(hf_dir: Path) -> None:
    dst = hf_dir / "assets" / "fonts"
    dst.mkdir(parents=True, exist_ok=True)
    for f in families().values():
        src = paths.FONTS / f["file"]
        if src.exists() and not (dst / f["file"]).exists():
            shutil.copy2(src, dst / f["file"])
