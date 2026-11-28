# dsh-claude-plugins

> English: Three unofficial DeepSeek Harness (DSH) plugins — **Whiteboards**, **Sheets** and **Data** — inspired by Claude's workflow tools of the same names. Not affiliated with or endorsed by Anthropic.

三个 DeepSeek Harness（DSH）插件：**白板**、**表格**、**数据**。灵感来自 Claude 新推出的 Whiteboards / Sheets / Data 三个工作流工具，用 DSH 的插件机制做了功能相近的实现。

> ⚠️ 这是个人的非官方实现，**与 Anthropic 无任何关联**，也没有使用 Claude 的任何代码或素材。功能对照参考的是公开的官方介绍，只做到“相近”，并非逐项复刻（见各插件的“已知限制”）。

| 插件 | 版本 | 作用 | 工具数 |
| --- | --- | --- | --- |
| [`dsh-whiteboards`](./dsh-whiteboards) | 0.2.1 | 把口述的计划、头脑风暴、流程变成可编辑的无限画布白板 | 13 |
| [`dsh-sheets`](./dsh-sheets) | 0.2.1 | 对话里创建和修改电子表格，Excel 兼容公式，导出 xlsx | 16 |
| [`dsh-data`](./dsh-data) | 0.2.1 | 连接数据源，生成带“可追溯查询”和认证徽章的仪表盘与数据故事 | 13 |

每个插件都会：注册一组模型可调用的工具、在 Web/桌面端左侧栏增加一个面板，并自带一个 skill 告诉模型什么时候用。三者共用同一套约定：数据存本地 `$DSH_HOME/<插件名>/`，每次写入都有不可变的版本快照，可回滚（回滚本身也是一个新版本）。

## 界面与产物预览

| `dsh-whiteboards` · 无限画布白板（13 工具） | `dsh-sheets` · 电子表格与图表（16 工具） |
| :---: | :---: |
| ![白板画布预览](./docs/screenshots/01-whiteboards.png) | ![表格公式与图表预览](./docs/screenshots/02-sheets.png) |

| `dsh-data` · 可追溯 SQL 查询与认证指标看板（13 工具） |
| :---: |
| ![数据看板与 SQL 溯源预览](./docs/screenshots/03-data-dashboard.png) |

## 功能

### dsh-whiteboards（白板）
- **画布视图**：自由摆放、拖动、框选、双击改字、箭头连线（单向/双向/无箭头）、形状（矩形/椭圆/菱形/数据库/纯文字）、填充色、缩放、Delete 删除；分组显示为带色区域；保留旧的按列“看板”视图。
- **自动排版**：流程（跟着箭头从左到右）、时间线、网格、按分组分列。
- **和对话联动**：在画布上框选一块，对话里说“看这一块”，模型只读选中的卡片；模型改板后，打开着的面板几秒内自动同步。
- **版本**：历史版本下拉，一键恢复。
- **导出**：Markdown、幻灯片大纲、SVG、PNG（面板内），以及**离线自包含 HTML**（画布 + 看板两个视图，可缩放平移、拖动、编辑）。

### dsh-sheets（表格）
- **公式**：Excel 语法 + 110 个同名函数（IF/IFS、SUMIF(S)、VLOOKUP/XLOOKUP/INDEX/MATCH、文本、日期等），跨表引用。
- **格式与数据**：样式、下拉、复选框、批注、条件格式、柱/折/饼图、排序、CSV/TSV/xlsx 导入。
- **面板**：直接编辑、拖选区域并把“选区”同步给对话（`range: "selection"`）、模型改动 3 秒内同步、版本回滚、逐单元格改动记录。
- **导出**：`.xlsx`（保留公式、样式、下拉、条件格式、**批注**和**原生图表**）、CSV、自包含 HTML。

