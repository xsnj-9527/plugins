
"""真实 MCP stdio JSON-RPC 端到端测试。"""

from __future__ import annotations

import asyncio
import json
import os
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "src"


@pytest.mark.asyncio
async def test_mcp_stdio_initialize_list_call_screenshot_and_block():
    from mcp import Client
    from mcp.client.stdio import StdioServerParameters

    env = os.environ.copy()
    env["SKYDIVE_MOCK"] = "1"
    env["SKYDIVE_SAFETY_RULES"] = str(ROOT / "config" / "safety_rules.zh-CN.json")
    env["PYTHONPATH"] = str(SRC) + os.pathsep + env.get("PYTHONPATH", "")
    env["PYTHONUTF8"] = "1"

    params = StdioServerParameters(
        command=sys.executable,
        args=["-m", "skydive_mcp", "--mock"],
        env=env,
        cwd=str(ROOT),
    )

    async with Client(params) as client:
        tools = await client.list_tools()
        names = sorted(t.name for t in tools.tools)
        assert "capture_screen" in names
        assert "press_keys" in names
        assert "annotate_screen" in names
        assert "doctor" in names
        # 工具描述应为中文
        cap = next(t for t in tools.tools if t.name == "capture_screen")
        assert "截" in (cap.description or "")

        # 截屏：应返回 ImageContent + 中文元数据
        shot = await client.call_tool(
            "capture_screen",
            {"monitor_index": 0, "show_grid": True, "max_width": 640, "max_height": 360},
        )
        assert getattr(shot, 'is_error', getattr(shot, 'isError', False)) is not True
        contents = list(shot.content)
        types = [getattr(c, "type", None) for c in contents]
        assert "image" in types
        assert "text" in types
        text_parts = [c.text for c in contents if getattr(c, "type", None) == "text"]
        blob = "\n".join(text_parts)
        assert "状态" in blob or "成功" in blob
        assert "截图元数据" in blob or "物理" in blob

        # 高危快捷键应硬拦截并给出 token
        blocked = await client.call_tool("press_keys", {"keys": ["shift", "delete"]})
        assert getattr(blocked, 'is_error', getattr(blocked, 'isError', False)) is not True
        btext = "\n".join(c.text for c in blocked.content if getattr(c, "type", None) == "text")
        data = json.loads(btext)
        assert data.get("允许执行") is False or data.get("状态") == "已拦截"
        token = data.get("confirmation_token")
        assert token and str(token).startswith("skd_")

        # 携 token 重试应成功
        ok = await client.call_tool(
            "press_keys",
            {"keys": ["shift", "delete"], "confirmation_token": token},
        )
        oktext = "\n".join(c.text for c in ok.content if getattr(c, "type", None) == "text")
        okdata = json.loads(oktext)
        assert okdata.get("状态") == "成功"

        # 标注
        ann = await client.call_tool(
            "annotate_screen",
            {"items": [{"physical_x": 10, "physical_y": 10, "width": 40, "height": 40, "label": "测试"}]},
        )
        anntext = "\n".join(c.text for c in ann.content if getattr(c, "type", None) == "text")
        assert "成功" in anntext

        cleared = await client.call_tool("clear_annotations", {})
        assert "成功" in "\n".join(
            c.text for c in cleared.content if getattr(c, "type", None) == "text"
        )

        # doctor
        doc = await client.call_tool("doctor", {})
        dtext = "\n".join(c.text for c in doc.content if getattr(c, "type", None) == "text")
        assert "开机自启" in dtext or "skydive-mcp" in dtext
