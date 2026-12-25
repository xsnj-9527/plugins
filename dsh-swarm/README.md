# dsh-swarm

基于 DeepSeek Harness 官方 `ctx.subagents` 契约构建的原生多智能体蜂群协作插件（Cordis bundle）：提供纯事件驱动的 `@mention` 零消耗休眠唤醒、原生上下文 `fork`、`git worktree`/`clone` 工作区隔离、实时流式思考追踪与融合 macOS 语言、《杏花》色盘及包豪斯几何头像的侧栏面板。

[English](README.en.md) | 简体中文

<p align="center">
  <img src="./assets/screenshot-dark.png" alt="dsh-swarm dark mode preview" width="48%" />
  <img src="./assets/screenshot-light.png" alt="dsh-swarm light mode preview" width="48%" />
</p>

## Overview

`dsh-swarm` 在不绕过 DSH 官方子代理体系的前提下，将多智能体协作原生融入对话工作流：

- **纯事件驱动协作**：通过 `swarm` 与 `swarm_board` 两件工具协作，无阻塞式 `swarm_wait`；未提及成员 0 token 休眠，被 `@name`、`@group` 或 `@all` 提及时即时唤醒。
- **官方 `ctx.subagents` 底座**：通过 `startActivation({ provider: 'spawn' | 'fork', cwd, agentOptions })` 启动或分叉成员，通过 `selectModel` 保留上下文热切模型，并原生接入 DSH 子会话侧栏。
- **工作区隔离**：支持 `inherit`（共享目录）、`share`（`git worktree`）与 `branch`（本地 `git clone`），`kill` 时按原生语义立即清理隔离目录。
- **可组合 `/swarm` 与可视化面板**：`/swarm` 注册为可与其他技能混用的用户技能（附带输入栏快捷开关与零 token `/swarm-ctl`）；右侧边栏提供总览、实时流式思考追踪（Thinking / Tool Call / Token / 截图时间线）与共享留言板，并联动顶部会话状态岛。

## Compatibility

- DeepSeek Harness（DSH）：`^0.3.0-rc.1 || ^0.4.0-alpha.1`（已在 `0.3.0-rc.5` 上实测验证）
- Node.js：`>=22.0.0`
- 跨环境：在普通 CLI、Web 与 DSH Desktop 环境下均可加载，不依赖任何 Desktop 私有接口。

## Install & Uninstall

已包含预构建 `lib/client.js`，零外部运行时依赖、无 `prepare` 构建脚本，支持直接从 GitHub 子目录或本地目录安装：

- **CLI / Web profile**：

```sh
dsh plugin --profile web add "git+https://github.com/xsnj-9527/plugins.git#main&path:/dsh-swarm"
```

- **DSH Desktop**：打开左侧栏 **插件 → + 添加插件**，直接粘贴上述 Git 地址或本地克隆后的 `dsh-swarm` 目录路径，安装完成后重启客户端。

验证配置层已挂载：

```sh
dsh --profile web --dump-config
```

卸载：

```sh
dsh plugin --profile web remove dsh-swarm
```

## Quick Start

1. 在对话中输入 `/swarm <你的复杂任务>`（支持与其他技能同条组合，例如 `/swarm /engineer 重构鉴权模块`），或点击输入框左侧的 **蜂群** 快捷开关。
2. 协调者将自动拆分任务、通过 `swarm({ action: "add" })` 派工，并通过 `swarm({ action: "plan" })` 更新总览面板。
3. 在右侧边栏 **蜂群** 面板中切换 **总览 / 追踪 / 留言板**，点击任意成员查看实时思考流、切换模型、中断回合或一键打开原生子会话。
4. 使用 `/swarm-ctl status|board|post|title|monitor|stop|clear` 零 token 管理当前蜂群。

## Configuration

所有配置项均通过 Schemastery schema 校验，可在 profile 的 `cordis.patch.yml` 中按需覆盖：

| 配置项 | 默认值 | 说明 |
|---|---|---|
| `maxWorkers` | `12` | 单个 Swarm 允许同时存在的活体 Worker 上限（1–32） |
| `maxHelperDepth` | `4` | 子代理继续创建助手的最大嵌套深度（1–8） |
| `stallCheckIntervalSec` | `30` | 停滞看门狗巡检周期（秒，10–600） |
| `stallThresholdSec` | `180` | 全员休眠触发轻提醒/升级的静默阈值（秒，30–3600） |
| `dataDir` | `$DSH_HOME/dsh-swarm` | 状态文件与隔离工作区持久化目录 |
| `autoMonitor` | `true` | 新建 Swarm 是否默认启用停滞巡检看门狗 |

## Permissions & Data

- **数据落盘**：仅写入 `<dataDir>/swarms/<sessionId>.json` 与 `<dataDir>/workspaces/`。
- **模型策略**：默认严格继承协调者当前生效模型，不擅自跨供应商自动切换。
- **截图读取边界**：`/dsh-swarm/api/screenshot` 仅允许读取已登记在当前 Swarm 截图时间线内的图片 ID，拒绝任意路径访问；所有路由默认要求宿主认证（`auth: 'required'`）。
- **普通会话零侵入**：未启用 `/swarm` 的会话零系统提示词注入。

## Troubleshooting

- **安装后右侧栏未显示「蜂群」标签**：确认已重启 DSH Desktop / `dsh web`，且 `dsh --profile <name> --dump-config` 中出现 `id: dsh-swarm`。
- **`workspace: "share"` 报错提示非 Git 仓库**：隔离工作区依赖已至少提交过一次 commit 的 Git 仓库，非 Git 目录请改用 `workspace: "inherit"`。
- **模型切换提示未找到**：先通过 `swarm({ action: "models" })` 或面板下拉框确认当前 profile 已配置的 `provider/model`。

## Development

```sh
npm run build:client   # 重新打包 src/client -> lib/client.js
npm test               # 运行全部单元测试（含真实 Git worktree/clone 与子代理编排）
```

## License & Security

- 许可证：[MIT](LICENSE)
- 安全实践：无硬编码密钥、无外联遥测、工作区清理严格限制在 `<dataDir>/workspaces/` 内部。
