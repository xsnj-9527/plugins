/** Query engine, CSV parser, read-only SQL, and sourced-story lint. */
import assert from 'node:assert/strict'
import { mkdtemp, writeFile, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { parseCsv, assertReadOnlySql, querySqlite } from '../lib/sources.js'
import { runTabularQuery } from '../lib/query.js'
import { renderStory } from '../lib/story.js'
import { displayValue } from '../lib/model.js'

let passed = 0
function check(label, condition) {
  assert.ok(condition, label)
  passed += 1
  console.log(`ok ${passed} - ${label}`)
}

const parsed = parseCsv('region,amount\n华东,100\n华北,40\n华东,20\n')
check('csv parses headers and numeric cells', parsed.columns[0] === 'region' && parsed.records[0].amount === 100 && parsed.records.length === 3)

const quoted = parseCsv('name,note\n"hello, world","he said ""hi"""\n')
check('csv keeps quoted commas and escaped quotes', quoted.records[0].name === 'hello, world' && quoted.records[0].note === 'he said "hi"')

const summed = runTabularQuery(parsed.records, {
  aggregations: [{ field: 'amount', op: 'sum', as: 'total' }],
  groupBy: ['region'],
  orderBy: { field: 'total', dir: 'desc' },
})
check('groupBy sum', summed.rows[0].region === '华东' && summed.rows[0].total === 120 && summed.rows[1].total === 40)

const averages = runTabularQuery(parsed.records, {
  aggregations: [{ field: 'amount', op: 'avg', as: 'avg' }, { field: 'amount', op: 'count', as: 'n' }],
  filters: [{ field: 'region', op: 'eq', value: '华东' }],
})
check('filter + avg/count', averages.rows[0].avg === 60 && averages.rows[0].n === 2)

const onlyMin = runTabularQuery(parsed.records, { aggregations: [{ field: 'amount', op: 'min', as: 'lo' }, { field: 'amount', op: 'max', as: 'hi' }] })
check('min/max without groupBy', onlyMin.rows[0].lo === 20 && onlyMin.rows[0].hi === 100)

check('readonly sql accepts SELECT', assertReadOnlySql('  SELECT amount FROM sales WHERE amount > 1 ') === 'SELECT amount FROM sales WHERE amount > 1')
check('readonly sql accepts WITH', /^with/i.test(assertReadOnlySql('WITH t AS (SELECT 1 AS x) SELECT * FROM t')))

for (const sql of [
  'INSERT INTO sales VALUES (1)',
  'UPDATE sales SET amount = 0',
  'DELETE FROM sales',
  'DROP TABLE sales',
  'SELECT 1; SELECT 2',
  'ATTACH DATABASE "x.db" AS other',
  'PRAGMA journal_mode',
]) {
  let rejected = false
  try {
    assertReadOnlySql(sql)
  } catch {
    rejected = true
  }
  check(`rejects write/admin SQL: ${sql.split(' ')[0]}`, rejected)
}

const tmp = await mkdtemp(path.join(os.tmpdir(), 'dsh-data-sql-'))
try {
  const { DatabaseSync } = await import('node:sqlite')
  const dbPath = path.join(tmp, 'sales.db')
  const writable = new DatabaseSync(dbPath)
  writable.exec('CREATE TABLE sales (region TEXT, amount REAL)')
  writable.exec("INSERT INTO sales VALUES ('华东', 50), ('华北', 10)")
  writable.close()
  const result = await querySqlite(dbPath, 'SELECT region, amount FROM sales ORDER BY amount DESC', 10)
  check('sqlite select returns rows', result.records[0].region === '华东' && result.records[0].amount === 50)
  let blocked = false
  try {
    await querySqlite(dbPath, "INSERT INTO sales VALUES ('华南', 1)")
  } catch {
    blocked = true
  }
  check('sqlite runner rejects INSERT', blocked)
} finally {
  await rm(tmp, { recursive: true, force: true })
}

const query = {
  id: 'qry-1',
  rows: [{ total: 111900 }],
  primaryField: 'total',
  columns: ['total'],
}
const metric = { id: 'met-1', queryId: 'qry-1', format: 'currency', certified: true }
const story = renderStory('本月销售额为 {{metric:met-1|currency}}，华东占 {{query:qry-1.total}}。', {
  results: { 'qry-1': query },
  metrics: { 'met-1': metric },
})
check('story substitutes metric and query tokens', story.text.includes('¥') && story.text.includes('111,900.00') && story.citations.length === 2)
check('story has no unbacked flags when all numbers are tokens', story.flags.length === 0)
check('currency display', displayValue(111900, 'currency').includes('111,900'))

let rejected = false
try {
  renderStory('销售额其实是 99999 元', { results: { 'qry-1': query }, metrics: {} }, { strict: true })
} catch (error) {
  rejected = /99999/.test(error.message)
}
check('strict story rejects a bare number', rejected)

const flagged = renderStory('销售额其实是 99999 元，对照 {{query:qry-1.total}}', { results: { 'qry-1': query }, metrics: {} }, { strict: false })
check('non-strict story flags leftover numbers', flagged.flags.some((item) => item.number.includes('99999')))

const yearOk = renderStory('2026 年合计 {{query:qry-1.total}}', { results: { 'qry-1': query }, metrics: {} }, { strict: true })
check('four-digit years are allowed in story text', yearOk.flags.length === 0)

console.log(`\n${passed} checks passed.`)
