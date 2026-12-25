// @ts-check
/**
 * Swarm 右侧边栏主面板（macOS 设计语言 + 《杏花》色板 + 包豪斯几何头像）：
 * - 总览（目标与进度 + 工作分组 Threads + 实时成员卡片 + 截图时间线）
 * - 思考追踪（单成员实时流式 Thinking / Tool Call / Trace + 热切模型 + 中断/唤醒/终止 + 一键原生子会话）
 * - 留言板（共享消息时间流 + 人类 @mention 直发框）
 */

import React, { useEffect, useMemo, useState } from 'react';
import { BauhausAvatar, IconBranch, IconClose, IconExternal, IconSend, IconStop, SwarmGlyph } from './icons.jsx';
import {
  fetchAvailableModels,
  fetchMemberDetail,
  getSessionHub,
  postHumanBoard,
  sendSwarmAction,
  subscribeFocusMember,
  switchMemberModel,
} from './store.js';

function formatTokens(n) {
  if (!Number.isFinite(n) || n <= 0) return '';
  if (n < 1000) return `${n} tok`;
  if (n < 1_000_000) return `${(n / 1000).toFixed(1)}k tok`;
  return `${(n / 1_000_000).toFixed(2)}M tok`;
}

function formatDuration(ms) {
  if (!Number.isFinite(ms) || ms < 1000) return '';
  const sec = Math.floor(ms / 1000);
  if (sec < 60) return `${sec}s`;
  const min = Math.floor(sec / 60);
  return `${min}m ${sec % 60}s`;
}

