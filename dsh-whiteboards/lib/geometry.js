/**
 * Canvas geometry: pixel boxes for every card, section rectangles behind groups,
 * and straight arrows clipped to the card outlines. Shared by the panel route
 * (so the browser only draws) and the SVG export.
 */
const FONT = 13
const LINE = 18
const PAD = 12
const GROUP_COLORS = ['#4d6bfe', '#16a34a', '#d97706', '#db2777', '#7c3aed', '#0891b2']

const isWide = (ch) => /[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe6f\uff00-\uff60\uffe0-\uffe6]/.test(ch)
const charWidth = (ch) => (isWide(ch) ? FONT : ch === ' ' ? 4 : FONT * 0.56)

export function wrapText(text, maxWidth, maxLines = 8) {
  const lines = []
  for (const paragraph of String(text ?? '').split(/\r?\n/)) {
    let current = ''
    let width = 0
    for (const ch of paragraph) {
      const w = charWidth(ch)
      if (width + w > maxWidth && current !== '') {
        lines.push(current)
        current = ''
        width = 0
      }
      current += ch
      width += w
    }
    lines.push(current)
  }
  if (lines.length > maxLines) {
    const cut = lines.slice(0, maxLines)
    cut[maxLines - 1] = `${cut[maxLines - 1].slice(0, -1)}…`
    return cut
  }
  return lines
}

const STATUS = { todo: '待办', doing: '进行中', done: '已完成' }

export function metaLine(node) {
  return [node.owner ? `@${node.owner}` : '', node.when ?? '', node.status && node.kind !== 'action' ? STATUS[node.status] ?? '' : node.status === 'done' ? '已完成' : '']
    .filter(Boolean)
    .join(' · ')
}

export function defaultSize(node) {
  const shape = node.shape ?? 'rect'
  const w = node.w ?? (shape === 'text' ? 170 : shape === 'diamond' ? 190 : shape === 'ellipse' ? 180 : 200)
  const inner = shape === 'diamond' ? w * 0.6 : shape === 'ellipse' ? w * 0.78 : w - PAD * 2
  const lines = wrapText(node.text, inner)
  const meta = metaLine(node)
  const contentH = lines.length * LINE + (meta ? 20 : 0)
  const minH = shape === 'diamond' ? 96 : shape === 'database' ? 84 : shape === 'text' ? 28 : 60
  let h = node.h ?? Math.round(Math.max(minH, contentH + PAD * 2 + (shape === 'database' ? 16 : shape === 'diamond' ? 28 : shape === 'ellipse' ? 10 : 0)))
  if (shape === 'diamond' && node.h === undefined) h = Math.max(h, w * 0.55)
  return { w, h, lines, meta }
}

/** Where a ray from the box centre toward (tx, ty) leaves the outline. */
export function clipToBox(box, tx, ty, shape = 'rect') {
  const cx = box.x + box.w / 2
  const cy = box.y + box.h / 2
  const dx = tx - cx
  const dy = ty - cy
  if (dx === 0 && dy === 0) return { x: cx, y: cy }
  const hw = box.w / 2
  const hh = box.h / 2
  let t
  if (shape === 'ellipse') t = 1 / Math.sqrt((dx * dx) / (hw * hw) + (dy * dy) / (hh * hh))
  else if (shape === 'diamond') t = 1 / (Math.abs(dx) / hw + Math.abs(dy) / hh)
  else t = Math.min(dx !== 0 ? hw / Math.abs(dx) : Infinity, dy !== 0 ? hh / Math.abs(dy) : Infinity)
  return { x: cx + dx * t, y: cy + dy * t }
}

export function sectionColor(board, group, index) {
  return group.color || GROUP_COLORS[index % GROUP_COLORS.length]
}

