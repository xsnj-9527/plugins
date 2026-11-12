/**
 * Importers: CSV/TSV text and .xlsx workbooks (read with node:zlib only).
 * Both return plain sheets: { name, rows: string[][], formulas: {ref: text}, dates: Set<ref>, percents: Set<ref> }.
 */
import { inflateRawSync } from 'node:zlib'

const MAX_BYTES = 12 * 1024 * 1024

export function parseCsv(text, delimiter) {
  const source = String(text).replace(/^\uFEFF/, '')
  const sep = delimiter ?? detectDelimiter(source)
  const rows = []
  let row = []
  let field = ''
  let quoted = false
  for (let i = 0; i < source.length; i += 1) {
    const ch = source[i]
    if (quoted) {
      if (ch === '"' && source[i + 1] === '"') { field += '"'; i += 1 } else if (ch === '"') quoted = false
      else field += ch
    } else if (ch === '"' && field === '') quoted = true
    else if (ch === sep) { row.push(field); field = '' }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && source[i + 1] === '\n') i += 1
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else field += ch
  }
  if (field !== '' || row.length > 0) { row.push(field); rows.push(row) }
  while (rows.length && rows[rows.length - 1].every((cell) => cell === '')) rows.pop()
  return { name: 'Sheet1', rows, formulas: {}, dates: new Set(), percents: new Set() }
}

function detectDelimiter(text) {
  const head = text.split(/\r?\n/, 5).join('\n')
  const counts = { ',': 0, '\t': 0, ';': 0 }
  for (const ch of head) if (ch in counts) counts[ch] += 1
  return Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0]
}

/* ── xlsx ───────────────────────────────────────────────────────────────── */

function readZip(buffer) {
  if (buffer.length > MAX_BYTES) throw new Error('xlsx file is larger than 12 MB')
  let eocd = -1
  for (let i = buffer.length - 22; i >= Math.max(0, buffer.length - 65557); i -= 1) {
    if (buffer.readUInt32LE(i) === 0x06054b50) { eocd = i; break }
  }
  if (eocd < 0) throw new Error('not a valid .xlsx (zip directory not found)')
  const count = buffer.readUInt16LE(eocd + 10)
  let offset = buffer.readUInt32LE(eocd + 16)
  const entries = new Map()
  for (let n = 0; n < count; n += 1) {
    if (buffer.readUInt32LE(offset) !== 0x02014b50) break
    const method = buffer.readUInt16LE(offset + 10)
    const compressed = buffer.readUInt32LE(offset + 20)
    const nameLength = buffer.readUInt16LE(offset + 28)
    const extraLength = buffer.readUInt16LE(offset + 30)
    const commentLength = buffer.readUInt16LE(offset + 32)
    const local = buffer.readUInt32LE(offset + 42)
    const name = buffer.toString('utf8', offset + 46, offset + 46 + nameLength)
    const localNameLength = buffer.readUInt16LE(local + 26)
    const localExtraLength = buffer.readUInt16LE(local + 28)
    const start = local + 30 + localNameLength + localExtraLength
    const data = buffer.subarray(start, start + compressed)
    entries.set(name, { method, data })
    offset += 46 + nameLength + extraLength + commentLength
  }
  return {
    text(name) {
      const entry = entries.get(name)
      if (!entry) return undefined
      const raw = entry.method === 0 ? entry.data : inflateRawSync(entry.data)
      return raw.toString('utf8')
    },
  }
}

const decode = (text) =>
  String(text)
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)))
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')

function attr(tag, name) {
  const match = new RegExp(`\\b${name}="([^"]*)"`).exec(tag)
  return match ? decode(match[1]) : undefined
}

function textOf(xml) {
  const parts = []
  for (const match of xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)) parts.push(decode(match[1]))
  return parts.join('')
}

function colToIndex(letters) {
  let col = 0
  for (const ch of letters) col = col * 26 + (ch.charCodeAt(0) - 64)
  return col - 1
}

