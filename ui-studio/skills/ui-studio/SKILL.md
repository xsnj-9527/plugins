---
name: ui-studio
description: Entry point of the UI Studio v2.0 design plugin. Use FIRST whenever building or restyling any web UI, desktop app, mobile app, dashboard, landing page, portfolio, or component, or when the user asks for a good-looking / 有设计感 / 高级 front-end. Picks exactly one of five isolated themes (theme-apple, theme-material, theme-editorial, theme-terminal, theme-toon), then hands off to that theme's skill. Prevents mixing styles.
---

# UI Studio · 选主题、只用一个

UI Studio 是一组**互相隔离**的应用与前端视觉系统（v2.0 精简为 5 套）。每套主题包含完整的：色彩与材质体系 · 版式与响应式骨架 · 字体层级 · 组件原语 · 动效规范 · 反模式 · 交付检查，以及可直接运行的 `tokens.css`（应用级含 `primitives.css`）/ `motion.js` / `demo.html`。

## 1. 主题目录（5 套隔离主题）

| 主题 | 轨道 | 灵感与体系 | 一句话气质 | 核心结构与材质 | 适合 |
|---|---|---|---|---|---|
| `theme-apple` | 应用轨 | Apple HIG 2026（iOS 26 & macOS Tahoe） | 通透克制的液态玻璃应用 | 悬浮 Liquid Glass 导航/控制层、Large Title 滚动收缩、`<840px` 悬浮胶囊底栏 ↔ `>=840px` macOS 悬浮玻璃侧边栏、无框内缩分隔列表 | 移动端/桌面端应用、效率工具、个人空间、媒体与现代 Web App |
| `theme-material` | 应用轨 | Google Material Design 3（M3 Expressive） | 温润灵动的动态色彩应用 | 18 角色 HCT 动态色阶（4 套开箱预设）、5 级实色 Surface Container、五档断点与 `List-detail`/`Supporting pane`/`Feed`、悬浮胶囊底栏 + Pill / `88px` Rail、分组圆角列表与形变主钮 | 跨平台应用、多窗格工作台、协作/信息管理、仪表盘与工具应用 |
| `theme-editorial` | 表达轨 | Claude / 纸质杂志 | 印在米白纸上的杂志 | 不对称编辑网格、细线分格、暖纸低饱和、人文衬线、艺术插画（七种画法）、900ms 静静浮现 | 个人主页、文章出版、文档展示、文化与 AI 工具介绍 |
| `theme-terminal` | 表达轨 | terminal-industries.com | 会动的工程图纸 | 黑色大场面 ↔ 白色网格纸、切角转场、钉住双栏、3D 渲染与线框/点云 X 光、打字机与逐字擦色 | B2B 基础设施、AI、数据工程、开发者产品 |
| `theme-toon` | 表达轨 | messenger.abeto.co | 会转动的动画截帧 | 全屏 3D 舞台钉住 + 米灰纸内容区、赛璐璐 3D / cel SVG（平涂 + 一档硬阴影 + 暖炭描边）、滚动转主体与轻弹出 | 游戏感、治愈、童趣、绘本与插画感产品 |

## 2. 怎么选（双轨路由）

1. **用户点名了主题或参考体系** → 直接选用对应主题：
   - 苹果风 / iOS 26 / macOS Tahoe / Apple HIG / Liquid Glass → `theme-apple`
   - 谷歌风 / Material / M3 / Pixel / HCT 动态取色 → `theme-material`
   - 温暖 / Claude 风 / 杂志感 / 纸质出版 → `theme-editorial`
   - 工程图纸 / 极客 / Terminal → `theme-terminal`
   - 卡通渲染 / 赛璐璐 / Toon / 像 Abeto → `theme-toon`
2. **未点名 → 按双轨判断，给用户「1 个推荐 + 1 个备选」**，一句话说明理由，等用户确认；用户说"你定"直接用推荐：
   - **应用轨（Web App / 桌面客户端 / 移动 App / 工具仪表盘 / 个人工作区）**：默认在 `theme-apple` 与 `theme-material` 之间给 **1 个推荐 + 1 个备选**（偏通透轻量、苹果原生层次推荐 `theme-apple`；偏动态色彩氛围、多窗格工作流推荐 `theme-material`）。
   - **表达轨（网页 / 出版物 / 展示页 / 3D 体验）**：
     - 阅读、文章出版、文档展示、个人表达 → `theme-editorial`
     - B2B 基础设施、AI、数据与开发者工程视觉 → `theme-terminal`
     - 3D 赛璐璐、治愈、童趣或绘本感互动 → `theme-toon`
