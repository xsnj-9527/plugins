> **权威**：与 `../SKILL.md` 冲突时以 SKILL 为准（v1.2.0 页面铁律）。本文仅供研究。

# ChatGPT 网页端前端设计研究（面向"Agent 应用桌面前端"设计 skill）

调研日期：2026-12-07（JST）。范围：chatgpt.com 未登录界面 + chatgpt.com 线上 CSS 设计令牌 + OpenAI 官方发布页/帮助中心/官方配图。全程未登录、未输入个人信息。

## 0. 证据等级与方法

| 标记 | 含义 |
|---|---|
| **【实测-CSS】** | 直接从 chatgpt.com 当前线上 CSS 包中抽出的变量值（`curl https://chatgpt.com/` → `/cdn/assets/startup-v2/optimized/assets/573e45172f4f.css`、`93851e165f3a.css`，共约 2 MB，5840 个自定义属性，去重清单见同目录 `vars.txt`）。注意：同一变量常有多个值（不同主题、不同产品面如 Codex/桌面 Electron/扩展、不同断点），下文写的是最可能用于主对话界面的那一个，并列出其它值。 |
| **【实测-截图】** | 浏览器打开 chatgpt.com（视口 1920×1440 CSS px，DPR 1），对截图 `chatgpt-step002.png` 做逐像素取样得出。 |
| **【实测-观察】** | 浏览器代理目测/网格测量（只能读截图，无法跑 getComputedStyle），像素值有约 ±8% 误差。 |
| **【官方】** | OpenAI 官方博客 / 帮助中心 / 官方配图描述。 |
| **【推断】** | 我根据以上证据做的推断，未直接验证。 |

局限：
- 未登录看不到：模型选择器、历史会话列表、Projects、Canvas、Agent、Deep Research 实际运行态、点赞/重试/编辑按钮；暗色模式无法切换（站点跟随系统 `prefers-color-scheme`，/settings 未登录报 "Could not load settings"）。这些部分用 CSS 令牌 + 官方说明 + 官方配图补足。
- 浏览器工具只成功导出 1 张截图（空状态）。其余官方产品图从 OpenAI 官网 CDN 下载。

本目录文件：
- `chatgpt-step002.png` — 未登录空状态实拍（1920×1440）
- `chatgpt-official-operator.png` — Operator/agent 官方图：左对话 + "Worked for 2 minutes" 步骤列表，右远程浏览器
- `chatgpt-official-work-plan-mode.png` — ChatGPT Work「Plan mode」官方图：计划卡 + 选项式提问
- `chatgpt-official-work-browser.png` — ChatGPT Work 桌面版内置浏览器官方图：左对话 + 右多标签浏览器 + 产物卡片
- `chatgpt-official-work-sites.png` — ChatGPT Sites 官方图：构建网页 + 实时浏览器预览
- `vars.txt` — 线上 CSS 自定义属性去重清单（可 grep）
- `573e45172f4f.css` / `93851e165f3a.css` / `all.css` — 原始 CSS（可删）

---

## 1. 整体布局

![空状态](chatgpt-step002.png)

