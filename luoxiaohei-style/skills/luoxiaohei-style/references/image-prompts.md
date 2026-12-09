# 用法一：AI 生图提示词

适用：Midjourney / SDXL / Flux / GPT-image / Gemini（Imagen）/ 即梦 / 可灵等。英文提示词对多数模型更稳；中文模型可用 §3 中文版。

## 1. 提示词骨架（按顺序填）

```
[画种]   hand-drawn 2D Chinese animation film still
[主体]   <新构思的角色：形态 + 比例 + 动作 + 道具>
[角色画法] shadowless flat cel colors, single-tone fills, clean confident slightly thick dark-brown outline (#402820), very few clothing folds, hair as one solid silhouette
[场景]   <具体的中国地点元素 2–4 个>
[背景画法] painterly gouache and digital oil brush texture, NO outlines in the background, atmospheric perspective
[光]     <时间 / 天气 / 光源>
[构图]   <景别 + 人物位置 + 留白>
[分层]   two distinct layers: flat character on textured painted background
[负面]   No 3D, no gradients or rim light on the character, no anime multi-layer shading, no text, no watermark, no logo
```

要点：
- **主体必须新构思**。不要写「黑猫小妖精」这种原作主角设定，不要写任何角色名、片名、工作室名、「in the style of <作品>」。
- 角色比例三选一：Q 版 1:1（`chibi 1:1 head-to-body, round flattened head`）；幼童 2–2.5 头身（`big head, stubby limbs, mitten-like hands, fluffy hair silhouette`）；成年 6 头身（`slender, about 6 heads tall, long hair as one solid silhouette, robe drawn in large flat planes`）。
- 线色写 HEX 比写 "black outline" 有效得多；电影2 的冷感用 `cool dark-ink outline (#283030)`。
- 想要角色受环境光时写 `tinted slightly green by the forest light instead of shaded`，不要写 shading。

## 2. 关键词库（英文）

**角色**
`chubby rounded character design, big head small body, stubby limbs, mitten-like hands, simple oval eyes with a single highlight, bean-shaped eyebrows, tiny hook nose or none, minimal clothing folds, soft cute but not glossy`

**线**
`clean confident linework, slightly thick dark-brown outlines, line ends tapered, outer contour thicker than inner lines, colored lines on hair and pupils`

**背景 / 中国元素**
`location-sketched Chinese scenery, misty blue-green mountains, mossy grey roof tiles, whitewashed Huizhou walls with horse-head gables, tulou wooden balconies, red lanterns, ginkgo trees, bamboo forest, stream with round mossy boulders, stone lantern, wooden plank bridge, rural road with utility poles and yellow-black warning stripes, small electric scooter, cumulus clouds`

**光**
`high-key daylight, cobalt sky fading to pale cyan, dappled sunlight through leaves, sun beams, floating light motes, warm campfire orange, moonlit monochrome deep blue night`

**构图**
`generous negative space, small figure in vast landscape, two-thirds sky, calm picture-book staging, low angle with utility-pole perspective, top-down view of a figure lying on a roof`

**动作追加**
`dynamic diagonal composition, top-down or wide view, figure about one-fifth of the frame, robe and sash stretched into long flat ribbon shapes, one limb smeared, wind shown by objects along its path (ginkgo leaves, cloth, lantern tassels), ripple lines on water, matte colors only, no glowing swooshes`

**古今并置（系列标志性趣味）**
`a figure in old-style robes beside modern Chinese infrastructure: subway car, power lines, convenience store, hotpot table`

## 3. 中文版骨架

```
中国二维手绘动画电影画面，<新构思的角色>，角色无阴影平涂、单色色块，深棕色(#402820)粗稳描线，衣褶极少，头发整块剪影；
背景为写生取材的厚涂水粉质感，背景不描线，<中国地点元素>，<光线>，空气透视；
<构图>，大面积留白，角色平面、背景厚涂两层分明。
不要：3D、角色渐变阴影、轮廓光、多阶日系赛璐璐阴影、精细发丝、闪亮多高光眼、网点、蓝紫渐变、霓虹、文字、水印、logo
```

## 4. 负面词（支持 negative prompt 的模型直接粘）

```
3D render, CGI, cel-shaded 3D, glossy skin, airbrushed gradients on characters, rim light on characters,
multi-layer anime shading, detailed hair strands, sparkly multi-highlight eyes, long eyelashes,
complex clothing folds, photorealistic face, semi-realistic proportions,
thin hairline black lineart everywhere, outlined backgrounds, manga screentone, halftone dots,
heavy bloom, lens flare, neon cyberpunk palette, glassmorphism, purple-blue gradient,
oversaturated rainbow colors, Disney 3D look, sticker gloss, watermark, text, logo
```

## 5. 四套场景配方（已实测，结果见 examples/）

