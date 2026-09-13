/**
 * 测试夹具：自造 PDF。
 *
 * 不依赖任何第三方写库，也不用外部样例文件 —— 整个测试套件自包含。
 * PDF 1.4 的最小结构（Catalog / Pages / Font / Page / 内容流）+ 一张正确的
 * xref 表就够了。ASCII 文本用 Helvetica，不需要嵌入字体。
 *
 * ⚠️ 夹具文本只能是 ASCII：要放中文得嵌入 CID 字体，超出夹具该干的事。
 */
const escapePdfText = (s) => s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)')

/**
 * @param {string[][]} pageTexts 每页若干行文本
 * @returns {Buffer} 合法的最小 PDF
 */
export function buildTestPdf(pageTexts) {
  const objects = {}
  const n = pageTexts.length
  const pageObjNums = pageTexts.map((_, i) => 4 + i * 2)
  objects[1] = '<< /Type /Catalog /Pages 2 0 R >>'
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

  const total = 3 + 2 * n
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
