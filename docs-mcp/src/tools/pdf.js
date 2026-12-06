/**
 * pdf_info / pdf_outline / pdf_read / pdf_render_page 的宿主无关实现。
 *
 * 与 docx 那三个工具同一套约定：核心逻辑复用 src/core/，
 * 宿主耦合（原来的 ctx.fs / sandboxPolicy / attachments）换成 node:fs 加 fence。
 *
 * 一处**实质性的简化**：原插件要把渲染出来的图通过宿主的附件总线
 *（ctx.attachments.saveImages）送进模型上下文，还得先校验当前模型是否声明了
 * image 输入模态。MCP 协议本身就有一等公民的图片内容块，
 * 所以这里直接把 PNG 编成 base64 放进 content —— 少一整层适配，
 * 也不再需要「附件不可用时降级落盘」那套兜底。
 */
import { statSync } from 'node:fs'

import { openPdf } from '../core/pdf.js'
import { writeFileAtomic } from '../core/atomic.js'

/** 一次读取的字符预算。 */
const READ_CHARS_BUDGET = 9000
/** 一次最多读多少页。 */
const READ_PAGES_MAX = 12
/** 目录一次最多返回多少条。 */
const OUTLINE_ENTRIES_MAX = 200
/** pdf_info 默认给多少条顶层目录。 */
const TOC_DEFAULT_LIMIT = 40

export const INFO_DESCRIPTION = [
  'Open a PDF and report what it is: page count, document metadata, whether it has a real text',
  'layer, and its table of contents.',
  '',
  'Call this first, before pdf_read or pdf_render_page. It tells you which reading strategy works:',
  '- hasTextLayer true  → pdf_read returns the actual text, page by page.',
  '- scanned true       → the pages are images with no text at all. pdf_read cannot help; use',
  '  pdf_render_page to render pages and read them visually.',
  '',
  'The returned `toc` lists top-level entries with the page each one starts on, so you can jump',
  'straight to the chapter a question is about instead of paging through the document.',
].join('\n')

export const OUTLINE_DESCRIPTION = [
  'Read a PDF\'s table of contents (bookmarks) as a flat list with real page numbers.',
  '',
  'This is the navigation index for reading: each entry has a 1-based `index`, a `depth`',
  '(1 = top level), its `title`, and the 1-based `page` it starts on. Use it to find the section',
  'that covers a topic, then read or render just those pages.',
  '',
  'Not every PDF has a usable outline — a scanned book often does, a print-to-PDF rarely does.',
  'When `total` is 0, fall back to pdf_read or pdf_render_page over page ranges.',
].join('\n')

export const READ_DESCRIPTION = [
  'Read the text of a PDF, page by page, with the page layout reconstructed into paragraphs.',
  '',
  'Returns 1-based page numbers with their text. Headings are marked with a leading "# " so the',
  'structure of the page is visible. Pages are paged: pass from/to to move through the document.',
  '',
  'This only works on PDFs that carry a text layer. If the PDF is a scan (pdf_info reports',
  'scanned: true), there is no text to extract and this tool refuses — render the pages with',
  'pdf_render_page and read them as images instead.',
  '',
  'For a scanned PDF you can still use pdf_outline to learn which page a chapter starts on, then',
  'pass that page to pdf_render_page.',
].join('\n')

export const RENDER_DESCRIPTION = [
  'Render one page of a PDF as an image and return it for you to look at.',
  '',
  'This is how you read a scanned PDF, and how you see anything that plain text cannot carry:',
  'figures, block diagrams, circuit drawings, tables, equations, page layout, handwriting.',
  '',
  'The rendered page is returned as an actual image, so you see exactly what is on it.',
  '',
  'Options:',
  '- `scale` zooms. Omit it and the page is rendered at a width that keeps body text legible.',
  '  Use 2–3 when small text or a dense diagram matters.',
  '- `region` renders only part of the page, as fractions of the page from the top-left, e.g.',
  '  {x:0.5,y:0.1,w:0.5,h:0.3} for the top-right quadrant. Combine with a larger `scale` to zoom',
  '  into one figure or equation. Prefer this over rendering a whole page at a huge scale, which',
  '  wastes the image budget on whitespace.',
  '- `out_path` also writes the PNG to a file, when you need an artifact on disk.',
  '',
  'To read a run of pages, call this once per page. Do not try to read a 400-page book end to',
  'end: use pdf_outline to find the relevant section and render only those pages.',
].join('\n')

/** 打开前的基本检查：存在、是普通文件。 */
function statCheck(absPath) {
  let info
  try {
    info = statSync(absPath)
  } catch {
    throw new Error(`文件不存在或不可读: ${absPath}`)
  }
  if (!info.isFile()) throw new Error(`不是普通文件: ${absPath}`)
}

// ── pdf_info ──────────────────────────────────────────────────────────────

