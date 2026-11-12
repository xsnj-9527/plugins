/**
 * Self-contained HTML report of a workbook: grids with styles, conditional
 * formats, checkboxes, comments and bar/line/pie charts. No scripts, no network.
 */
import { computeWorkbook, displayValue } from './formula.js'
import { columnName, expandRange, parseRef } from './model.js'

const PALETTE = ['#4d6bfe', '#16a34a', '#d97706', '#db2777', '#7c3aed', '#0891b2', '#64748b', '#ea580c']

export const escapeHtml = (value) =>
  String(value ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch])

/** Does a computed value satisfy a conditional-format rule? */
export function ruleMatches(rule, value) {
  const text = value === undefined || value === null ? '' : String(value)
  if (rule.op === 'empty') return text === ''
  if (rule.op === 'notEmpty') return text !== ''
  if (rule.op === 'contains') return text.toLowerCase().includes(String(rule.value ?? '').toLowerCase())
  const numeric = text.trim() !== '' && Number.isFinite(Number(text))
  const target = Number(rule.value)
  const bothNumeric = numeric && Number.isFinite(target) && String(rule.value).trim() !== ''
  if (rule.op === 'between') {
    const hi = Number(rule.value2)
    return numeric && Number.isFinite(target) && Number.isFinite(hi) && Number(text) >= Math.min(target, hi) && Number(text) <= Math.max(target, hi)
  }
  if (rule.op === 'eq') return bothNumeric ? Number(text) === target : text.toLowerCase() === String(rule.value ?? '').toLowerCase()
  if (rule.op === 'ne') return bothNumeric ? Number(text) !== target : text.toLowerCase() !== String(rule.value ?? '').toLowerCase()
  if (!bothNumeric) return false
  const n = Number(text)
  return rule.op === 'gt' ? n > target : rule.op === 'gte' ? n >= target : rule.op === 'lt' ? n < target : n <= target
}

export function inRange(range, ref) {
  const refs = expandRange(range)
  return Boolean(refs?.includes(ref))
}

function chartData(sheet, values, chart) {
  const refs = expandRange(chart.range)
  if (!refs?.length) return null
  const first = parseRef(chart.range.split(':')[0])
  const last = parseRef(chart.range.split(':')[1])
  if (!first || !last) return null
  const at = (col, row) => {
    const ref = `${columnName(col)}${row + 1}`
    return { ref, value: values[ref], cell: sheet.cells[ref] }
  }
  const labels = []
  for (let row = first.row + 1; row <= last.row; row += 1) labels.push(String(displayValue(at(first.col, row).value, at(first.col, row).cell?.style)))
  const series = []
  for (let col = first.col + 1; col <= last.col; col += 1) {
    const data = []
    for (let row = first.row + 1; row <= last.row; row += 1) {
      const n = Number(at(col, row).value)
      data.push(Number.isFinite(n) ? n : 0)
    }
    series.push({ name: String(at(col, first.row).value ?? ''), data })
  }
  return { labels, series }
}

