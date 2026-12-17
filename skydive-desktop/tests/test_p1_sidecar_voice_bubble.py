from __future__ import annotations

import array
import json
import math
import socket
import sys
import threading
import time
import urllib.request
from types import SimpleNamespace

import pytest


def _frame(value: float = 0.0, n: int = 480) -> bytes:
    return array.array("h", [int(value * 32767) for _ in range(n)]).tobytes()


def _tone(seconds: float, amp: float = 0.3, freq: float = 440.0, sr: int = 16000) -> bytes:
    n = int(seconds * sr)
    return array.array("h", [int(32767 * amp * math.sin(2 * math.pi * freq * i / sr)) for i in range(n)]).tobytes()


# ---------- 语音 VAD / 转写 ----------


def test_vad_segments_speech_with_preroll_and_silence():
    from skydive_mcp.voice import VadSegmenter

    vad = VadSegmenter(sample_rate=16000, frame_ms=30, energy_threshold=0.01)
    assert VadSegmenter.rms(_frame(0.0)) == 0.0
    assert VadSegmenter.rms(_tone(0.03)) > 0.1

    kinds = []
    utterance = b""
    for _ in range(8):
        kinds.extend(k for k, _ in vad.push(_frame(0.0)))
    speech = _tone(0.6)
    for i in range(0, len(speech), 960):
        for k, utt in vad.push(speech[i : i + 960]):
            kinds.append(k)
            if k == "speech_end":
                utterance = utt or b""
    for _ in range(30):
        for k, utt in vad.push(_frame(0.0)):
            kinds.append(k)
            if k == "speech_end":
                utterance = utt or b""
    assert kinds.count("speech_start") == 1
    assert kinds.count("speech_end") == 1
    assert vad.speaking is False
    assert len(utterance) >= len(speech)
    assert len(utterance) % 2 == 0

    # 只有短促噪声（不足起始帧数）不应切出语句
    vad2 = VadSegmenter(energy_threshold=0.01, start_frames=3)
    ev = []
    ev.extend(vad2.push(_tone(0.05)))
    ev.extend(vad2.push(_frame(0.0, 960)))
    assert ev == []


def test_mock_transcriber_partial_and_final():
    from skydive_mcp.voice import MockStreamingTranscriber

    tr = MockStreamingTranscriber("打开记事本")
    tr.reset()
    partials = [tr.feed(_tone(0.03)) for _ in range(12)]
    assert any(p for p in partials)
    assert tr.finish(_tone(0.3)) == "打开记事本"


def test_command_transcriber_writes_wav_and_parses_stdout():
    from skydive_mcp.voice import CommandStreamingTranscriber

    code = "import sys,wave;w=wave.open(sys.argv[1]);print('转写:'+str(w.getnframes()))"
    cmd = json.dumps([sys.executable, "-c", code, "{wav}"], ensure_ascii=False)
    tr = CommandStreamingTranscriber(cmd, timeout_seconds=20)
    assert tr.supports_partial is False
    assert tr.feed(_tone(0.03)) == ""
    pcm = _tone(0.1)
    out = tr.finish(pcm)
    assert out == f"转写:{len(pcm) // 2}"

    bad = CommandStreamingTranscriber(
        json.dumps([sys.executable, "-c", "import sys;sys.stderr.write('boom');sys.exit(3)"]),
        timeout_seconds=20,
    )
    with pytest.raises(RuntimeError, match="退出码 3"):
        bad.finish(pcm)


def test_voice_loop_streams_partial_and_final_with_fake_microphone(monkeypatch):
    from skydive_mcp.voice import MockStreamingTranscriber, run_voice_loop

    stop_event = threading.Event()
    blocks = (
        [_frame(0.0) for _ in range(8)]
        + [_tone(0.03) for _ in range(22)]
        + [_frame(0.0) for _ in range(28)]
    )
    state = {"i": 0}

    class FakeStream:
        def __init__(self, **_kwargs):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *_exc):
            return False

        def read(self, n):
            i = state["i"]
            if i >= len(blocks):
                stop_event.set()
                return _frame(0.0, n), False
            state["i"] = i + 1
            return blocks[i], False

    fake = SimpleNamespace(InputStream=FakeStream)
    monkeypatch.setitem(sys.modules, "sounddevice", fake)

    events = []
    transcriber = MockStreamingTranscriber("打开示例窗口")
    run_voice_loop(
        stop_event,
        transcriber,
        events.append,
        partial_interval_ms=0,
    )
    assert events[0]["type"] == "voice_status"
    assert events[0]["state"] == "listening"
    partials = [e for e in events if e["type"] == "transcript" and not e["final"]]
    finals = [e for e in events if e["type"] == "transcript" and e["final"]]
    assert any("打开" in e["text"] for e in partials)
    assert finals and finals[-1]["text"] == "打开示例窗口"
    states = [e.get("state") for e in events if e["type"] == "voice_status"]
    assert "speaking" in states and "transcribing" in states


