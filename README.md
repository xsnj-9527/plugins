# plugins

插件、技能与 MCP 项目的 monorepo（Plugin / skill / MCP monorepo）。每个子目录是一个独立项目，平铺在顶层、各自保留历史；分类只在下面这份索引里做，路径不编码分类，所以安装命令和链接不会因为重新归类而失效。

带 `.antigravity-plugin/` + `.claude-plugin/` 双清单的插件，两种装法通用：Antigravity 用 `agy plugin install ./<目录>`，Claude Code 用 `claude --plugin-dir ./<目录>`；只想当普通 skills 用，把目录下 `skills/` 里的文件夹拷进项目的 `.agents/skills/`（Antigravity）或 `.claude/skills/`（Claude Code）。表里「安装」一列只写与这个通用装法不同的部分。

## 设计与审美

| 子目录 | 说明 | 平台 | 版本 | 安装 |
|---|---|---|---|---|
| [tasteos-agent](./tasteos-agent/) | **TasteOS Agent**：把桌面版 `DESIGN.md` / `REVISION.md` 带到其他 Agent，支持图片与视频简报、成品复盘和可选离线 MCP。附合成示例，不含私人收藏。 | Codex / DeepSeek Harness / ChatGPT / Grok Bot / 本地 MCP | 0.1.0 | Codex 本地插件，其余按 [接入说明](./tasteos-agent/README.md) 使用 Skill 或项目指令 |
| [taste-atlas](./taste-atlas/) | **品味图谱**：把收藏画成一张可导航的图——创作者 × 形式双轴，风格卡只存一份（frontmatter 双轴标签 + 实体页 + 自动生成索引）。5 个 skills：入口 `taste-atlas`（查图谱选卡）、`style-mimic`（学新风格出卡）、`poster-taste`（按卡出图并验收）、`taste-apply`（风格译成网站/UI 设计简报）、`taste-sync`（收藏增量同步）。详见 [README](./taste-atlas/README.md)。 | Antigravity / Claude Code | 0.1.0 | 通用双清单装法；卡库在插件根的 `library/`，单独拷 skill 时要连它一起拷 |
| [infinite-canvas](./infinite-canvas/) | **Infinite Canvas**：跨 Agent 交互式界面设计画布（网页 / 应用 / 移动端多视口 + 实时 Tweaks 调参 + 侧边栏单/多区域元素批注），零外部模型 API、零运行时依赖，联动 `ui-studio` 与 `taste-atlas`，并原生支持无生图模型下的 LLM 代码绘图（SVG / 程序化 Canvas）。详见 [README](./infinite-canvas/README.md)。 | Antigravity / DSH / OpenCode / Claude Code / 任意 MCP 客户端 | 0.2.0 | Antigravity 与 Claude Code 走双清单；DSH 用 `dsh plugin --profile desktop add ./infinite-canvas`；OpenCode 等走 MCP + `skills/` |
| [ui-studio](./ui-studio/) | 多主题前端视觉设计：7 套互相隔离的视觉系统（editorial / showcase / gallery / reader / zine / terminal / toon，含 tokens、动效与 demo）+ 入口 skill，共 8 个 skills（入口与插件同名，主题 skill 叫 `theme-*`）。一页只用一个主题，永不混搭。详见 [README](./ui-studio/README.md)。 | Antigravity / Claude Code | 1.2.0 | 通用双清单装法，装完在聊天里用 `/ui-studio` |
| [agent-desk](./agent-desk/) | Agent 应用桌面前端设计系统 + 页面铁律：主壳只留对话，自动化 / 技能与插件 / 设置进侧栏。**插件名 ≠ skill 名**：唯一的 skill 叫 `agent-desktop-ui`。详见 [README](./agent-desk/README.md)。 | Antigravity / Claude Code | 1.2.0 | 通用双清单装法 |
| [expo-editorial](./expo-editorial/) | UI Studio 温暖编辑风的 Expo / React Native 移动端主题包：纸色、赤陶、衬线、发丝线，含深色模式；结构遵循 Expo 官方 expo-design-system。**插件名 ≠ skill 名**：skill 叫 `expo-theme-editorial`。详见 [README](./expo-editorial/README.md)。 | Antigravity / Claude Code（产物为 Expo/RN 代码） | 0.1.1 | 通用双清单装法；建议与 Expo 官方插件一起装 |
| [luoxiaohei-style](./luoxiaohei-style/) | 罗小黑式二维手绘动画美术风格：一套画风核心，两种用法——AI 生图提示词（含实测配方与样图）和网页主题（tokens、组件、Flash 式弹性动效、demo）。只描述风格，不含原作图像。详见 [README](./luoxiaohei-style/README.md)。 | Antigravity / Claude Code | 0.1.1 | 通用双清单装法 |
| [daily-art-gallery](./daily-art-gallery/) | **Daily Gallery**：每日轮换 30 幅 Public Domain / CC0 博物馆名画的 Antigravity 主题 + 左侧栏 MCP App 画廊，配套暖炭黑与随画作微调的低饱和强调色（全量通过 WCAG AA），支持 **Home Fade / Full Painting** 预览与 **`Chat Opacity`** 实时滑块持久化。含 Windows 每日计划任务脚本。详见 [README](./daily-art-gallery/README.md)。 | Antigravity（定时脚本为 Windows） | 1.0.0 | 将目录拷入 `~/.gemini/config/plugins/daily-art-gallery` 后在 **Themes** 中点击 Apply（可选注册 Windows 计划任务） |

