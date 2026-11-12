/**
 * Loaders for CSV, JSON, SQLite (read-only), HTTP JSON, and ingested rows.
 */
import { readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import { MAX_ROWS, MAX_SOURCE_BYTES, recordsFromUnknown, coerceCell } from './model.js'

export function parseCsv(text) {
  const rows = []
  let row = []
  let cell = ''
  let index = 0
  let inQuotes = false
  const source = String(text).replace(/^\uFEFF/, '')
  while (index < source.length) {
    const char = source[index]
    if (inQuotes) {
      if (char === '"') {
        if (source[index + 1] === '"') {
          cell += '"'
          index += 2
          continue
        }
        inQuotes = false
        index += 1
        continue
      }
      cell += char
      index += 1
      continue
    }
    if (char === '"') {
      inQuotes = true
      index += 1
      continue
    }
    if (char === ',') {
      row.push(cell)
      cell = ''
      index += 1
      continue
    }
    if (char === '\n' || char === '\r') {
      if (char === '\r' && source[index + 1] === '\n') index += 1
      row.push(cell)
      cell = ''
      if (row.some((item) => item !== '') || rows.length > 0) rows.push(row)
      row = []
      index += 1
      continue
    }
    cell += char
    index += 1
  }
  if (cell !== '' || row.length > 0) {
    row.push(cell)
    rows.push(row)
  }
  if (rows.length === 0) return { columns: [], records: [] }
  const columns = rows[0].map((item, offset) => String(item).trim() || `col${offset + 1}`)
  const records = []
  for (const values of rows.slice(1)) {
    if (!values.some((item) => String(item).trim() !== '')) continue
    const record = {}
    columns.forEach((column, offset) => {
      record[column] = coerceCell(values[offset] ?? '')
    })
    records.push(record)
    if (records.length >= MAX_ROWS) break
  }
  return { columns, records }
}

export async function readBoundedFile(filePath) {
  const resolved = path.resolve(String(filePath))
  let info
  try {
    info = await stat(resolved)
  } catch (error) {
    if (error.code === 'ENOENT') throw new Error(`file not found: ${resolved}`)
    throw error
  }
  if (!info.isFile()) throw new Error(`not a file: ${resolved}`)
  if (info.size > MAX_SOURCE_BYTES) throw new Error(`file exceeds ${MAX_SOURCE_BYTES} bytes`)
  return { path: resolved, bytes: info.size, text: await readFile(resolved, 'utf8'), buffer: undefined }
}

export async function loadTabularFile(filePath, kind) {
  const file = await readBoundedFile(filePath)
  if (kind === 'csv') {
    const parsed = parseCsv(file.text)
    return { ...parsed, path: file.path, bytes: file.bytes }
  }
  let payload
  try {
    payload = JSON.parse(file.text)
  } catch (error) {
    throw new Error(`invalid JSON: ${error.message}`)
  }
  const parsed = recordsFromUnknown(payload)
  return { ...parsed, path: file.path, bytes: file.bytes }
}

export async function loadHttpJson(url) {
  const target = String(url ?? '').trim()
  let parsedUrl
  try {
    parsedUrl = new URL(target)
  } catch {
    throw new Error('url is invalid')
  }
  if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
    throw new Error('only http(s) URLs are allowed')
  }
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 15000)
  let response
  try {
    response = await fetch(parsedUrl, { method: 'GET', redirect: 'follow', signal: controller.signal, headers: { accept: 'application/json, text/plain, */*' } })
  } catch (error) {
    if (error.name === 'AbortError') throw new Error('HTTP request timed out after 15s')
    throw new Error(`HTTP request failed: ${error.message}`)
  } finally {
    clearTimeout(timer)
  }
  if (!response.ok) throw new Error(`HTTP ${response.status} fetching ${parsedUrl.href}`)
  const length = Number(response.headers.get('content-length') ?? 0)
  if (length > MAX_SOURCE_BYTES) throw new Error('HTTP response is too large')
  const text = await response.text()
  if (Buffer.byteLength(text) > MAX_SOURCE_BYTES) throw new Error('HTTP response is too large')
  let payload
  try {
    payload = JSON.parse(text)
  } catch (error) {
    throw new Error(`HTTP body is not JSON: ${error.message}`)
  }
  const parsed = recordsFromUnknown(payload)
  return { ...parsed, url: parsedUrl.href, fetchedAt: new Date().toISOString(), bytes: Buffer.byteLength(text) }
}

const WRITE_SQL = /\b(insert|update|delete|drop|alter|create|attach|detach|pragma|vacuum|reindex|replace|truncate|grant|revoke|into|load_extension|exec)\b/i

/** Reject anything that is not a single read-only SELECT / WITH query. */
export function assertReadOnlySql(sql) {
  const stripped = String(sql)
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/--.*$/gm, ' ')
    .trim()
  if (stripped === '') throw new Error('SQL is empty')
  const parts = stripped.split(';').map((item) => item.trim()).filter(Boolean)
  if (parts.length !== 1) throw new Error('only a single SELECT statement is allowed')
  const statement = parts[0]
  if (!/^(with|select)\b/i.test(statement)) throw new Error('SQLite queries must start with SELECT or WITH')
  if (WRITE_SQL.test(statement)) throw new Error('SQLite access is read-only; write or admin SQL was rejected')
  return statement
}

export async function openSqlite(filePath) {
  let DatabaseSync
  try {
    ;({ DatabaseSync } = await import('node:sqlite'))
  } catch (error) {
    throw new Error(`SQLite 需要 Node.js 22.5+ 的内置模块 node:sqlite，当前环境不可用：${error.message}`)
  }
  const resolved = path.resolve(String(filePath))
  try {
    await stat(resolved)
  } catch (error) {
    if (error.code === 'ENOENT') throw new Error(`SQLite file not found: ${resolved}`)
    throw error
  }
  try {
    return new DatabaseSync(resolved, { readOnly: true })
  } catch (error) {
    throw new Error(`failed to open SQLite database in read-only mode: ${error.message}`)
  }
}

export async function querySqlite(filePath, sql, limit = 5000) {
  const statement = assertReadOnlySql(sql)
  const db = await openSqlite(filePath)
  try {
    const prepared = db.prepare(statement)
    const raw = prepared.all()
    const rows = raw.slice(0, limit).map((row) => {
      const record = {}
      for (const [key, value] of Object.entries(row)) record[key] = coerceCell(value)
      return record
    })
    const columns = rows[0] ? Object.keys(rows[0]) : []
    return { columns, records: rows, truncated: raw.length > limit }
  } finally {
    try {
      db.close()
    } catch {
      // already closed
    }
  }
}
