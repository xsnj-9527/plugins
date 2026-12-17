# Changelog

## 0.2.1 — 2026-12-17

- **DSH 右侧可调分栏**：画布改为 DSH `0.3.x` 原生右侧栏标签；左侧栏入口打开后保留对话主区，画布出现在右侧，支持原生分隔条拖动调宽并保留宽度偏好；`open_design` 会自动在右侧打开或刷新画布。
- **窄栏布局适配**：右侧栏宽度小于 900px 时，画布内部的调节 / 批注面板默认收起，点「面板」时浮层展开，避免压缩画布预览。
- **DSH 兼容性声明**：新增 `engines.dsh: ^0.3.0-rc.2`，并更新 README 与内置技能中的 DSH 安装、使用和排障说明。

## 0.2.0 — 2026-12-17

- **品牌更名**：正式采用英文名 **Infinite Canvas**（标识与目录保持 `infinite-canvas`）。
- **跨 Agent 普适架构**：
  - 保留 Antigravity / Cursor 等宿主的 MCP Apps（`ui://infinite-canvas/app.html`）原生渲染。
  - 新增按需回环 HTTP + SSE 预览服务（`server/http-api.mjs`）：OpenCode、Claude Code CLI、Codex 等不支持 MCP Apps 的宿主调用 `open_design` 时自动返回本地预览 URL 并支持热刷新；新增 `infinite-canvas preview [dir]` 独立命令行预览模式。
  - 新增原生 DeepSeek Harness（DSH）插件适配（`cordis.patch.yml`、`dsh/index.js`、`dsh/client.js`）：在 DSH Web / Desktop 提供左侧栏原生面板，在 TUI / Headless 自动降级为回环预览 URL，并自动注册内置 skill。
  - 新增 `.claude-plugin/plugin.json` 与 `.mcp.json`（符合 monorepo 双清单规范），补齐 MIT `LICENSE`。
  - 新增 `read_feedback` 工具与前端双模式通信桥（`app/bridge.js`）：不支持 `app.sendMessage` 的宿主在侧边栏点击「提交并复制」可同步暂存到服务端队列并复制到剪贴板，全宿主闭环可用。
- **无生图模型的代码绘图一等公民支持**：
  - `skills/infinite-canvas/SKILL.md` 新增按宿主能力分级的视觉资产规范（SVG CSS 变量绑定 + 程序化 Canvas DPR 缩放与 `infinite-canvas:tweaks` 重绘钩子）。
  - `app/tweaks.js` 派发 `infinite-canvas:tweaks` 自定义事件。
  - `app/comment.js` 将整块 `<svg>`、`<canvas>`、`[data-visual]`、`[role="img"]` 规整为单一可选视觉对象并在批注中标注载体类型（`svg` / `canvas` / `img` / `css`）。
  - 新增零位图代码绘图示例 `examples/code-art-editorial/`。

## 0.1.0 — 2026-12-17

- 初版发布：面向 Antigravity 的 MCP App 交互画布（`open_design` / `app_load_project` / `app_save_tweaks`）、三种视口切换、实时 Tweaks 与侧边栏多区域批注。
