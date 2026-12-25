// @ts-check
/**
 * 停滞监控看门狗（对标 Antigravity swarm_monitor）：
 * - 仅巡检 active && !completed && monitorEnabled 的 Swarm
 * - 若所有成员都已休眠但存在尚未响应的最新 @mention（超出阈值时间），
 *   第 1 次先轻提醒被提及成员；若下一个周期仍无任何新帖子，升级通知 @coordinator [stall]
 * - 协调者发布无 @mention 的 [done] 后自动休眠，不打扰已完成会话
 */

export class StallMonitor {
  /**
   * @param {{
   *   intervalMs: number,
   *   thresholdMs: number,
   *   getActiveSwarms: () => any[],
   *   onNudge: (swarm: any, targetMemberName: string, post: any) => Promise<void>,
   *   onEscalate: (swarm: any, detail: string) => Promise<void>,
   * }} options
   */
  constructor(options) {
    this.intervalMs = Math.max(1000, options.intervalMs || 30_000);
    this.thresholdMs = Math.max(5000, options.thresholdMs || 180_000);
    this.getActiveSwarms = options.getActiveSwarms;
    this.onNudge = options.onNudge;
    this.onEscalate = options.onEscalate;
    /** @type {Map<string, { lastPostId: number, stage: number }>} */
    this.tracking = new Map();
    this.timer = null;
    this.running = false;
  }

  start() {
    if (this.timer) return () => this.stop();
    this.timer = setInterval(() => {
      void this.tick();
    }, this.intervalMs);
    this.timer.unref?.();
    return () => this.stop();
  }

  stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.tracking.clear();
  }

  resetSwarm(rootSessionId) {
    this.tracking.delete(rootSessionId);
  }

  async tick(nowMs = Date.now()) {
    if (this.running) return;
    this.running = true;
    try {
      const swarms = this.getActiveSwarms() || [];
      for (const swarm of swarms) {
        if (!swarm || !swarm.active || swarm.completed || !swarm.monitorEnabled) {
          this.tracking.delete(swarm?.rootSessionId);
          continue;
        }
        await this._checkOne(swarm, nowMs);
      }
    } finally {
      this.running = false;
    }
  }

  async _checkOne(swarm, nowMs) {
    const members = Object.values(swarm.members || {});
    const liveWorkers = members.filter((m) => m && m.role === 'worker' && m.status !== 'killed');
    if (liveWorkers.length === 0) return;

    // 只要还有任一成员处于 working，就不算全员停滞
    const anyWorking = members.some((m) => m && m.status === 'working');
    if (anyWorking) return;

    const posts = swarm.board || [];
    if (posts.length === 0) return;
    const latest = posts[posts.length - 1];
    if (!latest || latest.author === 'monitor' || latest.author === 'system') return;

    const latestMs = Date.parse(latest.timestamp || '');
    if (!Number.isFinite(latestMs) || nowMs - latestMs < this.thresholdMs) return;

    // 找出最后一个包含具体被提及活体 worker 的帖子
    const pendingWorkers = (latest.mentions || []).filter((name) => {
      const m = swarm.members?.[name];
      return m && m.role === 'worker' && m.status !== 'killed' && !m.donePostId;
    });

    const state = this.tracking.get(swarm.rootSessionId) || { lastPostId: 0, stage: 0 };
    if (state.lastPostId !== latest.id) {
      state.lastPostId = latest.id;
      state.stage = 0;
    }

    if (state.stage === 0 && pendingWorkers.length > 0) {
      state.stage = 1;
      this.tracking.set(swarm.rootSessionId, state);
      await this.onNudge(swarm, pendingWorkers[0], latest);
      return;
    }

    if (state.stage < 2) {
      state.stage = 2;
      this.tracking.set(swarm.rootSessionId, state);
      const waitMin = Math.max(1, Math.round((nowMs - latestMs) / 60_000));
      const waitingNames = pendingWorkers.length > 0
        ? pendingWorkers.map((n) => `@${n}`).join(', ')
        : liveWorkers.filter((w) => !w.donePostId).map((w) => `@${w.name}`).join(', ');
      const detail = waitingNames
        ? `全员休眠已满 ${waitMin} 分钟，最近帖子 #${latest.id} 之后无进展（待完成：${waitingNames}）。请检查状态、重新派工或收尾发布 [done]。`
        : `全员休眠已满 ${waitMin} 分钟，所有 worker 已完成但协调者尚未汇总收尾（最近帖子 #${latest.id}）。`;
      await this.onEscalate(swarm, detail);
    }
  }
}
