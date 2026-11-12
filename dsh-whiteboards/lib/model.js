/**
 * Board model: ids, validation helpers, group/edge resolution, layout.
 * No I/O here so the tools layer and tests can use it directly.
 */
import { randomBytes } from 'node:crypto'

export const KINDS = ['sticky', 'action', 'milestone']
export const STATUSES = ['todo', 'doing', 'done']
export const SHAPES = ['rect', 'ellipse', 'diamond', 'database', 'text']
export const ARROWS = ['end', 'both', 'none']
export const LAYOUTS = ['columns', 'grid', 'timeline', 'flow']
export const GROUP_COLORS = ['#4d6bfe', '#16a34a', '#d97706', '#db2777', '#7c3aed', '#0891b2']

export function newBoardId() {
  return `wb-${Date.now().toString(36)}-${randomBytes(3).toString('hex')}`
}

/** Sequential `n<number>` ids that stay stable when notes are reordered. */
export function nextNodeId(nodes) {
  let max = 0
  for (const node of nodes) {
    const match = /^n(\d+)$/.exec(String(node.id))
    if (match) max = Math.max(max, Number(match[1]))
  }
  return `n${max + 1}`
}

export function nextEdgeId(edges) {
  let max = 0
  for (const edge of edges) {
    const match = /^e(\d+)$/.exec(String(edge.id))
    if (match) max = Math.max(max, Number(match[1]))
  }
  return `e${max + 1}`
}

/** Case-insensitive group lookup; groups are addressed by title in tool calls. */
export function findGroup(board, title) {
  if (typeof title !== 'string' || title.trim() === '') return undefined
  const needle = title.trim().toLowerCase()
  return board.groups.find((group) => group.title.toLowerCase() === needle)
}

export function ensureGroup(board, title, color) {
  const existing = findGroup(board, title)
  if (existing) {
    if (color && !existing.color) existing.color = color
    return existing
  }
  const group = {
    id: `g${board.groups.length + 1}`,
    title: title.trim(),
    color: color || GROUP_COLORS[board.groups.length % GROUP_COLORS.length],
  }
  board.groups.push(group)
  return group
}

/** Resolve a node reference supplied as an id, or as its unique exact text. */
export function resolveNode(board, reference) {
  const raw = String(reference ?? '').trim()
  if (raw === '') return undefined
  const byId = board.nodes.find((node) => node.id === raw)
  if (byId) return byId
  const byText = board.nodes.filter((node) => node.text === raw)
  return byText.length === 1 ? byText[0] : undefined
}

export function counts(board) {
  const result = { notes: 0, actions: 0, milestones: 0, done: 0, groups: board.groups.length, edges: board.edges.length }
  for (const node of board.nodes) {
    if (node.kind === 'action') result.actions += 1
    else if (node.kind === 'milestone') result.milestones += 1
    else result.notes += 1
    if (node.status === 'done') result.done += 1
  }
  return result
}

/**
 * Compute display positions without persisting them: groups become columns, and
 * an explicit x/y from a move survives the next re-layout.
 */
export function layout(board) {
  const columnOf = new Map()
  board.groups.forEach((group, index) => columnOf.set(group.id, index))
  const looseColumn = board.groups.length
  const rows = new Map()
  const positions = new Map()
  for (const node of board.nodes) {
    const column = node.groupId != null && columnOf.has(node.groupId) ? columnOf.get(node.groupId) : looseColumn
    const row = rows.get(column) ?? 0
    rows.set(column, row + 1)
    positions.set(node.id, {
      x: Number.isFinite(node.x) ? node.x : 40 + column * 280,
      y: Number.isFinite(node.y) ? node.y : 140 + row * 116,
      column,
      row,
    })
  }
  return positions
}

/** Move one node to a target group (null = ungrouped) at an optional index. */
export function placeNode(board, node, groupId, index) {
  board.nodes = board.nodes.filter((item) => item.id !== node.id)
  node.groupId = groupId ?? undefined
  if (groupId == null || groupId === '') delete node.groupId
  const peers = board.nodes.filter((item) => (item.groupId ?? null) === (groupId ?? null))
  if (Number.isInteger(index) && index >= 0 && index < peers.length) {
    const anchor = peers[index]
    board.nodes.splice(board.nodes.indexOf(anchor), 0, node)
    return
  }
  const lastPeer = peers.at(-1)
  if (lastPeer) board.nodes.splice(board.nodes.indexOf(lastPeer) + 1, 0, node)
  else board.nodes.push(node)
}

export function requireString(value, label, { optional = false, max = 4000 } = {}) {
  if (value === undefined || value === null || value === '') {
    if (optional) return undefined
    throw new Error(`${label} is required`)
  }
  if (typeof value !== 'string') throw new Error(`${label} must be a string`)
  const trimmed = value.trim()
  if (trimmed === '') {
    if (optional) return undefined
    throw new Error(`${label} must not be empty`)
  }
  if (trimmed.length > max) throw new Error(`${label} must be at most ${max} characters`)
  return trimmed
}

export function requireArray(value, label, { optional = false } = {}) {
  if (value === undefined || value === null) {
    if (optional) return []
    throw new Error(`${label} is required`)
  }
  if (!Array.isArray(value)) throw new Error(`${label} must be an array`)
  return value
}

export function assertKind(kind) {
  const value = kind ?? 'sticky'
  if (!KINDS.includes(value)) throw new Error(`kind must be one of ${KINDS.join(', ')}`)
  return value
}

export function assertStatus(status) {
  if (status === undefined || status === null || status === '') return undefined
  if (!STATUSES.includes(status)) throw new Error(`status must be one of ${STATUSES.join(', ')}`)
  return status
}

export function assertShape(shape) {
  if (shape === undefined || shape === null || shape === '') return undefined
  if (!SHAPES.includes(shape)) throw new Error(`shape must be one of ${SHAPES.join(', ')}`)
  return shape
}

export function assertFill(fill) {
  if (fill === undefined || fill === null || fill === '') return undefined
  if (typeof fill !== 'string' || !/^#[0-9a-fA-F]{3,8}$/.test(fill.trim())) throw new Error('fill must be a hex color such as #fde68a')
  return fill.trim()
}