### 1.1 侧边栏
- **宽度**：截图中分隔线在 x=259 → **260 px**【实测-截图】。CSS 令牌 `--spacing-token-sidebar: clamp(240px, 275px, min(520px, calc(100vw - 320px)))`【实测-CSS】——即默认约 260–275 px，可拖拽扩展到最多 520 px，并永远给主栏至少留 320 px【推断：clamp 写法说明支持拖拽调宽】。
- **背景**：未登录时与主区同白（取样 #FDFDFD，webp 压缩误差，应为 #FFF），仅靠 **1 px 分隔线**（取样 #E2E2E2）区分【实测-截图】。CSS 里有 `--elevation-sidebar: 0 0 0 .5px var(--color-border-strong), 0 3px 7.5px #00000008, 0 0 16px #00000005`【实测-CSS】，说明登录态/桌面版可用"半像素描边 + 极淡投影"浮起侧栏。
- **折叠**：`panel-left` 线性图标按钮放在侧栏**右上角**（约 x=232,y=26），a11y 名 "Close sidebar / Open sidebar"。折叠后变 **约 56–60 px 的纯图标 rail**，按钮移入 rail 顶部；主栏内容在**剩余空间**里重新居中【实测-观察】。
- **行**：图标 20 px（线性）+ 14 px 文本，行高约 36 px（截图行间距 36 px：77→113→149…），左内边距 ~18 px；hover 才显示浅灰圆角底（≈#ECECEC，圆角 ≈10–12 px）【实测-截图/观察】。CSS：`--radius-token-row: 10px`、`--height-toolbar: 46px`（侧栏头部高度=工具栏高度）、`--sidebar-section-gap: 16–20px`、`--sidebar-navigation-padding-x: 8px`、行内操作（···）默认 `opacity:0`，hover 才显示（`--sidebar-row-action-opacity`）【实测-CSS】。
- **滚动边缘**：侧栏列表上下用 mask 渐隐（`--sidebar-scroll-mask-image`，渐隐 16 px/底部 40 px）而不是硬切或阴影【实测-CSS】。
- **未登录条目**：New chat / Images / Plugins / See plans and pricing ↗ / Help ↗ / Deep research / Settings；底部是登录推广卡（粗体标题 + 灰色说明 + 整宽浅灰胶囊 "Log in"）【实测-截图】。登录态官方说明还有：Search（⌘K）、Projects（可自定义图标+颜色，嵌套会话）、GPTs、会话历史【官方】。

### 1.2 主栏宽度
- **对话列/输入框最大宽 768 px（48rem）**：截图中 composer 边框 x=706→1473，正好 768 px【实测-截图】；CSS `--thread-content-max-width: 48rem`（在 Electron 桌面窗口下明确设置），其它面：40rem（紧凑/扩展）、42rem、60rem、`--container-page-extra-wide: 1440px`；宽块（表格/代码）可以突破到 `--markdown-wide-block-max-width: 56rem / 64rem`【实测-CSS】。
- 列左右 gutter：`--thread-gutter: 16px`，`--chat-gutter: 20px`；composer 比正文左右各外挑 `--composer-inline-overhang: 24px`【实测-CSS】——即输入框比消息列宽一点，视觉上"托住"对话。
- 用户消息气泡最大宽：`--user-chat-width: 70%` 或 `min(456px, 100%)`【实测-CSS】。

### 1.3 顶部栏
- 未登录：**没有实体顶栏**，只有右上角浮动按钮组：黑色实心胶囊 "Log in"（#0D0D0D 底白字）+ 白底细灰边胶囊 "Sign up for free"，高 ≈36 px，字号 ≈14 px/600【实测-截图/观察】。
- CSS：`--height-toolbar: 46px`（另有 `--height-toolbar-sm: 36px`、`--height-toolbar-pane: 40px`）；顶栏下方内容不是用边框分隔，而是一条渐隐遮罩 `--app-shell-content-fade`（工具栏高 + 12 px 的从实到透明渐变）让滚动内容"淡出"到顶栏下【实测-CSS】。
- 登录态顶栏（公开资料）：左侧是模型选择器（"ChatGPT ▾"），右侧分享/临时会话/头像【推断，基于公开截图与 `--composer-dropdown-*`、`model-picker-power-slider` 等变量】。

