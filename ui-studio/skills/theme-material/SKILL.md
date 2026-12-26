---
name: theme-material
description: UI Studio theme "Material" - authentic Google Material Design 3 (M3 Expressive) application system with 18-role HCT dynamic color palettes, 5-level tonal surface containers, 5 window size classes (Compact through Extra-large), canonical List-detail / Supporting pane / Feed layouts, floating pill navigation bar, 88px Navigation Rail, grouped rounded lists, shape-morphing buttons, and zero glassmorphism. Use when the ui-studio router selects theme-material, or for Android / Pixel / Google-style web, desktop, or mobile apps, productivity tools, dashboards, and expressive tonal interfaces.
---

# Theme: Material（Google Material Design 3 · M3 Expressive）

> UI Studio 一等应用级主题。整页严格忠于 Material Design 3（含 M3 Expressive）设计体系，严禁与 Apple 玻璃拟态或其他主题混搭。

一句话气质：**温润、明朗、有呼吸感的动态色调空间**——整套界面由 18 角色 HCT 动态色与 5 级 `Surface Container` 明度阶梯自然托起层次，用大圆角分组、弹性形变与实色表面过渡营造现代 Google 应用的亲和力与秩序感。

动手写任何 UI 之前，先通读本文件；交付前逐项核对第 6 节「交付验收清单」。

---

## 0. 铁律与防过拟合契约

1. **零毛玻璃混搭**：顶栏采用纯正 M3 实色表面层级过渡——静止态实色 `var(--md-surface)`，滚动超过阈值后平滑切换为实色 `var(--md-surface-container)`。**全站严禁使用任何毛玻璃或半透明背景模糊效果**，绝不混入 Apple Liquid Glass 材质。
2. **纯 Tonal 分层，零硬框、零死板通栏**：所有容器与卡片完全依靠 5 级 `Surface Container` 明度阶梯与大圆角分组建立层次，严禁使用生硬 1px 细边框切块；移动端底栏采用悬浮大圆角胶囊导航栏（Floating Pill Navigation Bar），严禁贴底死板通栏矩形条。
3. **界面零工程注释小字**：成品界面中**严禁出现**“Material 3”“Surface Container”“HCT”“Breakpoints”“List-detail”等自说自话的设计术语、参数表或教学标签，一切层级由材质与排版自然表达。
4. **反过拟合铁律（Domain-Agnostic Contract）**：本主题只沉淀通用的**五档断点脚手架、三大经典布局、18 角色 HCT 色阶、分组圆角列表与形变原语**，绝不绑定任何单一行业（如播放器、电商或聊天）：
   - 按产品真实信息架构选用 `List-detail`、`Supporting pane` 或 `Feed`，不把无关业务模块硬套进新项目；
   - **波浪进度条（Wavy Progress Indicator）仅限媒体播放、文件上传/下载、同步任务等真实连续进度场景按需选用**，普通列表/表单/静态页面严禁滥用。

---

## 1. 18 角色 HCT 动态色彩系统

所有表面、容器、文字与强调色均通过 `assets/tokens.css` 中的 18 个官方 `--md-*` 语义角色驱动，全部正文与容器组合经 WCAG 2.1 校验达到 **≥ 6.0:1** 对比度，且 5 级 `Surface Container` 亮度严格单调递进：

