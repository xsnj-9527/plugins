/**
 * dsh-whiteboards browser half: a "Whiteboards" entry in the left sidebar and
 * the board canvas it opens in the main column. Data comes from the Host
 * routes registered by index.js; edits autosave back and create a new version.
 */
window.__ModuleLoader__.load({
  id: 'dsh-whiteboards',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useCallback, useEffect, useRef, useState } = React

    const API = '/plugins/dsh-whiteboards/state'
    const NS = 'whiteboards'

    const CSS = `
      .wb-root { height: 100%; min-height: 0; display: flex; flex-direction: column;
        background: var(--dsw-alias-bg-base, #fff); color: var(--dsw-alias-label-primary, #1b1f24); }
      .wb-bar { display: flex; align-items: center; gap: 10px; padding: 12px 20px;
        border-bottom: 1px solid var(--dsw-alias-border-l4, #e6e8eb); flex-wrap: wrap; }
      .wb-title { font-size: 15px; font-weight: 600; margin: 0; }
      .wb-muted { color: var(--dsw-alias-label-secondary, #6e7781); font-size: 12px; }
      .wb-spacer { flex: 1; }
      .wb-btn { font: inherit; font-size: 12px; padding: 5px 10px; border-radius: 6px; cursor: pointer;
        border: 1px solid var(--dsw-alias-border-l4, #e6e8eb); background: transparent;
        color: var(--dsw-alias-label-primary, #1b1f24); }
      .wb-btn:hover { background: var(--dsw-alias-bg-layer-2, #f2f3f5); }
      .wb-btn.primary { background: #4d6bfe; border-color: #4d6bfe; color: #fff; }
      .wb-select { font: inherit; font-size: 12px; padding: 5px 8px; border-radius: 6px;
        border: 1px solid var(--dsw-alias-border-l4, #e6e8eb);
        background: var(--dsw-alias-bg-base, #fff); color: inherit; max-width: 260px; }
      .wb-body { flex: 1; min-height: 0; overflow: auto; padding: 16px 20px 40px;
        background: var(--dsw-alias-bg-layer-1, #f7f8fa); }
      .wb-columns { display: flex; gap: 14px; align-items: flex-start; min-height: 60%; }
      .wb-col { width: 250px; flex: 0 0 250px; border-radius: 10px; padding: 10px;
        background: var(--dsw-alias-bg-base, #fff); border: 1px solid var(--dsw-alias-border-l4, #e6e8eb);
        border-top: 3px solid #4d6bfe; min-height: 120px; }
      .wb-col.over { background: var(--dsw-alias-bg-layer-2, #eef2ff); }
      .wb-col h3 { display: flex; justify-content: space-between; gap: 8px; margin: 0 0 8px;
        font-size: 12px; font-weight: 600; }
      .wb-col h3 span { color: var(--dsw-alias-label-secondary, #6e7781); font-weight: 400; }
      .wb-card { position: relative; border-radius: 8px; padding: 8px 22px 8px 10px; margin-bottom: 8px;
        background: #fffbeb; border: 1px solid #fde68a; font-size: 13px; line-height: 1.45;
        box-shadow: 0 1px 2px rgba(0,0,0,.04); }
      .wb-card.action { background: #eff6ff; border-color: #bfdbfe; }
      .wb-card.milestone { background: #f0fdf4; border-color: #bbf7d0; }
      .wb-card.dragging { opacity: .45; }
      .wb-text { outline: none; white-space: pre-wrap; word-break: break-word; }
      .wb-text:focus { background: rgba(255,255,255,.6); border-radius: 4px; }
      .wb-tags { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 6px; }
      .wb-tag { font-size: 10px; padding: 0 6px; border-radius: 999px;
        border: 1px solid var(--dsw-alias-border-l4, #e6e8eb);
        background: var(--dsw-alias-bg-base, #fff); color: var(--dsw-alias-label-secondary, #6e7781); }
      .wb-del { position: absolute; top: 2px; right: 4px; border: 0; background: transparent;
        color: #b6bcc4; cursor: pointer; font-size: 14px; line-height: 1; padding: 2px; }
      .wb-del:hover { color: #e11d48; }
      .wb-done { display: flex; align-items: center; gap: 5px; margin-top: 6px; font-size: 11px;
        color: var(--dsw-alias-label-secondary, #6e7781); cursor: pointer; }
      .wb-empty { margin: 48px auto; max-width: 460px; text-align: center; line-height: 1.9;
        color: var(--dsw-alias-label-secondary, #6e7781); font-size: 13px; }
      .wb-tabs { display: inline-flex; border: 1px solid var(--dsw-alias-border-l4, #e6e8eb); border-radius: 6px; overflow: hidden; }
      .wb-tab { font: inherit; font-size: 12px; padding: 4px 10px; border: 0; cursor: pointer; background: transparent; color: inherit; }
      .wb-tab.on { background: #4d6bfe; color: #fff; }
      .wb-btn.on { background: #eef2ff; border-color: #4d6bfe; color: #3b54d9; }
      .wb-tools { display: flex; align-items: center; gap: 8px; padding: 8px 20px; flex-wrap: wrap;
        border-bottom: 1px solid var(--dsw-alias-border-l4, #e6e8eb); font-size: 12px; }
      .wb-swatch { width: 16px; height: 16px; border-radius: 50%; border: 1px solid rgba(0,0,0,.2); cursor: pointer; padding: 0; }
      .wb-canvas-wrap { position: relative; display: inline-block; background: #fff; border-radius: 10px;
        border: 1px solid var(--dsw-alias-border-l4, #e6e8eb); outline: none; }
      .wb-canvas-wrap svg { display: block; touch-action: none; user-select: none; }
      .wb-edit { position: absolute; box-sizing: border-box; resize: none; font: inherit; font-size: 13px; padding: 6px 8px;
        border: 2px solid #4d6bfe; border-radius: 8px; background: #fff; color: #1b1f24; z-index: 2; }
      .wb-hint { font-size: 12px; color: var(--dsw-alias-label-secondary, #6e7781); margin: 6px 2px 0; }
      .wb-error { margin: 12px 20px; padding: 10px 12px; border-radius: 8px; font-size: 12px;
        border: 1px solid #fecaca; background: #fef2f2; color: #b91c1c; white-space: pre-wrap; }
    `

    function request(url, options) {
      return fetch(url, { credentials: 'same-origin', ...options }).then(async (response) => {
        const text = await response.text()
        let payload
        try {
          payload = JSON.parse(text)
        } catch {
          throw new Error(`服务端返回了非 JSON 响应（HTTP ${response.status}）。若刚安装/升级插件，请刷新页面后重试。`)
        }
        if (!response.ok) throw new Error(payload.error || `HTTP ${response.status}`)
        return payload
      })
    }

    function nextNodeId(nodes) {
      let max = 0
      for (const node of nodes) {
        const match = /^n(\d+)$/.exec(String(node.id))
        if (match) max = Math.max(max, Number(match[1]))
      }
      return `n${max + 1}`
    }

    function groupColumns(board) {
      const columns = board.groups.map((group) => ({ id: group.id, title: group.title, color: group.color, nodes: [] }))
      const loose = { id: '', title: '未分组', color: '#94a3b8', nodes: [] }
      for (const node of board.nodes) {
        const column = columns.find((item) => item.id === node.groupId) || loose
        column.nodes.push(node)
      }
      if (loose.nodes.length > 0 || columns.length === 0) columns.push(loose)
      return columns
    }

    const SHAPE_LABEL = { rect: '矩形', ellipse: '椭圆', diamond: '菱形(判断)', database: '数据库', text: '纯文字' }
    const SWATCHES = ['#fff7cc', '#ffd9d9', '#d9f2dd', '#d9e8ff', '#ead9ff', '#e5e7eb']

    function nextEdgeId(edges) {
      let max = 0
      for (const edge of edges) {
        const match = /^e(\d+)$/.exec(String(edge.id))
        if (match) max = Math.max(max, Number(match[1]))
      }
      return `e${max + 1}`
    }

    function clip(box, tx, ty) {
      const cx = box.x + box.w / 2
      const cy = box.y + box.h / 2
      const dx = tx - cx
      const dy = ty - cy
      if (dx === 0 && dy === 0) return { x: cx, y: cy }
      const hw = box.w / 2
      const hh = box.h / 2
      let t
      if (box.shape === 'ellipse') t = 1 / Math.sqrt((dx * dx) / (hw * hw) + (dy * dy) / (hh * hh))
      else if (box.shape === 'diamond') t = 1 / (Math.abs(dx) / hw + Math.abs(dy) / hh)
      else t = Math.min(dx !== 0 ? hw / Math.abs(dx) : Infinity, dy !== 0 ? hh / Math.abs(dy) : Infinity)
      return { x: cx + dx * t, y: cy + dy * t }
    }

    /** Re-derive arrows, section frames and canvas size after a local drag (the server recomputes on save). */
    function refreshGeometry(board) {
      const geo = board.geometry
      if (!geo) return geo
      const nodes = geo.nodes
      const edges = []
      for (const edge of board.edges) {
        const a = nodes[edge.from]
        const b = nodes[edge.to]
        if (!a || !b) continue
        const from = clip(a, b.x + b.w / 2, b.y + b.h / 2)
        const to = clip(b, a.x + a.w / 2, a.y + a.h / 2)
        edges.push({ id: edge.id, from: edge.from, to: edge.to, label: edge.label || '', arrow: edge.arrow || 'end', x1: from.x, y1: from.y, x2: to.x, y2: to.y })
      }
      const sections = geo.sections.map((section) => {
        const members = board.nodes.filter((node) => node.groupId === section.id).map((node) => nodes[node.id]).filter(Boolean)
        if (members.length === 0) return section
        const x0 = Math.min(...members.map((m) => m.x)) - 16
        const y0 = Math.min(...members.map((m) => m.y)) - 40
        return { ...section, x: x0, y: y0, w: Math.max(...members.map((m) => m.x + m.w)) + 16 - x0, h: Math.max(...members.map((m) => m.y + m.h)) + 16 - y0 }
      })
      let width = 800
      let height = 480
      for (const box of [...Object.values(nodes), ...sections]) {
        width = Math.max(width, box.x + box.w + 60)
        height = Math.max(height, box.y + box.h + 60)
      }
      return { ...geo, edges, sections, width: Math.ceil(width), height: Math.ceil(height) }
    }

    function download(name, blob) {
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = name
      document.body.appendChild(link)
      link.click()
      link.remove()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    }

    function serializeCanvas(svg) {
      const clone = svg.cloneNode(true)
      clone.querySelectorAll('.wb-ui').forEach((element) => element.remove())
      clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
      const box = svg.viewBox.baseVal
      clone.setAttribute('width', String(box.width))
      clone.setAttribute('height', String(box.height))
      return new XMLSerializer().serializeToString(clone)
    }

    function exportSvg(svg, title) {
      download(`${title || 'whiteboard'}.svg`, new Blob([serializeCanvas(svg)], { type: 'image/svg+xml' }))
    }

    function exportPng(svg, title) {
      const text = serializeCanvas(svg)
      const box = svg.viewBox.baseVal
      const image = new Image()
      image.onload = () => {
        const canvas = document.createElement('canvas')
        canvas.width = box.width * 2
        canvas.height = box.height * 2
        const context = canvas.getContext('2d')
        context.scale(2, 2)
        context.drawImage(image, 0, 0)
        canvas.toBlob((blob) => blob && download(`${title || 'whiteboard'}.png`, blob), 'image/png')
      }
      image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(text)}`
    }

    function Canvas({ board, zoom, sel, setSel, linkMode, setLinkMode, patchLocal, commit, mutate, svgRef }) {
      const geo = board.geometry
      const [band, setBand] = useState(null)
      const [editing, setEditing] = useState(null)
      const dragState = useRef(null)
      if (!geo) return h('div', { className: 'wb-empty' }, '画布数据缺失，请点“刷新”。')

      const point = (event) => {
        const rect = svgRef.current.getBoundingClientRect()
        return { x: (event.clientX - rect.left) / zoom, y: (event.clientY - rect.top) / zoom }
      }
      const toggle = (list, id) => (list.includes(id) ? list.filter((item) => item !== id) : [...list, id])

      const onDown = (event) => {
        if (editing) return
        const nodeEl = event.target.closest ? event.target.closest('[data-node]') : null
        const edgeEl = event.target.closest ? event.target.closest('[data-edge]') : null
        const p = point(event)
        if (nodeEl) {
          const id = nodeEl.getAttribute('data-node')
          if (linkMode) {
            if (linkMode === true) setLinkMode(id)
            else if (linkMode !== id) {
              mutate((next) => {
                next.edges.push({ id: nextEdgeId(next.edges), from: linkMode, to: id })
                next.geometry = refreshGeometry(next)
              })
              setLinkMode(false)
            }
            return
          }
          const nodes = event.shiftKey ? toggle(sel.nodes, id) : sel.nodes.includes(id) ? sel.nodes : [id]
          setSel({ nodes, edge: null, region: null })
          dragState.current = { kind: 'move', start: p, ids: nodes, origin: Object.fromEntries(nodes.map((nid) => [nid, { x: geo.nodes[nid].x, y: geo.nodes[nid].y }])), moved: false }
        } else if (edgeEl) {
          setSel({ nodes: [], edge: edgeEl.getAttribute('data-edge'), region: null })
        } else {
          dragState.current = { kind: 'band', start: p }
          setBand({ x: p.x, y: p.y, w: 0, h: 0 })
          if (!event.shiftKey) setSel({ nodes: [], edge: null, region: null })
        }
        if (svgRef.current.setPointerCapture && event.pointerId !== undefined) {
          try { svgRef.current.setPointerCapture(event.pointerId) } catch { /* ignore */ }
        }
      }

      const onMove = (event) => {
        const drag = dragState.current
        if (!drag) return
        const p = point(event)
        if (drag.kind === 'move') {
          const dx = Math.round(p.x - drag.start.x)
          const dy = Math.round(p.y - drag.start.y)
          if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 3) return
          drag.moved = true
          patchLocal((next) => {
            for (const id of drag.ids) {
              const from = drag.origin[id]
              const x = Math.max(0, from.x + dx)
              const y = Math.max(0, from.y + dy)
              const node = next.nodes.find((item) => item.id === id)
              if (node) { node.x = x; node.y = y }
              next.geometry.nodes[id] = { ...next.geometry.nodes[id], x, y }
            }
            next.geometry = refreshGeometry(next)
          })
        } else if (drag.kind === 'band') {
          setBand({ x: Math.min(drag.start.x, p.x), y: Math.min(drag.start.y, p.y), w: Math.abs(p.x - drag.start.x), h: Math.abs(p.y - drag.start.y) })
        }
      }

      const onUp = () => {
        const drag = dragState.current
        dragState.current = null
        if (!drag) return
        if (drag.kind === 'move' && drag.moved) commit()
        if (drag.kind === 'band') {
          const rect = band
          setBand(null)
          if (rect && rect.w > 4 && rect.h > 4) {
            const hit = board.nodes.filter((node) => {
              const box = geo.nodes[node.id]
              return box && box.x < rect.x + rect.w && box.x + box.w > rect.x && box.y < rect.y + rect.h && box.y + box.h > rect.y
            }).map((node) => node.id)
            setSel({ nodes: hit, edge: null, region: rect })
          }
        }
      }

      const startEdit = (event) => {
        const nodeEl = event.target.closest ? event.target.closest('[data-node]') : null
        if (!nodeEl) return
        setEditing(nodeEl.getAttribute('data-node'))
      }

      const finishEdit = (id, text) => {
        setEditing(null)
        const value = String(text || '').trim()
        const node = board.nodes.find((item) => item.id === id)
        if (value && node && value !== node.text) mutate((next) => { next.nodes.find((item) => item.id === id).text = value })
      }

      const editBox = editing ? geo.nodes[editing] : null
      const editNode = editing ? board.nodes.find((item) => item.id === editing) : null

      return h(
        'div',
        { className: 'wb-canvas-wrap', style: { width: geo.width * zoom, height: geo.height * zoom } },
        h(
          'svg',
          {
            ref: svgRef,
            'data-testid': 'wb-svg',
            viewBox: `0 0 ${geo.width} ${geo.height}`,
            width: geo.width * zoom,
            height: geo.height * zoom,
            fontFamily: "'Microsoft YaHei',system-ui,sans-serif",
            fontSize: 13,
            onPointerDown: onDown,
            onPointerMove: onMove,
            onPointerUp: onUp,
            onDoubleClick: startEdit,
          },
          h('defs', null, h('marker', { id: 'wb-arrow', viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 8, markerHeight: 8, orient: 'auto-start-reverse' }, h('path', { d: 'M0,0L10,5L0,10z', fill: '#64748b' }))),
          h('rect', { width: '100%', height: '100%', fill: '#ffffff' }),
          h('text', { x: 48, y: 48, fontSize: 20, fontWeight: 600, fill: '#1b1f24' }, board.title),
          board.summary ? h('text', { x: 48, y: 72, fontSize: 13, fill: '#64748b' }, board.summary.slice(0, 120)) : null,
          geo.sections.map((section) =>
            h(
              'g',
              { key: `s-${section.id}` },
              h('rect', { x: section.x, y: section.y, width: section.w, height: section.h, rx: 12, fill: section.color, fillOpacity: 0.07, stroke: section.color, strokeOpacity: 0.45, strokeDasharray: '6 4' }),
              h('text', { x: section.x + 14, y: section.y + 24, fontWeight: 600, fill: section.color }, section.title),
            ),
          ),
          geo.edges.map((edge) => {
            const picked = sel.edge === edge.id
            return h(
              'g',
              { key: `e-${edge.id}`, 'data-edge': edge.id },
              h('line', { x1: edge.x1, y1: edge.y1, x2: edge.x2, y2: edge.y2, stroke: 'transparent', strokeWidth: 12 }),
              h('line', {
                x1: edge.x1, y1: edge.y1, x2: edge.x2, y2: edge.y2, stroke: picked ? '#4d6bfe' : '#64748b', strokeWidth: picked ? 2.4 : 1.6,
                markerEnd: edge.arrow === 'none' ? undefined : 'url(#wb-arrow)', markerStart: edge.arrow === 'both' ? 'url(#wb-arrow)' : undefined,
              }),
              edge.label ? h('text', { x: (edge.x1 + edge.x2) / 2, y: (edge.y1 + edge.y2) / 2 - 6, textAnchor: 'middle', fontSize: 11, fill: '#475569', stroke: '#fff', strokeWidth: 3, paintOrder: 'stroke' }, edge.label) : null,
            )
          }),
          board.nodes.map((node) => {
            const box = geo.nodes[node.id]
            if (!box) return null
            const origin = box.ox ?? box.x
            const originY = box.oy ?? box.y
            const picked = sel.nodes.includes(node.id)
            const content = box.svg
              ? h('g', { dangerouslySetInnerHTML: { __html: box.svg } })
              : h('g', null, h('rect', { x: box.x, y: box.y, width: box.w, height: box.h, rx: 8, fill: node.fill || '#fff7cc', stroke: '#cbd5e1' }), h('text', { x: box.x + 12, y: box.y + 24, fill: '#1b1f24' }, node.text))
            return h(
              'g',
              { key: node.id, 'data-node': node.id, style: { cursor: linkMode ? 'crosshair' : 'move' }, transform: box.svg ? `translate(${box.x - origin},${box.y - originY})` : undefined },
              h('rect', { x: origin, y: originY, width: box.w, height: box.h, fill: 'transparent' }),
              content,
              picked ? h('rect', { className: 'wb-ui', x: origin - 3, y: originY - 3, width: box.w + 6, height: box.h + 6, rx: 10, fill: 'none', stroke: '#4d6bfe', strokeWidth: 2, strokeDasharray: '5 3' }) : null,
              linkMode === node.id ? h('rect', { className: 'wb-ui', x: origin - 4, y: originY - 4, width: box.w + 8, height: box.h + 8, rx: 10, fill: 'none', stroke: '#16a34a', strokeWidth: 2 }) : null,
            )
          }),
          band ? h('rect', { className: 'wb-ui', x: band.x, y: band.y, width: band.w, height: band.h, fill: '#4d6bfe', fillOpacity: 0.08, stroke: '#4d6bfe', strokeDasharray: '4 3' }) : null,
        ),
        editBox && editNode
          ? h('textarea', {
              className: 'wb-edit',
              'data-testid': 'wb-edit',
              autoFocus: true,
              defaultValue: editNode.text,
              style: { left: editBox.x * zoom, top: editBox.y * zoom, width: Math.max(editBox.w, 160) * zoom, height: Math.max(editBox.h, 56) * zoom },
              onBlur: (event) => finishEdit(editing, event.currentTarget.value),
              onKeyDown: (event) => {
                if (event.key === 'Escape') setEditing(null)
                else if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); finishEdit(editing, event.currentTarget.value) }
              },
            })
          : null,
      )
    }

    function WhiteboardIcon({ size = 16 }) {
      return h(
        'svg',
        { viewBox: '0 0 24 24', width: size, height: size, 'aria-hidden': true },
        h('rect', { x: 2.5, y: 4, width: 19, height: 14, rx: 2.5, fill: 'none', stroke: 'currentColor', strokeWidth: 1.6 }),
        h('rect', { x: 5.5, y: 7, width: 5, height: 4, rx: 1, fill: 'currentColor', opacity: 0.85 }),
        h('rect', { x: 12.5, y: 7, width: 5, height: 4, rx: 1, fill: 'currentColor', opacity: 0.45 }),
        h('path', { d: 'M8 18v3M16 18v3', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round' }),
      )
    }

    function WhiteboardPanel() {
      const [boards, setBoards] = useState(null)
      const [boardId, setBoardId] = useState(null)
      const [board, setBoard] = useState(null)
      const [error, setError] = useState('')
      const [saveState, setSaveState] = useState('')
      const [view, setView] = useState('canvas')
      const [zoom, setZoom] = useState(1)
      const [sel, setSel] = useState({ nodes: [], edge: null, region: null })
      const [linkMode, setLinkMode] = useState(false)
      const [versionPick, setVersionPick] = useState('')
      const boardRef = useRef(null)
      const timerRef = useRef(null)
      const dragRef = useRef(null)
      const svgRef = useRef(null)
      const dirtyRef = useRef(false)
      boardRef.current = board

      const loadBoards = useCallback(async () => {
        try {
          const data = await request(`${API}/boards`)
          setBoards(data.boards)
          setBoardId((current) => (current && data.boards.some((item) => item.boardId === current) ? current : data.boards[0]?.boardId ?? null))
          if (data.boards.length === 0) setBoard(null)
        } catch (caught) {
          setError(String(caught.message || caught))
        }
      }, [])

      useEffect(() => {
        void loadBoards()
      }, [loadBoards])

      useEffect(() => {
        if (!boardId) return
        let live = true
        request(`${API}/board?id=${encodeURIComponent(boardId)}`)
          .then((data) => {
            if (live) setBoard(data)
          })
          .catch((caught) => {
            if (live) setError(String(caught.message || caught))
          })
        return () => {
          live = false
        }
      }, [boardId])

      const scheduleSave = useCallback(() => {
        if (timerRef.current) clearTimeout(timerRef.current)
        setSaveState('待保存')
        dirtyRef.current = true
        timerRef.current = setTimeout(async () => {
          timerRef.current = null
          const current = boardRef.current
          if (!current) return
          setSaveState('保存中…')
          try {
            const { geometry: _geometry, versions: _versions, ...plain } = current
            const saved = await request(`${API}/board`, {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ boardId: current.id, board: plain }),
            })
            if (!timerRef.current) {
              dirtyRef.current = false
              setBoard(saved)
            }
            setSaveState(`已保存 v${saved.version}`)
            void loadBoards()
          } catch (caught) {
            dirtyRef.current = false
            setSaveState('保存失败')
            setError(String(caught.message || caught))
          }
        }, 700)
      }, [loadBoards])

      const mutate = useCallback(
        (change) => {
          setBoard((previous) => {
            if (!previous) return previous
            const next = structuredClone(previous)
            change(next)
            return next
          })
          setError('')
          scheduleSave()
        },
        [scheduleSave],
      )

      const patchLocal = useCallback((change) => {
        dirtyRef.current = true
        setBoard((previous) => {
          if (!previous) return previous
          const next = structuredClone(previous)
          change(next)
          return next
        })
      }, [])

      const addCard = () => {
        mutate((next) => {
          const first = next.groups[0]
          const id = nextNodeId(next.nodes)
          const node = { id, kind: 'sticky', text: '新便签' }
          if (view === 'canvas' && next.geometry) {
            node.x = 48
            node.y = Math.max(120, next.geometry.height - 40)
            next.geometry.nodes[id] = { id, x: node.x, y: node.y, w: 200, h: 60, shape: 'rect', lines: ['新便签'], meta: '' }
            next.geometry = refreshGeometry({ ...next, nodes: [...next.nodes, node] })
          } else if (first) node.groupId = first.id
          next.nodes.push(node)
        })
      }

      const removeCard = (id) => {
        mutate((next) => {
          next.nodes = next.nodes.filter((node) => node.id !== id)
          next.edges = next.edges.filter((edge) => edge.from !== id && edge.to !== id)
          if (next.geometry) next.geometry = refreshGeometry(next)
        })
      }

      const deleteSelection = () => {
        if (sel.edge) {
          mutate((next) => {
            next.edges = next.edges.filter((edge) => edge.id !== sel.edge)
            if (next.geometry) next.geometry = refreshGeometry(next)
          })
        } else if (sel.nodes.length > 0) {
          mutate((next) => {
            const doomed = new Set(sel.nodes)
            next.nodes = next.nodes.filter((node) => !doomed.has(node.id))
            next.edges = next.edges.filter((edge) => !doomed.has(edge.from) && !doomed.has(edge.to))
            if (next.geometry) next.geometry = refreshGeometry(next)
          })
        } else return
        setSel({ nodes: [], edge: null, region: null })
      }

      const styleSelection = (patch) => {
        if (sel.nodes.length === 0) return
        mutate((next) => {
          for (const node of next.nodes) {
            if (!sel.nodes.includes(node.id)) continue
            for (const [key, value] of Object.entries(patch)) {
              if (value === '' || value === undefined) delete node[key]
              else node[key] = value
            }
          }
        })
      }

      const restoreVersion = async () => {
        if (!versionPick || !boardRef.current) return
        try {
          const restored = await request(`${API}/rollback`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ boardId: boardRef.current.id, version: Number(versionPick) }),
          })
          dirtyRef.current = false
          setBoard(restored)
          setSaveState(`已恢复为 v${restored.version}`)
          setVersionPick('')
          setSel({ nodes: [], edge: null, region: null })
          void loadBoards()
        } catch (caught) {
          setError(String(caught.message || caught))
        }
      }

      // Let chat tools read what is framed on the canvas ("这一块" → whiteboard_read region=selection).
      useEffect(() => {
        if (!board || view !== 'canvas') return
        const handle = setTimeout(() => {
          request(`${API}/selection`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ boardId: board.id, nodeIds: sel.nodes, region: sel.region }),
          }).catch(() => {})
        }, 300)
        return () => clearTimeout(handle)
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [sel, board && board.id, view])

      // Pick up changes the assistant makes through chat tools while the panel is open.
      useEffect(() => {
        if (!boardId) return
        const handle = setInterval(() => {
          if (dirtyRef.current || timerRef.current || document.hidden) return
          request(`${API}/board?id=${encodeURIComponent(boardId)}`)
            .then((data) => {
              const current = boardRef.current
              if (!dirtyRef.current && !timerRef.current && current && current.id === data.id && data.version > current.version) {
                setBoard(data)
                setSaveState(`已同步 v${data.version}`)
              }
            })
            .catch(() => {})
        }, 4000)
        return () => clearInterval(handle)
      }, [boardId])

      const onKeyDown = (event) => {
        if (event.target && event.target.tagName === 'TEXTAREA') return
        if (event.key === 'Delete' || event.key === 'Backspace') {
          event.preventDefault()
          deleteSelection()
        } else if (event.key === 'Escape') {
          setLinkMode(false)
          setSel({ nodes: [], edge: null, region: null })
        }
      }

      const setText = (id, text) => {
        mutate((next) => {
          const node = next.nodes.find((item) => item.id === id)
          if (node) node.text = text
        })
      }

      const toggleDone = (id) => {
        mutate((next) => {
          const node = next.nodes.find((item) => item.id === id)
          if (node) node.status = node.status === 'done' ? 'todo' : 'done'
        })
      }

      const dropInto = (columnId, event) => {
        event.preventDefault()
        const id = dragRef.current || event.dataTransfer.getData('text/plain')
        dragRef.current = null
        if (!id) return
        const target = event.target.closest ? event.target.closest('.wb-card') : null
        mutate((next) => {
          const node = next.nodes.find((item) => item.id === id)
          if (!node) return
          next.nodes = next.nodes.filter((item) => item.id !== id)
          if (columnId === '') delete node.groupId
          else node.groupId = columnId
          if (target && target.dataset.id && target.dataset.id !== id) {
            const index = next.nodes.findIndex((item) => item.id === target.dataset.id)
            const rect = target.getBoundingClientRect()
            next.nodes.splice(index + (event.clientY > rect.top + rect.height / 2 ? 1 : 0), 0, node)
          } else {
            let last = -1
            next.nodes.forEach((item, index) => {
              if ((item.groupId || '') === columnId) last = index
            })
            next.nodes.splice(last + 1, 0, node)
          }
        })
      }

      const columns = board ? groupColumns(board) : []
      const counts = board
        ? {
            cards: board.nodes.length,
            done: board.nodes.filter((node) => node.status === 'done').length,
          }
        : null

      return h(
        'div',
        { className: 'wb-root', 'data-plugin': NS },
        h('style', null, CSS),
        h(
          'div',
          { className: 'wb-bar' },
          h('h2', { className: 'wb-title' }, '白板'),
          boards && boards.length > 0
            ? h(
                'select',
                {
                  className: 'wb-select',
                  value: boardId ?? '',
                  onChange: (event) => setBoardId(event.target.value),
                  'aria-label': '选择白板',
                },
                boards.map((item) => h('option', { key: item.boardId, value: item.boardId }, `${item.title} · v${item.version}`)),
              )
            : null,
          counts ? h('span', { className: 'wb-muted' }, `${counts.cards} 张卡片 · ${counts.done} 项完成`) : null,
          board
            ? h(
                'span',
                { className: 'wb-tabs' },
                h('button', { className: `wb-tab${view === 'canvas' ? ' on' : ''}`, onClick: () => setView('canvas') }, '画布'),
                h('button', { className: `wb-tab${view === 'columns' ? ' on' : ''}`, onClick: () => setView('columns') }, '看板'),
              )
            : null,
          h('span', { className: 'wb-spacer' }),
          board && board.versions && board.versions.length > 1
            ? h(
                'span',
                { style: { display: 'inline-flex', gap: 4 } },
                h(
                  'select',
                  { className: 'wb-select', value: versionPick, onChange: (event) => setVersionPick(event.target.value), 'aria-label': '历史版本' },
                  h('option', { value: '' }, '历史版本…'),
                  board.versions.filter((item) => item.version !== board.version).map((item) => h('option', { key: item.version, value: String(item.version) }, `v${item.version} ${item.note}`)),
                ),
                versionPick ? h('button', { className: 'wb-btn', onClick: () => void restoreVersion() }, '恢复') : null,
              )
            : null,
          board ? h('button', { className: 'wb-btn primary', onClick: addCard }, '+ 便签') : null,
          saveState ? h('span', { className: 'wb-muted' }, saveState) : null,
          h('button', { className: 'wb-btn', onClick: () => void loadBoards() }, '刷新'),
        ),
        error ? h('div', { className: 'wb-error' }, error) : null,
        board && view === 'canvas'
          ? h(
              'div',
              { className: 'wb-tools' },
              h('button', { className: `wb-btn${linkMode ? ' on' : ''}`, onClick: () => setLinkMode(linkMode ? false : true) }, linkMode ? (linkMode === true ? '连线：点起点' : '连线：点终点') : '连线'),
              h('button', { className: 'wb-btn', disabled: sel.nodes.length === 0 && !sel.edge, onClick: deleteSelection }, '删除所选'),
              h(
                'select',
                { className: 'wb-select', disabled: sel.nodes.length === 0, value: '', onChange: (event) => event.target.value && styleSelection({ shape: event.target.value === 'rect' ? '' : event.target.value }), 'aria-label': '形状' },
                h('option', { value: '' }, '形状…'),
                Object.entries(SHAPE_LABEL).map(([value, label]) => h('option', { key: value, value }, label)),
              ),
              SWATCHES.map((color) => h('button', { key: color, className: 'wb-swatch', title: '填充色', style: { background: color }, disabled: sel.nodes.length === 0, onClick: () => styleSelection({ fill: color }) })),
              h('button', { className: 'wb-btn', disabled: sel.nodes.length === 0, onClick: () => styleSelection({ fill: '' }) }, '默认色'),
              h('span', { className: 'wb-spacer' }),
              h('button', { className: 'wb-btn', onClick: () => setZoom((value) => Math.max(0.4, Math.round((value - 0.1) * 10) / 10)) }, '−'),
              h('span', { className: 'wb-muted' }, `${Math.round(zoom * 100)}%`),
              h('button', { className: 'wb-btn', onClick: () => setZoom((value) => Math.min(2, Math.round((value + 0.1) * 10) / 10)) }, '+'),
              h('button', { className: 'wb-btn', onClick: () => svgRef.current && exportSvg(svgRef.current, board.title) }, '导出 SVG'),
              h('button', { className: 'wb-btn', onClick: () => svgRef.current && exportPng(svgRef.current, board.title) }, '导出 PNG'),
            )
          : null,
        h(
          'div',
          { className: 'wb-body', tabIndex: view === 'canvas' ? 0 : undefined, onKeyDown: view === 'canvas' ? onKeyDown : undefined, style: view === 'canvas' ? { outline: 'none' } : undefined },
          board && view === 'canvas'
            ? h(
                'div',
                null,
                h(Canvas, { board, zoom, sel, setSel, linkMode, setLinkMode, patchLocal, commit: scheduleSave, mutate, svgRef }),
                h(
                  'div',
                  { className: 'wb-hint' },
                  sel.nodes.length > 0
                    ? `已框选 ${sel.nodes.length} 张卡片：在对话里说“看这一块 / 展开这部分”，我会只读取选中的内容。`
                    : '拖动卡片移动 · 空白处拖拽框选 · 双击卡片编辑文字 · 连线按钮建立箭头 · Delete 删除。',
                ),
              )
            : board
            ? h(
                'div',
                { className: 'wb-columns' },
                columns.map((column) =>
                  h(
                    'section',
                    {
                      key: column.id || 'loose',
                      className: 'wb-col',
                      style: column.color ? { borderTopColor: column.color } : undefined,
                      onDragOver: (event) => {
                        event.preventDefault()
                        event.currentTarget.classList.add('over')
                      },
                      onDragLeave: (event) => event.currentTarget.classList.remove('over'),
                      onDrop: (event) => {
                        event.currentTarget.classList.remove('over')
                        dropInto(column.id, event)
                      },
                    },
                    h('h3', null, column.title, h('span', null, String(column.nodes.length))),
                    column.nodes.map((node) =>
                      h(
                        'article',
                        {
                          key: node.id,
                          className: `wb-card ${node.kind}`,
                          'data-id': node.id,
                          draggable: true,
                          onDragStart: (event) => {
                            dragRef.current = node.id
                            event.dataTransfer.setData('text/plain', node.id)
                            event.dataTransfer.effectAllowed = 'move'
                            event.currentTarget.classList.add('dragging')
                          },
                          onDragEnd: (event) => event.currentTarget.classList.remove('dragging'),
                        },
                        h(
                          'button',
                          { className: 'wb-del', title: '删除卡片', onClick: () => removeCard(node.id) },
                          '×',
                        ),
                        h('div', {
                          className: 'wb-text',
                          contentEditable: true,
                          suppressContentEditableWarning: true,
                          spellCheck: false,
                          onBlur: (event) => {
                            const text = String(event.currentTarget.textContent || '').trim()
                            if (text && text !== node.text) setText(node.id, text)
                          },
                          dangerouslySetInnerHTML: { __html: escapeHtml(node.text) },
                        }),
                        node.owner || node.when || node.status
                          ? h(
                              'div',
                              { className: 'wb-tags' },
                              node.owner ? h('span', { className: 'wb-tag' }, `@${node.owner}`) : null,
                              node.when ? h('span', { className: 'wb-tag' }, node.when) : null,
                              node.status && node.status !== 'todo' && node.kind !== 'action'
                                ? h('span', { className: 'wb-tag' }, node.status === 'done' ? '已完成' : '进行中')
                                : null,
                            )
                          : null,
                        node.kind === 'action'
                          ? h(
                              'label',
                              { className: 'wb-done' },
                              h('input', { type: 'checkbox', checked: node.status === 'done', onChange: () => toggleDone(node.id) }),
                              '已完成',
                            )
                          : null,
                      ),
                    ),
                  ),
                ),
              )
            : h(
                'div',
                { className: 'wb-empty' },
                boards === null
                  ? '加载中…'
                  : '还没有白板。在对话里描述一个计划、头脑风暴或复盘，让我用 whiteboard_create 建板；之后这里会显示可拖拽编辑的视图。',
              ),
        ),
      )
    }

    function escapeHtml(value) {
      return String(value).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch])
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            { name: 'sidebar.panellist', id: 'whiteboards', order: 20, label: () => '白板' },
            WhiteboardIcon,
          ),
        )
        ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: 'whiteboards' }, WhiteboardPanel))
      },
    }
  },
})
