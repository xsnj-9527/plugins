/**
 * 真实文档验收。
 *
 * 其余测试套件用的都是**手造夹具** —— 段落结构干净、没有嵌入字体、没有图片。
 * 真实文件不是这样：Word 里有证件照、表格、批注；PDF 有嵌入字体、有的整本是扫描件。
 * 这个脚本拿真文件跑一遍，回答「它到底能不能处理现实中的文档」。
 *
 * 找不到文件就跳过并说明，所以可以随仓库走、在别人机器上也不会红。
 *
 * 覆盖三件夹具证明不了的事：
 *   1. 字节级保真在**带图片和表格的真实 docx** 上是否成立
 *   2. **405 页扫描件**能否被正确识别，并且文本读取被明确拒绝
 *   3. 真实文本 PDF 的抽取与渲染
 */
import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'

import { makeFence } from '../src/fence.js'
import { readZip } from '../src/core/zip.js'
import { docxEdit, docxRead } from '../src/tools/docx.js'
import { pdfInfo, pdfRead, pdfRenderPage } from '../src/tools/pdf.js'

let pass = 0
let fail = 0
let skipped = 0
function check(label, condition, detail) {
  if (condition) { pass += 1; console.log(`  ok   ${label}`) }
  else { fail += 1; console.log(`  FAIL ${label}${detail === undefined ? '' : ` — ${detail}`}`) }
}
function eq(label, actual, expected) {
  check(label, Object.is(actual, expected), `期望 ${JSON.stringify(expected)}，实际 ${JSON.stringify(actual)}`)
}
function skip(what, path) {
  skipped += 1
  console.log(`  skip ${what}（找不到 ${path}）`)
}

const REAL_DOCX = process.env.DOCS_MCP_REAL_DOCX
  ?? '/home/zch2026/实习求职/简历-AI Agent应用开发实习.docx'
const REAL_SCAN_PDF = process.env.DOCS_MCP_REAL_SCAN_PDF
  ?? '/mnt/d/BaiduNetdiskDownload/自动控制原理--卢京潮 2009.pdf'
const REAL_TEXT_PDF = process.env.DOCS_MCP_REAL_TEXT_PDF
  ?? '/mnt/d/book/JavaPlusCoding/DAY01-Maven和Spring(1).pdf'

const work = mkdtempSync(join(tmpdir(), 'docs-mcp-real-'))
const fence = makeFence({ root: work })

/** 独立解析器验证：不用本项目任何代码。 */
function pythonValidate(path, mustContain) {
  const script = `
import sys, zipfile, xml.etree.ElementTree as ET
z = zipfile.ZipFile(sys.argv[1])
bad = z.testzip()
assert bad is None, f"坏分片: {bad}"
root = ET.fromstring(z.read('word/document.xml'))
ns = '{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'
texts = ''.join(t.text or '' for t in root.iter(ns + 't'))
needle = sys.argv[2]
assert needle in texts, f"改动没写进去: 找 {needle!r}"
print('OK')
`
  return execFileSync('python3', ['-c', script, path, mustContain], { encoding: 'utf8' }).trim()
}

