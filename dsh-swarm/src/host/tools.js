// @ts-check
/**
 * 模型可见工具（swarm + swarm_board）与按需注入的系统提示词段：
 * - 普通未启用 /swarm 的会话返回空字符串（零提示词污染）
 * - 严格纯事件驱动（不暴露 swarm_wait）
 * - 严格按 DSH 0.3 ToolDefinition 契约提供 output.schema 与 output.render
 */

function compactTokens(n) {
  if (!Number.isFinite(n) || n <= 0) return '';
  if (n < 1000) return `${n} tok`;
  if (n < 1_000_000) return `${(n / 1000).toFixed(1)}k tok`;
  return `${(n / 1_000_000).toFixed(2)}M tok`;
}

export function formatStatusText(snapshot) {
  if (!snapshot) return 'No active Swarm in this session.';
  const lines = [
    `Swarm: ${snapshot.title || '(untitled)'}`,
    `Active: ${snapshot.active ? 'yes' : 'no'} | Completed: ${snapshot.completed ? 'yes' : 'no'} | Monitor: ${snapshot.monitorEnabled ? 'on' : 'off'} | Board posts: ${snapshot.board.length}`,
    '',
    'Roster:',
  ];
  for (const m of snapshot.members) {
    const route = m.provider && m.model ? `${m.provider}/${m.model}` : (m.model || '(default)');
    const ws = m.workspaceMode === 'inherit' ? 'inherit' : `${m.workspaceMode} (${m.branchName || m.workspacePath})`;
    const extras = [];
    if (m.live && m.status === 'working') {
      if (m.live.activeTools?.length > 0) extras.push(`tool:${m.live.activeTools[0].name}`);
      else if (m.live.phase && m.live.phase !== 'idle') extras.push(`phase:${m.live.phase}`);
    }
    if (m.live?.tokens?.total > 0) extras.push(compactTokens(m.live.tokens.total));
    if (m.donePostId) extras.push(`done:#${m.donePostId}`);
    if (m.addedBy && m.role !== 'coordinator') extras.push(`by:${m.addedBy}`);
    if (m.live?.lastError) extras.push(`err:${m.live.lastError.slice(0, 80)}`);
    lines.push(`- @${m.name} [${m.status}] | model: ${route} | workspace: ${ws}${extras.length ? ` | ${extras.join(' | ')}` : ''}`);
  }
  return lines.join('\n');
}

export function formatBoardText(posts, sinceId = 0, limit = 30) {
  const filtered = (posts || [])
    .filter((p) => p.id > sinceId)
    .slice(-Math.max(1, Math.min(100, limit)));
  if (filtered.length === 0) {
    return sinceId > 0 ? `(no new posts after #${sinceId})` : '(message board is empty)';
  }
  return filtered
    .map((p) => {
      const mentions = p.mentions?.length > 0 ? ` -> ${p.mentions.map((m) => `@${m}`).join(' ')}` : '';
      const flags = [p.kind, p.isDone ? 'done' : ''].filter(Boolean).join(', ');
      return `[#${p.id} ${p.timestamp}] @${p.author}${mentions} (${flags}):\n${p.body}`;
    })
    .join('\n\n---\n\n');
}

