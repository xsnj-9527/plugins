---
name: taste-sync
description: Use when the user asks to sync or update their taste archive from their collections — Squint saves, Cosmos boards, Google Arts & Culture favorites — or when a scheduled weekly taste report runs, or when they hand over links/screenshots of newly saved works to be filed. Reads collection increments into a private local works ledger, clusters them, and reports proposed card changes for approval; never creates or edits public cards without the user's go-ahead. Not for learning one reference on the spot (style-mimic) and not for generating images (poster-taste).
---

# 收藏同步（taste-sync）

收藏是图谱的进水口，但进水要过闸：**增量先入本地私有账本 → 聚类 → 周级报告 →
用户点头才落卡**。全自动改卡会悄悄污染品味；收藏增量本来就慢，周报才有聚类意义。

## 私有档案（本地，永不进插件/仓库）

```
~/.taste-atlas/
  works/works.md        # works 账本：一条收藏一行（见下）
  references/<slug>/    # 参考图与测试图（style-mimic 的入库处）
  watermarks.json       # 各来源水位线：上次同步到哪（日期/游标/已见 id）
  reports/YYYY-MM-DD.md # 每期聚类报告与用户的点头/否决记录
```

works 账本一行一件：`来源 | 标题 | 创作者（如知） | 链接 | 收藏日期 | 状态（new/clustered/card:<id>/ignored） | 一句备注`。
账本是个人数据（收藏清单本身就是画像），卡才是可公开的作品——这条边界不许模糊。
插件目录里不建账本、不放参考图、不写水位线。

## Never

- Never 未经用户点头新建或修改 `../../library/cards/` 的卡。报告里可以提议
  （新卡 / 给旧卡加取证 / 某规律支持率变了），点头之前一字不动公开卡。
- Never 把参考图、收藏清单、水位线写进插件目录或任何会 push 的地方。
- Never 绕登录态：来源要登录而登录态失效，就在报告里明说「本期没读到 X，原因」，
  不许拿旧数据冒充本期、不许找旁路抓别人的账号数据。
- Never 日级全自动跑。节奏是周级报告或用户手动触发；没增量就一句话「本期无增量」，
  不编内容。
- Never 把「收藏了」直接等同于「喜欢这个风格到要建卡」。单件新作只入账本；
  聚类成簇（或用户点名）才进报告的提议区。
- Never 在报告里用形容词聚类（「几张很好看的」）；每簇写清共同参数信号
  （媒介/色数/题材/创作者）与件数，用户才能判断点不点头。

## 三个来源适配器（接入难度不同，手动喂是一等输入）

| 来源 | 读法 | 落点倾向 | 已知约束 |
|---|---|---|---|
| Squint | 已连接的 Squint 连接器读收藏与品味包（先验证连接再读） | `ui-web` 形式一端、品味簇 | 连接器只能读收藏/品味包与收藏动作；读不到就报告缺口，不猜 |
| Cosmos | 公开收藏页抓取（用户给的 board 链接） | 海报/插画品味簇 | CDN 个别图会 404（种子卡 24 张成功 22 张）；下载失败的件入账本标「图缺」，取证数按实际算 |
| Google Arts & Culture | 大概率要登录态或手动导出；有登录态浏览器时读收藏页，没有就请用户喂链接/截图 | 创作者轴（绘画/版画/雕塑） | 登录态失效即报告，不绕；公版作品的分析图可另找 Wikimedia Commons 等公版源，来源记进私有档案 |
| 手动喂链接/截图 | 用户随手发来的链接、截图、导出文件 | 任意 | **一等输入，不是降级方案**：同等入账本、聚类、进报告；别把全自动当及格线 |

## 流程

1. **读增量**：按 `watermarks.json` 的水位线只读新件；每个来源读成功/失败都记录。
   手动喂的件随时入账，不等周报。
2. **入账本**：新件写进 `works/works.md`（状态 `new`），参考图落
   `references/` 对应 slug；更新水位线。重复件（同链接/同作品）合并，不重复计数。
3. **聚类**：把 `new` 件与账本里未落卡的件一起看——归入已有卡的取证候选、
   形成新簇、还是孤件继续等。每簇给：件数、共同参数信号、建议 kind 与双轴、
   与现有卡的关系（补强 / 新极 / 可能推翻某条规律）。
4. **周级报告**（`reports/YYYY-MM-DD.md` + 发给用户）：本期增量几件（分来源，
   没读到的来源明说）、聚类结果、提议清单（建哪张卡 / 给哪张卡加取证 / 哪条规律
   支持率可能变）、孤件数。提议逐条编号，用户可以只点头其中几条。
5. **点头才落卡**：用户批准的提议转 style-mimic 的出卡/复核流程（脚本采样、
   支持率重算、frontmatter 更新 evidence 与 updated），落完跑
   `python3 ../../scripts/build_index.py`，账本对应件状态改 `card:<id>`，
   报告里记下批准与否决。否决的簇标 `ignored` 或留待下期，按用户原话记。

## 输出契约

- 每期交付：报告路径 + 增量数（分来源，含失败）+ 提议清单编号；无增量就一句话。
- 落卡后交付：动了哪几张卡、evidence 从多少到多少、build_index 校验结果。
- 账本与参考图只留在 `~/.taste-atlas/`；对外产出里不出现收藏清单。
