---
name: theme-toon
description: UI Studio theme "Toon" - cel-shaded / toon-shading look inspired by Abeto's Messenger (messenger.abeto.co). Real 3D in three.js rendered like 2D anime - flat colour fills, ONE hard shadow band per surface (2-step ramp), warm charcoal outlines (#3B3A38, never pure black) that are thicker on near/important things, flat blob shadows, flat single-colour background, muted sage paper palette with one red and one yellow accent, hand-lettered ALL-CAPS UI, wobbly outlined buttons and speech bubbles, gentle pop entrances, typewriter dialogue, scroll-turned 3D hero. Style only: the 3D subject is whatever the product needs (a product object, a character, a room or street diorama, a tiny world...). The same cel logic is applied to the HTML layer (flat fill + inset hard band + charcoal outline). Use when the ui-studio router picks toon, or for playful, cosy, game-like, storybook or illustrated products.
---

# Theme: Toon（赛璐璐卡通渲染 · 参考 messenger.abeto.co）

> UI Studio 主题之一。整页只用本主题；不要混入其他主题的字体、图形或动效。

一句话气质：**会转动的动画截帧**——模型是 3D 的，看起来却像 2D 动画：平涂色块、一档硬阴影、暖炭色描边，安静、慢、有点可爱。

> **本主题只规定风格，不规定内容。** 3D 主体按产品来定：一件产品、一个角色/吉祥物、一个房间或街角小场景、一张书桌、一辆车、一颗小星球……都可以。Abeto 用的是星球，只是参考之一。

核心规则只有一条，3D 层和 HTML 层都遵守：**每个面 = 平涂底色 + 一条硬边阴影带 + 暖炭色描边。** 不要渐变、不要模糊阴影、不要真实材质。

## 1. 版式

- **Hero = 3D 舞台**：全屏 sticky 画布，外层 `[data-toon-pin]` 高 300vh；滚动时主体转动、倾斜，标题淡出，对话气泡依次出现。
- 主体选择（`data-toon-preset` 或自建）：
  - `object`：一件主角物体放在转台上——产品、吉祥物、道具（demo 默认：邮筒 + 漂浮信件）
  - `diorama`：一小块世界——房间一角、街角、书桌、花园
  - `planet`：小星球（Abeto 式）
  - 自建：`createToonStage(canvas)` 拿到 `kit`，用 `kit.mesh / kit.blob` 搭，或用 `kit.toonify(gltf.scene)` 把任何现成模型转成卡通渲染
- 标题屏：超大**堆叠块状字**（两三行，每行一个词），白色填充 + 4px 炭色描边 + 下方一档硬阴影，压在主体上方；正下方只有**一个**黄色手绘按钮。
- 之后的内容区：米灰纸底 `--paper`，容器约 1080px，居中区块标题 + 三张"cel 卡片"一排；整幅青绿色 `--sky` 段落放对话气泡 + 一个漂浮角色；结尾一个问题 + 两个按钮。
- 少字。每段一个标题 + 一句话；说明性内容放进对话气泡，像游戏里的 NPC 在讲话。
- 没有 3D 时：同样结构，用 cel 风格 SVG 插画（画同一个主体）代替画布（demo 内含降级图，WebGL 不可用时自动显示）。

## 2. 字体

- 手写感、全大写的展示字体：拉丁 `"Shantell Sans"` 800；中文 `"ZCOOL KuaiLe"`（站酷快乐体）。正文用同一套的 400/600。
- 标题、按钮、气泡文字、小标签**全大写**（拉丁），字距 0.02–0.08em；中文不加字距。
- 块状大标题 `clamp(64px,13vw,190px)`，行高 .92；H2 30–56px；正文 18px。
- 注：这是本主题刻意的无衬线手写体，与用户"首选衬线"的通用偏好不同——Toon 的身份就是手写字，**不要换成衬线**。

## 3. 色彩与图像

