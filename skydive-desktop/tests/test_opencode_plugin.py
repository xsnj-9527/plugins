# -*- coding: utf-8 -*-
"""OpenCode 插件托管文件的结构检查。"""

from __future__ import annotations

import shutil
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PLUGIN = ROOT / "opencode-plugin"


def test_manifest_and_files():
    toml = (PLUGIN / "plugin.toml").read_text(encoding="utf-8")
    assert 'id = "skydive"' in toml
    assert 'entry = "init.js"' in toml
    assert 'app = "app.js"' in toml
    assert 'capabilities = ["process", "network"]' in toml
    assert (PLUGIN / "init.js").is_file()
    assert (PLUGIN / "app.js").is_file()
    assert (PLUGIN / "index.ts").is_file()


def test_app_manages_sidecar_and_bubble():
    app = (PLUGIN / "app.js").read_text(encoding="utf-8")
    assert '"skydive_mcp.sidecar"' in app
    assert '"skydive_mcp.bubble"' in app
    assert '"--hex-input"' in app
    assert 'Contracts.Provide("skydive.control"' in app
    assert "Process.Spawn" in app
    assert "Disposing" in app


def test_window_shows_status_and_toggle():
    init = (PLUGIN / "init.js").read_text(encoding="utf-8")
    assert "AddComposerPill" in init
    assert "AddCommand" in init
    assert "Sky Dive · " in init
    assert 'run: () => call("toggle")' in init
    assert 'slash: { name: "skydive" }' in init


def test_js_syntax_when_node_available():
    node = shutil.which("node")
    if not node:
        return
    for name in ("app.js", "init.js"):
        proc = subprocess.run([node, "--check", str(PLUGIN / name)], capture_output=True, text=True, encoding="utf-8", errors="replace")
        assert proc.returncode == 0, proc.stderr
