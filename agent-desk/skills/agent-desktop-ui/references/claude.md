> **权威**：与 `../SKILL.md` 冲突时以 SKILL 为准（v1.2.0 页面铁律）。本文仅供研究。

# Claude（claude.ai / Claude Desktop / Claude Code 桌面版）前端设计研究

> 用途：为"Agent 应用桌面前端"设计 skill 提供参考。整理日期 2026-12-07。
>
> **可信度标签**
> - **[逆向]** 社区从生产 CSS / Electron app.asar 里读出的 token 数值（数值精确，但非官方文档；不同时期版本会变）
> - **[官方]** Anthropic / Claude 官方博客、帮助中心、文档
> - **[浏览器]** 本次用浏览器打开 claude.ai 登录页 / claude.com / anthropic.com 实看（无法执行 JS 取 getComputedStyle，数值为截图几何估算，±10%）
> - **[推断]** 根据以上材料推断，未直接验证
>
> **重要提醒：Claude 有两代/两套 token。** ① "经典米白"一代（2024–2025，claude.com 官网至今沿用）：页面底 `#faf9f5`、暖米色阶；② 2026 年 App/桌面 2.0 之后：底色退为近中性的 `#f8f8f6`（web）/ `#FCFCFB`（Desktop 2.0），暗色 `#1f1f1e`/`#151515`。下文都会标出是哪一代。

---

## 0. 一句话设计语言

"温暖、安静、文学感的写作室"，不是科技控制台：暖灰（色相约 48–60°）表面 + 衬线体问候与回复 + 唯一的陶土橘（clay）品牌色 + 0.5px 发丝线 + 几乎不用阴影 + 手绘插画/星芒。品牌团队四个关键词：intelligent, warm, unvarnished, collaborative（来源：engineeredbygaurang.com 引述品牌团队）。设计负责人原话："leans into the imperfections of human, handmade things… warmth and tactility"（Kinfolk 采访 Everett Katigbak）。[官方/采访]

---

## 1. 整体布局

### 1.1 App Shell（claude.ai web）[逆向]
| 部位 | 数值 |
|---|---|
| 侧边栏宽（展开） | **288px（18rem）**；收起为 **3.05rem ≈ 49px** icon rail |
| 侧边栏底色 | 与主栏**同底**（bg-100），只靠右侧 `0.5px hsl(border-300 / 15%)` 发丝线分隔，不靠换色造层级 |
| 侧栏导航项 | 高 32–33px，内距 6×16px，圆角 8–9px，12–14px 字；hover 用低透明度填充 |
| 侧栏结构 | 顶：wordmark + 搜索 + 收起；"New chat"（clay 圆形 + 图标）；Chats / Projects / Artifacts / Customize；"Products"区（Code、Cowork、Design）；Starred / Recents（14px 单行截断，text-200 色）；底：头像 + 名字 + 套餐；右上 Use incognito |
| 主对话栏宽 | **max-w-3xl = 48rem = 768px**（亦见 42rem/672px 档；第三方插件文称默认约 720px） |
| 右上浮动工具栏 | `absolute top-3 right-3`（12px），z-header |
| Composer 最大高度 | 24rem = 384px，超出内部滚动；最小约 48px |
| z-index 刻度 | header 20 / sidebar 30 / modal 40 / dropdown·overlay·tooltip 50 / toast 60 |
| 断点 | Tailwind 640/768/1024/1280/1536 + 自定义 350/500/1000 |
| 设置 | 不是独立页，是 modal（`#settings/*`）：**960×720，圆角 12px**，左侧 ~167px 导航 + 右侧设置行（label 左 / 控件右 / 行距 12px / 底部 1px 5% 发丝线） |
| 列表页（Projects/Artifacts） | serif 大标题 + 次要控件（Sort ⌄）+ 黑底主按钮 + 整宽搜索 + 卡片网格 |
| 空状态（列表页） | 居中单色线稿 pictogram + serif 短标题（如 "What will you build with artifacts?"）+ sans 说明 + 一个按钮 |

来源：5j54d93.github.io/Claude-Design-System（§7.17、§10）；tastekit.dev/apps/anthropic/app/DESIGN.md；open-claude-ui v1/01。

