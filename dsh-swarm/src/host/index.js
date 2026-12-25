// @ts-check
/**
 * dsh-swarm 宿主插件入口（Cordis bundle）：
 * - 仅声明核心必需依赖 ['agents', 'subagents', 'tools']，其余可选服务经 ctx.inject 嵌套挂载，
 *   确保无头 CLI、Web 与 DSH Desktop 跨环境均可零报错加载。
 */

import { Config, resolveConfig, resolveDataDir } from '../shared/config.js';
import { registerSwarmCtlCommand, registerSwarmHooks, registerSwarmSkill } from './commands.js';
import { registerSwarmHttpApi } from './http-api.js';
import { SwarmRuntime } from './runtime.js';
import { SwarmStore } from './store.js';
import { SwarmTelemetry } from './telemetry.js';
import { registerSwarmSystemPrompt, registerSwarmTools } from './tools.js';

export const name = 'dsh-swarm';
export const inject = ['agents', 'subagents', 'tools'];
export { Config };

export function apply(ctx, rawConfig = {}) {
  const config = resolveConfig(rawConfig);
  const dataDir = resolveDataDir(config);
  const store = new SwarmStore(dataDir);
  store.preload();

  const telemetry = new SwarmTelemetry();
  const runtime = new SwarmRuntime(ctx, store, telemetry, config, dataDir);
  runtime.start();

  ctx.effect(() => async () => {
    await runtime.dispose();
  }, 'dsh-swarm: runtime');

  ctx.effect(() => {
    const disposers = registerSwarmTools(ctx, runtime, store);
    return () => {
      for (const d of disposers) {
        try { d(); } catch {}
      }
    };
  }, 'dsh-swarm: tools');

  ctx.effect(() => registerSwarmHooks(ctx, runtime, store), 'dsh-swarm: activation hooks');

  ctx.inject(['skills'], (skCtx) => {
    skCtx.effect(() => registerSwarmSkill(skCtx), 'dsh-swarm: composable /swarm skill');
  });

  ctx.inject(['systemPrompt'], (spCtx) => {
    spCtx.effect(() => registerSwarmSystemPrompt(spCtx, runtime, store), 'dsh-swarm: role system prompt');
  });

  ctx.inject(['commands'], (cmdCtx) => {
    cmdCtx.effect(() => registerSwarmCtlCommand(cmdCtx, runtime, store), 'dsh-swarm: /swarm-ctl command');
  });

  ctx.inject(['webServer'], (webCtx) => {
    webCtx.effect(() => registerSwarmHttpApi(webCtx, runtime, store, telemetry), 'dsh-swarm: http & sse api');
  });

  console.log('[dsh-swarm] plugin ready');
}
