> **权威**：与 `../SKILL.md` 冲突时以 SKILL 为准（v1.2.0 页面铁律）。本文仅供研究。

# Hark（hark.com / Hark Pro）前端设计研究

> 目的：为"设计 Agent 应用的桌面前端"写设计 skill 提供参考。
> 调研日期：2026-12-07。方法：web_fetch 官网/FAQ/发布文章/媒体报道；curl 下载官网生产 CSS（3 个 Next.js chunk，约 165KB）逐条解析；浏览器只读访问 hark.com（未登录、未注册）观察动效与 hover；官方宣传图与媒体图做像素取色。
> 标注：**【实测】** = 来自 CSS 源码或像素取样；**【观察】** = 浏览器/截图目视；**【推断】** = 基于以上的合理推测。
> 注意：应用本体（登录后）未打开，应用内数值主要来自官方宣传截图，属于【观察/推断】；官网数值大多是【实测】。

---

## 0. 一句话结论

Hark 的"品味感"来自三件事的组合：
1. **一块会呼吸的真实天空**做底（WebGL 实时大气模拟，随地点/天气/时间变化），界面本身几乎没有"颜色"，颜色全部交给天空；
2. **"衬线大标题 + 中性无衬线正文"的双字体**、近黑近白的克制中性色、全胶囊按钮、20px 级大圆角；
3. **把 Agent 的输出"短信化 + 卡片化"**：短气泡说话，信息量大的东西变成卡片/面板/页面，动作变成一个动词按钮。

设计负责人 Abidur Chowdhury（前 Apple 工业设计师，iPhone Air）把 Hark Pro 定位为"AI 的 GUI"——他认为现在的聊天机器人像命令行，Hark 要做的是"这项新技术的鼠标"。来源：Gizmodo https://gizmodo.com/hark-pro-ai-ui-2000822253

---

## 1. 视觉：配色、字体、排版、圆角、图像、留白

### 1.1 字体【实测，来自 @font-face 与 CSS 变量】

| 角色 | 字体 | 字重 | 用途 |
|---|---|---|---|
| 展示/标题 | **hark-serif**（自定义衬线，文件 hark-serif-light / medium + italic） | 400（对应 Light 文件）/ 700（对应 Medium 文件） | Logo 字标、所有 h2、宣言大字、价格、下载页标题 |
| 正文 | **GT Standard M**（Grilli Type 的 GT Standard，M 宽度） | 400 / 500 / 600(+oblique) | 正文、导航、按钮、CTA |
| 正文-紧/大 | **GT Standard L** | 350–500 | display-6、聊天气泡、卡片文字、ticker |
| 小字 | GT Standard S | 400/500 | 小号 UI |
| 等宽 | GT Standard Mono | 400 | 代码 |

- hark-serif 是高对比度过渡体衬线【观察】，**只用细/常规字重，从不加粗显示**；字标 "hark *pro*" 中 "pro" 用**斜体 + 灰色**（官网 `hark *pro*` 的 markdown 斜体也印证）。
- CSS 变量：`--font-hark-serif: hark-serif, serif`、`--font-gt-standard-m-standard: gt-standard-m-standard, sans-serif`、`--font-gt-standard-l-standard`。
- 可替代开源字体【推断】：衬线 → Newsreader / Source Serif 4 Light / Tiempos 类；无衬线 → Inter Display / Geist / "Suisse Int'l" 类的中性 grotesk。中文：衬线配思源宋体 Light，正文配 PingFang/思源黑体。

### 1.2 字号体系【实测】

根字号：`html { font-size: max(62.5%, .694444vw) }` → **1rem = 10px**，视口超过 1440px 后随宽度等比放大（10px = 1440 × 0.694%）。移动端另有 `clamp(62.5%, 2.667vw, 100%)`。

`[data-text-variant]` 排版令牌（移动 → 桌面）：

| 令牌 | 字体 | 字号（移动 / 桌面） | 行高 | 字距 |
|---|---|---|---|---|
| display-1 | serif 400 | 44 / **80px** | 1.12 | 0 |
| display-2 | serif 400 | 36 / 64px | 1.12 | 0 |
| display-3 | serif 400 | 32 / 56px | 1.12 | 0 |
| display-4 | serif 400 | 32 / 44px | 1.12 | 0 |
| display-5 | serif 400 | 24 / 32px | 1.12 | -0.24 / -0.32px |
| hark-48 | serif 400 | 48px | 1.3 | 0 |
| display-6 | GT L 350→400 | 20 / 24px | 1.32 | 0 |
| body-primary | GT M 400 | **18px** | 1.4 | 0 |
| body-secondary | GT M 400 | 14px | 1.4 | 0 |
| body-tertiary | GT M 400 | 12px | 1.12 | +0.12px |
| cta | GT M 400 | 14px | 1 | 0 |