### 1.4 输入框（Composer）
- **空状态**：垂直居中偏下；标题中心 y≈645/1440（44.8%），输入框中心 y≈730（50.6%）——**标题+输入框作为一组略高于视觉中心**【实测-截图】。
- **形态**：白底胶囊，宽 768 px，高 ≈52 px（边框 y=704→756），圆角=半高（全胶囊）【实测-截图】。CSS：`--composer-radius: 28px`（单行）/ `--radius-4xl` 2rem（多行展开时），`--composer-editor-line-height: 24px`，`--padding-composer-input: 15px 18px 16px`，`--spacing-token-button-composer: 28–36px`【实测-CSS】。
- **边框/阴影**：截图里是 1 px ≈#D2D2D2–#D4D4D4（左右缘取样）+ 外圈柔光（向外 ~15 px 从 #EFEFEF 渐到背景）【实测-截图】。CSS 精确值：`--elevation-composer: 0 0 0 1px #0000000a, 0 2px 8px 0 #0000000a, 0 4px 40px 8px #00000006`（另一版本为 80px 扩散）；暗色：`--elevation-composer-dark: inset 0 0 1px 0 #fff3`（暗色只用内描边，不投影）【实测-CSS】。
- **内部控件**（左→右）："+"（Add files and more，热区 32 px）、占位符 "Ask ChatGPT"（灰 #8F8F8F 左右，16 px）、麦克风（Start dictation）、**32 px 圆形实心按钮**（空输入时=语音模式，蓝 ≈#337DE8 取样；有字时变上箭头 Send；生成中变 Stop）【实测-截图】。官方 ChatGPT Work 图里发送按钮是**黑色实心圆 + 白色上箭头**【官方配图】——说明蓝色是未登录/新版免费面的配色，桌面 Work 面用黑。禁用态 `--composer-primary-disabled-opacity: .35–.4`【实测-CSS】。
- **发送后**：输入框从居中移到视口底部吸附，形状不变；底部 inset `--thread-composer-bottom-inset: 16px`；下方一行 12 px 灰色免责声明【实测-观察/CSS】。
- 输入框可向上长高，上限 = 视口高 − 工具栏 − 底部 inset 等（`--composer-available-height`），附件托盘在框内顶部，附件圆角 = composer 圆角 − 内缩（`--composer-attachment-border-radius`，同心圆角）【实测-CSS】。
- Composer 上方/下方可挂"轨道"（`--composer-rail-above/below`、`--composer-rail-overlap: 12px`）——用于工具 chip、回复引用、模式标签等，与输入框重叠 12 px 形成"抽屉"感【实测-CSS，用途为推断】。

### 1.5 空状态（首屏）
- 标题 "Where should we begin?"：≈28 px（大写 W 帽高 19 px）、**常规字重（非粗体）**、纯黑，**被限制宽度而折成两行**（尽管屏幕很宽）【实测-截图】。
- 输入框下仅一个 chip "Surprise me"：白底胶囊 + 蓝→紫→粉渐变描边与柔光 + 紫色 sparkle 图标，≈156×35 px【实测-截图】。没有一排示例卡片。
- 页底 12 px 灰色法律声明居中。
- 整屏除侧栏外几乎全空：**极度克制**是核心特征。

---

## 2. 视觉系统

### 2.1 配色（中性灰阶 + 极少强调色）
灰阶令牌（亮/暗，`--gray-*` 是对称翻转的）【实测-CSS】：

| 令牌 | 亮 | 暗 |
|---|---|---|
| gray-0 | #FFFFFF | #0D0D0D |
| gray-50 | #F9F9F9 | #131313 |
| gray-75 | #F3F3F3 | #161616 |
| gray-100 | #EDEDED | #181818 |
| gray-150 | #DFDFDF | #1C1C1C |
| gray-200 | #CDCDCD | #212121 |
| gray-300 | #AFAFAF | #303030 |
| gray-400 | #8F8F8F | #414141 |
| gray-500 | #5D5D5D | #5D5D5D |
| gray-600 | #414141 | #8F8F8F |
| gray-700 | #303030 | #AFAFAF |
| gray-800 | #212121 | #CDCDCD |
| gray-1000 | #0D0D0D | #FFFFFF |

语义令牌（主对话面最常见值）【实测-CSS】：
- `--color-surface`（主背景）：亮 **#FFFFFF** / 暗 **#212121**
- `--color-surface-secondary`：亮 #E8E8E8 或 #F9F9F9 / 暗 #303030
- `--color-surface-tertiary`：亮 #F3F3F3 / 暗 #414141
- `--color-text`：亮 **#0D0D0D** / 暗 #FFFFFF 或 #DFDFDF
- `--color-text-secondary`：亮 **#5D5D5D** / 暗 #AAAAAA–#CDCDCD
- `--color-text-tertiary`：亮 **#8F8F8F** / 暗 #AFAFAF
- 边框全是**黑/白透明度**而不是实色：`--color-border: #0000001A`（暗 #FFFFFF26）；`--color-border-light: #0000000D`（暗 #FFFFFF0D）；`--color-border-heavy: #00000026`（暗 #FFFFFF33）
- 用户消息气泡：`--color-background-user-message: color-mix(in oklab, var(--color-text) 5%, transparent)`（≈#F4F4F4 灰）或 `color-mix(var(--user-message-accent-color) 10%)`（强调色 10% 浅染）——未登录实测看到的是浅蓝紫色调，与后者一致【实测-CSS+观察】。
- 强调色：经典 OpenAI 绿 `#10A37F` 仍在令牌里，但当前主强调是蓝（#007AFF/#0E0EFF/#006AFF 等多套主题，accent 可由用户换主题色——CSS 里有十几套 `--color-accent`，对应"个性化强调色"功能）【实测-CSS，主题用途为推断】。
- 引用徽章：每个来源一种淡底 + 深字，如亮 `#E8F3FE / #2C67C5`、`#E4F3EE / #278C5D`，暗 `#0B1F3A / #85B4FE`【实测-CSS】。

