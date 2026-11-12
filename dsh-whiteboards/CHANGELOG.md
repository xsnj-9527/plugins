# Changelog

## 0.2.1

- HTML 导出重写：离线单文件，默认画布视图（形状、填充色、坐标、分组区域、单向/双向/无箭头连线），滚轮缩放、拖动平移、拖卡片、双击改字、Delete、自动排版、导出 SVG/PNG；保留按列“看板”作为第二个标签。渲染代码与面板 / SVG 导出共用同一份 `lib/geometry.js`。
- 修复模板替换对卡片文字里 `$&`、`$'` 的误处理。

## 0.2.0

- 无限画布视图（默认）：自由摆放、拖动、框选、双击改字、箭头连线（单向/双向/无箭头）、形状（矩形/椭圆/菱形/数据库/纯文字）、填充色、缩放、Delete 删除；分组成为带色区域。旧“看板”按列视图保留为标签页。
- 画布框选同步给对话：`whiteboard_read region=selection` 只读用户框选的卡片。
- 新工具：`whiteboard_delete`、`whiteboard_rollback`、`whiteboard_arrange`（flow / timeline / grid / columns）；`whiteboard_export` 增加 `svg`；卡片/连线新增 `shape` / `fill` / `x` / `y` / `arrow` 字段。
- 面板：历史版本下拉恢复、助手改板后自动同步、导出 SVG / PNG。
- 新增 schema 守卫（required ⊂ properties）与 features 测试；旧白板文件无需迁移。

## 0.1.0

- 首个可用版本：建板、便签/行动项/里程碑、分组、连线、时间线、版本历史，导出 Markdown / 大纲 / HTML，侧栏看板面板。
