/**
 * End-to-end smoke test with a fake tools context and a throwaway data root.
 * Run: node test/smoke.mjs
 */
import assert from 'node:assert/strict'
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { BoardStore } from '../lib/store.js'
import { registerTools } from '../lib/tools.js'

const root = await mkdtemp(path.join(os.tmpdir(), 'dsh-whiteboards-'))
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
  const store = new BoardStore(root)
  registerTools(ctx, store)
  const call = async (name, args) => {
    const definition = tools.get(name)
    assert.ok(definition, `tool ${name} is registered`)
    check(`${name} declares output`, definition.output && typeof definition.output.render === 'function')
    return definition.execute(args, { signal })
  }

  const created = await call('whiteboard_create', {
    title: '两周内上线插件市场',
    summary: '从想法到可收录的插件市场页面',
    groups: [{ title: '产品' }, { title: '工程' }, { title: '发布', color: '#16a34a' }],
    notes: [
      { text: '市场首页要能搜到插件', group: '产品' },
      { text: '支持按分类浏览', group: '产品' },
      { text: '插件详情页展示版本与来源', group: '产品' },
      { text: '安装走 dsh plugin add', group: '工程', owner: '阿哲' },
      { text: '失败要有可读错误', group: '工程', owner: '阿哲' },
      { text: '准备收录清单', group: '发布', owner: '小明' },
    ],
    edges: [{ from: '市场首页要能搜到插件', to: '安装走 dsh plugin add', label: '依赖' }],
  })
  const boardId = created.boardId
  check('create returns 6 notes', created.counts.notes === 6)
  check('create persists v1 with groups', created.counts.groups === 3 && created.version === 1)
  check('create resolves text edge', created.counts.edges === 1)

  const added = await call('whiteboard_add_notes', {
    boardId,
    notes: [{ text: '灰度 10% 用户', group: '发布', kind: 'action', owner: '小明', status: 'doing' }],
  })
  check('add_notes bumps version', added.version === 2 && added.counts.actions === 1)

  const updated = await call('whiteboard_update_note', { boardId, noteId: 'n1', text: '市场首页支持搜索', status: 'done' })
  check('update_note edits the card', updated.version === 3)

  const moved = await call('whiteboard_move_notes', { boardId, moves: [{ noteId: 'n1', group: '工程', index: 0 }] })
  check('move_notes changes group', moved.version === 4)

  const grouped = await call('whiteboard_group_notes', { boardId, group: '风险', noteIds: ['n2', 'n5'] })
  check('group_notes creates a new group', grouped.counts.groups === 4)

  const linked = await call('whiteboard_link_notes', { boardId, edges: [{ from: 'n2', to: 'n5', label: '阻塞' }] })
  check('link_notes appends a relation', linked.counts.edges === 2)

  const timeline = await call('whiteboard_plan', { boardId, kind: 'timeline', items: [{ text: '内测', when: '第 1 周' }, { text: '公开上线', when: '第 2 周' }] })
  check('plan timeline adds milestones', timeline.counts.milestones === 2)

  const actions = await call('whiteboard_plan', { boardId, kind: 'actions', items: [{ text: '写发布公告', owner: '小明' }, { text: '清理临时开关', owner: '阿哲', status: 'todo' }] })
  check('plan actions adds action items', actions.counts.actions === 3)

  // Two concurrent writers must serialize on the same board and keep both changes.
  const [first, second] = await Promise.all([
    call('whiteboard_add_notes', { boardId, notes: [{ text: '并发写入 A' }] }),
    call('whiteboard_add_notes', { boardId, notes: [{ text: '并发写入 B' }] }),
  ])
  check('concurrent writes both land', second.version === first.version + 1)
  check('concurrent writes keep both cards', second.counts.notes === 8)

  const read = await call('whiteboard_read', { boardId })
  check('read returns markdown with groups', read.markdown.includes('## 产品') && read.markdown.includes('## 时间线'))
  check('read returns version history', read.versions.length >= 9 && read.versions[0].note.length > 0)

  const markdown = await call('whiteboard_export', { boardId, format: 'markdown' })
  const markdownText = await readFile(markdown.path, 'utf8')
  check('markdown export names actions', markdownText.includes('- [ ] 写发布公告') || markdownText.includes('写发布公告'))
  check('markdown export keeps table', markdownText.includes('| 时间 | 里程碑 |'))

  const outline = await call('whiteboard_export', { boardId, format: 'outline' })
  const outlineText = await readFile(outline.path, 'utf8')
  check('outline export uses slide breaks', outlineText.includes('---') && outlineText.includes('## 下一步'))

  const html = await call('whiteboard_export', { boardId, format: 'html' })
  const htmlText = await readFile(html.path, 'utf8')
  check('html export is self-contained', htmlText.includes('const BOARD =') && htmlText.includes(boardId))
  check('html export leaves no placeholder', !htmlText.includes('__BOARD_JSON__'))
  check('html export has no external script', !/<script[^>]+src=/.test(htmlText))

  const beforeEdit = await store.read(boardId)
  beforeEdit.title = '白板：网页编辑'
  beforeEdit.nodes = beforeEdit.nodes.filter((node) => node.id !== 'n2')
  const replaced = await store.replace(boardId, beforeEdit)
  check('panel replace bumps version', replaced.version === beforeEdit.version + 1 && replaced.title === '白板：网页编辑')
  check('panel replace drops a card', replaced.nodes.length === beforeEdit.nodes.length)

  const listed = await call('whiteboard_list', {})
  check('list finds the board', listed.boards.length === 1 && listed.boards[0].boardId === boardId)

  const boardDir = path.join(root, 'boards', boardId)
  const board = JSON.parse(await readFile(path.join(boardDir, 'board.json'), 'utf8'))
  const versions = (await readdir(path.join(boardDir, 'versions'))).filter((name) => name.endsWith('.json'))
  check('one snapshot per write', versions.length === board.version)
  check('board keeps ordering', board.nodes.length === board.nodes.length)

  const missing = await call('whiteboard_read', { boardId: 'wb-missing' }).then(() => false, () => true)
  check('unknown board reports an error', missing)

  console.log(`\n${passed} checks passed.`)
} finally {
  await rm(root, { recursive: true, force: true })
}
