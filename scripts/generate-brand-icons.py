#!/usr/bin/env python3
"""Generate traverse.news brand favicons (PNG + multi-size ICO).

Palette from src/app/globals.css:
  --paper #f4edde, --ink #1c1712, --mint #7fd6cf
Mark: bold geometric masthead "T" + mint period (echoes the wordmark).
"""

from __future__ import annotations

import struct
from pathlib import Path

from PIL import Image, ImageDraw

PAPER = (0xF4, 0xED, 0xDE, 255)
INK = (0x1C, 0x17, 0x12, 255)
MINT = (0x7F, 0xD6, 0xCF, 255)

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / "public"
# Remove the App Router file convention so Next.js cannot keep serving the
# stock triangle from src/app/favicon.ico. All brand icons live in public/.
APP_FAVICON = ROOT / "src" / "app" / "favicon.ico"


def draw_mark(size: int) -> Image.Image:
  """Ink square, cream geometric T, mint period — readable at 16–192px."""
  img = Image.new("RGBA", (size, size), INK)
  draw = ImageDraw.Draw(img)

  # Outer margin keeps the mark from kissing the edge in browser chrome.
  margin = max(1, round(size * 0.10))
  # Stem width ~22% of inner area; crossbar ~28% of height.
  inner = size - 2 * margin
  stem_w = max(2, round(inner * 0.22))
  bar_h = max(2, round(inner * 0.22))
  # Slight optical lift: crossbar a hair below the top margin.
  bar_top = margin + max(0, round(size * 0.02))
  bar_bottom = bar_top + bar_h
  stem_left = (size - stem_w) // 2
  stem_right = stem_left + stem_w
  stem_bottom = size - margin - max(1, round(size * 0.06))

  # Crossbar
  draw.rectangle(
    [margin, bar_top, size - margin - 1, bar_bottom - 1],
    fill=PAPER,
  )
  # Stem
  draw.rectangle(
    [stem_left, bar_top, stem_right - 1, stem_bottom - 1],
    fill=PAPER,
  )

  # Mint period — wordmark accent, bottom-right of the glyph cell.
  dot = max(2, round(size * 0.10))
  if size <= 16:
    # At 16px a 2px mint square reads as the period without crowding the T.
    dot = 2
    dx = size - margin - dot
    dy = size - margin - dot
  else:
    dx = size - margin - dot - max(0, round(size * 0.02))
    dy = size - margin - dot - max(0, round(size * 0.02))
  draw.rectangle([dx, dy, dx + dot - 1, dy + dot - 1], fill=MINT)

  return img


def png_bytes(img: Image.Image) -> bytes:
  """Encode RGBA image as PNG (no external deps beyond Pillow)."""
  import io

  buf = io.BytesIO()
  img.save(buf, format="PNG", optimize=True)
  return buf.getvalue()


def write_ico(path: Path, images: list[Image.Image]) -> None:
  """Write a multi-size ICO with PNG-compressed frames (Vista+)."""
  entries: list[tuple[int, int, bytes]] = []
  for im in images:
    assert im.size[0] == im.size[1]
    raw = png_bytes(im)
    w, h = im.size
    # ICO width/height bytes: 0 means 256.
    entries.append((0 if w >= 256 else w, 0 if h >= 256 else h, raw))

  # ICONDIR + ICONDIRENTRY * n + image data
  count = len(entries)
  header = struct.pack("<HHH", 0, 1, count)  # reserved, type=1 (icon), count
  offset = 6 + 16 * count
  dir_entries = b""
  payloads = b""
  for w, h, data in entries:
    dir_entries += struct.pack(
      "<BBBBHHII",
      w,
      h,
      0,  # color count
      0,  # reserved
      1,  # planes
      32,  # bit count
      len(data),
      offset,
    )
    payloads += data
    offset += len(data)

  path.write_bytes(header + dir_entries + payloads)


def main() -> None:
  PUBLIC.mkdir(parents=True, exist_ok=True)

  sizes = {
    16: None,
    32: None,
    48: PUBLIC / "favicon-48x48.png",
    180: PUBLIC / "apple-touch-icon.png",
    192: PUBLIC / "favicon-192x192.png",
  }

  rendered: dict[int, Image.Image] = {}
  for size, out in sizes.items():
    img = draw_mark(size)
    rendered[size] = img
    if out is not None:
      img.save(out, format="PNG", optimize=True)
      print(f"wrote {out.relative_to(ROOT)} ({size}x{size})")

  ico_frames = [rendered[16], rendered[32], rendered[48]]
  public_ico = PUBLIC / "favicon.ico"
  write_ico(public_ico, ico_frames)
  print(f"wrote {public_ico.relative_to(ROOT)} (16/32/48)")

  if APP_FAVICON.exists():
    APP_FAVICON.unlink()
    print(f"removed {APP_FAVICON.relative_to(ROOT)} (stock Next.js default)")


if __name__ == "__main__":
  main()
