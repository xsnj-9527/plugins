// @ts-check
/**
 * Swarm 核心运行时（严格基于 DSH 官方 ctx.subagents 契约）：
 * - 通过 ctx.subagents.startActivation({ provider: 'spawn' | 'fork', parent, cwd, agentOptions }) 创建/分叉子代理
 * - 通过 ctx.subagents.sendMessage / prompt + agent.followup/steer 实现纯事件驱动唤醒（无 swarm_wait）
 * - 通过 ctx.subagents.selectModel / agent.model.select() 实现保留上下文热切模型（不设自动跨商回退）
 * - 监听 subagent/end 做静默回合自动中继，确保未发帖的最终回复不丢失
 * - 管理 Composer 武装态与 /swarm 延迟激活意图
 */

import crypto from 'node:crypto';
import path from 'node:path';
import {
  assertValidWorkerName,
  compactText,
  groupBaseOf,
  matchesMemberToken,
  parseMentions,
} from '../shared/validation.js';
import { StallMonitor } from './monitor.js';
import { cleanupWorkspace, isStrictlyInside, provisionWorkspace } from './workspace.js';

let createUserMessage;
try {
  ({ createUserMessage } = await import('@deepseek-ai/dsh-llm'));
} catch {
  createUserMessage = ({ content, source }) => Object.freeze({
    id: crypto.randomUUID(),
    role: 'user',
    content: Array.isArray(content) ? content : [],
    source: source || { kind: 'dsh-swarm' },
  });
}

function toSubagentSlug(workerName, usedNames) {
  let slug = String(workerName || 'worker')
    .toLowerCase()
    .replace(/_/g, '-')
    .replace(/[^a-z0-9-]/g, '-');
  if (!/^[a-z]/.test(slug)) slug = `w-${slug}`;
  slug = slug.replace(/-+$/g, '').slice(0, 32) || 'worker';
  if (slug === 'lead') slug = 'w-lead';
  if (!usedNames.has(slug)) return slug;
  for (let i = 2; i < 100; i += 1) {
    const suffix = `-${i}`;
    const candidate = `${slug.slice(0, 32 - suffix.length)}${suffix}`;
    if (candidate !== 'lead' && !usedNames.has(candidate)) return candidate;
  }
  return `w-${crypto.randomBytes(4).toString('hex')}`;
}

function extractTextFromBlocks(content) {
  if (!content) return '';
  if (typeof content === 'string') return content.trim();
  if (Array.isArray(content)) {
    return content
      .filter((b) => b && b.type === 'text' && typeof b.text === 'string')
      .map((b) => b.text)
      .join('\n')
      .trim();
  }
  if (typeof content === 'object') {
    if (Array.isArray(content.content)) return extractTextFromBlocks(content.content);
    if (typeof content.text === 'string') return content.text.trim();
  }
  return '';
}

export class SwarmRuntime {
  /**
   * @param {any} ctx
   * @param {import('./store.js').SwarmStore} store
   * @param {import('./telemetry.js').SwarmTelemetry} telemetry
   * @param {ReturnType<import('../shared/config.js').resolveConfig>} config
   * @param {string} dataDir
   */
  constructor(ctx, store, telemetry, config, dataDir) {
    this.ctx = ctx;
    this.store = store;
    this.telemetry = telemetry;
    this.config = config;
    this.workspacesDir = path.join(path.resolve(dataDir), 'workspaces');
    this.store.setTelemetry(telemetry);

    /** @type {Map<string, () => void>} sessionId -> telemetry/status observer disposer */
    this.agentObservers = new Map();
    /** @type {Map<string, { postedInTurn: boolean, wakeEpoch: number }>} sessionId -> turn tracking */
    this.turnState = new Map();
    /** @type {Map<string, Promise<any>>} rootSessionId -> serialized mutation queue */
    this.locks = new Map();
    /** @type {Set<string>} composer armed sessions */
    this.armedSessions = new Set();
    /** @type {Set<(sessionId: string, armed: boolean) => void>} */
    this.armListeners = new Set();
    /** @type {Map<string, { kind: string, goal: string }>} */
    this.pendingIntents = new Map();
    this.lifecycle = new AbortController();

    this.monitor = new StallMonitor({
      intervalMs: config.stallCheckIntervalSec * 1000,
      thresholdMs: config.stallThresholdSec * 1000,
      getActiveSwarms: () => this.store.listActiveSwarms(),
      onNudge: async (swarm, memberName, post) => {
        await this._nudgeMember(swarm, memberName, post);
      },
      onEscalate: async (swarm, detail) => {
        await this._escalateStall(swarm, detail);
      },
    });

    this.disposers = [];
    this._bindGlobalEvents();
  }

  start() {
    if (this.config.autoMonitor) {
      this.disposers.push(this.monitor.start());
    }
  }

