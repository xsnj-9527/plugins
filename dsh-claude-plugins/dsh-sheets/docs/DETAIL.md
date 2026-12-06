# 表格 Sheets

一句话生成多工作表表格，之后在侧栏面板里继续改。

## 能力

- **一句话建表**：`sheets_create` 接收多张工作表、按行铺开的数据、公式、格式和下拉选项，一次成型。
- **公式**：`+ - * / ^`、括号、`A1` 引用、`B2:B9` 区域、跨表 `预算!C4` 或 `'Sheet Name'!A1`，以及 `SUM` / `AVERAGE` / `COUNT` / `MIN` / `MAX`；错误（`#DIV/0!`、`#CYCLE!`、`#VALUE!`、`#REF!`）原样展示。
- **格式**：加粗、斜体、对齐、底色、前景色、数字格式（number / currency / percent）。
- **下拉菜单**：给单元格区域挂选项列表，面板里变成下拉框，导出时写进 xlsx 数据校验。
- **改动记录**：每次写入产生逐单元格 diff（旧值 → 新值），`sheets_history` 可查；每次保存同时是一个不可变版本。`sheets_rollback` 或面板里的「回滚到版本…」会把旧快照恢复成**新版本**。
- **导出**：`.xlsx`（多工作表、公式与缓存值、样式、下拉）或 `.csv`（单表）。
- **可视面板**：Web 左侧边栏「表格」入口，多工作表标签、公式栏、双击编辑、改动高亮、自动保存、版本回滚。

## 数据位置

```
$DSH_HOME/dsh-sheets/
  sheets/<sheetDocId>/sheet.json
  sheets/<sheetDocId>/versions/v0003.json
  exports/<sheetDocId>-v3.xlsx
```

`DSH_SHEETS_DIR` 可覆盖根目录。写入按文档串行，临时文件 + 原子改名。

## 工作方式

- Host 半注册 10 个 `sheets_*` 工具、一个 loopback 数据路由（`/plugins/dsh-sheets/state`，含 rollback）和内置 skill。
- 面板通过该路由读写同一份文档；Host 负责公式求值，浏览器只渲染结果，避免两套引擎算出不同数字。
- xlsx 由内置的最小 OOXML 写出器生成（store 法 ZIP，无第三方依赖）。

## 边界

- 公式覆盖上述函数、四则运算和同工作簿内的跨表引用；没有日期函数、条件格式、透视表，也不能引用另一个工作簿。
- 面板最多渲染前 60 行（数据与导出不受此限制）。
- 数据路由是 loopback 本地便利接口，不做 cookie 鉴权；DSH 若绑定到局域网地址，该路径也会对该网络可达。
- 协作 = 同 profile 多次编辑 + 版本历史，没有实时多人同步。
