// @ts-check
/**
 * 可组合 `/swarm` 技能 + `agent/pre-step` 激活钩子 + 零 token `/swarm-ctl` 管理指令：
 * - `/swarm` 注册为 `userInvocable: true, modelInvocable: false` 技能，可与 `/engineer` 等其他 `/` 技能任意顺序同条混用
 * - 支持输入栏 Swarm 快捷武装开关（armed session）：开启后下一条普通消息自动激活 Swarm
 * - `/swarm-ctl` 走 `ctx.commands`（不消耗模型 token）支持 status / board / post / title / monitor / stop / clear
 */

import crypto from 'node:crypto';
import { compactText, stripCodeSpans } from '../shared/validation.js';
import { formatBoardText, formatStatusText } from './tools.js';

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

const SWARM_SKILL_CONTENT = [
  'You are activating multi-agent Swarm Coordinator mode.',
  'Decompose the user goal into parallel, non-overlapping slices, spawn workers via `swarm({ action: "add", ... })`, publish the Overview plan via `swarm({ action: "plan", ... })`, and end your turn to wait passively for `@coordinator` updates.',
].join('\n');

const CTL_USAGE =
  'Usage: /swarm-ctl [status | board [N] | post @worker <msg> | title <title> | monitor on|off | stop | clear]';

export function parseInlineSwarmGesture(rawText) {
  const text = String(rawText ?? '');
  const scannable = stripCodeSpans(text);
  if (!/(?:^|\s)\/swarm(?=\s|$)/i.test(scannable)) return null;
  const trimmed = scannable.trim();
  if (/^\/swarm\s+stop$/i.test(trimmed)) return { kind: 'stop', goal: '' };
  if (/^\/swarm\s+clear$/i.test(trimmed)) return { kind: 'clear', goal: '' };
  if (/^\/swarm\s+status$/i.test(trimmed)) return { kind: 'status', goal: '' };

  const parts = text.split(/(```[\s\S]*?```|`[^`\n]+`)/g);
  const cleaned = parts
    .map((part, idx) => (idx % 2 === 1 ? part : part.replace(/(^|\s)\/swarm(?=\s|$)/gi, '$1')))
    .join('')
    .replace(/^[ \t]+/, '')
    .trim();
  return { kind: 'start', goal: cleaned };
}

function extractUserText(content) {
  if (!Array.isArray(content)) return '';
  return content
    .filter((b) => b && b.type === 'text' && typeof b.text === 'string')
    .map((b) => b.text)
    .join('\n')
    .trim();
}

function stripSwarmSkillInjection(messages) {
  if (!Array.isArray(messages)) return [];
  return messages.filter((m) => !(m?.source?.kind === 'skill-invocation' && m?.source?.name === 'swarm'));
}

function buildActivationNotice(postId, goal) {
  return createUserMessage({
    content: [
      {
        type: 'text',
        text: [
          `[Swarm Activated — Board #${postId}]`,
          'You are now the Coordinator of this Swarm. Do NOT implement the entire task solo.',
          goal ? `Goal: ${goal}` : 'Use the user request above as the Swarm goal.',
          '',
          'Next steps:',
          '1. Do at most 1-2 quick read-only checks if needed.',
          '2. Set a concise title with `swarm({ action: "title", title })`.',
          '3. Spawn parallel workers with `swarm({ action: "add", name, brief, workspace })` (omit `model` to inherit your active model; use `workspace: "share"` for concurrent editors).',
          '4. Call `swarm({ action: "plan", goal_title, goal_line, plan_tasks, threads })` to populate the Overview panel.',
          '5. End your turn immediately — you wake automatically when workers post `@coordinator`.',
        ].join('\n'),
      },
    ],
    source: {
      kind: 'dsh-swarm-activation',
      form: 'notice',
      summary: compactText(`Swarm 已启动：${goal || '多智能体协作'}`, 120),
    },
  });
}

/** 注册可组合 `/swarm` 技能（userInvocable=true, modelInvocable=false）。 */
export function registerSwarmSkill(skCtx) {
  if (typeof skCtx?.skills?.register !== 'function') return () => {};
  return skCtx.skills.register({
    name: 'swarm',
    description: '启动多智能体蜂群协作（可与任意其他 /skill 组合使用）',
    source: 'runtime',
    invocation: {
      userInvocable: true,
      modelInvocable: false,
    },
    content: SWARM_SKILL_CONTENT,
  });
}