  async dispose() {
    this.lifecycle.abort(new Error('dsh-swarm disposed'));
    this.monitor.stop();
    for (const d of this.disposers) {
      try { d(); } catch {}
    }
    this.disposers = [];
    for (const d of this.agentObservers.values()) {
      try { d(); } catch {}
    }
    this.agentObservers.clear();
    this.turnState.clear();
    this.armedSessions.clear();
    this.armListeners.clear();
    this.pendingIntents.clear();
    this.telemetry.dispose();
  }

  _bindGlobalEvents() {
    if (typeof this.ctx?.on !== 'function') return;

    // 捕获新创建的子代理，立即挂接实时流式遥测
    this.disposers.push(
      this.ctx.on('agent/created', ({ agent }) => {
        if (!agent?.id) return;
        const hit = this.store.resolveBySessionId(agent.id);
        if (hit) this._attachAgentObserver(hit.swarm, hit.memberName, agent);
      })
    );

    this.disposers.push(
      this.ctx.on('agent/status', ({ agent, status }) => {
        if (!agent?.id) return;
        const hit = this.store.resolveBySessionId(agent.id);
        if (!hit) return;
        const { swarm, memberName } = hit;
        this._attachAgentObserver(swarm, memberName, agent);
        const rec = swarm.members?.[memberName];
        if (!rec || rec.status === 'killed') return;
        const mapped = status === 'running' ? 'working' : 'waiting';
        const route = this.readAgentModel(agent);
        if (mapped === 'working') {
          this._markTurnStart(agent.id);
        }
        this.store.updateMember(swarm, memberName, {
          status: mapped,
          ...(route.provider ? { provider: route.provider } : {}),
          ...(route.model ? { model: route.model } : {}),
          ...(route.reasoningEffort !== undefined ? { reasoningEffort: route.reasoningEffort } : {}),
          lastActiveAt: new Date().toISOString(),
        });
      })
    );

    this.disposers.push(
      this.ctx.on('agent/disposed', ({ agent }) => {
        if (!agent?.id) return;
        this.pendingIntents.delete(agent.id);
        this.setSessionArmed(agent.id, false);
        const obs = this.agentObservers.get(agent.id);
        if (obs) {
          this.agentObservers.delete(agent.id);
          try { obs(); } catch {}
        }
        const hit = this.store.resolveBySessionId(agent.id);
        if (!hit) return;
        const { swarm, memberName } = hit;
        const rec = swarm.members?.[memberName];
        if (rec && rec.status === 'working') {
          this.telemetry.markTerminal(agent.id, 'waiting');
          this.store.updateMember(swarm, memberName, { status: 'waiting' });
        }
      })
    );

    // 监听官方 subagent/end：若 worker 完成回合却未在留言板发帖，自动将最终文本中继给派工者
    this.disposers.push(
      this.ctx.on('subagent/end', (info) => {
        const childId = info?.childId || info?.sessionId;
        if (!childId) return;
        void this._onSubagentEnd(childId, info);
      })
    );
  }

  _withLock(rootSessionId, fn) {
    const prev = this.locks.get(rootSessionId) || Promise.resolve();
    const run = prev.catch(() => undefined).then(fn);
    const tail = run.then(
      () => { if (this.locks.get(rootSessionId) === tail) this.locks.delete(rootSessionId); },
      () => { if (this.locks.get(rootSessionId) === tail) this.locks.delete(rootSessionId); }
    );
    this.locks.set(rootSessionId, tail);
    return run;
  }

  _attachAgentObserver(swarm, memberName, agent) {
    if (!agent?.id || this.agentObservers.has(agent.id)) return;
    const disposeTel = this.telemetry.observeAgent(swarm.rootSessionId, memberName, agent);
    const disposers = [disposeTel];

    if (typeof agent.ctx?.on === 'function') {
      disposers.push(
        agent.ctx.on('session/event', (session, event) => {
          if (session?.id && session.id !== agent.id) return;
          if (event?.type === 'model/selection' && event.data?.provider && event.data?.model) {
            this.store.updateMember(swarm, memberName, {
              provider: event.data.provider,
              model: event.data.model,
              reasoningEffort: event.data.reasoningEffort ? String(event.data.reasoningEffort) : '',
            });
          }
        })
      );
    }

    this.agentObservers.set(agent.id, () => {
      for (const d of disposers) {
        try { d(); } catch {}
      }
    });
  }

  _markTurnStart(sessionId) {
    const prev = this.turnState.get(sessionId) || { postedInTurn: false, wakeEpoch: 0 };
    prev.postedInTurn = false;
    prev.wakeEpoch += 1;
    this.turnState.set(sessionId, prev);
  }

  _markPosted(sessionId) {
    const prev = this.turnState.get(sessionId) || { postedInTurn: false, wakeEpoch: 1 };
    prev.postedInTurn = true;
    this.turnState.set(sessionId, prev);
  }

  // ---- Composer 武装态 & /swarm 意图 ----

  subscribeArmed(listener) {
    this.armListeners.add(listener);
    return () => { this.armListeners.delete(listener); };
  }

  isSessionArmed(sessionId) {
    return Boolean(sessionId && this.armedSessions.has(sessionId));
  }

