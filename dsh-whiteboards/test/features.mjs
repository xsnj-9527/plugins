/**
 * v0.2 features: shapes/fills/arrows, pinned positions, delete, rollback,
 * auto layouts, region focus, SVG export and the panel payload/routes.
 * Run: node test/features.mjs
 */
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import vm from 'node:vm'
import os from 'node:os'
import path from 'node:path'
import { BoardStore } from '../lib/store.js'
import { registerTools } from '../lib/tools.js'
import { arrange, computeGeometry, renderSvg } from '../lib/geometry.js'
import { createStateHandler, STATE_PREFIX } from '../index.js'

const root = await mkdtemp(path.join(os.tmpdir(), 'dsh-whiteboards-feat-'))
const signal = new AbortController().signal
let passed = 0
const check = (label, ok) => {
  assert.ok(ok, label)
  passed += 1
  console.log(`ok ${passed} - ${label}`)
}

function request({ method = 'GET', url = '/', body }) {
  const chunks = body === undefined ? [] : [Buffer.from(body)]
  return { method, url, headers: { host: '127.0.0.1:53953' }, async *[Symbol.asyncIterator]() { for (const chunk of chunks) yield chunk }, resume() {} }
}
const send = async (handler, init) => {
  const res = { statusCode: 0, headers: {}, body: '', setHeader(k, v) { this.headers[k.toLowerCase()] = v }, end(c) { if (c !== undefined) this.body += String(c) } }
  await handler(request(init), res)
  return { status: res.statusCode, body: res.body ? JSON.parse(res.body) : undefined }
}

