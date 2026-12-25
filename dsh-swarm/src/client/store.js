// @ts-check
/**
 * 浏览器端 Per-Session Swarm 实时状态仓库：
 * - 单会话复用一条 SSE 连接（引用计数，订阅归零自动断开，杜绝泄漏）
 * - 统一管理 snapshot、实时流式 telemetry、armed 武装态、可用模型列表与焦点跳转
 */

const hubs = new Map();
const focusListeners = new Set();
let onActivatedCallback = null;

export function setOnSwarmActivated(fn) {
  onActivatedCallback = typeof fn === 'function' ? fn : null;
}

export function requestFocusMember(sessionId, memberName) {
  for (const fn of focusListeners) {
    try { fn(sessionId, memberName); } catch {}
  }
}

export function subscribeFocusMember(fn) {
  focusListeners.add(fn);
  return () => { focusListeners.delete(fn); };
}

async function apiJson(url, opts = {}) {
  const res = await fetch(url, {
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
    ...opts,
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.ok) {
    throw new Error(data?.error || `HTTP ${res.status}`);
  }
  return data;
}

export async function postHumanBoard(sessionId, message) {
  return apiJson('/dsh-swarm/api/post', {
    method: 'POST',
    body: JSON.stringify({ sessionId, message }),
  });
}

export async function switchMemberModel(sessionId, name, model) {
  return apiJson('/dsh-swarm/api/model', {
    method: 'POST',
    body: JSON.stringify({ sessionId, name, model }),
  });
}

export async function sendSwarmAction(payload) {
  return apiJson('/dsh-swarm/api/action', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchAvailableModels() {
  const data = await apiJson('/dsh-swarm/api/models');
  return Array.isArray(data.models) ? data.models : [];
}

export async function fetchMemberDetail(sessionId, name) {
  return apiJson(
    `/dsh-swarm/api/member?sessionId=${encodeURIComponent(sessionId)}&name=${encodeURIComponent(name)}`
  );
}

export function getSessionHub(sessionId) {
  let hub = hubs.get(sessionId);
  if (hub) return hub;

  hub = {
    sessionId,
    swarm: null,
    viewingMember: null,
    armed: false,
    loaded: false,
    liveByMember: {},
    streamByMember: {},
    listeners: new Set(),
    es: null,
    retryTimer: null,
    refs: 0,
    notify() {
      for (const fn of this.listeners) {
        try { fn(); } catch {}
      }
    },
    applySnapshot(nextSwarm, viewingMember, armed, fromSse = false) {
      const prevActive = Boolean(this.swarm?.active);
      const nextActive = Boolean(nextSwarm?.active);
      const wasLoaded = this.loaded;
      this.loaded = true;
      this.swarm = nextSwarm ?? null;
      if (viewingMember !== undefined) this.viewingMember = viewingMember ?? null;
      if (armed !== undefined) this.armed = Boolean(armed);
      else if (nextActive) this.armed = false;

      if (this.swarm && Array.isArray(this.swarm.members)) {
        const names = new Set();
        for (const m of this.swarm.members) {
          names.add(m.name);
          if (m.live) this.liveByMember[m.name] = m.live;
          if (m.status !== 'working') delete this.streamByMember[m.name];
        }
        for (const k of Object.keys(this.streamByMember)) {
          if (!names.has(k)) delete this.streamByMember[k];
        }
      } else {
        this.streamByMember = {};
      }

      if (fromSse && wasLoaded && !prevActive && nextActive && onActivatedCallback) {
        try { onActivatedCallback(this.sessionId); } catch {}
      }
      this.notify();
    },
    applyTelemetry(payload) {
      const name = payload?.memberName;
      if (!name) return;
      if (payload.live) this.liveByMember[name] = payload.live;
      this.streamByMember[name] = payload.streaming ?? null;
      this.notify();
    },
    start() {
      if (this.es || typeof fetch !== 'function') return;
      void fetch(`/dsh-swarm/api/state?sessionId=${encodeURIComponent(this.sessionId)}`, { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (this.refs > 0 && data?.ok && !this.loaded) {
            this.applySnapshot(data.swarm, data.viewingMember, data.armed, false);
          }
        })
        .catch(() => {});

      const connect = () => {
        if (this.refs <= 0 || typeof EventSource === 'undefined') return;
        const es = new EventSource(`/dsh-swarm/api/events?sessionId=${encodeURIComponent(this.sessionId)}`);
        this.es = es;
        es.onmessage = (ev) => {
          if (this.refs <= 0) return;
          try {
            const msg = JSON.parse(ev.data);
            if (msg.type === 'telemetry') {
              this.applyTelemetry(msg);
            } else if (msg.type === 'arm') {
              this.armed = Boolean(msg.armed);
              this.notify();
            } else {
              this.applySnapshot(msg.swarm, msg.viewingMember, msg.armed, true);
            }
          } catch {}
        };
        es.onerror = () => {
          if (this.es === es) {
            es.close();
            this.es = null;
          }
          if (this.refs > 0 && !this.retryTimer) {
            this.retryTimer = setTimeout(() => {
              this.retryTimer = null;
              connect();
            }, 2500);
          }
        };
      };
      connect();
    },
    stop() {
      if (this.retryTimer) {
        clearTimeout(this.retryTimer);
        this.retryTimer = null;
      }
      if (this.es) {
        this.es.close();
        this.es = null;
      }
    },
    subscribe(listener) {
      this.listeners.add(listener);
      this.refs += 1;
      if (this.refs === 1) {
        hubs.set(this.sessionId, this);
        this.start();
      }
      return () => {
        this.listeners.delete(listener);
        this.refs = Math.max(0, this.refs - 1);
        if (this.refs === 0) {
          this.stop();
          if (hubs.get(this.sessionId) === this) hubs.delete(this.sessionId);
        }
      };
    },
  };

  hubs.set(sessionId, hub);
  return hub;
}

export function disposeAllHubs() {
  for (const hub of hubs.values()) hub.stop();
  hubs.clear();
}
