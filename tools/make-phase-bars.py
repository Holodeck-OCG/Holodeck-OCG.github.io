#!/usr/bin/env python3
"""
Generate 12 smooth, broadcast-style transparent 1920x1080 top-center phase
tracker PNGs for hololive OCG match videos.

Uses 4x supersampling inside a compact bar buffer and premultiplied-alpha
(RGBa) BOX area-averaging downsampling to eliminate LANCZOS ringing, halo
fringes, and pixelated/crunchy edges.

Outputs directly into:
  C:\\Users\\Siuspras\\Documents\\Hololive Capcut asset\\phases\\

Files:
  P1_1_RESET.png ... P1_6_END.png  (Left player's turn)
  P2_1_RESET.png ... P2_6_END.png  (Right player's turn)
"""

from __future__ import annotations

import os
import sys
from pathlib import Path
from typing import List, Tuple

try:
    from PIL import Image, ImageDraw, ImageFilter, ImageFont
except ImportError:
    print("Pillow is required. Install it once with:")
    print("  pip install pillow")
    sys.exit(1)

CANVAS_W = 1920
CANVAS_H = 1080
BAR_BUF_W = 1320
BAR_BUF_H = 124
BAR_PASTE_Y = 0
SCALE = 4  # 4x supersampling on compact bar buffer, premultiplied BOX -> 1x

OUT_DIR = Path(r"C:\Users\Siuspras\Documents\Hololive Capcut asset\phases")

# (label, gradient_top_rgb, gradient_bottom_rgb, text_rgb)
PHASES = [
    ("RESET", (56, 217, 255),  (14, 165, 233),  (8, 22, 38)),     # Cyan
    ("DRAW",  (96, 178, 255),  (59, 130, 246),  (255, 255, 255)), # Blue
    ("CHEER", (74, 232, 146),  (22, 163, 74),   (8, 28, 16)),     # Green
    ("MAIN",  (254, 222, 66),  (245, 158, 11),  (32, 20, 4)),     # Gold/Amber
    ("PERF",  (255, 118, 148), (225, 29, 72),   (255, 255, 255)), # Rose/Crimson
    ("END",   (202, 148, 255), (147, 51, 234),  (255, 255, 255)), # Violet
]

P1_GRAD = ((56, 217, 255), (14, 165, 233))   # Cyan-Blue (Left player)
P1_TEXT = (8, 22, 38)
P2_GRAD = ((254, 222, 66), (245, 158, 11))   # Gold-Amber (Right player)
P2_TEXT = (32, 20, 4)


