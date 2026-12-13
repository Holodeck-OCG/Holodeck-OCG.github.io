"""Build the local Tabler Icons subset used by css/icons.css.

The site only needs ~60 of Tabler's ~5,900 icons, but the upstream webfont is
800 KB and its CSS 248 KB. This script scans the HTML/JS for the `ti-*` names
that are actually used, subsets the font to those codepoints, and writes:

    css/icons.css                 (only the rules for the used icons)
    fonts/tabler-icons-subset.woff2

Run it after adding a new `ti-*` icon anywhere in the markup or scripts:

    pip install fonttools brotli
    python tools/build-icons-subset.py

Tabler Icons is MIT licensed: https://github.com/tabler/tabler-icons
"""
import os
import re
import sys
import tempfile
import urllib.request

TABLER_VERSION = "3.31.0"
CDN = f"https://cdn.jsdelivr.net/npm/@tabler/icons-webfont@{TABLER_VERSION}/dist"

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CSS_OUT = os.path.join(ROOT, "css", "icons.css")
FONT_OUT = os.path.join(ROOT, "fonts", "tabler-icons-subset.woff2")

SKIP_DIRS = {".git", "node_modules", "data", "images", "fonts", "holodeck-api"}

ICON_RE = re.compile(r"(?<![\w-])(ti-[a-z0-9]+(?:-[a-z0-9]+)*)")


def used_icons():
    found = set()
    for base, dirs, files in os.walk(ROOT):
        dirs[:] = [d for d in dirs if d not in SKIP_DIRS and not d.startswith(".")]
        for name in files:
            if not name.endswith((".html", ".js")):
                continue
            with open(os.path.join(base, name), encoding="utf-8", errors="ignore") as fh:
                found.update(ICON_RE.findall(fh.read()))
    return sorted(found)


def download(url, dest):
    if not os.path.exists(dest):
        urllib.request.urlretrieve(url, dest)
    return dest


def main():
    try:
        from fontTools import subset  # noqa: F401
    except ImportError:
        sys.exit("fonttools is required: pip install fonttools brotli")

    cache = os.path.join(tempfile.gettempdir(), "holodeck-tabler")
    os.makedirs(cache, exist_ok=True)
    css_path = download(f"{CDN}/tabler-icons.min.css", os.path.join(cache, "tabler-icons.min.css"))
    font_path = download(f"{CDN}/fonts/tabler-icons.woff2", os.path.join(cache, "tabler-icons.woff2"))

    upstream = open(css_path, encoding="utf-8").read()
    rules = dict(re.findall(r'\.(ti-[a-z0-9-]+):before\{content:"\\([0-9a-f]{4,6})"\}', upstream))

    icons = used_icons()
    missing = [name for name in icons if name not in rules]
    if missing:
        sys.exit("Unknown ti-* names (typo or not in Tabler %s): %s" % (TABLER_VERSION, ", ".join(missing)))

    codepoints = sorted({int(rules[name], 16) for name in icons})
    os.makedirs(os.path.dirname(FONT_OUT), exist_ok=True)
    subset.main([
        font_path,
        "--unicodes=" + ",".join(f"U+{cp:04X}" for cp in codepoints),
        "--flavor=woff2",
        "--layout-features=*",
        "--no-hinting",
        "--desubroutinize",
        f"--output-file={FONT_OUT}",
    ])

    base = (
        '.ti{font-family:"tabler-icons" !important;speak:none;font-style:normal;'
        "font-weight:normal;font-variant:normal;text-transform:none;line-height:1;"
        "-webkit-font-smoothing:antialiased;-moz-osx-font-smoothing:grayscale}"
    )
    header = (
        f"/*! Tabler Icons {TABLER_VERSION} - subset of the icons HoloDeck uses.\n"
        " *  License: MIT - https://github.com/tabler/tabler-icons/blob/master/LICENSE\n"
        " *  Regenerate with tools/build-icons-subset.py after adding a new ti-* icon.\n"
        " */\n"
        '@font-face{font-family:"tabler-icons";font-style:normal;font-weight:400;'
        'font-display:swap;'
        'src:url("../fonts/tabler-icons-subset.woff2") format("woff2")}\n'
    )
    body = "".join(f'.{name}:before{{content:"\\{rules[name]}"}}' for name in icons)
    with open(CSS_OUT, "w", encoding="utf-8", newline="\n") as fh:
        fh.write(header + base + body + "\n")

    print(f"{len(icons)} icons -> {os.path.getsize(FONT_OUT) / 1024:.1f} KB font, "
          f"{os.path.getsize(CSS_OUT) / 1024:.1f} KB css")


if __name__ == "__main__":
    main()
