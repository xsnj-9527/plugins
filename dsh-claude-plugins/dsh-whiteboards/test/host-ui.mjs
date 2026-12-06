/**
 * Host half of the visual panel: apply() wires a prefix route, and the route
 * handler is exercised directly with Node-shaped request/response fakes.
 */
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { BoardStore } from '../lib/store.js'
import { apply, createStateHandler, STATE_PREFIX } from '../index.js'

const root = await mkdtemp(path.join(os.tmpdir(), 'dsh-whiteboards-ui-'))
process.env.DSH_WHITEBOARDS_DIR = root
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

  check('host registers thirteen tools', tools.size === 13)
  check('host registers the state prefix route', routes.length === 1 && routes[0].kind === 'prefix' && routes[0].path === STATE_PREFIX)
  check('route answers only under its prefix', (await send(routes[0].handler, { url: '/somewhere-else' })).status === 404)
  check('non-loopback Host is refused', (await send(routes[0].handler, { url: `${STATE_PREFIX}/boards`, host: 'evil.example' })).status === 403)

  const store = new BoardStore(root)
  const board = await store.create({ title: '面板验收' })
  await store.update(board.id, (current) => {
    current.groups.push({ id: 'g1', title: '分组', color: '#4d6bfe' })
    current.nodes.push({ id: 'n1', kind: 'sticky', text: '卡片', groupId: 'g1' })
    return 'seeded'
  })

  const handler = createStateHandler(store)
  const list = await send(handler, { url: `${STATE_PREFIX}/boards` })
  check('boards route lists boards', list.status === 200 && list.body.boards.some((item) => item.boardId === board.id))

  const read = await send(handler, { url: `${STATE_PREFIX}/board?id=${board.id}` })
  check('board route reads one board', read.status === 200 && read.body.nodes[0].text === '卡片')

  const payload = structuredClone(read.body)
  payload.title = '从面板改的标题'
  payload.nodes[0].text = '面板里改过的卡片'
  const save = await send(handler, {
    method: 'POST',
    url: `${STATE_PREFIX}/board`,
    body: JSON.stringify({ boardId: board.id, board: payload }),
  })
  check('save route bumps version and applies edits', save.status === 200 && save.body.version === read.body.version + 1 && save.body.nodes[0].text === '面板里改过的卡片')

  const bad = await send(handler, { method: 'POST', url: `${STATE_PREFIX}/board`, body: '{}' })
  check('save route rejects a missing boardId', bad.status === 400)

  const missing = await send(handler, { url: `${STATE_PREFIX}/board?id=wb-nope` })
  check('unknown board answers 404', missing.status === 404)

  console.log(`\n${passed} checks passed.`)
} finally {
  await rm(root, { recursive: true, force: true })
}
