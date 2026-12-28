# -*- coding: utf-8 -*-
"""M1.5 font pipeline: charset scan, WOFF2 subsets, unicode-range slices, CSS.

Reads upstream fonts from temp/fonts-src (see scripts/fetch_fonts.py), builds
renamed WOFF2 subsets for the four redistributable families described in
规范/fonts/font-manifest-v0.1.json, writes:

  ui/public/fonts/physsim/<face>-<nn>-<tag>.woff2
  ui/src/styles/fonts.generated.css
  assets/fonts/fonts.generated.json

Usage:
  python scripts/build_fonts.py            # build subsets + CSS + manifest
  python scripts/build_fonts.py --check    # validate budgets, coverage, freshness
"""
from __future__ import annotations

import argparse
import hashlib
import json
import re
import shutil
import sys
import time
from datetime import datetime
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont

BASE = Path(__file__).resolve().parent.parent
UI = BASE / "ui"
CONTENT = BASE / "content"
SRC_DIR = BASE / "temp" / "fonts-src"
TMP_DIR = BASE / "temp" / "fonts-build"
OUT_DIR = UI / "public" / "fonts" / "physsim"
CSS_OUT = UI / "src" / "styles" / "fonts.generated.css"
GEN_OUT = BASE / "assets" / "fonts" / "fonts.generated.json"
SOURCES = BASE / "assets" / "fonts" / "SOURCES.json"
LICENSE_DIR = BASE / "assets" / "fonts" / "LICENSES"

SINGLE_MAX = 307200
FIRST_SCREEN_MAX = 512000
TOTAL_MAX = 9437184
KATEX_FONT_DIR = UI / "node_modules" / "katex" / "dist" / "fonts"

# Faces bundled in the default (redistributable) build. KaTeX fonts are copied
# unmodified by Vite from the pinned npm package and are counted separately.
FACES = [
    {
        "id": "song-400",
        "family": "PhysSim Song",
        "weight": 400,
        "style": "normal",
        "subfamily": "Regular",
        "ps": "PhysSimSong-Regular",
        "kind": "cjk",
        "source": "SourceHanSerifCN-Regular.otf",
        "upstream": "source-han-serif-sc",
    },
    {
        "id": "song-600",
        "family": "PhysSim Song",
        "weight": 600,
        "style": "normal",
        "subfamily": "SemiBold",
        "ps": "PhysSimSong-SemiBold",
        "kind": "cjk",
        "source": "SourceHanSerifCN-SemiBold.otf",
        "upstream": "source-han-serif-sc",
    },
    {
        "id": "kai-400",
        "family": "PhysSim Kai",
        "weight": 400,
        "style": "normal",
        "subfamily": "Regular",
        "ps": "PhysSimKai-Regular",
        "kind": "cjk",
        "source": "LXGWWenKai-Regular.ttf",
        "upstream": "lxgw-wenkai",
    },
    {
        "id": "bookman-400",
        "family": "PhysSim Bookman",
        "weight": 400,
        "style": "normal",
        "subfamily": "Regular",
        "ps": "PhysSimBookman-Regular",
        "kind": "latin",
        "source": "texgyrebonum-regular.otf",
        "upstream": "tex-gyre-bonum",
    },
    {
        "id": "bookman-700",
        "family": "PhysSim Bookman",
        "weight": 700,
        "style": "normal",
        "subfamily": "Bold",
        "ps": "PhysSimBookman-Bold",
        "kind": "latin",
        "source": "texgyrebonum-bold.otf",
        "upstream": "tex-gyre-bonum",
    },
    {
        "id": "bookman-400i",
        "family": "PhysSim Bookman",
        "weight": 400,
        "style": "italic",
        "subfamily": "Italic",
        "ps": "PhysSimBookman-Italic",
        "kind": "latin",
        "source": "texgyrebonum-italic.otf",
        "upstream": "tex-gyre-bonum",
    },
    {
        "id": "bookman-700i",
        "family": "PhysSim Bookman",
        "weight": 700,
        "style": "italic",
        "subfamily": "Bold Italic",
        "ps": "PhysSimBookman-BoldItalic",
        "kind": "latin",
        "source": "texgyrebonum-bolditalic.otf",
        "upstream": "tex-gyre-bonum",
    },
    {
        "id": "mono-400",
        "family": "PhysSim Mono",
        "weight": 400,
        "style": "normal",
        "subfamily": "Regular",
        "ps": "PhysSimMono-Regular",
        "kind": "latin",
        "source": "JetBrainsMono-Regular.ttf",
        "upstream": "jetbrains-mono",
    },
]
FIRST_SCREEN_FACES = {"song-400", "song-600", "bookman-400", "bookman-700"}

