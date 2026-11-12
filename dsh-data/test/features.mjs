/**
 * v0.2 features: query text behind every number, live certification state,
 * metric edits withdrawing certification, themes, refresh interval, scrolling story export.
 * Run: node test/features.mjs
 */
import assert from 'node:assert/strict'
import { copyFile, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { DataStore, dueForRefresh } from '../lib/store.js'
import { registerTools } from '../lib/tools.js'
import { describeSpec } from '../lib/model.js'
import { createStateHandler, STATE_PREFIX } from '../index.js'

const sample = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'examples', 'sample-sales.csv')
const root = await mkdtemp(path.join(os.tmpdir(), 'dsh-data-feat-'))
const csvPath = path.join(root, 'sales.csv')
await copyFile(sample, csvPath)
const signal = new AbortController().signal
let passed = 0
const check = (label, ok) => {
  assert.ok(ok, label)
  passed += 1
  console.log(`ok ${passed} - ${label}`)
}

try {
  const tools = new Map()
  const store = new DataStore(root)
  registerTools({ tools: { register(d) { tools.set(d.name, d) } }, get() {}, logger: { warn() {} } }, store)
  const call = (name, args) => tools.get(name).execute(args, { signal })

  check('describeSpec renders SQL-like text', describeSpec({ aggregations: [{ op: 'sum', field: 'amount', as: 'total' }], groupBy: ['region'], orderBy: { field: 'total', dir: 'desc' }, limit: 3 }, 'src-1').includes('SELECT region, SUM(amount) AS total'))

  const source = await call('data_source_add', { type: 'csv', title: '销售', path: csvPath })
  const sourceId = source.sourceId
  const byRegion = { aggregations: [{ op: 'sum', field: 'amount', as: 'total' }], groupBy: ['region'] }
  const total = await call('data_metric_define', { name: '总收入', sourceId, query: { aggregations: [{ op: 'sum', field: 'amount', as: 'total' }] } })
  await call('data_metric_certify', { metricId: total.metricId, certifier: '数据组' })

  const dash0 = await call('data_dashboard_create', { title: '销售看板', theme: 'dark', refreshMinutes: 30, kpis: [{ title: '总收入', metricId: total.metricId }], charts: [{ type: 'bar', title: '各区域收入', sourceId, query: byRegion, x: 'region', y: 'total' }] })
  const id = dash0.dashboardId
  let dash = await store.readDashboard(id)
  check('dashboard keeps theme and refresh interval', dash.theme === 'dark' && dash.refreshMinutes === 30)
  check('every widget carries a readable query', dash.kpis[0].queryText.includes('SUM(amount)') && dash.charts[0].queryText.includes('GROUP BY region'))
  check('KPI shows as certified', dash.kpis[0].certified === true)

  await call('data_dashboard_update', { dashboardId: id, story: `总收入 {{kpi:${dash.kpis[0].id}}}。\n\n分区域看 {{chart:${dash.charts[0].id}.total}}。` })
  dash = await store.readDashboard(id)
  check('story with two paragraphs stored', dash.story.text.split(/\n{2,}/).length === 2)

  // metric edit withdraws certification, and dashboards reflect it immediately
  const edited = await call('data_metric_update', { metricId: total.metricId, query: { aggregations: [{ op: 'avg', field: 'amount', as: 'total' }] } })
  check('editing a certified metric withdraws certification', edited.certified === false && /认证已撤销/.test(edited.message))
  dash = await store.readDashboard(id)
  check('dashboard shows 未认证 right away', dash.kpis[0].certified === false)
  const cosmetic = await call('data_metric_update', { metricId: total.metricId, description: '改了说明' })
  check('cosmetic edit keeps its state and does not re-run', cosmetic.certified === false && !/新值/.test(cosmetic.message))
  await call('data_metric_certify', { metricId: total.metricId, certifier: '数据组' })
  const keep = await call('data_metric_update', { metricId: total.metricId, name: '平均收入', description: '重命名' })
  check('renaming a certified metric keeps certification', keep.certified === true)
  dash = await store.readDashboard(id)
  check('dashboard shows 已认证 again right away', dash.kpis[0].certified === true)

  await assert.rejects(() => call('data_dashboard_update', { dashboardId: id, theme: 'neon' }), /theme/)
  await call('data_dashboard_update', { dashboardId: id, theme: 'ocean', refreshMinutes: 0 })
  dash = await store.readDashboard(id)
  check('settings-only update changes theme, clears refresh, keeps widgets', dash.theme === 'ocean' && dash.refreshMinutes === undefined && dash.kpis.length === 1 && dash.charts.length === 1)

  // read output shows query
  const read = await call('data_dashboard_read', { dashboardId: id })
  check('read output lists the query text', read.markdown.includes('查询：SELECT'))

  // exports
  const html = await call('data_export', { dashboardId: id, format: 'html' })
  const htmlText = await readFile(html.path, 'utf8')
  check('html export carries the theme and query details', htmlText.includes('--accent: #0284c7') && htmlText.includes('<details class="q">'))
  const story = await call('data_export', { dashboardId: id, format: 'story' })
  const storyText = await readFile(story.path, 'utf8')
  check('story export is a scrolling page', story.path.endsWith('.story.html') && storyText.includes('IntersectionObserver') && (storyText.match(/<section class="step/g) ?? []).length === 2)
  check('story steps pin the widget their paragraph cites', /<section class="step on" data-stage="0">/.test(storyText) && /<section class="step" data-stage="1">/.test(storyText) && (storyText.match(/class="card stage-item/g) ?? []).length === 2)
  check('story export is self-contained', !/<script[^>]+src=|https?:\/\/(?!www\.w3\.org)/.test(storyText))
  await assert.rejects(() => call('data_export', { dashboardId: id, format: 'pdf' }), /format/)

  // auto refresh
  check('dueForRefresh honours the interval', dueForRefresh({ refreshMinutes: 10, updatedAt: new Date(Date.now() - 11 * 60000).toISOString() }) === true && dueForRefresh({ refreshMinutes: 10, updatedAt: new Date().toISOString() }) === false && dueForRefresh({ updatedAt: '2020-01-01' }) === false)
  await call('data_dashboard_update', { dashboardId: id, refreshMinutes: 5 })
  const original = await readFile(csvPath, 'utf8')
  await writeFile(csvPath, original.replace(/\n$/, '') + '\n2026-06,华东,课程A,1,1000000\n')
  const handler = createStateHandler(store)
  const send = async (url) => {
    const res = { statusCode: 0, body: '', setHeader() {}, end(c) { if (c !== undefined) this.body += String(c) } }
    await handler({ method: 'GET', url, headers: { host: '127.0.0.1:1' }, async *[Symbol.asyncIterator]() {}, resume() {} }, res)
    return { status: res.statusCode, body: JSON.parse(res.body) }
  }
  const before = (await store.readDashboard(id)).version
  const fresh = await send(`${STATE_PREFIX}/dashboard?id=${id}`)
  check('opening a not-yet-due dashboard does not refresh it', fresh.status === 200 && fresh.body.version === before)
  // age it
  const file = path.join(root, 'dashboards', id, 'dashboard.json')
  const raw = JSON.parse(await readFile(file, 'utf8'))
  raw.lastRefreshedAt = new Date(Date.now() - 6 * 60000).toISOString()
  raw.updatedAt = raw.lastRefreshedAt
  await writeFile(file, JSON.stringify(raw))
  const due = await send(`${STATE_PREFIX}/dashboard?id=${id}`)
  check('opening a due dashboard re-runs its queries as a new version', due.body.version === before + 1 && due.body.lastRefreshedAt !== raw.lastRefreshedAt)
  const again = await send(`${STATE_PREFIX}/dashboard?id=${id}`)
  check('and only once', again.body.version === due.body.version)
  check('refreshed numbers include the edited CSV row', due.body.charts[0].rows.some((row) => row.total >= 1000000))

  // ── refresh only versions real changes ──
  const queriesDir = path.join(root, 'queries')
  const ageIt = async () => {
    const doc = JSON.parse(await readFile(file, 'utf8'))
    doc.lastRefreshedAt = new Date(Date.now() - 6 * 60000).toISOString()
    doc.updatedAt = doc.lastRefreshedAt
    await writeFile(file, JSON.stringify(doc))
    return doc.lastRefreshedAt
  }
  const v0 = (await store.readDashboard(id)).version
  const queries0 = (await readdir(queriesDir)).length
  const stamp = await ageIt()
  const same = await send(`${STATE_PREFIX}/dashboard?id=${id}`)
  check('auto refresh with identical data stores NO new version', same.body.version === v0)
  check('…but records that it checked', same.body.lastRefreshedAt > stamp)
  check('…and writes no duplicate query records', (await readdir(queriesDir)).length === queries0)
  const history = await store.versions(id)
  check('version history did not grow', history[0].version === v0)
  const manual = await call('data_dashboard_refresh', { dashboardId: id })
  check('manual refresh with identical data says so and keeps the version', manual.version === v0 && /没有变化/.test(manual.message))
  check('metric widgets also reuse their stored result', (await readdir(queriesDir)).length === queries0)

  await writeFile(csvPath, (await readFile(csvPath, 'utf8')).replace(/\n$/, '') + '\n2026-07,华东,课程A,1,2000000\n')
  const changed = await call('data_dashboard_refresh', { dashboardId: id })
  check('manual refresh after a real data change stores exactly one new version', changed.version === v0 + 1 && /数据有变化/.test(changed.message))
  const again2 = await call('data_dashboard_refresh', { dashboardId: id })
  check('refreshing again without changes stays put', again2.version === v0 + 1)

  // warnings: deduped, capped, per refresh
  await rm(csvPath)
  for (let i = 0; i < 3; i += 1) await call('data_dashboard_refresh', { dashboardId: id })
  dash = await store.readDashboard(id)
  check('a missing source yields one warning, not one per refresh', dash.lastRefreshWarnings.length === 1 && /sales|src-/.test(dash.lastRefreshWarnings[0]))
  check('…while the (cached) numbers are unchanged so no version was added', dash.version === v0 + 1)
  await writeFile(csvPath, original)
  await call('data_dashboard_refresh', { dashboardId: id })
  dash = await store.readDashboard(id)
  check('warnings clear once the source is back', dash.lastRefreshWarnings.length === 0)

  console.log(`\n${passed} checks passed.`)
} finally {
  await rm(root, { recursive: true, force: true })
}
