"""顶部悬浮语音气泡：置顶、不抢焦点、可拖动、波形/字幕/状态/停止/确认。

渲染层使用 pywebview（Edge WebView2）+ HTML/CSS，Python 只负责状态、WebSocket、
全局快捷键与系统级 Acrylic 毛玻璃/圆角裁剪；不安装键盘钩子、不注册开机自启。
"""

from __future__ import annotations

import argparse
import asyncio
import ctypes
import json
import queue
import sys
import threading
import time
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any
from urllib.parse import urlparse


DEFAULT_SUBTITLE = "按 Ctrl+Space 或使用 Hex 听写"
HEX_HINT = "按住左 Alt 用 Hex 听写"
ACCENT = "#5B9BFF"
BG = "#121722"
BG_SOFT = "#1E2635"
FG = "#F5F8FF"
MUTED = "#B9C6D9"
DANGER = "#FF6B6B"
SUCCESS = "#4CD58B"
BORDER = "#2E3A4E"
CONTROL_BG = "#283347"
CORNER_RADIUS = 28
WINDOW_WIDTH = 380
WINDOW_HEIGHT = 56
CONFIRM_HEIGHT = 108
WINDOW_ALPHA = 0.82
TOP_MARGIN = 14
WINDOW_BG = "#0F141E"
# SetWindowCompositionAttribute 的 ABGR 着色（低透明度深蓝灰，透出底层模糊）
ACRYLIC_TINT = 0x732E1F18


class _AccentPolicy(ctypes.Structure):
    _fields_ = [
        ("AccentState", ctypes.c_uint),
        ("AccentFlags", ctypes.c_uint),
        ("GradientColor", ctypes.c_uint),
        ("AnimationId", ctypes.c_uint),
    ]


class _WindowCompositionAttributeData(ctypes.Structure):
    _fields_ = [
        ("Attribute", ctypes.c_int),
        ("Data", ctypes.c_void_p),
        ("SizeOfData", ctypes.c_size_t),
    ]


def _load_html() -> str:
    return Path(__file__).with_name("bubble.html").read_text(encoding="utf-8")


def _short(text: str, limit: int = 72) -> str:
    text = " ".join(str(text).split())
    return text if len(text) <= limit else text[: limit - 1] + "…"


def _ws_url(base_url: str, frames: bool = False) -> str:
    parsed = urlparse(base_url if "://" in base_url else "http://" + base_url)
    scheme = "wss" if parsed.scheme == "https" or parsed.scheme == "wss" else "ws"
    host = parsed.hostname or "127.0.0.1"
    port = parsed.port or 8765
    path = (parsed.path or "/").rstrip("/") + "/ws"
    query = "?frames=1" if frames else "?frames=0"
    return f"{scheme}://{host}:{port}{path}{query}"