| Token | 值 | 用途 |
|---|---|---|
| `--sky` / `--sky-lit` | `#66C2BC` / `#8FD2CC` | 主色：天空、海、Hero 底、整幅段落 |
| `--paper` | `#E3E8DC` | 页面底 |
| `--sage-1/2/3` | `#C5CCC1` `#AAB5A8` `#88968A` | 面板、面板阴影带、远景/次要文字 |
| `--leaf` / `--leaf-shade` | `#6E9A57` / `#4F7B42` | 树 |
| `--brick` / `--brick-shade` | `#BE4630` / `#963523` | 唯一暖强调：邮筒红、屋顶 |
| `--sun` / `--sun-shade` | `#F2C244` / `#C9992B` | 按钮 |
| `--bubble` | `#F7F6F1` | 气泡、卡片亮面 |
| `--line` | `#3B3A38` | 描边与文字，**不用纯黑** |

- 色板来自 Abeto 公开的 5 色（`#66C2BC #AAB5A8 #E3E8DC #88968A #C5CCC1`），其余强调色读自截图。低饱和、偏绿灰；红和黄各只出现在少数物件上。
- **阴影色 = 同色相更暗一档**（见每对 `*-shade`），不要用黑色半透明叠出来。
- 3D 主体：低多边形、造型简单、轮廓清楚，无贴图，全部平涂（Abeto 用一张 16×16 的色块图集给所有物体上色）。题材不限。
- 插画（SVG/生图）同样规则：平涂 + 一块硬边阴影形状 + 炭色描边 + 扁椭圆接地阴影。
- 生图提示词：`Cel-shaded toon render of <SUBJECT>, flat colour fills, exactly one hard-edged shadow band per surface, warm charcoal outlines thicker on nearby objects, flat teal background #66C2BC, muted sage greens, one terracotta red accent, flat oval contact shadows, no gradients, no texture, no text, anime background art.`

## 4. 3D 实现要点（`assets/toon-scene.js`）

| 要素 | 做法 |
|---|---|
| 两档明暗 | `MeshToonMaterial` + 2×1 `gradientMap`（暗 120 / 亮 255），`NearestFilter` 保持硬边 |
| 描边 | 反向外壳法：克隆几何体、合并顶点后平滑法线、沿法线外推、`BackSide` 渲染炭色；近处/主角 0.045–0.05，远处小物 0.025 |
| 光 | 环境光 + 一盏平行光。不开阴影贴图、不加边缘光 |
| 接地阴影 | 每个物体脚下一个扁圆片，颜色 `--sage-3`，不透明 |
| 背景 | `scene.background` 纯色，不用渐变和 HDRI |
| 后期 | 无。不要辉光、景深、色差、颗粒 |
| 交互 | 滚动进度转动主体（软跟随 0.08）；拖拽轻推，带惯性；空闲极慢自转；`kit.onFrame` 可加小动作（如漂浮） |
| 现成模型 | `kit.toonify(obj)`：保留底色、去掉贴图、换成两档材质并加描边 |
| 降级 | WebGL 不可用或脚本没加载 → 显示 `.fallback` SVG；`prefers-reduced-motion` 下停止自转与漂浮 |

进阶（可选，Abeto 的做法）：后处理描边（深度 + 法线边缘检测）能让线宽按像素控制、内部折线也有线；它的 UI 文字直接在 WebGL 里渲染。普通落地页用外壳法就够了。

## 4b. 可选变体：手绘（sketch）

默认 `clean` 就是上面的 Abeto 式：两档明暗 + 粗暖炭外壳描边。想要更像**铅笔手绘稿**时，可切到 `sketch`：

- 开法：`<canvas id="toon" data-toon-variant="sketch">`，或预览时加 `?variant=sketch`；自建主体用 `createToonStage(canvas, { variant: 'sketch' })`，搭完后 `await enableSketch(kit)`。
- 效果（由内置的 three-anime-style v0.4.3 提供，MIT，见 `assets/vendor/three-anime-style/`）：三档色阶（阴影带偏鼠尾草绿，不偏紫）、屏幕空间钢笔描边（暖炭色，约 2px）、背景/地面带宽笔触明暗、轻微胶片颗粒与磨砂。
- 背景物体（地面、转台、墙）标 `obj.userData.inkPaint = true` 才会上笔触；主角保持干净色阶。
- 与 clean 的区别：不画外壳描边（改由后期描边）、明暗多一档、有纸感颗粒。两种变体**整页只选一种**。
- 限制：需要 three r186 + WebGLRenderer（不支持 WebGPU）；透明/玻璃材质不进描边；库是个人新项目，出问题就退回 clean（加载失败会自动保持 clean 色阶）。
- 反模式补充：sketch 下不要把颗粒和磨砂拉过 0.3，否则会脏；不要同时开外壳描边。