结论：**黑白灰为主，透明度描边，色彩只留给"状态/主操作/引用"**。

### 2.2 字体与字号
- 字体栈：`--font-sans-default: -apple-system-body, ui-sans-serif, -apple-system, system-ui, "Segoe UI", Helvetica, "Apple Color Emoji", Arial, sans-serif…`，可被 `--font-ui-family` 覆盖；等宽 `ui-monospace, "SFMono-Regular", "SF Mono", Menlo, Consolas, "Liberation Mono", monospace`；还定义了 `--font-serif: ui-serif, Georgia, Cambria, "Times New Roman"`【实测-CSS】。（旧版用 Söhne，现在主栈是系统字体；渲染时可能仍注入 OpenAI Sans【推断】。）
- 字号阶梯【实测-CSS】：xs 12px（lh 1.333）· sm **14px**（lh 1.43）· base **16px**（lh 1.5）· lg 18px（lh 1.556）· xl 20px · 2xl 24px · 3xl 30px · 4xl 36px；标题令牌 heading-sm 18 / md 16–20 / lg 24 / app 28px。Codex/桌面面用更紧凑的 13px UI 字号、12px 代码字号（`--codex-chat-font-size: 13px`）。
- 字重：400 / **510（medium）/ 590（semibold）** / 700——注意不是整百，是为可变字体微调的值【实测-CSS】。
- 字距：tight −0.025em、tooltip −0.15px、unread badge −0.15【实测-CSS】。
- 行高：snug 1.375、normal 1.5、relaxed 1.5/1.625【实测-CSS】。
- 实际应用：正文 16px/1.5，侧栏 14px，标题 28px 常规字重，免责 12px【实测-截图】。

### 2.3 圆角
令牌【实测-CSS】：2xs 2px · xs 2–4px · sm 4–6px · md 6–8px · lg 8–10px · **xl 12px** · **2xl 16px** · 3xl 20–24px · 4xl 24–32px · full 9999px；组件：行 `10px`、composer `28px`、对话框 `16–24px`（`--radius-form-dialog: 24px`）、建议菜单 `20px`、菜单项 `12px`、按钮多数 `full`（胶囊）。
规律：**可点击的小控件用胶囊，容器用 12–24px 大圆角，嵌套元素用同心圆角（外圆角 − 内边距）**。

### 2.4 阴影 / 层级
【实测-CSS】
- `--shadow-xs: 0 1px 2px 0 #0000000d`
- `--shadow-sm: 0 1px 2px -1px #00000014`
- `--shadow-md: 0 2px 4px -1px #00000014`
- `--shadow-lg: 0 4px 8px -2px #0000001a`
- `--shadow-xl: 0 8px 16px -4px #0000001f`
- `--shadow-2xl: 0 16px 32px -8px #00000030`
- `--shadow-card: 0 4px 16px 0 #0000000d`
- `--elevation-stroke: 0 0 0 .5px var(--color-border-strong)` ——**半像素描边**代替 1px border
- `--elevation-prominent: stroke + 0 3px 7.5px #0000000a, 0 0 20px #0000000d`
阴影都非常淡（2–8% 黑），主要靠 0.5px 描边 + 大半径低不透明度的"雾"来浮起。暗色基本不投影，改用内发光描边。

### 2.5 图标
- 线性（outline）图标，20 px 为主（侧栏、composer），行内/操作 16 px（`--icon-leading-size: 16px`），描边约 1.5–2 px，圆头【实测-截图/CSS】。
- 图标按钮无边框无底色，hover 出浅灰圆形/圆角底。

---

## 3. Agent 特有组件

