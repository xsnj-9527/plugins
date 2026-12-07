> **权威**：与 `../SKILL.md` 冲突时以 SKILL 为准（v1.2.0 页面铁律）。本文仅供研究。

# Cursor 前端设计研究（为「Agent 应用桌面前端」设计 skill 准备）

研究日期：2026-12-07（JST）。未登录任何站点。
**背景提示**：截至研究时，Cursor 官网顶部写着「Cursor is now Grok Build」（2026-08 并入 SpaceX），docs 已迁到 docs.grok.com/build，但 cursor.com 官网、changelog、产品命名（Agents Window、Composer）都还在，本文仍叫 Cursor。

## 证据等级标注
- **【CSS 实测】**：直接读 cursor.com 线上 CSS（`/marketing-static/_next/static/immutable/chunks/41ysd8q4l75zg.css`、`2p53yg18h6r7u.css`，副本在 `./cursor_src/`）里的设计 token，数值准确。
- **【渲染实测】**：浏览器打开 cursor.com 截图后量的（环境不能跑 JS，拿不到 getComputedStyle，误差 ±2px / ±2 色阶）。
- **【文档】**：官方 docs / changelog / release notes 原文。
- **【截图】**：官方截图里看到的。
- **【推断】**：我的判断，需复核。

注意：官网首页上的产品 mockup 是**客户端用 HTML/CSS 画出来的**（CSS 里有一整套 `--color-theme-product-*`、`type-product-*` token），不是图片。所以这些 token 基本就是 Cursor 自己产品 UI 的「网页复刻规格」，参考价值很高，但它是缩小展示用的尺寸（见 §2.3）。

---

## 1. 整体布局

### 1.1 两套界面并存【文档】
- **Editor（经典 IDE）**：VS Code fork。左边文件树，中间编辑器，右边 Agent 侧栏（Cmd+I），底部终端。适合同时看很多文件。
- **Agents Window（Cursor 3，2026-04 起，现在是默认）**：从零重做、以 agent 为中心的窗口。用 `Cmd+Shift+P → Open IDE / Open Agents Window` 切换，两者可以同时开。
  - 来源：https://cursor.com/docs/agent/agents-window ，https://cursor.com/blog/cursor-3 ，https://cursor.com/changelog/3-0

### 1.2 Agents Window 的三栏结构【文档 + 截图】
```
┌───────────┬─────────────────────────┬──────────────────────────────┐
│ 左：Agent │ 中：对话 / 计划 / 工具流 │ 右：检查面板（可多 tab、可拆分）│
│ 侧栏      │ 底部 Composer 输入卡     │ Files │ Changes(diff) │ PR │   │
│ 按 repo / │ 输入卡上方：状态 pills   │ Terminal │ Browser │ Canvas  │
│ 环境分组  │                          │ 空面板 = app 卡片入口          │
└───────────┴─────────────────────────┴──────────────────────────────┘
```
- **左栏**（论坛官方回复：左栏和中间对话是固定的）：按 repo / 云端 / 命名环境分组的 agent 列表，加 Pinned、Projects（最多显示 20 个，之后是 More）。每组标题上有 `+`，在这个 repo 里新建 agent。行上有未读点、运行状态、标题。行重新排序时有动画（开启 reduced motion 就不动）。来源：release notes https://cursor.com/docs/release-notes/agents-window
- **中栏**：顶部是会话标题和操作；中间是消息流（用户 prompt 卡 → 思考/工具流 → 正文 → Summary → 交互卡）；底部是 Composer 输入卡。
- **右栏**是「apps」体系：Files、Changes、Pull Requests、Terminal、Browser、Canvas、Library。**`+` 新 tab 菜单、空面板的 app 卡片、Apps rail、View 菜单里的 app 顺序完全一样**（release notes 特意统一过）。tab 可以拖到边缘分屏；打开文件时文件树出现在编辑器左边；Cmd+J 在面板底部拆出终端。来源：forum.cursor.com/t/agent-window-layout-vs-vscode-layout/170564
- 截图 `cursor-docs-agents-window-files.png`【截图】：左边约 30% 宽是对话（prompt 卡 → 内嵌录屏缩略图 → Summary/Testing 列表 → `Create PR` 胶囊 → 「Send follow-up」输入卡，里面有 `Composer 2 · Fast ⌄` 和黑色圆形麦克风按钮）；右边约 70% 是编辑器（面包屑 + 右上角 `● LSP` 状态胶囊、行号、浅色主题语法高亮）。标题栏很薄，红绿灯右边是侧栏开关（带数字角标 2）、搜索、会话名。

