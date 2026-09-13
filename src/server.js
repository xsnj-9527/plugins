/**
 * MCP Server：把一个 .docx 读写能力暴露给任意 MCP 客户端。
 *
 * 三个工具与 dsh-docx-tool 的同名工具一一对应，但走的是标准 MCP 协议，
 * 因此 Claude Code / Cursor / DeepSeek Harness / 任何 MCP 客户端都能直接挂载，
 * 不必先成为某个特定宿主的插件作者。
 */
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'

import {
  CREATE_DESCRIPTION,
  EDIT_DESCRIPTION,
  READ_DESCRIPTION,
  docxCreate,
  docxEdit,
  docxRead,
} from './tools/docx.js'
import {
  INFO_DESCRIPTION,
  OUTLINE_DESCRIPTION,
  RENDER_DESCRIPTION,
  READ_DESCRIPTION as PDF_READ_DESCRIPTION,
  pdfInfo,
  pdfOutline,
  pdfRead,
  pdfRenderPage,
} from './tools/pdf.js'

export const SERVER_NAME = 'docs-mcp'
export const SERVER_VERSION = '0.1.0'

/**
 * 把 handler 的 { value, text, images? } 或异常统一成 MCP 的 CallToolResult。
 *
 * images 是 MCP 一等公民的图片内容块（base64 + mimeType）：pdf_render_page 靠它
 * 把渲染结果直接送进模型上下文，不需要任何附件总线。
 */
function respond(fn) {
  return async (args) => {
    try {
      const { value, text, images } = await fn(args)
      const content = []
      for (const img of images ?? []) {
        content.push({ type: 'image', data: img.data, mimeType: img.mimeType })
      }
      content.push({ type: 'text', text })
      return { content, structuredContent: value }
    } catch (error) {
      // 工具级失败用 isError 返回,而不是让异常冒到协议层 ——
      // 这样模型能看到「为什么失败」并自行纠正,而不是整轮调用中断。
      return {
        isError: true,
        content: [{ type: 'text', text: String(error?.message ?? error) }],
      }
    }
  }
}

/**
 * @param {{fence: ReturnType<import('./fence.js').makeFence>}} deps
 * @returns {McpServer}
 */
