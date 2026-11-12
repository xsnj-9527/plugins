---
name: dsh-sheets
description: 创建和维护电子表格：多工作表、100+ 个 Excel 兼容函数、格式与条件格式、下拉/复选框/批注、图表、CSV/xlsx 导入、逐单元格改动记录、版本回滚，导出 .xlsx / CSV / HTML。用户要「表格 / 预算表 / 活动追踪表 / 招聘进度表 / 排期 / 名单 / 统计」时使用。
---

# DSH Sheets

表格不是 Markdown 表格的替代品，而是**活的工作簿**：公式会重算、改动有记录、后续对话能继续改同一份。

## 什么时候用

- 用户要追踪、统计、排期、算账：预算、花销、活动报名、招聘进度、内容日历、库存、成绩。
- 用户给了多行数据，并要求「加一列算总价 / 汇总 / 按状态筛选」。
- 用户要把已有表格继续改（第 2 轮、第 3 轮对话），而不是重新生成一份。

只是列一个 3 行的小清单、或纯文字说明时，用 Markdown 即可，不必建表。

## 工具

| 工具 | 用途 |
| --- | --- |
| `sheets_create` | 一次建好：多工作表、初始数据、公式、格式、下拉选项 |
| `sheets_add_sheet` | 追加工作表 |
| `sheets_write` | 写局部：`values`（按行从 A1 或指定 ref 铺开）或 `cells`（精确引用）；`null` 清空 |
| `sheets_read` | 读回**计算后**的表格 + 公式清单 + 下拉清单；改之前先读 |
| `sheets_format` | 加粗、斜体、对齐、底色、数字格式（number/currency/percent） |
| `sheets_validate` | 给一段区域加下拉选项 |
| `sheets_history` | 查看逐单元格改动（旧值 → 新值） |
| `sheets_rollback` | 把某个历史版本恢复为新版本（当前内容仍留在历史里） |
| `sheets_export` | 导出 `.xlsx`（全部工作表）或 `.csv`（单个工作表） |
| `sheets_list` | 列出本 profile 的表格 |
| `sheets_import` | 导入 CSV / TSV / .xlsx（文件路径或粘贴文本）；可加进已有工作簿。Google 表格请先下载为 xlsx/csv |
| `sheets_checkbox` | 把区域变成复选框（值 TRUE/FALSE，公式里可直接 `IF(B2,…)` / `COUNTIF(B:B,TRUE)`） |
| `sheets_comment` | 单元格批注（悬停显示；`sheets_read` 会读回） |
| `sheets_conditional_format` | 条件格式：大于/小于/介于/包含/为空 → 底色/字色/加粗；导出 xlsx 时保留 |
| `sheets_chart` | 柱状 / 折线 / 饼图：区域首行为系列名、首列为类别；面板和 HTML 导出里显示 |
| `sheets_sort` | 按某列排序一块区域（区域内不能有公式） |

## 一次建表的写法

```
sheets_create({
  title: "9 月活动预算",
  sheets: [
    { name: "预算", columns: 6, rows: 30,
      values: [
        ["项目", "类别", "预算", "实际", "差额", "状态"],
        ["场地", "固定", "8000", "7600", "=C2-D2", "已付"],
        ["物料", "变动", "3000", "3250", "=C3-D3", "待付"],
        ["合计", "", "=SUM(C2:C3)", "=SUM(D2:D3)", "=SUM(E2:E3)", ""]
      ]
    },
    { name: "汇总", values: [["指标", "数值"], ["预算合计", "=预算!C4"]] }
  ]
})
```

- `values` 从 `startRef`（默认 A1）按行铺开；字符串以 `=` 开头即公式。
- 数字写成字符串也可以，公式会按数值解析；不要写货币符号或千分位逗号。
- 表头用合适的列数；默认 6 列 × 30 行，不够就显式给 `columns` / `rows`。

## 公式规则（必须遵守）

支持：`+ - * / ^ & %`、比较（`= <> < > <= >=`）、字符串 `"…"`、`TRUE/FALSE`、括号、单元格引用（`B2`）、区域（`B2:B9`），以及 100+ 个 Excel 同名函数：

- 汇总：`SUM AVERAGE COUNT COUNTA COUNTBLANK MIN MAX PRODUCT MEDIAN MODE STDEV(.S/.P) VAR(.S/.P) LARGE SMALL RANK SUMPRODUCT`
- 条件汇总：`SUMIF SUMIFS COUNTIF COUNTIFS AVERAGEIF AVERAGEIFS MAXIFS MINIFS`（条件支持 `">5"`、`"<>x"`、通配符 `*` `?`）
- 数学：`ABS ROUND ROUNDUP ROUNDDOWN TRUNC INT MOD POWER SQRT EXP LN LOG LOG10 SIGN CEILING FLOOR EVEN ODD PI`
- 逻辑：`IF IFS IFERROR IFNA SWITCH CHOOSE AND OR NOT XOR ISBLANK ISNUMBER ISTEXT ISERROR ISNA ISEVEN ISODD`
- 文本：`CONCAT CONCATENATE TEXTJOIN LEN LEFT RIGHT MID UPPER LOWER PROPER TRIM SUBSTITUTE REPLACE FIND SEARCH REPT EXACT TEXT VALUE`
- 查找：`VLOOKUP HLOOKUP XLOOKUP INDEX MATCH ROWS COLUMNS`
- 日期（Excel 序列号；单元格里写 `2026-01-15` 文本也能被日期函数识别）：`TODAY NOW DATE DATEVALUE YEAR MONTH DAY WEEKDAY DAYS EDATE EOMONTH DATEDIF`；日期格式用 `format: "date"` 显示成 2026-01-15
- 不支持的函数得到 `#NAME?`，**不要**假装算出了数字；数组公式、`OFFSET`、`INDIRECT`、整列引用（`A:A`）不支持，请写明区域如 `B2:B100`。

