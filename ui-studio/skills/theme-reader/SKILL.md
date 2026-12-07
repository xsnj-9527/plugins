---
name: theme-reader
description: UI Studio theme "Reader" - Readwise-style (readwise.io) warm reading-product landing. Cream page, high-contrast serif display with one italic word, humanist sans body, yellow highlighter swipes, tinted rounded panels with floating rotated cards, orange-gradient CTA panels, calm fade-and-rise with left-to-right stagger. Use when the ui-studio router picks reader, or for reading/notes/learning/productivity apps and SaaS that should feel friendly and bookish.
---

# Theme: Reader（暖读 · 参考 readwise.io）

> UI Studio 主题之一。整页只用本主题；不要混入其他主题的字体、图形或动效。

一句话气质：**像一本被认真划过重点的书**——奶油色纸面、优雅衬线大标题、一抹黄色荧光笔、圆润的产品截图面板上漂着几张歪斜的小卡片。

## 1. 版式

- **单栏居中容器**，最大宽度约 1040px，左右约 88px（移动端 20px）。除页面底色外没有边到边元素；彩色面板是"容器内全宽"的大圆角块。
- 吸顶导航（奶油底，无分隔线、无阴影、无模糊），约 64px 高。
- 区块间距很大：120–160px。节奏：
  1. Hero：大圆角面板（桃色→淡黄的柔和渐变），居中大标题 + 一句副标题 + 黑色胶囊按钮，面板里产品截图 + 漂浮的小卡片。
  2. 3 等分栏（图标块 + 标题 + 一句话，居中）。
  3. **左右交错的 2 栏功能行**（约 45/55），文字列窄（~420px，左对齐），另一侧是浅色圆角图片面板；每行换边。
  4. 居中集成区：一排排换行的应用图标块（7 + 6）。
  5. 橙色渐变推荐语面板：4 栏错落瀑布流的推文卡片，被面板圆角裁切。
  6. 3 栏卡片。
  7. 橙色渐变收尾 CTA 面板。
  8. 页脚：Logo 左，4 列小标题链接，右侧应用商店徽章。
- 圆角：面板 24–28px，小块/推文卡片 14–18px。**无边框**；阴影极柔：`0 24px 48px -12px rgba(60,40,20,.12)`。
- 分隔靠留白，不用分割线，不切换整段底色（除两个彩色面板）。

## 2. 字体

- 标题：高对比过渡衬线，**常规字重（400），不加粗**。拉丁 `"Newsreader"` / `"Source Serif 4"`（可换 Tiempos / Lyon 授权字体）；中文 `"Dream Han Serif CN W4"`（梦源宋体，ZeoSeven CDN）→ `"Noto Serif SC"`。
- **每个大标题里一个词用斜体**强调（中文用梦源宋体时改为在该词下加荧光笔或换赤橙色）。
- 正文/界面：人文无衬线 `"Inter"` / `"Noto Sans SC"`，400/500。
- H1 56–64px，行高 1.08，字距 -0.02em，居中；H2 36–42px 衬线；H3 20px 无衬线 500；正文 17–18px，行高 1.6，暖灰 `#6B6B66`；导航 15px。
- 不用全大写、不加宽字距（"NEW" 小胶囊除外）。

## 3. 色彩与图像

| Token | 值 | 用途 |
|---|---|---|
| `--cream` | `#FBF7F0` | 页面底 |
| `--ink` | `#1F1D1A` | 标题（暖炭黑） |
| `--ink-2` | `#6B6B66` | 正文灰 |
| `--orange` | `#F08A3C` | 品牌主色 |
| `--grad-warm` | `#F79541 → #FBC98B` | 推荐语面板、CTA 面板 |
| `--grad-hero` | `#FCE3CF → #FDF4D3` | Hero 面板 |
| `--highlight` | `#FBE38E` | 荧光笔 |
| `--blush` `--butter` `--mint` | `#F8E1DA` `#FBF0CF` `#E3EEE3` | 图片面板淡色底 |
| `--deep-green` | `#0E3A32` | 顶部公告条（可选） |

- **签名细节**：标题或正文里一个关键短语背后一道黄色荧光笔（矩形色块，略带左右内边距，无圆角，覆盖文字下半部到 85%）。
- 图像：**真实的产品界面截图**，放在淡色圆角面板里，带柔和阴影，常常**旋转 2–6° 并越出面板边缘**；周围漂几张小"摘录卡片"或应用图标块。不用插画、不用库存照片；书封、截图本身提供色彩。
- 图标：细线图标放在渐变填充的圆角方块里（14px 圆角，粉/橙/淡蓝渐变）。
- 没有真实截图时：用 HTML/CSS 直接画一个简化 UI 面板（列表、卡片、标签），不要用灰块占位。

## 4. 组件

- **导航**：Logo（小圆角方块里一个衬线字母）+ 3 个文字链接，右侧一个浅灰胶囊"登录"。
- **主按钮**：近黑实心胶囊，白字 15–16px / 500，内边距 14px × 26px。
- **次按钮**：浅灰胶囊；文字链接带 "→"。
- **摘录卡片**：白底、14px 圆角、柔阴影、里面一句带荧光笔的引文 + 小号书名。
- **推文卡片**：白底 16px 圆角，头像 + 名字 + 3–4 行文字。

## 5. 动效（「从容、低幅度、一条曲线」）

| 元素 | 动效 | 参数 |
|---|---|---|
| 标题、段落 | 淡入 + 上移 | `translateY(24px)→0`，`600ms cubic-bezier(0.22,1,0.36,1)` |
| 图片面板 | 淡入 + 上移，幅度稍大 + 极轻缩放 | `translateY(36px) scale(.98)→none`，`800ms` 同曲线 |
| 图标块 / 集成块 | 从左到右错峰淡入 | 每块间隔 `60ms` |
| 推文/功能卡片 | 淡入 + 上移，按列错峰 | 列间隔 `90ms` |
| 漂浮小卡片 | 持续缓慢漂浮 + 轻微旋转（非滚动触发） | 位移 ±6px、旋转 ±1.5°，`8s ease-in-out infinite`，各卡相位不同 |
| 荧光笔 | （可选）进入视口时从左到右划出 | `background-size 0→100%`，`700ms`，延迟 `300ms` |

- 只有导航吸顶；**不要**视差、钉住、横向滑入、缩放弹出、跑马灯。
- 实现：引入 `assets/motion.js`；元素加 `data-reveal`（图片面板用 `data-reveal="panel"`），组容器加 `data-reveal-group`，漂浮卡片加 `data-float`，荧光笔用 `<mark class="rd-hl">`。

## 6. 反模式

- 粗体衬线标题；全大写；宽字距
- 卡片描边、硬阴影、深色模式
- 蓝紫渐变、霓虹；荧光笔用别的颜色或一页超过 3 处
- 插画代替产品截图；截图端正呆板、全都不旋转
- 动画幅度大、有弹跳、横向滑入

## 7. 交付检查

1. 第一眼像"读书产品"吗？标题衬线、常规字重、有一个斜体词？
2. 荧光笔 ≤ 3 处，且落在最关键的短语上？
3. 截图面板是否带轻旋转、越界的小卡片、柔阴影？
4. 动效是否只有轻轻上浮 + 左到右错峰，漂浮卡片缓慢？375px 下交错行变为上文下图？

## 附件

- `assets/tokens.css` · `assets/motion.js` · `assets/demo.html`
