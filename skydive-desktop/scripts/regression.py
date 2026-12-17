# -*- coding: utf-8 -*-
"""P2 回归：通过 MCP stdio 在 Mock 后端上跑 13 个桌面任务，统计耗时与动作数。"""

from __future__ import annotations

import asyncio
import json
import os
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "src"


def _texts(res) -> str:
    return "\n".join(c.text for c in res.content if getattr(c, "type", None) == "text")


def _types(res) -> list[str]:
    return [getattr(c, "type", None) for c in res.content]


async def run() -> int:
    from mcp import Client
    from mcp.client.stdio import StdioServerParameters

    env = os.environ.copy()
    env["SKYDIVE_MOCK"] = "1"
    env["PYTHONPATH"] = str(SRC) + os.pathsep + env.get("PYTHONPATH", "")
    env["PYTHONUTF8"] = "1"
    env["SKYDIVE_SAFETY_RULES"] = str(ROOT / "config" / "safety_rules.zh-CN.json")
    params = StdioServerParameters(
        command=sys.executable, args=["-m", "skydive_mcp", "--mock"], env=env, cwd=str(ROOT)
    )

    async with Client(params) as client:
        state = {"calls": 0, "call_ms": []}

        async def call(name: str, args: dict):
            t0 = time.perf_counter()
            res = await client.call_tool(name, args)
            state["call_ms"].append((time.perf_counter() - t0) * 1000)
            state["calls"] += 1
            return res, json.loads(_texts(res))

        tasks = []

        def task(name):
            def deco(fn):
                tasks.append((name, fn))
                return fn
            return deco

        @task("截屏默认JPEG")
        async def _():
            res, meta = await call("capture_screen", {"monitor_index": 0})
            assert _types(res) == ["image", "text"] and meta["格式"] == "image/jpeg"

        @task("未变化省略与强制")
        async def _():
            res, meta = await call("capture_screen", {"monitor_index": 0})
            assert _types(res) == ["text"] and meta["是否变化"] is False
            res, _ = await call("capture_screen", {"monitor_index": 0, "force_image": True})
            assert _types(res) == ["image", "text"]

        @task("区域裁剪PNG")
        async def _():
            res, meta = await call("capture_screen", {"region": [100, 100, 400, 300], "image_format": "png", "max_width": 200})
            assert _types(res) == ["image", "text"] and meta["截图元数据"]["物理宽度"] == 400

        @task("窗口列表与活动窗口")
        async def _():
            _, data = await call("list_windows", {})
            titles = [w["标题"] for w in data.get("窗口", [])]
            assert "示例记事本" in titles

        @task("UI快照并行与缓存")
        async def _():
            res, meta = await call("get_ui_snapshot", {"include_screenshot": True})
            assert _types(res) == ["image", "text"] and meta["并行截屏"] is True and meta["控件数"] >= 1
            _, meta2 = await call("get_ui_snapshot", {})
            assert meta2["缓存命中"] is True

        @task("控件点击")
        async def _():
            _, data = await call("click_ui_element", {"name": "文件名"})
            assert data["状态"] == "成功" and data["已点击"]["名称"] == "文件名"

        @task("敏感控件拦截与确认")
        async def _():
            _, blocked = await call("click_ui_element", {"name": "发送"})
            assert blocked["状态"] == "已拦截" and blocked.get("confirmation_token")
            _, ok = await call("click_ui_element", {"name": "发送", "confirmation_token": blocked["confirmation_token"]})
            assert ok["状态"] == "成功"

        @task("点击并截图")
        async def _():
            res, meta = await call("click_and_capture", {"physical_x": 545, "physical_y": 515})
            assert _types(res) == ["image", "text"] and meta["已执行动作"]["op"] == "click"

        @task("输入并截图")
        async def _():
            res, meta = await call("type_and_capture", {"text": "回归测试 abc", "wait_ms": 10})
            assert _types(res) == ["image", "text"] and meta["已执行动作"]["字符数"] == len("回归测试 abc")

        @task("滚动并截图")
        async def _():
            res, meta = await call("scroll_and_capture", {"physical_x": 900, "physical_y": 500, "dy": 2, "wait_ms": 10})
            assert _types(res) == ["image", "text"] and meta["已执行动作"]["dy"] == 2

        @task("窗口等待与超时")
        async def _():
            _, ok = await call("wait_for_window", {"title_contains": "记事本"})
            assert ok["状态"] == "成功"
            _, timeout = await call("wait_for_window", {"title_contains": "不存在标题", "timeout_ms": 80, "poll_ms": 20})
            assert timeout["状态"] == "超时"
            _, unchanged = await call("wait_for_change", {"timeout_ms": 80, "poll_ms": 20})
            assert unchanged["状态"] == "超时"

        @task("批量动作被拦与凭token重试")
        async def _():
            batch = [
                {"op": "move", "physical_x": 300, "physical_y": 300},
                {"op": "type_text", "text": "batch"},
                {"op": "press_keys", "keys": ["shift", "delete"]},
            ]
            _, blocked = await call("run_actions", {"actions": batch, "capture_after": False})
            assert blocked["状态"] == "已拦截" and blocked["已执行动作数"] == 2
            remaining = blocked["剩余动作"]
            remaining[0]["confirmation_token"] = blocked["confirmation_token"]
            res, done = await call("run_actions", {"actions": remaining})
            assert _types(res) == ["image", "text"] and done["已执行动作数"] == 1

        @task("紧急停止与恢复")
        async def _():
            _, stop = await call("emergency_stop", {})
            assert stop["紧急停止"] is True
            _, blocked = await call("press_keys", {"keys": ["enter"]})
            assert blocked["状态"] == "已拦截"
            _, cleared = await call("clear_emergency_stop", {})
            assert cleared["紧急停止"] is False
            _, resumed = await call("press_keys", {"keys": ["enter"]})
            assert resumed["状态"] == "成功"

        passed = 0
        results = []
        for name, fn in tasks:
            before = state["calls"]
            t0 = time.perf_counter()
            try:
                await fn()
                ok = True
                err = ""
            except Exception as exc:
                ok = False
                err = f"{type(exc).__name__}: {exc}"
            elapsed = (time.perf_counter() - t0) * 1000
            results.append((name, ok, state["calls"] - before, elapsed, err))
            passed += int(ok)
            print(f"[{'PASS' if ok else 'FAIL'}] {name}  动作={state['calls'] - before}  {elapsed:.1f}ms  {err}".rstrip())
        total_ms = sum(state["call_ms"])
        avg_ms = sum(state["call_ms"]) / max(1, len(state["call_ms"]))
        print(f"\n通过 {passed}/{len(tasks)}；工具调用总数={state['calls']}；平均动作数/任务={state['calls']/len(tasks):.2f}；工具往返总耗时={total_ms:.1f}ms；平均工具往返={avg_ms:.1f}ms")
        return 0 if passed == len(tasks) else 1


if __name__ == "__main__":
    raise SystemExit(asyncio.run(run()))