### 1.3 多 agent 并行的呈现方式【文档】
- **Tiled layout（3.1）**：把视图拆成多个 pane，每个 pane 跑一个 agent；可以拖 agent 进 tile、展开某个 pane 专注看、用快捷键切换；**布局跨会话保留**，重载后恢复「拆分、聚焦的 pane、每个 tile 选中的 agent」。tile 标题栏精简到只剩「…」菜单和显示面板按钮。来源：https://cursor.com/changelog/3-1
- **同一个 prompt 跑多个模型**：最多 8 个 agent，用 git worktree / 远程机隔离，然后选最好的结果（2.0）。模型下拉里有 `Multiple Models` 开关（见 `cursor-changelog-2-0-prompt-pills.png`）。
- **Projects**：一个 coordinator agent 负责规划，再分派给 worker（cloud subagent）。Project 有 **tracked task list**（旧的 List/Board 看板视图已移除），每个状态都写了一段「什么时候任务属于这里」的说明，coordinator 按说明归类任务。
- **Ctrl+Tab agent 切换器**、Cmd+K 搜索所有会话、macOS Dock / 菜单栏显示**未读 agent 数**（未读的排前面，放不下时显示「N more unread」）。
- **local ↔ cloud 交接**：一键把会话挪到云端继续跑（合上电脑也不停），或拉回本地。
- 云端 agent 交付时带**demo 录屏和截图**，内嵌在对话里（`Worked for 14m 22s` → `Done!` + 视频缩略图 → Summary）。

### 1.4 空状态【文档 + 推断】
- 新会话：中间只有一张输入卡（项目/环境选择、模式、模型），没有欢迎插画【推断，依据 Agents Window 截图和 2.0 截图里简洁的输入卡】。
- 右侧空面板 = **app 卡片网格**（Files/Changes/Terminal/Browser…），跟 + 菜单内容一样【文档】。
- 其他空状态文案都很短：Library 是「No files yet」，筛选是「No matches」，旧 Project 没迁移就显示空状态【文档】。
- 「快速加载时不闪 loading 指示」【文档】：说明 spinner 有延迟出现阈值（推断 ≥150–300ms）。

---

## 2. 视觉

### 2.1 配色：**暖色中性灰**，浅色/深色两套，**不是冷灰蓝**【CSS 实测】
| Token | 浅色 | 深色 |
|---|---|---|
| `--color-theme-bg` 页面底 | `#f7f7f4` | `#14120b` |
| `--color-theme-fg` 文字基色 | `#26251e` | `#edecec` |
| `--color-theme-fg-02` | `#3b3a33` | `#d7d6d5` |
| card `--color-theme-card-hex` | `#f2f1ed` | `#1b1913` |
| card-01 / 02 / 03 / 04 | `#f0efeb / #ebeae5 / #e6e5e0 / #e1e0db` | `#1d1b15 / #201e18 / #26241e / #2b2923` |
| card-warm | `#f3ede6` | `#1c1713` |
| **accent** | `#f54e00`（橙，两套主题共用） | 同左 |

- **透明度阶梯**：所有边框和次级文字都是 fg 用 `color-mix(in oklab, fg X%, transparent)` 混出来的：
  - 边框：border-01 = 2.5%，01-5 = 5%，02 = 10%，02-5 = 20%，03 = 60%（次按钮描边用）
  - 文字：text = 100%，product-text = 92%，text-sec = 60%，text-mid = 50%，text-tertiary = 40%
  - 填充：fg-01 1%、02-5 2.5%、05 5%、07-5 7.5%、08 8%、10 10%、15 15%、20 20%（hover/选中底色用）
  → **层级靠透明度，而不是另外挑一堆灰色**。换主题只要换 fg/bg 两个值。