export async function pdfInfo(args, { fence }) {
  const absPath = fence.resolvePath(args.path)
  statCheck(absPath)
  const pdf = await openPdf(absPath)
  const info = await pdf.info()
  const outline = await pdf.outline()
  const top = outline.filter((e) => e.depth === 1)
  const limit = Number.isInteger(args.toc_limit) && args.toc_limit > 0 ? args.toc_limit : TOC_DEFAULT_LIMIT
  const toc = top.slice(0, limit).map((e) => ({
    title: e.title,
    ...(e.page === null ? {} : { page: e.page }),
    depth: e.depth,
  }))

  const value = {
    path: absPath,
    numPages: info.numPages,
    title: info.title,
    author: info.author,
    producer: info.producer,
    creationDate: info.creationDate,
    encrypted: info.encrypted,
    scanned: info.scanned,
    hasTextLayer: info.hasTextLayer,
    outlineCount: outline.length,
    toc,
    tocTruncated: top.length > toc.length,
  }

  // 模型看到的就是这里返回的内容：必须带上真实信息（目录页码、阅读策略），
  // 只给统计数字等于没读。
  const lines = [
    `${value.path}`,
    `${value.numPages} page(s)`
    + `${value.title === '' ? '' : ` — "${value.title}"`}`
    + `${value.author === '' ? '' : ` by ${value.author}`}`,
    `Text layer: ${value.hasTextLayer ? 'yes' : 'NO — this is a scanned document'}`
    + `${value.encrypted ? ' (encrypted)' : ''}`,
    `Outline entries: ${value.outlineCount}`,
  ]
  if (value.scanned) {
    lines.push(
      '',
      'This PDF is a scan: it contains page images and no extractable text.',
      'Read it by rendering pages with pdf_render_page — pdf_read will not work.',
    )
  }
  if (value.toc.length > 0) {
    lines.push('', 'Table of contents (top level):')
    for (const e of value.toc) {
      lines.push(`  ${String(e.page ?? '?').padStart(4)}  ${e.title}`)
    }
    if (value.tocTruncated) lines.push('  … more entries; use pdf_outline for the full list')
  } else {
    lines.push('', 'No outline. Use pdf_read (text layer) or pdf_render_page (scan) to move through it.')
  }
  if (value.producer !== '' || value.creationDate !== '') {
    lines.push('', `Producer: ${value.producer || '(unknown)'}   Created: ${value.creationDate || '(unknown)'}`)
  }

  return { value, text: lines.join('\n') }
}

// ── pdf_outline ───────────────────────────────────────────────────────────

export async function pdfOutline(args, { fence }) {
  const absPath = fence.resolvePath(args.path)
  statCheck(absPath)
  const pdf = await openPdf(absPath)

  let all = (await pdf.outline()).map((e, i) => ({ ...e, index: i + 1 }))
  if (Number.isInteger(args.max_depth) && args.max_depth > 0) {
    all = all.filter((e) => e.depth <= args.max_depth)
  }

  const from = Math.max(1, Number.isInteger(args.from) ? args.from : 1)
  const to = Number.isInteger(args.to) ? args.to : from + OUTLINE_ENTRIES_MAX - 1
  const slice = all.filter((e) => e.index >= from && e.index <= to).slice(0, OUTLINE_ENTRIES_MAX)
  const last = all.length === 0 ? 0 : all[all.length - 1].index
  const shownTo = slice.length === 0 ? from - 1 : slice[slice.length - 1].index

  const value = {
    path: absPath,
    total: all.length,
    shownFrom: from,
    shownTo,
    truncated: last > shownTo,
    entries: slice.map((e) => ({
      index: e.index,
      depth: e.depth,
      title: e.title,
      ...(e.page === null ? {} : { page: e.page }),
    })),
  }

  const head = value.total === 0
    ? 'This PDF has no outline.'
    : `${value.total} outline entr(ies); showing ${value.shownFrom}-${value.shownTo}`
      + `${value.truncated ? ` (truncated — continue with from=${value.shownTo + 1})` : ''}.`
  const lines = [head, '']
  for (const e of value.entries) {
    const indent = '  '.repeat(Math.max(0, e.depth - 1))
    lines.push(`${String(e.index).padStart(4)}  p${String(e.page ?? '?').padStart(4)}  ${indent}${e.title}`)
  }

  return { value, text: lines.join('\n') }
}

// ── pdf_read ──────────────────────────────────────────────────────────────

