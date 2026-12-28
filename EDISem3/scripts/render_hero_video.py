"""Render a crystal-clear, seamless 10s hero video for CodeSentra AI.

Uses Pillow + NumPy + imageio-ffmpeg (H.264 yuv420p, +faststart) with real
Geist & Geist Mono fonts so every single character in the code diff and
dependency graph is razor-sharp with zero garbled AI text.
"""

from __future__ import annotations

import math
import subprocess
from pathlib import Path

import imageio_ffmpeg
import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
FONTS_DIR = ROOT / "frontend" / "node_modules" / "geist" / "dist" / "fonts"
OUT_MP4 = ROOT / "frontend" / "public" / "hero-cinematic-4k.mp4"
OUT_POSTER = ROOT / "frontend" / "src" / "assets" / "landing" / "ai-core-frame.webp"
PREVIEW_PNG = Path(__file__).resolve().parent / "hero_preview_frame.png"

# Crisp 1920x1080 Full HD (razor sharp on desktop/retina while keeping fast web streaming)
W, H = 1920, 1080
FPS = 30
DURATION = 10
FRAMES = FPS * DURATION


def load_font(rel: str, size: int) -> ImageFont.FreeTypeFont:
    p = FONTS_DIR / rel
    if p.exists():
        return ImageFont.truetype(str(p), size)
    return ImageFont.truetype("C:/Windows/Fonts/consola.ttf", size)


F_MONO = load_font("geist-mono/GeistMono-Regular.ttf", 22)
F_MONO_B = load_font("geist-mono/GeistMono-SemiBold.ttf", 22)
F_MONO_SM = load_font("geist-mono/GeistMono-Regular.ttf", 18)
F_MONO_XS = load_font("geist-mono/GeistMono-Medium.ttf", 15)
F_UI = load_font("geist-sans/Geist-Regular.ttf", 18)
F_UI_B = load_font("geist-sans/Geist-SemiBold.ttf", 20)
F_UI_SM = load_font("geist-sans/Geist-Medium.ttf", 16)


def make_background() -> Image.Image:
    """Create a deep cool-slate/blue studio backdrop with crisp subtle grid."""
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    nx = xx / W
    ny = yy / H

    # Base vertical slate gradient (#070e1c -> #0b162c -> #060b16)
    r = 7 + 7 * np.sin(ny * math.pi)
    g = 14 + 14 * np.sin(ny * math.pi)
    b = 29 + 26 * np.sin(ny * math.pi)

    # Ambient royal blue glow centered behind the live graph
    d1 = ((nx - 0.64) ** 2) / 0.18 + ((ny - 0.45) ** 2) / 0.24
    glow1 = np.exp(-d1 * 2.0)
    r += glow1 * 20
    g += glow1 * 68
    b += glow1 * 165

    # Secondary soft cyan/blue glow drifting left-center
    d2 = ((nx - 0.34) ** 2) / 0.14 + ((ny - 0.42) ** 2) / 0.22
    glow2 = np.exp(-d2 * 2.6)
    r += glow2 * 10
    g += glow2 * 42
    b += glow2 * 96

    # Soft green glow bottom-right near selected test nodes
    d3 = ((nx - 0.74) ** 2) / 0.12 + ((ny - 0.74) ** 2) / 0.15
    glow3 = np.exp(-d3 * 2.8)
    r += glow3 * 8
    g += glow3 * 48
    b += glow3 * 44

    arr = np.stack([np.clip(r, 0, 255), np.clip(g, 0, 255), np.clip(b, 0, 255)], axis=-1).astype(np.uint8)
    img = Image.fromarray(arr, mode="RGB").convert("RGBA")

    grid = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gd = ImageDraw.Draw(grid)
    step = 64
    for x in range(0, W, step):
        gd.line([(x, 0), (x, H)], fill=(148, 179, 232, 16), width=1)
    for y in range(0, H, step):
        gd.line([(0, y), (W, y)], fill=(148, 179, 232, 16), width=1)
    return Image.alpha_composite(img, grid)


# Real, accurate Python diff lines: (old_no, new_no, kind, tokens[(text, color)])
DIFF_LINES = [
    ("", "", "hdr", [("@@ -41,6 +41,8 @@ def verify_session(user, token):", "#7aa2f7")]),
    ("41", "41", "ctx", [("    session = ", "#e2e8f0"), ("store", "#93c5fd"), (".get(token)", "#e2e8f0")]),
    ("42", "", "del", [("    if not ", "#fca5a5"), ("user.is_active", "#fecaca"), (":", "#fca5a5")]),
    ("43", "", "del", [("        raise ", "#fca5a5"), ("AuthError(", "#fecaca"), ('"inactive"', "#fde68a"), (")", "#fca5a5")]),
    ("", "42", "add", [("    if not ", "#86efac"), ("user.is_active ", "#dcfce7"), ("or ", "#60a5fa"), ("user.is_locked:", "#dcfce7")]),
    ("", "43", "add", [("        audit_log.", "#dcfce7"), ("warn", "#93c5fd"), ('("blocked", ', "#86efac"), ("user.id)", "#dcfce7")]),
    ("", "44", "add", [("        raise ", "#86efac"), ("PermissionError(", "#dcfce7"), ('"Account locked"', "#fde68a"), (")", "#86efac")]),
    ("44", "45", "ctx", [("    if ", "#c4d5f7"), ("session.expired()", "#e2e8f0"), (":", "#e2e8f0")]),
    ("45", "46", "ctx", [("        return ", "#c4d5f7"), ("session.rotate(user)", "#e2e8f0")]),
    ("46", "47", "ctx", [("    return ", "#c4d5f7"), ("session.refresh(user)", "#e2e8f0")]),
]

