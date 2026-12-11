#!/usr/bin/env python3
"""Build taste-atlas library index from card frontmatter.

Cards in library/cards/ are the single source of truth. This script:
  1. validates every card's frontmatter (id = filename, kind/status legal,
     creators/forms ids have entity pages, single-sample cards are low
     confidence, superseded-by targets exist);
  2. regenerates library/INDEX.md (by creator / by form / two-axis matrix /
     taste clusters / all cards);
  3. refills the generated section of each entity page in library/creators/
     and library/forms/ (between the BEGIN/END GENERATED markers).

Entity pages are never hand-maintained lists; classification errors fail
here, before commit, instead of being found by browsing directories.

Stdlib only. Frontmatter is a deliberately small YAML subset: `key: value`,
inline lists `[a, b]`, inline dicts `{ k: v, ... }`, ints and dates as text.

Usage: build_index.py [--check]   (--check validates without writing)
Exit code 1 with one line per problem if validation fails.
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LIB = ROOT / "library"
KINDS = {"creator", "form", "intersection", "taste-cluster"}
CONFIDENCE = {"low", "medium", "high"}
SOURCES = {"google-arts", "cosmos", "squint", "manual"}
BEGIN = "<!-- BEGIN GENERATED: cards (build_index.py, do not edit) -->"
END = "<!-- END GENERATED: cards -->"
REQUIRED = ["id", "title", "kind", "creators", "forms", "sources",
            "evidence", "confidence", "status", "updated"]


def parse_value(raw):
    raw = raw.strip()
    if raw.startswith("[") and raw.endswith("]"):
        inner = raw[1:-1].strip()
        return [x.strip().strip("'\"") for x in inner.split(",")] if inner else []
    if raw.startswith("{") and raw.endswith("}"):
        out = {}
        for part in raw[1:-1].split(","):
            if ":" in part:
                k, v = part.split(":", 1)
                out[k.strip()] = parse_value(v)
        return out
    if re.fullmatch(r"-?\d+", raw):
        return int(raw)
    return raw.strip("'\"")


def read_frontmatter(path):
    text = path.read_text(encoding="utf-8")
    m = re.match(r"^---\n(.*?)\n---\n", text, re.S)
    if not m:
        return None, text
    fm = {}
    for line in m.group(1).splitlines():
        line = line.split(" #", 1)[0].rstrip()
        if not line.strip() or ":" not in line:
            continue
        k, v = line.split(":", 1)
        fm[k.strip()] = parse_value(v)
    return fm, text


def load_entities(sub):
    entities = {}
    for p in sorted((LIB / sub).glob("*.md")):
        fm, _ = read_frontmatter(p)
        entities[p.stem] = {"path": p, "fm": fm or {}}
    return entities


def main():
    check_only = "--check" in sys.argv[1:]
    errors = []
    creators = load_entities("creators")
    forms = load_entities("forms")
    for axis, ents in (("creators", creators), ("forms", forms)):
        for eid, e in ents.items():
            if e["fm"].get("id") != eid:
                errors.append(f"{axis}/{eid}.md: frontmatter id != filename")
            if not e["fm"].get("title"):
                errors.append(f"{axis}/{eid}.md: missing title")

    cards = []
    for p in sorted((LIB / "cards").glob("*.md")):
        fm, _ = read_frontmatter(p)
        if fm is None:
            errors.append(f"cards/{p.name}: no frontmatter")
            continue
        for k in REQUIRED:
            if k not in fm:
                errors.append(f"cards/{p.name}: missing '{k}'")
        if fm.get("id") != p.stem:
            errors.append(f"cards/{p.name}: id '{fm.get('id')}' != filename")
        if fm.get("kind") not in KINDS:
            errors.append(f"cards/{p.name}: kind '{fm.get('kind')}' not in {sorted(KINDS)}")
        if fm.get("confidence") not in CONFIDENCE:
            errors.append(f"cards/{p.name}: confidence '{fm.get('confidence')}' illegal")
        status = str(fm.get("status", ""))
        if status not in ("draft", "active") and not status.startswith("superseded-by:"):
            errors.append(f"cards/{p.name}: status '{status}' illegal")
        for c in fm.get("creators") or []:
            if c not in creators:
                errors.append(f"cards/{p.name}: creator '{c}' has no entity page")
        for f in fm.get("forms") or []:
            if f not in forms:
                errors.append(f"cards/{p.name}: form '{f}' has no entity page")
        for s in fm.get("sources") or []:
            if s not in SOURCES:
                errors.append(f"cards/{p.name}: source '{s}' not in {sorted(SOURCES)}")
        ev = fm.get("evidence") or {}
        if isinstance(ev, dict) and ev.get("sampled") == 1 and fm.get("confidence") != "low":
            errors.append(f"cards/{p.name}: single-sample card must be confidence: low")
        if fm.get("kind") in ("creator", "intersection") and not fm.get("creators"):
            errors.append(f"cards/{p.name}: kind {fm['kind']} needs at least one creator")
        if fm.get("kind") == "intersection" and not fm.get("forms"):
            errors.append(f"cards/{p.name}: intersection needs at least one form")
        cards.append(fm)

    ids = {c["id"] for c in cards if "id" in c}
    for c in cards:
        status = str(c.get("status", ""))
        if status.startswith("superseded-by:") and status.split(":", 1)[1] not in ids:
            errors.append(f"cards/{c['id']}.md: superseded-by target missing")

    if errors:
        print(f"build_index: {len(errors)} problem(s)")
        for e in errors:
            print("  -", e)
        return 1
    if check_only:
        print(f"build_index --check: OK ({len(cards)} cards, "
              f"{len(creators)} creators, {len(forms)} forms)")
        return 0

    def link(c, prefix="cards/"):
        return f"[{c['title']}]({prefix}{c['id']}.md)"

    def card_line(c, prefix="cards/"):
        ev = c.get("evidence") or {}
        return (f"- {link(c, prefix)} — `{c['id']}` · {c['kind']} · "
                f"{c['status']} · confidence {c['confidence']} · "
                f"取证 {ev.get('sampled', '?')}/{ev.get('works', '?')} 件"
                f"（{ev.get('as_of', '?')}）")

    out = ["# 品味图谱索引（INDEX）", "",
           "> 由 `scripts/build_index.py` 从 `cards/` 的 frontmatter 生成，不要手改。",
           "> 卡片是唯一事实源；创作者与形式是双轴坐标，品味簇可以只有一个轴有值。", "",
           "## 按创作者", ""]
    if creators:
        for eid, e in creators.items():
            out.append(f"### [{e['fm']['title']}](creators/{eid}.md)（`{eid}`）")
            mine = [c for c in cards if eid in (c.get("creators") or [])]
            out += [card_line(c) for c in mine] or ["- （暂无卡片）"]
            out.append("")
    else:
        out += ["（暂无创作者实体）", ""]

    out += ["## 按形式", ""]
    for eid, e in forms.items():
        out.append(f"### [{e['fm']['title']}](forms/{eid}.md)（`{eid}`）")
        mine = [c for c in cards if eid in (c.get("forms") or [])]
        out += [card_line(c) for c in mine] or ["- （暂无卡片）"]
        out.append("")

    out += ["## 品味簇（由好恶定义，不是「还没分类好」）", ""]
    clusters = [c for c in cards if c["kind"] == "taste-cluster"]
    out += [card_line(c) for c in clusters] or ["- （暂无）"]
    out.append("")

    out += ["## 双轴矩阵（创作者 × 形式）", ""]
    if creators and forms:
        fids = list(forms)
        out.append("| 创作者 \\ 形式 | " + " | ".join(forms[f]["fm"]["title"] for f in fids) + " |")
        out.append("|---|" + "---|" * len(fids))
        for eid, e in creators.items():
            cells = []
            for f in fids:
                hit = [c for c in cards if eid in (c.get("creators") or [])
                       and f in (c.get("forms") or [])]
                cells.append("<br>".join(link(c) for c in hit) if hit else "·")
            out.append(f"| [{e['fm']['title']}](creators/{eid}.md) | " + " | ".join(cells) + " |")
        out += ["", "空格（·）就是图谱的空白：收藏里还没有这个交集，或还没学。默认不建 "
                "intersection 卡——先用创作者卡 + 形式卡叠加，叠加实测翻车且原因可写成参数时才建。"]
    else:
        out.append("（创作者或形式实体为空，矩阵暂略）")

    out += ["", "## 全部卡片", "",
            "| 卡 | kind | 创作者 | 形式 | 来源 | 状态 | 更新 |",
            "|---|---|---|---|---|---|---|"]
    for c in cards:
        out.append(f"| {link(c)} | {c['kind']} | {', '.join(c.get('creators') or []) or '—'} "
                   f"| {', '.join(c.get('forms') or []) or '—'} "
                   f"| {', '.join(c.get('sources') or [])} | {c['status']} | {c['updated']} |")
    out += ["", f"共 {len(cards)} 张卡 · {len(creators)} 位创作者 · {len(forms)} 种形式。"
            "范例卡在 `examples/`，不进索引、不是风格库。", ""]
    (LIB / "INDEX.md").write_text("\n".join(out), encoding="utf-8")

    refilled = 0
    for axis, ents, key in (("creators", creators, "creators"), ("forms", forms, "forms")):
        for eid, e in ents.items():
            mine = [c for c in cards if eid in (c.get(key) or [])]
            section = "\n".join([BEGIN, "", "## 旗下卡片（生成区）", ""]
                                + ([card_line(c, "../cards/") for c in mine] or ["- （暂无卡片）"])
                                + ["", END])
            text = e["path"].read_text(encoding="utf-8")
            if BEGIN in text and END in text:
                text = re.sub(re.escape(BEGIN) + r".*?" + re.escape(END),
                              lambda _: section, text, flags=re.S)
            else:
                text = text.rstrip("\n") + "\n\n" + section + "\n"
            e["path"].write_text(text, encoding="utf-8")
            refilled += 1

    print(f"build_index: OK — {len(cards)} cards, {len(creators)} creators, "
          f"{len(forms)} forms; INDEX.md written, {refilled} entity pages refilled")
    return 0


if __name__ == "__main__":
    sys.exit(main())