export async function pdfRead(args, { fence }) {
  const absPath = fence.resolvePath(args.path)
  statCheck(absPath)
  const pdf = await openPdf(absPath)

  // 扫描件直接明确拒绝，并给出正确路径 —— 让它空跑一遍 405 页最浪费上下文
  const scan = await pdf.detectScanned()
  if (scan.scanned) {
    throw new Error(
      `该 PDF 是扫描件,没有文本层(整本 0 字符),pdf_read 取不到任何文字: ${absPath}\n`
      + '请改用 pdf_render_page 逐页渲染成图来阅读;'
      + '可用 pdf_outline 先拿到各章起始页,再只渲染相关页面。',
    )
  }

  const mode = args.mode === 'lines' ? 'lines' : 'paragraphs'
  const budget = Number.isInteger(args.max_chars) && args.max_chars > 0 ? args.max_chars : READ_CHARS_BUDGET
  const from = Math.max(1, Number.isInteger(args.from) ? args.from : 1)
  const toWanted = Number.isInteger(args.to) ? Math.min(args.to, pdf.numPages) : pdf.numPages
  if (from > pdf.numPages) throw new Error(`from=${from} 超出文档范围(共 ${pdf.numPages} 页)`)

  const pages = []
  let used = 0
  let next = from
  for (let n = from; n <= toWanted && pages.length < READ_PAGES_MAX; n += 1) {
    const p = await pdf.pageLines(n)
    const blocks = mode === 'lines'
      ? p.lines.map((l) => ({ heading: l.heading, text: l.text }))
      : p.paragraphs.map((q) => ({ heading: q.heading, text: q.text }))
    const chars = blocks.reduce((sum, b) => sum + b.text.length, 0)
    // 预算已经用完,且至少读过一页 → 停在这里
    if (used > 0 && used + chars > budget) {
      next = n
      break
    }
    pages.push({ page: n, chars, blocks })
    used += chars
    next = n + 1
  }

  const value = {
    path: absPath,
    numPages: pdf.numPages,
    mode,
    shownFrom: from,
    shownTo: pages.length === 0 ? from - 1 : pages[pages.length - 1].page,
    nextFrom: next,
    truncated: next <= pdf.numPages,
    totalChars: used,
    pages,
  }

  // 关键：正文必须逐页列出来。只给「多少页、多少字」等于什么都没读。
  const head = value.truncated
    ? `Pages ${value.shownFrom}-${value.shownTo} of ${value.numPages} (${value.totalChars} chars in this range). Continue with from=${value.nextFrom}.`
    : `Pages ${value.shownFrom}-${value.shownTo} of ${value.numPages} (${value.totalChars} chars).`
  const lines = [head]
  for (const p of value.pages) {
    lines.push('', `=== page ${p.page} ===`)
    if (p.blocks.length === 0) {
      lines.push('(no text on this page — it is probably an image; use pdf_render_page)')
      continue
    }
    for (const b of p.blocks) lines.push(b.heading ? `# ${b.text}` : b.text)
  }

  return { value, text: lines.join('\n') }
}

// ── pdf_render_page ───────────────────────────────────────────────────────

export async function pdfRenderPage(args, { fence }) {
  const absPath = fence.resolvePath(args.path)
  statCheck(absPath)
  const pdf = await openPdf(absPath)

  const page = Number.isInteger(args.page) ? args.page : 0
  if (page < 1 || page > pdf.numPages) {
    throw new Error(`page=${page} 超出文档范围(共 ${pdf.numPages} 页)`)
  }

  const region = args.region === undefined || args.region === null
    ? undefined
    : {
        x: Number(args.region.x ?? 0),
        y: Number(args.region.y ?? 0),
        w: Number(args.region.w ?? 1),
        h: Number(args.region.h ?? 1),
      }

  const rendered = await pdf.renderPage(page, {
    ...(typeof args.scale === 'number' && args.scale > 0 ? { scale: args.scale } : {}),
    ...(region === undefined ? {} : { region }),
  })

  // 空白页是渲染管线最典型的**静默失败**：wasm/字体路径没配对时，
  // pdf.js 不抛错，只是画出一张白纸。检测到就明说，别让模型对着白图猜。
  if (rendered.inkRatio < 0.0005) {
    throw new Error(
      `第 ${page} 页渲染结果是空白(非白像素 ${(rendered.inkRatio * 100).toFixed(3)}%)。`
      + '这通常意味着该页确实是空白页,或该页的图元无法解码。',
    )
  }

  let outPath = ''
  if (typeof args.out_path === 'string' && args.out_path.length > 0) {
    const out = fence.resolvePath(args.out_path)
    fence.assertWritable(out)
    writeFileAtomic(out, rendered.png)
    outPath = out
  }

  const value = {
    path: absPath,
    page,
    numPages: pdf.numPages,
    width: rendered.width,
    height: rendered.height,
    scale: rendered.scale,
    bytes: rendered.png.length,
    outPath,
  }

  const lines = [
    `Page ${page} of ${pdf.numPages} — ${rendered.width}x${rendered.height} px (scale ${rendered.scale.toFixed(2)}).`,
    'The page image is attached above.',
  ]
  if (outPath !== '') lines.push(`Also written to: ${outPath}`)

  return {
    value,
    text: lines.join('\n'),
    // MCP 的一等公民图片内容块：直接进模型上下文，不需要附件总线
    images: [{ data: rendered.png.toString('base64'), mimeType: 'image/png' }],
  }
}

export { READ_CHARS_BUDGET, READ_PAGES_MAX, OUTLINE_ENTRIES_MAX }
