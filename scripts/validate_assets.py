# -*- coding: utf-8 -*-
"""Validate the decorative-asset register and its files (M1.5).

Every decorative asset (AI/offline-tool generated background or empty-state
illustration) must be registered in assets/CREDITS.json with its tool, model,
prompt, seed, editor, license and teacher review. The register is the single
source of truth; the About page points readers to it.

Usage:
  python scripts/validate_assets.py                 # validate the repository
  python scripts/validate_assets.py --root DIR      # validate another tree (tests/fixtures)
"""
from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
from datetime import datetime
from pathlib import Path

BASE = Path(__file__).resolve().parent.parent
CREDITS_REL = "assets/CREDITS.json"
DECOR_REL = "ui/public/assets/decor"

EXPECTED_SCHEMA = "0.1"
EXPECTED_POLICY = {
    "allowed_kinds": ["background", "empty-state"],
    "allowed_formats": [".webp"],
    "max_file_bytes": 122880,
    "max_total_bytes": 1572864,
    "max_assets_per_chapter": {"background": 1, "empty-state": 3},
    "require_teacher_review": True,
    "aspect": "16:9",
}
REQUIRED_TEXT = ("id", "kind", "file", "alt", "prompt_id", "prompt", "tool", "tool_version",
                 "model", "edited_by", "license", "reviewed_by", "reviewed_at")

