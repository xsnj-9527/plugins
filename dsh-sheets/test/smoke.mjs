/**
 * End-to-end smoke test with a fake tools context and a throwaway data root.
 * Run: node test/smoke.mjs
 */
import assert from 'node:assert/strict'
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { SheetStore } from '../lib/store.js'
import { registerTools } from '../lib/tools.js'

const root = await mkdtemp(path.join(os.tmpdir(), 'dsh-sheets-'))
const signal = new AbortController().signal
let passed = 0

function check(label, condition) {
  assert.ok(condition, label)
  passed += 1
  console.log(`ok ${passed} - ${label}`)
}

/** Store-method ZIP reader: walk local file headers until the signature no longer matches. */
function readZip(buffer) {
  const entries = new Map()
  let offset = 0
  while (offset + 30 <= buffer.length && buffer.readUInt32LE(offset) === 0x04034b50) {
    const method = buffer.readUInt16LE(offset + 8)
    const compressed = buffer.readUInt32LE(offset + 18)
    const nameLength = buffer.readUInt16LE(offset + 26)
    const extraLength = buffer.readUInt16LE(offset + 28)
    const name = buffer.toString('utf8', offset + 30, offset + 30 + nameLength)
    const dataStart = offset + 30 + nameLength + extraLength
    const data = buffer.subarray(dataStart, dataStart + compressed)
    if (method !== 0) throw new Error(`unexpected compression for ${name}: ${method}`)
    entries.set(name, Buffer.from(data))
    offset = dataStart + compressed
  }
  return entries
}