export function chartSvg(sheet, values, chart) {
  const data = chartData(sheet, values, chart)
  if (!data || data.labels.length === 0 || data.series.length === 0) return '<p class="muted">（图表区域没有数据）</p>'
  const width = 520
  const height = 280
  const pad = { l: 48, r: 12, t: 16, b: 44 }
  const parts = [`<svg viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${escapeHtml(chart.title)}">`]
  if (chart.type === 'pie') {
    const s = data.series[0]
    const total = s.data.reduce((sum, x) => sum + Math.max(0, x), 0) || 1
    const cx = 150
    const cy = 140
    const r = 100
    let angle = -Math.PI / 2
    s.data.forEach((raw, i) => {
      const value = Math.max(0, raw)
      if (value === 0) return
      const sweep = (value / total) * Math.PI * 2
      const x1 = cx + r * Math.cos(angle)
      const y1 = cy + r * Math.sin(angle)
      const x2 = cx + r * Math.cos(angle + sweep)
      const y2 = cy + r * Math.sin(angle + sweep)
      const large = sweep > Math.PI ? 1 : 0
      const path = sweep >= Math.PI * 2 - 1e-6 ? `M${cx - r},${cy}a${r},${r} 0 1,0 ${2 * r},0a${r},${r} 0 1,0 ${-2 * r},0` : `M${cx},${cy}L${x1},${y1}A${r},${r} 0 ${large},1 ${x2},${y2}Z`
      parts.push(`<path d="${path}" fill="${PALETTE[i % PALETTE.length]}"><title>${escapeHtml(data.labels[i])}: ${value}</title></path>`)
      angle += sweep
    })
    data.labels.forEach((label, i) => {
      parts.push(`<rect x="290" y="${24 + i * 20}" width="10" height="10" fill="${PALETTE[i % PALETTE.length]}"/><text x="306" y="${33 + i * 20}" font-size="12" fill="#334155">${escapeHtml(label)} (${Math.round(((Math.max(0, s.data[i]) / total) * 1000)) / 10}%)</text>`)
    })
  } else {
    const all = data.series.flatMap((s) => s.data)
    const max = Math.max(0, ...all)
    const min = Math.min(0, ...all)
    const span = max - min || 1
    const plotW = width - pad.l - pad.r
    const plotH = height - pad.t - pad.b
    const y = (v) => pad.t + plotH - ((v - min) / span) * plotH
    for (let i = 0; i <= 4; i += 1) {
      const v = min + (span * i) / 4
      parts.push(`<line x1="${pad.l}" x2="${width - pad.r}" y1="${y(v)}" y2="${y(v)}" stroke="#e2e8f0"/><text x="${pad.l - 6}" y="${y(v) + 4}" font-size="10" text-anchor="end" fill="#64748b">${Math.round(v * 100) / 100}</text>`)
    }
    const step = plotW / data.labels.length
    data.labels.forEach((label, i) => {
      parts.push(`<text x="${pad.l + step * (i + 0.5)}" y="${height - 24}" font-size="10" text-anchor="middle" fill="#64748b">${escapeHtml(label.slice(0, 10))}</text>`)
    })
    if (chart.type === 'bar') {
      const bw = (step * 0.7) / data.series.length
      data.series.forEach((s, si) => {
        s.data.forEach((v, i) => {
          const x = pad.l + step * i + step * 0.15 + bw * si
          parts.push(`<rect x="${x}" y="${Math.min(y(v), y(0))}" width="${bw}" height="${Math.abs(y(v) - y(0))}" fill="${PALETTE[si % PALETTE.length]}"><title>${escapeHtml(s.name)} · ${escapeHtml(data.labels[i])}: ${v}</title></rect>`)
        })
      })
    } else {
      data.series.forEach((s, si) => {
        const points = s.data.map((v, i) => `${pad.l + step * (i + 0.5)},${y(v)}`).join(' ')
        parts.push(`<polyline fill="none" stroke="${PALETTE[si % PALETTE.length]}" stroke-width="2" points="${points}"/>`)
        s.data.forEach((v, i) => parts.push(`<circle cx="${pad.l + step * (i + 0.5)}" cy="${y(v)}" r="3" fill="${PALETTE[si % PALETTE.length]}"><title>${escapeHtml(s.name)} · ${escapeHtml(data.labels[i])}: ${v}</title></circle>`))
      })
    }
    data.series.forEach((s, si) => {
      parts.push(`<rect x="${pad.l + si * 110}" y="${height - 14}" width="9" height="9" fill="${PALETTE[si % PALETTE.length]}"/><text x="${pad.l + si * 110 + 13}" y="${height - 6}" font-size="10" fill="#334155">${escapeHtml(s.name.slice(0, 12))}</text>`)
    })
  }
  parts.push('</svg>')
  return parts.join('')
}

