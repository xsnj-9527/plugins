"""配置与中文安全规则加载。"""

from __future__ import annotations

import json
import os
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any


def package_root() -> Path:
    return Path(__file__).resolve().parent.parent.parent


def default_rules_path() -> Path:
    env = os.environ.get("SKYDIVE_SAFETY_RULES")
    if env:
        return Path(env)
    return package_root() / "config" / "safety_rules.zh-CN.json"


@dataclass
class AppConfig:
    """运行时配置。"""

    highlight_before_action: bool = True
    highlight_duration_ms: int = 350
    confirmation_ttl_seconds: int = 120
    failsafe_enabled: bool = True
    default_annotation_color: str = "#C45C26"  # 陶土红
    max_screenshot_width: int = 1280
    max_screenshot_height: int = 720
    screenshot_format: str = "jpeg"
    screenshot_quality: int = 80
    ui_cache_ttl_ms: int = 1500
    safety_rules_path: Path = field(default_factory=default_rules_path)
    mock_mode: bool = False

    @classmethod
    def from_env(cls) -> "AppConfig":
        def _bool(name: str, default: bool) -> bool:
            v = os.environ.get(name)
            if v is None:
                return default
            return v.strip().lower() in {"1", "true", "yes", "on"}

        def _int(name: str, default: int) -> int:
            v = os.environ.get(name)
            return int(v) if v else default

        return cls(
            highlight_before_action=_bool("SKYDIVE_HIGHLIGHT_BEFORE_ACTION", True),
            highlight_duration_ms=_int("SKYDIVE_HIGHLIGHT_MS", 350),
            confirmation_ttl_seconds=_int("SKYDIVE_CONFIRM_TTL", 120),
            failsafe_enabled=_bool("SKYDIVE_FAILSAFE", True),
            default_annotation_color=os.environ.get(
                "SKYDIVE_ANNOTATION_COLOR", "#C45C26"
            ),
            max_screenshot_width=_int("SKYDIVE_MAX_SHOT_W", 1280),
            max_screenshot_height=_int("SKYDIVE_MAX_SHOT_H", 720),
            screenshot_format=os.environ.get("SKYDIVE_IMAGE_FORMAT", "jpeg"),
            screenshot_quality=_int("SKYDIVE_IMAGE_QUALITY", 80),
            ui_cache_ttl_ms=_int("SKYDIVE_UI_CACHE_MS", 1500),
            safety_rules_path=default_rules_path(),
            mock_mode=_bool("SKYDIVE_MOCK", False),
        )


def load_safety_rules(path: Path | None = None) -> dict[str, Any]:
    p = path or default_rules_path()
    if not p.exists():
        raise FileNotFoundError(f"找不到安全规则文件：{p}")
    data = json.loads(p.read_text(encoding="utf-8"))
    if not isinstance(data, dict):
        raise ValueError("安全规则文件根节点必须是对象")
    return data