要点：**标题行高 1.12（很紧），正文 1.4**；字距几乎全为 0，只有最小字号略微加宽、中号衬线略微收紧。全站最多只出现约 4 个字号层级。

聊天气泡（官网轮播里的 prompt 气泡）【实测】：`font: GT Standard L 15px / 19px`，padding `14.5px 16px`，圆角 `24px`。

### 1.3 配色【实测 CSS 变量 + 像素取样】

**中性色（界面本体几乎只有这些）**
```
--color-neutral-black:        #141414   (正文/主文字，浅色模式)
--color-neutral-white:        #ffffff
--color-neutral-extra-dark-gray: #1e1f24 (深色模式二级面)
--color-neutral-light-gray:   #f3f5fa   (浅色二级面，带一点冷蓝)
--color-true-black:           #000
ink(应用内登录组件):           #1d1d1f  / 深色 #f5f5f7   ← 与 Apple 的 #1d1d1f/#f5f5f7 完全一致
--color-text-secondary:       #7b8499 (浅) / #8994aa (深)   ← 带蓝的灰
--color-text-small:           #8994aa / #b1bcd2
--color-text-tertiary:        #1d1d1f80 (50% 透明)
--color-gray-900:             #2a2b34
--color-accent:               #1d1d1f12 (7% 墨色)
边框:  scrim-8 = 黑/白 8% 混合；scrim-12 = 12%   (用 color-mix 实现)
backdrop: 背景色 88% + blur(8px)
```
- **没有品牌强调色在 UI 中大面积使用**。CSS 里虽有 `--color-brand-secondary:#2e4fff`、`--color-brand-tertiary:#a6b4fa`，但在页面上几乎看不到【观察】。错误色 `#ff4d00` / `--color-red:#df4f41`。
- 按钮体系：主按钮 = 反色实心（浅色模式黑底白字 #141414）；次按钮 = 8% 墨色底 + 8% 描边；三级按钮 = 5% 墨色（`#1d1d1f0d`）。hover 统一**反色**到纯黑/纯白【实测+观察：Sign Up 胶囊 #F1F2F8 → #101215】。
- 支持 `prefers-color-scheme: dark` 全套反转【实测】。

**天空（颜色的唯一来源）**【像素取样，来自官方截图】
- 夜/黄昏（Chat 截图）：顶部 `#2f4c78` → 中部 `#6370a4` → 底部 `#7f6a69`（深海军蓝 → 紫灰 → 暖褐）。
- 日落（Handoff 截图）：顶部 `#8a98b3` → 底部 `#f3966d`（灰蓝 → 珊瑚橙）。
- 白天：浅天蓝 → 雾白（Panels/多端宣传图）。
- 官网营销图的渐变：天蓝 `#7FA8D8` → 长春花 `#9EA8DC` → 淡紫 `#B9A8CF` → 桃色 `#E9B48E`【观察】。

**气泡/控件在天空上的取色**【像素取样】
- 夜间 AI 气泡 `#202f4c`（比天空更深、更饱和的同色相），用户气泡 `#2d487d`（略亮、偏蓝）——**气泡是"染上天色"的半透明深色玻璃，而不是固定色**【推断】。
- 夜间输入框 `#453b3a`（随底部暖色变化）；日落输入框 `#f7d2c0`（浅色半透明）。
- 顶部 Chat/Projects 分段控件：激活态近白 `#f6f6f8`，轨道 `#24344b`。
- 浅色场景：Action Button 卡 `#f5f9fa`、Panel 卡 `#fbfbfd`——近白但带冷调，叠在天空上呈"霜面"。

### 1.4 圆角【实测】
出现频率排序：`2rem=20px`（×11，`--radius-lg`）> `22px`（×9）> `50%` 圆 > `24px`（气泡、hero 背景顶角、`--ck-radius`）> `12px` > `8px` > `16px`/`18px` > 胶囊 `3.4e38rem`（即无限大）。
- **大容器/媒体/特性图：20px**；**气泡：24px**；**卡片内小元素/输入框：8–12px**；**按钮：全胶囊**（例：CTA 高 58px、圆角 29px）。
- 官网营销截图里应用窗口外框 ≈ 28–32px【观察】，Action Button 外卡约 36–40px、内部动词胶囊约 10px【观察】——即"外大内小"的同心圆角。

