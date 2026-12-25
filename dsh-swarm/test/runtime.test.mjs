import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { apply } from '../lib/index.js';

function createMockHostContext(dataDir) {
  const listeners = new Map();
  const tools = new Map();
  const skills = new Map();
  const commands = new Map();
  const promptSections = [];
  const agents = new Map();
  const activations = [];
  const sentMessages = [];
  const prompted = [];
  const selectedModels = [];
  const interrupted = [];
  const effects = [];

  function makeAgentCtx(agentId) {
    const localListeners = new Map();
    return {
      on(event, fn) {
        if (!localListeners.has(event)) localListeners.set(event, new Set());
        localListeners.get(event).add(fn);
        return () => localListeners.get(event)?.delete(fn);
      },
      emitLocal(event, ...args) {
        for (const fn of localListeners.get(event) || []) fn(...args);
      },
    };
  }

  function makeAgent(id, { origin = 'user', cwd = dataDir, provider = 'deepseek', model = 'deepseek-chat' } = {}) {
    let curModel = { provider, model, reasoningEffort: '' };
    const inbox = [];
    const agent = {
      id,
      status: 'idle',
      options: { provider, model },
      session: { id, header: { id, origin, cwd } },
      ctx: makeAgentCtx(id),
      model: {
        current: () => ({ ...curModel }),
        select: (sel) => { curModel = { ...curModel, ...sel }; },
      },
      followup: (msg) => { inbox.push({ mode: 'followup', msg }); },
      steer: (msg) => { inbox.push({ mode: 'steer', msg }); },
      cancel: () => {},
      _inbox: inbox,
    };
    agents.set(id, agent);
    return agent;
  }

  const ctx = {
    agents: {
      get: (id) => agents.get(id),
    },
    subagents: {
      getProvider: (name) => (name === 'spawn' || name === 'fork' ? { name, continuable: true } : undefined),
      async startActivation(spec) {
        const childId = `child-${activations.length + 1}`;
        activations.push({ childId, spec });
        const child = makeAgent(childId, {
          origin: 'subagent',
          cwd: spec.cwd || dataDir,
          provider: spec.agentOptions?.provider || 'deepseek',
          model: spec.agentOptions?.model || 'deepseek-chat',
        });
        child.status = 'running';
        emit('agent/created', { agent: child });
        return { childId, name: spec.name, result: new Promise(() => {}) };
      },
      async sendMessage(sender, targetId, content) {
        sentMessages.push({ from: sender.id, to: targetId, text: content[0]?.text || '' });
      },
      async prompt(req) {
        prompted.push(req);
      },
      async selectModel(childId, sel) {
        selectedModels.push({ childId, sel });
        agents.get(childId)?.model.select(sel);
      },
      interrupt(childId) {
        interrupted.push(childId);
      },
    },
    tools: {
      register(def) {
        tools.set(def.name, def);
        return () => tools.delete(def.name);
      },
    },
    skills: {
      register(def) {
        skills.set(def.name, def);
        return () => skills.delete(def.name);
      },
    },
    commands: {
      register(def) {
        commands.set(def.name, def);
        return () => commands.delete(def.name);
      },
    },
    systemPrompt: {
      section(def) {
        promptSections.push(def);
        return () => {
          const i = promptSections.indexOf(def);
          if (i >= 0) promptSections.splice(i, 1);
        };
      },
    },
    llm: {
      async listProviders() { return ['deepseek', 'xiaomi']; },
      async listModels(p) {
        if (p === 'deepseek') return [{ id: 'deepseek-chat', name: 'DeepSeek Chat' }];
        if (p === 'xiaomi') return [{ id: 'mimo-v2', name: 'MiMo V2' }];
        return [];
      },
    },
    workingDirectory: {
      get: (session) => session?.header?.cwd || dataDir,
    },
    get(key) { return this[key]; },
    on(event, fn) {
      if (!listeners.has(event)) listeners.set(event, new Set());
      listeners.get(event).add(fn);
      return () => listeners.get(event)?.delete(fn);
    },
    inject(deps, cb) {
      if (deps.every((d) => ctx[d] !== undefined)) cb(ctx);
    },
    effect(fn) {
      const d = fn();
      effects.push(d);
      return d;
    },
  };

  function emit(event, ...args) {
    for (const fn of listeners.get(event) || []) fn(...args);
  }

  async function runWaterfall(event, payload) {
    const fns = [...(listeners.get(event) || [])];
    let idx = 0;
    const next = async () => {
      if (idx >= fns.length) return { kind: 'allow', messages: payload.messages };
      const fn = fns[idx++];
      return fn(payload, next);
    };
    return next();
  }

  return {
    ctx,
    tools,
    skills,
    commands,
    promptSections,
    agents,
    activations,
    sentMessages,
    prompted,
    selectedModels,
    interrupted,
    makeAgent,
    emit,
    runWaterfall,
    async disposeAll() {
      for (const d of effects.reverse()) {
        if (typeof d === 'function') await d();
      }
    },
  };
}

