---
name: theme-terminal
description: UI Studio theme "Terminal" - Terminal Industries-style (terminal-industries.com, by Rejouice) industrial-tech look. Near-black 3D/wireframe spectacle bands, warm off-white content on visible hairline grids with + marks, pine-green panels, tiny lime accents, neo-grotesque display + uppercase mono labels, notched folder-tab corners, scroll-scrubbed scenes, typewriter caret, letter color-wipe, sticky pinned visual with active blocks, line draw-on. Use when the ui-studio router picks terminal, or for B2B / infra / AI / logistics / data / developer products that should feel precise and engineered.
---

# Theme: Terminal（工业精密 · 参考 terminal-industries.com）

> UI Studio 主题之一。整页只用本主题；不要混入其他主题的字体、图形或动效。

一句话气质：**像一份会动的工程图纸**——黑色的大场面与白色的网格纸交替出现，等宽小标签像仪表读数，所有动画都跟着滚动进度慢慢走。

## 1. 版式

- 全幅色带 + 内容容器（约 1240px）。Hero、照片引言段、页脚全幅；其余收在容器里。
- 节奏：**黑色全幅"大场面"** → **白色居中宣言** → **容器内网格内容**，循环。段间留白非常大（可达多屏），钉住段落可延续数屏。
- **签名转场：切角**。深色带与白色带交接处，一个角被斜切成文件夹标签状（`clip-path`），在 hero→白、白→照片、白→页脚重复出现。
- **可见网格**：浅色区铺 1px 发丝网格线，交点有小 "+"；Logo 墙就坐在网格格子里（10 列）。
- 面板：浅灰卡片（圆角 16–20px，大内边距，内嵌图片，底部整宽幽灵按钮）；深松绿浮动面板（发丝分隔线，只有它有柔阴影）。
- **钉住双栏**：左侧约 40% 文字列（4 个编号益处块依次滚过），右侧约 48% 深色视觉面板钉住不动。

## 2. 字体

- 显示与正文：一个新怪诞无衬线，常规/中等字重，**不用粗体**。拉丁 `"Geist"`（可换 Neue Montreal / Söhne），中文 `"Noto Sans SC"` 400/500。
- 等宽：`"Geist Mono"` / `"JetBrains Mono"`，**全大写 + 宽字距（0.08–0.12em）**，用于所有眉标、卡片编号（"01 快速启动"）、轮播标签、页脚栏目标题、按钮文字、以及场景里的 HUD 注记（"CHECK-IN 14:34"）。
- H1/H2 64–90px，行高 1.05–1.1，字距 -0.025em，句首大写；正文 16–18px；按钮/标签 10–12px mono。
- 区块标题居中；卡片/栏内文字左对齐；数字用等宽表格数字（`font-variant-numeric: tabular-nums`）。
- 标题中**一个字或一个词**用青柠色。

## 3. 色彩与图像

| Token | 值 | 用途 |
|---|---|---|
| `--void` | `#0A0A0A` | 黑色场面带 |
| `--paper` | `#F7F6F3` | 白色内容区 |
| `--panel` | `#ECEBE7` | 浅灰卡片 |
| `--pine` | `#0E2A26` | 深色面板、页脚 |
| `--lime` | `#B4F52E` | 极小面积强调：一个导航按钮、光标、项目符号、HUD 文字、一个词 |
| `--ink` | `#121212` | 文字 |
| `--ink-2` | `#8A8A86` | 次要文字 / 未激活态 |
| `--grid` | `rgba(18,18,18,.10)` | 发丝网格 |

- 青柠色总面积 < 3%，**不发光、不做霓虹描边**（用户不喜欢霓虹）。
- 图像：写实 3D 渲染（黄金时刻的场景）、**同一资产的线框 / 点云 "X 光" 版本**、抽象粒子流体、航拍照片、循环视频面板、客户 Logo。无库存生活照。
- 图片内嵌在圆角面板里，或全幅 + 切角；轮播中未激活卡片**重度模糊**，激活卡片清晰。
- 生图提示词：`Photoreal 3D render of <SUBJECT> at golden hour, cinematic, high detail, dark surroundings, wide 16:9, no text.` 以及同主题线框版：`The same <SUBJECT> rendered as a technical wireframe and point cloud, thin white lines on near-black, a few lime-green #B4F52E accent points, blueprint precision, no text.`
- 没有 3D 资产时：用 SVG 画线框（等距网格 + 物体轮廓 + 虚线路径 + HUD 标签），或 canvas 粒子场。

