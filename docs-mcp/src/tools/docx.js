/**
 * docx_read / docx_edit / docx_create 的宿主无关实现。
 *
 * 这里的逻辑与 dsh-docx-tool/index.js 的三个工具逐条对应，差别只有一个：
 * 原来走宿主的 ctx.get('fs') / sandboxPolicy / defineTool，现在走 node:fs
 * 加一个命令行驱动的 fence。核心读写一律复用 src/core/，不重新实现。
 *
 * 每个 handler 返回 { value, text }：
 *   value —— 结构化结果，作为 MCP 的 structuredContent 返回
 *   text  —— 渲染给模型看的文本，作为 MCP 的 content[0].text 返回
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync } from 'node:fs'
import { dirname } from 'node:path'

import { createDocument, DocxDocument } from '../core/document.js'
import { writeFileAtomic } from '../core/atomic.js'

/** 单次读取的上限，防止把超大文档灌进上下文。 */
const READ_BYTES_MAX = 64 * 1024 * 1024
/** 一次返回的段落数上限，配合 from/to 分页。 */
const PARAGRAPHS_PER_CALL = 120

export const READ_DESCRIPTION = [
  'Read a Microsoft Word .docx document and return its paragraphs with 1-based indices.',
  '',
  'Use this before docx_edit: the returned paragraph `index` is the address every edit operation uses.',
  'Each paragraph reports its text, its style id (e.g. Heading1), and whether it sits inside a table.',
  'Runs are merged, so text that Word split across formatting runs still reads as one continuous string.',
  '',
  'Modes:',
  '- text (default): every paragraph in document order.',
  '- outline: only styled paragraphs (headings, titles) — use it for a quick structural overview.',
  '- tables: only paragraphs inside table cells.',
  '',
  'Large documents are paged: pass from/to to move through them, and check `truncated` in the result.',
  'This tool only reads. To change the document, follow up with docx_edit.',
].join('\n')

export const EDIT_DESCRIPTION = [
  'Apply edits to a Microsoft Word .docx document and write the result back.',
  '',
  'Call docx_read first to learn paragraph indices. All `index` values refer to the ORIGINAL',
  'document as docx_read reported it — operations are applied together, so earlier operations',
  'never shift the indices of later ones.',
  '',
  'Operations:',
  '- {op:"replace_text", find, replace, all?} — replace text inside a paragraph, matching across',
  '  formatting runs so the surrounding formatting is preserved. Works on the whole document unless',
  '  you set `all:false`, in which case only the first occurrence is replaced. A match spanning a',
  '  tab or line break is refused; use replace_paragraph for those.',
  '- {op:"replace_paragraph", index, text} — replace one paragraph\'s whole text, keeping the',
  '  formatting of its first run.',
  '- {op:"insert_paragraph_after", index, text, style?} — insert a new paragraph after the given',
  '  index; use index 0 to insert at the very start. `style` takes a style id such as Heading1.',
  '- {op:"delete_paragraph", index} — remove a paragraph (inside a table it becomes an empty one,',
  '  because a table cell must keep at least one paragraph).',
  '- {op:"set_metadata", title?, subject?, creator?, keywords?, description?, lastModifiedBy?} —',
  '  update the document properties.',
  '',
  'By default the file is modified in place, and the first in-place edit leaves a one-time backup',
  'next to it as "<name>.orig.docx". Pass output_path to write elsewhere instead, or dry_run:true to',
  'see what would change without writing anything.',
].join('\n')

export const CREATE_DESCRIPTION = [
  'Create a new Microsoft Word .docx document from plain text.',
  '',
  'Each paragraph is either a string, or an object {text, style} where style is a Word style id',
  'such as Heading1, Heading2 or Title. The produced file is a valid OOXML package that opens in',
  'Word, WPS and LibreOffice.',
  '',
  'Fails if the target path already exists — pick another path instead of overwriting by accident.',
].join('\n')

