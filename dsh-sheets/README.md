# dsh-sheets

## 简介

DeepSeek Harness 的电子表格插件：一句话生成多工作表表格，公式、格式、下拉、改动记录与版本回滚，导出 `.xlsx`（含批注与原生图表）/ CSV，并在左侧栏面板里直接编辑。和 `dsh-whiteboards` 属于同一体系。

## 兼容性

需要 DeepSeek Harness Desktop（已验证 Node `>=22`，见 `package.json` 的 `engines`）。客户端依赖 Web 侧栏与主栏布局（`@deepseek-ai/dsh-client-ui-sidebar`、`@deepseek-ai/dsh-client-ui-layout`），在当前 desktop / web profile 的会话窗口里使用。不是 Electron 内部 API 插件。

## 安装

在对话里让插件管理器安装（与 `dsh-whiteboards` 同一做法；当前会话若在 desktop profile 上，会链到该 profile）：

```text
plugin_manager → action: install_bundle
target: C:\Users\<你>\dsh-sheets
```

或在终端：

```sh
dsh plugin --profile desktop add C:\Users\<你>\dsh-sheets
```

如果还要在 web profile 里用同一套侧栏，再执行：

```sh
dsh plugin --profile web add C:\Users\<你>\dsh-sheets
```

若提示 `already-installed`，先卸再装：

```sh
dsh plugin --profile desktop remove dsh-sheets
dsh plugin --profile desktop add C:\Users\<你>\dsh-sheets
```

装好后**刷新页面**：左侧栏出现 **表格** 图标，点开即为主栏网格。

卸载：

```sh
dsh plugin --profile desktop remove dsh-sheets
```

## 快速开始

对模型说：

> 建一个「9 月活动预算」表：预算/实际/差额，差额用公式，合计用 SUM，状态列加下拉，最后导出 xlsx。

模型会调用 `sheets_create`，侧栏随即出现这张表。之后同一会话里继续说「把场地实际改成 8000」「回到第 1 版」即可。

## 配置

不需要额外配置文件。数据默认写在 `$DSH_HOME/dsh-sheets/`（Windows 上一般是 `C:\Users\<你>\.dsh\dsh-sheets`）。可用环境变量 `DSH_SHEETS_DIR` 覆盖根目录。

## 工具

| 工具 | 作用 |
| --- | --- |
| `sheets_create` | 建多工作表表格：数据、公式、格式、下拉 |
| `sheets_add_sheet` | 追加工作表 |
| `sheets_write` | 写值 / 写公式 / 清空，按区域或精确单元格 |
| `sheets_read` | 读计算后的表格 + 公式清单 + 下拉清单 |
| `sheets_format` | 加粗 / 斜体 / 对齐 / 底色 / 数字格式 |
| `sheets_validate` | 区域下拉选项 |
| `sheets_history` | 逐单元格改动历史 |
| `sheets_rollback` | 把某个历史版本恢复为新版本 |
| `sheets_export` | `.xlsx`（含批注、条件格式、原生图表）/ `.csv` / `.html` |
| `sheets_list` | 列出表格 |
| `sheets_import` | 导入 CSV / TSV / .xlsx（路径或粘贴文本） |
| `sheets_checkbox` | 复选框 |
| `sheets_comment` | 单元格批注 |
| `sheets_conditional_format` | 条件格式 |
| `sheets_chart` | 柱状 / 折线 / 饼图 |
| `sheets_sort` | 按列排序 |

## 可视面板

- 顶部：选择表格、版本、保存状态、刷新、`+ 工作表`、「回滚到版本…」。
- 公式栏：显示/编辑当前单元格的原始内容（`=SUM(...)` 或 `=预算!C4`），回车提交。
- 单元格：单击选中，双击弹窗编辑，支持下拉；保存后改动过的单元格高亮 6 秒。
- 自动保存：700ms 防抖，每保存一次生成一个新版本；模型改动约 3 秒内自动同步到面板。
- 拖选区域：底部状态栏显示求和/平均，并把选区记下来，对话里说“看看我选中的区域”即可读取（`sheets_read range=selection`）。
- 复选框点击切换；批注悬停显示；条件格式实时着色；图表显示在表格下方；「下载 CSV」按钮。

## 数据与权限

写入按文档串行，临时文件 + 原子改名。面板数据路由只接受 loopback（`127.0.0.1` / `localhost` / `::1`），没有 cookie 鉴权。DSH 若绑定到局域网地址，该路径也会对该网络可达。协作是同 profile 多次编辑 + 版本历史，没有实时多人同步，也没有把表格上传到外部服务。

## 测试

```sh
npm test        # schema 守卫 + smoke + formula + features + host-ui + client-slots
```

覆盖：公式求值、跨表引用、错误码、建表/写入/格式/下拉、改动记录与版本回滚、xlsx 包结构、CSV、面板路由、客户端槽位注册。

## 故障排除

- 刷新后左侧没有「表格」图标：确认 bundle 已 `application: applied`，并且装进了你正在用的 profile；客户端首次加载需要刷新。
- 公式格子显示 `#ERROR!` / `#REF!`：先 `sheets_read` 看公式原文；跨表名要与工作表标签一致，含空格时加单引号。
- 面板红字或保存失败：看报错是路由 404（bundle 未加载）还是 403（非本机 Host）。
- 装过旧版要更新源码：先 `remove_bundle`（或 `dsh plugin --profile <profile> remove dsh-sheets`），再对源码目录 `install_bundle`。
- 想撤销改动：用面板的「回滚到版本…」，或让模型调用 `sheets_rollback`。回滚会产生新版本，不会删除中间快照。

## 开发

源码是纯 ESM，无构建步骤、无第三方运行时依赖。入口：`index.js`（Host 工具 + 路由 + skill）、`client.js`（侧栏模块）。改完后跑 `npm test`。静态合规：

```sh
node /path/to/dsh-plugin-developer/scripts/check.mjs .
```

## 许可证

MIT。见 [LICENSE](./LICENSE)。