> `style-mimic`（学风格）和 `poster-taste`（按风格卡出图）现在随 [taste-atlas](./taste-atlas/) 安装，不再单独维护。已有独立安装请改装 taste-atlas 并禁用同名旧版，避免重复触发；需要旧安装包结构时可查看 [清理前的快照](https://github.com/xsnj-9527/plugins/tree/ae1207477c085d2cb7f72efc69cd8a8a0ff6cf91)。

## 写作

| 子目录 | 说明 | 平台 | 版本 | 安装 |
|---|---|---|---|---|
| [zh-writing-skills](./zh-writing-skills/) | 中文写作技能包：3 个 skills（`zh-de-slop` 去中文自己的 AI 味、`zh-answer-first` 第一句给答案、`zh-ask-first` 动手前一次问清歧义）+ 带边界的特征总表、零依赖检查器与评测集（26 组案例，同时验改写干净、检测器有效、信息保留）。详见 [README](./zh-writing-skills/README.md)。 | Antigravity / Claude Code（插件）；DSH / Codex 手动拷 skills | 0.1.0 | 通用双清单装法；手动装法见其 README |

## DSH（DeepSeek Harness）

| 子目录 | 说明 | 平台 | 版本 | 安装 |
|---|---|---|---|---|
| [dsh-claude-plugins](./dsh-claude-plugins/) | 一组 3 个非官方 DSH 插件，各自独立：`dsh-whiteboards`（白板）、`dsh-sheets`（表格，110 个 Excel 兼容函数）、`dsh-data`（数据仪表盘）。需要 Node ≥ 22.5。详见 [README](./dsh-claude-plugins/README.md)。 | DSH | 三个子插件各 0.2.1（顶层无统一版本号） | 逐个 `dsh plugin --profile desktop add <本机绝对路径>/dsh-claude-plugins/<子插件>`，装完重启 DSH |
| [dsh-global-plugins](./dsh-global-plugins/) | DSH 用户级策略 + 4 个 skills + 独立脚本，共五件：饥荒联机版模组工坊上传、开工前需求分析、GitHub 安全推送、Windows Bridge（WSL 调 Windows 程序，只有脚本、无 skill）、中途插话处理。含本机绝对路径，换机器要改。详见 [README](./dsh-global-plugins/README.md)。 | DSH（用户级配置） | —（无版本号） | 按其 README 把 `AGENTS.md`、skills 与脚本拷进 `$DSH_HOME` 等位置，不用重启 |
| [dsh-daily-art-gallery](./dsh-daily-art-gallery/) | **Daily Gallery（DSH 版）**：每日零点轮换 30 幅 Public Domain / CC0 博物馆名画，零构建、零运行时依赖。通过 `webserver/index-inject` 实现启动首帧即显壁纸（零闪屏）、`state.json` 单一真相源避免宿主主题启动竞态；含三模式预览、实时 `Chat Opacity` 滑块、中英双语自适应画廊面板与 `daily_gallery` Agent 工具。详见 [README](./dsh-daily-art-gallery/README.md) / [English](./dsh-daily-art-gallery/README.en.md)。 | DSH（Web / Desktop） | 1.0.0 | `dsh plugin --profile desktop add <本机路径>/dsh-daily-art-gallery`（若曾装旧版 `daily-art-gallery` 请先卸载） |

## OpenCode

| 子目录 | 说明 | 平台 | 版本 | 安装 |
|---|---|---|---|---|
| [skydive-desktop](./skydive-desktop/) | **Sky Dive 桌面助手**：Windows 本地 MCP Server + 持续抓屏 Sidecar + WebView2 四角透明毛玻璃悬浮气泡 + Hex 语音听写桥接 + OpenCode GUI 插件托管（自动启停 Sidecar/气泡，输入框上方状态胶囊与 `/skydive` 命令）。详见 [README](./skydive-desktop/README.md)。 | OpenCode (Rune) / Windows（MCP 部分通用） | 0.6.0 | 按项目 README 先运行 `install-rune.ps1` 或 `pip install -e .`，再把 `skydive-desktop/opencode-plugin` 加入 `opencode.json` 的 `plugins`，授予 `process` 与 `network` 权限 |

## MCP

| 子目录 | 说明 | 平台 | 版本 | 安装 |
|---|---|---|---|---|
| [docs-mcp](./docs-mcp/) | 读改 Word .docx 与 PDF 的 MCP server（Node ≥ 18，含测试）：改 docx 不破坏排版，让视觉模型能真正看到扫描版 PDF 的页面。不是 skill 插件。详见 [README](./docs-mcp/README.md)。 | 任意 MCP 客户端 | 0.1.0 | 客户端里配 `npx -y docs-mcp --root <工作区>`，或从源码 `npm install && node bin/docs-mcp.js` |

## 约定与许可

- 新增插件的目录骨架、双清单字段与文案语言约定见 [CONTRIBUTING.md](./CONTRIBUTING.md)。
- 许可证：各子目录均为 MIT，以各自目录内的 `LICENSE` 文件为准（根目录不设统一 LICENSE；个别目录另有第三方说明，如 luoxiaohei-style 只描述画风、原作版权归 MTJJ / 寒木春华，expo-editorial 的结构规则来自 Expo 官方 expo/skills，MIT）。
- 旧仓库已并入本 monorepo；请以本仓库为准继续开发。