export function computeGeometry(board) {
  const columnOf = new Map(board.groups.map((group, index) => [group.id, index]))
  const loose = board.groups.length
  const cursor = new Map()
  const nodes = {}
  for (const node of board.nodes) {
    const size = defaultSize(node)
    const column = node.groupId != null && columnOf.has(node.groupId) ? columnOf.get(node.groupId) : loose
    const top = cursor.get(column) ?? 150
    const x = Number.isFinite(node.x) ? node.x : 48 + column * 290
    const y = Number.isFinite(node.y) ? node.y : top
    cursor.set(column, top + size.h + 18)
    nodes[node.id] = { id: node.id, x, y, ...size, shape: node.shape ?? 'rect' }
  }

  const sections = []
  board.groups.forEach((group, index) => {
    const members = board.nodes.filter((node) => node.groupId === group.id).map((node) => nodes[node.id])
    if (members.length === 0) return
    const x0 = Math.min(...members.map((m) => m.x)) - 16
    const y0 = Math.min(...members.map((m) => m.y)) - 40
    const x1 = Math.max(...members.map((m) => m.x + m.w)) + 16
    const y1 = Math.max(...members.map((m) => m.y + m.h)) + 16
    sections.push({ id: group.id, title: group.title, color: sectionColor(board, group, index), x: x0, y: y0, w: x1 - x0, h: y1 - y0 })
  })

  const edges = []
  for (const edge of board.edges) {
    const a = nodes[edge.from]
    const b = nodes[edge.to]
    if (!a || !b) continue
    const from = clipToBox(a, b.x + b.w / 2, b.y + b.h / 2, a.shape)
    const to = clipToBox(b, a.x + a.w / 2, a.y + a.h / 2, b.shape)
    edges.push({ id: edge.id, from: edge.from, to: edge.to, label: edge.label ?? '', arrow: edge.arrow ?? 'end', x1: from.x, y1: from.y, x2: to.x, y2: to.y })
  }

  let width = 800
  let height = 480
  for (const box of [...Object.values(nodes), ...sections]) {
    width = Math.max(width, box.x + box.w + 60)
    height = Math.max(height, box.y + box.h + 60)
  }
  return { nodes, sections, edges, width: Math.ceil(width), height: Math.ceil(height) }
}

/** Automatic layouts. They only write x/y; `columns` clears them (back to group columns). */
export function arrange(board, layout) {
  const nodes = board.nodes
  const sizes = new Map(nodes.map((node) => [node.id, defaultSize(node)]))
  if (layout === 'columns') {
    for (const node of nodes) {
      delete node.x
      delete node.y
    }
    return 'columns'
  }
  if (layout === 'grid') {
    const cols = Math.max(1, Math.ceil(Math.sqrt(nodes.length)))
    const ordered = [...nodes].sort((a, b) => groupRank(board, a) - groupRank(board, b))
    const rowH = []
    ordered.forEach((node, index) => {
      const row = Math.floor(index / cols)
      rowH[row] = Math.max(rowH[row] ?? 0, sizes.get(node.id).h)
    })
    ordered.forEach((node, index) => {
      const row = Math.floor(index / cols)
      const y = 120 + rowH.slice(0, row).reduce((sum, h) => sum + h + 28, 0)
      node.x = 48 + (index % cols) * 260
      node.y = y
    })
    return 'grid'
  }
  if (layout === 'timeline') {
    const timed = nodes.filter((node) => node.kind === 'milestone' || node.when)
    const ordered = [...(timed.length ? timed : nodes)].sort((a, b) => String(a.when ?? '').localeCompare(String(b.when ?? '')) || nodes.indexOf(a) - nodes.indexOf(b))
    ordered.forEach((node, index) => {
      node.x = 48 + index * 250
      node.y = index % 2 === 0 ? 150 : 270
    })
    const rest = nodes.filter((node) => !ordered.includes(node))
    rest.forEach((node, index) => {
      node.x = 48 + (index % Math.max(1, ordered.length)) * 250
      node.y = 420 + Math.floor(index / Math.max(1, ordered.length)) * 130
    })
    return 'timeline'
  }
  if (layout === 'flow') {
    const layer = new Map(nodes.map((node) => [node.id, 0]))
    for (let pass = 0; pass < nodes.length; pass += 1) {
      let changed = false
      for (const edge of board.edges) {
        if (!layer.has(edge.from) || !layer.has(edge.to)) continue
        const next = layer.get(edge.from) + 1
        if (next > layer.get(edge.to) && next <= nodes.length) {
          layer.set(edge.to, next)
          changed = true
        }
      }
      if (!changed) break
    }
    const slot = new Map()
    for (const node of nodes) {
      const l = layer.get(node.id)
      const row = slot.get(l) ?? 0
      slot.set(l, row + 1)
      node.x = 48 + l * 300
      node.y = 120 + row * 140
    }
    return 'flow'
  }
  throw new Error(`unknown layout: ${layout}`)
}

function groupRank(board, node) {
  const index = board.groups.findIndex((group) => group.id === node.groupId)
  return index < 0 ? board.groups.length : index
}

/* ── SVG export ─────────────────────────────────────────────────────────── */

const esc = (value) => String(value ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch])

