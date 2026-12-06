# 白板 Whiteboards

把对话里的计划变成一块**可继续编辑**的白板，而不是一段一次性文字。

## 能力

- **可视画布**：Web 左侧边栏的「白板」入口打开主栏画布，列即分组，拖拽换组/排序，点击改字，自动保存并生成版本。
- **一次建板**：`whiteboard_create` 接收标题、摘要、分组、便签、行动项、里程碑和初始连线，一次成型。
- **按主题归类**：`whiteboard_group_notes` 建组并批量归入；`whiteboard_move_notes` 调整组与顺序。
- **计划结构化**：`whiteboard_plan` 追加时间线（里程碑）或行动项（负责人 + 状态）。
- **关系表达**：`whiteboard_link_notes` 在卡片之间连线，端点可用 id 或唯一文字。
- **三种导出**：Markdown 文档、幻灯片大纲、自包含交互 HTML（可拖拽、可就地编辑、可下载 JSON）。
- **版本历史**：每次写入生成不可变快照 `v0001`、`v0002`…，`whiteboard_read` 返回历史记录。

## 数据位置

```
$DSH_HOME/dsh-whiteboards/
  boards/<boardId>/board.json
  boards/<boardId>/versions/v0001.json
  exports/<boardId>-v3.html
```

`DSH_WHITEBOARDS_DIR` 可覆盖根目录。写入按板串行，临时文件 + 原子改名，崩溃不会留下半块板。

## 工作方式

插件声明 `dsh.bundle`，patch 在 host 层插入一行 `whiteboards`，把十个工具注册进全局工具层（对所有 agent preset 可见）。同一包里还带一份 SKILL.md，profile 提供 skill 注册表时会在启动时注册为 `dsh-whiteboards`，用来指导模型何时建板、如何拆卡片。

## 边界

- 协作是**同一 profile 内的多次编辑 + 版本历史**，没有实时多人同步，也没有账号与权限。
- 导出的 HTML 在浏览器里的修改只写入该浏览器的 `localStorage`，不会回写服务器；要回写请用白板工具。
- 没有画布级自由绘图、图片附件或富文本；卡片是纯文本。