### 1.2 Desktop（Electron）特有 [逆向]
- macOS 红绿灯左侧留 **74px**；标题栏拖拽带 **45px**；按钮区 `draggable-none`。
- 失焦窗口：`[data-window-active=false]` 时主按钮/品牌填充换成灰色（`--cds-fill-primary: gray-450`）——桌面原生质感细节。
- Desktop 2.0 密度两档：舒适 / 紧凑。控件高 **32px（紧凑 24px）**；间距阶梯 **8/12/16/28/40（紧凑 6/8/12/20/32）**；1.x 为 4/8/12/16/24。
- 顶部 Chat / Cowork / Code 模式切换（Desktop 顶部双/三向 toggle）。[官方 docs + weloveclaude.com]

### 1.3 输入框（Composer）形态
- **位置**：空状态时居中于上 1/3，与问候语组合；对话中固定底部。宽度 ≈ 主栏（空状态约 660px 实测于 1512px 宽视窗）。[逆向-tastekit]
- **外观（亮）**：白底 `bg-000`；**无实线 border**，用 `box-shadow: 0 0 0 .5px hsl(border/30%), 0 4px 20px hsl(black/3.5%)`——发丝 ring + 极淡投影。[逆向]
- **外观（暗）**：抬升底 `#2c2c2a`（或 `#30302e`），**无阴影**，靠明度差抬升。[逆向]
- **圆角**：web 版 **20px**；Desktop 2.0 收紧为 **14px（紧凑 12px）**。[逆向]
- **内部布局**：上方多行 textarea（placeholder 16px，弱化色）；下方一行"下巴（chin）"：左 `+`（Add files, connectors…；Research、Web search 开关在此菜单）→ 风格/工具；右：**模型 + 思考强度 chip**（如 "Sonnet 4.6 · Low ⌄"，14px）、麦克风（按住说话）、语音模式、发送（有内容时填 clay 色）。[逆向+官方]
- **下方风格 chips**：Code / Write / Learn / Life stuff / Claude's choice，pill，h32 / 圆角 8 / 14px，icon+文字。[逆向]
- **交互**：Enter 发送、Shift+Enter 换行；**IME 合成结束后 500ms 内的 Enter 被忽略**（中日韩输入法防误发）。chin 按钮视觉 24px、点击区通过负 margin 扩到 32px。[逆向]

### 1.4 空状态首屏 [逆向+浏览器]
- 极简：**clay 星芒 + serif 问候语**（"Welcome, 名字" / "Good evening, 名字" 一类）+ composer + 一行建议 chip。不放卡片、不放 dashboard。
- 问候语：Anthropic Serif **40px / 行高 60px / 字重 300（light）**；暗色模式色 `#c3c2b7`（刻意不用纯白、不加粗）。
- 登录页（未登录 claude.ai，**[浏览器]** 实看）：左侧 serif 大标题 "Question what's next"（字重约 400，约 42–48px）+ 副标 "Your thinking partner for big ambitions" + 登录卡（Google / Apple / 邮箱，按钮约 36px 高、圆角约 8px、黑底主按钮、浅灰底次按钮，输入框浅灰填充无描边）；右侧圆角视频面板。

### 1.5 Artifact 分屏 [官方+逆向+浏览器]
- Artifact "opens beside your conversation"（官方帮助中心原话）。面板在右侧，**对话栏约 55–60% / 面板约 40–45%**（官方视频帧估算 [浏览器]）；另一观察称面板可占到窗口约 2/3（interfacelineage.com）。
- 分隔条可拖动；**双击回到 50/50；拖到边缘 18% 内自动折叠**；拖动时给 iframe 加遮罩防丢指针。[逆向]
- 面板头部：左上 **Preview / Code 切换**（眼睛 / 代码括号图标）；版本下拉（每次修改生成新版本，可回看旧版）；右上 Share（旧版为 Publish）、复制/下载、关闭 X。[官方+第三方教程]
- 2026 新 artifacts（Docs/Slides/Design/Sheets/Whiteboard/Motion）：面板内是可直接编辑的画布——选中对象有**蓝色**选框+方形手柄、浮动格式工具栏；评论线程里 "@Claude" 蓝色 pill；"Claude's edits are outlined as they land"（Claude 的修改落地时有描边高亮）。**蓝色 = 选择/交互，橘色 = 品牌**。[浏览器 看官方视频]
- 安全：artifact 跑在 sandbox iframe（无 allow-same-origin），用 postMessage 通信，只接受真实用户点击触发的消息。[逆向]

