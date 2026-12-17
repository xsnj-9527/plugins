"""本地流式 Sidecar：持续抓屏 + 实时事件总线 + 动作执行 + 语音入口（P1）。

MCP stdio 仍是按需工具入口；Sidecar 以本地 HTTP/WebSocket 暴露持续画面流、
动作队列与确认事件，供悬浮气泡或外部实时多模态模型接入。
默认仅监听 127.0.0.1，动作仍全部经过 SafetyGuard。
"""

from __future__ import annotations

import argparse
import asyncio
import contextlib
import json
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from typing import Any, AsyncIterator

from starlette.applications import Starlette
from starlette.requests import Request
from starlette.responses import JSONResponse, Response, StreamingResponse
from starlette.routing import Route, WebSocketRoute
from starlette.websockets import WebSocket, WebSocketDisconnect

from skydive_mcp.backends import create_backend
from skydive_mcp.backends.base import DesktopBackend
from skydive_mcp.config import AppConfig, load_safety_rules
from skydive_mcp.safety import SafetyGuard
from skydive_mcp.voice import (
    StreamingTranscriber,
    VoiceUnavailable,
    create_transcriber,
    run_voice_loop,
)


@dataclass
class SidecarConfig:
    host: str = "127.0.0.1"
    port: int = 8765
    fps: float = 8.0
    max_width: int = 960
    max_height: int = 540
    quality: int = 70
    monitor_index: int | None = 0
    virtual_desktop: bool = False
    region: list[int] | None = None
    voice_enabled: bool = True
    mock_asr: bool = False

    def safe_fps(self) -> float:
        return min(20.0, max(1.0, float(self.fps)))


@dataclass
class Frame:
    seq: int
    data: bytes
    mime: str
    sha256: str
    width: int
    height: int
    capture_ms: float
    encode_ms: float
    ts: float

    def meta(self) -> dict[str, Any]:
        return {
            "type": "frame",
            "seq": self.seq,
            "mime": self.mime,
            "bytes": len(self.data),
            "sha256": self.sha256,
            "width": self.width,
            "height": self.height,
            "capture_ms": round(self.capture_ms, 1),
            "encode_ms": round(self.encode_ms, 1),
            "ts": self.ts,
        }


@dataclass(eq=False)
class Subscriber:
    send_frames: bool
    events: asyncio.Queue[dict[str, Any]] = field(default_factory=lambda: asyncio.Queue(maxsize=128))
    frames: asyncio.Queue[tuple[dict[str, Any], bytes]] = field(default_factory=lambda: asyncio.Queue(maxsize=1))


class Hub:
    """事件队列（不丢）与最新帧队列（只保留最新一帧）。仅由事件循环线程调用。"""

    def __init__(self) -> None:
        self._subs: set[Subscriber] = set()

    @property
    def count(self) -> int:
        return len(self._subs)

    def subscribe(self, *, send_frames: bool = True) -> Subscriber:
        sub = Subscriber(send_frames=send_frames)
        self._subs.add(sub)
        return sub

    def unsubscribe(self, sub: Subscriber) -> None:
        self._subs.discard(sub)

    def publish_event(self, event: dict[str, Any]) -> None:
        for sub in list(self._subs):
            if sub.events.full():
                try:
                    sub.events.get_nowait()
                except asyncio.QueueEmpty:
                    pass
            try:
                sub.events.put_nowait(event)
            except asyncio.QueueFull:
                pass

    def publish_frame(self, meta: dict[str, Any], data: bytes) -> None:
        for sub in list(self._subs):
            if not sub.send_frames:
                continue
            while not sub.frames.empty():
                try:
                    sub.frames.get_nowait()
                except asyncio.QueueEmpty:
                    break
            try:
                sub.frames.put_nowait((meta, data))
            except asyncio.QueueFull:
                pass


_ACTION_TOOLS = {
    "mouse_move",
    "mouse_click",
    "mouse_double_click",
    "mouse_drag",
    "mouse_scroll",
    "type_text",
    "press_keys",
    "wait",
    "click_ui_element",
}


