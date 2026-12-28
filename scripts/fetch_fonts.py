# -*- coding: utf-8 -*-
"""Fetch the pinned upstream fonts into temp/fonts-src (M1.5).

The source list, sizes and SHA-256 digests live in assets/fonts/SOURCES.json.
Nothing here is redistributed to end users: the upstream fonts are only build
inputs for scripts/build_fonts.py, which writes the renamed WOFF2 subsets.

Usage:
  python scripts/fetch_fonts.py            # reuse valid files, download the rest
  python scripts/fetch_fonts.py --check    # offline: verify the local cache only
  python scripts/fetch_fonts.py --force    # download every pinned file again
  python scripts/fetch_fonts.py --dest DIR # alternate cache directory
"""
from __future__ import annotations

import argparse
import hashlib
import json
import sys
import urllib.request
import zipfile
from pathlib import Path

BASE = Path(__file__).resolve().parent.parent
SOURCES = BASE / "assets" / "fonts" / "SOURCES.json"
SRC_DIR = BASE / "temp" / "fonts-src"
USER_AGENT = "PhysSim-font-pinner/0.1 (+https://github.com/)"  # generic UA, no credentials
TIMEOUT = 180


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def verify_file(path: Path, expected_bytes: int, expected_sha: str) -> bool:
    return path.exists() and path.stat().st_size == expected_bytes and sha256_file(path) == expected_sha


def download(url: str) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=TIMEOUT) as resp:
        return resp.read()


def fetch_archive(url: str, archive: Path, archive_sha: str, force: bool) -> None:
    """Make sure the pinned archive is present and authentic."""
    if not force and archive.exists() and sha256_file(archive) == archive_sha:
        return
    if force or not archive.exists():
        print(f"  download {url}")
        archive.write_bytes(download(url))
    got = sha256_file(archive)
    if got != archive_sha:
        archive.unlink(missing_ok=True)
        raise RuntimeError(f"archive sha256 mismatch for {url}: got {got}, expected {archive_sha}")


def extract_member(archive: Path, filename: str) -> bytes:
    """Return the unique archive member whose base name is filename."""
    with zipfile.ZipFile(archive) as zf:
        hits = [n for n in zf.namelist() if Path(n).name.lower() == filename.lower()]
        if len(hits) != 1:
            raise RuntimeError(f"{archive.name}: expected one member named {filename}, found {len(hits)}")
        return zf.read(hits[0])


def run(dest: Path, check_only: bool, force: bool, only: set[str] | None = None) -> int:
    sources = json.loads(SOURCES.read_text(encoding="utf-8"))
    errors: list[str] = []
    downloaded = reused = 0
    if not check_only:
        dest.mkdir(parents=True, exist_ok=True)
    for upstream in sources["upstreams"]:
        files = upstream.get("files", [])
        if not files:
            continue
        if only is not None and not any(e["role"] in only for e in files):
            continue
        archive_url = upstream.get("archive_url")
        archive_sha = upstream.get("archive_sha256")
        archive_path = dest / Path(archive_url).name if archive_url else None
        if check_only and archive_path is not None:
            if not archive_path.exists() or sha256_file(archive_path) != archive_sha:
                errors.append(f"archive missing or stale: {archive_path}")
                continue
        if archive_path is not None and not check_only:
            try:
                fetch_archive(archive_url, archive_path, archive_sha, force)
            except Exception as exc:  # network or integrity error: report once, keep going
                errors.append(f"{upstream['id']}: {exc}")
                continue
        for entry in files:
            if only is not None and entry["role"] not in only:
                continue
            target = dest / entry["file"]
            expected_bytes = int(entry["bytes"])
            expected_sha = entry["sha256"]
            if verify_file(target, expected_bytes, expected_sha):
                reused += 1
                continue
            if check_only:
                errors.append(f"missing or stale {target} (expected {expected_bytes} B, sha256 {expected_sha[:16]}...)")
                continue
            try:
                if archive_path is not None and entry["url"] == archive_url:
                    data = extract_member(archive_path, entry["file"])
                else:
                    print(f"  download {entry['url']}")
                    data = download(entry["url"])
                target.parent.mkdir(parents=True, exist_ok=True)
                tmp = target.with_name(target.name + ".part")
                tmp.write_bytes(data)
                if len(data) != expected_bytes or sha256_bytes(data) != expected_sha:
                    tmp.unlink(missing_ok=True)
                    raise RuntimeError(
                        f"downloaded {entry['file']} failed pin check: {len(data)} B "
                        f"sha256 {sha256_bytes(data)[:16]}..., expected {expected_bytes} B {expected_sha[:16]}..."
                    )
                tmp.replace(target)
                downloaded += 1
            except Exception as exc:
                errors.append(f"{upstream['id']}/{entry['role']}: {exc}")
    if errors:
        print("FAIL font sources:")
        for e in errors:
            print("  -", e)
        return 1
    print(f"PASS font sources: {reused} pinned files verified, {downloaded} downloaded in {dest}")
    return 0


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true", help="offline: verify cached upstream files only")
    ap.add_argument("--force", action="store_true", help="re-download files even when the cache matches")
    ap.add_argument("--dest", default=str(SRC_DIR), help="cache directory (default temp/fonts-src)")
    ap.add_argument("--only", action="append", default=None, metavar="ROLE",
                    help="fetch only the named role(s), e.g. --only mono-700 (for quick checks)")
    args = ap.parse_args()
    dest = Path(args.dest)
    if args.check and not dest.exists():
        print(f"FAIL font sources: missing {dest}")
        return 1
    only = set(args.only) if args.only else None
    return run(dest, check_only=args.check, force=args.force, only=only)


if __name__ == "__main__":
    sys.exit(main())