try {
  const tools = new Map()
  const store = new BoardStore(root)
  registerTools({ tools: { register(d) { tools.set(d.name, d) } }, get() {}, logger: { warn() {} } }, store)
  const call = (name, args) => tools.get(name).execute(args, { signal })

  const created = await call('whiteboard_create', {
    title: '登录流程',
    groups: [{ title: '前端' }],
    notes: [
      { text: '用户打开登录页', shape: 'ellipse', fill: '#d9f2dd', group: '前端' },
      { text: '密码正确？', shape: 'diamond', x: 400, y: 200 },
      { text: '进入首页', shape: 'rect' },
      { text: '用户库', shape: 'database' },
    ],
    edges: [
      { from: '用户打开登录页', to: '密码正确？' },
      { from: '密码正确？', to: '进入首页', label: '是', arrow: 'end' },
      { from: '进入首页', to: '用户库', arrow: 'both' },
    ],
  })
  const id = created.boardId
  let board = await store.read(id)
  check('create keeps shape/fill/pinned position', board.nodes[0].shape === 'ellipse' && board.nodes[0].fill === '#d9f2dd' && board.nodes[1].x === 400 && board.nodes[1].y === 200)
  check('arrow style stored only when not the default', board.edges[2].arrow === 'both' && board.edges[1].arrow === undefined)

  await assert.rejects(() => call('whiteboard_add_notes', { boardId: id, notes: [{ text: 'x', shape: 'hexagon' }] }), /shape/)
  await assert.rejects(() => call('whiteboard_add_notes', { boardId: id, notes: [{ text: 'x', fill: 'red' }] }), /fill/)
  check('bad shape / fill rejected', true)

  await call('whiteboard_update_note', { boardId: id, noteId: '进入首页', shape: 'ellipse', fill: '#ffd9d9' })
  board = await store.read(id)
  check('update_note changes shape and fill', board.nodes[2].shape === 'ellipse' && board.nodes[2].fill === '#ffd9d9')
  await call('whiteboard_update_note', { boardId: id, noteId: '进入首页', fill: '' })
  board = await store.read(id)
  check('empty fill resets it', board.nodes[2].fill === undefined)

  // geometry
  const geo = computeGeometry(board)
  check('every card gets a box and every arrow an endpoint', Object.keys(geo.nodes).length === 4 && geo.edges.length === 3 && geo.sections.length === 1)
  check('pinned card keeps its position', geo.nodes.n2.x === 400 && geo.nodes.n2.y === 200)
  const edge = geo.edges[0]
  const a = geo.nodes.n1
  check('arrow starts on the card outline, not at its centre', Math.hypot(edge.x1 - (a.x + a.w / 2), edge.y1 - (a.y + a.h / 2)) > 20)

  // svg
  const svg = renderSvg(board)
  check('svg is well-formed with every card text', svg.startsWith('<svg') && svg.endsWith('</svg>') && ['用户打开登录页', '密码正确？', '用户库', '登录流程'].every((t) => svg.includes(t)))
  check('svg draws diamond/ellipse/database', svg.includes('<polygon') && svg.includes('<ellipse') && svg.includes('<path d="M'))
  const out = await call('whiteboard_export', { boardId: id, format: 'svg' })
  check('export svg writes a file', /\.svg/.test(out.message ?? JSON.stringify(out)))
  const written = (out.message ?? '').match(/(\S+\.svg)/)?.[1]
  if (written) check('exported svg file content is the canvas', (await readFile(written, 'utf8')).includes('<svg'))

  // arrange
  const flow = structuredClone(board)
  arrange(flow, 'flow')
  check('flow layout puts arrow targets to the right of sources', flow.nodes[1].x > flow.nodes[0].x && flow.nodes[2].x > flow.nodes[1].x)
  await call('whiteboard_arrange', { boardId: id, layout: 'grid' })
  board = await store.read(id)
  check('arrange grid pins every card', board.nodes.every((n) => Number.isFinite(n.x) && Number.isFinite(n.y)))
  await call('whiteboard_arrange', { boardId: id, layout: 'columns' })
  board = await store.read(id)
  check('arrange columns clears pinned positions', board.nodes.every((n) => n.x === undefined && n.y === undefined))
  await assert.rejects(() => call('whiteboard_arrange', { boardId: id, layout: 'spiral' }), /layout/)

  // delete + rollback
  const before = (await store.read(id)).version
  await call('whiteboard_delete', { boardId: id, notes: ['用户库'], edges: ['e1'] })
  board = await store.read(id)
  check('delete removes card, its arrows and named arrows', board.nodes.length === 3 && board.edges.length === 1 && board.edges[0].id === 'e2')
  await call('whiteboard_delete', { boardId: id, groups: ['前端'] })
  board = await store.read(id)
  check('deleting a group keeps its cards', board.groups.length === 0 && board.nodes.length === 3 && board.nodes[0].groupId === undefined)
  await assert.rejects(() => call('whiteboard_delete', { boardId: id }), /nothing to delete/)
  const restored = await call('whiteboard_rollback', { boardId: id, version: before })
  board = await store.read(id)
  check('rollback restores the earlier content as a NEW version', board.nodes.length === 4 && board.edges.length === 3 && board.version === restored.version && board.version > before + 1)
  await assert.rejects(() => call('whiteboard_rollback', { boardId: id, version: 999 }), /not found/)

  // panel routes
  const handler = createStateHandler(store)
  const read = await send(handler, { url: `${STATE_PREFIX}/board?id=${id}` })
  check('panel payload carries geometry, node svg and versions', read.status === 200 && read.body.geometry.nodes.n1.svg.includes('<g data-id="n1">') && read.body.geometry.nodes.n1.ox === read.body.geometry.nodes.n1.x && read.body.versions.length > 3)
  const saved = await send(handler, { method: 'POST', url: `${STATE_PREFIX}/board`, body: JSON.stringify({ boardId: id, board: { ...read.body, nodes: read.body.nodes.map((n, i) => (i === 0 ? { ...n, x: 123, y: 321, shape: 'diamond', fill: '#ffd9d9' } : n)), edges: read.body.edges.map((e) => ({ ...e, arrow: 'none' })) } }) })
  check('panel autosave keeps shape, fill, x/y and arrow style', saved.status === 200 && saved.body.nodes[0].x === 123 && saved.body.nodes[0].shape === 'diamond' && saved.body.nodes[0].fill === '#ffd9d9' && saved.body.edges[0].arrow === 'none')
  const back = await send(handler, { method: 'POST', url: `${STATE_PREFIX}/rollback`, body: JSON.stringify({ boardId: id, version: before }) })
  check('panel rollback route works', back.status === 200 && back.body.nodes[0].x === undefined)

  // region focus
  await assert.rejects(() => call('whiteboard_read', { boardId: id, region: 'selection' }), /nothing is framed/)
  const sel = await send(handler, { method: 'POST', url: `${STATE_PREFIX}/selection`, body: JSON.stringify({ boardId: id, nodeIds: ['n1', 'n2'], region: null }) })
  check('selection route stores the framed cards', sel.status === 200 && sel.body.nodeIds.length === 2)
  const focus = await call('whiteboard_read', { boardId: id, region: 'selection' })
  check('read region=selection returns only framed cards', focus.markdown.includes('用户打开登录页') && focus.markdown.includes('密码正确？') && !focus.markdown.includes('用户库'))
  await send(handler, { method: 'POST', url: `${STATE_PREFIX}/selection`, body: JSON.stringify({ boardId: id, nodeIds: [], region: { x: 0, y: 0, w: 5000, h: 5000 } }) })
  const all = await call('whiteboard_read', { boardId: id, region: 'selection' })
  check('a framed rectangle selects the cards it overlaps', all.markdown.includes('用户库'))

  // old boards (no new fields) still load and draw
  const old = await store.create({ title: '旧板' })
  await store.update(old.id, (b) => { b.nodes.push({ id: 'n1', kind: 'sticky', text: '旧卡片' }); return 'seed' })
  check('legacy card without new fields renders', renderSvg(await store.read(old.id)).includes('旧卡片'))

  // html export renders the canvas (shapes, fills, regions, arrows) and keeps the column view as a toggle
  const tricky = await call('whiteboard_create', { title: '特殊字符 $& </script>', groups: [{ title: '组' }], notes: [{ text: "开始 $& $' $1", shape: 'ellipse', fill: '#d9f2dd', group: '组' }, { text: '判断 </script>', shape: 'diamond', x: 400, y: 150 }], edges: [{ from: "开始 $& $' $1", to: '判断 </script>', arrow: 'both', label: '是' }] })
  const htmlOut = await call('whiteboard_export', { boardId: tricky.boardId, format: 'html' })
  const htmlFile = (htmlOut.message ?? '').match(/(\S+\.html)/)?.[1]
  const htmlText = await readFile(htmlFile, 'utf8')
  check('html export has no leftover placeholders', !/__(GEOMETRY_JS|BOARD_JSON|KANBAN)__/.test(htmlText))
  check('html export embeds the canvas renderer and the kanban toggle', htmlText.includes('window.__geometry') && htmlText.includes('id="canvasWrap"') && htmlText.includes('id="tabKanban"') && htmlText.includes('wheel'))
  check('html export is offline (no external script/style/font)', !/<script[^>]+src=|<link[^>]+href=|https?:\/\/(?!www\.w3\.org)/.test(htmlText))
  const scripts = [...htmlText.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1])
  check('html export has exactly the two inline scripts and both parse', scripts.length === 2 && scripts.every((code) => { new vm.Script(code); return true }))
  check('special characters survive the template (no $-pattern corruption, no script break)', htmlText.includes("开始 $& $' $1") && htmlText.includes('判断 \\u003c/script>'))
  check('embedded board keeps shape, fill, pin and arrow style', htmlText.includes('"shape":"ellipse"') && htmlText.includes('"fill":"#d9f2dd"') && htmlText.includes('"x":400') && htmlText.includes('"arrow":"both"'))

  console.log(`\n${passed} checks passed.`)
} finally {
  await rm(root, { recursive: true, force: true })
}
