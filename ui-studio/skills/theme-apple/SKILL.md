---
name: theme-apple
description: UI Studio theme "Apple" - authentic Apple Human Interface Guidelines 2026 (iOS 26 & macOS Tahoe Liquid Glass) application design system. Use when the ui-studio router recommends Apple HIG, or when the user builds an iOS/macOS-inspired web app, desktop app, mobile app, workspace, or utility dashboard needing floating translucent Liquid Glass navigation, Large Title scroll collapse, and adaptive Tahoe sidebar architecture.
---

# Theme: Apple（HIG 2026 · Liquid Glass 应用体系）

> UI Studio 一等应用级主题之一。只在被选中时整页使用；严禁与 Material Design 3、Editorial、Terminal 或 Toon 的材质、圆角、控件或动效混搭。

一套忠于 **Apple Human Interface Guidelines 2026（iOS 26 & macOS Tahoe）** 的通用现代应用设计规范：内容层纯净克制、留白舒展，导航与控制层以具备光学折射感的 **Liquid Glass** 轻盈浮于内容之上，在移动与桌面宽屏间自然流转。

动手写任何 UI 前，先通读本文件；交付前逐项核对末尾的「交付验收清单」。

---

## 0. 铁律与防过拟合契约

1. **Liquid Glass 严格分层（严禁玻璃叠玻璃）**：
   - Liquid Glass 材质**仅用于导航层与浮动控制层**（悬浮底栏、顶栏紧凑条、macOS 悬浮侧边栏、顶部控制胶囊、圆钮）。
   - 主内容画布、表单与阅读区域必须保持纯净、不透明或柔和实色分层，确保文字与内容始终绝对清晰；严禁在玻璃卡片里再嵌套重度毛玻璃卡片。
2. **三项结构红线**：
   - **严禁贴底死板通栏矩形底栏**（必须使用四周留白、悬浮于内容之上的全圆角胶囊 `.ap-tabbar`）。
   - **严禁硬 `1px` 表格框切碎画面**（以留白、轻柔明度分层与内缩发丝分隔线建立秩序）。
   - **严禁在界面中堆砌工程术语与教学小字**（绝不出现 "Apple HIG"、"Liquid Glass"、"Size Class"、"原语" 等自说自话的注释文案）。
3. **反过拟合铁律（Domain-Agnostic Contract）**：
   - 本主题只提供**去领域化的通用容器结构、光学材质、排版韵律与弹簧微交互曲线**，不绑定任何具体业务品类。
   - **严禁把特定垂直领域的组件（如音乐迷你播放条、超大专辑封面、声波动画）强行套进笔记、清单、表单、财务或效率工具中**。
   - 次级悬浮胶囊槽 `.ap-floating-bar` 属于**按需启用原语**：仅当产品确实存在持续后台状态（如实时同步、倒计时、语音转写、媒体播放）或高频全局快捷入口（如全局快速新建/搜索）时才启用；普通工具与工作区只保留主悬浮胶囊底栏 `.ap-tabbar`。

---

## 1. 色彩与 Liquid Glass 光学配方

所有语义与光学变量见 `assets/tokens.css`（统一 `--ap-*` 前缀），默认亮净浅色，通过 `:root[data-theme="dark"]` 一键切换深空暗色。

### 1.1 基础语义色板

| 语义角色 | 浅色值 (`light`) | 深色值 (`dark`) | 用途 |
|---|---|---|---|
| `--ap-bg` | `#FBFBFD` | `#0B0B0D` | 主画布底色（克制柔白/深空暗底，避开刺眼纯 `#FFF`/`#000`） |
| `--ap-surface` | `#F3F3F7` | `#1C1C1E` | 次级柔和分组卡片与抬升容器 |
| `--ap-ink` | `#1D1D1F` | `#F5F5F7` | 主标题、正文与高对比图标（对比度 ≥ 12:1） |
| `--ap-ink-secondary` | `rgba(29,29,31,0.62)` | `rgba(245,245,247,0.64)` | 次要说明、副标题（对比度 ≥ 4.8:1） |
| `--ap-ink-tertiary` | `rgba(29,29,31,0.40)` | `rgba(245,245,247,0.40)` | 辅助元信息、时间戳、占位提示 |
| `--ap-hairline` | `rgba(60,60,67,0.11)` | `rgba(255,255,255,0.105)` | 内缩发丝分隔线（`0.5px`–`1px`） |
| `--ap-accent` | `#0071E3` | `#0A84FF` | 全局单一系统强调色（主按钮、激活态图标/链接） |

- **单一强调色原则**：默认使用 Apple 中性系统蓝（`#0071E3` / `#0A84FF`）；若产品有明确品牌色，可仅覆盖 `--ap-accent`、`--ap-accent-hover` 与 `--ap-accent-soft`（可选 Apple 系统色样：绯红 `#FA2D48`、翠绿 `#28A745`、暖琥珀 `#D97706`、靛蓝 `#5856D6`），但全应用只保留一个主强调色。
- **macOS 侧边栏图标色律**：Tahoe 规范下侧边栏未选中图标保持单色适应色（浅色炭黑 / 深色柔白），仅激活项以高亮透镜底与强调色图标区分，避免五颜六色的图标与半透明玻璃背景互相干扰。

