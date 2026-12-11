# Changelog

## 0.2.0 — 2026-12-11

第一次收藏同步（Google Arts & Culture，8 → 33 件；用户批准分类后落卡）。

- `van-gogh-post-impressionism` 更新：13 件、主样本 12，年代扩至 1888–1890；
  「蓝+黄近七成」推翻为黄+绿六成，零留白拆分为画满的安静单色域与厚度分层，
  天空比例/统治色域/竖版等规律按支持率降级。confidence 保持 medium。
- 新增 `japanese-woodblock-print`（form，draft，low）：收藏 7 件取证 4，
  蚀刻件排除主参数作对照支线；江户浮世绘与新版画以纸色参与度分界。
- 新增 `impressionist-open-air`（taste-cluster，draft，low）：5 件取证 5，
  主样本 4 + 前印象派边界件 1；雾光/晴日两模式，与梵高卡划清边界。
- 实体页新增北斋、广重与 8 位单件待攒创作者，形式新增 `woodblock-print`、`fresco`。
  单件只挂名不硬建卡。works 账本、参考图、水位线仍只在本地私有档案。

## 0.1.0 — 2026-12-11

第一版：把 poster-taste 与 style-mimic 并入双轴图谱，先验证「共用 library」跑得通。

- 架构：`library/cards/` 平铺唯一事实源 + frontmatter 双轴（创作者 × 形式），
  `creators/`、`forms/` 实体页，`scripts/build_index.py` 生成 INDEX、回填实体页
  生成区并校验分类（id=文件名、实体引用存在、单样本必须 low、status 合法）。
- 种子卡三张：`cosmos-poster-taste`（taste-cluster，Cosmos 个人收藏 24 件取证 22）、
  `magazine-editorial`（form，50 张编辑大图样本统计）、
  `van-gogh-post-impressionism`（creator，梵高 × 油画，Google Arts 收藏 8 件取证 7）。
  卡正文沿用原卡参数，只补 frontmatter 并把参考素材行改指本地私有档案。
- style-mimic 的 6 张方法范例卡隔离进 `library/examples/`（范例不是风格库）；
  `palette.py`、`gif_frames.py` 上提 `scripts/` 共享。
- 五个 skills：taste-atlas（入口，新写）、style-mimic（学，保留原名）、
  poster-taste（出图，保留原名）、taste-apply（设计简报桥，新写）、
  taste-sync（收藏同步，新写；周级报告、点头才落卡）。
- 公开边界：卡与实体页可公开；works 账本、参考图、水位线只在本地
  `~/.taste-atlas/`，插件内不建。
