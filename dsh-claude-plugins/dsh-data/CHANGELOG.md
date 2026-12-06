# Changelog

## 0.2.1

- 刷新（手动 `data_dashboard_refresh`、面板按钮、`refreshMinutes` 自动刷新）只在数据真的变了才生成新版本；没变化时只更新 `lastRefreshedAt`，查询结果也不再重复落盘。
- `lastRefreshWarnings` 每次刷新重新计算：去重、最多 10 条，不再无限累积。
- 面板/工具对“数据没有变化”给出明确提示。

## 0.2.0

- 每个指标卡 / 图表 / 表格带可读的查询文本（面板「查看查询」、HTML 导出、`data_dashboard_read`）。
- 新工具 `data_metric_update`：改指标口径会撤销认证；认证状态在仪表盘上实时反映（`data_metric_certify` / 改口径后无需刷新）。
- 仪表盘 `theme`（light / dark / ocean / sunset）与 `refreshMinutes` 自动刷新（打开或面板轮询时到期即重跑，生成新版本）。
- `data_export format=story`：滚动数据故事（每段文字对应一张固定的图 / 指标卡，离线自包含）。
- 面板每 20 秒同步对话里的改动；`data_dashboard_update` 可只改主题 / 刷新间隔而保留原有组件。
- 新增 features 测试，`npm test` 纳入 schema 守卫。

## 0.1.0

- 首个可用版本：12 个 `data_*` 工具，侧栏「数据」面板，自包含 HTML 导出。
- 数据源：CSV / JSON 文件、只读 SQLite（`node:sqlite`）、HTTP GET JSON、带出处的 ingest 行。
- 查询结果持久化；KPI / 图表 / 数据故事必须引用存储的 query 或认证指标。
- 认证徽章、会话内刷新、版本快照与回滚到新版本。
