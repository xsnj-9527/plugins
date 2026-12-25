// @ts-check
/**
 * dsh-swarm 浏览器端插件入口：
 * - 注册右侧边栏 `dsh-swarm` 标签页（总览 / 追踪 / 留言板）
 * - 注册顶部会话状态岛活动（sessionPanelActivities）
 * - 注册输入框左侧 Swarm 快捷开关（conversation.input.left）
 * - 激活 Swarm 时自动在右侧栏展开面板，支持一键打开 DSH 原生 subagentchat
 */

import React from 'react';
import { SwarmGlyph } from './icons.jsx';
import { SwarmComposerToggle, SwarmTabTitle, registerSessionIsland } from './SessionIsland.jsx';
import { disposeAllHubs, setOnSwarmActivated } from './store.js';
import { mountSwarmStyles } from './styles.js';
import { SwarmPane } from './SwarmPane.jsx';

const PLUGIN_ID = 'dsh-swarm';
const TAB_KIND = 'dsh-swarm';

export const inject = ['slots', 'sidebarRightTabs'];

export function apply(ctx) {
  ctx.effect(() => mountSwarmStyles(), 'dsh-swarm: styles');
  ctx.effect(() => () => disposeAllHubs(), 'dsh-swarm: session hubs');

  let sidebarRightSvc = ctx.get?.('sidebarRight') || null;
  if (typeof ctx.inject === 'function') {
    ctx.inject(['sidebarRight'], (srCtx) => {
      sidebarRightSvc = srCtx.sidebarRight;
      srCtx.effect(() => () => {
        if (sidebarRightSvc === srCtx.sidebarRight) sidebarRightSvc = null;
      }, 'dsh-swarm: sidebarRight ref');
    });
  }

  const openSwarmTab = (sessionId) => {
    if (!sidebarRightSvc) return;
    try {
      const mounted = sidebarRightSvc.mounted?.getSnapshot?.();
      if (typeof sidebarRightSvc.openTabIn === 'function' && sessionId && mounted && mounted !== sessionId) {
        sidebarRightSvc.openTabIn(sessionId, TAB_KIND);
      } else if (typeof sidebarRightSvc.openTab === 'function') {
        sidebarRightSvc.openTab(TAB_KIND);
      }
    } catch {}
  };

  const canOpenNativeChat = () => {
    if (!sidebarRightSvc?.openResource) return false;
    if (typeof ctx.sidebarRightTabs?.get === 'function') {
      return Boolean(ctx.sidebarRightTabs.get('subagentchat'));
    }
    return true;
  };

  const openNativeChat = (parentSessionId, workerSessionId) => {
    if (!sidebarRightSvc?.openResource || !parentSessionId || !workerSessionId) return;
    const query = new URLSearchParams({ parent: parentSessionId, mode: 'continuable' });
    const addr = `dsh-resource://subagentchat/session/${encodeURIComponent(workerSessionId)}?${query}`;
    sidebarRightSvc.openResource(addr, { kind: 'subagentchat', preferNewPane: true });
  };

  ctx.effect(() => {
    setOnSwarmActivated((sid) => openSwarmTab(sid));
    return () => setOnSwarmActivated(null);
  }, 'dsh-swarm: auto-open on activation');

  ctx.effect(
    () =>
      ctx.sidebarRightTabs.register({
        id: PLUGIN_ID,
        kind: TAB_KIND,
        priority: 'extension',
        title: () => '蜂群',
        guide: [
          {
            id: 'overview',
            order: 20,
            title: () => '蜂群协作',
            description: () => '多智能体总览、流式思考追踪与共享留言板',
            icon: () => React.createElement(SwarmGlyph, { size: 16 }),
          },
        ],
      }),
    'dsh-swarm: right sidebar tab'
  );

  ctx.effect(
    () =>
      ctx.slots.inject('sidebar.right.pane.tab', () =>
        ctx.slots.register(
          {
            name: 'sidebar.right.pane.tab',
            key: PLUGIN_ID,
            inject: () => ({ openNativeChat, canOpenNativeChat }),
          },
          SwarmPane
        )
      ),
    'dsh-swarm: right sidebar body'
  );

  ctx.effect(
    () =>
      ctx.slots.inject('sidebar.right.pane.tab.title', () =>
        ctx.slots.register(
          { name: 'sidebar.right.pane.tab.title', key: PLUGIN_ID },
          SwarmTabTitle
        )
      ),
    'dsh-swarm: right sidebar title'
  );

  ctx.effect(
    () =>
      ctx.slots.inject('conversation.input.left', () =>
        ctx.slots.register(
          {
            name: 'conversation.input.left',
            id: PLUGIN_ID,
            inject: () => ({ openSwarmTab }),
          },
          SwarmComposerToggle
        )
      ),
    'dsh-swarm: composer toggle'
  );

  ctx.effect(() => registerSessionIsland(ctx, openSwarmTab), 'dsh-swarm: session island');
}