## 5. 组件（HTML 层的 cel 规则）

- **cel 面板** `.tn-cel`：平涂底 + `inset 0 -6px 0` 同色系暗一档的硬边带 + 2.5px 炭色描边 + 不规则圆角（手绘感）。变体 `.lit`（白）、`.teal`。
- **按钮** `.tn-btn`：黄底、底部赭色硬边带、4px 炭色描边、歪一点的圆角。悬停上抬 3px 并转 -1°；按下**压进自己的阴影带**（带变窄、轻微压扁）。
- **对话气泡** `.tn-bubble`：白底炭描边，左下尖角，右下一个轻轻点头的小三角"下一句"。
- **块状标题** `.tn-block`：白填充 + 描边 + 一档硬阴影。
- **加载页** `.tn-loader`：纯白，中间一个手绘线条图标轻轻晃 + "LOADING"。
- **接地阴影** `.tn-blob`：任何漂浮物下面放一个扁椭圆。

## 6. 动效（「温和、带一点点回弹、像在游戏里」）

| 元素 | 动效 | 参数 |
|---|---|---|
| Hero 主体 | 跟随滚动转 270°、慢慢改变俯仰；软跟随无突变 | 钉住 300vh，插值系数 0.08 |
| Hero 标题 | 随滚动淡出并上移 | 进度 0→0.33 内完成，上移 60px |
| 对话气泡（Hero 内） | 按滚动进度依次出现、前一个消失 | 0.3–0.72、0.72 之后 |
| 区块/卡片入场 | **轻弹出**：从下 18px、缩放 .94 → 原位，轻微过冲 | `520ms cubic-bezier(.34,1.45,.64,1)`，组内错峰 90ms |
| 对话正文 | **打字机**逐字出现，标点处停顿（无光标） | 每字 38ms，标点 160ms |
| 漂浮角色 | 上下 8px + 轻微摇摆 | 5–6s ease-in-out 循环 |
| 按钮 | 悬停上抬转角；按下压进阴影带 | 160ms |
| 加载页 | 图标晃动；字体就绪后淡出 | 500ms |

- 实现：`assets/motion.js`（入场、打字机、加载页）+ `assets/toon-scene.js`（3D）。标记：`data-pop`、`data-pop-group`、`data-type`、`data-float`、`[data-toon-pin]`。
- 时长和曲线是按 Abeto"安静、不催促"的气质设计的，原站动效未能实测（原站需要 WebGL2）。

## 7. 反模式

- 纯黑描边、到处一样粗的描边
- 渐变、柔和投影、模糊、发光、玻璃、真实材质与贴图
- **偏移硬投影**（那是 zine 的签名；本主题的阴影在形状**内部**，是一条带）
- 三档以上的明暗、平滑过渡的明暗
- 高饱和糖果色、蓝紫配色；红色和黄色大面积使用
- 快速、弹跳过猛的动画；滚动淡入上浮（editorial/showcase 的做法）
- 衬线字体、mono 标签、网格纸

## 8. 交付检查

1. 随便截一帧：每个面是否只有"亮 + 一条暗"两档？描边是暖炭色且近粗远细吗？
2. HTML 卡片和按钮是否也是平涂 + 内部硬带 + 描边，没有外投影？
3. 红、黄是否只在少数物件上？天空是否纯色？
4. WebGL 关掉时降级插画是否出现？375px 下 3D 主体完整在画面里、气泡不重叠？`prefers-reduced-motion` 下文字直接完整显示？
5. 主体是为这个产品选的，而不是照搬星球或邮筒？
6. three.js（r186）只在本主题引入；用 sketch 时确认 vendor 文件夹一起拷走；字体已加载（Shantell Sans + ZCOOL KuaiLe）。

## 附件

- `assets/tokens.css` · `assets/motion.js` · `assets/toon-scene.js` · `assets/demo.html`
