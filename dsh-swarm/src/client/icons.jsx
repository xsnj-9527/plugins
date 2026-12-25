// @ts-check
/**
 * 包豪斯几何符号头像系统 + 极简单线图标（纯矢量 SVG，零 emoji，零卡通像素）：
 * - 配色严格取自《杏花》五色系（釉青 / 嫩芽绿 / 暖枝金 / 淡茜红 / 暖象牙）
 * - Coordinator 固定使用同心双环 + 四分弧 + 象牙核
 * - Worker 按名字确定性哈希分配 8 套包豪斯几何构图与《杏花》五色组合，24px 下清晰辨识
 */

import React from 'react';

const PALETTES = [
  { key: 'celadon', bg: 'var(--sw-pigment-celadon-bg)', fg: 'var(--sw-celadon)', accent: 'var(--sw-ivory)' },
  { key: 'sprout',  bg: 'var(--sw-pigment-sprout-bg)',  fg: 'var(--sw-sprout)',  accent: 'var(--sw-ivory)' },
  { key: 'ochre',   bg: 'var(--sw-pigment-ochre-bg)',   fg: 'var(--sw-ochre)',   accent: 'var(--sw-ivory)' },
  { key: 'coral',   bg: 'var(--sw-pigment-coral-bg)',   fg: 'var(--sw-coral)',   accent: 'var(--sw-ivory)' },
  { key: 'sage',    bg: 'var(--sw-pigment-sage-bg)',    fg: 'var(--sw-sage)',    accent: 'var(--sw-ivory)' },
];

