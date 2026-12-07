---
name: theme-editorial
description: UI Studio theme "Editorial" - warm magazine-on-paper look (serif type, cream paper, terracotta ink, art illustrations in seven styles). Use when the ui-studio router picks the editorial theme, or the user asks for warm / Claude-like / artistic / 杂志感 UI.
---

# Theme: Editorial（温暖编辑风）

> UI Studio 主题之一。只在被选中时整页使用；不要与其他主题的版式、图形或动效混用。

一套"温暖、克制、有艺术感"的前端设计规范，气质接近 Anthropic / Claude 的品牌设计：像一本印在米白纸上的杂志，而不是一块发光的屏幕。

动手写任何 UI 之前，先通读本文件；交付前跑一遍末尾的「交付检查」。

## 0. 三条铁律

1. **衬线优先**：标题必须用衬线体，正文也优先衬线。
2. **禁用 AI 味**：不要蓝紫配色、霓虹、发光、玻璃拟态（backdrop-filter / frosted）、彩色渐变、Inter + 大圆角卡片 + 阴影的"SaaS 模板脸"。
3. **少字多白**：除非是文档类页面，不要堆叠文字。每个区块 = 一个短标题 + 最多一句话。用版式、留白和插画说话。

## 1. 色彩

只用下面这组颜色（CSS 变量见 `assets/tokens.css`）：

| Token | 值 | 用途 |
|---|---|---|
| `--paper` | `#F4EFE6` | 页面主背景（米白纸） |
| `--paper-light` | `#FAF7F1` | 次级区块背景 |
| `--ink` | `#1F1E1C` | 主文字、线条（炭黑，不用纯黑） |
| `--ink-soft` | `#5C5A55` | 次要文字 |
| `--rule` | `#D9D2C5` | 细分隔线、边框 |
| `--terracotta` | `#C96442` | 主强调色：大号数字、大块装饰 |
| `--terracotta-deep` | `#9E4428` | 小号强调文字、主按钮底色（配浅纸字保证 4.5:1 对比度） |
| `--olive` | `#7A7D4E` | 稀有点缀 |
| `--ochre` | `#D4A24C` | 稀有点缀 |

- 强调色总面积 < 10%；olive / ochre 每屏最多出现一次。
- 小于 18px 的赤陶色文字一律用 `--terracotta-deep`（保证 4.5:1 对比度）。
- 暗色模式：默认保持纸色；若必须做暗色，用 `#1C1B19` 背景 + `#EDE6D8` 文字，强调色不变，依然禁止发光。

## 2. 字体

- 拉丁：`Fraunces`（标题，可用 opsz/SOFT 轴）、`Newsreader` 或 `Source Serif 4`（正文），兜底 `Georgia, serif`。
- 中文：首选 **梦源宋体 `"Dream Han Serif CN W4"`**（基于思源宋体，修复了网页上行高偏大的问题，27 字重，OFL 免费商用）。网页用 ZeoSeven 分包 CDN 引入（按需加载，只含 W4 常规体）：
  `@import url("https://fontsapi.zeoseven.com/2244/main/result.css");`
  需要其他字重时下载官方字体 https://github.com/Pal3love/dream-han-cjk/releases 自托管（DreamHanSerifCN，W1–W27）。
  兜底依次为 `"Noto Serif SC"`（Google Fonts）、`"Songti SC", "STSong", serif`。
- 从 Google Fonts 引入，`display=swap`。
- 层级要"大反差"：Display 56–96px、字重 400–500、行高 1.05–1.15、字距 -0.01em；正文 16–18px、行高 1.7；Overline 12px 全大写、字距 0.2em。
- 引言 / pull-quote 用衬线斜体。大号编号（01 02 03）用衬线 + 赤陶色。
- 不要粗黑体（700+）大标题，不要无衬线标题。

## 3. 版式与空间