def load_font(size: int, bold: bool = True) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    candidates = (
        [
            r"C:\Windows\Fonts\segoeuib.ttf",
            r"C:\Windows\Fonts\Bahnschrift.ttf",
            r"C:\Windows\Fonts\arialbd.ttf",
            "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
        ]
        if bold
        else [
            r"C:\Windows\Fonts\seguisb.ttf",
            r"C:\Windows\Fonts\segoeui.ttf",
            r"C:\Windows\Fonts\arial.ttf",
            "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        ]
    )
    for fp in candidates:
        if os.path.exists(fp):
            try:
                return ImageFont.truetype(fp, size)
            except OSError:
                continue
    return ImageFont.load_default()


def downsample_premul(img: Image.Image, target_w: int, target_h: int) -> Image.Image:
    """Downsample in premultiplied alpha (RGBa) with BOX area averaging.

    Prevents dark/bright halos and ringing artifacts produced by LANCZOS on RGBA.
    """
    return img.convert("RGBa").resize((target_w, target_h), Image.Resampling.BOX).convert("RGBA")


def vertical_gradient(w: int, h: int, top_rgb: Tuple[int, int, int], bot_rgb: Tuple[int, int, int], alpha: int = 255) -> Image.Image:
    grad = Image.new("RGBA", (1, h))
    for y in range(h):
        t = y / max(1, h - 1)
        r = int(top_rgb[0] + (bot_rgb[0] - top_rgb[0]) * t)
        g = int(top_rgb[1] + (bot_rgb[1] - top_rgb[1]) * t)
        b = int(top_rgb[2] + (bot_rgb[2] - top_rgb[2]) * t)
        grad.putpixel((0, y), (r, g, b, alpha))
    return grad.resize((w, h), Image.Resampling.NEAREST)


def smooth_sheen(w: int, h: int, top_alpha: int) -> Image.Image:
    """Create a seamless top-to-middle specular sheen with zero hard cut line."""
    sheen = Image.new("RGBA", (1, h))
    cutoff = max(1, int(h * 0.58))
    for y in range(h):
        if y < cutoff:
            t = 1.0 - (y / cutoff)
            a = int(top_alpha * (t ** 1.7))
        else:
            a = 0
        sheen.putpixel((0, y), (255, 255, 255, a))
    return sheen.resize((w, h), Image.Resampling.NEAREST)


def paste_gradient_rounded(
    target: Image.Image,
    box: Tuple[int, int, int, int],
    radius: int,
    top_rgb: Tuple[int, int, int],
    bot_rgb: Tuple[int, int, int],
    alpha: int = 255,
    top_highlight_alpha: int = 0,
    border_rgba: Tuple[int, int, int, int] | None = None,
    border_w: int = 2,
) -> None:
    x1, y1, x2, y2 = box
    w, h = x2 - x1, y2 - y1
    mask = Image.new("L", (w, h), 0)
    md = ImageDraw.Draw(mask)
    md.rounded_rectangle([0, 0, w - 1, h - 1], radius=radius, fill=255)

    grad = vertical_gradient(w, h, top_rgb, bot_rgb, alpha=alpha)
    if top_highlight_alpha > 0:
        grad = Image.alpha_composite(grad, smooth_sheen(w, h, top_highlight_alpha))

    patch = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    patch.paste(grad, (0, 0), mask)

    if border_rgba is not None:
        bd = ImageDraw.Draw(patch)
        bd.rounded_rectangle([0, 0, w - 1, h - 1], radius=radius, outline=border_rgba, width=border_w)

    target.alpha_composite(patch, dest=(x1, y1))


def measure_tracked_text(draw: ImageDraw.ImageDraw, text: str, font: ImageFont.ImageFont, tracking: float) -> float:
    if not text:
        return 0.0
    total = 0.0
    for i, ch in enumerate(text):
        total += draw.textlength(ch, font=font)
        if i < len(text) - 1:
            total += tracking
    return total


def draw_tracked_text(
    draw: ImageDraw.ImageDraw,
    center_x: float,
    center_y: float,
    text: str,
    font: ImageFont.ImageFont,
    fill: Tuple[int, int, int, int],
    tracking: float = 0.0,
) -> None:
    total_w = measure_tracked_text(draw, text, font, tracking)
    x = center_x - total_w / 2.0
    for i, ch in enumerate(text):
        cw = draw.textlength(ch, font=font)
        draw.text((x + cw / 2.0, center_y), ch, font=font, fill=fill, anchor="mm")
        x += cw + tracking


def draw_triangle(draw: ImageDraw.ImageDraw, cx: float, cy: float, size: float, direction: str, fill: Tuple[int, int, int, int]) -> None:
    h = size * 0.92
    if direction == "left":
        pts = [(cx - size * 0.55, cy), (cx + size * 0.45, cy - h * 0.52), (cx + size * 0.45, cy + h * 0.52)]
    else:
        pts = [(cx + size * 0.55, cy), (cx - size * 0.45, cy - h * 0.52), (cx - size * 0.45, cy + h * 0.52)]
    draw.polygon(pts, fill=fill)


def draw_chevron(draw: ImageDraw.ImageDraw, cx: float, cy: float, half_w: float, half_h: float, color: Tuple[int, int, int, int], width: int) -> None:
    pts = [
        (cx - half_w, cy - half_h),
        (cx + half_w, cy),
        (cx - half_w, cy + half_h),
    ]
    draw.line(pts, fill=color, width=width, joint="curve")


def draw_glow(canvas: Image.Image, box: Tuple[int, int, int, int], radius: int, color_rgb: Tuple[int, int, int], alpha: int, blur: int) -> None:
    glow = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.rounded_rectangle(box, radius=radius, fill=(*color_rgb, alpha))
    glow = glow.filter(ImageFilter.GaussianBlur(blur))
    canvas.alpha_composite(glow)


def draw_rim_accent(canvas: Image.Image, x1: int, x2: int, y: int, height: int, color_rgb: Tuple[int, int, int], fade_side: str) -> None:
    """Draw a sleek horizontal accent rim that smoothly fades toward the center."""
    w = max(2, x2 - x1)
    strip = Image.new("RGBA", (w, height), (0, 0, 0, 0))
    for x in range(w):
        t = x / max(1, w - 1)
        strength = (1.0 - t) ** 1.6 if fade_side == "right" else (t ** 1.6)
        a = int(205 * strength)
        for dy in range(height):
            strip.putpixel((x, dy), (*color_rgb, a))
    canvas.alpha_composite(strip, dest=(x1, y))


def render_phase_bar(active_idx: int, player: str) -> Image.Image:
    S = SCALE
    W, H = BAR_BUF_W * S, BAR_BUF_H * S
    bar_hi = Image.new("RGBA", (W, H), (0, 0, 0, 0))

    phase_font = load_font(23 * S, bold=True)
    phase_active_font = load_font(24 * S, bold=True)
    player_font = load_font(22 * S, bold=True)

    tracking = 2.0 * S
    bar_h = 64 * S
    bar_y = 22 * S
    bar_r = 18 * S

    pad_x = 11 * S
    inner_pad_y = 9 * S
    inner_r = 12 * S

    side_w = 104 * S
    side_gap = 18 * S
    item_pad_x = 22 * S
    chevron_gap = 26 * S

    probe = ImageDraw.Draw(bar_hi)
    item_widths: List[int] = []
    for name, _, _, _ in PHASES:
        tw = measure_tracked_text(probe, name, phase_active_font, tracking)
        item_widths.append(int(tw + item_pad_x * 2))

    phases_total_w = sum(item_widths) + chevron_gap * (len(PHASES) - 1)
    bar_w = pad_x * 2 + side_w + side_gap + phases_total_w + side_gap + side_w
    bar_x = (W - bar_w) // 2

    active_accent_top = PHASES[active_idx][1]
    active_player_top = P1_GRAD[0] if player == "P1" else P2_GRAD[0]

    # 1. Soft multi-layer ambient drop shadow
    draw_glow(bar_hi, (bar_x - 2 * S, bar_y + 8 * S, bar_x + bar_w + 2 * S, bar_y + bar_h + 10 * S), bar_r + 2 * S, (0, 0, 0), alpha=150, blur=13 * S)
    draw_glow(bar_hi, (bar_x, bar_y + 3 * S, bar_x + bar_w, bar_y + bar_h + 4 * S), bar_r, (0, 0, 0), alpha=105, blur=5 * S)

    # 2. Dark frosted-glass outer bar container (softer border prevents preview shimmer)
    paste_gradient_rounded(
        bar_hi,
        (bar_x, bar_y, bar_x + bar_w, bar_y + bar_h),
        radius=bar_r,
        top_rgb=(22, 31, 52),
        bot_rgb=(9, 14, 26),
        alpha=244,
        top_highlight_alpha=20,
        border_rgba=(148, 163, 184, 72),
        border_w=int(1.8 * S),
    )

    # Integrated top rim accent fading gently inward from the active player side
    rim_y = bar_y + int(2.0 * S)
    if player == "P1":
        draw_rim_accent(bar_hi, bar_x + bar_r, bar_x + int(bar_w * 0.42), rim_y, int(2.5 * S), active_player_top, fade_side="right")
    else:
        draw_rim_accent(bar_hi, bar_x + int(bar_w * 0.58), bar_x + bar_w - bar_r, rim_y, int(2.5 * S), active_player_top, fade_side="left")

    inner_top = bar_y + inner_pad_y
    inner_bot = bar_y + bar_h - inner_pad_y
    cy = (inner_top + inner_bot) / 2.0

    p1_x1 = bar_x + pad_x
    p1_x2 = p1_x1 + side_w
    p2_x2 = bar_x + bar_w - pad_x
    p2_x1 = p2_x2 - side_w

    if player == "P1":
        draw_glow(bar_hi, (p1_x1, inner_top, p1_x2, inner_bot), inner_r, P1_GRAD[0], alpha=85, blur=10 * S)
    else:
        draw_glow(bar_hi, (p2_x1, inner_top, p2_x2, inner_bot), inner_r, P2_GRAD[0], alpha=85, blur=10 * S)

    cx = p1_x2 + side_gap
    phase_boxes: List[Tuple[int, int]] = []
    for w in item_widths:
        phase_boxes.append((cx, cx + w))
        cx += w + chevron_gap

    ax1, ax2 = phase_boxes[active_idx]
    draw_glow(bar_hi, (ax1 - 2 * S, inner_top - 1 * S, ax2 + 2 * S, inner_bot + 1 * S), inner_r + 2 * S, active_accent_top, alpha=105, blur=12 * S)

    # 3. P1 wing (left)
    if player == "P1":
        paste_gradient_rounded(
            bar_hi, (p1_x1, inner_top, p1_x2, inner_bot), inner_r,
            P1_GRAD[0], P1_GRAD[1], alpha=255, top_highlight_alpha=42,
            border_rgba=(255, 255, 255, 85), border_w=int(1.6 * S),
        )
        d = ImageDraw.Draw(bar_hi)
        p_center = (p1_x1 + p1_x2) / 2.0
        draw_triangle(d, p_center - 24 * S, cy, 13 * S, "left", (*P1_TEXT, 255))
        draw_tracked_text(d, p_center + 11 * S, cy, "P1", player_font, (*P1_TEXT, 255), tracking=1.0 * S)
    else:
        paste_gradient_rounded(
            bar_hi, (p1_x1, inner_top, p1_x2, inner_bot), inner_r,
            (30, 41, 59), (19, 27, 41), alpha=150,
            border_rgba=(148, 163, 184, 38), border_w=int(1.4 * S),
        )
        d = ImageDraw.Draw(bar_hi)
        draw_tracked_text(d, (p1_x1 + p1_x2) / 2.0, cy, "P1", player_font, (148, 163, 184, 130), tracking=1.0 * S)

    # 4. Dividers flanking the phase strip
    d = ImageDraw.Draw(bar_hi)
    div1_x = p1_x2 + side_gap // 2
    div2_x = p2_x1 - side_gap // 2
    d.line([(div1_x, bar_y + 16 * S), (div1_x, bar_y + bar_h - 16 * S)], fill=(148, 163, 184, 60), width=int(2.0 * S))
    d.line([(div2_x, bar_y + 16 * S), (div2_x, bar_y + bar_h - 16 * S)], fill=(148, 163, 184, 60), width=int(2.0 * S))

    # 5. 6 phases + chevron separators
    for i, (name, g_top, g_bot, txt_rgb) in enumerate(PHASES):
        px1, px2 = phase_boxes[i]
        mid_x = (px1 + px2) / 2.0

        if i == active_idx:
            paste_gradient_rounded(
                bar_hi, (px1, inner_top, px2, inner_bot), inner_r,
                g_top, g_bot, alpha=255, top_highlight_alpha=46,
                border_rgba=(255, 255, 255, 95), border_w=int(1.6 * S),
            )
            d = ImageDraw.Draw(bar_hi)
            if txt_rgb == (255, 255, 255):
                draw_tracked_text(d, mid_x, cy + 1.5 * S, name, phase_active_font, (0, 0, 0, 85), tracking=tracking)
            draw_tracked_text(d, mid_x, cy, name, phase_active_font, (*txt_rgb, 255), tracking=tracking)
        elif i < active_idx:
            paste_gradient_rounded(
                bar_hi, (px1, inner_top + 2 * S, px2, inner_bot - 2 * S), inner_r - 2 * S,
                (30, 41, 59), (20, 28, 43), alpha=125,
            )
            d = ImageDraw.Draw(bar_hi)
            draw_tracked_text(d, mid_x, cy, name, phase_font, (226, 232, 240, 178), tracking=tracking)
            line_half = min(18 * S, (px2 - px1) * 0.24)
            d.line(
                [(mid_x - line_half, inner_bot - 5 * S), (mid_x + line_half, inner_bot - 5 * S)],
                fill=(*g_top, 160),
                width=int(2.6 * S),
            )
        else:
            d = ImageDraw.Draw(bar_hi)
            draw_tracked_text(d, mid_x, cy, name, phase_font, (182, 196, 216, 152), tracking=tracking)

        if i < len(PHASES) - 1:
            chev_x = px2 + chevron_gap / 2.0
            chev_alpha = 155 if i < active_idx else 78
            draw_chevron(d, chev_x, cy, 4.5 * S, 7.5 * S, (148, 163, 184, chev_alpha), width=int(2.4 * S))

    # 6. P2 wing (right)
    if player == "P2":
        paste_gradient_rounded(
            bar_hi, (p2_x1, inner_top, p2_x2, inner_bot), inner_r,
            P2_GRAD[0], P2_GRAD[1], alpha=255, top_highlight_alpha=42,
            border_rgba=(255, 255, 255, 85), border_w=int(1.6 * S),
        )
        d = ImageDraw.Draw(bar_hi)
        p_center = (p2_x1 + p2_x2) / 2.0
        draw_tracked_text(d, p_center - 11 * S, cy, "P2", player_font, (*P2_TEXT, 255), tracking=1.0 * S)
        draw_triangle(d, p_center + 24 * S, cy, 13 * S, "right", (*P2_TEXT, 255))
    else:
        paste_gradient_rounded(
            bar_hi, (p2_x1, inner_top, p2_x2, inner_bot), inner_r,
            (30, 41, 59), (19, 27, 41), alpha=150,
            border_rgba=(148, 163, 184, 38), border_w=int(1.4 * S),
        )
        d = ImageDraw.Draw(bar_hi)
        draw_tracked_text(d, (p2_x1 + p2_x2) / 2.0, cy, "P2", player_font, (148, 163, 184, 130), tracking=1.0 * S)

    bar_1x = downsample_premul(bar_hi, BAR_BUF_W, BAR_BUF_H)

    full = Image.new("RGBA", (CANVAS_W, CANVAS_H), (0, 0, 0, 0))
    paste_x = (CANVAS_W - BAR_BUF_W) // 2
    full.alpha_composite(bar_1x, dest=(paste_x, BAR_PASTE_Y))
    return full


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    count = 0
    for player in ("P1", "P2"):
        for idx, (name, _, _, _) in enumerate(PHASES):
            img = render_phase_bar(idx, player)
            fname = f"{player}_{idx + 1}_{name}.png"
            img.save(OUT_DIR / fname, "PNG")
            count += 1
            print(f"  [OK] {fname}")

    print(f"\nGenerated {count} smooth 4x-supersampled phase-bar PNG(s) in:\n  {OUT_DIR}")
    if sys.platform.startswith("win"):
        os.startfile(str(OUT_DIR))


if __name__ == "__main__":
    main()