- **引用当前工作表**：直接 `B2`。**跨表**：`预算!C4`，工作表名含空格或特殊字符时用引号：`'Q1 Budget'!B1`。跨表区域写 `预算!C2:C3`（两端必须是同一张表）。未知表名得到 `#REF!`。
- 区域只能作为函数参数；`=B2:B9` 本身不是值。`IF` / `IFERROR` 是惰性求值，未选中的分支不会报错。
- 空单元格在聚合里被忽略；`AVERAGE` 只除有数字的单元格。
- 除零得到 `#DIV/0!`，循环引用得到 `#CYCLE!`，文本参与算术得到 `#VALUE!`——这些会**原样显示**，不要猜数。
- 新增行时，**先写值，再改公式的区域上界**；`SUM(C2:C3)` 插一行不会自动扩展。
- 改公式前先 `sheets_read`，看现有公式的实际引用范围。

## 格式与下拉

- 表头：`sheets_format({ range: "A1:F1", style: { bold: true, bg: "#eef2ff" } })`。
- 金额列：`{ format: "currency" }`；百分比 `{ format: "percent" }`（值按 0.15 存就是 15%）。
- 状态列：`sheets_validate({ range: "F2:F3", options: ["待付", "已付", "取消"] })`。
- 清空格式用 `style: null`；清空下拉用 `options: []`。

## 交互能力（对标 Claude Sheets）

- **复选框 / 批注 / 条件格式 / 图表**：任务追踪表用 `sheets_checkbox` + `COUNTIF`；预算超支用 `sheets_conditional_format`（如 `gt` 预算）；趋势用 `sheets_chart`。`sheets_write` 写值时会**保留**单元格原有样式、下拉、批注和复选框。
- **“问选中的区域”**：用户在面板里拖选一块单元格后，说「看看我选中的区域」→ `sheets_read({ range: "selection" })` 读回他选中的那块（含计算值）；不要让用户再手打区域。
- **导入**：用户给 CSV / xlsx 路径或粘贴数据 → `sheets_import`（带 `sheetDocId` 则加进已有工作簿）；导入后再用公式、格式补全。表格不能实时拉取连接器数据，要最新数据请重新导入。
- **面板实时同步**：模型改完，面板约 3 秒内自动刷新并高亮被改的格子；用户在面板改完 0.7 秒自动保存并生成新版本。
- **导出**：`xlsx`（保留公式、样式、下拉、条件格式、**批注**（Excel 里显示红色角标和悬停文字）和**原生图表**（柱/折/饼，引用表格区域，放在数据右侧，Excel 里可继续编辑））、`csv`、`html`（自包含，含图表、条件格式、复选框，适合分享/打印）。

## 改动与协作

- 每次写入都会产生一条**逐单元格记录**（旧值 → 新值），`sheets_history` 可查；每次保存同时是一个版本快照。
- 用户说「你刚才改了什么」时，用 `sheets_history` 回答，不要凭记忆复述。
- 同一份 `sheetDocId` 贯穿整个会话；**不要为了修改而重新建表**。
- 面板和模型改的是同一份数据：用户在右侧格子改完，你下次 `sheets_read` 会看到。
- 用户说「回到上一版 / 撤销刚才那批改动」时，用 `sheets_rollback` 指定版本号；恢复结果会变成一个**新版本**，不会丢掉中间历史。

## 交付

- 要文件：`sheets_export({ format: "xlsx" })`，把返回的绝对路径给用户；CSV 需指定 `sheet`。
- 要解释：`sheets_read` 就是一份可读的 Markdown 表；直接引用关键数字，而不是把整张表粘贴十遍。

## 常见错误

- 公式里写 `=SUM(C2:C3)` 却在 C2、C3 里放 "8,000" 这种带逗号的文本 → `#VALUE!`。
- 汇总行公式区域漏掉自己插入的行 → 总额少算。
- 对含公式的区域做 `sheets_sort` 会被拒绝：先排值，再写公式。
- 把状态列的自由文本和下拉选项混用 → 面板里显示但选项对不上，导出后校验失效。
- 用户只要求「看一眼表」却重新 create → 出现重复工作簿，后续改动分裂。
- 跨表公式写成 `预算!C4` 却把工作表名写错 → `#REF!`；名字里有空格必须加单引号。
