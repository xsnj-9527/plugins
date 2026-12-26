# UI Studio v2.0

五套互相隔离的应用与前端视觉系统，一个页面或应用只用一套。

| 主题 | 轨道 | 灵感与体系 | 气质与核心原语 |
|---|---|---|---|
| `theme-apple` | 应用轨 | Apple HIG 2026（iOS 26 & macOS Tahoe） | 悬浮 Liquid Glass 导航与控制层、Large Title 滚动收缩、macOS 悬浮玻璃侧边栏、无框内缩列表、阻尼 Sheet |
| `theme-material` | 应用轨 | Google Material Design 3（M3 Expressive） | 18 角色 HCT 动态色阶（4 套预设）、5 级实色 Surface Container、五档断点与 List-detail/Supporting pane、悬浮胶囊底栏 + Pill / 88px Rail、分组圆角列表与主钮形变 |
| `theme-editorial` | 表达轨 | Claude / 纸质杂志 | 米白纸、人文衬线、细线分格、艺术插画、静静浮现 |
| `theme-terminal` | 表达轨 | terminal-industries.com | 黑场面 ↔ 网格纸、mono 标签、打字机、逐字擦色、钉住双栏 |
| `theme-toon` | 表达轨 | messenger.abeto.co | 赛璐璐 3D（物体/小场景/星球）：平涂 + 一档硬阴影 + 暖炭描边、滚动转动、轻弹出、打字机对话；可选「手绘」变体 |

每套主题目录：`skills/theme-<name>/SKILL.md`（规范）+ `assets/tokens.css`（应用轨含 `assets/primitives.css`）+ `assets/motion.js` + `assets/demo.html`（中性可直接打开的骨架，应用轨默认采用经典非模块 `<script>` 兼容 `file://` 直开）。`theme-toon` 另含 `assets/toon-scene.js` 与 `assets/vendor/three-anime-style/`（MIT）。旧版 4 套偏落地页主题（`showcase` / `reader` / `zine` / `gallery`）已于 v2.0.0 精简移除，如需回看可访问 [升级前快照](https://github.com/xsnj-9527/plugins/tree/bfdf8e6883e34fa06679340d7ced6a1be04076af/ui-studio)。

入口：`skills/ui-studio/SKILL.md`——先按双轨路由选唯一主题，再加载对应主题 skill。

## 安装

- **Antigravity**：`agy plugin validate ./ui-studio && agy plugin install ./ui-studio`，然后在聊天里用 `/ui-studio`。
- **Claude Code**：`claude --plugin-dir ./ui-studio`（或放进你的插件市场仓库）。
- **只想当普通 skills 用**：把 `skills/` 下的文件夹复制到项目的 `.agents/skills/`（Antigravity）或 `.claude/skills/`（Claude Code）。

## 本地预览 demo

`theme-apple` 与 `theme-material` 的 `assets/demo.html` 支持直接双击以 `file://` 打开；或启动本地静态服务预览全部主题：

```
cd ui-studio && python3 -m http.server 8000
# 打开 http://localhost:8000/skills/theme-apple/assets/demo.html
# 或   http://localhost:8000/skills/theme-material/assets/demo.html
```
