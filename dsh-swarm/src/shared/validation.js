// @ts-check
/**
 * 共享校验与留言板协议解析：
 * - 成员名校验（小写、1-24 字符、排除保留词）
 * - @mention 解析（支持 @member、@group 前缀匹配 <group>-1..N、@all、忽略代码块与邮箱）
 * - [done] 完工标记与 Screenshot 视觉进度帧解析
 */

export const RESERVED_NAMES = new Set(['all', 'coordinator', 'monitor', 'system', 'user']);
export const WORKER_NAME_RE = /^[a-z0-9][a-z0-9_-]{0,23}$/;
const MENTION_RE = /(^|[^A-Za-z0-9_@#/.-])@([a-z0-9][a-z0-9_-]{0,23})(?![A-Za-z0-9_-])/gi;
const SCREENSHOT_LINE_RE = /^\s*(?:[-*]\s*)?Screenshot:\s*(.+?)(?:\s*\|\s*(.+))?\s*$/i;
const IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp', '.svg']);

/**
 * 校验单个 worker 名称或批量基础名（当 maxIndex > 0 时检查 <name>-<maxIndex> 长度 <= 24）。
 * @param {string} raw
 * @param {{ maxIndex?: number }} [opts]
 * @returns {string}
 */
export function assertValidWorkerName(raw, opts = {}) {
  const name = String(raw ?? '').trim();
  if (!name || !WORKER_NAME_RE.test(name)) {
    throw new Error(
      `Invalid worker name "${raw}". Use lowercase [a-z0-9_-], starting with a letter or digit, max 24 chars.`
    );
  }
  if (RESERVED_NAMES.has(name) || name.startsWith('coordinator-')) {
    throw new Error(`Worker name "${name}" is reserved.`);
  }
  if (opts.maxIndex && opts.maxIndex > 0) {
    const worst = `${name}-${opts.maxIndex}`;
    if (worst.length > 24) {
      throw new Error(`Sharded worker name "${worst}" exceeds the 24-character limit.`);
    }
  }
  return name;
}

/** 去除围栏代码块与行内代码，避免误把代码示例里的 @xxx 当成唤醒提及。 */
export function stripCodeSpans(text) {
  return String(text ?? '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`[^`\n]+`/g, ' ');
}

/** 返回编号分组前缀（例如 "coder-2" -> "coder"；无编号则返回自身）。 */
export function groupBaseOf(name) {
  return String(name ?? '').replace(/-\d+$/, '');
}

/** 判断成员名是否匹配某个提及 token（精确匹配或编号分组前缀匹配）。 */
export function matchesMemberToken(memberName, token) {
  if (!memberName || !token) return false;
  const m = memberName.toLowerCase();
  const t = token.toLowerCase();
  if (m === t) return true;
  const base = groupBaseOf(m);
  return base !== m && base === t;
}

/**
 * 从帖子正文解析目标提及列表。
 * @param {string} body
 * @param {Iterable<string>} knownLiveMembers 不含 author 的可唤醒成员名
 * @returns {{ rawTokens: string[], targets: string[], hasAll: boolean, unknown: string[] }}
 */
export function parseMentions(body, knownLiveMembers = []) {
  const clean = stripCodeSpans(body);
  const rawTokens = [];
  const seenTokens = new Set();
  for (const m of clean.matchAll(MENTION_RE)) {
    const tok = m[2].toLowerCase();
    if (!seenTokens.has(tok)) {
      seenTokens.add(tok);
      rawTokens.push(tok);
    }
  }

  const liveList = [...knownLiveMembers].map((n) => String(n).toLowerCase());
  const hasAll = seenTokens.has('all');
  const targets = [];
  const targetSet = new Set();
  const unknown = [];

  if (hasAll) {
    for (const member of liveList) {
      if (!targetSet.has(member)) {
        targetSet.add(member);
        targets.push(member);
      }
    }
  }

  for (const tok of rawTokens) {
    if (tok === 'all' || tok === 'user' || tok === 'system' || tok === 'monitor') continue;
    const matched = liveList.filter((member) => matchesMemberToken(member, tok));
    if (matched.length === 0) {
      unknown.push(tok);
      continue;
    }
    for (const member of matched) {
      if (!targetSet.has(member)) {
        targetSet.add(member);
        targets.push(member);
      }
    }
  }

  return { rawTokens, targets, hasAll, unknown };
}

/** 判断帖子是否带有 [done] 完工标记（允许紧跟在 @mention 之后或位于行首）。 */
export function isDonePost(body) {
  const clean = stripCodeSpans(body).trim();
  return /^(?:@[a-z0-9][a-z0-9_-]*[\s,:：]*)*\[done\]/i.test(clean);
}

/** 提取 [done] 后的简短摘要，用于成员卡片与总览展示。 */
export function extractDoneSummary(body) {
  const clean = String(body ?? '').trim();
  const match = clean.match(/\[done\]\s*([\s\S]*)/i);
  if (!match) return '';
  const firstLine = match[1].trim().split(/\r?\n/, 1)[0]?.trim() || '';
  return firstLine.length > 140 ? `${firstLine.slice(0, 137)}…` : firstLine;
}

/** 解析帖子中的 `Screenshot: <path> | <caption>` 行。 */
export function extractScreenshots(body) {
  const results = [];
  const lines = String(body ?? '').split(/\r?\n/);
  for (const line of lines) {
    const match = line.match(SCREENSHOT_LINE_RE);
    if (!match) continue;
    const rawPath = match[1].trim().replace(/^["'`]|["'`]$/g, '');
    if (!rawPath || rawPath.includes('\0')) continue;
    const lower = rawPath.toLowerCase();
    const dotIdx = lower.lastIndexOf('.');
    const ext = dotIdx >= 0 ? lower.slice(dotIdx) : '';
    if (!IMAGE_EXTENSIONS.has(ext)) continue;
    const caption = (match[2] ?? '').trim().slice(0, 120);
    results.push({ path: rawPath, caption });
  }
  return results;
}

/** 截断字符串到单行上限，用于 DSH 通知摘要与标题派生。 */
export function compactText(text, maxChars = 120) {
  const oneLine = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (oneLine.length <= maxChars) return oneLine;
  return `${oneLine.slice(0, Math.max(1, maxChars - 1))}…`;
}