/** 读取 .docx 字节；顺带给出可读的错误。 */
function readDocxBytes(absPath) {
  let info
  try {
    info = statSync(absPath)
  } catch {
    info = undefined
  }
  if (info === undefined) throw new Error(`文件不存在或不可读: ${absPath}`)
  if (!info.isFile()) throw new Error(`不是普通文件: ${absPath}`)
  if (info.size > READ_BYTES_MAX) {
    throw new Error(`文档过大(${info.size} 字节,上限 ${READ_BYTES_MAX})`)
  }
  return readFileSync(absPath)
}

// ── docx_read ─────────────────────────────────────────────────────────────

export function docxRead(args, { fence }) {
  const absPath = fence.resolvePath(args.path)
  const bytes = readDocxBytes(absPath)

  const doc = new DocxDocument(bytes)
  const all = doc.paragraphs()
  const mode = args.mode ?? 'text'
  const filtered = mode === 'outline'
    ? all.filter((p) => p.style !== '')
    : mode === 'tables'
      ? all.filter((p) => p.inTable)
      : all

  const from = Math.max(1, Number.isInteger(args.from) ? args.from : 1)
  const toWanted = Number.isInteger(args.to) ? args.to : from + PARAGRAPHS_PER_CALL - 1
  const slice = filtered.filter((p) => p.index >= from && p.index <= toWanted).slice(0, PARAGRAPHS_PER_CALL)
  const shownTo = slice.length === 0 ? from - 1 : slice[slice.length - 1].index
  const lastInScope = filtered.length === 0 ? 0 : filtered[filtered.length - 1].index

  const value = {
    path: absPath,
    paragraphCount: all.length,
    shownFrom: from,
    shownTo,
    truncated: lastInScope > shownTo,
    paragraphs: slice.map((p) => ({
      index: p.index,
      style: p.style,
      inTable: p.inTable,
      text: p.text,
    })),
  }

  // 关键:模型看到的就是这里返回的内容。只给计数等于什么都没读 ——
  // 段落正文必须逐条列出来,否则这个读工具对模型毫无用处。
  const head = `${value.paragraphCount} paragraph(s) in total; showing ${value.shownFrom}-${value.shownTo}`
    + `${value.truncated ? ` (truncated — continue with from=${value.shownTo + 1})` : ''}.`
  const lines = value.paragraphs.map((p) => {
    const tag = p.style === '' ? '' : ` [${p.style}]`
    const table = p.inTable ? ' (table)' : ''
    return `${String(p.index).padStart(4)}${tag}${table}  ${p.text}`
  })

  return { value, text: [head, '', ...lines].join('\n') }
}

// ── docx_edit ─────────────────────────────────────────────────────────────

const METADATA_FIELDS = ['title', 'subject', 'creator', 'keywords', 'description', 'lastModifiedBy']

