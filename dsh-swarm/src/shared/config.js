// @ts-check
/**
 * 插件配置定义：导出符合 Standard Schema 的 Schemastery Config。
 * 遵循「任何两个部署可能想设不同的值都是配置字段」原则，保持极简无冗余旋钮。
 */

import os from 'node:os';
import path from 'node:path';

export const DEFAULT_CONFIG = Object.freeze({
  maxWorkers: 12,
  maxHelperDepth: 4,
  stallCheckIntervalSec: 30,
  stallThresholdSec: 180,
  dataDir: '',
  autoMonitor: true,
});

let Schema;
try {
  ({ default: Schema } = await import('@deepseek-ai/schemastery'));
} catch {
  Schema = null;
}

export const Config = Schema
  ? Schema.object({
      maxWorkers: Schema.number().min(1).max(32).default(DEFAULT_CONFIG.maxWorkers),
      maxHelperDepth: Schema.number().min(1).max(8).default(DEFAULT_CONFIG.maxHelperDepth),
      stallCheckIntervalSec: Schema.number().min(10).max(600).default(DEFAULT_CONFIG.stallCheckIntervalSec),
      stallThresholdSec: Schema.number().min(30).max(3600).default(DEFAULT_CONFIG.stallThresholdSec),
      dataDir: Schema.string().default(DEFAULT_CONFIG.dataDir),
      autoMonitor: Schema.boolean().default(DEFAULT_CONFIG.autoMonitor),
    })
  : undefined;

/** 归一化运行时配置对象，供宿主服务与单元测试共用。 */
export function resolveConfig(raw = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    maxWorkers: clampInt(src.maxWorkers, DEFAULT_CONFIG.maxWorkers, 1, 32),
    maxHelperDepth: clampInt(src.maxHelperDepth, DEFAULT_CONFIG.maxHelperDepth, 1, 8),
    stallCheckIntervalSec: clampInt(src.stallCheckIntervalSec, DEFAULT_CONFIG.stallCheckIntervalSec, 10, 600),
    stallThresholdSec: clampInt(src.stallThresholdSec, DEFAULT_CONFIG.stallThresholdSec, 30, 3600),
    dataDir: typeof src.dataDir === 'string' ? src.dataDir.trim() : '',
    autoMonitor: typeof src.autoMonitor === 'boolean' ? src.autoMonitor : DEFAULT_CONFIG.autoMonitor,
  };
}

/** 解析 DSH 主目录（优先 $DSH_HOME，兜底 ~/.dsh）。 */
export function resolveDshHome() {
  const fromEnv = typeof process.env.DSH_HOME === 'string' ? process.env.DSH_HOME.trim() : '';
  return path.resolve(fromEnv || path.join(os.homedir(), '.dsh'));
}

/** 解析 Swarm 状态与工作区持久化目录。 */
export function resolveDataDir(config) {
  if (config?.dataDir) return path.resolve(config.dataDir);
  return path.join(resolveDshHome(), 'dsh-swarm');
}

function clampInt(value, fallback, min, max) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}