### 1.2 Liquid Glass 三层光学构造

真正的 Liquid Glass 绝不是“半透明白底 + `blur(10px)`”，必须由三层共同组成（封装在 `.ap-glass`）：

1. **高饱和折射背景**：`backdrop-filter: saturate(200%) blur(24px)` 配通透微梯度底色（浅色 `rgba(255,255,255,0.66)` → `rgba(248,248,253,0.50)`；深色 `rgba(52,52,60,0.62)` → `rgba(28,28,34,0.52)`），让下方滚动的色彩自然折射透出。
2. **镜面高光顶边与光学光泽**：外层 `box-shadow` 组合顶部亮面描边 `inset 0 1.25px 0 rgba(255,255,255,0.92)`（深色 `0.24`）+ 极细外轮廓 `0 0 0 0.5px` + 柔和扩散投影；`::before` 叠加柔和顶部光学光泽渐变。
3. **Scroll Edge Effect（滚动边缘渐隐）**：在悬浮底栏与桌面浮顶控制栏下方布置极轻度 progressive blur + 低透明度渐变遮罩（`.ap-scroll-edge-bottom` / `.ap-scroll-edge-top`），避免用高不透明白幕把玻璃后的色彩彻底盖死。

---

## 2. 排版、空间秩序与 Large Title 滚动收缩

- **字体栈**：优先调用系统原生 SF 与苹方体系：
  - Display：`--ap-font-display: -apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Hiragino Sans GB", "Helvetica Neue", sans-serif`
  - Text：`--ap-font-text: -apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", "Hiragino Sans GB", "Helvetica Neue", sans-serif`
- **字阶与数字纪律**：
  - Large Title：`32px–36px`、`font-weight: 700`、`line-height: 1.14`、`letter-spacing: -0.03em`
  - Section Title：`20px–22px`、`font-weight: 700`、`letter-spacing: -0.022em`
  - Body：`15px`、`line-height: 1.45`；Caption / Tab Label：`10.5px–12.5px`
  - 所有数字统计、进度百分比、日期时间一律开启 `font-variant-numeric: tabular-nums`。
- **Large Title 连续滚动收缩**：
  - 页面顶部展示醒目大标题；通过 `AppleUI.bindLargeTitleScroll(...)` 将滚动进度映射为 `--ap-title-collapse`（`0..1`），使 Large Title 平滑淡出微缩，同时顶部 `.ap-header` 柔滑浮现居中紧凑标题（`16.5px` / `600`）与毛玻璃底衬及发丝底边。
- **空间与分隔纪律**：
  - 用对齐表达归属、用缩进表达层级、用渐进显示（Progressive Disclosure）把细节放进次级视图或 Sheet，首页只留扫视核心。
  - 列表使用 `.ap-list` **无框内缩分隔线**：`0.5px` 细线仅从文字起始列画到行尾（逻辑属性 `inset-inline-start`），绝不穿透左侧图标/头像，也不在列表外围套 1px 矩形框。

---

## 3. 跨端自适应架构（`<840px` vs `>=840px`）

`assets/primitives.css` 使用 `@layer apple-primitives` 与 CSS 逻辑属性（天然兼容 RTL），以 `840px` 作为紧凑与宽屏结构转换点：

### 3.1 移动端 / 紧凑视口（`<840px`）
- **顶部导航 `.ap-header`**：透明起步，滚动时转为毛玻璃紧凑栏；右侧浮置圆形玻璃快捷钮（如浅/深切换），次级页面左侧浮出圆形玻璃返回钮。
- **底部悬浮胶囊底栏 `.ap-tabbar`**：`border-radius: 9999px`、距底与左右各 `14px` 呼吸留白，内置随选中项弹性滑动的玻璃透镜 `.ap-tabbar-lens`。
- **可选次级悬浮胶囊 `.ap-floating-bar`**：仅当存在真实持续后台状态或全局快捷入口时置于 `.ap-tabbar` 上方 `9px` 处；无此需求时直接省略。
- **详情与次级操作 `.ap-sheet`**：底部平滑上滑的 iOS Sheet，带顶部抓手条 `.ap-sheet-grabber`，展开时底层 `.ap-main` 轻微后缩（`scale(0.96)` + `border-radius: 20px`）形成真实景深。

### 3.2 桌面宽屏（`>=840px` · macOS Tahoe）
- **左侧悬浮玻璃侧边栏 `.ap-sidebar`**：`240px` 宽、四周留 `12px` 呼吸间距、`border-radius: 22px`，承接主导航与高频快捷条目。
- **顶部浮空控制栏 `.ap-topbar`**：
  - 左侧：详情返回圆钮 + 滚动后浮现的 **同材质悬浮 Liquid Glass 标题胶囊 `.ap-topbar-title`**（`height: 36px; border-radius: 9999px`，**严禁裸字叠压下方滚动内容**）。
  - 中央：紧凑悬浮玻璃控制胶囊 `.ap-toolbar-pill`（承接全局搜索、视图切换或实时控制）。
  - 右侧：悬浮玻璃功能圆钮（如外观切换）。
