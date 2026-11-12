/**
 * Model-facing tools. Definitions are plain registry objects: the registry only
 * requires { name, description, parameters, output: { schema, render }, execute }.
 * Arguments are re-checked here because registration compiles no validator.
 */
import {
  ARROWS,
  LAYOUTS,
  SHAPES,
  assertFill,
  assertShape,
  assertKind,
  assertStatus,
  counts,
  ensureGroup,
  findGroup,
  nextEdgeId,
  nextNodeId,
  placeNode,
  requireArray,
  requireString,
  resolveNode,
} from './model.js'
import { toHtml, toMarkdown, toOutline } from './render.js'
import { arrange, computeGeometry, renderSvg } from './geometry.js'

const COUNTS = {
  type: 'object',
  additionalProperties: false,
  required: ['notes', 'actions', 'milestones', 'done', 'groups', 'edges'],
  properties: {
    notes: { type: 'integer' },
    actions: { type: 'integer' },
    milestones: { type: 'integer' },
    done: { type: 'integer' },
    groups: { type: 'integer' },
    edges: { type: 'integer' },
  },
}

const SUMMARY = {
  type: 'object',
  additionalProperties: false,
  required: ['boardId', 'version', 'counts', 'message'],
  properties: {
    boardId: { type: 'string' },
    version: { type: 'integer' },
    counts: COUNTS,
    message: { type: 'string' },
  },
}

const NOTE_DRAFT = {
  type: 'object',
  additionalProperties: false,
  required: ['text'],
  properties: {
    text: { type: 'string', description: 'Short card text, one idea per card.' },
    kind: { type: 'string', enum: ['sticky', 'action', 'milestone'] },
    group: { type: 'string', description: 'Group title; created when missing.' },
    owner: { type: 'string', description: 'Person responsible, without @.' },
    status: { type: 'string', enum: ['todo', 'doing', 'done'] },
    when: { type: 'string', description: 'Free-form date or phase, e.g. 2026-12 or 第 2 周.' },
    detail: { type: 'string', description: 'Optional longer note kept below the card text.' },
    color: { type: 'string', description: 'Hex color, used when creating the group.' },
    shape: { type: 'string', enum: SHAPES, description: 'Canvas shape: rect (default), ellipse, diamond (decision), database, or text (no box).' },
    fill: { type: 'string', description: 'Hex fill color for this card, e.g. #fde68a.' },
    x: { type: 'number', description: 'Pin the card at this canvas x (pixels).' },
    y: { type: 'number', description: 'Pin the card at this canvas y (pixels).' },
  },
}

const EDGE_DRAFT = {
  type: 'object',
  additionalProperties: false,
  required: ['from', 'to'],
  properties: {
    from: { type: 'string', description: 'Source card id (n3) or its exact text.' },
    to: { type: 'string', description: 'Target card id (n3) or its exact text.' },
    label: { type: 'string', description: 'Optional relation label.' },
    arrow: { type: 'string', enum: ARROWS, description: 'end (default, from → to), both, or none (plain line).' },
  },
}

function text(value) {
  return [{ type: 'text', text: value }]
}

function assertActive(exec) {
  if (exec?.signal?.aborted) throw new Error('whiteboard operation cancelled')
}

function summary(board, message) {
  return { boardId: board.id, version: board.version, counts: counts(board), message }
}

function draftFor(board, raw, label) {
  if (raw === null || typeof raw !== 'object') throw new Error(`${label} must be an object`)
  const kind = assertKind(raw.kind)
  const draft = { kind, text: requireString(raw.text, `${label}.text`, { max: 2000 }) }
  const groupTitle = requireString(raw.group, `${label}.group`, { optional: true, max: 120 })
  if (groupTitle) draft.groupId = ensureGroup(board, groupTitle, raw.color).id
  const owner = requireString(raw.owner, `${label}.owner`, { optional: true, max: 80 })
  if (owner) draft.owner = owner.replace(/^@/, '')
  const when = requireString(raw.when, `${label}.when`, { optional: true, max: 80 })
  if (when) draft.when = when
  const detail = requireString(raw.detail, `${label}.detail`, { optional: true, max: 4000 })
  if (detail) draft.detail = detail
  const status = assertStatus(raw.status)
  if (status) draft.status = status
  else if (kind === 'action') draft.status = 'todo'
  const shape = assertShape(raw.shape)
  if (shape) draft.shape = shape
  const fill = assertFill(raw.fill)
  if (fill) draft.fill = fill
  if (Number.isFinite(raw.x)) draft.x = raw.x
  if (Number.isFinite(raw.y)) draft.y = raw.y
  return draft
}