### 1.6 Claude Code 桌面版布局 [官方]
- 每个对话 = 一个 **session**（独立历史 + 项目文件夹）；侧栏列出所有活跃/最近 session，可按**状态 / 项目 / 环境**筛选、按项目分组；PR 合并后自动归档。
- **所有 pane 可拖拽排布**：chat、diff、浏览器预览、终端、文件编辑器，自由成网格。
- **Side chat**（⌘+;）：从主线程分支提问，读取主线程上下文但不回写。
- 三种视图模式：**Verbose / Normal / Summary**——从"完整看到工具调用"到"只看结果"。
- 用量按钮：同时显示上下文窗口与 session 用量。tasks pane 看子 agent 和后台命令。
- 权限模式选择器：**Manual（每次问，展示 diff 接受/拒绝）/ Accept edits / Plan / Auto（后台分类器把关）/ Bypass permissions（默认隐藏）**；按文件夹记忆。
- Diff 视图：行号旁 hover 出 `+` 写行内评论，评论排队、随下一条消息一起发给 Claude。
来源：claude.com/blog/claude-code-desktop-redesign（2026-04-14）、code.claude.com/docs/en/desktop、kipt.me/guides/claude-code-desktop。

---

## 2. 视觉

### 2.1 配色

**品牌色（命名来自 Brandfetch / Mobbin / 官方 brand skill）** [官方/第三方汇总]
| 名称 | Hex | 用途 |
|---|---|---|
| Clay / Japonica（主品牌橘） | **#D97757** | 星芒、品牌标、New chat 图标、发送；Anthropic 公开 brand-guidelines skill 里的主色 |
| Clay emphasized / brand（亮色主题按钮） | **#C6613F** | hover / pressed；Desktop `--brand` |
| Crail（Mobbin 记录的旧主色） | #C15F3C | 旧版 |
| Clay interactive（官网 CTA） | #C96442 | claude.com |
| Pampas | **#F4F3EE** | 旧版暖米背景 |
| Cloudy | #B1ADA1 | 中灰 |
| Tuatara | #373734 | 深灰文字 |
| Ivory | #FAF9F5 | 官网/经典 App 页面底 |
| Slate（品牌黑） | #141413 | 主文字 |
| Oat | #E3DACC | 次要品牌色 |
| 辅助色 | Sky #6A9BCC、Olive #788C5D、plum #827DBD（Pro 套餐强调）、mineral #629987、cactus #BCD1CA、heather #CBCADB | 仅插画/pictogram/套餐，不进 chrome |

**App 亮色（经典米白一代，claude.com 与 2025 claude.ai）** [逆向]
| token | Hex | 角色 |
|---|---|---|
| bg-000 | #ffffff | 卡片、输入框、最上层 |
| bg-100 | **#faf9f5** | 页面主底 |
| bg-200 | #f5f4ed | 次层、侧栏、hover |
| bg-300 | #f0eee6 | 区块底、按下 |
| bg-400/500 | #e8e6dc | 更深层 |
| text-000/100 | #141413 | 主文字 |
| text-200/300 | #3d3d3a | 次要 |
| text-400/500 | #73726c | 弱化 / placeholder |
| border-300 | #d1cfc5 | 输入框边 |
| border-400 | #b0aea5 | 主边框 |

**App 亮色（2026 一代，claude.ai 现行）** [逆向，2026-06]
bg-000 #ffffff / bg-100 **#f8f8f6** / bg-200 #f4f4f1 / bg-300 **#efeeeb**（= 用户消息泡泡）/ bg-400 #e6e5e0；text-000 #121212 / text-200 #373734 / text-400 #7b7974。Desktop 2.0 画布 **#FCFCFB**；文字阶 #0b0b0b / #52514e / #898781。

**App 暗色** [逆向]
| token | 2025 经典 | 2026 现行 |
|---|---|---|
| bg-000（抬升/composer） | #30302e | **#2c2c2a** |
| bg-100（页面） | #262624 | **#1f1f1e**（Desktop 2.0：#151515） |
| bg-200（侧栏/凹陷） | #1f1e1d | #171716 |
| bg-300 | #141413 | #121212 |
| text 主 | #faf9f5 | #f8f8f6 |
| text 次 | #c2c0b6 | #c3c2b7 |
| text 弱 | #9c9a92 | #97958c |
| 发丝线 | — | `rgba(228,228,215,.15)` 0.5px |