### 1.5 阴影与描边【实测】
- 气泡三层阴影（很软）：
  `0 1px 2px #1d1d1f1a, 0 3px 8px #1d1d1f12, 0 8px 40px #1d1d1f1f`
- 媒体容器不用阴影，用 **1px 内描边**：`outline: 1px solid scrim-12; outline-offset: -1px`（12% 黑），这是"边缘清晰但不重"的关键。
- 玻璃：ticker 文字块 `background:#ffffffa6`（65% 白）+ `backdrop-filter: blur(10px)`；错误提示 `blur(50px)`；对话框遮罩 `blur(8px)`。
- **渐进式边缘模糊页头**（值得抄）：6 层叠加的 backdrop-filter，blur 依次 0.4/0.8/1.6/3.2/6.4/12.8px，每层用 linear-gradient mask 控制只在某一段生效，形成从上到下"逐渐变清晰"的毛玻璃，而不是一条硬边的模糊条。

### 1.6 布局与留白【实测】
- 间距令牌（移动 → 桌面）：`xsm 4→8`、`sm 12→16`、`md 16→24`、`lg 24→44`、`xlg 44→80`（px）。
- 页头高 76 / 92px，透明背景、不占位（`margin-bottom: -header-height`）。
- Feature 区：内容最大宽 1352px；文字列最大 450px（标题 430px）；媒体框 742×582（比例 742/582），二者左右交替排列；标题与正文间 20px，标签与标题间 40px。
- 正文列极窄（≈ 30% 视口宽）、大面积白色留白，**页面背景纯白，颜色只在媒体框里**【观察】。
- 宣言/安全两段为居中大衬线字（display-1 80px），文字列 ≈ 60% 宽【观察】。

### 1.7 图像/插画风格【观察】
- **零插画、零图标装饰、零 3D 吉祥物**。图像只有三类：①柔焦天空渐变；②真实产品截图（浮在天空上的卡片）；③生活方式摄影（暖色胶片感，人物在家中，自然光）。
- 产品截图常用"**倾斜等距排布的卡片墙**"（Panels 宣传图），或"**横向拖拽轮播**"（prompt 气泡 + 对应结果卡）。
- 品牌 logo（Delta、UPS、Walgreens…）以小圆形彩色图标出现在中性卡片里，**第三方品牌色是界面中唯一的饱和色点**。

---

## 2. 布局与信息架构（应用）

来源：FAQ https://hark.com/using-hark ；发布文 https://hark.com/articles/introducing-hark-pro ；Gizmodo/TechCrunch/Fast Company 报道；官方截图 hark-press-*.png。

### 2.1 三个视图
"Hark has three main views: **Home, Chat, and Projects**."（FAQ）
- **Home**：Action Cards（行动按钮）+ Panels（迷你应用面板）。
- **Chat**：唯一的、长期持续的主线程，Handoff（浏览器任务）在这里发生。"We believe a single thread is the future."（发布视频）
- **Projects**：和 Chat 一样的线程，只是按主题独立，并带文件。

### 2.2 桌面布局（hark-press-home.png，1920×1080）【观察+测量】
```
┌───────────────────────────────────────────────────────────────┐
│ (⌂)                 [ Chat | Projects ]            Search (头像) │  ← 顶栏全部是悬浮胶囊，无背景条
│                                                               │
│                 ┌─ 聊天列 ≈ 570px 宽，居中 ─┐                  │
│                 │ AI 气泡（左）             │                  │
│                 │            用户气泡（右） │                  │
│                 │ 图片堆叠卡（旋转错落）     │                  │
│                 └───────────────────────────┘                  │
│                 [ Message Hark          +  🎙 ]  ← 输入框同宽、胶囊 │
│                       全屏天空背景（实时）                       │
└───────────────────────────────────────────────────────────────┘
```
- 左上角圆形 Home 按钮（≈48px）；顶部居中分段控件 Chat / Projects（激活态白色胶囊，其余透明）；右上 Search 胶囊 + 头像（设置入口）。
- 聊天列很窄（约 30% 屏宽 ≈ 570px），**两侧完全留给天空**——这是桌面上"安静"的来源。
- 线程顶部内容**向上渐隐**（最上方气泡文字半透明）【观察】，而不是被硬裁切。
- 输入框（官方叫 composer）：胶囊形，高约 52px，与聊天列同宽，右侧 "+" 与麦克风图标，占位符 "Message Hark"。
- Home 在桌面上表现为**左侧栏**（Gizmodo："The left side of the home screen... a panel of proactive cards"；Fast Company："a sidebar of individual widgets"）。
- macOS 版（hark-mac-macbook.png）：窗口内同样是天空 + 居中聊天列，左侧显示大号日期时间（"Wed Oct 28 10:02 AM"）【观察】。

