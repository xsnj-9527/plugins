// @ts-check
/**
 * Swarm 实时遥测追踪器：
 * 订阅 DSH 官方 `agent/assistant-stream`、`agent/status` 与 `session/event`，
 * 为每个成员实时提取：
 * - 当前阶段（thinking / tool / responding / idle / error）
 * - 实时流式 Thinking 与回复片段（含节流推送，避免高频 SSE 抖动）
 * - 最近工具调用记录（名称、精简入参、输出预览、耗时、成功/失败状态）
 * - 累计 Token 消耗、步数与实时生成速率（tok/s）
 */

const MAX_TRACE_ITEMS = 60;
const MAX_STREAM_CHARS = 12000;
const EMIT_THROTTLE_MS = 90;

function trimPreview(text, maxChars = 160) {
  const s = String(text ?? '').replace(/\s+/g, ' ').trim();
  return s.length <= maxChars ? s : `${s.slice(0, maxChars - 1)}…`;
}

function safeJsonPreview(value, maxChars = 240) {
  if (value === undefined || value === null) return '';
  if (typeof value === 'string') return trimPreview(value, maxChars);
  try {
    return trimPreview(JSON.stringify(value), maxChars);
  } catch {
    return '';
  }
}

export class SwarmTelemetry {
  constructor() {
    /** @type {Map<string, any>} sessionId -> member telemetry bucket */
    this.buckets = new Map();
    /** @type {Set<(payload: any) => void>} */
    this.listeners = new Set();
    /** @type {Map<string, ReturnType<typeof setTimeout>>} */
    this.throttleTimers = new Map();
  }

  subscribe(listener) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  _ensure(sessionId, meta = {}) {
    let bucket = this.buckets.get(sessionId);
    if (!bucket) {
      bucket = {
        sessionId,
        rootSessionId: meta.rootSessionId || '',
        memberName: meta.memberName || '',
        phase: 'idle',
        step: 0,
        turnStartedAt: null,
        totalActiveMs: 0,
        lastError: '',
        lastAction: '',
        thinkingPreview: '',
        activeTools: [],
        tokens: { input: 0, output: 0, cacheRead: 0, total: 0 },
        speed: { tps: 0, estimated: false },
        streaming: { thinking: '', text: '', active: false },
        trace: [],
        lastSeenSeq: -1,
        _streamStartMs: 0,
        _streamChars: 0,
      };
      this.buckets.set(sessionId, bucket);
    } else {
      if (meta.rootSessionId) bucket.rootSessionId = meta.rootSessionId;
      if (meta.memberName) bucket.memberName = meta.memberName;
    }
    return bucket;
  }

  _emitNow(bucket) {
    const payload = {
      type: 'telemetry',
      rootSessionId: bucket.rootSessionId,
      memberName: bucket.memberName,
      sessionId: bucket.sessionId,
      live: this.getLiveSummary(bucket.sessionId),
      streaming: { ...bucket.streaming },
    };
    for (const fn of this.listeners) {
      try { fn(payload); } catch {}
    }
  }

  _scheduleEmit(bucket, immediate = false) {
    if (immediate) {
      const pending = this.throttleTimers.get(bucket.sessionId);
      if (pending) {
        clearTimeout(pending);
        this.throttleTimers.delete(bucket.sessionId);
      }
      this._emitNow(bucket);
      return;
    }
    if (this.throttleTimers.has(bucket.sessionId)) return;
    const timer = setTimeout(() => {
      this.throttleTimers.delete(bucket.sessionId);
      this._emitNow(bucket);
    }, EMIT_THROTTLE_MS);
    timer.unref?.();
    this.throttleTimers.set(bucket.sessionId, timer);
  }

  _pushTrace(bucket, item) {
    bucket.trace.push({
      id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      ...item,
    });
    if (bucket.trace.length > MAX_TRACE_ITEMS) {
      bucket.trace = bucket.trace.slice(-MAX_TRACE_ITEMS);
    }
  }

