"""Generate Emberwood's PWA / favicon icons from one 16x16 pixel-art emblem.

Requires Pillow (dev-time only):  python tools/make_icons.py
Outputs go to assets/icons/.
"""
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "assets" / "icons"
OUT.mkdir(parents=True, exist_ok=True)

# 16x16 emblem. '.' = background, 'R' ember red, 'O' orange, 'Y' gold core,
# 'W' pale highlight, 'L' log brown, 'D' dark log, 's' star, 'g' ground glow.
ART = [
    "....s..R.....s..",
    "......RR...R....",
    "......ROR..RR...",
    ".....ROOOR.ROR..",
    ".....ROOOOROOR..",
    "....ROOOOOROOR..",
    "....ROOYOOOOOR..",
    "...RROOYYOOOOR..",
    "...ROOOOYYYOOR..",
    "...ROOOOYYYYOR..",
    "...RROOOOYYOOR..",
    "....RROOOOOOR...",
    ".....RROOORR....",
    "..LL..RRRR..LL..",
    ".LWLLLLLLLLLLWL.",
    "..DDDDDDDDDDDD..",
]

PALETTE = {
    "R": (255, 90, 47),      # outer flame
    "O": (255, 154, 61),     # body
    "Y": (255, 227, 138),    # hot core
    "W": (255, 243, 201),    # pale highlight
    "L": (107, 67, 47),      # log
    "D": (58, 42, 41),       # dark log / ground
    "s": (255, 224, 163),    # far stars
}
BG_TOP = (20, 22, 52)
BG_BOTTOM = (9, 10, 24)
BORDER = (58, 50, 104)
GLOW = (255, 140, 70)


def base_image(size, maskable):
    """Paint a small night-sky gradient with a soft ember halo behind the fire."""
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    px = img.load()
    for y in range(size):
        t = y / (size - 1)
        r = round(BG_TOP[0] + (BG_BOTTOM[0] - BG_TOP[0]) * t)
        g = round(BG_TOP[1] + (BG_BOTTOM[1] - BG_TOP[1]) * t)
        b = round(BG_TOP[2] + (BG_BOTTOM[2] - BG_TOP[2]) * t)
        for x in range(size):
            px[x, y] = (r, g, b, 255)
    # soft radial ember glow behind the flame
    cx, cy = size * 0.5, size * (0.62 if maskable else 0.58)
    radius = size * (0.40 if maskable else 0.46)
    glow = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    gp = glow.load()
    for y in range(size):
        for x in range(size):
            d = ((x - cx) ** 2 + (y - cy) ** 2) ** 0.5 / radius
            if d < 1:
                a = round((1 - d) ** 2 * 120)
                gp[x, y] = (GLOW[0], GLOW[1], GLOW[2], a)
    img = Image.alpha_composite(img, glow)
    return img


def draw_art(img, cell, ox, oy):
    px = img.load()
    for ry, row in enumerate(ART):
        for rx, ch in enumerate(row):
            if ch == "." or ch not in PALETTE:
                continue
            col = PALETTE[ch] + (255,)
            x0, y0 = ox + rx * cell, oy + ry * cell
            for y in range(y0, y0 + cell):
                for x in range(x0, x0 + cell):
                    if 0 <= x < img.width and 0 <= y < img.height:
                        px[x, y] = col
    return img


def rounded_mask(size, radius):
    m = Image.new("L", (size, size), 0)
    d = ImageDraw.Draw(m)
    d.rounded_rectangle((0, 0, size - 1, size - 1), radius=radius, fill=255)
    return m


def make_icon(size, maskable=False):
    img = base_image(size, maskable)
    if maskable:
        # Content stays inside the central 72% safe zone, background bleeds to the edges.
        cell = max(1, round(size * 0.72 / 16))
        ox = (size - cell * 16) // 2
        oy = (size - cell * 16) // 2
        img = draw_art(img, cell, ox, oy)
        return img.convert("RGBA")
    cell = max(1, round(size * 0.82 / 16))
    ox = (size - cell * 16) // 2
    oy = (size - cell * 16) // 2
    img = draw_art(img, cell, ox, oy)
    # subtle inner pixel border
    d = ImageDraw.Draw(img)
    inset = max(1, size // 32)
    d.rounded_rectangle(
        (inset, inset, size - 1 - inset, size - 1 - inset),
        radius=max(2, size // 6),
        outline=BORDER + (255,),
        width=max(1, size // 48),
    )
    mask = rounded_mask(size, max(3, size // 5))
    out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    out.paste(img, (0, 0), mask)
    return out


def main():
    jobs = [
        ("favicon.png", 32, False),
        ("icon-192.png", 192, False),
        ("icon-512.png", 512, False),
        ("maskable-512.png", 512, True),
        ("apple-touch-icon.png", 180, False),
    ]
    for name, size, maskable in jobs:
        icon = make_icon(size, maskable)
        icon.save(OUT / name, optimize=True)
        print("wrote", (OUT / name).relative_to(ROOT), icon.size)


if __name__ == "__main__":
    main()