def _xy(params: dict[str, Any]) -> tuple[int, int]:
    if "physical_x" in params or "physical_y" in params:
        return int(params["physical_x"]), int(params["physical_y"])
    return int(params["x"]), int(params["y"])


def _split_keys(keys: Any) -> list[str]:
    if isinstance(keys, str):
        import re

        return [p for p in re.split(r"[+\s]+", keys.strip()) if p]
    if isinstance(keys, list):
        return [str(k) for k in keys]
    raise ValueError("keys 必须是字符串或数组")


class SidecarController:
    def __init__(
        self,
        backend: DesktopBackend,
        guard: SafetyGuard,
        config: SidecarConfig | None = None,
        *,
        transcriber: StreamingTranscriber | None = None,
        mock_asr: bool = False,
    ) -> None:
        self.backend = backend
        self.guard = guard
        self.config = config or SidecarConfig()
        self.hub = Hub()
        self._executor = ThreadPoolExecutor(max_workers=2, thread_name_prefix="skydive-sidecar")
        self._loop: asyncio.AbstractEventLoop | None = None
        self._running = False
        self._frame_seq = 0
        self._latest: Frame | None = None
        self._capture_failures = 0
        self._last_error = ""
        self._last_error_at = 0.0
        self._pending: dict[str, dict[str, Any]] = {}
        self._state_lock = threading.Lock()
        self._transcriber = transcriber if transcriber is not None else (
            create_transcriber(mock=mock_asr) if self.config.voice_enabled else None
        )
        self._voice_stop: threading.Event | None = None
        self._voice_thread: threading.Thread | None = None
        self._voice_state = "idle"
        self._voice_text = "待命"
        self._last_transcript = ""
        self._last_transcript_at = 0.0

    # ---------- 生命周期 ----------

    def attach_loop(self, loop: asyncio.AbstractEventLoop) -> None:
        self._loop = loop

    def _emit_event(self, event: dict[str, Any]) -> None:
        if event.get("type") == "voice_status":
            with self._state_lock:
                self._voice_state = str(event.get("state") or "idle")
                self._voice_text = str(event.get("text") or "")
        elif event.get("type") == "transcript":
            with self._state_lock:
                self._last_transcript = str(event.get("text") or "")
                self._last_transcript_at = float(event.get("ts") or time.time())
        loop = self._loop
        if loop is None or loop.is_closed():
            return
        try:
            loop.call_soon_threadsafe(self.hub.publish_event, event)
        except RuntimeError:
            pass

    async def run_capture(self) -> None:
        self._loop = asyncio.get_running_loop()
        self._running = True
        interval = 1.0 / self.config.safe_fps()
        while self._running:
            started = time.perf_counter()
            try:
                shot = await self._loop.run_in_executor(self._executor, self._grab_frame)
                self._frame_seq += 1
                frame = Frame(
                    seq=self._frame_seq,
                    data=shot.png_bytes,
                    mime=shot.mime,
                    sha256=shot.sha256,
                    width=shot.meta.image_width,
                    height=shot.meta.image_height,
                    capture_ms=shot.capture_ms,
                    encode_ms=shot.encode_ms,
                    ts=time.time(),
                )
                self._latest = frame
                self._last_error = ""
                self.hub.publish_frame(frame.meta(), frame.data)
            except asyncio.CancelledError:
                raise
            except Exception as exc:  # noqa: BLE001
                self._capture_failures += 1
                self._last_error = f"{type(exc).__name__}: {exc}"
                now = time.monotonic()
                if now - self._last_error_at >= 2.0:
                    self._last_error_at = now
                    self.hub.publish_event({
                        "type": "status",
                        "状态": "采集异常",
                        "错误": self._last_error,
                        **self.health(),
                    })
            elapsed = time.perf_counter() - started
            await asyncio.sleep(max(0.0, interval - elapsed))
        self._running = False

    def stop_capture(self) -> None:
        self._running = False

    async def close(self) -> None:
        self._running = False
        self.stop_voice()
        await asyncio.to_thread(self._executor.shutdown, wait=True, cancel_futures=True)

    def _grab_frame(self):
        cfg = self.config
        return self.backend.capture_screen(
            monitor_index=cfg.monitor_index,
            virtual_desktop=cfg.virtual_desktop,
            max_width=cfg.max_width,
            max_height=cfg.max_height,
            image_format="jpeg",
            quality=cfg.quality,
            region=cfg.region,
        )

    @property
    def latest_frame(self) -> Frame | None:
        return self._latest

    def health(self) -> dict[str, Any]:
        latest = self._latest
        now = time.time()
        with self._state_lock:
            voice_state = self._voice_state
            voice_text = self._voice_text
            transcript = self._last_transcript
            pending_count = len(self._pending)
            voice_thread = self._voice_thread
        frame_info: dict[str, Any] | None = None
        if latest is not None:
            frame_info = {
                "seq": latest.seq,
                "bytes": len(latest.data),
                "width": latest.width,
                "height": latest.height,
                "mime": latest.mime,
                "capture_ms": round(latest.capture_ms, 1),
                "encode_ms": round(latest.encode_ms, 1),
                "age_ms": round(max(0.0, now - latest.ts) * 1000.0, 1),
            }
        return {
            "ok": True,
            "状态": "运行中" if self._running else "已停止",
            "后端": self.backend.__class__.__name__,
            "示例": self.backend.__class__.__name__ == "MockBackend",
            "帧率目标": self.config.safe_fps(),
            "帧序号": self._frame_seq,
            "最近帧": frame_info,
            "采集失败次数": self._capture_failures,
            "最近错误": self._last_error,
            "订阅数": self.hub.count,
            "紧急停止": self.guard.emergency_stopped,
            "待确认数": pending_count,
            "语音": {
                "转写器": type(self._transcriber).__name__ if self._transcriber else None,
                "运行中": bool(voice_thread and voice_thread.is_alive()),
                "状态": voice_state,
                "文本": voice_text,
                "最近转写": transcript,
            },
        }

    # ---------- 动作与安全 ----------

    def _evaluate(
        self, tool: str, params: dict[str, Any], *, control_name: str | None = None
    ):
        win = None
        try:
            win = self.backend.get_active_window()
        except Exception:  # noqa: BLE001
            win = None
        return self.guard.evaluate(
            tool,
            params,
            active_window_title=win.title if win else None,
            control_name=control_name,
        )

    def _dispatch(self, tool: str, params: dict[str, Any]) -> Any:
        if tool == "mouse_move":
            x, y = _xy(params)
            self.backend.mouse_move(x, y, duration_ms=params.get("duration_ms"))
        elif tool == "mouse_click":
            x, y = _xy(params)
            self.backend.mouse_click(x, y, str(params.get("button", "left")))
        elif tool == "mouse_double_click":
            x, y = _xy(params)
            self.backend.mouse_double_click(x, y, str(params.get("button", "left")))
        elif tool == "mouse_drag":
            self.backend.mouse_drag(
                int(params.get("x1", params.get("physical_x1"))),
                int(params.get("y1", params.get("physical_y1"))),
                int(params.get("x2", params.get("physical_x2"))),
                int(params.get("y2", params.get("physical_y2"))),
                str(params.get("button", "left")),
            )
        elif tool == "mouse_scroll":
            x, y = _xy(params)
            self.backend.mouse_scroll(x, y, int(params.get("dy", 0)), int(params.get("dx", 0)))
        elif tool == "type_text":
            text = params.get("text", params.get("文本"))
            if not isinstance(text, str):
                raise ValueError("type_text 需要字符串参数 text")
            self.backend.type_text(text)
        elif tool == "press_keys":
            keys = _split_keys(params.get("keys", params.get("组合键")))
            self.backend.press_keys(keys)
        elif tool == "wait":
            ms = int(params.get("ms", params.get("毫秒", 0)))
            if ms < 0 or ms > 30000:
                raise ValueError("wait 的 ms 需在 0–30000 之间")
            self.backend.wait(ms)
        elif tool == "click_ui_element":
            element = self.backend.find_ui_element(
                name=params.get("name"),
                control_type=params.get("control_type"),
                automation_id=params.get("automation_id"),
                hwnd=params.get("hwnd"),
            )
            if element is None:
                raise ValueError("未找到匹配控件")
            self.backend.mouse_click(element.center_x, element.center_y, "left")
            return {"控件": element.to_dict()}
        else:
            raise ValueError(f"不支持的动作工具：{tool}")
        return {"已执行": tool}

    def execute_action(
        self,
        tool: str,
        params: dict[str, Any] | None = None,
        confirmation_token: str | None = None,
    ) -> dict[str, Any]:
        if tool not in _ACTION_TOOLS:
            return {"ok": False, "状态": "参数错误", "错误": f"不支持的动作工具：{tool}"}
        p = dict(params or {})
        if confirmation_token:
            p["confirmation_token"] = confirmation_token
        control_name = p.get("name") if tool == "click_ui_element" else None
        if tool == "click_ui_element":
            try:
                found = self.backend.find_ui_element(
                    name=p.get("name"),
                    control_type=p.get("control_type"),
                    automation_id=p.get("automation_id"),
                    hwnd=p.get("hwnd"),
                )
            except Exception:  # noqa: BLE001
                found = None
            if found is not None and found.name:
                control_name = found.name
        decision = self._evaluate(tool, p, control_name=control_name)
        if not decision.allowed:
            token = decision.confirmation_token
            result: dict[str, Any] = {
                "ok": False,
                "状态": "需要确认" if token else "已拦截",
                "需要确认": bool(token),
                "工具": tool,
                **decision.to_dict(),
            }
            if token:
                result["待确认动作"] = {"tool": tool, "params": dict(params or {})}
                with self._state_lock:
                    self._prune_pending_locked()
                    self._pending[token] = {
                        "tool": tool,
                        "params": dict(params or {}),
                        "created_at": time.time(),
                        "说明": decision.message_zh,
                    }
            return result
        try:
            output = self._dispatch(tool, p)
        except Exception as exc:  # noqa: BLE001
            return {"ok": False, "状态": "执行失败", "工具": tool, "错误": str(exc)}
        result = {"ok": True, "状态": "已执行", "工具": tool, "结果": output}
        if confirmation_token:
            result["已确认"] = True
        return result

    def _prune_pending_locked(self) -> None:
        ttl = float(self.guard.ttl_seconds)
        now = time.time()
        stale = [
            t for t, item in self._pending.items()
            if now - float(item.get("created_at", 0.0)) > ttl
        ]
        for t in stale:
            self._pending.pop(t, None)
        while len(self._pending) > 32:
            oldest = min(self._pending.items(), key=lambda kv: kv[1].get("created_at", 0.0))[0]
            self._pending.pop(oldest, None)

    def confirm(self, token: str) -> dict[str, Any]:
        if not token:
            return {"ok": False, "状态": "确认失败", "错误": "缺少 token"}
        with self._state_lock:
            pending = self._pending.pop(token, None)
        if pending is None:
            return {"ok": False, "状态": "确认失败", "错误": "待确认动作不存在或已处理"}
        return self.execute_action(pending["tool"], pending["params"], confirmation_token=token)

    def cancel(self, token: str) -> dict[str, Any]:
        with self._state_lock:
            removed = self._pending.pop(token, None)
        return {"ok": True, "状态": "已取消" if removed else "无待确认动作"}

    def cancel_all_pending(self) -> None:
        with self._state_lock:
            self._pending.clear()

    # ---------- 语音 ----------

    def start_voice(self) -> dict[str, Any]:
        if not self.config.voice_enabled:
            self._emit_event({"type": "voice_status", "state": "unavailable", "text": "语音入口已禁用"})
            return {"ok": False, "状态": "语音已禁用"}
        if self.guard.emergency_stopped:
            self._emit_event({"type": "voice_status", "state": "unavailable", "text": "紧急停止中，请先解除"})
            return {"ok": False, "状态": "紧急停止中，请先解除"}
        with self._state_lock:
            if self._voice_thread is not None and self._voice_thread.is_alive():
                return {"ok": True, "状态": "已在聆听"}
        if self._transcriber is None:
            msg = "未配置语音转写器：请设置 SKYDIVE_ASR_CMD（例如 whisper.cpp 命令行）或使用 --mock-asr 演示"
            self._emit_event({"type": "voice_status", "state": "unavailable", "text": msg})
            return {"ok": False, "状态": "未配置转写器", "说明": msg}
        stop = threading.Event()
        thread = threading.Thread(
            target=self._voice_worker,
            args=(stop, self._transcriber),
            name="skydive-voice",
            daemon=True,
        )
        with self._state_lock:
            self._voice_stop = stop
            self._voice_thread = thread
        thread.start()
        return {"ok": True, "状态": "已开始聆听"}

    def stop_voice(self) -> dict[str, Any]:
        with self._state_lock:
            stop = self._voice_stop
            thread = self._voice_thread
        if stop is not None:
            stop.set()
        if thread is not None and thread.is_alive() and thread is not threading.current_thread():
            thread.join(timeout=0.5)
        with self._state_lock:
            was_running = self._voice_thread is not None
            if self._voice_thread is thread:
                self._voice_thread = None
                self._voice_stop = None
        if was_running:
            self._emit_event({"type": "voice_status", "state": "idle", "text": "待命"})
        return {"ok": True, "状态": "已停止聆听" if was_running else "本未在聆听"}

    def _voice_worker(self, stop: threading.Event, transcriber: StreamingTranscriber) -> None:
        final_event: dict[str, Any] = {"type": "voice_status", "state": "idle", "text": "待命"}
        try:
            run_voice_loop(stop, transcriber, self._emit_event)
        except VoiceUnavailable as exc:
            final_event = {"type": "voice_status", "state": "unavailable", "text": str(exc)}
        except Exception as exc:  # noqa: BLE001
            final_event = {"type": "voice_status", "state": "error", "text": f"语音采集异常：{exc}"}
        finally:
            with self._state_lock:
                if self._voice_thread is threading.current_thread():
                    self._voice_thread = None
                    self._voice_stop = None
            self._emit_event(final_event)

    # ---------- 停止/状态 ----------

    def emergency_stop(self) -> dict[str, Any]:
        self.guard.trigger_emergency_stop()
        self.cancel_all_pending()
        self.stop_voice()
        try:
            self.backend.clear_annotations()
        except Exception:  # noqa: BLE001
            pass
        self._emit_event({"type": "emergency_stop", "state": "stopped", "ts": time.time()})
        return {"ok": True, "状态": "紧急停止已触发", "紧急停止": self.guard.emergency_stopped}

    def clear_emergency_stop(self) -> dict[str, Any]:
        self.guard.clear_emergency_stop()
        self._emit_event({"type": "emergency_stop", "state": "cleared", "ts": time.time()})
        return {"ok": True, "状态": "紧急停止已解除", "紧急停止": self.guard.emergency_stopped}