# Extra symbols that occur in titles, units, chart labels, readout units and
# mathematical prose (most are outside GB2312). Unsupported ones are ignored
# per face; the CJK faces cover all of them.
EXTRA_SYMBOLS = (
    "°′″‴℃℉ΩÅμ±×÷·–—―…‰≤≥≠≈≡∝∞∅∈∉∪∩⊂⊃∫∮∑∏√∂∇∆"
    "→←↑↓↔⇒⇔⟨⟩‖∥⊥∠°"
    "αβγδεζηθικλμνξοπρστυφχψω"
    "ΓΔΘΛΞΠΣΦΨΩ"
    "⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺₀₁₂₃₄₅₆₇₈₉"
    "·•‧◦▪▫■□▲△▼▽◆◇○●"
    "ħℏℓℝℤ"
    "　、。，；：？！“”‘’「」『』\uff08\uff09《》〈〉【】〔〕"
)
ASCII_PRINTABLE = "".join(chr(c) for c in range(0x20, 0x7F))
LATIN1 = "".join(chr(c) for c in range(0xA1, 0x100) if c != 0xAD)
GREEK = "αβγδεζηθικλμνξοπρστυφχψωΓΔΘΛΞΠΣΦΨΩ"

# High-frequency hanzi first (approximate modern Chinese frequency order),
# then the remaining GB2312 hanzi in code order. Only characters that exist
# in GB2312 are used from this string; the rest of GB2312 follows by code.
COMMON_HANZI = (
    "的一是在不了有和人这中大为上个国我以要他时来用们生到作地于出就分对成会可主发年动同工也能下过子说产种面而方后多定行学法所民得经十三之进着等部度家电力里如水化高自二理起小物现实加量都两体制机当使点从业本去把性好应开它合还因由其些然前外天政四日那社义事平形相全表间样与关各重新线内数正心反你明看原又么利比或但质气第向道命此变条只没结解问意建月公无系军很情者最立代想已通并提直题党程展五果料象员革位入常文总次品式活设及管特件长求老头基资边流路级少图山统接知较将组见计别她手角期根论运农指几九区强放决西被干做必战先回则任取据处队南给色光门即保治北造百规热领七海口东导器压志世金增争济阶油思术极交受联什认六共权收证改清己美再采转更单风切打白教速花带安场身车例真务具万每目至达走积示议声报斗完类八离华名确才科张信马节话米整空元况今集温传土许步群广石记需段研界拉林律叫且究观越织装影算低持音众书布复容儿须际商非验连断深难近矿千周委素技备半办青省列习响约支般史感劳便团往酸历市克何除消构府称太准精值号率族维划选标写存候毛亲快效斯院查江型眼王按格养易置派层片始却专状育厂京识适属圆包火住调满县局照参红细引听该铁价严龙飞"
)


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def gb2312_ordered() -> tuple[list[str], int]:
    """All GB2312 double-byte characters in code order; count of hanzi."""
    chars: list[str] = []
    hanzi: list[str] = []
    seen = set()
    for b1 in range(0xA1, 0xF8):
        for b2 in range(0xA1, 0xFF):
            try:
                ch = bytes([b1, b2]).decode("gb2312")
            except UnicodeDecodeError:
                continue
            if ch in seen:
                continue
            seen.add(ch)
            chars.append(ch)
            if 0xB0 <= b1 <= 0xF7:
                hanzi.append(ch)
    return chars, len(hanzi)


