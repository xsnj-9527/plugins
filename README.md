# plugins

插件、技能与 MCP 项目的 monorepo（Plugin / skill / MCP monorepo）。

本仓库收录了多个独立的插件、技能与 MCP 项目，各自保留在子目录中，并尽量保留原有提交历史。

| 子目录 | 说明 |
|--------|------|
| [dsh-claude-plugins](./dsh-claude-plugins/) | 非官方 DSH 白板 / 表格 / 数据插件（whiteboard、spreadsheet、data dashboards）。详见 [README](./dsh-claude-plugins/README.md)。 |
| [dsh-global-plugins](./dsh-global-plugins/) | DSH 用户级插件：饥荒联机版模组上传、开工前需求分析、GitHub 安全推送等。详见 [README](./dsh-global-plugins/README.md)。 |
| [zh-writing-skills](./zh-writing-skills/) | 中文写作技能与评测集（skills + checkers + evals）。详见 [README](./zh-writing-skills/README.md)。 |
| [docs-mcp](./docs-mcp/) | 文档相关 MCP 服务。详见 [README](./docs-mcp/README.md)。 |
| [ui-studio](./ui-studio/) | 多主题前端视觉设计插件（v1.2.0，toon 新增可选手绘变体，含 7 套隔离视觉系统与动效资产：editorial / showcase / gallery / reader / zine / terminal / toon，兼容 Antigravity 与 Claude Code）。详见 [README](./ui-studio/README.md)。 |
| [agent-desk](./agent-desk/) | Agent 应用桌面前端设计插件（v1.2.0，主壳只留对话，自动化 / 技能与插件 / 设置进侧栏；兼容 Antigravity 与 Claude Code）。详见 [README](./agent-desk/README.md)。 |
| [expo-editorial](./expo-editorial/) | Expo / React Native 温暖编辑风主题包（v0.1.1，UI Studio editorial 的移动端版：纸色、赤陶、衬线、发丝线，含深色模式；结构遵循 Expo 官方 expo-design-system）。详见 [README](./expo-editorial/README.md)。 |
| [luoxiaohei-style](./luoxiaohei-style/) | 罗小黑式二维手绘动画美术风格（v0.1.1）：一套画风核心，两种用法——AI 生图提示词（含实测配方与样图）和网页主题（tokens、组件、Flash 式弹性动效、demo）。详见 [README](./luoxiaohei-style/README.md)。 |
| [style-mimic](./style-mimic/) | 参考素材美术风格模仿技能（v0.1.0）：素材入库 → 结构化风格卡 → 双通道生成 → 对照验收，含配色采样脚本与 5 张风格卡范例。详见 [README](./style-mimic/README.md)。 |

旧仓库已并入本 monorepo；请以本仓库为准继续开发。
