"""Render a high-craft, seamless 10s hero video for CodeSentra AI.

Uses Pillow + NumPy + imageio-ffmpeg (H.264 yuv420p, +faststart) with real
Geist & Geist Mono fonts, micro-dithered dark-blue + warm-orange lighting,
rotating orbital HUD rings, cubic Bezier circuit paths with comet pulses,
and glassmorphic node cards spanning the right canvas (keeping the left area
clean for the Roboto hero message card).
"""

from __future__ import annotations

import math
import subprocess
from pathlib import Path

import imageio_ffmpeg
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[1]
FONTS_DIR = ROOT / "frontend" / "node_modules" / "geist" / "dist" / "fonts"
OUT_MP4 = ROOT / "frontend" / "public" / "hero-cinematic-4k.mp4"
OUT_POSTER = ROOT / "frontend" / "src" / "assets" / "landing" / "ai-core-frame.webp"
PREVIEW_PNG = Path(__file__).resolve().parent / "hero_preview_frame.png"
PREVIEW_MID_PNG = Path(__file__).resolve().parent / "hero_preview_mid.png"

W, H = 1920, 1080
FPS = 30
DURATION = 10
FRAMES = FPS * DURATION

# Palette — electric royal blue + tasteful warm orange + emerald selected tests
BLUE = (59, 130, 246)       # #3B82F6
SKY = (56, 189, 248)        # #38BDF8
ROYAL = (37, 99, 235)       # #2563EB
ORANGE = (249, 115, 22)     # #F97316
ORANGE_LT = (251, 146, 60)  # #FB923C
AMBER = (245, 158, 11)      # #F59E0B
GREEN = (34, 197, 94)       # #22C55E
WHITE = (248, 250, 252)


def load_font(rel: str, size: int) -> ImageFont.FreeTypeFont:
    p = FONTS_DIR / rel
    if p.exists():
        return ImageFont.truetype(str(p), size)
    return ImageFont.truetype("C:/Windows/Fonts/consola.ttf", size)


F_MONO_13 = load_font("geist-mono/GeistMono-Medium.ttf", 13)
F_MONO_14 = load_font("geist-mono/GeistMono-Medium.ttf", 14)
F_MONO_15 = load_font("geist-mono/GeistMono-SemiBold.ttf", 15)
F_MONO_16 = load_font("geist-mono/GeistMono-SemiBold.ttf", 16)
F_UI_12 = load_font("geist-sans/Geist-SemiBold.ttf", 12)
F_UI_14 = load_font("geist-sans/Geist-Medium.ttf", 14)
F_UI_17 = load_font("geist-sans/Geist-SemiBold.ttf", 17)
F_UI_18 = load_font("geist-sans/Geist-SemiBold.ttf", 18)