def scan_dynamic_chars() -> set[str]:
    """Characters that can appear in rendered UI / manifest text."""
    files: list[Path] = []
    for p in (UI / "src").rglob("*"):
        if p.suffix.lower() in {".svelte", ".ts", ".css", ".html"}:
            # mathText.ts and inlineMath.ts hold LaTeX/Unicode mapping tables
            # for the Canvas typesetter and aria labels, not DOM text rendered
            # by PhysSim Song/Kai.
            if p.name in {"mathText.ts", "inlineMath.ts"}:
                continue
            files.append(p)
    files.append(UI / "index.html")
    files.extend(sorted((CONTENT / "simulations").glob("*.json")))
    files.append(CONTENT / "catalog.json")
    chars: set[str] = set()
    for p in files:
        if not p.exists():
            continue
        text = p.read_text(encoding="utf-8")
        for ch in text:
            cp = ord(ch)
            if cp < 0x20:
                continue
            if 0xE000 <= cp <= 0xF8FF or cp >= 0x10000:
                # Private-use / emoji / astral chars cannot be rendered by the
                # bundled text fonts; keep them out of the required charset.
                continue
            if ch in "\u200b\u200c\u200d\ufeff":
                continue
            chars.add(ch)
    return chars


def first_screen_chars() -> set[str]:
    """Characters visible on the initial Home route (App shell + Home + catalog)."""
    texts: list[str] = []
    for name in ["App.svelte", "routes/Home.svelte"]:
        p = UI / "src" / name
        texts.append(p.read_text(encoding="utf-8"))
    catalog = json.loads((CONTENT / "catalog.json").read_text(encoding="utf-8"))
    for ch in catalog["chapters"]:
        texts.append(str(ch.get("name", "")))
        texts.append(str(ch.get("knowledge_points", "")))
        texts.append(str(ch.get("track", "")))
        texts.append(str(ch.get("total", "")))
        texts.append(str(ch.get("flagship", "")))
    texts.append(str(catalog.get("total", "")))
    chars = set()
    for t in texts:
        for ch in t:
            cp = ord(ch)
            if cp >= 0x20:
                if 0xE000 <= cp <= 0xF8FF or cp >= 0x10000:
                    continue
                chars.add(ch)
    return chars


def supported_chars(path: Path) -> set[str]:
    font = TTFont(str(path), lazy=True)
    cmap = font.getBestCmap() or {}
    font.close()
    return {chr(cp) for cp in cmap}


def ordered_unique(chars) -> list[str]:
    seen = set()
    out = []
    for c in chars:
        if c not in seen:
            seen.add(c)
            out.append(c)
    return out


def format_unicode_range(chars: list[str]) -> str:
    cps = sorted({ord(c) for c in chars})
    parts: list[str] = []
    start = prev = cps[0]
    for cp in cps[1:]:
        if cp == prev + 1:
            prev = cp
            continue
        parts.append(f"U+{start:X}" if start == prev else f"U+{start:X}-{prev:X}")
        start = prev = cp
    parts.append(f"U+{start:X}" if start == prev else f"U+{start:X}-{prev:X}")
    return ", ".join(parts)


