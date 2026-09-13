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

export const SERVER_NAME = 'docx-mcp'
export const SERVER_VERSION = '0.1.0'

/** 把 handler 的 { value, text } 或异常统一成 MCP 的 CallToolResult。 */
function respond(fn) {
  return async (args) => {
    try {
      const { value, text } = await fn(args)
      return {
        content: [{ type: 'text', text }],
        structuredContent: value,
      }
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

  return server
}
