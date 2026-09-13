#!/usr/bin/env node
/**
 * 中文 AI 味检查器 + 评测集跑分器
 *
 * 两种用法：
 *
 *   node evals/check.mjs                      跑评测集（回归测试，CI 用）
 *   node evals/check.mjs --file README.md     检查任意文件
 *   node evals/check.mjs --text "一段中文"     检查一段文本
 *   node evals/check.mjs --json               JSON 输出（给别的工具吃）
 *
 * 检查前会剥掉代码块、行内代码、引用块和显式忽略区，只对**你自己写的散文**计分。
 * 引用块里的日志、报错、别人的结论、改前对照样本不该算在你头上。
 * 要连引用块一起查，加 --include-quotes。
 *
 * 评测集里每一组案例同时检验两件事：
 *   1. 改写是否干净——after 不允许命中任何 high 级特征
 *   2. 检测器是否有效——before 必须被 must_remove 列出的模式命中（正样本控制）
 *   3. 信息是否保留——must_keep 里的正则必须在 after 里仍然能匹配到
 *
 * 第 2 条是关键：没有它，一组「检测器全漏报」的案例会伪装成全绿。
 */

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join, resolve } from 'node:path'
import { scan, verdictFor, SEVERITY_WEIGHT } from './patterns.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const CASES_PATH = join(HERE, 'cases.jsonl')

const argv = process.argv.slice(2)
const flag = name => argv.includes(name)
const valueOf = name => {
  const i = argv.indexOf(name)
  return i >= 0 ? argv[i + 1] : undefined
}

const useJson = flag('--json')
const color = process.stdout.isTTY && !useJson
const c = {
  red: s => (color ? `\x1b[31m${s}\x1b[0m` : s),
  green: s => (color ? `\x1b[32m${s}\x1b[0m` : s),
  yellow: s => (color ? `\x1b[33m${s}\x1b[0m` : s),
  dim: s => (color ? `\x1b[2m${s}\x1b[0m` : s),
  bold: s => (color ? `\x1b[1m${s}\x1b[0m` : s),
}

// ---------------------------------------------------------------- 单文本检查

/**
 * 检查一段文本，打印结果并返回退出码。
 * @param {string} text
 * @param {string} source
 * @param {{ includeQuotes?: boolean }} [options]
 * @returns {number}
 */
function lint(text, source, options = {}) {
  const result = scan(text, options)
  const { verdict, level } = verdictFor(result.per1000)
  if (useJson) {
    console.log(JSON.stringify({ source, chars: result.chars, ...result, verdict, level }, null, 2))
    return 0
  }
  console.log(c.bold(`\n检查：${source}`))
  console.log(c.dim(`${result.chars} 字 · 命中 ${result.hits.length} 类 · 得分 ${result.score.toFixed(1)} · 每千字 ${result.per1000.toFixed(2)}`))
  const tone = level === 'clean' ? c.green : level === 'mild' ? c.dim : level === 'heavy' ? c.yellow : c.red
  console.log(tone(`判断：${verdict}\n`))
  if (result.hits.length === 0) return 0
  for (const h of result.hits.sort((a, b) => SEVERITY_WEIGHT[b.severity] - SEVERITY_WEIGHT[a.severity] * 1)) {
    const tag = h.severity === 'high' ? c.red('[高]') : h.severity === 'medium' ? c.yellow('[中]') : c.dim('[低]')
    console.log(`  ${tag} ${h.label} ×${h.count}`)
    console.log(`      ${c.dim('改法：')}${h.advice}`)
    console.log(`      ${c.dim('边界：')}${h.boundary}`)
  }
  console.log()
  return 0
}

// ---------------------------------------------------------------- 评测集

/**
 * 读取并解析 JSONL 评测集。
 * @returns {Array<Record<string, any>>}
 */
function loadCases() {
  const raw = readFileSync(CASES_PATH, 'utf8')
  return raw
    .split('\n')
    .map((line, i) => ({ line, n: i + 1 }))
    .filter(({ line }) => line.trim() !== '' && !line.trimStart().startsWith('//'))
    .map(({ line, n }) => {
      try {
        return { ...JSON.parse(line), __line: n }
      } catch (error) {
        console.error(c.red(`cases.jsonl 第 ${n} 行不是合法 JSON：${error.message}`))
        process.exit(2)
      }
    })
}

/** 命中集合 → id 数组 */
const idsOf = hits => new Set(hits.map(h => h.id))

/**
 * 跑一组案例。
 * @param {Array<Record<string, any>>} cases
 * @returns {number} 退出码
 */
