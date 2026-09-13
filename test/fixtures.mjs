/**
 * 测试夹具：自造 PDF 与 docx。
 *
 * 不依赖任何第三方写库，也不用外部样例文件 —— 整个测试套件自包含。
 * PDF 1.4 的最小结构（Catalog / Pages / Font / Page / 内容流）+ 一张正确的
 * xref 表就够了。ASCII 文本用 Helvetica，不需要嵌入字体。
 *
 * ⚠️ PDF 夹具文本只能是 ASCII：要放中文得嵌入 CID 字体，超出夹具该干的事。
 */
import { buildZip } from '../src/core/zip.js'

const escapePdfText = (s) => s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)')

/**
 * @param {string[][]} pageTexts 每页若干行文本
 * @param {{outline?: {title: string, page: number, children?: unknown[]}[]}} [opts]
 *   outline 给出后会在 Catalog 上挂一棵真实的大纲树，供 pdf_outline 测试。
 * @returns {Buffer} 合法的最小 PDF
 */
export function buildTestPdf(pageTexts, opts = {}) {
  const objects = {}
  const n = pageTexts.length
  const pageObjNums = pageTexts.map((_, i) => 4 + i * 2)

  // ── 大纲树：先递归分配对象号，再回填 /First /Last /Next /Prev /Count ──
  let total = 3 + 2 * n
  const rootNum = opts.outline === undefined ? null : ++total
  const entries = [] // { num, node, parentNum, childNums }
  if (opts.outline !== undefined) {
    const assign = (items, parentNum) => {
      const nums = items.map((node) => {
        const num = ++total
        entries.push({ num, node, parentNum, childNums: [] })
        return num
      })
      items.forEach((node, i) => {
        if (Array.isArray(node.children) && node.children.length > 0) {
          const rec = entries.find((e) => e.num === nums[i])
          rec.childNums = assign(node.children, nums[i])
        }
      })
      return nums
    }
    assign(opts.outline, rootNum)
  }

  objects[1] = '<< /Type /Catalog /Pages 2 0 R'
    + (rootNum === null ? ' >>' : ` /Outlines ${rootNum} 0 R >>`)
  objects[2] = `<< /Type /Pages /Kids [${pageObjNums.map((p) => `${p} 0 R`).join(' ')}] /Count ${n} >>`
  objects[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'

  pageTexts.forEach((lines, i) => {
    const pageNum = 4 + i * 2
    const contentNum = pageNum + 1
    objects[pageNum] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] `
      + `/Resources << /Font << /F1 3 0 R >> >> /Contents ${contentNum} 0 R >>`
    let stream = 'BT /F1 12 Tf 72 720 Td 16 TL\n'
    for (const line of lines) stream += `(${escapePdfText(line)}) Tj T*\n`
    stream += 'ET'
    objects[contentNum] = `<< /Length ${Buffer.byteLength(stream, 'latin1')} >>\nstream\n${stream}\nendstream`
  })

  if (rootNum !== null) {
    const topNums = entries.filter((e) => e.parentNum === rootNum).map((e) => e.num)
    // /Count 是可见后代总数（含自身子孙）
    const countOf = (num) => {
      const rec = entries.find((e) => e.num === num)
      return 1 + rec.childNums.reduce((sum, c) => sum + countOf(c), 0)
    }
    const totalCount = topNums.reduce((sum, num) => sum + countOf(num), 0)
    objects[rootNum] = `<< /Type /Outlines /First ${topNums[0]} 0 R /Last ${topNums[topNums.length - 1]} 0 R `
      + `/Count ${totalCount} >>`

    for (const rec of entries) {
      const siblings = entries.filter((e) => e.parentNum === rec.parentNum).map((e) => e.num)
      const idx = siblings.indexOf(rec.num)
      const pageRef = pageObjNums[(rec.node.page ?? 1) - 1]
      let body = `<< /Title (${escapePdfText(rec.node.title)}) /Parent ${rec.parentNum} 0 R `
        + `/Dest [${pageRef} 0 R /Fit]`
      if (idx > 0) body += ` /Prev ${siblings[idx - 1]} 0 R`
      if (idx < siblings.length - 1) body += ` /Next ${siblings[idx + 1]} 0 R`
      if (rec.childNums.length > 0) {
        body += ` /First ${rec.childNums[0]} 0 R /Last ${rec.childNums[rec.childNums.length - 1]} 0 R`
        body += ` /Count ${rec.childNums.reduce((s, c) => s + countOf(c), 0)}`
      }
      objects[rec.num] = `${body} >>`
    }
  }

  let out = '%PDF-1.4\n'
  const offsets = {}
  for (let i = 1; i <= total; i += 1) {
    offsets[i] = Buffer.byteLength(out, 'latin1')
    out += `${i} 0 obj\n${objects[i]}\nendobj\n`
  }
  const xrefAt = Buffer.byteLength(out, 'latin1')
  out += `xref\n0 ${total + 1}\n0000000000 65535 f \n`
  for (let i = 1; i <= total; i += 1) {
    out += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`
  }
  out += `trailer\n<< /Size ${total + 1} /Root 1 0 R >>\nstartxref\n${xrefAt}\n%%EOF\n`
  return Buffer.from(out, 'latin1')
}

/** 一份三页、带文本层的常用夹具。 */
export function threePagePdf() {
  return buildTestPdf([
    ['Quarterly Report', 'Revenue reached 12 million yuan.', 'Growth was 18 percent.'],
    ['Key findings', 'The conversion funnel is broken.', 'Traffic converts poorly.'],
    ['Appendix', 'Raw numbers are listed below.'],
  ])
}

/**
 * 一份**带真实大纲树**的三页 PDF。
 *
 * 结构（两级，含同级排序）：
 *   Chapter One            → p1
 *   Chapter Two            → p2
 *     └ Section 2.1        → p3
 *
 * 用来覆盖 pdf_outline 真正的提取路径：层级、页码解析、max_depth 过滤、分页。
 * 没有大纲的夹具测不出这些。
 */
export function pdfWithOutline() {
  return buildTestPdf(
    [
      ['Chapter One', 'Introduction text.'],
      ['Chapter Two', 'Main body text.'],
      ['Section 2.1', 'Detail text.'],
    ],
    {
      outline: [
        { title: 'Chapter One', page: 1 },
        {
          title: 'Chapter Two',
          page: 2,
          children: [{ title: 'Section 2.1', page: 3 }],
        },
      ],
    },
  )
}

/**
 * 一份**含表格**的 docx。
 *
 * `createDocument()` 只生成段落，做不出表格，所以这里手写 OOXML。
 * 用来覆盖 `docx_read` 的 `tables` 模式 —— 核心层测过 inTable 标志，
 * 但工具层按它过滤这条路径一直没测。
 *
 * 同时刻意保留 `_rels/.rels` 里 extended-properties / core-properties 排在
 * officeDocument **之前**的真实排布（主文档分片识别曾经在那里踩过坑）。
 */
export function docxWithTable() {
  const doc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>
<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>季度报告</w:t></w:r></w:p>
<w:p><w:r><w:t>普通段落一。</w:t></w:r></w:p>
<w:tbl><w:tr><w:tc><w:p><w:r><w:t>单元格A</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>单元格B</w:t></w:r></w:p></w:tc></w:tr></w:tbl>
<w:p><w:r><w:t>普通段落二。</w:t></w:r></w:p>
<w:tbl><w:tr><w:tc><w:p><w:r><w:t>第二张表</w:t></w:r></w:p></w:tc></w:tr></w:tbl>
<w:sectPr><w:pgSz w:w="11906" w:h="16838"/></w:sectPr>
</w:body></w:document>`

  return buildZip([
    {
      name: '[Content_Types].xml',
      data: '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
        + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
        + '<Default Extension="xml" ContentType="application/xml"/>'
        + '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
    },
    {
      name: '_rels/.rels',
      data: '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
        + '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>'
        + '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>'
        + '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>'
        + '</Relationships>',
    },
    { name: 'word/document.xml', data: doc },
  ])
}
