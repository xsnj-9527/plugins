---
name: theme-gallery
description: UI Studio theme "Gallery" - Floema-style (floema.com, by Büro) full-bleed editorial gallery. Cream + forest green + lime, one light neo-grotesque sans, 100vh pinned photo panels that stack, smooth inertial scroll, line-mask text reveals. Use when the ui-studio router picks gallery, or for brand stories, collections, architecture/design studios, portfolios with strong photography.
---

# Theme: Gallery（全幅画廊 · 参考 floema.com）

> UI Studio 主题之一。整页只用本主题；不要混入其他主题的字体、图形或动效。

一句话气质：**像翻一本大开本的品牌画册**——整屏照片一张张从下方盖上来，文字轻、细、少，节奏靠"停顿"。

## 1. 版式

- **全幅为主**：hero 与系列面板都是 `100vw × 100vh`，图片边到边，无页面左右留白。
- **12 栏 + 左侧编号轨**：最左约 2% 处一列竖排小编号（01–05）和一句小标语，像固定的页边栏；正文内容推到右侧，从约 25% 处起，宽约 45vw，让图片右半边留空。
- 页面节奏（可裁剪）：
  1. 米色 hero：标题水平垂直居中，上下各留约 40vh 空白。
  2. 3–5 个钉住叠放的全幅图片面板（每块 100vh），文字叠在图上，一条贯穿全屏的 1px 细线从标题后穿过。
  3. 米色宣言段 + 右上角两张新闻小卡（3:2 裁切）。
  4. 2 栏"最新作品"。
  5. 巨型居中列表：大字一行一项，小方形缩略图**嵌进文字行里**左右交替，计数写在括号里（"Nature (47)"）。
  6. 深绿引言段（文字为青柠色）。
  7. 3 栏图 + 图注。
  8. 订阅分栏。
  9. 青柠色页脚：巨大黑色品牌字母从左边缘出血 + 产品线框图铺底。
- 内页网格：4 栏不等高瀑布流，卡片之间**只用 1px 细线**分隔，无阴影、无圆角面板。
- 唯一分隔符：1px 细线。

## 2. 字体

- 全站**一个**新怪诞无衬线：`"Inter Tight"`（拉丁）+ `"Noto Sans SC"` 300/400（中文）；可替换为 Neue Haas / Suisse 授权字体。不用衬线。
- 字重只用 **300–500**；层级靠字号和留白，不靠加粗。
- 句首大写（sentence case），只有极小的导航/标签可全大写。
- H1：`5vw`（约 64–72px），300–400，行高 1.05，字距 -0.01em，居中两行。
- 面板标题：`2.2vw`（约 28–34px），300，行高 1.25，左对齐 2–3 行。
- 宣言大字：`3.5–4vw`，400，紧行距。
- 正文/图注：14–15px，灰色，行高 1.5。微标签：11–12px，字距 0.04em。

## 3. 色彩与图像

| Token | 值 | 用途 |
|---|---|---|
| `--cream` | `#F1ECE6` | 几乎所有底色 |
| `--ink` | `#171614` | 文字、页脚大字 |
| `--ink-2` | `#6F6A63` | 正文灰 |
| `--forest` | `#0C3A32` | 引言段底色 |
| `--lime` | `#E4EA5E` | 全站强调：滚动进度条、页脚、引言文字、浮动按钮 |
| `--tag-coral` `--tag-tan` `--tag-sage` `--tag-greige` | `#E8734A` `#C9A77C` `#B9C8A4` `#CFC6B8` | 每个系列一个胶囊标签色 |