| 语义角色 | CSS 变量 | 核心职责 |
|---|---|---|
| Base Surface | `--md-surface` | 页面主画布、静止态顶栏 |
| Container Lowest | `--md-surface-container-lowest` | 最低调基底（极浅卡片或沉浸区底色） |
| Container Low | `--md-surface-container-low` | Navigation Rail、分组列表默认行、Supporting Pane |
| Container | `--md-surface-container` | 滚动态实色顶栏、次级聚焦卡片、悬浮 hover |
| Container High | `--md-surface-container-high` | 悬浮胶囊底栏、圆形图标按钮、Dialog 弹窗容器 |
| Container Highest | `--md-surface-container-highest` | 最高明度容器、进度底轨、强调 hover |
| Primary / On Primary | `--md-primary` / `--md-on-primary` | 核心主动作、形变主按钮、激活态关键标识 |
| Primary Container | `--md-primary-container` / `--md-on-primary-container` | 主聚焦卡、FAB 容器、柔和暖调承载区 |
| Secondary Container | `--md-secondary-container` / `--md-on-secondary-container` | 导航 Pill Indicator、选中态筛选 Chip、选中列表行 |
| Tertiary Container | `--md-tertiary-container` / `--md-on-tertiary-container` | 轻量分类徽标、次级补充强调（克制使用） |
| On Surface / Variant | `--md-on-surface` / `--md-on-surface-variant` | 主正文与次要说明文字（绝不用纯 `#000`/`#FFF`） |
| Outline / Variant | `--md-outline` / `--md-outline-variant` | 仅用于焦点环、拖拽握柄与极克制分隔提示 |

### 4 套开箱低饱和高对比预设色板（× 浅 / 深模式）

通过 `<html data-palette="terracotta|ocean|forest|slate" data-theme="light|dark">` 或 `M3UI.setPalette(name)` 一键整页动态换色（`background-color` / `color` 配合 `360–480ms` 平滑过渡）：

| 预设键值 | 气质 | 浅色 Surface / Primary | 深色 Surface / Primary | 适用方向 |
|---|---|---|---|---|
| `terracotta`（默认） | 暖陶砂岩 | `#FFF6F3` / `#A23E23` | `#1F1410` / `#FFB5A0` | 个人空间、效率写作、生活服务 |
| `ocean` | 深海雾蓝 | `#F0FAFF` / `#006782` | `#10181C` / `#83D1EF` | 通讯、协作、研发与云服务 |
| `forest` | 晨雾森绿 | `#F2FAF1` / `#2F6A3E` | `#121812` / `#9FD3A9` | 健康、笔记知识库、自然阅读 |
| `slate` | 建筑岩灰 | `#F6F8FB` / `#3A5673` | `#12151A` / `#AECBE8` | 财务、通用工具、极克制工作台 |

当产品具备强视觉主体（如封面、文档主题色、工作区色标）时，可调用 `M3UI.applyCustomTokens(tokenMap)` 实时注入自定义 18 角色 HCT 色板，实现全页随内容呼吸染色。

---

## 2. 五档响应式断点与三大经典布局

`assets/primitives.css` 基于 `.m3-shell`（容器查询 `container: m3-shell / inline-size`）在 `@layer m3-visibility` 中以**互斥区间**实现 M3 官方五档窗口尺寸规范，同时兼容全屏视口与嵌入式画布预览：

| Window Size Class | 宽度区间 | 导航形态 | 推荐内容窗格 |
|---|---|---|---|
| **Compact** | `< 600px` | 底部悬浮胶囊导航栏 `.m3-dock` | 单窗格（列表点入切换详情） |
| **Medium** | `600px – 839px` | 居中收束悬浮胶囊底栏 | 单窗格或 2 列 Feed |
| **Expanded** | `840px – 1199px` | 左侧 `88px` Navigation Rail `.m3-rail` | 双窗格 `List-detail` / `Supporting pane` / 2 列 Feed |
| **Large** | `1200px – 1599px` | 左侧 `88px` Navigation Rail | 宽舒双窗格（主列 `340–400px` + 流体详情）/ 3 列 Feed |
| **Extra-large** | `>= 1600px` | 左侧展开式 `220px` Navigation Drawer/Rail | 宽舒双窗格或 4 列 Feed |

### 三大经典布局原语

- **`List-detail`（`.m3-list-detail`）**：适合收件箱、消息、笔记、工单、联系人等主从浏览；`<840px` 列表与详情分层切换（底栏保留所属 Tab 高亮），`>=840px` 自动并排展开，右侧详情区以 `28px` 大圆角 `surface-container-low` 承托。
- **`Supporting pane`（`.m3-supporting-pane`）**：适合文档编辑+大纲/属性、仪表盘+上下文侧板、专注主区+队列/摘要；`>=840px` 右侧常驻 `340–380px` 圆角面板，`<840px` 折入下方或通过原生 `<dialog class="m3-dialog">` 唤起。
- **`Feed`（`.m3-feed`）**：适合多维看板、项目卡、内容流；自动按五档断点从 1 列 → 2 列 → 3 列 → 4 列平滑排布，使用无边框 `24–28px` Tonal 卡片。

