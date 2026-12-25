// @ts-check
/**
 * Worker 工作区隔离管理器：
 * - inherit：共享父目录（适合只读调研与验证者）
 * - share：git worktree（共享 .git 对象库、独立工作树与分支）
 * - branch：独立本地 git clone（完全隔离仓库副本与独立分支）
 *
 * 所有隔离目录统一托管于 <dataDir>/workspaces/<swarmSlug>/<worker>-<stamp>，
 * kill 时按 Antigravity 原生语义直接清理，并严格执行路径边界守卫（防止误删托管目录之外任何路径）。
 */

import { execFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

async function runGit(args, cwd, signal) {
  const { stdout } = await execFileAsync('git', args, {
    cwd,
    signal,
    windowsHide: true,
    maxBuffer: 8 * 1024 * 1024,
  });
  return String(stdout ?? '').trim();
}

export async function detectGitTopLevel(cwd, signal) {
  if (!cwd || !fs.existsSync(cwd)) return null;
  try {
    const out = await runGit(['rev-parse', '--show-toplevel'], cwd, signal);
    return out ? path.resolve(out) : null;
  } catch {
    return null;
  }
}

async function detectCommonRepoRoot(worktreeTop, signal) {
  try {
    const rawCommon = await runGit(['rev-parse', '--git-common-dir'], worktreeTop, signal);
    if (rawCommon) {
      const absCommon = path.resolve(worktreeTop, rawCommon);
      if (path.basename(absCommon).toLowerCase() === '.git') {
        return path.resolve(path.dirname(absCommon));
      }
    }
  } catch {
    // 回退到 worktreeTop
  }
  return worktreeTop;
}

export function isStrictlyInside(parentDir, targetPath) {
  const normParent = process.platform === 'win32' ? path.resolve(parentDir).toLowerCase() : path.resolve(parentDir);
  const normTarget = process.platform === 'win32' ? path.resolve(targetPath).toLowerCase() : path.resolve(targetPath);
  const rel = path.relative(normParent, normTarget);
  return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel);
}

function swarmSlugOf(rootSessionId) {
  return String(rootSessionId || 'swarm')
    .replace(/[^A-Za-z0-9]/g, '')
    .slice(0, 12) || 'swarm';
}

/**
 * 为 worker 创建工作区。
 * @param {{
 *   mode: 'inherit' | 'share' | 'branch',
 *   baseCwd: string,
 *   rootSessionId: string,
 *   workerName: string,
 *   workspacesBaseDir: string,
 *   signal?: AbortSignal
 * }} params
 */
export async function provisionWorkspace({ mode, baseCwd, rootSessionId, workerName, workspacesBaseDir, signal }) {
  const normalizedMode = mode || 'inherit';
  if (normalizedMode === 'inherit') {
    return {
      workspaceMode: 'inherit',
      workspacePath: baseCwd ? path.resolve(baseCwd) : '',
      worktreeRoot: '',
      repoRoot: '',
      branchName: '',
    };
  }

  if (normalizedMode !== 'share' && normalizedMode !== 'branch') {
    throw new Error(`Unsupported workspace mode "${mode}". Use "inherit", "share", or "branch".`);
  }

  if (!baseCwd) {
    throw new Error(`workspace="${normalizedMode}" requires an active working directory (cwd).`);
  }

  const worktreeTop = await detectGitTopLevel(baseCwd, signal);
  if (!worktreeTop) {
    throw new Error(
      `workspace="${normalizedMode}" requires a Git repository, but "${baseCwd}" is not inside one. Use workspace="inherit" instead.`
    );
  }

  let headSha = '';
  try {
    headSha = await runGit(['rev-parse', '--verify', 'HEAD'], worktreeTop, signal);
  } catch {
    throw new Error(
      `workspace="${normalizedMode}" requires at least one commit (valid HEAD) in "${worktreeTop}".`
    );
  }

  const repoRoot = await detectCommonRepoRoot(worktreeTop, signal);
  const slug = swarmSlugOf(rootSessionId);
  const safeBase = path.resolve(workspacesBaseDir);
  const swarmDir = path.join(safeBase, slug);
  fs.mkdirSync(swarmDir, { recursive: true });

  const stamp = `${Date.now().toString(36)}-${randomBytes(3).toString('hex')}`;
  const targetDir = path.resolve(path.join(swarmDir, `${workerName}-${stamp}`));
  if (!isStrictlyInside(swarmDir, targetDir)) {
    throw new Error(`Invalid workspace target path for "${workerName}".`);
  }

  const branchName = `dsh-swarm/${slug}/${workerName}-${stamp}`;
  const subRel = path.relative(worktreeTop, path.resolve(baseCwd));
  const hasSubDir = Boolean(subRel && !subRel.startsWith('..') && !path.isAbsolute(subRel));

  if (normalizedMode === 'share') {
    await runGit(['worktree', 'add', '-b', branchName, targetDir, headSha], repoRoot, signal);
  } else {
    try {
      await runGit(['clone', '--no-checkout', '--local', repoRoot, targetDir], repoRoot, signal);
      await runGit(['checkout', '-b', branchName, headSha], targetDir, signal);
    } catch (err) {
      try { fs.rmSync(targetDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 150 }); } catch {}
      throw err;
    }
  }

  const subTarget = hasSubDir ? path.resolve(path.join(targetDir, subRel)) : targetDir;
  const effectivePath = hasSubDir && fs.existsSync(subTarget) ? subTarget : targetDir;

  return {
    workspaceMode: normalizedMode,
    workspacePath: effectivePath,
    worktreeRoot: targetDir,
    repoRoot,
    branchName,
  };
}

/**
 * 清理 worker 独占的隔离工作区（永不删除 inherit 目录或托管目录之外的路径）。
 */
export async function cleanupWorkspace(member, workspacesBaseDir) {
  if (!member || member.workspaceMode === 'inherit') return false;
  const rawTarget = member.worktreeRoot || member.workspacePath;
  if (!rawTarget || !workspacesBaseDir) return false;

  const target = path.resolve(rawTarget);
  const safeBase = path.resolve(workspacesBaseDir);
  if (!isStrictlyInside(safeBase, target)) return false;

  const repoRoot = member.repoRoot || null;
  if (member.workspaceMode === 'share' && repoRoot && fs.existsSync(repoRoot)) {
    try {
      await runGit(['worktree', 'remove', '--force', target], repoRoot);
    } catch {
      // 落入下方 rmSync + prune
    }
  }

  if (fs.existsSync(target)) {
    try {
      fs.rmSync(target, { recursive: true, force: true, maxRetries: 6, retryDelay: 150 });
    } catch {
      // Windows 句柄偶发短暂占用时尽力清理
    }
  }

  if (member.workspaceMode === 'share' && repoRoot && fs.existsSync(repoRoot)) {
    try {
      await runGit(['worktree', 'prune'], repoRoot);
    } catch {}
  }

  return !fs.existsSync(target);
}