- 编辑式排版：不对称网格、左右图文交错、大量留白。区块上下间距 120–200px（移动端 72–96px）。
- 内容最大宽度约 1120px；正文行宽 ≤ 36 个汉字 / 68 个字母。
- 分隔用 1px `--rule` 细线（hairline），不要用卡片阴影。
- 圆角：0–4px。不要 16px+ 大圆角。
- 背景加一层极淡纸纹噪点（见 tokens.css 的 `.paper-grain`），透明度 ≤ 0.06。
- 节奏：图在右 → 下一段图在左（可用 `transform: scaleX(-1)` 镜像同风格图）→ 全宽插画带 → 居中引言。

## 4. 组件规范

- **按钮**：主按钮赤陶底 + 纸色字、0–2px 圆角、无阴影；次按钮 1px 炭黑描边透明底。hover 只变深一点或下划线，不要放大/发光。
- **卡片 / 功能格**：不画卡片框，用细线网格分格；每格 = 手绘线条小图标 + 2–4 字标题 + 一行短句。
- **图标**：手绘感 SVG 线条（stroke 1.25–1.5px、round cap、略不规则），炭黑或赤陶。不要 emoji、不要实心彩色图标库。
- **导航**：纯色纸底 + 底部细线。禁止毛玻璃导航。
- **表单**：下划线式输入框或 1px 细框，focus 时下划线变赤陶色，不要蓝色 focus ring（可用赤陶色 outline 保证可访问性）。
- **动效**：见第 4.5 节。不要视差炫技、粒子、霓虹流光。

## 4.5 滚动入场动效（「静静浮现」）

- 元素加 `data-reveal`：从 `opacity:0; translateY(14px)` 过渡到原位，`900ms ease`，无弹跳。
- 触发：IntersectionObserver，`rootMargin: 0 0 -8% 0`，只触发一次。
- 同组元素可加 `data-reveal-delay="1|2|3"` 做 90ms 级错峰，最多 3 级；默认不错峰。
- 插画可选用更慢的 1200ms，且只淡入不位移。
- 实现：直接引入 `assets/motion.js`（无依赖），`prefers-reduced-motion` 下直接显示。

## 5. 插画（灵魂所在）

页面不能只有一张图：hero 之外，每 1–2 个区块就配一幅同风格插画或手绘小装饰。

### 5.1 示例图只学"画法"，不学"画了什么"（最重要）

`examples/` 里的图**只是美术风格参考**：线条质感、色彩比例、肌理、留白方式、构图松紧。
**严禁照搬示例图的内容**：不要复用其中的主体、意象、物件、场景或构图布局。

- `ink-gouache/` 四张图画的是"手托太阳、发芽的线、茶+书+植物、人物与工具"，那是为某个 AI 助手介绍页专门设计的隐喻，**任何新项目都不得再用这些意象**。
- 其他风格的示例（海边小镇、厨房花园、山湖小船、城市落日、抽象手势线、陶罐静物）同理，只是演示笔触的中性题材。
- 每个新页面的意象必须从**该页面自己的主题**重新构思：先列出页面内容的 3–5 个关键词，再为每个区块想一个新的隐喻。
- **紧扣品牌与主题视觉母题**：若页面对象有官方品牌图标、核心产品或标志性器物（例如介绍 Antigravity 时关联其官方图标轮廓），优先提取该视觉母题艺术化融入画面，避免流于“遮住文字放谁家都能用”的通用抽象图。
- 自查：把你的图和示例图并排，如果去掉风格后"画的东西"或"构图"相似，就重画。
- 把示例图作为 image reference 传给生图工具时，提示词里必须写明：`Use the reference ONLY for art style, line quality, texture and palette. Do NOT copy its subject, objects or composition.`

### 5.2 风格库（一个页面只选一种，整页统一）

所有风格共用同一套调色：赤陶 `#C96442` / 橄榄 `#7A7D4E` / 赭黄 `#D4A24C` / 炭黑 `#1F1E1C`，米白纸底 `#F4EFE6`。禁止蓝、紫、霓虹、渐变。

