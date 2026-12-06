/**
 * Data stories must be sourced. Templates may only introduce numbers through
 * {{query:id.field}} or {{metric:id}} tokens; leftover bare numbers are flagged
 * (and rejected in strict mode) so the model cannot invent a KPI.
 */
import { displayValue, fieldValue, primaryValue } from './model.js'

export const TOKEN = /\{\{(metric|query|kpi|chart):([A-Za-z0-9_-]+)(?:\.([A-Za-z0-9_\u4e00-\u9fff]+))?(?:\|(number|currency|percent))?\}\}/g
const YEAR = /^(19|20)\d{2}$/
const BARE_NUMBER = /(?:¥|\$)?-?\d+(?:\.\d+)?%?/g

export function listTokens(template) {
  return [...String(template ?? '').matchAll(TOKEN)].map((match) => ({
    raw: match[0],
    kind: match[1],
    id: match[2],
    field: match[3],
    format: match[4],
  }))
}

export function resolveToken(token, context) {
  if (token.kind === 'kpi') {
    const kpi = context.kpis?.[token.id]
    if (!kpi) throw new Error(`story references unknown kpi: ${token.id}`)
    return { value: kpi.value, format: token.format ?? kpi.format, queryId: kpi.queryId, metricId: kpi.metricId, certified: kpi.certified === true, field: token.field }
  }
  if (token.kind === 'chart') {
    const chart = context.charts?.[token.id]
    if (!chart) throw new Error(`story references unknown chart: ${token.id}`)
    const row = chart.rows?.[0] ?? {}
    const field = token.field || chart.y?.[0]
    if (row[field] === undefined) throw new Error(`chart ${token.id} has no field ${field}`)
    return { value: row[field], format: token.format ?? chart.format, queryId: chart.queryId, metricId: chart.metricId, certified: chart.certified === true, field }
  }
  if (token.kind === 'metric') {
    const metric = context.metrics[token.id]
    if (!metric) throw new Error(`story references unknown metric: ${token.id}`)
    const result = context.results[metric.queryId]
    if (!result) throw new Error(`metric ${token.id} has no stored query result`)
    return { value: primaryValue(result), format: token.format ?? metric.format, queryId: metric.queryId, metricId: token.id, certified: metric.certified === true }
  }
  const result = context.results[token.id]
  if (!result) throw new Error(`story references unknown query: ${token.id}`)
  const value = fieldValue(result, token.field)
  if (value === undefined) throw new Error(`query ${token.id} has no field ${token.field ?? '(primary)'}`)
  return { value, format: token.format, queryId: token.id, field: token.field, certified: false }
}

export function renderStory(template, context, { strict = true } = {}) {
  const source = String(template ?? '')
  const flags = []
  const citations = []
  const rendered = source.replace(TOKEN, (raw, kind, id, field, format) => {
    const token = { raw, kind, id, field, format }
    const resolved = resolveToken(token, context)
    citations.push({ ...resolved, token: raw })
    return displayValue(resolved.value, resolved.format)
  })

  const leftover = source.replace(TOKEN, ' ')
  for (const match of leftover.match(BARE_NUMBER) ?? []) {
    const digits = match.replace(/[¥$%,]/g, '')
    if (YEAR.test(digits)) continue
    flags.push({ number: match, reason: 'unbacked_number' })
  }

  if (strict && flags.length > 0) {
    const listed = flags.map((item) => item.number).join(', ')
    throw new Error(`story contains numbers that are not bound to a query or metric: ${listed}. Use {{query:id.field}} or {{metric:id}} tokens.`)
  }

  return { template: source, text: rendered, flags, citations }
}