### 2.3 卡片体系（从截图与文章整理）
| 卡片 | 形态 | 来源 |
|---|---|---|
| 文字气泡 | 短，2–4 行，AI 左 / 用户右，24px 圆角 | 截图 |
| 图片堆叠 | 2 张照片卡**轻微旋转、错落叠放**，图下加粗标题 + 灰色来源 | hark-press-home |
| 链接/页面卡 | 白色"纸张"预览（如 SAN FRANCISCO 花店页），带 Plan / ✕ | hark-press-intro |
| 表格卡 | 白卡，表头灰色小字，品牌 logo + 名称，右对齐数字，无竖线 | 官网轮播（保险对比） |
| 航班/订单卡 | 行项目列表 + 卡号 ••••4242 + 黑色 "Book Flight $376.40" 按钮 + 退改说明 | 多端截图 |
| 浏览器任务卡 | 实时浏览器画面 + 悬浮 Plan / 最小化 / ✕ 胶囊 | hark-press-1 |
| 状态气泡 | "Finding the 6:00 showing"，半透明、无实底 | hark-press-1 |
| Secured by hark 表单 | 白卡：站点 logo + 标题 + ✕，胶囊输入框，Google/Apple 圆按钮 + 黑色 Login，底部 "Secured by **hark**" | hark-site-secured |
| Panel | 霜白卡：小品牌图标 + "来源 · 时间范围" 小标题 → 一句话 AI 摘要 → 大数字/图表/列表 → 底部胶囊动作按钮 | hark-press-panels |

### 2.4 Home：Action Buttons 与 Panels
- **Action Button = 一句话 + 句首一个可点的动词**："[Check in] to your ✈Delta flight tomorrow"、"[Pay] $13.78 FasTrak toll"、"[Authorize] your UPS delivery"。动词是白色小胶囊按钮嵌在句子里，后面跟品牌小图标与名称。"Language comes to life as instant utility."（发布文）"Notifications give you problems. Action Buttons give you solutions."（FAQ）
- **Panel 统一语法**【观察】：
  1. 头部：彩色品牌小圆标 + "Spending by Category · This Month" 这样的「主题 · 时间」灰色小字；
  2. 一句话结论（AI 写的，如 "Dining leads at $840 this month — 36% of all card spend."）；
  3. 一个主可视化（大数字 / 细线图 / 进度条 / 列表）；
  4. 可选底部胶囊动作（Pay Now、Place Order、View Statement）。
  图表是**单色黑线 + 浅灰辅线**，无彩色图例、无网格线，数字用大号。
- Panel 可"Reply"：像跟 Hark 说话一样跟面板对话、改设计（FAQ）。

### 2.5 任务进度呈现
- 浏览器任务（Handoff）以**嵌入线程的实时浏览器卡**呈现，卡片下方一个**状态气泡**用一句人话说当前步骤（"Finding the 6:00 showing"）【观察】。
- 卡片右下悬浮三个胶囊：**Plan**（查看计划，图标是三个小点）、**最小化**（对角箭头）、**✕ 取消**【观察】。
- iMessage 端把进度翻译成贴纸："Using Computer / Cancelled / Completed"；已读回执 + 三点打字指示 + tapback 表情确认收到（https://hark.com/articles/hark-arrives-on-imessage-and-rcs）。
- 多步任务**分时送达**，不一次堆进聊天："Hark won't pile up all of this at once in your chat; it will pace these steps out so they arrive at just the right time."（发布文）

---

## 3. Agent 特有组件的设计思路

