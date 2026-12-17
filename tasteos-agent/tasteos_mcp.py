"""Offline TasteOS rules and newline-framed stdio MCP. Python 3.10+, no packages."""
import argparse
import json
import re
import sys

VERSION = "0.1.0"
PROTOCOLS = ("2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05")
MEDIA = {"image": "静帧", "poster": "海报", "web": "网页", "video": "视频"}
SOURCES = {"project": 0, "same_medium": 1, "cross_medium": 2, "reference": 3}
FIELD = {"type": "string", "minLength": 1, "maxLength": 1200}
PRIVATE = {
    "可能包含本地路径": r"(?i)(?:\b[a-z]:[\\/]|\\\\\S+\\|file://|/(?:home|Users|mnt|workspace|private|tmp)/|%(?:appdata|userprofile|localappdata)%|(?:\$HOME|~)[\\/])",
    "可能包含凭据": r"(?i)(?:\bsk-[\w-]{12,}|\bgh[pousr]_[\w]{12,}|\bgithub_pat_[\w]{12,}|AIza[\w-]{20,}|bearer\s+\S+|-----BEGIN [A-Z ]*PRIVATE KEY-----|\b(?:api[_ -]?key|password|access[_ -]?token)\s*[:=]\s*\S+)",
    "可能包含联系信息": r"(?i)\b[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}\b",
    "包含链接、原图或嵌入数据，请改用不含链接的文字摘要": r"(?i)(?:https?\s*://|data:[a-z]+/|!\[|<img\b|<iframe\b)",
}

def obj(properties, required):
    return {"type": "object", "properties": properties, "required": required,
            "additionalProperties": False}

def arr(items, max_items=24):
    return {"type": "array", "items": items, "maxItems": max_items}

def enum(*values):
    return {"type": "string", "enum": list(values)}

RULE = obj({"axis": FIELD, "direction": FIELD, "source": enum(*SOURCES)}, ["axis", "direction", "source"])
SHOT = obj(dict.fromkeys(("time", "camera", "subject", "edit", "check"), FIELD),
           ["time", "camera", "subject", "edit", "check"])
CHECK = obj({"rule": FIELD, "verdict": enum("match", "deviation", "changed", "unknown"),
             "evidence": {"type": "string", "maxLength": 1200}, "action": {"type": "string", "maxLength": 1200}},
            ["rule", "verdict"])
SCHEMAS = {
    "tasteos_inspect": obj({"kind": enum("design", "revision"), "markdown": {"type": "string", "minLength": 1, "maxLength": 24000}},
                           ["kind", "markdown"]),
    "tasteos_design": obj({"title": FIELD, "medium": enum(*MEDIA), "goal": FIELD,
                            "rules": arr(RULE), "avoid": arr(FIELD), "acceptance": arr(FIELD), "shots": arr(SHOT, 12)},
                           ["title", "medium", "goal", "rules", "acceptance"]),
    "tasteos_revision": obj({"checks": arr(CHECK)}, ["checks"]),
}
TOOL_LIST = [
    {"name": k, "description": d, "inputSchema": SCHEMAS[k],
     "annotations": {"readOnlyHint": True, "openWorldHint": False}}
    for k, d in (
        ("tasteos_inspect", "Check pasted TasteOS DESIGN.md/REVISION.md for sharing risks and unresolved choices; never echoes input."),
        ("tasteos_design", "Create a scoped DESIGN.md from explicit rules and observable acceptance criteria. Video requires timecoded beats."),
        ("tasteos_revision", "Create REVISION.md only from evidenced deviations or explicit changed choices with concrete actions."),
    )
]

class Invalid(ValueError):
    pass