- **diff 颜色**：`--color-theme-product-ansi-green #1f8a65`、`ansi-red #cf2d56`；新增行底 = 绿色 8%，删除行底 = 红色 6%。颜色压得很低，不刺眼。
- 语义色板（标签/图表用）：orange `#ed4c00`、salmon `#ff7433`、amber `#a88d02`、green `#2c9f28`、sky `#31a8bf`、blue `#2268ff`、lavender `#8c89e7`、pink `#ec77bf`、red `#dc322f`、brown `#916031`，每色有 primary/secondary/tertiary 三档（深/浅主题各一套）。
- **默认浅色**【渲染实测】；页脚有 System / Light / Dark 三态切换，产品 mockup 跟着一起换肤。实现方式是 `[data-theme=dark]` / `.theme-dark` 覆盖 token【CSS 实测】。登录页（authenticator.cursor.sh）默认深色。
- 产品截图里的 Build 主按钮是**焦糖/琥珀色**（约 `#C8862A`，【截图推断】），云端 agent 的状态标记用**紫色**（终端 mockup 里的 `● Move to cloud agent`）。

### 2.2 字体【CSS 实测】
- 品牌无衬线：`"CursorGothic"`（自有字体，4 个 @font-face 字重），fallback 是 system-ui / Helvetica Neue。
- 等宽：`"berkeleyMono"`、`"cursorMono"`（自有），fallback 是 ui-monospace / SF Mono / Menlo。
- **衬线：`"EB Garamond"`**（70 个 @font-face，含斜体），fallback 是 Iowan Old Style / Palatino。用在博客、research、引言这类编辑排版场景【推断：页面上 `.font-serif` 的使用位置】。
- **产品 UI 用系统字体**：`.type-product-*` 都是 `font-family: var(--font-system)`（-apple-system / Segoe UI）。产品像原生 app，营销页才用品牌字。

### 2.3 字号与密度【CSS 实测】
营销页字阶（标题都用**字重 400** + 负字距，靠尺寸而不是粗细显得高级）：
| class | 字号 | 行高 | 字距 |
|---|---|---|---|
| type-2xl | 72px (4.5rem) | 1.1 | -0.03em |
| type-xl | 52px | 1.15 | -0.025em |
| type-lg | 36px | 1.2 | -0.02em |
| type-md-lg | 26px | 1.25 | -0.0125em |
| type-md | 22px | 1.3 | -0.005em |
| type-md-sm | 18px | 1.4 | — |
| type-base | 16px | 1.5 | +0.005em |
| type-sm | 14px | 1.5 | +0.01em |
| type-xs | 12px | 1.5 | +0.01em |

产品 mockup 字阶（缩小展示用）：`product-lg 13px`、`product-base 12px / 行高 1.333`、`product-sm 11px / 1.273 / +0.0044em`、等宽行高 20px（1.25rem）。
- 【推断】真实桌面 app 正文约 13px，元信息 11–12px（Cursor IDE 继承 VS Code，默认 UI 13px）。Agents Window 的设置里 UI Font Size 已改成 **Zoom 50%–300%、步长 10%**，代码字号独立设置【文档】。
- 栅格：`--g = 10/16 rem`（约 10px），`--grid-gap = 12/15 rem`（约 12.8px），垂直节奏 `--v = 1.4rem`，12 栏，`--max-width-container 1300px`，header 高 52/56px，断点 md = 660px【CSS 实测】。

### 2.4 圆角、边框、阴影【CSS 实测】
- 圆角阶梯：2xs 2px、xs 4px（行内 code）、sm 4px、md 8px、lg 8px、xl 12px、2xl 16px、3xl 24px。按钮做成胶囊【渲染实测：全圆角】。
- 截图量测【截图推断】：输入卡圆角约 8–10px，下拉菜单约 8px，菜单项高亮约 6px，plan 卡约 10px，窗口约 12px。
- 边框：1px，颜色是 fg 的 2.5%–10%，几乎看不见；聚焦时 `outline: 2px solid fg`。
- 阴影非常克制：`--shadow-flyout: 0 0 1rem #00000005, 0 0 .5rem #00000002`（不到 2% 透明度）；`--shadow-outline-theme: 0 0 0 1px border-02`，**用 1px 环形阴影代替边框**。
- 按钮 padding：default `.78em 1.35em .8em`，sm `.4em .75em .42em`，xs `.15em .5em`。上下差 0.02em，是为了视觉居中做的光学微调。