### 3.1 浏览器任务实时卡（Handoff）
- 原则：**让用户"看得见在干活"，但不需要盯着**。卡片显示真实网页画面（缩小版），圆角 ≈ 28px、深色细边框【观察】；控制项是悬浮在画面上的白色胶囊（Plan / 最小化 / 关闭），尺寸大（≈ 80px 高的圆）、阴影软。
- 一个状态气泡 = 一句当前动作，比进度条更有人味。
- 可最小化 → 回到对话（Chowdhury：agent 让你决定把时间花在哪，"我在和你聊天，它在帮我做"）。
- 最后一步通常只剩"确认付款"——**Agent 做 95%，用户只做批准**（Gizmodo 记录的 Filet-O-Fish 演示）。
- 官网轮播里的循环小动画演示按钮状态：`Booking`（进行中）→ 绿色 `Flight Booked $412.00`（成功，薄荷底 #E7F8EF + 绿字 #2FBF71 量级）→ 黑色 `Book Flight $412.00`（待批）【观察】。**同一个按钮承载三种状态**，不另起提示。

### 3.2 审批订单卡
- 结构：标题 + 行项目（Passenger / 舱位 / 座位 / 税）→ 支付方式（卡品牌 + ••••4242）→ **单个黑色胶囊主按钮，按钮里直接写动作 + 金额**（"Book Flight $376.40"）→ 下方灰色小字写退改规则【观察】。
- iMessage 里订单以"购物车图片"发送以便审核后批准（iMessage 文章）。
- "Hark checks in with you before doing something that requires your approval."（官网）

### 3.3 追问 / 问题
- 追问本身就是一个短气泡，**直接给出选项**："Got two slots: 5:10–5:30 or 6:00–6:30 today… Which works, and what would you like the meeting to be called?"——一次问两件事，选项写在问题里，用户回一个词即可【观察，hark-press-home】。
- 敏感信息（密码/卡号）永不在聊天里问，而是弹出 **Secured by hark 卡片表单**（iMessage 里发链接）。

### 3.4 结果卡片化而非长文
- "Hark speaks in short bursts rather than long novels, pulling up sharp charts and colorful multimedia when a few words won't cut it."（发布文）
- "Hark Pro writes intentionally in useful bursts rather than drab documents."（iMessage 文章）
- 分级：**一句话 → 气泡；对比 → 表格卡；地点/商品 → 图片堆叠/网格；长摘要 → PDF；行程 → 独立 Page**（iMessage 文章：行程"you simply need more information than you can fit into a chat. So Hark builds those plans as complete Pages"）。

### 3.5 主动性入口
- 主动建议不做成通知红点，而是 Home 上的 Action Button；每个都是"已经想好的下一步"，一键执行到底。

---

## 4. 动效

### 4.1 全局令牌【实测】
- 默认时长 **240ms**，默认缓动 **`cubic-bezier(.24, .42, .42, .92)`**（在 CSS 中出现 65 次，是全站唯一主缓动；温和的 ease-out，起步不猛、收尾柔）。
- 属性：几乎只动 `opacity / visibility / transform / color / background-color`，外加 `grid-template-rows`（折叠面板展开）、`block-size + content-visibility allow-discrete`（FAQ 展开）。
- 按下反馈：`scale .12s ease-out`；焦点阴影 `box-shadow .12s ease-out`。
- 弹性：一个 `transform .28s cubic-bezier(.3,1.3,.5,1)`（轻微回弹，用于小控件）。
- 大块转场（`--ck-*` 卡片组件）：`450ms cubic-bezier(.2,.9,.3,1)`（快起慢停），内容 `opacity .25s` 并延迟 **300ms** 再出现（先变形、后显字）。
- 天空占位图淡出 `opacity .8s`。
- 加载转圈 `.6s linear infinite`。
- 全面支持 `prefers-reduced-motion`：reduce 时所有 transition 设为 `unset/none`，ticker 关闭过渡【实测】。