  setSessionArmed(sessionId, armed) {
    if (!sessionId) return false;
    const next = Boolean(armed);
    const had = this.armedSessions.has(sessionId);
    if (next) this.armedSessions.add(sessionId);
    else this.armedSessions.delete(sessionId);
    if (had !== next) {
      for (const fn of this.armListeners) {
        try { fn(sessionId, next); } catch {}
      }
    }
    return next;
  }

  consumeArmed(sessionId) {
    if (!this.isSessionArmed(sessionId)) return false;
    this.setSessionArmed(sessionId, false);
    return true;
  }

  setPendingIntent(sessionId, intent) {
    if (sessionId && intent) this.pendingIntents.set(sessionId, intent);
  }

  getPendingIntent(sessionId) {
    return sessionId ? (this.pendingIntents.get(sessionId) ?? null) : null;
  }

  clearPendingIntent(sessionId) {
    if (sessionId) this.pendingIntents.delete(sessionId);
  }

  // ---- 宿主状态探测工具 ----

  readAgentCwd(agent) {
    try {
      const wd = this.ctx.get?.('workingDirectory');
      const live = typeof wd?.get === 'function' && agent?.session ? wd.get(agent.session) : '';
      if (typeof live === 'string' && live.trim()) return live.trim();
    } catch {}
    return agent?.session?.header?.cwd || '';
  }

  readAgentModel(agent) {
    const cur = typeof agent?.model?.current === 'function' ? agent.model.current() : undefined;
    const opt = agent?.options || {};
    return {
      provider: cur?.provider ?? opt.provider ?? '',
      model: cur?.model ?? opt.model ?? '',
      reasoningEffort: cur?.reasoningEffort ?? opt.reasoningEffort ?? '',
    };
  }

  /** 解析截图绝对路径（相对路径按成员工作区解析并防越界）。 */
  resolveScreenshotPath(rawPath, swarm, member = null) {
    if (!rawPath || rawPath.includes('\0')) return null;
    const baseDir = path.resolve(
      member?.workspacePath || swarm?.members?.coordinator?.workspacePath || process.cwd()
    );
    if (path.isAbsolute(rawPath)) return path.resolve(rawPath);
    const candidate = path.resolve(baseDir, rawPath);
    if (!isStrictlyInside(baseDir, candidate) && candidate !== baseDir) return null;
    return candidate;
  }

  // ---- Swarm 生命周期操作 ----

  activateSwarm(coordinatorAgent, { goal = '', title = '' } = {}) {
    if (!coordinatorAgent?.id) throw new Error('Active coordinator agent is required.');
    if (coordinatorAgent.session?.header?.origin === 'subagent') {
      throw new Error('Swarm can only be started from a root conversation.');
    }
    const route = this.readAgentModel(coordinatorAgent);
    const cwd = this.readAgentCwd(coordinatorAgent);
    this.setSessionArmed(coordinatorAgent.id, false);
    this.monitor.resetSwarm(coordinatorAgent.id);

    const swarm = this.store.ensureSwarm(coordinatorAgent.id, {
      title,
      goal,
      provider: route.provider,
      model: route.model,
      reasoningEffort: route.reasoningEffort,
      workspacePath: cwd,
      monitorEnabled: this.config.autoMonitor,
    });
    this._attachAgentObserver(swarm, 'coordinator', coordinatorAgent);
    return swarm;
  }

  requireMember(callerAgent) {
    if (!callerAgent?.id) throw new Error('Tool call requires an active calling agent.');
    const hit = this.store.resolveBySessionId(callerAgent.id);
    if (!hit) {
      throw new Error('No active Swarm in this session. Ask the user to invoke `/swarm` first.');
    }
    this._attachAgentObserver(hit.swarm, hit.memberName, callerAgent);
    return { swarm: hit.swarm, memberName: hit.memberName, member: hit.swarm.members[hit.memberName] };
  }

