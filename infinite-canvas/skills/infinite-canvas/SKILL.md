---
name: infinite-canvas
description: Design, preview, tweak, and iteratively refine web pages, desktop/web app interfaces, and mobile app screens in Infinite Canvas (cross-agent interactive canvas for Antigravity, DSH, OpenCode, Claude Code, Cursor, and Codex, with zero external model APIs). Trigger when the user wants to design or iterate a UI on an interactive canvas, mentions "Infinite Canvas", "infinite-canvas", or "无限画布", asks for a Claude Design style preview with live tweak sliders and multi-element sidebar annotations, or combines ui-studio themes and taste-atlas briefs — including environments without image-generation models where visuals must be code-drawn by the LLM.
---

# Infinite Canvas 工作流

**Infinite Canvas** 是一个跨 Agent 的交互式设计工作台：在画布中并排预览多块屏幕、切换视口尺寸、通过 Tweaks 面板实时调节 CSS 变量与 `<html>` 属性、用鼠标单选或多选画布元素写出批注，再交给当前对话里的 Agent 迭代修改。

它**不接入任何外部模型或生图 API**，也不复制任何主题或风格卡——视觉执行层归 `ui-studio`，个人品味层归 `taste-atlas`。

## 边界铁律

- **不复制主题或风格卡**：所有视觉规范优先来自 `ui-studio`（五套隔离主题：应用轨 `theme-apple` / `theme-material`，以及表达轨 `theme-editorial` / `theme-terminal` / `theme-toon`）和 `taste-atlas`（`taste-apply` 六节简报）。若当前 Agent 环境未安装 `ui-studio`，则自行在项目目录内编写单一克制美学的 `tokens.css`，严禁混搭多种风格。
- **单页只用一套主题**：绝不在面板里提供跨主题切换，也不混搭两套主题的字体、配色、图像或动效。
- **HTML 由 Agent 维护，调节值由 `design.json` 承载**：用户拖动 Tweaks 并点击「保存」时，面板只原子更新 `design.json` 对应项的 `value`，不会修改 HTML。每轮修改前必须先读一次 `design.json`，尊重用户已保存的参数。
- **无生图工具绝不敷衍占位**：当宿主没有接入生图模型时，必须由 LLM 用代码绘制高质量视觉作品（见第 4 节），严禁留灰色占位框、贴 emoji 当配图或外链外部图床。

## 工作流程

### 1. 明确界面类型与内容
确定目标表面类型（三选一）：
- `web`：网页 / Landing / 官网（画板 1440×900）
- `app`：应用界面 / 桌面或 Web App 仪表盘（画板 1280×800）
- `mobile`：移动端 App 屏幕（画板 390×844）

同时确认核心内容与屏幕数量。需求不明确时，**最多问一个问题**，不要反复追问。

### 2. 确定风格来源（一次只用一个）
- **用户点名 `taste-atlas` 风格卡，或说「按我的品味」**：
  - 若当前环境已加载 `taste-apply`：先按 `taste-apply` 流程产出六节设计简报，再选定最匹配的 `ui-studio` 主题作为骨架，在 `design.json` 的 `brief` 字段记录简报路径或卡 id。
  - 若未安装 `taste-atlas`：如实告知，退回 `ui-studio` 路由（或单一克制自定义 `tokens.css`）。
- **其他情况**：若环境装有 `ui-studio`，按其路由规则选定唯一主题并**通读该主题的 `SKILL.md`** 后再动手；未安装 `ui-studio` 时，自建一套自洽、克制、单一强调色的 `tokens.css`（避免纯黑 `#000` / 纯白 `#FFF` / 蓝紫霓虹渐变 / 毛玻璃导航 / 卡片套卡片）。

### 3. 在工作区建立设计项目目录
在当前工作区创建 `design/<slug>/`：
- 屏幕 HTML 与局部样式、脚本、静态素材全部放在该项目目录内，使用相对路径（`./tokens.css`、应用轨主题含 `./primitives.css`、`./motion.js`、`./assets/...`；应用轨默认采用经典非模块 `<script>` 兼容本地直开）。服务端加载时会自动安全内联项目目录内的本地文件，**严禁引用 `../` 越界路径**。
- 编写 `design.json`：

