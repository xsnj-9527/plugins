/**
 * Export renderers: Markdown, slide outline, and a self-contained interactive
 * HTML board (template in assets/whiteboard.html).
 */
import { readFileSync } from 'node:fs'

const HTML_TEMPLATE = readFileSync(new URL('../assets/whiteboard.html', import.meta.url), 'utf8')
// The browser page reuses the exact geometry/SVG code the panel and svg export use (dependency-free ES module).
const GEOMETRY_SOURCE = readFileSync(new URL('./geometry.js', import.meta.url), 'utf8').replace(/^export /gm, '')
const GEOMETRY_SCRIPT = `(function () {\n${GEOMETRY_SOURCE}\nwindow.__geometry = { computeGeometry, renderSvg, arrange };\n})();`

const STATUS_LABEL = { todo: '待办', doing: '进行中', done: '已完成' }

function groupTitle(board, groupId) {
  return board.groups.find((group) => group.id === groupId)?.title ?? '未分组'
}

function labelOf(board, nodeId) {
  const node = board.nodes.find((item) => item.id === nodeId)
  if (!node) return nodeId
  return node.text.length > 40 ? `${node.text.slice(0, 37)}…` : node.text
}

function noteLine(node) {
  const parts = [`- ${node.text}`]
  if (node.owner) parts.push(`— @${node.owner}`)
  if (node.status) parts.push(`[${STATUS_LABEL[node.status] ?? node.status}]`)
  if (node.when) parts.push(`(${node.when})`)
  const line = parts.join(' ')
  return node.detail ? `${line}\n  - ${node.detail}` : line
}

export function toMarkdown(board) {
  const lines = [`# ${board.title}`]
  if (board.summary) lines.push('', `> ${board.summary}`)
  lines.push('', `_版本 v${board.version} · 更新于 ${board.updatedAt}_`)

  const ordered = []
  for (const group of board.groups) {
    ordered.push({
      title: group.title,
      nodes: board.nodes.filter((node) => node.groupId === group.id && node.kind === 'sticky'),
    })
  }
  const loose = board.nodes.filter((node) => node.kind === 'sticky' && !board.groups.some((group) => group.id === node.groupId))
  if (loose.length > 0) ordered.push({ title: '未分组', nodes: loose })

  for (const section of ordered) {
    if (section.nodes.length === 0) continue
    lines.push('', `## ${section.title}`, '')
    for (const node of section.nodes) lines.push(noteLine(node))
  }

  const milestones = board.nodes.filter((node) => node.kind === 'milestone')
  if (milestones.length > 0) {
    lines.push('', '## 时间线', '', '| 时间 | 里程碑 | 负责人 |', '| --- | --- | --- |')
    for (const node of milestones) {
      lines.push(`| ${node.when || '—'} | ${node.text} | ${node.owner ? `@${node.owner}` : '—'} |`)
    }
  }

  const actions = board.nodes.filter((node) => node.kind === 'action')
  if (actions.length > 0) {
    lines.push('', '## 行动项', '')
    for (const node of actions) {
      const box = node.status === 'done' ? 'x' : ' '
      const tail = [node.owner ? `@${node.owner}` : '', node.when ?? '', node.status ? STATUS_LABEL[node.status] ?? node.status : '']
        .filter(Boolean)
        .join(' · ')
      lines.push(`- [${box}] ${node.text}${tail ? ` (${tail})` : ''}`)
      if (node.detail) lines.push(`  - ${node.detail}`)
    }
  }

  if (board.edges.length > 0) {
    lines.push('', '## 关联', '')
    for (const edge of board.edges) {
      lines.push(`- ${labelOf(board, edge.from)} → ${labelOf(board, edge.to)}${edge.label ? `（${edge.label}）` : ''}`)
    }
  }
  return `${lines.join('\n')}\n`
}

/** Slide-friendly outline: one heading per group, no tables. */
export function toOutline(board) {
  const lines = [`# ${board.title}`]
  if (board.summary) lines.push('', `> ${board.summary}`)

  for (const group of board.groups) {
    const nodes = board.nodes.filter((node) => node.groupId === group.id && node.kind === 'sticky')
    if (nodes.length === 0) continue
    lines.push('', '---', '', `## ${group.title}`, '')
    for (const node of nodes) {
      lines.push(`- ${node.text}${node.owner ? `（@${node.owner}）` : ''}`)
    }
  }

  const milestones = board.nodes.filter((node) => node.kind === 'milestone')
  if (milestones.length > 0) {
    lines.push('', '---', '', '## 时间线', '')
    for (const node of [...milestones].sort((left, right) => String(left.when ?? '').localeCompare(String(right.when ?? '')))) {
      lines.push(`- ${node.when ? `${node.when}：` : ''}${node.text}`)
    }
  }

  const actions = board.nodes.filter((node) => node.kind === 'action')
  if (actions.length > 0) {
    lines.push('', '---', '', '## 下一步', '')
    for (const node of actions) {
      lines.push(`- ${node.text}${node.owner ? `（@${node.owner}）` : ''}${node.status === 'done' ? ' ✅' : ''}`)
    }
  }
  return `${lines.join('\n')}\n`
}

export function toHtml(board) {
  // `</script>` inside the JSON would close the host script tag; escaping `<` keeps the payload inert.
  const json = JSON.stringify(board).replaceAll('<', '\\u003c')
  // Function replacers: `$&` / `$'` in card text or code must not be treated as replacement patterns.
  return HTML_TEMPLATE.replace('__GEOMETRY_JS__', () => GEOMETRY_SCRIPT).replace('__BOARD_JSON__', () => json)
}
