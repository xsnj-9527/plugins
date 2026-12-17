# -*- coding: utf-8 -*-
"""把 Hex 的本机听写结果同步到 Sky Dive Sidecar（POST /transcript）。

Hex 自定义输出步骤（https://anoma.ly/hex/docs/transforms）运行在 QuickJS 中；
这里生成 ~/.config/hex/hex.config.ts 的配置，并通过 Hex CLI 把它加入默认 Output 步骤。
首次使用仍需在 Hex 的 Output 面板点一次“允许”（fetch 信任提示）。
"""

from __future__ import annotations

import argparse
import copy
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

TRANSFORM_ID = "skydive-transcript"
MARKER = TRANSFORM_ID
DEFAULT_URL = "http://127.0.0.1:8765/transcript"


def build_config_text(url: str = DEFAULT_URL) -> str:
    endpoint = url.rstrip("/")
    if not endpoint.endswith("/transcript"):
        endpoint += "/transcript"
    return f'''import {{ defineHexConfig }} from "@hex/commands"

// Sky Dive: 每次听写完成后把最终文本发给本地 Sidecar 气泡；Sidecar 未启动不影响正常听写。
// 首次使用需在 Hex 的 Output 面板点击允许（fetch 信任提示）。
export default defineHexConfig({{
  transformations: {{
    "{TRANSFORM_ID}": {{
      name: "Sky Dive 转写同步",
      description: "把最终转写发送给 Sky Dive Sidecar（失败不影响听写）",
      timeout: 1200,
      transform: async (text) => {{
        if (!text.trim()) return text
        try {{
          const response = await fetch("{endpoint}", {{
            method: "POST",
            headers: {{ "content-type": "application/json" }},
            body: JSON.stringify({{ text, final: true, source: "hex" }}),
            signal: AbortSignal.timeout(500),
          }})
          if (!response.ok) console.log(`[skydive] sidecar answered ${{response.status}}`)
        }} catch (error) {{
          console.log(`[skydive] sidecar unavailable: ${{String(error)}}`)
        }}
        return text
      }},
    }},
  }},
}})
'''


def default_config_dir() -> Path:
    return Path.home() / ".config" / "hex"


def install_config(config_dir: Path | None = None, url: str = DEFAULT_URL) -> dict:
    """写入 Hex 配置；若已有不含本集成的配置，先备份为 .bak 再覆盖。"""
    target_dir = config_dir or default_config_dir()
    target_dir.mkdir(parents=True, exist_ok=True)
    existing_js = target_dir / "hex.config.js"
    if existing_js.exists():
        if MARKER not in existing_js.read_text(encoding="utf-8", errors="replace"):
            raise RuntimeError(f"已有自定义 {existing_js}，请手动把 {TRANSFORM_ID} 合并进去")
        target = existing_js
    else:
        target = target_dir / "hex.config.ts"
    backup = None
    if target.exists():
        current = target.read_text(encoding="utf-8", errors="replace")
        if MARKER not in current:
            backup = target.with_name(target.name + ".bak")
            shutil.copy2(target, backup)
    target.write_text(build_config_text(url), encoding="utf-8")
    return {"config": str(target), "backup": str(backup) if backup else None}


def enable_transform_in_mode(mode: dict, transform_id: str = TRANSFORM_ID) -> dict:
    """返回把 transform_id 加入默认 Output 步骤后的 mode 副本（保留其余设置）。"""
    updated = copy.deepcopy(mode)
    steps = list(updated.get("transformations") or [])
    if transform_id not in steps:
        steps.append(transform_id)
    updated["transformations"] = steps
    return updated


def _hex_cli() -> str:
    found = shutil.which("hex")
    if found:
        return found
    candidate = Path(os.environ.get("APPDATA", "")) / "hex" / "bin" / "hex.com"
    if candidate.exists():
        return str(candidate)
    raise RuntimeError("找不到 Hex CLI：请确认已安装 Hex 并加入 PATH")


def enable_in_hex(cli: str | None = None) -> dict:
    """通过 Hex CLI 读取并更新默认 Output 模式。"""
    executable = cli or _hex_cli()
    env = os.environ.copy()
    env.setdefault("PYTHONIOENCODING", "utf-8")
    get_proc = subprocess.run(
        [executable, "settings", "get", "dictation_processing.default_mode", "--json"],
        capture_output=True, text=True, encoding="utf-8", errors="replace", env=env, timeout=20,
    )
    if get_proc.returncode != 0:
        raise RuntimeError(f"读取 Hex 设置失败：{get_proc.stderr or get_proc.stdout}")
    payload = json.loads(get_proc.stdout)
    rows = payload.get("settings") or []
    if not rows:
        raise RuntimeError("Hex 未返回 dictation_processing.default_mode")
    mode = rows[0].get("value") or {}
    updated = enable_transform_in_mode(mode)
    if updated == mode:
        return {"changed": False, "transformations": updated["transformations"]}
    set_proc = subprocess.run(
        [executable, "settings", "set", "dictation_processing.default_mode", json.dumps(updated, ensure_ascii=False), "--json"],
        capture_output=True, text=True, encoding="utf-8", errors="replace", env=env, timeout=20,
    )
    if set_proc.returncode != 0:
        raise RuntimeError(f"写入 Hex 设置失败：{set_proc.stderr or set_proc.stdout}")
    return {"changed": True, "transformations": updated["transformations"]}


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(prog="skydive-hex", description="把 Hex 听写接入 Sky Dive Sidecar")
    sub = parser.add_subparsers(dest="command", required=True)
    install = sub.add_parser("install", help="写入 Hex 自定义输出步骤并启用（默认模式）")
    install.add_argument("--url", default=DEFAULT_URL, help="Sidecar transcript 地址")
    install.add_argument("--config-dir", default=None, help="Hex 配置目录（默认 ~/.config/hex）")
    install.add_argument("--no-enable", action="store_true", help="只写配置，不改 Hex 设置")
    args = parser.parse_args(argv)

    result = install_config(Path(args.config_dir) if args.config_dir else None, args.url)
    print(f"已写入 Hex 配置：{result['config']}")
    if result["backup"]:
        print(f"原配置已备份到：{result['backup']}")
    if not args.no_enable:
        enabled = enable_in_hex()
        print(f"已启用 Output 步骤：{', '.join(enabled['transformations'])}（变更：{enabled['changed']}）")
    print("首次使用请在 Hex 的 Output 面板点击一次“允许”授权本地 fetch。")


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:  # pragma: no cover - CLI 错误出口
        print(f"错误：{exc}", file=sys.stderr)
        raise SystemExit(1)