function buildCoordinatorPrompt(snapshot) {
  const workers = snapshot.members.filter((m) => m.role === 'worker' && m.status !== 'killed');
  const roster = workers.length === 0
    ? '(no workers added yet)'
    : workers.map((w) => `@${w.name} (${w.status}${w.donePostId ? `, done #${w.donePostId}` : ''}, ${w.workspaceMode})`).join(', ');

  return [
    '# Active Swarm Coordinator Mode',
    `You are the **coordinator** of an active multi-agent swarm ("${snapshot.title}").`,
    snapshot.goal ? `- Goal: ${snapshot.goal}` : '',
    `- Active workers: ${roster}`,
    `- Shared board posts: ${snapshot.board.length}`,
    '',
    '## Coordination Protocol (Antigravity Swarm Semantics)',
    '1. **Delegate first, keep Coordinator turns short.** Do at most 1-2 quick read-only checks to orient, then split the goal into non-overlapping pieces and spawn parallel workers via `swarm({ action: "add", name, brief, workspace, fork, n, tasks })`. Pair every 2-4 authors with a verifier.',
    '2. **Publish the Overview plan.** After adding or reshaping workers, call `swarm({ action: "plan", goal_title, goal_line, plan_tasks, threads })` so the Swarm Overview panel displays the goal, per-worker task labels, and outcome-oriented work groups.',
    '3. **Brief completeness & isolation:** Cold workers see zero parent history; `brief` is everything they know unless you pass `fork: "coordinator"` or `fork: "<member>"`. Use `workspace: "share"` (git worktree) or `"branch"` (local clone) for concurrent editors (both start from committed Git `HEAD`); use `workspace: "inherit"` for readers/verifiers.',
    '4. **Strict model inheritance:** ALWAYS omit `model` in `swarm.add` so workers inherit your active model. Never switch providers/models on your own unless the user explicitly asks or you are recovering from a reported quota/model error.',
    '5. **Event-driven sleep & `@mention` discipline:** `@name` wakes a sleeping member (0 cost while sleeping). Never `@mention` a finished worker just to say thanks. Never poll or busy-wait — end your turn right after spawning or assigning work; you wake automatically when a worker posts `@coordinator`.',
    '6. **Land before kill & clean finish:** Inspect and merge worker branches BEFORE calling `swarm({ action: "kill", name })` (permanent; immediately deletes `share`/`branch` workspaces). When the entire goal is complete, post `[done] <summary>` with NO `@mention` so the stall monitor goes dormant.',
  ].filter(Boolean).join('\n');
}

function buildWorkerPrompt(swarm, member) {
  const wsDesc = member.workspaceMode === 'inherit'
    ? `shared directory (${member.workspacePath || 'inherited cwd'}) — avoid conflicting edits with siblings.`
    : `isolated ${member.workspaceMode === 'share' ? 'git worktree' : 'git clone'} at "${member.workspacePath}" on branch "${member.branchName}" — commit your work on this branch so @${member.addedBy || 'coordinator'} can merge before killing you.`;

  return [
    '# Swarm Worker Identity',
    `You are worker **@${member.name}** in an active multi-agent swarm ("${swarm.title}").`,
    `- Added by: @${member.addedBy || 'coordinator'}`,
    `- Workspace: ${wsDesc}`,
    '',
    '## Shared Board Rules',
    `- Coordinate with teammates through \`swarm_board\`.`,
    `- When finished, post with \`[done]\` right after the mention: \`swarm_board({ action: "post", message: "@${member.addedBy || 'coordinator'} [done] <concise summary + verification evidence>" })\`.`,
    `- Mention ONLY teammates who must act next (\`@name\`). Unmentioned members sleep at zero token cost.`,
    `- Cite earlier posts by \`#id\` instead of pasting long outputs.`,
    `- If you capture visual verification screenshots, list each on its own line: \`Screenshot: <absolute path> | <caption <=10 words>\`.`,
    `- NEVER busy-wait or poll. After posting your handoff or completion, end your turn immediately.`,
    `- You may call \`swarm({ action: "status" })\` or \`swarm({ action: "add", ... })\` to spawn helpers for your own sub-task (they report to @${member.name}; omit \`model\` to inherit the active model).`,
  ].join('\n');
}

const STANDARD_OUTPUT = {
  schema: {
    type: 'object',
    additionalProperties: true,
    required: ['ok', 'text'],
    properties: {
      ok: { type: 'boolean' },
      text: { type: 'string' },
    },
  },
  render: (_args, value) => [{ type: 'text', text: String(value?.text ?? '') }],
};

/**
 * 注册 `swarm` 和 `swarm_board` 工具。
 * @param {any} ctx
 * @param {import('./runtime.js').SwarmRuntime} runtime
 * @param {import('./store.js').SwarmStore} store
 */
export function registerSwarmTools(ctx, runtime, store) {
  const disposers = [];

  disposers.push(
    ctx.tools.register({
      name: 'swarm',
      host: 'independent',
      description: [
        'Manage the multi-agent swarm on the shared message board.',
        'ONLY call this tool when the user explicitly invoked `/swarm` or this session already has an active swarm.',
        'Actions: `add` spawns named worker(s) (`n` or `tasks`) with optional `fork` and `workspace` (`inherit`|`share`|`branch`) and posts `brief` on the board;',
        '`status` reports live roster/phase/tokens/workspaces;',
        '`plan` updates the Swarm Overview (goal, tasks, outcome groups);',
        '`models` lists configured provider/model routes;',
        '`model` hot-switches a member model keeping conversation;',
        '`kill` permanently terminates worker(s) and deletes their `share`/`branch` workspaces;',
        '`title` names the swarm.',
      ].join(' '),
      parameters: {
        type: 'object',
        additionalProperties: false,
        required: ['action'],
        properties: {
          action: {
            type: 'string',
            enum: ['status', 'models', 'add', 'model', 'kill', 'title', 'plan'],
            description: 'Swarm management action.',
          },
          name: {
            type: 'string',
            description: 'Member roster name (or group prefix for add/model/kill; "all" for coordinator kill).',
          },
          brief: {
            type: 'string',
            description: 'Public assignment brief for `add`: what the worker owns and what done looks like.',
          },
          workspace: {
            type: 'string',
            enum: ['inherit', 'share', 'branch'],
            description: 'Workspace isolation for `add`: inherit (default), share (git worktree), or branch (local clone).',
          },
          fork: {
            type: 'string',
            description: 'Optional existing member name ("coordinator" or worker) to fork conversation history from.',
          },
          n: {
            type: 'integer',
            minimum: 1,
            maximum: 16,
            description: 'Number of homogeneous copies (<name>-1..<name>-<n>) for `add`.',
          },
          tasks: {
            type: 'array',
            items: { type: 'string' },
            description: 'Per-worker slice targets (<name>-1..<name>-<k>) for `add`.',
          },
          model: {
            type: 'string',
            description: 'Model route (`provider/model` or `provider/model@effort`) for `add` or `model`. Omit in `add` to inherit your active model.',
          },
          title: {
            type: 'string',
            description: 'Short Swarm title for `title`.',
          },
          goal_title: {
            type: 'string',
            description: 'Concise Swarm goal title for `plan` (Overview).',
          },
          goal_line: {
            type: 'string',
            description: 'One-sentence Swarm goal description for `plan`.',
          },
          plan_tasks: {
            type: 'array',
            description: 'Per-worker short task labels for `plan`.',
            items: {
              type: 'object',
              required: ['name', 'label'],
              properties: {
                name: { type: 'string' },
                label: { type: 'string' },
              },
            },
          },
          threads: {
            type: 'array',
            description: 'Outcome-oriented work groups for `plan`.',
            items: {
              type: 'object',
              required: ['id', 'title', 'tasks'],
              properties: {
                id: { type: 'string' },
                title: { type: 'string' },
                goal: { type: 'string' },
                tasks: { type: 'array', items: { type: 'string' } },
              },
            },
          },
        },
      },
      output: STANDARD_OUTPUT,
      async execute(args, exec) {
        const agent = exec?.agent;
        if (!agent) throw new Error('swarm tool requires an active agent.');
        const action = args?.action;

        if (action === 'status') {
          const { swarm } = runtime.requireMember(agent);
          return { ok: true, text: formatStatusText(store.snapshotOf(swarm)) };
        }

        if (action === 'models') {
          const models = await runtime.listModels();
          const text = models.length === 0
            ? 'No models advertised by current LLM adapters.'
            : models.map((m) => `- ${m.id} (${m.displayName})${m.reasoningEfforts?.length ? ` [efforts: ${m.reasoningEfforts.join(', ')}]` : ''}`).join('\n');
          return { ok: true, text };
        }

        if (action === 'title') {
          const { swarm, member } = runtime.requireMember(agent);
          if (member.role !== 'coordinator') throw new Error('Only the coordinator can rename the swarm.');
          if (!args.title || !String(args.title).trim()) throw new Error('title is required.');
          store.setTitle(swarm, args.title);
          return { ok: true, text: `Swarm title set to "${swarm.title}".` };
        }

        if (action === 'plan') {
          const { swarm, member } = runtime.requireMember(agent);
          if (member.role !== 'coordinator') throw new Error('Only the coordinator can update the Overview plan.');
          const plan = store.updatePlan(swarm, {
            goalTitle: args.goal_title || swarm.title,
            goalLine: args.goal_line || '',
            tasks: Array.isArray(args.plan_tasks) ? args.plan_tasks : [],
            threads: Array.isArray(args.threads) ? args.threads : [],
          });
          return {
            ok: true,
            text: `Overview plan updated: "${plan.goalTitle}" (${plan.threads.length} group(s), ${plan.tasks.length} task label(s)).`,
          };
        }

        if (action === 'add') {
          const added = await runtime.addWorkers(agent, args, exec?.signal);
          const lines = added.map(
            (a) => `- @${a.name} (workspace=${a.workspace}${a.branch ? `, branch=${a.branch}` : ''}, post=#${a.postId}${a.fork ? `, ${a.fork}` : ''})`
          );
          return {
            ok: true,
            text: `Added ${added.length} worker(s):\n${lines.join('\n')}\nEnd your turn to wait passively — you wake automatically on @mentions.`,
          };
        }

        if (action === 'model') {
          const { swarm } = runtime.requireMember(agent);
          if (!args.model) throw new Error('model is required for action "model".');
          const res = await runtime.switchModel(agent, swarm.rootSessionId, args.name, args.model, { signal: exec?.signal });
          return {
            ok: true,
            text: `Switched ${res.switched.map((n) => `@${n}`).join(', ')} to ${res.route} (conversation kept).`,
          };
        }

        if (action === 'kill') {
          const { swarm } = runtime.requireMember(agent);
          if (!args.name) throw new Error('name is required for action "kill".');
          const killed = await runtime.killMembers(agent, swarm.rootSessionId, args.name);
          return {
            ok: true,
            text: `Permanently terminated ${killed.map((n) => `@${n}`).join(', ')} and cleaned up isolated workspaces.`,
          };
        }

        throw new Error(`Unknown swarm action "${action}".`);
      },
    })
  );

  disposers.push(
    ctx.tools.register({
      name: 'swarm_board',
      host: 'independent',
      description:
        'Read or post on the Swarm shared append-only message board. Use `post` with `@name` (or `@group` / `@all`) to wake only the members who must act next; prefix final completion posts with `[done]`. Use `read` to catch up on board posts.',
      parameters: {
        type: 'object',
        additionalProperties: false,
        required: ['action'],
        properties: {
          action: {
            type: 'string',
            enum: ['post', 'read'],
            description: 'post a message or read recent posts.',
          },
          message: {
            type: 'string',
            description: 'Message body for `post`. Start with `@name` for recipients to wake; prefix completions with `[done]`.',
          },
          since: {
            type: 'integer',
            minimum: 0,
            description: 'For `read`: return posts with id > since (default 0).',
          },
          limit: {
            type: 'integer',
            minimum: 1,
            maximum: 100,
            description: 'For `read`: max posts to return (default 30).',
          },
        },
      },
      output: STANDARD_OUTPUT,
      async execute(args, exec) {
        const agent = exec?.agent;
        if (!agent) throw new Error('swarm_board requires an active agent.');

        if (args.action === 'read') {
          const { swarm } = runtime.requireMember(agent);
          const since = Number.isInteger(args.since) ? args.since : 0;
          const limit = Number.isInteger(args.limit) ? args.limit : 30;
          return { ok: true, text: formatBoardText(swarm.board, since, limit) };
        }

        if (args.action === 'post') {
          const body = String(args.message ?? '').trim();
          if (!body) throw new Error('message cannot be empty.');
          const res = await runtime.postMessage(agent, body, exec?.signal);
          const woken = res.woken.length > 0 ? `woken: ${res.woken.map((n) => `@${n}`).join(', ')}` : 'woken: none';
          const warn = res.unknown.length > 0 ? ` | unknown mentions: ${res.unknown.map((n) => `@${n}`).join(', ')}` : '';
          const fail = res.failed.length > 0 ? ` | delivery warnings: ${res.failed.join('; ')}` : '';
          return { ok: true, text: `Posted #${res.post.id} (${woken}${warn}${fail}).` };
        }

        throw new Error(`Unknown swarm_board action "${args.action}".`);
      },
    })
  );

  return disposers;
}

/**
 * 注册按会话动态计算的 systemPrompt section：
 * - 普通未激活 Swarm 的会话返回 ""（完全不注入、零 token 开销）
 * - 活跃 Swarm 协调者与 Worker 分别拿到精准的角色规范
 */
export function registerSwarmSystemPrompt(spCtx, runtime, store) {
  if (typeof spCtx?.systemPrompt?.section !== 'function') return () => {};
  return spCtx.systemPrompt.section({
    name: 'dsh-swarm:role',
    order: 610,
    interpolate: false,
    text: (assembleCtx) => {
      const sessionId = assembleCtx?.session?.id;
      if (!sessionId) return '';
      const hit = store.resolveBySessionId(sessionId);
      if (hit && hit.swarm.active) {
        const rec = hit.swarm.members[hit.memberName];
        if (!rec || rec.status === 'killed') return '';
        if (rec.role === 'coordinator') {
          return buildCoordinatorPrompt(store.snapshotOf(hit.swarm));
        }
        return buildWorkerPrompt(hit.swarm, rec);
      }
      // 刚在 inbox/claimed 捕获到 /swarm 意图（pre-step 激活前）的兜底识别
      const pending = runtime.getPendingIntent(sessionId);
      if (pending && pending.kind === 'start') {
        return buildCoordinatorPrompt({
          title: pending.goal.slice(0, 48) || 'Swarm',
          goal: pending.goal,
          members: [],
          board: [],
        });
      }
      return '';
    },
  });
}