```json
{
  "title": "刊物订阅总览",
  "surface": "app",
  "theme": "theme-editorial",
  "brief": null,
  "screens": [
    { "file": "index.html", "name": "总览" }
  ],
  "tweaks": [
    { "id": "radius", "label": "圆角", "type": "range", "var": "--radius", "min": 0, "max": 4, "step": 1, "unit": "px", "value": 2 },
    { "id": "accent", "label": "强调色", "type": "select", "var": "--terracotta", "options": [{ "label": "陶土", "value": "#C96442" }, { "label": "橄榄", "value": "#7A7D4E" }], "value": "#C96442" },
    { "id": "gap", "label": "版面密度", "type": "select", "var": "--space-gap", "options": [{ "label": "紧凑", "value": "1rem" }, { "label": "标准", "value": "1.5rem" }], "value": "1.5rem" },
    { "id": "grain", "label": "纸面纹理", "type": "toggle", "attr": "data-grain", "on": "on", "off": "off", "value": "on" }
  ]
}
```

### 4. 视觉资产策略（按宿主是否具备生图能力自动分级）

动笔前先确认当前 Agent 环境是否具备生图工具（如 `image-generator` / `generate_image` / 外部生图 MCP）。

#### 分支 A · 宿主已接入生图模型
- 按所选 `ui-studio` / `taste-atlas` 主题的美术规范出图，保存到 `./assets/`。
- 背景须与页面底色无缝融底（优先透明背景 PNG 或精确匹配底色），写清有效 `alt` 文本。

#### 分支 B · 宿主未接入生图模型（LLM 代码绘图一等公民）
很多终端/桌面 Agent（如 OpenCode、DSH、Claude Code、Codex）不带生图工具。此时**由 LLM 用代码绘制真实、紧扣页面主题的定制视觉作品**，按视觉题材选定一条路线：

1. **编辑插画 / 建筑与几何构成 / 信息图 / 图标母题 / 平面海报 → 手工语义化 `<svg>`**（内联或 `./assets/*.svg`）
   - 必须提供完整 `viewBox`、响应式宽度（`width="100%"`）与清晰语义标注：在外层加 `<figure data-visual="code-svg">` 或在 `<svg>` 上写 `role="img" aria-label="具体画面描述"`（也可补充 `<title>`），Infinite Canvas 点选器会自动将整幅 SVG 规整为单个 **`图形·svg`** 选区，避免点碎内部 `<path>`。
   - **色板绑定 CSS 变量（带回退色）**：优先使用 `fill="var(--terracotta, #C96442)"`、`stroke="var(--ink, #1F1E1C)"`、`fill="var(--rule, #D9D2C5)"` 等已在 `tokens.css` 中真实定义的令牌，让用户拖动 Tweaks 色样时代码绘插画同步实时变色；务必带回退色，避免未定义变量导致 SVG 退化为纯黑填充。
   - **构图层次**：至少包含「底面层次 → 主体几何/轮廓构图 → 细节点缀/排线或细微纹理」，严控配色在 3–5 个主题色内，紧扣当前产品的真实意象（拒绝遮住文字谁都能用的泛泛抽象圆圈）。

2. **绘画肌理 / 笔触氛围 / 光影景深 / 数据艺术 / 生成式图案 → 自包含程序化 `<canvas>`**（内联脚本或 `./assets/*.js`）
   - 必须写 `<canvas role="img" aria-label="具体画面描述">` 或外包 `<figure data-visual="code-canvas">`，让点选器整体识别为 **`图形·canvas`**。
   - 必须做 `window.devicePixelRatio` 高分屏清晰缩放，并使用确定性伪随机种子（保证刷新画面稳定不乱跳）。
   - 从 `getComputedStyle(document.documentElement)` 读取主题色变量；**监听 `window.addEventListener("infinite-canvas:tweaks", render)`**，当用户在侧边栏拖动滑块或切换色样时自动重绘！
   - 遵守 `prefers-reduced-motion: reduce`：直接绘制高质量静态帧，不强制开启高耗电循环动画。

3. **杂志拼贴 / 排版海报块 → 纯 CSS 构成**
   - 用 `<figure data-visual="code-css" role="img" aria-label="具体画面描述">` 包裹，确保可被画布点选器整体选中并标注。

#### 代码绘图的硬性禁令
- **禁止**留灰色占位框或写 `"Image Placeholder"` / `"图片占位"`。
- **禁止**引用外部图床 URL（如 `unsplash.com`、`picsum.photos`）——会被画布 CSP 拦截且离线失效。
- **禁止**把原生 emoji 当主视觉插画或工具栏图标。
- **禁止**在未加 `role="img"` / `data-visual` 的散装 `<div>` 里堆砌无法整体选中的碎块。