### 4.2 官网可观察到的动效【观察 + CSS 印证】
- **入场**：无戏剧性分段入场。Hero 内容 `opacity:0 → 1`（`data-state=idle` 时，240ms），视频自动静音循环播放即开始。浏览器在 1s 帧时一切已就位。
- **页头**：首屏无页头；滚动约 0.4 屏后，**透明页头淡入**（opacity 240ms），只有衬线 "hark" 字标 + "Sign Up" 胶囊；配合 6 层渐进模糊。
- **天空**：`position: sticky; top:0; height:100vh; margin-bottom:-100vh; z-index:-2` 的 WebGL canvas 作为整页底层，滚动时内容从其上滑过；body 伪元素用渐变在 "100svh + 55rem" 到 "125svh + 55rem" 之间把天空过渡成白色，页底 Sign up 区再露出一块"地平线穹顶"图（144rem × 50rem）。
- **Feature 轮播（"What Hark can do"）**：3D 滚筒式（`--drum-middle`、`backface-visibility:hidden`、`will-change: transform, opacity`）卡片轮播，可拖拽（grab/grabbing 光标）、方向键浏览，自动漂移；卡内画面自己滚动、按钮状态循环。气泡 `will-change: scale, opacity` → 气泡以**缩放 + 淡入**出现【推断】。
- **Action Button ticker**：横向可拖拽轨道，激活项 `flex-basis/width/height` 放大到 `--item-scale` 倍并 `transform: scale()`，用同一 `--item-ease` 过渡。
- **视差**：特性图里的产品 mockup 相对渐变容器有不同滚动速率【观察】。
- **hover**：按钮反色（240ms），无位移、无放大；链接仅出现下划线（`text-decoration-color` 过渡）。

### 4.3 应用内动效（来自文章，未实测）
- 打字指示三点、已读回执、tapback 表情、"Using Computer"动画贴纸（iMessage）。
- 天空："you will see clouds blow by, the glow of haze in the air, and even the sun rise and set with captivating gradients… tracks over a dozen real-time signals, randomizing them… so that it never repeats."（发布文）

---

## 5. 值得学的地方（可直接转成 skill 规则）

1. **把"颜色"外包给一个有意义的背景**。界面组件只用中性色 + 透明度，背景承载情绪（时间/天气/状态）。对桌面 Agent：背景可以随时间段变化，任务运行时可微妙变化，但永远不和内容抢。
2. **双字体分工**：衬线只用于"说话的人/品牌/大结论"，细字重、不加粗；无衬线做一切功能文字。标题行高 1.12，正文 1.4，字距 0。
3. **4 级字号以内**：80/44/24/18/14/12 足够撑起整站。
4. **中性色用 color-mix 透明度派生**：墨色 5%/7%/8%/12%/50% 生成所有底、边、次级文字，深浅模式一套逻辑。
5. **描边代替阴影**：媒体/卡片用 1px 12% 内描边；只有浮在内容上的东西（气泡、悬浮控制）才用三层软阴影。
6. **同心圆角**：外容器 20–24px，内部元素 8–12px，按钮全胶囊。
7. **一条缓动曲线走天下**：240ms + cubic-bezier(.24,.42,.42,.92)；大变形 450ms + (.2,.9,.3,1)，内容延迟 300ms 再显；hover 只反色不跳动；尊重 reduced-motion。
8. **窄聊天列 + 大留白**：桌面也只给对话 ~560–600px，两侧留白不放侧栏噪音；顶栏控件悬浮成胶囊，不画顶栏底色；线程顶部渐隐。
9. **Agent 输出分级**：一句话 → 气泡；结构化 → 卡片；大量信息 → 独立页面；动作 → 带动词和金额的单按钮。不写长文。
10. **任务透明但不打扰**：实时浏览器缩略卡 + 一句人话状态 + 可最小化；同一个按钮表达"进行中 → 待批准 → 已完成"。
11. **把通知变成动词**：Home 上每条都是"[动词] + 宾语 + 品牌"的一句话，点一下执行到底。
12. **Panel 语法统一**：来源·时间 → 一句结论 → 一个可视化 → 一个动作。单色图表。
13. **安全信息走专用表单卡**，并在卡底署名（"Secured by hark"），建立信任感。
14. **渐进式毛玻璃页头**（多层 backdrop-filter + mask），比单层 blur 高级很多。
15. **语气即设计**：短句、先给答案、问题里带选项——UI 文案是视觉的一部分。

---

## 6. 可直接用的 Design Tokens 草案（基于实测，供 skill 使用）

