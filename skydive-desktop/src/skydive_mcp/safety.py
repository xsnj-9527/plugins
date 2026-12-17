"""确定性安全守卫：风险分级、硬拦截、一次性 confirmation_token。"""

from __future__ import annotations

import hashlib
import hmac
import secrets
import time
from dataclasses import dataclass, field
from enum import Enum
from typing import Any
import re


class RiskLevel(str, Enum):
    SAFE = "safe"
    CAUTION = "caution"
    HIGH = "high"
    CRITICAL = "critical"

    @property
    def rank(self) -> int:
        return {
            RiskLevel.SAFE: 0,
            RiskLevel.CAUTION: 1,
            RiskLevel.HIGH: 2,
            RiskLevel.CRITICAL: 3,
        }[self]


LEVEL_MAP = {
    "safe": RiskLevel.SAFE,
    "caution": RiskLevel.CAUTION,
    "high": RiskLevel.HIGH,
    "critical": RiskLevel.CRITICAL,
    "安全": RiskLevel.SAFE,
    "注意": RiskLevel.CAUTION,
    "高危": RiskLevel.HIGH,
    "严重": RiskLevel.CRITICAL,
}


@dataclass
class SafetyDecision:
    allowed: bool
    level: RiskLevel
    reasons: list[str] = field(default_factory=list)
    confirmation_token: str | None = None
    token_expires_at: float | None = None
    tool_name: str = ""
    params_digest: str = ""
    message_zh: str = ""

    def to_dict(self) -> dict[str, Any]:
        return {
            "允许执行": self.allowed,
            "风险级别": self.level.value,
            "原因": self.reasons,
            "confirmation_token": self.confirmation_token,
            "token过期时间戳": self.token_expires_at,
            "工具名": self.tool_name,
            "参数摘要": self.params_digest,
            "说明": self.message_zh,
        }


@dataclass
class _TokenRecord:
    token: str
    tool_name: str
    params_digest: str
    expires_at: float
    used: bool = False


