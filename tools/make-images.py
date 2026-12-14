"""Regenerate the app icons and the link-preview image.

Run from the repo root:  python3 tools/make-images.py
Needs Pillow (pip install pillow). Not needed to run the app.
"""
from PIL import Image, ImageDraw, ImageFont

TEAL = (15, 118, 110)
WHITE = (255, 255, 255)
MINT = (204, 251, 241)


def draw_mark(d, ox, oy, size, fg=WHITE, bg=TEAL):
    """House with a check mark, drawn on a 512 grid scaled to `size`."""
    s = size / 512

    def p(x, y):
        return (ox + x * s, oy + y * s)

    d.polygon([p(108, 252), p(256, 124), p(404, 252)], fill=fg)
    d.rectangle([p(150, 236), p(362, 392)], fill=fg)
    w = max(2, round(30 * s))
    pts = [p(196, 312), p(240, 354), p(320, 272)]
    d.line(pts, fill=bg, width=w, joint="curve")
    r = w / 2
    for x, y in (pts[0], pts[-1]):
        d.ellipse([x - r, y - r, x + r, y + r], fill=bg)


def icon(size, path):
    big = size * 4  # draw large, then shrink for smooth edges
    img = Image.new("RGB", (big, big), TEAL)
    draw_mark(ImageDraw.Draw(img), 0, 0, big)
    img.resize((size, size), Image.LANCZOS).save(path, optimize=True)


def font(bold, px):
    name = "DejaVuSans-Bold.ttf" if bold else "DejaVuSans.ttf"
    try:
        return ImageFont.truetype("/usr/share/fonts/truetype/dejavu/" + name, px)
    except OSError:
        return ImageFont.load_default()


def og_image(path):
    W, H = 1200, 630
    img = Image.new("RGB", (W, H), TEAL)
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([80, 165, 380, 465], radius=56, fill=(13, 98, 92))
    draw_mark(d, 80, 165, 300)
    x = 430
    d.text((x, 150), "Move-Out", font=font(True, 76), fill=WHITE)
    d.text((x, 240), "Clean Checklist", font=font(True, 76), fill=WHITE)
    sub = font(False, 34)
    d.text((x, 360), "The room-by-room list landlords check,", font=sub, fill=MINT)
    d.text((x, 405), "with date-stamped photo proof.", font=sub, fill=MINT)
    d.text((x, 490), "Free  ·  No sign-up  ·  Works offline", font=font(False, 28), fill=WHITE)
    img.save(path, optimize=True)


if __name__ == "__main__":
    icon(192, "icons/icon-192.png")
    icon(512, "icons/icon-512.png")
    icon(180, "icons/apple-touch-icon.png")
    og_image("og-image.png")
    print("done")