**关键规则** [逆向]
- 所有颜色存为**不带 hsl() 的 HSL 三元组**，用时组合透明度：`hsl(var(--border-200) / 30%)`。
- **边框几乎从不用不透明色**：亮模式近黑 `#1f1e1d`、暗模式米白 `#dedcd1`，配 10–30% 透明度。常用：标准边框 /30%，卡片发丝 /15%。
- clay 是**唯一的动作/品牌色**；**accent（链接、focus、选择）是蓝色**：亮色 accent 文字 `#184f95`、边框 `#86b6ef`；`::selection` 在 App 里是蓝底白字（官网是 clay 50%）。
- 主按钮是**黑底白字**（暗色反转为白底黑字），不是橘色——橘色只用在品牌按钮/发送等少数点。
- 代码块：**One Dark 深色岛**（`#282c34` 底，亮暗模式同用）；Desktop 代码块 12px 圆角、36px 头部。
- 状态点：`--dot-ready` 蓝、`--dot-awaiting` 黄（异步任务状态）。
- 暗色**无纯黑、无蓝黑**，暖灰色相 60°。

### 2.2 字体
| 时期 | 无衬线（UI） | 衬线（标题/回复） | 等宽 |
|---|---|---|---|
| 2023–2025（Geist 品牌） | **Styrene A/B**（Commercial Type） | **Tiempos Text**（Klim）；显示用 **Copernicus**（Galaxie Copernicus） | JetBrains Mono |
| 2025-11 之后至今 | **Anthropic Sans**（可变 300–800） | **Anthropic Serif**（可变 300–800 + opsz 光学尺寸轴；Display/Text 两种样式） | **Anthropic Mono** |
（由 BSPK 定制，是 Styrene/Copernicus 的演化；archive 显示 2025-09-01 仍是 Styrene/Tiempos，2025-11-26 已换新字体。[第三方考证：fontalternatives.com、maketypework.com]）

