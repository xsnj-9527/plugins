# 品味图谱索引（INDEX）

> 由 `scripts/build_index.py` 从 `cards/` 的 frontmatter 生成，不要手改。
> 卡片是唯一事实源；创作者与形式是双轴坐标，品味簇可以只有一个轴有值。

## 按创作者

### [文森特·梵高（Vincent van Gogh）](creators/vincent-van-gogh.md)（`vincent-van-gogh`）
- [梵高后印象派厚涂（1889–1890 成熟期）](cards/van-gogh-post-impressionism.md) — `van-gogh-post-impressionism` · creator · active · confidence medium · 取证 7/8 件（2026-12-11）

## 按形式

### [编辑插画](forms/editorial-illustration.md)（`editorial-illustration`）
- [用户品味海报（Cosmos 个人收藏）](cards/cosmos-poster-taste.md) — `cosmos-poster-taste` · taste-cluster · active · confidence high · 取证 22/24 件（2026-12-10）
- [杂志编辑大图](cards/magazine-editorial.md) — `magazine-editorial` · form · active · confidence medium · 取证 50/50 件（2026-12-10）

### [油画](forms/oil-painting.md)（`oil-painting`）
- [梵高后印象派厚涂（1889–1890 成熟期）](cards/van-gogh-post-impressionism.md) — `van-gogh-post-impressionism` · creator · active · confidence medium · 取证 7/8 件（2026-12-11）

### [摄影](forms/photography.md)（`photography`）
- [杂志编辑大图](cards/magazine-editorial.md) — `magazine-editorial` · form · active · confidence medium · 取证 50/50 件（2026-12-10）

### [丝网/孔版海报](forms/screen-print-poster.md)（`screen-print-poster`）
- [用户品味海报（Cosmos 个人收藏）](cards/cosmos-poster-taste.md) — `cosmos-poster-taste` · taste-cluster · active · confidence high · 取证 22/24 件（2026-12-10）

## 品味簇（由好恶定义，不是「还没分类好」）

- [用户品味海报（Cosmos 个人收藏）](cards/cosmos-poster-taste.md) — `cosmos-poster-taste` · taste-cluster · active · confidence high · 取证 22/24 件（2026-12-10）

## 双轴矩阵（创作者 × 形式）

| 创作者 \ 形式 | 编辑插画 | 油画 | 摄影 | 丝网/孔版海报 |
|---|---|---|---|---|
| [文森特·梵高（Vincent van Gogh）](creators/vincent-van-gogh.md) | · | [梵高后印象派厚涂（1889–1890 成熟期）](cards/van-gogh-post-impressionism.md) | · | · |

空格（·）就是图谱的空白：收藏里还没有这个交集，或还没学。默认不建 intersection 卡——先用创作者卡 + 形式卡叠加，叠加实测翻车且原因可写成参数时才建。

## 全部卡片

| 卡 | kind | 创作者 | 形式 | 来源 | 状态 | 更新 |
|---|---|---|---|---|---|---|
| [用户品味海报（Cosmos 个人收藏）](cards/cosmos-poster-taste.md) | taste-cluster | — | screen-print-poster, editorial-illustration | cosmos | active | 2026-12-10 |
| [杂志编辑大图](cards/magazine-editorial.md) | form | — | photography, editorial-illustration | manual | active | 2026-12-10 |
| [梵高后印象派厚涂（1889–1890 成熟期）](cards/van-gogh-post-impressionism.md) | creator | vincent-van-gogh | oil-painting | google-arts | active | 2026-12-11 |

共 3 张卡 · 1 位创作者 · 4 种形式。范例卡在 `examples/`，不进索引、不是风格库。
