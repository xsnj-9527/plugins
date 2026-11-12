/**
 * Durable board storage under $DSH_HOME/dsh-whiteboards.
 *
 * Layout:
 *   boards/<id>/board.json            latest board
 *   boards/<id>/versions/v0003.json   immutable snapshot per version
 *   exports/<id>-v3.html              exported artifacts
 *
 * Every write is serialized per board and lands through a temp file + rename,
 * so a crash cannot leave a half-written board.
 */
import { mkdir, readFile, readdir, rename, writeFile } from 'node:fs/promises'
import { randomBytes } from 'node:crypto'
import path from 'node:path'
import { newBoardId, nextNodeId } from './model.js'

export class BoardStore {
  constructor(root) {
    this.root = root
    /** @type {Map<string, Promise<unknown>>} per-board write queue */
    this.queues = new Map()
  }

  boardDir(id) {
    return path.join(this.root, 'boards', id)
  }

  boardFile(id) {
    return path.join(this.boardDir(id), 'board.json')
  }

  async list() {
    const dir = path.join(this.root, 'boards')
    let entries = []
    try {
      entries = await readdir(dir, { withFileTypes: true })
    } catch (error) {
      if (error.code === 'ENOENT') return []
      throw error
    }
    const boards = []
    for (const entry of entries) {
      if (!entry.isDirectory()) continue
      try {
        const board = await this.read(entry.name)
        boards.push({
          boardId: board.id,
          title: board.title,
          version: board.version,
          updatedAt: board.updatedAt,
          counts: summarise(board),
        })
      } catch {
        // A board removed or corrupted between readdir and read is skipped, not fatal.
      }
    }
    return boards.sort((left, right) => String(right.updatedAt).localeCompare(String(left.updatedAt)))
  }

  async read(id) {
    const raw = await readFile(this.boardFile(id), 'utf8')
    const board = JSON.parse(raw)
    if (board.id !== id) throw new Error(`board "${id}" is corrupt: id mismatch`)
    return board
  }

  async create({ title, summary, build }) {
    const now = new Date().toISOString()
    const board = {
      schemaVersion: 1,
      id: newBoardId(),
      title,
      summary: summary ?? '',
      createdAt: now,
      updatedAt: now,
      version: 1,
      groups: [],
      nodes: [],
      edges: [],
    }
    if (build) await build(board)
    await this.persist(board, 'created')
    return board
  }

  /** Version history, newest first. */
  async versions(id) {    const dir = path.join(this.boardDir(id), 'versions')
    const files = (await readdir(dir)).filter((name) => /^v\d+\.json$/.test(name)).sort().reverse()
    const history = []
    for (const file of files) {
      const snapshot = JSON.parse(await readFile(path.join(dir, file), 'utf8'))
      history.push({ version: snapshot.version, at: snapshot.at, note: snapshot.note })
    }
    return history
  }

  /** Restore a snapshot as a NEW version so the current state stays recoverable. */
  async rollback(id, version) {
    const target = Number(version)
    if (!Number.isInteger(target) || target < 1) throw new Error('version must be a positive integer')
    return this.update(id, async (board) => {
      if (board.version === target) return false
      const file = path.join(this.boardDir(id), 'versions', `v${String(target).padStart(4, '0')}.json`)
      let snapshot
      try {
        snapshot = JSON.parse(await readFile(file, 'utf8'))
      } catch (error) {
        if (error.code === 'ENOENT') throw new Error(`version ${target} not found`)
        throw error
      }
      const past = snapshot.board
      if (!past || !Array.isArray(past.nodes)) throw new Error(`version ${target} is corrupt`)
      board.title = String(past.title ?? board.title).slice(0, 200)
      board.summary = String(past.summary ?? '').slice(0, 2000)
      board.groups = sanitizeGroups(past.groups)
      board.nodes = sanitizeNodes(past.nodes)
      board.edges = sanitizeEdges(past.edges)
      return `rolled back to v${target}`
    })
  }

  /** The region the user framed on the canvas, so "ask about this part" works from chat. */
  async setSelection(id, selection) {
    await this.read(id)
    const region = selection?.region
    const num = (value) => (Number.isFinite(value) ? Math.round(value) : 0)
    const record = {
      region: region && typeof region === 'object' ? { x: num(region.x), y: num(region.y), w: num(region.w), h: num(region.h) } : null,
      nodeIds: Array.isArray(selection?.nodeIds) ? selection.nodeIds.filter((item) => typeof item === 'string').slice(0, 500) : [],
      at: new Date().toISOString(),
    }
    await mkdir(this.boardDir(id), { recursive: true })
    await atomicWrite(path.join(this.boardDir(id), 'selection.json'), JSON.stringify(record))
    return record
  }

  async readSelection(id) {
    try {
      return JSON.parse(await readFile(path.join(this.boardDir(id), 'selection.json'), 'utf8'))
    } catch (error) {
      if (error.code === 'ENOENT') return null
      throw error
    }
  }

  /** Serialized read-modify-write. Mutator returns a version note, or false to skip saving. */
  async update(id, mutate) {
    const previous = this.queues.get(id) ?? Promise.resolve()
    const next = previous.then(async () => {
      const board = await this.read(id)
      const note = await mutate(board)
      if (note === false) return board
      board.version += 1
      board.updatedAt = new Date().toISOString()
      await this.persist(board, note || 'updated')
      return board
    })
    this.queues.set(id, next.catch(() => {}))
    return next
  }