const KIND_FILL = { sticky: '#fff7cc', action: '#e6f0ff', milestone: '#e3f7e8' }
const KIND_STROKE = { sticky: '#f0d86a', action: '#9cc1f5', milestone: '#86d19a' }

export function nodeFill(node) {
  return node.fill ?? KIND_FILL[node.kind] ?? '#fff7cc'
}

export function renderSvg(board) {
  const g = computeGeometry(board)
  const parts = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${g.width} ${g.height}" width="${g.width}" height="${g.height}" font-family="'Microsoft YaHei',system-ui,sans-serif" font-size="${FONT}">`,
    `<defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M0,0L10,5L0,10z" fill="#64748b"/></marker></defs>`,
    `<rect width="100%" height="100%" fill="#ffffff"/>`,
    `<text x="48" y="48" font-size="20" font-weight="600" fill="#1b1f24">${esc(board.title)}</text>`,
  ]
  if (board.summary) parts.push(`<text x="48" y="72" font-size="13" fill="#64748b">${esc(board.summary.slice(0, 120))}</text>`)
  for (const section of g.sections) {
    parts.push(`<rect x="${section.x}" y="${section.y}" width="${section.w}" height="${section.h}" rx="12" fill="${section.color}" fill-opacity="0.07" stroke="${section.color}" stroke-opacity="0.45" stroke-dasharray="6 4"/>`)
    parts.push(`<text x="${section.x + 14}" y="${section.y + 24}" font-weight="600" fill="${section.color}">${esc(section.title)}</text>`)
  }
  for (const edge of g.edges) {
    const start = edge.arrow === 'both' ? ' marker-start="url(#arrow)"' : ''
    const end = edge.arrow === 'none' ? '' : ' marker-end="url(#arrow)"'
    parts.push(`<line x1="${edge.x1}" y1="${edge.y1}" x2="${edge.x2}" y2="${edge.y2}" stroke="#64748b" stroke-width="1.6"${start}${end}/>`)
    if (edge.label) parts.push(`<text x="${(edge.x1 + edge.x2) / 2}" y="${(edge.y1 + edge.y2) / 2 - 6}" text-anchor="middle" font-size="11" fill="#475569" stroke="#fff" stroke-width="3" paint-order="stroke">${esc(edge.label)}</text>`)
  }
  for (const node of board.nodes) {
    const box = g.nodes[node.id]
    parts.push(svgNode(node, box))
  }
  parts.push('</svg>')
  return parts.join('')
}

export function svgNode(node, box) {
  const fill = nodeFill(node)
  const stroke = node.fill ? '#94a3b8' : KIND_STROKE[node.kind] ?? '#cbd5e1'
  const { x, y, w, h } = box
  let shape
  switch (box.shape) {
    case 'ellipse':
      shape = `<ellipse cx="${x + w / 2}" cy="${y + h / 2}" rx="${w / 2}" ry="${h / 2}" fill="${fill}" stroke="${stroke}"/>`
      break
    case 'diamond':
      shape = `<polygon points="${x + w / 2},${y} ${x + w},${y + h / 2} ${x + w / 2},${y + h} ${x},${y + h / 2}" fill="${fill}" stroke="${stroke}"/>`
      break
    case 'database':
      shape = `<path d="M${x},${y + 12}v${h - 24}a${w / 2},12 0 0,0 ${w},0v${-(h - 24)}a${w / 2},12 0 0,0 ${-w},0a${w / 2},12 0 0,0 ${w},0" fill="${fill}" stroke="${stroke}"/>`
      break
    case 'text':
      shape = ''
      break
    default:
      shape = `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="${fill}" stroke="${stroke}"/>`
  }
  const lines = box.lines
  const metaH = box.meta ? 20 : 0
  const startY = y + (h - (lines.length * LINE + metaH)) / 2 + LINE * 0.78 + (box.shape === 'database' ? 6 : 0)
  const centered = box.shape !== 'rect'
  const textX = centered ? x + w / 2 : x + PAD
  const anchor = centered ? ' text-anchor="middle"' : ''
  const body = lines.map((line, i) => `<tspan x="${textX}" y="${startY + i * LINE}">${esc(line)}</tspan>`).join('')
  const meta = box.meta ? `<text x="${textX}" y="${startY + lines.length * LINE + 4}" font-size="11" fill="#64748b"${anchor}>${esc(box.meta)}</text>` : ''
  return `<g data-id="${esc(node.id)}">${shape}<text fill="#1b1f24"${anchor}>${body}</text>${meta}</g>`
}