@dataclass
class BubbleModel:
    """纯状态模型：供界面与单元测试共用。"""

    mode: str = "idle"  # idle / listening / transcribing / confirm / stopped / unavailable / error / disconnected
    status_text: str = "待命"
    subtitle: str = field(default=DEFAULT_SUBTITLE)
    transcript: str = ""
    pending_token: str | None = None
    pending_text: str = ""
    emergency: bool = False
    connected: bool = False
    server_note: str = ""
    idle_hint: str = DEFAULT_SUBTITLE

    def __post_init__(self) -> None:
        if self.idle_hint != DEFAULT_SUBTITLE and self.subtitle == DEFAULT_SUBTITLE:
            self.subtitle = self.idle_hint

    @property
    def needs_confirm(self) -> bool:
        return bool(self.pending_token)

    def set_connected(self) -> None:
        self.connected = True
        if not self.emergency and self.mode == "disconnected":
            self.mode = "idle"
            self.status_text = "已连接"
            self.subtitle = self.idle_hint

    def set_disconnected(self, url: str) -> None:
        self.connected = False
        if not self.emergency and self.mode != "stopped":
            self.mode = "disconnected"
            self.status_text = "未连接 Sidecar"
            self.subtitle = _short(f"请先启动 Sidecar：{url}", 72)

    def _pending_summary(self, event: dict[str, Any]) -> str:
        action = event.get("待确认动作") or {}
        tool = action.get("tool") or event.get("工具") or ""
        params = action.get("params") or {}
        detail = ""
        if tool == "press_keys":
            keys = params.get("keys")
            if isinstance(keys, list):
                keys = "+".join(str(k) for k in keys)
            detail = str(keys or "")
        elif tool == "type_text":
            detail = _short(str(params.get("text") or ""), 24)
        elif isinstance(params, dict):
            detail = _short(json.dumps(params, ensure_ascii=False), 32)
        explain = str(event.get("说明") or "").split("。请先")[0]
        label = f"{tool}({detail})" if detail else str(tool)
        return _short(f"{label} — {explain}" if explain else label, 34)

    def apply(self, event: dict[str, Any]) -> None:
        etype = str(event.get("type") or "")
        if etype == "status":
            if not self.connected:
                self.set_connected()
            if event.get("示例"):
                self.server_note = "示例后端"
            if event.get("紧急停止") and not self.emergency:
                self.emergency = True
                self.mode = "stopped"
                self.status_text = "已紧急停止"
                self.subtitle = "点「解除」或先清除紧急停止"
                self.pending_token = None
                self.pending_text = ""
        elif etype == "voice_status":
            state = str(event.get("state") or "idle")
            text = str(event.get("text") or "")
            if self.emergency:
                return
            if state in {"listening", "speaking"}:
                self.mode = "listening"
                self.status_text = "正在聆听…" if state == "listening" else "正在说话…"
                if self.subtitle == self.idle_hint or not self.transcript:
                    self.subtitle = "请说话，转写结果会显示在这里"
            elif state == "transcribing":
                self.mode = "transcribing"
                self.status_text = "正在识别…"
            elif state == "idle":
                if self.mode in {"listening", "transcribing"}:
                    self.mode = "idle"
                    self.status_text = "待命"
                    self.subtitle = self.transcript or self.idle_hint
            elif state in {"unavailable", "error"}:
                self.mode = state
                self.status_text = "语音不可用" if state == "unavailable" else "语音异常"
                self.subtitle = _short(text or ("未检测到可用语音输入" if state == "unavailable" else "语音采集异常"), 72)
        elif etype == "transcript":
            text = str(event.get("text") or "")
            final = bool(event.get("final"))
            if not text:
                return
            self.subtitle = _short(text, 72)
            if final:
                self.transcript = text
                if not self.emergency:
                    self.mode = "idle"
                    self.status_text = "已转写"
            else:
                if not self.emergency:
                    self.mode = "listening"
                    self.status_text = "正在说话…"
        elif etype == "pending_confirmation":
            self.pending_token = str(event.get("confirmation_token") or "")
            self.pending_text = self._pending_summary(event)
            self.mode = "confirm"
            self.status_text = "需要确认"
            self.subtitle = "点下方按钮确认或取消"
        elif etype == "pending_cleared":
            if self.pending_token and event.get("token") in {None, self.pending_token}:
                self.pending_token = None
                self.pending_text = ""
                if self.mode == "confirm":
                    self.mode = "idle"
                    self.status_text = "已取消"
        elif etype == "action_result":
            if event.get("需要确认") and event.get("confirmation_token"):
                self.pending_token = str(event["confirmation_token"])
                self.pending_text = self._pending_summary(event)
                self.mode = "confirm"
                self.status_text = "需要确认"
                self.subtitle = "点下方按钮确认或取消"
            elif event.get("ok"):
                self.pending_token = None
                self.pending_text = ""
                if not self.emergency:
                    self.mode = "idle"
                tool = str(event.get("工具") or "")
                self.status_text = "已执行" + ("（已确认）" if event.get("已确认") else "")
                self.subtitle = _short(f"{tool} 已完成" if tool else "动作已完成", 72)
            else:
                self.pending_token = None
                self.pending_text = ""
                if not self.emergency:
                    self.mode = "error"
                    self.status_text = str(event.get("状态") or "执行失败")
                    self.subtitle = _short(str(event.get("错误") or event.get("状态") or "动作执行失败"), 72)
        elif etype == "emergency_stop":
            state = str(event.get("state") or "")
            if state == "cleared":
                self.emergency = False
                self.mode = "idle"
                self.status_text = "待命"
                self.subtitle = self.transcript or self.idle_hint
            else:
                self.emergency = True
                self.mode = "stopped"
                self.status_text = "已紧急停止"
                self.subtitle = "点「解除」恢复操控"
                self.pending_token = None
                self.pending_text = ""
        elif etype == "error":
            self.mode = "error"
            self.status_text = "错误"
            self.subtitle = _short(str(event.get("错误") or "未知错误"), 72)


