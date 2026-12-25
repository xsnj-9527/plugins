// @ts-check
/**
 * Swarm 状态与共享留言板持久化存储：
 * - 单会话单文件原子写盘（<dataDir>/swarms/<safeRootId>.json）
 * - 维护成员名册、公共留言板、总览计划（plan）、视觉截图时间线与会话反查索引
 * - 订阅回调用于实时驱动 SSE 推送
 */

import fs from 'node:fs';
import path from 'node:path';
import { extractDoneSummary, extractScreenshots, isDonePost } from '../shared/validation.js';

const MAX_BOARD_POSTS = 500;
const MAX_SCREENSHOTS = 120;

function safeFileId(sessionId) {
  return String(sessionId || 'unknown')
    .replace(/[^A-Za-z0-9._-]/g, '_')
    .slice(0, 120);
}

function atomicWriteJson(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  for (let attempt = 0; attempt < 8; attempt += 1) {
    try {
      fs.renameSync(tmpPath, filePath);
      return;
    } catch (err) {
      if (attempt === 7) {
        try { fs.unlinkSync(tmpPath); } catch {}
        throw err;
      }
    }
  }
}

export class SwarmStore {
  /**
   * @param {string} dataDir
   */
  constructor(dataDir) {
    this.dataDir = path.resolve(dataDir);
    this.swarmsDir = path.join(this.dataDir, 'swarms');
    /** @type {Map<string, any>} rootSessionId -> swarm */
    this.swarms = new Map();
    /** @type {Map<string, { rootSessionId: string, memberName: string }>} sessionId -> member ref */
    this.sessionIndex = new Map();
    /** @type {Set<(swarm: any, event?: any) => void>} */
    this.listeners = new Set();
    /** @type {any} */
    this.telemetry = null;
  }

  setTelemetry(telemetry) {
    this.telemetry = telemetry;
  }

  subscribe(listener) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  emit(swarm, event = { type: 'snapshot' }) {
    for (const fn of this.listeners) {
      try {
        fn(swarm, event);
      } catch {
        // 单个订阅者异常不影响其他监听
      }
    }
  }

  _filePath(rootSessionId) {
    return path.join(this.swarmsDir, `${safeFileId(rootSessionId)}.json`);
  }