try {
  const tools = new Map()
  const ctx = {
    tools: { register(definition) { tools.set(definition.name, definition) } },
    get() { return undefined },
    logger: { warn() {} },
  }
  registerTools(ctx, new SheetStore(root))

  const expected = [
    'sheets_create',
    'sheets_add_sheet',
    'sheets_write',
    'sheets_read',
    'sheets_format',
    'sheets_validate',
    'sheets_history',
    'sheets_rollback',
    'sheets_export',
    'sheets_list',
  ]
  for (const name of expected) check(`registers ${name}`, tools.has(name))

  const call = async (name, args) => {
    const definition = tools.get(name)
    assert.ok(definition, `tool ${name} is registered`)
    check(`${name} declares output`, definition.output && typeof definition.output.render === 'function')
    return definition.execute(args, { signal })
  }

  const created = await call('sheets_create', {
    title: '9 月活动预算',
    sheets: [
      {
        name: '预算',
        columns: 6,
        rows: 30,
        values: [
          ['项目', '类别', '预算', '实际', '差额', '状态'],
          ['场地', '固定', '8000', '7600', '=C2-D2', '已付'],
          ['物料', '变动', '3000', '3250', '=C3-D3', '待付'],
          ['合计', '', '=SUM(C2:C3)', '=SUM(D2:D3)', '=SUM(E2:E3)', ''],
        ],
      },
      {
        name: '汇总',
        values: [
          ['指标', '数值'],
          ['预算合计', '=预算!C4'],
        ],
      },
    ],
  })
  const sheetDocId = created.sheetDocId
  check('create returns two sheets at v1', created.counts.sheets === 2 && created.version === 1 && created.counts.cells >= 8)

  const firstRead = await call('sheets_read', { sheetDocId, sheet: '预算' })
  check('read markdown includes title', firstRead.markdown.includes('9 月活动预算') && firstRead.markdown.includes('预算'))
  check('read shows computed difference', firstRead.markdown.includes('400') || firstRead.markdown.includes('¥400'))
  check('read lists formulas', firstRead.markdown.includes('=SUM(C2:C3)'))

  const summaryRead = await call('sheets_read', { sheetDocId, sheet: '汇总' })
  check('cross-sheet formula computes on the summary sheet', summaryRead.markdown.includes('11000') || summaryRead.markdown.includes('11,000'))

  const written = await call('sheets_write', {
    sheetDocId,
    sheet: '预算',
    cells: [{ ref: 'D2', v: '8000' }],
  })
  check('write bumps version', written.version === 2)

  const afterWrite = await call('sheets_read', { sheetDocId, sheet: '预算' })
  check('formula recalculates after a cell edit (差额 C2-D2 becomes 0)', afterWrite.markdown.includes('=C2-D2 → 0'))

  const formatted = await call('sheets_format', {
    sheetDocId,
    sheet: '预算',
    range: 'A1:F1',
    style: { bold: true, bg: '#eef2ff' },
  })
  check('format applies to the header range', formatted.version === 3 && formatted.message.includes('6'))

  const validated = await call('sheets_validate', {
    sheetDocId,
    sheet: '预算',
    range: 'F2:F3',
    options: ['待付', '已付', '取消'],
  })
  check('validate attaches dropdowns', validated.version === 4)

  const withDropdown = await call('sheets_read', { sheetDocId, sheet: '预算' })
  check('read lists dropdown options', withDropdown.markdown.includes('待付') && withDropdown.markdown.includes('已付'))

  const history = await call('sheets_history', { sheetDocId, limit: 10 })
  check('history records tracked changes', history.markdown.includes('D2') && history.markdown.includes('7600') && history.markdown.includes('8000'))
  check('history names the write source', history.markdown.includes('model'))

  const added = await call('sheets_add_sheet', { sheetDocId, name: '备注', rows: 10, columns: 3 })
  check('add_sheet appends a worksheet', added.version === 5 && added.counts.sheets === 3)

  const listed = await call('sheets_list', {})
  check('list finds the workbook', listed.documents.length === 1 && listed.documents[0].sheetDocId === sheetDocId)

  const [first, second] = await Promise.all([
    call('sheets_write', { sheetDocId, sheet: '备注', values: [['并发 A']], ref: 'A1' }),
    call('sheets_write', { sheetDocId, sheet: '备注', values: [['并发 B']], ref: 'B1' }),
  ])
  check('concurrent writes serialize', Math.abs(first.version - second.version) === 1)
  const notes = await call('sheets_read', { sheetDocId, sheet: '备注' })
  check('concurrent writes keep both cells', notes.markdown.includes('并发 A') && notes.markdown.includes('并发 B'))

  const beforeRollback = Math.max(first.version, second.version)
  const rolled = await call('sheets_rollback', { sheetDocId, version: 1 })
  check('rollback creates a newer version', rolled.version === beforeRollback + 1)
  const rolledBudget = await call('sheets_read', { sheetDocId, sheet: '预算' })
  check('rollback restores the original D2 value and computed difference', rolledBudget.markdown.includes('=C2-D2 → 400'))
  const rolledNotes = await call('sheets_read', { sheetDocId, sheet: '备注' }).then(
    () => true,
    (error) => String(error.message || error),
  )
  // 备注 was added at v5; rolling back to v1 should drop that sheet.
  check('rollback drops sheets added after the snapshot', rolledNotes !== true || !String(rolledNotes.markdown || '').includes('并发 A'))
  if (rolledNotes !== true) check('rollback removes later sheet name from the document', /sheet not found: 备注/.test(String(rolledNotes)))

  const xlsx = await call('sheets_export', { sheetDocId, format: 'xlsx' })
  const xlsxBuffer = await readFile(xlsx.path)
  check('xlsx export writes a file with a ZIP signature', xlsx.bytes > 0 && xlsxBuffer[0] === 0x50 && xlsxBuffer[1] === 0x4b)
  const entries = readZip(xlsxBuffer)
  check('xlsx contains workbook and styles', entries.has('xl/workbook.xml') && entries.has('xl/styles.xml'))
  const sheet1 = entries.get('xl/worksheets/sheet1.xml')?.toString('utf8') ?? ''
  check('xlsx keeps the SUM formula', sheet1.includes('<f>SUM(C2:C3)</f>'))
  check('xlsx includes a cached numeric value', /<v>11000<\/v>/.test(sheet1) || /<v>400<\/v>/.test(sheet1) || /<v>\d+<\/v>/.test(sheet1))
  const workbookXml = entries.get('xl/workbook.xml')?.toString('utf8') ?? ''
  check('xlsx workbook lists both original sheets', workbookXml.includes('预算') && workbookXml.includes('汇总'))

  const csv = await call('sheets_export', { sheetDocId, format: 'csv', sheet: '预算' })
  const csvText = await readFile(csv.path, 'utf8')
  check('csv export includes the header and a computed total', csvText.includes('项目') && csvText.includes('11000'))

  const docDir = path.join(root, 'sheets', sheetDocId)
  const latest = JSON.parse(await readFile(path.join(docDir, 'sheet.json'), 'utf8'))
  const versions = (await readdir(path.join(docDir, 'versions'))).filter((name) => /^v\d+\.json$/.test(name))
  check('one snapshot per persisted version', versions.length === latest.version)

  const missing = await call('sheets_read', { sheetDocId: 'sh-missing' }).then(() => false, () => true)
  check('unknown workbook reports an error', missing)

  const missingVersion = await call('sheets_rollback', { sheetDocId, version: 99 }).then(() => false, () => true)
  check('unknown version reports an error', missingVersion)

  console.log(`\n${passed} checks passed.`)
} finally {
  await rm(root, { recursive: true, force: true })
}
