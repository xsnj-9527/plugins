// @ts-check
/**
 * 顶部会话状态岛活动源（sessionPanelActivities）与输入栏 Swarm 快捷武装开关（conversation.input.left）。
 */

import React, { useEffect, useState } from 'react';
import { SwarmGlyph } from './icons.jsx';
import { getSessionHub, requestFocusMember, sendSwarmAction } from './store.js';
import { resolveMemberVisual } from './SwarmPane.jsx';

export function SwarmTabTitle({ useTabInfo }) {
  const info = typeof useTabInfo === 'function' ? useTabInfo() : null;
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
      <SwarmGlyph size={14} />
      <span>{info?.tab?.title || '蜂群'}</span>
    </span>
  );
}

export function SwarmComposerToggle({ sessionId, openSwarmTab, useSession }) {
  const isSubagent = typeof useSession === 'function' ? Boolean(useSession((s) => s?.subagent)) : false;
  const isRemoved = typeof useSession === 'function' ? Boolean(useSession((s) => s?.removed)) : false;
  const [, setTick] = useState(0);
  const [hub, setHub] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!sessionId || isSubagent || isRemoved) {
      setHub(null);
      return undefined;
    }
    const h = getSessionHub(sessionId);
    setHub(h);
    return h.subscribe(() => setTick((v) => v + 1));
  }, [sessionId, isSubagent, isRemoved]);

  if (!sessionId || isSubagent || isRemoved) return null;

  const active = Boolean(hub?.swarm?.active);
  const armed = Boolean(hub?.armed);
  const engaged = active || armed;

  const handleClick = async () => {
    if (active) {
      openSwarmTab?.(sessionId);
      return;
    }
    setBusy(true);
    try {
      await sendSwarmAction({ sessionId, action: 'arm', armed: !armed });
      if (!armed) openSwarmTab?.(sessionId);
    } catch {
      // 忽略网络瞬断
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      className="sw-composer-pill"
      data-engaged={engaged ? 'true' : 'false'}
      disabled={busy}
      onClick={() => void handleClick()}
      title={active ? '打开蜂群侧栏面板' : armed ? '已开启蜂群武装态（点击取消）' : '为下条消息开启多智能体蜂群'}
    >
      <SwarmGlyph size={13} />
      <span>{active ? '蜂群进行中' : armed ? '蜂群就绪' : '蜂群'}</span>
    </button>
  );
}

/** 将活跃 Swarm 成员注册为顶部 Session Island 活动项。 */
export function registerSessionIsland(ctx, openSwarmTab) {
  const disposers = [];

  if (typeof ctx.inject === 'function') {
    ctx.inject(['sessionPanelActivities'], (spCtx) => {
      spCtx.effect(
        () =>
          spCtx.sessionPanelActivities.register({
            id: 'dsh-swarm-workers',
            order: 185,
            showOnIsland: true,
            title: () => '蜂群成员',
            observe: (sessionId) => {
              const hub = getSessionHub(sessionId);
              const actionCache = new Map();
              const actionFor = (name) => {
                if (!actionCache.has(name)) {
                  actionCache.set(name, {
                    kind: 'goto',
                    onClick: () => {
                      openSwarmTab?.(sessionId);
                      requestFocusMember(sessionId, name);
                    },
                  });
                }
                return actionCache.get(name);
              };

              const compute = () => {
                const sw = hub.swarm;
                if (!sw?.active || !Array.isArray(sw.members)) return [];
                return sw.members
                  .filter((m) => m.role === 'worker' && m.status !== 'killed')
                  .map((m) => {
                    const lv = hub.liveByMember[m.name] ?? m.live;
                    const vis = resolveMemberVisual(m, lv);
                    const status =
                      vis.dot === 'working' ? 'running'
                        : vis.dot === 'error' ? 'failed'
                          : vis.dot === 'done' ? 'done'
                            : 'waiting';
                    return {
                      id: `dsh-swarm:${m.name}`,
                      status,
                      text: `@${m.name} · ${vis.label}`,
                      time: Number.isFinite(lv?.turnStartedAt) ? lv.turnStartedAt : null,
                      action: actionFor(m.name),
                      details: {
                        title: `@${m.name}`,
                        statusText: vis.label,
                        description: [lv?.thinkingPreview || lv?.lastAction || m.brief || ''].filter(Boolean),
                        usage: lv?.tokens?.total > 0
                          ? { tokens: lv.tokens.total, durationMs: lv.totalActiveMs || undefined }
                          : undefined,
                      },
                    };
                  });
              };

              let cached = compute();
              return {
                getSnapshot: () => cached,
                subscribe: (listener) => {
                  const unsub = hub.subscribe(() => {
                    cached = compute();
                    listener();
                  });
                  cached = compute();
                  return unsub;
                },
              };
            },
          }),
        'dsh-swarm: session panel activity'
      );
    });
  }

  if (ctx.slots?.inject) {
    disposers.push(
      ctx.slots.inject('conversation.session.panel.activity.icon', () =>
        ctx.slots.register(
          { name: 'conversation.session.panel.activity.icon', key: 'dsh-swarm-workers' },
          () => <SwarmGlyph size={15} />
        )
      )
    );
  }

  return () => {
    for (const d of disposers) {
      try { d(); } catch {}
    }
  };
}