# Fields that would let an unapproved or personally identifying item slip in.
ID_RE = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
LONG_DIGITS = re.compile(r"\d{8,}")
DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def validate(root: Path) -> tuple[list[str], dict]:
    errors: list[str] = []
    credits_path = root / CREDITS_REL
    decor_root = (root / DECOR_REL).resolve()
    stats = {"items": 0, "bytes": 0, "by_chapter": {}}

    if not credits_path.exists():
        return [f"missing register {CREDITS_REL}"], stats
    try:
        data = json.loads(credits_path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        return [f"{CREDITS_REL}: invalid JSON: {exc}"], stats
    if data.get("schema_version") != EXPECTED_SCHEMA:
        errors.append(f"schema_version must be {EXPECTED_SCHEMA!r}")
    if data.get("policy") != EXPECTED_POLICY:
        errors.append("policy block differs from the frozen budget/kind policy in validate_assets.py")
    items = data.get("items")
    if not isinstance(items, list):
        errors.append("items must be a list")
        return errors, stats

    try:
        from PIL import Image
    except ImportError:  # pragma: no cover - environment guard
        errors.append("Pillow (PIL) is required to verify image dimensions: pip install pillow")
        return errors, stats

    seen: set[str] = set()
    total = 0
    per_chapter: dict[str, dict[str, int]] = {}
    for n, item in enumerate(items, 1):
        where = f"items[{n}]"
        if not isinstance(item, dict):
            errors.append(f"{where}: must be an object")
            continue
        ident = item.get("id", "?")
        where = f"item {ident}"
        for key in REQUIRED_TEXT:
            if not isinstance(item.get(key), str) or not item[key].strip():
                errors.append(f"{where}: missing/non-empty string {key!r}")
        for key in ("width", "height", "bytes", "seed"):
            if not isinstance(item.get(key), int) or isinstance(item.get(key), bool):
                errors.append(f"{where}: {key} must be an integer")
        ident = item.get("id", "")
        if not isinstance(ident, str) or not ID_RE.match(ident or ""):
            errors.append(f"{where}: id must be kebab-case")
        elif ident in seen:
            errors.append(f"{where}: duplicate id")
        seen.add(ident)
        kind = item.get("kind")
        if kind not in EXPECTED_POLICY["allowed_kinds"]:
            errors.append(f"{where}: kind must be one of {EXPECTED_POLICY['allowed_kinds']}")
        chapter = item.get("chapter_id")
        if not isinstance(chapter, int) or isinstance(chapter, bool) or not 0 <= chapter <= 7:
            errors.append(f"{where}: chapter_id must be an integer 0..7")
        else:
            per_chapter.setdefault(f"ch{chapter}", {}).setdefault(kind, 0)
            per_chapter[f"ch{chapter}"][kind] += 1
        if isinstance(item.get("reviewed_at"), str):
            if not DATE_RE.match(item["reviewed_at"]):
                errors.append(f"{where}: reviewed_at must be YYYY-MM-DD")
            else:
                try:
                    datetime.strptime(item["reviewed_at"], "%Y-%m-%d")
                except ValueError:
                    errors.append(f"{where}: reviewed_at is not a real date")
        for key in ("prompt", "alt"):
            if isinstance(item.get(key), str) and LONG_DIGITS.search(item[key]):
                errors.append(f"{where}: {key} contains 8+ consecutive digits (possible student number)")
        rel = item.get("file")
        if not isinstance(rel, str) or not rel.strip():
            continue
        rel_norm = rel.replace("\\", "/")
        if rel_norm != rel or not rel_norm.startswith(DECOR_REL + "/") or ".." in rel_norm.split("/"):
            errors.append(f"{where}: file must be a normalized path under {DECOR_REL}/")
            continue
        path = root / rel_norm
        if not path.exists():
            errors.append(f"{where}: file missing: {rel_norm}")
            continue
        size = path.stat().st_size
        if item.get("bytes") != size:
            errors.append(f"{where}: bytes {size} != registered {item.get('bytes')}")
        if item.get("sha256") != sha256_file(path):
            errors.append(f"{where}: sha256 does not match the file")
        if path.suffix.lower() != ".webp":
            errors.append(f"{where}: decorative assets must be .webp")
        if size > EXPECTED_POLICY["max_file_bytes"]:
            errors.append(f"{where}: {size} B exceeds per-file budget {EXPECTED_POLICY['max_file_bytes']}")
        try:
            with Image.open(path) as im:
                w, h = im.size
                fmt = (im.format or "").upper()
            if fmt != "WEBP":
                errors.append(f"{where}: decoded format is {fmt}, expected WEBP")
            if (w, h) != (item.get("width"), item.get("height")):
                errors.append(f"{where}: recorded {item.get('width')}x{item.get('height')} != actual {w}x{h}")
            if w * 9 != h * 16:
                errors.append(f"{where}: {w}x{h} is not 16:9")
        except Exception as exc:  # corrupt image
            errors.append(f"{where}: cannot decode image: {exc}")
        total += size

    for chapter, counts in per_chapter.items():
        for kind, cap in EXPECTED_POLICY["max_assets_per_chapter"].items():
            if counts.get(kind, 0) > cap:
                errors.append(f"{chapter}: {counts[kind]} {kind} assets exceed the per-chapter cap {cap}")
    if total > EXPECTED_POLICY["max_total_bytes"]:
        errors.append(f"total decorative bytes {total} exceed budget {EXPECTED_POLICY['max_total_bytes']}")

    if decor_root.exists():
        registered = {(root / it["file"]).resolve() for it in items if isinstance(it, dict) and isinstance(it.get("file"), str)}
        for p in sorted(decor_root.rglob("*")):
            if not p.is_file() or p.name.startswith("."):
                continue
            if p.resolve() not in registered:
                errors.append(f"unregistered file under {DECOR_REL}/: {p.relative_to(root).as_posix()}")

    stats = {"items": len(items), "bytes": total, "by_chapter": per_chapter}
    return errors, stats


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", default=str(BASE), help="repository root to validate (default: this repo)")
    args = ap.parse_args()
    root = Path(args.root)
    errors, stats = validate(root)
    if errors:
        print("FAIL asset credits:")
        for e in errors:
            print("  -", e)
        return 1
    if stats["items"] == 0:
        print("PASS asset credits: 0 decorative assets registered, 0 B / 1,572,864 B budget; register schema intact")
    else:
        print(f"PASS asset credits: {stats['items']} assets, {stats['bytes']:,}/1,572,864 B, "
              f"per-chapter caps hold; files/dimensions/hashes/reviews match")
    return 0


if __name__ == "__main__":
    sys.exit(main())
