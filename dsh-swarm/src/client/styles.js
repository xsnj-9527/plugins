// @ts-check
/**
 * 样式系统：
 * - 底色/表面/主文字完全跟随 DSH 宿主 --dsw-* 变量（明暗模式天然融底）
 * - 布局与控件遵循 macOS 设计语言（紧凑分段控制器、Inset Grouped 细线分组、tabular-nums、克制留白）
 * - 状态强调色取自用户当前 Antigravity 《杏花》色盘（暗色 #73C2C9 / #83B991 / #CFAF77 / #CF857D / #EAE4D8，浅色对应压深保对比度）
 * - 零蓝紫霓虹、零毛玻璃导航、零卡片套卡片、完整支持键盘焦点与 prefers-reduced-motion
 */

export const STYLE_ID = 'dsh-swarm-macos-almond-v1';

export const SWARM_CSS = `
.sw-root,
.sw-composer-pill {
  /* 浅色模式《杏花》青瓷压深色盘（满足 WCAG AA 对比度） */
  --sw-celadon: #2B7A82;
  --sw-sprout: #387A52;
  --sw-ochre: #956E2D;
  --sw-coral: #B34C44;
  --sw-sage: #5E7338;
  --sw-ivory: #3D3830;

  --sw-celadon-soft: color-mix(in srgb, var(--sw-celadon) 12%, transparent);
  --sw-sprout-soft: color-mix(in srgb, var(--sw-sprout) 13%, transparent);
  --sw-ochre-soft: color-mix(in srgb, var(--sw-ochre) 13%, transparent);
  --sw-coral-soft: color-mix(in srgb, var(--sw-coral) 13%, transparent);

  --sw-pigment-celadon-bg: color-mix(in srgb, var(--sw-celadon) 13%, transparent);
  --sw-pigment-sprout-bg: color-mix(in srgb, var(--sw-sprout) 13%, transparent);
  --sw-pigment-ochre-bg: color-mix(in srgb, var(--sw-ochre) 14%, transparent);
  --sw-pigment-coral-bg: color-mix(in srgb, var(--sw-coral) 13%, transparent);
  --sw-pigment-sage-bg: color-mix(in srgb, var(--sw-sage) 14%, transparent);

  --sw-surface: var(--dsw-alias-bg-base, transparent);
  --sw-group-bg: var(--dsw-alias-bg-layer-1, rgba(128, 128, 128, 0.055));
  --sw-well-bg: var(--dsw-alias-bg-layer-2, rgba(128, 128, 128, 0.09));
  --sw-hover-bg: var(--dsw-alias-bg-layer-2, rgba(128, 128, 128, 0.08));
  --sw-hairline: var(--dsw-alias-border-l3, rgba(128, 128, 128, 0.16));
  --sw-hairline-strong: var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.26));
  --sw-text-1: var(--dsw-alias-label-primary, #1D1F20);
  --sw-text-2: var(--dsw-alias-label-secondary, #52575A);
  --sw-text-3: var(--dsw-alias-label-tertiary, #7C8285);
}

html.dark .sw-root,
html[data-theme="dark"] .sw-root,
body.dark .sw-root,
[data-theme="dark"] .sw-root,
html.dark .sw-composer-pill,
html[data-theme="dark"] .sw-composer-pill,
body.dark .sw-composer-pill,
[data-theme="dark"] .sw-composer-pill {
  /* 精确映射用户 daily-gallery.json 《杏花》暗色五色素 */
  --sw-celadon: #73C2C9;
  --sw-sprout: #83B991;
  --sw-ochre: #CFAF77;
  --sw-coral: #CF857D;
  --sw-sage: #BBCB8B;
  --sw-ivory: #EAE4D8;

  --sw-celadon-soft: rgba(115, 194, 201, 0.14);
  --sw-sprout-soft: rgba(131, 185, 145, 0.15);
  --sw-ochre-soft: rgba(207, 175, 119, 0.15);
  --sw-coral-soft: rgba(207, 133, 125, 0.15);

  --sw-pigment-celadon-bg: rgba(115, 194, 201, 0.13);
  --sw-pigment-sprout-bg: rgba(131, 185, 145, 0.13);
  --sw-pigment-ochre-bg: rgba(207, 175, 119, 0.14);
  --sw-pigment-coral-bg: rgba(207, 133, 125, 0.13);
  --sw-pigment-sage-bg: rgba(187, 203, 139, 0.13);

  --sw-group-bg: var(--dsw-alias-bg-layer-1, rgba(234, 228, 216, 0.04));
  --sw-well-bg: var(--dsw-alias-bg-layer-2, rgba(234, 228, 216, 0.07));
  --sw-hover-bg: var(--dsw-alias-bg-layer-2, rgba(234, 228, 216, 0.075));
  --sw-hairline: var(--dsw-alias-border-l3, rgba(234, 228, 216, 0.10));
  --sw-hairline-strong: var(--dsw-alias-border-l2, rgba(234, 228, 216, 0.18));
  --sw-text-1: var(--dsw-alias-label-primary, #EAE4D8);
  --sw-text-2: var(--dsw-alias-label-secondary, #B5B1A7);
  --sw-text-3: var(--dsw-alias-label-tertiary, #809293);
}

.sw-root {
  box-sizing: border-box;
  height: 100%;
  min-height: 0;
  width: 100%;
  display: flex;
  flex-direction: column;
  background: var(--sw-surface);
  color: var(--sw-text-1);
  font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", "Segoe UI", system-ui, sans-serif;
  font-size: 13px;
  line-height: 1.45;
  -webkit-font-smoothing: antialiased;
  overflow: hidden;
}

.sw-root *,
.sw-root *::before,
.sw-root *::after {
  box-sizing: border-box;
}

.sw-root button:focus-visible,
.sw-root select:focus-visible,
.sw-root textarea:focus-visible,
.sw-root input:focus-visible,
.sw-composer-pill:focus-visible {
  outline: 2px solid var(--sw-celadon);
  outline-offset: 1px;
}

/* ── 顶部标题栏 ── */
.sw-header {
  flex: none;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 11px 14px 9px;
  border-bottom: 0.5px solid var(--sw-hairline);
}

.sw-header-title-wrap {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.sw-header-row {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
}

.sw-header-title {
  font-size: 13.5px;
  font-weight: 550;
  letter-spacing: -0.01em;
  color: var(--sw-text-1);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.sw-header-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 11.5px;
  color: var(--sw-text-3);
  font-variant-numeric: tabular-nums;
}

.sw-badge {
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 18px;
  padding: 0 7px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  background: var(--sw-well-bg);
  color: var(--sw-text-2);
}

.sw-badge-active { background: var(--sw-celadon-soft); color: var(--sw-celadon); }
.sw-badge-done { background: var(--sw-sprout-soft); color: var(--sw-sprout); }
.sw-badge-warn { background: var(--sw-ochre-soft); color: var(--sw-ochre); }
.sw-badge-error { background: var(--sw-coral-soft); color: var(--sw-coral); }

.sw-header-actions {
  flex: none;
  display: flex;
  align-items: center;
  gap: 4px;
}

/* ── macOS 分段控制器（Segmented Control） ── */
.sw-seg-wrap {
  flex: none;
  padding: 8px 14px;
  border-bottom: 0.5px solid var(--sw-hairline);
}

.sw-seg {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 2px;
  padding: 2px;
  border-radius: 8px;
  background: var(--sw-well-bg);
  border: 0.5px solid var(--sw-hairline);
}

.sw-seg-btn {
  appearance: none;
  border: 0.5px solid transparent;
  background: transparent;
  color: var(--sw-text-2);
  height: 25px;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  transition: background-color 140ms ease, color 140ms ease, border-color 140ms ease;
}

.sw-seg-btn:hover {
  color: var(--sw-text-1);
}

.sw-seg-btn[aria-selected="true"] {
  background: var(--sw-surface);
  color: var(--sw-text-1);
  border-color: var(--sw-hairline-strong);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.08), inset 0 0.5px 0 rgba(255, 255, 255, 0.12);
}

.sw-seg-count {
  font-size: 10.5px;
  font-variant-numeric: tabular-nums;
  color: var(--sw-text-3);
}

.sw-seg-btn[aria-selected="true"] .sw-seg-count {
  color: var(--sw-celadon);
}

/* ── 滚动内容区 & macOS Inset Grouped 列表 ── */
.sw-scroll {
  flex: 1 1 0;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 12px 14px 18px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.sw-section {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.sw-section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 4px;
  font-size: 11px;
  font-weight: 550;
  letter-spacing: 0.03em;
  color: var(--sw-text-3);
}

.sw-group {
  border-radius: 10px;
  background: var(--sw-group-bg);
  border: 0.5px solid var(--sw-hairline);
  overflow: hidden;
}

.sw-group-item {
  width: 100%;
  appearance: none;
  border: 0;
  background: transparent;
  color: inherit;
  text-align: left;
  padding: 9px 11px;
  display: flex;
  align-items: flex-start;
  gap: 10px;
  cursor: pointer;
  transition: background-color 120ms ease;
}

.sw-group-item + .sw-group-item,
.sw-group-row + .sw-group-row {
  border-top: 0.5px solid var(--sw-hairline);
}

.sw-group-item:hover {
  background: var(--sw-hover-bg);
}

/* ── 目标摘要区 ── */
.sw-goal-box {
  padding: 10px 12px;
  border-radius: 10px;
  background: var(--sw-group-bg);
  border: 0.5px solid var(--sw-hairline);
  border-left: 2.5px solid var(--sw-celadon);
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.sw-goal-title {
  font-size: 13px;
  font-weight: 550;
  color: var(--sw-text-1);
}

.sw-goal-line {
  font-size: 12px;
  color: var(--sw-text-2);
}

.sw-progress-track {
  margin-top: 4px;
  height: 3px;
  border-radius: 999px;
  background: var(--sw-well-bg);
  overflow: hidden;
}

.sw-progress-fill {
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, var(--sw-celadon), var(--sw-sprout));
  transition: width 260ms ease;
}

/* ── 包豪斯头像与状态呼吸点 ── */
.sw-avatar-wrap {
  position: relative;
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.sw-avatar-svg {
  display: block;
}

.sw-status-dot {
  position: absolute;
  right: -2px;
  bottom: -2px;
  width: 8px;
  height: 8px;
  border-radius: 999px;
  border: 1.5px solid var(--sw-surface);
}

.sw-dot-working {
  background: var(--sw-celadon);
  animation: sw-breathe 1.8s ease-in-out infinite;
}
.sw-dot-done { background: var(--sw-sprout); }
.sw-dot-error { background: var(--sw-coral); }
.sw-dot-waiting { background: var(--sw-text-3); opacity: 0.72; }
.sw-dot-killed { background: var(--sw-text-3); opacity: 0.35; }

@keyframes sw-breathe {
  0%, 100% { opacity: 1; transform: scale(1); }
  50% { opacity: 0.5; transform: scale(0.86); }
}

@media (prefers-reduced-motion: reduce) {
  .sw-dot-working { animation: none; }
  .sw-progress-fill, .sw-seg-btn, .sw-group-item { transition: none; }
}

/* ── 成员行主体 ── */
.sw-member-body {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.sw-member-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.sw-member-name-wrap {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.sw-member-name {
  font-size: 13px;
  font-weight: 550;
  color: var(--sw-text-1);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.sw-member-phase {
  flex: none;
  font-size: 11px;
  font-weight: 500;
  color: var(--sw-text-3);
}
.sw-member-phase[data-tone="celadon"] { color: var(--sw-celadon); }
.sw-member-phase[data-tone="ochre"] { color: var(--sw-ochre); }
.sw-member-phase[data-tone="sprout"] { color: var(--sw-sprout); }
.sw-member-phase[data-tone="coral"] { color: var(--sw-coral); }

.sw-member-preview {
  font-size: 12px;
  color: var(--sw-text-2);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  word-break: break-word;
}

.sw-member-foot {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  font-size: 11px;
  color: var(--sw-text-3);
  font-variant-numeric: tabular-nums;
}

.sw-branch-tag {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  max-width: 170px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  font-family: ui-monospace, SFMono-Regular, "SF Mono", Consolas, monospace;
  font-size: 10.5px;
}

/* ── 截图时间线 ── */
.sw-shots-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.sw-shot-card {
  appearance: none;
  padding: 0;
  border-radius: 9px;
  overflow: hidden;
  background: var(--sw-group-bg);
  border: 0.5px solid var(--sw-hairline);
  cursor: pointer;
  text-align: left;
  display: flex;
  flex-direction: column;
}

.sw-shot-card:hover {
  border-color: var(--sw-celadon);
}

.sw-shot-img {
  width: 100%;
  height: 82px;
  object-fit: cover;
  display: block;
  background: var(--sw-well-bg);
}

.sw-shot-cap {
  padding: 6px 8px;
  font-size: 11px;
  color: var(--sw-text-2);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* ── 思考追踪（Inspector） ── */
.sw-pill-strip {
  flex: none;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 14px;
  overflow-x: auto;
  scrollbar-width: none;
  border-bottom: 0.5px solid var(--sw-hairline);
  -webkit-mask-image: linear-gradient(90deg, #000 0%, #000 calc(100% - 22px), transparent 100%);
  mask-image: linear-gradient(90deg, #000 0%, #000 calc(100% - 22px), transparent 100%);
}
.sw-pill-strip::-webkit-scrollbar { display: none; }

.sw-member-chip {
  flex: none;
  appearance: none;
  border: 0.5px solid var(--sw-hairline);
  background: var(--sw-group-bg);
  color: var(--sw-text-2);
  border-radius: 999px;
  padding: 3px 9px 3px 4px;
  font-size: 12px;
  font-weight: 500;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
}

.sw-member-chip[aria-pressed="true"] {
  border-color: var(--sw-celadon);
  background: var(--sw-celadon-soft);
  color: var(--sw-text-1);
}

.sw-insp-controls {
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding: 9px 11px;
  border-radius: 10px;
  background: var(--sw-group-bg);
  border: 0.5px solid var(--sw-hairline);
}

.sw-insp-row {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.sw-insp-label {
  flex: none;
  font-size: 11px;
  color: var(--sw-text-3);
}

.sw-insp-actions-right {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.sw-insp-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px 10px;
  padding: 0 4px;
  font-size: 11.5px;
  color: var(--sw-text-3);
  font-variant-numeric: tabular-nums;
}

.sw-insp-meta > span {
  white-space: nowrap;
}

.sw-select {
  flex: 1 1 0;
  min-width: 0;
  height: 26px;
  padding: 0 8px;
  border-radius: 6px;
  border: 0.5px solid var(--sw-hairline-strong);
  background: var(--sw-surface);
  color: var(--sw-text-1);
  font-size: 11.5px;
}

.sw-btn {
  appearance: none;
  height: 26px;
  padding: 0 9px;
  border-radius: 6px;
  border: 0.5px solid var(--sw-hairline-strong);
  background: var(--sw-surface);
  color: var(--sw-text-1);
  font-size: 11.5px;
  font-weight: 500;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  cursor: pointer;
}

.sw-btn:hover:not(:disabled) {
  background: var(--sw-hover-bg);
}

.sw-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.sw-btn-primary {
  background: var(--sw-celadon);
  border-color: var(--sw-celadon);
  color: #131819;
}

html:not(.dark) .sw-btn-primary {
  color: #FFFFFF;
}

.sw-btn-danger {
  color: var(--sw-coral);
  border-color: color-mix(in srgb, var(--sw-coral) 40%, transparent);
}

.sw-btn-ghost {
  background: transparent;
  border-color: transparent;
  color: var(--sw-text-2);
  padding: 0 6px;
}

.sw-stream-box {
  padding: 10px 12px;
  border-radius: 9px;
  background: var(--sw-group-bg);
  border: 0.5px solid var(--sw-hairline);
  border-left: 2.5px solid var(--sw-ochre);
  font-size: 12px;
  white-space: pre-wrap;
  word-break: break-word;
  color: var(--sw-text-2);
}

.sw-stream-box[data-kind="reply"] {
  border-left-color: var(--sw-celadon);
  color: var(--sw-text-1);
}

.sw-trace-item {
  padding: 8px 11px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.sw-trace-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 11.5px;
}

.sw-trace-tool {
  font-family: ui-monospace, SFMono-Regular, "SF Mono", Consolas, monospace;
  font-size: 11.5px;
  font-weight: 550;
  color: var(--sw-celadon);
}

.sw-trace-pre {
  margin: 0;
  font-family: ui-monospace, SFMono-Regular, "SF Mono", Consolas, monospace;
  font-size: 11px;
  line-height: 1.4;
  color: var(--sw-text-2);
  white-space: pre-wrap;
  word-break: break-word;
}

/* ── 留言板 ── */
.sw-post {
  padding: 10px 12px;
  display: flex;
  gap: 10px;
}

.sw-post-content {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.sw-post-head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  font-size: 11.5px;
}

.sw-post-id {
  font-family: ui-monospace, SFMono-Regular, "SF Mono", Consolas, monospace;
  color: var(--sw-text-3);
  font-size: 11px;
}

.sw-post-text {
  font-size: 12.5px;
  color: var(--sw-text-1);
  white-space: pre-wrap;
  word-break: break-word;
}

.sw-mention-tag {
  color: var(--sw-celadon);
  font-weight: 500;
}

/* ── 底部输入框 ── */
.sw-footer {
  flex: none;
  padding: 9px 12px 10px;
  border-top: 0.5px solid var(--sw-hairline);
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.sw-quick-mentions {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.sw-quick-chip {
  appearance: none;
  border: 0.5px solid var(--sw-hairline);
  background: var(--sw-group-bg);
  color: var(--sw-text-2);
  border-radius: 999px;
  padding: 1px 7px;
  font-size: 11px;
  cursor: pointer;
}

.sw-quick-chip:hover {
  border-color: var(--sw-celadon);
  color: var(--sw-celadon);
}

.sw-input-row {
  display: flex;
  align-items: flex-end;
  gap: 6px;
}

.sw-textarea {
  flex: 1;
  min-height: 32px;
  max-height: 92px;
  resize: none;
  overflow-y: auto;
  padding: 6px 10px;
  border-radius: 8px;
  border: 0.5px solid var(--sw-hairline-strong);
  background: var(--sw-group-bg);
  color: var(--sw-text-1);
  font: inherit;
  font-size: 12px;
  line-height: 1.45;
}

/* ── 空态与错误横幅 ── */
.sw-empty {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  padding: 28px 20px;
  gap: 10px;
}

.sw-empty-title {
  font-size: 14px;
  font-weight: 550;
  color: var(--sw-text-1);
}

.sw-empty-desc {
  max-width: 260px;
  font-size: 12px;
  color: var(--sw-text-2);
  line-height: 1.55;
}

.sw-error-banner {
  margin: 8px 14px 0;
  padding: 7px 10px;
  border-radius: 8px;
  background: var(--sw-coral-soft);
  color: var(--sw-coral);
  font-size: 12px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

/* ── 截图灯箱 ── */
.sw-lightbox {
  position: fixed;
  inset: 0;
  z-index: 9999;
  background: rgba(14, 17, 18, 0.82);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 24px;
  gap: 12px;
}

.sw-lightbox img {
  max-width: min(92vw, 1080px);
  max-height: 82vh;
  border-radius: 10px;
  border: 0.5px solid rgba(234, 228, 216, 0.2);
}

.sw-lightbox-cap {
  color: #EAE4D8;
  font-size: 13px;
}

/* ── 输入框左侧 Swarm 快捷开关 ── */
.sw-composer-pill {
  appearance: none;
  height: 26px;
  padding: 0 9px;
  border-radius: 999px;
  border: 0.5px solid var(--sw-hairline-strong);
  background: transparent;
  color: var(--sw-text-2);
  font-size: 12px;
  font-weight: 500;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  cursor: pointer;
  transition: background-color 140ms ease, color 140ms ease, border-color 140ms ease;
}

.sw-composer-pill:hover {
  background: var(--sw-hover-bg);
  color: var(--sw-text-1);
}

.sw-composer-pill[data-engaged="true"] {
  background: var(--sw-celadon-soft);
  border-color: var(--sw-celadon);
  color: var(--sw-celadon);
}
`;

export function mountSwarmStyles() {
  if (typeof document === 'undefined') return () => {};
  const existing = document.querySelector(`style[data-dsh-swarm="${STYLE_ID}"]`);
  if (existing) existing.remove();
  const tag = document.createElement('style');
  tag.dataset.dshSwarm = STYLE_ID;
  tag.textContent = SWARM_CSS;
  document.head.appendChild(tag);
  return () => {
    try { tag.remove(); } catch {}
  };
}