function formatClock(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export function resolveMemberVisual(member, live) {
  if (member.status === 'killed') return { dot: 'killed', label: '已终止', tone: '' };
  if (live?.phase === 'error' || live?.lastError) return { dot: 'error', label: '异常', tone: 'coral' };
  if (member.status === 'working') {
    if (live?.activeTools?.length > 0) {
      return { dot: 'working', label: `工具 · ${live.activeTools[0].name}`, tone: 'celadon' };
    }
    if (live?.phase === 'responding') return { dot: 'working', label: '回复中', tone: 'celadon' };
    return { dot: 'working', label: '思考中', tone: 'ochre' };
  }
  if (member.donePostId) return { dot: 'done', label: '已完成', tone: 'sprout' };
  return { dot: 'waiting', label: '休眠', tone: '' };
}

function renderFormattedBody(text) {
  const parts = String(text || '').split(/(@[a-z0-9][a-z0-9_-]*)/gi);
  return parts.map((part, i) =>
    part.startsWith('@')
      ? <span key={i} className="sw-mention-tag">{part}</span>
      : <React.Fragment key={i}>{part}</React.Fragment>
  );
}

/**
 * 支持两种模式：
 * 1) 真实 DSH 运行时（通过 sessionId 自动订阅 SSE hub）
 * 2) 静态预览模式（通过 previewState 直接注入数据用于无头视觉渲染校验）
 */
export function SwarmPane({
  sessionId,
  openNativeChat,
  canOpenNativeChat,
  useDocumentPortal,
  previewState = null,
}) {
  const DocumentPortal = typeof useDocumentPortal === 'function' ? useDocumentPortal() : null;
  const [, setTick] = useState(0);
  const [hub, setHub] = useState(null);
  const [tab, setTab] = useState(previewState?.initialTab || 'overview');
  const [selectedName, setSelectedName] = useState(previewState?.initialMember || 'coordinator');
  const [memberDetail, setMemberDetail] = useState(previewState?.memberDetail || null);
  const [models, setModels] = useState(previewState?.models || []);
  const [boardFilter, setBoardFilter] = useState('all');
  const [boardDraft, setBoardDraft] = useState('');
  const [nudgeDraft, setNudgeDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [confirmKill, setConfirmKill] = useState(null);
  const [showKilled, setShowKilled] = useState(false);
  const [lightbox, setLightbox] = useState(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (previewState || !sessionId) return undefined;
    const h = getSessionHub(sessionId);
    setHub(h);
    const unsub = h.subscribe(() => setTick((v) => v + 1));
    const unsubFocus = subscribeFocusMember((sid, name) => {
      if (sid === sessionId && name) {
        setSelectedName(name);
        setTab('inspector');
      }
    });
    return () => {
      unsub();
      unsubFocus();
    };
  }, [sessionId, previewState]);

  const swarm = previewState ? previewState.swarm : (hub?.swarm ?? null);
  const armed = previewState ? Boolean(previewState.armed) : Boolean(hub?.armed);
  const liveByMember = previewState ? (previewState.liveByMember || {}) : (hub?.liveByMember || {});
  const streamByMember = previewState ? (previewState.streamByMember || {}) : (hub?.streamByMember || {});

  const members = useMemo(() => (Array.isArray(swarm?.members) ? swarm.members : []), [swarm]);
  const liveMembers = useMemo(() => members.filter((m) => m.status !== 'killed'), [members]);
  const killedMembers = useMemo(() => members.filter((m) => m.status === 'killed'), [members]);
  const workingCount = useMemo(() => liveMembers.filter((m) => m.status === 'working').length, [liveMembers]);
  const workers = useMemo(() => liveMembers.filter((m) => m.role === 'worker'), [liveMembers]);
  const doneWorkers = useMemo(() => workers.filter((w) => Boolean(w.donePostId)).length, [workers]);

  // 活跃成员计时刷新
  useEffect(() => {
    if (previewState || workingCount === 0) return undefined;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [workingCount, previewState]);

  // 切到追踪页时拉取所选成员详细轨迹与模型清单
  useEffect(() => {
    if (previewState || tab !== 'inspector' || !sessionId || !swarm) return;
    let cancelled = false;
    void fetchMemberDetail(sessionId, selectedName)
      .then((d) => { if (!cancelled) setMemberDetail(d); })
      .catch(() => {});
    if (models.length === 0) {
      void fetchAvailableModels()
        .then((list) => { if (!cancelled) setModels(list); })
        .catch(() => {});
    }
    return () => { cancelled = true; };
  }, [tab, selectedName, sessionId, swarm?.updatedAt, previewState]);

  // Escape 关闭灯箱
  useEffect(() => {
    if (!lightbox) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setLightbox(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightbox]);

  const inspectMember = (name) => {
    setSelectedName(name);
    setConfirmKill(null);
    setTab('inspector');
  };

  const runAction = async (fn) => {
    if (previewState) return;
    setBusy(true);
    setError('');
    try {
      await fn();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleToggleArm = () => runAction(() => sendSwarmAction({ sessionId, action: 'arm', armed: !armed }));
  const handleStopSwarm = () => runAction(() => sendSwarmAction({ sessionId, action: 'stop' }));

  const handleSendBoard = async () => {
    const text = boardDraft.trim();
    if (!text) return;
    await runAction(async () => {
      await postHumanBoard(sessionId, text);
      setBoardDraft('');
    });
  };

  const handleNudge = async (memberName) => {
    const text = nudgeDraft.trim();
    if (!text) return;
    const payload = text.includes(`@${memberName}`) ? text : `@${memberName} ${text}`;
    await runAction(async () => {
      await postHumanBoard(sessionId, payload);
      setNudgeDraft('');
    });
  };

  // ── 空状态（当前会话未启动 Swarm） ──
  if (!swarm) {
    return (
      <div className="sw-root">
        <div className="sw-empty">
          <BauhausAvatar name="coordinator" role="coordinator" size={44} status={armed ? 'working' : 'none'} />
          <div className="sw-empty-title">多智能体蜂群协作</div>
          <div className="sw-empty-desc">
            在对话中输入 <code>/swarm &lt;任务目标&gt;</code>，或点击下方开启蜂群武装态，下一条消息将自动拆分并调度并行子代理协作。
          </div>
          <button
            type="button"
            className={`sw-btn ${armed ? 'sw-btn-primary' : ''}`}
            disabled={busy}
            onClick={handleToggleArm}
          >
            <SwarmGlyph size={13} />
            {armed ? '已武装 · 下条消息启动蜂群' : '为下条消息开启蜂群'}
          </button>
        </div>
      </div>
    );
  }

  const posts = Array.isArray(swarm.board) ? swarm.board : [];
  const shots = Array.isArray(swarm.screenshots) ? swarm.screenshots : [];
  const taskLabelMap = new Map((swarm.plan?.tasks || []).map((t) => [t.name, t.label]));
  const threads = Array.isArray(swarm.plan?.threads) ? swarm.plan.threads : [];
  const groupedNames = new Set(threads.flatMap((th) => th.tasks || []));
  const ungroupedMembers = liveMembers.filter((m) => !groupedNames.has(m.name));
  const selectedMember = members.find((m) => m.name === selectedName) || members[0] || null;

  const renderMemberRow = (m) => {
    const lv = liveByMember[m.name] ?? m.live;
    const vis = resolveMemberVisual(m, lv);
    const taskLabel = taskLabelMap.get(m.name);
    const previewText =
      lv?.thinkingPreview ||
      lv?.lastAction ||
      m.doneSummary ||
      taskLabel ||
      m.brief ||
      (m.role === 'coordinator' ? '统筹拆解与结果验收' : '');
    const elapsed = lv?.turnStartedAt ? formatDuration(now - lv.turnStartedAt) : formatDuration(lv?.totalActiveMs);
    const tok = formatTokens(lv?.tokens?.total);
    const route = m.model || '';

    return (
      <button
        key={m.name}
        type="button"
        className="sw-group-item"
        onClick={() => inspectMember(m.name)}
      >
        <BauhausAvatar name={m.name} role={m.role} size={28} status={vis.dot} />
        <div className="sw-member-body">
          <div className="sw-member-top">
            <span className="sw-member-name-wrap">
              <span className="sw-member-name">@{m.name}</span>
              {m.role === 'coordinator' ? <span className="sw-badge">协调者</span> : null}
            </span>
            <span className="sw-member-phase" data-tone={vis.tone}>{vis.label}</span>
          </div>
          {previewText ? <div className="sw-member-preview">{previewText}</div> : null}
          <div className="sw-member-foot">
            {route ? <span>{route}</span> : null}
            {m.branchName ? (
              <span className="sw-branch-tag" title={m.branchName}>
                <IconBranch size={11} />
                {m.branchName.split('/').pop()}
              </span>
            ) : null}
            {tok ? <span>{tok}</span> : null}
            {elapsed ? <span>{elapsed}</span> : null}
          </div>
        </div>
      </button>
    );
  };

  const renderOverview = () => {
    const pct = workers.length > 0 ? Math.round((doneWorkers / workers.length) * 100) : (swarm.completed ? 100 : 0);
    const planTitle = swarm.plan?.goalTitle || '';
    const showPlanTitle = Boolean(planTitle && planTitle !== swarm.title);
    const goalDesc = swarm.plan?.goalLine || swarm.goal || '';
    return (
      <div className="sw-scroll">
        {(goalDesc || showPlanTitle || workers.length > 0) ? (
          <div className="sw-goal-box">
            {showPlanTitle ? <div className="sw-goal-title">{planTitle}</div> : null}
            {goalDesc ? <div className="sw-goal-line">{goalDesc}</div> : null}
            {workers.length > 0 ? (
              <div className="sw-progress-track" aria-label={`进度 ${doneWorkers}/${workers.length}`}>
                <div className="sw-progress-fill" style={{ width: `${pct}%` }} />
              </div>
            ) : null}
          </div>
        ) : null}

        {threads.map((th) => {
          const thMembers = (th.tasks || [])
            .map((name) => liveMembers.find((m) => m.name === name))
            .filter(Boolean);
          if (thMembers.length === 0) return null;
          return (
            <div key={th.id || th.title} className="sw-section">
              <div className="sw-section-head">
                <span>{th.title}</span>
                <span>{thMembers.filter((m) => m.donePostId).length}/{thMembers.length}</span>
              </div>
              <div className="sw-group">{thMembers.map(renderMemberRow)}</div>
            </div>
          );
        })}

        {ungroupedMembers.length > 0 ? (
          <div className="sw-section">
            <div className="sw-section-head">
              <span>{threads.length > 0 ? '协调与未分组' : '成员名册'}</span>
              <span>{workingCount} 活跃 / {liveMembers.length} 在线</span>
            </div>
            <div className="sw-group">{ungroupedMembers.map(renderMemberRow)}</div>
          </div>
        ) : null}

        {shots.length > 0 ? (
          <div className="sw-section">
            <div className="sw-section-head">
              <span>视觉进度时间线</span>
              <span>{shots.length} 帧</span>
            </div>
            <div className="sw-shots-grid">
              {shots.slice(-8).reverse().map((s) => {
                const src = s.previewDataUrl ||
                  `/dsh-swarm/api/screenshot?sessionId=${encodeURIComponent(sessionId)}&id=${encodeURIComponent(s.id)}`;
                return (
                  <button
                    key={s.id}
                    type="button"
                    className="sw-shot-card"
                    onClick={() => setLightbox({ src, caption: `${s.caption} · @${s.author}` })}
                  >
                    <img className="sw-shot-img" src={src} alt={s.caption} />
                    <div className="sw-shot-cap">{s.caption}</div>
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}

        {killedMembers.length > 0 ? (
          <div className="sw-section">
            <button
              type="button"
              className="sw-btn sw-btn-ghost"
              onClick={() => setShowKilled((v) => !v)}
            >
              {showKilled ? '收起' : '查看'}已终止成员 ({killedMembers.length})
            </button>
            {showKilled ? <div className="sw-group">{killedMembers.map(renderMemberRow)}</div> : null}
          </div>
        ) : null}
      </div>
    );
  };

  const renderInspector = () => {
    if (!selectedMember) return null;
    const lv = liveByMember[selectedMember.name] ?? selectedMember.live;
    const stream = streamByMember[selectedMember.name] ?? memberDetail?.streaming;
    const trace = memberDetail?.trace || [];
    const vis = resolveMemberVisual(selectedMember, lv);
    const currentRoute = selectedMember.provider && selectedMember.model
      ? `${selectedMember.provider}/${selectedMember.model}`
      : (selectedMember.model || '');

    return (
      <>
        <div className="sw-pill-strip" role="listbox" aria-label="选择成员">
          {members.map((m) => {
            const mv = resolveMemberVisual(m, liveByMember[m.name] ?? m.live);
            return (
              <button
                key={m.name}
                type="button"
                className="sw-member-chip"
                aria-pressed={m.name === selectedMember.name ? 'true' : 'false'}
                onClick={() => inspectMember(m.name)}
              >
                <BauhausAvatar name={m.name} role={m.role} size={20} status={mv.dot} />
                <span>@{m.name}</span>
              </button>
            );
          })}
        </div>

        <div className="sw-scroll">
          <div className="sw-insp-controls">
            <div className="sw-insp-row">
              <span className="sw-insp-label">模型</span>
              <select
                className="sw-select"
                aria-label="切换模型"
                value={currentRoute}
                disabled={busy || selectedMember.status === 'killed'}
                onChange={(e) => {
                  const nextModel = e.target.value;
                  if (!nextModel || nextModel === currentRoute) return;
                  void runAction(() => switchMemberModel(sessionId, selectedMember.name, nextModel));
                }}
              >
                {currentRoute && !models.some((x) => x.id === currentRoute) ? (
                  <option value={currentRoute}>{currentRoute}</option>
                ) : null}
                {models.map((item) => (
                  <option key={item.id} value={item.id}>{item.id}</option>
                ))}
                {models.length === 0 && !currentRoute ? <option value="">继承默认模型</option> : null}
              </select>
            </div>

            <div className="sw-insp-row">
              {selectedMember.role === 'worker' && canOpenNativeChat?.() ? (
                <button
                  type="button"
                  className="sw-btn"
                  onClick={() => openNativeChat?.(selectedMember.parentSessionId || swarm.rootSessionId, selectedMember.sessionId)}
                >
                  <IconExternal size={12} />
                  原生子会话
                </button>
              ) : null}

              <div className="sw-insp-actions-right">
                {selectedMember.status === 'working' ? (
                  <button
                    type="button"
                    className="sw-btn"
                    disabled={busy}
                    onClick={() => runAction(() => sendSwarmAction({ sessionId, action: 'interrupt', name: selectedMember.name }))}
                  >
                    <IconStop size={12} />
                    中断
                  </button>
                ) : null}

                {selectedMember.role === 'worker' && selectedMember.status !== 'killed' ? (
                  confirmKill === selectedMember.name ? (
                    <button
                      type="button"
                      className="sw-btn sw-btn-danger"
                      disabled={busy}
                      onClick={() => runAction(async () => {
                        await sendSwarmAction({ sessionId, action: 'kill', name: selectedMember.name });
                        setConfirmKill(null);
                      })}
                    >
                      确认终止
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="sw-btn sw-btn-danger"
                      disabled={busy}
                      onClick={() => setConfirmKill(selectedMember.name)}
                    >
                      终止
                    </button>
                  )
                ) : null}
              </div>
            </div>
          </div>

          <div className="sw-insp-meta">
            <span className="sw-member-phase" data-tone={vis.tone}>{vis.label}</span>
            <span>步数 {lv?.step ?? 0}</span>
            {lv?.tokens?.total ? <span>{formatTokens(lv.tokens.total)}</span> : null}
            {lv?.speed?.tps ? <span>~{lv.speed.tps} t/s</span> : null}
            {selectedMember.branchName ? (
              <span className="sw-branch-tag" title={selectedMember.branchName}>
                <IconBranch size={11} />
                {selectedMember.branchName.split('/').pop()}
              </span>
            ) : null}
          </div>

          {stream?.active && stream.thinking ? (
            <div className="sw-section">
              <div className="sw-section-head"><span>实时思考流</span><span>Streaming</span></div>
              <div className="sw-stream-box" data-kind="thinking">{stream.thinking}</div>
            </div>
          ) : null}

          {stream?.active && stream.text ? (
            <div className="sw-section">
              <div className="sw-section-head"><span>实时回复流</span><span>Streaming</span></div>
              <div className="sw-stream-box" data-kind="reply">{stream.text}</div>
            </div>
          ) : null}

          <div className="sw-section">
            <div className="sw-section-head">
              <span>执行轨迹</span>
              <span>{trace.length} 条</span>
            </div>
            {trace.length === 0 ? (
              <div className="sw-group" style={{ padding: '14px 12px', color: 'var(--sw-text-3)', fontSize: 12 }}>
                暂无已提交的思考或工具记录。
              </div>
            ) : (
              <div className="sw-group">
                {trace.slice(-30).reverse().map((item) => (
                  <div key={item.id} className="sw-trace-item sw-group-row">
                    <div className="sw-trace-head">
                      {item.kind === 'tool' ? (
                        <span className="sw-trace-tool">{item.name}</span>
                      ) : (
                        <span className={`sw-badge ${item.kind === 'error' ? 'sw-badge-error' : item.kind === 'thinking' ? 'sw-badge-warn' : 'sw-badge-active'}`}>
                          {item.kind === 'thinking' ? '思考' : item.kind === 'reply' ? '回复' : '异常'}
                        </span>
                      )}
                      <span className="sw-post-id">
                        {item.durationMs ? `${item.durationMs}ms · ` : ''}{formatClock(item.timestamp)}
                      </span>
                    </div>
                    {item.input ? <pre className="sw-trace-pre">{item.input}</pre> : null}
                    {item.output ? <pre className="sw-trace-pre">{item.output}</pre> : null}
                    {item.text ? <pre className="sw-trace-pre">{item.text}</pre> : null}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {selectedMember.status !== 'killed' ? (
          <div className="sw-footer">
            <div className="sw-input-row">
              <textarea
                className="sw-textarea"
                rows={1}
                placeholder={`定向提醒 @${selectedMember.name}…`}
                value={nudgeDraft}
                onChange={(e) => setNudgeDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void handleNudge(selectedMember.name);
                  }
                }}
              />
              <button
                type="button"
                className="sw-btn sw-btn-primary"
                disabled={busy || !nudgeDraft.trim()}
                onClick={() => void handleNudge(selectedMember.name)}
                aria-label="发送提醒"
              >
                <IconSend size={13} />
              </button>
            </div>
          </div>
        ) : null}
      </>
    );
  };

  const renderBoard = () => {
    const visiblePosts = boardFilter === 'all'
      ? posts
      : posts.filter((p) => p.author === boardFilter || (p.mentions || []).includes(boardFilter));

    return (
      <>
        <div className="sw-pill-strip">
          <button
            type="button"
            className="sw-member-chip"
            aria-pressed={boardFilter === 'all' ? 'true' : 'false'}
            onClick={() => setBoardFilter('all')}
          >
            全部 ({posts.length})
          </button>
          {liveMembers.map((m) => (
            <button
              key={m.name}
              type="button"
              className="sw-member-chip"
              aria-pressed={boardFilter === m.name ? 'true' : 'false'}
              onClick={() => setBoardFilter(m.name)}
            >
              @{m.name}
            </button>
          ))}
        </div>

        <div className="sw-scroll">
          {visiblePosts.length === 0 ? (
            <div className="sw-group" style={{ padding: '16px 12px', color: 'var(--sw-text-3)', fontSize: 12 }}>
              留言板暂无记录。
            </div>
          ) : (
            <div className="sw-group">
              {visiblePosts.map((p) => {
                const authorObj = members.find((m) => m.name === p.author);
                return (
                  <div key={p.id} className="sw-post sw-group-row">
                    <BauhausAvatar name={p.author} role={authorObj?.role || p.author} size={24} status="none" />
                    <div className="sw-post-content">
                      <div className="sw-post-head">
                        <span className="sw-member-name">@{p.author}</span>
                        <span className="sw-post-id">#{p.id}</span>
                        {p.isDone ? <span className="sw-badge sw-badge-done">done</span> : null}
                        {p.kind === 'stall' ? <span className="sw-badge sw-badge-error">stall</span> : null}
                        {p.kind === 'error' ? <span className="sw-badge sw-badge-error">error</span> : null}
                        <span className="sw-post-id" style={{ marginLeft: 'auto' }}>{formatClock(p.timestamp)}</span>
                      </div>
                      <div className="sw-post-text">{renderFormattedBody(p.body)}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="sw-footer">
          <div className="sw-quick-mentions">
            {liveMembers.map((m) => (
              <button
                key={m.name}
                type="button"
                className="sw-quick-chip"
                onClick={() => setBoardDraft((prev) => (prev ? `${prev} @${m.name} ` : `@${m.name} `))}
              >
                @{m.name}
              </button>
            ))}
          </div>
          <div className="sw-input-row">
            <textarea
              className="sw-textarea"
              rows={1}
              placeholder="输入 @member 发言并唤醒成员…"
              value={boardDraft}
              onChange={(e) => setBoardDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleSendBoard();
                }
              }}
            />
            <button
              type="button"
              className="sw-btn sw-btn-primary"
              disabled={busy || !boardDraft.trim()}
              onClick={() => void handleSendBoard()}
              aria-label="发帖"
            >
              <IconSend size={13} />
            </button>
          </div>
        </div>
      </>
    );
  };

  const statusBadgeClass = swarm.completed
    ? 'sw-badge sw-badge-done'
    : swarm.active
      ? 'sw-badge sw-badge-active'
      : 'sw-badge';
  const statusBadgeLabel = swarm.completed ? '已完成' : swarm.active ? '进行中' : '已停止';

  const lightboxNode = lightbox ? (
    <div className="sw-lightbox" role="dialog" aria-modal="true" onClick={() => setLightbox(null)}>
      <img src={lightbox.src} alt={lightbox.caption} onClick={(e) => e.stopPropagation()} />
      <div className="sw-lightbox-cap">{lightbox.caption}</div>
    </div>
  ) : null;

  return (
    <div className="sw-root">
      <div className="sw-header">
        <BauhausAvatar name="coordinator" role="coordinator" size={26} status={workingCount > 0 ? 'working' : swarm.completed ? 'done' : 'waiting'} />
        <div className="sw-header-title-wrap">
          <div className="sw-header-row">
            <span className="sw-header-title" title={swarm.title}>{swarm.title}</span>
            <span className={statusBadgeClass}>{statusBadgeLabel}</span>
          </div>
          <div className="sw-header-meta">
            <span>{workingCount} 活跃 · {liveMembers.length} 成员</span>
            <span>·</span>
            <span>{posts.length} 帖子</span>
          </div>
        </div>
        <div className="sw-header-actions">
          {swarm.active ? (
            <button type="button" className="sw-btn sw-btn-ghost" disabled={busy} onClick={handleStopSwarm} title="停止蜂群">
              <IconStop size={13} />
            </button>
          ) : null}
        </div>
      </div>

      {error ? (
        <div className="sw-error-banner" role="alert">
          <span>{error}</span>
          <button type="button" className="sw-btn sw-btn-ghost" onClick={() => setError('')} aria-label="关闭错误">
            <IconClose size={12} />
          </button>
        </div>
      ) : null}

      <div className="sw-seg-wrap">
        <div className="sw-seg" role="tablist" aria-label="蜂群视图切换">
          <button type="button" role="tab" className="sw-seg-btn" aria-selected={tab === 'overview'} onClick={() => setTab('overview')}>
            总览 <span className="sw-seg-count">{doneWorkers}/{workers.length}</span>
          </button>
          <button type="button" role="tab" className="sw-seg-btn" aria-selected={tab === 'inspector'} onClick={() => setTab('inspector')}>
            追踪
          </button>
          <button type="button" role="tab" className="sw-seg-btn" aria-selected={tab === 'board'} onClick={() => setTab('board')}>
            留言板 <span className="sw-seg-count">{posts.length}</span>
          </button>
        </div>
      </div>

      {tab === 'overview' ? renderOverview() : tab === 'inspector' ? renderInspector() : renderBoard()}

      {lightboxNode ? (DocumentPortal ? <DocumentPortal>{lightboxNode}</DocumentPortal> : lightboxNode) : null}
    </div>
  );
}