class SafetyGuard:
    """内置确定性安全守卫。"""

    def __init__(
        self,
        rules: dict[str, Any],
        *,
        ttl_seconds: int = 120,
        failsafe_enabled: bool = True,
        secret: bytes | None = None,
    ) -> None:
        self.rules = rules
        self.ttl_seconds = int(
            rules.get("默认确认有效期秒", ttl_seconds) or ttl_seconds
        )
        self.failsafe_enabled = failsafe_enabled
        self._secret = secret or secrets.token_bytes(32)
        self._tokens: dict[str, _TokenRecord] = {}
        self._emergency_stop = False

    def trigger_emergency_stop(self) -> None:
        if self.failsafe_enabled:
            self._emergency_stop = True

    def clear_emergency_stop(self) -> None:
        self._emergency_stop = False

    @property
    def emergency_stopped(self) -> bool:
        return self._emergency_stop

    @staticmethod
    def params_digest(tool_name: str, params: dict[str, Any]) -> str:
        # 排除 confirmation_token 本身
        payload = {k: params[k] for k in sorted(params) if k != "confirmation_token"}
        raw = f"{tool_name}|{payload!r}".encode("utf-8")
        return hashlib.sha256(raw).hexdigest()[:24]

    def _normalize_keys(self, keys: list[str] | str) -> list[str]:
        if isinstance(keys, str):
            parts = re.split(r"[+\s]+", keys.strip())
        else:
            parts = list(keys)
        return [p.strip().lower() for p in parts if p and p.strip()]

    def _issue_token(self, tool_name: str, digest: str) -> tuple[str, float]:
        expires = time.time() + self.ttl_seconds
        nonce = secrets.token_urlsafe(16)
        msg = f"{tool_name}:{digest}:{int(expires)}:{nonce}".encode()
        sig = hmac.new(self._secret, msg, hashlib.sha256).hexdigest()[:20]
        token = f"skd_{nonce}_{sig}"
        self._tokens[token] = _TokenRecord(
            token=token,
            tool_name=tool_name,
            params_digest=digest,
            expires_at=expires,
        )
        return token, expires

    def consume_token(
        self, token: str | None, tool_name: str, params: dict[str, Any]
    ) -> tuple[bool, str]:
        if not token:
            return False, "未提供 confirmation_token"
        rec = self._tokens.get(token)
        if rec is None:
            return False, "confirmation_token 无效或不存在"
        if rec.used:
            return False, "confirmation_token 已使用（一次性，用过即作废）"
        if time.time() > rec.expires_at:
            return False, "confirmation_token 已过期，请重新请求确认"
        digest = self.params_digest(tool_name, params)
        if rec.tool_name != tool_name or rec.params_digest != digest:
            return False, "confirmation_token 与当前工具/参数不匹配（疑似篡改）"
        rec.used = True
        return True, "确认通过"

    def evaluate(
        self,
        tool_name: str,
        params: dict[str, Any],
        *,
        active_window_title: str | None = None,
        control_name: str | None = None,
    ) -> SafetyDecision:
        if self._emergency_stop:
            return SafetyDecision(
                allowed=False,
                level=RiskLevel.CRITICAL,
                reasons=["紧急停止已触发（failsafe）"],
                tool_name=tool_name,
                message_zh="紧急停止已开启，拒绝一切操控。请人工确认后清除 failsafe。",
            )

        reasons: list[str] = []
        level = RiskLevel.SAFE

        def raise_to(lv: RiskLevel, reason: str) -> None:
            nonlocal level
            reasons.append(reason)
            if lv.rank > level.rank:
                level = lv

        # 默认工具级别
        defaults = self.rules.get("敏感工具默认级别") or {}
        if tool_name in defaults:
            raise_to(
                LEVEL_MAP.get(str(defaults[tool_name]), RiskLevel.CAUTION),
                f"工具 {tool_name} 属于敏感操作类别",
            )

        # 快捷键
        keys = params.get("keys") or params.get("组合键")
        if keys:
            norm = self._normalize_keys(keys)
            for rule in self.rules.get("高危快捷键") or []:
                rule_keys = self._normalize_keys(rule.get("组合") or [])
                if rule_keys and sorted(rule_keys) == sorted(norm):
                    raise_to(
                        LEVEL_MAP.get(rule.get("级别", "high"), RiskLevel.HIGH),
                        rule.get("原因") or f"高危快捷键 {'+'.join(rule_keys)}",
                    )

        # 输入文本
        text = params.get("text") or params.get("文本") or ""
        if isinstance(text, str) and text:
            for rule in self.rules.get("敏感输入文本") or []:
                pat = rule.get("模式")
                if pat and re.search(pat, text):
                    raise_to(
                        LEVEL_MAP.get(rule.get("级别", "high"), RiskLevel.HIGH),
                        rule.get("原因") or f"敏感输入匹配：{pat}",
                    )

        # 窗口标题
        title = active_window_title or params.get("window_title") or ""
        if title:
            for rule in self.rules.get("敏感窗口标题关键词") or []:
                kw = rule.get("关键词") or ""
                if kw and kw.lower() in str(title).lower():
                    raise_to(
                        LEVEL_MAP.get(rule.get("级别", "high"), RiskLevel.HIGH),
                        f"{rule.get('原因') or '敏感窗口'}（窗口含「{kw}」）",
                    )

        # 控件名
        cname = control_name or params.get("name") or params.get("控件名") or ""
        if cname:
            for rule in self.rules.get("按钮/控件敏感名") or []:
                kw = rule.get("关键词") or ""
                if kw and kw.lower() in str(cname).lower():
                    raise_to(
                        LEVEL_MAP.get(rule.get("级别", "high"), RiskLevel.HIGH),
                        f"敏感控件「{cname}」匹配关键词「{kw}」",
                    )

        digest = self.params_digest(tool_name, params)
        token_in = params.get("confirmation_token")

        # caution 及以下：允许直接执行
        if level.rank < RiskLevel.HIGH.rank:
            return SafetyDecision(
                allowed=True,
                level=level,
                reasons=reasons or ["未命中高危规则"],
                tool_name=tool_name,
                params_digest=digest,
                message_zh="可以执行" if level == RiskLevel.SAFE else "注意：存在一定风险，但未达硬拦截阈值",
            )

        # high/critical：需要 token
        ok, msg = self.consume_token(token_in, tool_name, params)
        if ok:
            return SafetyDecision(
                allowed=True,
                level=level,
                reasons=reasons + [msg],
                tool_name=tool_name,
                params_digest=digest,
                message_zh="用户已确认，允许执行本次高危操作",
            )

        token, expires = self._issue_token(tool_name, digest)
        detail = "；".join(reasons) if reasons else "命中高危规则"
        return SafetyDecision(
            allowed=False,
            level=level,
            reasons=reasons + ([msg] if token_in else []),
            confirmation_token=token,
            token_expires_at=expires,
            tool_name=tool_name,
            params_digest=digest,
            message_zh=(
                f"已拦截高危操作：{detail}。"
                f"请先向用户说明具体风险与目标并征得明确同意，"
                f"再携带 confirmation_token 重新调用本工具（{self.ttl_seconds} 秒内有效，一次性）。"
                f" 当前 token：{token}"
            ),
        )
