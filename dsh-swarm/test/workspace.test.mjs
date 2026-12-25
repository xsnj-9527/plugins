import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { cleanupWorkspace, isStrictlyInside, provisionWorkspace } from '../src/host/workspace.js';

function git(args, cwd) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', windowsHide: true }).trim();
}

test('provisionWorkspace & cleanupWorkspace handle share (worktree), branch (clone), subdir offset, and guardrails', async () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-swarm-ws-'));
  const repoDir = path.join(tmpRoot, 'repo');
  const subDir = path.join(repoDir, 'packages', 'app');
  const wsBase = path.join(tmpRoot, 'managed-workspaces');
  const outsideFile = path.join(tmpRoot, 'outside-do-not-delete.txt');

  try {
    fs.mkdirSync(subDir, { recursive: true });
    fs.writeFileSync(path.join(repoDir, 'README.md'), 'hello\n', 'utf8');
    fs.writeFileSync(path.join(subDir, 'index.js'), 'export const ok = true;\n', 'utf8');
    fs.writeFileSync(outsideFile, 'keep', 'utf8');

    git(['init'], repoDir);
    git(['config', 'user.email', 'test@example.com'], repoDir);
    git(['config', 'user.name', 'Test'], repoDir);
    git(['add', '.'], repoDir);
    git(['commit', '-m', 'init'], repoDir);

    // 1. inherit
    const inh = await provisionWorkspace({
      mode: 'inherit',
      baseCwd: subDir,
      rootSessionId: 'root-1234',
      workerName: 'reader',
      workspacesBaseDir: wsBase,
    });
    assert.equal(inh.workspaceMode, 'inherit');
    assert.equal(inh.workspacePath, path.resolve(subDir));

    // 2. share (git worktree) preserving subdir offset
    const shared = await provisionWorkspace({
      mode: 'share',
      baseCwd: subDir,
      rootSessionId: 'root-1234',
      workerName: 'author',
      workspacesBaseDir: wsBase,
    });
    assert.equal(shared.workspaceMode, 'share');
    assert.ok(isStrictlyInside(wsBase, shared.worktreeRoot));
    assert.ok(fs.existsSync(path.join(shared.workspacePath, 'index.js')));
    assert.ok(shared.branchName.startsWith('dsh-swarm/'));

    // 3. branch (local git clone)
    const branched = await provisionWorkspace({
      mode: 'branch',
      baseCwd: subDir,
      rootSessionId: 'root-1234',
      workerName: 'experimenter',
      workspacesBaseDir: wsBase,
    });
    assert.equal(branched.workspaceMode, 'branch');
    assert.ok(fs.existsSync(path.join(branched.workspacePath, 'index.js')));

    // 4. cleanup deletes isolated dirs and prunes worktree
    assert.equal(await cleanupWorkspace(shared, wsBase), true);
    assert.equal(fs.existsSync(shared.worktreeRoot), false);
    assert.equal(await cleanupWorkspace(branched, wsBase), true);
    assert.equal(fs.existsSync(branched.worktreeRoot), false);

    // 5. Guardrail refuses cleaning outside paths or inherit
    assert.equal(await cleanupWorkspace({ workspaceMode: 'share', worktreeRoot: tmpRoot }, wsBase), false);
    assert.equal(fs.existsSync(outsideFile), true);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});
