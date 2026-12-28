# -*- coding: utf-8 -*-
"""Regenerate PhysSim app icons from the committed vector brand mark.

Requires cairosvg and Pillow. The brand mark is original project artwork:
a Bookman-style italic P, an orbital arc, and an orange electron on deep blue.
"""
from __future__ import annotations

from pathlib import Path

import cairosvg
from PIL import Image

BASE = Path(__file__).resolve().parent.parent
SVG = BASE / "assets" / "brand" / "physsim-logo.svg"
ICONS = BASE / "crates" / "phys-app" / "icons"
PUBLIC = BASE / "ui" / "public" / "brand"
PREVIEW = BASE / "assets" / "brand" / "physsim-logo-512.png"


def render(width: int) -> Image.Image:
    import io

    png = cairosvg.svg2png(bytestring=SVG.read_bytes(), output_width=width, output_height=width)
    return Image.open(io.BytesIO(png)).convert("RGBA")


def main() -> None:
    ICONS.mkdir(parents=True, exist_ok=True)
    PUBLIC.mkdir(parents=True, exist_ok=True)
    (PUBLIC / "physsim-mark.svg").write_bytes(SVG.read_bytes())
    render(512).save(PREVIEW)
    for size in (32, 128):
        render(size).save(ICONS / f"{size}x{size}.png")
    sized = [16, 24, 32, 48, 64, 128, 256]
    render(256).save(ICONS / "icon.ico", format="ICO", sizes=[(n, n) for n in sized])
    print("brand: wrote", PREVIEW.relative_to(BASE), "and icons", sized)


if __name__ == "__main__":
    main()
