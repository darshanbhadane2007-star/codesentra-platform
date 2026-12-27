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

    # Ambient royal blue glow behind graph (right side)
    d1 = ((nx - 0.72) ** 2) / 0.14 + ((ny - 0.44) ** 2) / 0.22
    glow1 = np.exp(-d1 * 2.2)
    r += glow1 * 18
    g += glow1 * 62
    b += glow1 * 155

    # Secondary soft cyan/teal glow near center link
    d2 = ((nx - 0.46) ** 2) / 0.12 + ((ny - 0.48) ** 2) / 0.20
    glow2 = np.exp(-d2 * 2.6)
    r += glow2 * 10
    g += glow2 * 45
    b += glow2 * 90

    # Soft green glow bottom-right near test nodes
    d3 = ((nx - 0.80) ** 2) / 0.10 + ((ny - 0.72) ** 2) / 0.14
    glow3 = np.exp(-d3 * 3.0)
    r += glow3 * 8
    g += glow3 * 48
    b += glow3 * 42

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

# Right-hand dependency graph nodes (positions keep bottom-left hero card area clear!)
NODES = {
    "auth": {"x": 1160, "y": 420, "w": 220, "h": 82, "title": "auth_service.py", "sub": "0-hop · Modified", "accent": (59, 130, 246), "fill": (19, 36, 72)},
    "gateway": {"x": 1495, "y": 235, "w": 220, "h": 76, "title": "PAYMENT_GATEWAY", "sub": "1-hop · Caller", "accent": (96, 165, 250), "fill": (15, 29, 58)},
    "userdb": {"x": 1495, "y": 420, "w": 220, "h": 76, "title": "USER_DB", "sub": "1-hop · Store", "accent": (245, 158, 11), "fill": (34, 29, 22)},
    "checkout": {"x": 1495, "y": 605, "w": 220, "h": 76, "title": "CHECKOUT_API", "sub": "2-hop · Downstream", "accent": (96, 165, 250), "fill": (15, 29, 58)},
    "test1": {"x": 1225, "y": 765, "w": 240, "h": 76, "title": "test_auth_lock.py", "sub": "Selected · 96% score", "accent": (34, 197, 94), "fill": (14, 39, 30)},
    "test2": {"x": 1520, "y": 765, "w": 235, "h": 76, "title": "test_checkout.py", "sub": "Selected · 89% score", "accent": (34, 197, 94), "fill": (14, 39, 30)},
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
    """Return (backdrop + window + edges, opaque node cards) so pulses stay behind text."""
    bg_layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(bg_layer)

    # Top-left Code Diff Window (placed cleanly above the hero floating card area!)
    cx1, cy1, cx2, cy2 = 120, 128, 975, 560
    # Subtle outer glow border
    d.rounded_rectangle((cx1 - 3, cy1 - 3, cx2 + 3, cy2 + 3), radius=16, fill=None, outline=(59, 130, 246, 55), width=4)
    draw_rounded_card(d, (cx1, cy1, cx2, cy2), 14, (11, 20, 38, 248), (71, 108, 168, 210), width=2)

    # Window header bar
    d.rounded_rectangle((cx1, cy1, cx2, cy1 + 52), radius=14, fill=(18, 32, 58, 255))
    d.rectangle((cx1, cy1 + 36, cx2, cy1 + 52), fill=(18, 32, 58, 255))
    d.line([(cx1, cy1 + 52), (cx2, cy1 + 52)], fill=(71, 108, 168, 160), width=1)

    # Window dots
    for idx, col in enumerate([(239, 68, 68), (245, 158, 11), (34, 197, 94)]):
        d.ellipse((cx1 + 22 + idx * 20, cy1 + 20, cx1 + 34 + idx * 20, cy1 + 32), fill=col)

    d.text((cx1 + 92, cy1 + 15), "services/auth_service.py", font=F_MONO_B, fill=(241, 245, 249))
    d.text((cx2 - 140, cy1 + 17), "+3", font=F_MONO_B, fill=(74, 222, 128))
    d.text((cx2 - 86, cy1 + 17), "-2", font=F_MONO_B, fill=(248, 113, 113))

    # Diff rows
    row_y = cy1 + 66
    row_h = 35
    for old_n, new_n, kind, tokens in DIFF_LINES:
        if kind == "add":
            d.rectangle((cx1 + 2, row_y, cx2 - 2, row_y + row_h), fill=(22, 163, 74, 48))
            d.rectangle((cx1 + 2, row_y, cx1 + 88, row_y + row_h), fill=(22, 163, 74, 78))
        elif kind == "del":
            d.rectangle((cx1 + 2, row_y, cx2 - 2, row_y + row_h), fill=(220, 38, 38, 48))
            d.rectangle((cx1 + 2, row_y, cx1 + 88, row_y + row_h), fill=(220, 38, 38, 78))
        elif kind == "hdr":
            d.rectangle((cx1 + 2, row_y, cx2 - 2, row_y + row_h), fill=(37, 99, 235, 36))

        if kind != "hdr":
            d.text((cx1 + 16, row_y + 6), f"{old_n:>2}", font=F_MONO_SM, fill=(148, 163, 184))
            d.text((cx1 + 52, row_y + 6), f"{new_n:>2}", font=F_MONO_SM, fill=(148, 163, 184))
            d.line([(cx1 + 88, row_y), (cx1 + 88, row_y + row_h)], fill=(71, 108, 168, 90), width=1)
            sign = "+" if kind == "add" else "-" if kind == "del" else " "
            scol = (74, 222, 128) if kind == "add" else (248, 113, 113) if kind == "del" else (100, 116, 139)
            d.text((cx1 + 98, row_y + 4), sign, font=F_MONO_B, fill=scol)
            tx = cx1 + 122
        else:
            tx = cx1 + 18

        for text, col in tokens:
            d.text((tx, row_y + 5), text, font=F_MONO, fill=col)
            tx += int(d.textlength(text, font=F_MONO))
        row_y += row_h

    # Subtle connector bridge from code card -> auth node
    d.line([(cx2, 420), (NODES["auth"]["x"], 460)], fill=(96, 165, 250, 140), width=2)

    # Graph container header label
    d.text((1160, 148), "IMPACT TRACE  ·  LIVE DEPENDENCY GRAPH", font=F_MONO_XS, fill=(147, 197, 253))

    # Draw static edges behind nodes
    for a_key, b_key, col, _ in EDGES:
        a, b = NODES[a_key], NODES[b_key]
        ax, ay = a["x"] + a["w"] // 2, a["y"] + a["h"] // 2
        bx, by = b["x"] + b["w"] // 2, b["y"] + b["h"] // 2
        d.line([(ax, ay), (bx, by)], fill=(col[0], col[1], col[2], 105), width=2)

    # Top-right subtle ML badge pill (far from bottom hero card)
    draw_rounded_card(d, (1158, 92, 1690, 134), 21, (15, 29, 58, 240), (59, 130, 246, 175), width=1)
    d.ellipse((1178, 108, 1188, 118), fill=(245, 158, 11))
    d.text((1198, 103), "Risk: 0.72 (high)  ·  2 tests selected  ·  Auto-fix ready", font=F_MONO_XS, fill=(226, 232, 240))

    # Separate opaque node card layer so animated edge pulses never overlap text
    node_layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    nd = ImageDraw.Draw(node_layer)
    for key, n in NODES.items():
        x1, y1 = n["x"], n["y"]
        x2, y2 = x1 + n["w"], y1 + n["h"]
        ac = n["accent"]
        nd.rounded_rectangle((x1 - 2, y1 - 2, x2 + 2, y2 + 2), radius=12, fill=None, outline=(ac[0], ac[1], ac[2], 80), width=3)
        draw_rounded_card(nd, (x1, y1, x2, y2), 10, (*n["fill"], 255), (*ac, 235), width=2)
        nd.ellipse((x1 + 16, y1 + 20, x1 + 26, y1 + 30), fill=ac)
        nd.text((x1 + 36, y1 + 13), n["title"], font=F_MONO_XS if len(n["title"]) > 15 else F_UI_SM, fill=(248, 250, 252))
        nd.text((x1 + 18, y1 + 44), n["sub"], font=F_MONO_XS, fill=(186, 206, 232))

    return Image.alpha_composite(base, bg_layer), node_layer


def render_frame(static_bg: Image.Image, node_layer: Image.Image, f_idx: int) -> np.ndarray:
    t = f_idx / FRAMES  # [0, 1) seamless periodic!
    pulse_layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    pd = ImageDraw.Draw(pulse_layer)

    # 1. Animated traveling light pulses along dependency edges (drawn UNDER node cards)
    for a_key, b_key, col, phase in EDGES:
        a, b = NODES[a_key], NODES[b_key]
        ax, ay = a["x"] + a["w"] // 2, a["y"] + a["h"] // 2
        bx, by = b["x"] + b["w"] // 2, b["y"] + b["h"] // 2
        for k in range(2):
            u = (t * 2.0 + phase + k * 0.5) % 1.0
            px = ax + (bx - ax) * u
            py = ay + (by - ay) * u
            pd.ellipse((px - 10, py - 10, px + 10, py + 10), fill=(col[0], col[1], col[2], 95))
            pd.ellipse((px - 4.5, py - 4.5, px + 4.5, py + 4.5), fill=(255, 255, 255, 245))

    # 2. Traveling pulse on bridge line (code diff right edge -> auth_service left edge)
    bu = (t * 2.0) % 1.0
    start_x, end_x = 982, NODES["auth"]["x"] - 6
    bpx = start_x + (end_x - start_x) * bu
    bpy = 420 + (460 - 420) * ((bpx - 975) / (NODES["auth"]["x"] - 975))
    pd.ellipse((bpx - 9, bpy - 9, bpx + 9, bpy + 9), fill=(96, 165, 250, 95))
    pd.ellipse((bpx - 4, bpy - 4, bpx + 4, bpy + 4), fill=(255, 255, 255, 245))

    # 3. Gentle highlight sweep across the 3 added lines inside the code diff
    scan_alpha = int(16 + 22 * (0.5 + 0.5 * math.sin(t * 2 * math.pi * 2)))
    pd.rectangle((122, 128 + 66 + 4 * 35, 973, 128 + 66 + 7 * 35), fill=(59, 130, 246, scan_alpha))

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
