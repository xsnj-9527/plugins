/**
 * Host half of the visual panel: apply() wires a prefix route, and the route
 * handler is exercised directly with Node-shaped request/response fakes.
 */
import assert from 'node:assert/strict'
import { appendFile, copyFile, mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { DataStore } from '../lib/store.js'
import { apply, createStateHandler, STATE_PREFIX } from '../index.js'

const sample = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'examples', 'sample-sales.csv')
const root = await mkdtemp(path.join(os.tmpdir(), 'dsh-data-ui-'))
process.env.DSH_DATA_DIR = root
const csvPath = path.join(root, 'sales.csv')
await copyFile(sample, csvPath)

let passed = 0
const check = (label, ok) => {
  assert.ok(ok, label)
  passed += 1
  console.log(`ok ${passed} - ${label}`)
}

function request({ method = 'GET', url = '/', body, host = '127.0.0.1:53953' }) {
  const chunks = body === undefined ? [] : [Buffer.from(body)]
  return {
    method,
    url,
    headers: { host },
    async *[Symbol.asyncIterator]() {
      for (const chunk of chunks) yield chunk
    },
    resume() {},
  }
}

function response() {
  return {
    statusCode: 0,
    headers: {},
    body: '',
    setHeader(name, value) {
      this.headers[name.toLowerCase()] = value
    },
    end(chunk) {
      if (chunk !== undefined) this.body += String(chunk)
    },
  }
}

const send = async (handler, init) => {
  const res = response()
  await handler(request(init), res)
  return { status: res.statusCode, body: res.body ? JSON.parse(res.body) : undefined }
}

try {
  const routes = []
  const tools = new Map()
  const ctx = {
    tools: { register(definition) { tools.set(definition.name, definition) } },
    get(name) {
      if (name === 'webServer') {
        return { register(route) { routes.push(route); return () => {} } }
      }
      return undefined
    },
    effect(fn) { fn() },
    logger: { warn() {} },
  }
  apply(ctx)

  check('host registers thirteen tools', tools.size === 13 && tools.has('data_dashboard_refresh'))
  check('host registers the state prefix route', routes.length === 1 && routes[0].kind === 'prefix' && routes[0].path === STATE_PREFIX)
  check('route answers only under its prefix', (await send(routes[0].handler, { url: '/somewhere-else' })).status === 404)
  check('non-loopback Host is refused', (await send(routes[0].handler, { url: `${STATE_PREFIX}/dashboards`, host: 'evil.example' })).status === 403)

  const store = new DataStore(root)
  const source = await store.addSource({ type: 'csv', title: '面板验收', path: csvPath })
  const metric = (await store.saveMetric({
    name: '销售额',
    sourceId: source.id,
    query: { aggregations: [{ field: 'amount', op: 'sum', as: 'total' }] },
    format: 'currency',
  })).metric
  await store.certifyMetric(metric.id, { certifier: '测试' })
  const dashboard = await store.createDashboard({
    title: '面板验收',
    kpis: [{ title: '销售额', metricId: metric.id }],
    story: `合计 {{metric:${metric.id}}}`,
  })

  const handler = createStateHandler(store)
  const list = await send(handler, { url: `${STATE_PREFIX}/dashboards` })
  check('dashboards route lists boards', list.status === 200 && list.body.dashboards.some((item) => item.dashboardId === dashboard.id))

  const read = await send(handler, { url: `${STATE_PREFIX}/dashboard?id=${dashboard.id}` })
  check('dashboard route returns kpis, versions, and a story', read.status === 200 && read.body.kpis[0].certified === true && Array.isArray(read.body.versions) && (String(read.body.story?.text).includes('111,900') || String(read.body.story?.text).includes('111900')))

  const unchanged = await send(handler, {
    method: 'POST',
    url: `${STATE_PREFIX}/refresh`,
    body: JSON.stringify({ dashboardId: dashboard.id }),
  })
  check('refresh route keeps the version when nothing changed', unchanged.status === 200 && unchanged.body.version === 1 && typeof unchanged.body.lastRefreshedAt === 'string')
  await appendFile(csvPath, '\n2026-06,华东,课程A,1,100\n')
  const refreshed = await send(handler, {
    method: 'POST',
    url: `${STATE_PREFIX}/refresh`,
    body: JSON.stringify({ dashboardId: dashboard.id }),
  })
  check('refresh route bumps version when the data changed', refreshed.status === 200 && refreshed.body.version === 2)

  const rolled = await send(handler, {
    method: 'POST',
    url: `${STATE_PREFIX}/rollback`,
    body: JSON.stringify({ dashboardId: dashboard.id, version: 1 }),
  })
  check('rollback route restores v1 as a new version', rolled.status === 200 && rolled.body.version === 3)

  const bad = await send(handler, { method: 'POST', url: `${STATE_PREFIX}/refresh`, body: '{}' })
  check('refresh route rejects a missing dashboardId', bad.status === 400)

  const missing = await send(handler, { url: `${STATE_PREFIX}/dashboard?id=db-nope` })
  check('unknown dashboard answers 404', missing.status === 404)

  console.log(`\n${passed} checks passed.`)
} finally {
  await rm(root, { recursive: true, force: true })
}
