#!/usr/bin/env node
/**
 * 本仓库的自检
 *
 *   node evals/self-lint.mjs
 *
 * 拿自己的检查器检查自己的文档。这是最有说服力的一次校准，
 * 也是最容易翻车的一次——文档里到处是为了讲解而引用的反面例子。
 *
 * 检查前会剥掉代码块、行内代码和引用块（见 patterns.mjs 的 toProse）。
 * 下面这份「不计分清单」是例外情况，每一条都要写清理由。
 */

import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, dirname, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { scan, verdictFor } from './patterns.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = join(HERE, '..')

/**
 * 按构造就充满 AI 味示例、因此不参与计分的文件。
 * 这些文件是**特征表的规格说明和它的样例库**，它们必须包含反面例子才能工作。
 * 例如 `reference/` 里逐条列出 `值得注意的是`、`综上所述`，
 * `cases/` 里整篇都是「改前」样本。
 */
const SPEC_FILES = ['reference/', 'cases/']

const color = process.stdout.isTTY
const red = s => (color ? `\x1b[31m${s}\x1b[0m` : s)
const green = s => (color ? `\x1b[32m${s}\x1b[0m` : s)
const yellow = s => (color ? `\x1b[33m${s}\x1b[0m` : s)
const dim = s => (color ? `\x1b[2m${s}\x1b[0m` : s)

/** 递归收集所有 .md 文件。 */
function collect(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    if (entry === 'node_modules' || entry === '.git') continue
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) collect(full, out)
    else if (entry.endsWith('.md')) out.push(full)
  }
  return out
}

const files = collect(ROOT).sort()
let worst = 0
let checked = 0

console.log()
for (const file of files) {
  const rel = relative(ROOT, file)
  const skipped = SPEC_FILES.some(p => rel.startsWith(p))
  const result = scan(readFileSync(file, 'utf8'))
  const { verdict, level } = verdictFor(result.per1000)
  const score = `${result.per1000.toFixed(2)}`.padStart(6)
  const tone = skipped ? dim
    : level === 'clean' ? green
      : level === 'mild' ? dim
        : level === 'heavy' ? yellow : red
  const tag = skipped ? dim('  [规格文件，不计分]') : ''
  console.log(`${tone(score + '/千字')}  ${rel.padEnd(42)} ${tone(verdict)}${tag}`)
  if (!skipped) {
    checked += 1
    if (result.per1000 > worst) worst = result.per1000
  }
}

console.log()
console.log(dim(`参与计分 ${checked} 个文件，最高 ${worst.toFixed(2)}/千字`))

// 阈值定在 3.0：低于它属于「轻微」，是正常行文的正常波动。
const LIMIT = 3.0
if (worst > LIMIT) {
  console.log(red(`\n✗ 有文件超过 ${LIMIT}/千字，去看上面的行`))
  process.exit(1)
}
console.log(green(`✓ 都在 ${LIMIT}/千字以内`))
