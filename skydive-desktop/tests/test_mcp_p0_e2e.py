"""P0 新工具的真实 MCP stdio 端到端测试。"""

from __future__ import annotations

import json
import os
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "src"


def _texts(result) -> str:
    return "\n".join(
        c.text for c in result.content if getattr(c, "type", None) == "text"
    )


def _types(result) -> list[str]:
    return [getattr(c, "type", None) for c in result.content]


def _mime(result):
    for c in result.content:
        if getattr(c, "type", None) == "image":
            return getattr(c, "mimeType", getattr(c, "mime_type", None))
    return None


@pytest.mark.asyncio
async def test_p0_tools_end_to_end():
    from mcp import Client
    from mcp.client.stdio import StdioServerParameters

    env = os.environ.copy()
    env["SKYDIVE_MOCK"] = "1"
    env["SKYDIVE_SAFETY_RULES"] = str(ROOT / "config" / "safety_rules.zh-CN.json")
    env["PYTHONPATH"] = str(SRC) + os.pathsep + env.get("PYTHONPATH", "")
    env["PYTHONUTF8"] = "1"
    params = StdioServerParameters(
        command=sys.executable, args=["-m", "skydive_mcp", "--mock"],
        env=env, cwd=str(ROOT),
    )

    async with Client(params) as client:
        tools = await client.list_tools()
        names = {t.name for t in tools.tools}
        for n in (
            "get_ui_snapshot", "click_and_capture", "type_and_capture",
            "scroll_and_capture", "wait_for_change", "wait_for_window", "run_actions",
            "emergency_stop", "clear_emergency_stop",
        ):
            assert n in names

        # 默认 JPEG + 未变化时省略图片
        first = await client.call_tool("capture_screen", {"monitor_index": 0})
        assert _types(first) == ["image", "text"]
        assert _mime(first) == "image/jpeg"
        meta1 = json.loads(_texts(first))
        assert meta1["是否变化"] is True
        assert meta1["格式"] == "image/jpeg"
        assert meta1["截图元数据"]["图像宽度"] <= 1280
        assert meta1["截图元数据"]["图像高度"] <= 720

        second = await client.call_tool("capture_screen", {"monitor_index": 0})
        assert _types(second) == ["text"]
        meta2 = json.loads(_texts(second))
        assert meta2["是否变化"] is False
        assert "图像已省略" in meta2
        forced = await client.call_tool("capture_screen", {"monitor_index": 0, "force_image": True})
        assert _types(forced) == ["image", "text"]

        # 区域裁剪 + PNG 显式指定
        cropped = await client.call_tool(
            "capture_screen",
            {"monitor_index": 0, "region": [100, 100, 500, 300], "image_format": "png", "max_width": 250},
        )
        assert _mime(cropped) == "image/png"
        cmeta = json.loads(_texts(cropped))
        assert cmeta["截图元数据"]["物理宽度"] == 500
        assert cmeta["截图元数据"]["图像宽度"] == 250

        # UI 快照：并行截屏 + 二次缓存命中
        snap = await client.call_tool("get_ui_snapshot", {"include_screenshot": True})
        assert _types(snap) == ["image", "text"]
        smeta = json.loads(_texts(snap))
        assert smeta["并行截屏"] is True
        assert smeta["控件数"] >= 1
        snap2 = await client.call_tool("get_ui_snapshot", {})
        smeta2 = json.loads(_texts(snap2))
        assert smeta2["缓存命中"] is True

        # 组合动作
        clicked = await client.call_tool(
            "click_and_capture", {"physical_x": 545, "physical_y": 515}
        )
        assert _types(clicked) == ["image", "text"]
        cdata = json.loads(_texts(clicked))
        assert cdata["已执行动作"]["op"] == "click"
        assert cdata["活动窗口"]["标题"]

        typed = await client.call_tool(
            "type_and_capture", {"text": "你好 skydive", "wait_ms": 10}
        )
        tdata = json.loads(_texts(typed))
        assert tdata["已执行动作"]["字符数"] == len("你好 skydive")

        scrolled = await client.call_tool(
            "scroll_and_capture", {"physical_x": 900, "physical_y": 500, "dy": 2, "wait_ms": 10}
        )
        assert _types(scrolled) == ["image", "text"]

        # 等待类工具
        got_win = await client.call_tool("wait_for_window", {"title_contains": "记事本"})
        gdata = json.loads(_texts(got_win))
        assert gdata["状态"] == "成功"
        assert "记事本" in gdata["窗口"]["标题"]
        waited = await client.call_tool(
            "wait_for_window", {"title_contains": "不存在的窗口标题", "timeout_ms": 80, "poll_ms": 20}
        )
        assert json.loads(_texts(waited))["状态"] == "超时"
        unchanged = await client.call_tool(
            "wait_for_change", {"timeout_ms": 80, "poll_ms": 20}
        )
        assert json.loads(_texts(unchanged))["状态"] == "超时"

        # 批量动作：前两步执行，高危快捷键在索引 2 被拦截
        batch = [
            {"op": "move", "physical_x": 300, "physical_y": 300},
            {"op": "type_text", "text": "batch"},
            {"op": "press_keys", "keys": ["shift", "delete"]},
        ]
        blocked = await client.call_tool("run_actions", {"actions": batch, "capture_after": False})
        bdata = json.loads(_texts(blocked))
        assert bdata["状态"] == "已拦截"
        assert bdata["已执行动作数"] == 2
        assert bdata["待确认动作索引"] == 2
        token = bdata["confirmation_token"]
        assert token and token.startswith("skd_")

        remaining = bdata["剩余动作"]
        remaining[0]["confirmation_token"] = token
        retried = await client.call_tool("run_actions", {"actions": remaining})
        assert _types(retried) == ["image", "text"]
        rdata = json.loads(_texts(retried))
        assert rdata["已执行动作数"] == 1
        assert rdata["已执行动作"][0]["op"] == "press_keys"

        # 敏感控件拦截 -> 带 token 重试
        ui_blocked = await client.call_tool("click_ui_element", {"name": "发送"})
        uidata = json.loads(_texts(ui_blocked))
        assert uidata["状态"] == "已拦截" and uidata.get("confirmation_token")
        ui_ok = await client.call_tool(
            "click_and_capture",
            {"name": "发送", "confirmation_token": uidata["confirmation_token"]},
        )
        # token 是绑定 click_ui_element 的 params；click_and_capture 的控件参数一致，可复用
        uiok = json.loads(_texts(ui_ok))
        assert uiok["已执行动作"]["op"] == "click_ui_element"

        # 紧急停止：拦截后续操作，清除后恢复
        stop = await client.call_tool("emergency_stop", {})
        assert json.loads(_texts(stop))["紧急停止"] is True
        stopped = await client.call_tool("press_keys", {"keys": ["enter"]})
        assert json.loads(_texts(stopped))["状态"] == "已拦截"
        cleared = await client.call_tool("clear_emergency_stop", {})
        assert json.loads(_texts(cleared))["紧急停止"] is False
        resumed = await client.call_tool("press_keys", {"keys": ["enter"]})
        assert json.loads(_texts(resumed))["状态"] == "成功"