### 2.5 图标【截图 + 文档】
- 线性图标，约 1.5px 描边，单色，跟随文字颜色（截图里的 `@`、地球、图片、侧栏开关、时钟、齿轮）。
- 2026-11 起，Agents Window 文件行统一用 **Cursor 自己的文件图标和颜色**，不再用 Seti【文档】。
- 模式用符号表示：Agent = `∞`，Plan = 清单/滑杆图标；模型名后面的「脑」图标表示 thinking 模型【截图】。

---

## 3. Agent 专用组件

| 组件 | Cursor 的做法 | 来源 |
|---|---|---|
| **Composer 输入卡** | 白底卡片，1px 淡边，圆角约 10px。第一行是输入文字；第二行左边是 `∞ Agent ⌄` 模式胶囊（浅灰底）和 `Composer 1 ⌄` 模型文字下拉，右边是 `@`、🌐、🖼 图标和 **黑色实心圆形发送钮 ↑**。空闲且没输入内容时，发送位换成波形按钮（语音对话），旁边是麦克风（听写） | 截图 2-0-prompt-pills；changelog voice chat |
| **模型选择** | 下拉菜单顶部是搜索框；然后是 `Auto` 和 `Multiple Models` 两个开关；分隔线下是模型列表（选中项浅灰底 + 右侧 ✓）；最后是「Add more models」。MAX 变体（1M context、Fast）单独记住 | 截图；release notes |
| **模式切换** | Agent / Ask / Plan / Debug（加自定义 Modes），**Shift+Tab 轮换**。输入卡上的模式胶囊在 Plan 时变橙色。Project coordinator 只允许 Agent/Plan | docs plan-mode；渲染实测 |
| **@ 上下文引用** | 文件/目录在输入框里显示成**行内 pill**；复制粘贴时保留 tag。2.0 删掉了 @Web、@Definitions 等大部分手动项，改成 agent 自己找上下文。@ 菜单里也能 @ 队友、Project、side chat | changelog 2.0 |
| **状态 pills 托盘（输入卡上方）** | 顺序是固定的：**实时状态在前**（pending input、Changes、Agents、Terminals、Canvas、Queue），快捷操作在后。Terminals pill 在命令运行时显示 spinner；子 agent 需要你处理时，Agents pill 带**黄色状态点**。托盘展开**不推动对话布局**，中途打断的动画也不跳 | release notes |
| **计划 / To-do** | Plan 模式下先问澄清问题，再生成 `xxx.plan.md` 卡片（图标 + 文件名 + 下载/展开按钮；H1 标题 + 摘要；底部是 `View Plan` 文字按钮、模型下拉、**琥珀色 Build ⌘↵ 分体按钮**，下拉选 Build Locally / Build in Background）。To-do 是结构化清单，agent 会边做边更新；plan 里的 PR 链接带实时状态图标 | 截图 changelog-2-0-plan；changelog 1.2 |
| **工具调用逐条显示** | **一行文字：动词（深色）+ 对象/计数（浅色）**，例如「Explored  2 files 5 searches」「Thought 4s」「Read AppManager.tsx」「Searched expose patterns」。默认折叠成组，不用卡片也不用图标墙 | 截图；渲染实测 |
| **文件产出** | 文件 chip：图标 + 文件名 + 绿色 `+68`（增删行数） | 渲染实测 |
| **diff 审阅** | 右栏 Changes / PR tab：多文件汇总，split/unified 可切换，whitespace / wrap 选项在 Diff Options 菜单里，Collapse/Expand All，提交按日期分组。行内 diff 每个文件都有 **Keep / Undo**（全局 Keep All / Undo All 在开启 auto-approve 后被移除，引起过用户抱怨）。底部浮动 Review bar 可以逐文件接受或拒绝、跳到下一个文件。快捷键 Cmd+Return 全部接受，Cmd+Shift+Backspace 全部拒绝 | docs review；forum；changelog 2.3 |
| **检查点 / 回滚** | agent 在大改动前自动创建 checkpoint。对话时间线上点 checkpoint 可以**先预览**再还原；hover 历史消息出现 `Restore Checkpoint`。**只还原文件，不删消息**；想缩短对话要另外 fork | docs agent overview |
| **命令审批** | Run Modes 有三档：**Auto-review**（默认：白名单直接跑，其他放进沙箱，沙箱外的交给分类器审）/ Allowlist / Run Everything。审批卡**写明原因**（如「This edits a file outside your workspace」），显示完整路径，按钮是 Allow；团队已管理时不显示「Always Allow」。审批卡**不能被 Esc 误关**，答完后焦点回到输入框。沙箱外运行的命令会特别标出 | docs run-modes；release notes |
| **提问卡** | 嵌在对话流里：标题「Questions」，右上角 ‹ › 翻页，选项编号 1/2/3（可用键盘选），右下是 Skip（文字按钮）+ Continue（主按钮）。Skip 会保留已答的部分；agent 等你回答时**继续读文件、干别的** | 渲染实测；docs |
| **排队与转向** | 运行中按 Enter = 排队（队列可拖拽排序）；Send now 或双击 Enter = 在**下一个工具调用边界**插入指令，不打断当前动作；Stop 收回整轮 | docs agent overview |
| **后台 / 云任务状态** | 侧栏行显示 Working / 未读点 / 需要处理（黄点）；完成时播放提示音（只有 coordinator 那轮响）；语音通话有 Task Sent / Result Arrives / Needs Decision / Error 四种提示音，可分别开关。对话里用「New Messages」胶囊跳到第一条未读 | release notes |
| **上下文用量** | 输入框旁边一个**圆环**显示上下文占比，点开托盘看 8 类明细（System prompt、Tools、Rules、Skills、MCP、Subagents、Summarized、Conversation）；Agents Window 默认超过约 50% 才显示 | docs prompting；forum |
| **Side chat** | `/side` 或 `/btw` 开一个支线对话，不打断主线，用完可以 @ 回主线 | docs |
| **Toast 文案** | 标题写**失败的动作**，下面一行写原因；错误一律用人话（「Connection failed」） | release notes |