  /** 启动时预加载磁盘上的 Swarm 状态索引（不激活任何进程）。 */
  preload() {
    if (!fs.existsSync(this.swarmsDir)) return;
    let files = [];
    try {
      files = fs.readdirSync(this.swarmsDir);
    } catch {
      return;
    }
    for (const file of files) {
      if (!file.endsWith('.json')) continue;
      try {
        const raw = fs.readFileSync(path.join(this.swarmsDir, file), 'utf8');
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed.rootSessionId !== 'string') continue;
        // 进程重启后内存中无运行中成员，把残留 working 归位为 waiting
        for (const m of Object.values(parsed.members || {})) {
          if (m && m.status === 'working') {
            m.status = 'waiting';
          }
        }
        this.swarms.set(parsed.rootSessionId, parsed);
        this._indexSwarm(parsed);
      } catch {
        // 损坏文件跳过，不阻塞宿主启动
      }
    }
  }

  _indexSwarm(swarm) {
    if (!swarm?.rootSessionId) return;
    this.sessionIndex.set(swarm.rootSessionId, {
      rootSessionId: swarm.rootSessionId,
      memberName: 'coordinator',
    });
    for (const member of Object.values(swarm.members || {})) {
      if (member?.sessionId) {
        this.sessionIndex.set(member.sessionId, {
          rootSessionId: swarm.rootSessionId,
          memberName: member.name,
        });
      }
    }
  }

  loadIfExists(rootSessionId) {
    if (!rootSessionId) return null;
    if (this.swarms.has(rootSessionId)) return this.swarms.get(rootSessionId);
    const filePath = this._filePath(rootSessionId);
    if (!fs.existsSync(filePath)) return null;
    try {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      if (!parsed || typeof parsed.rootSessionId !== 'string') return null;
      this.swarms.set(parsed.rootSessionId, parsed);
      this._indexSwarm(parsed);
      return parsed;
    } catch {
      return null;
    }
  }

  resolveBySessionId(sessionId) {
    if (!sessionId) return null;
    const hit = this.sessionIndex.get(sessionId);
    if (hit) {
      const swarm = this.swarms.get(hit.rootSessionId) || this.loadIfExists(hit.rootSessionId);
      if (swarm) return { swarm, memberName: hit.memberName };
    }
    const direct = this.loadIfExists(sessionId);
    if (direct) return { swarm: direct, memberName: 'coordinator' };
    return null;
  }

  listActiveSwarms() {
    return [...this.swarms.values()].filter((s) => s && s.active && !s.completed);
  }

  save(swarm) {
    if (!swarm?.rootSessionId) return;
    this.swarms.set(swarm.rootSessionId, swarm);
    this._indexSwarm(swarm);
    try {
      atomicWriteJson(this._filePath(swarm.rootSessionId), swarm);
    } catch {
      // 持久化失败不崩溃运行态
    }
  }

  /** 创建或重新激活一个根会话的 Swarm。 */
  ensureSwarm(rootSessionId, { title = '', goal = '', provider = '', model = '', reasoningEffort = '', workspacePath = '', monitorEnabled = true } = {}) {
    const existing = this.loadIfExists(rootSessionId);
    const now = new Date().toISOString();
    if (existing && existing.active && !existing.completed) {
      if (title) existing.title = title;
      if (goal && !existing.goal) existing.goal = goal;
      if (existing.members?.coordinator) {
        if (provider) existing.members.coordinator.provider = provider;
        if (model) existing.members.coordinator.model = model;
        if (reasoningEffort !== undefined) existing.members.coordinator.reasoningEffort = reasoningEffort;
        if (workspacePath) existing.members.coordinator.workspacePath = workspacePath;
        existing.members.coordinator.lastActiveAt = now;
      }
      this.save(existing);
      this.emit(existing);
      return existing;
    }

    // 开启全新一轮 Swarm（保留 rootSessionId，但清空上一轮旧索引）
    if (existing) {
      for (const m of Object.values(existing.members || {})) {
        if (m?.sessionId && m.sessionId !== rootSessionId) {
          this.sessionIndex.delete(m.sessionId);
        }
      }
    }

    const derivedTitle =
      String(title || '').trim() ||
      String(goal || '').trim().split(/\r?\n/, 1)[0]?.slice(0, 48).trim() ||
      'Swarm';

    const swarm = {
      version: 1,
      rootSessionId,
      title: derivedTitle,
      goal: String(goal || '').trim(),
      active: true,
      completed: false,
      monitorEnabled: Boolean(monitorEnabled),
      createdAt: now,
      updatedAt: now,
      nextPostId: 1,
      plan: null,
      members: {
        coordinator: {
          name: 'coordinator',
          role: 'coordinator',
          sessionId: rootSessionId,
          addedBy: '',
          parentSessionId: '',
          groupName: '',
          subagentName: '',
          workspaceMode: 'inherit',
          workspacePath: workspacePath || '',
          worktreeRoot: '',
          repoRoot: '',
          branchName: '',
          provider: provider || '',
          model: model || '',
          reasoningEffort: reasoningEffort || '',
          status: 'working',
          brief: '',
          donePostId: null,
          doneSummary: '',
          helpers: [],
          createdAt: now,
          lastActiveAt: now,
          killedAt: null,
        },
      },
      board: [],
      screenshots: [],
    };

    this.save(swarm);
    this.emit(swarm);
    return swarm;
  }

  addMember(swarm, member) {
    swarm.members[member.name] = member;
    if (member.addedBy && swarm.members[member.addedBy]) {
      const parent = swarm.members[member.addedBy];
      if (!Array.isArray(parent.helpers)) parent.helpers = [];
      if (!parent.helpers.includes(member.name)) parent.helpers.push(member.name);
    }
    swarm.updatedAt = new Date().toISOString();
    this.save(swarm);
    this.emit(swarm);
  }

  updateMember(swarm, memberName, patch) {
    const rec = swarm?.members?.[memberName];
    if (!rec) return null;
    Object.assign(rec, patch);
    swarm.updatedAt = new Date().toISOString();
    this.save(swarm);
    this.emit(swarm);
    return rec;
  }

  updatePlan(swarm, plan) {
    swarm.plan = {
      goalTitle: String(plan.goalTitle || swarm.title || '').trim(),
      goalLine: String(plan.goalLine || '').trim(),
      tasks: Array.isArray(plan.tasks) ? plan.tasks : [],
      threads: Array.isArray(plan.threads) ? plan.threads : [],
      updatedAt: new Date().toISOString(),
    };
    if (swarm.plan.goalTitle && (!swarm.title || swarm.title === 'Swarm')) {
      swarm.title = swarm.plan.goalTitle;
    }
    swarm.updatedAt = swarm.plan.updatedAt;
    this.save(swarm);
    this.emit(swarm);
    return swarm.plan;
  }

  setTitle(swarm, title) {
    swarm.title = String(title || '').trim() || swarm.title;
    swarm.updatedAt = new Date().toISOString();
    this.save(swarm);
    this.emit(swarm);
  }

  setMonitorEnabled(swarm, enabled) {
    swarm.monitorEnabled = Boolean(enabled);
    swarm.updatedAt = new Date().toISOString();
    this.save(swarm);
    this.emit(swarm);
  }

  appendPost(swarm, { author, body, kind = 'message', mentions = [], resolveScreenshotPath } = {}) {
    const id = swarm.nextPostId++;
    const timestamp = new Date().toISOString();
    const text = String(body ?? '').trim();
    const done = isDonePost(text);
    const rawShots = extractScreenshots(text);
    const screenshots = [];
    for (const shot of rawShots) {
      const resolved = typeof resolveScreenshotPath === 'function' ? resolveScreenshotPath(shot.path) : shot.path;
      if (!resolved) continue;
      const item = {
        id: `shot-${id}-${screenshots.length + 1}`,
        postId: id,
        author,
        path: resolved,
        caption: shot.caption || path.basename(resolved),
        timestamp,
      };
      screenshots.push(item);
      swarm.screenshots.push(item);
    }
    if (swarm.screenshots.length > MAX_SCREENSHOTS) {
      swarm.screenshots = swarm.screenshots.slice(-MAX_SCREENSHOTS);
    }

    const post = {
      id,
      author,
      body: text,
      kind,
      mentions: [...new Set(mentions)],
      isDone: done,
      screenshots: screenshots.map((s) => ({ id: s.id, path: s.path, caption: s.caption })),
      timestamp,
    };

    swarm.board.push(post);
    if (swarm.board.length > MAX_BOARD_POSTS) {
      swarm.board = swarm.board.slice(-MAX_BOARD_POSTS);
    }

    const authorRec = swarm.members?.[author];
    if (authorRec) {
      authorRec.lastActiveAt = timestamp;
      if (done) {
        authorRec.donePostId = id;
        authorRec.doneSummary = extractDoneSummary(text);
      }
    }

    // 协调者发无 @mention 的 [done] 视为整轮收尾，看门狗自动休眠
    if (author === 'coordinator' && done && post.mentions.length === 0) {
      swarm.completed = true;
    } else if (kind === 'brief' || post.mentions.length > 0) {
      swarm.completed = false;
    }

    swarm.updatedAt = timestamp;
    this.save(swarm);
    this.emit(swarm, { type: 'post', post });
    return post;
  }

  /** 生成面向客户端/工具的安全快照，并融合实时遥测状态。 */
  snapshotOf(swarm) {
    if (!swarm) return null;
    const members = Object.values(swarm.members || {}).map((m) => {
      const live = this.telemetry?.getLiveSummary(m.sessionId) ?? null;
      return {
        name: m.name,
        role: m.role,
        sessionId: m.sessionId,
        addedBy: m.addedBy || '',
        parentSessionId: m.parentSessionId || swarm.rootSessionId,
        groupName: m.groupName || '',
        workspaceMode: m.workspaceMode || 'inherit',
        workspacePath: m.workspacePath || '',
        branchName: m.branchName || '',
        provider: m.provider || '',
        model: m.model || '',
        reasoningEffort: m.reasoningEffort || '',
        status: m.status || 'waiting',
        brief: m.brief || '',
        donePostId: m.donePostId ?? null,
        doneSummary: m.doneSummary || '',
        helpers: Array.isArray(m.helpers) ? [...m.helpers] : [],
        createdAt: m.createdAt,
        lastActiveAt: m.lastActiveAt,
        killedAt: m.killedAt ?? null,
        live,
      };
    });

    return {
      rootSessionId: swarm.rootSessionId,
      title: swarm.title,
      goal: swarm.goal,
      active: Boolean(swarm.active),
      completed: Boolean(swarm.completed),
      monitorEnabled: Boolean(swarm.monitorEnabled),
      createdAt: swarm.createdAt,
      updatedAt: swarm.updatedAt,
      plan: swarm.plan ? structuredClone(swarm.plan) : null,
      members,
      board: swarm.board.slice(-200),
      screenshots: swarm.screenshots.slice(-60),
    };
  }
}
