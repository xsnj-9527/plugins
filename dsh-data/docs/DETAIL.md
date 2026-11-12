# 数据 Data

把 CSV、JSON、SQLite、HTTP 或从其他工具拿到的行，变成可刷新、可回滚、可认证的仪表盘。

## 能力

- **数据源**：本地 CSV / JSON 文件、只读 SQLite、HTTP GET JSON，以及模型从其他 MCP/工具 ingest 的行（记录出处）。
- **查询**：表格源支持筛选、分组和 sum / avg / count / min / max；SQLite 仅允许单条 SELECT。每条结果都带 query id、时间戳和来源。
- **认证指标**：命名指标 = 来源 + 查询口径。认证后，KPI 和图表显示「已认证」徽章；未认证或即席查询会明确标出。
- **仪表盘**：指标卡、柱状 / 折线 / 饼图 / 表格、有出处的数据故事。
- **刷新与回滚**：同一会话内对来源重跑查询并升版本；可将历史快照恢复为新版本。
- **导出**：无 CDN 的自包含 HTML 报告，可在浏览器里离线打开。
- **可视面板**：Web 左侧边栏「数据」入口，展示徽章、图表、故事，并提供刷新和版本回滚。

## 数据位置

```
$DSH_HOME/dsh-data/
  sources/<sourceId>/source.json
  sources/<sourceId>/data.json
  queries/<queryId>.json
  metrics/<metricId>.json
  dashboards/<dashboardId>/dashboard.json
  dashboards/<dashboardId>/versions/v0003.json
  exports/<dashboardId>-v3.html
```

`DSH_DATA_DIR` 可覆盖根目录。写入走临时文件 + 原子改名；仪表盘写入按文档串行。

## 工作方式

- Host 半注册 12 个 `data_*` 工具、一个 loopback 数据路由（`/plugins/dsh-data/state`，含 refresh / rollback）和内置 skill。
- 面板只渲染已存储的查询结果，并通过该路由刷新或回滚；浏览器不自己算合计。
- 图表由内置 SVG 渲染（导出的 HTML 同样内联，无第三方依赖）。SQLite 使用 Node 内置 `node:sqlite`（需要 Node 22.5+）；环境没有该模块时会返回明确错误，CSV/JSON/HTTP/ingest 仍可用。

## 边界

- 没有接入企业数仓、没有实时 WebSocket 推送；「实时」= 同一会话内手动或按请求刷新。
- 没有跨工作簿的 SQL 引擎；表格源用结构化聚合，不是任意 SQL。
- HTTP 只允许 GET JSON，15 秒超时，8 MB 体积上限。
- 数据路由是 loopback 本地便利接口，不做 cookie 鉴权；DSH 若绑定到局域网地址，该路径也会对该网络可达。
- 协作 = 同 profile 多次编辑 + 版本历史，没有实时多人同步。
