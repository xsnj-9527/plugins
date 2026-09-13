/**
 * 工具层测试：docx_read / docx_edit / docx_create 的宿主无关实现，以及写入围栏。
 *
 * 这里不走协议，直接调 handler —— 协议层由 mcp-e2e.test.mjs 单独覆盖。
 */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { makeFence } from '../src/fence.js'
import { docxCreate, docxEdit, docxRead } from '../src/tools/docx.js'
import { readZip } from '../src/core/zip.js'
import { docxWithTable } from './fixtures.mjs'

let pass = 0
let fail = 0
function check(label, condition, detail) {
  if (condition) { pass += 1; console.log(`  ok   ${label}`) }
  else { fail += 1; console.log(`  FAIL ${label}${detail === undefined ? '' : ` — ${detail}`}`) }
}
function eq(label, actual, expected) {
  check(label, actual === expected, `期望 ${JSON.stringify(expected)}，实际 ${JSON.stringify(actual)}`)
}
function deepEq(label, actual, expected) {
  check(label, JSON.stringify(actual) === JSON.stringify(expected),
    `期望 ${JSON.stringify(expected)}，实际 ${JSON.stringify(actual)}`)
}
async function expectThrow(label, fn, re) {
  try {
    await fn()
    check(label, false, '没有抛错')
  } catch (error) {
    check(label, re.test(String(error.message)), `错误信息不匹配: ${error.message}`)
  }
}

const work = mkdtempSync(join(tmpdir(), 'docs-mcp-tools-'))
const fence = makeFence({ root: work })