### 3.1 流式输出
- 首 token 前：回复列左侧一个**小实心圆点脉冲**（≈8–10 px，蓝）【实测-观察】。CSS：`.pulsing-dot{animation: token-pulsing-dot 1.25s infinite ease-in-out}`，关键帧 `scale(1) → scale(1.25) → scale(1)`，页面隐藏时 `animation-play-state: paused`，并尊重 `prefers-reduced-motion`【实测-CSS】。
- 文本出现：浏览器目测为连续追加短块、无块状光标【实测-观察】。但 CSS 里有完整的**逐块淡入**机制：`[data-markdown-animated]` 下的段落/列表等 `animation: motion-fade-in var(--animation-duration-streaming-text) cubic-bezier(.37,.55,.86,.88) both`，**流式文本淡入时长 0.7s**，列表 marker 用 `color: transparent → 实色` 同参数动画，代码/嵌入块用 `opacity 0→1 + scale(.98→1)`，0.18s ease-out【实测-CSS】。即：**新文本以 700ms 的透明度淡入叠加，而不是打字机光标**（0.7s 很长，所以肉眼看像"平滑生长"而不是"闪现"）。
- 回复无气泡、无头像，左对齐纯文本；用户消息右对齐、浅底胶囊气泡（≈18–20px 圆角，padding ≈10/16px）【实测-观察】。
- 屏幕阅读器：每条消息有视觉隐藏 h4 "You said:" / "ChatGPT said:"【实测-观察】——值得学。

### 3.2 思考 / 推理块
- 思考中：一行灰色标签（"Thinking"）带**文字 shimmer**，可能附动态短句（当前在做什么）；结束后折叠为 **"Thought for Ns"**（agent 场景为 **"Worked for N minutes ⌃"**），点击展开【官方配图 + 第三方拆解，aiuxplayground / digestibleux】。较新版本点击后在**右侧边栏**展开完整推理/活动（带计数）【第三方报道，推断】。
- Shimmer 实现【实测-CSS】：
  - `.loading-shimmer` 把文字颜色换成主色，并派生次级色 55%、三级 35%、四级 18% 透明；
  - `@keyframes loading-shimmer { 0% {background-position:-100% 0} to {background-position:250% 0} }`（背景渐变扫过文字，background-clip:text）；
  - 另一种 `.loading-shimmer-mask`：用 mask 渐变（白 → #fff7（≈47% 不透明）→ 白，带宽 ±30%）扫过，`animation: loading-shimmer-mask 2.8s ease infinite`；页面隐藏时暂停。
- 折叠展开用 grid-rows 或高度过渡，`--transition-duration-relaxed: .3s`【推断】。

### 3.3 工具调用展示
- 折叠块内是**一列简短动词短语**（"Navigating to TripAdvisor website"、"Searching for historic Rome tours"、"Closing pop-up, continuing tour search"），左侧一条细竖线串起，像时间线；不显示原始 JSON【官方配图 operator】。
- 搜索类工具折叠成 "Searched N websites"，点开为 Activity 侧栏/来源列表【第三方拆解】。
- Codex：任务里显示进度消息（"Starting container"、"Reading AGENTS.md"、"Running a command"），可看 Logs（终端输出）与 Diff（绿增红删），列表里显示每个任务的 +/- 行数与 PR 状态【官方/教程】。

### 3.4 任务进度 / 步骤 / 计划
- **Plan mode（ChatGPT Work）**：先产出带 "Plan" 标签的卡片（标题、Summary），卡片右上角下载/复制/点赞图标；下面是**选项式澄清问题卡**："What should the sales playbook become?"，编号圆圈 1/2/3 + 粗体选项名 + 灰色说明 + "Recommended" 灰底标签，最后一行 "✎ No, and tell ChatGPT what to do differently"；右上 "< 1 of 3 >" 分页多个问题【官方配图】。卡片：白底、≈16px 圆角、0.5–1px 浅灰描边、选中行浅灰底。
- **Deep research**：先澄清问题 → 生成可编辑研究计划 → 运行时侧栏显示步骤摘要与来源、顶部细进度条，可中途打断/改来源 → 全屏报告视图（左目录、右可展开引用列）【官方帮助中心 + MacRumors 2026-02】。
- **Agent**：屏幕上"旁白"（on-screen narration）实时说明在干什么；可中途插话、暂停、要进度摘要、停止并拿部分结果；完成后手机推送【官方】。