  /** 绑定对单个活体 Agent 的实时观察，返回幂等清理函数。 */
  observeAgent(rootSessionId, memberName, agent) {
    if (!agent?.id || !agent?.ctx?.on) return () => {};
    const bucket = this._ensure(agent.id, { rootSessionId, memberName });
    const disposers = [];

    if (agent.status === 'running') {
      bucket.phase = 'thinking';
      bucket.turnStartedAt = bucket.turnStartedAt || Date.now();
    }

    disposers.push(
      agent.ctx.on('agent/status', ({ status }) => {
        if (status === 'running') {
          bucket.phase = 'thinking';
          bucket.lastError = '';
          bucket.turnStartedAt = Date.now();
          bucket.streaming = { thinking: '', text: '', active: true };
          bucket._streamStartMs = Date.now();
          bucket._streamChars = 0;
        } else {
          if (bucket.turnStartedAt) {
            bucket.totalActiveMs += Math.max(0, Date.now() - bucket.turnStartedAt);
            bucket.turnStartedAt = null;
          }
          bucket.phase = 'idle';
          bucket.activeTools = [];
          bucket.streaming.active = false;
        }
        this._scheduleEmit(bucket, true);
      })
    );

    disposers.push(
      agent.ctx.on('agent/assistant-stream', ({ frame }) => {
        if (!frame || typeof frame !== 'object') return;
        const kind = frame.type || frame.kind;
        if (kind === 'start') {
          bucket.step += 1;
          bucket.phase = 'thinking';
          bucket.streaming = { thinking: '', text: '', active: true };
          bucket._streamStartMs = Date.now();
          bucket._streamChars = 0;
          this._scheduleEmit(bucket, true);
          return;
        }
        if (kind === 'end') {
          bucket.streaming.active = false;
          this._scheduleEmit(bucket, true);
          return;
        }

        // 兼容 chunk 包装与平铺两种帧结构
        const chunk = frame.chunk && typeof frame.chunk === 'object' ? frame.chunk : frame;
        const ctype = chunk.type;

        if (ctype === 'thinking-delta' || ctype === 'reasoning-delta' || ctype === 'thinking') {
          const delta = typeof chunk.text === 'string' ? chunk.text : (chunk.delta || '');
          if (delta) {
            bucket.phase = 'thinking';
            bucket.streaming.active = true;
            bucket.streaming.thinking = (bucket.streaming.thinking + delta).slice(-MAX_STREAM_CHARS);
            bucket.thinkingPreview = trimPreview(bucket.streaming.thinking.slice(-300), 160);
            bucket._streamChars += delta.length;
            this._updateSpeed(bucket);
            this._scheduleEmit(bucket);
          }
        } else if (ctype === 'text-delta' || ctype === 'text') {
          const delta = typeof chunk.text === 'string' ? chunk.text : (chunk.delta || '');
          if (delta) {
            bucket.phase = 'responding';
            bucket.streaming.active = true;
            bucket.streaming.text = (bucket.streaming.text + delta).slice(-MAX_STREAM_CHARS);
            bucket.lastAction = trimPreview(bucket.streaming.text.slice(-240), 140);
            bucket._streamChars += delta.length;
            this._updateSpeed(bucket);
            this._scheduleEmit(bucket);
          }
        } else if (ctype === 'tool-call-start' || ctype === 'tool_use') {
          const toolName = chunk.name || chunk.toolName || 'tool';
          const callId = chunk.id || chunk.callId || `${toolName}-${Date.now()}`;
          bucket.phase = 'tool';
          bucket.lastAction = `调用 ${toolName}`;
          if (!bucket.activeTools.some((t) => t.callId === callId)) {
            bucket.activeTools.push({
              callId,
              name: toolName,
              startedAt: Date.now(),
              inputPreview: safeJsonPreview(chunk.input ?? chunk.args),
            });
          }
          this._scheduleEmit(bucket, true);
        }
      })
    );

    disposers.push(
      agent.ctx.on('session/event', (session, event) => {
        if (session?.id && session.id !== agent.id) return;
        if (!event || typeof event !== 'object') return;
        if (typeof event.seq === 'number' && event.seq > bucket.lastSeenSeq) {
          bucket.lastSeenSeq = event.seq;
        }

        if (event.type === 'tool/start' || event.type === 'tool/call') {
          const d = event.data || {};
          const toolName = d.name || d.toolName || 'tool';
          const callId = d.callId || d.id || `${toolName}-${event.seq ?? Date.now()}`;
          bucket.phase = 'tool';
          bucket.lastAction = `调用 ${toolName}`;
          const inputPreview = safeJsonPreview(d.input ?? d.args);
          const existing = bucket.activeTools.find((t) => t.callId === callId);
          if (existing) {
            if (inputPreview) existing.inputPreview = inputPreview;
          } else {
            bucket.activeTools.push({ callId, name: toolName, startedAt: Date.now(), inputPreview });
          }
          this._scheduleEmit(bucket, true);
        } else if (event.type === 'tool/result' || event.type === 'tool/end') {
          const d = event.data || {};
          const callId = d.callId || d.id;
          const idx = bucket.activeTools.findIndex((t) => t.callId === callId);
          const popped = idx >= 0 ? bucket.activeTools.splice(idx, 1)[0] : null;
          const toolName = popped?.name || d.name || d.toolName || 'tool';
          const durationMs = popped ? Math.max(0, Date.now() - popped.startedAt) : undefined;
          const isError = Boolean(d.isError || d.error || d.status === 'error');
          this._pushTrace(bucket, {
            kind: 'tool',
            name: toolName,
            input: popped?.inputPreview || safeJsonPreview(d.input),
            output: safeJsonPreview(d.output ?? d.content ?? d.result ?? d.error, 320),
            isError,
            durationMs,
          });
          if (bucket.activeTools.length === 0 && bucket.phase === 'tool') {
            bucket.phase = 'thinking';
          }
          this._scheduleEmit(bucket, true);
        } else if (event.type === 'assistant/message') {
          const msg = event.data?.message || event.data || {};
          const usage = msg.usage || event.data?.usage;
          if (usage && typeof usage === 'object') {
            const inp = Number(usage.inputTokens ?? usage.input_tokens ?? 0);
            const out = Number(usage.outputTokens ?? usage.output_tokens ?? 0);
            const cache = Number(usage.cacheReadTokens ?? usage.cache_read_tokens ?? 0);
            if (Number.isFinite(inp)) bucket.tokens.input += inp;
            if (Number.isFinite(out)) bucket.tokens.output += out;
            if (Number.isFinite(cache)) bucket.tokens.cacheRead += cache;
            bucket.tokens.total = bucket.tokens.input + bucket.tokens.output + bucket.tokens.cacheRead;
          }
          const blocks = Array.isArray(msg.content) ? msg.content : [];
          let thinkingText = '';
          let replyText = '';
          for (const b of blocks) {
            if (!b || typeof b !== 'object') continue;
            if (b.type === 'thinking' && typeof b.thinking === 'string') thinkingText += `${b.thinking}\n`;
            else if (b.type === 'thinking' && typeof b.text === 'string') thinkingText += `${b.text}\n`;
            else if (b.type === 'text' && typeof b.text === 'string') replyText += `${b.text}\n`;
            else if (b.type === 'tool_use') {
              const callId = b.id || `${b.name}-${event.seq}`;
              if (!bucket.activeTools.some((t) => t.callId === callId)) {
                bucket.activeTools.push({
                  callId,
                  name: b.name || 'tool',
                  startedAt: Date.now(),
                  inputPreview: safeJsonPreview(b.input),
                });
              }
            }
          }
          if (thinkingText.trim()) {
            bucket.thinkingPreview = trimPreview(thinkingText, 160);
            this._pushTrace(bucket, { kind: 'thinking', text: thinkingText.trim().slice(0, 3000) });
          }
          if (replyText.trim()) {
            bucket.lastAction = trimPreview(replyText, 140);
            this._pushTrace(bucket, { kind: 'reply', text: replyText.trim().slice(0, 3000) });
          }
          bucket.streaming = { thinking: '', text: '', active: false };
          this._scheduleEmit(bucket, true);
        } else if (event.type === 'turn/end') {
          const reason = event.data?.reason;
          if (reason && typeof reason === 'object' && reason.kind && reason.kind !== 'completed') {
            bucket.lastError = trimPreview(reason.error?.message || reason.message || reason.kind, 200);
            if (reason.kind === 'error') bucket.phase = 'error';
          }
          bucket.streaming.active = false;
          bucket.activeTools = [];
          this._scheduleEmit(bucket, true);
        }
      })
    );

    return () => {
      for (const d of disposers) {
        try { d(); } catch {}
      }
    };
  }