---

## 4. 动效【CSS 实测，除非另注】
**Token**
- `--duration: .14s`（标准）、`--duration-slow: .25s`、`--default-transition-duration: .15s`
- `--ease-out-spring: cubic-bezier(.25, 1, .5, 1)`（主力曲线，快出、长尾、不回弹）
- `--ease-out: cubic-bezier(0, 0, .2, 1)`，`--ease-in-out: cubic-bezier(.4, 0, .2, 1)`

**具体动画**
| 场景 | 参数 |
|---|---|
| **流式文字** | `streaming-word-fade`：逐词 opacity .4 → 1，**80ms ease-out**。不用打字机光标，新词从半透明变实 |
| **进行中文字（Thinking/Planning）** | `.shimmer`：文字用 background-clip:text 做渐变扫光，基色是 text-sec（60%），高光是 text 70% 混合，200% 背景宽，**2.5s linear 无限循环** |
| 一般淡入 | `fade-in` .14s spring |
| 消息进场 | `mobile-chat-enter`：translateY 12px → 0 + 淡入，**.42s cubic-bezier(.22,1,.36,1)** |
| 菜单 / 导航项 | translateY ±4px + 淡入，.25s spring |
| 底部弹层 / 侧滑 sheet | `sheet-slide-up` .25s spring；遮罩 `backdrop-fade-in` .25s |
| 「工作中」图标 | 3×3 圆点阵按行列交替变透明度（.72 ↔ .28），**3.1s ease-in-out** 循环，比 spinner 安静 |
| 错误抖动 | `shake` .4s ease-out，位移 -6 / 5 / -3 / 2px 衰减 |
| 加载 | spin 1s linear；pulse 2s cubic-bezier(.4,0,.6,1) |
| 侧栏行重排 | 有动画，reduced motion 时关闭【文档】 |
| 图片查看器 | 打开和关闭都有动画，铺满窗口并留边距，关闭后焦点回到原处【文档】 |
| 托盘 / pill | 展开不引起对话布局位移，中断时不跳帧【文档】 |
| 主题切换 | 即时换色，没看到过渡【渲染实测】 |
| 长对话 | 60Hz 下流式不掉帧；Find in Chat 边计数边跳到首个匹配【文档】 |

