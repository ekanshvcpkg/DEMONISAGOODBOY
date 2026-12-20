"""Load and validate the JSON Schemas in schemas/."""
from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path

import jsonschema

from . import paths
from .errors import VBaseError


@lru_cache(maxsize=None)
def schema(name: str) -> dict:
    p = paths.SCHEMAS / f"{name}.schema.json"
    return json.loads(p.read_text(encoding="utf-8"))


def errors(name: str, data) -> list[str]:
    v = jsonschema.Draft202012Validator(schema(name))
    out = []
    for e in sorted(v.iter_errors(data), key=lambda e: list(e.absolute_path)):
        where = "/".join(str(x) for x in e.absolute_path) or "(root)"
        out.append(f"{where}: {e.message}")
    return out


def check(name: str, data, what: str = "") -> None:
    errs = errors(name, data)
    if errs:
        raise VBaseError(f"{what or name} does not match its schema: {errs[0]}" + (f" (+{len(errs)-1} more)" if len(errs) > 1 else ""),
                         "Fix the file or regenerate it with the stage that writes it.", code="schema_invalid")


def validate_props(props_schema: dict, props: dict) -> tuple[dict, list[str]]:
    """Fill defaults then validate recipe props. Returns (filled_props, errors)."""
    filled = fill_defaults(props_schema, dict(props or {}))
    v = jsonschema.Draft202012Validator(props_schema)
    errs = [f"{'/'.join(str(x) for x in e.absolute_path) or 'props'}: {e.message}" for e in v.iter_errors(filled)]
    return filled, errs


def fill_defaults(sch: dict, obj):
    if not isinstance(obj, dict) or sch.get("type") != "object":
        return obj
    for k, sub in (sch.get("properties") or {}).items():
        if k not in obj and "default" in sub:
            obj[k] = json.loads(json.dumps(sub["default"]))
        if k in obj and isinstance(sub, dict):
            if sub.get("type") == "object":
                obj[k] = fill_defaults(sub, obj[k])
            elif sub.get("type") == "array" and isinstance(sub.get("items"), dict) and isinstance(obj[k], list):
                obj[k] = [fill_defaults(sub["items"], x) for x in obj[k]]
    return obj
