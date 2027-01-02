#!/usr/bin/env python3
"""
Batch-generate mirrored 1920x1080 transparent card-effect overlay PNGs for CapCut
from any folder of card images (e.g. output from tools/grab-cards.ps1) + data/*.csv.

Ability header colors (matches @holodeck-channel video style):
  Bloom Effect:             Blue
  Collab Effect:            Red
  Oshi Skill:               Pink
  SP Oshi Skill (1/Game):   Rainbow gradient
  Oshi Stage Skill:         Yellow / Gold
  Arts:                     Effect text only (no Cost/Power header, skips vanilla Arts)
  Support cards:            Full translation text

Outputs inside <folder>/overlays/:
  <card_stem>_<ability>_L.png  -> Player A (left) plays  (card RIGHT, bubble BOTTOM-LEFT)
  <card_stem>_<ability>_R.png  -> Player B (right) plays (card LEFT,  bubble BOTTOM-RIGHT)
"""

from __future__ import annotations

import argparse
import csv
import os
import re
import sys
from pathlib import Path
from typing import List, Optional, Tuple

try:
    from PIL import Image, ImageDraw, ImageFilter, ImageFont
except ImportError:
    print("Pillow is required. Install it once with:")
    print("  pip install pillow")
    sys.exit(1)

CANVAS_W = 1920
CANVAS_H = 1080
IMAGE_EXTS = {".webp", ".png", ".jpg", ".jpeg"}

# Rainbow stops for SP Oshi Skill (Once per Game)
RAINBOW_STOPS = [
    (220, 38, 38),   # Red
    (234, 88, 12),   # Orange
    (202, 138, 4),   # Yellow/Gold
    (22, 163, 74),   # Green
    (37, 99, 235),   # Blue
    (147, 51, 234),  # Violet
]


def find_repo_root() -> Path:
    return Path(__file__).resolve().parent.parent


def load_csv_database(data_dir: Path) -> dict[str, Tuple[str, str, str]]:
    """Return {UPPER_SETCODE: (setcode, card_type, text)} across all data/*.csv files."""
    db: dict[str, Tuple[str, str, str]] = {}
    csv_files = sorted(data_dir.glob("*.csv"))
    for csv_path in csv_files:
        with csv_path.open("r", encoding="utf-8-sig", newline="") as f:
            reader = csv.reader(f)
            headers = next(reader, None)
            if not headers:
                continue
            lower = [h.strip().lower() for h in headers]

            id_idx = next(
                (i for i, h in enumerate(lower) if h == "setcode" or "id" in h or "code" in h),
                -1,
            )
            type_idx = next(
                (i for i, h in enumerate(lower) if h == "type"),
                -1,
            )
            text_idx = next(
                (i for i, h in enumerate(lower) if h == "text" or "translation" in h or "effect" in h),
                -1,
            )
            if id_idx == -1 or text_idx == -1:
                continue

            for row in reader:
                if len(row) <= max(id_idx, text_idx):
                    continue
                raw_id = row[id_idx].strip()
                if not raw_id or "setcode" in raw_id.lower():
                    continue
                card_type = row[type_idx].strip() if 0 <= type_idx < len(row) else ""
                txt = row[text_idx].replace("\r\n", "\n").replace("\r", "\n").strip()
                key = raw_id.upper()
                if key not in db or (not db[key][2] and txt):
                    db[key] = (raw_id, card_type, txt)
    return db


def lookup_card_entry(stem: str, db: dict[str, Tuple[str, str, str]]) -> Optional[Tuple[str, str, str]]:
    """Match exact stem first (e.g. hBP09-110_P), then base ID before '_', then regex."""
    candidates = [stem.strip().upper(), stem.split("_", 1)[0].strip().upper()]
    m = re.search(r"[A-Za-z]{2,4}\d{1,3}-\d{2,4}", stem)
    if m:
        candidates.append(m.group(0).upper())

    seen = set()
    for key in candidates:
        if not key or key in seen:
            continue
        seen.add(key)
        if key in db and db[key][2]:
            return db[key]
    return None


