# Infinite Canvas

> Cross-agent interactive design workbench for **Antigravity**, **DeepSeek Harness (DSH)**, **OpenCode**, **Claude Code**, **Cursor**, **Codex**, and any standard MCP client — zero external model APIs, zero runtime dependencies, first-class LLM code-drawn visuals.

## 简介（Overview）

**Infinite Canvas**（标识 `infinite-canvas`）是一个运行在当前对话 Agent 身边的交互式界面设计画布：

- **无限画布与多视口**：多屏幕横向排布，支持普通滚轮平移、`Ctrl + 滚轮` 光标中心缩放（10%–200%）、空格/中键拖拽与 `适应 / 50% / 100%` 快捷缩放；随时切换 `网页（1440×900）`、`应用（1280×800）`、`移动端（390×844）` 检查响应式。
- **实时 Tweaks 面板**：按 `design.json` 自动渲染滑块（`range`）、取色器（`color`）、色样/下拉（`select`）与开关（`toggle`），实时注入 CSS 变量与 `<html>` 属性，并向画板派发 `infinite-canvas:tweaks` 事件；点击「保存」仅原子写回 `design.json`，不改动 HTML。
- **DSH 右侧可调分栏**：在 DeepSeek Harness Web / Desktop 中，左侧栏点击 Infinite Canvas 会在对话右侧打开可调宽度的原生右侧栏标签，不再替换对话主区；拖动中间分隔条即可调整两侧宽度，宽度由 DSH 记住。右侧栏较窄时，画布内部的调节 / 批注面板默认收起，点「面板」以浮层展开，避免挤占预览。
- **单选 / 多区域侧边栏批注**：点选画布上的图片、代码绘图形（整块 `<svg>` / `<canvas>` / `[data-visual]`）、标题、段落或按钮，自动标注 `1 / 2 / 3` 编号框并列出批注卡。支持 `sendMessage` 的宿主（Antigravity）一键直发对话；其他宿主（DSH / OpenCode / Claude Code CLI / Codex / 独立浏览器）一键**暂存到服务端并复制到剪贴板**，既可直接粘贴回对话，也可由 Agent 调 `read_feedback` 一次取回。
- **无生图模型的一等代码绘图支持**：针对未接入生图模型的 Agent，工作流规范与前端选区器均原生支持 LLM 手工 `<svg>`（绑定 CSS 变量随 Tweaks 变色）与程序化 `<canvas>`（监听 `infinite-canvas:tweaks` 实时重绘），详见 [examples/code-art-editorial/](./examples/code-art-editorial/)。
- **三插件职责隔离**：个人品味层归 `taste-atlas`，视觉主题执行归 `ui-studio`，交互预览与批注迭代归 `infinite-canvas`，绝不跨层复制主题或风格卡；未装 `ui-studio` 时也可独立使用。

## 兼容性（Compatibility）

运行环境要求：**Node.js ≥ 20**（预构建产物 `dist/app.html` 与 `dist/server.mjs` 已随仓库提供，运行期零第三方 npm 依赖）。

| 宿主 / 平台 | 接入方式 | 画布承载形态 | 批注回流方式 | 本轮实测状态 |
|---|---|---|---|---|
| **Antigravity** | `.antigravity-plugin/` + `mcp_config.json` + `skills/` | 原生侧边面板（MCP Apps `ui://`） | `app.sendMessage` 一键直发对话 | 已验证（v0.1/v0.2 MCP 协议测试） |
| **DeepSeek Harness (DSH)** `0.3.x`（`engines.dsh: ^0.3.0-rc.2`） | 原生 `dsh.bundle` + `dsh.client`（右侧栏 Tab；或 `@deepseek-ai/dsh-mcp-client`） | Web/Desktop 原生右侧栏分栏（对话保留、可拖动调宽）；TUI/Headless 自动回环预览 URL | 暂存服务端 + 复制剪贴板 + `read_feedback` | 已验证（DSH Desktop `0.3.0-rc.2` 分栏 / 拖拽 / 调参 / 批注回流实测 + 隔离 Web 冷启动，2026-12-17） |
| **OpenCode** `≥ 2.0` | MCP stdio（`opencode mcp add`）+ `.agents/skills/` | 自动启动 `127.0.0.1` 回环预览页（SSE 热刷新） | 暂存服务端 + 复制剪贴板 + `read_feedback` | 已验证（`opencode v2.0.22` CLI 命令核验 + MCP stdio/HTTP+SSE 端到端实测） |
| **Claude Code** | `.claude-plugin/` + `.mcp.json` + `skills/` | GUI 支持 MCP Apps 时内嵌；CLI 自动回环预览页 | 按宿主能力自动切换直发或暂存复制 | 清单与 MCP 协议已验证；本机未安装 `claude` CLI，未实机启动 |
| **Cursor / Codex / 其他 MCP 客户端** | 标准 stdio MCP + `SKILL.md` | 支持 `ui://` 则内嵌，否则自动回环预览页 | 按宿主能力自动切换直发或暂存复制 | 协议层已验证；未实机启动 |

