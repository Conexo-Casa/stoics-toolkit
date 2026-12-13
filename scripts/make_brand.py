"""Generate the Stoic's Toolkit logo set from code (reproducible, no design tool).

Run (needs network once for the Cinzel font, SIL OFL):
  uv run --with cairosvg --with pillow --with fonttools scripts/make_brand.py

Outputs
  public/favicon.svg            app mark (rounded square)            -> browser tab, PWA
  public/favicon.ico            16/32/48 px, simplified mark
  public/apple-touch-icon.png   180 px, full-bleed (iOS rounds it)
  public/icons/icon-192.png, icon-512.png, maskable-512.png
  public/og-image.png           1200x630 social share card
  brand/logo-mark.svg|png       mark, 1024 px PNG
  brand/logo.svg|png            horizontal lockup, light backgrounds
  brand/logo-dark.svg|png       horizontal lockup, dark backgrounds
  brand/stoics-toolkit.ico      multi-size Windows icon (16-256)
  brand/stoics-toolkit.icns     macOS icon
Wordmark text is converted to outlines, so the SVGs render the same everywhere.
"""
import io, math, urllib.request
from pathlib import Path
import cairosvg
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
PUB, BRAND = ROOT / "public", ROOT / "brand"
BRAND.mkdir(exist_ok=True); (PUB / "icons").mkdir(exist_ok=True)

SLATE, BRONZE, PARCH = "#1f2933", "#c8924a", "#f5f1e8"
FONT_URL = "https://github.com/google/fonts/raw/main/ofl/cinzel/Cinzel%5Bwght%5D.ttf"


# ---------------------------------------------------------------- the mark
def column(fg, bg, flutes=True):
    """Ionic column in a 512 box, centred on x=256, y 132..384."""
    s = f'<g fill="{fg}">'
    s += '<rect x="160" y="132" width="192" height="16" rx="4"/>'            # abacus
    s += '<rect x="178" y="148" width="156" height="30" rx="4"/>'            # echinus
    s += '<circle cx="178" cy="170" r="24"/><circle cx="334" cy="170" r="24"/>'  # volutes
    s += '<rect x="194" y="182" width="124" height="10" rx="3"/>'            # neck
    s += '<path d="M198 192 H314 L320 350 H192 Z"/>'                          # tapered shaft
    s += '<rect x="182" y="350" width="148" height="14" rx="7"/>'            # torus
    s += '<rect x="164" y="364" width="184" height="20" rx="4"/>'            # plinth
    s += '</g>'
    s += f'<g fill="{bg}">'
    s += '<circle cx="178" cy="170" r="13"/><circle cx="334" cy="170" r="13"/>'
    s += '</g>'
    s += f'<g fill="{fg}"><circle cx="178" cy="170" r="5"/><circle cx="334" cy="170" r="5"/></g>'
    if flutes:
        s += f'<g fill="{bg}">'
        for x0, x1 in ((216, 214), (240, 239), (264, 265), (288, 290)):
            # flutes follow the taper: top x0, bottom x1
            s += f'<path d="M{x0} 204 a5 5 0 0 1 10 0 L{x1+10} 338 a5 5 0 0 1 -10 0 Z"/>'
        s += '</g>'
    return s


def laurel(fg):
    """Ring arc over the top, laurel branches down both sides, open at the bottom."""
    cx = cy = 256; r = 196
    def pt(a, rr=r):
        t = math.radians(a); return cx + rr * math.cos(t), cy + rr * math.sin(t)
    a0, a1 = 214, 326                                   # top arc (y down: 270 = top)
    (x0, y0), (x1, y1) = pt(a0), pt(a1)
    s = f'<path d="M{x0:.1f} {y0:.1f} A{r} {r} 0 0 1 {x1:.1f} {y1:.1f}" fill="none" stroke="{fg}" stroke-width="9" stroke-linecap="round"/>'
    # stems
    for start, end in ((206, 104), (334, 436)):
        (sx, sy), (ex, ey) = pt(start), pt(end)
        sweep = 0 if start < end else 1
        sweep = 1 if end > start else 0
        s += f'<path d="M{sx:.1f} {sy:.1f} A{r} {r} 0 0 {sweep} {ex:.1f} {ey:.1f}" fill="none" stroke="{fg}" stroke-width="6" stroke-linecap="round"/>'
    # leaves: pairs either side of the stem, pointing toward the top
    leaves = ""
    def leaf(a, side, direction):
        # side: +1 outside, -1 inside the ring; direction: +1 left branch (leaves point up = decreasing angle), -1 right
        bx, by = pt(a)
        tangent = math.degrees(math.radians(a)) + (90 if direction < 0 else -90)
        lean = 32 * side * (1 if direction > 0 else -1)
        rot = tangent + lean
        return (f'<ellipse cx="0" cy="-15" rx="7.5" ry="17" fill="{fg}" '
                f'transform="translate({bx:.1f} {by:.1f}) rotate({rot + 90:.1f})"/>')
    for a in range(112, 206, 16):                       # left branch, bottom -> top
        leaves += leaf(a, +1, +1) + leaf(a + 8, -1, +1)
    for a in range(68, -26, -16):                       # right branch (mirror)
        leaves += leaf(a, +1, -1) + leaf(a - 8, -1, -1)
    return s + leaves


def mark_svg(full_bleed=False, simple=False, scale=1.0):
    bg_rect = f'<rect width="512" height="512" rx="{0 if full_bleed else 112}" fill="{SLATE}"/>'
    if simple:   # tiny sizes: just a bold column, larger, no flutes
        art = f'<g transform="translate(256 258) scale(1.32) translate(-256 -258)">{column(BRONZE, SLATE, flutes=False)}</g>'
    else:
        art = laurel(BRONZE) + column(BRONZE, SLATE)
    if scale != 1.0:
        art = f'<g transform="translate(256 256) scale({scale}) translate(-256 -256)">{art}</g>'
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">{bg_rect}{art}</svg>'


