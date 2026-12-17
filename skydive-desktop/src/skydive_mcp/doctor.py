"""中文环境自检工具。"""

from __future__ import annotations

import argparse
import json
import os
import platform
import sys
from pathlib import Path
from typing import Any

from skydive_mcp import __version__
from skydive_mcp.config import AppConfig


def _check_no_autostart() -> dict[str, Any]:
    """确认本插件未写入开机自启（启动文件夹 / Run 注册表 / 计划任务）。"""
    findings: list[str] = []
    if sys.platform == "win32":
        startup = Path(os.environ.get("APPDATA", "")) / r"Microsoft\Windows\Start Menu\Programs\Startup"
        if startup.exists():
            hits = [p.name for p in startup.glob("*skydive*")]
            if hits:
                findings.append(f"启动文件夹发现可疑项：{hits}")
        # 注册表仅做只读探测
        try:
            import winreg
            for root, path in [
                (winreg.HKEY_CURRENT_USER, r"Software\Microsoft\Windows\CurrentVersion\Run"),
                (winreg.HKEY_LOCAL_MACHINE, r"Software\Microsoft\Windows\CurrentVersion\Run"),
            ]:
                try:
                    key = winreg.OpenKey(root, path)
                except OSError:
                    continue
                i = 0
                while True:
                    try:
                        name, val, _ = winreg.EnumValue(key, i)
                    except OSError:
                        break
                    i += 1
                    blob = f"{name}={val}".lower()
                    if "skydive" in blob:
                        findings.append(f"注册表 Run 发现可疑项：{name}")
        except Exception as e:
            findings.append(f"注册表检查跳过：{e}")
    return {
        "检查项": "开机自启",
        "通过": len(findings) == 0,
        "说明": "未发现 skydive 开机自启项" if not findings else "；".join(findings),
        "策略": "本插件默认绝不注册启动文件夹、注册表 Run 或计划任务",
    }


def _find_opencode_configs() -> list[str]:
    candidates: list[Path] = []
    home = Path.home()
    candidates.extend([
        home / ".config" / "opencode" / "opencode.json",
        home / ".config" / "opencode" / "opencode.jsonc",
        home / "AppData" / "Roaming" / "opencode" / "opencode.json",
        home / "AppData" / "Roaming" / "opencode-rune" / "opencode.json",
        Path(os.environ.get("OPENCODE_CONFIG", "")) if os.environ.get("OPENCODE_CONFIG") else None,  # type: ignore
    ])
    # 常见安装目录旁
    for base in [Path(r"D:\Software\opencode"), Path("/opt/opencode")]:
        candidates.append(base / "opencode.json")
        candidates.append(base / "config" / "opencode.json")
    found = []
    for c in candidates:
        if c and c.exists():
            found.append(str(c))
    return found


def run_doctor(*, backend=None, config: AppConfig | None = None) -> dict[str, Any]:
    cfg = config or AppConfig.from_env()
    checks: list[dict[str, Any]] = []

    py_ok = sys.version_info >= (3, 10)
    checks.append({
        "检查项": "Python 版本",
        "通过": py_ok,
        "说明": f"{platform.python_version()}（需要 >= 3.10）",
    })

    for mod in ("mcp", "PIL", "mss"):
        try:
            __import__(mod if mod != "PIL" else "PIL.Image")
            checks.append({"检查项": f"依赖 {mod}", "通过": True, "说明": "已安装"})
        except Exception as e:
            checks.append({"检查项": f"依赖 {mod}", "通过": False, "说明": str(e)})

    if backend is None:
        from skydive_mcp.backends import create_backend
        backend = create_backend(mock=cfg.mock_mode or not sys.platform.startswith("win"))
    bdoc = backend.doctor()
    checks.append({"检查项": "桌面后端", "通过": True, "说明": bdoc})

    # 截屏冒烟
    try:
        shot = backend.capture_screen(max_width=320, max_height=200)
        checks.append({
            "检查项": "截屏冒烟",
            "通过": len(shot.png_bytes) > 50,
            "说明": f"PNG {len(shot.png_bytes)} 字节，图像 {shot.meta.image_width}x{shot.meta.image_height}",
        })
    except Exception as e:
        checks.append({"检查项": "截屏冒烟", "通过": False, "说明": str(e)})

    # UIA / 窗口
    try:
        wins = backend.list_windows()
        checks.append({"检查项": "窗口列表", "通过": True, "说明": f"可见窗口 {len(wins)} 个"})
    except Exception as e:
        checks.append({"检查项": "窗口列表", "通过": False, "说明": str(e)})

    checks.append(_check_no_autostart())

    cfgs = _find_opencode_configs()
    skydive_configured = False
    for path in cfgs:
        try:
            raw = Path(path).read_text(encoding="utf-8")
            if "skydive" in raw.lower():
                skydive_configured = True
        except Exception:
            pass
    checks.append({
        "检查项": "OpenCode / Rune 配置",
        "通过": True,
        "说明": {
            "发现的配置文件": cfgs or ["未在常见路径发现（可用 install-rune.ps1 -RuneConfigPath 指定）"],
            "已配置 skydive-desktop": skydive_configured,
        },
    })

    passed = all(bool(c.get("通过")) for c in checks)
    return {
        "产品": "skydive-mcp",
        "版本": __version__,
        "平台": platform.platform(),
        "Mock模式": bool(getattr(backend, "actions", None) is not None or cfg.mock_mode),
        "全部通过": passed,
        "检查": checks,
        "提示": "本插件随 OpenCode (Rune) 按需启停，不常驻、不加开机自启。",
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Skydive MCP 环境自检")
    parser.add_argument("--mock", action="store_true")
    parser.add_argument("--json", action="store_true")
    args = parser.parse_args(argv)
    if args.mock:
        os.environ["SKYDIVE_MOCK"] = "1"
    report = run_doctor(config=AppConfig.from_env())
    if args.json:
        print(json.dumps(report, ensure_ascii=False, indent=2))
    else:
        print(f"Skydive MCP 自检 v{report['版本']} — {'通过' if report['全部通过'] else '存在问题'}")
        for c in report["检查"]:
            mark = "OK" if c.get("通过") else "NG"
            print(f"  [{mark}] {c.get('检查项')}: {c.get('说明')}")
        print(report["提示"])
    return 0 if report["全部通过"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