## 安装与卸载（Install & Uninstall）

先克隆仓库（或下载发布包），以下 `<dir>` 均表示 `infinite-canvas` 目录的绝对路径：

### 1. DeepSeek Harness（DSH）— 原生右侧可调分栏插件

```sh
# 安装到桌面端或 Web profile（需要 Node >= 20）
dsh plugin --profile desktop add <dir>
# 或仅安装到 web / tui profile
dsh plugin --profile web add <dir>

# 卸载
dsh plugin --profile desktop remove infinite-canvas
```

安装完成后重启 DSH 或刷新页面，左侧栏会出现 **Infinite Canvas** 图标；点击后在对话右侧打开画布并保留对话，拖动中间分隔线可调整宽度，关闭后 Agent 调用 `open_design` 会自动在右侧再次打开。内置工具 `open_design` / `read_feedback` 与技能自动生效。若偏好以标准 MCP 方式接入 DSH，也可在 `cordis.patch.yml` 中用 `@deepseek-ai/dsh-mcp-client` 指向 `node <dir>/dist/server.mjs`。

### 2. OpenCode

```sh
# 1) 注册全局或项目级 MCP Server
opencode mcp add --global infinite-canvas -- node <dir>/dist/server.mjs

# 2) 让 OpenCode 发现工作流技能（放入 ~/.agents/skills/ 或项目 .agents/skills/）
# macOS / Linux: ln -s <dir>/skills/infinite-canvas ~/.agents/skills/infinite-canvas
# Windows PowerShell: Copy-Item -Recurse "<dir>\skills\infinite-canvas" "$HOME\.agents\skills\infinite-canvas"
```

卸载：从 `opencode.jsonc` 移除 `infinite-canvas` MCP 配置并删除对应 skill 目录。

### 3. Antigravity

```sh
# 方式一：通过 CLI 安装
agy plugin install <dir>

# 方式二（Windows 源码同步脚本：Antigravity 扫描器会跳过目录联接 Junction，请使用普通目录复制）
npm run sync
```

卸载：在 Plugins Manager 禁用或移除 `infinite-canvas` 插件目录。

### 4. Claude Code / Cursor / Codex / 通用 MCP 客户端

- **Claude Code**：`claude --plugin-dir <dir>`（自动读取 `.claude-plugin/plugin.json`、`.mcp.json` 与 `skills/`）。
- **任意 MCP 客户端**：将 MCP Server 指向 `node <dir>/dist/server.mjs`，并将 `skills/infinite-canvas/` 放入客户端的 skills 发现目录：

```json
{
  "mcpServers": {
    "infinite-canvas": {
      "command": "node",
      "args": ["<dir>/dist/server.mjs"]
    }
  }
}
```

## 快速上手（Quick Start）

1. **在对话中直接驱动**：告诉 Agent「用 Infinite Canvas 做一个编辑风订阅仪表盘」或「用代码绘制插画做一个专题页，打开到 Infinite Canvas」。Agent 会生成 `design/<slug>/design.json` 与屏幕 HTML 并调用 `open_design`。
2. **命令行独立预览**（无需启动任何 Agent，直接验证示例）：

```sh
# 预览内置零位图代码绘图示例（SVG + 程序化 Canvas 双联动）
node dist/server.mjs preview ./examples/code-art-editorial

# 预览订阅数据仪表盘示例
node dist/server.mjs preview ./examples/editorial-dashboard
```