3. **个人品味与体系解禁边界**：
   - 未指定应用体系且偏阅读/编辑/个人表达时，默认维持 `theme-editorial`（暖纸、低饱和、衬线、微圆角）。
   - 选定 `theme-apple` 或 `theme-material` 时，严格按对应官方体系执行（允许系统无衬线、规范圆角，以及 Apple 规范内的 Liquid Glass / M3 规范内的 HCT 色阶），但始终禁止脏毛玻璃、暗紫霓虹、纯 `#000`/`#FFF` 生硬对比与模板卡片墙。

## 3. 隔离铁律（最重要）

- **一个页面/应用 = 一个主题**。只加载被选中主题的样式与脚本资产。
- **严禁跨体系混搭**，重点红线：
  - **严禁在 `theme-material` 中混入毛玻璃（`backdrop-filter`）**：M3 顶栏必须使用实色 `surface` → `surface-container` 表面层级过渡。
  - **严禁在 `theme-apple` 中混入 M3 的 `secondaryContainer` Pill 指示器、圆形↔方圆主钮形变或波浪进度条**；且 Liquid Glass 仅限导航、顶栏、底栏与悬浮控制层，绝不铺满正文卡片区。
  - **严禁跨领域过拟合**：选应用级主题时只继承容器骨架、光学/表面材质、断点与微交互原语，严禁把某类特定业务组件（如迷你播放条、波浪进度条）硬套进无关产品（波浪进度仅限真实连续进度场景）。
  - `theme-editorial` 不用大圆角卡片与重阴影；`theme-terminal` 不用圆润手绘插画；`theme-toon` 不用偏移硬投影与滚动淡入上浮。
- 想要"融合风格"时：先说明会稀释风格，建议选单一主题为主；用户坚持时，以一套主题为骨架、另一套只借色调，并在交付说明里写明。
- 多页面网站或多视图应用：全站保持同一主题。

## 4. 工作流程

1. 按第 2 节选定唯一主题，**通读该主题的 `SKILL.md`** 后再动工。
2. 以该主题的 `assets/demo.html` 为中性骨架起步，复制其 `tokens.css`（应用级主题同步复制 `primitives.css`）与 `motion.js` 到项目中。
3. **纯静态演示页默认采用经典非模块 `<script>`**（避免 `type="module"` 在 `file://` 双击直开时被 CORS 拦截），保证本地直开与 HTTP 均可零报错运行。
4. 按主题规范准备真实图像或手绘统一风格 SVG；**严禁灰色占位框、严禁 emoji 当图标**。
5. 界面保持纯净克制，**严禁在 UI 内堆砌工程注释小字、断点参数表或设计系统自报家门标签**。
6. 跑完所选主题的交付检查，再跑下方通用检查。

## 5. 通用检查（所有主题）

- [ ] 只引用了一个主题的样式与脚本资产，无任何跨体系混搭
- [ ] 界面零工程说明小字、零贴底死板通栏、零硬边框卡片墙、零 emoji 当图标
- [ ] 纯静态 HTML 演示默认经典 `<script>`，直接 `file://` 打开与 HTTP 预览均零 console 报错、零 404
- [ ] `prefers-reduced-motion: reduce` 下：无位移动画、文字完整可见
- [ ] 375px / 390px 移动端与 1280px 桌面端无横向滚动，响应式降级自然
- [ ] 正文对比度 ≥ 4.5:1；所有按钮和交互控件可键盘聚焦且焦点可见
- [ ] 图片有 `alt`；装饰性 SVG 带 `aria-hidden="true"`
- [ ] 第三方脚本（如 three.js）仅在所选主题明确需要时引入

## 附件

- `references/motion-cheatsheet.md`：五套主题的动效参数速查表（便于对比，避免串用）。
