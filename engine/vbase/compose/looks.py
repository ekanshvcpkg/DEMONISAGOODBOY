"""Looks (§8): load style.json, apply overrides, generate the grade LUT and the gradient-map LUT in code.

Both LUTs are 33^3 .cube files written by code (no hand-made assets):
- grade LUT: contrast / saturation / brightness / temperature of the look, applied to the A-roll with ffmpeg lut3d
  (HyperFrames rule: grades on footage never go through CSS filters).
- gradient-map LUT: luminance -> palette ramp, so one greyscale scene loop serves every look and accent.
"""
from __future__ import annotations

import copy
import json
from pathlib import Path

import numpy as np

from ..core import paths
from ..core.errors import VBaseError
from ..core.schemas import check


def list_looks(include_customer: bool = False) -> list[str]:
    out = []
    for f in sorted(paths.LOOKS.glob("*/style.json")):
        if f.parent.name == "house-study":
            continue
        out.append(f.parent.name)
    return out


def load_look(look_id: str, overrides: dict | None = None, project_looks: Path | None = None) -> dict:
    cands = []
    if project_looks:
        cands.append(project_looks / look_id / "style.json")
    cands.append(paths.LOOKS / look_id / "style.json")
    for c in cands:
        if c.exists():
            s = json.loads(c.read_text(encoding="utf-8"))
            break
    else:
        raise VBaseError(f"Unknown look '{look_id}'.", f"Pick one of: {', '.join(list_looks())}", code="unknown_look")
    if overrides:
        s = deep_merge(s, overrides)
    check("style", s, f"look {look_id}")
    return s


def deep_merge(a: dict, b: dict) -> dict:
    out = copy.deepcopy(a)
    for k, v in (b or {}).items():
        if isinstance(v, dict) and isinstance(out.get(k), dict):
            out[k] = deep_merge(out[k], v)
        elif v is not None:
            out[k] = copy.deepcopy(v)
    return out


def with_accent(style: dict, accent: str | None) -> dict:
    """Swap the accent everywhere it lives (palette + gradient map third stop). One accent per video."""
    if not accent:
        return style
    s = copy.deepcopy(style)
    old = s["palette"]["accent"]
    s["palette"]["accent"] = accent
    s["palette"]["gradient_map"] = [accent if c.lower() == old.lower() else c for c in s["palette"]["gradient_map"]]
    return s


def hex_rgb(h: str) -> np.ndarray:
    h = h.lstrip("#")
    return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], np.float64) / 255.0


def _write_cube(path: Path, fn, size: int = 33, title: str = "VBase") -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    g = np.linspace(0, 1, size)
    # .cube order: red changes fastest
    b, gg, r = np.meshgrid(g, g, g, indexing="ij")
    rgb = np.stack([r.ravel(), gg.ravel(), b.ravel()], axis=1)
    out = np.clip(fn(rgb), 0, 1)
    lines = [f'TITLE "{title}"', f"LUT_3D_SIZE {size}", "DOMAIN_MIN 0 0 0", "DOMAIN_MAX 1 1 1"]
    lines += [f"{x:.6f} {y:.6f} {z:.6f}" for x, y, z in out]
    path.write_text("\n".join(lines) + "\n")
    return path


def luma(rgb: np.ndarray) -> np.ndarray:
    return rgb @ np.array([0.2126, 0.7152, 0.0722])


def grade_lut(style: dict, dst: Path) -> Path:
    gr = style.get("grade", {})
    c, s, br, temp = gr.get("contrast", 1.0), gr.get("saturation", 1.0), gr.get("brightness", 1.0), gr.get("temperature", 0.0)
    accent = hex_rgb(style["palette"]["accent"])

    def fn(rgb):
        y = luma(rgb)[:, None]
        x = y + (rgb - y) * s                       # desaturate
        x = (x - 0.5) * c + 0.5                     # contrast around mid grey
        x = x * br                                  # brightness
        x = x + np.array([temp, 0, -temp]) * 0.04   # temperature (+warm)
        # keep the accent hue alive: pixels near the accent hue keep more of their saturation
        near = np.exp(-np.sum((rgb - accent) ** 2, axis=1) / 0.08)[:, None]
        x = x * (1 - near * 0.5) + (y + (rgb - y) * min(1.2, s + 0.35)) * near * 0.5
        # soft shoulder so highlights never clip harshly
        return 1 - np.exp(-x * 1.9) * 0.0 if False else np.where(x > 0.92, 0.92 + (x - 0.92) * 0.45, x)

    return _write_cube(dst, fn, title=f"VBase grade {style['id']}")


