<p align="center">
  <img src="./assets/logo.svg" width="96" height="96" alt="Daily Gallery Logo" />
</p>

<h1 align="center">Daily Gallery for DeepSeek Harness</h1>

<p align="center">每天轮换一幅博物馆公有领域名画，为 DeepSeek Harness（DSH）带来启动首帧即显的暗调暖炭黑主题、实时透明度壁纸与中英双语画廊面板。</p>

> [English README](./README.en.md) · 从 Antigravity 版 [daily-art-gallery](https://github.com/xsnj-9527/plugins/tree/main/daily-art-gallery) 独立重构，专为 DSH Web / Desktop 设计，零构建步骤、零运行时依赖。

## Overview（概览）

- **启动首帧即显**：通过 DSH 官方 `webserver/index-inject` 在 HTML 第 0 帧直接注入启动状态、图片预加载与壁纸样式，配合 `localStorage` 兜底与原子交接，重启告别黑闪 / 白闪与主题丢失。
- **不与宿主设置打架**：以插件自身的 `state.json` 作为 `themeEnabled` 唯一真相源，规避 DSH 启动异步 `adopt()` 误关第三方主题；只有在画廊内点暂停或设置页真实点击浅色 / 深色 / 跟随系统时才会暂停。
- **原生双语画廊面板**：左侧栏入口打开，支持 **首页渐隐 / 对话底图 / 完整画作** 三模式预览、实时 **Chat Opacity** 滑块（0%–100%，0% 不加载底图）、流派筛选、`← / →` 浏览，随 DSH 语言自动切换中 / 英文。
- **每日零点自动轮换**：30 幅公有领域 / CC0 馆藏横幅画作一个月不重样，内置午夜定时器与 SSE 实时推送，不依赖系统计划任务，也不消耗模型 Token。
- **Agent 工具 `daily_gallery`**：可在对话中查看当前画作与配色、切图、恢复自动轮换、调节对话背景不透明度或启用 / 暂停主题。

## Compatibility（兼容性）

- **DSH**：Web 与 Desktop 通用（实测环境：DSH CLI `0.1.1-rc.2`、DSH Desktop `0.3.0-rc.4`；声明 `dsh.engines.dsh: ">=0.1.1-rc.1"`）。
- **Node.js**：`>= 20`。
- **架构**：跨环境标准 bundle（`dsh.bundle` + `dsh.client`），无 Desktop 私有接口依赖。

## Install / Uninstall（安装与卸载）

从 GitHub 仓库或本地目录通过标准 CLI 安装：

```sh
# 方式 1：本地目录 / tarball 安装（推荐）
dsh plugin --profile desktop add ./dsh-daily-art-gallery

# 方式 2：Web profile
dsh plugin --profile web add ./dsh-daily-art-gallery

# 卸载
dsh plugin --profile desktop remove dsh-daily-art-gallery
```

安装后刷新页面或重启 DSH Desktop 即可生效；**若曾安装旧版混装包 `daily-art-gallery`，请先卸载旧包以避免侧栏与主题重复。**

## Quick start（快速开始）

1. 打开 DSH，点击左侧栏 **每日画廊 / Daily Gallery**。
2. 在主舞台右上角切换 **首页渐隐 / 对话底图 / 完整画作** 预览效果。
3. 拖动 **对话壁纸不透明度** 滑块实时调节对话背景透出程度（拖动结束立即持久化，设到 `0%` 自动停止绘制对话背景图）。
4. 也可直接对助手说：「查看今天轮换到的名画」「把每日画廊切换到下一幅」「把对话壁纸不透明度调到 30%」。

## Configuration（配置）

本插件无需修改 `cordis.patch.yml`，开箱即用。运行时偏好自动持久化在 `$DSH_HOME/dsh-daily-art-gallery/state.json`：

| 字段 | 默认值 | 说明 |
|---|---|---|
| `offset` | `0` | 手动偏移量（`0` 表示按日期自动轮换，以 `2026-12-20` 为 #01《星月夜》） |
| `chatOpacity` | `0.4` | 对话区壁纸不透明度（`0` 到 `1`，`0` 为关闭） |
| `themeEnabled` | `true` | 是否启用 Daily Gallery 暗调主题与壁纸 |

删除 `state.json` 即可重置为默认状态。

## Permissions & data（权限与数据）

- **离线运行**：30 幅画作、缩略图与 WCAG AA 调色板全部内置于 `assets/`，运行时零外网请求。
- **本地 HTTP 安全边界**：路由前缀 `/plugins/dsh-daily-art-gallery` 仅允许 loopback `Host`，拒绝 `sec-fetch-site: cross-site` 与非 loopback `Origin`，所有 POST 强制 `Content-Type: application/json`，图片 slug 严格正则校验防止路径穿越。
- **工具权限**：注册 `daily_gallery` 工具，仅读写上述 `state.json` 与广播 UI 状态，不接触用户工作区文件。

## Troubleshooting（常见问题）

- **重启后仍是宿主浅色 / 深色主题**：确认画廊面板中 **主题已启用**（若按钮显示“应用主题”，说明此前已手动暂停）；另确认没有同时启用旧版 `daily-art-gallery`。
- **对话区没有看到壁纸**：检查 **对话壁纸不透明度** 是否为 `0%`；若未来 DSH 上游改动了 `data-phase="hero" / "active" / "settling"` 或 `[data-composer-seat]` DOM 属性，需同步更新 `lib/gallery.js` 与 `client/client.js` 中的壁纸选择器。
- **只安装了 `dsh.client` 不生效？**：本包同时声明了 `dsh.bundle` 与 `dsh.client`，可用 `dsh --profile <name> --dump-config` 确认存在 `# == dsh-daily-art-gallery` 层。

## Development（开发与测试）

```sh
npm run check
npm test
```

- 纯原生 ESM + 宿主 React，无打包构建步骤；修改 `client/client.js` 或 `client/panel.css` 刷新即可生效。
- 30 幅作品清单与逐幅版权归属见 [assets/catalog.json](./assets/catalog.json)。

## License & security（许可与安全）

- **代码许可**：MIT License，见 [LICENSE](./LICENSE)。
- **画作归属**：30 幅艺术作品均为 Wikimedia Commons Public Domain 扫描或 Cleveland Museum of Art Open Access（CC0），逐幅来源与授权见 [assets/catalog.json](./assets/catalog.json)。
- **安全反馈**：无密钥、无遥测、无外部网络调用；若发现问题请提交至 [GitHub Issues](https://github.com/xsnj-9527/plugins/issues)。