**claude.ai 最具辨识度的排版决策** [逆向+第三方实测]
- **Claude 的回复用衬线体（Anthropic Serif 16px/24px，容器行高 1.65rem ≈ 26.4px，w400）**；**用户消息和 UI 用无衬线**。用户可在 Settings › Appearance › Chat font 改为系统字体或 Dyslexic friendly。
- UI 正文 14px / 行高 1.5（20–21px）；16px 用于正文/输入框；12px 用于小标签。
- 字级：Display 2.375rem(38px)/w330；Title 1.75rem(28px)/500；Heading 1.5rem(24px)/500；行内 code 0.813rem(13px)。
- 问候语：Serif 40/60/**300**。登录页/官网大标题：Serif，light–regular，负字距少量。
- **暗色模式整体降字重**（补偿亮字在暗底上的视觉增粗）：normal 430→400、base-bold 500→460、medium 550→510、semibold 580→540、bold 600→530、display 330→290。
- 等宽关闭连字（`"calt" 0, "liga" 0`）；全站 antialiased；serif 标题 `font-variation-settings: "opsz" 20–48`。
- 开源替代：sans → Inter；serif → **Source Serif 4**（有 opsz）/ Newsreader / Tiempos；mono → JetBrains Mono。

### 2.3 圆角 [逆向]
| 元素 | 值 |
|---|---|
| 徽章/小 tag | 2–4px |
| 按钮、菜单项、输入、侧栏项 | **8px**（大按钮 0.6rem ≈ 9.6px） |
| 用户消息泡泡 | **12px**（= --cds-radius + 4px） |
| popover 菜单、设置 modal、代码块 | 12px |
| 容器 | 16px |
| 营销卡片 / toast | 24px（rounded-3xl） |
| Composer | web **20px** / Desktop 2.0 **14px** |
| 头像、+ 号按钮、pill | full |

### 2.4 阴影与边框 [逆向]
- 边框宽度：**0.5px 发丝线（招牌）**、1px 输入框、2px focus ring。
- 原则：**只有"浮在内容上"的层才有阴影**（menu / composer / modal / toast），且都是"0.5–1px ring + 一道极淡投影"；普通表面只靠 0.5px 发丝线 + 底色分层。暗色基本不用阴影，用明度差抬升。
- 刻度：shadow-sm `0 1px 2px black/5%`；md `0 2px 8px black/8%`（暗 /24%）；card `0 4px 20px black/4%`；pop（modal）`0 25px 50px -12px black/25%`。
- shadow-menu：`0 0 0 1px border/10%, 0 8px 24px black/12%, 0 2px 6px black/8%`（radius 12px，bg-000）。
- shadow-composer：`0 0 0 .5px border/30%, 0 4px 20px black/3.5%`。
- Focus ring：常驻透明 2px outline 占位（防跳动），`:focus-visible` 显示蓝色 accent/70%。
- 遮罩 black/50–80%；Disabled = opacity .5；滚动条 thumb text-500/80、圆角 1em、透明边留白。
- 滚动区边缘 **28px 渐隐 mask**（滚到顶部时顶边不渐隐）。

### 2.5 按钮 [逆向]
- 基底：`border 0.5px`，`transition 100ms`，**`active:scale(0.985)`**（招牌按压微动效），字重 500（暗 460）。
- 尺寸：中 h36 / px16 / r8；大 h44 / px20 / r9.6；小 h28 / px12。
- 变体：primary 黑底白字；secondary 透明 + border/30% 发丝框；ghost 透明，hover 底 bg-300；danger；claude（clay 底）。

### 2.6 图标 [逆向]
- UI chrome 图标主要是**可变图标字体 `Anthropicons-Variable`**（PUA 码位，20px，currentColor）；少数 inline SVG（wordmark、星芒、语音波形、incognito 幽灵带内嵌 CSS 动画、Cowork 光标 `cursor-glow` 带 clay 色 drop-shadow）。风格 chips 用 Phosphor 图标（256 viewBox）。
- 线性、单色、细笔画，20px 网格。

### 2.7 插画 [官方/采访]
- Geist 设计的品牌体系：**高对比、人文感的手绘线稿插画**（交织的手、神经网络节点、人形剪影），暖石色 / 黑 / 陶土色。"look like doodles from a notebook"。
- App 内的 pictogram：大型几何线条 SVG（500×500 viewBox），单色 currentColor，层次用 `--pictogram-100~400` 四阶灰；用于空状态与功能页。官网 12 个产品 pictogram（56–96 viewBox）。
- 星芒 Spark：手绘感的星形/星号（asterisk），**"stays still when Claude is listening, and flutters gently while it responds"**（设计师 Kyle Turman，Kinfolk）。

---

## 3. Agent 特有组件

| 组件 | Claude 的做法 | 来源 |
|---|---|---|
| **消息结构** | 用户消息 = 右侧泡泡（bg-300 `#efeeeb`，r12，内距 10×16，最大宽 85%，sans，长文可折叠）；**Claude 回复无泡泡、直接排在画布上**，衬线体，左缩进 4px | 逆向 |
| **流式输出** | 文本逐块追加；尾部闪烁光标（`blink` keyframe）；回复区下方 clay 星芒作为"正在生成"指示（扑动/旋转）；在底部时自动跟随，用户上滚即停止跟随并出现"回到底部"按钮（150ms 冷却、40px 容差） | 逆向+采访+浏览器 |
| **Extended thinking** | 思考时显示 "Thinking…" **文字扫光**（shimmertext 2.25s infinite / `cds-shimmer-text-shine`）+ 计时器 + 三点波动；完成后折叠成一行 **"Thought for 6s ▾"**，点开看全文（Grid `0fr→1fr` 展开不抖）；可"Copy as quote"。Desktop 推理时 composer 外框有**陶土暖色光晕，1.8s 呼吸** | 逆向 |
| **思考强度** | 模型菜单里 Effort：Low / Medium / High / Extra / Max（Max 带用量提醒）；composer 上显示 "Sonnet 4.6 · Low ⌄" | 逆向 |
| **模型切换** | popover（bg-000，r12，三层阴影），项 h32 / 6×10 / r8 / 14px：模型名 + 一行说明 + ✓；含 Effort、More models 子菜单；旁边可有上下文用量**环形 gauge** | 逆向 |
| **工具调用 / 搜索** | 工具调用默认折叠为一行状态（如"Searched the web"、"Read config.js"）可展开看步骤与结果；搜索结果来源以引用 chip/脚注形式内联，可点开查看原文；Claude Code 提供 Verbose/Normal/Summary 三档透明度 | 官方+推断 |
| **MCP 工具审批卡** | 状态机：待授权（**clay 描边**）→ 运行中 → 成功 / 拒绝 / 失败；展开查看入参 JSON；三按钮 **Deny / Always allow / Allow once** | 逆向 |
| **Research 进度** | 聊天里出现**进度卡**："235 sources and counting… 4m 14s"；完成后 "Research complete · 126 sources · 4m 50s"；点开右侧步骤面板："Research plan created"、"Gathered 292 sources"+ 主要域名统计；可能先问澄清问题；后台运行，离开页面也继续；报告带可点击引用。耗时 5–45 分钟 | 官方+ai-toolbox 实测 |
| **Artifact 卡片** | 对话中出现小卡片（图标 + 标题 + "v1 • 类型" + Open），点击打开右侧面板；面板 Preview/Code、版本下拉、Share | 逆向+官方 |
| **文件上传** | `+` 菜单 "Add files, connectors, and more"；附件以 tile 显示在消息/输入框上（类型图标 + 文件名 + 大小，状态 done / pending / failed）；也支持拖放 | 逆向 |
| **权限 / 审批** | 见 MCP 卡；Claude Code 权限模式选择器（Manual / Accept edits / Plan / Auto / Bypass）；Manual 下每次编辑显示 diff 让用户接受/拒绝；权限对话框：说明原因 + 主次按钮，危险操作用 warning/danger，不用大面积红 | 官方+逆向 |
| **停止 / 重试 / 编辑** | 生成中发送键变为停止键；消息操作行：**Retry / Edit / Copy**（hover 显示）；编辑用户消息后形成分支（"< 2/2 >" 切换）；发送失败的消息暂存本地，composer 下巴显示"Retry now" | 逆向+推断 |
| **限流** | 429 时指数退避：基准 5s，翻倍，封顶 10 分钟，倒计时后自动重试 | 逆向 |
| **Diff** | 增删行底色（--diffs-addition / deletion），行号 tabular-nums，统一/分栏切换，支持流式接收 diff；复制成功绿勾 2.5s 后淡出 | 逆向 |
| **Computer use / Cowork** | Cowork 用自定义光标 `cursor-glow`（clay 色 drop-shadow 光晕）表示 Claude 在操作；多 agent 看板：任务状态 idle → running → waiting_review → completed / errored，共享产物网格 | 逆向 |
| **Toast** | 右上角（App）；固定、圆角 24、translateX 入场 200ms | 逆向 |

---

## 4. 动效

### 4.1 时长与缓动
**Desktop 2.0（最新）** [逆向]
- 5 档时长：**fast 60 / snap 120 / base 200 / sheet 300 / slow 450ms**。
- 缓动：ease-out `cubic-bezier(.165,.84,.44,1)`；snap `cubic-bezier(.32,.72,0,1)`；overshoot `cubic-bezier(.34,1.3,.64,1)`。
- 弹簧（Framer Motion，1.x）：BOUNCY k600 c30 / SNAPPY k320 c28 / GENTLE k380 c18 / HEAVY_SNAP k1200 c80。2.0 改为大部分纯 CSS。

**claude.ai web** [逆向]
| 场景 | 时长 | 缓动 |
|---|---|---|
| 按钮 hover / press | 100ms | `cubic-bezier(.4,0,.2,1)` |
| 默认 transition | 150ms | 同上 |
| Toast / modal / dropdown | 200ms | `cubic-bezier(.16,1,.3,1)`；fade + zoom(.95→1) 同时 |
| Accordion | 300ms | ease-out `cubic-bezier(0,0,.2,1)` |
| 官网导航帘幕 | 300/600ms | `cubic-bezier(.22,1,.36,1)`（clip-path 揭露） |
整体"安静"：新对话页几乎无入场戏剧，动效集中在流式输出上。所有动画配 `prefers-reduced-motion` 降级。

### 4.2 具体效果
- **流式文字**：逐 token 追加 + 尾部 `blink` 光标（0/100% 不透明，50% 透明）。[逆向]
- **消息入场**：`message-fade-up` 450ms overshoot（Desktop）；通用 `cds-reveal-in`：opacity 0→1 + translateY(4px)→0。[逆向]
- **思考中文字扫光**：`shimmertext` 2.25s infinite（背景渐变 + bg-clip-text，background-position 100%→0）。[逆向]
- **打字指示点** `cds-dot-pulse`：三点相位差，颜色 alpha-3 ↔ alpha-7。[逆向]
- **星芒 Spark**：空闲静止，生成中轻微扑动/旋转/脉动（官方视频帧中作为 streaming 指示）；登录页上静止（4 帧 300ms 间隔无变化）。[采访+浏览器]
- **推理光晕**：composer 外圈陶土色光晕，1.8s 呼吸。[逆向]
- **骨架屏**：2s linear，105° 扫光；lockstep（整组 2s 周期暗到 60%）/ wave（每块延迟 index×90ms）。[逆向]
- **不确定进度条**（Desktop 4.4212 新增）：60% 宽，1.6s `cubic-bezier(.65,0,.35,1)` 无缝循环。[逆向]
- **Pill 弹出**：80ms 放大到 1.32× → 120ms overshoot 回落。**Chip 交错入场**：`delay = 50ms + min(index-1, 8) × 30ms`（sibling-index()）。[逆向]
- **按压**：`scale(0.985)`。[逆向]
- **分屏展开**：Artifact 面板自右侧滑入展开（无公开精确数值；建议沿用 sheet 300ms + ease-snap）[推断]；思考折叠用 grid-rows 0fr→1fr 过渡。

---

## 5. 值得学的 / 该避免的

### 值得学
1. **克制的单一品牌色**：整个 shell 暖灰单色，clay 只出现在星芒、New chat、发送等几个点；主按钮用黑。交互/选择/focus 另用蓝色，品牌色和功能色分家。
2. **衬线回复 + 无衬线 UI**：一眼区分"Claude 在说话"与"界面/用户"，也让长文阅读像书页。中文场景可用 Source Han Serif / 思源宋体 做回复体。
3. **0.5px 发丝线 + 透明度边框 + 几乎无阴影**：质感来自底色微差，而不是卡片堆叠。浮层才有"ring + 极淡投影"。
4. **暗色降字重、暖色相灰阶**：细节决定"不廉价"。
5. **空状态极简**：问候 + 输入框 + 少量 chip，把注意力交给输入。
6. **过程可见但默认折叠**：思考、工具调用、研究步骤都折叠成一行带时长/计数的摘要（"Thought for 6s"、"126 sources · 4m 50s"），需要时展开；Claude Code 再给 Verbose/Normal/Summary 三档。
7. **审批卡的三选一**（Allow once / Always allow / Deny）+ 入参可审查，以及 Claude Code 的分级权限模式——Agent 产品的信任设计核心。
8. **Artifact 与对话分离**：产物放右侧面板，有版本、可编辑、可分享；对话继续当"遥控器"。
9. **Agent 并行**：session 侧栏按状态筛选、自动归档，side chat 不污染主线程，pane 自由排布。
10. **工程细节**：IME 防误发、滚动跟随冷却、失焦变灰、限流退避、iframe 拖动遮罩——桌面 Agent 必抄。
11. **有手作温度的品牌元素**（手绘星芒、线稿 pictogram）只在少数位置出现，不打扰工作区。

### 该避免
1. **照抄品牌资产**：Anthropic Sans/Serif、Spark、wordmark 是专有资产，不能直接用；颜色数值和 CSS 手法可借鉴，但最好换成自己的强调色，否则像仿品。
2. **把 clay 橘铺成大面积填充/横幅**；或在暗色里用纯黑、蓝黑底、给暗色表面加阴影。
3. **粗边框、深阴影、卡片套卡片**——这是仿 Claude 产品最常见的"廉价感"来源。
4. **问候语加粗/纯白**、shell 做成 dashboard 式高密度。
5. Claude 自身的弱点：
   - 2025→2026 期间底色、圆角、字体多次变化（#faf9f5→#f8f8f6/#FCFCFB，composer 20→14px），官网和 App 两套系统不完全一致——自己的系统要先定 token 再扩展。
   - 自动弹出 artifact 的判断"有时过于积极"（interfacelineage.com），打断对话；建议给用户明确控制权。
   - 默认对话栏 ~720–768px 在大屏上偏窄（用户常装插件加宽）；桌面 Agent 可提供宽度切换。
   - 工具调用在普通聊天里信息偏少，重度用户需要更透明的日志（Claude Code 才有 Verbose 档）。
   - 旧版 artifact 的 Publish vs 新版 Share 并存，概念不统一。

---

## 6. 可直接用于 skill 的 token 速查（建议值，基于 Claude 但去品牌化）
```
/* 亮 */ --bg-canvas:#f8f8f6; --bg-raised:#ffffff; --bg-sunken:#f4f4f1; --bubble-user:#efeeeb;
         --text-1:#141413; --text-2:#3d3d3a; --text-3:#73726c; --hairline:hsl(30 4% 12% / .15);