# Graph topology positioned cleanly on center-right (x=660..1860), keeping
# left x=0..630 open and uncluttered for the Roboto hero message card.
NODES = {
    "auth": {
        "x": 700, "y": 468, "w": 262, "h": 106,
        "title": "auth_service.py",
        "sub": "Modified source · 3 hunks",
        "tag": "0-HOP",
        "accent": BLUE,
        "accent2": SKY,
        "fill_top": (20, 44, 92),
        "fill_bot": (11, 22, 48),
    },
    "gateway": {
        "x": 1114, "y": 212, "w": 292, "h": 92,
        "title": "PAYMENT_GATEWAY",
        "sub": "Direct caller · Auth guard",
        "tag": "1-HOP",
        "accent": SKY,
        "accent2": BLUE,
        "fill_top": (16, 39, 76),
        "fill_bot": (10, 21, 44),
    },
    "userdb": {
        "x": 1114, "y": 475, "w": 292, "h": 94,
        "title": "USER_DB",
        "sub": "Schema risk · Session store",
        "tag": "RISK",
        "accent": ORANGE,
        "accent2": ORANGE_LT,
        "fill_top": (58, 28, 14),
        "fill_bot": (26, 14, 9),
    },
    "cache": {
        "x": 1114, "y": 738, "w": 292, "h": 92,
        "title": "SESSION_CACHE",
        "sub": "Token TTL · Invalidation",
        "tag": "1-HOP",
        "accent": BLUE,
        "accent2": SKY,
        "fill_top": (16, 36, 72),
        "fill_bot": (10, 20, 42),
    },
    "billing": {
        "x": 1546, "y": 324, "w": 284, "h": 90,
        "title": "BILLING_API",
        "sub": "Downstream · Charge flow",
        "tag": "2-HOP",
        "accent": ORANGE_LT,
        "accent2": AMBER,
        "fill_top": (52, 28, 14),
        "fill_bot": (24, 14, 9),
    },
    "checkout": {
        "x": 1546, "y": 546, "w": 284, "h": 90,
        "title": "CHECKOUT_API",
        "sub": "Downstream · Order lock",
        "tag": "2-HOP",
        "accent": SKY,
        "accent2": BLUE,
        "fill_top": (16, 36, 72),
        "fill_bot": (10, 20, 42),
    },
    "test1": {
        "x": 1546, "y": 146, "w": 284, "h": 84,
        "title": "test_auth_lock.py",
        "sub": "Selected · Direct import",
        "tag": "TEST",
        "accent": GREEN,
        "accent2": (110, 231, 183),
        "fill_top": (14, 48, 36),
        "fill_bot": (9, 25, 21),
    },
    "test2": {
        "x": 1546, "y": 738, "w": 284, "h": 84,
        "title": "test_checkout.py",
        "sub": "Selected · 2-hop impact",
        "tag": "TEST",
        "accent": GREEN,
        "accent2": (110, 231, 183),
        "fill_top": (14, 48, 36),
        "fill_bot": (9, 25, 21),
    },
    "test3": {
        "x": 1114, "y": 896, "w": 292, "h": 82,
        "title": "test_session_db.py",
        "sub": "Selected · Risk match",
        "tag": "TEST",
        "accent": GREEN,
        "accent2": (110, 231, 183),
        "fill_top": (14, 48, 36),
        "fill_bot": (9, 25, 21),
    },
}

# Subtle background satellite dots giving atmospheric constellation depth
SATELLITES = [
    (660, 260), (770, 195), (955, 240), (1030, 345), (1020, 650),
    (835, 795), (980, 865), (1440, 165), (1475, 455), (1460, 690),
    (1845, 250), (1865, 495), (1845, 690), (1685, 920), (1840, 880),
]

SATELLITE_EDGES = [
    (0, 1), (1, 2), (2, 3), (3, 4), (4, 5), (5, 6),
    (7, 8), (8, 9), (10, 11), (11, 12), (12, 14), (13, 14),
]

# Directed cubic Bezier edges: (from_key, to_key, color, phase, cycles, curvature_y)
EDGES = [
    ("auth", "gateway", SKY, 0.00, 2, -26),
    ("auth", "userdb", ORANGE, 0.14, 2, 0),
    ("auth", "cache", BLUE, 0.30, 2, 24),
    ("gateway", "test1", GREEN, 0.42, 2, -14),
    ("gateway", "billing", ORANGE_LT, 0.55, 2, 18),
    ("userdb", "billing", ORANGE, 0.22, 2, -16),
    ("userdb", "checkout", ORANGE_LT, 0.68, 2, 18),
    ("cache", "checkout", SKY, 0.48, 2, -16),
    ("cache", "test3", GREEN, 0.60, 2, 0),
    ("checkout", "test2", GREEN, 0.78, 2, 0),
]


