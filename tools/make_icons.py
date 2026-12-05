"""Render the Ask The 8 app icons: a halftone-printed 8-ball.

Usage: python3 make_icons.py <out_dir>
Writes icon-192.png, icon-512.png (transparent, purpose "any"),
maskable-192.png, maskable-512.png (paper bleed, ball inside the safe zone),
apple-touch-icon.png (180, paper bleed), favicon-32.png and icon-preview.png.
"""
import sys, os
import numpy as np
from PIL import Image, ImageDraw, ImageFont

PAPER = np.array([0xfd, 0xfd, 0xfb], float) / 255
INK = np.array([0x12, 0x12, 0x12], float) / 255
FONT = "/usr/share/fonts/opentype/inter/InterDisplay-Black.otf"
SS = 4  # supersampling


def screen(xs, ys, cell, angle=45):
    a = np.deg2rad(angle)
    u = (xs * np.cos(a) + ys * np.sin(a)) / cell
    v = (-xs * np.sin(a) + ys * np.cos(a)) / cell
    # 0 at dot centres, 1 at the gaps: ink where coverage > threshold
    return 0.5 - 0.25 * (np.cos(2 * np.pi * u) + np.cos(2 * np.pi * v))


def glyph_mask(n, cx, cy, height):
    """Antialiased mask of a bold '8' centred at (cx, cy), cap height ~height."""
    img = Image.new("L", (n, n), 0)
    d = ImageDraw.Draw(img)
    font = ImageFont.truetype(FONT, int(height * 1.38))
    l, t, r, b = d.textbbox((0, 0), "8", font=font)
    d.text((cx - (l + r) / 2, cy - (t + b) / 2), "8", font=font, fill=255)
    return np.asarray(img, float) / 255


def render(size, ball_frac, bg, cells_across):
    """ball_frac: ball radius as a fraction of the canvas side.
    bg: None for transparent, else paper bleed."""
    n = size * SS
    ys, xs = np.mgrid[0:n, 0:n].astype(float) + 0.5
    cx = cy = n / 2
    R = ball_frac * n
    cy_ball = cy - R * 0.04  # nudge up to leave room for the shadow
    cell = 2 * R / cells_across
    t = screen(xs, ys, cell)

    ink = np.zeros((n, n))     # ink coverage after screening, 0..1
    alpha = np.zeros((n, n)) if bg is None else np.ones((n, n))

    # --- cast shadow: halftone ellipse under the ball
    sx = (xs - cx) / (R * 0.95)
    sy = (ys - (cy_ball + R * 0.93)) / (R * 0.16)
    sd = np.sqrt(sx ** 2 + sy ** 2)
    sh_cov = np.clip(1 - sd, 0, 1) ** 0.8 * 0.55
    sh_ink = (sh_cov > t).astype(float)
    ink = np.maximum(ink, sh_ink)
    if bg is None:
        alpha = np.maximum(alpha, sh_ink)

    # --- ball
    dx = (xs - cx) / R
    dy = (ys - cy_ball) / R
    r2 = dx ** 2 + dy ** 2
    inside = r2 < 1
    nz = np.sqrt(np.clip(1 - r2, 0, 1))
    L = np.array([-0.55, -0.65, 0.75]); L /= np.linalg.norm(L)
    ndl = np.clip(dx * L[0] + dy * L[1] + nz * L[2], 0, 1)
    # black ball: mostly ink, a soft screened sheen on the lit side
    cov = 1.0 - 0.60 * ndl ** 14
    ball_ink = (cov > t).astype(float)

    # smooth antialiased edge for the ball silhouette
    edge = np.clip((1 - np.sqrt(r2)) * R / (SS * 0.75), 0, 1)

    # --- white disc (window) facing the viewer, slightly up-left like the lit side
    dcx, dcy, dr = -0.10, -0.12, 0.47
    ddx = dx - dcx; ddy = dy - dcy
    dd = np.sqrt(ddx ** 2 + ddy ** 2)
    disc = np.clip((dr - dd) * R / (SS * 0.75), 0, 1)
    # light screened tone on the disc's shadow side
    disc_cov = np.clip(0.42 * (1 - ndl) ** 2.2 - 0.04, 0, 1)
    disc_ink = (disc_cov > t).astype(float)
    g = glyph_mask(n, cx + dcx * R, cy_ball + dcy * R + dr * R * 0.02, dr * R * 1.2)
    disc_ink = np.maximum(disc_ink, g)

    ball_layer = ball_ink * (1 - disc) + disc_ink * disc
    ink = ink * (1 - edge) + ball_layer * edge
    alpha = np.maximum(alpha, edge)

    rgb = PAPER[None, None, :] * (1 - ink[..., None]) + INK[None, None, :] * ink[..., None]
    if bg is None:
        # premultiplied downsample to avoid dark fringes
        rgba = np.dstack([rgb * alpha[..., None], alpha])
    else:
        rgba = np.dstack([rgb, alpha])
    img = Image.fromarray((rgba * 255).round().astype(np.uint8), "RGBA")
    img = img.resize((size, size), Image.Resampling.BOX)
    if bg is None:
        a = np.asarray(img, float) / 255
        al = a[..., 3:4]
        rgb = np.where(al > 0, a[..., :3] / np.maximum(al, 1e-6), 0)
        img = Image.fromarray((np.dstack([rgb, al]) * 255).round().astype(np.uint8), "RGBA")
    else:
        img = img.convert("RGB")
    return img


def main(out):
    os.makedirs(out, exist_ok=True)
    jobs = {
        # transparent "any" icons: ball nearly fills the square
        "icon-512.png": (512, 0.445, None, 30),
        "icon-192.png": (192, 0.445, None, 22),
        # maskable: Chrome/Android crops to as small as a circle of radius 40%.
        # Ball + shadow reach about 0.39 from centre, inside 0.40.
        "maskable-512.png": (512, 0.35, "paper", 26),
        "maskable-192.png": (192, 0.35, "paper", 20),
        # iOS fills transparency with black, so give it paper; iOS rounds ~22%.
        "apple-touch-icon.png": (180, 0.39, "paper", 20),
        "favicon-32.png": (32, 0.47, None, 9),
    }
    for name, (s, f, bg, cells) in jobs.items():
        render(s, f, bg, cells).save(os.path.join(out, name), optimize=True)
        print("wrote", name)


if __name__ == "__main__":
    main(sys.argv[1])
