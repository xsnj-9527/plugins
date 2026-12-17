"""P2 回归脚本冒烟：Mock 后端跑完 13 个任务。"""

from __future__ import annotations

import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def test_regression_script_passes():
    env = dict(__import__("os").environ)
    env["PYTHONIOENCODING"] = "utf-8"
    proc = subprocess.run(
        [sys.executable, str(ROOT / "scripts" / "regression.py")],
        cwd=str(ROOT), env=env, capture_output=True, timeout=120,
    )
    out = proc.stdout.decode("utf-8", errors="replace") + proc.stderr.decode("utf-8", errors="replace")
    assert proc.returncode == 0, out
    assert "通过 13/13" in out, out
