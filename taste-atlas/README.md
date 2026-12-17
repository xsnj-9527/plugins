# taste-atlas（品味图谱）

把个人收藏画成一张可导航的图：**创作者风格 × 创作形式**就是经纬度。
风格不靠形容词记，靠可测参数的**风格卡**记——配色是脚本采样的、构图规律带支持率、
禁止项逐条可判定；出图后对照验收，偏差与好恶写回卡，图谱越用越准。

它不承诺「训练你的审美」，只承诺「记录并使用你的品味」：你的收藏说了算。

## 结构

```
taste-atlas/
  .claude-plugin/plugin.json        # Claude Code 清单
  .antigravity-plugin/plugin.json   # Antigravity 清单
  library/
    cards/       # 唯一事实源：一卡一文件，平铺不分子目录，frontmatter 标双轴
    examples/    # 方法范例卡（示范卡要写到多细），不是风格库
    creators/    # 创作者实体页（定义与收藏动机；卡片清单是生成区）
    forms/        # 形式实体页
    templates/   # style-card / creator / form 模板
    INDEX.md     # 脚本生成：按创作者 / 按形式 / 品味簇 / 双轴矩阵
  skills/
    taste-atlas/   # 查：图谱全貌、选卡、比较、找空白（只读路由）
    style-mimic/   # 学：参考素材 → 风格卡 → 双通道生成 → 验收
    poster-taste/  # 画：用已学好的卡出单张图，偏差写回
    taste-apply/   # 译：风格卡 → 网站/UI 设计简报，交给 UI 系统执行
    taste-sync/    # 同步：收藏增量 → 私有账本 → 周级聚类报告 → 点头才落卡
  scripts/
    build_index.py # 生成 INDEX + 回填实体页 + 校验 frontmatter（stdlib only）
    palette.py     # 参考图配色采样（需要 Pillow）
    gif_frames.py  # 动图抽帧 + 时序统计（需要 Pillow）
```

三条地基规矩：

1. **卡片是数据，不是 skill。** skill 按动词分（永远就这几个），卡按名词存（几十张也不打架）。
2. **一张卡只有一个文件。** 同时属于一位创作者和一种形式是常态，靠 frontmatter 双轴 +
   `kind`（creator / form / intersection / taste-cluster）表达，不靠目录、不靠副本。
   默认不建 intersection 卡：先创作者卡 + 形式卡叠加，翻车且原因可写成参数时才建。
   品味簇（由好恶定义的收藏聚类）是一等公民，可以只有一个轴有值。
3. **卡可公开，账本私有。** 收藏清单（works 账本）、参考图、同步水位线只在本地
   `~/.taste-atlas/`，永不进插件或仓库。参考图是临时输入，不打包分发；
   `library/examples/` 的范例卡只示范方法，新素材必须重新出卡。

## 现在的图谱（v0.1 种子）

| 卡 | kind | 双轴 | 取证 |
|---|---|---|---|
| [用户品味海报](library/cards/cosmos-poster-taste.md) | taste-cluster | 丝网海报 / 编辑插画 | Cosmos 个人收藏 24 件，取证 22（克制极） |
| [杂志编辑大图](library/cards/magazine-editorial.md) | form | 摄影 / 编辑插画 | 50 张编辑大图样本统计（人工研究取样） |
| [梵高后印象派厚涂](library/cards/van-gogh-post-impressionism.md) | creator | 梵高 × 油画 | Google Arts 收藏 8 件，取证 7（浓烈极） |

全貌看 [library/INDEX.md](library/INDEX.md)。空格就是空白：还没收藏，或还没学。

## 安装与使用

- **Antigravity / Claude Code**：按各自的插件机制装本目录（双清单都在）。
- **手动用 skills**：五个 skills 共用 `library/` 与 `scripts/`，单独拷一个 skill
  出去时要连 `library/`、`scripts/` 一起拷，并保持相对位置（skill 内用 `../../` 引用）。
- 脚本：`build_index.py` 纯标准库；`palette.py`、`gif_frames.py` 需要 Pillow
  （`pip install Pillow`）。
- 改了任何卡的 frontmatter 后跑 `python3 scripts/build_index.py`
  （`--check` 只校验不写文件）；分类错误会在这一步爆出来。

## 与相邻插件的边界

- **ui-studio / agent-desk / expo-editorial** 是网站与应用的执行层，图谱是品味层；
  接口只有一个：taste-apply 的设计简报。定位不同，不混。
- **poster-taste、style-mimic** 现随本插件安装（skill 保留原名）；不要同时加载独立旧版。
  新卡只进图谱的 `library/`。
- 单一作品风格的完整插件（如 luoxiaohei-style）保持独立；它对图谱的价值是范例：
  一张风格同时出图和做网页简报，该长什么样。

## 许可

MIT，见 [LICENSE](LICENSE)。卡片里的风格参数是分析提炼；被分析的作品权利归原作者，
本插件不包含任何参考图。