规律：**动效短（80–250ms）、位移小（4–12px）、几乎只动透明度和位移；持续状态用低对比的呼吸或扫光，不用彩色转圈**。

---

## 5. cursor.com 官网视觉风格
- **结构**【渲染实测】：nav（56px，Download 是黑色实底胶囊）→ 公告条 → Hero（一句话标题 + Download / Request a demo 两个胶囊）→ 客户 logo 墙 → 4 个「左文案 + 右产品窗口」交替区块（编辑器 Agent 面板 / 云端 agent 网页 / Slack + CLI / 多 agent 桌面 app）→ 6 张证言卡 → 3 栏卡片 → Changelog 列表 → 博客卡 → CTA → 多栏页脚（含主题三态切换和语言）。
- **标志性手法：产品窗口叠在 19 世纪风景油画上**。首页的大图资产其实是哈德逊河画派风格的风景油画（山湖、晚霞、海滩），产品 UI 用 HTML 画在油画背景上面。截图存为 `cursor-site-bg-painting-1/2/3.png`【实测：下载原图核对】。暖米色界面 + 古典油画，形成「技术 × 人文」的编辑感，同时避开了 AI 产品常见的霓虹渐变。
- 排版：标题字重 400、负字距、大字号（36–72px），正文 16px，大留白；衬线 EB Garamond 用在编辑类内容；正文最大宽度 48ch / 80ch / 96ch（`--spacing-prose-*`）。
- 色彩：整站几乎只有暖灰加一个橙色 `#f54e00`，强调色用得极省。
- 动效：Hero logo 是视频动画；画廊卡片 slide-up 25% 位移，1s spring；导航项 4px 滑入；**没有滚动视差或大范围炫技**。Mockup 进入视口才加载【渲染实测】。
- 按钮只有实底和浅底两种，主次靠底色区分；次按钮也可以是透明底 + 60% 描边（`button-sec-border: border-03`）。

---

## 6. 值得学 / 该避免（面向 Agent 桌面前端）

### 值得学
1. **两层 token：fg/bg + 透明度阶梯**（2.5 / 5 / 10 / 20 / 40 / 60 / 92%），用 oklab color-mix。深浅色主题只换两个基色，整套层级自动成立。
2. **暖中性灰**（#f7f7f4 / #14120b），比冷灰更像纸和墨，和 Zheng「温暖克制、编辑排版感、不要蓝紫霓虹」的口味很合。
3. **产品 UI 用系统字体 + 13px 级密度，品牌/编辑页用自有无衬线 + 衬线**：工具区讲效率，叙事区讲质感。
4. **工具调用 = 一行「动词 + 浅色对象」**，可折叠成组，不做卡片墙。
5. **状态 pills 托盘**：「pending input、Changes、Agents、Terminals、Queue」常驻输入框上方，顺序固定，实时状态在前，展开不推动布局。
6. **审批卡写明原因 + 完整路径**，不能被 Esc 误关，答完焦点回输入框；风险分级（白名单 → 沙箱 → 分类器 → 人工）。
7. **Checkpoint 先预览再还原**，只还原文件、保留对话。
8. **排队 vs. 转向分开**：Enter 排队，Send now 在下一个工具边界插入，不打断正在执行的动作。
9. **Plan 是一份可编辑的 markdown 文件卡**，主按钮是分体式 Build（本地 / 后台）。
10. **多 agent = 侧栏分组 + 未读点 + 黄色「需要你」点 + tiled pane 持久化**；完成用提示音和 Dock 角标通知，不用弹窗。
11. **动效语言**：80ms 逐词淡入、2.5s 文字扫光、.14 / .25s spring 曲线、4–12px 位移、尊重 reduced motion、短加载不闪 spinner。
12. **diff 色压到 6–8% 透明底**，长时间看不累。
13. 官网用**古典油画衬托产品窗口**：艺术感来自图像本身，UI 保持素净。