def edge_points(a_key: str, b_key: str, curve_y: float = 0.0, steps: int = 96) -> list[tuple[float, float]]:
    a, b = NODES[a_key], NODES[b_key]
    if a_key == "cache" and b_key == "test3":
        # Vertical downward curve from cache bottom to test3 top
        p0 = (a["x"] + a["w"] * 0.5, a["y"] + a["h"])
        p3 = (b["x"] + b["w"] * 0.5, b["y"])
        p1 = (p0[0], (p0[1] + p3[1]) * 0.5)
        p2 = (p3[0], (p0[1] + p3[1]) * 0.5)
    elif a_key == "checkout" and b_key == "test2":
        p0 = (a["x"] + a["w"] * 0.5, a["y"] + a["h"])
        p3 = (b["x"] + b["w"] * 0.5, b["y"])
        p1 = (p0[0] + 14, (p0[1] + p3[1]) * 0.5)
        p2 = (p3[0] + 14, (p0[1] + p3[1]) * 0.5)
    else:
        p0 = (a["x"] + a["w"], a["y"] + a["h"] * 0.5)
        p3 = (b["x"], b["y"] + b["h"] * 0.5)
        dx = (p3[0] - p0[0]) * 0.48
        p1 = (p0[0] + dx, p0[1] + curve_y)
        p2 = (p3[0] - dx, p3[1] - curve_y * 0.5)

    pts: list[tuple[float, float]] = []
    for i in range(steps + 1):
        u = i / steps
        inv = 1.0 - u
        x = (inv ** 3) * p0[0] + 3 * (inv ** 2) * u * p1[0] + 3 * inv * (u ** 2) * p2[0] + (u ** 3) * p3[0]
        y = (inv ** 3) * p0[1] + 3 * (inv ** 2) * u * p1[1] + 3 * inv * (u ** 2) * p2[1] + (u ** 3) * p3[1]
        pts.append((x, y))
    return pts


EDGE_CURVES = [edge_points(a, b, cy, 96) for a, b, _, _, _, cy in EDGES]


def make_background() -> Image.Image:
    """Create a rich, band-free obsidian-navy + royal-blue + sunset-orange studio backdrop."""
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    nx = xx / W
    ny = yy / H

    # Deep studio obsidian-navy vertical gradient (#040914 -> #08152e -> #040812)
    mid = np.sin(ny * math.pi)
    r = 4.0 + 5.0 * mid
    g = 9.0 + 11.0 * mid
    b = 20.0 + 26.0 * mid

    # 1. Strong electric royal-blue nebula centered behind auth_service.py / graph core
    d_blue = ((nx - 0.50) ** 2) / 0.085 + ((ny - 0.49) ** 2) / 0.21
    g_blue = np.exp(-d_blue * 1.45)
    r += g_blue * 18.0
    g += g_blue * 72.0
    b += g_blue * 185.0

    # 2. Secondary cyan-sky highlight over gateway / upper right
    d_sky = ((nx - 0.67) ** 2) / 0.065 + ((ny - 0.24) ** 2) / 0.14
    g_sky = np.exp(-d_sky * 1.8)
    r += g_sky * 14.0
    g += g_sky * 74.0
    b += g_sky * 135.0

    # 3. Warm sunset-orange nebula blooming around USER_DB & BILLING_API
    d_org = ((nx - 0.72) ** 2) / 0.055 + ((ny - 0.44) ** 2) / 0.13
    g_org = np.exp(-d_org * 1.65)
    r += g_org * 148.0
    g += g_org * 54.0
    b += g_org * 12.0

    # 4. Subtle warm orange horizon rim peeking behind bottom-left card area
    d_rim = ((nx - 0.14) ** 2) / 0.095 + ((ny - 0.88) ** 2) / 0.14
    g_rim = np.exp(-d_rim * 1.9)
    r += g_rim * 72.0
    g += g_rim * 28.0
    b += g_rim * 8.0

    # 5. Subtle emerald glow beneath selected regression tests
    d_grn = ((nx - 0.79) ** 2) / 0.07 + ((ny - 0.82) ** 2) / 0.11
    g_grn = np.exp(-d_grn * 2.0)
    r += g_grn * 8.0
    g += g_grn * 62.0
    b += g_grn * 42.0

    # 6. Soft dark vignette on far left (keeps Roboto hero message card super legible)
    left_scrim = np.clip((0.36 - nx) / 0.36, 0.0, 1.0) ** 1.6
    r *= (1.0 - 0.48 * left_scrim)
    g *= (1.0 - 0.46 * left_scrim)
    b *= (1.0 - 0.38 * left_scrim)

    # 7. Crisp micro-dither (eliminates 8-bit dark gradient banding completely!)
    rng = np.random.default_rng(7)
    dither = (rng.random((H, W, 1), dtype=np.float32) - rng.random((H, W, 1), dtype=np.float32)) * 1.35
    rgb = np.stack([r, g, b], axis=-1) + dither
    arr = np.clip(rgb, 0, 255).astype(np.uint8)
    img = Image.fromarray(arr, mode="RGB").convert("RGBA")

    # Dual-scale architectural blueprint grid with '+' crosshair ticks
    grid = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gd = ImageDraw.Draw(grid)
    for x in range(0, W, 32):
        alpha = 18 if x % 128 == 0 else 7
        gd.line([(x, 0), (x, H)], fill=(148, 179, 232, alpha), width=1)
    for y in range(0, H, 32):
        alpha = 18 if y % 128 == 0 else 7
        gd.line([(0, y), (W, y)], fill=(148, 179, 232, alpha), width=1)

    for x in range(0, W, 128):
        for y in range(0, H, 128):
            col = (251, 146, 60, 46) if (x > 1050 and 240 <= y <= 660) else (125, 178, 255, 42)
            gd.line([(x - 4, y), (x + 4, y)], fill=col, width=1)
            gd.line([(x, y - 4), (x, y + 4)], fill=col, width=1)

    # Subtle diagonal ambient grid mask so far edges stay calm
    return Image.alpha_composite(img, grid)


