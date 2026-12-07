---
name: theme-zine
description: UI Studio theme "Zine" - Gumroad-style (gumroad.com) playful creator look. Narrow centered column on warm greige, white bento cards with 1px borders and zero shadows, flat hand-drawn riso-palette illustrations with heavy black outlines, rotated stickers, marquee tag rows, and a hard two-layer yellow+coral offset shadow on button hover. Motion is ambient loops, not scroll reveals. Use when the ui-studio router picks zine, or for creator tools, indie products, marketplaces, communities, anything that should feel fun and human.
---

# Theme: Zine（创作者小报 · 参考 gumroad.com）

> UI Studio 主题之一。整页只用本主题；不要混入其他主题的字体、图形或动效。

一句话气质：**像独立创作者自己印的小报**——窄窄一栏、大量留白、黑色粗描边的手绘小人和贴纸，动静都来自循环的小动画，而不是滚动特效。

## 1. 版式

- **一根窄栏**：内容最大宽度约 **760px**，左右各留约 20% 空白；页面底色暖灰白，没有整段换色（只有一条全幅插画带和黑色页脚）。
- 区块间距 120–180px，一屏一个意思。节奏：
  1. Hero（约 700px 高）：居中大标题 + 一句话 + 黑色按钮 + 描边搜索框；几枚旋转的贴纸/硬币从两侧**出血到屏幕外**。
  2. "宣言块"（居中 H2 + 一句 + 按钮）与**不对称 bento 卡片网格**交替。
  3. 跑马灯区：3 行胶囊标签与图标块交替，横向循环滚动，相邻行反向。
  4. 巨型数字（110–120px，当作图形使用）。
  5. 推荐语卡片：圆形头像**压在卡片外沿**。
  6. 全幅插画带（约 420px 高）+ 对话气泡贴纸。
  7. 黑色全幅页脚。
- **Bento 网格**：2 栏，间距 14–16px，**故意不等宽**（约 1:2）、**不等高**，上下错开。
- 卡片：白底、**1px 浅暖灰描边 `#DCDAD4`**、圆角 12–16px、**零阴影**、内边距 24–32px；插画和界面示意**越出卡片边缘**。

## 2. 字体

- 一个中性的几何人文无衬线：拉丁 `"DM Sans"`（可换 Mabry / Circular 授权字体），中文 `"Noto Sans SC"`；Logo 可用更圆更重的字（`"DM Sans" 800`）。
- **对比只靠字号，几乎不加粗**（400–500）。句首大写，无全大写小标签。
- Hero H1 ~72px，行高 1.15，字距 -0.02em，居中；区块 H2 44–48px 居中；卡片 H3 26–30px 左对齐，常断成两短行；巨型数字 110–120px，字距 -0.03em；正文 16–18px，行高 1.45，句子短。

## 3. 色彩与图像

| Token | 值 | 用途 |
|---|---|---|
| `--paper` | `#F1F0EC` | 页面底 |
| `--card` | `#FFFFFF` | 卡片 |
| `--line` | `#DCDAD4` | 卡片描边 |
| `--ink` | `#0A0A0A` | 品牌主色：按钮、描边、导航、页脚 |
| `--pink` | `#F7A6E8` | 插画 / 页脚提交按钮 |
| `--teal` | `#1F9C8D` | 插画 |
| `--mustard` | `#FFC900` | 插画 / hover 第一层硬阴影 |
| `--periwinkle` | `#8E9BE8` | 插画 |
| `--coral` | `#E4402F` | 插画 / hover 第二层硬阴影 |

- 插画：**平涂手绘**（水粉感），粗细均匀的**黑色粗描边**，无渐变，类 riso 印刷的柔和色；圆脑袋小人、价格标签、对话气泡（"卖出啦！""NEAT!"）、手绘箭头。界面示意也用同样描边画法，**不用截图**。
- 角色场景可裁进卡片里的大圆形；全幅插画带边到边。照片只允许是推荐语的小圆头像。
- 生图提示词：`Flat hand-drawn illustration, thick uniform black outlines, no gradients, flat fills in bubblegum pink #F7A6E8, teal #1F9C8D, mustard #FFC900, periwinkle #8E9BE8 and coral #E4402F on off-white #F1F0EC, playful indie zine style, <SUBJECT>, simple shapes, no text.`
- 没有生图工具时：用内联 SVG 画粗黑描边的简单形状（圆、价签、星形、气泡）。

## 4. 组件

- **导航**：吸顶白条约 56px，底部 1px 黑线。左：粗圆 Logo + 描边胶囊徽章；右：14px 文字链接，当前页为黑底白字胶囊；一条 1px 竖线隔开"登录"；最右是一块**直角黑色整高按钮**直接贴到屏幕右边缘——导航读起来是黑白拼接，不是漂浮胶囊。
- **主按钮**：黑底白字，约 6px 圆角，12px × 20px 内边距，静止无阴影。
- **悬停签名动作**：按钮向左上移 2–3px，同时身后出现**两层硬投影**（同圆角、无模糊）：先黄 `#FFC900` 偏移 4px，再珊瑚红 `#E4402F` 偏移 8px，像套色错位的 riso 印刷。
- **卡片悬停**：无任何变化。
- **搜索框**：1px 灰描边、8px 圆角，右侧嵌一个描边小方形图标按钮。
- **页脚**：黑底；左侧大号订阅标题 + 黑底灰描边输入框 + 粉色方形提交按钮（黑箭头）；两列浅灰链接；底部白色社交图标。

## 5. 动效（「动在循环里，不在滚动里」）

| 元素 | 动效 | 参数 |
|---|---|---|
| 滚动入场 | **默认无**（或极快的 200ms 淡入，可选） | — |
| 跑马灯 | 3 行胶囊标签横向匀速循环，相邻行反向、速度不同 | `linear infinite`，40s / 55s / 48s |
| Hero 贴纸/硬币 | 缓慢漂浮 + 旋转晃动 | ±4°、±8px，`6–9s ease-in-out infinite`，相位错开 |
| 角色 | 一个循环小动画（挥手、眨眼）——可用 Lottie 或 CSS 关键帧 | 2–3s 循环 |
| 按钮悬停 | 双层硬投影出现 + 上移 | `120ms ease-out`，无回弹 |
| 卡片 | 无 | — |

- **不要**：滚动淡入上浮、视差、缩放、模糊、阴影柔化、钉住。
- 实现：引入 `assets/motion.js`（复制跑马灯内容实现无缝循环；`data-wobble` 的元素自动漂浮；`prefers-reduced-motion` 下全部停止）。按钮硬投影在 `tokens.css` 的 `.zn-btn` 里，纯 CSS。

## 6. 反模式

- 柔和模糊阴影、毛玻璃、渐变
- 粗体大标题（这里靠字号，不靠字重）；全大写
- 宽版式、满屏信息；卡片等宽等高的整齐网格
- 用照片/截图代替手绘示意
- 滚动时元素纷纷淡入上浮（与本主题相反）

## 7. 交付检查

1. 内容是否收在约 760px 窄栏？bento 是否不等宽不等高？
2. 卡片是否只有 1px 描边、零阴影？插画是否越出卡片？
3. 悬停按钮能看到黄 + 红两层硬投影吗？
4. 跑马灯无缝循环、相邻行反向？`prefers-reduced-motion` 下停止？

## 附件

- `assets/tokens.css` · `assets/motion.js` · `assets/demo.html`
