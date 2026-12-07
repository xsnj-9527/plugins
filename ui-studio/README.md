# UI Studio

七套互相隔离的前端视觉系统，一个页面只用一套。

| 主题 | 灵感 | 气质 |
|---|---|---|
| editorial | Claude / 纸质杂志 | 米白纸、衬线、艺术插画、静静浮现 |
| showcase | apple.com/iphone | 白灰长带、大圆角卡片、横向轮播、短距离上浮 |
| gallery | floema.com | 全幅钉住叠放面板、平滑滚动、逐行遮罩揭示 |
| reader | readwise.io | 奶油底、衬线标题 + 斜体词、荧光笔、漂浮卡片 |
| zine | gumroad.com | 窄栏 bento、黑粗描边手绘、跑马灯、双层硬投影 |
| terminal | terminal-industries.com | 黑场面 ↔ 网格纸、mono 标签、打字机、逐字擦色、钉住双栏 |
| toon | messenger.abeto.co | 赛璐璐 3D（主体不限，内置 物体/小场景/星球 三种示例）：平涂 + 一档硬阴影 + 暖炭描边、滚动转动、轻弹出、打字机对话；可选「手绘」变体（三档色阶 + 钢笔描边 + 笔触背景） |

每个主题：`skills/theme-<name>/SKILL.md`（规范）+ `assets/tokens.css` + `assets/motion.js` + `assets/demo.html`（可直接打开的骨架）。toon 另有 `assets/toon-scene.js`（three.js r186，经 importmap 从 CDN 引入）和 `assets/vendor/three-anime-style/`（手绘变体用，MIT）。

入口：`skills/ui-studio/SKILL.md`——先选主题，再加载对应主题。

## 安装

- **Antigravity**：`agy plugin validate ./ui-studio && agy plugin install ./ui-studio`，然后在聊天里用 `/ui-studio`。
- **Claude Code**：`claude --plugin-dir ./ui-studio`（或放进你的插件市场仓库）。
- **只想当普通 skills 用**：把 `skills/` 下的文件夹复制到项目的 `.agents/skills/`（Antigravity）或 `.claude/skills/`（Claude Code）。

## 本地预览 demo

```
cd ui-studio && python3 -m http.server 8000
# 打开 http://localhost:8000/skills/theme-gallery/assets/demo.html
```
