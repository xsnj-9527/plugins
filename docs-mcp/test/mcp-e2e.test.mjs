/**
 * 协议端到端测试。
 *
 * 不用 in-memory transport 走捷径，而是真的 spawn 一个 stdio 子进程，
 * 再用官方 @modelcontextprotocol/sdk 的 Client 去连它 —— 这样验证的是
 * 「任何标准 MCP 客户端都能挂上」这件事本身，而不是本仓库自说自话。
 */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'

import { readZip } from '../src/core/zip.js'
import { threePagePdf } from './fixtures.mjs'

const BIN = join(dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'docs-mcp.js')

let pass = 0
let fail = 0
function check(label, condition, detail) {
  if (condition) { pass += 1; console.log(`  ok   ${label}`) }
  else { fail += 1; console.log(`  FAIL ${label}${detail === undefined ? '' : ` — ${detail}`}`) }
}
function eq(label, actual, expected) {
  check(label, actual === expected, `期望 ${JSON.stringify(expected)}，实际 ${JSON.stringify(actual)}`)
}

/** 起一个连到子进程的客户端，返回 { client, close }。 */
async function withServer(args, fn) {
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [BIN, ...args],
    stderr: 'pipe',
  })
  const client = new Client({ name: 'docs-mcp-e2e', version: '0.1.0' })
  await client.connect(transport)
  try {
    return await fn(client)
  } finally {
    await client.close()
  }
}

const work = mkdtempSync(join(tmpdir(), 'docs-mcp-e2e-'))