const DATE_IDS = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 45, 46, 47])
const PERCENT_IDS = new Set([9, 10])

export function parseXlsx(buffer) {
  const zip = readZip(buffer)
  const workbook = zip.text('xl/workbook.xml')
  if (!workbook) throw new Error('not a valid .xlsx (workbook.xml missing)')
  const rels = new Map()
  for (const match of (zip.text('xl/_rels/workbook.xml.rels') ?? '').matchAll(/<Relationship\b[^>]*>/g)) {
    rels.set(attr(match[0], 'Id'), attr(match[0], 'Target'))
  }
  const shared = []
  for (const match of (zip.text('xl/sharedStrings.xml') ?? '').matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)) shared.push(textOf(match[1]))

  // Cell style index → date/percent flags.
  const customDate = new Set()
  const stylesXml = zip.text('xl/styles.xml') ?? ''
  for (const match of stylesXml.matchAll(/<numFmt\b[^>]*>/g)) {
    const code = attr(match[0], 'formatCode') ?? ''
    if (/[ymd]/i.test(code.replace(/"[^"]*"/g, '')) && !/[#0]/.test(code.replace(/"[^"]*"/g, ''))) customDate.add(Number(attr(match[0], 'numFmtId')))
  }
  const xfFlags = []
  const cellXfs = /<cellXfs\b[^>]*>([\s\S]*?)<\/cellXfs>/.exec(stylesXml)?.[1] ?? ''
  for (const match of cellXfs.matchAll(/<xf\b[^>]*>/g)) {
    const id = Number(attr(match[0], 'numFmtId') ?? 0)
    xfFlags.push({ date: DATE_IDS.has(id) || customDate.has(id), percent: PERCENT_IDS.has(id) })
  }

  const sheets = []
  for (const match of workbook.matchAll(/<sheet\b[^>]*>/g)) {
    const name = attr(match[0], 'name') ?? `Sheet${sheets.length + 1}`
    const rid = attr(match[0], 'r:id')
    let target = rels.get(rid) ?? `worksheets/sheet${sheets.length + 1}.xml`
    target = target.startsWith('/') ? target.slice(1) : `xl/${target}`
    const xml = zip.text(target)
    if (xml === undefined) continue
    const sheet = { name, rows: [], formulas: {}, dates: new Set(), percents: new Set() }
    for (const cellMatch of xml.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const head = cellMatch[1]
      const body = cellMatch[2] ?? ''
      const ref = /\br="([A-Z]+)(\d+)"/.exec(head)
      if (!ref) continue
      const col = colToIndex(ref[1])
      const row = Number(ref[2]) - 1
      const type = attr(head, 't')
      const styleIndex = Number(attr(head, 's') ?? 0)
      const formula = /<f\b[^>]*>([\s\S]*?)<\/f>/.exec(body)?.[1]
      const rawValue = /<v>([\s\S]*?)<\/v>/.exec(body)?.[1]
      let value
      if (type === 's') value = shared[Number(rawValue)] ?? ''
      else if (type === 'inlineStr') value = textOf(body)
      else if (type === 'b') value = rawValue === '1' ? 'TRUE' : 'FALSE'
      else if (rawValue !== undefined) value = decode(rawValue)
      if (value === undefined && !formula) continue
      while (sheet.rows.length <= row) sheet.rows.push([])
      const line = sheet.rows[row]
      while (line.length <= col) line.push('')
      const refName = `${ref[1]}${ref[2]}`
      if (formula) sheet.formulas[refName] = decode(formula).replace(/_xlfn\./g, '').replace(/_xlws\./g, '')
      line[col] = value ?? ''
      const flags = xfFlags[styleIndex]
      if (flags?.date && type !== 's') sheet.dates.add(refName)
      if (flags?.percent) sheet.percents.add(refName)
    }
    sheets.push(sheet)
  }
  if (sheets.length === 0) throw new Error('the workbook has no readable sheets')
  return sheets
}
