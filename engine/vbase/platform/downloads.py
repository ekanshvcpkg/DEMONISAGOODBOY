"""Checksummed, resumable downloads for models and libraries (§7.2, §7.3 `vbase update`).

platform/manifest.json lists every item: {id, url, dest (relative to ~/.vbase), sha256|null, bytes|null,
version, required_for, license}. A null sha256 is pinned on first download (recorded in ~/.vbase/installed.json)
and must match on every later verify; the vendor fills real hashes before release.
Resume: an interrupted download continues from <dest>.part with an HTTP Range request.
"""
from __future__ import annotations

import hashlib
import json
import sys
import time
import urllib.request
from pathlib import Path

from ..core import paths
from ..core.errors import VBaseError
from ..core.log import log, progress

MANIFEST = Path(__file__).with_name("manifest.json")


def manifest() -> dict:
    return json.loads(MANIFEST.read_text())


def installed_file() -> Path:
    return paths.user_home() / "installed.json"


def installed() -> dict:
    try:
        return json.loads(installed_file().read_text())
    except (FileNotFoundError, json.JSONDecodeError):
        return {}


def sha256(p: Path) -> str:
    h = hashlib.sha256()
    with open(p, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def fetch(url: str, dest: Path, expect_sha: str | None = None, retries: int = 3) -> str:
    dest.parent.mkdir(parents=True, exist_ok=True)
    part = dest.with_suffix(dest.suffix + ".part")
    for attempt in range(1, retries + 1):
        try:
            have = part.stat().st_size if part.exists() else 0
            req = urllib.request.Request(url, headers={"User-Agent": "vbase-setup", **({"Range": f"bytes={have}-"} if have else {})})
            with urllib.request.urlopen(req, timeout=60) as r:
                total = int(r.headers.get("Content-Length") or 0) + have
                mode = "ab" if have and r.status == 206 else "wb"
                done = have if mode == "ab" else 0
                t0 = time.time()
                with open(part, mode) as f:
                    while True:
                        chunk = r.read(1 << 20)
                        if not chunk:
                            break
                        f.write(chunk)
                        done += len(chunk)
                        if total and time.time() - t0 > 1:
                            print(f"\r  {dest.name}: {done / 1e6:.0f}/{total / 1e6:.0f} MB", end="", file=sys.stderr)
                            t0 = time.time()
            print("", file=sys.stderr)
            digest = sha256(part)
            if expect_sha and digest != expect_sha:
                part.unlink(missing_ok=True)
                raise VBaseError(f"{dest.name} failed its checksum.", "Run `vbase setup` again (the file will be re-downloaded).",
                                 code="checksum")
            part.replace(dest)
            return digest
        except VBaseError:
            raise
        except Exception as e:  # noqa: BLE001
            log.warning("download %s attempt %d failed: %s", url, attempt, e)
            time.sleep(2 * attempt)
    raise VBaseError(f"Could not download {dest.name}.", "Check the internet connection and run `vbase setup` again (it resumes).",
                     code="download_failed")


def ensure(items: list[str] | None = None, *, force: bool = False, tier: str = "mid") -> dict:
    man = manifest()
    inst = installed()
    got, skipped = [], []
    for it in man["items"]:
        if items and it["id"] not in items:
            continue
        if tier not in it.get("tiers", ["low", "mid", "high"]):
            skipped.append(it["id"])
            continue
        if not it.get("url"):
            skipped.append(it["id"])  # PENDING: vendor library not published yet
            continue
        dest = paths.user_home() / it["dest"]
        rec = inst.get(it["id"])
        if dest.exists() and not force and rec and rec.get("version") == it.get("version"):
            continue
        progress(f"Downloading {it['id']} ({it.get('bytes_hint', '?')})")
        digest = fetch(it["url"], dest, it.get("sha256"))
        if it.get("unpack") and dest.suffix in (".zip", ".tar", ".gz"):
            import shutil

            shutil.unpack_archive(str(dest), str(dest.parent))
        inst[it["id"]] = {"version": it.get("version"), "sha256": digest, "dest": str(dest), "at": time.strftime("%Y-%m-%d")}
        got.append(it["id"])
        installed_file().write_text(json.dumps(inst, indent=2))
    return {"downloaded": got, "skipped": skipped}


def verify() -> dict:
    inst = installed()
    bad, ok = [], []
    for k, rec in inst.items():
        p = Path(rec["dest"])
        if not p.exists() or sha256(p) != rec["sha256"]:
            bad.append(k)
        else:
            ok.append(k)
    return {"ok": ok, "bad": bad}
