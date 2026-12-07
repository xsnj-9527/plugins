---
name: theme-showcase
description: UI Studio theme "Showcase" - Apple product-page style (apple.com/iphone). Clean sans, white / light-grey bands, big rounded media cards, peeking horizontal carousels, calm short fade-up. Use when the ui-studio router picks showcase, or for product launches, hardware/app showcases, pricing/lineup pages.
---

# Theme: Showcase（产品陈列 · 参考 apple.com/iphone）

> UI Studio 主题之一。整页只用本主题；不要混入其他主题的字体、图形或动效。

一句话气质：**像一间安静明亮的展厅**——白与浅灰交替的长带，产品放在大圆角卡片里，一屏只讲一件事。

## 1. 版式

- 背景带全宽，内容严格收在 **980px 容器**（左右 22px 内边距），任何元素不越出容器（唯一例外：横向轮播的下一张卡片从右边缘"探出"）。
- 区块背景交替：`#FFFFFF` → `#F5F5F7` → `#FFFFFF`。区块上下内边距 80–110px；标题在卡片行上方 40–60px。
- 区块类型（按需组合）：
  1. 大标题 + 一排等距快捷入口（缩略图 + 12px 标签，单行）。
  2. Hero 媒体卡轮播：整宽大圆角卡片，自动播放，下方有细进度条 + 圆形暂停按钮。
  3. 卡片轮播：一次可见 4 张（或 2 张宽卡），下一张露出一截；行尾一对圆形前后按钮。
  4. 整宽单卡（一个促销 / 系列）。
  5. 圆角容器内左右分栏：左手风琴、右图。
  6. 链接索引（3 栏小链接）+ 灰色小字脚注。
- 卡片：圆角 **18px**（小图块 12px），**无阴影、无描边**，靠白/灰底色对比分层。卡片间距 20–24px，顶部对齐、等宽。

## 2. 字体

- 拉丁：`-apple-system, "SF Pro Display", "SF Pro Text", "Inter", "Helvetica Neue", Arial, sans-serif`（非苹果设备用 Inter 兜底）。
- 中文：`"PingFang SC", "HarmonyOS Sans SC", "Noto Sans SC", sans-serif`。
- 层级：H1 56–64px / 600 / 行高 1.05 / 字距 -0.015em；区块 H2 40px / 600 左对齐，可折两行；卡片 H3 24–28px / 600；眉标 12px（"New" 用暖橙 `#B64400`）；正文 14–17px / 400；脚注 12px 灰。
- 标题左对齐；轮播卡片内文字居中，优惠卡片内文字左对齐。不两端对齐。

## 3. 色彩与图像

| Token | 值 | 用途 |
|---|---|---|
| `--bg` | `#FFFFFF` | 主背景 |
| `--bg-alt` | `#F5F5F7` | 交替带 / 卡片 |
| `--ink` | `#1D1D1F` | 正文、标题 |
| `--ink-2` | `#6E6E73` | 次要文字、脚注 |
| `--accent` | `#1D1D1F` | 主按钮、链接（默认石墨色；用户不喜欢蓝紫，所以默认不用苹果蓝） |
| `--accent-alt` | `#0071E3` | 可选：仅当用户明确要"苹果蓝"时替换 `--accent` |
| `--hot` | `#B64400` | "New" 眉标 |

- 偶尔一张近黑 hero 卡（`#000` 底 + 白字），每页最多一张。
- 图像：高精度产品渲染图，放在"跟产品颜色同色系"的柔和渐变底上；产品裁得很紧，常贴着卡片底边/侧边出血。也可用生活方式照片（手持产品）。**不用插画、不加图片描边。**
- 没有真实产品图时：用 `generate_image` 生成"studio product render on soft tinted gradient, centered, no text"，或用 CSS 画抽象设备轮廓，绝不放灰色占位块。

## 4. 组件

- **导航**：44px 高白条，内容 980px，Logo 左、12px 链接居中、搜索/购物袋图标右；随页面滚走（不吸顶）。下面可加一条 `#F5F5F7` 全宽通知条，一行 12px 居中文字 + 链接。
- **主按钮**：实心胶囊（圆角 = 半高），14–15px 字，左右 20px 内边距，无阴影。
- **次按钮**：1px 描边胶囊，透明底。
- **三级链接**：文字 + 尾随 "›"。
- **圆形幽灵按钮**：`#F5F5F7`（深色卡上为半透明白）圆盘 + 深色图标，用于轮播前后、暂停、"更多"。
- **手风琴**：默认展开一项，箭头旋转，原地展开收起，项之间细分隔线。

## 5. 动效（「短距离、慢收尾」）

| 元素 | 动效 | 参数 |
|---|---|---|
| 区块标题 | 淡入 + 上移 | `translateY(32px)→0`，`opacity 0→1`，`800ms cubic-bezier(0.32,0.08,0.24,1)` |
| 同区块卡片行 | 同上，比标题晚 | 整行延迟 `150ms`；行内卡片之间再错峰 `60ms` |
| 轮播 | 横向滑动 + scroll-snap | 拖拽/按钮切换，`560ms cubic-bezier(0.52,0.16,0.24,1)` |
| Hero 媒体卡 | 自动轮播横滑，进度条填充 | 每张 5s；可暂停 |
| 卡片内产品图 | 定时交叉淡化切换配色 | `700ms ease` |
| 手风琴 | 高度展开 + 箭头旋转 | `360ms cubic-bezier(0.52,0.16,0.24,1)` |

- 触发：IntersectionObserver，`rootMargin: 0 0 -10% 0`，只触发一次。
- **不要**：视差、缩放/模糊入场、逐字动画、钉住滚动、弹跳。
- 实现：引入 `assets/motion.js`；标题加 `data-reveal`，卡片行容器加 `data-reveal-group`；轮播用 `.sc-carousel` 结构（见 demo）。

## 6. 反模式

- 卡片加阴影或描边；圆角超过 24px 或小于 12px
- 内容越出 980px 容器（轮播探出除外）
- 用插画代替产品图；多彩配色；渐变背景铺满整页
- 一屏塞多个主题；段落超过三行
- 默认导航用毛玻璃（用户不喜欢玻璃质感；仅在用户要求时加 `backdrop-filter`）

## 7. 交付检查

1. 白/灰带交替是否清楚？每带只讲一件事？
2. 所有内容是否落在 980px 内？轮播是否露出下一张？
3. 标题先出、卡片后出，位移只有约 32px，没有弹跳？
4. 375px 下轮播可横滑、无页面横向滚动？`prefers-reduced-motion` 下无动画？

## 附件

- `assets/tokens.css`：变量 + 基础组件样式。
- `assets/motion.js`：入场、轮播、自动播放、手风琴。
- `assets/demo.html`：可直接复制修改的骨架。
