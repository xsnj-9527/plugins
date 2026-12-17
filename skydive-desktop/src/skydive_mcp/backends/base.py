"""桌面操控后端抽象接口。"""

from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import Any

from skydive_mcp.coordinates import CaptureMeta, VirtualScreen


@dataclass
class WindowInfo:
    title: str
    pid: int
    hwnd: int
    x: int
    y: int
    width: int
    height: int
    process_name: str = ""
    dpi_scale: float = 1.0
    is_active: bool = False

    def to_dict(self) -> dict[str, Any]:
        return {
            "标题": self.title,
            "进程ID": self.pid,
            "句柄": self.hwnd,
            "进程名": self.process_name,
            "X": self.x,
            "Y": self.y,
            "宽度": self.width,
            "高度": self.height,
            "DPI缩放": self.dpi_scale,
            "是否活动": self.is_active,
        }


@dataclass
class UIElement:
    name: str
    control_type: str
    automation_id: str = ""
    x: int = 0
    y: int = 0
    width: int = 0
    height: int = 0
    center_x: int = 0
    center_y: int = 0
    enabled: bool = True
    path: str = ""

    def to_dict(self) -> dict[str, Any]:
        return {
            "名称": self.name,
            "类型": self.control_type,
            "AutomationId": self.automation_id,
            "边界": {"X": self.x, "Y": self.y, "宽度": self.width, "高度": self.height},
            "中心点": {"X": self.center_x, "Y": self.center_y},
            "可用": self.enabled,
            "路径": self.path,
        }


@dataclass
class Annotation:
    id: str
    x: int
    y: int
    width: int
    height: int
    label: str = ""
    color: str = "#C45C26"
    duration_ms: int = 3000


@dataclass
class ScreenshotResult:
    # 字段名保留 png_bytes 兼容旧调用方，内容按 mime 可能是 JPEG/WebP。
    png_bytes: bytes
    meta: CaptureMeta
    note: str = ""
    mime: str = "image/png"
    sha256: str = ""
    changed: bool | None = None
    capture_ms: float = 0.0
    encode_ms: float = 0.0


class DesktopBackend(ABC):
    """截屏 / 窗口 UIA / 键鼠 / 屏幕标注 后端。"""

    @abstractmethod
    def get_virtual_screen(self) -> VirtualScreen: ...

    @abstractmethod
    def get_screen_info(self) -> dict[str, Any]: ...

    @abstractmethod
    def capture_screen(
        self,
        *,
        monitor_index: int | None = None,
        virtual_desktop: bool = False,
        max_width: int | None = None,
        max_height: int | None = None,
        show_grid: bool = False,
        grid_step: int = 100,
        image_format: str | None = None,
        quality: int | None = None,
        region: list[int] | None = None,
    ) -> ScreenshotResult: ...

    @abstractmethod
    def capture_window(
        self,
        *,
        hwnd: int | None = None,
        title_contains: str | None = None,
        max_width: int | None = None,
        max_height: int | None = None,
        show_grid: bool = False,
        grid_step: int = 100,
        image_format: str | None = None,
        quality: int | None = None,
    ) -> ScreenshotResult: ...

    def get_screen_hash(
        self,
        *,
        monitor_index: int | None = None,
        virtual_desktop: bool = False,
        region: list[int] | None = None,
    ) -> str:
        """默认实现：缩小截屏后取哈希；Windows 后端覆盖为原始帧哈希。"""
        import hashlib

        shot = self.capture_screen(
            monitor_index=monitor_index,
            virtual_desktop=virtual_desktop,
            max_width=160,
            max_height=160,
            region=region,
            image_format="png",
        )
        return hashlib.sha256(shot.png_bytes).hexdigest()

    @abstractmethod
    def list_windows(self) -> list[WindowInfo]: ...

    @abstractmethod
    def get_active_window(self) -> WindowInfo | None: ...

    @abstractmethod
    def get_ui_tree(
        self,
        *,
        hwnd: int | None = None,
        depth: int = 3,
        keyword: str | None = None,
        interactive_only: bool = False,
    ) -> list[UIElement]: ...

    @abstractmethod
    def find_ui_element(
        self,
        *,
        name: str | None = None,
        control_type: str | None = None,
        automation_id: str | None = None,
        hwnd: int | None = None,
    ) -> UIElement | None: ...

    @abstractmethod
    def mouse_move(self, x: int, y: int, duration_ms: int | None = None) -> None: ...

    @abstractmethod
    def mouse_click(self, x: int, y: int, button: str = "left") -> None: ...

    @abstractmethod
    def mouse_double_click(self, x: int, y: int, button: str = "left") -> None: ...

    @abstractmethod
    def mouse_drag(
        self, x1: int, y1: int, x2: int, y2: int, button: str = "left"
    ) -> None: ...

    @abstractmethod
    def mouse_scroll(self, x: int, y: int, dy: int = 0, dx: int = 0) -> None: ...

    @abstractmethod
    def type_text(self, text: str) -> None: ...

    @abstractmethod
    def press_keys(self, keys: list[str]) -> None: ...

    @abstractmethod
    def wait(self, ms: int) -> None: ...

    @abstractmethod
    def annotate_screen(
        self,
        items: list[dict[str, Any]],
        *,
        clear_existing: bool = False,
    ) -> list[str]: ...

    @abstractmethod
    def clear_annotations(self) -> None: ...

    @abstractmethod
    def highlight_point(
        self, x: int, y: int, *, duration_ms: int = 350, color: str = "#C45C26"
    ) -> None: ...

    def doctor(self) -> dict[str, Any]:
        return {"后端": self.__class__.__name__, "可用": True}
