# dsh-swarm

Native multi-agent Swarm plugin (Cordis bundle) for DeepSeek Harness built strictly on the official `ctx.subagents` contract — featuring pure event-driven `@mention` zero-cost sleep/wakeup, native event-stream `fork`, `git worktree`/`clone` isolation, live thinking & tool-call tracing, and a macOS-inspired Almond-Blossom Bauhaus sidebar UI.

English | [简体中文](README.md)

<p align="center">
  <img src="./assets/screenshot-dark.png" alt="dsh-swarm dark mode preview" width="48%" />
  <img src="./assets/screenshot-light.png" alt="dsh-swarm light mode preview" width="48%" />
</p>

## Overview

- **Pure event-driven board**: `swarm` + `swarm_board` tools without any blocking `swarm_wait`; unmentioned members sleep at zero token cost and wake immediately on `@name`, `@group`, or `@all`.
- **Official `ctx.subagents` runtime**: spawns and forks workers via `startActivation({ provider: 'spawn' | 'fork', cwd, agentOptions })`, hot-switches models via `selectModel` keeping conversation history, and integrates natively with DSH subagent sidebar chats.
- **Workspace isolation**: `inherit`, `share` (`git worktree`), and `branch` (local `git clone`), with automatic workspace cleanup on `kill`.
- **Composable `/swarm` & visual panel**: `/swarm` is registered as a user-invocable skill composable with other `/skills`, paired with a composer toggle, zero-token `/swarm-ctl`, Session Island integration, and Overview / Live Trace / Board views.

## Compatibility

- DeepSeek Harness: `^0.3.0-rc.1 || ^0.4.0-alpha.1` (verified on `0.3.0-rc.5`)
- Node.js: `>=22.0.0`
- Cross-environment: loads cleanly in headless CLI, Web, and DSH Desktop without private Desktop APIs.

## Install & Uninstall

Ships with prebuilt `lib/client.js`, zero external runtime dependencies, and no build-time `prepare` script:

- **CLI / Web profile**:

```sh
dsh plugin --profile web add "git+https://github.com/xsnj-9527/plugins.git#main&path:/dsh-swarm"
```

- **DSH Desktop**: open **Plugins → + Add Plugin**, paste the Git URL above (or your local cloned `dsh-swarm` directory), and restart the app.

Verify the bundle layer:

```sh
dsh --profile web --dump-config
```

Uninstall:

```sh
dsh plugin --profile web remove dsh-swarm
```

## Quick Start

1. Type `/swarm <your task>` in chat (composable with other skills) or toggle **Swarm** in the composer left toolbar.
2. Open the **Swarm** tab in the right sidebar to inspect Overview groups, click any member for real-time Thinking / Tool Call tracing, hot-switch models, or post `@member` messages directly on the board.
3. Use `/swarm-ctl status|board|post|title|monitor|stop|clear` for zero-token management.

## Configuration

| Key | Default | Description |
|---|---|---|
| `maxWorkers` | `12` | Max live workers per swarm (1–32) |
| `maxHelperDepth` | `4` | Max nested worker delegation depth (1–8) |
| `stallCheckIntervalSec` | `30` | Stall watchdog interval in seconds (10–600) |
| `stallThresholdSec` | `180` | Idle threshold before gentle nudge / escalation (30–3600) |
| `dataDir` | `$DSH_HOME/dsh-swarm` | Directory for persisted swarm state and isolated workspaces |
| `autoMonitor` | `true` | Enable stall monitor by default for new swarms |

## Permissions & Data

- State and isolated workspaces live strictly under `<dataDir>/swarms/` and `<dataDir>/workspaces/`.
- Workers strictly inherit the active model by default; no implicit cross-provider fallback.
- All HTTP/SSE endpoints require host authentication (`auth: 'required'`), and screenshot serving only allows IDs registered on the active swarm timeline.

## Troubleshooting

- Verify `dsh --profile <name> --dump-config` lists `id: dsh-swarm` and restart DSH after installing.
- `workspace: "share"` / `"branch"` requires a Git repository with at least one commit; otherwise use `workspace: "inherit"`.

## Development

```sh
npm run build:client
npm test
```

## License & Security

- License: [MIT](LICENSE)
- Security: zero runtime npm dependencies, zero build-time `prepare` hooks, strict containment guardrails on workspace cleanup.
