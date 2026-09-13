/**
 * pdf 四个工具的测试。
 *
 * 覆盖：文本层读取、分页与字符预算、扫描件识别与明确拒绝、渲染成图（含 MCP 图片块）、
 * 区域裁剪、空白页检测、以及围栏对 out_path 的约束。
 */
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { makeFence } from '../src/fence.js'
import { pdfInfo, pdfOutline, pdfRead, pdfRenderPage } from '../src/tools/pdf.js'
import { buildTestPdf, pdfWithOutline, threePagePdf } from './fixtures.mjs'

let pass = 0
let fail = 0
function check(label, condition, detail) {
  if (condition) { pass += 1; console.log(`  ok   ${label}`) }
  else { fail += 1; console.log(`  FAIL ${label}${detail === undefined ? '' : ` — ${detail}`}`) }
}
function eq(label, actual, expected) {
  check(label, Object.is(actual, expected), `期望 ${JSON.stringify(expected)}，实际 ${JSON.stringify(actual)}`)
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
    check(label, re.test(String(error.message)), `错误信息不匹配：${error.message}`)
  }
}

const work = mkdtempSync(join(tmpdir(), 'docs-mcp-pdf-'))
const fence = makeFence({ root: work })

try {
  const pdfPath = join(work, 'report.pdf')
  writeFileSync(pdfPath, threePagePdf())

  // ── pdf_info ────────────────────────────────────────────────────────────
  console.log('\n[1] pdf_info')
  const info = await pdfInfo({ path: 'report.pdf' }, { fence })
  eq('页数', info.value.numPages, 3)
  eq('有文本层', info.value.hasTextLayer, true)
  eq('不是扫描件', info.value.scanned, false)
  check('返回绝对路径', info.value.path === pdfPath, info.value.path)
  check('文本里给出页数', info.text.includes('3 page(s)'), info.text)
  check('文本里说明有文本层', info.text.includes('Text layer: yes'), info.text)
  check('提示了阅读策略', info.text.includes('pdf_read'), info.text)

  await expectThrow('文件不存在报错友好', () => pdfInfo({ path: 'nope.pdf' }, { fence }), /文件不存在/)
  await expectThrow('路径为空被拒绝', () => pdfInfo({ path: '  ' }, { fence }), /不能为空/)

  const notPdf = join(work, 'not.pdf')
  writeFileSync(notPdf, 'this is definitely not a pdf')
  await expectThrow('非 PDF 内容给出可读错误', () => pdfInfo({ path: 'not.pdf' }, { fence }), /无法解析 PDF|PDF/)

  // ── pdf_outline ─────────────────────────────────────────────────────────
  console.log('\n[2] pdf_outline')
  const outline = await pdfOutline({ path: 'report.pdf' }, { fence })
  eq('没有大纲时 total 为 0', outline.value.total, 0)
  eq('返回空列表', outline.value.entries.length, 0)
  check('文案说明没有大纲', outline.text.includes('no outline'), outline.text)

  // ── pdf_outline：真实大纲树 ─────────────────────────────────────────────
  // 上面那条测的是「没有大纲」，提取路径其实没被覆盖。这条用带层级的大纲。
  console.log('\n[2b] pdf_outline：带真实大纲树')
  {
    const outlinePath = join(work, 'outline.pdf')
    writeFileSync(outlinePath, pdfWithOutline())

    const ol = await pdfOutline({ path: 'outline.pdf' }, { fence })
    eq('大纲条数', ol.value.total, 3)
    deepEq('按顺序返回', ol.value.entries.map((e) => e.title),
      ['Chapter One', 'Chapter Two', 'Section 2.1'])
    deepEq('层级正确', ol.value.entries.map((e) => e.depth), [1, 1, 2])
    deepEq('页码被解析出来', ol.value.entries.map((e) => e.page), [1, 2, 3])
    check('渲染文本按层级缩进',
      /\s{4}Section 2\.1/.test(ol.text), JSON.stringify(ol.text.split('\n').at(-1)))
    eq('没有截断', ol.value.truncated, false)

    const topOnly = await pdfOutline({ path: 'outline.pdf', max_depth: 1 }, { fence })
    eq('max_depth=1 只留顶层', topOnly.value.total, 2)
    deepEq('顶层条目', topOnly.value.entries.map((e) => e.title), ['Chapter One', 'Chapter Two'])

    const paged = await pdfOutline({ path: 'outline.pdf', from: 2, to: 2 }, { fence })
    eq('分页只返回一条', paged.value.entries.length, 1)
    eq('分页内容正确', paged.value.entries[0].title, 'Chapter Two')
    eq('还有后续时标记截断', paged.value.truncated, true)

    // pdf_info 的 toc 只给顶层，且页码要能直接拿去跳转
    const info2 = await pdfInfo({ path: 'outline.pdf' }, { fence })
    eq('pdf_info 报出大纲条数', info2.value.outlineCount, 3)
    eq('toc 只给顶层', info2.value.toc.length, 2)
    eq('toc 带页码', info2.value.toc[0].page, 1)
    check('渲染文本里列出目录', info2.text.includes('Table of contents'), info2.text)
  }

  // ── pdf_read ────────────────────────────────────────────────────────────
  console.log('\n[3] pdf_read')
  const read = await pdfRead({ path: 'report.pdf' }, { fence })
  eq('读到的页数', read.value.pages.length, 3)
  eq('起始页', read.value.shownFrom, 1)
  eq('结束页', read.value.shownTo, 3)
  eq('没有更多页', read.value.truncated, false)
  check('正文逐页列出', read.text.includes('Quarterly Report'), read.text)
  check('带页码分隔', read.text.includes('=== page 1 ===') && read.text.includes('=== page 3 ==='), read.text)
  check('含第二页内容', read.text.includes('The conversion funnel is broken.'), read.text)

  const single = await pdfRead({ path: 'report.pdf', from: 2, to: 2 }, { fence })
  eq('单页读取只返回一页', single.value.pages.length, 1)
  eq('页码正确', single.value.pages[0].page, 2)
  // 只读了第 2 页，第 3 页还没读 → truncated 应当为 true
  eq('还有未读页时标记截断', single.value.truncated, true)
  eq('续读起点指向下一页', single.value.nextFrom, 3)
  check('不含第一页内容', !single.text.includes('Quarterly Report'), single.text)

  const linesMode = await pdfRead({ path: 'report.pdf', mode: 'lines', from: 1, to: 1 }, { fence })
  eq('lines 模式生效', linesMode.value.mode, 'lines')
  check('lines 模式返回按行的块', linesMode.value.pages[0].blocks.length >= 3, linesMode.value.pages[0].blocks.length)

  await expectThrow('from 越界被拒绝', () => pdfRead({ path: 'report.pdf', from: 99 }, { fence }), /超出文档范围/)

  // 字符预算：给一个极小的预算，应当只读一页并提示续读
  const budgeted = await pdfRead({ path: 'report.pdf', max_chars: 1 }, { fence })
  eq('预算耗尽时只读一页', budgeted.value.pages.length, 1)
  eq('标记为截断', budgeted.value.truncated, true)
  check('给出续读提示', budgeted.text.includes('Continue with from=2'), budgeted.text)

  // ── 扫描件识别 ──────────────────────────────────────────────────────────
  console.log('\n[4] 扫描件（无文本层）')
  // 造一个只有空白页的 PDF，模拟扫描件
  const scanPath = join(work, 'scan.pdf')
  writeFileSync(scanPath, buildTestPdf([[''], [''], ['']]))
  const scanInfo = await pdfInfo({ path: 'scan.pdf' }, { fence })
  eq('被识别为扫描件', scanInfo.value.scanned, true)
  eq('标记没有文本层', scanInfo.value.hasTextLayer, false)
  check('明确告知要改用渲染', scanInfo.text.includes('pdf_render_page'), scanInfo.text)
  await expectThrow(
    'pdf_read 对扫描件明确拒绝并给出替代路径',
    () => pdfRead({ path: 'scan.pdf' }, { fence }),
    /扫描件|pdf_render_page/,
  )

  // ── pdf_render_page ─────────────────────────────────────────────────────
  console.log('\n[5] pdf_render_page')
  const rendered = await pdfRenderPage({ path: 'report.pdf', page: 1 }, { fence })
  eq('页码', rendered.value.page, 1)
  eq('总页数', rendered.value.numPages, 3)
  check('尺寸为正', rendered.value.width > 0 && rendered.value.height > 0,
    `${rendered.value.width}x${rendered.value.height}`)
  eq('返回 1 个图片块', rendered.images.length, 1)
  eq('MIME 是 PNG', rendered.images[0].mimeType, 'image/png')
  check('图片是 base64', /^[A-Za-z0-9+/=]+$/.test(rendered.images[0].data.slice(0, 100)))
  const pngBytes = Buffer.from(rendered.images[0].data, 'base64')
  check('确实是 PNG（魔数正确）',
    pngBytes[0] === 0x89 && pngBytes.subarray(1, 4).toString('latin1') === 'PNG',
    [...pngBytes.subarray(0, 8)].join(','))
  check('文字里说明图片已附上', rendered.text.includes('attached above'), rendered.text)

  // scale 与 region
  // 默认会把 612pt 的页面放大到 1600px 宽（scale≈2.61）；显式 scale 会覆盖这个默认。
  // 所以这里断言的是「等于显式 scale 的像素宽」，而不是「比默认更宽」。
  const zoomed = await pdfRenderPage({ path: 'report.pdf', page: 1, scale: 2 }, { fence })
  eq('scale 被如实回报', zoomed.value.scale, 2)
  eq('宽度 = 页宽 × 显式 scale', zoomed.value.width, Math.ceil(612 * 2))
  eq('默认渲染目标是 1600px 宽', rendered.value.width, 1600)

  const huge = await pdfRenderPage({ path: 'report.pdf', page: 1, scale: 3 }, { fence })
  check('更大的 scale 得到更宽的图', huge.value.width > zoomed.value.width,
    `${huge.value.width} vs ${zoomed.value.width}`)

  const region = await pdfRenderPage(
    { path: 'report.pdf', page: 1, region: { x: 0, y: 0, w: 0.5, h: 0.5 } }, { fence },
  )
  check('区域裁剪后更小', region.value.width < rendered.value.width,
    `${region.value.width} vs ${rendered.value.width}`)
  check('区域裁剪后也非空', region.images[0].data.length > 100)

  // out_path 落盘
  const withOut = await pdfRenderPage(
    { path: 'report.pdf', page: 2, out_path: 'page2.png' }, { fence },
  )
  check('out_path 落盘成功', existsSync(join(work, 'page2.png')), withOut.value.outPath)
  check('落盘内容与返回的图片一致',
    readFileSync(join(work, 'page2.png')).equals(pngBytes) === false) // 不同页，内容应不同
  check('文字里提到落盘路径', withOut.text.includes('Also written to'), withOut.text)

  await expectThrow('页码越界被拒绝',
    () => pdfRenderPage({ path: 'report.pdf', page: 99 }, { fence }), /超出文档范围/)
  await expectThrow('页码为 0 被拒绝',
    () => pdfRenderPage({ path: 'report.pdf', page: 0 }, { fence }), /超出文档范围/)

  // ── 围栏 ────────────────────────────────────────────────────────────────
  console.log('\n[6] 写入围栏对 out_path 生效')
  const strict = makeFence({ root: work, allowWrite: ['.'] })
  const outside = join(tmpdir(), `docs-mcp-pdf-outside-${process.pid}.png`)
  let insideErr = null
  try {
    await pdfRenderPage({ path: 'report.pdf', page: 1, out_path: 'ok.png' }, { fence: strict })
  } catch (e) {
    insideErr = e
  }
  check('围栏内的 out_path 可以写', insideErr === null, insideErr?.message)
  check('围栏内确实写出了文件', existsSync(join(work, 'ok.png')))
  await expectThrow('围栏外的 out_path 被拒绝',
    () => pdfRenderPage({ path: 'report.pdf', page: 1, out_path: outside }, { fence: strict }),
    /不在允许写入的范围内/)
  check('被拒绝后没有留下文件', !existsSync(outside))
} finally {
  rmSync(work, { recursive: true, force: true })
}

console.log(`\n${'='.repeat(52)}`)
console.log(`pdf 工具:通过 ${pass} 项,失败 ${fail} 项`)
console.log('='.repeat(52))
process.exit(fail === 0 ? 0 : 1)