- **右侧宽舒画布**：内容居中约束最大行宽（约 `1040px`），卡片网格在 `>=840px` 与 `>=1080px` 阶梯展开为 2–4 列，详情 Sheet 优雅转为居中浮窗模态卡片。

---

## 4. 动效规范与无障碍降级

- **曲线体系**：
  - 主弹簧阻尼：`--ap-ease-spring: cubic-bezier(0.32, 0.72, 0, 1)`（导航、Sheet、滚动状态过渡）
  - 轻弹性回弹：`--ap-ease-bounce: cubic-bezier(0.34, 1.36, 0.64, 1)`（玻璃透镜滑块、收藏/确认微弹）
  - 微按压反馈：可点击卡片与胶囊按压态轻缩 `scale(0.965)`–`scale(0.98)`，不滥用夸张悬停放大。
- **脚本零依赖与 `file://` 兼容**：
  - `assets/motion.js` 采用经典非模块 `'use strict'` IIFE，挂载 `window.AppleUI`（`bindLargeTitleScroll`、`bindTabPill`、`bindSegmented`、`bindSheet`、`setTheme`、`toggleTheme`、`bindThemeMessage`），无需打包工具，双击 `file://` 打开零 CORS 报错。
- **减弱动态效果**：完整支持 `@media (prefers-reduced-motion: reduce)`，强制将过渡与动画时长压缩至无位移/瞬时响应。

---

## 5. 反模式清单（出现任意一条即返工）

- [ ] 贴底 100% 通栏的死板矩形导航栏，或底部玻璃背后被不透明白幕完全遮死
- [ ] 硬 `1px` 表格框切块、卡片套卡片、或玻璃上面叠重度玻璃
- [ ] 桌面端滚动时左上角裸字直接压在滚动卡片/图片上（未包悬浮玻璃标题胶囊）
- [ ] 把音乐播放器、大专辑封面、波浪进度条等无关领域元素硬套进普通应用
- [ ] 混用 Material Design 3 的实色顶栏、宽 `secondaryContainer` 胶囊指示器或 Tonal Ripple
- [ ] 界面中夹带 "Apple HIG"、"Liquid Glass"、"原语" 等工程/设计教学小字
- [ ] 使用 emoji 当图标，或混用线条粗细不一的第三方彩色图标库
- [ ] 纯白 `#FFFFFF` / 纯黑 `#000000` 生硬对比，或暗紫霓虹光晕
- [ ] 静态参考页使用 `<script type="module">` 导致本地 `file://` 双击打开空白报错

---

## 6. Infinite Canvas Tweaks 建议与交付验收清单

### 6.1 联动 Infinite Canvas 推荐 Tweaks 控件
在画布侧边提供轻量调优面板时，推荐且仅暴露 3 组核心旋钮：
1. **外观模式**（Segmented）：`浅色` / `深色`（切换 `data-theme`）
2. **玻璃通透度**（Slider）：`0.75`–`1.20`（微调 `--ap-glass-alpha`，观察内容折射变化）
3. **系统强调色**（Swatches）：Apple 蓝 `#0071E3` / 翠绿 `#28A745` / 暖琥珀 `#D97706` / 绯红 `#FA2D48` / 靛蓝 `#5856D6`

### 6.2 交付验收清单
1. **第一眼质感**：像原生 iOS 26 / macOS Tahoe 应用一样通透克制吗？有没有任何多余的工程说明小字或硬框？
2. **玻璃与滚动**：移动端 `390×844` 向下滚动时，Large Title 是否平滑收进毛玻璃顶栏？下方内容是否从底部悬浮胶囊玻璃背后柔和透出？
3. **跨端与无溢出**：在 `390×844`（移动）与 `1280×800`（桌面宽屏）下均零横向溢出；宽屏滚动时左上角标题是否呈现悬浮玻璃胶囊且清晰可读？
4. **明暗双态**：浅色与深色模式一键切换无延迟、所有文字对比度 ≥ 4.5:1。
5. **去领域化与 `file://` 直开**：无无关业务过拟合组件；直接通过 `file://` 与本地 HTTP 打开控制台均零 JS 报错、零 404；`prefers-reduced-motion` 下动效平滑降级。

---

## 资产清单

- `assets/tokens.css`：纯 `--ap-*` 浅/深语义色、Liquid Glass 光学材质变量、连续圆角阶梯、SF 字体栈与弹簧曲线。
- `assets/primitives.css`：`@layer apple-primitives` + 逻辑属性通用原语（悬浮胶囊底栏、可选次级悬浮槽、Large Title 收缩顶栏、Scroll Edge、macOS 悬浮侧边栏、无框内缩列表、Sheet 浮层）。
- `assets/motion.js`：经典非模块 IIFE（`window.AppleUI`），兼容 `file://` 直开与 `postMessage` 明暗同步。
- `assets/demo.html`：中性通用工作区参考样板（总览 / 清单 / 归档 + 详情 Sheet + 跨端自适应），零领域过拟合。