### 3.5 文件与产物（Canvas / 侧栏）
- **Canvas**：左聊天 + 右编辑区并排；写作模式像文档，代码模式带行号；右下角浮动"快捷操作"菜单（Suggest edits、Adjust length 滑杆、Reading level 滑杆、Final polish、Add emoji；代码：Review、Add logs、Add comments、Fix bugs、Port to language）；选中文本可就地提问；有版本回退（back 按钮）与 diff 视图；粘贴长内容时 composer 右上角出现"在 Canvas 打开"快捷键【官方 + Verge/Coursera】。
- **产物卡片**：回复内嵌一个小卡片（文件图标 + 文件名 + 类型小字 + 右侧 "Open ▾" 分体按钮），≈12px 圆角、浅灰描边【官方配图 work-browser】。
- CSS 中 `panel-animated [data-panel]` 用 `width/max-width var(--transition-duration-relaxed=.3s) ease` 做分栏宽度动画，拖拽中取消过渡，reduced-motion 下取消【实测-CSS】。`--thread-floating-panel-width` 等变量说明对话可以收窄为浮动面板与右侧大面板并存【推断】。

### 3.6 浏览器 / 代理执行画面
- 右半屏嵌入**完整浏览器 chrome**：多标签条（favicon + 标题 + ×）、后退/前进/刷新、地址栏居中显示域名；左侧对话保持可读【官方配图 operator / work-browser】。
- 远程浏览器窗口自身带圆角与淡阴影，放在浅色背景上像"一块屏幕"。
- **Takeover（接管）**：遇到登录、支付、验证码时让用户接管浏览器，此时模型不截图不记录；**Watch mode**：敏感站点（邮箱、金融）要求用户在旁监看【官方】。

### 3.7 审批 / 确认
- 原则：任何"有后果"的操作（下单、发邮件）在最后一步前停下请求确认；可显示草稿让用户看【官方】。
- 形态：与 Plan mode 同一套"问题卡 + 选项"语言（编号选项、推荐标签、"其他/告诉我怎么改"自由输入）【官方配图，推断适用于确认】。

### 3.8 引用来源
- 行内来源 chip（来源名 pill，hover 出预览卡），每个来源分配一组淡底深字配色（见 2.1 `--citation-badge-*`）；末尾 "Sources" 按钮打开右侧来源列表【实测-CSS + 第三方拆解】。`--color-background-attribution-highlight` 用于 hover 引用时高亮正文对应句【实测-CSS，用途推断】。

### 3.9 停止 / 重试 / 编辑
- 生成中发送按钮原位变 **Stop**（同尺寸圆，白色圆角方块图标）【实测-观察】；CSS 有 `--color-background-activity-stop-hover`【实测-CSS】。
- 回复下方操作行：复制、赞、踩、分享、更多（···，含重试/换模型重试）；16 px 灰色线性图标、间距 ≈12px【官方配图 work-browser + 实测（未登录仅 Copy/Share）】。操作行在旧消息上 hover 才显示【推断】。
- 用户消息：hover 显示复制/编辑；编辑后形成分支，"< 2/2 >" 切换版本【公开行为，推断】。

### 3.10 模型/模式切换
- 顶栏左侧模型选择器 + composer 里的 "+" / Tools 菜单（agent mode、deep research、canvas、图像、web search），也支持斜杠命令 `/agent`、`/canvas`、`/Deepresearch`【官方】。选中的模式以 chip 形式出现在 composer 内（`--composer-mode-color`）【实测-CSS】。
- CSS 存在 `model-picker-power-slider`——推理强度用**滑杆**（Instant → Extra High）而不是下拉列表【实测-CSS + 官方 Intelligent UI 说明】。

---

## 4. 动效

