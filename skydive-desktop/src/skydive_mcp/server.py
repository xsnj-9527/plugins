"""Skydive MCP Server 入口（stdio），注册全部简体中文工具。"""

from __future__ import annotations

import argparse
import base64
import json
import re
import sys
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from typing import Any

from mcp.server import MCPServer
from mcp.types import ImageContent, TextContent

from skydive_mcp import __version__
from skydive_mcp.backends import create_backend
from skydive_mcp.backends.base import ScreenshotResult, UIElement
from skydive_mcp.config import AppConfig, load_safety_rules
from skydive_mcp.coordinates import CoordinateMapper, resolve_target_point, screenshot_to_physical
from skydive_mcp.safety import SafetyGuard


def _text(obj: Any) -> TextContent:
    if isinstance(obj, str):
        return TextContent(type="text", text=obj)
    return TextContent(type="text", text=json.dumps(obj, ensure_ascii=False, indent=2))


def _image(shot: ScreenshotResult) -> ImageContent:
    return ImageContent(
        type="image",
        data=base64.b64encode(shot.png_bytes).decode("ascii"),
        mimeType=shot.mime or "image/png",
    )


def _blocked(decision) -> list:
    return [_text({"状态": "已拦截", **decision.to_dict()})]


def build_server(*, mock: bool | None = None, config: AppConfig | None = None) -> MCPServer:
    cfg = config or AppConfig.from_env()
    if mock is None:
        mock = cfg.mock_mode or (not sys.platform.startswith("win"))
    elif mock:
        cfg.mock_mode = True

    backend = create_backend(mock=bool(mock))
    mapper = CoordinateMapper(virtual=backend.get_virtual_screen())
    rules = load_safety_rules(cfg.safety_rules_path)
    guard = SafetyGuard(
        rules,
        ttl_seconds=cfg.confirmation_ttl_seconds,
        failsafe_enabled=cfg.failsafe_enabled,
    )

    mcp = MCPServer(
        name="skydive-desktop",
        title="Skydive 桌面操控",
        description="对标 OpenAI Skydive 的 Windows 桌面操控 MCP（简体中文）",
        version=__version__,
        instructions=(
            "你正在通过 Skydive MCP 操控用户的 Windows 桌面。"
            "所有高危操作（删文件、发消息、提交/支付、危险快捷键等）会被硬拦截，"
            "必须先向用户说明具体风险与目标并征得明确同意，再携带 confirmation_token 重试。"
            "截图默认 JPEG、1280x720；可用 image_x/image_y（截图像素）或 physical_x/physical_y（物理像素）定位。"
            "做完动作尽量用 click_and_capture / type_and_capture / scroll_and_capture / run_actions 一把拿到新截图。"
            "默认不要注册任何开机自启。界面与回复请使用简体中文。"
        ),
    )

    # ---------- 内部工具 ----------

    def _guard(tool: str, params: dict[str, Any], *, control_name: str | None = None):
        win = None
        try:
            win = backend.get_active_window()
        except Exception:
            win = None
        return guard.evaluate(
            tool,
            params,
            active_window_title=win.title if win else None,
            control_name=control_name,
        )

    def _maybe_highlight(x: int, y: int) -> None:
        if cfg.highlight_before_action:
            try:
                backend.highlight_point(
                    x, y, duration_ms=cfg.highlight_duration_ms, color=cfg.default_annotation_color
                )
            except Exception:
                pass

    def _active_window_dict():
        try:
            w = backend.get_active_window()
            return w.to_dict() if w else None
        except Exception:
            return None

    def _capture_response(
        shot: ScreenshotResult,
        *,
        omit_if_unchanged: bool = False,
        extra: dict[str, Any] | None = None,
    ) -> list:
        mapper.remember_capture(shot.meta)
        meta: dict[str, Any] = {
            "状态": "成功",
            "截图元数据": shot.meta.to_dict(),
            "屏幕哈希": shot.sha256,
            "是否变化": shot.changed,
            "格式": shot.mime,
            "字节数": len(shot.png_bytes),
            "耗时毫秒": {"采集": round(shot.capture_ms, 1), "编码": round(shot.encode_ms, 1)},
            "活动窗口": _active_window_dict(),
            "备注": shot.note or "",
            "示例": bool(cfg.mock_mode or "示例" in (shot.note or "")),
            "坐标说明": "后续可用 physical_x/y 或 image_x/y（相对本张截图）进行点击",
        }
        if extra:
            meta.update(extra)
        if omit_if_unchanged and shot.changed is False:
            meta["图像已省略"] = "画面与上次相同；需要图片可传 force_image=true"
            return [_text(meta)]
        return [_image(shot), _text(meta)]

    def _capture_screen_shot(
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
        vs = backend.get_virtual_screen()
        mapper.set_virtual(vs.x, vs.y, vs.width, vs.height)
        return backend.capture_screen(
            monitor_index=monitor_index,
            virtual_desktop=virtual_desktop,
            max_width=max_width or cfg.max_screenshot_width,
            max_height=max_height or cfg.max_screenshot_height,
            show_grid=show_grid,
            grid_step=grid_step,
            image_format=image_format or cfg.screenshot_format,
            quality=cfg.screenshot_quality if quality is None else quality,
            region=region,
        )

    # UIA 快照缓存：按 hwnd / 活动窗口 / TTL 失效
    tree_cache: dict[tuple, tuple[float, list[UIElement], int | None]] = {}
    cache_lock = threading.Lock()

    def _active_hwnd() -> int | None:
        try:
            w = backend.get_active_window()
            return w.hwnd if w else None
        except Exception:
            return None

    def _get_tree_cached(
        *,
        hwnd: int | None = None,
        depth: int = 3,
        keyword: str | None = None,
        interactive_only: bool = False,
        refresh: bool = False,
    ) -> tuple[list[UIElement], bool]:
        active = _active_hwnd()
        key = (hwnd, int(depth), keyword or "", bool(interactive_only))
        ttl = max(0, cfg.ui_cache_ttl_ms) / 1000.0
        now = time.monotonic()
        with cache_lock:
            ent = tree_cache.get(key)
            if not refresh and ent:
                ts, items, cached_active = ent
                if now - ts <= ttl and (hwnd is not None or cached_active == active):
                    return items, True
        items = backend.get_ui_tree(
            hwnd=hwnd, depth=depth, keyword=keyword, interactive_only=interactive_only
        )
        with cache_lock:
            tree_cache[key] = (time.monotonic(), items, active)
        return items, False

    def _find_cached(
        *,
        name: str | None = None,
        control_type: str | None = None,
        automation_id: str | None = None,
        hwnd: int | None = None,
        refresh: bool = False,
    ) -> tuple[UIElement | None, bool]:
        items, hit = _get_tree_cached(
            hwnd=hwnd, depth=6, keyword=None, interactive_only=False, refresh=refresh
        )
        for e in items:
            if name and e.name != name:
                continue
            if control_type and e.control_type != control_type:
                if control_type not in e.control_type and e.control_type not in control_type:
                    continue
            if automation_id and e.automation_id != automation_id:
                continue
            return e, hit
        return None, hit

    def _resolve(physical_x, physical_y, image_x, image_y):
        return resolve_target_point(
            physical_x=physical_x,
            physical_y=physical_y,
            image_x=image_x,
            image_y=image_y,
            mapper=mapper,
        )

    # ---------- 看屏 ----------

    @mcp.tool(name="get_screen_info", description="获取虚拟桌面、显示器列表与 DPI/光标等屏幕信息（简体中文）。")
    def get_screen_info() -> list:
        info = backend.get_screen_info()
        vs = backend.get_virtual_screen()
        mapper.set_virtual(vs.x, vs.y, vs.width, vs.height)
        return [_text({"状态": "成功", "数据": info, "示例标记": cfg.mock_mode})]

    @mcp.tool(
        name="capture_screen",
        description=(
            "截取主屏/指定显示器/虚拟全桌面。默认 JPEG 80 质量、最大 1280x720；可用 region=[x,y,w,h] 裁剪物理区域、"
            "image_format=png/webp 切换格式、force_image=true 强制返回图片（画面未变化时默认省略图片省流量）。"
            "返回图片与物理/DPI/缩放/哈希/是否变化元数据。"
        ),
    )
    def capture_screen(
        monitor_index: int | None = None,
        virtual_desktop: bool = False,
        max_width: int | None = None,
        max_height: int | None = None,
        show_grid: bool = False,
        grid_step: int = 100,
        image_format: str | None = None,
        quality: int | None = None,
        region: list[int] | None = None,
        force_image: bool = False,
    ) -> list:
        shot = _capture_screen_shot(
            monitor_index=monitor_index,
            virtual_desktop=virtual_desktop,
            max_width=max_width,
            max_height=max_height,
            show_grid=show_grid,
            grid_step=grid_step,
            image_format=image_format,
            quality=quality,
            region=region,
        )
        return _capture_response(shot, omit_if_unchanged=not force_image)

    @mcp.tool(name="capture_window", description="截取指定窗口（按句柄或标题包含匹配，默认当前活动窗口）；支持 JPEG/PNG/WebP 与省流量省略未变化图片。")
    def capture_window(
        hwnd: int | None = None,
        title_contains: str | None = None,
        max_width: int | None = None,
        max_height: int | None = None,
        show_grid: bool = False,
        grid_step: int = 100,
        image_format: str | None = None,
        quality: int | None = None,
        force_image: bool = False,
    ) -> list:
        shot = backend.capture_window(
            hwnd=hwnd,
            title_contains=title_contains,
            max_width=max_width or cfg.max_screenshot_width,
            max_height=max_height or cfg.max_screenshot_height,
            show_grid=show_grid,
            grid_step=grid_step,
            image_format=image_format or cfg.screenshot_format,
            quality=cfg.screenshot_quality if quality is None else quality,
        )
        return _capture_response(shot, omit_if_unchanged=not force_image)

    @mcp.tool(name="list_windows", description="列出可见窗口：标题、进程、句柄、坐标、DPI 等信息。")
    def list_windows() -> list:
        wins = [w.to_dict() for w in backend.list_windows()]
        return [_text({"状态": "成功", "窗口数": len(wins), "窗口": wins, "示例": cfg.mock_mode})]

    # ---------- UI Automation ----------

    @mcp.tool(
        name="get_ui_tree",
        description="读取当前/指定窗口的 UI Automation 控件树（可限深度、关键词、只看可交互控件）；默认使用 TTL 缓存，refresh=true 强制刷新。",
    )
    def get_ui_tree(
        hwnd: int | None = None,
        depth: int = 3,
        keyword: str | None = None,
        interactive_only: bool = False,
        refresh: bool = False,
    ) -> list:
        elems, hit = _get_tree_cached(
            hwnd=hwnd, depth=depth, keyword=keyword, interactive_only=interactive_only, refresh=refresh
        )
        items = [e.to_dict() for e in elems]
        return [_text({"状态": "成功", "控件数": len(items), "控件": items, "缓存命中": hit, "示例": cfg.mock_mode})]

    @mcp.tool(
        name="get_ui_snapshot",
        description="一次获取扁平化 UI 控件快照（默认深度 6、带缓存）；include_screenshot=true 时并行截屏与读取 UIA，返回新截图+控件。",
    )
    def get_ui_snapshot(
        hwnd: int | None = None,
        depth: int = 6,
        interactive_only: bool = False,
        keyword: str | None = None,
        refresh: bool = False,
        include_screenshot: bool = False,
    ) -> list:
        shot = None
        if include_screenshot:
            with ThreadPoolExecutor(max_workers=1) as ex:
                fut = ex.submit(
                    _capture_screen_shot,
                    max_width=cfg.max_screenshot_width,
                    max_height=cfg.max_screenshot_height,
                )
                elems, hit = _get_tree_cached(
                    hwnd=hwnd, depth=depth, keyword=keyword,
                    interactive_only=interactive_only, refresh=refresh,
                )
                shot = fut.result()
        else:
            elems, hit = _get_tree_cached(
                hwnd=hwnd, depth=depth, keyword=keyword,
                interactive_only=interactive_only, refresh=refresh,
            )
        items = [e.to_dict() for e in elems]
        extra = {
            "控件数": len(items),
            "控件": items,
            "缓存命中": hit,
            "并行截屏": bool(include_screenshot),
        }
        if shot is not None:
            return _capture_response(shot, omit_if_unchanged=False, extra=extra)
        return [_text({"状态": "成功", **extra, "活动窗口": _active_window_dict(), "示例": cfg.mock_mode})]

    @mcp.tool(name="find_ui_element", description="按名称/类型/AutomationId 查找控件，返回物理边界与中心点；优先命中 UI 快照缓存。")
    def find_ui_element(
        name: str | None = None,
        control_type: str | None = None,
        automation_id: str | None = None,
        hwnd: int | None = None,
        refresh: bool = False,
    ) -> list:
        el, hit = _find_cached(
            name=name, control_type=control_type, automation_id=automation_id, hwnd=hwnd, refresh=refresh
        )
        if el is None:
            return [_text({"状态": "未找到", "说明": "没有匹配的控件", "缓存命中": hit})]
        return [_text({"状态": "成功", "控件": el.to_dict(), "缓存命中": hit, "示例": cfg.mock_mode})]

    @mcp.tool(
        name="click_ui_element",
        description="按控件定位并点击（优先命中 UI 快照缓存）。命中敏感控件名时会硬拦截，需 confirmation_token。",
    )
    def click_ui_element(
        name: str | None = None,
        control_type: str | None = None,
        automation_id: str | None = None,
        hwnd: int | None = None,
        button: str = "left",
        confirmation_token: str | None = None,
        refresh: bool = False,
    ) -> list:
        params = {
            "name": name,
            "control_type": control_type,
            "automation_id": automation_id,
            "hwnd": hwnd,
            "button": button,
            "confirmation_token": confirmation_token,
        }
        el, _hit = _find_cached(
            name=name, control_type=control_type, automation_id=automation_id, hwnd=hwnd, refresh=refresh
        )
        if el is None:
            return [_text({"状态": "失败", "说明": "未找到控件，拒绝点击"})]
        decision = _guard("click_ui_element", params, control_name=el.name)
        if not decision.allowed:
            try:
                backend.annotate_screen([{
                    "x": el.x, "y": el.y, "width": el.width, "height": el.height,
                    "label": "已拦截", "color": "#B00020", "duration_ms": 2500,
                }])
            except Exception:
                pass
            return _blocked(decision)
        _maybe_highlight(el.center_x, el.center_y)
        backend.mouse_click(el.center_x, el.center_y, button=button)
        return [_text({"状态": "成功", "已点击": el.to_dict(), "风险级别": decision.level.value})]

    # ---------- 键鼠 ----------

    @mcp.tool(name="mouse_move", description="移动鼠标到物理坐标或上次截图内像素坐标（自动 DPI/缩放换算）；可传 duration_ms 平滑移动。")
    def mouse_move(
        physical_x: int | None = None,
        physical_y: int | None = None,
        image_x: float | None = None,
        image_y: float | None = None,
        duration_ms: int | None = None,
    ) -> list:
        x, y = _resolve(physical_x, physical_y, image_x, image_y)
        backend.mouse_move(x, y, duration_ms=duration_ms)
        return [_text({"状态": "成功", "物理坐标": {"X": x, "Y": y}})]

    @mcp.tool(
        name="mouse_click",
        description="在目标点单击（left/right/middle）。可在敏感窗口上下文触发安全拦截。",
    )
    def mouse_click(
        physical_x: int | None = None,
        physical_y: int | None = None,
        image_x: float | None = None,
        image_y: float | None = None,
        button: str = "left",
        confirmation_token: str | None = None,
    ) -> list:
        params = {
            "physical_x": physical_x, "physical_y": physical_y,
            "image_x": image_x, "image_y": image_y, "button": button,
            "confirmation_token": confirmation_token,
        }
        decision = _guard("mouse_click", params)
        x, y = _resolve(physical_x, physical_y, image_x, image_y)
        if not decision.allowed:
            try:
                backend.annotate_screen([{
                    "x": x - 30, "y": y - 30, "width": 60, "height": 60,
                    "label": "已拦截", "color": "#B00020", "duration_ms": 2500,
                }])
            except Exception:
                pass
            return _blocked(decision)
        _maybe_highlight(x, y)
        backend.mouse_click(x, y, button=button)
        return [_text({"状态": "成功", "物理坐标": {"X": x, "Y": y}, "按键": button, "风险级别": decision.level.value})]

    @mcp.tool(name="mouse_double_click", description="在目标点双击。")
    def mouse_double_click(
        physical_x: int | None = None,
        physical_y: int | None = None,
        image_x: float | None = None,
        image_y: float | None = None,
        button: str = "left",
        confirmation_token: str | None = None,
    ) -> list:
        params = {
            "physical_x": physical_x, "physical_y": physical_y,
            "image_x": image_x, "image_y": image_y, "button": button,
            "confirmation_token": confirmation_token,
        }
        decision = _guard("mouse_double_click", params)
        x, y = _resolve(physical_x, physical_y, image_x, image_y)
        if not decision.allowed:
            return _blocked(decision)
        _maybe_highlight(x, y)
        backend.mouse_double_click(x, y, button=button)
        return [_text({"状态": "成功", "物理坐标": {"X": x, "Y": y}})]

    @mcp.tool(name="mouse_drag", description="从起点拖拽到终点（物理或截图像素坐标）。")
    def mouse_drag(
        physical_x1: int | None = None,
        physical_y1: int | None = None,
        physical_x2: int | None = None,
        physical_y2: int | None = None,
        image_x1: float | None = None,
        image_y1: float | None = None,
        image_x2: float | None = None,
        image_y2: float | None = None,
        button: str = "left",
    ) -> list:
        x1, y1 = _resolve(physical_x1, physical_y1, image_x1, image_y1)
        x2, y2 = _resolve(physical_x2, physical_y2, image_x2, image_y2)
        backend.mouse_drag(x1, y1, x2, y2, button=button)
        return [_text({"状态": "成功", "起点": {"X": x1, "Y": y1}, "终点": {"X": x2, "Y": y2}})]

    @mcp.tool(name="mouse_scroll", description="在目标点滚动滚轮（dy 正向下/负向上，dx 为水平，单位为滚轮格）。")
    def mouse_scroll(
        physical_x: int | None = None,
        physical_y: int | None = None,
        image_x: float | None = None,
        image_y: float | None = None,
        dy: int = -3,
        dx: int = 0,
    ) -> list:
        x, y = _resolve(physical_x, physical_y, image_x, image_y)
        backend.mouse_scroll(x, y, dy=dy, dx=dx)
        return [_text({"状态": "成功", "物理坐标": {"X": x, "Y": y}, "dy": dy, "dx": dx})]

    @mcp.tool(
        name="type_text",
        description="输入文本（Windows 使用 SendInput Unicode，中文不依赖输入法）。敏感内容/窗口会拦截。",
    )
    def type_text(text: str, confirmation_token: str | None = None) -> list:
        params = {"text": text, "confirmation_token": confirmation_token}
        decision = _guard("type_text", params)
        if not decision.allowed:
            return _blocked(decision)
        backend.type_text(text)
        return [_text({"状态": "成功", "已输入字符数": len(text), "风险级别": decision.level.value})]

    @mcp.tool(
        name="press_keys",
        description="按下组合键，如 ctrl+c、alt+tab、win+d、delete、end（支持中文键名别名）。高危组合硬拦截。",
    )
    def press_keys(keys: list[str], confirmation_token: str | None = None) -> list:
        params = {"keys": keys, "confirmation_token": confirmation_token}
        decision = _guard("press_keys", params)
        if not decision.allowed:
            return _blocked(decision)
        backend.press_keys(keys)
        return [_text({"状态": "成功", "按键": keys, "风险级别": decision.level.value})]

    @mcp.tool(name="wait", description="等待指定毫秒，用于操作间节奏控制。")
    def wait(ms: int = 500) -> list:
        backend.wait(int(ms))
        return [_text({"状态": "成功", "已等待毫秒": int(ms)})]

    # ---------- 组合动作（一次往返拿到新画面） ----------

    @mcp.tool(
        name="click_and_capture",
        description="点击后等待并返回新截图+活动窗口。可传坐标（physical_x/y 或 image_x/y），也可传控件 name/control_type/automation_id 自动定位。敏感目标硬拦截，需 confirmation_token。",
    )
    def click_and_capture(
        physical_x: int | None = None,
        physical_y: int | None = None,
        image_x: float | None = None,
        image_y: float | None = None,
        button: str = "left",
        name: str | None = None,
        control_type: str | None = None,
        automation_id: str | None = None,
        hwnd: int | None = None,
        confirmation_token: str | None = None,
        wait_ms: int = 250,
    ) -> list:
        action_info: dict[str, Any]
        if name or control_type or automation_id:
            params = {
                "name": name, "control_type": control_type, "automation_id": automation_id,
                "hwnd": hwnd, "button": button, "confirmation_token": confirmation_token,
            }
            el, _hit = _find_cached(
                name=name, control_type=control_type, automation_id=automation_id, hwnd=hwnd
            )
            if el is None:
                return [_text({"状态": "失败", "说明": "未找到控件，拒绝点击"})]
            decision = _guard("click_ui_element", params, control_name=el.name)
            if not decision.allowed:
                try:
                    backend.annotate_screen([{
                        "x": el.x, "y": el.y, "width": el.width, "height": el.height,
                        "label": "已拦截", "color": "#B00020", "duration_ms": 2500,
                    }])
                except Exception:
                    pass
                return _blocked(decision)
            x, y = el.center_x, el.center_y
            _maybe_highlight(x, y)
            backend.mouse_click(x, y, button=button)
            action_info = {"op": "click_ui_element", "已点击": el.to_dict(), "风险级别": decision.level.value}
        else:
            params = {
                "physical_x": physical_x, "physical_y": physical_y,
                "image_x": image_x, "image_y": image_y, "button": button,
                "confirmation_token": confirmation_token,
            }
            decision = _guard("mouse_click", params)
            x, y = _resolve(physical_x, physical_y, image_x, image_y)
            if not decision.allowed:
                try:
                    backend.annotate_screen([{
                        "x": x - 30, "y": y - 30, "width": 60, "height": 60,
                        "label": "已拦截", "color": "#B00020", "duration_ms": 2500,
                    }])
                except Exception:
                    pass
                return _blocked(decision)
            _maybe_highlight(x, y)
            backend.mouse_click(x, y, button=button)
            action_info = {
                "op": "click", "物理坐标": {"X": x, "Y": y}, "按键": button,
                "风险级别": decision.level.value,
            }
        if wait_ms > 0:
            backend.wait(int(wait_ms))
        shot = _capture_screen_shot()
        return _capture_response(shot, omit_if_unchanged=False, extra={"已执行动作": action_info})

    @mcp.tool(
        name="type_and_capture",
        description="输入文本后等待并返回新截图+活动窗口；敏感文本/窗口硬拦截，需 confirmation_token。",
    )
    def type_and_capture(text: str, confirmation_token: str | None = None, wait_ms: int = 300) -> list:
        params = {"text": text, "confirmation_token": confirmation_token}
        decision = _guard("type_text", params)
        if not decision.allowed:
            return _blocked(decision)
        backend.type_text(text)
        if wait_ms > 0:
            backend.wait(int(wait_ms))
        shot = _capture_screen_shot()
        return _capture_response(
            shot, omit_if_unchanged=False,
            extra={"已执行动作": {"op": "type_text", "字符数": len(text), "风险级别": decision.level.value}},
        )

    @mcp.tool(
        name="scroll_and_capture",
        description="在目标点滚动滚轮（dy 正向下/负向上）后等待并返回新截图+活动窗口。",
    )
    def scroll_and_capture(
        physical_x: int | None = None,
        physical_y: int | None = None,
        image_x: float | None = None,
        image_y: float | None = None,
        dy: int = -3,
        dx: int = 0,
        wait_ms: int = 250,
    ) -> list:
        x, y = _resolve(physical_x, physical_y, image_x, image_y)
        backend.mouse_scroll(x, y, dy=dy, dx=dx)
        if wait_ms > 0:
            backend.wait(int(wait_ms))
        shot = _capture_screen_shot()
        return _capture_response(
            shot, omit_if_unchanged=False,
            extra={"已执行动作": {"op": "scroll", "物理坐标": {"X": x, "Y": y}, "dy": dy, "dx": dx}},
        )

    @mcp.tool(
        name="wait_for_change",
        description="本地轮询屏幕哈希直到画面变化或超时（不消耗模型回合）；变化后可返回新截图。",
    )
    def wait_for_change(
        timeout_ms: int = 5000,
        poll_ms: int = 200,
        monitor_index: int | None = None,
        virtual_desktop: bool = False,
        region: list[int] | None = None,
        include_image: bool = True,
    ) -> list:
        poll = max(20, int(poll_ms))
        start_hash = backend.get_screen_hash(
            monitor_index=monitor_index, virtual_desktop=virtual_desktop, region=region
        )
        t0 = time.monotonic()
        deadline = t0 + max(0, int(timeout_ms)) / 1000.0
        while True:
            remaining = deadline - time.monotonic()
            if remaining <= 0:
                break
            backend.wait(min(poll, max(1, int(remaining * 1000))))
            cur = backend.get_screen_hash(
                monitor_index=monitor_index, virtual_desktop=virtual_desktop, region=region
            )
            if cur != start_hash:
                elapsed = round((time.monotonic() - t0) * 1000.0, 1)
                if include_image:
                    shot = _capture_screen_shot(
                        monitor_index=monitor_index,
                        virtual_desktop=virtual_desktop,
                        region=region,
                    )
                    return _capture_response(
                        shot, omit_if_unchanged=False,
                        extra={
                            "检测到变化": True, "等待耗时毫秒": elapsed,
                            "初始哈希": start_hash[:12], "当前哈希": cur[:12],
                        },
                    )
                return [_text({
                    "状态": "成功", "检测到变化": True, "等待耗时毫秒": elapsed,
                    "初始哈希": start_hash, "当前哈希": cur,
                })]
        return [_text({
            "状态": "超时", "检测到变化": False,
            "已等待毫秒": round((time.monotonic() - t0) * 1000.0, 1),
            "哈希": start_hash,
        })]

    @mcp.tool(
        name="wait_for_window",
        description="本地轮询窗口列表，直到匹配标题/进程/句柄的窗口出现或超时（不消耗模型回合）。",
    )
    def wait_for_window(
        title_contains: str | None = None,
        process_name: str | None = None,
        hwnd: int | None = None,
        timeout_ms: int = 5000,
        poll_ms: int = 200,
    ) -> list:
        if title_contains is None and process_name is None and hwnd is None:
            return [_text({"状态": "失败", "说明": "至少提供 title_contains / process_name / hwnd 之一"})]

        def match(w) -> bool:
            if hwnd is not None and int(w.hwnd) != int(hwnd):
                return False
            if title_contains and title_contains.lower() not in (w.title or "").lower():
                return False
            if process_name and process_name.lower() not in (w.process_name or "").lower():
                return False
            return True

        t0 = time.monotonic()
        deadline = t0 + max(0, int(timeout_ms)) / 1000.0
        while True:
            found = next((w for w in backend.list_windows() if match(w)), None)
            if found is not None:
                return [_text({
                    "状态": "成功", "窗口": found.to_dict(), "是否活动": found.is_active,
                    "等待耗时毫秒": round((time.monotonic() - t0) * 1000.0, 1),
                })]
            if time.monotonic() >= deadline:
                break
            backend.wait(min(max(20, int(poll_ms)), max(1, int((deadline - time.monotonic()) * 1000))))
        return [_text({
            "状态": "超时",
            "说明": "未等到匹配窗口",
            "已等待毫秒": round((time.monotonic() - t0) * 1000.0, 1),
        })]

    @mcp.tool(
        name="run_actions",
        description=(
            "批量执行动作（click/double_click/move/drag/scroll/type_text/press_keys/click_ui_element/wait），"
            "逐个走安全校验；默认结束后返回新截图。高危动作被拦时会返回已执行数量、待确认动作索引与 confirmation_token，"
            "请只重试「剩余动作」。"
        ),
    )
    def run_actions(
        actions: list[dict[str, Any]],
        stop_on_error: bool = True,
        capture_after: bool = True,
    ) -> list:
        op_alias = {
            "点击": "click", "双击": "double_click", "移动": "move", "拖拽": "drag",
            "滚动": "scroll", "输入": "type_text", "按键": "press_keys", "等待": "wait",
            "点击控件": "click_ui_element",
        }
        executed: list[dict[str, Any]] = []
        if not actions:
            return [_text({"状态": "失败", "说明": "actions 不能为空"})]

        def blocked_batch(decision, idx: int) -> list:
            return [_text({
                "状态": "已拦截",
                "已执行动作数": len(executed),
                "已执行动作": executed,
                "待确认动作索引": idx,
                "待确认动作": actions[idx],
                "剩余动作": actions[idx:],
                "提示": "高危动作未执行；请将「剩余动作」连同 confirmation_token 放到新请求里，避免重复已执行动作。",
                **decision.to_dict(),
            })]

        for idx, raw in enumerate(actions):
            if not isinstance(raw, dict):
                err = "动作必须是对象"
                if stop_on_error:
                    return [_text({"状态": "失败", "失败索引": idx, "错误": err, "已执行动作": executed})]
                executed.append({"索引": idx, "op": "", "状态": "失败", "错误": err})
                continue
            op = str(raw.get("op") or raw.get("动作") or "").strip().lower()
            op = op_alias.get(op, op)
            try:
                if op == "wait":
                    ms = int(raw.get("ms", raw.get("毫秒", 300)))
                    backend.wait(ms)
                    entry = {"索引": idx, "op": op, "状态": "成功", "毫秒": ms}
                elif op == "move":
                    x, y = _resolve(
                        raw.get("physical_x"), raw.get("physical_y"),
                        raw.get("image_x"), raw.get("image_y"),
                    )
                    backend.mouse_move(x, y, duration_ms=raw.get("duration_ms"))
                    entry = {"索引": idx, "op": op, "状态": "成功", "物理坐标": {"X": x, "Y": y}}
                elif op in ("click", "double_click"):
                    tool_name = "mouse_click" if op == "click" else "mouse_double_click"
                    button = str(raw.get("button") or "left")
                    token = raw.get("confirmation_token")
                    params = {
                        "physical_x": raw.get("physical_x"), "physical_y": raw.get("physical_y"),
                        "image_x": raw.get("image_x"), "image_y": raw.get("image_y"),
                        "button": button, "confirmation_token": token,
                    }
                    x, y = _resolve(
                        raw.get("physical_x"), raw.get("physical_y"),
                        raw.get("image_x"), raw.get("image_y"),
                    )
                    decision = _guard(tool_name, params)
                    if not decision.allowed:
                        try:
                            backend.annotate_screen([{
                                "x": x - 30, "y": y - 30, "width": 60, "height": 60,
                                "label": "已拦截", "color": "#B00020", "duration_ms": 2500,
                            }])
                        except Exception:
                            pass
                        return blocked_batch(decision, idx)
                    _maybe_highlight(x, y)
                    if op == "click":
                        backend.mouse_click(x, y, button=button)
                    else:
                        backend.mouse_double_click(x, y, button=button)
                    entry = {
                        "索引": idx, "op": op, "状态": "成功",
                        "物理坐标": {"X": x, "Y": y}, "风险级别": decision.level.value,
                    }
                elif op == "click_ui_element":
                    name = raw.get("name")
                    control_type = raw.get("control_type")
                    automation_id = raw.get("automation_id")
                    hwnd = raw.get("hwnd")
                    button = str(raw.get("button") or "left")
                    token = raw.get("confirmation_token")
                    el, _hit = _find_cached(
                        name=name, control_type=control_type,
                        automation_id=automation_id, hwnd=hwnd,
                    )
                    if el is None:
                        raise ValueError("未找到控件，拒绝点击")
                    params = {
                        "name": name, "control_type": control_type,
                        "automation_id": automation_id, "hwnd": hwnd,
                        "button": button, "confirmation_token": token,
                    }
                    decision = _guard("click_ui_element", params, control_name=el.name)
                    if not decision.allowed:
                        try:
                            backend.annotate_screen([{
                                "x": el.x, "y": el.y, "width": el.width, "height": el.height,
                                "label": "已拦截", "color": "#B00020", "duration_ms": 2500,
                            }])
                        except Exception:
                            pass
                        return blocked_batch(decision, idx)
                    _maybe_highlight(el.center_x, el.center_y)
                    backend.mouse_click(el.center_x, el.center_y, button=button)
                    entry = {
                        "索引": idx, "op": op, "状态": "成功",
                        "已点击": el.to_dict(), "风险级别": decision.level.value,
                    }
                elif op == "scroll":
                    x, y = _resolve(
                        raw.get("physical_x"), raw.get("physical_y"),
                        raw.get("image_x"), raw.get("image_y"),
                    )
                    dy = int(raw.get("dy", -3))
                    dx = int(raw.get("dx", 0))
                    backend.mouse_scroll(x, y, dy=dy, dx=dx)
                    entry = {
                        "索引": idx, "op": op, "状态": "成功",
                        "物理坐标": {"X": x, "Y": y}, "dy": dy, "dx": dx,
                    }
                elif op == "drag":
                    x1, y1 = _resolve(
                        raw.get("physical_x1"), raw.get("physical_y1"),
                        raw.get("image_x1"), raw.get("image_y1"),
                    )
                    x2, y2 = _resolve(
                        raw.get("physical_x2"), raw.get("physical_y2"),
                        raw.get("image_x2"), raw.get("image_y2"),
                    )
                    button = str(raw.get("button") or "left")
                    backend.mouse_drag(x1, y1, x2, y2, button=button)
                    entry = {
                        "索引": idx, "op": op, "状态": "成功",
                        "起点": {"X": x1, "Y": y1}, "终点": {"X": x2, "Y": y2},
                    }
                elif op == "type_text":
                    text = str(raw.get("text") or "")
                    params = {"text": text, "confirmation_token": raw.get("confirmation_token")}
                    decision = _guard("type_text", params)
                    if not decision.allowed:
                        return blocked_batch(decision, idx)
                    backend.type_text(text)
                    entry = {
                        "索引": idx, "op": op, "状态": "成功",
                        "字符数": len(text), "风险级别": decision.level.value,
                    }
                elif op == "press_keys":
                    raw_keys = raw.get("keys")
                    if isinstance(raw_keys, str):
                        keys = [k for k in re.split(r"[+\s]+", raw_keys.strip()) if k]
                    else:
                        keys = list(raw_keys or [])
                    if not keys:
                        raise ValueError("press_keys 缺少 keys")
                    params = {"keys": keys, "confirmation_token": raw.get("confirmation_token")}
                    decision = _guard("press_keys", params)
                    if not decision.allowed:
                        return blocked_batch(decision, idx)
                    backend.press_keys(keys)
                    entry = {
                        "索引": idx, "op": op, "状态": "成功",
                        "按键": keys, "风险级别": decision.level.value,
                    }
                else:
                    raise ValueError(f"不支持的动作：{op or '空'}")
                executed.append(entry)
            except Exception as e:
                failed = {"索引": idx, "op": op, "状态": "失败", "错误": str(e)}
                executed.append(failed)
                if stop_on_error:
                    return [_text({
                        "状态": "失败", "已执行动作数": len(executed),
                        "已执行动作": executed, "失败索引": idx, "错误": str(e),
                    })]

        if not capture_after:
            return [_text({
                "状态": "成功", "已执行动作数": len(executed), "已执行动作": executed,
            })]
        shot = _capture_screen_shot()
        return _capture_response(
            shot, omit_if_unchanged=False,
            extra={"批量执行": True, "已执行动作数": len(executed), "已执行动作": executed},
        )

    # ---------- 标注 / 安全 / 自检 ----------

    @mcp.tool(
        name="annotate_screen",
        description="在屏幕上叠加置顶、鼠标穿透的画框/高亮与中文标签；可多条、自定义颜色与自动消失时长。",
    )
    def annotate_screen(
        items: list[dict[str, Any]],
        clear_existing: bool = False,
    ) -> list:
        resolved = []
        for it in items:
            it = dict(it)
            if "image_x" in it and "physical_x" not in it:
                if mapper.last_capture is None:
                    return [_text({"状态": "失败", "说明": "无上次截图，无法换算 image 坐标"})]
                px, py = screenshot_to_physical(
                    float(it["image_x"]), float(it.get("image_y", 0)), mapper.last_capture
                )
                it["x"] = px
                it["y"] = py
            else:
                it.setdefault("x", it.get("physical_x", 0))
                it.setdefault("y", it.get("physical_y", 0))
            it.setdefault("color", cfg.default_annotation_color)
            resolved.append(it)
        ids = backend.annotate_screen(resolved, clear_existing=clear_existing)
        return [_text({"状态": "成功", "标注ID": ids, "条数": len(ids)})]

    @mcp.tool(name="clear_annotations", description="清除所有屏幕标注浮层。")
    def clear_annotations() -> list:
        backend.clear_annotations()
        return [_text({"状态": "成功", "说明": "已清除标注"})]

    @mcp.tool(name="emergency_stop", description="触发紧急停止：立即拒绝后续所有键鼠/输入操作，并清空屏幕标注。")
    def emergency_stop() -> list:
        guard.trigger_emergency_stop()
        try:
            backend.clear_annotations()
        except Exception:
            pass
        return [_text({
            "状态": "成功", "紧急停止": guard.emergency_stopped,
            "说明": "已拒绝后续操控；需用户明确确认后调用 clear_emergency_stop 恢复。",
        })]

    @mcp.tool(name="clear_emergency_stop", description="清除紧急停止状态（仅在用户明确确认后调用）。")
    def clear_emergency_stop() -> list:
        guard.clear_emergency_stop()
        return [_text({"状态": "成功", "紧急停止": guard.emergency_stopped})]

    @mcp.tool(name="doctor", description="环境自检：Python/依赖/DPI/截屏/UIA/OpenCode 配置痕迹，并确认无开机自启。")
    def doctor_tool() -> list:
        from skydive_mcp.doctor import run_doctor
        return [_text(run_doctor(backend=backend, config=cfg))]

    # 暴露内部对象便于测试
    mcp._skydive = {  # type: ignore[attr-defined]
        "backend": backend,
        "mapper": mapper,
        "guard": guard,
        "config": cfg,
        "cache": tree_cache,
    }
    return mcp


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(description="Skydive 桌面操控 MCP Server")
    parser.add_argument("--mock", action="store_true", help="强制使用 Mock 后端")
    parser.add_argument("--doctor", action="store_true", help="运行环境自检后退出")
    args = parser.parse_args(argv)

    if args.doctor:
        from skydive_mcp.doctor import main as doctor_main
        raise SystemExit(doctor_main(["--mock"] if args.mock else []))

    server = build_server(mock=True if args.mock else None)
    # MCP 2.x：stdio 为默认 transport
    server.run(transport="stdio")


if __name__ == "__main__":
    main()