def make_glass_card(n: dict) -> tuple[Image.Image, int]:
    """Render one crisp 2x-supersampled glassmorphic node card with drop shadow."""
    pad = 22
    cw = n["w"] + pad * 2
    ch = n["h"] + pad * 2
    s = 2
    sw, sh = cw * s, ch * s
    x1, y1 = pad * s, pad * s
    x2, y2 = (pad + n["w"]) * s, (pad + n["h"]) * s
    ac = n["accent"]
    ac2 = n["accent2"]

    # Ambient drop shadow + colored aura
    shadow = Image.new("RGBA", (sw, sh), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    sd.rounded_rectangle((x1, y1 + 8 * s, x2, y2 + 12 * s), radius=14 * s, fill=(0, 0, 0, 145))
    sd.rounded_rectangle((x1 - 2 * s, y1 - 2 * s, x2 + 2 * s, y2 + 2 * s), radius=15 * s, outline=(*ac, 85), width=4 * s)
    shadow = shadow.filter(ImageFilter.GaussianBlur(radius=9 * s))

    # Vertical gradient glass fill
    body_mask = Image.new("L", (sw, sh), 0)
    ImageDraw.Draw(body_mask).rounded_rectangle((x1, y1, x2, y2), radius=13 * s, fill=255)
    grad_arr = np.zeros((sh, sw, 4), dtype=np.uint8)
    for row in range(y1, y2):
        frac = (row - y1) / max(1, (y2 - y1 - 1))
        for ch_i in range(3):
            grad_arr[row, x1:x2, ch_i] = int(n["fill_top"][ch_i] * (1 - frac) + n["fill_bot"][ch_i] * frac)
        grad_arr[row, x1:x2, 3] = 244
    body = Image.fromarray(grad_arr, mode="RGBA")
    glass = Image.new("RGBA", (sw, sh), (0, 0, 0, 0))
    glass.paste(body, (0, 0), body_mask)

    gd = ImageDraw.Draw(glass)
    # Subtle top glass sheen highlight bar
    gd.line([(x1 + 16 * s, y1 + 1.5 * s), (x2 - 16 * s, y1 + 1.5 * s)], fill=(*ac2, 165), width=2 * s)
    # Outer crisp border
    gd.rounded_rectangle((x1, y1, x2, y2), radius=13 * s, fill=None, outline=(*ac, 235), width=2 * s)
    # Left colored accent rail inside the card
    gd.rounded_rectangle((x1 + 8 * s, y1 + 16 * s, x1 + 12 * s, y2 - 16 * s), radius=2 * s, fill=(*ac, 240))

    # Downsample to 1x with Lanczos so curves are razor-smooth
    card = Image.alpha_composite(shadow, glass).resize((cw, ch), Image.Resampling.LANCZOS)

    # Render crisp 1x typography directly (sharp pixel grid, never blurry)
    td = ImageDraw.Draw(card)
    ox, oy = pad, pad
    # Status dot
    td.ellipse((ox + 22, oy + 24, ox + 32, oy + 34), fill=ac)
    td.ellipse((ox + 20, oy + 22, ox + 34, oy + 36), outline=(*ac2, 110), width=1)

    # Tag pill top-right — high-contrast dark inner fill so text pops on orange/blue/green
    tag_text = n["tag"]
    bbox = td.textbbox((0, 0), tag_text, font=F_UI_12)
    tw = bbox[2] - bbox[0]
    px2 = ox + n["w"] - 14
    px1 = px2 - tw - 16
    pill_text_col = (254, 215, 170, 255) if tag_text == "RISK" else (*ac2, 255)
    td.rounded_rectangle((px1, oy + 18, px2, oy + 38), radius=10, fill=(8, 13, 24, 215), outline=(*ac, 185), width=1)
    td.text((px1 + 8, oy + 20), tag_text, font=F_UI_12, fill=pill_text_col)

    # Title & subtitle — size dynamically so long labels never touch the tag pill
    title_font = F_MONO_14 if len(n["title"]) >= 15 else F_UI_17
    title_y = oy + 20 if title_font == F_MONO_14 else oy + 18
    td.text((ox + 42, title_y), n["title"], font=title_font, fill=(248, 250, 252, 255))
    td.text((ox + 22, oy + n["h"] - 34), n["sub"], font=F_MONO_13, fill=(196, 214, 238, 248))

    return card, pad


def build_static_layers(base: Image.Image) -> tuple[Image.Image, Image.Image]:
    """Compose static constellations, Bezier edges, header pills, and glass node cards."""
    decor = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    dd = ImageDraw.Draw(decor)

    # Background satellite constellation
    for i, j in SATELLITE_EDGES:
        p1, p2 = SATELLITES[i], SATELLITES[j]
        dd.line([p1, p2], fill=(125, 178, 255, 22), width=1)
    for sx, sy in SATELLITES:
        col = ORANGE_LT if (sx > 1050 and 240 <= sy <= 620) else SKY
        dd.ellipse((sx - 3, sy - 3, sx + 3, sy + 3), fill=(*col, 95))
        dd.ellipse((sx - 1, sy - 1, sx + 1, sy + 1), fill=(255, 255, 255, 175))

    # Static concentric radar tick circles around auth_service.py
    cx = NODES["auth"]["x"] + NODES["auth"]["w"] * 0.5
    cy = NODES["auth"]["y"] + NODES["auth"]["h"] * 0.5
    for r, col, a in ((175, BLUE, 42), (305, ORANGE_LT, 26), (455, SKY, 24)):
        dd.ellipse((cx - r, cy - r, cx + r, cy + r), outline=(*col, a), width=1)
    # Fine radial degree ticks on radius 305
    for deg in range(0, 360, 12):
        ang = math.radians(deg)
        inner = 299 if deg % 36 == 0 else 302
        outer = 311 if deg % 36 == 0 else 308
        col = (251, 146, 60, 82) if deg % 36 == 0 else (147, 197, 253, 44)
        dd.line(
            [
                (cx + math.cos(ang) * inner, cy + math.sin(ang) * inner),
                (cx + math.cos(ang) * outer, cy + math.sin(ang) * outer),
            ],
            fill=col,
            width=1,
        )

    # Soft blurred glow layer for Bezier circuit paths + crisp core lines
    edge_glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    egd = ImageDraw.Draw(edge_glow)
    edge_core = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ecd = ImageDraw.Draw(edge_core)
    for pts, (_, _, col, _, _, _) in zip(EDGE_CURVES, EDGES):
        egd.line(pts, fill=(*col, 95), width=6, joint="curve")
        ecd.line(pts, fill=(*col, 165), width=2, joint="curve")
    edge_glow = edge_glow.filter(ImageFilter.GaussianBlur(radius=4))
    decor = Image.alpha_composite(decor, edge_glow)
    decor = Image.alpha_composite(decor, edge_core)

    # Top HUD strip above the graph (tight balanced pill width — zero trailing dead space)
    dd = ImageDraw.Draw(decor)
    pill_x1, pill_y1, pill_x2, pill_y2 = 700, 62, 1206, 108
    dd.rounded_rectangle((pill_x1, pill_y1, pill_x2, pill_y2), radius=23, fill=(8, 17, 36, 236), outline=(249, 115, 22, 175), width=1)
    # Left orange live indicator dot
    dd.ellipse((pill_x1 + 18, pill_y1 + 16, pill_x1 + 30, pill_y1 + 28), fill=(*ORANGE, 75))
    dd.ellipse((pill_x1 + 21, pill_y1 + 19, pill_x1 + 27, pill_y1 + 25), fill=ORANGE_LT)
    dd.text((pill_x1 + 40, pill_y1 + 14), "RISK: HIGH", font=F_MONO_14, fill=(253, 186, 116, 255))
    dd.line([(pill_x1 + 146, pill_y1 + 12), (pill_x1 + 146, pill_y2 - 12)], fill=(148, 179, 232, 70), width=1)
    dd.text((pill_x1 + 166, pill_y1 + 14), "3 TESTS MATCHED", font=F_MONO_14, fill=(134, 239, 172, 255))
    dd.line([(pill_x1 + 324, pill_y1 + 12), (pill_x1 + 324, pill_y2 - 12)], fill=(148, 179, 232, 70), width=1)
    dd.text((pill_x1 + 344, pill_y1 + 14), "AUTO-FIX READY", font=F_MONO_14, fill=(147, 197, 253, 255))

    # Secondary sub-label aligned with graph
    dd.text((704, 128), "IMPACT TRACE  ·  LIVE DEPENDENCY PROPAGATION", font=F_MONO_13, fill=(148, 183, 232, 215))

    # Composite static backdrop + edges
    static_bg = Image.alpha_composite(base, decor)

    # Composite all 9 glassmorphic node cards onto a single transparent layer
    node_layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    for n in NODES.values():
        card, pad = make_glass_card(n)
        node_layer.alpha_composite(card, (n["x"] - pad, n["y"] - pad))

    return static_bg, node_layer


def draw_dashed_arc(
    draw: ImageDraw.ImageDraw,
    cx: float,
    cy: float,
    radius: float,
    color: tuple[int, int, int, int],
    width: int,
    segments: int,
    duty: float,
    angle_offset: float,
) -> None:
    bbox = (cx - radius, cy - radius, cx + radius, cy + radius)
    step = 360.0 / segments
    span = step * duty
    for i in range(segments):
        start = angle_offset + i * step
        draw.arc(bbox, start=start, end=start + span, fill=color, width=width)


def render_frame(static_bg: Image.Image, node_layer: Image.Image, f_idx: int) -> np.ndarray:
    t = f_idx / FRAMES  # Seamless periodic [0, 1)
    fx = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    fd = ImageDraw.Draw(fx)

    # 1. Soft feathered volumetric light rays sweeping smoothly (no hard edges)
    sweep_x = int(760 + math.sin(t * 2 * math.pi) * 320 + math.cos(t * 4 * math.pi) * 40)
    for half_w, alpha in ((220, 4), (130, 5), (65, 6)):
        fd.polygon(
            [(sweep_x - half_w, 0), (sweep_x + half_w, 0), (sweep_x - 220 + half_w, H), (sweep_x - 220 - half_w, H)],
            fill=(249, 115, 22, alpha),
        )
    sweep_bx = int(1240 - math.sin(t * 2 * math.pi) * 280)
    for half_w, alpha in ((240, 4), (140, 5), (70, 6)):
        fd.polygon(
            [(sweep_bx - half_w, 0), (sweep_bx + half_w, 0), (sweep_bx - 220 + half_w, H), (sweep_bx - 220 - half_w, H)],
            fill=(56, 189, 248, alpha),
        )

    # 2. Rotating orbital HUD arcs centered behind auth_service.py
    cx = NODES["auth"]["x"] + NODES["auth"]["w"] * 0.5
    cy = NODES["auth"]["y"] + NODES["auth"]["h"] * 0.5
    draw_dashed_arc(fd, cx, cy, 146, (*SKY, 110), 2, 12, 0.48, t * 360.0)
    draw_dashed_arc(fd, cx, cy, 244, (*ORANGE, 95), 2, 6, 0.34, -t * 360.0)
    draw_dashed_arc(fd, cx, cy, 386, (*BLUE, 68), 1, 18, 0.52, t * 180.0 * 2.0)

    # 3. Dual expanding sonar ripples (electric blue + warm orange!)
    for k in range(2):
        u = (t + k * 0.5) % 1.0
        rad = 86 + u * 380
        alpha = int(((1.0 - u) ** 1.35) * 95)
        col = ORANGE_LT if k == 1 else SKY
        fd.ellipse((cx - rad, cy - rad, cx + rad, cy + rad), outline=(*col, alpha), width=2)

    # 4. Luminous comet-tail pulses streaming along cubic Bezier edges
    for pts, (_, _, col, phase, cycles, _) in zip(EDGE_CURVES, EDGES):
        npts = len(pts) - 1
        for k in range(2):
            u = (t * cycles + phase + k * 0.5) % 1.0
            head_idx = int(u * npts)
            # Trailing comet glow dots
            for tail in range(11, -1, -1):
                idx = head_idx - tail * 2
                if idx < 0:
                    continue
                px, py = pts[idx]
                fade = (1.0 - tail / 12.0) ** 1.4
                r_outer = 2.5 + fade * 10.0
                fd.ellipse((px - r_outer, py - r_outer, px + r_outer, py + r_outer), fill=(*col, int(fade * 105)))
            hx, hy = pts[head_idx]
            fd.ellipse((hx - 14, hy - 14, hx + 14, hy + 14), fill=(*col, 72))
            fd.ellipse((hx - 5, hy - 5, hx + 5, hy + 5), fill=(255, 255, 255, 245))

    # 5. Two-layer parallax drifting blue & warm-orange ambient motes
    for idx in range(36):
        ang = t * 2 * math.pi + idx * 0.77
        mx = 80 + (idx * 139) % 1760 + math.sin(ang) * (14 + (idx % 3) * 8)
        my = 70 + (idx * 211) % 940 + math.cos(ang * 1.0) * (10 + (idx % 2) * 8)
        twinkle = 0.45 + 0.55 * math.sin(t * 2 * math.pi * (1 + idx % 2) + idx)
        if idx % 3 == 0:
            mcol = ORANGE_LT
            rad = 2.5 + (idx % 2) * 1.4
        elif idx % 3 == 1:
            mcol = SKY
            rad = 2.2 + (idx % 2) * 1.2
        else:
            mcol = (255, 255, 255)
            rad = 1.6
        fd.ellipse((mx - rad * 2.2, my - rad * 2.2, mx + rad * 2.2, my + rad * 2.2), fill=(*mcol, int(28 * twinkle)))
        fd.ellipse((mx - rad, my - rad, mx + rad, my + rad), fill=(*mcol, int(115 * twinkle)))

    # Composite fx UNDER opaque glass node cards so text is always razor sharp
    frame = Image.alpha_composite(static_bg, fx)
    frame = Image.alpha_composite(frame, node_layer)

    # 6. Sequential active node illumination halo (moves cleanly across blue -> orange -> green)
    ring_layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    rd = ImageDraw.Draw(ring_layer)
    order = ["auth", "userdb", "gateway", "billing", "checkout", "cache", "test1", "test2", "test3"]
    pos = t * len(order)
    for offset in (0, 1):
        idx = int(pos + offset) % len(order)
        if offset == 0:
            strength = math.sin((pos % 1.0) * math.pi)
        else:
            strength = 0.18 * (1.0 - math.sin((pos % 1.0) * math.pi))
        if strength <= 0.03:
            continue
        n = NODES[order[idx]]
        ac = n["accent"]
        spread = int(4 + 5 * strength)
        rd.rounded_rectangle(
            (n["x"] - spread, n["y"] - spread, n["x"] + n["w"] + spread, n["y"] + n["h"] + spread),
            radius=16,
            fill=None,
            outline=(*ac, int(55 + 165 * strength)),
            width=3,
        )

    # Subtle live pulse ring on top HUD orange dot
    hud_p = 0.5 + 0.5 * math.sin(t * 2 * math.pi * 2)
    rd.ellipse((715 - 5 * hud_p, 77 - 5 * hud_p, 733 + 5 * hud_p, 95 + 5 * hud_p), outline=(*ORANGE_LT, int(125 * (1 - hud_p * 0.5))), width=2)

    frame = Image.alpha_composite(frame, ring_layer).convert("RGB")
    return np.array(frame, dtype=np.uint8)


def main() -> None:
    print("Building dithered royal-blue + sunset-orange backdrop and glass cards...")
    base = make_background()
    static_bg, node_layer = build_static_layers(base)

    # Save crisp poster + two preview frames for visual verification
    poster_img = Image.fromarray(render_frame(static_bg, node_layer, 52), mode="RGB")
    OUT_POSTER.parent.mkdir(parents=True, exist_ok=True)
    poster_img.save(OUT_POSTER, format="WEBP", quality=92)
    poster_img.save(PREVIEW_PNG, format="PNG")
    mid_img = Image.fromarray(render_frame(static_bg, node_layer, 175), mode="RGB")
    mid_img.save(PREVIEW_MID_PNG, format="PNG")
    print(f"Saved poster -> {OUT_POSTER}")

    ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    cmd = [
        ffmpeg,
        "-y",
        "-f", "rawvideo",
        "-vcodec", "rawvideo",
        "-s", f"{W}x{H}",
        "-pix_fmt", "rgb24",
        "-r", str(FPS),
        "-i", "-",
        "-an",
        "-c:v", "libx264",
        "-preset", "medium",
        "-crf", "19",
        "-pix_fmt", "yuv420p",
        "-movflags", "+faststart",
        str(OUT_MP4),
    ]
    print(f"Encoding {FRAMES} frames at {W}x{H} {FPS}fps H.264 -> {OUT_MP4}")
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE, stderr=subprocess.PIPE)
    assert proc.stdin is not None
    for i in range(FRAMES):
        arr = render_frame(static_bg, node_layer, i)
        proc.stdin.write(arr.tobytes())
        if (i + 1) % 75 == 0:
            print(f"  rendered {i + 1}/{FRAMES} frames...")
    proc.stdin.close()
    stderr = proc.stderr.read().decode("utf-8", errors="ignore") if proc.stderr else ""
    code = proc.wait()
    if code != 0:
        raise RuntimeError(f"ffmpeg failed ({code}):\n{stderr[-800:]}")
    size_mb = OUT_MP4.stat().st_size / (1024 * 1024)
    print(f"DONE: {OUT_MP4} ({size_mb:.2f} MB)")


if __name__ == "__main__":
    main()