def test_voice_loop_without_sounddevice_is_unavailable(monkeypatch):
    from skydive_mcp.voice import MockStreamingTranscriber, VoiceUnavailable, run_voice_loop

    monkeypatch.setitem(sys.modules, "sounddevice", None)
    with pytest.raises(VoiceUnavailable):
        run_voice_loop(threading.Event(), MockStreamingTranscriber(), lambda _e: None)


def test_create_transcriber_env(monkeypatch):
    from skydive_mcp.voice import CommandStreamingTranscriber, MockStreamingTranscriber, create_transcriber

    monkeypatch.delenv("SKYDIVE_ASR_CMD", raising=False)
    monkeypatch.delenv("SKYDIVE_MOCK", raising=False)
    assert create_transcriber(mock=False) is None
    assert isinstance(create_transcriber(mock=True), MockStreamingTranscriber)
    monkeypatch.setenv("SKYDIVE_ASR_CMD", json.dumps([sys.executable, "-c", "print('x')"]))
    assert isinstance(create_transcriber(mock=True), CommandStreamingTranscriber)


# ---------- Sidecar 控制器 ----------


def test_sidecar_controller_actions_safety_confirm_and_emergency(rules):
    from skydive_mcp.backends.mock import MockBackend
    from skydive_mcp.safety import SafetyGuard
    from skydive_mcp.sidecar import SidecarConfig, SidecarController

    backend = MockBackend()
    guard = SafetyGuard(rules, ttl_seconds=120, failsafe_enabled=True)
    ctrl = SidecarController(backend, guard, SidecarConfig(voice_enabled=False))

    r = ctrl.execute_action("mouse_click", {"x": 10, "y": 20})
    assert r["ok"] is True and r["状态"] == "已执行"
    assert {"op": "mouse_click", "x": 10, "y": 20, "button": "left"} in backend.actions

    assert ctrl.execute_action("not_a_tool", {})["ok"] is False
    assert ctrl.execute_action("mouse_click", {"x": "bad"})["ok"] is False

    blocked = ctrl.execute_action("press_keys", {"keys": ["shift", "delete"]})
    assert blocked["ok"] is False and blocked["需要确认"] is True
    token = blocked["confirmation_token"]
    assert token and blocked["待确认动作"]["tool"] == "press_keys"

    ok = ctrl.confirm(token)
    assert ok["ok"] is True and ok.get("已确认") is True
    assert any(a["op"] == "press_keys" for a in backend.actions)
    assert ctrl.confirm(token)["ok"] is False

    ui_blocked = ctrl.execute_action("click_ui_element", {"name": "发送"})
    assert ui_blocked["需要确认"] is True
    ui_token = ui_blocked["confirmation_token"]
    assert ctrl.cancel(ui_token)["状态"] == "已取消"
    assert ctrl.confirm(ui_token)["ok"] is False

    ctrl.emergency_stop()
    stopped = ctrl.execute_action("mouse_click", {"x": 1, "y": 2})
    assert stopped["ok"] is False and stopped["状态"] == "已拦截"
    assert stopped["需要确认"] is False
    assert any("紧急停止" in reason for reason in stopped["原因"])
    ctrl.clear_emergency_stop()
    assert ctrl.execute_action("mouse_click", {"x": 3, "y": 4})["ok"] is True

    disabled_voice = ctrl.start_voice()
    assert disabled_voice["ok"] is False


# ---------- 气泡状态模型 ----------


