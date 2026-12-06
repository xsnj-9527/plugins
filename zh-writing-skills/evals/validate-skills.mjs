#!/usr/bin/env node
/**
 * 技能格式校验器
 *
 *   node evals/validate-skills.mjs
 *
 * 为什么需要它：各家的技能加载器对 `SKILL.md` 有硬性要求，不满足就**静默忽略**——
 * 没有报错，技能只是不出现。这类失败最难查，所以单独做一道校验。
 *
 * 校验规则（对照 DeepSeek Harness 的 skill-filesystem provider 实现）：
 *   1. 文件必须叫 SKILL.md，放在以技能名命名的目录下
 *   2. 必须有 YAML frontmatter
 *   3. `name` 和 `description` 缺一个就整个技能被丢弃
 *   4. `name` 必须匹配 /^[a-z0-9]+(?:-[a-z0-9]+)*$/（kebab-case）
 *   5. `name` 必须与目录名一致
 *
 * Claude Code 与 Codex 的要求是这几条的子集，通过这里也就通过了它们。
 *
 * 关于 YAML 解析：本脚本为了保持零依赖，只实现 frontmatter 里实际会用到的子集
 * （`key: value` 单行标量，支持引号）。带多行块标量（`|`、`>`）或嵌套结构的
 * frontmatter 会判为「无法确认」，这时用真实运行时的加载器复核。
 */

import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs'
import { basename, join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const SKILLS_DIR = join(HERE, '..', 'skills')

/** 与 skill-filesystem provider 里 SKILL_NAME 正则完全一致。 */
const SKILL_NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

const color = process.stdout.isTTY
const red = s => (color ? `\x1b[31m${s}\x1b[0m` : s)
const green = s => (color ? `\x1b[32m${s}\x1b[0m` : s)
const dim = s => (color ? `\x1b[2m${s}\x1b[0m` : s)

/**
 * 从 Markdown 文本里取出 frontmatter 数据与正文。
 * @param {string} raw
 * @returns {{ data: Record<string, string> | undefined, body: string, reason?: string }}
 */
function parseFrontmatter(raw) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*\r?\n?/.exec(raw)
  if (!m) return { data: undefined, body: raw, reason: '文件开头没有 YAML frontmatter（--- 包裹）' }
  const data = {}
  for (const line of m[1].split('\n')) {
    const trimmed = line.trim()
    if (trimmed === '' || trimmed.startsWith('#')) continue
    // 多行块标量等复杂写法：本子集解析器不处理，明确报出来而不是猜
    if (/^[^\s:]+:\s*[|>]/.test(trimmed)) {
      return { data: undefined, body: raw, reason: `frontmatter 里用了多行块标量（${trimmed.split(':')[0]}），请用真实加载器复核` }
    }
    const kv = /^([A-Za-z0-9_-]+):[ \t]*(.*)$/.exec(trimmed)
    if (!kv) return { data: undefined, body: raw, reason: `frontmatter 第 X 行不是 key: value 形式：${trimmed.slice(0, 40)}` }
    let value = kv[2].trim()
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1)
    }
    data[kv[1]] = value
  }
  return { data, body: raw.slice(m[0].length).trim() }
}

/**
 * 校验一个技能目录。
 * @param {string} dir
 * @returns {string[]} 问题列表，空数组表示通过
 */
function validate(dir) {
  const problems = []
  const expected = basename(dir)
  const file = join(dir, 'SKILL.md')
  if (!existsSync(file)) return [`缺少 SKILL.md`]

  const raw = readFileSync(file, 'utf8')
  const { data, body, reason } = parseFrontmatter(raw)
  if (data === undefined) return [reason ?? 'frontmatter 解析失败']

  if (typeof data.name !== 'string' || data.name === '') problems.push('缺 name（缺了会被静默忽略）')
  if (typeof data.description !== 'string' || data.description === '') problems.push('缺 description（缺了会被静默忽略）')
  if (data.name && !SKILL_NAME.test(data.name)) {
    problems.push(`name "${data.name}" 不是 kebab-case（要匹配 /^[a-z0-9]+(?:-[a-z0-9]+)*$/）`)
  }
  if (data.name && data.name !== expected) {
    problems.push(`name "${data.name}" 与目录名 "${expected}" 不一致`)
  }
  if (body.length < 100) problems.push(`正文只有 ${body.length} 字，太短，多半没写完`)
  if (data.description && data.description.length < 40) {
    problems.push(`description 只有 ${data.description.length} 字，太短——它是路由依据，各家靠它判断何时加载这个技能`)
  }
  return problems
}

const dirs = existsSync(SKILLS_DIR)
  ? readdirSync(SKILLS_DIR).filter(d => statSync(join(SKILLS_DIR, d)).isDirectory()).sort()
  : []

if (dirs.length === 0) {
  console.error(red(`没找到技能目录：${SKILLS_DIR}`))
  process.exit(2)
}

let failed = 0
for (const d of dirs) {
  const problems = validate(join(SKILLS_DIR, d))
  if (problems.length === 0) {
    const { data, body } = parseFrontmatter(readFileSync(join(SKILLS_DIR, d, 'SKILL.md'), 'utf8'))
    console.log(`${green('✓')} ${d}  ${dim(`description ${data.description.length} 字 · 正文 ${body.length} 字`)}`)
  } else {
    console.log(`${red('✗')} ${d}`)
    for (const p of problems) console.log(`    ${red('·')} ${p}`)
    failed += 1
  }
}

console.log()
console.log(failed === 0 ? green(`${dirs.length} 个技能全部通过`) : red(`${failed}/${dirs.length} 个技能不通过`))
process.exit(failed === 0 ? 0 : 1)
