
import time
from skydive_mcp.safety import RiskLevel, SafetyGuard


def test_block_shift_delete(guard: SafetyGuard):
    d = guard.evaluate("press_keys", {"keys": ["shift", "delete"]})
    assert d.allowed is False
    assert d.level == RiskLevel.CRITICAL
    assert d.confirmation_token


def test_block_sensitive_window_send(guard: SafetyGuard):
    d = guard.evaluate(
        "type_text",
        {"text": "你好"},
        active_window_title="微信",
    )
    assert d.allowed is False
    assert d.level.rank >= RiskLevel.HIGH.rank


def test_block_sensitive_control(guard: SafetyGuard):
    d = guard.evaluate(
        "click_ui_element",
        {"name": "确认支付"},
        control_name="确认支付",
    )
    assert d.allowed is False
    assert d.confirmation_token


def test_token_one_time_and_tamper(guard: SafetyGuard):
    params = {"keys": ["alt", "f4"]}
    d1 = guard.evaluate("press_keys", params)
    assert not d1.allowed
    token = d1.confirmation_token
    ok = guard.evaluate("press_keys", {**params, "confirmation_token": token})
    assert ok.allowed is True
    # 再次使用同一 token
    again = guard.evaluate("press_keys", {**params, "confirmation_token": token})
    assert again.allowed is False
    assert "已使用" in again.message_zh or any("已使用" in r for r in again.reasons)


def test_token_rejects_param_tamper(guard: SafetyGuard):
    params = {"keys": ["win", "r"]}
    d1 = guard.evaluate("press_keys", params)
    token = d1.confirmation_token
    # 同一 token 用于另一组仍属高危、但参数摘要不同的按键 → 应拒绝
    tampered = guard.evaluate(
        "press_keys",
        {"keys": ["alt", "f4"], "confirmation_token": token},
    )
    assert tampered.allowed is False
    assert any("不匹配" in r or "篡改" in r for r in tampered.reasons) or "不匹配" in tampered.message_zh


def test_token_expiry(rules):
    guard = SafetyGuard(rules, ttl_seconds=1)
    params = {"keys": ["alt", "f4"]}
    d1 = guard.evaluate("press_keys", params)
    token = d1.confirmation_token
    # 手工把过期时间打到过去
    rec = guard._tokens[token]
    rec.expires_at = time.time() - 1
    d2 = guard.evaluate("press_keys", {**params, "confirmation_token": token})
    assert d2.allowed is False
    assert any("过期" in r for r in d2.reasons) or "过期" in d2.message_zh


def test_failsafe(guard: SafetyGuard):
    guard.trigger_emergency_stop()
    d = guard.evaluate("mouse_click", {"physical_x": 1, "physical_y": 1})
    assert d.allowed is False
    assert d.level == RiskLevel.CRITICAL


def test_safe_keys_allowed(guard: SafetyGuard):
    d = guard.evaluate("press_keys", {"keys": ["ctrl", "c"]})
    assert d.allowed is True