# ---------- ASGI 应用 ----------

async def _read_json(request: Request) -> dict[str, Any]:
    try:
        body = await request.json()
    except Exception as exc:  # noqa: BLE001
        raise ValueError(f"请求体不是合法 JSON：{exc}") from exc
    if not isinstance(body, dict):
        raise ValueError("请求体必须是 JSON 对象")
    return body


def create_app(controller: SidecarController) -> Starlette:
    async def do_action(
        tool: str, params: dict[str, Any] | None, token: str | None = None
    ) -> dict[str, Any]:
        loop = asyncio.get_running_loop()
        result = await loop.run_in_executor(
            controller._executor, controller.execute_action, tool, params or {}, token
        )
        controller.hub.publish_event({"type": "action_result", **result})
        if result.get("需要确认") and result.get("confirmation_token"):
            controller.hub.publish_event({
                "type": "pending_confirmation",
                "confirmation_token": result["confirmation_token"],
                "待确认动作": result.get("待确认动作"),
                "说明": result.get("说明"),
                "风险级别": result.get("风险级别"),
                "原因": result.get("原因"),
                "token过期时间戳": result.get("token过期时间戳"),
            })
        return result

    async def do_confirm(token: str) -> dict[str, Any]:
        loop = asyncio.get_running_loop()
        result = await loop.run_in_executor(controller._executor, controller.confirm, token)
        controller.hub.publish_event({"type": "action_result", **result})
        if result.get("ok"):
            controller.hub.publish_event({"type": "pending_cleared", "token": token})
        return result

    async def do_cancel(token: str) -> dict[str, Any]:
        result = controller.cancel(token)
        controller.hub.publish_event({"type": "pending_cleared", "token": token})
        return result

    async def publish_transcript(text: str, final: bool = True, source: str = "text") -> None:
        text = text.strip()
        if not text:
            return
        controller.hub.publish_event({
            "type": "transcript",
            "text": text,
            "final": bool(final),
            "source": source,
            "ts": time.time(),
        })
        if final:
            with controller._state_lock:
                controller._last_transcript = text
                controller._last_transcript_at = time.time()

    async def health(request: Request) -> JSONResponse:
        return JSONResponse(controller.health())

    async def frame(request: Request) -> Response:
        latest = controller.latest_frame
        if latest is None:
            return JSONResponse({"ok": False, "错误": "尚无画面帧"}, status_code=503)
        return Response(
            content=latest.data,
            media_type=latest.mime,
            headers={
                "Cache-Control": "no-store",
                "X-Frame-Seq": str(latest.seq),
                "X-Frame-Sha256": latest.sha256,
            },
        )

    async def sse_events(request: Request) -> StreamingResponse:
        sub = controller.hub.subscribe(send_frames=False)

        async def gen() -> AsyncIterator[str]:
            try:
                yield ": connected\n\n"
                while True:
                    try:
                        event = await asyncio.wait_for(sub.events.get(), timeout=15.0)
                    except asyncio.TimeoutError:
                        yield ": ping\n\n"
                        continue
                    yield f"data: {json.dumps(event, ensure_ascii=False)}\n\n"
            except asyncio.CancelledError:
                raise
            finally:
                controller.hub.unsubscribe(sub)

        return StreamingResponse(gen(), media_type="text/event-stream", headers={"Cache-Control": "no-cache"})

    async def post_action(request: Request) -> JSONResponse:
        try:
            body = await _read_json(request)
            tool = str(body.get("tool") or "")
            params = body.get("params") or {}
            if not isinstance(params, dict):
                raise ValueError("params 必须是对象")
            token = body.get("confirmation_token") or params.get("confirmation_token")
            result = await do_action(tool, params, token)
            return JSONResponse(result)
        except ValueError as exc:
            return JSONResponse({"ok": False, "状态": "参数错误", "错误": str(exc)}, status_code=400)

    async def post_confirm(request: Request) -> JSONResponse:
        try:
            body = await _read_json(request)
            token = str(body.get("token") or body.get("confirmation_token") or "")
            return JSONResponse(await do_confirm(token))
        except ValueError as exc:
            return JSONResponse({"ok": False, "状态": "参数错误", "错误": str(exc)}, status_code=400)

    async def post_cancel(request: Request) -> JSONResponse:
        try:
            body = await _read_json(request)
            token = str(body.get("token") or body.get("confirmation_token") or "")
            return JSONResponse(await do_cancel(token))
        except ValueError as exc:
            return JSONResponse({"ok": False, "状态": "参数错误", "错误": str(exc)}, status_code=400)

    async def post_transcript(request: Request) -> JSONResponse:
        try:
            body = await _read_json(request)
            text = str(body.get("text") or "")
            if not text.strip():
                raise ValueError("text 不能为空")
            await publish_transcript(text, bool(body.get("final", True)), str(body.get("source") or "text"))
            return JSONResponse({"ok": True, "状态": "已记录"})
        except ValueError as exc:
            return JSONResponse({"ok": False, "状态": "参数错误", "错误": str(exc)}, status_code=400)

    async def post_voice_start(request: Request) -> JSONResponse:
        return JSONResponse(controller.start_voice())

    async def post_voice_stop(request: Request) -> JSONResponse:
        return JSONResponse(controller.stop_voice())

    async def post_emergency_stop(request: Request) -> JSONResponse:
        return JSONResponse(controller.emergency_stop())

    async def post_clear_emergency_stop(request: Request) -> JSONResponse:
        return JSONResponse(controller.clear_emergency_stop())

    async def ws_endpoint(ws: WebSocket) -> None:
        await ws.accept()
        frames_param = ws.query_params.get("frames", "1").strip().lower()
        send_frames = frames_param not in {"0", "false", "off", "no"}
        sub = controller.hub.subscribe(send_frames=send_frames)
        subscriber_closed = False

        async def sender() -> None:
            while True:
                tasks: list[asyncio.Task[Any]] = [asyncio.create_task(sub.events.get())]
                if send_frames:
                    tasks.append(asyncio.create_task(sub.frames.get()))
                done, pending = await asyncio.wait(tasks, return_when=asyncio.FIRST_COMPLETED)
                for t in pending:
                    t.cancel()
                if pending:
                    await asyncio.gather(*pending, return_exceptions=True)
                for t in done:
                    item = t.result()
                    if isinstance(item, tuple):
                        meta, data = item
                        await ws.send_json(meta)
                        await ws.send_bytes(data)
                    else:
                        await ws.send_json(item)

        async def receiver() -> None:
            nonlocal subscriber_closed
            while True:
                message = await ws.receive()
                if message.get("type") == "websocket.disconnect":
                    subscriber_closed = True
                    return
                text = message.get("text")
                if not text:
                    continue
                try:
                    obj = json.loads(text)
                except Exception:  # noqa: BLE001
                    sub.events.put_nowait({"type": "error", "错误": "消息不是合法 JSON"})
                    continue
                if not isinstance(obj, dict):
                    sub.events.put_nowait({"type": "error", "错误": "消息必须是 JSON 对象"})
                    continue
                await handle_ws_message(obj)

        async def handle_ws_message(obj: dict[str, Any]) -> None:
            mtype = str(obj.get("type") or "")
            if mtype == "action":
                params = obj.get("params") or {}
                if not isinstance(params, dict):
                    sub.events.put_nowait({"type": "error", "错误": "params 必须是对象"})
                    return
                await do_action(
                    str(obj.get("tool") or ""),
                    params,
                    obj.get("confirmation_token") or params.get("confirmation_token"),
                )
            elif mtype == "confirm":
                await do_confirm(str(obj.get("token") or obj.get("confirmation_token") or ""))
            elif mtype == "cancel":
                await do_cancel(str(obj.get("token") or obj.get("confirmation_token") or ""))
            elif mtype == "text":
                text = str(obj.get("text") or "")
                if not text.strip():
                    sub.events.put_nowait({"type": "error", "错误": "text 不能为空"})
                    return
                await publish_transcript(text, bool(obj.get("final", True)), "text")
            elif mtype == "voice_start":
                controller.start_voice()
                controller.hub.publish_event({"type": "status", **controller.health()})
            elif mtype == "voice_stop":
                controller.stop_voice()
                controller.hub.publish_event({"type": "status", **controller.health()})
            elif mtype == "emergency_stop":
                controller.emergency_stop()
                controller.hub.publish_event({"type": "status", **controller.health()})
            elif mtype == "clear_emergency_stop":
                controller.clear_emergency_stop()
                controller.hub.publish_event({"type": "status", **controller.health()})
            elif mtype == "ping":
                sub.events.put_nowait({"type": "pong", "ts": time.time()})
            else:
                sub.events.put_nowait({"type": "error", "错误": f"未知消息类型：{mtype}"})

        try:
            await ws.send_json({"type": "status", **controller.health()})
            sender_task = asyncio.create_task(sender())
            receiver_task = asyncio.create_task(receiver())
            done, pending = await asyncio.wait({sender_task, receiver_task}, return_when=asyncio.FIRST_COMPLETED)
            for t in pending:
                t.cancel()
            if pending:
                await asyncio.gather(*pending, return_exceptions=True)
            for t in done:
                with contextlib.suppress(Exception):
                    t.result()
        except WebSocketDisconnect:
            pass
        finally:
            controller.hub.unsubscribe(sub)
            with contextlib.suppress(Exception):
                await ws.close()

    routes = [
        Route("/health", health, methods=["GET"]),
        Route("/frame.jpg", frame, methods=["GET"]),
        Route("/events", sse_events, methods=["GET"]),
        Route("/action", post_action, methods=["POST"]),
        Route("/confirm", post_confirm, methods=["POST"]),
        Route("/cancel", post_cancel, methods=["POST"]),
        Route("/transcript", post_transcript, methods=["POST"]),
        Route("/voice/start", post_voice_start, methods=["POST"]),
        Route("/voice/stop", post_voice_stop, methods=["POST"]),
        Route("/emergency_stop", post_emergency_stop, methods=["POST"]),
        Route("/clear_emergency_stop", post_clear_emergency_stop, methods=["POST"]),
        WebSocketRoute("/ws", ws_endpoint),
    ]

    capture_task: asyncio.Task[Any] | None = None

    @contextlib.asynccontextmanager
    async def lifespan(app: Starlette):
        nonlocal capture_task
        controller.attach_loop(asyncio.get_running_loop())
        capture_task = asyncio.create_task(controller.run_capture())
        try:
            yield
        finally:
            controller.stop_capture()
            if capture_task is not None:
                capture_task.cancel()
                with contextlib.suppress(BaseException):
                    await capture_task
            await controller.close()

    return Starlette(routes=routes, lifespan=lifespan)