export function docxEdit(args, { fence }) {
  const ops = Array.isArray(args.operations) ? args.operations : []
  if (ops.length === 0) throw new Error('operations 不能为空')

  const absPath = fence.resolvePath(args.path)
  const original = readDocxBytes(absPath)
  const doc = new DocxDocument(original)

  const applied = []
  for (const [i, op] of ops.entries()) {
    const at = `operations[${i}] ${String(op?.op)}`
    switch (op?.op) {
      case 'replace_text': {
        if (typeof op.find !== 'string' || op.find.length === 0) throw new Error(`${at}: 缺少 find`)
        const n = doc.replaceText(op.find, op.replace ?? '', op.all !== false)
        applied.push(`${at}: replaced ${n} occurrence(s)`)
        break
      }
      case 'replace_paragraph': {
        if (!Number.isInteger(op.index)) throw new Error(`${at}: 缺少 index`)
        if (typeof op.text !== 'string') throw new Error(`${at}: 缺少 text`)
        doc.replaceParagraph(op.index, op.text)
        applied.push(`${at}: paragraph ${op.index} rewritten`)
        break
      }
      case 'insert_paragraph_after': {
        if (!Number.isInteger(op.index)) throw new Error(`${at}: 缺少 index`)
        if (typeof op.text !== 'string') throw new Error(`${at}: 缺少 text`)
        doc.insertParagraphAfter(op.index, op.text, op.style)
        applied.push(`${at}: inserted after paragraph ${op.index}`)
        break
      }
      case 'delete_paragraph': {
        if (!Number.isInteger(op.index)) throw new Error(`${at}: 缺少 index`)
        doc.deleteParagraph(op.index)
        applied.push(`${at}: paragraph ${op.index} deleted`)
        break
      }
      case 'set_metadata': {
        const fields = {}
        for (const k of METADATA_FIELDS) {
          if (typeof op[k] === 'string') fields[k] = op[k]
        }
        if (Object.keys(fields).length === 0) throw new Error(`${at}: 未给出任何元数据字段`)
        doc.setMetadata(fields)
        applied.push(`${at}: metadata ${Object.keys(fields).join(', ')}`)
        break
      }
      default:
        throw new Error(`${at}: 未知操作`)
    }
  }

  const summary = doc.summary()

  if (args.dry_run === true) {
    const value = {
      path: absPath,
      outputPath: absPath,
      backupPath: '',
      dryRun: true,
      bytesWritten: 0,
      paragraphCount: summary.paragraphCount,
      touchedParts: summary.touchedParts,
      applied,
    }
    return { value, text: renderEditResult(value) }
  }

  const targetPath = typeof args.output_path === 'string' && args.output_path.length > 0
    ? fence.resolvePath(args.output_path)
    : absPath

  fence.assertWritable(targetPath)

  // 原地修改时留一份一次性备份
  let backupPath = ''
  if (targetPath === absPath) {
    const candidate = absPath.replace(/\.docx$/i, '') + '.orig.docx'
    if (!existsSync(candidate)) {
      try {
        copyFileSync(absPath, candidate)
        backupPath = candidate
      } catch {
        /* 备份失败不阻断修改,但在结果里如实报告为空 */
      }
    } else {
      backupPath = candidate
    }
  } else {
    const dir = dirname(targetPath)
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
    fence.assertWritable(dir)
  }

  writeFileAtomic(targetPath, doc.toBuffer())

  const value = {
    path: absPath,
    outputPath: targetPath,
    backupPath,
    dryRun: false,
    bytesWritten: statSync(targetPath).size,
    paragraphCount: summary.paragraphCount,
    touchedParts: summary.touchedParts,
    applied,
  }
  return { value, text: renderEditResult(value) }
}

function renderEditResult(value) {
  return [
    value.dryRun
      ? 'Dry run — nothing was written.'
      : `Updated ${value.outputPath} (${value.bytesWritten} bytes).`,
    value.backupPath === '' ? undefined : `Backup: ${value.backupPath}`,
    `Paragraphs now: ${value.paragraphCount}`,
    `Parts touched: ${value.touchedParts.join(', ')}`,
    ...value.applied.map((a) => `  - ${a}`),
  ].filter((line) => line !== undefined).join('\n')
}

// ── docx_create ───────────────────────────────────────────────────────────

export function docxCreate(args, { fence }) {
  const absPath = fence.resolvePath(args.path)

  if (existsSync(absPath)) {
    throw new Error(`目标已存在,换一个路径或先删除它: ${absPath}`)
  }
  fence.assertWritable(absPath)

  const list = Array.isArray(args.paragraphs) ? args.paragraphs : []
  if (list.length === 0) throw new Error('paragraphs 不能为空')

  const dir = dirname(absPath)
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })

  writeFileAtomic(absPath, createDocument({ title: args.title, paragraphs: list }))

  const value = {
    path: absPath,
    bytesWritten: statSync(absPath).size,
    paragraphCount: list.length,
  }
  return {
    value,
    text: `Created ${value.path} with ${value.paragraphCount} paragraph(s), ${value.bytesWritten} bytes.`,
  }
}

export { PARAGRAPHS_PER_CALL, READ_BYTES_MAX }
