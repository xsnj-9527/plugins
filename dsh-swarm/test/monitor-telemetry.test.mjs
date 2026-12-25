import assert from 'node:assert/strict';
import test from 'node:test';
import { StallMonitor } from '../src/host/monitor.js';
import { SwarmTelemetry } from '../src/host/telemetry.js';

test('StallMonitor nudges pending worker first, escalates on next tick, and sleeps after completion', async () => {
  const nudges = [];
  const escalations = [];
  const baseMs = Date.parse('2026-12-25T10:00:00.000Z');
  const swarm = {
    rootSessionId: 'root-mon',
    active: true,
    completed: false,
    monitorEnabled: true,
    members: {
      coordinator: { name: 'coordinator', role: 'coordinator', status: 'waiting' },
      worker1: { name: 'worker1', role: 'worker', status: 'waiting', donePostId: null },
    },
    board: [
      { id: 1, author: 'coordinator', body: '@worker1 请处理模块 A', mentions: ['worker1'], timestamp: new Date(baseMs).toISOString() },
    ],
  };

  const monitor = new StallMonitor({
    intervalMs: 1000,
    thresholdMs: 60_000,
    getActiveSwarms: () => [swarm],
    onNudge: async (_s, name, post) => { nudges.push({ name, postId: post.id }); },
    onEscalate: async (_s, detail) => { escalations.push(detail); },
  });

  // 尚未超过阈值：不动作
  await monitor.tick(baseMs + 30_000);
  assert.equal(nudges.length, 0);
  assert.equal(escalations.length, 0);

  // 首次超阈值：轻提醒被提及成员
  await monitor.tick(baseMs + 90_000);
  assert.deepEqual(nudges, [{ name: 'worker1', postId: 1 }]);
  assert.equal(escalations.length, 0);

  // 下一周期仍无新帖：升级通知 @coordinator [stall]
  await monitor.tick(baseMs + 150_000);
  assert.equal(escalations.length, 1);

  // 再次巡检同一停滞帖：去重不再重复刷屏
  await monitor.tick(baseMs + 210_000);
  assert.equal(escalations.length, 1);

  // 完成后自动休眠
  swarm.completed = true;
  await monitor.tick(baseMs + 300_000);
  assert.equal(escalations.length, 1);
});

test('SwarmTelemetry tracks streaming thinking, tool calls, tokens, and trace history', () => {
  const listeners = new Map();
  const agent = {
    id: 'worker-tel',
    status: 'idle',
    ctx: {
      on(ev, fn) {
        if (!listeners.has(ev)) listeners.set(ev, new Set());
        listeners.get(ev).add(fn);
        return () => listeners.get(ev)?.delete(fn);
      },
    },
  };
  const emit = (ev, ...args) => { for (const fn of listeners.get(ev) || []) fn(...args); };

  const telemetry = new SwarmTelemetry();
  const emitted = [];
  telemetry.subscribe((p) => emitted.push(p));
  const dispose = telemetry.observeAgent('root-tel', 'coder', agent);

  emit('agent/status', { status: 'running' });
  emit('agent/assistant-stream', { frame: { type: 'start' } });
  emit('agent/assistant-stream', { frame: { type: 'chunk', chunk: { type: 'thinking-delta', text: '分析路由结构...' } } });
  emit('session/event', { id: 'worker-tel' }, { seq: 1, type: 'tool/start', data: { callId: 'c1', name: 'read_file', input: { path: 'a.js' } } });
  emit('session/event', { id: 'worker-tel' }, { seq: 2, type: 'tool/result', data: { callId: 'c1', name: 'read_file', output: 'ok' } });
  emit('session/event', { id: 'worker-tel' }, {
    seq: 3,
    type: 'assistant/message',
    data: {
      message: {
        usage: { inputTokens: 1200, outputTokens: 340, cacheReadTokens: 600 },
        content: [{ type: 'thinking', thinking: '完整思考' }, { type: 'text', text: '已完成分析' }],
      },
    },
  });
  emit('agent/status', { status: 'idle' });

  const detail = telemetry.getMemberDetail('worker-tel');
  assert.equal(detail.live.tokens.total, 2140);
  assert.equal(detail.live.step, 1);
  assert.equal(detail.trace.length, 3); // tool + thinking + reply
  assert.equal(detail.trace[0].kind, 'tool');
  assert.equal(detail.trace[0].name, 'read_file');
  assert.ok(emitted.length > 0);

  dispose();
  telemetry.dispose();
});