  _updateSpeed(bucket) {
    const elapsedSec = (Date.now() - bucket._streamStartMs) / 1000;
    if (elapsedSec >= 0.4 && bucket._streamChars > 0) {
      // 粗略估算约 3.5 字符 / token
      bucket.speed = {
        tps: Math.round((bucket._streamChars / 3.5) / elapsedSec),
        estimated: true,
      };
    }
  }

  markError(sessionId, message) {
    const bucket = this.buckets.get(sessionId);
    if (!bucket) return;
    bucket.phase = 'error';
    bucket.lastError = trimPreview(message, 200);
    bucket.streaming.active = false;
    bucket.activeTools = [];
    this._pushTrace(bucket, { kind: 'error', text: bucket.lastError });
    this._scheduleEmit(bucket, true);
  }

  markTerminal(sessionId, status) {
    const bucket = this.buckets.get(sessionId);
    if (!bucket) return;
    if (bucket.turnStartedAt) {
      bucket.totalActiveMs += Math.max(0, Date.now() - bucket.turnStartedAt);
      bucket.turnStartedAt = null;
    }
    bucket.phase = status === 'error' ? 'error' : 'idle';
    bucket.streaming.active = false;
    bucket.activeTools = [];
    this._scheduleEmit(bucket, true);
  }

  getLiveSummary(sessionId) {
    const b = this.buckets.get(sessionId);
    if (!b) return null;
    return {
      phase: b.phase,
      step: b.step,
      turnStartedAt: b.turnStartedAt,
      totalActiveMs: b.totalActiveMs,
      lastError: b.lastError,
      lastAction: b.lastAction,
      thinkingPreview: b.thinkingPreview,
      activeTools: b.activeTools.map((t) => ({ name: t.name, inputPreview: t.inputPreview, startedAt: t.startedAt })),
      tokens: { ...b.tokens },
      speed: { ...b.speed },
      lastSeenSeq: b.lastSeenSeq,
    };
  }

  getMemberDetail(sessionId) {
    const b = this.buckets.get(sessionId);
    if (!b) {
      return {
        live: null,
        streaming: { thinking: '', text: '', active: false },
        trace: [],
      };
    }
    return {
      live: this.getLiveSummary(sessionId),
      streaming: { ...b.streaming },
      trace: b.trace.slice(-MAX_TRACE_ITEMS),
    };
  }

  dispose() {
    for (const timer of this.throttleTimers.values()) clearTimeout(timer);
    this.throttleTimers.clear();
    this.listeners.clear();
    this.buckets.clear();
  }
}