【实测-CSS】令牌：
| 令牌 | 值 | 用途（推断） |
|---|---|---|
| `--transition-duration-basic` | **150ms** | hover、颜色、默认过渡 |
| `--transition-duration-moderate` | 200ms | 菜单/弹层 |
| `--transition-duration-relaxed` | **300ms** | 侧栏/分栏宽度、折叠块 |
| `--animation-duration-streaming-text` | **700ms** | 流式文本淡入 |
| 嵌入块入场 | 180ms ease-out，opacity 0→1 + scale .98→1 | 代码块、卡片 |
| 脉冲点 | 1.25s ease-in-out 无限，scale 1→1.25 | 首 token 前 |
| shimmer mask | 2.8s ease 无限 | "Thinking…" |
| spin | 2s steps(60) | 加载圈（60 步离散旋转，省 GPU） |
| pulse | 2s cubic-bezier(.4,0,.6,1) | 骨架 |

缓动【实测-CSS】：
- 默认 `cubic-bezier(.4,0,.2,1)`
- `--cubic-enter: cubic-bezier(.19,1,.22,1)`（expo-out，入场）
- `--ease-enter-snappy: cubic-bezier(.23,1,.32,1)`
- `--cubic-exit: cubic-bezier(.8,0,.4,1)`，`--cubic-exit-snappy: cubic-bezier(.65,0,.4,1)`
- `--cubic-move: cubic-bezier(.65,0,.35,1)`（位移/布局）
- `--ease-spring-snappy: linear(0, .086, .2539, .428, .5786, .698, .7879, .8534, .8998, .9323, .9546, .9697, .98, .9868, .9913, .9943, .9963, .9976, .9985, 1)`（用 CSS `linear()` 模拟无回弹弹簧）
- 流式淡入专用 `cubic-bezier(.37,.55,.86,.88)`

其它：
- 所有装饰动画受 `--decorative-animation-play-state` 控制，`:root[data-document-hidden]` 时暂停；全部提供 `prefers-reduced-motion` 降级【实测-CSS】。
- 侧栏开合：主栏重新居中，宽度过渡 ≈300ms【CSS + 观察，时长推断】。
- 滚动边缘统一用 mask 渐隐（`edge-fade`、`horizontal-scroll-fade-mask` 带 8 段缓动渐变），用 `animation-timeline: scroll()` 驱动【实测-CSS】。
- 空状态 → 对话态：composer 从中间滑到底部【实测-观察】。

---

## 5. 值得学 / 该避免

### 值得学
1. **一个 768px 阅读列 + 输入框略宽 24px** 的骨架：所有消息、工具步骤、确认卡都在同一列里，复杂产物才开右侧面板。
2. **透明度描边（#0000001A）+ 0.5px elevation-stroke + 极淡大半径阴影**：亮暗模式一套令牌自动适配，界面"轻"。
3. **工具调用 = 一行人话动词短语 + 折叠成"Worked for N min"**：默认不打扰，想看能展开；不暴露 JSON。
4. **澄清/计划/确认统一成"问题卡"**：编号选项 + Recommended 标签 + "不，换个做法"自由输入 + 多问题分页。对 Agent 审批非常好用。
5. **按钮原位变形**（语音 → 发送 → 停止），主操作永远在同一个 32px 圆里，肌肉记忆稳定。
6. **动效有令牌、有降级**：150/200/300ms 三档 + 专用流式 700ms 淡入；隐藏标签页暂停装饰动画；reduced-motion 全覆盖。
7. **浏览器执行画面做成真实浏览器 chrome**（标签、地址栏），用户一眼知道 Agent 在哪个网站；有接管/监看模式。
8. a11y：每条消息有隐藏标题，图标按钮都有可读名字。
9. 同心圆角（附件圆角 = 外框圆角 − 内缩）、滚动 mask 渐隐代替分割线。