function runEval(cases) {
  const failures = []
  /** @type {Map<string, number>} */
  const coverage = new Map()
  /** @type {Array<{ id: string, score: number, per1000: number, before: number }>} */
  const metrics = []

  for (const kase of cases) {
    const problems = []
    const beforeScan = scan(kase.before ?? '')
    const afterScan = scan(kase.after ?? '')
    const beforeIds = idsOf(beforeScan.hits)
    const afterIds = idsOf(afterScan.hits)

    // 1) 正样本控制：before 必须被判出来
    const expected = kase.must_remove ?? []
    const caught = expected.filter(id => beforeIds.has(id))
    if (expected.length > 0 && caught.length === 0) {
      problems.push(
        `检测器漏报：before 里 ${expected.join(' / ')} 一条都没命中。` +
        `（before 实际命中：${beforeIds.size > 0 ? [...beforeIds].join(' / ') : '无'}）`,
      )
    }
    for (const id of caught) {
      coverage.set(id, (coverage.get(id) ?? 0) + 1)
    }

    // 2) 改写后必须干净
    if (kase.after !== undefined && kase.after !== '') {
      const leftover = expected.filter(id => afterIds.has(id))
      if (leftover.length > 0) {
        problems.push(`改写后仍命中：${leftover.join(' / ')}`)
      }
      const allow = new Set(kase.allow ?? [])
      const highLeft = afterScan.hits.filter(h => h.severity === 'high' && !allow.has(h.id))
      if (highLeft.length > 0) {
        problems.push(
          `改写后仍命中 high 级特征（未在 allow 里声明）：` +
          highLeft.map(h => `${h.label}×${h.count}`).join(' / '),
        )
      }
    }

    // 3) 信息保留
    for (const keep of kase.must_keep ?? []) {
      if (!new RegExp(keep).test(kase.after ?? '')) {
        problems.push(`改写丢失信息：/ ${keep} / 在 after 里匹配不到`)
      }
    }

    metrics.push({
      id: kase.id,
      score: afterScan.score,
      per1000: afterScan.per1000,
      before: beforeScan.score,
    })
    if (problems.length > 0) {
      failures.push({ id: kase.id, category: kase.category, scene: kase.scene, problems })
    }
  }

  // ---- 输出
  if (useJson) {
    console.log(JSON.stringify({
      total: cases.length,
      passed: cases.length - failures.length,
      failed: failures.length,
      failures,
      coverage: Object.fromEntries([...coverage.entries()].sort((a, b) => b[1] - a[1])),
      metrics,
    }, null, 2))
    return failures.length === 0 ? 0 : 1
  }

  console.log(c.bold(`\n中文 AI 味评测集 · ${cases.length} 组案例\n`))
  for (const f of failures) {
    console.log(`${c.red('✗')} ${c.bold(f.id)} ${c.dim(`[${f.category} · ${f.scene}]`)}`)
    for (const p of f.problems) console.log(`    ${c.red('·')} ${p}`)
  }
  if (failures.length > 0) console.log()

  console.log(c.dim('—'.repeat(60)))
  const passed = cases.length - failures.length
  const tone = failures.length === 0 ? c.green : c.red
  console.log(tone(`结果：${passed}/${cases.length} 通过`))

  // 改写前后的平均分对比，这是「改写确实有效」的证据
  const withAfter = metrics.filter(m => m.before > 0)
  if (withAfter.length > 0) {
    const avg = arr => arr.reduce((a, b) => a + b, 0) / arr.length
    const avgBefore = avg(withAfter.map(m => m.before))
    const avgAfter = avg(withAfter.map(m => m.score))
    const drop = avgBefore > 0 ? ((1 - avgAfter / avgBefore) * 100).toFixed(1) : '0'
    console.log(c.dim(`改写前后平均得分：${avgBefore.toFixed(1)} → ${avgAfter.toFixed(1)}（降 ${drop}%）`))
  }

  if (coverage.size > 0) {
    console.log(c.dim('\n特征检出覆盖（哪个模式在真正干活）：'))
    const sorted = [...coverage.entries()].sort((a, b) => b[1] - a[1])
    for (const [id, n] of sorted) {
      console.log(c.dim(`  ${String(n).padStart(2)} 组  ${id}`))
    }
    const dead = cases
      .flatMap(k => k.must_remove ?? [])
      .filter(id => !coverage.has(id))
    if (dead.length > 0) {
      console.log(c.yellow(`\n  从未被任何案例验证过的模式：${[...new Set(dead)].join(' / ')}`))
    }
  }
  console.log()
  return failures.length === 0 ? 0 : 1
}

// ---------------------------------------------------------------- 入口

const fileArg = valueOf('--file')
const textArg = valueOf('--text')
const scanOptions = { includeQuotes: flag('--include-quotes') }

if (fileArg !== undefined) {
  process.exit(lint(readFileSync(resolve(fileArg), 'utf8'), fileArg, scanOptions))
} else if (textArg !== undefined) {
  process.exit(lint(textArg, '(命令行传入)', scanOptions))
} else {
  process.exit(runEval(loadCases()))
}