function hashName(name) {
  const s = String(name || 'worker');
  let h = 2166136261;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/** 根据成员角色与名称返回包豪斯几何矢量头像。 */
export function BauhausAvatar({ name = 'worker', role = 'worker', size = 26, status = 'waiting' }) {
  const isCoord = role === 'coordinator' || name === 'coordinator';
  const isUser = name === 'user';
  const isSystem = name === 'monitor' || name === 'system';

  const h = hashName(name);
  const pal = isCoord
    ? PALETTES[0]
    : isUser
      ? PALETTES[2]
      : isSystem
        ? PALETTES[3]
        : PALETTES[h % PALETTES.length];
  const variant = h % 8;

  const dotClass =
    status === 'working' ? 'sw-dot-working'
      : status === 'done' ? 'sw-dot-done'
        : status === 'error' ? 'sw-dot-error'
          : status === 'killed' ? 'sw-dot-killed'
            : 'sw-dot-waiting';

  return (
    <span className="sw-avatar-wrap" style={{ width: size, height: size }} aria-hidden="true">
      <svg viewBox="0 0 28 28" width={size} height={size} fill="none" className="sw-avatar-svg">
        <rect x="0.75" y="0.75" width="26.5" height="26.5" rx="7.5" fill={pal.bg} stroke={pal.fg} strokeOpacity="0.28" strokeWidth="1" />
        {isCoord ? (
          <>
            <circle cx="14" cy="14" r="8.2" stroke={pal.fg} strokeWidth="1.5" />
            <path d="M14 5.8 A8.2 8.2 0 0 1 22.2 14 L14 14 Z" fill={pal.fg} fillOpacity="0.32" />
            <circle cx="14" cy="14" r="3" fill={pal.fg} />
            <circle cx="14" cy="14" r="1.2" fill={pal.accent} />
          </>
        ) : isUser ? (
          <>
            <circle cx="14" cy="10.5" r="3.4" fill={pal.fg} />
            <path d="M7.5 21.5 A6.5 6.5 0 0 1 20.5 21.5 Z" fill={pal.fg} fillOpacity="0.45" />
            <line x1="7.5" y1="21.5" x2="20.5" y2="21.5" stroke={pal.fg} strokeWidth="1.4" strokeLinecap="round" />
          </>
        ) : isSystem ? (
          <>
            <polygon points="14,5.5 22,19.5 6,19.5" stroke={pal.fg} strokeWidth="1.5" fill={pal.fg} fillOpacity="0.18" />
            <circle cx="14" cy="15.2" r="2.2" fill={pal.fg} />
          </>
        ) : (
          renderWorkerGlyph(variant, pal)
        )}
      </svg>
      {status && status !== 'none' ? <span className={`sw-status-dot ${dotClass}`} /> : null}
    </span>
  );
}

function renderWorkerGlyph(variant, pal) {
  switch (variant) {
    case 0: // 切分半圆 + 浮圆
      return (
        <>
          <path d="M14 6.2 A7.8 7.8 0 0 0 14 21.8 Z" fill={pal.fg} />
          <circle cx="18.6" cy="10.5" r="2.6" fill={pal.fg} fillOpacity="0.4" />
          <line x1="14" y1="6.2" x2="14" y2="21.8" stroke={pal.accent} strokeWidth="1.1" />
        </>
      );
    case 1: // 嵌套菱形 + 横轴
      return (
        <>
          <polygon points="14,5.8 22.2,14 14,22.2 5.8,14" stroke={pal.fg} strokeWidth="1.45" fill={pal.fg} fillOpacity="0.16" />
          <polygon points="14,9.8 18.2,14 14,18.2 9.8,14" fill={pal.fg} />
          <line x1="6.5" y1="14" x2="21.5" y2="14" stroke={pal.accent} strokeWidth="1" strokeOpacity="0.7" />
        </>
      );
    case 2: // 包豪斯对角四分弧
      return (
        <>
          <path d="M14 6 A8 8 0 0 1 22 14 L14 14 Z" fill={pal.fg} />
          <path d="M14 22 A8 8 0 0 1 6 14 L14 14 Z" fill={pal.fg} fillOpacity="0.42" />
          <circle cx="10.2" cy="10.2" r="2.1" stroke={pal.fg} strokeWidth="1.4" />
        </>
      );
    case 3: // 竖柱 + 相切圆
      return (
        <>
          <rect x="7.5" y="6.8" width="4.4" height="14.4" rx="1.2" fill={pal.fg} />
          <circle cx="17.3" cy="14" r="4.5" stroke={pal.fg} strokeWidth="1.5" fill={pal.fg} fillOpacity="0.2" />
          <circle cx="17.3" cy="14" r="1.6" fill={pal.fg} />
        </>
      );
    case 4: // 对角切割方 + 平衡点
      return (
        <>
          <polygon points="7,7 21,7 7,21" fill={pal.fg} fillOpacity="0.82" />
          <rect x="7" y="7" width="14" height="14" rx="1.5" stroke={pal.fg} strokeWidth="1.3" />
          <circle cx="17.5" cy="17.5" r="2.3" fill={pal.fg} />
        </>
      );
    case 5: // 双重半弧 + 锚点
      return (
        <>
          <path d="M6.8 17.5 A7.2 7.2 0 0 1 21.2 17.5" stroke={pal.fg} strokeWidth="1.7" strokeLinecap="round" />
          <path d="M10.2 17.5 A3.8 3.8 0 0 1 17.8 17.5" fill={pal.fg} fillOpacity="0.38" />
          <circle cx="14" cy="18.2" r="2.2" fill={pal.fg} />
        </>
      );
    case 6: // 地平线 + 上升半圆
      return (
        <>
          <path d="M7.2 16.5 A6.8 6.8 0 0 1 20.8 16.5 Z" fill={pal.fg} fillOpacity="0.82" />
          <line x1="6.5" y1="19.8" x2="21.5" y2="19.8" stroke={pal.fg} strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="14" cy="8.2" r="1.7" fill={pal.fg} fillOpacity="0.45" />
        </>
      );
    default: // 三段包豪斯网格
      return (
        <>
          <rect x="6.8" y="6.8" width="6.2" height="6.2" rx="1" fill={pal.fg} />
          <circle cx="18" cy="9.9" r="3.1" fill={pal.fg} fillOpacity="0.38" />
          <rect x="6.8" y="15.2" width="14.4" height="5.6" rx="1.2" stroke={pal.fg} strokeWidth="1.4" fill={pal.fg} fillOpacity="0.16" />
        </>
      );
  }
}

/** 极简包豪斯蜂群标记（用于标签页、状态岛、输入栏开关）。 */
export function SwarmGlyph({ size = 15, className = '' }) {
  return (
    <svg
      viewBox="0 0 18 18"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.45"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <circle cx="9" cy="9" r="6.2" strokeOpacity="0.85" />
      <circle cx="9" cy="9" r="2.1" fill="currentColor" stroke="none" />
      <circle cx="13.8" cy="4.8" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="4.2" cy="13.2" r="1.4" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function IconExternal({ size = 13 }) {
  return (
    <svg viewBox="0 0 16 16" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6.5 3.5H3.5A1.5 1.5 0 0 0 2 5v7.5A1.5 1.5 0 0 0 3.5 14H11a1.5 1.5 0 0 0 1.5-1.5v-3" />
      <path d="M9.5 2H14v4.5" />
      <path d="M14 2L7.5 8.5" />
    </svg>
  );
}

export function IconStop({ size = 13 }) {
  return (
    <svg viewBox="0 0 16 16" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
      <rect x="4" y="4" width="8" height="8" rx="1.6" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function IconSend({ size = 13 }) {
  return (
    <svg viewBox="0 0 16 16" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M8 13V3.2" />
      <path d="M4.2 6.8L8 3l3.8 3.8" />
    </svg>
  );
}

export function IconBranch({ size = 12 }) {
  return (
    <svg viewBox="0 0 16 16" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="5" cy="4" r="1.8" />
      <circle cx="11.5" cy="6" r="1.8" />
      <circle cx="5" cy="12" r="1.8" />
      <path d="M5 5.8v4.4M11.5 7.8c0 2.4-2.5 2.7-6.5 2.7" />
    </svg>
  );
}

export function IconClose({ size = 14 }) {
  return (
    <svg viewBox="0 0 16 16" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
      <path d="M4 4l8 8M12 4l-8 8" />
    </svg>
  );
}