test('full Swarm lifecycle via official ctx.subagents: zero normal-session injection, composable /swarm, fork, wakeup, auto-relay, model switch, kill', async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-swarm-rt-'));
  const host = createMockHostContext(dataDir);

  try {
    apply(host.ctx, { dataDir, autoMonitor: false });

    // 1. Registered tools, composable skill (userInvocable=true, modelInvocable=false, valid SkillDefinition), and /swarm-ctl
    assert.ok(host.tools.has('swarm'));
    assert.ok(host.tools.has('swarm_board'));
    assert.equal(host.tools.has('swarm_wait'), false, 'must NOT expose blocking swarm_wait');
    const swarmSkill = host.skills.get('swarm');
    assert.equal(swarmSkill?.invocation?.userInvocable, true);
    assert.equal(swarmSkill?.invocation?.modelInvocable, false);
    assert.equal(typeof swarmSkill?.source, 'string');
    assert.ok(swarmSkill.source.length > 0, 'runtime skill must declare non-empty source for dsh-skill validateDefinition');
    assert.equal(typeof swarmSkill?.content, 'string');
    assert.ok(swarmSkill.content.length > 0);
    assert.ok(host.commands.has('swarm-ctl'));

    const coord = host.makeAgent('root-1');
    const rolePrompt = host.promptSections.find((s) => s.name === 'dsh-swarm:role');
    assert.ok(rolePrompt);

    // 2. Ordinary session gets ZERO prompt injection
    assert.equal(rolePrompt.text({ session: coord.session }), '');

    // 3. Composable `/swarm /engineer 重构登录模块` activates Swarm & strips redundant skill msg
    const userMsg = {
      id: 'm1',
      role: 'user',
      content: [{ type: 'text', text: '/swarm /engineer 重构登录模块' }],
      source: { kind: 'user' },
    };
    const skillInjection = {
      id: 'm2',
      role: 'user',
      content: [{ type: 'text', text: '<skill_content name="swarm">...' }],
      source: { kind: 'skill-invocation', name: 'swarm' },
    };
    host.emit('agent/inbox/claimed', { agent: coord, message: userMsg, turn: 1 });
    const decision = await host.runWaterfall('agent/pre-step', {
      agent: coord,
      messages: [userMsg, skillInjection],
      turn: 1,
      step: 1,
    });
    assert.equal(decision.messages.some((m) => m.source?.kind === 'skill-invocation'), false);
    assert.equal(decision.messages.some((m) => m.source?.kind === 'dsh-swarm-activation'), true);
    assert.match(rolePrompt.text({ session: coord.session }), /Active Swarm Coordinator Mode/);

    // 4. Coordinator adds a forked worker + sharded workers via official ctx.subagents
    const swarmTool = host.tools.get('swarm');
    const boardTool = host.tools.get('swarm_board');

    const addRes = await swarmTool.execute(
      { action: 'add', name: 'api', brief: '实现 JWT 刷新接口', fork: 'coordinator' },
      { agent: coord }
    );
    assert.equal(addRes.ok, true);
    assert.equal(host.activations.length, 1);
    assert.equal(host.activations[0].spec.provider, 'fork');
    assert.equal(host.activations[0].spec.agentOptions, undefined, 'omitting model strictly inherits active model');

    const apiAgent = host.agents.get(host.activations[0].childId);
    assert.match(rolePrompt.text({ session: apiAgent.session }), /Swarm Worker Identity/);

    // 5. Worker posts [done] -> wakes coordinator via ctx.subagents.sendMessage
    const postRes = await boardTool.execute(
      { action: 'post', message: '@coordinator [done] JWT 刷新接口已完成并通过单测' },
      { agent: apiAgent }
    );
    assert.equal(postRes.ok, true);
    assert.equal(host.sentMessages.length, 1);
    assert.equal(host.sentMessages[0].to, 'root-1');

    // 6. Silent worker turn auto-relays closing text on subagent/end
    const addRes2 = await swarmTool.execute(
      { action: 'add', name: 'verifier', brief: '检查测试覆盖率' },
      { agent: coord }
    );
    assert.equal(addRes2.ok, true);
    const verifierId = host.activations[1].childId;
    host.emit('subagent/end', {
      childId: verifierId,
      stopReason: 'completed',
      output: [{ type: 'text', text: '覆盖率 94%，全部通过' }],
    });
    await new Promise((r) => setTimeout(r, 20));
    const boardRead = await boardTool.execute({ action: 'read' }, { agent: coord });
    assert.match(boardRead.text, /\[closing\] 覆盖率 94%/);

    // 7. Live model hot-switching uses official ctx.subagents.selectModel
    const switchRes = await swarmTool.execute(
      { action: 'model', name: 'api', model: 'xiaomi/mimo-v2' },
      { agent: coord }
    );
    assert.equal(switchRes.ok, true);
    assert.equal(host.selectedModels.length, 1);
    assert.deepEqual(host.selectedModels[0].sel, { provider: 'xiaomi', model: 'mimo-v2' });

    // 8. Overview plan updates cleanly
    const planRes = await swarmTool.execute(
      {
        action: 'plan',
        goal_title: '登录鉴权重构',
        goal_line: '迁移令牌刷新并完成验证',
        plan_tasks: [{ name: 'api', label: 'JWT 刷新接口' }],
        threads: [{ id: 'auth', title: '鉴权主线', tasks: ['api', 'verifier'] }],
      },
      { agent: coord }
    );
    assert.equal(planRes.ok, true);

    // 9. Kill terminates worker via ctx.subagents.interrupt
    const killRes = await swarmTool.execute({ action: 'kill', name: 'api' }, { agent: coord });
    assert.equal(killRes.ok, true);
    assert.ok(host.interrupted.includes(apiAgent.id));

    // 10. /swarm-ctl status works at zero token cost
    const ctlRes = await host.commands.get('swarm-ctl').handler({ agent: coord, rawInput: 'status' });
    assert.equal(ctlRes.kind, 'success');
    assert.match(ctlRes.text, /@api \[killed\]/);

    // 11. Rejected pre-step does NOT persist a dirty Swarm record on disk
    const blocked = host.makeAgent('root-rejected');
    const rejectedMsg = {
      id: 'm-rej',
      role: 'user',
      content: [{ type: 'text', text: '/swarm should not persist when rejected' }],
      source: { kind: 'user' },
    };
    host.ctx.on('agent/pre-step', async () => ({ kind: 'reject', reason: 'blocked' }));
    host.emit('agent/inbox/claimed', { agent: blocked, message: rejectedMsg, turn: 1 });
    const rejDecision = await host.runWaterfall('agent/pre-step', {
      agent: blocked,
      messages: [rejectedMsg],
      turn: 1,
      step: 1,
    });
    assert.equal(rejDecision.kind, 'reject');
    assert.equal(
      fs.existsSync(path.join(dataDir, 'swarms', 'root-rejected.json')),
      false,
      'rejected pre-step must not create an empty swarm file'
    );
  } finally {
    await host.disposeAll();
    fs.rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});
