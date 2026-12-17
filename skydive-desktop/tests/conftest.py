
from __future__ import annotations

import os
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))
os.environ.setdefault("SKYDIVE_MOCK", "1")
os.environ.setdefault("SKYDIVE_SAFETY_RULES", str(ROOT / "config" / "safety_rules.zh-CN.json"))


@pytest.fixture
def rules():
    from skydive_mcp.config import load_safety_rules
    return load_safety_rules()


@pytest.fixture
def guard(rules):
    from skydive_mcp.safety import SafetyGuard
    return SafetyGuard(rules, ttl_seconds=120, failsafe_enabled=True)


@pytest.fixture
def backend():
    from skydive_mcp.backends.mock import MockBackend
    return MockBackend()
