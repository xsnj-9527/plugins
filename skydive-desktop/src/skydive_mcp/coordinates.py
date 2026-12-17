"""Windows 虚拟桌面 / 高分屏 DPI 坐标换算（纯函数，易测）。"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any


@dataclass(frozen=True)
class VirtualScreen:
    """虚拟桌面物理像素边界（可含负坐标副屏）。"""

    x: int
    y: int
    width: int
    height: int

    @property
    def right(self) -> int:
        return self.x + self.width

    @property
    def bottom(self) -> int:
        return self.y + self.height


@dataclass(frozen=True)
class CaptureMeta:
    """一次截图的坐标映射元数据。"""

    physical_x: int
    physical_y: int
    physical_width: int
    physical_height: int
    image_width: int
    image_height: int
    scale_x: float
    scale_y: float
    dpi_scale: float = 1.0
    monitor_index: int | None = None
    label: str = ""

    def to_dict(self) -> dict[str, Any]:
        return {
            "物理原点X": self.physical_x,
            "物理原点Y": self.physical_y,
            "物理宽度": self.physical_width,
            "物理高度": self.physical_height,
            "图像宽度": self.image_width,
            "图像高度": self.image_height,
            "缩放比X": round(self.scale_x, 6),
            "缩放比Y": round(self.scale_y, 6),
            "DPI缩放": round(self.dpi_scale, 4),
            "显示器索引": self.monitor_index,
            "标签": self.label,
            "说明": "截图像素坐标可按 scale 与物理原点换算为物理屏幕坐标",
        }


@dataclass
class CoordinateMapper:
    """维护虚拟桌面与最近一次截图的映射。"""

    virtual: VirtualScreen = field(
        default_factory=lambda: VirtualScreen(0, 0, 1920, 1080)
    )
    last_capture: CaptureMeta | None = None

    def set_virtual(self, x: int, y: int, width: int, height: int) -> None:
        self.virtual = VirtualScreen(x, y, width, height)

    def remember_capture(self, meta: CaptureMeta) -> None:
        self.last_capture = meta


def compute_scale(
    physical_width: int,
    physical_height: int,
    max_width: int | None = None,
    max_height: int | None = None,
) -> tuple[int, int, float, float]:
    """按最大宽高限制计算输出尺寸与缩放比（输出/物理）。"""
    if physical_width <= 0 or physical_height <= 0:
        raise ValueError("物理尺寸必须为正数")
    out_w, out_h = physical_width, physical_height
    scale = 1.0
    if max_width and out_w > max_width:
        scale = min(scale, max_width / out_w)
    if max_height and out_h > max_height:
        scale = min(scale, max_height / out_h)
    if scale < 1.0:
        out_w = max(1, int(round(physical_width * scale)))
        out_h = max(1, int(round(physical_height * scale)))
    scale_x = out_w / physical_width
    scale_y = out_h / physical_height
    return out_w, out_h, scale_x, scale_y


def intersect_region(
    base_x: int,
    base_y: int,
    base_w: int,
    base_h: int,
    region: list[int] | tuple[int, ...] | None,
) -> tuple[int, int, int, int]:
    """把物理屏幕坐标 region=[x,y,w,h] 与截屏范围求交集。"""
    if region is None:
        return base_x, base_y, base_w, base_h
    if len(region) != 4:
        raise ValueError("region 必须是 [x, y, 宽, 高] 四个整数（物理像素）")
    rx, ry, rw, rh = (int(v) for v in region)
    if rw <= 0 or rh <= 0:
        raise ValueError("region 宽高必须为正数")
    x1 = max(base_x, rx)
    y1 = max(base_y, ry)
    x2 = min(base_x + base_w, rx + rw)
    y2 = min(base_y + base_h, ry + rh)
    if x2 <= x1 or y2 <= y1:
        raise ValueError("region 与截屏范围没有交集")
    return x1, y1, x2 - x1, y2 - y1


def physical_to_normalized(
    x: int,
    y: int,
    virtual: VirtualScreen,
) -> tuple[int, int]:
    """物理像素 -> Win32 归一化坐标 0..65535（配合 MOUSEEVENTF_VIRTUALDESK）。"""
    if virtual.width <= 0 or virtual.height <= 0:
        raise ValueError("虚拟桌面尺寸无效")
    # 官方映射：((pixel - origin) * 65535) / (extent - 1) 对单像素边界更稳
    nx = int(round((x - virtual.x) * 65535 / max(virtual.width - 1, 1)))
    ny = int(round((y - virtual.y) * 65535 / max(virtual.height - 1, 1)))
    return max(0, min(65535, nx)), max(0, min(65535, ny))


def normalized_to_physical(
    nx: int,
    ny: int,
    virtual: VirtualScreen,
) -> tuple[int, int]:
    """归一化 0..65535 -> 物理像素。"""
    x = int(round(virtual.x + nx * max(virtual.width - 1, 1) / 65535))
    y = int(round(virtual.y + ny * max(virtual.height - 1, 1) / 65535))
    return x, y


def screenshot_to_physical(
    sx: float,
    sy: float,
    meta: CaptureMeta,
) -> tuple[int, int]:
    """上次截图内像素坐标 -> 物理屏幕坐标。"""
    if meta.scale_x == 0 or meta.scale_y == 0:
        raise ValueError("截图缩放比无效")
    px = int(round(meta.physical_x + sx / meta.scale_x))
    py = int(round(meta.physical_y + sy / meta.scale_y))
    return px, py


def physical_to_screenshot(
    px: int,
    py: int,
    meta: CaptureMeta,
) -> tuple[float, float]:
    """物理屏幕坐标 -> 截图像素坐标。"""
    sx = (px - meta.physical_x) * meta.scale_x
    sy = (py - meta.physical_y) * meta.scale_y
    return sx, sy


def resolve_target_point(
    *,
    physical_x: int | None = None,
    physical_y: int | None = None,
    image_x: float | None = None,
    image_y: float | None = None,
    mapper: CoordinateMapper,
) -> tuple[int, int]:
    """解析操控目标点：优先物理坐标，否则用上次截图像素坐标换算。"""
    if physical_x is not None and physical_y is not None:
        return int(physical_x), int(physical_y)
    if image_x is not None and image_y is not None:
        if mapper.last_capture is None:
            raise ValueError(
                "尚未截图，无法使用截图像素坐标。请先调用 capture_screen / capture_window，"
                "或直接传入 physical_x / physical_y。"
            )
        return screenshot_to_physical(image_x, image_y, mapper.last_capture)
    raise ValueError("必须提供 physical_x/physical_y 或 image_x/image_y")
