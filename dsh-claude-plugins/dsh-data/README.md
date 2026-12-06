# dsh-data

## 简介

DeepSeek Harness 的数据仪表盘插件，对应 Claude Data（原 Dashboards）：连接 CSV / JSON / SQLite / HTTP 或从其他工具 ingest 的行，按自然语言生成带认证徽章的指标卡、图表和数据故事，支持同一会话内刷新与版本回滚，主题与定时自动刷新，并导出可离线打开的 HTML 报告或滚动数据故事。和 `dsh-whiteboards`、`dsh-sheets` 属于同一体系。

## 兼容性

需要 DeepSeek Harness Desktop，Node.js `>=22.5`（SQLite 使用内置 `node:sqlite`；更早的 Node 会在连接 SQLite 时得到明确错误，其余数据源仍可用）。已在 Node 24 下跑通测试。客户端依赖 Web 侧栏与主栏布局（`@deepseek-ai/dsh-client-ui-sidebar`、`@deepseek-ai/dsh-client-ui-layout`）。不是 Electron 内部 API 插件。

## 安装

在对话里让插件管理器安装（与 `dsh-sheets` / `dsh-whiteboards` 同一做法）：

```text
plugin_manager → action: install_bundle
target: C:\Users\<你>\dsh-data
```

或在终端（日志里实际生效的是 desktop profile）：

```sh
dsh plugin --profile desktop add C:\Users\<你>\dsh-data
```

若提示 `already-installed`：

```sh
dsh plugin --profile desktop remove dsh-data
dsh plugin --profile desktop add C:\Users\<你>\dsh-data
```

只有当你在 web profile 里用侧栏时，再执行 `dsh plugin --profile web add C:\Users\<你>\dsh-data`。

装好后**刷新页面**：左侧栏出现 **数据** 图标。

卸载：

```sh
dsh plugin --profile desktop remove dsh-data
```

## 快速开始

包内示例数据：`examples/sample-sales.csv`。对模型说：

> 用 dsh-data 里的 examples/sample-sales.csv 做一季度销售仪表盘：合计 KPI（认证）、按区域柱状图、按月折线、按产品饼图，写一段有出处的数据故事，最后导出 HTML。

或逐步调用（把路径换成本机绝对路径）：

```
data_source_add({ type: "csv", title: "销售明细", path: "C:\\Users\\<你>\\dsh-data\\examples\\sample-sales.csv" })
data_metric_define({ name: "销售额合计", sourceId, query: { aggregations: [{ field: "amount", op: "sum", as: "total" }] }, format: "currency" })
data_metric_certify({ metricId, certifier: "数据组" })
data_query({ sourceId, spec: { aggregations: [{ field: "amount", op: "sum", as: "total" }], groupBy: ["region"] } })
data_dashboard_create({ title: "2026 一季度销售仪表盘", kpis: [{ title: "销售额合计", metricId }], charts: [{ type: "bar", title: "各区域销售额", queryId, x: "region", y: "total" }], story: "2026 年一季度销售额合计 {{metric:met-xxx|currency}}。" })
data_export({ dashboardId })
```

改 CSV 之后调用 `data_dashboard_refresh`，不要口算。

## 配置

不需要额外配置文件。数据默认写在 `$DSH_HOME/dsh-data/`（Windows 上一般是 `C:\Users\<你>\.dsh\dsh-data`）。可用环境变量 `DSH_DATA_DIR` 覆盖根目录。

## 工具

| 工具 | 作用 |
| --- | --- |
| `data_source_add` | 连接 csv / json / sqlite / http，或 ingest 行 |
| `data_source_list` | 列出数据源 |
| `data_query` | 执行查询或聚合并存储结果 |
| `data_metric_define` | 定义命名指标 |
| `data_metric_certify` | 标记认证指标 |
| `data_metric_update` | 改指标；改口径会撤销认证 |
| `data_dashboard_create` | 创建仪表盘 |
| `data_dashboard_update` | 更新部件或故事 |
| `data_dashboard_read` | 读取仪表盘 |
| `data_dashboard_refresh` | 对来源重跑查询 |
| `data_dashboard_rollback` | 回滚为新版本 |
| `data_dashboard_list` | 列出仪表盘 |
| `data_export` | 导出本地 HTML 报告，或 `format=story` 滚动数据故事 |

## 可视面板

- 顶部：选择仪表盘、刷新数据、回滚到版本、刷新列表。
- 指标卡带「已认证 / 未认证 / 即席查询」徽章和查询时间。
- 柱状 / 折线 / 饼图为内联 SVG；表格显示查询行。
- 数据故事只展示已绑定查询的数字。
- 每张卡片下有「查看查询」，展开是 SQL 风格的查询文本，任何数字都能追到来源；认证徽章实时反映指标当前状态（改了口径会立刻变回「未认证」）。
- 主题 `light / dark / ocean / sunset`；设置了 `refreshMinutes` 的仪表盘，打开或轮询时过期会自动重跑查询，数据真的变了才生成新版本（没变只更新检查时间）；面板每 20 秒同步对话里的改动。

## 数据与权限

写入按仪表盘串行，临时文件 + 原子改名。面板数据路由只接受 loopback（`127.0.0.1` / `localhost` / `::1`），没有 cookie 鉴权。SQLite 只读。HTTP 只允许 GET JSON。协作是同 profile 多次编辑 + 版本历史。不会把数据上传到外部服务（HTTP 源除外，那是你主动指定的 URL）。

## 测试

```sh
npm test        # node test/query.mjs && node test/smoke.mjs && node test/host-ui.mjs && node test/client-slots.mjs
```

覆盖：CSV 解析、聚合、只读 SQL、故事令牌与拒绝对无出处数字、从示例 CSV 建盘到认证 / 刷新 / 回滚 / HTML 导出、面板路由、客户端槽位。

## 故障排除

- 刷新后左侧没有「数据」图标：确认 bundle 已 `application: applied`，并且装进了你正在用的 profile；首次加载请刷新页面。
- SQLite 报「node:sqlite 不可用」：把 Node 升级到 22.5+（本插件测试环境为 24，笔记本常用 26）。
- 故事创建失败并提到某个数字：把它改成 `{{metric:id}}` 或 `{{query:id.field}}`，不要手写合计。
- 刷新后 ingest 源数字没变：ingest 不会自动再去外部系统拉数，需要重新 `data_source_add`。
- 面板红字：区分路由 404（bundle 未加载）和 403（非本机 Host）。

## 开发

源码是纯 ESM，无构建步骤、无第三方运行时依赖。入口：`index.js`（Host 工具 + 路由 + skill）、`client.js`（侧栏模块）。改完后跑 `npm test`。静态合规：

```sh
node /path/to/dsh-plugin-developer/scripts/check.mjs .
```

## 许可证

MIT。见 [LICENSE](./LICENSE)。
