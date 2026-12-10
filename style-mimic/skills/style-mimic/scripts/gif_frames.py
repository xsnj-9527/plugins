#!/usr/bin/env python3
"""Extract keyframes + timing stats from an animated GIF/WebP.

Usage: gif_frames.py <animation> <out_dir> [max_frames]
Models cannot watch motion; this turns motion into frames + numbers
(frame count, per-frame duration, fps, total length, loop count)
that can go into a style card.
"""
import os
import sys

from PIL import Image, ImageSequence


def main() -> None:
    if len(sys.argv) < 3:
        sys.exit("usage: gif_frames.py <animation> <out_dir> [max_frames]")
    path, out_dir = sys.argv[1], sys.argv[2]
    max_frames = int(sys.argv[3]) if len(sys.argv) > 3 else 8
    os.makedirs(out_dir, exist_ok=True)

    img = Image.open(path)
    durations = []
    frames = []
    for frame in ImageSequence.Iterator(img):
        durations.append(frame.info.get("duration", 0))
        frames.append(frame.convert("RGB").copy())

    total_ms = sum(durations)
    loop = img.info.get("loop", "unknown")
    print(f"animation: {path} ({img.size[0]}x{img.size[1]})")
    print(f"frames: {len(frames)}  total: {total_ms}ms  loop: {loop}")
    if durations and total_ms > 0:
        print(f"frame durations ms: min={min(durations)} max={max(durations)} "
              f"avg={total_ms / len(durations):.0f} (~{1000 / (total_ms / len(durations)):.1f} fps)")
    elif len(frames) <= 1:
        print("WARNING: single frame — animation was flattened in transit; "
              "motion must be inferred from pose, timing unknown.")

    # Evenly spaced keyframes, always including first and last.
    if len(frames) <= max_frames:
        picks = list(range(len(frames)))
    else:
        step = (len(frames) - 1) / (max_frames - 1)
        picks = sorted({round(i * step) for i in range(max_frames)})
    for i in picks:
        out = os.path.join(out_dir, f"frame-{i:03d}.png")
        frames[i].save(out)
        print(f"saved {out} (t={sum(durations[:i])}ms)")


if __name__ == "__main__":
    main()