/** 挂接 `agent/inbox/claimed` 与 `agent/pre-step`，捕获 `/swarm` 或武装态并激活协调者。 */
export function registerSwarmHooks(ctx, runtime, store) {
  const disposers = [];

  disposers.push(
    ctx.on('agent/inbox/claimed', ({ agent, message }) => {
      if (!agent?.id || agent.session?.header?.origin === 'subagent') return;
      if (message?.source?.kind && message.source.kind !== 'user') return;
      const text = extractUserText(message?.content);
      const intent = parseInlineSwarmGesture(text);
      if (intent) {
        runtime.setPendingIntent(agent.id, intent);
      } else if (runtime.isSessionArmed(agent.id)) {
        runtime.setPendingIntent(agent.id, { kind: 'start', goal: text });
      }
    })
  );

  disposers.push(
    ctx.on('agent/pre-step', async (payload, next) => {
      const { agent, messages } = payload || {};
      if (!agent?.id || agent.session?.header?.origin === 'subagent') {
        return next();
      }

      let intent = runtime.getPendingIntent(agent.id);
      if (!intent && Array.isArray(messages)) {
        for (const msg of messages) {
          if (msg?.source?.kind && msg.source.kind !== 'user') continue;
          const parsed = parseInlineSwarmGesture(extractUserText(msg?.content));
          if (parsed) {
            intent = parsed;
            break;
          }
        }
      }
      if (!intent && runtime.consumeArmed(agent.id)) {
        const firstUser = (messages || []).find((m) => !m?.source?.kind || m.source.kind === 'user');
        intent = { kind: 'start', goal: extractUserText(firstUser?.content) };
      }

      runtime.clearPendingIntent(agent.id);
      if (!intent) return next();

      const decision = await next();
      if (decision?.kind === 'reject') return decision;

      if (intent.kind === 'stop') {
        await runtime.stopSwarm(agent.id);
        return decision;
      }
      if (intent.kind === 'clear') {
        await runtime.clearSwarm(agent.id);
        return decision;
      }
      if (intent.kind === 'status') {
        return decision;
      }

      const swarm = runtime.activateSwarm(agent, { goal: intent.goal });
      const post = store.appendPost(swarm, {
        author: 'user',
        body: intent.goal || '(Swarm started)',
        kind: 'goal',
        mentions: ['coordinator'],
      });

      const baseMessages = Array.isArray(decision?.messages)
        ? decision.messages
        : (Array.isArray(messages) ? messages : []);
      const cleaned = stripSwarmSkillInjection(baseMessages);
      return {
        ...(decision && typeof decision === 'object' ? decision : { kind: 'enter' }),
        messages: [...cleaned, buildActivationNotice(post.id, intent.goal)],
      };
    })
  );

  return () => {
    for (const d of disposers) {
      try { d(); } catch {}
    }
  };
}

/** 注册零 token 管理指令 `/swarm-ctl`。 */
export function registerSwarmCtlCommand(cmdCtx, runtime, store) {
  if (typeof cmdCtx?.commands?.register !== 'function') return () => {};
  return cmdCtx.commands.register({
    name: 'swarm-ctl',
    description: '零 token 管理当前会话的 Swarm（status / board / post / title / monitor / stop / clear）',
    input: { hint: 'status | board [N] | post @worker <msg> | title <title> | monitor on|off | stop | clear' },
    async handler({ agent, rawInput, signal }) {
      const input = String(rawInput || '').trim();
      if (!input || input === 'help') {
        return { kind: 'success', text: CTL_USAGE };
      }
      const [subRaw, ...restParts] = input.split(/\s+/);
      const sub = subRaw.toLowerCase();
      const rest = input.slice(subRaw.length).trim();

      const hit = store.resolveBySessionId(agent.id);
      const rootId = hit?.swarm?.rootSessionId || agent.id;

      try {
        if (sub === 'status') {
          const swarm = store.loadIfExists(rootId);
          return { kind: 'success', text: formatStatusText(store.snapshotOf(swarm)) };
        }
        if (sub === 'board') {
          const swarm = store.loadIfExists(rootId);
          if (!swarm) return { kind: 'error', text: 'No Swarm found for this session.' };
          const limit = rest ? Math.max(1, Math.min(100, Number.parseInt(rest, 10) || 20)) : 20;
          return { kind: 'success', text: formatBoardText(swarm.board, 0, limit) };
        }
        if (sub === 'post') {
          if (!rest) return { kind: 'error', text: 'Usage: /swarm-ctl post @worker <message>' };
          const res = await runtime.postHumanMessage(rootId, rest, signal);
          return {
            kind: 'success',
            text: `Posted #${res.post.id} (woken: ${res.woken.map((n) => `@${n}`).join(', ') || 'none'}).`,
          };
        }
        if (sub === 'title') {
          const swarm = store.loadIfExists(rootId);
          if (!swarm) return { kind: 'error', text: 'No Swarm found for this session.' };
          if (!rest) return { kind: 'error', text: 'Usage: /swarm-ctl title <new title>' };
          store.setTitle(swarm, rest);
          return { kind: 'success', text: `Swarm title updated to "${swarm.title}".` };
        }
        if (sub === 'monitor') {
          const swarm = store.loadIfExists(rootId);
          if (!swarm) return { kind: 'error', text: 'No Swarm found for this session.' };
          const flag = rest.toLowerCase();
          if (flag !== 'on' && flag !== 'off') return { kind: 'error', text: 'Usage: /swarm-ctl monitor on|off' };
          store.setMonitorEnabled(swarm, flag === 'on');
          return { kind: 'success', text: `Swarm monitor turned ${flag}.` };
        }
        if (sub === 'stop') {
          const res = await runtime.stopSwarm(rootId);
          return {
            kind: 'success',
            text: res.stopped
              ? `Swarm stopped (interrupted: ${res.interrupted.join(', ') || 'none'}).`
              : 'No active Swarm to stop.',
          };
        }
        if (sub === 'clear') {
          const res = await runtime.clearSwarm(rootId);
          return {
            kind: 'success',
            text: `Swarm cleared (terminated: ${res.cleared.join(', ') || 'none'}).`,
          };
        }
        return { kind: 'error', text: `Unknown subcommand "${sub}".\n${CTL_USAGE}` };
      } catch (err) {
        return { kind: 'error', text: err instanceof Error ? err.message : String(err) };
      }
    },
  });
}