  /** 添加单个或批量（n / tasks）worker，严格通过官方 ctx.subagents.startActivation 创建。 */
  async addWorkers(callerAgent, params, signal) {
    const { swarm, memberName: callerName, member: callerMember } = this.requireMember(callerAgent);
    if (!swarm.active) throw new Error('This Swarm is not active.');
    if (callerMember.status === 'killed') throw new Error(`Killed member "${callerName}" cannot add workers.`);

    const brief = String(params.brief ?? '').trim();
    if (!brief) throw new Error('brief is required: workers start fresh unless fork is set.');

    const tasks = Array.isArray(params.tasks) ? params.tasks.map((t) => String(t ?? '').trim()).filter(Boolean) : [];
    const n = params.n !== undefined ? Number(params.n) : 0;
    if (tasks.length > 0 && n > 0) throw new Error('Specify either tasks or n, not both.');

    const count = tasks.length > 0 ? tasks.length : (n > 1 ? Math.round(n) : 1);
    const baseName = assertValidWorkerName(params.name, { maxIndex: count > 1 ? count : 0 });
    const groupName = count > 1 ? baseName : '';
    const specs = count > 1
      ? Array.from({ length: count }, (_, idx) => ({
          name: `${baseName}-${idx + 1}`,
          brief: tasks.length > 0 ? `${brief}\n\nYour assigned slice (${idx + 1}/${count}): ${tasks[idx]}` : brief,
        }))
      : [{ name: baseName, brief }];

    const workspaceMode = params.workspace || 'inherit';
    if (!['inherit', 'share', 'branch'].includes(workspaceMode)) {
      throw new Error(`Invalid workspace "${workspaceMode}". Use inherit, share, or branch.`);
    }

    // 决定 fork 策略（全部经由官方 ctx.subagents）
    let providerName = 'spawn';
    let activationParent = callerAgent;
    let forkNote = '';
    if (params.fork) {
      const forkTargetName = String(params.fork).trim().toLowerCase();
      const forkRec = swarm.members?.[forkTargetName];
      if (!forkRec || forkRec.status === 'killed') {
        throw new Error(`Cannot fork unknown or killed member "${params.fork}".`);
      }
      const hasFork = typeof this.ctx.subagents?.getProvider === 'function'
        ? Boolean(this.ctx.subagents.getProvider('fork'))
        : true;
      const targetAgent = this.ctx.agents?.get?.(forkRec.sessionId);
      if (hasFork && targetAgent) {
        providerName = 'fork';
        activationParent = targetAgent;
      } else {
        throw new Error(
          `Cannot fork "${forkTargetName}": fork provider or live source session is unavailable.`
        );
      }
      forkNote = `Forked from @${forkTargetName}`;
    }

    // 只有显式传了 model 时才覆盖；默认严格继承当前模型，绝不自动切换 provider
    let explicitAgentOptions;
    let resolvedRoute = this.readAgentModel(callerAgent);
    if (params.model && String(params.model).trim()) {
      const parsed = await this.resolveModelQuery(String(params.model).trim());
      resolvedRoute = parsed;
      explicitAgentOptions = {
        provider: parsed.provider,
        model: parsed.model,
        ...(parsed.reasoningEffort ? { reasoningEffort: parsed.reasoningEffort } : {}),
      };
    }

    return this._withLock(swarm.rootSessionId, async () => {
      for (const spec of specs) {
        if (swarm.members[spec.name]) {
          throw new Error(`Member "@${spec.name}" already exists in this Swarm.`);
        }
      }
      const liveCount = Object.values(swarm.members).filter(
        (m) => m.role === 'worker' && m.status !== 'killed'
      ).length;
      if (liveCount + specs.length > this.config.maxWorkers) {
        throw new Error(`Worker limit exceeded (${liveCount} + ${specs.length} > maxWorkers ${this.config.maxWorkers}).`);
      }

      const usedSlugs = new Set(
        Object.values(swarm.members).map((m) => m.subagentName).filter(Boolean)
      );
      const baseCwd = this.readAgentCwd(callerAgent) || swarm.members.coordinator?.workspacePath || '';
      const added = [];

      for (const spec of specs) {
        signal?.throwIfAborted?.();
        const ws = await provisionWorkspace({
          mode: workspaceMode,
          baseCwd,
          rootSessionId: swarm.rootSessionId,
          workerName: spec.name,
          workspacesBaseDir: this.workspacesDir,
          signal,
        });

        const subagentName = toSubagentSlug(spec.name, usedSlugs);
        usedSlugs.add(subagentName);

        const publicBody = spec.brief.includes(`@${spec.name}`)
          ? spec.brief
          : `@${spec.name} ${spec.brief}`;
        const post = this.store.appendPost(swarm, {
          author: callerName,
          body: publicBody,
          kind: 'brief',
          mentions: [spec.name],
          resolveScreenshotPath: (p) => this.resolveScreenshotPath(p, swarm, callerMember),
        });

        const initialPrompt = [
          `[Swarm Board #${post.id}] Brief from @${callerName}:`,
          spec.brief,
          '',
          `You are @${spec.name}. Workspace (${ws.workspaceMode}): ${ws.workspacePath || '(inherited)'}${ws.branchName ? ` on branch ${ws.branchName}` : ''}.`,
          `When finished or blocked, post on the shared board via \`swarm_board({ action: "post", message: "@${callerName} [done] ..." })\` and end your turn.`,
        ].join('\n');

        let activation;
        try {
          const specPayload = {
            provider: providerName,
            label: `@${spec.name}`,
            name: subagentName,
            prompt: [{ type: 'text', text: initialPrompt }],
            parent: activationParent,
            ...(ws.workspacePath ? { cwd: ws.workspacePath } : {}),
            maxDepth: this.config.maxHelperDepth,
            ...(explicitAgentOptions ? { agentOptions: explicitAgentOptions } : {}),
            delivery: 'caller',
            signal: signal || this.lifecycle.signal,
          };
          try {
            activation = await this.ctx.subagents.startActivation(specPayload);
          } catch (err) {
            if (err?.code === 'DUPLICATE_AGENT_NAME') {
              const { name: _drop, ...retryPayload } = specPayload;
              activation = await this.ctx.subagents.startActivation(retryPayload);
            } else {
              throw err;
            }
          }
        } catch (err) {
          await cleanupWorkspace(
            { workspaceMode: ws.workspaceMode, worktreeRoot: ws.worktreeRoot, workspacePath: ws.workspacePath, repoRoot: ws.repoRoot },
            this.workspacesDir
          );
          throw err;
        }

        const now = new Date().toISOString();
        const memberRecord = {
          name: spec.name,
          role: 'worker',
          sessionId: activation.childId,
          addedBy: callerName,
          parentSessionId: activationParent.id,
          groupName,
          subagentName: activation.name || subagentName,
          workspaceMode: ws.workspaceMode,
          workspacePath: ws.workspacePath,
          worktreeRoot: ws.worktreeRoot,
          repoRoot: ws.repoRoot,
          branchName: ws.branchName,
          provider: resolvedRoute.provider || '',
          model: resolvedRoute.model || '',
          reasoningEffort: resolvedRoute.reasoningEffort || '',
          status: 'working',
          brief: spec.brief,
          donePostId: null,
          doneSummary: '',
          helpers: [],
          createdAt: now,
          lastActiveAt: now,
          killedAt: null,
        };

        this.store.addMember(swarm, memberRecord);
        this._markTurnStart(activation.childId);

        const liveChild = this.ctx.agents?.get?.(activation.childId);
        if (liveChild) this._attachAgentObserver(swarm, spec.name, liveChild);

        if (activation.result && typeof activation.result.then === 'function') {
          void activation.result.then(
            (res) => this._onSubagentEnd(activation.childId, res),
            (err) => this._onSubagentEnd(activation.childId, { stopReason: 'error', diagnostic: err?.message || String(err) })
          );
        }

        added.push({
          name: spec.name,
          sessionId: activation.childId,
          workspace: ws.workspaceMode,
          branch: ws.branchName || undefined,
          postId: post.id,
          ...(forkNote ? { fork: forkNote } : {}),
        });
      }

      return added;
    });
  }

