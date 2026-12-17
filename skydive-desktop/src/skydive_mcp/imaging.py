"""截图编码与哈希工具（PNG / JPEG / WebP）。"""

from __future__ import annotations

import hashlib
import io

from PIL import Image

_MIME = {"png": "image/png", "jpeg": "image/jpeg", "webp": "image/webp"}


def normalize_format(image_format: str | None) -> str:
    fmt = (image_format or "png").strip().lower()
    if fmt == "jpg":
        fmt = "jpeg"
    if fmt not in _MIME:
        raise ValueError(f"不支持的图片格式：{image_format}（支持 png/jpeg/webp）")
    return fmt


def mime_for(image_format: str | None) -> str:
    return _MIME[normalize_format(image_format)]


def encode_image(
    img: Image.Image, *, image_format: str = "png", quality: int = 80
) -> tuple[bytes, str]:
    """返回 (图片字节, MIME)。JPEG 质量低但传输体积小，PNG 保持无损。"""
    fmt = normalize_format(image_format)
    q = max(1, min(100, int(quality)))
    buf = io.BytesIO()
    if fmt == "png":
        img.save(buf, format="PNG", compress_level=1)
    elif fmt == "jpeg":
        if img.mode != "RGB":
            img = img.convert("RGB")
        img.save(buf, format="JPEG", quality=q)
    else:
        img.save(buf, format="WEBP", quality=q, method=1)
    return buf.getvalue(), _MIME[fmt]


def sha256_hex(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()