export function createServer({ fence }) {
  const server = new McpServer(
    { name: SERVER_NAME, version: SERVER_VERSION },
    {
      instructions: [
        'Read and edit Microsoft Word (.docx) documents.',
        '',
        'Typical flow: call docx_read to get 1-based paragraph indices, then docx_edit with those',
        'indices. Paragraph text and formatting are preserved byte-for-byte for any part of the',
        'package that an edit does not touch, so opening the result in Word/WPS keeps the layout.',
        '',
        'Set dry_run:true first when an edit matters — it reports what would change without writing.',
      ].join('\n'),
    },
  )

  const operationSchema = z.object({
    op: z.enum([
      'replace_text',
      'replace_paragraph',
      'insert_paragraph_after',
      'delete_paragraph',
      'set_metadata',
    ]).describe('Which edit to perform.'),
    find: z.string().optional().describe('replace_text: text to search for.'),
    replace: z.string().optional().describe('replace_text: replacement text.'),
    all: z.boolean().optional().describe('replace_text: replace every occurrence (default true).'),
    index: z.number().int().optional()
      .describe('Paragraph index (1-based) for paragraph operations; 0 inserts at the start.'),
    text: z.string().optional().describe('Paragraph text for replace_paragraph / insert_paragraph_after.'),
    style: z.string().optional().describe('Style id for insert_paragraph_after, e.g. Heading1.'),
    title: z.string().optional().describe('set_metadata: document title.'),
    subject: z.string().optional().describe('set_metadata: document subject.'),
    creator: z.string().optional().describe('set_metadata: document author.'),
    keywords: z.string().optional().describe('set_metadata: document keywords.'),
    description: z.string().optional().describe('set_metadata: document comments.'),
    lastModifiedBy: z.string().optional().describe('set_metadata: document last modifier.'),
  })

  const paragraphSchema = z.union([
    z.string(),
    z.object({
      text: z.string(),
      style: z.string().optional(),
    }),
  ])

  // ── docx_read ───────────────────────────────────────────────────────────
  server.registerTool('docx_read', {
    title: 'Read a .docx',
    description: READ_DESCRIPTION,
    inputSchema: {
      path: z.string().describe('Path to the .docx file (absolute, or relative to the server root).'),
      mode: z.enum(['text', 'outline', 'tables']).optional()
        .describe('text (default) = all paragraphs; outline = styled paragraphs only; tables = paragraphs inside tables.'),
      from: z.number().int().optional().describe('First paragraph index to return, 1-based (default 1).'),
      to: z.number().int().optional()
        .describe('Last paragraph index to return, inclusive (default: from + number of paragraphs that fit).'),
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, respond((args) => docxRead(args, { fence })))

  // ── docx_edit ───────────────────────────────────────────────────────────
  server.registerTool('docx_edit', {
    title: 'Edit a .docx',
    description: EDIT_DESCRIPTION,
    inputSchema: {
      path: z.string().describe('Path to the .docx to modify.'),
      output_path: z.string().optional().describe('Write the result here instead of modifying path in place.'),
      dry_run: z.boolean().optional().describe('Report what would change without writing anything.'),
      operations: z.array(operationSchema).describe('Edits to apply, in order.'),
    },
    // 原地改写会覆盖原文件,所以如实标出 destructive
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false },
  }, respond((args) => docxEdit(args, { fence })))

  // ── docx_create ─────────────────────────────────────────────────────────
  server.registerTool('docx_create', {
    title: 'Create a .docx',
    description: CREATE_DESCRIPTION,
    inputSchema: {
      path: z.string().describe('Where to create the new .docx.'),
      title: z.string().optional().describe('Document title (stored as document properties).'),
      paragraphs: z.array(paragraphSchema)
        .describe('Paragraphs in order. Either a plain string, or {text, style}.'),
    },
    // 目标已存在时直接报错、绝不覆盖,所以不是 destructive
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  }, respond((args) => docxCreate(args, { fence })))

  // ── pdf_info ────────────────────────────────────────────────────────────
  server.registerTool('pdf_info', {
    title: 'Inspect a PDF',
    description: INFO_DESCRIPTION,
    inputSchema: {
      path: z.string().describe('Path to the PDF (absolute, or relative to the server root).'),
      toc_limit: z.number().int().optional()
        .describe('How many top-level outline entries to include (default 40).'),
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, respond((args) => pdfInfo(args, { fence })))

  // ── pdf_outline ─────────────────────────────────────────────────────────
  server.registerTool('pdf_outline', {
    title: 'Read a PDF outline',
    description: OUTLINE_DESCRIPTION,
    inputSchema: {
      path: z.string().describe('Path to the PDF.'),
      from: z.number().int().optional().describe('First outline entry to return, 1-based (default 1).'),
      to: z.number().int().optional().describe('Last outline entry to return, inclusive.'),
      max_depth: z.number().int().optional()
        .describe('Only include entries at or above this depth (1 = top level only).'),
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, respond((args) => pdfOutline(args, { fence })))

  // ── pdf_read ────────────────────────────────────────────────────────────
  server.registerTool('pdf_read', {
    title: 'Read PDF text',
    description: PDF_READ_DESCRIPTION,
    inputSchema: {
      path: z.string().describe('Path to the PDF.'),
      from: z.number().int().optional().describe('First page to read, 1-based (default 1).'),
      to: z.number().int().optional().describe('Last page to read, inclusive.'),
      mode: z.enum(['paragraphs', 'lines']).optional()
        .describe('paragraphs (default) merges visual lines into paragraphs; lines keeps one entry per visual line (useful for tables).'),
      max_chars: z.number().int().optional().describe('Character budget for this call (default 9000).'),
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, respond((args) => pdfRead(args, { fence })))

  // ── pdf_render_page ─────────────────────────────────────────────────────
  server.registerTool('pdf_render_page', {
    title: 'Render a PDF page as an image',
    description: RENDER_DESCRIPTION,
    inputSchema: {
      path: z.string().describe('Path to the PDF.'),
      page: z.number().int().describe('Page to render, 1-based.'),
      scale: z.number().optional()
        .describe('Zoom factor. Omit for an automatic width that keeps body text legible.'),
      region: z.object({
        x: z.number().describe('Left edge, 0-1.'),
        y: z.number().describe('Top edge, 0-1.'),
        w: z.number().describe('Width, 0-1.'),
        h: z.number().describe('Height, 0-1.'),
      }).optional().describe('Render only part of the page, as fractions from the top-left.'),
      out_path: z.string().optional().describe('Also write the PNG here.'),
    },
    // 只读 PDF，写盘是可选的副作用，所以不标 destructive
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  }, respond((args) => pdfRenderPage(args, { fence })))

  return server
}
