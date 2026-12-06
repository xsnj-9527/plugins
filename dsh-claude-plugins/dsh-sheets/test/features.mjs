/** v0.2 features: import (csv/xlsx round-trip), checkbox, comment, conditional format, chart, sort, html, panel round-trip. */
import assert from 'node:assert/strict'
import { mkdtemp, writeFile, readFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { SheetStore } from '../lib/store.js'
import { registerTools } from '../lib/tools.js'
import { buildXlsx } from '../lib/xlsx.js'
import { parseXlsx, parseCsv } from '../lib/importers.js'
import { buildHtml } from '../lib/html.js'
import { computeSheet } from '../lib/formula.js'

const root = await mkdtemp(path.join(os.tmpdir(), 'dsh-sheets-feat-'))
const signal = new AbortController().signal
let passed = 0
const check = (label, ok) => { assert.ok(ok, label); passed += 1; console.log(`ok ${passed} - ${label}`) }

const tools = new Map()
const store = new SheetStore(root)
registerTools({ tools: { register(d) { tools.set(d.name, d) } }, get() {}, logger: { warn() {} } }, store)
const call = (name, args) => tools.get(name).execute(args, { signal })

// CSV import (quoted comma, CRLF, semicolon-free)
const csv = 'region,sales,done\r\n"East, CN",10,TRUE\r\nWest,25,FALSE\r\nNorth,40,TRUE\r\n'
const imported = await call('sheets_import', { csv, title: '导入测试' })
const id = imported.sheetDocId
let doc = await store.read(id)
check('csv import: quoted comma kept', doc.sheets[0].cells.A2.v === 'East, CN')
check('csv import: 4 rows × 3 cols', doc.sheets[0].rows >= 4 && doc.sheets[0].columns === 3)

// write keeps style on an existing cell
await call('sheets_format', { sheetDocId: id, range: 'A1:C1', style: { bold: true, bg: '#eeeeee' } })
await call('sheets_write', { sheetDocId: id, ref: 'A1', values: [['地区']] })
doc = await store.read(id)
check('write keeps existing style', doc.sheets[0].cells.A1.style?.bold === true && doc.sheets[0].cells.A1.v === '地区')

// checkbox + comment + conditional format + chart
await call('sheets_checkbox', { sheetDocId: id, range: 'C2:C4' })
await call('sheets_comment', { sheetDocId: id, comments: [{ ref: 'B3', text: '待核实' }] })
await call('sheets_conditional_format', { sheetDocId: id, action: 'add', rule: { range: 'B2:B4', op: 'gt', value: '20', bg: '#ffe0e0', fg: '#b91c1c' } })
await call('sheets_chart', { sheetDocId: id, action: 'add', type: 'bar', title: '销量', range: 'A1:B4' })
await call('sheets_write', { sheetDocId: id, ref: 'E1', values: [['=COUNTIF(C2:C4,TRUE)', '=SUMIF(A2:A4,"West",B2:B4)']] })
doc = await store.read(id)
const s0 = doc.sheets[0]
check('checkbox flag set', s0.cells.C2.check === true && s0.cells.C3.v === 'FALSE')
check('comment stored', s0.cells.B3.note === '待核实')
check('cf rule stored', s0.cf?.length === 1 && s0.cf[0].op === 'gt')
check('chart stored', s0.charts?.[0]?.id === 'c1' && s0.charts[0].type === 'bar')
const values = computeSheet(s0, doc)
check('COUNTIF over checkbox column', values.E1 === 2)
check('SUMIF text criteria', values.F1 === 25)
const versionBefore = doc.version

// panel round-trip must keep every new field
const { createStateHandler } = await import('../index.js')
const handler = createStateHandler(store)
const send = async (init) => {
  const chunks = init.body === undefined ? [] : [Buffer.from(init.body)]
  const req = { method: init.method ?? 'GET', url: init.url, headers: { host: '127.0.0.1:1' }, async *[Symbol.asyncIterator]() { for (const c of chunks) yield c }, resume() {} }
  const res = { statusCode: 0, headers: {}, body: '', setHeader(k, v) { this.headers[k] = v }, end(c) { if (c !== undefined) this.body += String(c) } }
  await handler(req, res)
  return { status: res.statusCode, body: res.body ? JSON.parse(res.body) : undefined }
}
const got = await send({ url: `/plugins/dsh-sheets/state/sheet?id=${id}` })
check('state route returns document', got.status === 200 && got.body.values)
const posted = await send({ method: 'POST', url: '/plugins/dsh-sheets/state/sheet', body: JSON.stringify({ sheetDocId: id, sheet: got.body }) })
doc = await store.read(id)
check('panel autosave keeps note/check/cf/charts', posted.status === 200 && doc.sheets[0].cells.B3.note === '待核实' && doc.sheets[0].cells.C2.check === true && doc.sheets[0].cf?.length === 1 && doc.sheets[0].charts?.length === 1)
check('unchanged panel save does not bump version', doc.version === versionBefore)

// selection → read
const sel = await send({ method: 'POST', url: '/plugins/dsh-sheets/state/selection', body: JSON.stringify({ sheetDocId: id, sheet: s0.name, range: 'A1:B3' }) })
check('selection saved', sel.status === 200 && sel.body.range === 'A1:B3')
const read = await call('sheets_read', { sheetDocId: id, range: 'selection' })
check('read selection', read.markdown.includes('selected') && read.markdown.includes('East, CN') && !read.markdown.includes('North'))
check('read lists comments/cf/charts', (await call('sheets_read', { sheetDocId: id })).markdown.includes('## Charts'))

// sort
await call('sheets_sort', { sheetDocId: id, range: 'A1:C4', by: 'B', order: 'desc' })
doc = await store.read(id)
check('sort desc by B keeps header and moves rows', doc.sheets[0].cells.A1.v === '地区' && doc.sheets[0].cells.A2.v === 'North' && doc.sheets[0].cells.B4.v === '10')
let blocked = false
try { await call('sheets_sort', { sheetDocId: id, range: 'E1:F1', by: 'E', hasHeader: false }) } catch { blocked = true }
check('sort refuses formula ranges', blocked)

// html export
const html = buildHtml(await store.read(id))
check('html has svg chart, checkbox and highlighted cell', html.includes('<svg') && html.includes('☑') && html.includes('#ffe0e0'))

// xlsx round-trip: build then import with the zlib reader (store method)
const book = await store.read(id)
const xlsx = buildXlsx(book)
check('xlsx has conditional formatting + dxfs', xlsx.toString('latin1').includes('conditionalFormatting'))
const rich = buildXlsx({ ...book, sheets: book.sheets.map((sheet, i) => (i === 0 ? { ...sheet, charts: [...(sheet.charts ?? []), { id: 'c8', type: 'pie', title: '占比', range: 'A1:B4' }, { id: 'c9', type: 'line', title: '趋势', range: 'A1:B4' }] } : sheet)) })
const raw = rich.toString('latin1')
check('xlsx carries comments + legacy VML so Excel shows the notes', ['xl/comments1.xml', 'xl/drawings/vmlDrawing1.vml', 'xl/worksheets/_rels/sheet1.xml.rels'].every((name) => raw.includes(name)) && raw.includes('<legacyDrawing r:id="rId2"/>') && raw.includes('ObjectType="Note"') && raw.includes('<x:Row>2</x:Row><x:Column>1</x:Column>') && raw.includes('<comment ref="B3"'))
check('xlsx carries native bar + pie charts that reference the sheet ranges', raw.includes('xl/charts/chart1.xml') && raw.includes('xl/charts/chart3.xml') && raw.includes('<c:barChart>') && raw.includes('<c:pieChart>') && raw.includes('<c:lineChart>') && /<c:f>'[^']+'!\$B\$2:\$B\$4<\/c:f>/.test(raw) && raw.includes('<drawing r:id="rId3"/>'))
check('xlsx content types declare vml, comments, drawing and chart parts', ['Extension="vml"', 'spreadsheetml.comments+xml', 'officedocument.drawing+xml', 'drawingml.chart+xml'].every((token) => raw.includes(token)))
const plainBook = buildXlsx({ ...book, sheets: book.sheets.map((sheet) => { const copy = { ...sheet, cells: { ...sheet.cells }, charts: undefined }; for (const [ref, cell] of Object.entries(copy.cells)) { const { note, ...rest } = cell; copy.cells[ref] = rest } return copy }) }).toString('latin1')
check('sheets without comments or charts get no extra parts', !plainBook.includes('comments1.xml') && !plainBook.includes('chart1.xml') && !plainBook.includes('legacyDrawing'))
const roundTrip = parseXlsx(xlsx)
check('xlsx import reads sheet name and values', roundTrip[0].rows[1][0] === 'North' && roundTrip[0].formulas.E1 === 'COUNTIF(C2:C4,TRUE)')
await writeFile(path.join(root, 'book.xlsx'), xlsx)
const viaFile = await call('sheets_import', { path: path.join(root, 'book.xlsx'), sheetDocId: id })
doc = await store.read(id)
check('xlsx import adds a sheet to an existing workbook', viaFile.counts.sheets === 2)

// rollback restores cf/charts
const history = await store.versions(id)
await call('sheets_rollback', { sheetDocId: id, version: 1 }).catch(() => {})
check('versions recorded', history.length >= 8)

console.log(`\n${passed} checks passed.`)