---

## 3. 排版与 M3 Expressive 形态语言

- **字体栈**：零外链系统无衬线显示与正文栈（`"Segoe UI Variable Display" / "HarmonyOS Sans SC" / "MiSans" / "PingFang SC" / "Microsoft YaHei UI" / system-ui`），确保 `file://` 与离线环境零加载报错；数字/时间统一 `font-variant-numeric: tabular-nums`。
- **圆角阶梯（Shape Scale）**：
  - `xs: 6px`（分组列表内部相邻角）
  - `sm: 12px`（未选中筛选 Chip、紧凑徽标）
  - `md: 16px`（按钮形变激活态、小型媒体缩略图）
  - `lg: 22px`（分组列表首尾外角、中等卡片）
  - `xl: 28px`（大卡片、桌面侧窗格、Dialog 弹窗）
  - `full: 9999px`（悬浮胶囊底栏、M3 Pill Indicator、选中态 Chip、默认圆形/胶囊按钮）
- **分组圆角列表（`.m3-grouped-list`）**：行间 `3px` 实色底隙；首行上角 `22px`、末行下角 `22px`、中间行 `6px`；当前选中/激活行以弹簧曲线平滑形变为 `18px` 全圆角并切换 `secondary-container` 底色。
- **悬浮胶囊底栏与 Pill Indicator**：底部留出轻盈悬浮呼吸间距，容器为 `surface-container-high` + 柔和色调投影；选中项通过 `::before` 伪元素以 `scaleX(0.32) → scaleX(1)` 弹性展开 `secondary-container` 胶囊，图标在描边（未选中）与实心（选中）之间切换。**注意：切页时务必原地更新 `.is-active` 类，避免重绘 `innerHTML` 截断弹簧过渡！**
- **形变主按钮（`.m3-morph-btn`）**：默认态为正圆（`50%`）或全圆胶囊（`9999px`），进入激活/进行中状态时以弹性曲线平滑形变为柔和方圆角（`16px–20px`）。
- **图标规范**：统一手绘圆润 Material Symbols 风格 SVG（`20–24px`，`stroke-width: 1.9–2.1`，`stroke-linecap: round`），严禁 emoji。

---

## 4. 动效与原语调用（`assets/motion.js`）

`assets/motion.js` 为零依赖经典非模块 IIFE 脚本（兼容 `file://` 与 `http://`），通过 `<script src="./motion.js"></script>` 引入后挂载 `window.M3UI`：

| 动效 / 原语 | API | 曲线与参数 |
|---|---|---|
| 动态色板切换 | `M3UI.setPalette('terracotta'\|'ocean'\|'forest'\|'slate')` | 表面/文字 `320–480ms cubic-bezier(0.2, 0, 0, 1)` |
| 浅/深色切换 | `M3UI.setTheme('light'\|'dark')` / `M3UI.toggleTheme()` | 同步 `data-theme`，可配合 `bindPostMessageSync` |
| 表面密度调节 | `M3UI.setDensity('compact'\|'comfortable'\|'spacious')` | 无级适配紧凑工具台与舒展消费端 |
| 顶栏滚动实色升级 | `M3UI.bindTopBarScroll(scrollEl, barEl)` | `scrollTop > 8` 切换 `.is-scrolled`（实色 `surface-container`） |
| Tonal Ripple | `M3UI.bindRipple(root)` | 点击处柔和同色径向扩散 `500ms`，降动效模式自动停用 |
| 主按钮形变切换 | `M3UI.bindMorphToggle(btn, cb)` | `border-radius` `440ms cubic-bezier(0.34, 1.56, 0.64, 1)` |
| 原生 Dialog 浮层 | `M3UI.bindDialog(dialogEl, opts)` | `showModal()` + 点击遮罩优雅收起 + Esc 原生支持 |
| **按需波浪进度条** | `M3UI.createWavyProgress(el, opts)` | **仅限媒体播放/下载/同步等真实连续进度**；进行时正弦波流动，暂停时阻尼拉直为直线 |