# ---------------------------------------------------------------- wordmark
def font():
    cache = ROOT / ".cache" / "Cinzel.ttf"
    if not cache.exists():
        cache.parent.mkdir(exist_ok=True)
        cache.write_bytes(urllib.request.urlopen(FONT_URL, timeout=60).read())
    f = TTFont(cache)
    if "fvar" in f:   # pin the variable font to SemiBold
        from fontTools.varLib.instancer import instantiateVariableFont
        f = instantiateVariableFont(f, {"wght": 600})
    return f


def text_path(f, text, size, x, y, tracking=0.0):
    gs, cmap, hmtx = f.getGlyphSet(), f.getBestCmap(), f["hmtx"]
    upm = f["head"].unitsPerEm; k = size / upm
    out = []; cur = x
    for ch in text:
        g = cmap.get(ord(ch))
        if g is None: continue
        pen = SVGPathPen(gs)
        gs[g].draw(TransformPen(pen, (k, 0, 0, -k, cur, y)))
        out.append(pen.getCommands())
        cur += hmtx[g][0] * k + tracking * size
    return " ".join(out), cur - x - tracking * size


def lockup_svg(f, dark=False):
    title_c = PARCH if dark else SLATE
    sub_c = BRONZE
    t1, w1 = text_path(f, "STOIC'S TOOLKIT", 120, 0, 0, tracking=0.04)
    t2, w2 = text_path(f, "APPLIED STOICISM", 46, 0, 0, tracking=0.28)
    tx = 512 + 64
    width = int(tx + max(w1, w2) + 40)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} 512">'
            f'<g>{mark_svg()[mark_svg().index(">") + 1:-6]}</g>'
            f'<path transform="translate({tx} 268)" fill="{title_c}" d="{t1}"/>'
            f'<rect x="{tx + 4}" y="304" width="{w1 - 8:.0f}" height="4" fill="{sub_c}" opacity="0.7"/>'
            f'<path transform="translate({tx + (w1 - w2) / 2:.1f} 378)" fill="{sub_c}" d="{t2}"/>'
            f'</svg>'), width


def wordmark_svg(f, dark=False):
    """Text only (no emblem), for headers where the emblem sits beside it at its own size."""
    title_c = PARCH if dark else SLATE
    t1, w1 = text_path(f, "STOIC'S TOOLKIT", 120, 0, 0, tracking=0.04)
    t2, w2 = text_path(f, "APPLIED STOICISM", 46, 0, 0, tracking=0.28)
    # same geometry as the lockup, cropped to the text block (y 176..386)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 176 {w1 + 8:.0f} 210">'
            f'<path transform="translate(0 268)" fill="{title_c}" d="{t1}"/>'
            f'<rect x="4" y="304" width="{w1 - 8:.0f}" height="4" fill="{BRONZE}" opacity="0.7"/>'
            f'<path transform="translate({(w1 - w2) / 2:.1f} 378)" fill="{BRONZE}" d="{t2}"/>'
            f'</svg>')


def png(svg, w, h=None):
    return cairosvg.svg2png(bytestring=svg.encode(), output_width=w, output_height=h or w)


def save_png(svg, path, w, h=None):
    Path(path).write_bytes(png(svg, w, h))


if __name__ == "__main__":
    f = font()
    mark, bleed, small = mark_svg(), mark_svg(full_bleed=True), mark_svg(simple=True)
    (PUB / "favicon.svg").write_text(mark)
    (BRAND / "logo-mark.svg").write_text(mark)
    save_png(mark, BRAND / "logo-mark.png", 1024)
    for s in (192, 512):
        save_png(mark, PUB / "icons" / f"icon-{s}.png", s)
    save_png(mark_svg(full_bleed=True, scale=0.8), PUB / "icons" / "maskable-512.png", 512)  # 80% safe zone
    save_png(bleed, PUB / "apple-touch-icon.png", 180)

    def ico(path, sizes):
        imgs = [Image.open(io.BytesIO(png(small if s <= 48 else mark, s))).convert("RGBA") for s in sizes]
        imgs[-1].save(path, format="ICO", sizes=[(s, s) for s in sizes], append_images=imgs[:-1])
    ico(PUB / "favicon.ico", [16, 32, 48])
    ico(BRAND / "stoics-toolkit.ico", [16, 24, 32, 48, 64, 128, 256])
    Image.open(io.BytesIO(png(mark, 1024))).convert("RGBA").save(BRAND / "stoics-toolkit.icns", format="ICNS")

    for dark, name in ((False, "logo"), (True, "logo-dark")):
        svg, w = lockup_svg(f, dark)
        (BRAND / f"{name}.svg").write_text(svg)
        wm = wordmark_svg(f, dark)
        wname = "wordmark-dark" if dark else "wordmark"
        (BRAND / f"{wname}.svg").write_text(wm); (PUB / f"{wname}.svg").write_text(wm)
        save_png(svg, BRAND / f"{name}.png", w * 2 // 2, 512)

    # Social card 1200x630 on parchment with the light lockup centred.
    svg, w = lockup_svg(f, False)
    inner = svg[svg.index(">") + 1:-6]
    sc = 1040 / w; h = 512 * sc
    og = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630"><rect width="1200" height="630" fill="{PARCH}"/>'
          f'<g transform="translate({(1200 - 1040) / 2:.1f} {(630 - h) / 2:.1f}) scale({sc:.4f})">{inner}</g></svg>')
    save_png(og, PUB / "og-image.png", 1200, 630)
    print("ok", sorted(p.name for p in BRAND.iterdir()))
