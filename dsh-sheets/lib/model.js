/**
 * Spreadsheet addressing and sanitization shared by tools, storage, and export.
 * A document stores one sparse map of cells per sheet; formulas stay as text and
 * are evaluated on every read so a stale cached value can never be served.
 */
import { randomBytes } from 'node:crypto'

export const MAX_SHEETS = 20
export const MAX_COLUMNS = 26
export const MAX_ROWS = 1000
export const MAX_CELLS = 30000

export const STYLE_KEYS = ['bold', 'italic', 'align', 'bg', 'fg', 'format']
export const FORMAT_KINDS = ['number', 'currency', 'percent', 'date']
export const CF_OPS = ['gt', 'gte', 'lt', 'lte', 'eq', 'ne', 'between', 'contains', 'empty', 'notEmpty']
export const CHART_TYPES = ['bar', 'line', 'pie']
export const MAX_CF_RULES = 50
export const MAX_CHARTS = 20

export function newSheetDocId() {
  return `sh-${Date.now().toString(36)}-${randomBytes(3).toString('hex')}`
}

export function newSheetId(sheets) {
  let max = 0
  for (const sheet of sheets) {
    const match = /^s(\d+)$/.exec(String(sheet.id))
    if (match) max = Math.max(max, Number(match[1]))
  }
  return `s${max + 1}`
}

export function columnIndex(letters) {
  let value = 0
  for (const ch of String(letters).toUpperCase()) value = value * 26 + (ch.charCodeAt(0) - 64)
  return value - 1
}

export function columnName(index) {
  let value = index + 1
  let name = ''
  while (value > 0) {
    const rest = (value - 1) % 26
    name = String.fromCharCode(65 + rest) + name
    value = Math.floor((value - 1) / 26)
  }
  return name
}

/** Parse A1 into zero-based coordinates, or undefined for malformed input. */
export function parseRef(ref) {
  const match = /^\$?([A-Za-z]{1,2})\$?([1-9]\d{0,3})$/.exec(String(ref ?? '').trim())
  if (!match) return undefined
  return { col: columnIndex(match[1]), row: Number(match[2]) - 1 }
}

export function refOf(col, row) {
  return `${columnName(col)}${row + 1}`
}

/** Expand "A1:C3" (or one ref) into ordered refs; undefined when malformed. */
export function expandRange(range) {
  const text = String(range ?? '').trim()
  if (text === '') return undefined
  const parts = text.split(':')
  if (parts.length > 2) return undefined
  const start = parseRef(parts[0])
  const end = parts.length === 2 ? parseRef(parts[1]) : start
  if (!start || !end) return undefined
  const refs = []
  for (let row = Math.min(start.row, end.row); row <= Math.max(start.row, end.row); row += 1) {
    for (let col = Math.min(start.col, end.col); col <= Math.max(start.col, end.col); col += 1) {
      refs.push(refOf(col, row))
    }
  }
  return refs
}

export function rangeCorners(range) {
  const refs = expandRange(range)
  if (!refs || refs.length === 0) return undefined
  return { start: parseRef(refs[0]), end: parseRef(refs[refs.length - 1]) }
}

export function createSheet(name, columns = 6, rows = 30) {
  return {
    id: null,
    name,
    columns: clampInt(columns, 1, MAX_COLUMNS, 6),
    rows: clampInt(rows, 1, MAX_ROWS, 30),
    cells: {},
  }
}

/** Trim, clamp, and drop values a spreadsheet cannot hold. */
export function sanitizeCell(raw) {
  if (raw === null || typeof raw !== 'object') return undefined
  const cell = {}
  if (raw.v !== undefined && raw.v !== null) cell.v = String(raw.v).slice(0, 2000)
  if (raw.f !== undefined && raw.f !== null) {
    const formula = String(raw.f).replace(/^=/, '').trim().slice(0, 2000)
    if (formula !== '') cell.f = formula
  }
  if (raw.style && typeof raw.style === 'object') {
    const style = {}
    if (raw.style.bold === true) style.bold = true
    if (raw.style.italic === true) style.italic = true
    if (raw.style.align === 'left' || raw.style.align === 'center' || raw.style.align === 'right') style.align = raw.style.align
    if (typeof raw.style.bg === 'string') style.bg = raw.style.bg.slice(0, 40)
    if (typeof raw.style.fg === 'string') style.fg = raw.style.fg.slice(0, 40)
    if (typeof raw.style.format === 'string') style.format = raw.style.format.slice(0, 40)
    if (Object.keys(style).length > 0) cell.style = style
  }
  if (Array.isArray(raw.options)) {
    const options = raw.options.filter((item) => typeof item === 'string' && item.trim() !== '').map((item) => item.slice(0, 100))
    if (options.length > 0) cell.options = options.slice(0, 100)
  }
  if (typeof raw.note === 'string' && raw.note.trim() !== '') cell.note = raw.note.trim().slice(0, 1000)
  if (raw.check === true) cell.check = true
  if (cell.v === undefined && cell.f === undefined && !cell.style && !cell.options && !cell.note && !cell.check) return undefined
  return cell
}