  /** 在共享留言板发帖并立即唤醒所有被 @mention 的活体成员。 */
  async postMessage(callerAgent, message, signal) {
    const { swarm, memberName: author, member: authorRec } = this.requireMember(callerAgent);
    if (!swarm.active) throw new Error('No active Swarm in this session.');
    this._markPosted(callerAgent.id);

    const liveOthers = Object.values(swarm.members)
      .filter((m) => m && m.status !== 'killed' && m.name !== author)
      .map((m) => m.name);
    const parsed = parseMentions(message, liveOthers);

    const post = await this._withLock(swarm.rootSessionId, async () => {
      return this.store.appendPost(swarm, {
        author,
        body: message,
        kind: 'message',
        mentions: parsed.targets,
        resolveScreenshotPath: (p) => this.resolveScreenshotPath(p, swarm, authorRec),
      });
    });

    const woken = [];
    const failed = [];
    for (const targetName of parsed.targets) {
      const targetRec = swarm.members[targetName];
      if (!targetRec || targetRec.status === 'killed') continue;
      try {
        await this._deliverToMember(swarm, targetRec, post, callerAgent, signal);
        woken.push(targetName);
      } catch (err) {
        failed.push(`${targetName}: ${err?.message || String(err)}`);
      }
    }

    return {
      post,
      woken,
      unknown: parsed.unknown,
      failed,
    };
  }

  /** 人类从面板或 /swarm-ctl 以 user 身份发帖并唤醒指定成员。 */
  async postHumanMessage(rootSessionId, message, signal) {
    const swarm = this.store.loadIfExists(rootSessionId);
    if (!swarm || !swarm.active) throw new Error('No active Swarm for this session.');

    const liveMembers = Object.values(swarm.members)
      .filter((m) => m && m.status !== 'killed')
      .map((m) => m.name);
    const parsed = parseMentions(message, liveMembers);
    // 人类在留言板直接发言但没写 @ 时，默认投递给 coordinator
    const targets = parsed.targets.length > 0 ? parsed.targets : ['coordinator'];

    const post = await this._withLock(swarm.rootSessionId, async () => {
      return this.store.appendPost(swarm, {
        author: 'user',
        body: message,
        kind: 'human',
        mentions: targets,
        resolveScreenshotPath: (p) => this.resolveScreenshotPath(p, swarm, swarm.members.coordinator),
      });
    });

    const woken = [];
    for (const targetName of targets) {
      const targetRec = swarm.members[targetName];
      if (!targetRec || targetRec.status === 'killed') continue;
      try {
        await this._deliverToMember(swarm, targetRec, post, null, signal);
        woken.push(targetName);
      } catch {
        // 个别成员投递失败不阻断其他成员
      }
    }
    return { post, woken, unknown: parsed.unknown };
  }