try {
  // ── 1. 真实 docx 的字节级保真 ───────────────────────────────────────────
  console.log('\n[1] 真实 Word 文档：字节级保真')
  if (!existsSync(REAL_DOCX)) {
    skip('真实 docx 保真', REAL_DOCX)
  } else {
    const src = join(work, 'real.docx')
    copyFileSync(REAL_DOCX, src)
    const sizeMB = (statSync(src).size / 1024).toFixed(0)
    console.log(`  （源文件：${basename(REAL_DOCX)}，${sizeMB} KB）`)

    const before = readZip(readFileSync(src))
    const read = docxRead({ path: 'real.docx' }, { fence })
    check('能读出真实文档', read.value.paragraphCount > 0, `${read.value.paragraphCount} 段`)
    check('分片数量合理', before.entries.length >= 5, `${before.entries.length} 个分片`)

    // 找一段真实存在的文本，做一次替换
    const target = read.value.paragraphs.find((p) => p.text.includes('Agent') && p.text.length > 20)
    if (target === undefined) {
      skip('真实 docx 编辑', '（没找到含 Agent 的长段落）')
    } else {
      const needle = 'Agent'
      const edited = docxEdit({
        path: 'real.docx',
        operations: [{ op: 'replace_text', find: needle, replace: 'AgentX', all: false }],
      }, { fence })
      check('编辑执行成功', edited.value.dryRun === false)
      check('有一次性备份', existsSync(join(work, 'real.orig.docx')), edited.value.backupPath)

      const after = readZip(readFileSync(src))
      let identical = 0
      const differ = []
      for (const e of before.entries) {
        const a = after.byName.get(e.name)
        if (a !== undefined && Buffer.compare(e.raw, a.raw) === 0) identical += 1
        else differ.push(e.name)
      }
      console.log(`     变动分片：${differ.join(', ') || '(无)'}`)
      eq('除了 document.xml，其余分片逐字节不变', identical, before.entries.length - 1)
      check('确实只动了 document.xml',
        differ.length === 1 && differ[0] === 'word/document.xml', differ.join(','))
      check('图片等二进制分片完好',
        after.entries.length === before.entries.length, `${after.entries.length} vs ${before.entries.length}`)

      eq('Python 独立解析器验证通过', pythonValidate(src, 'AgentX'), 'OK')

      const reread = docxRead({ path: 'real.docx' }, { fence })
      eq('段落数未变', reread.value.paragraphCount, read.value.paragraphCount)
      check('改动已生效', reread.value.paragraphs.some((p) => p.text.includes('AgentX')))
    }
  }

  // ── 2. 真实扫描件 PDF ───────────────────────────────────────────────────
  console.log('\n[2] 真实扫描件 PDF（405 页教材）')
  if (!existsSync(REAL_SCAN_PDF)) {
    skip('扫描件识别', REAL_SCAN_PDF)
  } else {
    const src = join(work, 'scan.pdf')
    copyFileSync(REAL_SCAN_PDF, src)
    console.log(`  （源文件：${basename(REAL_SCAN_PDF)}，${(statSync(src).size / 1024 / 1024).toFixed(1)} MB）`)

    const info = await pdfInfo({ path: 'scan.pdf' }, { fence })
    check('页数被正确读出', info.value.numPages > 100, `${info.value.numPages} 页`)
    eq('被识别为扫描件', info.value.scanned, true)
    eq('没有文本层', info.value.hasTextLayer, false)
    check('明确告知改用渲染', info.text.includes('pdf_render_page'), info.text)

    let refused = null
    try {
      await pdfRead({ path: 'scan.pdf' }, { fence })
    } catch (e) {
      refused = e
    }
    check('pdf_read 明确拒绝而不是返回空白', refused !== null, '居然没报错')
    check('错误信息给出了替代路径',
      refused !== null && /扫描件|pdf_render_page/.test(refused.message),
      refused?.message?.slice(0, 120))

    // 渲染一页真实的扫描页 —— 这是读扫描件的唯一正确途径
    const rendered = await pdfRenderPage({ path: 'scan.pdf', page: 12 }, { fence })
    check('能渲染出扫描页', rendered.images.length === 1)
    const png = Buffer.from(rendered.images[0].data, 'base64')
    check('产物是合法 PNG', png[0] === 0x89 && png.subarray(1, 4).toString('latin1') === 'PNG')
    check('图片有实际内容（不是空白页）', png.length > 5000, `${(png.length / 1024).toFixed(0)} KB`)
    console.log(`     第 12 页渲染：${rendered.value.width}x${rendered.value.height}px，${(png.length / 1024).toFixed(0)} KB`)
  }

  // ── 3. 真实文本 PDF ─────────────────────────────────────────────────────
  console.log('\n[3] 真实文本 PDF')
  if (!existsSync(REAL_TEXT_PDF)) {
    skip('文本 PDF 抽取', REAL_TEXT_PDF)
  } else {
    const src = join(work, 'text.pdf')
    copyFileSync(REAL_TEXT_PDF, src)
    console.log(`  （源文件：${basename(REAL_TEXT_PDF)}，${(statSync(src).size / 1024).toFixed(0)} KB）`)

    const info = await pdfInfo({ path: 'text.pdf' }, { fence })
    check('页数合理', info.value.numPages > 0, `${info.value.numPages} 页`)
    eq('有文本层', info.value.hasTextLayer, true)
    eq('不是扫描件', info.value.scanned, false)

    const read = await pdfRead({ path: 'text.pdf', from: 1, to: 2 }, { fence })
    check('读到了页', read.value.pages.length > 0, `${read.value.pages.length} 页`)
    check('抽到了实际字符', read.value.totalChars > 100, `${read.value.totalChars} 字符`)
    check('渲染文本非空', read.text.length > 200, `${read.text.length} 字符`)
    console.log(`     第 1-2 页抽出 ${read.value.totalChars} 字符`)

    const rendered = await pdfRenderPage({ path: 'text.pdf', page: 1 }, { fence })
    check('文本 PDF 也能渲染成图', rendered.images.length === 1)
    check('渲染尺寸合理', rendered.value.width > 400, `${rendered.value.width}px`)
  }
} finally {
  rmSync(work, { recursive: true, force: true })
}

console.log(`\n${'='.repeat(52)}`)
console.log(`真实文档验收:通过 ${pass} 项,失败 ${fail} 项,跳过 ${skipped} 项`)
console.log('='.repeat(52))
process.exit(fail === 0 ? 0 : 1)
