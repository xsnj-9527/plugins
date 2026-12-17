"""Windows 后端：Per-Monitor V2 DPI、SendInput、mss 截屏、UIA、置顶穿透标注。"""

from __future__ import annotations

import io
import os
import sys
import threading
import time
import uuid
from typing import Any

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
    physical_to_normalized,
)
from skydive_mcp.imaging import encode_image, sha256_hex

# 中文控件类型映射
_CONTROL_TYPE_ZH = {
    "ButtonControl": "按钮",
    "EditControl": "编辑框",
    "TextControl": "文本",
    "DocumentControl": "文档",
    "ListControl": "列表",
    "ListItemControl": "列表项",
    "MenuControl": "菜单",
    "MenuItemControl": "菜单项",
    "CheckBoxControl": "复选框",
    "RadioButtonControl": "单选按钮",
    "ComboBoxControl": "组合框",
    "HyperlinkControl": "超链接",
    "TabItemControl": "选项卡",
    "TreeItemControl": "树节点",
    "WindowControl": "窗口",
    "PaneControl": "面板",
    "ToolBarControl": "工具栏",
    "StatusBarControl": "状态栏",
    "ImageControl": "图像",
    "SliderControl": "滑块",
}


def _enable_dpi_awareness() -> str:
    """启用 Per-Monitor V2 DPI，失败则回退。"""
    if sys.platform != "win32":
        return "非 Windows"
    import ctypes
    user32 = ctypes.windll.user32
    # DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2 = -4
    def _is_v2() -> bool:
        try:
            ctx = user32.GetThreadDpiAwarenessContext()
            return bool(user32.AreDpiAwarenessContextsEqual(ctx, ctypes.c_void_p(-4)))
        except Exception:
            return False

    try:
        user32.SetProcessDpiAwarenessContext.restype = ctypes.c_bool
        user32.SetProcessDpiAwarenessContext.argtypes = [ctypes.c_void_p]
        if user32.SetProcessDpiAwarenessContext(ctypes.c_void_p(-4)) or _is_v2():
            return "PerMonitorV2"
    except Exception:
        pass
    try:
        # S_OK=0；E_ACCESSDENIED 表示已设置过，此时看实际状态
        hr = ctypes.windll.shcore.SetProcessDpiAwareness(2)  # PROCESS_PER_MONITOR_DPI_AWARE
        awareness = ctypes.c_int(-1)
        ctypes.windll.shcore.GetProcessDpiAwareness(0, ctypes.byref(awareness))
        if hr == 0 or awareness.value == 2:
            return "PerMonitor"
    except Exception:
        pass
    try:
        if user32.SetProcessDPIAware():
            return "SystemDPIAware"
    except Exception:
        pass
    return "未设置"


def _vk_map() -> dict[str, int | str]:
    return {
        "ctrl": 0x11, "control": 0x11, "alt": 0x12, "shift": 0x10,
        "win": 0x5B, "windows": 0x5B, "cmd": 0x5B, "super": 0x5B,
        "enter": 0x0D, "return": 0x0D, "tab": 0x09, "esc": 0x1B, "escape": 0x1B,
        "space": 0x20, "backspace": 0x08, "delete": 0x2E, "del": 0x2E,
        "insert": 0x2D, "ins": 0x2D, "home": 0x24, "end": 0x23,
        "pageup": 0x21, "pagedown": 0x22, "pgup": 0x21, "pgdn": 0x22,
        "left": 0x25, "up": 0x26, "right": 0x27, "down": 0x28,
        "printscreen": 0x2C, "prtsc": 0x2C, "capslock": 0x14, "numlock": 0x90,
        "f1": 0x70, "f2": 0x71, "f3": 0x72, "f4": 0x73, "f5": 0x74,
        "f6": 0x75, "f7": 0x76, "f8": 0x77, "f9": 0x78, "f10": 0x79,
        "f11": 0x7A, "f12": 0x7B,
        # 中文键名别名
        "删除": "delete", "退格": "backspace", "回车": "enter", "换行": "enter",
        "空格": "space", "制表": "tab", "制表符": "tab", "退出": "esc", "取消": "esc",
        "上": "up", "下": "down", "左": "left", "右": "right",
        "方向键上": "up", "方向键下": "down", "方向键左": "left", "方向键右": "right",
        "插入": "insert", "主页": "home", "起始": "home", "结尾": "end",
        "上一页": "pageup", "下一页": "pagedown", "控制": "ctrl", "控制键": "ctrl",
        "打印屏幕": "printscreen",
    }


# 需要 KEYEVENTF_EXTENDEDKEY 的虚拟键（否则 Delete/End/方向键等在部分应用无效）
_EXTENDED_VKS = {
    0x21, 0x22, 0x23, 0x24, 0x25, 0x26, 0x27, 0x28,
    0x2C, 0x2D, 0x2E, 0x5B, 0x5C, 0x5D, 0x6F, 0x90,
}


def _normalize_key_name(key: str) -> str:
    k = (key or "").strip().lower()
    vkmap = _vk_map()
    seen = 0
    while k in vkmap and isinstance(vkmap[k], str) and seen < 4:
        k = vkmap[k]
        seen += 1
    return k


def _parse_color(value: str) -> tuple[int, int, int]:
    s = (value or "#C45C26").strip().lstrip("#")
    if len(s) == 3:
        s = "".join(ch * 2 for ch in s)
    try:
        return int(s[0:2], 16), int(s[2:4], 16), int(s[4:6], 16)
    except Exception:
        return 0xC4, 0x5C, 0x26