/* 暗 */ --bg-canvas:#1f1f1e; --bg-raised:#2c2c2a; --bg-sunken:#171716;
         --text-1:#f8f8f6; --text-2:#c3c2b7; --text-3:#97958c; --hairline:rgba(228,228,215,.15);
--brand:#d97757 (hover #c6613f, 自用时换色)  --accent(focus/select/link):#184f95 / #86b6ef
--radius: 8 控件 / 12 泡泡·菜单·代码块 / 14–20 composer / full pill
--border: .5px 发丝；浮层 shadow: 0 0 0 .5px hairline, 0 4px 20px rgb(0 0 0/.035)
--font-ui: Inter/系统 14–16px；--font-reply: Source Serif 4 16/26；--font-mono: JetBrains Mono 13px
--sidebar:288px（收起 49px）；--chat-max:768px；--composer-max-h:384px；control h:32px
--dur: 60/120/200/300/450ms；--ease-out:(.165,.84,.44,1)；--ease-snap:(.32,.72,0,1)；--ease-overshoot:(.34,1.3,.64,1)
```

---

## 7. 主要来源
- 社区逆向（claude.ai 生产 CSS）：https://5j54d93.github.io/Claude-Design-System （v3.8，2026-06-19）
- 社区逆向（Claude Desktop app.asar）：https://openclaudeui.com/en ；组件页 /en/docs/components/{conversation,motion,media,desktop,v2}；GitHub https://github.com/Caho1/open-claude-ui
- 登录态 DOM 实测（暗色）：https://tastekit.dev/apps/anthropic/app/DESIGN.md （2026-07-08）
- 字体：https://siteprint.app/blog/claude-fonts ；https://fontalternatives.com/inspiration/anthropic-styrene ；https://maketypework.com/the-voice-of-an-agent ；https://sitepeel.dev/guides/what-font-does-claude-use/
- 品牌色：https://brandfetch.com/claude.ai ；https://mobbin.com/colors/brand/claude ；https://www.rainbrand.com/brand-guidelines/anthropic
- 品牌/插画：https://geist.co/work/anthropic ；https://www.kinfolk.com/stories/the-artisans-of-ai/ （Spark 动效原话）；https://60fps.design/motion/anthropic-by-geist
- 官方功能：Research https://support.claude.com/en/articles/11088861-use-research-on-claude ；Artifacts https://support.claude.com/en/articles/17153992-what-are-artifacts-and-how-do-i-use-them ；https://claude.com/features/artifacts ；Claude Code 桌面 https://claude.com/blog/claude-code-desktop-redesign 、https://code.claude.com/docs/en/desktop
- Research 进度卡实例：https://www.ai-toolbox.co/claude-management-and-productivity/how-to-use-claude-research-2026
- Artifact 侧栏评论：https://interfacelineage.com/claude-artifacts-side-panel
- 本次浏览器笔记：/workspace/web/notes/0c04b7f0-9f00-4c9c-8474-75f9eca04384/claude-design-research-tu_pddcq5z63ruc2fnzim4g7cgurh/findings.md

## 8. 截图
- `claude-artifacts-page.png`：claude.com/features/artifacts（官方视频帧：Comment 面板、"@Claude" 蓝色 pill、Claude spark 头像、"Send to Claude"；下方功能卡用 serif 标题 + 彩色小图标 + 发丝分隔线）。
- 其余截图浏览器只返回内联图像、未生成可下载文件，故未保存（登录页、claude.com、anthropic.com 首屏均已在笔记中文字记录）。

## 9. 未能确认
- 未登录，故 claude.ai 聊天界面本身（流式、工具调用卡、搜索引用 chip 的精确样式）未亲自实测，相关数值来自社区逆向；"工具调用折叠一行""编辑分支 < 2/2 >"等属推断/通识。
- 浏览器无法执行 JS，未拿到 getComputedStyle 原始值；Artifact 面板展开动画的精确时长未找到公开数据。
