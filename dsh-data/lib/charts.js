/**
 * Inline SVG chart renderer used by the HTML export (the browser panel
 * reimplements a compact copy so it does not need a bundler).
 */
import { displayValue } from './model.js'

const DEFAULT_PALETTE = ['#2563eb', '#16a34a', '#d97706', '#dc2626', '#7c3aed', '#0d9488', '#db2777', '#4b5563']

function numbers(rows, field) {
  return rows.map((row) => {
    const value = row[field]
    return typeof value === 'number' && Number.isFinite(value) ? value : 0
  })
}

function escapeXml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

export function renderChartSvg(chart, rows, PALETTE = DEFAULT_PALETTE) {
  const width = 560
  const height = 260
  const type = chart.type
  const xField = chart.x
  const yField = Array.isArray(chart.y) ? chart.y[0] : chart.y
  const data = (rows ?? []).slice(0, 24)
  if (data.length === 0) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="100%" role="img"><text x="20" y="130" fill="#6e7781" font-size="14">暂无数据</text></svg>`
  }

  if (type === 'pie') {
    const values = numbers(data, yField)
    const total = values.reduce((sum, item) => sum + item, 0) || 1
    const cx = 180
    const cy = 130
    const radius = 90
    let angle = -Math.PI / 2
    const slices = []
    const legend = []
    data.forEach((row, index) => {
      const portion = values[index] / total
      const next = angle + portion * Math.PI * 2
      const large = portion > 0.5 ? 1 : 0
      const x1 = cx + Math.cos(angle) * radius
      const y1 = cy + Math.sin(angle) * radius
      const x2 = cx + Math.cos(next) * radius
      const y2 = cy + Math.sin(next) * radius
      const color = PALETTE[index % PALETTE.length]
      const label = escapeXml(row[xField] ?? `#${index + 1}`)
      slices.push(`<path d="M ${cx} ${cy} L ${x1} ${y1} A ${radius} ${radius} 0 ${large} 1 ${x2} ${y2} Z" fill="${color}"><title>${label}: ${displayValue(values[index], chart.format)}</title></path>`)
      legend.push(`<rect x="320" y="${24 + index * 22}" width="10" height="10" fill="${color}"/><text x="338" y="${34 + index * 22}" font-size="12" fill="currentColor">${label} · ${displayValue(values[index], chart.format)}</text>`)
      angle = next
    })
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="100%" role="img">${slices.join('')}${legend.join('')}</svg>`
  }

  const padding = { top: 16, right: 16, bottom: 48, left: 56 }
  const innerWidth = width - padding.left - padding.right
  const innerHeight = height - padding.top - padding.bottom
  const values = numbers(data, yField)
  const max = Math.max(...values, 0)
  const min = Math.min(0, ...values)
  const span = max - min || 1
  const yAt = (value) => padding.top + innerHeight - ((value - min) / span) * innerHeight
  const band = innerWidth / data.length

  const axis = `<line x1="${padding.left}" y1="${padding.top}" x2="${padding.left}" y2="${padding.top + innerHeight}" stroke="#d0d7de"/>
    <line x1="${padding.left}" y1="${yAt(0)}" x2="${width - padding.right}" y2="${yAt(0)}" stroke="#d0d7de"/>
    <text x="8" y="${padding.top + 10}" font-size="10" fill="#6e7781">${escapeXml(displayValue(max, chart.format))}</text>`

  if (type === 'line') {
    const points = data.map((row, index) => {
      const x = padding.left + band * index + band / 2
      const y = yAt(values[index])
      return { x, y, label: row[xField] ?? '', value: values[index] }
    })
    const polyline = points.map((point) => `${point.x},${point.y}`).join(' ')
    const dots = points.map((point, index) => `<circle cx="${point.x}" cy="${point.y}" r="3.5" fill="${PALETTE[0]}"><title>${escapeXml(point.label)}: ${displayValue(point.value, chart.format)}</title></circle>
      <text x="${point.x}" y="${height - 16}" font-size="10" text-anchor="middle" fill="#6e7781">${escapeXml(String(point.label).slice(0, 8))}</text>`)
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="100%" role="img">${axis}<polyline fill="none" stroke="${PALETTE[0]}" stroke-width="2.2" points="${polyline}"/>${dots.join('')}</svg>`
  }

  // bar (default)
  const bars = data.map((row, index) => {
    const x = padding.left + band * index + band * 0.15
    const barWidth = band * 0.7
    const y = yAt(Math.max(values[index], 0))
    const zero = yAt(0)
    const top = Math.min(y, zero)
    const barHeight = Math.max(2, Math.abs(zero - y))
    const label = escapeXml(String(row[xField] ?? '').slice(0, 8))
    return `<rect x="${x}" y="${top}" width="${barWidth}" height="${barHeight}" fill="${PALETTE[index % PALETTE.length]}" rx="2"><title>${label}: ${displayValue(values[index], chart.format)}</title></rect>
      <text x="${x + barWidth / 2}" y="${height - 16}" font-size="10" text-anchor="middle" fill="#6e7781">${label}</text>`
  })
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="100%" role="img">${axis}${bars.join('')}</svg>`
}

export function renderTableHtml(columns, rows, limit = 40) {
  const header = columns.map((column) => `<th>${escapeXml(column)}</th>`).join('')
  const body = rows.slice(0, limit).map((row) => `<tr>${columns.map((column) => `<td>${escapeXml(displayValue(row[column]))}</td>`).join('')}</tr>`).join('')
  return `<table class="da-table"><thead><tr>${header}</tr></thead><tbody>${body}</tbody></table>`
}