打开终端打印的本地 `127.0.0.1` 地址即可体验画布平移缩放、拖动 Tweaks 实时重绘代码插画，以及在右侧「批注」页多选元素一键复制/暂存修改意见。

## 配置（Configuration）

### MCP Server / CLI 选项

| 参数 / 环境变量 | 默认值 | 说明 |
|---|---|---|
| `--data-dir <dir>` / `INFINITE_CANVAS_DATA_DIR` | `~/.infinite-canvas`（DSH 下默认 `$DSH_HOME/infinite-canvas`） | 保存 `recent.json`（最近 10 个项目）与 `feedback.json`（待处理批注队列） |
| `--web` | 自动探测 | 强制启动本地回环预览服务（即使宿主已支持 MCP Apps） |
| `--no-web` | 自动探测 | 禁用本地回环预览服务 |
| `--port <port>` | `0`（随机空闲端口） | 指定回环预览服务的固定端口 |
| `INFINITE_CANVAS_APP_HTML` | `<plugin>/dist/app.html` | 开发调试时覆盖前端单文件路径 |

### 模型可见工具（全宿主统一 2 个）

| 工具 | 参数 | 作用 |
|---|---|---|
| `open_design` | `{ project?: string }` | 校验 `design.json`、更新最近项目、广播 SSE 刷新；非 MCP Apps 宿主返回本地回环预览 URL |
| `read_feedback` | `{ project: string, clear?: boolean }` | 读取画布侧边栏暂存的编号批注与已保存 Tweaks 摘要（默认读完清空） |

## 权限与数据（Permissions & Data）

- **网络边界**：画布本地预览与 DSH 路由**仅接受回环地址**（`127.0.0.1` / `localhost` / `::1`），拒绝任何非回环 `Host` 头（防止 DNS 重绑定）；MCP App CSP 仅放行 4 个字体/基础脚本白名单域名（`fonts.googleapis.com`、`fonts.gstatic.com`、`fontsapi.zeoseven.com`、`unpkg.com`）。
- **文件访问边界**：资源内联严格校验 `realpath` 与项目目录边界，自动拦截并跳过所有 `../` 与符号链接越界路径（记入 `warnings`）。
- **无外部模型与凭据**：不读取环境变量密钥，不发任何模型 API 或遥测请求；所有数据仅留在本地 `design.json` 与配置的数据目录中。

## 排障与回滚（Troubleshooting）

- **修改前端后画布没变**：关闭右侧的 Infinite Canvas 标签再重新打开即可加载新版 `dist/app.html`；其他 MCP Apps 宿主会缓存已打开的视图，关闭并重开即可。
- **DSH 画布仍占满主区**：确认运行的是 DSH 0.3.x 且已加载新版客户端；重开 Infinite Canvas 标签，必要时重启 DSH 使新 `dsh.client` 声明生效。
- **DSH 安装后未生效**：运行 `dsh --profile <name> --dump-config` 确认存在 `# == infinite-canvas` 层；如遇旧缓存冲突，执行 `dsh plugin --profile <name> remove infinite-canvas` 即可干净回滚。
- **OpenCode / CLI 下看不到画布**：确认 Agent 返回了 `open_design` 输出中的 `127.0.0.1` 链接并在浏览器打开；保持该标签页开启，后续每轮 `open_design` 会经 SSE 自动刷新。
- **剪贴板写入受限**：在部分嵌套 iframe 中浏览器可能禁止自动写剪贴板，此时批注仍已安全暂存到服务端，直接告诉 Agent「读取我的画布批注」（触发 `read_feedback`）即可继续。

## 开发与测试（Development）

```sh
# 安装开发依赖（Vite / esbuild / MCP SDK，仅构建与测试期需要）
npm install

# 重新构建单文件前端 dist/app.html 与零依赖服务端 dist/server.mjs
npm run build

# 运行全套测试（MCP stdio 冒烟 + HTTP/SSE 预览与反馈队列 + DSH 工具 Schema/插件实测）
npm test
```

## 许可与安全（License & Security）

本项目基于 [MIT License](./LICENSE) 开源。如发现路径穿越、CSP 绕过或回环校验漏洞，请通过 GitHub Security Advisory 或仓库 Issue 联系维护者。
