/**
 * End-to-end smoke test: load a sample CSV, query, certify a metric,
 * build a dashboard, export HTML, refresh after editing the CSV, and roll back.
 */
import assert from 'node:assert/strict'
import { copyFile, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { DataStore } from '../lib/store.js'
import { registerTools } from '../lib/tools.js'

const sample = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'examples', 'sample-sales.csv')
const root = await mkdtemp(path.join(os.tmpdir(), 'dsh-data-'))
const csvPath = path.join(root, 'sales.csv')
await copyFile(sample, csvPath)

const signal = new AbortController().signal
let passed = 0
function check(label, condition) {
  assert.ok(condition, label)
  passed += 1
  console.log(`ok ${passed} - ${label}`)
}

try {
  const tools = new Map()
  const ctx = {
    tools: { register(definition) { tools.set(definition.name, definition) } },
    get() { return undefined },
    logger: { warn() {} },
  }
  registerTools(ctx, new DataStore(root))

  const expected = [
    'data_source_add',
    'data_source_list',
    'data_query',
    'data_metric_define',
    'data_metric_certify',
    'data_dashboard_create',
    'data_dashboard_update',
    'data_dashboard_read',
    'data_dashboard_refresh',
    'data_dashboard_rollback',
    'data_dashboard_list',
    'data_export',
  ]
  for (const name of expected) check(`registers ${name}`, tools.has(name))

  const call = async (name, args) => {
    const definition = tools.get(name)
    assert.ok(definition, `tool ${name} is registered`)
    check(`${name} declares output`, definition.output && typeof definition.output.render === 'function')
    return definition.execute(args, { signal })
  }

  const source = await call('data_source_add', { type: 'csv', title: '销售明细', path: csvPath })
  check('source add returns sourceId', typeof source.sourceId === 'string' && source.sourceId.startsWith('src-'))

  const listed = await call('data_source_list', {})
  check('list includes the csv source', listed.sources.some((item) => item.sourceId === source.sourceId))

  const query = await call('data_query', {
    sourceId: source.sourceId,
    spec: { aggregations: [{ field: 'amount', op: 'sum', as: 'total' }], groupBy: ['region'], orderBy: { field: 'total', dir: 'desc' } },
    note: '按区域汇总',
  })
  check('query stores a result id', query.queryId.startsWith('qry-') && query.rowCount === 3)
  check('query markdown contains the east total 67500', query.message.includes('67500') && query.message.includes('华东'))

  const defined = await call('data_metric_define', {
    name: '销售额合计',
    sourceId: source.sourceId,
    query: { aggregations: [{ field: 'amount', op: 'sum', as: 'total' }] },
    format: 'currency',
  })
  check('metric is defined but not certified', defined.metricId.startsWith('met-') && defined.certified === false)

  const certified = await call('data_metric_certify', { metricId: defined.metricId, certifier: '数据组', note: '与财务对账一致' })
  check('metric certify sets the badge flag', certified.certified === true)

  const created = await call('data_dashboard_create', {
    title: '2026 一季度销售仪表盘',
    kpis: [{ title: '销售额合计', metricId: defined.metricId, format: 'currency' }],
    charts: [
      {
        type: 'bar',
        title: '各区域销售额',
        sourceId: source.sourceId,
        query: { aggregations: [{ field: 'amount', op: 'sum', as: 'total' }], groupBy: ['region'], orderBy: { field: 'total', dir: 'desc' } },
        x: 'region',
        y: 'total',
        format: 'currency',
      },
      {
        type: 'line',
        title: '月度趋势',
        sourceId: source.sourceId,
        query: { aggregations: [{ field: 'amount', op: 'sum', as: 'total' }], groupBy: ['month'], orderBy: { field: 'month', dir: 'asc' } },
        x: 'month',
        y: 'total',
      },
      {
        type: 'pie',
        title: '产品结构',
        sourceId: source.sourceId,
        query: { aggregations: [{ field: 'amount', op: 'sum', as: 'total' }], groupBy: ['product'] },
        x: 'product',
        y: 'total',
      },
    ],
    tables: [
      {
        title: '区域明细',
        queryId: query.queryId,
      },
    ],
    story: '2026 年一季度销售额合计 {{metric:' + defined.metricId + '|currency}}，其中华东 {{query:' + query.queryId + '.total|currency}}。',
  })
  check('dashboard create returns an id at v1', created.dashboardId.startsWith('db-') && created.version === 1)
  check('dashboard outline shows certified badge and totals', created.message.includes('已认证') && created.message.includes('111,900'))

  let bareRejected = false
  try {
    await call('data_dashboard_update', { dashboardId: created.dashboardId, story: '其实我们应该报 99999 元' })
  } catch (error) {
    bareRejected = /99999/.test(error.message)
  }
  check('dashboard story rejects hallucinated numbers', bareRejected)

  const read = await call('data_dashboard_read', { dashboardId: created.dashboardId })
  check('read returns the sourced story', read.markdown.includes('数据故事') && read.markdown.includes('华东'))

  const exported = await call('data_export', { dashboardId: created.dashboardId, format: 'html' })
  const html = await readFile(exported.path, 'utf8')
  check('html export writes a self-contained file', exported.bytes > 0 && html.includes('<!DOCTYPE html>'))
  check('html has no CDN or external script', !/<script[^>]+src=/.test(html) && !/cdn\./i.test(html))
  check('html includes KPI, badge, and a bar/line/pie svg', html.includes('已认证') && html.includes('<svg') && html.includes('各区域销售额'))
  check('html numbers match the stored query', html.includes('111,900') || html.includes('111900'))

  const listedDash = await call('data_dashboard_list', {})
  check('list finds the dashboard', listedDash.dashboards[0].dashboardId === created.dashboardId)

  // Edit the CSV in place and refresh: 华东 1 月课程 A 从 12000 调到 22000。
  const original = await readFile(csvPath, 'utf8')
  await writeFile(csvPath, original.replace('2026-01,华东,课程A,40,12000', '2026-01,华东,课程A,40,22000'))
  const refreshed = await call('data_dashboard_refresh', { dashboardId: created.dashboardId })
  check('refresh bumps the version', refreshed.version === 2)
  check('refresh recomputes the certified total (121900)', refreshed.message.includes('121,900') || refreshed.message.includes('121900'))

  const rolled = await call('data_dashboard_rollback', { dashboardId: created.dashboardId, version: 1 })
  check('rollback creates a newer version', rolled.version === 3)
  check('rollback restores the original total (111900)', rolled.message.includes('111,900') || rolled.message.includes('111900'))

  const ingest = await call('data_source_add', {
    type: 'ingest',
    title: '来自外部工具的一行',
    rows: [{ region: '西南', amount: 1000 }],
    provenance: { tool: 'some_mcp_query', note: '验收用' },
  })
  check('ingest source records rows with provenance', ingest.sourceId.startsWith('src-'))
  const ingested = await call('data_query', { sourceId: ingest.sourceId, spec: { aggregations: [{ field: 'amount', op: 'sum', as: 'total' }] } })
  check('ingest query yields 1000', ingested.message.includes('1000'))

  const versions = (await readdir(path.join(root, 'dashboards', created.dashboardId, 'versions'))).filter((name) => name.endsWith('.json'))
  check('one snapshot per dashboard version', versions.length === 3)

  const missing = await call('data_dashboard_read', { dashboardId: 'db-missing' }).then(() => false, () => true)
  check('unknown dashboard reports an error', missing)

  console.log(`\n${passed} checks passed.`)
} finally {
  await rm(root, { recursive: true, force: true })
}