function requireBoardId(args) {
  return requireString(args.boardId, 'boardId', { max: 120 })
}

function append(board, drafts) {
  const added = []
  for (const draft of drafts) {
    const node = { id: nextNodeId(board.nodes), ...draft }
    board.nodes.push(node)
    added.push(node)
  }
  return added
}

const TOOL_DESCRIPTIONS = {
  create:
    'Create a whiteboard from a spoken plan, brainstorm, retro or project sketch. Groups become columns; notes become sticky cards; actions and milestones are typed cards. Returns the board id used by every other whiteboard tool.',
  addNotes:
    'Add sticky notes, action items or milestones to an existing whiteboard. Pass a group title to file each card; missing groups are created automatically.',
  updateNote:
    'Edit one card in place: text, owner, status, date/phase, detail or group. Use it to refine a plan instead of rebuilding the board.',
  moveNotes:
    'Move cards between groups or reorder them inside a group. Optionally pin an absolute x/y position for the HTML canvas view.',
  groupNotes:
    'Create a named theme group and assign existing cards to it in one call — the fastest way to cluster a brainstorm by theme.',
  linkNotes:
    'Draw relations between cards (depends on, blocks, supports). Endpoints accept card ids or unique exact card text.',
  plan:
    'Append a timeline (milestones in order) or a list of action items to a board, turning discussion into dated phases and owners.',
  read: 'Read a whiteboard as Markdown plus its version history. Use it before editing a board you did not just create.',
  exportBoard:
    'Export a whiteboard. markdown = document, outline = slide outline, html = self-contained interactive board opened in a browser, svg = vector image of the whole canvas.',
  list: 'List whiteboards in this profile with their version and card counts.',
}