  /** 将一条留言板消息投递到指定成员（纯事件驱动唤醒）。 */
  async _deliverToMember(swarm, targetRec, post, senderAgent, signal) {
    const effectiveSignal = signal || this.lifecycle.signal;
    const isCoord = targetRec.role === 'coordinator';
    const reportTarget = targetRec.addedBy || 'coordinator';
    const guidance = isCoord
      ? '(You are @coordinator. Do NOT @mention a finished worker just to say thanks; synthesize for the user or assign concrete next work, and post `[done] <summary>` with no @mention when the whole goal is finished.)'
      : `(You are @${targetRec.name}. Act on this post, then report via \`swarm_board({ action: "post", message: "@${reportTarget} ..." })\` — prefix final results with \`[done]\` — and end your turn to sleep at zero cost.)`;

    const bodyText = [
      `[Swarm Board #${post.id}] from @${post.author} (mentioned: ${post.mentions.map((n) => `@${n}`).join(', ') || 'none'})`,
      '',
      post.body,
      '',
      guidance,
    ].join('\n');

    const content = [{ type: 'text', text: bodyText }];
    this._markTurnStart(targetRec.sessionId);

    // 1) 成员间互发优先走官方 ctx.subagents.sendMessage
    if (senderAgent && senderAgent.id !== targetRec.sessionId && typeof this.ctx.subagents?.sendMessage === 'function') {
      await this.ctx.subagents.sendMessage(senderAgent, targetRec.sessionId, content, { signal: effectiveSignal });
      return;
    }

    // 2) 发给 worker 且无 senderAgent（人类/看门狗）走官方 ctx.subagents.prompt
    if (!isCoord && typeof this.ctx.subagents?.prompt === 'function') {
      await this.ctx.subagents.prompt(
        {
          requestId: crypto.randomUUID(),
          childSessionId: targetRec.sessionId,
          delivery: 'steer',
          content,
        },
        effectiveSignal
      );
      return;
    }

    // 3) 投递给 coordinator（或测试兜底）直接走 agent.followup / steer
    const targetAgent = this.ctx.agents?.get?.(targetRec.sessionId);
    if (!targetAgent) throw new Error(`Member "@${targetRec.name}" agent is not live.`);
    const msg = createUserMessage({
      content,
      source: {
        kind: 'dsh-swarm',
        form: 'notice',
        summary: compactText(`Swarm #${post.id} @${post.author}: ${post.body}`, 120),
      },
    });
    if (targetAgent.status === 'idle' && typeof targetAgent.followup === 'function') {
      targetAgent.followup(msg);
    } else if (typeof targetAgent.steer === 'function') {
      targetAgent.steer(msg);
    } else if (typeof targetAgent.followup === 'function') {
      targetAgent.followup(msg);
    }
  }

  /** 静默回合自动中继：若 worker 结束回合时产出了文本却忘记发留言板，自动帮其发帖通知派工者。 */
  async _onSubagentEnd(childSessionId, result) {
    const hit = this.store.resolveBySessionId(childSessionId);
    if (!hit || hit.memberName === 'coordinator') return;
    const { swarm, memberName } = hit;
    const rec = swarm.members[memberName];
    if (!rec || rec.status === 'killed') return;

    const stopReason = result?.stopReason || 'completed';
    const turn = this.turnState.get(childSessionId);
    const posted = Boolean(turn?.postedInTurn);

    if (stopReason === 'error' || stopReason === 'refusal' || stopReason === 'max-tokens') {
      const diag = compactText(result?.diagnostic || result?.error?.message || stopReason, 220);
      this.telemetry.markError(childSessionId, diag);
      this.store.updateMember(swarm, memberName, { status: 'waiting' });
      if (!posted && swarm.active) {
        const boss = rec.addedBy || 'coordinator';
        const post = this.store.appendPost(swarm, {
          author: 'system',
          body: `@${boss} [error] Worker @${memberName} stopped (${stopReason}): ${diag}`,
          kind: 'error',
          mentions: [boss],
        });
        const bossRec = swarm.members[boss];
        if (bossRec && bossRec.status !== 'killed') {
          await this._deliverToMember(swarm, bossRec, post, null).catch(() => {});
        }
      }
      return;
    }

    this.store.updateMember(swarm, memberName, { status: 'waiting' });

    if (!posted && swarm.active && stopReason === 'completed') {
      const closingText = extractTextFromBlocks(result?.output ?? result?.lastAssistantMessage);
      if (closingText) {
        const boss = rec.addedBy || 'coordinator';
        const body = closingText.includes(`@${boss}`) ? closingText : `@${boss} [closing] ${closingText}`;
        this._markPosted(childSessionId);
        const post = this.store.appendPost(swarm, {
          author: memberName,
          body,
          kind: 'closing',
          mentions: [boss],
          resolveScreenshotPath: (p) => this.resolveScreenshotPath(p, swarm, rec),
        });
        const bossRec = swarm.members[boss];
        if (bossRec && bossRec.status !== 'killed') {
          await this._deliverToMember(swarm, bossRec, post, null).catch(() => {});
        }
      }
    }
  }

