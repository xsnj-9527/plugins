# Agent Desk

设计 Agent 应用桌面前端的 skill / 插件（v1.2.0）。

核心主张：Agent 界面是「委托工作台」，不是聊天框。主壳只留对话；自动化、技能与插件、外观与模型等低频能力进侧栏或设置。

## 安装

- Antigravity：`agy plugin install ./agent-desk`（或指向本目录）
- Claude Code：把整个文件夹作为插件加载，或只拷贝 `skills/agent-desktop-ui/` 到 skills 目录
- 只当普通 skill：拷贝 `skills/agent-desktop-ui/` 即可

## 试用

打开 `skills/agent-desktop-ui/assets/demo.html`（需本地服务器，如 `npx serve`）。

- `?autoplay=1` 自动演示计划 → 审批 → 产物
- `?theme=workbench` 切气质方案（正式产品应只保留一套，且只在设置里切换）
- `?settings=look` / `?settings=model` 打开设置对应页

权威规则见 `skills/agent-desktop-ui/SKILL.md`。`references/` 与示例图若有出入，以 SKILL 为准。

## 许可

MIT · Author Zheng