所有动画与波浪动效均遵循 `@media (prefers-reduced-motion: reduce)`，降动效模式下自动关闭位移、弹簧回弹与波形滚动。

---

## 5. 反模式清单与 Infinite Canvas Tweaks 建议

### 反模式清单（出现任意一条立即整改）

- [ ] 出现任何毛玻璃模糊或半透明顶栏/底栏（与 Apple HIG 混搭）
- [ ] 使用贴底通栏死板矩形底栏，或 1px 硬边框格子切块
- [ ] 界面里堆砌“Material 3”“Surface Container”“HCT”等工程说明小字
- [ ] 在非连续进度页面里强塞波浪进度条，或把播放器/专辑卡片硬套进普通效率应用
- [ ] `display: flex/grid` 样式覆写原生 `[hidden]` 导致隐藏覆盖层错误显示
- [ ] 切页/点击时整块重建导航或按钮 `innerHTML`，导致 M3 Pill Indicator 与 Shape Morph 弹簧动画丢失
- [ ] 使用 `<script type="module">` 导致静态演示文件双击 `file://` 打开时因 CORS 白屏
- [ ] 使用纯黑 `#000000` / 纯白 `#FFFFFF` 硬对比、暗紫霓虹光晕或 emoji 图标

### Infinite Canvas Tweaks 建议

在 Infinite Canvas 面板中为 `theme-material` 作品配置实时调参控件时，推荐暴露以下 3 项（不多不少，保持克制）：
1. **主题色板（Select / Swatches）**：`terracotta`（暖陶） / `ocean`（海蓝） / `forest`（森绿） / `slate`（岩灰）→ 调用 `M3UI.setPalette(val)`。
2. **外观模式（Toggle）**：`light` / `dark` → 调用 `M3UI.setTheme(val)`。
3. **表面密度（Segmented）**：`compact` / `comfortable` / `spacious` → 调用 `M3UI.setDensity(val)`。

---

## 6. 交付验收清单

1. **纯正 M3 材质隔离**：全站 CSS 中**零毛玻璃**；滚动时顶栏由实色 `surface` 平滑切换为实色 `surface-container`。
2. **动态色彩与对比度**：切换 4 套 HCT 预设（及浅/深色）时，整页 5 级容器、胶囊指示器、主按钮、分组高亮同步和谐变色，正文与按钮对比度 ≥ 4.5:1。
3. **五档跨端流畅性**：`390×844` 移动端（悬浮胶囊底栏 + 详情返回保留父 Tab 选中态）与 `1280×800` 桌面端（`88px` Navigation Rail + 双窗格）均零横向溢出。
4. **微交互真实生效**：导航 Pill 弹性展开、分组列表选中项 `6px → 18px` 圆润形变、主按钮圆形/胶囊 ↔ 柔方圆角形变、Tonal Ripple 与原生 `<dialog>` 全部流畅可用。
5. **零领域过拟合 & 零报错**：无无关行业占位痕迹、无工程解释小字；经典脚本结构在 **`file://` 本地直开** 与本地 HTTP 环境下均零 JS 报错、零 404。

---

## 附件

- `assets/tokens.css`：4 套 WCAG 校验 18 角色 HCT 色板（浅/深）+ 圆角/密度/排版/弹簧令牌。
- `assets/primitives.css`：`@layer m3-primitives, m3-visibility` 五档断点、三大经典布局与全部通用 M3 Expressive 原语。
- `assets/motion.js`：经典非模块 `window.M3UI` 交互与动效原语库（含按需波浪进度条）。
- `assets/demo.html`：中性通用工作区参考样板（支持 `file://` 直接打开预览）。
