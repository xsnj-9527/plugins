# dsh-whiteboards

DeepSeek Harness 的白板插件：把口头计划、头脑风暴、复盘变成可交互白板，并导出 Markdown / 幻灯片大纲 / 自包含 HTML（画布，可缩放平移）/ SVG。

## 安装

本地目录安装（开发时）：

```sh
dsh plugin --profile web add /absolute/path/to/dsh-whiteboards
```

或在 DSH 对话里让插件管理器安装：`plugin_manager` → `install_bundle`，`target` 传本目录绝对路径。安装后重启 `dsh web`；如果 HMR 已把新 bundle 激活，直接在**插件**面板确认 `Whiteboards` 行。

卸载：

```sh
dsh plugin --profile web remove dsh-whiteboards
```

## 可视版（左侧边栏）

安装后刷新一次页面，Web 左侧边栏出现 **白板** 图标，点开即为主栏白板画布：

- **画布**视图（默认）：卡片按坐标自由摆放，拖动、空白处拖拽框选、双击就地改字、“连线”按钮建箭头、形状（矩形/椭圆/菱形/数据库/纯文字）与填充色、缩放、Delete 删除；分组显示为带色区域；
- **看板**视图：保留旧的按分组分列、拖拽换组；
- 框选的区域会同步给对话：说“看这一块”，助手用 `whiteboard_read region=selection` 只读那几张卡；
- 助手用工具改板时，打开着的面板每 4 秒自动同步（有未保存编辑时不覆盖）；
- 顶部“历史版本”下拉可恢复任一版本（恢复也是一个新版本，可再撤销）；
- 工具栏导出 SVG / PNG；
- 任何修改 700ms 防抖后自动保存，**每次保存生成一个新版本**。

画布通过 Host 的 Fetch 路由读写数据：`GET /plugins/dsh-whiteboards/state/boards`、`GET|POST …/board`、`POST …/rollback`、`POST …/selection`。

## 工具

| 工具 | 作用 |
| --- | --- |
| `whiteboard_create` | 建板：标题、分组、便签、行动项、里程碑、连线 |
| `whiteboard_add_notes` | 追加卡片，按组标题归类 |
| `whiteboard_update_note` | 改卡片文字 / 负责人 / 状态 / 时间 / 分组 |
| `whiteboard_move_notes` | 换组、组内排序、钉坐标 |
| `whiteboard_group_notes` | 建主题组并批量归入 |
| `whiteboard_link_notes` | 卡片间连线 |
| `whiteboard_plan` | 追加时间线或行动项 |
| `whiteboard_read` | 读成 Markdown + 版本历史；`region=selection` 只读画布上框选的卡片 |
| `whiteboard_export` | `markdown` / `outline` / `html` / `svg` |
| `whiteboard_delete` | 删除卡片 / 箭头 / 分组 |
| `whiteboard_rollback` | 恢复历史版本（作为新版本） |
| `whiteboard_arrange` | 自动排版：flow / timeline / grid / columns |
| `whiteboard_list` | 列出白板 |

## 测试

```sh
npm test   # schema 守卫 + smoke + features + 面板路由 + 客户端槽位
```

在临时目录里跑完整链路：建板 → 追加 → 改 → 移动 → 分组 → 连线 → 时间线/行动项 → 读 → 三种导出 → 版本历史，断言文件与输出结构。

手工验收（装好后在 DSH 里说）：

> 用白板整理一个「两周内上线插件市场」的计划，按主题分组，标出负责人和里程碑，最后导出交互 HTML。

## 数据

`$DSH_HOME/dsh-whiteboards/`（可用 `DSH_WHITEBOARDS_DIR` 覆盖），每次写入追加 `versions/vNNNN.json`。

## 许可

MIT