try {
  // ── 1. 握手与能力协商 ───────────────────────────────────────────────────
  console.log('\n[1] 握手与能力协商')
  await withServer(['--root', work], async (client) => {
    const version = client.getServerVersion()
    eq('服务器名', version?.name, 'docs-mcp')
    eq('服务器版本', version?.version, '0.1.0')
    check('服务器提供了 tools 能力', client.getServerCapabilities()?.tools !== undefined)
    const instructions = client.getInstructions()
    check('返回了给模型的 instructions', typeof instructions === 'string' && instructions.length > 0)
  })

  // ── 2. tools/list ───────────────────────────────────────────────────────
  console.log('\n[2] tools/list')
  await withServer(['--root', work], async (client) => {
    const { tools } = await client.listTools()
    const names = tools.map((t) => t.name).sort()
    eq('工具集合', names.join(','),
      'docx_create,docx_edit,docx_read,pdf_info,pdf_outline,pdf_read,pdf_render_page')

    const read = tools.find((t) => t.name === 'docx_read')
    check('docx_read 有 description', typeof read.description === 'string' && read.description.length > 50)
    check('docx_read 声明了 readOnlyHint',
      read.annotations?.readOnlyHint === true, JSON.stringify(read.annotations))
    const props = Object.keys(read.inputSchema?.properties ?? {})
    eq('docx_read 参数', props.sort().join(','), 'from,mode,path,to')
    check('path 是必填', (read.inputSchema.required ?? []).includes('path'))

    const edit = tools.find((t) => t.name === 'docx_edit')
    check('docx_edit 如实标注 destructiveHint',
      edit.annotations?.destructiveHint === true, JSON.stringify(edit.annotations))
    check('docx_edit 的 operations 是数组',
      edit.inputSchema.properties.operations?.type === 'array')

    const create = tools.find((t) => t.name === 'docx_create')
    check('docx_create 不标 destructive（已存在时拒绝覆盖）',
      create.annotations?.destructiveHint === false, JSON.stringify(create.annotations))
  })

  // ── 3. 完整读写往返 ─────────────────────────────────────────────────────
  console.log('\n[3] tools/call 完整往返')
  const docPath = join(work, 'report.docx')

  await withServer(['--root', work], async (client) => {
    const created = await client.callTool({
      name: 'docx_create',
      arguments: {
        path: 'report.docx',
        title: '季度报告',
        paragraphs: [
          { text: '季度报告', style: 'Title' },
          '本季度营收 1,200 万元。',
          { text: '关键结论', style: 'Heading1' },
          '同比增长 18%。',
        ],
      },
    })
    check('create 没有报错', created.isError !== true, JSON.stringify(created.content))
    check('create 返回文本', created.content[0].text.includes('report.docx'), created.content[0].text)
    eq('create 段落数', created.structuredContent?.paragraphCount, 4)
    check('文件真的落盘了', existsSync(docPath))

    const read = await client.callTool({ name: 'docx_read', arguments: { path: 'report.docx' } })
    check('read 没有报错', read.isError !== true, JSON.stringify(read.content))
    eq('read 段落总数', read.structuredContent.paragraphCount, 4)
    check('read 文本含正文', read.content[0].text.includes('本季度营收 1,200 万元。'), read.content[0].text)
    check('read 文本带样式标记', read.content[0].text.includes('[Heading1]'), read.content[0].text)

    const outline = await client.callTool({
      name: 'docx_read', arguments: { path: 'report.docx', mode: 'outline' },
    })
    eq('outline 只返回带样式的段', outline.structuredContent.paragraphs.length, 2)

    const edited = await client.callTool({
      name: 'docx_edit',
      arguments: {
        path: 'report.docx',
        operations: [
          { op: 'replace_text', find: '1,200 万元', replace: '1,500 万元' },
          { op: 'set_metadata', title: '季度报告（修订）' },
        ],
      },
    })
    check('edit 没有报错', edited.isError !== true, JSON.stringify(edited.content))
    eq('edit 应用了两个操作', edited.structuredContent.applied.length, 2)
    check('edit 报告了备份路径', edited.structuredContent.backupPath.endsWith('.orig.docx'),
      edited.structuredContent.backupPath)

    const reread = await client.callTool({ name: 'docx_read', arguments: { path: 'report.docx' } })
    check('改动已生效', reread.content[0].text.includes('1,500 万元'), reread.content[0].text)
    check('旧值已不存在', !reread.content[0].text.includes('1,200 万元'))

    const backup = await client.callTool({ name: 'docx_read', arguments: { path: 'report.orig.docx' } })
    check('备份保留的是旧内容', backup.content[0].text.includes('1,200 万元'))

    // dry_run 不得写盘
    const before = readZip(readFileSync(docPath))
    const dry = await client.callTool({
      name: 'docx_edit',
      arguments: {
        path: 'report.docx',
        dry_run: true,
        operations: [{ op: 'replace_text', find: '1,500 万元', replace: '不该出现' }],
      },
    })
    check('dry_run 明确标注', dry.content[0].text.startsWith('Dry run'), dry.content[0].text)
    eq('dry_run 字节数为 0', dry.structuredContent.bytesWritten, 0)
    const after = readZip(readFileSync(docPath))
    let changed = 0
    for (const e of before.entries) {
      const a = after.byName.get(e.name)
      if (a === undefined || Buffer.compare(e.raw, a.raw) !== 0) changed += 1
    }
    eq('dry_run 后磁盘上一个分片都没变', changed, 0)
  })

  // ── 4. 错误处理走 isError 而不是断连 ────────────────────────────────────
  console.log('\n[4] 错误处理')
  await withServer(['--root', work], async (client) => {
    const missing = await client.callTool({ name: 'docx_read', arguments: { path: '不存在.docx' } })
    eq('读不存在的文件 isError', missing.isError, true)
    check('错误信息可读', missing.content[0].text.includes('文件不存在'), missing.content[0].text)

    const badOp = await client.callTool({
      name: 'docx_edit',
      arguments: { path: 'report.docx', operations: [{ op: '瞎写的操作' }] },
    })
    eq('非法操作 isError', badOp.isError, true)
    check('指出是哪个操作出的问题', badOp.content[0].text.includes('operations[0]'), badOp.content[0].text)

    const dup = await client.callTool({
      name: 'docx_create', arguments: { path: 'report.docx', paragraphs: ['x'] },
    })
    eq('重复创建 isError', dup.isError, true)
    check('提示已存在', dup.content[0].text.includes('已存在'), dup.content[0].text)

    // 关键：前面这些失败之后，连接仍然可用
    const stillAlive = await client.callTool({ name: 'docx_read', arguments: { path: 'report.docx' } })
    eq('报错后连接仍可用', stillAlive.isError, undefined)
    eq('后续调用结果正常', stillAlive.structuredContent.paragraphCount, 4)
  })

  // ── 5. 写入围栏经协议生效 ───────────────────────────────────────────────
  console.log('\n[5] 写入围栏（--allow-write）')
  const outside = join(tmpdir(), `docs-mcp-outside-${process.pid}.docx`)
  await withServer(['--root', work, '--allow-write', work], async (client) => {
    const inside = await client.callTool({
      name: 'docx_create', arguments: { path: 'guarded.docx', paragraphs: ['ok'] },
    })
    check('范围内可写', inside.isError !== true, JSON.stringify(inside.content))

    const blocked = await client.callTool({
      name: 'docx_create', arguments: { path: outside, paragraphs: ['x'] },
    })
    eq('范围外被拒绝', blocked.isError, true)
    check('提示了允许的根', blocked.content[0].text.includes('不在允许写入的范围内'), blocked.content[0].text)
    check('被拒绝后没有留下文件', !existsSync(outside))
  })

  // ── 6. pdf 能力经协议可用 ───────────────────────────────────────────────
  console.log('\n[6] pdf 工具经协议调用')
  {
    const pdfPath = join(work, 'protocol.pdf')
    writeFileSync(pdfPath, threePagePdf())

    const info = await withServer(['--root', work], async (client) =>
      client.callTool({ name: 'pdf_info', arguments: { path: 'protocol.pdf' } }))
    check('pdf_info 没有报错', info.isError !== true, JSON.stringify(info.content))
    eq('页数', info.structuredContent.numPages, 3)
    eq('有文本层', info.structuredContent.hasTextLayer, true)

    const read = await withServer(['--root', work], async (client) =>
      client.callTool({ name: 'pdf_read', arguments: { path: 'protocol.pdf', from: 1, to: 1 } }))
    check('pdf_read 没有报错', read.isError !== true, JSON.stringify(read.content))
    check('读到正文', read.content[0].text.includes('Quarterly Report'), read.content[0].text)

    const outline = await withServer(['--root', work], async (client) =>
      client.callTool({ name: 'pdf_outline', arguments: { path: 'protocol.pdf' } }))
    check('pdf_outline 没有报错', outline.isError !== true)
    eq('无大纲时 total 为 0', outline.structuredContent.total, 0)

    const rendered = await withServer(['--root', work], async (client) =>
      client.callTool({ name: 'pdf_render_page', arguments: { path: 'protocol.pdf', page: 1 } }))
    check('pdf_render_page 没有报错', rendered.isError !== true, JSON.stringify(rendered.content))
    const imageBlock = rendered.content.find((c) => c.type === 'image')
    check('返回了 MCP 图片内容块', imageBlock !== undefined,
      JSON.stringify(rendered.content.map((c) => c.type)))
    eq('图片 MIME', imageBlock?.mimeType, 'image/png')
    const png = Buffer.from(imageBlock?.data ?? '', 'base64')
    check('base64 解出来是 PNG',
      png[0] === 0x89 && png.subarray(1, 4).toString('latin1') === 'PNG')
    check('图片之后还有文字说明',
      rendered.content.at(-1)?.type === 'text' && rendered.content.at(-1).text.includes('Page 1 of 3'))

    const bad = await withServer(['--root', work], async (client) =>
      client.callTool({ name: 'pdf_render_page', arguments: { path: 'protocol.pdf', page: 999 } }))
    eq('越界页码 isError', bad.isError, true)

    // 报错之后连接仍然可用
    const stillOk = await withServer(['--root', work], async (client) =>
      client.callTool({ name: 'pdf_info', arguments: { path: 'protocol.pdf' } }))
    eq('pdf 报错后仍可继续调用', stillOk.isError, undefined)
  }

  // ── 7. CLI 行为 ─────────────────────────────────────────────────────────
  console.log('\n[7] CLI 行为')
  eq('--version 输出', execFileSync(process.execPath, [BIN, '--version'], { encoding: 'utf8' }).trim(), '0.1.0')
  const help = execFileSync(process.execPath, [BIN, '--help'], { encoding: 'utf8' })
  check('--help 列出选项', help.includes('--allow-write') && help.includes('--root'), help)
  let badArg = ''
  try {
    execFileSync(process.execPath, [BIN, '--nope'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
  } catch (error) {
    badArg = `${error.status}:${error.stderr}`
  }
  check('未知参数以退出码 2 结束并给出用法', badArg.startsWith('2:') && badArg.includes('Usage'), badArg)
} finally {
  rmSync(work, { recursive: true, force: true })
}

console.log(`\n${'='.repeat(52)}`)
console.log(`MCP 协议端到端:通过 ${pass} 项,失败 ${fail} 项`)
console.log('='.repeat(52))
process.exit(fail === 0 ? 0 : 1)