def gradient_map_lut(stops: list[str], dst: Path) -> Path:
    cols = np.stack([hex_rgb(c) for c in stops])
    pos = np.linspace(0, 1, len(cols))

    def fn(rgb):
        y = np.clip(luma(rgb), 0, 1)
        return np.stack([np.interp(y, pos, cols[:, k]) for k in range(3)], axis=1)

    return _write_cube(dst, fn, title="VBase gradient map")


def ensure_luts(style: dict, out_dir: Path) -> dict:
    """Write this look's grade + gradient-map LUTs into out_dir (per project: the accent may be overridden)."""
    g = grade_lut(style, out_dir / f"grade_{style['id']}.cube")
    m = gradient_map_lut(style["palette"]["gradient_map"], out_dir / f"gmap_{style['id']}.cube")
    return {"grade": str(g), "gmap": str(m)}


SKIN_HUE = (15.0, 75.0)  # Lab hue angle range of skin / warm wood: never the accent


def footage_palette(video: Path, footage_shots: list[dict] | None = None, k: int = 7) -> dict | None:
    """Derive the accent (and a tinted dark bg) from the footage itself so overlays belong to the picture.

    Screens / product footage (no-face shots) are preferred as the colour source (e.g. an app's own brand colour);
    skin and warm-wood hues are excluded. Returns None when the footage has no usable colour (keep the look's)."""
    import cv2

    cap = cv2.VideoCapture(str(video))
    n = int(cap.get(cv2.CAP_PROP_FRAME_COUNT)) or 1
    fps = cap.get(cv2.CAP_PROP_FPS) or 30
    times = []
    if footage_shots:
        for s in footage_shots:
            times += list(np.linspace(s["start"] + 0.2, max(s["start"] + 0.3, s["end"] - 0.2), 8))
    times += list(np.linspace(0.5, n / fps - 0.5, 16))
    px = []
    for t in times:
        cap.set(cv2.CAP_PROP_POS_FRAMES, int(t * fps))
        ok, f = cap.read()
        if ok:
            lab = cv2.cvtColor(cv2.resize(f, (90, 160)), cv2.COLOR_BGR2LAB).reshape(-1, 3)
            px.append(lab)
    cap.release()
    if not px:
        return None
    data = np.concatenate(px).astype(np.float32)
    cv2.setRNGSeed(7)
    _, labels, centers = cv2.kmeans(data, k, None, (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 30, 0.5), 3,
                                    cv2.KMEANS_PP_CENTERS)
    share = np.bincount(labels.ravel(), minlength=k) / len(labels)
    best, best_score, darkest = None, 0.0, None
    for c, sh in zip(centers, share):
        L, a, b = c[0] * 100 / 255, c[1] - 128, c[2] - 128
        chroma = float(np.hypot(a, b))
        hue = (np.degrees(np.arctan2(b, a)) + 360) % 360
        if darkest is None or L < darkest[0]:
            darkest = (L, c)
        if 30 <= L <= 88 and chroma >= 22 and sh >= 0.004 and not (SKIN_HUE[0] <= hue <= SKIN_HUE[1] and chroma < 45):
            score = chroma * (sh ** 0.25)
            if score > best_score:
                best, best_score = c, score
    if best is None:
        return None

    def hexlab(c):
        rgb = cv2.cvtColor(np.uint8([[c]]), cv2.COLOR_LAB2RGB)[0, 0]
        return "#%02X%02X%02X" % tuple(int(x) for x in rgb)

    acc = best.copy()
    acc[0] = np.clip(acc[0], 150, 215)  # readable on dark: lift dull accents, tame neon
    dark = darkest[1].copy()
    dark[0] = min(dark[0], 22)  # very dark, keeps the footage's tint
    deep = dark * 0.7 + acc * 0.3
    deep[0] = 45
    return {"accent": hexlab(acc), "bg": hexlab(dark), "deep": hexlab(deep)}


def apply_footage_palette(style: dict, pal: dict | None) -> dict:
    if not pal or style.get("palette_source") == "look":
        return style
    s = copy.deepcopy(style)
    s["palette"]["accent"] = pal["accent"]
    s["palette"]["bg"] = pal["bg"]
    s["palette"]["gradient_map"] = [s["palette"]["gradient_map"][0], pal["deep"], pal["accent"], s["palette"]["ink"]]
    s["palette_from_footage"] = pal
    return s