- 图像：**真实环境摄影**——阴天、低饱和、低对比、轻微胶片颗粒；或在纯米色上的干净产品渲染（无框，直接落在底色上）。纹理只来自照片里的材质（木、混凝土、再生塑料）。
- 插画只允许一种：页脚的**细线产品线框图**（1px 黑线，技术图纸感）。
- 全幅照片上加淡淡暗色遮罩保证白字可读；缩略图为 2–4px 圆角小方块。
- 生图提示词（`generate_image`）：`Editorial documentary photograph, overcast soft light, muted low-contrast colors, subtle film grain, <SUBJECT> in a real outdoor setting, wide 16:9, generous negative space on the left, no text, no people looking at camera.`

## 4. 组件

- **导航**：固定在顶部、**无背景条**。左：Logo + 细竖线 + 搜索图标；右：几个独立的白色胶囊小按钮（11px 文字）+ 语言切换。经过深色照片时 Logo 反白（`mix-blend-mode: difference`；注意 Logo 必须放在导航容器**外面**单独 fixed，否则混合模式被导航的层叠上下文隔离而失效）。顶部 2px 青柠色**滚动进度条**。当前项下方一个小圆点。
- **按钮**：全圆角胶囊，12px 文字；左侧可拼一个小圆角方块装图标（图标块 + 胶囊连在一起）。照片上白底黑字，米色上黑底米字。
- **链接**：文字 + "→"；照片卡片右下角一个白色圆形黑箭头按钮。
- **左下角浮动圆形青柠按钮**（可选：联系 / 目录下载）。

## 5. 动效（「慢、软、靠停顿」）

| 元素 | 动效 | 参数 |
|---|---|---|
| 整页滚动 | 惯性平滑滚动 | Lenis（`lerp 0.08`），无 Lenis 时用原生滚动 |
| Hero | 钉住；下一块全幅图从底部上移盖住它 | 纯 CSS `position: sticky; top: 0`，图片本身不淡入、不缩放 |
| 系列面板 | 钉住叠放：当前面板停留一屏，内容（编号、标签、标题、按钮）随下一块盖上而轻微上移 + 变淡 | 内容 `translateY(0→-6vh)`、`opacity 1→0.2`，跟随滚动进度 |
| 标题/段落 | **逐行遮罩揭示**：每行在 `overflow:hidden` 容器里从 `translateY(105%)` 升到 0 | `1000ms cubic-bezier(0.16,1,0.3,1)`，行间错峰 `80ms` |
| 贯穿细线 | 从左向右画出 | `scaleX(0→1)`，`1200ms` 同曲线 |
| 网格卡片 | 淡入 + 上移 30px，按列/行错峰 | `900ms`，错峰 `70ms` |
| 图片 | 不缩放、不模糊，只靠被覆盖/遮罩擦出 | — |

- **不要**：视差文字、WebGL 扭曲、自定义光标、弹跳、缩放入场。
- 实现：引入 `assets/motion.js`（自带逐行拆分、钉住面板内容淡出、进度条；检测到 `window.Lenis` 时自动启用平滑滚动）。需要平滑滚动时在它之前加 `<script src="https://unpkg.com/lenis@1.1.13/dist/lenis.min.js"></script>`。
- 标记：标题加 `data-lines`；钉住面板用 `.gl-stack > .gl-panel`；网格容器加 `data-reveal-group`。

## 6. 反模式

- 使用衬线或粗体标题；字重 > 500
- 卡片阴影、大圆角面板、彩色渐变
- 照片高饱和/高对比、棚拍感人像、库存图
- 青柠色大面积用在正文区（只用于进度条、页脚、引言、一个按钮）
- 图片缩放/Ken Burns、文字逐字母乱跳

## 7. 交付检查

1. 每块全幅面板是否真的被下一块"盖住"而不是推走？
2. 标题是否逐行从遮罩下升起，节奏慢而软？
3. 整页是否只有一个无衬线字体、字重 ≤ 500？
4. 375px 下面板仍是 100svh、文字不溢出？`prefers-reduced-motion` 下取消钉住动效与遮罩动画？

## 附件

- `assets/tokens.css` · `assets/motion.js` · `assets/demo.html`