export function registerTools(ctx, store) {
  ctx.tools.register({
    name: 'whiteboard_create',
    description: TOOL_DESCRIPTIONS.create,
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['title'],
      properties: {
        title: { type: 'string', description: 'Board title.' },
        summary: { type: 'string', description: 'One-line framing of the board.' },
        groups: {
          type: 'array',
          description: 'Columns in display order.',
          items: {
            type: 'object',
            additionalProperties: false,
            required: ['title'],
            properties: { title: { type: 'string' }, color: { type: 'string' } },
          },
        },
        notes: { type: 'array', description: 'Initial cards.', items: NOTE_DRAFT },
        edges: { type: 'array', description: 'Initial relations.', items: EDGE_DRAFT },
      },
    },
    output: { schema: SUMMARY, render: (_args, value) => text(value.message) },
    async execute(args, exec) {
      assertActive(exec)
      const title = requireString(args.title, 'title', { max: 200 })
      const summaryText = requireString(args.summary, 'summary', { optional: true, max: 2000 })
      const groups = requireArray(args.groups, 'groups', { optional: true })
      const notes = requireArray(args.notes, 'notes', { optional: true })
      const edges = requireArray(args.edges, 'edges', { optional: true })
      const board = await store.create({
        title,
        summary: summaryText ?? '',
        build(current) {
          for (const raw of groups) {
            if (raw === null || typeof raw !== 'object') throw new Error('groups[] must be objects')
            ensureGroup(current, requireString(raw.title, 'groups[].title', { max: 120 }), raw.color)
          }
          append(current, notes.map((raw, index) => draftFor(current, raw, `notes[${index}]`)))
          for (const raw of edges) {
            if (raw === null || typeof raw !== 'object') throw new Error('edges[] must be objects')
            const from = resolveNode(current, raw.from)
            const to = resolveNode(current, raw.to)
            if (!from || !to) throw new Error(`edge endpoint not found: ${raw.from} -> ${raw.to}`)
            current.edges.push({ id: nextEdgeId(current.edges), from: from.id, to: to.id, ...(raw.label ? { label: String(raw.label) } : {}), ...(ARROWS.includes(raw.arrow) && raw.arrow !== 'end' ? { arrow: raw.arrow } : {}) })
          }
        },
      })
      return summary(board, `Created board ${board.id} "${board.title}" with ${board.nodes.length} cards.\n` + compact(board))
    },
  })

  ctx.tools.register({
    name: 'whiteboard_add_notes',
    description: TOOL_DESCRIPTIONS.addNotes,
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['boardId', 'notes'],
      properties: {
        boardId: { type: 'string' },
        notes: { type: 'array', items: NOTE_DRAFT },
      },
    },
    output: { schema: SUMMARY, render: (_args, value) => text(value.message) },
    async execute(args, exec) {
      assertActive(exec)
      const boardId = requireBoardId(args)
      const raw = requireArray(args.notes, 'notes')
      if (raw.length === 0) throw new Error('notes must not be empty')
      const board = await store.update(boardId, (current) => {
        const added = append(current, raw.map((item, index) => draftFor(current, item, `notes[${index}]`)))
        return `added ${added.length} card(s): ${added.map((node) => node.id).join(', ')}`
      })
      return summary(board, `Added ${raw.length} card(s) to ${board.id}.\n` + compact(board))
    },
  })

  ctx.tools.register({
    name: 'whiteboard_update_note',
    description: TOOL_DESCRIPTIONS.updateNote,
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['boardId', 'noteId'],
      properties: {
        boardId: { type: 'string' },
        noteId: { type: 'string', description: 'Card id, or unique exact card text.' },
        text: { type: 'string' },
        owner: { type: 'string' },
        status: { type: 'string', enum: ['todo', 'doing', 'done'] },
        when: { type: 'string' },
        detail: { type: 'string' },
        group: { type: 'string', description: 'Move to this group title.' },
        shape: { type: 'string', enum: SHAPES, description: 'Change the canvas shape.' },
        fill: { type: 'string', description: 'Hex fill color; empty string resets to the default.' },
        kind: { type: 'string', enum: ['sticky', 'action', 'milestone'] },
      },
    },
    output: { schema: SUMMARY, render: (_args, value) => text(value.message) },
    async execute(args, exec) {
      assertActive(exec)
      const boardId = requireBoardId(args)
      let targetId
      const board = await store.update(boardId, (current) => {
        const node = resolveNode(current, args.noteId)
        if (!node) throw new Error(`card not found: ${args.noteId}`)
        targetId = node.id
        const changed = []
        if (args.text !== undefined) {
          node.text = requireString(args.text, 'text', { max: 2000 })
          changed.push('text')
        }
        if (args.owner !== undefined) {
          const owner = requireString(args.owner, 'owner', { optional: true, max: 80 })
          if (owner) node.owner = owner.replace(/^@/, '')
          else delete node.owner
          changed.push('owner')
        }
        if (args.status !== undefined) {
          const status = assertStatus(args.status)
          if (status) node.status = status
          else delete node.status
          changed.push('status')
        }
        if (args.when !== undefined) {
          const when = requireString(args.when, 'when', { optional: true, max: 80 })
          if (when) node.when = when
          else delete node.when
          changed.push('when')
        }
        if (args.detail !== undefined) {
          const detail = requireString(args.detail, 'detail', { optional: true, max: 4000 })
          if (detail) node.detail = detail
          else delete node.detail
          changed.push('detail')
        }
        if (args.group !== undefined) {
          const groupTitle = requireString(args.group, 'group', { optional: true, max: 120 })
          const group = groupTitle ? ensureGroup(current, groupTitle) : undefined
          placeNode(current, node, group ? group.id : null)
          changed.push('group')
        }
        if (args.shape !== undefined) {
          const shape = assertShape(args.shape)
          if (shape) node.shape = shape
          else delete node.shape
          changed.push('shape')
        }
        if (args.fill !== undefined) {
          const fill = assertFill(args.fill)
          if (fill) node.fill = fill
          else delete node.fill
          changed.push('fill')
        }
        if (args.kind !== undefined) {
          node.kind = assertKind(args.kind)
          changed.push('kind')
        }
        if (changed.length === 0) return false
        return `updated ${node.id} (${changed.join(', ')})`
      })
      const node = board.nodes.find((item) => item.id === targetId)
      return summary(board, `Updated ${targetId} on ${board.id}.\n${node ? `- ${node.text}` : ''}`)
    },
  })

  ctx.tools.register({
    name: 'whiteboard_move_notes',
    description: TOOL_DESCRIPTIONS.moveNotes,
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['boardId', 'moves'],
      properties: {
        boardId: { type: 'string' },
        moves: {
          type: 'array',
          items: {
            type: 'object',
            additionalProperties: false,
            required: ['noteId'],
            properties: {
              noteId: { type: 'string' },
              group: { type: 'string', description: 'Target group title, or "" to ungroup.' },
              index: { type: 'integer', description: 'Zero-based position inside the target group.' },
              x: { type: 'number' },
              y: { type: 'number' },
            },
          },
        },
      },
    },
    output: { schema: SUMMARY, render: (_args, value) => text(value.message) },
    async execute(args, exec) {
      assertActive(exec)
      const boardId = requireBoardId(args)
      const moves = requireArray(args.moves, 'moves')
      if (moves.length === 0) throw new Error('moves must not be empty')
      const board = await store.update(boardId, (current) => {
        const lines = []
        for (const move of moves) {
          if (move === null || typeof move !== 'object') throw new Error('moves[] must be objects')
          const node = resolveNode(current, move.noteId)
          if (!node) throw new Error(`card not found: ${move.noteId}`)
          const groupTitle = requireString(move.group, 'moves[].group', { optional: true, max: 120 })
          const group = groupTitle ? ensureGroup(current, groupTitle) : undefined
          placeNode(current, node, group ? group.id : null, Number.isInteger(move.index) ? move.index : undefined)
          if (Number.isFinite(move.x)) node.x = move.x
          if (Number.isFinite(move.y)) node.y = move.y
          lines.push(`${node.id} -> ${group ? group.title : 'ungrouped'}${Number.isInteger(move.index) ? `#${move.index}` : ''}`)
        }
        return `moved ${lines.length} card(s): ${lines.join('; ')}`
      })
      return summary(board, `Moved ${moves.length} card(s) on ${board.id}.\n` + compact(board))
    },
  })

  ctx.tools.register({
    name: 'whiteboard_group_notes',
    description: TOOL_DESCRIPTIONS.groupNotes,
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['boardId', 'group', 'noteIds'],
      properties: {
        boardId: { type: 'string' },
        group: { type: 'string', description: 'Group title; created when missing.' },
        noteIds: { type: 'array', items: { type: 'string' } },
        color: { type: 'string' },
      },
    },
    output: { schema: SUMMARY, render: (_args, value) => text(value.message) },
    async execute(args, exec) {
      assertActive(exec)
      const boardId = requireBoardId(args)
      const title = requireString(args.group, 'group', { max: 120 })
      const noteIds = requireArray(args.noteIds, 'noteIds')
      if (noteIds.length === 0) throw new Error('noteIds must not be empty')
      const board = await store.update(boardId, (current) => {
        const group = ensureGroup(current, title, args.color)
        for (const reference of noteIds) {
          const node = resolveNode(current, reference)
          if (!node) throw new Error(`card not found: ${reference}`)
          placeNode(current, node, group.id)
        }
        return `grouped ${noteIds.length} card(s) into "${group.title}"`
      })
      return summary(board, `Grouped ${noteIds.length} card(s) under "${title}" on ${board.id}.\n` + compact(board))
    },
  })

  ctx.tools.register({
    name: 'whiteboard_link_notes',
    description: TOOL_DESCRIPTIONS.linkNotes,
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['boardId', 'edges'],
      properties: { boardId: { type: 'string' }, edges: { type: 'array', items: EDGE_DRAFT } },
    },
    output: { schema: SUMMARY, render: (_args, value) => text(value.message) },
    async execute(args, exec) {
      assertActive(exec)
      const boardId = requireBoardId(args)
      const raw = requireArray(args.edges, 'edges')
      if (raw.length === 0) throw new Error('edges must not be empty')
      const board = await store.update(boardId, (current) => {
        let added = 0
        for (const edge of raw) {
          if (edge === null || typeof edge !== 'object') throw new Error('edges[] must be objects')
          const from = resolveNode(current, edge.from)
          const to = resolveNode(current, edge.to)
          if (!from || !to) throw new Error(`edge endpoint not found: ${edge.from} -> ${edge.to}`)
          const exists = current.edges.some((item) => item.from === from.id && item.to === to.id && (item.label ?? '') === (edge.label ?? ''))
          if (exists) continue
          current.edges.push({ id: nextEdgeId(current.edges), from: from.id, to: to.id, ...(edge.label ? { label: String(edge.label) } : {}), ...(ARROWS.includes(edge.arrow) && edge.arrow !== 'end' ? { arrow: edge.arrow } : {}) })
          added += 1
        }
        return `linked ${added} relation(s)`
      })
      return summary(board, `Linked ${raw.length} relation(s) on ${board.id} (${board.edges.length} total).`)
    },
  })

  ctx.tools.register({
    name: 'whiteboard_plan',
    description: TOOL_DESCRIPTIONS.plan,
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['boardId', 'kind', 'items'],
      properties: {
        boardId: { type: 'string' },
        kind: { type: 'string', enum: ['timeline', 'actions'] },
        items: {
          type: 'array',
          items: {
            type: 'object',
            additionalProperties: false,
            required: ['text'],
            properties: {
              text: { type: 'string' },
              when: { type: 'string' },
              owner: { type: 'string' },
              status: { type: 'string', enum: ['todo', 'doing', 'done'] },
              detail: { type: 'string' },
              group: { type: 'string' },
            },
          },
        },
      },
    },
    output: { schema: SUMMARY, render: (_args, value) => text(value.message) },
    async execute(args, exec) {
      assertActive(exec)
      const boardId = requireBoardId(args)
      const kind = args.kind === 'timeline' ? 'milestone' : args.kind === 'actions' ? 'action' : undefined
      if (!kind) throw new Error('kind must be "timeline" or "actions"')
      const items = requireArray(args.items, 'items')
      if (items.length === 0) throw new Error('items must not be empty')
      const board = await store.update(boardId, (current) => {
        const drafts = items.map((item, index) => {
          const draft = draftFor(current, { ...item, kind }, `items[${index}]`)
          return draft
        })
        const added = append(current, drafts)
        return `added ${added.length} ${kind}(s): ${added.map((node) => node.id).join(', ')}`
      })
      const added = board.nodes.slice(-items.length).map((node) => node.id)
      return summary(board, `Added ${items.length} ${args.kind} card(s) to ${board.id}: ${added.join(', ')}.`)
    },
  })

  ctx.tools.register({
    name: 'whiteboard_read',
    description: TOOL_DESCRIPTIONS.read,
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['boardId'],
      properties: {
        boardId: { type: 'string' },
        region: { type: 'string', description: '"selection" = only the cards the user framed with the mouse on the canvas panel; omit to read the whole board.' },
      },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        required: ['boardId', 'version', 'markdown', 'versions'],
        properties: {
          boardId: { type: 'string' },
          version: { type: 'integer' },
          markdown: { type: 'string' },
          versions: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['version', 'at', 'note'],
              properties: { version: { type: 'integer' }, at: { type: 'string' }, note: { type: 'string' } },
            },
          },
        },
      },
      render: (_args, value) => text(value.markdown),
    },
    async execute(args, exec) {
      assertActive(exec)
      const board = await store.read(requireBoardId(args))
      const versions = await store.versions(board.id)
      if (String(args.region ?? '').toLowerCase() === 'selection') {
        const picked = await store.readSelection(board.id)
        if (!picked || (picked.nodeIds.length === 0 && !picked.region)) throw new Error('nothing is framed on the canvas; ask the user to drag a box around the area first')
        const geometry = computeGeometry(board)
        const inside = new Set(picked.nodeIds)
        if (picked.region) {
          const { x, y, w, h } = picked.region
          for (const node of board.nodes) {
            const box = geometry.nodes[node.id]
            if (box && box.x < x + w && box.x + box.w > x && box.y < y + h && box.y + box.h > y) inside.add(node.id)
          }
        }
        const subset = { ...board, nodes: board.nodes.filter((node) => inside.has(node.id)), edges: board.edges.filter((edge) => inside.has(edge.from) && inside.has(edge.to)) }
        subset.groups = board.groups.filter((group) => subset.nodes.some((node) => node.groupId === group.id))
        const list = subset.nodes.map((node) => `- ${node.id} [${node.kind}${node.shape ? `/${node.shape}` : ''}] ${node.text}${node.owner ? ` @${node.owner}` : ''}${node.when ? ` (${node.when})` : ''}`).join('\n')
        return {
          boardId: board.id,
          version: board.version,
          markdown: `> 用户在画布上框选了 ${subset.nodes.length} 张卡片（${picked.at}）。只围绕这部分回答。\n\n${list}\n\n${toMarkdown(subset)}`,
          versions: versions.slice(0, 20),
        }
      }
      return {
        boardId: board.id,
        version: board.version,
        markdown: `${toMarkdown(board)}\n_历史版本：${versions.map((item) => `v${item.version} ${item.note}`).join(' · ')}_`,
        versions: versions.slice(0, 20),
      }
    },
  })

  ctx.tools.register({
    name: 'whiteboard_export',
    description: TOOL_DESCRIPTIONS.exportBoard,
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['boardId', 'format'],
      properties: {
        boardId: { type: 'string' },
        format: { type: 'string', enum: ['markdown', 'outline', 'html', 'svg'] },
        outPath: { type: 'string', description: 'Optional absolute output path; defaults under $DSH_HOME/dsh-whiteboards/exports.' },
      },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        required: ['boardId', 'version', 'format', 'path', 'bytes', 'message'],
        properties: {
          boardId: { type: 'string' },
          version: { type: 'integer' },
          format: { type: 'string' },
          path: { type: 'string' },
          bytes: { type: 'integer' },
          message: { type: 'string' },
        },
      },
      render: (_args, value) => text(value.message),
    },
    async execute(args, exec) {
      assertActive(exec)
      const board = await store.read(requireBoardId(args))
      const format = requireString(args.format, 'format')
      if (!['markdown', 'outline', 'html', 'svg'].includes(format)) throw new Error('format must be markdown, outline, html or svg')
      const outPath = requireString(args.outPath, 'outPath', { optional: true, max: 1000 })
      const content = format === 'html' ? toHtml(board) : format === 'svg' ? renderSvg(board) : format === 'outline' ? toOutline(board) : toMarkdown(board)
      const written = await store.writeExport(board, format, content, outPath)
      return {
        boardId: board.id,
        version: board.version,
        format,
        path: written.path,
        bytes: written.bytes,
        message: `Exported ${format} (v${board.version}) to:\n${written.path}\n${format === 'html' ? 'Open it in any browser: the board is draggable and editable in place.' : format === 'svg' ? 'Vector image of the whole canvas (open in a browser, or import into Figma/Miro/Lucid; PNG: use the 导出 PNG button in the panel).' : 'Markdown ready to paste into a document.'}`,
      }
    },
  })

  ctx.tools.register({
    name: 'whiteboard_list',
    description: TOOL_DESCRIPTIONS.list,
    parameters: { type: 'object', additionalProperties: false, properties: {} },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        required: ['boards'],
        properties: {
          boards: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['boardId', 'title', 'version', 'counts'],
              properties: {
                boardId: { type: 'string' },
                title: { type: 'string' },
                version: { type: 'integer' },
                counts: COUNTS,
              },
            },
          },
        },
      },
      render: (_args, value) =>
        text(
          value.boards.length === 0
            ? 'No whiteboards yet. Use whiteboard_create.'
            : value.boards.map((board) => `- ${board.boardId} v${board.version} "${board.title}" (${board.counts.notes} notes, ${board.counts.actions} actions, ${board.counts.milestones} milestones)`).join('\n'),
        ),
    },
    async execute(_args, exec) {
      assertActive(exec)
      const boards = await store.list()
      return {
        boards: boards.map((board) => ({ boardId: board.boardId, title: board.title, version: board.version, counts: board.counts })),
      }
    },
  })

  ctx.tools.register({
    name: 'whiteboard_delete',
    description: 'Delete cards (with the arrows attached to them), single arrows, or whole groups. Deleting a group keeps its cards and just un-groups them unless deleteCards is true.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['boardId'],
      properties: {
        boardId: { type: 'string' },
        notes: { type: 'array', items: { type: 'string' }, description: 'Card ids (n3) or unique exact card texts.' },
        edges: { type: 'array', items: { type: 'string' }, description: 'Arrow ids (e2).' },
        groups: { type: 'array', items: { type: 'string' }, description: 'Group titles.' },
        deleteCards: { type: 'boolean', description: 'With groups: also delete the cards inside (default false).' },
      },
    },
    output: { schema: SUMMARY, render: (_args, value) => text(value.message) },
    async execute(args, exec) {
      assertActive(exec)
      const boardId = requireBoardId(args)
      const notes = requireArray(args.notes, 'notes', { optional: true })
      const edges = requireArray(args.edges, 'edges', { optional: true })
      const groups = requireArray(args.groups, 'groups', { optional: true })
      if (notes.length + edges.length + groups.length === 0) throw new Error('nothing to delete: pass notes, edges or groups')
      const report = []
      const board = await store.update(boardId, (current) => {
        const doomed = new Set()
        for (const reference of notes) {
          const node = resolveNode(current, reference)
          if (!node) throw new Error(`card not found: ${reference}`)
          doomed.add(node.id)
        }
        for (const title of groups) {
          const group = findGroup(current, title)
          if (!group) throw new Error(`group not found: ${title}`)
          for (const node of current.nodes) {
            if (node.groupId !== group.id) continue
            if (args.deleteCards === true) doomed.add(node.id)
            else delete node.groupId
          }
          current.groups = current.groups.filter((item) => item.id !== group.id)
          report.push(`group "${group.title}"`)
        }
        const before = current.edges.length
        current.edges = current.edges.filter((edge) => !edges.includes(edge.id) && !doomed.has(edge.from) && !doomed.has(edge.to))
        current.nodes = current.nodes.filter((node) => !doomed.has(node.id))
        report.push(`${doomed.size} card(s)`, `${before - current.edges.length} arrow(s)`)
        return `deleted ${report.join(', ')}`
      })
      return summary(board, `Deleted ${report.join(', ')} on ${board.id}.\n` + compact(board))
    },
  })

  ctx.tools.register({
    name: 'whiteboard_rollback',
    description: 'Restore an earlier version of a whiteboard (see versions in whiteboard_read). The current state is kept in history as the version before the restore, so a rollback can itself be undone.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['boardId', 'version'],
      properties: { boardId: { type: 'string' }, version: { type: 'integer' } },
    },
    output: { schema: SUMMARY, render: (_args, value) => text(value.message) },
    async execute(args, exec) {
      assertActive(exec)
      const board = await store.rollback(requireBoardId(args), args.version)
      return summary(board, `Restored v${args.version} as the new v${board.version}.\n` + compact(board))
    },
  })

  ctx.tools.register({
    name: 'whiteboard_arrange',
    description:
      'Re-lay out every card on the canvas. columns = back to one column per group (clears pinned positions); grid = tidy rows; timeline = milestones/dated cards left-to-right by their date, the rest underneath; flow = left-to-right layers following the arrows (use after whiteboard_link_notes for flowcharts).',
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['boardId', 'layout'],
      properties: { boardId: { type: 'string' }, layout: { type: 'string', enum: LAYOUTS } },
    },
    output: { schema: SUMMARY, render: (_args, value) => text(value.message) },
    async execute(args, exec) {
      assertActive(exec)
      const layout = requireString(args.layout, 'layout')
      if (!LAYOUTS.includes(layout)) throw new Error(`layout must be one of ${LAYOUTS.join(', ')}`)
      const board = await store.update(requireBoardId(args), (current) => {
        if (current.nodes.length === 0) return false
        arrange(current, layout)
        return `arranged as ${layout}`
      })
      return summary(board, `Arranged ${board.nodes.length} card(s) as ${layout}.`)
    },
  })

}

/** Compact, id-bearing digest so the model can act on the next call. */
function compact(board) {
  const groups = board.groups.map((group) => {
    const nodes = board.nodes.filter((node) => node.groupId === group.id)
    return `## ${group.title}\n${nodes.map((node) => `- ${node.id} ${node.text}`).join('\n')}`
  })
  const loose = board.nodes.filter((node) => !board.groups.some((group) => group.id === node.groupId))
  if (loose.length > 0) groups.push(`## 未分组\n${loose.map((node) => `- ${node.id} ${node.text}`).join('\n')}`)
  return groups.join('\n')
}
