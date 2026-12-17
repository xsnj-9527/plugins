# TasteOS Agent 版 · 0.1.0

把 TasteOS 桌面版的「审美规则 → 设计简报 → 成品复盘」带给其他 Agent。桌面版仍负责收藏、校准和个人档案；插件只用你明确提供的项目材料，不读取桌面数据库，不上传、不持久化，也不帮你出图或生成视频。

## 先试一次

1. 在 TasteOS 桌面版的「创作室 → 设计简报」解决冲突并保存 `DESIGN.md`，分享前去掉私人内容。没有现成简报，也可直接写本项目要保留/避免的具体做法。
2. 把 `skills/tasteos/SKILL.md` 和简报给目标 Agent，告诉它这次做什么。试用语句：**「按 TasteOS 只做本项目：把我的简报转成可执行的画面规则与验收清单，不把猜测写成长期偏好。」**
3. 把实际产物或你自己记录的时间点给同一 Agent，说：**「按原简报逐条复盘；把有依据、能执行的修改整理成 REVISION.md，看不出来的标成无法判断。」**

桌面版导出的 `REVISION.md` 也可以直接给任何 Agent 执行，不需要转换。合成示例 `examples/still.json`、`examples/video.json` 和 `examples/review.json` 不含私人档案，可用来走一遍。

## 各平台怎么接

| 平台 | 首选方式 | 边界 |
| --- | --- | --- |
| ChatGPT / Plus | 建一个私人 Project，把 SKILL.md 正文贴进项目指令；只加当前项目的 DESIGN.md 和需要复盘的材料。也可单次聊天粘贴技能正文。 | 不要求原生 Skills 权限。ChatGPT 网页不直接连接你电脑上的 stdio 进程。 |
| DeepSeek Harness | 把 `skills/tasteos` 完整复制到 `%USERPROFILE%\.dsh\skills\tasteos`（其他系统通常 `~/.dsh/skills/tasteos`），重开会话，再明确说「使用 TasteOS 技能」。若版本未发现 Skill，直接粘贴正文。 | DSH 的 MCP 配置随版本变动；先用 Skill。 |
| Grok Bot | 把技能正文粘贴给 Grok Bot，要求「只把以上工作流程保存为名叫 TasteOS 的私有技能」。需要时在 Connect apps → Private skills 启用；以后单独发送每个项目简报。 | 不把私人简报保存为全局技能。若账号没有私有 Skills，则逐次粘贴。Grok Bot 的 stdio 运行在它的云电脑，不是你的 Windows；此包不配置云端连接器。 |
| Codex 桌面 / CLI | 解压后，用下面的本地插件命令安装，重开会话，明确点名 TasteOS。也可只把 Skill 放进该项目的 `.agents/skills/tasteos/SKILL.md`。 | 插件包含 Skill；可选 MCP 不会自动注册或启动。 |
| 其他 Agent | 支持 Agent Skills 时安装目录 `skills/tasteos/`；支持本地 MCP 时可挂下方的进程；只能聊天时粘贴正文。 | 不是所有 Agent 都支持 Skills / 本地 MCP / 读视频；文本兜底仍可用。 |

本地 Codex 插件（替换为**已解压**的实际根目录）：

```powershell
codex plugin marketplace add "D:\Tools\TasteOS-Agent-0.1.0"
codex plugin add tasteos@tasteos-local
codex plugin list
```

## 可选：本地 MCP / 离线命令

需要 Python 3.10+，无第三方包。复制下面配置到**支持 stdio MCP** 的客户端并替换绝对路径。Windows 若没有 `python` 命令，改为实际的 Python 可执行文件路径。非 Windows 路径使用斜杠。

```json
{
  "mcpServers": {
    "tasteos": {
      "command": "python",
      "args": ["D:/Tools/TasteOS-Agent-0.1.0/tasteos_mcp.py", "mcp"]
    }
  }
}
```

- `tasteos_inspect`：检查贴入的桌面版 DESIGN.md / REVISION.md。返回提醒，不回显原文。
- `tasteos_design`：把已经写明的规则、验收条件和视频节拍整理成设计简报。同级冲突显式列出、不静默选择；跨媒介线索只作假设。
- `tasteos_revision`：把有证据和编辑动作的偏差/新决定整理成修改单。不可判断项不生成修改。

不用 MCP 也能跑。Bash 用 `python tasteos_mcp.py design < examples/still.json`，PowerShell 在解压目录内执行：

```powershell
Get-Content -Raw -Encoding UTF8 .\examples\still.json | python .\tasteos_mcp.py design
Get-Content -Raw -Encoding UTF8 .\examples\video.json | python .\tasteos_mcp.py design
Get-Content -Raw -Encoding UTF8 .\examples\review.json | python .\tasteos_mcp.py revision
```

若 PowerShell 5.x 的管道出现中文乱码，先在当前窗口执行 `$OutputEncoding = [System.Text.UTF8Encoding]::new($false)`。输出写到 stdout，不写本地项目，不需要密钥。运行 `python -B test_tasteos.py` 可复查本地规则与 MCP 握手。该服务采用传统换行帧 stdio、initialize → tools/list → tools/call；未实现 2026 版的无状态 discover。

## 隐私

把文档上传到云平台就会发送给对应平台；离线 MCP 不会联网，但挂它的 Agent 可能在自己的模型请求里传输输入。不要把 SQLite、整套收藏、原图、个人档案、密钥或校准记录上传给 Agent。只共享经过人工检查的项目摘要。检查器会拦常见路径、凭据、邮箱、链接和图像嵌入，不是完整脱敏，也不会自动替你删改内容。视频模型不具备读取能力时，用你认可的时间点说明，不要伪造看片结果。

平台参考：[ChatGPT Projects](https://help.openai.com/en/articles/10169521-projects-in-chatgpt) · [ChatGPT Skills](https://help.openai.com/en/articles/20001066-skills-in-chatgpt) · [Grok Bot Skills](https://docs.grok.com/grok-bot/skills-routines-and-automations) · [DeepSeek Harness Skills](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/subsystems/skills.md) · [Codex 本地插件](https://developers.openai.com/plugins/build/plugins)。