### 该避免 / 不适合照搬
1. **空状态过于空**：一个标题 + 一个输入框 + 一个"Surprise me"，对 Agent 应用来说用户不知道它能做什么；桌面 Agent 应给"最近任务 / 可用工具 / 继续上次"之类入口（不必是花哨卡片）。
2. **"Surprise me" 的蓝紫粉渐变描边 + 光晕、蓝色发送钮**：与 Zheng 偏好的克制、反蓝紫霓虹风格冲突；整体系统本身是中性的，渐变只是营销点缀，不要学。
3. **重度依赖系统字体、无个性**：可读性好但没有气质；若做"有艺术感"的界面应在标题/空状态用衬线（CSS 里 OpenAI 自己也保留了 `--font-serif` 令牌）。
4. **令牌体系过度膨胀**：同一变量在不同产品面有 5–7 个值（`--composer-border-radius` 就有 5 种），自己做 skill 时要收敛为一套。
5. **推理折叠信息太少**："Thought for 5s" 对长任务不够，需要显示当前步骤、已用时间、可暂停；ChatGPT 自己在 agent 里也改成了步骤列表 + 侧栏。
6. **工具/模式藏在 "+" 菜单和斜杠命令里**，可发现性差；桌面端空间足够，应把当前模式和可用工具做成可见 chip。
7. 0.7s 的流式淡入在高速输出时会让多段同时半透明，读起来发虚；建议 200–400ms。
8. 未登录态右上角黑色实心 "Log in" 是转化导向的视觉重心，Agent 桌面应用里不要让账户类按钮抢主操作的视觉权重。

---

## 6. 可直接放进 skill 的参数速查（建议值，来源见上）

```
布局
  sidebar: 260px（可拖 240–520），折叠 rail 56–60px，行高 36px，行圆角 10px，hover #0000000A
  toolbar: 46px，无实体边框，内容滚动用 12px 渐隐遮罩
  thread max-width: 768px；宽块 896–1024px；gutter 16–20px
  composer: 宽 = 列宽 + 2×24px；单行高 52–56px；圆角 28px（单行）/ 24–32px（多行）
            主按钮 32px 圆；底部 inset 16px；阴影 0 0 0 1px #0000000a, 0 2px 8px #0000000a, 0 4px 40px 8px #00000006
  user bubble: max 70% 或 456px，背景 text 色 5% 混合，圆角 ~20px，padding 10/16px
颜色（亮/暗）
  surface #FFF/#212121；surface-2 #F9F9F9/#303030；surface-3 #F3F3F3/#414141
  text #0D0D0D/#FFF；text-2 #5D5D5D/#CDCDCD；text-3 #8F8F8F/#AFAFAF
  border #0000001A/#FFFFFF26；light #0000000D/#FFFFFF0D；heavy #00000026/#FFFFFF33
字体
  12/14/16/18/20/24/30/36；正文 16/1.5；UI 14；字重 400/510/590/700；tight −0.025em
圆角  4 / 8 / 12 / 16 / 24 / full
阴影  xs 0 1px 2px #0000000d … card 0 4px 16px #0000000d … 2xl 0 16px 32px -8px #00000030；描边 0.5px
动效  150 / 200 / 300ms；enter cubic-bezier(.19,1,.22,1)；exit (.8,0,.4,1)；move (.65,0,.35,1)
      流式淡入 700ms cubic-bezier(.37,.55,.86,.88)（建议自用 250–400ms）
      首 token 脉冲点 1.25s scale 1→1.25；Thinking shimmer 2.8s；隐藏页暂停；reduced-motion 降级
```

## 7. 来源
- https://chatgpt.com/ 及其 CSS：`/cdn/assets/startup-v2/optimized/assets/573e45172f4f.css`、`93851e165f3a.css`（2026-12-07 抓取）
- https://openai.com/index/introducing-chatgpt-agent （旁白、接管、确认、Watch mode）
- https://openai.com/index/introducing-operator （takeover、user confirmations、watch mode；官方配图）
- https://openai.com/chatgpt-work/ （Plan mode、内置浏览器、Sites 官方配图）
- https://openai.com/index/introducing-canvas 、https://help.openai.com/en/articles/6825453-chatgpt-release-notes （Canvas 并排、快捷菜单、composer 右上角 Canvas 快捷）
- https://help.openai.com/en/articles/10500283-deep-research-faq 、https://www.macrumors.com/2026/02/11/chatgpt-deep-research-mode-document-viewer/ （计划可编辑、实时进度、全屏报告目录+引用列）
- https://help.openai.com/en/articles/10169521-projects-in-chatgpt （Projects：侧栏、图标+颜色、来源、设置）
- https://openai.com/index/introducing-codex 、https://proflead.dev/posts/openai-chatgpt-codex-tutorial/ （Codex 任务列表、日志、diff、PR）
- https://aiuxplayground.com/teardowns/chatgpt/output 、https://www.digestibleux.com/p/how-ai-models-show-their-reasoning （"Thought for Ns" 折叠、闪动标签）
