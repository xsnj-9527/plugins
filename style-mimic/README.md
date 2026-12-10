# Style Mimic

给 AI 参考素材（图片），严格模仿其美术风格的 skill。

核心思想：风格不能停在形容词（"动漫风""精致"），必须拆成可测量、可检查的参数。
四步流水线：素材入库 → 结构化风格卡 → 双通道生成（参考原图 + 风格卡）→ 对照验收迭代（最多 3 轮）。

**skill 教的是方法，不是收藏参考图。** 参考素材是每次使用时临时提供的输入；
`styles/` 里的风格卡只是分析范例，示范卡要写到多细，每份新素材都必须重新分析出卡，
禁止把旧卡当现成风格库直接套用。

## 结构

- `skills/style-mimic/SKILL.md` — skill 本体（触发描述、Never 清单、四步流程）
- `skills/style-mimic/scripts/palette.py` — 采样参考图主色 hex 与占比
- `skills/style-mimic/scripts/gif_frames.py` — 动图抽帧 + 时序统计（动图模仿暂未启用）
- `skills/style-mimic/templates/style-card.md` — 风格卡模板
- `skills/style-mimic/styles/` — 风格卡范例（头像像素风、黑白墨线速写、动画电影剧照、3D 软胶吉祥物、扁平卡通团子）
- `skills/style-mimic/references/` — 参考素材存放处（原图为二进制，未随仓库分发，见该目录 README）

## 用法

把参考图发给 AI，说"按这个风格画 X"。AI 先产出风格卡，再生成并按验收清单逐项核对，偏差写回卡片。