try {
  // ── docx_create ─────────────────────────────────────────────────────────
  console.log('\n[1] docx_create')
  const newPath = join(work, 'created.docx')
  const created = docxCreate({
    path: 'created.docx',
    title: '测试文档',
    paragraphs: [
      '第一段纯文本',
      { text: '一级标题', style: 'Heading1' },
      { text: '第二段正文', style: undefined },
    ],
  }, { fence })
  check('文件确实写出来了', existsSync(newPath))
  eq('段落计数', created.value.paragraphCount, 3)
  check('渲染文本含路径', created.text.includes('created.docx'), created.text)

  await expectThrow('目标已存在时拒绝覆盖', () => docxCreate({
    path: 'created.docx', paragraphs: ['x'],
  }, { fence }), /已存在/)

  // ── docx_read ───────────────────────────────────────────────────────────
  console.log('\n[2] docx_read')
  const read1 = docxRead({ path: 'created.docx' }, { fence })
  eq('读回段落数', read1.value.paragraphCount, 3)
  eq('第 1 段文本', read1.value.paragraphs[0].text, '第一段纯文本')
  eq('第 2 段样式', read1.value.paragraphs[1].style, 'Heading1')
  check('渲染文本逐条列出正文', read1.text.includes('第一段纯文本'), read1.text)
  check('渲染文本带样式标记', read1.text.includes('[Heading1]'), read1.text)
  check('返回的是绝对路径', read1.value.path === newPath, read1.value.path)

  const outline = docxRead({ path: 'created.docx', mode: 'outline' }, { fence })
  eq('outline 模式只返回带样式的段', outline.value.paragraphs.length, 1)

  const paged = docxRead({ path: 'created.docx', from: 2, to: 3 }, { fence })
  eq('分页 shownFrom', paged.value.shownFrom, 2)
  eq('分页 shownTo', paged.value.shownTo, 3)
  eq('分页截断标志', paged.value.truncated, false)

  const truncated = docxRead({ path: 'created.docx', from: 2, to: 2 }, { fence })
  eq('还有后续段落时 truncated 为 true', truncated.value.truncated, true)
  check('截断时给出续读提示', truncated.text.includes('from=3'), truncated.text)

  await expectThrow('路径为空被拒绝', () => docxRead({ path: '   ' }, { fence }), /不能为空/)
  await expectThrow('文件不存在报错友好', () => docxRead({ path: 'nope.docx' }, { fence }), /文件不存在/)

  // ── docx_read 的 tables 模式 ─────────────────────────────────────────────
  // 核心层测过 inTable 标志，但工具层按它过滤这条路径一直没测
  console.log('\n[2b] docx_read：tables 模式')
  {
    writeFileSync(join(work, 'table.docx'), docxWithTable())

    const all = docxRead({ path: 'table.docx' }, { fence })
    eq('text 模式返回全部段落', all.value.paragraphs.length, 6)
    eq('总段数', all.value.paragraphCount, 6)
    deepEq('表格内段落被标记', all.value.paragraphs.map((p) => p.inTable),
      [false, false, true, true, false, true])
    // 渲染格式是「下标 + 样式标记 + (table) + 正文」，标记在正文之前
    check('渲染文本里表格段带 (table) 标记',
      /\d+ \(table\)\s+单元格A/.test(all.text), JSON.stringify(all.text.split('\n').find((l) => l.includes('单元格A'))))
    check('非表格段没有标记',
      !/\(table\)[^\n]*普通段落一/.test(all.text))

    const tables = docxRead({ path: 'table.docx', mode: 'tables' }, { fence })
    eq('tables 模式只返回表格内段落', tables.value.paragraphs.length, 3)
    deepEq('返回的都是表格段落', tables.value.paragraphs.map((p) => p.text),
      ['单元格A', '单元格B', '第二张表'])
    check('表格段落全部带标记', tables.value.paragraphs.every((p) => p.inTable))
    eq('段落总数仍是全文的', tables.value.paragraphCount, 6)

    const outlineMode = docxRead({ path: 'table.docx', mode: 'outline' }, { fence })
    deepEq('outline 模式只返回带样式的段', outlineMode.value.paragraphs.map((p) => p.text), ['季度报告'])
    eq('outline 段落带样式', outlineMode.value.paragraphs[0].style, 'Heading1')
  }

  // ── docx_edit ───────────────────────────────────────────────────────────
  console.log('\n[3] docx_edit')
  const editPath = join(work, 'edit.docx')
  docxCreate({ path: 'edit.docx', paragraphs: ['甲甲甲', '乙乙乙', '丙丙丙'] }, { fence })

  const dry = docxEdit({
    path: 'edit.docx',
    dry_run: true,
    operations: [{ op: 'replace_text', find: '乙乙乙', replace: '换成这个' }],
  }, { fence })
  eq('dry_run 不写盘 bytesWritten', dry.value.bytesWritten, 0)
  eq('dry_run 标记', dry.value.dryRun, true)
  check('dry_run 渲染文案明确', dry.text.startsWith('Dry run'), dry.text)
  eq('dry_run 后文件内容没变',
    docxRead({ path: 'edit.docx' }, { fence }).value.paragraphs[1].text, '乙乙乙')

  const edited = docxEdit({
    path: 'edit.docx',
    operations: [{ op: 'replace_text', find: '乙乙乙', replace: '换成这个' }],
  }, { fence })
  eq('dry_run=false 标记', edited.value.dryRun, false)
  check('报告了替换条数', edited.text.includes('replaced 1 occurrence'), edited.text)
  check('原地修改留下一次性备份', existsSync(join(work, 'edit.orig.docx')),
    edited.value.backupPath)
  eq('内容确实改了',
    docxRead({ path: 'edit.docx' }, { fence }).value.paragraphs[1].text, '换成这个')
  eq('备份仍是旧内容',
    docxRead({ path: 'edit.orig.docx' }, { fence }).value.paragraphs[1].text, '乙乙乙')

  // 多操作按原下标生效（不互相移位）
  const multi = docxEdit({
    path: 'edit.docx',
    operations: [
      { op: 'insert_paragraph_after', index: 1, text: '插在甲后面' },
      { op: 'delete_paragraph', index: 3 },
      { op: 'replace_paragraph', index: 1, text: '甲被改写了' },
    ],
  }, { fence })
  eq('三个操作都应用了', multi.value.applied.length, 3)
  const after = docxRead({ path: 'edit.docx' }, { fence }).value.paragraphs.map((p) => p.text)
  eq('插入生效', after[1], '插在甲后面')
  eq('整段替换生效', after[0], '甲被改写了')
  check('删除生效（丙丙丙没了）', !after.includes('丙丙丙'), JSON.stringify(after))

  await expectThrow('operations 为空被拒绝',
    () => docxEdit({ path: 'edit.docx', operations: [] }, { fence }), /不能为空/)
  await expectThrow('未知操作被拒绝',
    () => docxEdit({ path: 'edit.docx', operations: [{ op: '不存在的操作' }] }, { fence }), /未知操作/)
  await expectThrow('replace_text 缺 find 被拒绝',
    () => docxEdit({ path: 'edit.docx', operations: [{ op: 'replace_text' }] }, { fence }), /缺少 find/)

  // output_path 写出到别处，原文件不动
  const copyOut = docxEdit({
    path: 'edit.docx',
    output_path: 'copy.docx',
    operations: [{ op: 'replace_text', find: '甲被改写了', replace: '只改副本' }],
  }, { fence })
  check('副本已生成', existsSync(join(work, 'copy.docx')))
  eq('副本内容是改过的',
    docxRead({ path: 'copy.docx' }, { fence }).value.paragraphs[0].text, '只改副本')
  eq('原文件没被改',
    docxRead({ path: 'edit.docx' }, { fence }).value.paragraphs[0].text, '甲被改写了')
  eq('写副本时不留 in-place 备份', copyOut.value.backupPath, '')

  // ── 保真：未触及的分片逐字节透传 ────────────────────────────────────────
  console.log('\n[4] 字节级保真')
  const fidelityPath = join(work, 'fidelity.docx')
  docxCreate({
    path: 'fidelity.docx',
    title: '保真测试',
    paragraphs: ['甲段落', '乙段落', '丙段落'],
  }, { fence })
  const archiveBefore = readZip(readFileSync(fidelityPath))
  docxEdit({
    path: 'fidelity.docx',
    operations: [{ op: 'replace_text', find: '乙段落', replace: '乙段落（已改）' }],
  }, { fence })
  const archiveAfter = readZip(readFileSync(fidelityPath))

  let identical = 0
  const differ = []
  for (const e of archiveBefore.entries) {
    const a = archiveAfter.byName.get(e.name)
    if (a !== undefined && Buffer.compare(e.raw, a.raw) === 0) identical += 1
    else differ.push(e.name)
  }
  check('确实有多个分片', archiveBefore.entries.length >= 3, `只有 ${archiveBefore.entries.length} 个`)
  eq('未改动分片字节完全一致的数量', identical, archiveBefore.entries.length - 1)
  eq('唯一发生字节变化的分片', differ.join(','), 'word/document.xml')
  eq('改动后分片总数不变', archiveAfter.entries.length, archiveBefore.entries.length)

  // 独立解析器验证：不用本项目任何代码,证明产物是合法 OOXML
  const pyCheck = `
import sys, zipfile, xml.etree.ElementTree as ET
z = zipfile.ZipFile(sys.argv[1])
bad = z.testzip()
assert bad is None, f"坏分片: {bad}"
root = ET.fromstring(z.read('word/document.xml'))
ns = '{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'
texts = [t.text or '' for t in root.iter(ns + 't')]
assert any('乙段落（已改）' in t for t in texts), f"改动没写进去: {texts}"
print('OK')
`
  const pyOut = execFileSync('python3', ['-c', pyCheck, fidelityPath], { encoding: 'utf8' }).trim()
  eq('Python zipfile + ElementTree 独立解析通过', pyOut, 'OK')

  // ── 写入围栏 ────────────────────────────────────────────────────────────
  console.log('\n[5] 写入围栏')
  const outside = join(tmpdir(), 'docs-mcp-outside.docx')
  const strict = makeFence({ root: work, allowWrite: ['.'] })
  const inRoot = docxCreate({ path: 'inside.docx', paragraphs: ['ok'] }, { fence: strict })
  check('限制范围内可写', existsSync(inRoot.value.path))

  await expectThrow('范围外写入被拒绝', () => docxCreate({
    path: outside, paragraphs: ['x'],
  }, { fence: strict }), /不在允许写入的范围内/)
  check('被拒绝后没有产生文件', !existsSync(outside))

  const open = makeFence({ root: work })
  writeFileSync(join(work, 'seed.docx'), readFileSync(join(work, 'created.docx')))
  const multiRoot = makeFence({ root: work, allowWrite: [work, tmpdir()] })
  check('多个允许根都放行', (() => {
    try { multiRoot.assertWritable(outside); return true } catch { return false }
  })())

  console.log('\n[6] 路径解析')
  const nested = docxCreate({ path: 'sub/dir/deep.docx', paragraphs: ['深层目录'] }, { fence: open })
  check('自动创建父目录', existsSync(join(work, 'sub/dir/deep.docx')), nested.value.path)
  eq('相对路径按 root 解析', nested.value.path, join(work, 'sub/dir/deep.docx'))
  check('绝对路径原样使用',
    docxRead({ path: join(work, 'created.docx') }, { fence: open }).value.path === newPath)
} finally {
  rmSync(work, { recursive: true, force: true })
}

console.log(`\n${'='.repeat(52)}`)
console.log(`工具层:通过 ${pass} 项,失败 ${fail} 项`)
console.log('='.repeat(52))
process.exit(fail === 0 ? 0 : 1)
