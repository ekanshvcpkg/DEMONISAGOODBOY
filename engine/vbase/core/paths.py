"""Where things live. The plugin root is read-only at runtime; projects and caches are elsewhere."""
from __future__ import annotations

import os
import sys
from pathlib import Path

# engine/vbase/core/paths.py -> plugin root is three parents above engine/
PLUGIN_ROOT = Path(os.environ.get("VBASE_PLUGIN_ROOT", Path(__file__).resolve().parents[3]))

RECIPES = PLUGIN_ROOT / "recipes"
LOOPS = PLUGIN_ROOT / "loops"
LOOKS = PLUGIN_ROOT / "looks"
SCHEMAS = PLUGIN_ROOT / "schemas"
RULES = PLUGIN_ROOT / "rules"
COMPOSITOR = PLUGIN_ROOT / "compositor"
ASSETS = PLUGIN_ROOT / "assets"
FONTS = ASSETS / "fonts"
SFX = ASSETS / "sfx"
DEMOS = PLUGIN_ROOT / "demos"
NODE_MODULES = PLUGIN_ROOT / "node_modules"
HF_BIN = NODE_MODULES / "hyperframes" / "bin" / "hyperframes.mjs"


def user_home() -> Path:
    """Per-user data: models, downloaded libraries, taste memory. Never inside the plugin."""
    base = os.environ.get("VBASE_HOME")
    if base:
        return Path(base)
    return Path.home() / ".vbase"


def models_dir() -> Path:
    return user_home() / "models"


def library_dir() -> Path:
    """Downloaded scene loops, music and SFX packs (checksummed by `vbase setup` / `update`)."""
    return user_home() / "library"


def memory_dir() -> Path:
    return user_home() / "memory"


def platform_file() -> Path:
    return user_home() / ".platform.json"


def default_projects_dir() -> Path:
    return Path(os.environ.get("VBASE_PROJECTS", Path.cwd() / "vbase-projects"))


def python_exe() -> str:
    return sys.executable
