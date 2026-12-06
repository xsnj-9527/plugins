/**
 * dsh-docx-tool 自包含回归测试。
 *
 * 设计要点:不只用自家代码验证自家代码 —— 输出同时交给**独立实现**校验:
 *   * `unzip -t`          检查 ZIP 结构完整性(与我的 zip.js 完全无关)
 *   * Python ElementTree  检查 document.xml 是否良构(独立的 XML 解析器)
 * 这样「能打开」这件事才有说服力,而不是自说自话。
 *
 * 运行: node tests/roundtrip.mjs
 */

import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { buildZip, entryData, readZip } from '../src/core/zip.js'
import { DocxDocument, createDocument } from '../src/core/document.js'

let passed = 0
let failed = 0

function check(label, condition, detail) {
  if (condition) {
    passed++
    console.log(`  ok   ${label}`)
  } else {
    failed++
    console.log(`  FAIL ${label}${detail === undefined ? '' : ` — ${detail}`}`)
  }
}

function eq(label, actual, expected) {
  check(label, actual === expected, `期望 ${JSON.stringify(expected)},实际 ${JSON.stringify(actual)}`)
}

/** 独立校验:unzip -t 结构 + Python ElementTree 良构性。 */
function validateIndependently(file, label) {
  try {
    const out = execFileSync('unzip', ['-t', file], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
    check(`${label}: unzip -t 通过`, /No errors detected/.test(out), out.trim().split('\n').pop())
  } catch (error) {
    check(`${label}: unzip -t 通过`, false, String(error.stdout ?? error.message).slice(0, 300))
  }

  const py = `
import sys, zipfile, xml.etree.ElementTree as ET
try:
    z = zipfile.ZipFile(sys.argv[1])
    assert z.testzip() is None, 'zip CRC 校验失败'
    for n in ('word/document.xml', '[Content_Types].xml', '_rels/.rels'):
        if n in z.namelist():
            ET.fromstring(z.read(n))
    xml = z.read('word/document.xml').decode('utf-8')
    print('PY_OK', len(xml))
except Exception as e:
    print('PY_FAIL', type(e).__name__, e)
`
  try {
    const out = execFileSync('python3', ['-c', py, file], { encoding: 'utf8' })
    check(`${label}: Python zipfile+ElementTree 通过(独立解析器)`, out.startsWith('PY_OK'), out.trim())
  } catch (error) {
    check(`${label}: Python zipfile+ElementTree 通过(独立解析器)`, false, String(error.message).slice(0, 300))
  }
}

/** 构造一个「像 Word 那样把文本拆成多个 run」的测试文档。 */
function buildFixture() {
  const doc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>
<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:rPr><w:b/></w:rPr><w:t>季度报告</w:t></w:r></w:p>
<w:p><w:r><w:rPr><w:color w:val="FF0000"/></w:rPr><w:t xml:space="preserve">营收 </w:t></w:r><w:r><w:t>1,234</w:t></w:r><w:r><w:t xml:space="preserve"> 万元</w:t></w:r></w:p>
<w:p><w:r><w:t>待替换的句子。</w:t></w:r></w:p>
<w:p><w:r><w:t>前</w:t><w:tab/><w:t>后</w:t></w:r></w:p>
<w:p><w:r><w:t>特殊字符 &lt;标签&gt; &amp; 符号</w:t></w:r></w:p>
<w:tbl><w:tr><w:tc><w:p><w:r><w:t>单元格A</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>单元格B</w:t></w:r></w:p></w:tc></w:tr></w:tbl>
<w:p><w:r><w:t>最后一段</w:t></w:r></w:p>
<w:sectPr><w:pgSz w:w="11906" w:h="16838"/></w:sectPr>
</w:body></w:document>`

  return buildZip([
    {
      name: '[Content_Types].xml',
      data: '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
    },
    {
      // 刻意按 Word 的真实排布:extended-properties / core-properties 排在
      // officeDocument **之前**,而且它们的 Type 里同样含有 "officeDocument"
      // 这段命名空间路径。曾经用子串匹配判断主文档分片,于是错认成
      // docProps/app.xml,导致真实文档读出 0 段 —— 这个夹具就是那条回归。
      name: '_rels/.rels',
      data: '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
        + '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>'
        + '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>'
        + '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>'
        + '<Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/custom-properties" Target="docProps/custom.xml"/>'
        + '</Relationships>',
    },
    { name: 'word/document.xml', data: doc },
    { name: 'word/fake-image.bin', data: Buffer.from([0x00, 0x01, 0x02, 0xff, 0xfe, 0x7f, 0x80, 0x00, 0x42]) },
  ])
}

const dir = mkdtempSync(join(tmpdir(), 'dsh-docx-test-'))
const fixturePath = join(dir, 'fixture.docx')
const outPath = join(dir, 'out.docx')

try {
  // ── 1. 读取 ─────────────────────────────────────────────────────────────
  console.log('\n[1] 读取与跨 run 文本合并')
  const fixture = buildFixture()
  writeFileSync(fixturePath, fixture)
  const doc = new DocxDocument(fixture)
  const ps = doc.paragraphs()

  eq('段落数', ps.length, 8)
  eq('主文档分片解析正确(不被 extended-properties 迷惑)', doc.mainPart, 'word/document.xml')
  eq('第 1 段文本', ps[0].text, '季度报告')
  eq('第 1 段样式', ps[0].style, 'Heading1')
  eq('跨 3 个 run 的文本正确合并', ps[1].text, '营收 1,234 万元')
  eq('制表符可见文本', ps[3].text, '前\t后')
  eq('XML 实体正确解码', ps[4].text, '特殊字符 <标签> & 符号')
  eq('表格内段落被标记', ps[5].inTable, true)
  eq('非表格段落未被标记', ps[0].inTable, false)
  eq('最后一段', ps[7].text, '最后一段')

  // ── 2. 跨 run 替换 ──────────────────────────────────────────────────────
  console.log('\n[2] 跨 run 替换(保格式的关键路径)')
  const doc2 = new DocxDocument(fixture)
  const n = doc2.replaceText('营收 1,234 万元', '营收 9,999 万元')
  eq('替换次数', n, 1)
  const out2 = doc2.toBuffer()
  const reread = new DocxDocument(out2)
  eq('替换后文本正确', reread.paragraphs()[1].text, '营收 9,999 万元')

  const xml2 = readZip(out2).byName.get('word/document.xml')
  const xml2Text = entryData(xml2).toString('utf8')
  check('首个 run 的红色格式被保留', xml2Text.includes('<w:color w:val="FF0000"/>'))
  check('替换文本落在首个 run 内', /<w:rPr><w:color w:val="FF0000"\/><\/w:rPr><w:t[^>]*>营收 9,999 万元<\/w:t>/.test(xml2Text))
  check('其余 run 已被清空', (xml2Text.match(/<w:t[^>]*><\/w:t>/g) ?? []).length >= 2)

  // ── 3. 保真:未改动分片按原始压缩字节透传 ────────────────────────────────
  console.log('\n[3] 字节级保真')
  const before = readZip(fixture)
  const after = readZip(out2)
  let identical = 0
  let differ = []
  for (const e of before.entries) {
    const a = after.byName.get(e.name)
    if (a !== undefined && Buffer.compare(e.raw, a.raw) === 0) identical++
    else differ.push(e.name)
  }
  eq('未改动分片字节完全一致的数量', identical, 3)
  eq('发生字节变化的分片', differ.join(','), 'word/document.xml')
  const img = after.byName.get('word/fake-image.bin')
  check('二进制分片内容完好', Buffer.compare(entryData(img), Buffer.from([0x00, 0x01, 0x02, 0xff, 0xfe, 0x7f, 0x80, 0x00, 0x42])) === 0)

  // ── 4. 段落级操作 ───────────────────────────────────────────────────────
  console.log('\n[4] 段落级操作')
  const doc3 = new DocxDocument(fixture)
  doc3.replaceParagraph(3, '整段换掉了')
  doc3.insertParagraphAfter(1, '插入的标题', 'Heading2')
  doc3.deleteParagraph(8)
  const out3 = doc3.toBuffer()
  const r3 = new DocxDocument(out3).paragraphs()
  eq('整段替换生效', r3.find((p) => p.text === '整段换掉了') !== undefined, true)
  eq('插入的段落存在且带样式', r3.find((p) => p.text === '插入的标题')?.style, 'Heading2')
  eq('删除最后一段后总数', r3.length, 8)
  eq('原最后一段已消失', r3.some((p) => p.text === '最后一段'), false)

  // ── 5. 元数据 ───────────────────────────────────────────────────────────
  console.log('\n[5] 元数据与新增 core.xml')
  const doc4 = new DocxDocument(fixture)
  doc4.setMetadata({ title: '季度报告 2026', creator: 'DSH 测试' })
  const out4 = doc4.toBuffer()
  const core = readZip(out4).byName.get('docProps/core.xml')
  check('core.xml 已创建', core !== undefined)
  const coreText = entryData(core).toString('utf8')
  check('title 已写入', coreText.includes('<dc:title>季度报告 2026</dc:title>'))
  check('creator 已写入', coreText.includes('<dc:creator>DSH 测试</dc:creator>'))
  const ct = entryData(readZip(out4).byName.get('[Content_Types].xml')).toString('utf8')
  check('内容类型已补声明', ct.includes('core-properties+xml'))
  const rels = entryData(readZip(out4).byName.get('_rels/.rels')).toString('utf8')
  check('包关系已补声明', rels.includes('metadata/core-properties'))

  // ── 6. 错误处理必须是「可读的拒绝」而不是崩溃 ────────────────────────────
  console.log('\n[6] 错误处理')
  const expectThrow = (label, fn, matcher) => {
    try {
      fn()
      check(label, false, '本应抛错但没有')
    } catch (error) {
      check(label, matcher.test(error.message), error.message)
    }
  }
  expectThrow('下标越界报错友好', () => new DocxDocument(fixture).replaceParagraph(999, 'x'), /越界/)
  expectThrow('找不到内容时报错', () => new DocxDocument(fixture).replaceText('不存在的字符串', 'x'), /找不到要替换的内容/)
  expectThrow('跨制表符的替换被明确拒绝', () => new DocxDocument(fixture).replaceText('前\t后', 'x'), /制表符或换行/)
  expectThrow('空 find 被拒绝', () => new DocxDocument(fixture).replaceText('', 'x'), /不能为空/)
  expectThrow('非 ZIP 字节被拒绝', () => new DocxDocument(Buffer.from('这不是一个 docx')), /ZIP|docx/)

  // ── 7. docx_create ──────────────────────────────────────────────────────
  console.log('\n[7] 从零创建')
  const created = createDocument({
    title: '新文档',
    paragraphs: [{ text: '标题', style: 'Title' }, '普通段落一', '包含 <尖括号> 与 & 符号', { text: '小节', style: 'Heading1' }],
  })
  const rc = new DocxDocument(created).paragraphs()
  eq('创建文档段落数', rc.length, 4)
  eq('标题样式', rc[0].style, 'Title')
  eq('实体往返正确', rc[2].text, '包含 <尖括号> 与 & 符号')
  writeFileSync(outPath, created)

  // ── 8. 独立验证器 ───────────────────────────────────────────────────────
  console.log('\n[8] 独立验证(不依赖本项目代码)')
  writeFileSync(fixturePath, fixture)
  validateIndependently(fixturePath, '测试夹具')
  validateIndependently(outPath, 'docx_create 产物')
  const editedPath = join(dir, 'edited.docx')
  writeFileSync(editedPath, out2)
  validateIndependently(editedPath, '替换后的文档')
  const opPath = join(dir, 'ops.docx')
  writeFileSync(opPath, out3)
  validateIndependently(opPath, '段落操作后的文档')
  writeFileSync(fixturePath, out4)
  validateIndependently(fixturePath, '补过元数据的文档')
} finally {
  rmSync(dir, { recursive: true, force: true })
}

console.log(`\n${'='.repeat(52)}\n通过 ${passed} 项,失败 ${failed} 项\n${'='.repeat(52)}`)
process.exit(failed === 0 ? 0 : 1)