/** A conditional-format rule: cells in `range` matching `op` get bg/fg/bold. */
export function sanitizeRule(raw) {
  if (raw === null || typeof raw !== 'object') return undefined
  const range = String(raw.range ?? '').toUpperCase().replaceAll('$', '').trim()
  if (!/^[A-Z]{1,2}[1-9]\d{0,3}(:[A-Z]{1,2}[1-9]\d{0,3})?$/.test(range)) return undefined
  if (!CF_OPS.includes(raw.op)) return undefined
  const rule = { range, op: raw.op }
  if (raw.value !== undefined && raw.value !== null) rule.value = String(raw.value).slice(0, 200)
  if (raw.value2 !== undefined && raw.value2 !== null) rule.value2 = String(raw.value2).slice(0, 200)
  if (typeof raw.bg === 'string' && raw.bg) rule.bg = raw.bg.slice(0, 40)
  if (typeof raw.fg === 'string' && raw.fg) rule.fg = raw.fg.slice(0, 40)
  if (raw.bold === true) rule.bold = true
  if (!['empty', 'notEmpty'].includes(rule.op) && rule.value === undefined) return undefined
  if (rule.op === 'between' && rule.value2 === undefined) return undefined
  if (!rule.bg && !rule.fg && !rule.bold) rule.bg = '#ffe0e0'
  return rule
}

/** A chart over a block whose first row is the header and first column the labels. */
export function sanitizeChart(raw, existing = []) {
  if (raw === null || typeof raw !== 'object') return undefined
  if (!CHART_TYPES.includes(raw.type)) return undefined
  const range = String(raw.range ?? '').toUpperCase().replaceAll('$', '').trim()
  if (!/^[A-Z]{1,2}[1-9]\d{0,3}:[A-Z]{1,2}[1-9]\d{0,3}$/.test(range)) return undefined
  let id = typeof raw.id === 'string' && /^c\d+$/.test(raw.id) ? raw.id : ''
  if (!id) {
    let max = 0
    for (const chart of existing) max = Math.max(max, Number(/^c(\d+)$/.exec(chart.id)?.[1] ?? 0))
    id = `c${max + 1}`
  }
  return { id, type: raw.type, title: String(raw.title ?? '').trim().slice(0, 120), range }
}

export function sanitizeSheet(raw, sheets) {
  if (raw === null || typeof raw !== 'object') throw new Error('sheet must be an object')
  const name = String(raw.name ?? '').trim().slice(0, 80)
  if (name === '') throw new Error('sheet name is required')
  const sheet = createSheet(name, raw.columns, raw.rows)
  sheet.id = typeof raw.id === 'string' && /^s\d+$/.test(raw.id) ? raw.id : newSheetId(sheets)
  const cells = {}
  let count = 0
  for (const [ref, rawCell] of Object.entries(raw.cells ?? {})) {
    const spot = parseRef(ref)
    if (!spot || spot.col >= sheet.columns || spot.row >= sheet.rows) continue
    const cell = sanitizeCell(rawCell)
    if (!cell) continue
    cells[refOf(spot.col, spot.row)] = cell
    count += 1
    if (count >= MAX_CELLS) break
  }
  sheet.cells = cells
  if (Array.isArray(raw.cf)) sheet.cf = raw.cf.slice(0, MAX_CF_RULES).map(sanitizeRule).filter(Boolean)
  if (Array.isArray(raw.charts)) {
    const charts = []
    for (const item of raw.charts.slice(0, MAX_CHARTS)) {
      const chart = sanitizeChart(item, charts)
      if (chart && !charts.some((other) => other.id === chart.id)) charts.push(chart)
    }
    sheet.charts = charts
  }
  if (sheet.cf?.length === 0) delete sheet.cf
  if (sheet.charts?.length === 0) delete sheet.charts
  return sheet
}

export function cellAt(sheet, ref) {
  return sheet.cells[String(ref).toUpperCase()]
}

export function putCell(sheet, ref, cell) {
  const spot = parseRef(ref)
  if (!spot) throw new Error(`invalid cell reference: ${ref}`)
  const key = refOf(spot.col, spot.row)
  if (cell === undefined) delete sheet.cells[key]
  else sheet.cells[key] = cell
  return key
}

/** Structural diff for tracked changes: added, removed, and edited cells. */
export function diffSheets(before, after) {
  const changes = []
  const beforeSheets = new Map(before.sheets.map((sheet) => [sheet.id, sheet]))
  const afterSheets = new Map(after.sheets.map((sheet) => [sheet.id, sheet]))

  for (const [id, oldSheet] of beforeSheets) {
    const newSheet = afterSheets.get(id)
    if (!newSheet) {
      changes.push({ sheet: oldSheet.name, ref: '*', before: 'sheet', after: 'removed' })
      continue
    }
    const refs = new Set([...Object.keys(oldSheet.cells), ...Object.keys(newSheet.cells)])
    for (const ref of refs) {
      const oldCell = oldSheet.cells[ref]
      const newCell = newSheet.cells[ref]
      if (JSON.stringify(oldCell ?? null) === JSON.stringify(newCell ?? null)) continue
      changes.push({
        sheet: newSheet.name,
        ref,
        before: describe(oldCell),
        after: describe(newCell),
      })
    }
  }
  for (const [id, newSheet] of afterSheets) {
    if (!beforeSheets.has(id)) changes.push({ sheet: newSheet.name, ref: '*', before: '', after: 'sheet added' })
  }
  return changes
}

function describe(cell) {
  if (!cell) return ''
  const base = cell.f ? `=${cell.f}` : cell.v !== undefined ? String(cell.v) : ''
  const extras = [cell.check ? '☑' : '', cell.note ? `💬${cell.note.slice(0, 40)}` : ''].filter(Boolean).join(' ')
  return [base, extras].filter(Boolean).join(' ')
}

function clampInt(value, min, max, fallback) {
  const number = Number(value)
  if (!Number.isFinite(number)) return fallback
  return Math.min(max, Math.max(min, Math.trunc(number)))
}
