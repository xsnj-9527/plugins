# Changelog

## 0.2.1

- xlsx 导出写入单元格批注（`xl/commentsN.xml` + 旧版 VML 绘图，Excel 显示批注角标与悬停文字）和原生 DrawingML 图表（柱/折/饼，序列与分类引用表格区域，附缓存值，排在数据右侧）。
- 用 openpyxl 与 LibreOffice 验证：批注与图表都能读回，LibreOffice 能打开并渲染图表。新增包结构测试。

## 0.2.0

- 公式引擎重写：Excel 语法（比较、`&`、`%`、字符串、布尔）+ 110 个 Excel 同名函数（IF/IFS/IFERROR、SUMIF(S)/COUNTIF(S)/AVERAGEIF(S)、VLOOKUP/XLOOKUP/INDEX/MATCH、文本、日期等），IF/IFERROR 惰性求值；xlsx 导出自动加 `_xlfn.` 前缀。
- 新工具：`sheets_import`（CSV/TSV/xlsx）、`sheets_checkbox`、`sheets_comment`、`sheets_conditional_format`、`sheets_chart`、`sheets_sort`；`sheets_export` 增加 `html`；`sheets_read` 支持 `range: "selection"`。
- 面板：复选框、批注标记、条件格式着色、柱/折/饼图、拖选区域 + 状态栏统计、模型改动 3 秒内自动同步、下载 CSV、可显示超过 60 行。
- `sheets_write` 写值时保留单元格原有样式/下拉/批注/复选框；上限提高到 1000 行 / 30000 单元格。
- 新增 schema 守卫测试（所有工具 required ⊂ properties）与 features 测试。

## 0.1.0

- 首个可用版本：9 个读写工具之外增加 `sheets_rollback`，侧栏「表格」面板支持编辑、高亮与版本回滚。
- 公式引擎支持 SUM / AVERAGE / COUNT / MIN / MAX、四则运算、单元格与区域引用，以及同工作簿跨表引用（`预算!C4`）。
- 无第三方依赖的 `.xlsx` / CSV 导出；数据与版本快照落在 `$DSH_HOME/dsh-sheets`。