# Live dependency graph nodes (balanced center-right; bottom-left stays open for hero card!)
NODES = {
    "auth": {"x": 860, "y": 405, "w": 250, "h": 88, "title": "auth_service.py", "sub": "0-hop · Modified", "accent": (59, 130, 246), "fill": (19, 36, 72)},
    "gateway": {"x": 1340, "y": 215, "w": 250, "h": 82, "title": "PAYMENT_GATEWAY", "sub": "1-hop · Caller", "accent": (96, 165, 250), "fill": (15, 29, 58)},
    "userdb": {"x": 1340, "y": 408, "w": 250, "h": 82, "title": "USER_DB", "sub": "1-hop · Store", "accent": (245, 158, 11), "fill": (34, 29, 22)},
    "checkout": {"x": 1340, "y": 600, "w": 250, "h": 82, "title": "CHECKOUT_API", "sub": "2-hop · Downstream", "accent": (96, 165, 250), "fill": (15, 29, 58)},
    "test1": {"x": 960, "y": 760, "w": 265, "h": 82, "title": "test_auth_lock.py", "sub": "Selected · 96% score", "accent": (34, 197, 94), "fill": (14, 39, 30)},
    "test2": {"x": 1340, "y": 760, "w": 265, "h": 82, "title": "test_checkout.py", "sub": "Selected · 89% score", "accent": (34, 197, 94), "fill": (14, 39, 30)},
}

EDGES = [
    ("auth", "gateway", (96, 165, 250), 0.00),
    ("auth", "userdb", (245, 158, 11), 0.18),
    ("auth", "checkout", (96, 165, 250), 0.36),
    ("auth", "test1", (34, 197, 94), 0.52),
    ("checkout", "test2", (34, 197, 94), 0.68),
    ("gateway", "userdb", (147, 197, 253), 0.82),
]


def draw_rounded_card(draw: ImageDraw.ImageDraw, xy: tuple[int, int, int, int], r: int, fill, outline, width: int = 2) -> None:
    draw.rounded_rectangle(xy, radius=r, fill=fill, outline=outline, width=width)


def build_layers(base: Image.Image) -> tuple[Image.Image, Image.Image]:
    """Return (backdrop + edges + badge, opaque node cards) — left code box removed."""
    bg_layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(bg_layer)

    # Graph container header label
    d.text((860, 152), "IMPACT TRACE  ·  LIVE DEPENDENCY GRAPH", font=F_MONO_XS, fill=(147, 197, 253))

    # Draw subtle concentric blue radar rings centered on auth_service.py
    cx = NODES["auth"]["x"] + NODES["auth"]["w"] // 2
    cy = NODES["auth"]["y"] + NODES["auth"]["h"] // 2
    for radius, alpha in ((180, 32), (310, 22), (460, 14)):
        d.ellipse((cx - radius, cy - radius, cx + radius, cy + radius), outline=(96, 165, 250, alpha), width=1)

    # Draw static edges behind nodes
    for a_key, b_key, col, _ in EDGES:
        a, b = NODES[a_key], NODES[b_key]
        ax, ay = a["x"] + a["w"] // 2, a["y"] + a["h"] // 2
        bx, by = b["x"] + b["w"] // 2, b["y"] + b["h"] // 2
        d.line([(ax, ay), (bx, by)], fill=(col[0], col[1], col[2], 115), width=2)

    # Top-center/right subtle ML badge pill (generous right padding, far from bottom hero card)
    draw_rounded_card(d, (858, 92, 1448, 134), 21, (15, 29, 58, 240), (59, 130, 246, 175), width=1)
    d.ellipse((878, 108, 888, 118), fill=(245, 158, 11))
    d.text((898, 103), "Risk: 0.72 (high)  ·  2 tests selected  ·  Auto-fix ready", font=F_MONO_XS, fill=(226, 232, 240))

    # Separate opaque node card layer so animated edge pulses never overlap text
    node_layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    nd = ImageDraw.Draw(node_layer)
    for key, n in NODES.items():
        x1, y1 = n["x"], n["y"]
        x2, y2 = x1 + n["w"], y1 + n["h"]
        ac = n["accent"]
        nd.rounded_rectangle((x1 - 2, y1 - 2, x2 + 2, y2 + 2), radius=12, fill=None, outline=(ac[0], ac[1], ac[2], 90), width=3)
        draw_rounded_card(nd, (x1, y1, x2, y2), 10, (*n["fill"], 255), (*ac, 235), width=2)
        nd.ellipse((x1 + 18, y1 + 22, x1 + 28, y1 + 32), fill=ac)
        nd.text((x1 + 38, y1 + 15), n["title"], font=F_MONO_XS if len(n["title"]) > 15 else F_UI_SM, fill=(248, 250, 252))
        nd.text((x1 + 20, y1 + 48), n["sub"], font=F_MONO_XS, fill=(186, 206, 232))

    return Image.alpha_composite(base, bg_layer), node_layer


