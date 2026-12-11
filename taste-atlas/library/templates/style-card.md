---
id: <kebab-case，与文件名一致，永不改>
title: <人读的名字>
kind: <creator | form | intersection | taste-cluster>
creators: []
forms: []
sources: [<google-arts | cosmos | squint | manual>]
evidence: { works: 0, sampled: 0, as_of: YYYY-MM-DD }
confidence: <low | medium | high>
status: draft
updated: YYYY-MM-DD
---

<!--
frontmatter 规矩（scripts/build_index.py 会校验，错了提交前就爆）：
- kind 四选一。creator = 某人的整体画风；form = 形式本身的规律，不绑定任何人；
  intersection = 「某人的某形式」，默认不建——先用创作者卡 + 形式卡叠加，
  叠加实测翻车且原因可写成参数时才升级；taste-cluster = 由用户好恶定义的收藏聚类，
  是一等公民，可以只有一个轴有值，甚至两个都空。
- creators / forms 写实体 id，实体页必须先存在（library/creators|forms/<id>.md）；
  形式词表先粗后细，用到才加，不预先建美术史全表。
- evidence：works = 收藏/样本总数，sampled = 实际取证数，as_of = 取证日期。
  单样本（sampled: 1）confidence 必须是 low。
- status：draft | active | superseded-by:<id>。新卡先 draft，用户验收过再 active。
- 品味卡存 library/cards/（平铺，路径不编码分类）；方法范例存 library/examples/，
  两者物理隔离。参考图只落本地私有档案（~/.taste-atlas/references/），永不进插件。
-->

# 风格卡：<风格名>

- 参考素材：本地私有档案（`~/.taste-atlas/references/<slug>/`，不随插件分发；注明样本数与构成）
- 一句话定义：<不用形容词堆砌，写清媒介+质感+最显著特征>
- 适用产出：<图片 / 网页 / 3D / 动效…>

## 不变量（换任何主体都必须成立）

| 维度 | 参数（尽量可测量，禁止只写形容词） |
|---|---|
| 媒介与质感 | |
| 线条 | 粗细 / 颜色 / 是否闭合 / 手绘抖动程度 |
| 光影 | 平涂 / 阶梯几段 / 渐变 / 光源方向 |
| 造型与比例 | 头身比 / 圆润或锐利 / 细节密度 |
| 构图习惯 | 留白 / 视角 / 背景处理 |
| 动效（gif/视频） | 帧率 / 时长 / 缓动 / 循环方式 / 运动幅度 |

样本够多时给规律支持率（如「竖构图 80%（40/50）」），并写明人工标注口径；
支持率掉到一半以下的规律降级为可选手法，不许继续当不变量。

## 色彩（脚本采样，注明哪些是主体色、哪些是风格色）

<scripts/palette.py 输出粘贴于此，并标注每色角色：主体色 / 背景色 / 描边色 / 风格标志色>

## 禁止项（出现任意一条即判定偏离）

- <至少 3 条，优先写「最容易误解成的相邻风格」>

## 生成 prompt 骨架

```
保留主体：<用户的主体与构图要求>
套用风格：<逐项抄不变量，写成指令句>
禁止：<逐项抄禁止项>
```

## 验收清单（逐项打勾，不过就只改该项重生成，最多 3 轮）

- [ ] 质感对吗
- [ ] 线条对吗
- [ ] 光影对吗
- [ ] 比例/造型对吗（有没有被擅自改掉）
- [ ] 色彩关系对吗（不是照抄主体色）
- [ ] 禁止项一条没犯
- [ ] 主体还是用户要的那个（没被参考图带偏）

## 已知坑

<这次模仿中纠正过什么、用户的好恶反馈（注明日期），写下来，下次别再犯>