### 该避免
1. **移除全局 Keep All / Undo All** 招来用户强烈不满（forum 2026-05）：批量操作不能因为加了自动模式就取消，要保留逃生口。
2. **箭头导航换成浮动 Review 面板**后，用户找不到「跳到下一处修改」（forum 2025-12）：审阅时要保留「下一处 / 上一处 hunk」的快捷入口。
3. **上下文用量环默认隐藏（超过 50% 才显示）**，后来又出了回归 bug：关键资源指标宁可常驻、做淡，也别藏起来。
4. 两套界面（IDE / Agents Window）并存，**左栏和中栏固定、不能自定义**，迁移用户会觉得割裂（forum 2026-09）。
5. 设置和模式越堆越多（Auto-review / Allowlist / Read Access / MAX / Fast / Worker Model…），release notes 的大量修复说明状态同步很难：设计时先定义好状态机和**唯一的状态来源**（cloud agent 状态闪回 running、未读反复横跳都是真实 bug）。
6. 官网关键演示依赖视频 / WebGL / 客户端渲染，在低性能或自动化环境里是空白【渲染实测】：首帧要能静态渲染。
7. `cursor.com/agents` 直接 302 到登录，没有匿名可看的预览【渲染实测】。
8. 11–12px 的状态点和小图标在高密度下容易糊，要给 ≥24px 的命中区，状态不能只靠颜色（配合形状或文字）【推断】。

---

## 7. 文件清单（同目录）
- `cursor-docs-agents-window-files.png`：Agents Window 实拍，左对话 + 右编辑器（docs 官方截图）
- `cursor-changelog-2-0-plan.png`：Plan 卡 + Build 分体按钮 + 下拉（changelog 2.0 截图）
- `cursor-changelog-2-0-prompt-pills.png`：Composer 输入卡 + 模式胶囊 + 模型下拉（changelog 2.0 截图）
- `cursor-site-bg-painting-1/2/3.png`：官网首页产品窗口背后的油画背景原图
- `cursor_src/*.css`、`cursor_src/page_*.html`：线上 CSS 和页面原始文件（token 出处）
- 浏览器实测笔记（含 11 张截图的文字描述、mockup 细节）：`/workspace/web/notes/0c04b7f0-9f00-4c9c-8474-75f9eca04384/cursor-research-tu_fk3u7gqgzc4nkgsadbxszqnq7k/cursor-findings.md`

## 8. 主要来源
- https://cursor.com （CSS token、页面结构）
- https://cursor.com/docs/agent/agents-window ，/docs/agent/overview ，/docs/agent/plan-mode ，/docs/agent/security/run-modes ，/docs/agent/agent-review
- https://cursor.com/docs/release-notes/agents-window （大量 UI 细节）
- https://cursor.com/blog/cursor-3 ，/changelog/3-0 ，/changelog/3-1 ，/changelog/2-0 ，/changelog/2-3 ，/changelog/1-2 ，/changelog
- https://forum.cursor.com/t/help-keep-undo-and-delete/160666 ，/t/agent-window-layout-vs-vscode-layout/170564 ，/t/agents-window-where-did-the-total-usage-indicator-go/160320 ，/t/how-to-navigate-to-the-changes-made-in-chat-to-accept-or-reject-them/145639
- https://docs.cursor.com/agent/review

## 9. 没能确认的
- 没拿到 getComputedStyle（浏览器环境不能执行 JS），桌面 app 的真实像素值（侧栏宽、行高）只能从截图推断：左栏约 240–280px，对话列约 30–45% 宽。
- 没打开 cursor.com/agents 的登录后界面。
- 产品内的真实动画时长（不是官网复刻）没有直接测到；§4 的数值来自官网 mockup CSS。
