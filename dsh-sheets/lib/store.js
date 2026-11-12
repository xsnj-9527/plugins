/**
 * Durable spreadsheet storage under $DSH_HOME/dsh-sheets.
 *
 * Layout:
 *   sheets/<id>/sheet.json            latest document
 *   sheets/<id>/versions/v0004.json   immutable snapshot per version
 *   exports/<id>-v4.xlsx              exported files
 *
 * Writes are serialized per document and land through a temp file + rename.
 * Every replace records a cell-level diff, which is the tracked-changes log.
 */
import { mkdir, readFile, readdir, rename, writeFile } from 'node:fs/promises'
import { randomBytes } from 'node:crypto'
import path from 'node:path'
import { diffSheets, newSheetDocId, sanitizeSheet, MAX_SHEETS } from './model.js'

const MAX_CHANGES = 200

export class SheetStore {
  constructor(root) {
    this.root = root
    /** @type {Map<string, Promise<unknown>>} */
    this.queues = new Map()
  }

  docDir(id) {
    return path.join(this.root, 'sheets', id)
  }

  docFile(id) {
    return path.join(this.docDir(id), 'sheet.json')
  }

  async list() {
    const dir = path.join(this.root, 'sheets')
    let entries = []
    try {
      entries = await readdir(dir, { withFileTypes: true })
    } catch (error) {
      if (error.code === 'ENOENT') return []
      throw error
    }
    const documents = []
    for (const entry of entries) {
      if (!entry.isDirectory()) continue
      try {
        const document = await this.read(entry.name)
        documents.push({
          sheetId: document.id,
          title: document.title,
          version: document.version,
          updatedAt: document.updatedAt,
          counts: counts(document),
        })
      } catch {
        // A document removed between readdir and read is skipped, not fatal.
      }
    }
    return documents.sort((left, right) => String(right.updatedAt).localeCompare(String(left.updatedAt)))
  }

  async read(id) {
    const raw = await readFile(this.docFile(id), 'utf8')
    const document = JSON.parse(raw)
    if (document.id !== id) throw new Error(`sheet "${id}" is corrupt: id mismatch`)
    return document
  }

  async create({ title, build }) {
    const now = new Date().toISOString()
    const document = {
      schemaVersion: 1,
      id: newSheetDocId(),
      title,
      createdAt: now,
      updatedAt: now,
      version: 1,
      sheets: [],
      changes: [],
    }
    if (build) await build(document)
    if (document.sheets.length === 0) document.sheets.push(sanitizeSheet({ name: 'Sheet1' }, []))
    document.sheets = document.sheets.map((sheet) => sanitizeSheet(sheet, document.sheets))
    await this.persist(document, 'created')
    return document
  }

  /** Serialized read-modify-write; the mutator returns a version note. */
  async update(id, mutate) {
    const previous = this.queues.get(id) ?? Promise.resolve()
    const next = previous.then(async () => {
      const document = await this.read(id)
      const note = await mutate(document)
      if (note === false) return document
      document.version += 1
      document.updatedAt = new Date().toISOString()
      await this.persist(document, note || 'updated')
      return document
    })
    this.queues.set(id, next.catch(() => {}))
    return next
  }

  /** Replace the grid from the Web panel and record the cell-level diff. */
  async replace(id, incoming) {
    if (incoming === null || typeof incoming !== 'object') throw new Error('sheet payload must be an object')
    return this.update(id, (document) => {
      const next = {
        ...document,
        title: String(incoming.title ?? document.title).slice(0, 200),
        sheets: Array.isArray(incoming.sheets)
          ? incoming.sheets.slice(0, MAX_SHEETS).map((sheet) => sanitizeSheet(sheet, document.sheets))
          : document.sheets,
      }
      const changes = diffSheets(document, next)
      const structural = JSON.stringify(document.sheets.map((sheet) => [sheet.cf ?? null, sheet.charts ?? null, sheet.name]))
        !== JSON.stringify(next.sheets.map((sheet) => [sheet.cf ?? null, sheet.charts ?? null, sheet.name]))
      next.changes = mergeChanges(document.changes, changes, 'panel')
      document.title = next.title
      document.sheets = next.sheets
      document.changes = next.changes
      if (changes.length === 0 && !structural) return false
      return changes.length === 0 ? 'panel edited sheet layout' : `panel edited ${changes.length} cell(s)`
    })
  }