def extract_arts_effect(block: str) -> str:
    """Strip Arts title, Cost:, and Power: lines so only the Arts effect text remains."""
    lines = [ln.strip() for ln in block.split("\n") if ln.strip()]
    kept: List[str] = []
    for ln in lines:
        low = ln.lower()
        if low.startswith("arts:") or low.startswith("cost:") or low.startswith("power:"):
            continue
        # Strip leading "Effect:" prefix if present
        ln = re.sub(r"^effect:\s*", "", ln, flags=re.IGNORECASE).strip()
        if ln:
            kept.append(ln)
    return "\n".join(kept).strip()


def split_card_abilities(full_text: str, card_type: str) -> List[Tuple[str, str, str, str]]:
    """
    Split a card's Text into exportable overlay items:
      (suffix, header_label, header_style, body_text)
    header_style is one of: 'none', 'bloom', 'collab', 'oshi_skill', 'sp_oshi', 'oshi_stage'
    """
    # Strip standalone editorial/art-availability notes in [brackets] (e.g. Friendly PC's JP/EN art note)
    cleaned_text = re.sub(r"(?m)^\s*\[[^\]]+\]\s*$", "", full_text)
    cleaned_text = re.sub(r"\n{3,}", "\n\n", cleaned_text).strip()

    blocks = [b.strip() for b in re.split(r"\n\s*\n+", cleaned_text) if b.strip()]
    is_support = "support" in card_type.lower()

    # For Support cards (Tool, Event, Fan, Mascot, etc.), keep the clean combined text
    if is_support:
        return [("", "", "none", cleaned_text)]

    items: List[Tuple[str, str, str, str]] = []
    art_count = 0
    gift_count = 0

    for block in blocks:
        lines = block.split("\n")
        first = lines[0].strip()
        first_low = first.lower()
        rest = "\n".join(ln.strip() for ln in lines[1:] if ln.strip()).strip()

        if first_low.startswith("bloom effect"):
            if rest:
                items.append(("_bloom", "Bloom Effect:", "bloom", rest))
        elif first_low.startswith("collab effect"):
            if rest:
                items.append(("_collab", "Collab Effect:", "collab", rest))
        elif first_low.startswith("oshi stage skill"):
            if rest:
                items.append(("_oshi_stage", "Oshi Stage Skill:", "oshi_stage", rest))
        elif first_low.startswith("sp oshi skill") or ("oshi skill" in first_low and "once per game" in first_low):
            if rest:
                items.append(("_sp_oshi", "SP Oshi Skill:", "sp_oshi", rest))
        elif first_low.startswith("oshi skill"):
            if rest:
                items.append(("_oshi", "Oshi Skill:", "oshi_skill", rest))
        elif first_low.startswith("arts:"):
            eff = extract_arts_effect(block)
            if eff:
                art_count += 1
                items.append((f"_art{art_count}", "", "none", eff))
        elif first_low.startswith("gift:"):
            if rest:
                gift_count += 1
                sfx = "_gift" if gift_count == 1 else f"_gift{gift_count}"
                items.append((sfx, "Gift:", "gift", rest))
        elif first_low.startswith("extra:"):
            # Skip deck-building Extra notes unless it's the only text
            continue

    # Fallback: if no recognized sections (e.g. promo/vanilla with only one block), export full text
    if not items:
        return [("", "", "none", full_text.strip())]
    return items