def build_controller(
    *,
    mock: bool | None = None,
    config: AppConfig | None = None,
    sidecar_config: SidecarConfig | None = None,
) -> SidecarController:
    cfg = config or AppConfig.from_env()
    scfg = sidecar_config or SidecarConfig()
    if mock is None:
        mock = cfg.mock_mode or (not __import__("sys").platform.startswith("win"))
    backend = create_backend(mock=bool(mock))
    rules = load_safety_rules(cfg.safety_rules_path)
    guard = SafetyGuard(
        rules,
        ttl_seconds=cfg.confirmation_ttl_seconds,
        failsafe_enabled=cfg.failsafe_enabled,
    )
    return SidecarController(backend, guard, scfg, mock_asr=scfg.mock_asr)


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(description="Skydive 本地流式 Sidecar（默认仅 127.0.0.1）")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--fps", type=float, default=8.0)
    parser.add_argument("--width", type=int, default=960)
    parser.add_argument("--height", type=int, default=540)
    parser.add_argument("--quality", type=int, default=70)
    parser.add_argument("--monitor", type=int, default=0)
    parser.add_argument("--virtual-desktop", action="store_true")
    parser.add_argument("--region", type=int, nargs=4, metavar=("X", "Y", "W", "H"), default=None)
    parser.add_argument("--mock", action="store_true", help="强制使用演示后端")
    parser.add_argument("--mock-asr", action="store_true", help="使用演示转写器（配合 --mock 测试）")
    parser.add_argument("--no-voice", action="store_true")
    args = parser.parse_args(argv)

    scfg = SidecarConfig(
        host=args.host,
        port=args.port,
        fps=args.fps,
        max_width=args.width,
        max_height=args.height,
        quality=args.quality,
        monitor_index=args.monitor,
        virtual_desktop=args.virtual_desktop,
        region=args.region,
        voice_enabled=not args.no_voice,
        mock_asr=args.mock_asr,
    )
    controller = build_controller(mock=True if args.mock else None, sidecar_config=scfg)
    app = create_app(controller)

    import uvicorn

    uvicorn.run(app, host=args.host, port=args.port, log_level="warning")


if __name__ == "__main__":
    main()
