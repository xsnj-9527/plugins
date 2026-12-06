/**
 * Shared identifiers, sanitization, and display helpers for dsh-data.
 */
import { randomBytes } from 'node:crypto'

export const MAX_ROWS = 50000
export const MAX_SOURCE_BYTES = 8 * 1024 * 1024
export const MAX_QUERY_ROWS = 5000
export const SOURCE_TYPES = ['csv', 'json', 'sqlite', 'http', 'ingest']
export const CHART_TYPES = ['bar', 'line', 'pie', 'table']
export const AGG_OPS = ['sum', 'avg', 'count', 'min', 'max']
export const FILTER_OPS = ['eq', 'ne', 'gt', 'gte', 'lt', 'lte', 'in', 'contains']

export function newId(prefix) {
  return `${prefix}-${Date.now().toString(36)}-${randomBytes(3).toString('hex')}`
}

export function clampInt(value, min, max, fallback) {
  const number = Number(value)
  if (!Number.isFinite(number)) return fallback
  return Math.min(max, Math.max(min, Math.trunc(number)))
}

export function asString(value, max = 200) {
  return String(value ?? '').trim().slice(0, max)
}

export function displayValue(value, format) {
  if (value === undefined || value === null || value === '') return ''
  if (typeof value !== 'number' || !Number.isFinite(value)) return String(value)
  if (format === 'percent') return `${(value * 100).toFixed(1)}%`
  if (format === 'currency') return `¥${value.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  if (format === 'number') return value.toLocaleString('zh-CN', { maximumFractionDigits: 2 })
  if (Number.isInteger(value)) return String(value)
  return String(Math.round(value * 1e6) / 1e6)
}

export function coerceCell(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'boolean') return value
  if (value === null || value === undefined) return ''
  const text = String(value).trim()
  if (text === '') return ''
  if (/^-?\d+(\.\d+)?$/.test(text)) return Number(text)
  return text
}

export function recordsFromUnknown(payload) {
  if (Array.isArray(payload)) {
    if (payload.length === 0) return { columns: [], records: [] }
    if (typeof payload[0] !== 'object' || payload[0] === null) {
      return { columns: ['value'], records: payload.map((value) => ({ value: coerceCell(value) })) }
    }
    const columns = []
    for (const row of payload) {
      if (row && typeof row === 'object') {
        for (const key of Object.keys(row)) if (!columns.includes(key)) columns.push(key)
      }
    }
    const records = payload.map((row) => {
      const item = {}
      for (const key of columns) item[key] = coerceCell(row?.[key])
      return item
    })
    return { columns, records }
  }
  if (payload && typeof payload === 'object') {
    if (Array.isArray(payload.rows)) return recordsFromUnknown(payload.rows)
    if (Array.isArray(payload.data)) return recordsFromUnknown(payload.data)
    if (Array.isArray(payload.records)) return recordsFromUnknown(payload.records)
  }
  throw new Error('JSON 数据必须是对象数组，或带 rows/data/records 数组的对象')
}

export function sanitizeQuerySpec(raw) {
  if (raw === null || typeof raw !== 'object') throw new Error('query spec must be an object')
  const spec = {}
  if (typeof raw.sql === 'string' && raw.sql.trim() !== '') spec.sql = raw.sql.trim().slice(0, 8000)
  if (Array.isArray(raw.columns)) spec.columns = raw.columns.map((item) => asString(item, 80)).filter(Boolean).slice(0, 40)
  if (Array.isArray(raw.aggregations)) {
    spec.aggregations = raw.aggregations.slice(0, 20).map((item) => {
      const op = String(item?.op ?? '').toLowerCase()
      if (!AGG_OPS.includes(op)) throw new Error(`unsupported aggregation: ${item?.op}`)
      const field = asString(item.field ?? (op === 'count' ? '*' : ''), 80)
      if (op !== 'count' && field === '') throw new Error('aggregation field is required')
      return { field: field || '*', op, as: asString(item.as ?? `${op}_${field || 'all'}`, 80) }
    })
  }
  if (Array.isArray(raw.groupBy)) spec.groupBy = raw.groupBy.map((item) => asString(item, 80)).filter(Boolean).slice(0, 8)
  if (Array.isArray(raw.filters)) {
    spec.filters = raw.filters.slice(0, 20).map((item) => {
      const op = String(item?.op ?? 'eq').toLowerCase()
      if (!FILTER_OPS.includes(op)) throw new Error(`unsupported filter: ${item?.op}`)
      return { field: asString(item.field, 80), op, value: item.value }
    })
  }
  if (raw.orderBy && typeof raw.orderBy === 'object') {
    spec.orderBy = { field: asString(raw.orderBy.field, 80), dir: raw.orderBy.dir === 'desc' ? 'desc' : 'asc' }
  }
  if (raw.limit !== undefined) spec.limit = clampInt(raw.limit, 1, MAX_QUERY_ROWS, 100)
  if (!spec.sql && !spec.aggregations && !spec.columns && !spec.groupBy) {
    // A bare "all rows" query is allowed; columns inferred later.
  }
  return spec
}

export function primaryValue(result) {
  if (!result?.rows?.length) return undefined
  const row = result.rows[0]
  if (result.primaryField && row[result.primaryField] !== undefined) return row[result.primaryField]
  const keys = Object.keys(row)
  const numeric = keys.find((key) => typeof row[key] === 'number')
  return row[numeric ?? keys[0]]
}

export function fieldValue(result, field) {
  if (!result?.rows?.length) return undefined
  if (!field) return primaryValue(result)
  if (Object.hasOwn(result.rows[0], field)) return result.rows[0][field]
  // When a query returns many grouped rows, field may be requested as a total
  // already computed; otherwise pick the named column on the first row.
  return undefined
}

export const THEMES = {
  light: { bg: '#f6f7f9', card: '#ffffff', text: '#1b1f24', muted: '#6e7781', border: '#e6e8eb', accent: '#2563eb', palette: ['#2563eb', '#16a34a', '#d97706', '#dc2626', '#7c3aed', '#0d9488', '#db2777', '#4b5563'] },
  dark: { dark: true, bg: '#0f1419', card: '#1a2029', text: '#e6edf3', muted: '#8b98a5', border: '#2d3743', accent: '#60a5fa', palette: ['#60a5fa', '#4ade80', '#fbbf24', '#f87171', '#a78bfa', '#2dd4bf', '#f472b6', '#9ca3af'] },
  ocean: { bg: '#eef6fb', card: '#ffffff', text: '#0b2b3c', muted: '#587487', border: '#cfe3ef', accent: '#0284c7', palette: ['#0284c7', '#0d9488', '#6366f1', '#0ea5e9', '#14b8a6', '#8b5cf6', '#38bdf8', '#64748b'] },
  sunset: { bg: '#fff7f0', card: '#ffffff', text: '#3a1f12', muted: '#8a6a58', border: '#f3dccb', accent: '#ea580c', palette: ['#ea580c', '#db2777', '#d97706', '#9333ea', '#dc2626', '#ca8a04', '#be185d', '#78716c'] },
}
export const THEME_NAMES = Object.keys(THEMES)

export function themeOf(dashboard) {
  return THEMES[dashboard?.theme] ?? THEMES.light
}

/** Human-readable (SQL-like) description of what a query spec asks for, so every number can be checked. */
export function describeSpec(spec, sourceId) {
  if (!spec || typeof spec !== 'object') return ''
  if (spec.sql) return String(spec.sql)
  const quote = (name) => (/^[A-Za-z_][A-Za-z0-9_]*$/.test(name) ? name : `"${name}"`)
  const select = []
  for (const column of spec.groupBy ?? []) select.push(quote(column))
  for (const agg of spec.aggregations ?? []) select.push(`${agg.op.toUpperCase()}(${agg.field === '*' ? '*' : quote(agg.field)}) AS ${quote(agg.as)}`)
  if (select.length === 0) select.push(...(spec.columns?.length ? spec.columns.map(quote) : ['*']))
  const lines = [`SELECT ${select.join(', ')}`, `FROM ${sourceId ? quote(sourceId) : 'source'}`]
  const symbols = { eq: '=', ne: '<>', gt: '>', gte: '>=', lt: '<', lte: '<=' }
  const filters = (spec.filters ?? []).map((item) => {
    const value = (v) => (typeof v === 'number' ? String(v) : `'${String(v).replaceAll("'", "''")}'`)
    if (item.op === 'in') return `${quote(item.field)} IN (${(Array.isArray(item.value) ? item.value : [item.value]).map(value).join(', ')})`
    if (item.op === 'contains') return `${quote(item.field)} LIKE '%${String(item.value ?? '').replaceAll("'", "''")}%'`
    return `${quote(item.field)} ${symbols[item.op] ?? '='} ${value(item.value)}`
  })
  if (filters.length) lines.push(`WHERE ${filters.join(' AND ')}`)
  if (spec.groupBy?.length) lines.push(`GROUP BY ${spec.groupBy.map(quote).join(', ')}`)
  if (spec.orderBy?.field) lines.push(`ORDER BY ${quote(spec.orderBy.field)} ${spec.orderBy.dir === 'desc' ? 'DESC' : 'ASC'}`)
  if (spec.limit) lines.push(`LIMIT ${spec.limit}`)
  return lines.join('\n')
}

export function clampRefreshMinutes(value) {
  if (value === undefined || value === null || value === '') return undefined
  const minutes = Math.trunc(Number(value))
  if (!Number.isFinite(minutes) || minutes <= 0) return 0
  return Math.min(minutes, 60 * 24 * 30)
}