def validate(value, spec):
    t = spec["type"]
    if t == "object":
        if not isinstance(value, dict) or not set(spec["required"]) <= value.keys() or value.keys() - spec["properties"].keys():
            raise Invalid("对象缺少必填字段或含未知字段；请按工具 schema 输入。")
        for k, v in value.items():
            validate(v, spec["properties"][k])
    if t == "array":
        if not isinstance(value, list) or len(value) > spec["maxItems"]:
            raise Invalid("列表格式或长度无效。")
        for v in value:
            validate(v, spec["items"])
    if t == "string":
        if not isinstance(value, str) or len(value) > spec.get("maxLength", 24000) or len(value.strip()) < spec.get("minLength", 0) or ("enum" in spec and value not in spec["enum"]):
            raise Invalid("文本长度、类型或枚举值无效。")

def strings(x):
    if isinstance(x, str):
        yield x
    elif isinstance(x, (dict, list)):
        for v in (x.values() if isinstance(x, dict) else x):
            yield from strings(v)

def check_private(x):
    joined = "\n".join(strings(x))
    return [issue for issue, rx in PRIVATE.items() if re.search(rx, joined)]

def line(value):
    return " ".join(value.split())

def bullets(items, fallback):
    return ["- " + item for item in (items or [fallback])]

def design(a):
    if not a["acceptance"]:
        raise Invalid("至少给出一条可验证的验收条件。")
    shots = a.get("shots", [])
    if (a["medium"] == "video") != bool(shots):
        raise Invalid("视频必须给出带时间范围的镜头/节拍；其他媒介不要提供 shots。")
    grouped = {}
    for r in a["rules"]:
        grouped.setdefault(line(r["axis"]).casefold(), []).append(r)
    chosen, conflicts, hypotheses = [], [], []
    for axis, rules in grouped.items():
        ordered = sorted(rules, key=lambda r: SOURCES[r["source"]])
        first = ordered[0]
        top = [r for r in ordered if r["source"] == first["source"]]
        texts = list(dict.fromkeys(line(r["direction"]) for r in top))
        axis = line(first["axis"])
        if len(texts) > 1:
            conflicts.append(f"{axis}（同级，请确认或拆分适用区域）：{' / '.join(texts)}")
            continue
        term = f"{axis}：{texts[0]}"
        if SOURCES[first["source"]] < 2:
            chosen.append(term)
        else:
            hypotheses.append(term + ("（跨媒介，待验证）" if first["source"] == "cross_medium" else "（参考卡建议，待验证）"))
        lower = list(dict.fromkeys(line(r["direction"]) for r in ordered[len(top):] if line(r["direction"]) != texts[0]))
        if lower:
            conflicts.append(f"{axis}（低优先级备选，未采用）：{' / '.join(lower)}")
    sections = [
        f"# {line(a['title'])}\n",
        "## 项目目标", f"- 媒介：{MEDIA[a['medium']]}", f"- 目的：{line(a['goal'])}\n",
        "## 已确认视觉规则", *bullets(chosen, "未提供确认偏好，不推定长期审美。"), "",
        "## 待验证方向", *bullets(hypotheses, "无。"), "",
        "## 冲突与取舍", *bullets(conflicts, "未录入冲突。"), "",
        "## 避免项", *bullets([line(i) for i in a.get("avoid", [])], "无明确限制。"), "",
        "## 验收条件", *bullets([line(i) for i in a["acceptance"]], ""), "",
    ]
    if shots:
        sections += ["## 镜头与节拍"]
        for s in shots:
            sections += [f"- {line(s['time'])}｜运镜：{line(s['camera'])}｜主体：{line(s['subject'])}｜停留/切点：{line(s['edit'])}｜回放验收：{line(s['check'])}"]
    return "\n".join(sections).rstrip() + "\n"

def revision(a):
    selected = [c for c in a["checks"] if c["verdict"] in ("deviation", "changed")
                and c.get("evidence", "").strip() and c.get("action", "").strip()]
    if not selected:
        raise Invalid("没有同时具备依据和明确动作的偏差或新决定。")
    sections = ["# TasteOS · 成品修改单", "仅改下面列出的项目，保留其余设计；不修改长期偏好。"]
    for i, c in enumerate(selected, 1):
        category = "修正偏差" if c["verdict"] == "deviation" else "按本项目的新决定调整"
        sections.append(f"## {i}. {category}\n- 原验收项：{line(c['rule'])}\n- 画面依据或新决定：{line(c['evidence'])}\n- 需要修改：{line(c['action'])}")
    return "\n\n".join(sections) + "\n"

