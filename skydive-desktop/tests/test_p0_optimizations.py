"""P0 优化单元测试：编码、裁剪、哈希变化、按键别名。"""

from __future__ import annotations

import io

import pytest
from PIL import Image

from skydive_mcp.coordinates import intersect_region
from skydive_mcp.imaging import encode_image, mime_for, normalize_format, sha256_hex


def test_imaging_formats_and_magic():
    img = Image.new("RGB", (120, 80), (200, 120, 40))
    png, png_mime = encode_image(img, image_format="png")
    jpg, jpg_mime = encode_image(img, image_format="jpg", quality=60)
    webp, webp_mime = encode_image(img, image_format="webp", quality=60)
    assert png.startswith(b"\x89PNG") and png_mime == "image/png"
    assert jpg.startswith(b"\xff\xd8") and jpg_mime == "image/jpeg"
    assert webp[:4] == b"RIFF" and webp_mime == "image/webp"
    assert mime_for("JPEG") == "image/jpeg"
    assert normalize_format("jpg") == "jpeg"
    assert len(sha256_hex(png)) == 64
    with pytest.raises(ValueError):
        normalize_format("bmp")


def test_intersect_region():
    assert intersect_region(0, 0, 1920, 1080, [100, 50, 300, 200]) == (100, 50, 300, 200)
    assert intersect_region(0, 0, 1920, 1080, [-50, -20, 100, 100]) == (0, 0, 50, 80)
    assert intersect_region(-1280, 0, 1280, 1024, None) == (-1280, 0, 1280, 1024)
    with pytest.raises(ValueError):
        intersect_region(0, 0, 100, 100, [200, 200, 10, 10])
    with pytest.raises(ValueError):
        intersect_region(0, 0, 100, 100, [10, 10])
    with pytest.raises(ValueError):
        intersect_region(0, 0, 100, 100, [10, 10, 0, 10])


def test_mock_jpeg_crop_and_region_meta(backend):
    shot = backend.capture_screen(
        monitor_index=0, region=[100, 100, 400, 300],
        max_width=200, max_height=200, image_format="jpeg", quality=70,
    )
    assert shot.mime == "image/jpeg"
    assert shot.png_bytes.startswith(b"\xff\xd8")
    assert shot.meta.physical_x == 100
    assert shot.meta.physical_y == 100
    assert shot.meta.physical_width == 400
    assert shot.meta.physical_height == 300
    assert (shot.meta.image_width, shot.meta.image_height) == (200, 150)
    assert shot.capture_ms == 0.0  # Mock 不走真实采集
    img = Image.open(io.BytesIO(shot.png_bytes))
    assert img.format == "JPEG" and img.size == (200, 150)


def test_mock_changed_flag_and_hash_change(backend):
    first = backend.capture_screen(monitor_index=0, image_format="jpeg")
    second = backend.capture_screen(monitor_index=0, image_format="jpeg")
    assert first.changed is True
    assert second.changed is False
    assert first.sha256 == second.sha256
    h1 = backend.get_screen_hash(monitor_index=0)
    backend.mouse_move(500, 400)
    h2 = backend.get_screen_hash(monitor_index=0)
    assert h1 != h2
    third = backend.capture_screen(monitor_index=0, image_format="jpeg")
    assert third.changed is True


def test_key_aliases_and_extended_keys():
    from skydive_mcp.backends.windows import _EXTENDED_VKS, _normalize_key_name, _vk_map

    assert _normalize_key_name("Delete") == "delete"
    assert _normalize_key_name("删除") == "delete"
    assert _normalize_key_name("控制") == "ctrl"
    assert _normalize_key_name("回车") == "enter"
    assert _normalize_key_name("结尾") == "end"
    vk = _vk_map()
    assert vk["delete"] == 0x2E
    assert vk["end"] == 0x23
    assert {0x2E, 0x23, 0x24, 0x21, 0x22, 0x25, 0x26, 0x27, 0x28} <= _EXTENDED_VKS


def test_mock_mouse_move_duration_recorded(backend):
    backend.mouse_move(10, 20, duration_ms=120)
    assert backend.actions[-1]["duration_ms"] == 120