  /** 列出宿主当前可用的模型清单。 */
  async listModels() {
    const llm = this.ctx.get?.('llm') ?? this.ctx.llm;
    if (!llm) return [];
    const results = [];
    try {
      const providers = typeof llm.listProviders === 'function' ? await llm.listProviders() : [];
      for (const p of providers) {
        const providerId = typeof p === 'string' ? p : (p.id || p.provider || p.name);
        if (!providerId) continue;
        const models = typeof llm.listModels === 'function' ? await llm.listModels(providerId) : [];
        for (const m of models || []) {
          const modelId = typeof m === 'string' ? m : (m.id || m.model);
          if (!modelId) continue;
          results.push({
            id: `${providerId}/${modelId}`,
            provider: providerId,
            model: modelId,
            displayName: (typeof m === 'object' && (m.name || m.displayName)) || modelId,
            reasoningEfforts: Array.isArray(m?.reasoningEfforts)
              ? m.reasoningEfforts
              : (m?.reasoningEfforts && typeof m.reasoningEfforts === 'object' ? Object.keys(m.reasoningEfforts) : []),
          });
        }
      }
    } catch {
      // 某些无模型配置环境下返回空列表
    }
    return results;
  }

  async resolveModelQuery(rawQuery) {
    const query = String(rawQuery || '').trim();
    if (!query) throw new Error('Model query cannot be empty.');
    const [routePart, effortPart] = query.split('@');
    const effort = effortPart ? effortPart.trim() : '';

    if (routePart.includes('/')) {
      const idx = routePart.indexOf('/');
      const provider = routePart.slice(0, idx).trim();
      const model = routePart.slice(idx + 1).trim();
      if (!provider || !model) throw new Error(`Invalid model route "${query}". Use provider/model.`);
      return { provider, model, reasoningEffort: effort };
    }

    const catalog = await this.listModels();
    const qLower = routePart.toLowerCase();
    const hit = catalog.find(
      (m) => m.model.toLowerCase() === qLower || m.displayName.toLowerCase() === qLower || m.id.toLowerCase() === qLower
    );
    if (!hit) {
      throw new Error(`Model "${query}" not found. Call swarm({ action: "models" }) to see available provider/model routes.`);
    }
    return { provider: hit.provider, model: hit.model, reasoningEffort: effort };
  }

  /** 热切换成员模型（保留对话历史）。 */
  async switchModel(callerAgentOrNull, rootSessionId, targetName, modelQuery, { isUserAction = false, signal } = {}) {
    const swarm = this.store.loadIfExists(rootSessionId);
    if (!swarm) throw new Error('No Swarm found for this session.');
    const route = await this.resolveModelQuery(modelQuery);
    const targets = this._resolveTargetMembers(swarm, targetName, callerAgentOrNull, isUserAction, true);

    const switched = [];
    for (const member of targets) {
      if (member.status === 'killed') continue;
      const selection = {
        provider: route.provider,
        model: route.model,
        ...(route.reasoningEffort ? { reasoningEffort: route.reasoningEffort } : {}),
      };
      if (member.role === 'coordinator') {
        const coordAgent = this.ctx.agents?.get?.(member.sessionId);
        if (typeof coordAgent?.model?.select === 'function') {
          coordAgent.model.select(selection);
        }
      } else if (typeof this.ctx.subagents?.selectModel === 'function') {
        const authority = isUserAction || !callerAgentOrNull ? { kind: 'user' } : callerAgentOrNull;
        await this.ctx.subagents.selectModel(member.sessionId, selection, authority, signal || this.lifecycle.signal);
      } else {
        const childAgent = this.ctx.agents?.get?.(member.sessionId);
        if (typeof childAgent?.model?.select === 'function') {
          childAgent.model.select(selection);
        }
      }
      this.store.updateMember(swarm, member.name, {
        provider: route.provider,
        model: route.model,
        reasoningEffort: route.reasoningEffort || '',
      });
      switched.push(member.name);
    }

    return { switched, route: `${route.provider}/${route.model}` };
  }

  /** 永久终止 worker（或分组）并立即清理其独占的 share/branch 工作区（轻量原教旨语义）。 */
  async killMembers(callerAgentOrNull, rootSessionId, targetName, { isUserAction = false } = {}) {
    const swarm = this.store.loadIfExists(rootSessionId);
    if (!swarm) throw new Error('No Swarm found for this session.');
    const targets = this._resolveTargetMembers(swarm, targetName, callerAgentOrNull, isUserAction, false);

    return this._withLock(swarm.rootSessionId, async () => {
      const killed = [];
      for (const member of targets) {
        if (member.role === 'coordinator') {
          throw new Error('Cannot kill coordinator.');
        }
        if (member.status === 'killed') continue;
        try {
          this.ctx.subagents?.interrupt?.(member.sessionId, { kind: isUserAction ? 'user' : 'parent' });
        } catch {}
        this.telemetry.markTerminal(member.sessionId, 'killed');
        await cleanupWorkspace(member, this.workspacesDir);
        this.store.updateMember(swarm, member.name, {
          status: 'killed',
          killedAt: new Date().toISOString(),
        });
        killed.push(member.name);
      }
      return killed;
    });
  }