export function buildHtml(document) {
  const values = computeWorkbook(document)
  const sections = document.sheets.map((sheet) => {
    const computed = values[sheet.id] ?? {}
    let maxCol = 0
    let maxRow = 0
    for (const ref of Object.keys(sheet.cells)) {
      const spot = parseRef(ref)
      if (spot) {
        maxCol = Math.max(maxCol, spot.col)
        maxRow = Math.max(maxRow, spot.row)
      }
    }
    const head = ['<th></th>']
    for (let col = 0; col <= maxCol; col += 1) head.push(`<th>${columnName(col)}</th>`)
    const body = []
    for (let row = 0; row <= maxRow; row += 1) {
      const cells = [`<th>${row + 1}</th>`]
      for (let col = 0; col <= maxCol; col += 1) {
        const ref = `${columnName(col)}${row + 1}`
        const cell = sheet.cells[ref]
        const value = computed[ref]
        const style = { ...(cell?.style ?? {}) }
        for (const rule of sheet.cf ?? []) {
          if (inRange(rule.range, ref) && ruleMatches(rule, value)) {
            if (rule.bg) style.bg = rule.bg
            if (rule.fg) style.fg = rule.fg
            if (rule.bold) style.bold = true
          }
        }
        const css = [
          style.bold ? 'font-weight:600' : '',
          style.italic ? 'font-style:italic' : '',
          style.align ? `text-align:${style.align}` : /^-?\d/.test(String(value ?? '')) ? 'text-align:right' : '',
          style.bg ? `background:${escapeHtml(style.bg)}` : '',
          style.fg ? `color:${escapeHtml(style.fg)}` : '',
        ].filter(Boolean).join(';')
        let shown = escapeHtml(displayValue(value, cell?.style))
        if (cell?.check) shown = /^(true)$/i.test(String(value)) ? '☑' : '☐'
        const title = cell?.note ? ` title="${escapeHtml(cell.note)}"` : ''
        const mark = cell?.note ? '<i class="note">▾</i>' : ''
        cells.push(`<td${css ? ` style="${css}"` : ''}${title}>${shown}${mark}</td>`)
      }
      body.push(`<tr>${cells.join('')}</tr>`)
    }
    const charts = (sheet.charts ?? []).map((chart) => `<figure><figcaption>${escapeHtml(chart.title || chart.type)}</figcaption>${chartSvg(sheet, computed, chart)}</figure>`).join('')
    return `<section><h2>${escapeHtml(sheet.name)}</h2><div class="scroll"><table><thead><tr>${head.join('')}</tr></thead><tbody>${body.join('')}</tbody></table></div>${charts ? `<div class="charts">${charts}</div>` : ''}</section>`
  })
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>${escapeHtml(document.title)}</title><style>
body{font:14px/1.5 system-ui,"Microsoft YaHei",sans-serif;margin:24px;color:#1b1f24;background:#fff}
h1{font-size:20px;margin:0 0 4px}h2{font-size:15px;margin:28px 0 8px}.muted{color:#64748b;font-size:12px}
.scroll{overflow:auto;border:1px solid #e2e8f0;border-radius:8px}table{border-collapse:collapse;min-width:100%}
th,td{border:1px solid #eef0f3;padding:4px 10px;min-width:72px;white-space:pre-wrap;position:relative}th{background:#f6f7f9;font-weight:500;color:#64748b;font-size:12px}
.note{position:absolute;top:0;right:1px;font-size:8px;color:#d97706;font-style:normal}
.charts{display:flex;flex-wrap:wrap;gap:20px;margin-top:14px}figure{margin:0}figcaption{font-weight:600;font-size:13px;margin-bottom:4px}
</style></head><body><h1>${escapeHtml(document.title)}</h1><div class="muted">v${document.version} · ${escapeHtml(document.updatedAt)} · 由 dsh-sheets 导出</div>${sections.join('')}</body></html>`
}
