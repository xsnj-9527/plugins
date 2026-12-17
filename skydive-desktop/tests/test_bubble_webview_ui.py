from types import SimpleNamespace

from skydive_mcp.bubble import (
    ACCENT,
    DANGER,
    HEX_HINT,
    MUTED,
    SUCCESS,
    BubbleModel,
    FloatingBubble,
    _load_html,
)


def test_bubble_html_asset_has_renderer_and_bridge():
    html = _load_html()
    assert "window.sky" in html
    assert "needs-confirm" in html
    assert 'id="stopBtn"' in html and 'id="confirmBtn"' in html


def test_bubble_state_payload_for_renderer():
    d = SimpleNamespace(model=BubbleModel(idle_hint=HEX_HINT))
    state = FloatingBubble._state_payload(d)
    assert state["subtitle"] == HEX_HINT
    assert state["dot"] == MUTED and not state["confirm"]

    m = d.model
    m.set_connected()
    m.apply({"type": "transcript", "text": "帮我打开设置", "final": True})
    state = FloatingBubble._state_payload(d)
    assert state["status"] == "已转写" and state["dot"] == SUCCESS

    m.apply({"type": "voice_status", "state": "listening"})
    state = FloatingBubble._state_payload(d)
    assert state["active"] and state["stop_class"] == "is-danger" and state["dot"] == ACCENT

    m.apply({"type": "pending_confirmation", "confirmation_token": "t", "待确认动作": {"tool": "type_text", "params": {"text": "hi"}}})
    state = FloatingBubble._state_payload(d)
    assert state["confirm"] and state["dot"] == "#D8A24A"

    m.apply({"type": "emergency_stop", "state": "stopped"})
    state = FloatingBubble._state_payload(d)
    assert state["stop_label"] == "解除" and state["stop_class"] == "is-emergency"
    assert state["dot"] == DANGER and not state["confirm"]
