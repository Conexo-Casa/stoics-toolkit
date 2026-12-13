"""Render PWA icons from public/favicon.svg. Run: uv run --with cairosvg scripts/make_icons.py"""
import re
from pathlib import Path
import cairosvg
root = Path(__file__).resolve().parent.parent
svg = (root / "public" / "favicon.svg").read_text()
out = root / "public" / "icons"; out.mkdir(exist_ok=True)
for s in (192, 512):
    cairosvg.svg2png(bytestring=svg.encode(), write_to=str(out / f"icon-{s}.png"), output_width=s, output_height=s)
# Maskable: full-bleed background, artwork inside the 80% safe zone.
mask = svg.replace('rx="112"', 'rx="0"')
mask = re.sub(r'(<rect width="512" height="512" rx="0" fill="#1f2933"/>)', r'\1<g transform="translate(51.2 51.2) scale(0.8)">', mask, 1)
mask = mask.replace("</svg>", "</g></svg>")
cairosvg.svg2png(bytestring=mask.encode(), write_to=str(out / "maskable-512.png"), output_width=512, output_height=512)
print(sorted(p.name for p in out.iterdir()))
