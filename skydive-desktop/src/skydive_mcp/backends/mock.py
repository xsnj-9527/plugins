"""完整 Mock 后端：用于自动化测试与非 Windows 环境全链路验证。"""

from __future__ import annotations

import io
import time
import uuid
from typing import Any

from PIL import Image, ImageDraw, ImageFont

from skydive_mcp.backends.base import (
    Annotation,
    DesktopBackend,
    ScreenshotResult,
    UIElement,
    WindowInfo,
)
from skydive_mcp.coordinates import (
    CaptureMeta,
    VirtualScreen,
    compute_scale,
    intersect_region,
)
from skydive_mcp.imaging import encode_image, sha256_hex


def _draw_grid(img: Image.Image, step: int = 100) -> None:
    draw = ImageDraw.Draw(img)
    w, h = img.size
    for x in range(0, w, step):
        draw.line([(x, 0), (x, h)], fill=(180, 180, 180), width=1)
        draw.text((x + 2, 2), str(x), fill=(120, 120, 120))
    for y in range(0, h, step):
        draw.line([(0, y), (w, y)], fill=(180, 180, 180), width=1)
        draw.text((2, y + 2), str(y), fill=(120, 120, 120))


class MockBackend(DesktopBackend):
    def __init__(self) -> None:
        # 主屏 1920x1080，左侧副屏 -1280..0（模拟负坐标）
        self._virtual = VirtualScreen(x=-1280, y=0, width=3200, height=1080)
        self._monitors = [
            {"index": 0, "x": 0, "y": 0, "width": 1920, "height": 1080, "dpi": 1.5},
            {"index": 1, "x": -1280, "y": 0, "width": 1280, "height": 1024, "dpi": 1.0},
        ]
        self._windows = [
            WindowInfo(
                title="示例记事本",
                pid=1001,
                hwnd=10001,
                x=100,
                y=100,
                width=800,
                height=600,
                process_name="notepad.exe",
                dpi_scale=1.5,
                is_active=True,
            ),
            WindowInfo(
                title="示例浏览器 - 确认订单",
                pid=1002,
                hwnd=10002,
                x=200,
                y=150,
                width=1000,
                height=700,
                process_name="msedge.exe",
                dpi_scale=1.5,
            ),
            WindowInfo(
                title="微信",
                pid=1003,
                hwnd=10003,
                x=400,
                y=200,
                width=900,
                height=640,
                process_name="WeChat.exe",
                dpi_scale=1.25,
            ),
        ]
        self._elements = [
            UIElement(
                name="发送",
                control_type="按钮",
                automation_id="btn_send",
                x=850,
                y=780,
                width=80,
                height=32,
                center_x=890,
                center_y=796,
                path="窗体/工具栏/发送",
            ),
            UIElement(
                name="删除",
                control_type="按钮",
                automation_id="btn_delete",
                x=720,
                y=780,
                width=80,
                height=32,
                center_x=760,
                center_y=796,
                path="窗体/工具栏/删除",
            ),
            UIElement(
                name="文件名",
                control_type="编辑框",
                automation_id="edit_name",
                x=140,
                y=160,
                width=400,
                height=28,
                center_x=340,
                center_y=174,
                path="窗体/编辑框/文件名",
            ),
            UIElement(
                name="确定",
                control_type="按钮",
                automation_id="btn_ok",
                x=500,
                y=500,
                width=90,
                height=30,
                center_x=545,
                center_y=515,
                path="对话框/确定",
            ),
        ]
        self._annotations: dict[str, Annotation] = {}
        self._cursor = (960, 540)
        self._last_hashes: dict[tuple, str] = {}
        self.actions: list[dict[str, Any]] = []

    def get_virtual_screen(self) -> VirtualScreen:
        return self._virtual

    def get_screen_info(self) -> dict[str, Any]:
        return {
            "虚拟桌面": {
                "X": self._virtual.x,
                "Y": self._virtual.y,
                "宽度": self._virtual.width,
                "高度": self._virtual.height,
            },
            "显示器": self._monitors,
            "光标": {"X": self._cursor[0], "Y": self._cursor[1]},
            "后端": "mock",
            "示例": True,
        }

    def _shot(
        self,
        *,
        px: int,
        py: int,
        pw: int,
        ph: int,
        max_width: int | None,
        max_height: int | None,
        show_grid: bool,
        grid_step: int,
        label: str,
        monitor_index: int | None = None,
        fill=(245, 240, 232),
        image_format: str = "png",
        quality: int = 80,
    ) -> ScreenshotResult:
        out_w, out_h, sx, sy = compute_scale(pw, ph, max_width, max_height)
        img = Image.new("RGB", (out_w, out_h), fill)
        draw = ImageDraw.Draw(img)
        draw.rectangle([8, 8, out_w - 9, out_h - 9], outline=(139, 90, 43), width=2)
        draw.text((16, 16), f"[示例] {label}", fill=(60, 40, 20))
        draw.text((16, 40), f"物理 {pw}x{ph} @ ({px},{py})", fill=(90, 60, 40))
        draw.text((16, 64), f"动作数 {len(self.actions)}", fill=(90, 60, 40))
        cx, cy = self._cursor
        if px <= cx < px + pw and py <= cy < py + ph:
            ix, iy = int((cx - px) * sx), int((cy - py) * sy)
            draw.ellipse([ix - 6, iy - 6, ix + 6, iy + 6], outline=(180, 30, 30), width=2)
        if show_grid:
            _draw_grid(img, grid_step)
        data, mime = encode_image(img, image_format=image_format, quality=quality)
        meta = CaptureMeta(
            physical_x=px,
            physical_y=py,
            physical_width=pw,
            physical_height=ph,
            image_width=out_w,
            image_height=out_h,
            scale_x=sx,
            scale_y=sy,
            dpi_scale=1.5,
            monitor_index=monitor_index,
            label=label,
        )
        digest = sha256_hex(data)
        key = (px, py, pw, ph, out_w, out_h, max_width, max_height,
               show_grid, grid_step, image_format, quality, label, len(self.actions), self._cursor)
        prev = self._last_hashes.get(key)
        self._last_hashes[key] = digest
        return ScreenshotResult(
            png_bytes=data,
            meta=meta,
            note="示例截图（Mock）",
            mime=mime,
            sha256=digest,
            changed=(prev is None or prev != digest),
        )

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
    ) -> ScreenshotResult:
        fmt = image_format or "png"
        q = 80 if quality is None else quality
        if virtual_desktop:
            base = (self._virtual.x, self._virtual.y, self._virtual.width, self._virtual.height)
            label, idx = "虚拟全桌面", None
        else:
            idx = 0 if monitor_index is None else monitor_index
            mon = next((m for m in self._monitors if m["index"] == idx), self._monitors[0])
            base = (mon["x"], mon["y"], mon["width"], mon["height"])
            label = f"显示器{idx}"
        px, py, pw, ph = intersect_region(*base, region)
        return self._shot(
            px=px,
            py=py,
            pw=pw,
            ph=ph,
            max_width=max_width,
            max_height=max_height,
            show_grid=show_grid,
            grid_step=grid_step,
            label=label,
            monitor_index=idx,
            image_format=fmt,
            quality=q,
        )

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
    ) -> ScreenshotResult:
        win = None
        if hwnd is not None:
            win = next((w for w in self._windows if w.hwnd == hwnd), None)
        elif title_contains:
            win = next((w for w in self._windows if title_contains in w.title), None)
        else:
            win = self.get_active_window()
        if win is None:
            raise ValueError("未找到目标窗口")
        return self._shot(
            px=win.x,
            py=win.y,
            pw=win.width,
            ph=win.height,
            max_width=max_width,
            max_height=max_height,
            show_grid=show_grid,
            grid_step=grid_step,
            label=f"窗口:{win.title}",
            fill=(250, 246, 238),
            image_format=image_format or "png",
            quality=80 if quality is None else quality,
        )

    def list_windows(self) -> list[WindowInfo]:
        return list(self._windows)

    def get_active_window(self) -> WindowInfo | None:
        for w in self._windows:
            if w.is_active:
                return w
        return self._windows[0] if self._windows else None

    def get_ui_tree(
        self,
        *,
        hwnd: int | None = None,
        depth: int = 3,
        keyword: str | None = None,
        interactive_only: bool = False,
    ) -> list[UIElement]:
        items = list(self._elements)
        if keyword:
            items = [e for e in items if keyword.lower() in e.name.lower() or keyword.lower() in e.control_type]
        if interactive_only:
            items = [e for e in items if e.control_type in {"按钮", "编辑框", "复选框", "菜单项", "超链接"}]
        # depth 在 mock 中仅作截断示意
        return items[: max(1, depth * 2)]

    def find_ui_element(
        self,
        *,
        name: str | None = None,
        control_type: str | None = None,
        automation_id: str | None = None,
        hwnd: int | None = None,
    ) -> UIElement | None:
        for e in self._elements:
            if name and e.name != name:
                continue
            if control_type and e.control_type != control_type:
                continue
            if automation_id and e.automation_id != automation_id:
                continue
            return e
        return None

    def mouse_move(self, x: int, y: int, duration_ms: int | None = None) -> None:
        self._cursor = (x, y)
        self.actions.append({"op": "mouse_move", "x": x, "y": y, "duration_ms": duration_ms})

    def mouse_click(self, x: int, y: int, button: str = "left") -> None:
        self._cursor = (x, y)
        self.actions.append({"op": "mouse_click", "x": x, "y": y, "button": button})

    def mouse_double_click(self, x: int, y: int, button: str = "left") -> None:
        self._cursor = (x, y)
        self.actions.append({"op": "mouse_double_click", "x": x, "y": y, "button": button})

    def mouse_drag(self, x1: int, y1: int, x2: int, y2: int, button: str = "left") -> None:
        self._cursor = (x2, y2)
        self.actions.append({"op": "mouse_drag", "x1": x1, "y1": y1, "x2": x2, "y2": y2, "button": button})

    def mouse_scroll(self, x: int, y: int, dy: int = 0, dx: int = 0) -> None:
        self._cursor = (x, y)
        self.actions.append({"op": "mouse_scroll", "x": x, "y": y, "dy": dy, "dx": dx})

    def type_text(self, text: str) -> None:
        self.actions.append({"op": "type_text", "text": text})

    def press_keys(self, keys: list[str]) -> None:
        self.actions.append({"op": "press_keys", "keys": list(keys)})

    def wait(self, ms: int) -> None:
        # 等待不改变屏幕（也不记入动作数），否则 wait_for_change 会误判为画面变化
        time.sleep(max(0, ms) / 1000.0)

    def annotate_screen(
        self,
        items: list[dict[str, Any]],
        *,
        clear_existing: bool = False,
    ) -> list[str]:
        if clear_existing:
            self._annotations.clear()
        ids: list[str] = []
        for it in items:
            aid = str(it.get("id") or uuid.uuid4().hex[:8])
            ann = Annotation(
                id=aid,
                x=int(it["x"]),
                y=int(it["y"]),
                width=int(it.get("width", 40)),
                height=int(it.get("height", 40)),
                label=str(it.get("label", "")),
                color=str(it.get("color", "#C45C26")),
                duration_ms=int(it.get("duration_ms", 3000)),
            )
            self._annotations[aid] = ann
            ids.append(aid)
        self.actions.append({"op": "annotate_screen", "ids": ids})
        return ids

    def clear_annotations(self) -> None:
        self._annotations.clear()
        self.actions.append({"op": "clear_annotations"})

    def highlight_point(
        self, x: int, y: int, *, duration_ms: int = 350, color: str = "#C45C26"
    ) -> None:
        self.annotate_screen(
            [{"x": x - 20, "y": y - 20, "width": 40, "height": 40, "label": "目标", "color": color, "duration_ms": duration_ms}]
        )

    def doctor(self) -> dict[str, Any]:
        return {
            "后端": "MockBackend",
            "平台": "mock",
            "截屏": "可用（示例）",
            "UIA": "可用（示例控件树）",
            "键鼠": "可用（仅记录动作，不真实输入）",
            "标注": "可用（内存态）",
            "开机自启": "未添加",
        }
