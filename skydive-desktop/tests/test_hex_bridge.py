# -*- coding: utf-8 -*-
import json
import pytest

from skydive_mcp.hex_bridge import (
    DEFAULT_URL,
    TRANSFORM_ID,
    build_config_text,
    enable_transform_in_mode,
    install_config,
)


def test_build_config_text_has_literal_fetch_and_id():
    text = build_config_text("http://127.0.0.1:9999")
    assert TRANSFORM_ID in text
    assert 'fetch("http://127.0.0.1:9999/transcript"' in text
    assert "JSON.stringify({ text, final: true, source: \"hex\" })" in text
    assert DEFAULT_URL.endswith("/transcript")


def test_install_config_creates_backs_up_and_is_idempotent(tmp_path):
    result = install_config(tmp_path)
    target = tmp_path / "hex.config.ts"
    assert result["config"] == str(target)
    assert result["backup"] is None
    assert TRANSFORM_ID in target.read_text(encoding="utf-8")

    first = target.read_text(encoding="utf-8")
    again = install_config(tmp_path)
    assert again["backup"] is None
    assert target.read_text(encoding="utf-8") == first

    target.write_text("// user custom\n", encoding="utf-8")
    backed = install_config(tmp_path)
    assert backed["backup"] == str(tmp_path / "hex.config.ts.bak")
    assert (tmp_path / "hex.config.ts.bak").read_text(encoding="utf-8") == "// user custom\n"
    assert TRANSFORM_ID in target.read_text(encoding="utf-8")


def test_install_config_refuses_foreign_js(tmp_path):
    js = tmp_path / "hex.config.js"
    js.write_text("export default {} // custom\n", encoding="utf-8")
    with pytest.raises(RuntimeError):
        install_config(tmp_path)
    assert js.read_text(encoding="utf-8").startswith("export default {}")


def test_enable_transform_in_mode_preserves_other_fields():
    mode = {
        "name": "Global",
        "replacements": [["a", "b"]],
        "post_processing": {"enabled": False},
        "transformations": ["lowercase"],
    }
    updated = enable_transform_in_mode(mode)
    assert updated["transformations"] == ["lowercase", TRANSFORM_ID]
    assert updated["replacements"] == [["a", "b"]]
    assert updated["post_processing"] == {"enabled": False}
    assert mode["transformations"] == ["lowercase"]

    unchanged = enable_transform_in_mode(updated)
    assert unchanged["transformations"] == ["lowercase", TRANSFORM_ID]
    json.dumps(updated, ensure_ascii=False)

def test_bubble_hex_mode_hint():
    from skydive_mcp.bubble import BubbleModel, DEFAULT_SUBTITLE, HEX_HINT

    assert BubbleModel().subtitle == DEFAULT_SUBTITLE
    model = BubbleModel(idle_hint=HEX_HINT)
    assert model.subtitle == HEX_HINT
    model.set_disconnected("http://127.0.0.1:8765")
    model.set_connected()
    assert model.subtitle == HEX_HINT
    model.apply({"type": "transcript", "text": "你好", "final": True})
    model.apply({"type": "emergency_stop", "state": "cleared"})
    assert model.subtitle == "你好"