def load_font(size: int, bold: bool = False) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    if bold:
        candidates = [
            r"C:\Windows\Fonts\segoeuib.ttf",
            r"C:\Windows\Fonts\arialbd.ttf",
            r"C:\Windows\Fonts\seguisb.ttf",
            "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
        ]
    else:
        candidates = [
            r"C:\Windows\Fonts\seguisb.ttf",
            r"C:\Windows\Fonts\segoeui.ttf",
            r"C:\Windows\Fonts\arial.ttf",
            "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        ]
    for fp in candidates:
        if os.path.exists(fp):
            try:
                return ImageFont.truetype(fp, size)
            except OSError:
                continue
    return ImageFont.load_default()


def parse_rich_lines(raw: str) -> List[List[Tuple[str, bool, bool]]]:
    """Parse [red]...[/red] markup into lines of (token, is_red, is_space)."""
    lines = raw.replace("\r", "").split("\n")
    result: List[List[Tuple[str, bool, bool]]] = []
    pattern = re.compile(r"\[red\]([\s\S]*?)\[/red\]")
    for line in lines:
        tokens: List[Tuple[str, bool, bool]] = []
        last = 0
        for m in pattern.finditer(line):
            if m.start() > last:
                _push_words(tokens, line[last : m.start()], False)
            _push_words(tokens, m.group(1), True)
            last = m.end()
        if last < len(line):
            _push_words(tokens, line[last:], False)
        result.append(tokens)
    return result


def _push_words(tokens: List[Tuple[str, bool, bool]], text: str, is_red: bool) -> None:
    for part in re.split(r"(\s+)", text):
        if part:
            tokens.append((part, is_red, bool(re.fullmatch(r"\s+", part))))


def wrap_rich_text(
    draw: ImageDraw.ImageDraw,
    raw: str,
    max_width: int,
    font: ImageFont.FreeTypeFont | ImageFont.ImageFont,
) -> List[List[Tuple[str, bool, bool]]]:
    paragraphs = parse_rich_lines(raw)
    wrapped: List[List[Tuple[str, bool, bool]]] = []
    for tokens in paragraphs:
        current: List[Tuple[str, bool, bool]] = []
        cur_w = 0.0
        for tok in tokens:
            w = draw.textlength(tok[0], font=font)
            if tok[2] and not current:
                continue
            if not tok[2] and cur_w + w > max_width and current:
                while current and current[-1][2]:
                    current.pop()
                wrapped.append(current)
                current = [tok]
                cur_w = w
            else:
                current.append(tok)
                cur_w += w
        while current and current[-1][2]:
            current.pop()
        wrapped.append(current)
    return wrapped


def lerp_rainbow(t: float) -> Tuple[int, int, int, int]:
    t = max(0.0, min(1.0, t))
    pos = t * (len(RAINBOW_STOPS) - 1)
    idx = int(pos)
    frac = pos - idx
    if idx >= len(RAINBOW_STOPS) - 1:
        r, g, b = RAINBOW_STOPS[-1]
        return (r, g, b, 255)
    c1 = RAINBOW_STOPS[idx]
    c2 = RAINBOW_STOPS[idx + 1]
    return (
        int(c1[0] + (c2[0] - c1[0]) * frac),
        int(c1[1] + (c2[1] - c1[1]) * frac),
        int(c1[2] + (c2[2] - c1[2]) * frac),
        255,
    )


def draw_rainbow_text(
    canvas: Image.Image,
    label: str,
    center_x: float,
    top_y: float,
    font: ImageFont.FreeTypeFont | ImageFont.ImageFont,
    align: str,
    left_x: float,
) -> None:
    probe = ImageDraw.Draw(canvas)
    text_w = max(1, int(probe.textlength(label, font=font)) + 4)
    bbox = probe.textbbox((0, 0), label, font=font)
    text_h = max(1, bbox[3] - bbox[1] + 8)

    mask = Image.new("L", (text_w, text_h), 0)
    md = ImageDraw.Draw(mask)
    md.text((0, -bbox[1] + 2), label, font=font, fill=255)

    grad = Image.new("RGBA", (text_w, text_h), (0, 0, 0, 0))
    gd = ImageDraw.Draw(grad)
    for x in range(text_w):
        color = lerp_rainbow(x / max(1, text_w - 1))
        gd.line([(x, 0), (x, text_h)], fill=color)

    paste_x = int(center_x - text_w / 2) if align == "center" else int(left_x)
    canvas.paste(grad, (paste_x, int(top_y)), mask)


def get_header_color(style: str, is_dark: bool) -> Tuple[int, int, int, int]:
    if is_dark:
        mapping = {
            "bloom": (96, 165, 250, 255),      # Blue
            "collab": (248, 113, 113, 255),    # Red
            "oshi_skill": (244, 114, 182, 255),# Pink
            "oshi_stage": (250, 204, 21, 255), # Yellow
            "gift": (74, 222, 128, 255),       # Green
        }
    else:
        mapping = {
            "bloom": (29, 78, 216, 255),       # Crisp Royal Blue
            "collab": (220, 38, 38, 255),      # Red
            "oshi_skill": (219, 39, 119, 255), # Pink
            "oshi_stage": (202, 138, 4, 255),  # Readable Gold/Yellow on white
            "gift": (22, 163, 74, 255),        # Crisp Green
        }
    return mapping.get(style, (17, 24, 39, 255))


def round_mask(size: Tuple[int, int], radius: int) -> Image.Image:
    mask = Image.new("L", size, 0)
    d = ImageDraw.Draw(mask)
    d.rounded_rectangle([0, 0, size[0], size[1]], radius=radius, fill=255)
    return mask


def render_overlay(
    card_img: Image.Image,
    text: str,
    side: str,
    header_label: str = "",
    header_style: str = "none",
    bottom_margin: int = 96,
    max_font: int = 42,
    card_width_pct: int = 39,
    bubble_opacity: int = 98,
    align: str = "center",
    theme: str = "white",
) -> Image.Image:
    canvas = Image.new("RGBA", (CANVAS_W, CANVAS_H), (0, 0, 0, 0))
    margin_x = 24
    margin_top = 20
    margin_bottom = 20
    gap = 24

    max_card_w = int(CANVAS_W * (card_width_pct / 100.0))
    max_card_h = CANVAS_H - margin_top - margin_bottom
    ratio = card_img.width / card_img.height

    card_w = max_card_w
    card_h = int(card_w / ratio)
    if card_h > max_card_h:
        card_h = max_card_h
        card_w = int(card_h * ratio)

    card_y = (CANVAS_H - card_h) // 2
    card_on_right = side == "L"  # Player A (left) plays -> card on RIGHT, bubble BOTTOM-LEFT
    card_x = (CANVAS_W - margin_x - card_w) if card_on_right else margin_x

    # Soft shadow behind card
    shadow = Image.new("RGBA", (CANVAS_W, CANVAS_H), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    sd.rounded_rectangle(
        [card_x, card_y + 8, card_x + card_w, card_y + card_h + 8],
        radius=24,
        fill=(0, 0, 0, 120),
    )
    shadow = shadow.filter(ImageFilter.GaussianBlur(14))
    canvas.alpha_composite(shadow)

    # Rounded card art
    resized = card_img.convert("RGBA").resize((card_w, card_h), Image.Resampling.LANCZOS)
    mask = round_mask((card_w, card_h), radius=24)
    canvas.paste(resized, (card_x, card_y), mask)

    # Bubble bounds
    bubble_x = margin_x if card_on_right else (card_x + card_w + gap)
    bubble_w = CANVAS_W - margin_x * 2 - card_w - gap
    pad_x = 36
    pad_y = 26
    inner_w = max(200, bubble_w - pad_x * 2)
    max_bubble_h = int(CANVAS_H * 0.48)

    has_header = bool(header_label)
    probe = ImageDraw.Draw(canvas)
    font_size = max_font
    body_font = load_font(font_size, bold=False)
    header_font = load_font(font_size + 4, bold=True)
    lines: List[List[Tuple[str, bool, bool]]] = []
    line_h = font_size * 1.32
    header_h = 0.0
    header_gap = 10.0 if has_header else 0.0

    while font_size >= 20:
        body_font = load_font(font_size, bold=False)
        header_font = load_font(font_size + 4, bold=True)
        header_h = (font_size + 4) * 1.2 if has_header else 0.0
        lines = wrap_rich_text(probe, text, inner_w, body_font)
        line_h = font_size * 1.32
        total_h = header_h + header_gap + len(lines) * line_h
        if total_h + pad_y * 2 <= max_bubble_h:
            break
        font_size -= 2

    total_body_h = len(lines) * line_h
    total_content_h = header_h + header_gap + total_body_h
    bubble_h = int(max(108, total_content_h + pad_y * 2))
    bubble_y = CANVAS_H - bottom_margin - bubble_h

    # Shadow behind bubble
    bshadow = Image.new("RGBA", (CANVAS_W, CANVAS_H), (0, 0, 0, 0))
    bsd = ImageDraw.Draw(bshadow)
    bsd.rounded_rectangle(
        [bubble_x, bubble_y + 6, bubble_x + bubble_w, bubble_y + bubble_h + 6],
        radius=32,
        fill=(0, 0, 0, 90),
    )
    bshadow = bshadow.filter(ImageFilter.GaussianBlur(12))
    canvas.alpha_composite(bshadow)

    # Bubble fill
    alpha = int(255 * (bubble_opacity / 100.0))
    is_dark = theme == "dark"
    fill = (15, 23, 42, alpha) if is_dark else (255, 255, 255, alpha)
    bubble_layer = Image.new("RGBA", (CANVAS_W, CANVAS_H), (0, 0, 0, 0))
    bd = ImageDraw.Draw(bubble_layer)
    bd.rounded_rectangle(
        [bubble_x, bubble_y, bubble_x + bubble_w, bubble_y + bubble_h],
        radius=32,
        fill=fill,
        outline=(148, 163, 184, 90) if is_dark else None,
        width=3 if is_dark else 0,
    )
    canvas.alpha_composite(bubble_layer)

    draw = ImageDraw.Draw(canvas)
    draw_y = bubble_y + (bubble_h - total_content_h) / 2.0

    # Optional colored/rainbow header above body text
    if has_header:
        if header_style == "sp_oshi":
            draw_rainbow_text(
                canvas=canvas,
                label=header_label,
                center_x=bubble_x + bubble_w / 2.0,
                top_y=draw_y,
                font=header_font,
                align=align,
                left_x=bubble_x + pad_x,
            )
        else:
            hdr_color = get_header_color(header_style, is_dark)
            hw = draw.textlength(header_label, font=header_font)
            hx = bubble_x + (bubble_w - hw) / 2.0 if align == "center" else bubble_x + pad_x
            draw.text((hx, draw_y), header_label, font=header_font, fill=hdr_color)
        draw_y += header_h + header_gap

    # Body text drawing
    base_color = (248, 250, 252, 255) if is_dark else (17, 24, 39, 255)
    red_color = (251, 113, 133, 255) if is_dark else (153, 27, 27, 255)

    for tokens in lines:
        line_w = sum(draw.textlength(t[0], font=body_font) for t in tokens)
        if align == "center":
            draw_x = bubble_x + (bubble_w - line_w) / 2.0
        else:
            draw_x = bubble_x + pad_x
        for tok, is_red, _ in tokens:
            draw.text((draw_x, draw_y), tok, font=body_font, fill=red_color if is_red else base_color)
            draw_x += draw.textlength(tok, font=body_font)
        draw_y += line_h

    return canvas


def main() -> None:
    parser = argparse.ArgumentParser(description="Generate mirrored CapCut card-effect overlays.")
    parser.add_argument("--folder", default="", help="Folder with card images (or keyword under Desktop/HoloDeck Cards).")
    parser.add_argument("--side", choices=["L", "R", "both", "l", "r", "B", "b"], default="", help="Which player side: L (card right), R (card left), or both.")
    parser.add_argument("--split", action="store_true", help="Split holomem/oshi cards into labeled ability overlays (Bloom/Collab/Oshi/Arts).")
    parser.add_argument("--bottom-margin", type=int, default=96, help="Pixels above bottom edge (default: 96).")
    parser.add_argument("--max-font", type=int, default=42, help="Max font size before auto-fit (default: 42).")
    parser.add_argument("--card-width", type=int, default=39, help="Card width percent of 1920px canvas (default: 39).")
    parser.add_argument("--opacity", type=int, default=98, help="Bubble opacity percent (default: 98).")
    parser.add_argument("--align", choices=["center", "left"], default="center", help="Bubble text alignment.")
    parser.add_argument("--theme", choices=["white", "dark"], default="white", help="Bubble style.")
    parser.add_argument("--open", action="store_true", help="Open overlays folder when finished.")
    args = parser.parse_args()

    repo_root = find_repo_root()
    data_dir = repo_root / "data"
    if not data_dir.is_dir():
        print(f"Could not find data folder at: {data_dir}")
        sys.exit(1)

    target = args.folder.strip().strip('"')
    if not target:
        target = input("Card folder path (or keyword inside Desktop\\HoloDeck Cards): ").strip().strip('"')
    if not target:
        print("No folder provided. Exiting.")
        return

    folder = Path(target)
    if not folder.is_dir():
        desktop = Path(os.path.join(os.path.expanduser("~"), "Desktop"))
        candidate = desktop / "HoloDeck Cards" / target
        if candidate.is_dir():
            folder = candidate
        else:
            print(f"Folder not found: {target}")
            sys.exit(1)

    images = sorted(
        p for p in folder.iterdir()
        if p.is_file() and p.suffix.lower() in IMAGE_EXTS
    )
    if not images:
        subfolders = sorted(p.name for p in folder.iterdir() if p.is_dir() and p.name.lower() != "overlays")
        print(f"No card images found in {folder}")
        if subfolders:
            print(f"Subfolders found: {', '.join(subfolders)}  (run again and enter one of those names)")
        return

    side_choice = args.side.strip().upper()
    if not side_choice:
        print("\nWhich player side is using these cards?")
        print("  [L] Left player  -> card on RIGHT, bubble bottom-left")
        print("  [R] Right player -> card on LEFT,  bubble bottom-right")
        print("  [B] Both sides   -> exports _L and _R")
        side_choice = input("Side (L/R/B, default L): ").strip().upper() or "L"

    if side_choice == "L":
        sides = ("L",)
    elif side_choice == "R":
        sides = ("R",)
    elif side_choice in ("B", "BOTH"):
        sides = ("L", "R")
    else:
        print(f"Unknown side '{side_choice}'. Use L, R, or B.")
        return

    print(f"\nLoading CSV database from {data_dir} ...")
    db = load_csv_database(data_dir)
    print(f"Loaded {len(db)} unique Setcode entries.")

    out_dir = folder / "overlays"
    out_dir.mkdir(exist_ok=True)

    exported = 0
    skipped = []
    for img_path in images:
        match = lookup_card_entry(img_path.stem, db)
        if not match:
            skipped.append(img_path.name)
            continue
        setcode, card_type, full_text = match
        card_img = Image.open(img_path)

        if args.split:
            variants = split_card_abilities(full_text, card_type)
        else:
            variants = [("", "", "none", full_text)]

        for suffix, header_label, header_style, body_text in variants:
            for side in sides:
                out_name = f"{img_path.stem}{suffix}_{side}.png"
                overlay = render_overlay(
                    card_img=card_img,
                    text=body_text,
                    side=side,
                    header_label=header_label,
                    header_style=header_style,
                    bottom_margin=args.bottom_margin,
                    max_font=args.max_font,
                    card_width_pct=args.card_width,
                    bubble_opacity=args.opacity,
                    align=args.align,
                    theme=args.theme,
                )
                overlay.save(out_dir / out_name, "PNG")
                exported += 1
        labels = ", ".join(v[1] or (v[0].lstrip("_") or "full") for v in variants)
        print(f"  [OK] {img_path.name} -> {setcode} [{labels}] ({len(variants) * len(sides)} file(s))")

    print(f"\nExported {exported} overlay PNG(s) to:\n  {out_dir}")
    if skipped:
        print(f"Skipped (no CSV Text match): {', '.join(skipped)}")

    if args.open and sys.platform.startswith("win"):
        os.startfile(str(out_dir))


if __name__ == "__main__":
    main()