| 风格 | 气质 | 适合 | 示例 |
|---|---|---|---|
| A. 墨线水粉 ink-gouache | 一笔画炭黑墨线 + 水粉剪纸色块，安静、有思考感 | 产品介绍、个人主页、AI/工具类 | `examples/ink-gouache/` |
| B. 孔版印刷 risograph | 2–3 色专色叠印、半调网点、轻微套色错位、颗粒感 | 独立杂志感、活动、创意作品集、生活方式 | `examples/risograph/` |
| C. 剪纸拼贴 papercut | 马蒂斯式大块手剪形状、平涂、无描边、节奏感强 | 品牌、电商、儿童/美食/花园、需要活力的页面 | `examples/papercut/` |
| D. 铜版蚀刻 etching | 细密交叉排线 + 透明水彩淡彩，像旧博物图鉴 | 文化、阅读、旅行、知识/文档类、高级感 | `examples/etching/` |
| E. 几何构成 geometric | 包豪斯 / 陶伯-阿尔普式：圆、半圆、矩形、三角 + 细炭线网格，平涂 | 现代艺术感、科技但不冷、作品集、数据/产品页 | `examples/geometric/` |
| F. 极简涂鸦 doodle | 托姆布雷 / 晚期米罗：寥寥几笔的手势线、一抹油画棒、一个点，抽象无具象物，留白 ≥ 70% | 前卫、艺术感、作品集、页面角落装饰 | `examples/doodle/` |
| G. 厚涂油画 oil | 莫兰迪 / 德·斯塔埃尔：调色刀厚涂、笔触可见、安静静物或风景 | 艺术、品牌故事、高级生活方式、hero 大图 | `examples/oil/` |

选择规则：用户指定就用指定的；没指定时**优先从 E 几何 / F 涂鸦 / G 油画 中选**（用户偏好现代艺术感），按上表"适合"挑一种，并避免与该用户上一个项目重复。

页面装饰（非插图）同样跟随所选风格：E 用 SVG 几何色块与细线；F 用一两笔 SVG 手势线或一抹色块点在区块角落，克制，不堆满；G 用小块油画笔触纹理切片做分隔或背景局部。

### 5.3 提示词模板

把 `<SUBJECT>` 换成**为本页新构思的**意象，`<SPACE>` 换成留白位置（left / right / around it）。每个模板末尾都加通用约束：

```
Wide 16:9 composition, generous empty cream space <SPACE>. Calm, warm.
No text, no letters, no numbers, no watermark, no logos, no blue, no purple, no neon, no gradients, no screens.
```

**A. 墨线水粉**
```
Editorial illustration: loose single continuous charcoal ink line drawing combined with soft gouache
paper-cut shapes in muted terracotta (#C96442), olive (#7A7D4E), ochre (#D4A24C) and charcoal,
on warm cream paper (#F4EFE6) with subtle grain. Subject: <SUBJECT>.
```

**B. 孔版印刷**
```
Risograph print illustration, two-to-three spot-ink look: terracotta (#C96442) and olive (#7A7D4E) inks
with ochre (#D4A24C) overprint, visible halftone dots, slight misregistration, grainy textured fills,
simplified flat shapes, on warm cream paper (#F4EFE6). Indie zine aesthetic. Subject: <SUBJECT>.
```

**C. 剪纸拼贴**
```
Bold paper cut-out collage in the spirit of Matisse's late gouache cut-outs: large organic hand-scissored
shapes in flat matte terracotta (#C96442), olive (#7A7D4E), ochre (#D4A24C) and charcoal (#1F1E1C),
slightly uneven cut edges, tiny paper overlap shadows, no outlines, on warm cream paper (#F4EFE6).
Subject: <SUBJECT>, arranged rhythmically.
```

**D. 铜版蚀刻**
```
Fine copperplate etching with delicate cross-hatching in sepia-charcoal ink (#3A332C), lightly hand-tinted
with transparent watercolor washes of terracotta (#C96442), olive (#7A7D4E) and ochre (#D4A24C),
like a 19th-century naturalist book plate, vignette floating on cream deckle paper (#F4EFE6).
Subject: <SUBJECT>. No captions.
```

