#!/usr/bin/env node
/**
 * stdio 入口：MCP 客户端通过管道启动本进程。
 *
 * 注意：stdio 传输下 stdout 是协议通道，任何非 JSON-RPC 的输出都会让客户端解析失败。
 * 所以本文件的诊断信息一律写 stderr。
 */
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'

import { makeFence } from '../src/fence.js'
import { SERVER_NAME, SERVER_VERSION, createServer } from '../src/server.js'

const USAGE = `${SERVER_NAME} ${SERVER_VERSION} — MCP server for reading and editing .docx

Usage: docx-mcp [options]

Options:
  --root <dir>          Resolve relative paths against this directory (default: cwd)
  --allow-write <dir>   Restrict writes to this directory. Repeatable.
                        When omitted, no extra restriction is applied.
  -h, --help            Show this help
  -v, --version         Show version
`

function parseArgs(argv) {
  const opts = { root: undefined, allowWrite: [] }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    const need = (name) => {
      const value = argv[i + 1]
      if (value === undefined || value.startsWith('--')) {
        throw new Error(`${name} 需要一个参数`)
      }
      i += 1
      return value
    }
    switch (arg) {
      case '--root': opts.root = need('--root'); break
      case '--allow-write': opts.allowWrite.push(need('--allow-write')); break
      case '-h': case '--help': return { help: true }
      case '-v': case '--version': return { version: true }
      default:
        throw new Error(`未知参数: ${arg}`)
    }
  }
  return opts
}

async function main() {
  let opts
  try {
    opts = parseArgs(process.argv.slice(2))
  } catch (error) {
    process.stderr.write(`${error.message}\n\n${USAGE}`)
    process.exit(2)
  }

  if (opts.help) {
    process.stdout.write(USAGE)
    return
  }
  if (opts.version) {
    process.stdout.write(`${SERVER_VERSION}\n`)
    return
  }

  const fence = makeFence({ root: opts.root, allowWrite: opts.allowWrite })
  process.stderr.write(
    `[${SERVER_NAME}] root=${fence.root} `
    + `writeRestriction=${opts.allowWrite.length === 0 ? '(none)' : opts.allowWrite.join(', ')}\n`,
  )

  const server = createServer({ fence })
  await server.connect(new StdioServerTransport())
  process.stderr.write(`[${SERVER_NAME}] ready on stdio\n`)
}

main().catch((error) => {
  process.stderr.write(`[${SERVER_NAME}] fatal: ${error?.stack ?? error}\n`)
  process.exit(1)
})