def test_bubble_model_events_and_confirmation_summary():
    from skydive_mcp.bubble import BubbleModel, _ws_url

    assert _ws_url("http://127.0.0.1:9000", False) == "ws://127.0.0.1:9000/ws?frames=0"
    assert _ws_url("https://localhost:8765/", True) == "wss://localhost:8765/ws?frames=1"

    m = BubbleModel()
    m.set_disconnected("http://127.0.0.1:8765")
    assert m.mode == "disconnected" and not m.connected

    m.set_connected()
    assert m.connected and m.mode == "idle"

    m.apply({"type": "voice_status", "state": "listening", "text": "正在聆听…"})
    assert m.mode == "listening"
    m.apply({"type": "transcript", "text": "打开", "final": False})
    assert m.subtitle == "打开" and m.mode == "listening"
    m.apply({"type": "transcript", "text": "打开记事本", "final": True})
    assert m.transcript == "打开记事本" and m.mode == "idle" and m.status_text == "已转写"

    m.apply({
        "type": "pending_confirmation",
        "confirmation_token": "tok_123",
        "待确认动作": {"tool": "press_keys", "params": {"keys": ["shift", "delete"]}},
        "说明": "已拦截高危操作：shift+delete。请先向用户说明具体风险。",
        "风险级别": "high",
    })
    assert m.needs_confirm and m.mode == "confirm"
    assert "press_keys" in m.pending_text and "shift+delete" in m.pending_text
    assert "请先向用户" not in m.pending_text

    m.apply({"type": "action_result", "ok": True, "工具": "press_keys", "已确认": True})
    assert not m.needs_confirm and m.mode == "idle"
    assert "已确认" in m.status_text and "press_keys" in m.subtitle

    m.apply({"type": "emergency_stop", "state": "stopped"})
    assert m.emergency and m.mode == "stopped" and not m.needs_confirm
    m.apply({"type": "voice_status", "state": "listening", "text": "正在聆听…"})
    assert m.mode == "stopped" and m.emergency
    m.apply({"type": "emergency_stop", "state": "cleared"})
    assert not m.emergency and m.mode == "idle"

    m.apply({"type": "voice_status", "state": "unavailable", "text": "未安装 sounddevice"})
    assert m.mode == "unavailable" and "sounddevice" in m.subtitle
    m.apply({"type": "action_result", "ok": False, "状态": "执行失败", "错误": "未找到匹配控件"})
    assert m.mode == "error" and "未找到匹配控件" in m.subtitle


# ---------- Sidecar HTTP / WebSocket 端到端 ----------


def _wait_health(port: int, timeout: float = 10.0) -> dict:
    deadline = time.time() + timeout
    last_error = None
    while time.time() < deadline:
        try:
            with urllib.request.urlopen(f"http://127.0.0.1:{port}/health", timeout=1.0) as resp:
                data = json.loads(resp.read().decode("utf-8"))
                if data.get("帧序号", 0) >= 1:
                    return data
        except Exception as exc:  # noqa: BLE001
            last_error = exc
        time.sleep(0.05)
    raise AssertionError(f"Sidecar 未就绪：{last_error}")