class FloatingBubble:
    def __init__(
        self,
        url: str = "http://127.0.0.1:8765",
        *,
        connect: bool = True,
        root: Any = None,
        hex_input: bool = False,
    ) -> None:
        try:
            import webview
        except Exception as exc:  # noqa: BLE001
            raise RuntimeError("气泡需要 pywebview（Edge WebView2）：请执行 pip install pywebview") from exc

        self._webview = webview
        self.url = url
        self.hex_input = hex_input
        self.model = BubbleModel(idle_hint=HEX_HINT if hex_input else DEFAULT_SUBTITLE)
        self._events: queue.Queue[dict[str, Any]] = queue.Queue()
        self._ws_stop = threading.Event()
        self._ws_thread: threading.Thread | None = None
        self._ws_loop: asyncio.AbstractEventLoop | None = None
        self._ws_conn: Any = None
        self._closing = False
        self._ui_ready = False
        self._hwnd: int | None = None
        self._reflect_lock = threading.RLock()
        self._hotkey_held = False
        self._esc_prev = False
        self._last_esc = 0.0
        self._width = WINDOW_WIDTH
        self._height = WINDOW_HEIGHT
        self._user32 = None
        self._gdi32 = None
        self._dwmapi = None
        self._form_transparent = False
        self._bg_dirty = True
        self._setup_win32()
        self._prev_foreground = self._foreground_hwnd()
        x = self._top_center_x()
        try:
            self._window = webview.create_window(
                "Skydive",
                html=_load_html(),
                js_api=self,
                width=WINDOW_WIDTH,
                height=WINDOW_HEIGHT,
                x=x,
                y=TOP_MARGIN,
                frameless=True,
                transparent=True,
                on_top=True,
                focus=False,
                resizable=False,
                shadow=False,
                easy_drag=True,
                background_color=WINDOW_BG,
                min_size=(280, 40),
                text_select=False,
            )
        except Exception as exc:  # noqa: BLE001
            raise RuntimeError(f"无法创建 WebView2 气泡窗口：{exc}") from exc
        self._window.events.loaded += self._on_loaded
        self._window.events.shown += self._on_shown
        self._window.events.resized += self._on_resized
        self._window.events.closed += self._on_closed
        if connect:
            self._start_ws()
        else:
            self.model.set_disconnected(self.url)

    # ---------- Win32：DPI 感知窗口、Acrylic 毛玻璃、圆角裁剪 ----------

    def _setup_win32(self) -> None:
        if not sys.platform.startswith("win"):
            return
        try:
            u = ctypes.WinDLL("user32", use_last_error=True)
            u.GetAsyncKeyState.argtypes = [ctypes.c_int]
            u.GetAsyncKeyState.restype = ctypes.c_short
            u.GetWindowLongPtrW.argtypes = [ctypes.c_void_p, ctypes.c_int]
            u.GetWindowLongPtrW.restype = ctypes.c_ssize_t
            u.SetWindowLongPtrW.argtypes = [ctypes.c_void_p, ctypes.c_int, ctypes.c_ssize_t]
            u.SetWindowLongPtrW.restype = ctypes.c_ssize_t
            u.GetWindowRect.argtypes = [ctypes.c_void_p, ctypes.c_void_p]
            u.GetWindowRect.restype = ctypes.c_int
            u.SetWindowRgn.argtypes = [ctypes.c_void_p, ctypes.c_void_p, ctypes.c_bool]
            u.SetWindowRgn.restype = ctypes.c_int
            u.ReleaseCapture.argtypes = []
            u.ReleaseCapture.restype = ctypes.c_bool
            u.SendMessageW.argtypes = [ctypes.c_void_p, ctypes.c_uint, ctypes.c_size_t, ctypes.c_ssize_t]
            u.SendMessageW.restype = ctypes.c_ssize_t
            u.FindWindowW.argtypes = [ctypes.c_wchar_p, ctypes.c_wchar_p]
            u.FindWindowW.restype = ctypes.c_void_p
            if hasattr(u, "SetWindowDisplayAffinity"):
                u.SetWindowDisplayAffinity.argtypes = [ctypes.c_void_p, ctypes.c_uint]
                u.SetWindowDisplayAffinity.restype = ctypes.c_int
            u.GetSystemMetrics.argtypes = [ctypes.c_int]
            u.GetSystemMetrics.restype = ctypes.c_int
            u.GetForegroundWindow.argtypes = []
            u.GetForegroundWindow.restype = ctypes.c_void_p
            u.SetForegroundWindow.argtypes = [ctypes.c_void_p]
            u.SetForegroundWindow.restype = ctypes.c_int
            for name, args, rest in (
                ("GetDpiForWindow", [ctypes.c_void_p], ctypes.c_uint),
                ("GetDpiForSystem", [], ctypes.c_uint),
                ("SetWindowCompositionAttribute", [ctypes.c_void_p, ctypes.c_void_p], ctypes.c_int),
            ):
                if hasattr(u, name):
                    fn = getattr(u, name)
                    fn.argtypes = args
                    fn.restype = rest
            self._user32 = u
        except Exception:  # noqa: BLE001
            self._user32 = None
        try:
            g = ctypes.WinDLL("gdi32", use_last_error=True)
            g.CreateRoundRectRgn.argtypes = [ctypes.c_int] * 6
            g.CreateRoundRectRgn.restype = ctypes.c_void_p
            g.DeleteObject.argtypes = [ctypes.c_void_p]
            g.DeleteObject.restype = ctypes.c_bool
            self._gdi32 = g
        except Exception:  # noqa: BLE001
            self._gdi32 = None
        try:
            dwm = ctypes.WinDLL("dwmapi", use_last_error=True)
            dwm.DwmSetWindowAttribute.argtypes = [
                ctypes.c_void_p, ctypes.c_uint, ctypes.c_void_p, ctypes.c_uint
            ]
            dwm.DwmSetWindowAttribute.restype = ctypes.c_long
            self._dwmapi = dwm
        except Exception:  # noqa: BLE001
            self._dwmapi = None

    def _make_form_transparent(self) -> None:
        """让 WinForms 窗体不再绘制底色，透明区域才能露出 Acrylic。"""
        if self._form_transparent or self._window is None:
            return
        try:
            import clr  # type: ignore[import-not-found]

            clr.AddReference("System.Drawing")
            from System import Action  # type: ignore[import-not-found]
            from System.Drawing import Color  # type: ignore[import-not-found]
            from System.Windows.Forms import ControlStyles  # type: ignore[import-not-found]

            native = getattr(self._window, "native", None)
            if native is None:
                return

            def _fix() -> None:
                native.SetStyle(ControlStyles.SupportsTransparentBackColor, True)
                native.BackColor = Color.Magenta
                native.TransparencyKey = Color.Magenta
                native.Refresh()

            native.Invoke(Action(_fix))
            self._form_transparent = True
        except Exception:  # noqa: BLE001
            pass

    def _top_center_x(self) -> int:
        logical_width = 1440
        if self._user32 is not None:
            try:
                sw = self._user32.GetSystemMetrics(0)
                dpi = 96
                if hasattr(self._user32, "GetDpiForSystem"):
                    dpi = int(self._user32.GetDpiForSystem() or 96)
                if sw > 0 and dpi > 0:
                    logical_width = int(sw * 96 / dpi)
            except Exception:  # noqa: BLE001
                pass
        return max(0, (logical_width - WINDOW_WIDTH) // 2)

    def _get_hwnd(self) -> int | None:
        if self._hwnd:
            return self._hwnd
        if self._user32 is None:
            return None
        try:
            native = getattr(self._window, "native", None)
            if native is not None:
                self._hwnd = int(native.Handle.ToInt32())
                return self._hwnd
        except Exception:  # noqa: BLE001
            pass
        try:
            hwnd = self._user32.FindWindowW(None, "Skydive")
            if hwnd:
                self._hwnd = int(hwnd)
                return self._hwnd
        except Exception:  # noqa: BLE001
            pass
        return None

    def _apply_backdrop(self) -> None:
        hwnd = self._get_hwnd()
        if not hwnd or self._user32 is None:
            return
        # pywebview 在深色主题下会启用 DWM 系统背景（Mica），它不认窗口圆角裁剪，
        # 会让四个角露出一圈整窗底色矩形；必须先关掉，再铺自己的 Acrylic。
        self._make_form_transparent()
        try:
            if self._dwmapi is not None:
                none_backdrop = ctypes.c_int(1)
                self._dwmapi.DwmSetWindowAttribute(
                    ctypes.c_void_p(hwnd), 38, ctypes.byref(none_backdrop), 4
                )
        except Exception:  # noqa: BLE001
            pass
        try:
            GWL_EXSTYLE = -20
            ex = self._user32.GetWindowLongPtrW(ctypes.c_void_p(hwnd), GWL_EXSTYLE)
            self._user32.SetWindowLongPtrW(
                ctypes.c_void_p(hwnd), GWL_EXSTYLE, int(ex) | 0x08000000 | 0x00000080
            )
        except Exception:  # noqa: BLE001
            pass
        try:
            rect = (ctypes.c_long * 4)()
            if self._gdi32 is not None and self._user32.GetWindowRect(ctypes.c_void_p(hwnd), ctypes.byref(rect)):
                width = max(1, rect[2] - rect[0])
                height = max(1, rect[3] - rect[1])
                dpi = 96
                if hasattr(self._user32, "GetDpiForWindow"):
                    try:
                        dpi = int(self._user32.GetDpiForWindow(ctypes.c_void_p(hwnd)) or 96)
                    except Exception:  # noqa: BLE001
                        dpi = 96
                diameter = int(min(height, max(16, 2 * CORNER_RADIUS * dpi / 96)))
                rgn = self._gdi32.CreateRoundRectRgn(0, 0, width + 1, height + 1, diameter, diameter)
                if rgn and not self._user32.SetWindowRgn(ctypes.c_void_p(hwnd), rgn, True):
                    self._gdi32.DeleteObject(rgn)
        except Exception:  # noqa: BLE001
            pass

    # ---------- 生命周期与事件 ----------

    def _foreground_hwnd(self) -> int:
        if self._user32 is None:
            return 0
        try:
            return int(self._user32.GetForegroundWindow() or 0)
        except Exception:  # noqa: BLE001
            return 0

    def _restore_foreground(self) -> None:
        # 气泡启动时 WebView2 会短暂激活窗口，把焦点还给启动前的应用，避免打断输入。
        prev = getattr(self, "_prev_foreground", 0)
        if not prev or self._user32 is None or self._closing:
            return
        try:
            if self._hwnd and self._foreground_hwnd() == self._hwnd:
                self._user32.SetForegroundWindow(ctypes.c_void_p(prev))
        except Exception:  # noqa: BLE001
            pass

    def _schedule_restore_foreground(self) -> None:
        timer = threading.Timer(0.25, self._restore_foreground)
        timer.daemon = True
        timer.start()

    def _on_loaded(self, *_args: Any) -> None:
        self._ui_ready = True
        try:
            # pywebview 在 WinForms 无边框切换后会丢失部分尺寸，这里强制校准一次
            self._window.resize(WINDOW_WIDTH, self._height)
        except Exception:  # noqa: BLE001
            pass
        self._apply_backdrop()
        self._reflect()
        self._schedule_restore_foreground()

    def _on_shown(self, *_args: Any) -> None:
        self._apply_backdrop()
        self._schedule_restore_foreground()

    def _on_resized(self, *_args: Any) -> None:
        self._bg_dirty = True
        self._apply_backdrop()

    def _on_closed(self, *_args: Any) -> None:
        self._closing = True
        self._ws_stop.set()

    def _start_ws(self) -> None:
        self._ws_thread = threading.Thread(target=self._ws_thread_main, name="skydive-bubble-ws", daemon=True)
        self._ws_thread.start()

    def _ws_thread_main(self) -> None:
        try:
            from websockets.asyncio.client import connect
        except Exception:  # noqa: BLE001
            self._events.put({"type": "_disconnected"})
            return

        url = _ws_url(self.url)

        async def run() -> None:
            backoff = 0.5
            while not self._ws_stop.is_set():
                try:
                    async with connect(url, open_timeout=2.0, ping_interval=20, ping_timeout=20) as ws:
                        self._ws_loop = asyncio.get_running_loop()
                        self._ws_conn = ws
                        self._events.put({"type": "_connected"})
                        backoff = 0.5
                        async for message in ws:
                            if isinstance(message, str):
                                try:
                                    obj = json.loads(message)
                                except Exception:  # noqa: BLE001
                                    continue
                                if isinstance(obj, dict):
                                    self._events.put(obj)
                except Exception:  # noqa: BLE001
                    self._events.put({"type": "_disconnected"})
                finally:
                    self._ws_conn = None
                    self._ws_loop = None
                if self._ws_stop.is_set():
                    break
                await asyncio.sleep(backoff)
                backoff = min(3.0, backoff * 1.5)

        try:
            asyncio.run(run())
        except Exception:  # noqa: BLE001
            self._events.put({"type": "_disconnected"})

    def _send(self, obj: dict[str, Any]) -> bool:
        loop = self._ws_loop
        ws = self._ws_conn
        if loop is None or ws is None:
            return False
        try:
            asyncio.run_coroutine_threadsafe(ws.send(json.dumps(obj, ensure_ascii=False)), loop)
            return True
        except Exception:  # noqa: BLE001
            return False

    # ---------- 事件泵与渲染 ----------

    def _worker(self, _win: Any) -> None:
        deadline = time.monotonic() + 5.0
        while not self._closing and not self._get_hwnd() and time.monotonic() < deadline:
            time.sleep(0.05)
        hwnd = self._get_hwnd()
        if hwnd:
            self._apply_backdrop()
        sct = None
        try:
            import mss

            sct = mss.mss()
        except Exception:  # noqa: BLE001
            sct = None
        last_bg = 0.0
        try:
            while not self._closing:
                self._pump_events()
                self._poll_hotkeys()
                now = time.monotonic()
                if sct is not None and hwnd and self._ui_ready and (self._bg_dirty or now - last_bg >= 0.9):
                    last_bg = now
                    self._bg_dirty = False
                    self._capture_backdrop(sct, hwnd)
                time.sleep(0.03)
        finally:
            if sct is not None:
                try:
                    sct.close()
                except Exception:  # noqa: BLE001
                    pass

    def _capture_backdrop(self, sct: Any, hwnd: int) -> None:
        """抓取气泡身后的桌面区域并模糊成玻璃底图；抓取瞬间把自己排除在截图外。"""
        if not self._ui_ready or self._closing or self._window is None:
            return
        try:
            rect = (ctypes.c_long * 4)()
            if not self._user32.GetWindowRect(ctypes.c_void_p(hwnd), ctypes.byref(rect)):
                return
            left, top = int(rect[0]), int(rect[1])
            width, height = int(rect[2]) - left, int(rect[3]) - top
            if width <= 0 or height <= 0:
                return
            region = {"left": left, "top": top, "width": width, "height": height}
            if self._user32.SetWindowDisplayAffinity(ctypes.c_void_p(hwnd), 0x11):
                try:
                    shot = sct.grab(region)
                finally:
                    self._user32.SetWindowDisplayAffinity(ctypes.c_void_p(hwnd), 0)
            else:
                shot = sct.grab(region)
            import base64
            import io

            from PIL import Image, ImageFilter

            img = Image.frombytes("RGB", shot.size, shot.rgb)
            img = img.filter(ImageFilter.GaussianBlur(radius=max(8, width // 80)))
            buf = io.BytesIO()
            img.save(buf, format="JPEG", quality=55)
            url = "data:image/jpeg;base64," + base64.b64encode(buf.getvalue()).decode("ascii")
            self._window.evaluate_js("window.sky && window.sky.setBackdrop(" + json.dumps(url) + ")")
        except Exception:  # noqa: BLE001
            pass

    def _pump_events(self) -> None:
        changed = False
        while True:
            try:
                event = self._events.get_nowait()
            except queue.Empty:
                break
            etype = str(event.get("type") or "")
            if etype == "_connected":
                self.model.set_connected()
                self.model.status_text = "已连接"
            elif etype == "_disconnected":
                self.model.set_disconnected(self.url)
            else:
                self.model.apply(event)
            changed = True
        if changed:
            self._reflect()

    def _resize_for_confirm(self) -> None:
        want = CONFIRM_HEIGHT if self.model.needs_confirm else WINDOW_HEIGHT
        if want == self._height or not self._ui_ready or self._window is None:
            return
        try:
            self._window.resize(WINDOW_WIDTH, want)
            self._height = want
            self._bg_dirty = True
            self._apply_backdrop()
        except Exception:  # noqa: BLE001
            pass

    def _state_payload(self) -> dict[str, Any]:
        m = self.model
        if m.emergency or m.mode == "stopped":
            dot_color = DANGER
        elif not m.connected:
            dot_color = MUTED
        elif m.mode in {"listening", "transcribing"}:
            dot_color = ACCENT
        elif m.mode == "confirm":
            dot_color = "#D8A24A"
        elif m.mode in {"error", "unavailable"}:
            dot_color = DANGER
        else:
            dot_color = SUCCESS
        active = m.mode in {"listening", "transcribing"} and not m.emergency
        if m.emergency:
            stop_label, stop_class = "解除", "is-emergency"
        elif active:
            stop_label, stop_class = "停止", "is-danger"
        else:
            stop_label, stop_class = "停止", ""
        return {
            "status": m.status_text,
            "subtitle": m.subtitle,
            "dot": dot_color,
            "active": active,
            "confirm": m.needs_confirm,
            "confirm_text": m.pending_text or "高危操作待确认",
            "stop_label": stop_label,
            "stop_class": stop_class,
        }

    def _push_state(self) -> None:
        if not self._ui_ready or self._window is None:
            return
        try:
            payload = json.dumps(self._state_payload(), ensure_ascii=False)
            self._window.evaluate_js(f"window.sky && window.sky.render({payload})")
        except Exception:  # noqa: BLE001
            pass

    def _reflect(self) -> None:
        with self._reflect_lock:
            self._resize_for_confirm()
            self._push_state()

    # ---------- 全局快捷键 ----------

    def _key_down(self, vk: int) -> bool:
        if self._user32 is None:
            return False
        try:
            return bool(self._user32.GetAsyncKeyState(vk) & 0x8000)
        except Exception:  # noqa: BLE001
            return False

    def _poll_hotkeys(self) -> None:
        if self._user32 is None:
            return
        ctrl_space = self._key_down(0x11) and self._key_down(0x20)
        if ctrl_space and not self._hotkey_held:
            self._hotkey_held = True
            self.toggle_listen()
        elif not ctrl_space:
            self._hotkey_held = False
        esc = self._key_down(0x1B)
        if esc and not self._esc_prev:
            now = time.monotonic()
            if self._last_esc and now - self._last_esc <= 0.65:
                self._last_esc = 0.0
                self.toggle_stop(force_stop=True)
            else:
                self._last_esc = now
        self._esc_prev = esc

    # ---------- JS 桥接与操作 ----------

    def drag_window(self) -> None:
        hwnd = self._get_hwnd()
        if not hwnd or self._user32 is None:
            return
        try:
            self._user32.ReleaseCapture()
            self._user32.SendMessageW(ctypes.c_void_p(hwnd), 0xA1, 2, 0)
        except Exception:  # noqa: BLE001
            pass

    def stop_clicked(self) -> None:
        self.toggle_stop()

    def confirm_clicked(self) -> None:
        self.confirm_pending()

    def cancel_clicked(self) -> None:
        self.cancel_pending()

    def _flash(self, status: str, subtitle: str) -> None:
        self.model.status_text = status
        self.model.subtitle = _short(subtitle, 72)
        self._reflect()

    def toggle_listen(self) -> None:
        if not self.model.connected:
            self._flash("未连接", f"请先启动 Sidecar：{self.url}")
            return
        if self.model.emergency:
            self._flash("已紧急停止", "点「解除」后恢复操作")
            return
        if self.hex_input:
            self._flash("请用 Hex 听写", HEX_HINT)
            return
        if self.model.mode in {"listening", "transcribing"}:
            self._send({"type": "voice_stop"})
            self.model.mode = "idle"
            self.model.status_text = "待命"
            self._reflect()
            return
        self.model.mode = "listening"
        self.model.status_text = "正在启动语音…"
        self._reflect()
        self._send({"type": "voice_start"})

    def toggle_stop(self, *, force_stop: bool = False) -> None:
        if self.model.emergency and not force_stop:
            self.clear_stop()
            return
        self._send({"type": "voice_stop"})
        self._send({"type": "emergency_stop"})
        self.model.emergency = True
        self.model.mode = "stopped"
        self.model.status_text = "已紧急停止"
        self.model.subtitle = "点「解除」或按 Ctrl+Space 前需先解除"
        self.model.pending_token = None
        self.model.pending_text = ""
        self._reflect()

    def clear_stop(self) -> None:
        self._send({"type": "clear_emergency_stop"})
        self.model.emergency = False
        self.model.mode = "idle"
        self.model.status_text = "待命"
        self.model.subtitle = self.model.transcript or self.model.idle_hint
        self._reflect()

    def confirm_pending(self) -> None:
        token = self.model.pending_token
        if not token:
            return
        if self._send({"type": "confirm", "token": token}):
            self.model.status_text = "正在确认执行…"
            self._reflect()

    def cancel_pending(self) -> None:
        token = self.model.pending_token
        if not token:
            return
        self._send({"type": "cancel", "token": token})
        self.model.pending_token = None
        self.model.pending_text = ""
        self.model.mode = "idle"
        self.model.status_text = "已取消"
        self.model.subtitle = "已取消本次待确认动作"
        self._reflect()

    def close(self) -> None:
        if self._closing:
            return
        self._closing = True
        self._ws_stop.set()
        conn = self._ws_conn
        loop = self._ws_loop
        if conn is not None and loop is not None:
            try:
                asyncio.run_coroutine_threadsafe(conn.close(), loop)
            except Exception:  # noqa: BLE001
                pass
        try:
            if self._window is not None:
                self._window.destroy()
        except Exception:  # noqa: BLE001
            pass

    def run(self) -> None:
        try:
            self._webview.start(self._worker, self._window, gui="edgechromium", private_mode=True)
        finally:
            self._closing = True
            self._ws_stop.set()


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(description="Skydive 语音悬浮气泡（WebView2 毛玻璃；Ctrl+Space 开始/停止，Esc 双击紧急停止）")
    parser.add_argument("--url", default="http://127.0.0.1:8765", help="Sidecar 地址")
    parser.add_argument("--demo", action="store_true", help="仅显示界面、不连接 Sidecar")
    parser.add_argument("--hex-input", action="store_true", help="使用 Hex 听写：Ctrl+Space 不再启动内置录音")
    args = parser.parse_args(argv)
    bubble = FloatingBubble(args.url, connect=not args.demo, hex_input=args.hex_input)
    bubble.run()


if __name__ == "__main__":
    main()