## 4. 组件

- **导航**：固定、水平居中的漂浮胶囊条，半透明深色或随背景反色（`mix-blend-mode: difference`；不用毛玻璃）。Logo 左，小号菜单带 "⌄"，右侧三个 mono 全大写按钮：青柠底深字主按钮、白底次按钮、浅灰第三按钮，圆角 10–14px。
- **眉标**：`[ 平台 ]` 式 mono 小字，可加左侧小青柠方块。
- **卡片按钮**：卡片底部整宽浅灰幽灵按钮。
- **筛选标签**：描边胶囊；轮播箭头为方形图标按钮。
- **FAQ**：描边胶囊分类 + 发丝分隔的折叠行，右侧 "+"。
- **计算器/表单**：朴素数字输入 + 滑块（左），深松绿切角结果面板（右）。

## 5. 动效（「慢、长行程、跟随滚动进度」）

| 元素 | 动效 | 参数 |
|---|---|---|
| Hero 场景 | 钉住数屏，滚动驱动镜头推进/环绕；写实 → 线框 → 粒子 | 3D 用 three.js + 滚动进度；无 3D 时用多层 SVG/图片按进度交叉淡化 + 缩放 |
| Hero 标题 | **打字机逐字出现**，末尾一个青柠方块光标闪烁；文字钉在屏幕下部 | 每字 `35ms`，光标 `1s steps(1)` 闪烁 |
| 区块标题 | 按词/按行淡入 + 上移 | `translateY(20px)`，`900ms cubic-bezier(0.19,1,0.22,1)`，词间 `40ms` |
| 正文 | **逐字颜色擦除**：灰 → 青柠 → 墨色，随滚动进度推进 | 进度区间：元素顶部到达视口 85% → 45% |
| 钉住双栏 | 右侧视觉钉住；左侧当前块深色，其余块变浅灰并轻微位移 | 非激活 `opacity .28`，`translateY(8px)`，`600ms` |
| 线条/路径 | SVG 路径按滚动进度画出 | `stroke-dashoffset` 跟随进度 |
| 网格线 | 轻微视差 | 速度 0.9× |
| Logo 墙 | 在网格内逐个淡入 | 间隔 `40ms` |
| 轮播 | 横滑，邻居模糊 `blur(8px)` | `700ms` |

- 全部 ease-out，**无弹跳、无自动播放**，能跟滚动绑定的就跟滚动绑定。
- 实现：引入 `assets/motion.js`。标记：`data-type`（打字机）、`data-words`（按词入场）、`data-wipe`（逐字颜色擦除）、`.tm-pin`（钉住双栏，左侧块 `.tm-step`）、`data-draw-path`（SVG 路径）、`data-reveal-group`（Logo 墙）、`data-parallax="0.9"`。

## 6. 反模式

- 青柠大面积、发光、霓虹描边、玻璃拟态
- 粗体标题、衬线字体、圆润可爱插画
- 卡片硬阴影 / 全部都带阴影（只有深色浮动面板有柔阴影）
- 动画按时间自动播放而非跟随滚动；弹跳回弹
- 没有 mono 标签、没有网格，变成普通 SaaS 页

## 7. 交付检查

1. 黑色大场面与白色网格纸是否交替？有没有切角转场？
2. 所有小标签、按钮是否 mono 全大写宽字距？青柠面积够小吗？
3. 打字机光标、逐字擦除、钉住双栏是否跟随滚动、没有弹跳？
4. 375px 下钉住双栏改为上下堆叠、网格不溢出？`prefers-reduced-motion` 下所有文字直接完整显示？

## 附件

- `assets/tokens.css` · `assets/motion.js` · `assets/demo.html`
