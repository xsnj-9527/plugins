/**
 * Tabular query engine: filters, group-by aggregations, sort, and limit.
 * SQLite sources run read-only SQL instead of this engine.
 */
import { AGG_OPS, MAX_QUERY_ROWS, clampInt, sanitizeQuerySpec } from './model.js'
import { querySqlite } from './sources.js'

function matchesFilter(record, filter) {
  const actual = record[filter.field]
  const expected = filter.value
  switch (filter.op) {
    case 'eq':
      return actual === expected || String(actual) === String(expected)
    case 'ne':
      return !(actual === expected || String(actual) === String(expected))
    case 'gt':
      return Number(actual) > Number(expected)
    case 'gte':
      return Number(actual) >= Number(expected)
    case 'lt':
      return Number(actual) < Number(expected)
    case 'lte':
      return Number(actual) <= Number(expected)
    case 'in':
      return (Array.isArray(expected) ? expected : [expected]).some((item) => item === actual || String(item) === String(actual))
    case 'contains':
      return String(actual ?? '').includes(String(expected ?? ''))
    default:
      return false
  }
}

function aggregate(values, op) {
  const numbers = values.filter((value) => typeof value === 'number' && Number.isFinite(value))
  if (op === 'count') return values.filter((value) => value !== '' && value !== undefined && value !== null).length
  if (numbers.length === 0) return null
  if (op === 'sum') return numbers.reduce((sum, item) => sum + item, 0)
  if (op === 'avg') return numbers.reduce((sum, item) => sum + item, 0) / numbers.length
  if (op === 'min') return Math.min(...numbers)
  return Math.max(...numbers)
}

export function runTabularQuery(records, specInput) {
  const spec = sanitizeQuerySpec(specInput ?? {})
  if (spec.sql) throw new Error('structured queries cannot include sql; use a sqlite source')
  let rows = Array.isArray(records) ? [...records] : []
  for (const filter of spec.filters ?? []) rows = rows.filter((row) => matchesFilter(row, filter))

  if (spec.aggregations?.length) {
    const groups = new Map()
    const keys = spec.groupBy ?? []
    for (const row of rows) {
      const key = keys.map((field) => String(row[field] ?? '')).join('\u0000')
      if (!groups.has(key)) {
        const seed = {}
        for (const field of keys) seed[field] = row[field]
        seed.__rows = []
        groups.set(key, seed)
      }
      groups.get(key).__rows.push(row)
    }
    const aggregated = []
    for (const group of groups.values()) {
      const entry = {}
      for (const field of keys) entry[field] = group[field]
      for (const agg of spec.aggregations) {
        const values = group.__rows.map((row) => (agg.field === '*' ? 1 : row[agg.field]))
        entry[agg.as] = aggregate(agg.field === '*' ? group.__rows.map(() => 1) : values, agg.op)
      }
      aggregated.push(entry)
    }
    rows = aggregated
  } else if (spec.columns?.length) {
    rows = rows.map((row) => {
      const entry = {}
      for (const column of spec.columns) entry[column] = row[column]
      return entry
    })
  }

  if (spec.orderBy?.field) {
    const field = spec.orderBy.field
    const sign = spec.orderBy.dir === 'desc' ? -1 : 1
    rows.sort((left, right) => {
      const a = left[field]
      const b = right[field]
      if (a === b) return 0
      if (a === undefined || a === null || a === '') return 1
      if (b === undefined || b === null || b === '') return -1
      return (a > b ? 1 : -1) * sign
    })
  }

  const limit = spec.limit ?? MAX_QUERY_ROWS
  const truncated = rows.length > limit
  rows = rows.slice(0, clampInt(limit, 1, MAX_QUERY_ROWS, MAX_QUERY_ROWS))
  const columns = rows[0] ? Object.keys(rows[0]) : (spec.columns ?? [])
  const primaryField = spec.aggregations?.[0]?.as ?? columns.find((column) => rows[0] && typeof rows[0][column] === 'number') ?? columns[0]
  return { columns, rows, primaryField, truncated, spec, rowCount: rows.length }
}

export async function runQueryAgainstSource(source, records, specInput) {
  const spec = sanitizeQuerySpec(specInput ?? {})
  if (source.type === 'sqlite') {
    if (!spec.sql) throw new Error('sqlite sources require a SELECT query in spec.sql')
    const result = await querySqlite(source.path, spec.sql, spec.limit ?? MAX_QUERY_ROWS)
    const primaryField = result.columns.find((column) => result.records[0] && typeof result.records[0][column] === 'number') ?? result.columns[0]
    return {
      columns: result.columns,
      rows: result.records,
      primaryField,
      truncated: result.truncated,
      spec,
      rowCount: result.records.length,
    }
  }
  if (spec.sql) throw new Error('spec.sql is only valid for sqlite sources')
  return runTabularQuery(records, spec)
}

export { AGG_OPS }
