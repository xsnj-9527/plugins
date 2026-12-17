import pathlib
import subprocess
import sys
import unittest
import json
from tasteos_mcp import check_private, run, Invalid

ROOT = pathlib.Path(__file__).parent

def fixture(tag):
    return json.loads((ROOT / "examples" / (tag + ".json")).read_text(encoding="utf-8"))

class TasteOS(unittest.TestCase):
    def test_still(self):
        out = run("tasteos_design", fixture("still"))
        self.assertIn("主体放在左下", out)
        self.assertIn("低优先级备选", out)
        self.assertIn("跨媒介，待验证", out)
        self.assertEqual(run("tasteos_inspect", {"kind": "design", "markdown": out})[:4], "未识别到")

    def test_video(self):
        p = fixture("video")
        out = run("tasteos_design", p)
        self.assertIn("0.0–1.2 秒", out)
        self.assertIn("回放验收", out)
        p.pop("shots")
        with self.assertRaises(Invalid):
            run("tasteos_design", p)

    def test_conflict(self):
        p = fixture("still")
        p["rules"][1]["source"] = "project"
        out = run("tasteos_design", p)
        self.assertIn("同级，请确认", out)
        self.assertNotIn("主体放在左下", out.split("## 已确认视觉规则")[1].split("## 待验证方向")[0])
        self.assertIn("待裁决", run("tasteos_inspect", {"kind": "design", "markdown": out}))
    
    def test_revision(self):
        p = fixture("review")
        out = run("tasteos_revision", p)
        self.assertIn("延后 4 帧", out)
        self.assertNotIn("中间一帧", out)
        self.assertIn("已识别", run("tasteos_inspect", {"kind": "revision", "markdown": out}))
        p["checks"][0].pop("evidence")
        with self.assertRaises(Invalid):
            run("tasteos_revision", p)

    def test_desktop_formats(self):
        brief = "# 合成桌面简报\n\n## 冲突裁决与项目例外\n- [待裁决 · 默认按优先级] 留白\n\n## 验收条件\n- 验证标题。\n"
        self.assertIn("待裁决", run("tasteos_inspect", {"kind": "design", "markdown": brief}))
        revision = "# TasteOS · 成品修改单\n\n## 1. 修正偏差\n- 原验收项：留白。\n- 需要修改：调窄主图。"
        self.assertIn("已识别", run("tasteos_inspect", {"kind": "revision", "markdown": revision}))

    def test_private_samples(self):
        for part in (r"D:\secret\unit.png", "/home/unit/private", "test@example.net", "sk-fakesynthetic0_0", "https://example.net/private", "![pic](sample.png)", r"\\LAPTOP\x"):
            with self.subTest(part=part):
                self.assertTrue(check_private(part))
                with self.assertRaises(Invalid) as e:
                    run("tasteos_inspect", {"kind": "design", "markdown": part})
                self.assertNotIn(part, str(e.exception))

    def test_cli_from_another_cwd(self):
        p = subprocess.run([sys.executable, str(ROOT / "tasteos_mcp.py"), "design"],
            cwd=ROOT.parent, input=json.dumps(fixture("still")), capture_output=True, text=True, encoding="utf-8", timeout=10, check=True)
        self.assertIn("## 验收条件", p.stdout)
        self.assertFalse(p.stderr)

    def test_mcp_roundtrip(self):
        requests = [
            {"method": "initialize", "id": 1, "params": {"protocolVersion": "2025-06-18", "capabilities": {}, "clientInfo": {"name": "isolated-test", "version": "1"}}},
            {"method": "notifications/initialized"},
            {"method": "tools/list", "id": 2},
            {"method": "tools/call", "id": 3, "params": {"name": "tasteos_design", "arguments": fixture("video")}},
            {"method": "tools/call", "id": 4, "params": {"name": "tasteos_design", "arguments": {"title": "bad"}}},
            {"method": "ping", "id": 5},
        ]
        data = "\n".join(json.dumps({"jsonrpc": "2.0"} | x) for x in requests) + "\n{broke\n"
        p = subprocess.run([sys.executable, str(ROOT / "tasteos_mcp.py")], input=data,
            capture_output=True, text=True, encoding="utf-8", timeout=10, check=True)
        replies = list(map(json.loads, p.stdout.splitlines()))
        self.assertEqual([r["id"] for r in replies], [1, 2, 3, 4, 5, None])
        self.assertEqual(replies[0]["result"]["protocolVersion"], "2025-06-18")
        self.assertEqual(len(replies[1]["result"]["tools"]), 3)
        self.assertIn("镜头与节拍", replies[2]["result"]["content"][0]["text"])
        self.assertTrue(replies[3]["result"]["isError"])
        self.assertEqual(replies[5]["error"]["code"], -32700)
        self.assertFalse(p.stderr)

if __name__ == "__main__":
    unittest.main()