  /** 中断某个正在运行的成员当前回合（不终止，保留对话与工作区）。 */
  interruptMember(rootSessionId, memberName) {
    const swarm = this.store.loadIfExists(rootSessionId);
    if (!swarm) throw new Error('No Swarm found.');
    const rec = swarm.members?.[memberName];
    if (!rec) throw new Error(`Member "@${memberName}" not found.`);
    if (rec.role === 'coordinator') {
      this.ctx.agents?.get?.(rec.sessionId)?.cancel?.({ kind: 'user' });
    } else {
      this.ctx.subagents?.interrupt?.(rec.sessionId, { kind: 'user' });
    }
    this.store.updateMember(swarm, memberName, { status: 'waiting' });
    return true;
  }

  /** 停止活跃 Swarm（中断正在跑的 worker，保留历史与工作区）。 */
  async stopSwarm(rootSessionId) {
    const swarm = this.store.loadIfExists(rootSessionId);
    if (!swarm) return { stopped: false, interrupted: [] };
    return this._withLock(swarm.rootSessionId, async () => {
      const interrupted = [];
      for (const m of Object.values(swarm.members || {})) {
        if (!m || m.role === 'coordinator' || m.status === 'killed') continue;
        if (m.status === 'working') {
          try { this.ctx.subagents?.interrupt?.(m.sessionId, { kind: 'user' }); } catch {}
          interrupted.push(m.name);
        }
        m.status = 'waiting';
      }
      swarm.active = false;
      this.monitor.resetSwarm(swarm.rootSessionId);
      this.store.save(swarm);
      this.store.emit(swarm);
      return { stopped: true, interrupted };
    });
  }

  /** 终止所有 worker 并清理所有隔离工作区。 */
  async clearSwarm(rootSessionId) {
    const swarm = this.store.loadIfExists(rootSessionId);
    if (!swarm) return { cleared: [] };
    return this._withLock(swarm.rootSessionId, async () => {
      const cleared = [];
      for (const m of Object.values(swarm.members || {})) {
        if (!m || m.role === 'coordinator') continue;
        if (m.status !== 'killed') {
          try { this.ctx.subagents?.interrupt?.(m.sessionId, { kind: 'user' }); } catch {}
        }
        await cleanupWorkspace(m, this.workspacesDir);
        m.status = 'killed';
        m.killedAt = m.killedAt || new Date().toISOString();
        cleared.push(m.name);
      }
      swarm.active = false;
      swarm.completed = true;
      this.monitor.resetSwarm(swarm.rootSessionId);
      this.store.save(swarm);
      this.store.emit(swarm);
      return { cleared };
    });
  }

  _resolveTargetMembers(swarm, targetName, callerAgent, isUserAction, allowSelf) {
    const raw = String(targetName || '').trim().toLowerCase();
    const callerHit = callerAgent ? this.store.resolveBySessionId(callerAgent.id) : null;
    const callerName = callerHit?.memberName || 'coordinator';
    const isCoordOrUser = isUserAction || callerName === 'coordinator';

    if (!raw && allowSelf && callerName) {
      const selfRec = swarm.members[callerName];
      return selfRec ? [selfRec] : [];
    }

    let matched = [];
    if (raw === 'all') {
      if (!isCoordOrUser) throw new Error('Only coordinator or user can target "all".');
      matched = Object.values(swarm.members).filter((m) => m.role === 'worker' && m.status !== 'killed');
    } else if (swarm.members[raw]) {
      matched = [swarm.members[raw]];
    } else {
      matched = Object.values(swarm.members).filter(
        (m) => m.role === 'worker' && m.status !== 'killed' && matchesMemberToken(m.name, raw)
      );
    }

    if (matched.length === 0) throw new Error(`No live member matches "${targetName}".`);

    if (!isCoordOrUser) {
      for (const m of matched) {
        const isOwnHelper = m.addedBy === callerName;
        const isSelf = allowSelf && m.name === callerName;
        if (!isOwnHelper && !isSelf) {
          throw new Error(`Worker "${callerName}" may only manage its own helpers.`);
        }
      }
    }
    return matched;
  }

  async _nudgeMember(swarm, memberName, post) {
    const rec = swarm.members?.[memberName];
    if (!rec || rec.status === 'killed') return;
    const nudgePost = {
      id: post.id,
      author: 'monitor',
      body: `@${memberName} Gentle reminder: board post #${post.id} is still awaiting your response. Continue your task or report progress/blockers on the board.`,
      mentions: [memberName],
    };
    await this._deliverToMember(swarm, rec, nudgePost, null).catch(() => {});
  }

  async _escalateStall(swarm, detail) {
    const post = this.store.appendPost(swarm, {
      author: 'monitor',
      body: `@coordinator [stall] ${detail}`,
      kind: 'stall',
      mentions: ['coordinator'],
    });
    const coord = swarm.members?.coordinator;
    if (coord) {
      await this._deliverToMember(swarm, coord, post, null).catch(() => {});
    }
  }
}