def run(name, args):
    if name not in SCHEMAS:
        raise Invalid("未知 TasteOS 工具。")
    validate(args, SCHEMAS[name])
    issues = check_private(args)
    if issues:
        raise Invalid("分享检查未通过：" + "；".join(issues) + "。原文未回显。")
    if name == "tasteos_design":
        return design(args)
    if name == "tasteos_revision":
        return revision(args)
    m = args["markdown"]
    if args["kind"] == "design":
        if not re.search(r"(?m)^##\s+验收条件\s*$", m):
            raise Invalid("缺少“## 验收条件”标题，无法按桌面简报复盘。")
        remaining = bool(re.search(r"\[待裁决|同级，请确认", m))
        status = "还有待裁决项，先确认再将简报定稿。" if remaining else "未识别到 TasteOS 待裁决标记。"
    else:
        if "# TasteOS · 成品修改单" not in m or "需要修改：" not in m:
            raise Invalid("未识别到 TasteOS 修改单标题或具体修改项。")
        status = "已识别修改单。"
    return status + " 未命中常见敏感模式；分享前仍需人工核对。"

def rpc(message):
    if not isinstance(message, dict) or message.get("jsonrpc") != "2.0" or not isinstance(message.get("method"), str):
        return {"jsonrpc": "2.0", "id": None, "error": {"code": -32600, "message": "Invalid Request"}}
    if "id" not in message:
        return None
    req_id, method, p = message["id"], message["method"], message.get("params", {})
    base = {"jsonrpc": "2.0", "id": req_id}
    if not isinstance(p, dict):
        return base | {"error": {"code": -32602, "message": "Invalid params"}}
    if method == "initialize":
        requested = p.get("protocolVersion")
        result = {"protocolVersion": requested if requested in PROTOCOLS else PROTOCOLS[0],
                  "capabilities": {"tools": {}}, "serverInfo": {"name": "tasteos", "version": VERSION}}
    elif method == "ping":
        result = {}
    elif method == "tools/list":
        result = {"tools": TOOL_LIST}
    elif method == "tools/call":
        try:
            content = run(p.get("name") if isinstance(p.get("name"), str) else "", p.get("arguments", {}))
            result = {"content": [{"type": "text", "text": content}]}
        except Invalid as e:
            result = {"content": [{"type": "text", "text": str(e)}], "isError": True}
    else:
        return base | {"error": {"code": -32601, "message": "Method not found"}}
    return base | {"result": result}

def main():
    for stream in (sys.stdin, sys.stdout, sys.stderr):
        stream.reconfigure(encoding="utf-8")
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("mode", nargs="?", default="mcp", choices=["mcp", "design", "revision", "inspect"])
    a = p.parse_args()
    if a.mode != "mcp":
        try:
            print(run("tasteos_" + a.mode, json.load(sys.stdin)), end="")
        except (Invalid, ValueError, UnicodeError) as e:
            print(str(e), file=sys.stderr)
            return 2
        return 0
    # Use binary readline so malformed UTF-8 is handled per-message.
    while buf := sys.stdin.buffer.readline(256_001):
        if len(buf) > 256_000:
            while not buf.endswith(b"\n") and (buf := sys.stdin.buffer.readline(256_001)):
                pass
            response = {"jsonrpc": "2.0", "id": None, "error": {"code": -32700, "message": "Message too large"}}
        else:
            try:
                response = rpc(json.loads(buf.decode("utf-8")))
            except (ValueError, UnicodeError, RecursionError):
                response = {"jsonrpc": "2.0", "id": None, "error": {"code": -32700, "message": "Parse error"}}
        if response is not None:
            print(json.dumps(response, ensure_ascii=False), flush=True)
    return 0

if __name__ == "__main__":
    raise SystemExit(main())