**E. 几何构成**
```
Modernist geometric composition in the spirit of Bauhaus and Sophie Taeuber-Arp: circles, half-circles,
quarter arcs, rectangles, triangles and thin charcoal grid lines in a balanced asymmetric arrangement,
flat matte gouache fills in terracotta (#C96442), olive (#7A7D4E), ochre (#D4A24C) and charcoal (#1F1E1C),
subtle printed paper texture, on warm cream paper (#F4EFE6). Abstractly suggests: <SUBJECT>.
```

**F. 极简涂鸦**
```
Minimal avant-garde gestural doodle, contemporary gallery aesthetic, in the spirit of Cy Twombly and late
Joan Miró: only a handful of confident marks on vast empty cream paper (#F4EFE6) with subtle grain:
one fast looping charcoal crayon line, one bold terracotta (#C96442) oil-stick smear, a small ochre (#D4A24C)
dot, a thin olive (#7A7D4E) pencil stroke. Abstractly evokes: <SUBJECT>. No recognizable objects or
characters. At least 70% of the canvas empty. Sparse, bold, intentional.
```

**G. 厚涂油画**
```
Full-bleed flat scan of the painted surface only: modern impasto oil painting with thick palette-knife
and brush strokes in the spirit of Morandi and Nicolas de Staël, muted earthy terracotta (#C96442),
olive (#7A7D4E), ochre (#D4A24C), warm grey and charcoal on a warm cream painted ground (#F4EFE6).
Subject: <SUBJECT>. No canvas edges, no wall, no frame, no mockup, no signature.
```

### 5.4 使用要点

- 同一页面：第一张生成后作为后续图片的风格参考，保证整套统一（同样只参考风格）。
- 意象要隐喻而非直白，且必须为本页原创。
- 嵌入方式：无边框、无阴影、无圆角框；可加 `mix-blend-mode: multiply` 让纸色融入背景。
- Hero 图要留出一侧空白放标题；移动端改为上文下图且图片完整显示。
- 没有图像生成工具时：用内联 SVG 按所选风格手绘（A 抖动线条 + 半透明色块；B 网点 pattern + 错位叠色；C 平涂有机形状；D 细排线 + 淡色块；E 几何色块 + 细线网格；F 一两笔手势线 + 一抹色块；G 无法用 SVG 模拟，改用 E 或 F），绝不留空或用占位图。

## 6. 文案语气

- 短、安静、有温度。标题 4–12 个字，副句 ≤ 20 个字。
- 不要营销腔（"革命性""极致""赋能"），不要感叹号轰炸。

## 7. 反模式清单（出现任何一条都要改）

- [ ] 蓝 / 紫 / 青 / 粉霓虹色，或任何彩色渐变背景
- [ ] backdrop-filter、毛玻璃、发光 box-shadow / text-shadow
- [ ] Inter / Roboto / 系统无衬线做标题
- [ ] 大圆角 + 投影的卡片墙
- [ ] emoji 当图标、彩色图标库
- [ ] 整页只有一张图或没有插画
- [ ] 插画内容 / 意象 / 构图与 examples 示例相似
- [ ] 一个页面混用两种插画风格
- [ ] 一个区块超过两行正文（文档页除外）
- [ ] 纯黑 #000 文字、纯白 #FFF 背景

## 8. 交付检查

1. 打开页面第一眼：像一本纸质杂志吗？有没有任何"科技发光感"？
2. 字体是否真的加载为衬线（检查 fallback）？
3. 每个区块文字是否 ≤ 标题 + 一句话？
4. 插画是否 ≥ 3 处、只用一种风格、边缘与背景无色差？意象是否为本页原创、紧扣主题/品牌视觉母题（非通用抽象图）且与示例图不雷同？
5. 小字对比度 ≥ 4.5:1？移动端（375px）是否完整、无横向滚动？
6. `prefers-reduced-motion` 下动效是否关闭？

## 附件

- `assets/tokens.css`：颜色、字体、间距变量 + 纸纹与基础排版，直接 `@import` 或复制。
- `examples/<风格>/*.jpg`：七种插画风格的参考图，**只参考画法，不参考内容**（见 5.1）。