```css
:root{
  /* type */
  --font-display: "hark-serif", "Newsreader", "Source Serif 4", "Noto Serif SC", serif; /* 400 only */
  --font-ui: "GT Standard", "Inter", "PingFang SC", "Noto Sans SC", sans-serif;
  --fs-d1: 80px; --fs-d2: 64px; --fs-d4: 44px; --fs-d5: 32px; --fs-d6: 24px;
  --fs-body: 18px; --fs-ui: 14px; --fs-small: 12px; --fs-bubble: 15px;
  --lh-tight: 1.12; --lh-body: 1.4; --lh-bubble: 19px;

  /* color (light) */
  --ink: #1d1d1f; --ink-strong: #141414; --paper: #ffffff; --paper-2: #f3f5fa;
  --text-2: #7b8499; --text-3: color-mix(in srgb, transparent, var(--ink) 50%);
  --wash-5: #1d1d1f0d; --wash-7: #1d1d1f12;
  --line-8: color-mix(in srgb, transparent, var(--ink-strong) 8%);
  --line-12: color-mix(in srgb, transparent, var(--ink-strong) 12%);
  --danger: #df4f41; --success-ink: #2fbf71; --success-wash: #e7f8ef; /* success 为截图取样，非 CSS */

  /* radius / space */
  --r-sm: 8px; --r-md: 12px; --r-lg: 20px; --r-bubble: 24px; --r-pill: 999px;
  --s-xs: 8px; --s-sm: 16px; --s-md: 24px; --s-lg: 44px; --s-xl: 80px;

  /* elevation */
  --shadow-float: 0 1px 2px #1d1d1f1a, 0 3px 8px #1d1d1f12, 0 8px 40px #1d1d1f1f;
  --outline-hair: 0 0 0 1px var(--line-12) inset;

  /* motion */
  --dur: 240ms; --ease: cubic-bezier(.24,.42,.42,.92);
  --dur-morph: 450ms; --ease-morph: cubic-bezier(.2,.9,.3,1); --reveal-delay: 300ms;
  --dur-press: 120ms; --ease-spring: cubic-bezier(.3,1.3,.5,1);
}
```

---

## 7. 局限与未确认项
- 未登录应用，**应用内的精确 CSS（气泡半透明度、blur 值、卡片圆角、侧栏宽度）未实测**，上文应用部分数值来自 1920×1080 官方截图目测/取色。
- 浏览器代理无法执行 getComputedStyle；官网数值改由直接下载生产 CSS 获得（更准确）。
- Fast Company 全文被截断，仅用到摘要。
- 天空 WebGL 着色器参数未分析。
- 成功态绿色（#2FBF71 / #E7F8EF）为截图估计值。

---

## 8. 文件与来源

**本目录文件**（/workspace/work/agent-desktop-research/）
- `hark.md` 本报告
- `hark-all.css`（及 hark-00vqzthq9o97h.css / hark-1wlic1w1bsgqu.css / hark-20q0q_i0wcko8.css）官网生产 CSS 原文
- `home.html` 官网 HTML
- 截图：
  - `hark-press-home.png` 桌面 Chat 视图（夜空、气泡、图片堆叠、composer）
  - `hark-press-1.png` Handoff 实时浏览器卡 + 状态气泡（日落）
  - `hark-press-cards.png` Action Buttons
  - `hark-press-panels.png` Panels 卡片墙
  - `hark-press-intro.png` Web/iOS/Android 多端
  - `hark-site-chat-wide.png` / `hark-site-handoff.png` / `hark-site-secured.png` / `hark-site-action-buttons.png` / `hark-site-panels.png` 官网特性图
  - `hark-site-hero-phone.png` 官网生活方式摄影；`hark-site-manifesto.png` 天空穹顶
  - `hark-article-intro-hero.png` / `hark-article-imessage-hero.png` 天空 + 衬线字标
  - `hark-mac-macbook.png` macOS 版
  - `hark-live-site.png` 浏览器实拍官网（页头 + 轮播 + 视频区）
- 浏览器观察笔记：/workspace/web/notes/0c04b7f0-9f00-4c9c-8474-75f9eca04384/hark-site-research-tu_64w5r6yk5kgikhibdwwp5g66gg/findings.md

**来源 URL**
- https://hark.com
- https://hark.com/using-hark
- https://hark.com/articles/introducing-hark-pro
- https://hark.com/articles/hark-arrives-on-imessage-and-rcs
- https://hark.com/articles/introducing-hark-handoff
- https://hark.com/mac
- https://gizmodo.com/hark-pro-ai-ui-2000822253
- https://techcrunch.com/2026/10/06/hark-releases-an-ai-personal-assistant-with-a-focus-on-privacy
- https://www.fastcompany.com/91618831/how-hark-designed-an-ai-assistant-thats-actually-helpful
- https://www.youtube.com/watch?v=i3mfnrEwaA0 （Introducing Hark Pro 视频）
