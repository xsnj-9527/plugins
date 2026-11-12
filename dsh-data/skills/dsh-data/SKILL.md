---
name: dsh-data
description: 连接 CSV/JSON/SQLite/HTTP 或从其他工具 ingest 的行，运行查询，生成带认证徽章的指标卡和图表，写有出处的数据故事，刷新与版本回滚，导出本地 HTML / 滚动数据故事，支持主题与自动刷新。用户要「仪表盘 / 看板 / KPI / 数据故事 / 认证指标 / 把这张表画成图」时使用。
---

# DSH Data

仪表盘不是随便写几个数字再配一张图。每一个出现在卡片、图表或故事里的数字，都必须来自一条**已经存储的查询结果**（query id + 时间戳 + 数据源）。编造数字是错误。

## 什么时候用

- 用户给了 CSV / JSON / SQLite，或要看某张业务表的趋势、构成、合计。
- 用户要「仪表盘 / 看板 / KPI 卡 / 数据故事 / 简报」。
- 用户要把某个指标标成可信（认证），或刷新已有仪表盘。

只是看几行原始记录、不需要聚合和可视化时，不必建仪表盘。

## 工具

| 工具 | 用途 |
| --- | --- |
| `data_source_add` | 连接 csv / json / sqlite / http，或 ingest 已从其他 MCP/工具拿到的行（写清 provenance） |
| `data_source_list` | 列出数据源 |
| `data_query` | 跑查询或聚合，**把结果存下来**，返回 `queryId` |
| `data_metric_define` | 定义命名指标（来源 + 查询），此时还**未认证** |
| `data_metric_certify` | 数据团队确认后打认证标记（记录认证人和时间） |
| `data_metric_update` | 改指标名称/说明/口径。**改口径（源或查询）会撤销认证**，仪表盘立刻显示「未认证」；只改名称/说明保留认证 |
| `data_dashboard_create` | 用指标卡、图表、表格和数据故事建盘 |
| `data_dashboard_update` | 替换部件或故事（新版本） |
| `data_dashboard_read` | 读计算后的仪表盘 + 徽章 + 故事 |
| `data_dashboard_refresh` | 对所有来源重跑查询，生成新版本 |
| `data_dashboard_rollback` | 把某个历史版本恢复为新版本 |
| `data_dashboard_list` | 列出仪表盘 |
| `data_export` | `html`：无 CDN 的本地报告；`story`：滚动数据故事（每段文字对应右侧固定的一张图/指标卡）。返回绝对路径 |

## 端到端：从 CSV 到仪表盘

包内有示例：插件目录下的 `examples/sample-sales.csv`（month, region, product, units, amount）。

```
data_source_add({ type: "csv", title: "销售明细", path: "C:\\Users\\<你>\\dsh-data\\examples\\sample-sales.csv" })
data_query({ sourceId, spec: { aggregations: [{ field: "amount", op: "sum", as: "total" }], groupBy: ["region"] } })
data_metric_define({ name: "销售额合计", sourceId, query: { aggregations: [{ field: "amount", op: "sum", as: "total" }] }, format: "currency" })
data_metric_certify({ metricId, certifier: "数据组" })
data_dashboard_create({
  title: "2026 一季度销售仪表盘",
  kpis: [{ title: "销售额合计", metricId, format: "currency" }],
  charts: [{ type: "bar", title: "各区域销售额", queryId, x: "region", y: "total" }],
  story: "2026 年一季度销售额合计 {{metric:met-xxx|currency}}，其中华东 {{query:qry-xxx.total|currency}}。"
})
data_export({ dashboardId })
```

用户改了 CSV 后，调用 `data_dashboard_refresh`，不要口算新合计。

## 提问与查询

- 先确认来源：文件路径、SQLite 库、HTTP URL，还是要 ingest 其他工具刚查出的行。ingest 必须写 `provenance.tool`。
- 结构化查询（csv/json/http/ingest）：`filters`、`groupBy`、`aggregations`（sum / avg / count / min / max）、`orderBy`、`limit`。
- SQLite：只允许**单条** `SELECT` 或 `WITH … SELECT`。写入、DDL、ATTACH、PRAGMA 会被拒绝。
- 先 `data_query` 或 `data_metric_define` 看真实结果，再写故事和建盘。

## 认证指标

- 对外展示、要当「官方数字」的指标：先 `define` 再 `certify`，仪表盘 KPI / 图表引用 `metricId`。已认证显示「已认证」徽章，未认证显示「未认证」，即席查询显示「即席查询」。
- 不要把未认证或即席结果说成「官方口径」。
- 认证是信任标记，不是重新计算；刷新仍会按同一口径重跑查询。

## 数据故事（禁止幻觉数字）

故事模板里，**每一个要展示的数字**必须写成令牌：

- `{{metric:met-xxx}}` 或 `{{metric:met-xxx|currency}}`
- `{{kpi:kpi-xxx}}`
- `{{query:qry-xxx.total}}`
- `{{chart:cht-xxx.total}}`

`2026` 这种年份可以写在正文里。其他裸数字（如 `99999`）会被工具拒绝。不要在故事里手写合计、占比或排名。

## 刷新、回滚、导出

- 同一会话里源数据变了：`data_dashboard_refresh`。CSV/JSON 会重新读文件，HTTP 会再 GET，SQLite 现场再查；ingest 仍用上次写入的行，需要的话重新 `data_source_add`。
- 用户说「回到上一版」：`data_dashboard_rollback`，恢复结果是新版本，中间历史还在。
- 要分享：`data_export` 给出本地 HTML 路径。该文件不会自动刷新。
- 想讲故事：故事用空行分段，每段里引用的 `{{kpi:…}}` / `{{chart:…}}` / `{{metric:…}}` 决定右侧固定哪张图；然后 `data_export format=story` 得到向下滚动、图随文切换的页面。
- 要保持新鲜：`data_dashboard_update refreshMinutes=30`，面板/读取时超过间隔会自动重跑所有查询；**只有数据真的变了才生成新版本**，没变化只记录检查时间；`0` 关闭。手动 `data_dashboard_refresh` 同理。
- 换风格：`theme` 可选 `light`（默认）/`dark`/`ocean`/`sunset`，面板和导出一致。
- 每个指标卡/图表下方有「查看查询」（SQL 风格文本），读 `data_dashboard_read` 也会列出，用户问“这个数怎么来的”时直接引用它。
- 改了认证指标的口径要告诉用户：认证已撤销，需要重新审核后再 `data_metric_certify`。

## 常见错误

- 还没 `data_query` 就在回复里写「合计 12 万」→ 幻觉。先查再写，故事里只用令牌。
- 把未认证指标说成已对账口径。
- SQLite 里写 `INSERT` / `UPDATE` / 多条语句。
- 用户只是改了 CSV，你却重新 `create` 出一个仪表盘，导致出现两份盘。
