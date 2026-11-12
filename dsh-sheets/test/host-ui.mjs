/**
 * Host half of the visual panel: apply() wires a prefix route, and the route
 * handler is exercised directly with Node-shaped request/response fakes.
 */
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { SheetStore } from '../lib/store.js'
import { apply, createStateHandler, STATE_PREFIX } from '../index.js'

const root = await mkdtemp(path.join(os.tmpdir(), 'dsh-sheets-ui-'))
process.env.DSH_SHEETS_DIR = root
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

  check('host registers sixteen tools', tools.size === 16 && tools.has('sheets_rollback'))
  check('host registers the state prefix route', routes.length === 1 && routes[0].kind === 'prefix' && routes[0].path === STATE_PREFIX)
  check('route answers only under its prefix', (await send(routes[0].handler, { url: '/somewhere-else' })).status === 404)
  check('non-loopback Host is refused', (await send(routes[0].handler, { url: `${STATE_PREFIX}/sheets`, host: 'evil.example' })).status === 403)

  const store = new SheetStore(root)
  const document = await store.create({
    title: '面板验收',
    build(current) {
      current.sheets.push({
        id: 's1',
        name: '预算',
        columns: 4,
        rows: 10,
        cells: { A1: { v: '场地' }, B1: { v: '8000' }, C1: { f: 'B1*0.1' } },
      })
    },
  })

  const handler = createStateHandler(store)
  const list = await send(handler, { url: `${STATE_PREFIX}/sheets` })
  check('sheets route lists workbooks', list.status === 200 && list.body.documents.some((item) => item.sheetDocId === document.id))

  const read = await send(handler, { url: `${STATE_PREFIX}/sheet?id=${document.id}` })
  check(
    'sheet route returns computed values and versions',
    read.status === 200 && read.body.values[document.sheets[0].id].C1 === 800 && Array.isArray(read.body.versions) && read.body.versions[0].version === 1,
  )

  const payload = structuredClone(read.body)
  payload.title = '从面板改的标题'
  payload.sheets[0].cells.B1 = { v: '9000' }
  const save = await send(handler, {
    method: 'POST',
    url: `${STATE_PREFIX}/sheet`,
    body: JSON.stringify({ sheetDocId: document.id, sheet: payload }),
  })
  check(
    'save route bumps version, tracks changes, and recomputes',
    save.status === 200 &&
      save.body.version === 2 &&
      save.body.values[payload.sheets[0].id].C1 === 900 &&
      Array.isArray(save.body.changed) &&
      save.body.changed.some((item) => item.endsWith('!B1')),
  )

  const rolled = await send(handler, {
    method: 'POST',
    url: `${STATE_PREFIX}/rollback`,
    body: JSON.stringify({ sheetDocId: document.id, version: 1 }),
  })
  check(
    'rollback route restores v1 as a new version',
    rolled.status === 200 && rolled.body.version === 3 && rolled.body.values[payload.sheets[0].id].C1 === 800,
  )

  const bad = await send(handler, { method: 'POST', url: `${STATE_PREFIX}/sheet`, body: '{}' })
  check('save route rejects a missing sheetDocId', bad.status === 400)

  const missing = await send(handler, { url: `${STATE_PREFIX}/sheet?id=sh-nope` })
  check('unknown sheet answers 404', missing.status === 404)

  console.log(`\n${passed} checks passed.`)
} finally {
  await rm(root, { recursive: true, force: true })
}
