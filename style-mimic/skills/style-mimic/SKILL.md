---
name: style-mimic
description: Use when the user provides reference material (images, GIFs, screenshots, links to visuals) and asks to analyze its art style and strictly imitate it for new output — converting an image into a reference's style, generating new subjects in that style, or applying the style to a page, poster, or 3D scene. Builds a measurable style card first, generates with reference image + card together, then verifies against a checklist. Not for picking from the fixed design-styles library when no reference material is given.
---

# Style Mimic（参考素材风格模仿）

核心思想：风格不能停在形容词（"动漫风""精致""温暖"），必须拆成可测量、可检查的参数。
流水线四步：素材入库 → 风格卡 → 双通道生成 → 对照验收。跳过任何一步，模仿就会漂移。

## Never

- Never 只看一眼参考图就凭感觉生成；没有风格卡不动手。
- Never 把风格分析写成形容词堆砌；每个维度要么给数值/hex，要么给可判定的描述（"有像素颗粒"可判定，"好看"不可判定）。
- Never 照搬参考图的主体、意象、构图、服饰——只学画法。参考图里的人物长什么样与新产出无关。
- Never 擅自改变用户主体的比例、姿势、关键细节；风格只换美术语言，不换主体（除非用户明说要改）。
- Never 把参考图的主体色当成风格色照抄（粉头发的参考图不意味着新主体也要粉色）；风格卡里必须标注每种颜色的角色。
- Never 把 `styles/` 里的已有风格卡当现成风格库直接套用。它们只是分析范例——示范卡要写到多细；每份新素材都必须重新分析出卡。skill 教的是方法，不是收藏参考图。
- Never 一次生成不满意就整体推翻重来；按验收清单定位偏离的维度，只改那一项。

## 1. 素材入库

- 参考素材存 `references/<slug>/`，命名 `reference-01.<ext>` 起；成功的产出存同目录 `example-output-01.<ext>`，作为下次的正例。
- GIF/动图：先跑 `python3 scripts/gif_frames.py <file> references/<slug>/frames/` 抽关键帧并记录帧率、时长、循环方式。模型看不了动图，看帧序列 + 数字。
- 素材太少（一张图）时在风格卡里注明"单样本，构图/比例结论不可靠"，只对质感、线条、光影下结论。

## 2. 产出风格卡

- 用 `templates/style-card.md` 的结构，存 `styles/<slug>.md`。
- 色彩必须跑 `python3 scripts/palette.py <reference>` 采样，不许凭眼睛报 hex；采样后逐色标注角色（主体色 / 背景色 / 描边色 / 风格标志色）。
- 逐维度填写不变量：媒介与质感、线条、光影、造型与比例、构图习惯、动效（有动图才填）。
- 禁止项至少写 3 条，优先写"最容易误解成的相邻风格"（例：像素颗粒风最容易被做成精致数码插画或硬马赛克，两条都禁）。
- 已有风格卡时直接复用，只加载卡片 + 1–2 张参考原图，不重新分析。

## 3. 双通道生成

- 通道一：把参考原图传给生图工具作风格参照（图生图/参考图输入），重绘强度中等——太低换不了质感，太高丢主体。
- 通道二：prompt 按风格卡的骨架拼：保留主体（逐项列）+ 套用风格（逐项抄不变量，写成指令句）+ 禁止项（逐项抄）。
- 产出是网页/海报/3D 时，风格卡翻译成对应参数：色彩 → CSS 变量，线条/光影 → 边框与阴影规则或材质参数，动效 → 时长与缓动函数。翻译结果写回风格卡，下次直接用。
- 一次只模仿一种风格；用户给多份风格不同的素材时，先问清以哪份为准，不许杂糅。

## 4. 对照验收

- 成品与参考图并排看，按风格卡验收清单逐项打勾，结论说给用户听（哪项过了、哪项偏了）。
- 有偏离：只针对偏离维度改 prompt 对应句，重新生成；最多 3 轮。3 轮仍偏，如实报告卡在哪一维、可能的原因（工具限制/样本不足），不硬撑"完美"。
- 用户纠正了任何一条：当场写进风格卡的"已知坑"和禁止项——纠正两次变规则，一次就先记下来。

## 输出契约

- 交付成品 + 一句话验收结论（过了哪几项、还差什么）。
- 新建或更新的风格卡路径告诉用户；风格卡是可复用资产，不是过程垃圾。
- 不承诺"完美复刻"；承诺的是偏差可检查、可逐项修正。
