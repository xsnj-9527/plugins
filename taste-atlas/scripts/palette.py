#!/usr/bin/env python3
"""Sample a reference image's palette: dominant colors with hex + share.

Usage: palette.py <image> [n_colors]
Prints markdown table rows ready to paste into a style card.
Deterministic on purpose: color facts come from pixels, not from a model's guess.
"""
import sys
from collections import Counter

from PIL import Image


def main() -> None:
    if len(sys.argv) < 2:
        sys.exit("usage: palette.py <image> [n_colors]")
    path = sys.argv[1]
    n = int(sys.argv[2]) if len(sys.argv) > 2 else 8

    img = Image.open(path).convert("RGB")
    w, h = img.size
    small = img.copy()
    small.thumbnail((256, 256))
    # Median-cut quantization, then count shares in the quantized image.
    q = small.quantize(colors=n, method=Image.Quantize.MEDIANCUT)
    palette = q.getpalette()
    counts = Counter(q.getdata())
    total = sum(counts.values())

    print(f"image: {path} ({w}x{h})")
    print("| hex | share |")
    print("|---|---|")
    for idx, cnt in counts.most_common():
        r, g, b = palette[idx * 3 : idx * 3 + 3]
        print(f"| `#{r:02X}{g:02X}{b:02X}` | {cnt / total * 100:.1f}% |")


if __name__ == "__main__":
    main()