def _render_annotation(ann: Annotation):
    """用 Pillow 绘制空心边框 + 标签底色，返回预乘 Alpha 的 BGRA 缓冲。"""
    from PIL import Image, ImageDraw, ImageFont
    w, h = max(int(ann.width), 8), max(int(ann.height), 8)
    rgb = _parse_color(ann.color)
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    bw = max(3, min(6, w // 20, h // 20))
    draw.rectangle([0, 0, w - 1, h - 1], outline=rgb + (255,), width=bw)
    if ann.label:
        font = None
        for fp in (r"C:\Windows\Fonts\msyhbd.ttc", r"C:\Windows\Fonts\msyh.ttc", r"C:\Windows\Fonts\simhei.ttf"):
            try:
                font = ImageFont.truetype(fp, 22)
                break
            except Exception:
                continue
        if font is None:
            font = ImageFont.load_default()
        x0, y0 = bw + 4, bw + 2
        box = draw.textbbox((x0, y0), ann.label, font=font)
        draw.rectangle([box[0] - 4, box[1] - 2, box[2] + 4, box[3] + 2], fill=rgb + (235,))
        draw.text((x0, y0), ann.label, font=font, fill=(255, 255, 255, 255))
    # 预乘 Alpha（UpdateLayeredWindow + AC_SRC_ALPHA 要求）
    r, g, b, a = img.split()
    from PIL import ImageChops
    r = ImageChops.multiply(r, a)
    g = ImageChops.multiply(g, a)
    b = ImageChops.multiply(b, a)
    return w, h, Image.merge("RGBA", (b, g, r, a)).tobytes()


class _OverlayThread:
    """独立线程的原生 Win32 分层窗口浮层：置顶、鼠标穿透、不抢焦点，不阻塞 MCP 主循环。"""

    def __init__(self) -> None:
        self._q: list[tuple[str, Any]] = []
        self._lock = threading.Lock()
        self._thread: threading.Thread | None = None
        self._annotations: dict[str, Annotation] = {}
        self._stop = False
        self.errors: list[str] = []
        self._ready = threading.Event()

    def start(self) -> None:
        if self._thread and self._thread.is_alive():
            return
        self._stop = False
        self._thread = threading.Thread(target=self._run, name="skydive-overlay", daemon=True)
        self._thread.start()
        self._ready.wait(timeout=3.0)

    def stop(self) -> None:
        self._stop = True
        th = self._thread
        if th and th.is_alive() and th is not threading.current_thread():
            th.join(timeout=2.0)

    def enqueue(self, cmd: str, payload: Any = None) -> None:
        with self._lock:
            self._q.append((cmd, payload))

    def _run(self) -> None:
        import ctypes
        from ctypes import wintypes
        user32 = ctypes.windll.user32
        gdi32 = ctypes.windll.gdi32
        kernel32 = ctypes.windll.kernel32

        LRESULT = ctypes.c_ssize_t
        WNDPROC = ctypes.WINFUNCTYPE(LRESULT, wintypes.HWND, wintypes.UINT, wintypes.WPARAM, wintypes.LPARAM)
        user32.DefWindowProcW.restype = LRESULT
        user32.DefWindowProcW.argtypes = [wintypes.HWND, wintypes.UINT, wintypes.WPARAM, wintypes.LPARAM]

        WM_NCHITTEST = 0x0084
        HTTRANSPARENT = -1
        WM_MOUSEACTIVATE = 0x0021
        MA_NOACTIVATE = 3

        def wndproc(hwnd, msg, wp, lp):
            if msg == WM_NCHITTEST:
                return HTTRANSPARENT
            if msg == WM_MOUSEACTIVATE:
                return MA_NOACTIVATE
            return user32.DefWindowProcW(hwnd, msg, wp, lp)

        self._wndproc = WNDPROC(wndproc)

        class WNDCLASSW(ctypes.Structure):
            _fields_ = [
                ("style", wintypes.UINT), ("lpfnWndProc", WNDPROC), ("cbClsExtra", ctypes.c_int),
                ("cbWndExtra", ctypes.c_int), ("hInstance", wintypes.HINSTANCE), ("hIcon", wintypes.HICON),
                ("hCursor", wintypes.HANDLE), ("hbrBackground", wintypes.HBRUSH),
                ("lpszMenuName", wintypes.LPCWSTR), ("lpszClassName", wintypes.LPCWSTR),
            ]

        class BITMAPINFOHEADER(ctypes.Structure):
            _fields_ = [
                ("biSize", wintypes.DWORD), ("biWidth", wintypes.LONG), ("biHeight", wintypes.LONG),
                ("biPlanes", wintypes.WORD), ("biBitCount", wintypes.WORD), ("biCompression", wintypes.DWORD),
                ("biSizeImage", wintypes.DWORD), ("biXPelsPerMeter", wintypes.LONG), ("biYPelsPerMeter", wintypes.LONG),
                ("biClrUsed", wintypes.DWORD), ("biClrImportant", wintypes.DWORD),
            ]

        class BITMAPINFO(ctypes.Structure):
            _fields_ = [("bmiHeader", BITMAPINFOHEADER), ("bmiColors", wintypes.DWORD * 3)]

        class BLENDFUNCTION(ctypes.Structure):
            _fields_ = [("BlendOp", ctypes.c_byte), ("BlendFlags", ctypes.c_byte),
                        ("SourceConstantAlpha", ctypes.c_byte), ("AlphaFormat", ctypes.c_byte)]

        user32.CreateWindowExW.restype = wintypes.HWND
        user32.CreateWindowExW.argtypes = [
            wintypes.DWORD, wintypes.LPCWSTR, wintypes.LPCWSTR, wintypes.DWORD,
            ctypes.c_int, ctypes.c_int, ctypes.c_int, ctypes.c_int,
            wintypes.HWND, wintypes.HMENU, wintypes.HINSTANCE, wintypes.LPVOID,
        ]
        gdi32.CreateDIBSection.restype = wintypes.HBITMAP
        gdi32.CreateCompatibleDC.restype = wintypes.HDC
        user32.GetDC.restype = wintypes.HDC

        hinst = kernel32.GetModuleHandleW(None)
        cls_name = f"SkydiveOverlay_{os.getpid()}"
        wc = WNDCLASSW()
        wc.lpfnWndProc = self._wndproc
        wc.hInstance = hinst
        wc.lpszClassName = cls_name
        if not user32.RegisterClassW(ctypes.byref(wc)):
            self.errors.append(f"RegisterClassW 失败：{kernel32.GetLastError()}")
        self._ready.set()

        WS_POPUP = 0x80000000
        WS_EX_TOPMOST = 0x00000008
        WS_EX_TRANSPARENT = 0x00000020
        WS_EX_TOOLWINDOW = 0x00000080
        WS_EX_LAYERED = 0x00080000
        WS_EX_NOACTIVATE = 0x08000000
        ex = WS_EX_LAYERED | WS_EX_TRANSPARENT | WS_EX_TOPMOST | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE

        windows: dict[str, Any] = {}
        created: dict[str, float] = {}

        def destroy(aid: str) -> None:
            item = windows.pop(aid, None)
            created.pop(aid, None)
            self._annotations.pop(aid, None)
            if item:
                hwnd, memdc, bmp, old = item
                try:
                    user32.DestroyWindow(hwnd)
                    gdi32.SelectObject(memdc, old)
                    gdi32.DeleteObject(bmp)
                    gdi32.DeleteDC(memdc)
                except Exception:
                    pass

        def show(ann: Annotation) -> None:
            if ann.id in windows:
                destroy(ann.id)
            w, h, bgra = _render_annotation(ann)
            hwnd = user32.CreateWindowExW(ex, cls_name, "Skydive 标注", WS_POPUP, ann.x, ann.y, w, h, None, None, hinst, None)
            if not hwnd:
                self.errors.append(f"CreateWindowExW 失败：{kernel32.GetLastError()}")
                return
            screen_dc = user32.GetDC(0)
            memdc = gdi32.CreateCompatibleDC(screen_dc)
            bmi = BITMAPINFO()
            bmi.bmiHeader.biSize = ctypes.sizeof(BITMAPINFOHEADER)
            bmi.bmiHeader.biWidth = w
            bmi.bmiHeader.biHeight = -h  # 自上而下
            bmi.bmiHeader.biPlanes = 1
            bmi.bmiHeader.biBitCount = 32
            bits = ctypes.c_void_p()
            bmp = gdi32.CreateDIBSection(screen_dc, ctypes.byref(bmi), 0, ctypes.byref(bits), None, 0)
            old = gdi32.SelectObject(memdc, bmp)
            ctypes.memmove(bits, bgra, len(bgra))
            pt_dst = wintypes.POINT(ann.x, ann.y)
            size = wintypes.SIZE(w, h)
            pt_src = wintypes.POINT(0, 0)
            blend = BLENDFUNCTION(0, 0, 255, 1)  # AC_SRC_OVER, AC_SRC_ALPHA
            ok = user32.UpdateLayeredWindow(hwnd, screen_dc, ctypes.byref(pt_dst), ctypes.byref(size),
                                            memdc, ctypes.byref(pt_src), 0, ctypes.byref(blend), 2)
            user32.ReleaseDC(0, screen_dc)
            if not ok:
                self.errors.append(f"UpdateLayeredWindow 失败：{kernel32.GetLastError()}")
            SW_SHOWNOACTIVATE = 4
            user32.ShowWindow(hwnd, SW_SHOWNOACTIVATE)
            user32.SetWindowPos(hwnd, ctypes.c_void_p(-1), 0, 0, 0, 0, 0x0001 | 0x0002 | 0x0010)
            windows[ann.id] = (hwnd, memdc, bmp, old)
            created[ann.id] = time.time()
            self._annotations[ann.id] = ann

        msg = wintypes.MSG()
        while not self._stop:
            with self._lock:
                batch = list(self._q)
                self._q.clear()
            for cmd, payload in batch:
                try:
                    if cmd == "clear":
                        for aid in list(windows):
                            destroy(aid)
                    elif cmd == "add":
                        show(payload)
                    elif cmd == "remove":
                        destroy(payload)
                except Exception as e:
                    self.errors.append(f"{cmd} 失败：{e!r}")
            now = time.time()
            for aid, ann in list(self._annotations.items()):
                if ann.duration_ms > 0 and (now - created.get(aid, now)) * 1000 >= ann.duration_ms:
                    destroy(aid)
            while user32.PeekMessageW(ctypes.byref(msg), None, 0, 0, 1):
                user32.TranslateMessage(ctypes.byref(msg))
                user32.DispatchMessageW(ctypes.byref(msg))
            time.sleep(0.03)
        for aid in list(windows):
            destroy(aid)
        try:
            user32.UnregisterClassW(cls_name, hinst)
        except Exception:
            pass


def _system_dpi_scale() -> float:
    try:
        import ctypes
        return round(ctypes.windll.user32.GetDpiForSystem() / 96.0, 4)
    except Exception:
        return 1.0


def _dpi_scale_at(x: int, y: int) -> float:
    """取坐标所在显示器的有效 DPI 缩放比。"""
    try:
        import ctypes
        from ctypes import wintypes
        user32 = ctypes.windll.user32
        pt = wintypes.POINT(int(x), int(y))
        hmon = user32.MonitorFromPoint(pt, 2)  # MONITOR_DEFAULTTONEAREST
        dx, dy = ctypes.c_uint(), ctypes.c_uint()
        if ctypes.windll.shcore.GetDpiForMonitor(hmon, 0, ctypes.byref(dx), ctypes.byref(dy)) == 0:
            return round(dx.value / 96.0, 4)
    except Exception:
        pass
    return _system_dpi_scale()


def _process_name(pid: int) -> str:
    try:
        import ctypes
        from ctypes import wintypes
        k32 = ctypes.windll.kernel32
        h = k32.OpenProcess(0x1000, False, int(pid))  # PROCESS_QUERY_LIMITED_INFORMATION
        if not h:
            return ""
        try:
            size = wintypes.DWORD(1024)
            buf = ctypes.create_unicode_buffer(1024)
            if k32.QueryFullProcessImageNameW(h, 0, buf, ctypes.byref(size)):
                return buf.value.rsplit("\\", 1)[-1]
        finally:
            k32.CloseHandle(h)
    except Exception:
        pass
    return ""


class WindowsBackend(DesktopBackend):
    def __init__(self) -> None:
        if sys.platform != "win32":
            raise RuntimeError("WindowsBackend 只能在 Windows 上使用")
        self.dpi_mode = _enable_dpi_awareness()
        self._overlay = _OverlayThread()
        self._overlay.start()
        import atexit
        atexit.register(self._overlay.stop)
        self._virtual = self.get_virtual_screen()
        self._mss_local = threading.local()
        self._last_hashes: dict[tuple, str] = {}
        self._hash_lock = threading.Lock()

    def _sct(self):
        """复用线程内的 mss 实例，避免每次截屏重新初始化。"""
        import mss
        sct = getattr(self._mss_local, "sct", None)
        if sct is None:
            sct = mss.mss()
            self._mss_local.sct = sct
        return sct

    def _grab_bgra(self, left: int, top: int, width: int, height: int) -> tuple[bytes, tuple[int, int]]:
        box = {"left": int(left), "top": int(top), "width": int(width), "height": int(height)}
        try:
            shot = self._sct().grab(box)
        except Exception:
            # 显示器配置变化或实例失效时重建一次
            self._mss_local.sct = None
            shot = self._sct().grab(box)
        return shot.bgra, shot.size

    def _resolve_screen_rect(
        self, *, monitor_index: int | None = None, virtual_desktop: bool = False,
        region: list[int] | None = None,
    ) -> tuple[int, int, int, int, str, int | None]:
        sct = self._sct()
        if virtual_desktop:
            m = sct.monitors[0]
            label, idx = "虚拟全桌面", None
        else:
            idx = 0 if monitor_index is None else monitor_index
            monitors = sct.monitors[1:]
            if idx < 0 or idx >= len(monitors):
                raise ValueError(f"显示器索引越界：{idx}")
            m = monitors[idx]
            label = f"显示器{idx}"
        left, top, width, height = intersect_region(
            m["left"], m["top"], m["width"], m["height"], region
        )
        return left, top, width, height, label, idx

    def _mark_changed(self, key: tuple, digest: str) -> bool:
        with self._hash_lock:
            prev = self._last_hashes.get(key)
            self._last_hashes[key] = digest
        return prev is None or prev != digest

    def get_virtual_screen(self) -> VirtualScreen:
        import ctypes
        user32 = ctypes.windll.user32
        SM_XVIRTUALSCREEN = 76
        SM_YVIRTUALSCREEN = 77
        SM_CXVIRTUALSCREEN = 78
        SM_CYVIRTUALSCREEN = 79
        return VirtualScreen(
            x=int(user32.GetSystemMetrics(SM_XVIRTUALSCREEN)),
            y=int(user32.GetSystemMetrics(SM_YVIRTUALSCREEN)),
            width=int(user32.GetSystemMetrics(SM_CXVIRTUALSCREEN)),
            height=int(user32.GetSystemMetrics(SM_CYVIRTUALSCREEN)),
        )

    def get_screen_info(self) -> dict[str, Any]:
        vs = self.get_virtual_screen()
        monitors = []
        sct = self._sct()
        for i, m in enumerate(sct.monitors[1:], start=0):
            monitors.append({
                "index": i,
                "x": m["left"],
                "y": m["top"],
                "width": m["width"],
                "height": m["height"],
                "dpi_scale": _dpi_scale_at(m["left"] + m["width"] // 2, m["top"] + m["height"] // 2),
            })
        return {
            "虚拟桌面": {"X": vs.x, "Y": vs.y, "宽度": vs.width, "高度": vs.height},
            "显示器": monitors,
            "DPI模式": self.dpi_mode,
            "后端": "windows",
        }

    def _send_mouse_abs(self, x: int, y: int, flags: int) -> None:
        import ctypes
        from ctypes import wintypes

        class MOUSEINPUT(ctypes.Structure):
            _fields_ = [
                ("dx", wintypes.LONG),
                ("dy", wintypes.LONG),
                ("mouseData", wintypes.DWORD),
                ("dwFlags", wintypes.DWORD),
                ("time", wintypes.DWORD),
                ("dwExtraInfo", ctypes.POINTER(ctypes.c_ulong)),
            ]

        class INPUT(ctypes.Structure):
            class _I(ctypes.Union):
                _fields_ = [("mi", MOUSEINPUT)]
            _anonymous_ = ("i",)
            _fields_ = [("type", wintypes.DWORD), ("i", _I)]

        vs = self.get_virtual_screen()
        nx, ny = physical_to_normalized(x, y, vs)
        MOUSEEVENTF_MOVE = 0x0001
        MOUSEEVENTF_ABSOLUTE = 0x8000
        MOUSEEVENTF_VIRTUALDESK = 0x4000
        inp = INPUT()
        inp.type = 0  # INPUT_MOUSE
        inp.mi = MOUSEINPUT(
            nx, ny, 0,
            flags | MOUSEEVENTF_MOVE | MOUSEEVENTF_ABSOLUTE | MOUSEEVENTF_VIRTUALDESK,
            0, None,
        )
        ctypes.windll.user32.SendInput(1, ctypes.byref(inp), ctypes.sizeof(INPUT))

    def _click_flags(self, button: str, down: bool) -> int:
        b = (button or "left").lower()
        if b == "right":
            return 0x0008 if down else 0x0010
        if b == "middle":
            return 0x0020 if down else 0x0040
        return 0x0002 if down else 0x0004  # left

    def mouse_move(self, x: int, y: int, duration_ms: int | None = None) -> None:
        if not duration_ms or duration_ms <= 0:
            self._send_mouse_abs(x, y, 0)
            return
        import ctypes
        from ctypes import wintypes
        pt = wintypes.POINT()
        ctypes.windll.user32.GetCursorPos(ctypes.byref(pt))
        x0, y0, tx, ty = int(pt.x), int(pt.y), int(x), int(y)
        steps = max(1, int(duration_ms) // 15)
        for i in range(1, steps + 1):
            ix = int(x0 + (tx - x0) * i / steps)
            iy = int(y0 + (ty - y0) * i / steps)
            self._send_mouse_abs(ix, iy, 0)
            time.sleep(max(0.001, duration_ms / 1000.0 / steps))

    def mouse_click(self, x: int, y: int, button: str = "left") -> None:
        self.mouse_move(x, y)
        time.sleep(0.02)
        self._send_mouse_abs(x, y, self._click_flags(button, True))
        self._send_mouse_abs(x, y, self._click_flags(button, False))

    def mouse_double_click(self, x: int, y: int, button: str = "left") -> None:
        self.mouse_click(x, y, button)
        time.sleep(0.05)
        self.mouse_click(x, y, button)

    def mouse_drag(self, x1: int, y1: int, x2: int, y2: int, button: str = "left") -> None:
        self.mouse_move(x1, y1)
        time.sleep(0.02)
        self._send_mouse_abs(x1, y1, self._click_flags(button, True))
        steps = 12
        for i in range(1, steps + 1):
            x = int(x1 + (x2 - x1) * i / steps)
            y = int(y1 + (y2 - y1) * i / steps)
            self._send_mouse_abs(x, y, 0)
            time.sleep(0.01)
        self._send_mouse_abs(x2, y2, self._click_flags(button, False))

    def mouse_scroll(self, x: int, y: int, dy: int = 0, dx: int = 0) -> None:
        """dy 正数向下滚动、负数向上（与现有工具文档一致）；逐格发送更可靠。"""
        import ctypes
        from ctypes import wintypes
        self.mouse_move(x, y)
        time.sleep(0.03)  # 等目标窗口处理鼠标移动

        class MOUSEINPUT(ctypes.Structure):
            _fields_ = [
                ("dx", wintypes.LONG), ("dy", wintypes.LONG),
                ("mouseData", wintypes.DWORD), ("dwFlags", wintypes.DWORD),
                ("time", wintypes.DWORD), ("dwExtraInfo", ctypes.POINTER(ctypes.c_ulong)),
            ]
        class INPUT(ctypes.Structure):
            class _I(ctypes.Union):
                _fields_ = [("mi", MOUSEINPUT)]
            _anonymous_ = ("i",)
            _fields_ = [("type", wintypes.DWORD), ("i", _I)]

        user32 = ctypes.windll.user32

        def wheel(delta: int, vertical: bool) -> None:
            flag = 0x0800 if vertical else 0x1000
            inp = INPUT()
            inp.type = 0
            inp.mi = MOUSEINPUT(0, 0, delta & 0xFFFFFFFF, flag, 0, None)
            if user32.SendInput(1, ctypes.byref(inp), ctypes.sizeof(INPUT)) != 1:
                raise RuntimeError(f"滚轮注入失败：WinError {ctypes.GetLastError()}")

        def send_notches(n: int, vertical: bool) -> None:
            if not n:
                return
            sign = -1 if n > 0 else 1  # dy 正=向下：Windows 滚轮正 delta 实际向上
            for _ in range(abs(int(n))):
                wheel(sign * 120, vertical)
                time.sleep(0.012)

        send_notches(int(dy), True)
        send_notches(int(dx), False)

    def type_text(self, text: str) -> None:
        """使用 KEYEVENTF_UNICODE，不依赖当前输入法。"""
        import ctypes
        from ctypes import wintypes
        KEYEVENTF_UNICODE = 0x0004
        KEYEVENTF_KEYUP = 0x0002

        class KEYBDINPUT(ctypes.Structure):
            _fields_ = [
                ("wVk", wintypes.WORD), ("wScan", wintypes.WORD),
                ("dwFlags", wintypes.DWORD), ("time", wintypes.DWORD),
                ("dwExtraInfo", ctypes.POINTER(ctypes.c_ulong)),
            ]
        class MOUSEINPUT(ctypes.Structure):
            # 必须保留：INPUT 是联合体，x64 下 sizeof 由较大的 MOUSEINPUT 决定（40 字节），
            # 只放 KEYBDINPUT 会得到 32 字节，SendInput 报 WinError 87。
            _fields_ = [
                ("dx", wintypes.LONG), ("dy", wintypes.LONG),
                ("mouseData", wintypes.DWORD), ("dwFlags", wintypes.DWORD),
                ("time", wintypes.DWORD), ("dwExtraInfo", ctypes.POINTER(ctypes.c_ulong)),
            ]
        class INPUT(ctypes.Structure):
            class _I(ctypes.Union):
                _fields_ = [("ki", KEYBDINPUT), ("mi", MOUSEINPUT)]
            _anonymous_ = ("i",)
            _fields_ = [("type", wintypes.DWORD), ("i", _I)]

        inputs = (INPUT * (len(text) * 2))()
        for i, ch in enumerate(text):
            code = ord(ch)
            for j, up in enumerate((False, True)):
                inp = inputs[i * 2 + j]
                inp.type = 1  # INPUT_KEYBOARD
                inp.ki = KEYBDINPUT(0, code, KEYEVENTF_UNICODE | (KEYEVENTF_KEYUP if up else 0), 0, None)
        user32 = ctypes.windll.user32
        # 不要给共享的 windll.user32.SendInput 设 argtypes：不同函数里的 INPUT 类不同会冲突
        sent = user32.SendInput(len(inputs), ctypes.byref(inputs), ctypes.sizeof(INPUT))
        if sent != len(inputs):
            raise RuntimeError(f"文本注入失败：WinError {ctypes.GetLastError()}")

    def press_keys(self, keys: list[str]) -> None:
        import ctypes
        from ctypes import wintypes
        KEYEVENTF_EXTENDEDKEY = 0x0001
        KEYEVENTF_KEYUP = 0x0002
        vkmap = _vk_map()

        class KEYBDINPUT(ctypes.Structure):
            _fields_ = [
                ("wVk", wintypes.WORD), ("wScan", wintypes.WORD),
                ("dwFlags", wintypes.DWORD), ("time", wintypes.DWORD),
                ("dwExtraInfo", ctypes.POINTER(ctypes.c_ulong)),
            ]
        class MOUSEINPUT(ctypes.Structure):
            # 见 type_text 注释：保证 INPUT 大小与 Win32 一致（x64 为 40 字节）
            _fields_ = [
                ("dx", wintypes.LONG), ("dy", wintypes.LONG),
                ("mouseData", wintypes.DWORD), ("dwFlags", wintypes.DWORD),
                ("time", wintypes.DWORD), ("dwExtraInfo", ctypes.POINTER(ctypes.c_ulong)),
            ]
        class INPUT(ctypes.Structure):
            class _I(ctypes.Union):
                _fields_ = [("ki", KEYBDINPUT), ("mi", MOUSEINPUT)]
            _anonymous_ = ("i",)
            _fields_ = [("type", wintypes.DWORD), ("i", _I)]

        user32 = ctypes.windll.user32

        def send_vk(vk: int, up: bool = False) -> None:
            flags = KEYEVENTF_KEYUP if up else 0
            if vk in _EXTENDED_VKS:
                flags |= KEYEVENTF_EXTENDEDKEY
            scan = int(user32.MapVirtualKeyW(vk, 0)) & 0xFF
            inp = INPUT()
            inp.type = 1
            inp.ki = KEYBDINPUT(vk, scan, flags, 0, None)
            if user32.SendInput(1, ctypes.byref(inp), ctypes.sizeof(INPUT)) != 1:
                raise RuntimeError(f"按键注入失败（vk=0x{vk:02X}）：WinError {ctypes.GetLastError()}")

        vks: list[int] = []
        for k in keys:
            if not isinstance(k, str) or not k.strip():
                raise ValueError(f"无法识别按键：{k!r}")
            kl = _normalize_key_name(k)
            if kl in vkmap and isinstance(vkmap[kl], int):
                vks.append(vkmap[kl])
            elif len(k) == 1:
                code = int(user32.VkKeyScanW(ord(k)))
                vk = code & 0xFF
                if vk in (0, 0xFF):
                    raise ValueError(f"无法识别按键：{k}")
                vks.append(vk)
            else:
                raise ValueError(f"无法识别按键：{k}")
        for i, vk in enumerate(vks):
            send_vk(vk, False)
            if i + 1 < len(vks):
                time.sleep(0.005)
        for vk in reversed(vks):
            send_vk(vk, True)
            time.sleep(0.003)

    def wait(self, ms: int) -> None:
        time.sleep(max(0, ms) / 1000.0)

    def _grab_region(self, left: int, top: int, width: int, height: int):
        from PIL import Image
        bgra, size = self._grab_bgra(left, top, width, height)
        return Image.frombytes("RGB", size, bgra, "raw", "BGRX")

    def _finalize_image(
        self, img, *, px, py, pw, ph, max_width, max_height, show_grid, grid_step, label,
        monitor_index=None, dpi_scale=1.0, image_format="png", quality=80, capture_ms=0.0,
    ) -> ScreenshotResult:
        from PIL import ImageDraw
        out_w, out_h, sx, sy = compute_scale(pw, ph, max_width, max_height)
        if (out_w, out_h) != img.size:
            img = img.resize((out_w, out_h))
        if show_grid:
            draw = ImageDraw.Draw(img)
            w, h = img.size
            for x in range(0, w, grid_step):
                draw.line([(x, 0), (x, h)], fill=(180, 180, 180), width=1)
                draw.text((x + 2, 2), str(x), fill=(100, 100, 100))
            for y in range(0, h, grid_step):
                draw.line([(0, y), (w, y)], fill=(180, 180, 180), width=1)
                draw.text((2, y + 2), str(y), fill=(100, 100, 100))
        t0 = time.perf_counter()
        data, mime = encode_image(img, image_format=image_format, quality=quality)
        encode_ms = (time.perf_counter() - t0) * 1000.0
        meta = CaptureMeta(
            physical_x=px, physical_y=py, physical_width=pw, physical_height=ph,
            image_width=out_w, image_height=out_h, scale_x=sx, scale_y=sy,
            dpi_scale=dpi_scale, monitor_index=monitor_index, label=label,
        )
        return ScreenshotResult(
            png_bytes=data, meta=meta, mime=mime, sha256=sha256_hex(data),
            capture_ms=capture_ms, encode_ms=encode_ms,
        )

    def capture_screen(
        self, *, monitor_index=None, virtual_desktop=False, max_width=None, max_height=None,
        show_grid=False, grid_step=100, image_format=None, quality=None, region=None,
    ) -> ScreenshotResult:
        from PIL import Image
        fmt = image_format or "png"
        q = 80 if quality is None else quality
        t0 = time.perf_counter()
        left, top, width, height, label, idx = self._resolve_screen_rect(
            monitor_index=monitor_index, virtual_desktop=virtual_desktop, region=region
        )
        bgra, size = self._grab_bgra(left, top, width, height)
        img = Image.frombytes("RGB", size, bgra, "raw", "BGRX")
        capture_ms = (time.perf_counter() - t0) * 1000.0
        shot = self._finalize_image(
            img, px=left, py=top, pw=width, ph=height,
            max_width=max_width, max_height=max_height, show_grid=show_grid,
            grid_step=grid_step, label=label, monitor_index=idx,
            dpi_scale=_dpi_scale_at(left + width // 2, top + height // 2),
            image_format=fmt, quality=q, capture_ms=capture_ms,
        )
        key = ("screen", virtual_desktop, idx, left, top, width, height,
               max_width, max_height, show_grid, grid_step, fmt, q, shot.meta.image_width, shot.meta.image_height)
        shot.changed = self._mark_changed(key, shot.sha256)
        return shot

    def capture_window(
        self, *, hwnd=None, title_contains=None, max_width=None, max_height=None,
        show_grid=False, grid_step=100, image_format=None, quality=None,
    ) -> ScreenshotResult:
        import ctypes
        from ctypes import wintypes
        fmt = image_format or "png"
        q = 80 if quality is None else quality
        t0 = time.perf_counter()
        user32 = ctypes.windll.user32
        if hwnd is None:
            if title_contains:
                wins = [w for w in self.list_windows() if title_contains in w.title]
                if not wins:
                    raise ValueError(f"未找到标题包含「{title_contains}」的窗口")
                hwnd = wins[0].hwnd
            else:
                hwnd = int(user32.GetForegroundWindow())
        hwnd = int(hwnd)
        rect = wintypes.RECT()
        if not user32.GetWindowRect(hwnd, ctypes.byref(rect)):
            raise ValueError(f"无法获取窗口矩形：{hwnd}")
        left, top, right, bottom = rect.left, rect.top, rect.right, rect.bottom
        w, h = max(1, right - left), max(1, bottom - top)
        bgra, size = self._grab_bgra(left, top, w, h)
        from PIL import Image
        img = Image.frombytes("RGB", size, bgra, "raw", "BGRX")
        capture_ms = (time.perf_counter() - t0) * 1000.0
        title = ctypes.create_unicode_buffer(512)
        user32.GetWindowTextW(hwnd, title, 512)
        shot = self._finalize_image(
            img, px=left, py=top, pw=w, ph=h, max_width=max_width, max_height=max_height,
            show_grid=show_grid, grid_step=grid_step, label=f"窗口:{title.value}",
            dpi_scale=_dpi_scale_at(left + w // 2, top + h // 2),
            image_format=fmt, quality=q, capture_ms=capture_ms,
        )
        key = ("window", hwnd, left, top, w, h, max_width, max_height,
               show_grid, grid_step, fmt, q, shot.meta.image_width, shot.meta.image_height)
        shot.changed = self._mark_changed(key, shot.sha256)
        return shot

    def get_screen_hash(
        self, *, monitor_index=None, virtual_desktop=False, region=None,
    ) -> str:
        """直接对原始帧做哈希（不缩放不编码），用于本地轮询屏幕变化。"""
        left, top, width, height, _label, _idx = self._resolve_screen_rect(
            monitor_index=monitor_index, virtual_desktop=virtual_desktop, region=region
        )
        bgra, _size = self._grab_bgra(left, top, width, height)
        return sha256_hex(bgra)

    def list_windows(self) -> list[WindowInfo]:
        import ctypes
        from ctypes import wintypes
        user32 = ctypes.windll.user32
        result: list[WindowInfo] = []
        active = int(user32.GetForegroundWindow())

        @ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HWND, wintypes.LPARAM)
        def enum_proc(hwnd, lparam):
            if not user32.IsWindowVisible(hwnd):
                return True
            length = user32.GetWindowTextLengthW(hwnd)
            if length == 0:
                return True
            buf = ctypes.create_unicode_buffer(length + 1)
            user32.GetWindowTextW(hwnd, buf, length + 1)
            rect = wintypes.RECT()
            user32.GetWindowRect(hwnd, ctypes.byref(rect))
            pid = wintypes.DWORD()
            user32.GetWindowThreadProcessId(hwnd, ctypes.byref(pid))
            result.append(WindowInfo(
                title=buf.value, pid=int(pid.value), hwnd=int(hwnd),
                x=int(rect.left), y=int(rect.top),
                width=int(rect.right - rect.left), height=int(rect.bottom - rect.top),
                process_name=_process_name(int(pid.value)),
                dpi_scale=_dpi_scale_at(int(rect.left) + 1, int(rect.top) + 1),
                is_active=int(hwnd) == active,
            ))
            return True

        user32.EnumWindows(enum_proc, 0)
        return result

    def get_active_window(self) -> WindowInfo | None:
        import ctypes
        hwnd = int(ctypes.windll.user32.GetForegroundWindow())
        for w in self.list_windows():
            if w.hwnd == hwnd:
                return w
        return None

    def _uia(self):
        try:
            import uiautomation as auto
            return auto
        except Exception as e:
            raise RuntimeError(
                "未安装 uiautomation。请在 Windows 上执行：pip install uiautomation"
            ) from e

    def get_ui_tree(self, *, hwnd=None, depth=3, keyword=None, interactive_only=False) -> list[UIElement]:
        auto = self._uia()
        if hwnd:
            root = auto.ControlFromHandle(int(hwnd))
        else:
            root = auto.GetRootControl()
        interactive_types = {
            "ButtonControl", "EditControl", "CheckBoxControl", "RadioButtonControl",
            "ComboBoxControl", "MenuItemControl", "HyperlinkControl", "ListItemControl",
            "TabItemControl", "TreeItemControl", "SliderControl",
        }
        out: list[UIElement] = []

        def walk(ctrl, d: int, path: str) -> None:
            if d < 0 or len(out) > 400:
                return
            try:
                name = ctrl.Name or ""
                ctype = ctrl.ControlTypeName or ""
                aid = getattr(ctrl, "AutomationId", "") or ""
                rect = ctrl.BoundingRectangle
                zh = _CONTROL_TYPE_ZH.get(ctype, ctype or "未知")
                if interactive_only and ctype not in interactive_types:
                    pass
                else:
                    ok = True
                    if keyword:
                        blob = f"{name} {zh} {aid}".lower()
                        ok = keyword.lower() in blob
                    if ok and (name or aid):
                        x, y = int(rect.left), int(rect.top)
                        w, h = int(rect.width()), int(rect.height())
                        out.append(UIElement(
                            name=name, control_type=zh, automation_id=aid,
                            x=x, y=y, width=w, height=h,
                            center_x=x + w // 2, center_y=y + h // 2,
                            enabled=bool(getattr(ctrl, "IsEnabled", True)),
                            path=path + "/" + (name or zh),
                        ))
                if d > 0:
                    for child in ctrl.GetChildren():
                        walk(child, d - 1, path + "/" + (name or zh))
            except Exception:
                return

        walk(root, depth, "")
        return out

    def find_ui_element(self, *, name=None, control_type=None, automation_id=None, hwnd=None) -> UIElement | None:
        items = self.get_ui_tree(hwnd=hwnd, depth=6, interactive_only=False)
        for e in items:
            if name and e.name != name:
                continue
            if control_type and e.control_type != control_type and e.control_type != control_type:
                # 允许英文别名粗匹配
                if control_type not in e.control_type and e.control_type not in control_type:
                    continue
            if automation_id and e.automation_id != automation_id:
                continue
            return e
        return None

    def annotate_screen(self, items, *, clear_existing=False):
        if clear_existing:
            self.clear_annotations()
        ids = []
        for it in items:
            aid = str(it.get("id") or uuid.uuid4().hex[:8])
            ann = Annotation(
                id=aid, x=int(it["x"]), y=int(it["y"]),
                width=int(it.get("width", 40)), height=int(it.get("height", 40)),
                label=str(it.get("label", "")), color=str(it.get("color", "#C45C26")),
                duration_ms=int(it.get("duration_ms", 3000)),
            )
            self._overlay.enqueue("add", ann)
            ids.append(aid)
        return ids

    def clear_annotations(self) -> None:
        self._overlay.enqueue("clear")

    def highlight_point(self, x, y, *, duration_ms=350, color="#C45C26") -> None:
        self.annotate_screen([{
            "x": x - 22, "y": y - 22, "width": 44, "height": 44,
            "label": "目标", "color": color, "duration_ms": duration_ms,
        }])

    def doctor(self) -> dict[str, Any]:
        info = {
            "后端": "WindowsBackend",
            "DPI模式": self.dpi_mode,
            "开机自启": "未添加（本插件从不注册启动项）",
        }
        try:
            vs = self.get_virtual_screen()
            info["虚拟桌面"] = f"{vs.width}x{vs.height} @ ({vs.x},{vs.y})"
            info["截屏"] = "可用"
        except Exception as e:
            info["截屏"] = f"失败：{e}"
        try:
            self._uia()
            info["UIA"] = "可用"
        except Exception as e:
            info["UIA"] = f"不可用：{e}"
        return info
