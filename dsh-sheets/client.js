/**
 * dsh-sheets browser half: a "Sheets" entry in the left sidebar and the grid
 * it opens in the main column. Formulas are evaluated by the Host; the panel
 * edits raw cells, autosaves, and highlights the cells a save changed.
 */
window.__ModuleLoader__.load({
  id: 'dsh-sheets',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useCallback, useEffect, useRef, useState } = React

    const API = '/plugins/dsh-sheets/state'
    const NS = 'sheets'

    const CSS = `
      .sh-root { height: 100%; min-height: 0; display: flex; flex-direction: column;
        background: var(--dsw-alias-bg-base, #fff); color: var(--dsw-alias-label-primary, #1b1f24); }
      .sh-bar { display: flex; align-items: center; gap: 10px; padding: 10px 16px;
        border-bottom: 1px solid var(--dsw-alias-border-l4, #e6e8eb); flex-wrap: wrap; }
      .sh-title { font-size: 15px; font-weight: 600; margin: 0; }
      .sh-muted { color: var(--dsw-alias-label-secondary, #6e7781); font-size: 12px; }
      .sh-spacer { flex: 1; }
      .sh-btn { font: inherit; font-size: 12px; padding: 4px 9px; border-radius: 6px; cursor: pointer;
        border: 1px solid var(--dsw-alias-border-l4, #e6e8eb); background: transparent; color: inherit; }
      .sh-btn:hover { background: var(--dsw-alias-bg-layer-2, #f2f3f5); }
      .sh-btn.primary { background: #16a34a; border-color: #16a34a; color: #fff; }
      .sh-select { font: inherit; font-size: 12px; padding: 4px 8px; border-radius: 6px;
        border: 1px solid var(--dsw-alias-border-l4, #e6e8eb); background: var(--dsw-alias-bg-base, #fff); color: inherit; max-width: 260px; }
      .sh-formula { display: flex; align-items: center; gap: 8px; padding: 6px 16px;
        border-bottom: 1px solid var(--dsw-alias-border-l4, #e6e8eb); background: var(--dsw-alias-bg-layer-1, #fafbfc); }
      .sh-formula .ref { min-width: 54px; font-size: 12px; color: var(--dsw-alias-label-secondary, #6e7781); }
      .sh-formula input { flex: 1; font: 13px/1.4 ui-monospace, Consolas, monospace; padding: 4px 8px;
        border: 1px solid var(--dsw-alias-border-l4, #e6e8eb); border-radius: 5px; background: var(--dsw-alias-bg-base, #fff); color: inherit; }
      .sh-tabs { display: flex; gap: 4px; padding: 6px 16px 0; border-bottom: 1px solid var(--dsw-alias-border-l4, #e6e8eb); }
      .sh-tab { font: inherit; font-size: 12px; padding: 5px 12px; border: 1px solid var(--dsw-alias-border-l4, #e6e8eb);
        border-bottom: 0; border-radius: 6px 6px 0 0; background: var(--dsw-alias-bg-layer-1, #fafbfc); cursor: pointer; color: inherit; }
      .sh-tab.active { background: var(--dsw-alias-bg-base, #fff); font-weight: 600; }
      .sh-body { flex: 1; min-height: 0; overflow: auto; background: var(--dsw-alias-bg-layer-1, #fafbfc); }
      .sh-grid { border-collapse: separate; border-spacing: 0; font-size: 12px; }
      .sh-grid th { position: sticky; top: 0; z-index: 2; background: var(--dsw-alias-bg-layer-2, #f2f3f5);
        border-right: 1px solid var(--dsw-alias-border-l4, #e6e8eb); border-bottom: 1px solid var(--dsw-alias-border-l4, #e6e8eb);
        padding: 3px 0; width: 96px; font-weight: 500; color: var(--dsw-alias-label-secondary, #6e7781); }
      .sh-grid th.corner { width: 40px; left: 0; z-index: 3; }
      .sh-grid td { border-right: 1px solid var(--dsw-alias-border-l4, #e6e8eb); border-bottom: 1px solid var(--dsw-alias-border-l4, #e6e8eb);
        padding: 0; height: 26px; min-width: 96px; background: var(--dsw-alias-bg-base, #fff); vertical-align: middle; }
      .sh-grid td.rowhead, .sh-grid th.rowhead { position: sticky; left: 0; z-index: 1; width: 40px; min-width: 40px;
        background: var(--dsw-alias-bg-layer-2, #f2f3f5); text-align: center; color: var(--dsw-alias-label-secondary, #6e7781); }
      .sh-cell { padding: 2px 6px; cursor: cell; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-height: 22px; line-height: 22px; }
      .sh-cell.num { text-align: right; font-variant-numeric: tabular-nums; }
      .sh-cell.selected { outline: 2px solid #16a34a; outline-offset: -2px; }
      .sh-cell.changed { background: #dcfce7; }
      .sh-cell input, .sh-cell select { width: 100%; height: 24px; border: 0; font: inherit; background: #fff;
        color: var(--dsw-alias-label-primary, #1b1f24); padding: 0 4px; box-sizing: border-box; }
      .sh-empty { margin: 48px auto; max-width: 460px; text-align: center; line-height: 1.9;
        color: var(--dsw-alias-label-secondary, #6e7781); font-size: 13px; }
      .sh-grid td { user-select: none; position: relative; }
      .sh-cell.inrange { background: #dbeafe !important; }
      .sh-cell.cb { text-align: center; cursor: pointer; font-size: 15px; line-height: 22px; }
      .sh-note { position: absolute; top: 0; right: 0; width: 0; height: 0; border-top: 7px solid #f59e0b;
        border-left: 7px solid transparent; }
      .sh-status { display: flex; align-items: center; gap: 12px; padding: 5px 16px; font-size: 12px; flex-wrap: wrap;
        border-top: 1px solid var(--dsw-alias-border-l4, #e6e8eb); background: var(--dsw-alias-bg-layer-1, #fafbfc);
        color: var(--dsw-alias-label-secondary, #6e7781); }
      .sh-status b { color: var(--dsw-alias-label-primary, #1b1f24); font-weight: 600; }
      .sh-charts { display: flex; flex-wrap: wrap; gap: 18px; padding: 16px; }
      .sh-chart { background: var(--dsw-alias-bg-base, #fff); border: 1px solid var(--dsw-alias-border-l4, #e6e8eb);
        border-radius: 8px; padding: 10px 12px; }
      .sh-chart h4 { margin: 0 0 4px; font-size: 13px; }
      .sh-error { margin: 10px 16px; padding: 8px 10px; border-radius: 6px; font-size: 12px;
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

    function columnName(index) {
      let value = index + 1
      let name = ''
      while (value > 0) {
        const rest = (value - 1) % 26
        name = String.fromCharCode(65 + rest) + name
        value = Math.floor((value - 1) / 26)
      }
      return name
    }

    function rawOf(cell) {
      if (!cell) return ''
      if (cell.f) return `=${cell.f}`
      return cell.v ?? ''
    }

    const PALETTE = ['#4d6bfe', '#16a34a', '#d97706', '#db2777', '#7c3aed', '#0891b2', '#64748b', '#ea580c']

    function colIndexOf(letters) {
      let col = 0
      for (const ch of letters) col = col * 26 + (ch.charCodeAt(0) - 64)
      return col - 1
    }

    function parseRef(ref) {
      const m = /^([A-Z]{1,2})([1-9]\d{0,3})$/.exec(String(ref))
      return m ? { col: colIndexOf(m[1]), row: Number(m[2]) - 1 } : null
    }

    function rangeBox(a, b) {
      const p = parseRef(a)
      const q = parseRef(b)
      if (!p || !q) return null
      return { c0: Math.min(p.col, q.col), c1: Math.max(p.col, q.col), r0: Math.min(p.row, q.row), r1: Math.max(p.row, q.row) }
    }

    function rangeLabel(box) {
      const one = `${columnName(box.c0)}${box.r0 + 1}`
      const two = `${columnName(box.c1)}${box.r1 + 1}`
      return one === two ? one : `${one}:${two}`
    }

    function inBox(box, ref) {
      const p = parseRef(ref)
      return Boolean(box && p && p.col >= box.c0 && p.col <= box.c1 && p.row >= box.r0 && p.row <= box.r1)
    }

    function ruleMatches(rule, value) {
      const text = value === undefined || value === null ? '' : String(value)
      if (rule.op === 'empty') return text === ''
      if (rule.op === 'notEmpty') return text !== ''
      if (rule.op === 'contains') return text.toLowerCase().includes(String(rule.value ?? '').toLowerCase())
      const numeric = text.trim() !== '' && Number.isFinite(Number(text))
      const target = Number(rule.value)
      const both = numeric && Number.isFinite(target) && String(rule.value).trim() !== ''
      if (rule.op === 'between') {
        const hi = Number(rule.value2)
        return numeric && Number.isFinite(target) && Number.isFinite(hi) && Number(text) >= Math.min(target, hi) && Number(text) <= Math.max(target, hi)
      }
      if (rule.op === 'eq') return both ? Number(text) === target : text.toLowerCase() === String(rule.value ?? '').toLowerCase()
      if (rule.op === 'ne') return both ? Number(text) !== target : text.toLowerCase() !== String(rule.value ?? '').toLowerCase()
      if (!both) return false
      const n = Number(text)
      return rule.op === 'gt' ? n > target : rule.op === 'gte' ? n >= target : rule.op === 'lt' ? n < target : n <= target
    }

    function chartModel(sheet, values, chart) {
      const [a, b] = String(chart.range).split(':')
      const box = rangeBox(a, b)
      if (!box) return null
      const at = (col, row) => values?.[`${columnName(col)}${row + 1}`]
      const labels = []
      for (let row = box.r0 + 1; row <= box.r1; row += 1) labels.push(String(at(box.c0, row) ?? ''))
      const series = []
      for (let col = box.c0 + 1; col <= box.c1; col += 1) {
        const data = []
        for (let row = box.r0 + 1; row <= box.r1; row += 1) {
          const n = Number(at(col, row))
          data.push(Number.isFinite(n) ? n : 0)
        }
        series.push({ name: String(at(col, box.r0) ?? ''), data })
      }
      return { labels, series }
    }

    function ChartView({ sheet, values, chart }) {
      const model = chartModel(sheet, values, chart)
      const width = 460
      const height = 250
      if (!model || model.labels.length === 0 || model.series.length === 0) return h('div', { className: 'sh-muted' }, '（图表区域没有数据）')
      const kids = []
      if (chart.type === 'pie') {
        const s = model.series[0]
        const total = s.data.reduce((sum, x) => sum + Math.max(0, x), 0) || 1
        let angle = -Math.PI / 2
        const cx = 120
        const cy = 125
        const r = 90
        s.data.forEach((raw, i) => {
          const v = Math.max(0, raw)
          if (v === 0) return
          const sweep = (v / total) * Math.PI * 2
          const x1 = cx + r * Math.cos(angle)
          const y1 = cy + r * Math.sin(angle)
          const x2 = cx + r * Math.cos(angle + sweep)
          const y2 = cy + r * Math.sin(angle + sweep)
          const d = sweep >= Math.PI * 2 - 1e-6
            ? `M${cx - r},${cy}a${r},${r} 0 1,0 ${2 * r},0a${r},${r} 0 1,0 ${-2 * r},0`
            : `M${cx},${cy}L${x1},${y1}A${r},${r} 0 ${sweep > Math.PI ? 1 : 0},1 ${x2},${y2}Z`
          kids.push(h('path', { key: `p${i}`, d, fill: PALETTE[i % PALETTE.length] }, h('title', null, `${model.labels[i]}: ${v}`)))
          angle += sweep
        })
        model.labels.forEach((label, i) => {
          kids.push(h('rect', { key: `lr${i}`, x: 250, y: 20 + i * 18, width: 10, height: 10, fill: PALETTE[i % PALETTE.length] }))
          kids.push(h('text', { key: `lt${i}`, x: 266, y: 29 + i * 18, fontSize: 11, fill: '#64748b' }, `${label} (${Math.round((Math.max(0, s.data[i]) / total) * 1000) / 10}%)`))
        })
      } else {
        const pad = { l: 44, r: 10, t: 12, b: 40 }
        const all = model.series.flatMap((s) => s.data)
        const max = Math.max(0, ...all)
        const min = Math.min(0, ...all)
        const span = max - min || 1
        const plotW = width - pad.l - pad.r
        const plotH = height - pad.t - pad.b
        const y = (v) => pad.t + plotH - ((v - min) / span) * plotH
        for (let i = 0; i <= 4; i += 1) {
          const v = min + (span * i) / 4
          kids.push(h('line', { key: `g${i}`, x1: pad.l, x2: width - pad.r, y1: y(v), y2: y(v), stroke: '#e2e8f0' }))
          kids.push(h('text', { key: `gt${i}`, x: pad.l - 5, y: y(v) + 3, fontSize: 10, textAnchor: 'end', fill: '#64748b' }, String(Math.round(v * 100) / 100)))
        }
        const step = plotW / model.labels.length
        model.labels.forEach((label, i) => kids.push(h('text', { key: `x${i}`, x: pad.l + step * (i + 0.5), y: height - 22, fontSize: 10, textAnchor: 'middle', fill: '#64748b' }, label.slice(0, 8))))
        if (chart.type === 'bar') {
          const bw = (step * 0.7) / model.series.length
          model.series.forEach((s, si) => s.data.forEach((v, i) => kids.push(
            h('rect', { key: `b${si}-${i}`, x: pad.l + step * i + step * 0.15 + bw * si, y: Math.min(y(v), y(0)), width: bw, height: Math.abs(y(v) - y(0)), fill: PALETTE[si % PALETTE.length] }, h('title', null, `${s.name} · ${model.labels[i]}: ${v}`)),
          )))
        } else {
          model.series.forEach((s, si) => {
            kids.push(h('polyline', { key: `l${si}`, fill: 'none', stroke: PALETTE[si % PALETTE.length], strokeWidth: 2, points: s.data.map((v, i) => `${pad.l + step * (i + 0.5)},${y(v)}`).join(' ') }))
            s.data.forEach((v, i) => kids.push(h('circle', { key: `c${si}-${i}`, cx: pad.l + step * (i + 0.5), cy: y(v), r: 3, fill: PALETTE[si % PALETTE.length] }, h('title', null, `${s.name} · ${model.labels[i]}: ${v}`))))
          })
        }
        model.series.forEach((s, si) => {
          kids.push(h('rect', { key: `k${si}`, x: pad.l + si * 100, y: height - 12, width: 9, height: 9, fill: PALETTE[si % PALETTE.length] }))
          kids.push(h('text', { key: `kt${si}`, x: pad.l + si * 100 + 13, y: height - 4, fontSize: 10, fill: '#64748b' }, s.name.slice(0, 11)))
        })
      }
      return h('div', { className: 'sh-chart' }, h('h4', null, chart.title || chart.type), h('svg', { viewBox: `0 0 ${width} ${height}`, width, height }, kids))
    }

    function isoFromSerial(serial) {
      return new Date(Date.UTC(1899, 11, 30) + Math.floor(serial) * 86400000).toISOString().slice(0, 10)
    }

    function displayOf(value, style) {
      if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE'
      if (style?.format === 'date' && value !== '' && value !== undefined && value !== null && Number.isFinite(Number(value))) return isoFromSerial(Number(value))
      if (typeof value !== 'number') return value === undefined || value === null ? '' : String(value)
      if (style?.format === 'percent') return `${(value * 100).toFixed(1)}%`
      if (style?.format === 'currency') return `¥${value.toFixed(2)}`
      if (style?.format === 'number') return value.toFixed(2)
      if (Number.isInteger(value)) return String(value)
      return String(Math.round(value * 1e6) / 1e6)
    }

    function cellFromInput(text) {
      const value = String(text).trim()
      if (value === '') return undefined
      if (value.startsWith('=')) return { f: value.slice(1) }
      return { v: value }
    }

    function SheetsIcon({ size = 16 }) {
      return h(
        'svg',
        { viewBox: '0 0 24 24', width: size, height: size, 'aria-hidden': true },
        h('rect', { x: 3, y: 4, width: 18, height: 16, rx: 2, fill: 'none', stroke: 'currentColor', strokeWidth: 1.6 }),
        h('path', { d: 'M3 9h18M3 14h18M9 4v16M15 4v16', stroke: 'currentColor', strokeWidth: 1.2, opacity: 0.7 }),
      )
    }

    function SheetsPanel() {
      const [documents, setDocuments] = useState(null)
      const [docId, setDocId] = useState(null)
      const [doc, setDoc] = useState(null)
      const [activeSheet, setActiveSheet] = useState(null)
      const [selected, setSelected] = useState('A1')
      const [error, setError] = useState('')
      const [saveState, setSaveState] = useState('')
      const [changed, setChanged] = useState(() => new Set())
      const [range, setRange] = useState(null)
      const dragRef = useRef(false)
      const rangeRef = useRef(null)
      const dirtyRef = useRef(false)
      const lastBatchRef = useRef('')
      const [rows, setRows] = useState(60)
      const docRef = useRef(null)
      const timerRef = useRef(null)
      const changedTimer = useRef(null)
      docRef.current = doc
      rangeRef.current = range

      const loadDocuments = useCallback(async () => {
        try {
          const data = await request(`${API}/sheets`)
          setDocuments(data.documents)
          setDocId((current) => (current && data.documents.some((item) => item.sheetDocId === current) ? current : data.documents[0]?.sheetDocId ?? null))
          if (data.documents.length === 0) setDoc(null)
        } catch (caught) {
          setError(String(caught.message || caught))
        }
      }, [])

      useEffect(() => {
        void loadDocuments()
      }, [loadDocuments])

      useEffect(() => {
        if (!docId) return
        let live = true
        request(`${API}/sheet?id=${encodeURIComponent(docId)}`)
          .then((data) => {
            if (!live) return
            setDoc(data)
            setActiveSheet((current) => (current && data.sheets.some((sheet) => sheet.id === current) ? current : data.sheets[0]?.id ?? null))
            setSelected('A1')
          })
          .catch((caught) => {
            if (live) setError(String(caught.message || caught))
          })
        return () => {
          live = false
        }
      }, [docId])

      // Live refresh: pick up edits the model made through tools (idle only, never while typing).
      useEffect(() => {
        if (!docId) return undefined
        const tick = async () => {
          if (document.hidden || dirtyRef.current || dragRef.current) return
          const active = document.activeElement
          if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA')) return
          try {
            const data = await request(`${API}/sheet?id=${encodeURIComponent(docId)}`)
            const current = docRef.current
            if (!current || dirtyRef.current || current.id !== data.id || data.version === current.version) return
            setDoc(data)
            const batch = data.changes?.[0]
            if (batch && batch.at !== lastBatchRef.current) {
              lastBatchRef.current = batch.at
              setChanged(new Set(batch.cells.map((cell) => `${cell.sheet}!${cell.ref}`)))
              if (changedTimer.current) clearTimeout(changedTimer.current)
              changedTimer.current = setTimeout(() => setChanged(new Set()), 6000)
            }
            setSaveState(`已同步 v${data.version}`)
            void loadDocuments()
          } catch {
            // transient: the next tick retries
          }
        }
        const timer = setInterval(tick, 3000)
        return () => clearInterval(timer)
      }, [docId, loadDocuments])

      useEffect(() => {
        const stop = () => {
          if (!dragRef.current) return
          dragRef.current = false
          const current = rangeRef.current
          const d = docRef.current
          if (current && current.a !== current.b && d) {
            const box = rangeBox(current.a, current.b)
            request(`${API}/selection`, {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ sheetDocId: d.id, sheet: current.sheetName, range: rangeLabel(box) }),
            }).catch(() => {})
          }
        }
        window.addEventListener('mouseup', stop)
        return () => window.removeEventListener('mouseup', stop)
      }, [])

      const scheduleSave = useCallback(() => {
        if (timerRef.current) clearTimeout(timerRef.current)
        dirtyRef.current = true
        setSaveState('待保存')
        timerRef.current = setTimeout(async () => {
          const current = docRef.current
          if (!current) return
          setSaveState('保存中…')
          try {
            const saved = await request(`${API}/sheet`, {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ sheetDocId: current.id, sheet: current }),
            })
            dirtyRef.current = false
            setDoc(saved)
            setSaveState(`已保存 v${saved.version}`)
            if (Array.isArray(saved.changed) && saved.changed.length > 0) {
              setChanged(new Set(saved.changed))
              if (changedTimer.current) clearTimeout(changedTimer.current)
              changedTimer.current = setTimeout(() => setChanged(new Set()), 6000)
            }
            void loadDocuments()
          } catch (caught) {
            dirtyRef.current = false
            setSaveState('保存失败')
            setError(String(caught.message || caught))
          }
        }, 700)
      }, [loadDocuments])

      const mutateDoc = useCallback(
        (change) => {
          setDoc((previous) => {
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

      const sheet = doc && activeSheet ? doc.sheets.find((item) => item.id === activeSheet) : null

      const commitText = (ref, text) => {
        const cell = cellFromInput(text)
        mutateDoc((next) => {
          const target = next.sheets.find((item) => item.id === activeSheet)
          if (!target) return
          const existing = target.cells[ref] ?? {}
          const replacement = cell ? { ...existing, ...cell } : undefined
          if (replacement && !replacement.f) delete replacement.f
          if (cell === undefined) {
            const keep = {}
            for (const key of ['style', 'options', 'note', 'check']) if (existing[key] !== undefined) keep[key] = existing[key]
            if (existing.check) keep.v = 'FALSE'
            if (Object.keys(keep).length > 0) target.cells[ref] = keep
            else delete target.cells[ref]
          } else {
            target.cells[ref] = replacement
          }
        })
      }

      const addSheet = () => {
        if (!doc) return
        const nextIndex = doc.sheets.reduce((max, item) => Math.max(max, Number(/^s(\d+)$/.exec(item.id)?.[1] ?? 0)), 0) + 1
        const id = `s${nextIndex}`
        mutateDoc((next) => {
          next.sheets.push({ id, name: `Sheet${next.sheets.length + 1}`, columns: 6, rows: 30, cells: {} })
        })
        setActiveSheet(id)
      }

      const rollbackTo = async (version) => {
        const current = docRef.current
        if (!current || !version || Number(version) === current.version) return
        if (!window.confirm(`把表格回滚到 v${version}？当前内容会作为新版本保留，之后还能再回滚回来。`)) return
        if (timerRef.current) clearTimeout(timerRef.current)
        setSaveState('回滚中…')
        try {
          const saved = await request(`${API}/rollback`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ sheetDocId: current.id, version: Number(version) }),
          })
          setDoc(saved)
          setSaveState(`已回滚到 v${version}，当前 v${saved.version}`)
          if (Array.isArray(saved.changed) && saved.changed.length > 0) {
            setChanged(new Set(saved.changed))
            if (changedTimer.current) clearTimeout(changedTimer.current)
            changedTimer.current = setTimeout(() => setChanged(new Set()), 6000)
          }
          void loadDocuments()
        } catch (caught) {
          setSaveState('回滚失败')
          setError(String(caught.message || caught))
        }
      }

      const selectedCell = sheet?.cells?.[selected]
      const selectedRaw = rawOf(selectedCell)
      const box = range && range.sheetName === sheet?.name ? rangeBox(range.a, range.b) : null
      const multi = Boolean(box && (box.c0 !== box.c1 || box.r0 !== box.r1))
      const cfBoxes = (sheet?.cf ?? [])
        .map((rule) => {
          const [a, b = a] = String(rule.range).split(':')
          return { rule, box: rangeBox(a, b) }
        })
        .filter((entry) => entry.box)

      const stats = (() => {
        if (!multi || !doc || !sheet) return null
        let count = 0
        let sum = 0
        let nums = 0
        for (let row = box.r0; row <= box.r1; row += 1) {
          for (let col = box.c0; col <= box.c1; col += 1) {
            const v = doc.values?.[sheet.id]?.[`${columnName(col)}${row + 1}`]
            if (v === undefined || v === '' || v === null) continue
            count += 1
            const n = Number(v)
            if (typeof v !== 'boolean' && Number.isFinite(n)) {
              sum += n
              nums += 1
            }
          }
        }
        return { count, sum, nums, avg: nums ? sum / nums : 0 }
      })()

      const downloadCsv = () => {
        if (!doc || !sheet) return
        const lines = []
        let lastRow = 0
        let lastCol = 0
        for (const ref of Object.keys(sheet.cells)) {
          const p = parseRef(ref)
          if (p) {
            lastRow = Math.max(lastRow, p.row)
            lastCol = Math.max(lastCol, p.col)
          }
        }
        for (let row = 0; row <= lastRow; row += 1) {
          const cells = []
          for (let col = 0; col <= lastCol; col += 1) {
            const ref = `${columnName(col)}${row + 1}`
            const text = displayOf(doc.values?.[sheet.id]?.[ref], sheet.cells[ref]?.style)
            cells.push(/[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text)
          }
          lines.push(cells.join(','))
        }
        const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' })
        const link = document.createElement('a')
        link.href = URL.createObjectURL(blob)
        link.download = `${doc.title}-${sheet.name}.csv`
        link.click()
        setTimeout(() => URL.revokeObjectURL(link.href), 2000)
      }

      return h(
        'div',
        { className: 'sh-root', 'data-plugin': NS },
        h('style', null, CSS),
        h(
          'div',
          { className: 'sh-bar' },
          h('h2', { className: 'sh-title' }, '表格'),
          documents && documents.length > 0
            ? h(
                'select',
                { className: 'sh-select', value: docId ?? '', onChange: (event) => setDocId(event.target.value), 'aria-label': '选择表格' },
                documents.map((item) => h('option', { key: item.sheetDocId, value: item.sheetDocId }, `${item.title} · v${item.version}`)),
              )
            : null,
          doc ? h('span', { className: 'sh-muted' }, `${doc.sheets.length} 个工作表`) : null,
          h('span', { className: 'sh-spacer' }),
          sheet ? h('button', { className: 'sh-btn primary', onClick: addSheet }, '+ 工作表') : null,
          saveState ? h('span', { className: 'sh-muted' }, saveState) : null,
          doc && Array.isArray(doc.versions) && doc.versions.length > 1
            ? h(
                'select',
                {
                  className: 'sh-select',
                  value: '',
                  'aria-label': '回滚到历史版本',
                  onChange: (event) => {
                    const version = Number(event.target.value)
                    event.target.value = ''
                    if (version) void rollbackTo(version)
                  },
                },
                h('option', { value: '' }, `回滚到版本…（当前 v${doc.version}）`),
                doc.versions
                  .filter((item) => item.version !== doc.version)
                  .map((item) =>
                    h('option', { key: item.version, value: String(item.version) }, `v${item.version}${item.note ? ' · ' + item.note : ''}`),
                  ),
              )
            : null,
          sheet ? h('button', { className: 'sh-btn', onClick: downloadCsv, title: '把当前工作表按显示值下载为 CSV（.xlsx / HTML 导出请在对话里让我调用 sheets_export）' }, '下载 CSV') : null,
          h('button', { className: 'sh-btn', onClick: () => void loadDocuments() }, '刷新'),
        ),
        error ? h('div', { className: 'sh-error' }, error) : null,
        doc && sheet
          ? h(
              React.Fragment,
              null,
              h(
                'div',
                { className: 'sh-formula' },
                h('span', { className: 'ref' }, selected),
                h('input', {
                  key: `${sheet.id}:${selected}:${doc.version}`,
                  defaultValue: selectedRaw,
                  placeholder: '输入内容或以 = 开头的公式，例如 =SUM(B2:B9)',
                  onBlur: (event) => commitText(selected, event.target.value),
                  onKeyDown: (event) => {
                    if (event.key === 'Enter') event.currentTarget.blur()
                    if (event.key === 'Escape') {
                      event.currentTarget.value = selectedRaw
                      event.currentTarget.blur()
                    }
                  },
                }),
              ),
              h(
                'div',
                { className: 'sh-tabs' },
                doc.sheets.map((item) =>
                  h(
                    'button',
                    {
                      key: item.id,
                      className: `sh-tab${item.id === sheet.id ? ' active' : ''}`,
                      onClick: () => {
                        setActiveSheet(item.id)
                        setSelected('A1')
                      },
                    },
                    item.name,
                  ),
                ),
              ),
              h(
                'div',
                { className: 'sh-body' },
                h(
                  'table',
                  { className: 'sh-grid' },
                  h(
                    'thead',
                    null,
                    h(
                      'tr',
                      null,
                      h('th', { className: 'corner' }),
                      Array.from({ length: sheet.columns }, (_, col) => h('th', { key: col }, columnName(col))),
                    ),
                  ),
                  h(
                    'tbody',
                    null,
                    Array.from({ length: Math.min(sheet.rows, rows) }, (_, row) =>
                      h(
                        'tr',
                        { key: row },
                        h('th', { className: 'rowhead' }, row + 1),
                        Array.from({ length: sheet.columns }, (_, col) => {
                          const ref = `${columnName(col)}${row + 1}`
                          const cell = sheet.cells[ref]
                          const value = doc.values?.[sheet.id]?.[ref]
                          const isSelected = ref === selected
                          const isChanged = changed.has(`${sheet.name}!${ref}`)
                          const style = cell?.style
                          const display = displayOf(value, style)
                          if (cell?.options?.length && !isSelected) {
                            return h(
                              'td',
                              { key: ref },
                              h(
                                'select',
                                {
                                  className: 'sh-cell',
                                  value: cell.v ?? '',
                                  onChange: (event) => commitText(ref, event.target.value),
                                },
                                h('option', { value: '' }, ''),
                                cell.options.map((option) => h('option', { key: option, value: option }, option)),
                              ),
                            )
                          }
                          const inSel = box && multi && inBox(box, ref)
                          let shown = style ? { ...style } : {}
                          for (const entry of cfBoxes) {
                            if (inBox(entry.box, ref) && ruleMatches(entry.rule, value)) {
                              if (entry.rule.bg) shown.bg = entry.rule.bg
                              if (entry.rule.fg) shown.fg = entry.rule.fg
                              if (entry.rule.bold) shown.bold = true
                            }
                          }
                          const checked = value === true || String(value).toUpperCase() === 'TRUE'
                          return h(
                            'td',
                            {
                              key: ref,
                              className: `sh-cell${isSelected ? ' selected' : ''}${isChanged ? ' changed' : ''}${inSel ? ' inrange' : ''}${cell?.check ? ' cb' : ''}`,
                              style: {
                                textAlign: shown.align ?? (typeof value === 'number' ? 'right' : 'left'),
                                fontWeight: shown.bold ? 600 : 400,
                                fontStyle: shown.italic ? 'italic' : 'normal',
                                background: shown.bg,
                                color: shown.fg,
                              },
                              title: cell?.note ? `💬 ${cell.note}` : cell?.f ? `=${cell.f}` : undefined,
                              onMouseDown: (event) => {
                                if (event.button !== 0 || event.target.tagName === 'INPUT') return
                                dragRef.current = true
                                setSelected(ref)
                                setRange({ a: ref, b: ref, sheetName: sheet.name })
                              },
                              onMouseEnter: () => {
                                if (dragRef.current) setRange((current) => (current ? { ...current, b: ref } : current))
                              },
                              onDoubleClick: () => {
                                if (cell?.check) return
                                setSelected(ref)
                                const text = window.prompt(`编辑 ${ref}`, rawOf(cell))
                                if (text !== null) commitText(ref, text)
                              },
                              onClick: () => {
                                if (cell?.check && !cell.f) commitText(ref, checked ? 'FALSE' : 'TRUE')
                              },
                            },
                            cell?.check
                              ? checked ? '☑' : '☐'
                              : isSelected && !multi
                              ? h('input', {
                                  autoFocus: true,
                                  defaultValue: rawOf(cell),
                                  onBlur: (event) => commitText(ref, event.target.value),
                                  onKeyDown: (event) => {
                                    if (event.key === 'Enter') event.currentTarget.blur()
                                    if (event.key === 'Escape') {
                                      event.currentTarget.value = rawOf(cell)
                                      event.currentTarget.blur()
                                    }
                                  },
                                })
                              : display,
                            cell?.note ? h('i', { className: 'sh-note' }) : null,
                          )
                        }),
                      ),
                    ),
                  ),
                ),
                rows < sheet.rows
                    ? h('div', { style: { padding: '8px 16px' } }, h('button', { className: 'sh-btn', onClick: () => setRows((n) => n + 200) }, `显示更多行（${Math.min(rows, sheet.rows)} / ${sheet.rows}）`))
                    : null,
                  sheet.charts?.length
                    ? h(
                        'div',
                        { className: 'sh-charts' },
                        sheet.charts.map((chart) => h(ChartView, { key: chart.id, sheet, values: doc.values?.[sheet.id], chart })),
                      )
                    : null,
                ),
                h(
                  'div',
                  { className: 'sh-status' },
                  multi
                    ? h('span', null, `已选 `, h('b', null, rangeLabel(box)), `（${stats?.count ?? 0} 个非空格`, stats && stats.nums ? ` · 求和 ${Math.round(stats.sum * 1e6) / 1e6} · 平均 ${Math.round(stats.avg * 1e6) / 1e6}` : '', '）')
                    : h('span', null, '拖动鼠标可选中一块区域'),
                  multi ? h('span', null, '→ 在对话里说“看看我选中的区域 / 解释一下这块”，我会用 sheets_read 的 range=selection 读取') : null,
                  sheet.cf?.length ? h('span', null, `条件格式 ${sheet.cf.length} 条`) : null,
                ),
            )
          : h(
              'div',
              { className: 'sh-empty' },
              documents === null ? '加载中…' : '还没有表格。在对话里描述要追踪的内容，让我用 sheets_create 建表；之后这里会出现可编辑的网格。',
            ),
      )
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register({ name: 'sidebar.panellist', id: 'sheets', order: 21, label: () => '表格' }, SheetsIcon),
        )
        ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: 'sheets' }, SheetsPanel))
      },
    }
  },
})
