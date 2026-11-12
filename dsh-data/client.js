/**
 * dsh-data browser half: a "数据" entry in the left sidebar and the dashboard
 * it opens in the main column. Numbers come from the Host; this panel only
 * renders, refreshes, and rolls back.
 */
window.__ModuleLoader__.load({
  id: 'dsh-data',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useCallback, useEffect, useRef, useState } = React

    const API = '/plugins/dsh-data/state'
    const NS = 'data'
    const PALETTE = ['#2563eb', '#16a34a', '#d97706', '#dc2626', '#7c3aed', '#0d9488', '#db2777', '#4b5563']

    const THEMES = {
      light: null,
      dark: { vars: { '--dsw-alias-bg-base': '#1a2029', '--dsw-alias-bg-layer-1': '#0f1419', '--dsw-alias-bg-layer-2': '#242d38', '--dsw-alias-label-primary': '#e6edf3', '--dsw-alias-label-secondary': '#8b98a5', '--dsw-alias-border-l4': '#2d3743' }, palette: ['#60a5fa', '#4ade80', '#fbbf24', '#f87171', '#a78bfa', '#2dd4bf', '#f472b6', '#9ca3af'] },
      ocean: { vars: { '--dsw-alias-bg-layer-1': '#eef6fb', '--dsw-alias-border-l4': '#cfe3ef' }, palette: ['#0284c7', '#0d9488', '#6366f1', '#0ea5e9', '#14b8a6', '#8b5cf6', '#38bdf8', '#64748b'] },
      sunset: { vars: { '--dsw-alias-bg-layer-1': '#fff7f0', '--dsw-alias-border-l4': '#f3dccb' }, palette: ['#ea580c', '#db2777', '#d97706', '#9333ea', '#dc2626', '#ca8a04', '#be185d', '#78716c'] },
    }

    const CSS = `
      .da-root { height: 100%; min-height: 0; display: flex; flex-direction: column;
        background: var(--dsw-alias-bg-base, #fff); color: var(--dsw-alias-label-primary, #1b1f24); }
      .da-bar { display: flex; align-items: center; gap: 10px; padding: 10px 16px;
        border-bottom: 1px solid var(--dsw-alias-border-l4, #e6e8eb); flex-wrap: wrap; }
      .da-title { font-size: 15px; font-weight: 600; margin: 0; }
      .da-muted { color: var(--dsw-alias-label-secondary, #6e7781); font-size: 12px; }
      .da-spacer { flex: 1; }
      .da-btn { font: inherit; font-size: 12px; padding: 4px 9px; border-radius: 6px; cursor: pointer;
        border: 1px solid var(--dsw-alias-border-l4, #e6e8eb); background: transparent; color: inherit; }
      .da-btn:hover { background: var(--dsw-alias-bg-layer-2, #f2f3f5); }
      .da-btn.primary { background: #2563eb; border-color: #2563eb; color: #fff; }
      .da-select { font: inherit; font-size: 12px; padding: 4px 8px; border-radius: 6px;
        border: 1px solid var(--dsw-alias-border-l4, #e6e8eb); background: var(--dsw-alias-bg-base, #fff); color: inherit; max-width: 280px; }
      .da-body { flex: 1; min-height: 0; overflow: auto; padding: 16px; background: var(--dsw-alias-bg-layer-1, #fafbfc); }
      .da-kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 10px; margin-bottom: 14px; }
      .da-card { background: var(--dsw-alias-bg-base, #fff); border: 1px solid var(--dsw-alias-border-l4, #e6e8eb);
        border-radius: 10px; padding: 12px 14px; margin-bottom: 12px; }
      .da-card-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
      .da-card h3 { margin: 0; font-size: 12px; font-weight: 600; color: var(--dsw-alias-label-secondary, #6e7781); }
      .da-value { font-size: 26px; font-weight: 650; margin: 8px 0 4px; font-variant-numeric: tabular-nums; }
      .da-badge { font-size: 11px; border-radius: 999px; padding: 2px 8px; }
      .da-badge.cert { background: #dcfce7; color: #166534; }
      .da-badge.raw { background: #fef3c7; color: #92400e; }
      .da-badge.adhoc { background: #eef2ff; color: #3730a3; }
      .da-meta { font-size: 11px; color: var(--dsw-alias-label-secondary, #6e7781); margin-top: 6px; word-break: break-all; }
      .da-table { border-collapse: collapse; width: 100%; font-size: 12px; }
      .da-table th, .da-table td { border-bottom: 1px solid var(--dsw-alias-border-l4, #e6e8eb); text-align: left; padding: 5px 8px; }
      .da-story { line-height: 1.7; font-size: 13px; margin: 8px 0 0; white-space: pre-wrap; }
      .da-empty { margin: 48px auto; max-width: 480px; text-align: center; line-height: 1.9;
        color: var(--dsw-alias-label-secondary, #6e7781); font-size: 13px; }
      .da-error { margin: 10px 16px; padding: 8px 10px; border-radius: 6px; font-size: 12px;
        border: 1px solid #fecaca; background: #fef2f2; color: #b91c1c; white-space: pre-wrap; }
      .da-q { margin-top: 6px; font-size: 11px; color: var(--dsw-alias-label-secondary, #6e7781); }
      .da-q summary { cursor: pointer; }
      .da-q pre { margin: 6px 0 0; padding: 6px 8px; border-radius: 6px; white-space: pre-wrap; word-break: break-word;
        background: var(--dsw-alias-bg-layer-1, #fafbfc); color: var(--dsw-alias-label-primary, #1b1f24); font-size: 11px; }
      .da-warn { margin: 0 0 12px; padding: 8px 10px; border-radius: 6px; font-size: 12px;
        border: 1px solid #fde68a; background: #fffbeb; color: #92400e; }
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

    function displayValue(value, format) {
      if (value === undefined || value === null || value === '') return ''
      if (typeof value !== 'number' || !Number.isFinite(value)) return String(value)
      if (format === 'percent') return `${(value * 100).toFixed(1)}%`
      if (format === 'currency') return `¥${value.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
      if (format === 'number') return value.toLocaleString('zh-CN', { maximumFractionDigits: 2 })
      if (Number.isInteger(value)) return String(value)
      return String(Math.round(value * 1e6) / 1e6)
    }

    function badge(item) {
      if (item.metricId && item.certified) return h('span', { className: 'da-badge cert', title: `${item.certifier ?? ''} ${item.certifiedAt ?? ''}` }, '已认证')
      if (item.metricId) return h('span', { className: 'da-badge raw' }, '未认证')
      return h('span', { className: 'da-badge adhoc' }, '即席查询')
    }

    function Chart({ chart, pal }) {
      const rows = (chart.rows ?? []).slice(0, 24)
      const yField = Array.isArray(chart.y) ? chart.y[0] : chart.y
      const xField = chart.x
      const width = 560
      const height = 240
      if (rows.length === 0) return h('div', { className: 'da-muted' }, '暂无数据')
      if (chart.type === 'table') return Table({ columns: chart.columns, rows: chart.rows })

      const values = rows.map((row) => (typeof row[yField] === 'number' ? row[yField] : 0))
      const children = []
      if (chart.type === 'pie') {
        const total = values.reduce((sum, item) => sum + item, 0) || 1
        let angle = -Math.PI / 2
        const cx = 160
        const cy = 120
        const radius = 80
        rows.forEach((row, index) => {
          const portion = values[index] / total
          const next = angle + portion * Math.PI * 2
          const large = portion > 0.5 ? 1 : 0
          const x1 = cx + Math.cos(angle) * radius
          const y1 = cy + Math.sin(angle) * radius
          const x2 = cx + Math.cos(next) * radius
          const y2 = cy + Math.sin(next) * radius
          children.push(h('path', { key: index, d: `M ${cx} ${cy} L ${x1} ${y1} A ${radius} ${radius} 0 ${large} 1 ${x2} ${y2} Z`, fill: pal[index % PALETTE.length] }, h('title', null, `${row[xField]}: ${displayValue(values[index], chart.format)}`)))
          children.push(h('rect', { key: `r${index}`, x: 300, y: 20 + index * 20, width: 8, height: 8, fill: pal[index % PALETTE.length] }))
          children.push(h('text', { key: `t${index}`, x: 314, y: 28 + index * 20, fontSize: 11, fill: 'currentColor' }, `${row[xField]} · ${displayValue(values[index], chart.format)}`))
          angle = next
        })
        return h('svg', { viewBox: `0 0 ${width} ${height}`, width: '100%', role: 'img' }, children)
      }

      const padding = { top: 12, right: 12, bottom: 36, left: 48 }
      const innerWidth = width - padding.left - padding.right
      const innerHeight = height - padding.top - padding.bottom
      const max = Math.max(...values, 0)
      const min = Math.min(0, ...values)
      const span = max - min || 1
      const yAt = (value) => padding.top + innerHeight - ((value - min) / span) * innerHeight
      const band = innerWidth / rows.length
      children.push(h('line', { x1: padding.left, y1: padding.top, x2: padding.left, y2: padding.top + innerHeight, stroke: '#d0d7de' }))
      children.push(h('line', { x1: padding.left, y1: yAt(0), x2: width - padding.right, y2: yAt(0), stroke: '#d0d7de' }))
      if (chart.type === 'line') {
        const points = rows.map((row, index) => ({ x: padding.left + band * index + band / 2, y: yAt(values[index]), label: row[xField], value: values[index] }))
        children.push(h('polyline', { fill: 'none', stroke: pal[0], strokeWidth: 2.2, points: points.map((p) => `${p.x},${p.y}`).join(' ') }))
        points.forEach((point, index) => {
          children.push(h('circle', { key: `c${index}`, cx: point.x, cy: point.y, r: 3.5, fill: pal[0] }, h('title', null, `${point.label}: ${displayValue(point.value, chart.format)}`)))
          children.push(h('text', { key: `l${index}`, x: point.x, y: height - 12, fontSize: 10, textAnchor: 'middle', fill: '#6e7781' }, String(point.label ?? '').slice(0, 8)))
        })
      } else {
        rows.forEach((row, index) => {
          const x = padding.left + band * index + band * 0.15
          const barWidth = band * 0.7
          const y = yAt(Math.max(values[index], 0))
          const zero = yAt(0)
          const top = Math.min(y, zero)
          const barHeight = Math.max(2, Math.abs(zero - y))
          children.push(h('rect', { key: `b${index}`, x, y: top, width: barWidth, height: barHeight, fill: pal[index % PALETTE.length], rx: 2 }, h('title', null, `${row[xField]}: ${displayValue(values[index], chart.format)}`)))
          children.push(h('text', { key: `l${index}`, x: x + barWidth / 2, y: height - 12, fontSize: 10, textAnchor: 'middle', fill: '#6e7781' }, String(row[xField] ?? '').slice(0, 8)))
        })
      }
      return h('svg', { viewBox: `0 0 ${width} ${height}`, width: '100%', role: 'img' }, children)
    }

    function Table({ columns, rows }) {
      const cols = columns ?? (rows[0] ? Object.keys(rows[0]) : [])
      return h(
        'table',
        { className: 'da-table' },
        h('thead', null, h('tr', null, cols.map((column) => h('th', { key: column }, column)))),
        h(
          'tbody',
          null,
          (rows ?? []).slice(0, 40).map((row, index) =>
            h('tr', { key: index }, cols.map((column) => h('td', { key: column }, displayValue(row[column])))),
          ),
        ),
      )
    }

    function queryBlock(item) {
      return item.queryText ? h('details', { className: 'da-q' }, h('summary', null, '查看查询'), h('pre', null, item.queryText)) : null
    }

    function DataIcon({ size = 16 }) {
      return h(
        'svg',
        { viewBox: '0 0 24 24', width: size, height: size, 'aria-hidden': true },
        h('rect', { x: 3, y: 4, width: 18, height: 16, rx: 2, fill: 'none', stroke: 'currentColor', strokeWidth: 1.6 }),
        h('rect', { x: 5.5, y: 13, width: 2.2, height: 5, rx: 0.4, fill: 'currentColor' }),
        h('rect', { x: 9.1, y: 10, width: 2.2, height: 8, rx: 0.4, fill: 'currentColor' }),
        h('rect', { x: 12.7, y: 8, width: 2.2, height: 10, rx: 0.4, fill: 'currentColor' }),
        h('circle', { cx: 18, cy: 8.5, r: 2.2, fill: 'none', stroke: 'currentColor', strokeWidth: 1.4 }),
      )
    }

    function DataPanel() {
      const [documents, setDocuments] = useState(null)
      const [docId, setDocId] = useState(null)
      const [doc, setDoc] = useState(null)
      const [error, setError] = useState('')
      const [status, setStatus] = useState('')
      const docRef = useRef(null)
      docRef.current = doc
      const themeDef = (doc && THEMES[doc.theme]) || null
      const pal = themeDef ? themeDef.palette : PALETTE

      const loadDocuments = useCallback(async () => {
        try {
          const data = await request(`${API}/dashboards`)
          setDocuments(data.dashboards)
          setDocId((current) => (current && data.dashboards.some((item) => item.dashboardId === current) ? current : data.dashboards[0]?.dashboardId ?? null))
          if (data.dashboards.length === 0) setDoc(null)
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
        request(`${API}/dashboard?id=${encodeURIComponent(docId)}`)
          .then((data) => {
            if (live) {
              setDoc(data)
              setError('')
            }
          })
          .catch((caught) => {
            if (live) setError(String(caught.message || caught))
          })
        return () => {
          live = false
        }
      }, [docId])

      // Pick up changes made through chat tools, and let a dashboard with a refresh interval re-run when it is due.
      useEffect(() => {
        if (!docId) return
        const handle = setInterval(() => {
          if (document.hidden) return
          request(`${API}/dashboard?id=${encodeURIComponent(docId)}`)
            .then((data) => {
              const current = docRef.current
              if (current && current.id === data.id && data.version > current.version) {
                setDoc(data)
                setStatus(`已同步 v${data.version}`)
                void loadDocuments()
              }
            })
            .catch(() => {})
        }, 20000)
        return () => clearInterval(handle)
      }, [docId, loadDocuments])

      const post = async (path, body, okLabel) => {
        setStatus('处理中…')
        try {
          const saved = await request(`${API}/${path}`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(body),
          })
          setDoc(saved)
          setStatus(okLabel(saved))
          void loadDocuments()
        } catch (caught) {
          setStatus('失败')
          setError(String(caught.message || caught))
        }
      }

      return h(
        'div',
        { className: 'da-root', 'data-plugin': NS, 'data-theme': doc && doc.theme ? doc.theme : 'light', style: themeDef ? themeDef.vars : undefined },
        h('style', null, CSS),
        h(
          'div',
          { className: 'da-bar' },
          h('h2', { className: 'da-title' }, '数据'),
          documents && documents.length > 0
            ? h(
                'select',
                { className: 'da-select', value: docId ?? '', onChange: (event) => setDocId(event.target.value), 'aria-label': '选择仪表盘' },
                documents.map((item) => h('option', { key: item.dashboardId, value: item.dashboardId }, `${item.title} · v${item.version}`)),
              )
            : null,
          h('span', { className: 'da-spacer' }),
          doc
            ? h('button', { className: 'da-btn primary', onClick: () => void post('refresh', { dashboardId: doc.id }, (saved) => (docRef.current && saved.version === docRef.current.version ? `已检查，数据没有变化（v${saved.version}）` : `已刷新 v${saved.version}`)) }, '刷新数据')
            : null,
          doc && doc.refreshMinutes ? h('span', { className: 'da-muted' }, `每 ${doc.refreshMinutes} 分钟自动刷新`) : null,
          status ? h('span', { className: 'da-muted' }, status) : null,
          doc && Array.isArray(doc.versions) && doc.versions.length > 1
            ? h(
                'select',
                {
                  className: 'da-select',
                  value: '',
                  'aria-label': '回滚到历史版本',
                  onChange: (event) => {
                    const version = Number(event.target.value)
                    event.target.value = ''
                    if (version) void post('rollback', { dashboardId: doc.id, version }, (saved) => `已回滚，当前 v${saved.version}`)
                  },
                },
                h('option', { value: '' }, `回滚到版本…（当前 v${doc.version}）`),
                doc.versions
                  .filter((item) => item.version !== doc.version)
                  .map((item) => h('option', { key: item.version, value: String(item.version) }, `v${item.version}${item.note ? ' · ' + item.note : ''}`)),
              )
            : null,
          h('button', { className: 'da-btn', onClick: () => void loadDocuments() }, '刷新列表'),
        ),
        error ? h('div', { className: 'da-error' }, error) : null,
        doc
          ? h(
              'div',
              { className: 'da-body' },
              doc.lastRefreshWarnings?.length ? h('div', { className: 'da-warn' }, doc.lastRefreshWarnings.join('\n')) : null,
              h(
                'div',
                { className: 'da-kpis' },
                (doc.kpis ?? []).map((kpi) =>
                  h(
                    'article',
                    { className: 'da-card', key: kpi.id },
                    h('div', { className: 'da-card-top' }, h('h3', null, kpi.title), badge(kpi)),
                    h('div', { className: 'da-value' }, displayValue(kpi.value, kpi.format) || '—'),
                    h('div', { className: 'da-meta' }, `${kpi.queryId} · ${kpi.at ?? ''}`),
                    queryBlock(kpi),
                  ),
                ),
              ),
              (doc.charts ?? []).map((chart) =>
                h(
                  'article',
                  { className: 'da-card', key: chart.id },
                  h('div', { className: 'da-card-top' }, h('h3', null, chart.title), badge(chart)),
                  h(Chart, { chart, pal }),
                  h('div', { className: 'da-meta' }, `${chart.queryId} · ${chart.at ?? ''}`),
                  queryBlock(chart),
                ),
              ),
              (doc.tables ?? []).map((table) =>
                h(
                  'article',
                  { className: 'da-card', key: table.id },
                  h('div', { className: 'da-card-top' }, h('h3', null, table.title), badge(table)),
                  h(Table, { columns: table.columns, rows: table.rows }),
                  h('div', { className: 'da-meta' }, `${table.queryId} · ${table.at ?? ''}`),
                  queryBlock(table),
                ),
              ),
              doc.story?.text
                ? h(
                    'article',
                    { className: 'da-card' },
                    h('h3', null, '数据故事'),
                    h('div', { className: 'da-story' }, doc.story.text),
                    doc.story.flags?.length ? h('div', { className: 'da-warn' }, doc.story.flags.map((flag) => `未绑定数字：${flag.number}`).join('\n')) : null,
                  )
                : null,
            )
          : h(
              'div',
              { className: 'da-empty' },
              documents === null ? '加载中…' : '还没有仪表盘。在对话里加载一份 CSV 或说出要看的指标，让我用 data_source_add 和 data_dashboard_create 建盘；之后这里会出现可刷新的视图。',
            ),
      )
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register({ name: 'sidebar.panellist', id: 'data', order: 22, label: () => '数据' }, DataIcon),
        )
        ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: 'data' }, DataPanel))
      },
    }
  },
})
