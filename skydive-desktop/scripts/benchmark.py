# -*- coding: utf-8 -*-
"""P2 基准：直接采集/编码、MCP stdio 工具往返、Sidecar 持续帧率。"""

from __future__ import annotations

import argparse
import asyncio
import base64
import json
import os
import socket
import statistics
import sys
import threading
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "src"
if str(SRC) not in sys.path:
    sys.path.insert(0, str(SRC))


def _mcp_env(mock: bool) -> dict[str, str]:
    env = os.environ.copy()
    env["PYTHONPATH"] = str(SRC) + os.pathsep + env.get("PYTHONPATH", "")
    env["PYTHONUTF8"] = "1"
    env["SKYDIVE_SAFETY_RULES"] = str(ROOT / "config" / "safety_rules.zh-CN.json")
    if mock:
        env["SKYDIVE_MOCK"] = "1"
    else:
        env.pop("SKYDIVE_MOCK", None)
    return env


def bench_direct(mock: bool) -> list[dict]:
    from skydive_mcp.backends import create_backend

    backend = create_backend(mock)
    variants = [
        ("PNG 1280x720", dict(image_format="png", max_width=1280, max_height=720)),
        ("JPEG 1280x720 q80", dict(image_format="jpeg", quality=80, max_width=1280, max_height=720)),
        ("JPEG 640x360 区域", dict(image_format="jpeg", quality=80, max_width=640, max_height=360, region=[0, 0, 640, 360])),
        ("WebP 1280x720 q70", dict(image_format="webp", quality=70, max_width=1280, max_height=720)),
    ]
    rows = []
    for label, kwargs in variants:
        try:
            backend.capture_screen(monitor_index=0, **kwargs)  # 预热
            walls, caps, encs, sizes = [], [], [], []
            for _ in range(3):
                t0 = time.perf_counter()
                shot = backend.capture_screen(monitor_index=0, **kwargs)
                walls.append((time.perf_counter() - t0) * 1000)
                caps.append(shot.capture_ms)
                encs.append(shot.encode_ms)
                sizes.append((len(shot.png_bytes), len(base64.b64encode(shot.png_bytes))))
            rows.append({
                "项目": label,
                "字节": round(statistics.mean(x[0] for x in sizes)),
                "base64字节": round(statistics.mean(x[1] for x in sizes)),
                "采集ms": round(statistics.mean(caps), 1),
                "编码ms": round(statistics.mean(encs), 1),
                "总耗时ms": round(statistics.mean(walls), 1),
            })
        except Exception as exc:  # 单一项失败不影响其它基准
            rows.append({"项目": label, "错误": f"{type(exc).__name__}: {exc}"})
    return rows


async def _bench_mcp(mock: bool) -> dict:
    from mcp import Client
    from mcp.client.stdio import StdioServerParameters

    args = ["-m", "skydive_mcp"] + (["--mock"] if mock else [])
    params = StdioServerParameters(
        command=sys.executable, args=args, env=_mcp_env(mock), cwd=str(ROOT)
    )
    async with Client(params) as client:
        tools = await client.list_tools()
        times: list[float] = []
        img_b64 = 0
        text_bytes = 0
        for _ in range(3):
            t0 = time.perf_counter()
            res = await client.call_tool("capture_screen", {"monitor_index": 0, "max_width": 640, "max_height": 360, "force_image": True})
            times.append((time.perf_counter() - t0) * 1000)
            for c in res.content:
                if getattr(c, "type", None) == "image":
                    img_b64 = max(img_b64, len(getattr(c, "data", "") or ""))
                elif getattr(c, "type", None) == "text":
                    text_bytes = max(text_bytes, len(c.text.encode("utf-8")))
        t0 = time.perf_counter()
        snap = await client.call_tool("get_ui_snapshot", {"include_screenshot": True})
        snap_ms = (time.perf_counter() - t0) * 1000
        t0 = time.perf_counter()
        await client.call_tool("get_ui_snapshot", {})
        cache_ms = (time.perf_counter() - t0) * 1000
        return {
            "工具数": len(tools.tools),
            "capture_screen往返ms": round(statistics.mean(times), 1),
            "capture_screen图片base64字节": img_b64,
            "capture_screen文本字节": text_bytes,
            "get_ui_snapshot首次ms": round(snap_ms, 1),
            "get_ui_snapshot缓存ms": round(cache_ms, 1),
            "snapshot返回类型": [getattr(c, "type", None) for c in snap.content],
        }


def _free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return int(s.getsockname()[1])


def bench_sidecar(mock: bool, seconds: float = 2.0) -> dict:
    import uvicorn
    from skydive_mcp.sidecar import SidecarConfig, build_controller, create_app

    port = _free_port()
    cfg = SidecarConfig(host="127.0.0.1", port=port, fps=10.0, max_width=640, max_height=360, quality=70, voice_enabled=False)
    controller = build_controller(mock=mock, sidecar_config=cfg)
    app = create_app(controller)
    config = uvicorn.Config(app, host="127.0.0.1", port=port, log_level="error")
    server = uvicorn.Server(config)
    thread = threading.Thread(target=server.run, daemon=True)
    thread.start()
    base = f"http://127.0.0.1:{port}"

    def get_health() -> dict:
        with urllib.request.urlopen(base + "/health", timeout=2) as r:
            return json.loads(r.read().decode("utf-8"))

    try:
        deadline = time.time() + 8
        health = None
        while time.time() < deadline:
            try:
                health = get_health()
                if health.get("帧序号", 0) >= 1:
                    break
            except Exception:
                pass
            time.sleep(0.05)
        if not health or health.get("帧序号", 0) < 1:
            return {"错误": "Sidecar 未产出帧", "health": health}
        h0, t0 = get_health(), time.time()
        time.sleep(seconds)
        h1, t1 = get_health(), time.time()
        frames = int(h1.get("帧序号", 0)) - int(h0.get("帧序号", 0))
        recent = h1.get("最近帧") or {}
        return {
            "实际fps": round(frames / max(0.001, t1 - t0), 2),
            "最近帧字节": recent.get("bytes"),
            "最近帧大小": f"{recent.get('width')}x{recent.get('height')}",
            "采集ms": recent.get("capture_ms"),
            "编码ms": recent.get("encode_ms"),
            "采集失败次数": h1.get("采集失败次数"),
        }
    finally:
        server.should_exit = True
        thread.join(timeout=8)


def main() -> int:
    parser = argparse.ArgumentParser(description="Skydive MCP / Sidecar 基准")
    parser.add_argument("--mock", action="store_true", help="使用演示后端（无真实抓屏）")
    parser.add_argument("--json", action="store_true", help="输出 JSON")
    args = parser.parse_args()
    report: dict = {"后端": "mock" if args.mock else "真实桌面"}
    report["直接采集编码"] = bench_direct(args.mock)
    report["MCP_stdio"] = asyncio.run(_bench_mcp(args.mock))
    report["Sidecar"] = bench_sidecar(args.mock)
    report["说明"] = "model_turn_ms 需接入实时多模态模型；未内置模型桥接，本脚本不测。"
    if args.json:
        print(json.dumps(report, ensure_ascii=False, indent=2))
    else:
        for section in ("直接采集编码",):
            print(f"== {section} ==")
            for row in report[section]:
                print("  " + "  ".join(f"{k}={v}" for k, v in row.items()))
        for section in ("MCP_stdio", "Sidecar"):
            print(f"== {section} ==")
            for k, v in report[section].items():
                print(f"  {k}: {v}")
        print("说明:", report["说明"])
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