### dsh-data（数据）
- **数据源**：CSV、JSON、只读 SQLite、HTTP GET JSON、对话里 ingest 的行。
- **可追溯**：每个指标卡/图表/表格都带“查看查询”（SQL 风格文本）；数据故事里的数字必须通过 `{{metric:…}}` 等令牌绑定查询，裸数字会被拒绝。
- **认证指标**：定义 → 审核 → 认证；改了口径自动撤销认证，仪表盘实时显示“未认证”。
- **刷新**：手动刷新或 `refreshMinutes` 自动刷新，**只有数据真的变了才生成新版本**。
- **主题**：light / dark / ocean / sunset。
- **导出**：自包含 HTML 报告，或**滚动数据故事**（每段文字对应右侧固定的一张图）。

## 工具清单

**dsh-whiteboards**：`whiteboard_create` · `whiteboard_add_notes` · `whiteboard_update_note` · `whiteboard_move_notes` · `whiteboard_group_notes` · `whiteboard_link_notes` · `whiteboard_plan` · `whiteboard_read` · `whiteboard_export` · `whiteboard_list` · `whiteboard_delete` · `whiteboard_rollback` · `whiteboard_arrange`

**dsh-sheets**：`sheets_create` · `sheets_add_sheet` · `sheets_write` · `sheets_read` · `sheets_format` · `sheets_validate` · `sheets_history` · `sheets_rollback` · `sheets_export` · `sheets_list` · `sheets_import` · `sheets_checkbox` · `sheets_comment` · `sheets_conditional_format` · `sheets_chart` · `sheets_sort`

**dsh-data**：`data_source_add` · `data_source_list` · `data_query` · `data_metric_define` · `data_metric_certify` · `data_metric_update` · `data_dashboard_create` · `data_dashboard_update` · `data_dashboard_read` · `data_dashboard_refresh` · `data_dashboard_rollback` · `data_dashboard_list` · `data_export`

## 安装

需要 DSH（DeepSeek Harness）和 Node ≥ 22.5（`dsh-data` 的 SQLite 用到 `node:sqlite`）。

```sh
git clone https://github.com/xsnj-9527/dsh-claude-plugins.git
cd dsh-claude-plugins

# 桌面端 profile（把 <dir> 换成本机绝对路径）
dsh plugin --profile desktop add <dir>/dsh-whiteboards
dsh plugin --profile desktop add <dir>/dsh-sheets
dsh plugin --profile desktop add <dir>/dsh-data

# 只在 web profile 用的话
dsh plugin --profile web add <dir>/dsh-whiteboards
```

- 安装后**重启 DSH 或刷新页面**，左侧栏会出现“白板 / 表格 / 数据”三个入口。
- 这些插件目录是以链接（junction/symlink）方式安装的，之后直接在源码目录里改代码即可，重启后生效；不要把 `node_modules` 或 pnpm 的链接手动改动。
- 如果 `dsh plugin` 报找不到 `pnpm`：把 pnpm 所在目录加入用户 `PATH`（Windows 例如 `%LOCALAPPDATA%\dsh-shims\pnpm.cmd` 所在目录），**新开一个终端**再执行。
- 数据默认写在 `$DSH_HOME/<插件名>/`（Windows 一般是 `C:\Users\<你>\.dsh\<插件名>`），可用 `DSH_WHITEBOARDS_DIR`、`DSH_SHEETS_DIR`、`DSH_DATA_DIR` 覆盖。

## 开发与测试

三个插件互相独立、**没有第三方运行时依赖**，在各自目录里：

```sh
cd dsh-sheets && npm test
```

测试包含：工具 JSON schema 守卫（DSH 对工具 schema 要求严格：`required` 里的每个名字都必须出现在 `properties` 中，否则整个插件会被静默跳过）、端到端 smoke、功能测试、面板路由和客户端槽位注册。

## 已知限制

- 没有多人实时协作（光标、跟随），也不能发送到 Miro / Lucid / Airtable 等第三方工具。
- 没有带旁白的视频、没有数据仓库连接器（Snowflake / BigQuery 等）；表格不支持透视表和宏；不能直接导入 Google Sheets（请先下载成 xlsx/csv）。
- 面板不能往对话框里直接塞文字，联动靠“框选/选区 + 模型读取”。
- xlsx 导出的批注和图表用 openpyxl 与 LibreOffice 验证过，未在 Microsoft Excel 里逐版本验证。

## 许可证

[MIT](./LICENSE) © 2026 Church Zheng