**A. 日常 · 屋顶（quiet-rooftop.jpg）**
> Hand-drawn 2D Chinese animation film still. A small round-bodied child spirit with a big fluffy silhouette of hair (no strands), stubby limbs, mitten-like hands, simple oval eyes with a single highlight, sitting on mossy grey roof tiles of an old Huizhou house, legs dangling, eating a steamed bun. Character: shadowless flat cel colors, single-tone fills, clean confident slightly thick dark-brown outline (#402820), very few clothing folds, soft sage-green tunic. Background: painterly gouache and digital oil brush texture, NO outlines, whitewashed walls with horse-head gables, a ginkgo tree in golden yellow, misty blue-green mountains far away with strong atmospheric perspective, high-key midday light, cobalt sky fading to pale cyan, big cumulus clouds. Composition: small figure in lower third, two-thirds sky and landscape, generous negative space, calm picture-book staging. Two distinct layers. No 3D, no gradients or rim light on the character, no text, no watermark.

**B. 动作 · 墙头奔跑（action-leap.jpg，v0.1.1 重写）**
> Hand-drawn 2D Chinese animation film still, action scene seen from high above. A slim young wanderer in a plain loose sage-grey robe, simple graphic face (narrow almond eyes drawn with one tapered line, no nose detail), short dark hair as one flat silhouette, runs along the top of a long whitewashed Huizhou wall with grey tile coping, robe and sash stretched backward into long flat ribbon shapes, body leaning hard forward, mid-stride with one leg smeared. Below the wall: a narrow lane, a tiny electric scooter, a red lantern, ginkgo leaves blowing in a line that traces the path of the wind (leaves drawn as flat yellow shapes). Composition: top-down diagonal, figure about one-fifth of the frame, wall cutting across the image, generous empty paving and rooftops around. Character flat single-tone colors, cool dark-ink outline (#283030), almost no folds. Matte colors only. No glowing swooshes, no white energy streaks, no speed-line burst, no realistic face, no 3D, no text, no watermark.

> 教训（v0.1.0 版被用户否掉）：写「martial-artist / wuxia leap / wind gust」会滑向普通武侠插画——脸变写实、风效发白发亮、背景塞满。动作戏要：
> - 用**具体物件画出风的路径**（一串银杏叶、晾的布、灯笼穗），不要画抽象风刃；
> - 角色脸保持**简笔**（单线杏眼、省略鼻子），衣物拉成**扁平飘带**；
> - 俯拍或远景，人物约占 1/5，周围留空；
> - 明确写 `matte colors only, no glowing swooshes, no white energy streaks`；
> - 先用一张满意的日常图做风格参考图再生成，统一度明显更好。
> - 形变要克制：只拖一只脚或衣摆，**不要整条腿/整个身体拉成橡皮**（实测「body stretched long like an elastic smear」会变得离谱，用户否掉）。

**C. Q 版角色（chibi-spirit.jpg）**
> Chibi character design in the style of hand-drawn Chinese Flash web animation. A tiny round white fox spirit, 1:1 head-to-body, round flattened head, huge oval eyes with a single white highlight, small 'ω' mouth, rounded-triangle ears with flat yellow-green inner fill (#9CCB5A), teardrop body, stubby cylinder legs, long tail of even thickness. Thick uniform dark-brown outline (#402820), flat pastel fills, no shading, one light flat cast shadow on the ground. Simple low-saturation beige and grey-green brush-textured backdrop. Three poses side by side: sitting, stretching, curled asleep. No 3D, no gloss, no gradients, no sparkles, no text.

> 实测：模型容易自动加腮红、变成通用「萌系」。要更贴近动画正片，加 `no blush, no cheek marks, heavier rounder silhouette`；腮红只在条漫 / 宣传图里用。

**D. 森林溪涧 · 小人物（forest-stream.jpg）**
> Wide landscape, hand-drawn 2D Chinese animation background art with a tiny flat character. Deep green forest stream with mossy round boulders, a small stone lantern and a wooden plank bridge, backlit by sun beams through the canopy, dappled light spots (#E6E99C), floating light motes, moss painted with dotted bright yellow-green strokes, deep pool in teal (#01485D). Painterly gouache and digital oil brush texture, visible strokes, no outlines in the background. A very small child in a mustard tunic with a fluffy hair silhouette crouches on a rock looking at the water, flat shadowless color and dark-brown outline, tinted slightly green by the forest light instead of shaded. Generous negative space, calm and quiet. No 3D, no photo realism, no heavy bloom, no text.

## 6. 其他形式

- **夜景**：`whole frame pushed to a single deep-blue tone (#0E1A3A), moon as the only bright point (#B3BED4), characters stay flat but tinted blue`。
- **条漫格**：`vertical webtoon panels, wide white gutters, full color, no screentone, whole-panel color overlay (green in forest, deep blue at night), bold sans-serif dialogue in round white balloons, spiky burst balloon for shouting`；条漫里角色可以有一阶柔和阴影和淡腮红。
- **海报**：`two-thirds cobalt sky with towering cumulus, small figures on a rural road, utility-pole perspective`。
- **头像 / 贴纸**：用 C 配方，背景换纯色米白 `#F4F1E6`。

## 7. 保持一套图风格统一

- 第一张满意后，后续都把它作为参考图（image reference / style reference）传入，并在提示词里重复「角色画法」「背景画法」两段原文。
- 同一组图固定线色、固定 3–5 个主色，光线可以变但色板不变。
- 生成后按 SKILL.md §5 自检；不合格优先改负面词，再改主体描述。
