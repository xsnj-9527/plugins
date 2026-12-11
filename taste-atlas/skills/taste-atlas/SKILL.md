---
name: taste-atlas
description: Use when the user asks about their taste atlas as a whole — what styles/creators/forms they have saved, which card fits a vague "in my taste" request without naming one, how two creators or cards compare, or where the atlas has blanks. Read-only routing over library/INDEX.md and entity pages; not for generating images (poster-taste), learning new references (style-mimic), translating a style into a website/UI brief (taste-apply), or syncing collections (taste-sync).
---

# 品味图谱入口（taste-atlas）

图谱的坐标系：**创作者风格 × 创作形式**双轴，卡片只存一份
（`../../library/cards/`，frontmatter 标双轴），实体页在
`../../library/creators/` 与 `../../library/forms/`，索引
`../../library/INDEX.md` 由 `../../scripts/build_index.py` 生成。
本 skill 只做「查与选」：读索引和实体页，回答图谱问题、把任务路由给对的 skill。

五个 skills 按动词分工，卡片是数据不是 skill：

| 动词 | skill |
|---|---|
| 查 / 选 / 比较 | **taste-atlas（本 skill）** |
| 学新风格、出新卡 | style-mimic |
| 用已学好的卡出单张图 | poster-taste |
| 把风格译成网站/UI 设计简报 | taste-apply |
| 同步收藏增量 | taste-sync |

## Never

- Never 自己出图、改卡或建卡；查完就路由，动手的是另外四个 skill。
- Never 混卡推荐（「把 A 的色彩加 B 的构图」）。一次一张主卡；唯一允许的叠加是
  创作者卡 + 形式卡（创作者管色彩/造型/线条，形式管媒介/版式/约束，冲突时创作者卡优先）。
- Never 凭印象报图谱内容；先读 `../../library/INDEX.md`，索引与卡片对不上时先跑
  `python3 ../../scripts/build_index.py` 再答。
- Never 把 `../../library/examples/` 的范例卡当可用风格推荐——它们只是方法范例，
  不是风格库；新素材重新出卡。
- Never 拿美术史常识填图谱空白。空白就是「收藏里还没有 / 还没学」，如实说；
  图谱记录的是用户的品味，不是教科书。
- Never 泄露或引用本地私有档案（`~/.taste-atlas/` 的 works 账本与参考图）到对外产出里。

## 流程

1. **读索引**：`../../library/INDEX.md` 全文（按创作者 / 按形式 / 品味簇 / 双轴矩阵 / 全部卡片）。
   需要细节再读相关实体页与卡片 frontmatter；正文参数只在比较两张卡时才读。
2. **按问题类型答**：
   - 「我有哪些风格」→ 按双轴汇报：几位创作者、几种形式、几张卡、品味簇单列，
     每张卡带状态与取证强度（confidence / sampled），draft 卡明说还没验收。
   - 「按我的品味做 X」但没指明卡 → 按产出性质选卡（要「读」的表面 vs 要「感受」的表面、
     平面克制 vs 摄影大图 vs 油画浓烈），给一句理由，然后转 poster-taste 或 taste-apply。
     拿不准就给 2 个候选 + 各自会长什么样，让用户选，不许混。
   - 比较两位创作者 / 两张卡 → 读两张卡正文，按不变量维度逐项对（饱和度、留白、
     表面、色数逻辑…），用卡里的实测数字，不用形容词；指出它们是同极还是两极。
   - 「哪块是空白」→ 看双轴矩阵的空格 + 只有单轴的卡 + 取证弱的卡（low confidence /
     样本少），按「收藏里可能已有但没学」与「收藏里就没有」分开说，建议下一步学什么，
     但不擅自开工。
3. **路由交接**：说清选了哪张卡（id）、为什么、交给哪个 skill；交接里带卡 id，
   不复述整张卡。

## 输出契约

- 图谱问题：双轴口径的答案 + 卡 id 与取证强度；空白与弱取证如实标。
- 选卡问题：一张主卡（或 2 个候选待选）+ 一句理由 + 路由去向。
- 只答给用户本人；不发布、不把收藏画像写进对外文件。