  /** The range the user drag-selected in the panel, so "ask about this range" works from chat. */
  async setSelection(id, selection) {
    await this.read(id)
    const range = String(selection?.range ?? '').toUpperCase().replaceAll('$', '')
    if (!/^[A-Z]{1,2}[1-9]\d{0,3}(:[A-Z]{1,2}[1-9]\d{0,3})?$/.test(range)) throw new Error('invalid range')
    const record = { sheet: String(selection?.sheet ?? '').slice(0, 80), range, at: new Date().toISOString() }
    await mkdir(this.docDir(id), { recursive: true })
    await atomicWrite(path.join(this.docDir(id), 'selection.json'), JSON.stringify(record))
    return record
  }

  async readSelection(id) {
    try {
      return JSON.parse(await readFile(path.join(this.docDir(id), 'selection.json'), 'utf8'))
    } catch (error) {
      if (error.code === 'ENOENT') return null
      throw error
    }
  }

  async versions(id) {
    const dir = path.join(this.docDir(id), 'versions')
    const files = (await readdir(dir)).filter((name) => /^v\d+\.json$/.test(name)).sort().reverse()
    const history = []
    for (const file of files) {
      const snapshot = JSON.parse(await readFile(path.join(dir, file), 'utf8'))
      history.push({ version: snapshot.version, at: snapshot.at, note: snapshot.note })
    }
    return history
  }

  /**
   * Restore a prior snapshot as a *new* version, so the current state remains
   * in the history and can itself be rolled back to later.
   */
  async rollback(id, version) {
    const target = Number(version)
    if (!Number.isInteger(target) || target < 1) throw new Error('version must be a positive integer')
    return this.update(id, async (document) => {
      if (document.version === target) return false
      const file = path.join(this.docDir(id), 'versions', `v${String(target).padStart(4, '0')}.json`)
      let snapshot
      try {
        snapshot = JSON.parse(await readFile(file, 'utf8'))
      } catch (error) {
        if (error.code === 'ENOENT') throw new Error(`version ${target} not found`)
        throw error
      }
      const past = snapshot.document
      if (!past || !Array.isArray(past.sheets)) throw new Error(`version ${target} is corrupt`)
      const restored = {
        ...document,
        title: String(past.title ?? document.title).slice(0, 200),
        sheets: past.sheets.slice(0, MAX_SHEETS).map((sheet) => sanitizeSheet(sheet, past.sheets)),
      }
      const changes = diffSheets(document, restored)
      if (changes.length === 0) {
        changes.push({ sheet: '*', ref: '*', before: `v${document.version}`, after: `restored v${target}` })
      }
      document.title = restored.title
      document.sheets = restored.sheets
      document.changes = mergeChanges(document.changes, changes, 'rollback')
      return `rolled back to v${target}`
    })
  }

  async writeExport(id, version, extension, content) {
    const target = path.join(this.root, 'exports', `${id}-v${version}.${extension}`)
    await mkdir(path.dirname(target), { recursive: true })
    await atomicWrite(target, content)
    return { path: target, bytes: Buffer.byteLength(content) }
  }

  async persist(document, note) {
    const dir = this.docDir(document.id)
    const versionsDir = path.join(dir, 'versions')
    await mkdir(versionsDir, { recursive: true })
    const snapshot = JSON.stringify({ version: document.version, at: document.updatedAt, note, document }, null, 2)
    await atomicWrite(path.join(versionsDir, `v${String(document.version).padStart(4, '0')}.json`), snapshot)
    await atomicWrite(this.docFile(document.id), JSON.stringify(document, null, 2))
  }
}

/** Append a change batch, newest first, capped so the document stays small. */
export function mergeChanges(existing, changes, source) {
  if (changes.length === 0) return existing ?? []
  const record = { at: new Date().toISOString(), source, count: changes.length, cells: changes.slice(0, 200) }
  return [record, ...(existing ?? [])].slice(0, MAX_CHANGES)
}

export function counts(document) {
  let cells = 0
  for (const sheet of document.sheets) cells += Object.keys(sheet.cells).length
  return { sheets: document.sheets.length, cells }
}

export async function atomicWrite(target, content) {
  const temp = `${target}.${randomBytes(4).toString('hex')}.tmp`
  if (Buffer.isBuffer(content)) await writeFile(temp, content)
  else await writeFile(temp, content, 'utf8')
  await rename(temp, target)
}