def rename_font(font: TTFont, face: dict) -> None:
    """Rename derived subset, keep copyright/license records, drop reserved names."""
    name = font["name"]
    family = face["family"]
    sub = face["subfamily"]
    full = family if sub == "Regular" else f"{family} {sub}"
    vals = {
        1: family,
        2: sub,
        3: f"{face['ps']};1.0;PhysSim",
        4: full,
        6: face["ps"],
        16: family,
        17: sub,
        18: full,
        21: family,
        22: sub,
    }
    records = list(name.names)
    for rec in records:
        if rec.nameID in vals:
            name.setName(vals[rec.nameID], rec.nameID, rec.platformID, rec.platEncID, rec.langID)
    # Ensure Windows Unicode English records for typographic names exist.
    existing = {(r.nameID, r.platformID, r.platEncID, r.langID) for r in name.names}
    for nid in (16, 17):
        key = (nid, 3, 1, 0x409)
        if key not in existing:
            name.setName(vals[nid], nid, 3, 1, 0x409)
    # TeX Gyre Bonum ships with empty name ID 13/14; record the GUST license.
    if face["upstream"] == "tex-gyre-bonum":
        if not name.getDebugName(13):
            name.setName(
                "TeX Gyre Bonum is distributed under the GUST Font License (GFL), based on LPPL 1.3c or later; this subset was renamed as requested by the GFL.",
                13,
                3,
                1,
                0x409,
            )
        if not name.getDebugName(14):
            name.setName("https://www.gust.org.pl/projects/e-foundry/licenses", 14, 3, 1, 0x409)
    # Guard against reserved font names in any derived name record.
    reserved = {
        "source-han-serif-sc": ["Source"],
        "lxgw-wenkai": ["霞鹜", "霞鶩", "LXGW"],
    }.get(face["upstream"], [])
    for rec in name.names:
        if rec.nameID in vals:
            text = str(rec.toUnicode())
            for bad in reserved:
                if bad.lower() in text.lower():
                    raise RuntimeError(f"reserved name {bad!r} leaked into nameID {rec.nameID}: {text!r}")


def subset_chars(src: Path, face: dict, chars: list[str], out_path: Path) -> int:
    font = TTFont(str(src))
    opts = subset.Options()
    opts.flavor = "woff2"
    opts.name_IDs = ["*"]
    opts.name_languages = ["*"]
    opts.name_legacy = True
    opts.notdef_outline = True
    opts.recommended_glyphs = True
    opts.layout_features = ["*"]
    opts.drop_tables += ["DSIG"]
    ss = subset.Subsetter(options=opts)
    ss.populate(text="".join(chars))
    ss.subset(font)
    rename_font(font, face)
    font.flavor = "woff2"
    out_path.parent.mkdir(parents=True, exist_ok=True)
    font.save(str(out_path))
    font.close()
    return out_path.stat().st_size


def split_band(chars: list[str], target: int) -> list[list[str]]:
    return [chars[i : i + target] for i in range(0, len(chars), target)] if chars else []