  /** Replace user-editable content from the Web panel, keeping ids and history. */
  async replace(id, incoming) {
    if (incoming === null || typeof incoming !== 'object') throw new Error('board payload must be an object')
    return this.update(id, (board) => {
      board.title = String(incoming.title ?? board.title).slice(0, 200)
      board.summary = String(incoming.summary ?? board.summary ?? '').slice(0, 2000)
      board.groups = sanitizeGroups(incoming.groups)
      board.nodes = sanitizeNodes(incoming.nodes)
      board.edges = sanitizeEdges(incoming.edges)
      return 'edited in the whiteboard panel'
    })
  }

  /** Append nodes in call order; shared by create/add/plan so ids never collide. */
  appendNodes(board, drafts) {
    const added = []
    for (const draft of drafts) {
      const node = { id: nextNodeId(board.nodes), ...draft }
      board.nodes.push(node)
      added.push(node)
    }
    return added
  }

  async persist(board, note) {
    const dir = this.boardDir(board.id)
    const versionsDir = path.join(dir, 'versions')
    await mkdir(versionsDir, { recursive: true })
    const snapshot = JSON.stringify({ version: board.version, at: board.updatedAt, note, board }, null, 2)
    await atomicWrite(path.join(versionsDir, `v${String(board.version).padStart(4, '0')}.json`), snapshot)
    await atomicWrite(this.boardFile(board.id), JSON.stringify(board, null, 2))
  }

  async writeExport(board, format, content, outPath) {
    const ext = format === 'html' ? 'html' : format === 'svg' ? 'svg' : 'md'
    const target = outPath
      ? path.resolve(outPath)
      : path.join(this.root, 'exports', `${board.id}-v${board.version}-${format}.${ext}`)
    await mkdir(path.dirname(target), { recursive: true })
    await atomicWrite(target, content)
    return { path: target, bytes: Buffer.byteLength(content, 'utf8') }
  }
}

function summarise(board) {
  let notes = 0
  let actions = 0
  let milestones = 0
  for (const node of board.nodes) {
    if (node.kind === 'action') actions += 1
    else if (node.kind === 'milestone') milestones += 1
    else notes += 1
  }
  return { notes, actions, milestones, groups: board.groups.length, edges: board.edges.length }
}

const KINDS = new Set(['sticky', 'action', 'milestone'])
const SHAPE_SET = new Set(['rect', 'ellipse', 'diamond', 'database', 'text'])
const ARROW_SET = new Set(['end', 'both', 'none'])
const STATUSES = new Set(['todo', 'doing', 'done'])

function shrink(value, max) {
  return typeof value === 'string' ? value.slice(0, max) : ''
}

function sanitizeGroups(list) {
  if (!Array.isArray(list)) return []
  const seen = new Set()
  const groups = []
  for (const raw of list.slice(0, 100)) {
    if (raw === null || typeof raw !== 'object') continue
    const id = shrink(raw.id, 40)
    if (id === '' || seen.has(id)) continue
    seen.add(id)
    groups.push({ id, title: shrink(raw.title, 120) || id, color: shrink(raw.color, 40) || undefined })
  }
  return groups
}

function sanitizeNodes(list) {
  if (!Array.isArray(list)) return []
  const seen = new Set()
  const nodes = []
  for (const raw of list.slice(0, 2000)) {
    if (raw === null || typeof raw !== 'object') continue
    const id = shrink(raw.id, 40)
    if (id === '' || seen.has(id)) continue
    seen.add(id)
    const node = { id, kind: KINDS.has(raw.kind) ? raw.kind : 'sticky', text: shrink(raw.text, 2000) }
    if (typeof raw.groupId === 'string') node.groupId = shrink(raw.groupId, 40)
    if (typeof raw.owner === 'string') node.owner = shrink(raw.owner, 80)
    if (STATUSES.has(raw.status)) node.status = raw.status
    if (typeof raw.when === 'string') node.when = shrink(raw.when, 80)
    if (typeof raw.detail === 'string') node.detail = shrink(raw.detail, 4000)
    if (Number.isFinite(raw.x)) node.x = raw.x
    if (Number.isFinite(raw.y)) node.y = raw.y
    if (SHAPE_SET.has(raw.shape)) node.shape = raw.shape
    if (typeof raw.fill === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(raw.fill.trim())) node.fill = raw.fill.trim()
    if (Number.isFinite(raw.w)) node.w = Math.min(800, Math.max(60, raw.w))
    if (Number.isFinite(raw.h)) node.h = Math.min(800, Math.max(40, raw.h))
    nodes.push(node)
  }
  return nodes
}

function sanitizeEdges(list) {
  if (!Array.isArray(list)) return []
  const seen = new Set()
  const edges = []
  for (const raw of list.slice(0, 5000)) {
    if (raw === null || typeof raw !== 'object') continue
    const id = shrink(raw.id, 40)
    const from = shrink(raw.from, 40)
    const to = shrink(raw.to, 40)
    if (id === '' || from === '' || to === '' || seen.has(id)) continue
    seen.add(id)
    const edge = { id, from, to }
    if (typeof raw.label === 'string') edge.label = shrink(raw.label, 120)
    if (ARROW_SET.has(raw.arrow) && raw.arrow !== 'end') edge.arrow = raw.arrow
    edges.push(edge)
  }
  return edges
}

async function atomicWrite(target, content) {
  const temp = `${target}.${randomBytes(4).toString('hex')}.tmp`
  await writeFile(temp, content, 'utf8')
  await rename(temp, target)
}