def render_frame(static_bg: Image.Image, node_layer: Image.Image, f_idx: int) -> np.ndarray:
    t = f_idx / FRAMES  # [0, 1) seamless periodic!
    pulse_layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    pd = ImageDraw.Draw(pulse_layer)

    # 1. Animated expanding blue sonar ripple around auth_service.py (seamless periodic)
    cx = NODES["auth"]["x"] + NODES["auth"]["w"] // 2
    cy = NODES["auth"]["y"] + NODES["auth"]["h"] // 2
    for k in range(2):
        u = (t + k * 0.5) % 1.0
        rad = 95 + u * 340
        alpha = int((1.0 - u) * 78)
        pd.ellipse((cx - rad, cy - rad, cx + rad, cy + rad), outline=(96, 165, 250, alpha), width=2)

    # 2. Animated traveling light pulses along dependency edges (drawn UNDER node cards)
    for a_key, b_key, col, phase in EDGES:
        a, b = NODES[a_key], NODES[b_key]
        ax, ay = a["x"] + a["w"] // 2, a["y"] + a["h"] // 2
        bx, by = b["x"] + b["w"] // 2, b["y"] + b["h"] // 2
        for k in range(2):
            u = (t * 2.0 + phase + k * 0.5) % 1.0
            px = ax + (bx - ax) * u
            py = ay + (by - ay) * u
            pd.ellipse((px - 11, py - 11, px + 11, py + 11), fill=(col[0], col[1], col[2], 105))
            pd.ellipse((px - 4.5, py - 4.5, px + 4.5, py + 4.5), fill=(255, 255, 255, 245))

    # 3. Subtle drifting blue ambient motes across the open canvas
    for idx in range(18):
        ang = t * 2 * math.pi + idx * 0.9
        mx = 140 + (idx * 97) % 1640 + math.sin(ang) * 18
        my = 110 + (idx * 173) % 860 + math.cos(ang) * 14
        ma = int(35 + 40 * (0.5 + 0.5 * math.sin(t * 2 * math.pi * 2 + idx)))
        pd.ellipse((mx - 3, my - 3, mx + 3, my + 3), fill=(147, 197, 253, ma))

    # Composite pulses -> opaque node cards -> active glow ring
    frame = Image.alpha_composite(static_bg, pulse_layer)
    frame = Image.alpha_composite(frame, node_layer)

    ring_layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    rd = ImageDraw.Draw(ring_layer)
    order = ["auth", "gateway", "userdb", "checkout", "test1", "test2"]
    pos = t * len(order)
    active_key = order[int(pos) % len(order)]
    n = NODES[active_key]
    ac = n["accent"]
    pulse = 0.5 + 0.5 * math.sin((pos % 1.0) * math.pi)
    rd.rounded_rectangle(
        (n["x"] - 5, n["y"] - 5, n["x"] + n["w"] + 5, n["y"] + n["h"] + 5),
        radius=14,
        fill=None,
        outline=(ac[0], ac[1], ac[2], int(65 + 145 * pulse)),
        width=3,
    )

    frame = Image.alpha_composite(frame, ring_layer).convert("RGB")
    return np.array(frame, dtype=np.uint8)


def main() -> None:
    print("Building crisp studio backdrop and vector overlays...")
    base = make_background()
    static_bg, node_layer = build_layers(base)

    # Save matching pixel-perfect poster + preview frame (frame at t=0.28 shows clean mid-edge pulses)
    poster_img = Image.fromarray(render_frame(static_bg, node_layer, 84), mode="RGB")
    OUT_POSTER.parent.mkdir(parents=True, exist_ok=True)
    poster_img.save(OUT_POSTER, format="WEBP", quality=92)
    poster_img.save(PREVIEW_PNG, format="PNG")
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
        "-crf", "17",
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
    proc.stdin.close()
    stderr = proc.stderr.read().decode("utf-8", errors="ignore") if proc.stderr else ""
    code = proc.wait()
    if code != 0:
        raise RuntimeError(f"ffmpeg failed ({code}):\n{stderr[-800:]}")
    size_mb = OUT_MP4.stat().st_size / (1024 * 1024)
    print(f"DONE: {OUT_MP4} ({size_mb:.2f} MB)")


if __name__ == "__main__":
    main()