def build() -> int:
    t0 = time.time()
    if not SRC_DIR.exists():
        print(f"FAIL: missing source font directory {SRC_DIR}; run scripts/fetch_fonts.py")
        return 1
    for face in FACES:
        p = SRC_DIR / face["source"]
        if not p.exists():
            print(f"FAIL: missing upstream font {p}; run scripts/fetch_fonts.py")
            return 1

    gb_chars, gb_hanzi = gb2312_ordered()
    gb_set = set(gb_chars)
    dynamic = scan_dynamic_chars()
    first = first_screen_chars()
    extra = set(EXTRA_SYMBOLS)
    ascii_set = set(ASCII_PRINTABLE)
    latin_set = set(LATIN1) | set(GREEK)

    # Confirm GF2312 has the documented 6763 hanzi (7445 double-byte chars).
    if gb_hanzi != 6763:
        print(f"FAIL: GB2312 hanzi count {gb_hanzi} != 6763")
        return 1
    print(
        f"charset: gb2312={len(gb_chars)} (hanzi {gb_hanzi}), dynamic={len(dynamic)}, "
        f"first_screen={len(first)}, extra_symbols={len(extra)}"
    )

    # Ordered GB2312 list with high-frequency hanzi first.
    common = [c for c in COMMON_HANZI if c in gb_set]
    common_set = set(common)
    gb_order = common + [c for c in gb_chars if c not in common_set]

    # Remove stale generated files.
    if OUT_DIR.exists():
        for old in OUT_DIR.glob("*.woff2"):
            old.unlink()
    if TMP_DIR.exists():
        shutil.rmtree(TMP_DIR)
    TMP_DIR.mkdir(parents=True, exist_ok=True)
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    # Required CJK charset for the Song/Kai faces. EXTRA_SYMBOLS is a wish
    # list: each face includes the supported subset, the core requirement is
    # GB2312 + ASCII + every character scanned from rendered UI/manifest text.
    cjk_core = gb_set | ascii_set | dynamic
    # Latin-facing faces must carry ASCII, Latin-1 and common Greek; CJK text
    # falls back to the bundled Song face via the token stack.
    latin_core = ascii_set | latin_set

    families_out = []
    first_screen_bytes = 0
    total_bytes = 0
    css_blocks: list[str] = [
        "/* Generated by scripts/build_fonts.py - do not edit. */",
        "/* WOFF2 subsets with unicode-range slices (M1.5). Source fonts and licenses: assets/fonts/. */",
        "",
    ]

    for face in FACES:
        f0 = time.time()
        src = SRC_DIR / face["source"]
        support = supported_chars(src)
        if face["kind"] == "cjk":
            missing = sorted(c for c in cjk_core if c not in support)
            if missing:
                print(f"FAIL: {face['id']} upstream lacks {len(missing)} required chars: {''.join(missing[:30])}")
                return 1
        else:
            missing = sorted(c for c in latin_core if c not in support)
            if missing:
                print(f"FAIL: {face['id']} upstream lacks base chars: {''.join(missing[:30])}")
                return 1

        if face["kind"] == "cjk":
            ui_chars = [c for c in gb_order + ordered_unique(dynamic | extra | ascii_set) if c in first and c in support]
            ui_chars = ordered_unique(ui_chars)
            ui_set = set(ui_chars)
            # Remaining GB2312 chars keep the frequency/code order; non-GB
            # dynamic symbols/extras go into a small "dyn" slice.
            rest_gb = [c for c in gb_order if c in support and c not in ui_set]
            dyn = ordered_unique(c for c in (dynamic | extra | ascii_set | latin_set) if c in support and c not in ui_set and c not in gb_set)
            groups: list[tuple[str, list[str]]] = [("ui", ui_chars)]
            if dyn:
                groups.append(("dyn", dyn))
            for chunk in split_band(rest_gb, 500):
                groups.append(("gb", chunk))
        else:
            base_order = ascii_set | latin_set | extra | dynamic
            # Keep deterministic order: ASCII, Latin-1, Greek, then the rest.
            ordered_base = (
                [c for c in ASCII_PRINTABLE if c in support]
                + [c for c in LATIN1 if c in support]
                + [c for c in GREEK if c in support]
                + [c for c in ordered_unique(sorted(extra | dynamic)) if c in support and c not in ascii_set and c not in latin_set]
            )
            ordered_base = ordered_unique(ordered_base)
            ui_chars = [c for c in ordered_base if c in first]
            ui_set = set(ui_chars)
            dyn = [c for c in ordered_base if c not in ui_set]
            groups = [("ui", ui_chars)]
            if dyn:
                groups.append(("dyn", dyn))

        # Subset each band; split recursively when a slice exceeds the budget.
        pending: list[tuple[str, list[str], int, Path]] = []

        def add_band(tag: str, chars: list[str]) -> None:
            if not chars:
                return
            tmp = TMP_DIR / f"{face['id']}-{len(pending):03d}.woff2"
            size = subset_chars(src, face, chars, tmp)
            if size > SINGLE_MAX and len(chars) > 1:
                mid = len(chars) // 2
                tmp.unlink(missing_ok=True)
                add_band(tag, chars[:mid])
                add_band(tag, chars[mid:])
                return
            pending.append((tag, chars, size, tmp))

        for tag, chars in groups:
            add_band(tag, chars)

        slices = []
        for idx, (tag, chars, size, tmp) in enumerate(pending):
            name = f"{face['id']}-{idx:02d}-{tag}.woff2"
            final = OUT_DIR / name
            shutil.move(str(tmp), str(final))
            ur = format_unicode_range(chars)
            slices.append(
                {
                    "index": idx,
                    "tag": tag,
                    "file": name,
                    "url": f"/fonts/physsim/{name}",
                    "bytes": size,
                    "codepoints": len({ord(c) for c in chars}),
                    "unicode_range": ur,
                    "sha256": sha256_file(final),
                }
            )
            total_bytes += size
            if face["id"] in FIRST_SCREEN_FACES and tag == "ui":
                first_screen_bytes += size
            css_blocks.append(
                "\n".join(
                    [
                        "@font-face {",
                        f'  font-family: "{face["family"]}";',
                        f'  font-style: {face["style"]};',
                        f'  font-weight: {face["weight"]};',
                        "  font-display: block;",
                        f'  src: url("{slices[-1]["url"]}") format("woff2");',
                        f"  unicode-range: {ur};",
                        "}",
                        "",
                    ]
                )
            )
        families_out.append(
            {
                "id": face["id"],
                "css_family": face["family"],
                "css_weight": face["weight"],
                "css_style": face["style"],
                "subfamily": face["subfamily"],
                "postscript_name": face["ps"],
                "upstream": face["upstream"],
                "source_file": face["source"],
                "bytes": sum(s["bytes"] for s in slices),
                "slices": slices,
            }
        )
        print(
            f"  {face['id']}: {len(slices)} slices, {sum(s['bytes'] for s in slices):,} B, "
            f"chars={sum(s['codepoints'] for s in slices)} ({time.time()-f0:.1f}s)"
        )

    katex_woff2 = 0
    katex_css = UI / "node_modules" / "katex" / "dist" / "katex.min.css"
    if katex_css.exists() and KATEX_FONT_DIR.exists():
        # Only WOFF2 files referenced by KaTeX CSS are emitted by Vite.
        names = sorted(set(re.findall(r"KaTeX_[A-Za-z0-9_-]+\.woff2", katex_css.read_text(encoding="utf-8"))))
        katex_woff2 = sum((KATEX_FONT_DIR / n).stat().st_size for n in names if (KATEX_FONT_DIR / n).exists())
    grand_total = total_bytes + katex_woff2
    if first_screen_bytes > FIRST_SCREEN_MAX:
        print(f"FAIL: first-screen WOFF2 bytes {first_screen_bytes} > {FIRST_SCREEN_MAX}")
        return 1
    if grand_total > TOTAL_MAX:
        print(f"FAIL: total WOFF2 bytes {grand_total} > {TOTAL_MAX}")
        return 1

    CSS_OUT.write_text("\n".join(css_blocks), encoding="utf-8")

    scan_digest = sha256_bytes(
        ("\n".join(sorted(dynamic)) + "\x00" + "\n".join(sorted(first))).encode("utf-8")
    )
    manifest = {
        "schema_version": "0.1",
        "generated_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        "generator": "scripts/build_fonts.py",
        "css_output": "ui/src/styles/fonts.generated.css",
        "public_dir": "ui/public/fonts/physsim",
        "charset": {
            "gb2312_total": len(gb_chars),
            "gb2312_hanzi": gb_hanzi,
            "dynamic_chars": len(dynamic),
            "first_screen_chars": len(first),
            "extra_symbols": len(extra),
            "scan_digest": scan_digest,
            "cjk_required": len(cjk_core),
        },
        "budgets": {
            "single_slice_max": SINGLE_MAX,
            "first_screen_woff2_bytes": first_screen_bytes,
            "first_screen_woff2_max": FIRST_SCREEN_MAX,
            "bundled_woff2_bytes": total_bytes,
            "katex_woff2_bytes": katex_woff2,
            "total_woff2_bytes": grand_total,
            "total_woff2_max": TOTAL_MAX,
            "first_screen_faces": sorted(FIRST_SCREEN_FACES),
        },
        "families": families_out,
    }
    GEN_OUT.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    # Record output files back into SOURCES.json (spec asks for outputs there).
    sources = json.loads(SOURCES.read_text(encoding="utf-8"))
    by_id = {u["id"]: u for u in sources["upstreams"]}
    for u in sources["upstreams"]:
        u["outputs"] = []
    for fam in families_out:
        up = by_id[fam["upstream"]]
        up["outputs"].extend(f"ui/public/fonts/physsim/{s['file']}" for s in fam["slices"])
    sources["last_build"] = manifest["generated_at"]
    SOURCES.write_text(json.dumps(sources, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    # Copy licenses to the public bundle so the About page works offline.
    lic_out = UI / "public" / "licenses"
    lic_out.mkdir(parents=True, exist_ok=True)
    for p in LICENSE_DIR.glob("*.txt"):
        shutil.copy2(p, lic_out / p.name)

    print(
        f"OK: {len(families_out)} faces, {sum(len(f['slices']) for f in families_out)} slices, "
        f"fonts={total_bytes:,} B + katex={katex_woff2:,} B = {grand_total:,} B; "
        f"first_screen={first_screen_bytes:,} B; {time.time()-t0:.1f}s"
    )
    return 0


def parse_unicode_range(text: str) -> set[int]:
    cps: set[int] = set()
    for part in text.split(","):
        part = part.strip()
        if not part:
            continue
        m = re.fullmatch(r"U\+([0-9A-Fa-f]+)(?:-([0-9A-Fa-f]+))?", part)
        if not m:
            raise ValueError(f"bad unicode-range segment: {part}")
        a = int(m.group(1), 16)
        b = int(m.group(2), 16) if m.group(2) else a
        cps.update(range(a, b + 1))
    return cps


def check() -> int:
    errors: list[str] = []
    if not GEN_OUT.exists() or not CSS_OUT.exists():
        print("FAIL: generated font artifacts missing; run scripts/build_fonts.py")
        return 1
    man = json.loads(GEN_OUT.read_text(encoding="utf-8"))
    budgets = man["budgets"]
    if budgets["total_woff2_bytes"] > TOTAL_MAX:
        errors.append(f"total WOFF2 {budgets['total_woff2_bytes']} > {TOTAL_MAX}")
    if budgets["first_screen_woff2_bytes"] > FIRST_SCREEN_MAX:
        errors.append(f"first-screen {budgets['first_screen_woff2_bytes']} > {FIRST_SCREEN_MAX}")

    gb_chars, gb_hanzi = gb2312_ordered()
    dynamic = scan_dynamic_chars()
    first = first_screen_chars()
    extra = set(EXTRA_SYMBOLS)
    ascii_set = set(ASCII_PRINTABLE)
    latin_set = set(LATIN1) | set(GREEK)
    digest = sha256_bytes(("\n".join(sorted(dynamic)) + "\x00" + "\n".join(sorted(first))).encode("utf-8"))
    if man.get("charset", {}).get("scan_digest") != digest:
        errors.append("charset scan changed since last font build; run python scripts/build_fonts.py")
    if man["charset"].get("gb2312_hanzi") != gb_hanzi or gb_hanzi != 6763:
        errors.append(f"GB2312 hanzi count drift: {gb_hanzi}")

    css_text = CSS_OUT.read_text(encoding="utf-8")
    total_slices = 0
    for fam in man["families"]:
        for s in fam["slices"]:
            total_slices += 1
            p = OUT_DIR / s["file"]
            if not p.exists():
                errors.append(f"missing slice {s['file']}")
                continue
            if p.stat().st_size != s["bytes"]:
                errors.append(f"size drift for {s['file']}: {p.stat().st_size} != {s['bytes']}")
            if s["bytes"] > SINGLE_MAX:
                errors.append(f"slice {s['file']} {s['bytes']} > {SINGLE_MAX}")
            if s["url"] not in css_text:
                errors.append(f"CSS missing url {s['url']}")
            if s["unicode_range"] not in css_text:
                errors.append(f"CSS missing unicode-range for {s['file']}")
            if sha256_file(p) != s["sha256"]:
                errors.append(f"sha256 drift for {s['file']}")

        # Coverage from actual generated cmaps (not just manifest metadata).
        covered: set[int] = set()
        for s in fam["slices"]:
            p = OUT_DIR / s["file"]
            if not p.exists():
                continue
            f = TTFont(str(p), lazy=True)
            covered.update((f.getBestCmap() or {}).keys())
            f.close()
        fam_chars = {chr(cp) for cp in covered}
        # Check name tables never expose reserved names in derived names.
        reserved = {
            "source-han-serif-sc": ["Source"],
            "lxgw-wenkai": ["霞鹜", "霞鶩", "LXGW"],
        }.get(fam["upstream"], [])
        p0 = OUT_DIR / fam["slices"][0]["file"]
        if p0.exists() and reserved:
            ft = TTFont(str(p0), lazy=True)
            nm = ft["name"]
            for rec in nm.names:
                if rec.nameID in {1, 2, 3, 4, 6, 16, 17, 18, 21, 22}:
                    txt = str(rec.toUnicode())
                    for bad in reserved:
                        if bad.lower() in txt.lower():
                            errors.append(f"{fam['id']}: reserved name {bad} in nameID {rec.nameID}")
            ft.close()
        if fam["id"] in {"song-400", "song-600", "kai-400"}:
            required = list(set(gb_chars) | ascii_set | dynamic)
            missing = [c for c in required if c not in fam_chars]
            if missing:
                errors.append(f"{fam['id']}: {len(missing)} required chars missing, e.g. {''.join(missing[:20])}")
        else:
            core_missing = [c for c in (ascii_set | latin_set) if c not in fam_chars]
            if core_missing:
                errors.append(f"{fam['id']}: missing base chars {''.join(core_missing[:20])}")
            if fam["id"] in {"bookman-400", "bookman-700", "bookman-400i", "bookman-700i", "mono-400"}:
                # Symbol set drawn in Latin contexts must be covered by each face.
                need = {c for c in ASCII_PRINTABLE} | latin_set
                miss2 = [c for c in need if c not in fam_chars]
                if miss2:
                    errors.append(f"{fam['id']}: missing Latin symbols {''.join(miss2[:20])}")

    # License archive and KaTeX license.
    for req in [
        "SourceHanSerif-OFL-1.1.txt",
        "LXGWWenKai-OFL-1.1.txt",
        "GUST-Font-License-1.0.txt",
        "MANIFEST-TeX-Gyre-Bonum.txt",
        "README-TeX-Gyre-Bonum.txt",
        "JetBrainsMono-OFL-1.1.txt",
        "KaTeX-LICENSE.txt",
    ]:
        if not (LICENSE_DIR / req).exists():
            errors.append(f"missing license archive file {req}")
        if not (UI / "public" / "licenses" / req).exists():
            errors.append(f"missing public license copy {req}")

    if errors:
        print("FAIL font checks:")
        for e in errors[:40]:
            print("  -", e)
        return 1
    print(
        f"PASS fonts: {len(man['families'])} faces, {total_slices} slices, "
        f"total {budgets['total_woff2_bytes']:,}/{TOTAL_MAX:,} B, "
        f"first-screen {budgets['first_screen_woff2_bytes']:,}/{FIRST_SCREEN_MAX:,} B, "
        f"max slice {max(s['bytes'] for f in man['families'] for s in f['slices']):,}/{SINGLE_MAX:,} B, "
        f"coverage {gb_hanzi} hanzi + {len(dynamic)} dynamic chars"
    )
    return 0


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true")
    args = ap.parse_args()
    return check() if args.check else build()


if __name__ == "__main__":
    raise SystemExit(main())