def test_sidecar_http_ws_stream_actions_confirm_text_and_stop(rules):
    import uvicorn
    from websockets.sync.client import connect as ws_connect

    from skydive_mcp.backends.mock import MockBackend
    from skydive_mcp.safety import SafetyGuard
    from skydive_mcp.sidecar import SidecarConfig, SidecarController, create_app

    backend = MockBackend()
    guard = SafetyGuard(rules, ttl_seconds=120, failsafe_enabled=True)
    cfg = SidecarConfig(fps=10, max_width=320, max_height=200, quality=60, voice_enabled=False)
    ctrl = SidecarController(backend, guard, cfg)
    app = create_app(ctrl)

    sock = socket.socket()
    sock.bind(("127.0.0.1", 0))
    port = sock.getsockname()[1]
    sock.close()
    server = uvicorn.Server(
        uvicorn.Config(app, host="127.0.0.1", port=port, log_level="error", lifespan="on")
    )
    thread = threading.Thread(target=server.run, daemon=True)
    thread.start()
    try:
        health = _wait_health(port)
        assert health["状态"] == "运行中" and health["示例"] is True
        assert health["最近帧"]["mime"] == "image/jpeg"
        assert health["最近帧"]["width"] <= 320 and health["最近帧"]["height"] <= 200

        with urllib.request.urlopen(f"http://127.0.0.1:{port}/frame.jpg", timeout=2) as resp:
            body = resp.read()
            assert body[:2] == b"\xff\xd8"
            assert resp.headers.get_content_type() == "image/jpeg"
            assert int(resp.headers["X-Frame-Seq"]) >= 1

        def post(path: str, payload: dict) -> dict:
            req = urllib.request.Request(
                f"http://127.0.0.1:{port}{path}",
                data=json.dumps(payload).encode("utf-8"),
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=3) as resp:
                return json.loads(resp.read().decode("utf-8"))

        http_click = post("/action", {"tool": "mouse_click", "params": {"x": 42, "y": 43}})
        assert http_click["ok"] is True
        assert post("/action", {"tool": "nope", "params": {}})["ok"] is False

        with ws_connect(f"ws://127.0.0.1:{port}/ws?frames=1", open_timeout=3) as ws:
            def next_event(pred, timeout: float = 5.0) -> dict:
                deadline = time.time() + timeout
                while time.time() < deadline:
                    msg = ws.recv(timeout=max(0.05, deadline - time.time()))
                    if isinstance(msg, bytes):
                        continue
                    obj = json.loads(msg)
                    if pred(obj):
                        return obj
                raise AssertionError("等待事件超时")

            status = next_event(lambda o: o.get("type") == "status")
            assert status.get("示例") is True
            frame_meta = next_event(lambda o: o.get("type") == "frame")
            assert frame_meta["mime"] == "image/jpeg" and frame_meta["seq"] >= 1
            binary = ws.recv(timeout=3)
            assert isinstance(binary, bytes) and binary[:2] == b"\xff\xd8"
            assert len(binary) == frame_meta["bytes"]

            ws.send(json.dumps({"type": "action", "tool": "mouse_click", "params": {"x": 100, "y": 100}}))
            done = next_event(lambda o: o.get("type") == "action_result" and o.get("工具") == "mouse_click" and o.get("ok"))
            assert done["状态"] == "已执行"

            ws.send(json.dumps({"type": "action", "tool": "press_keys", "params": {"keys": ["shift", "delete"]}}))
            pending = next_event(lambda o: o.get("type") == "pending_confirmation")
            token = pending["confirmation_token"]
            assert token.startswith("skd_")
            assert pending["待确认动作"]["tool"] == "press_keys"

            ws.send(json.dumps({"type": "confirm", "token": token}))
            confirmed = next_event(
                lambda o: o.get("type") == "action_result" and o.get("工具") == "press_keys" and o.get("已确认")
            )
            assert confirmed["ok"] is True
            assert any(a["op"] == "press_keys" for a in backend.actions)

            ws.send(json.dumps({"type": "confirm", "token": token}))
            replay = next_event(
                lambda o: o.get("type") == "action_result" and o.get("状态") == "确认失败"
            )
            assert replay["ok"] is False

            ws.send(json.dumps({"type": "text", "text": "测试指令"}))
            transcript = next_event(lambda o: o.get("type") == "transcript" and o.get("text") == "测试指令")
            assert transcript["final"] is True and transcript["source"] == "text"

            ws.send(json.dumps({"type": "voice_start"}))
            voice_status = next_event(lambda o: o.get("type") == "voice_status")
            assert voice_status["state"] == "unavailable"

            ws.send(json.dumps({"type": "emergency_stop"}))
            stop_event = next_event(lambda o: o.get("type") == "emergency_stop")
            assert stop_event["state"] == "stopped"
            assert post("/action", {"tool": "mouse_click", "params": {"x": 5, "y": 6}})["状态"] == "已拦截"

            ws.send(json.dumps({"type": "clear_emergency_stop"}))
            cleared = next_event(lambda o: o.get("type") == "emergency_stop" and o.get("state") == "cleared")
            assert cleared["type"] == "emergency_stop"
            assert post("/action", {"tool": "mouse_click", "params": {"x": 5, "y": 6}})["ok"] is True

        abort = post("/cancel", {"token": "nope"})
        assert abort["ok"] is True
    finally:
        server.should_exit = True
        thread.join(timeout=10)
        assert not thread.is_alive()