### 5. 设计合理的 Tweaks（3–8 个）
- 仅支持 4 种类型：`range`（`var` + `min`/`max`/`step`/`unit`）、`color`（`var`）、`select`（`var` + `options`）、`toggle`（`attr` + `on`/`off`，写在 `<html>` 属性上）。
- 每个调节项都必须对应 CSS 中真实生效的变量或属性（代码绘 `<canvas>` 可通过 `infinite-canvas:tweaks` 事件联动），拖动后画板立即可见变化。
- 取值范围严守主题边界；强调色优先用 `select` 列出主题内色样（面板自动渲染为色块按钮）；**绝不提供跨主题切换**。
- **应用级主题推荐 Tweaks 配方**（均严格匹配上方 4 种 schema 类型，并可监听 `infinite-canvas:tweaks` 联动 `window.AppleUI` / `window.M3UI`）：
  - `theme-apple`：外观模式（`toggle`，`attr: "data-theme"`，`on: "dark"` / `off: "light"`）、玻璃通透度（`range`，`var: "--ap-glass-alpha"`，`0.75`–`1.20`）、系统强调色样（`select`，`var: "--ap-accent"`，选用 Apple 蓝/翠绿/暖琥珀/绯红/靛蓝预设色样）。
  - `theme-material`：4 套 HCT 预设色板（`select`，映射到 `terracotta` 暖陶 / `ocean` 海蓝 / `forest` 森绿 / `slate` 岩灰主色与色板）、外观模式（`toggle`，`attr: "data-theme"`，`on: "dark"` / `off: "light"`）、表面密度（`select`，对应 `compact` / `comfortable` / `spacious` 密度间距变量）。

### 6. 打开画布（全宿主自适应）
用项目目录的**绝对路径**调用工具 `open_design`：
- **Antigravity / 支持 MCP Apps 的宿主**：直接在侧边面板内嵌打开 `Infinite Canvas`。
- **DSH（Web / Desktop，0.3.x）**：在对话右侧的原生 `Infinite Canvas` 侧栏标签中打开并热刷新，对话主区保留；右侧栏可拖动调宽，窄栏下画布内部的调节 / 批注面板默认收起为浮层。
- **OpenCode / Claude Code CLI / Codex / DSH TUI 等无内嵌 UI 宿主**：`open_design` 会自动启动仅限本机 `127.0.0.1` 的预览服务并返回本地链接（打开一次即可，后续每次调用 `open_design` 通过 SSE 自动热刷新，无需手动刷新浏览器）。

若 `open_design` 返回 `design.json` 校验错误，逐条修复后再重新调用。

### 7. 对话迭代与多宿主批注闭环
- **直发模式（Antigravity 等支持 `sendMessage` 的宿主）**：用户点击「发送给 AI」后，对话会直接收到编号 `[设计评论]` 消息。
- **暂存 + 复制模式（OpenCode / DSH / Claude Code CLI / Codex / 独立浏览器）**：用户点击「提交并复制」后，批注会同时复制到剪贴板并暂存到服务端队列。用户可以直接粘贴到对话，也可以只说一句「按我刚标的批注改一下」——此时主动调用 `read_feedback({ project: "<绝对路径>" })` 一次取回全部待处理批注与已保存参数。
- **修改代码绘视觉时**：当批注载体标注为 `图形/svg` 或 `图形/canvas` 时，直接修改对应的 `<svg>` 结构或 `<canvas>` 绘制脚本，不要试图替换成外部图片链接。
- **动工前先读 `design.json`**，不覆盖用户已保存的 Tweaks；改完后再次调用 `open_design` 触发画布刷新，并按编号简明确认每处修改。

### 8. 定稿交接与交付前检查
用户确认定稿时：
1. 读取 `design.json` 中最终保存的 `tweaks`，固化回 `tokens.css` 的 `:root` 默认值与 `<html>` 属性。
2. 按用户目标技术栈将确认后的结构与令牌落地到业务代码。
3. 若走了 `taste-apply` 简报流程，按其要求仅向用户提出写回风格卡的建议，经同意后再改卡片。

交付前逐项确认：
- [ ] 单一主题，未混搭风格
- [ ] 所有视觉元素均已到位（无灰色占位框、无外部图床失效图、无 emoji 图标）
- [ ] 代码绘 `<svg>` / `<canvas>` 具备 `viewBox` 或 DPR 缩放、`role="img"` + `aria-label`（或 `data-visual`），且随 Tweaks 联动
- [ ] `prefers-reduced-motion: reduce` 下无位移动画且文字与图形完整可见
- [ ] 在 `移动端`（390px）与 375px 宽下无横向滚动
- [ ] 正文对比度 ≥ 4.5:1，交互控件具备清晰焦点样式
- [ ] 所有 `tweaks` 拖动均有肉眼可见变化且未越出主题规范
