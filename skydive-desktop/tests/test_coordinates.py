
from skydive_mcp.coordinates import (
    CaptureMeta,
    CoordinateMapper,
    VirtualScreen,
    compute_scale,
    normalized_to_physical,
    physical_to_normalized,
    physical_to_screenshot,
    resolve_target_point,
    screenshot_to_physical,
)


def test_compute_scale_down():
    w, h, sx, sy = compute_scale(1920, 1080, max_width=960, max_height=900)
    assert w == 960
    assert h == 540
    assert abs(sx - 0.5) < 1e-9
    assert abs(sy - 0.5) < 1e-9


def test_virtual_desk_negative_origin_roundtrip():
    vs = VirtualScreen(x=-1280, y=0, width=3200, height=1080)
    # 副屏左上角
    nx, ny = physical_to_normalized(-1280, 0, vs)
    assert nx == 0 and ny == 0
    px, py = normalized_to_physical(nx, ny, vs)
    assert px == -1280 and py == 0
    # 主屏某点
    nx2, ny2 = physical_to_normalized(960, 540, vs)
    px2, py2 = normalized_to_physical(nx2, ny2, vs)
    assert abs(px2 - 960) <= 1
    assert abs(py2 - 540) <= 1


def test_screenshot_pixel_reverse_mapping():
    meta = CaptureMeta(
        physical_x=-1280,
        physical_y=0,
        physical_width=1280,
        physical_height=1024,
        image_width=640,
        image_height=512,
        scale_x=0.5,
        scale_y=0.5,
        dpi_scale=1.0,
    )
    px, py = screenshot_to_physical(100, 200, meta)
    assert px == -1280 + 200
    assert py == 0 + 400
    sx, sy = physical_to_screenshot(px, py, meta)
    assert abs(sx - 100) < 1e-6
    assert abs(sy - 200) < 1e-6


def test_resolve_target_prefers_physical_then_image():
    mapper = CoordinateMapper(virtual=VirtualScreen(0, 0, 1920, 1080))
    mapper.remember_capture(
        CaptureMeta(0, 0, 1920, 1080, 960, 540, 0.5, 0.5)
    )
    assert resolve_target_point(physical_x=10, physical_y=20, mapper=mapper) == (10, 20)
    assert resolve_target_point(image_x=100, image_y=50, mapper=mapper) == (200, 100)
