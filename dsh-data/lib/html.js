/**
 * Self-contained interactive HTML export: no CDN, no external fonts or scripts.
 */
import { displayValue, themeOf } from './model.js'
import { listTokens } from './story.js'
import { renderChartSvg, renderTableHtml } from './charts.js'

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

function badge(item) {
  if (item.metricId && item.certified) {
    return `<span class="badge cert" title="由 ${escapeHtml(item.certifier ?? 'data-team')} 于 ${escapeHtml(item.certifiedAt ?? '')} 认证">已认证</span>`
  }
  if (item.metricId) return `<span class="badge raw" title="该指标尚未认证">未认证</span>`
  return `<span class="badge adhoc" title="一次性查询，非正式指标">即席查询</span>`
}

function provenance(item) {
  const source = item.provenance?.path || item.provenance?.url || item.provenance?.sourceId || ''
  return `<div class="meta">查询 ${escapeHtml(item.queryId ?? '')} · ${escapeHtml(item.at ?? '')}${source ? ' · ' + escapeHtml(source) : ''}</div>`
}

function queryDetails(item) {
  if (!item.queryText) return ''
  return `<details class="q"><summary>查看查询</summary><pre>${escapeHtml(item.queryText)}</pre></details>`
}

function themeCss(theme) {
  return `:root { color-scheme: ${theme.dark ? 'dark' : 'light'}; --bg: ${theme.bg}; --card: ${theme.card}; --text: ${theme.text}; --muted: ${theme.muted}; --border: ${theme.border}; --accent: ${theme.accent}; }`
}

export function buildHtml(dashboard) {
  const theme = themeOf(dashboard)
  const kpis = (dashboard.kpis ?? []).map((kpi) => `
    <article class="kpi">
      <div class="kpi-top"><h3>${escapeHtml(kpi.title)}</h3>${badge(kpi)}</div>
      <div class="kpi-value">${escapeHtml(displayValue(kpi.value, kpi.format))}</div>
      ${provenance(kpi)}${queryDetails(kpi)}
    </article>`).join('')

  const charts = (dashboard.charts ?? []).map((chart) => `
    <article class="card">
      <div class="kpi-top"><h3>${escapeHtml(chart.title)}</h3>${badge(chart)}</div>
      ${chart.type === 'table' ? renderTableHtml(chart.columns, chart.rows) : renderChartSvg(chart, chart.rows, theme.palette)}
      ${provenance(chart)}${queryDetails(chart)}
    </article>`).join('')

  const tables = (dashboard.tables ?? []).map((table) => `
    <article class="card">
      <div class="kpi-top"><h3>${escapeHtml(table.title)}</h3>${badge(table)}</div>
      ${renderTableHtml(table.columns, table.rows)}
      ${provenance(table)}${queryDetails(table)}
    </article>`).join('')

  const flags = (dashboard.story?.flags ?? []).map((flag) => `<li>未绑定数字：${escapeHtml(flag.number)}</li>`).join('')
  const story = `
    <article class="card story">
      <h3>数据故事</h3>
      <p>${escapeHtml(dashboard.story?.text ?? '').replaceAll('\n', '<br/>')}</p>
      ${flags ? `<ul class="flags">${flags}</ul>` : ''}
    </article>`

  const warnings = (dashboard.lastRefreshWarnings ?? []).map((item) => `<li>${escapeHtml(item)}</li>`).join('')

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1"/>
  <title>${escapeHtml(dashboard.title)} · dsh-data</title>
  <style>
    ${themeCss(theme)}
    body { margin: 0; font-family: ui-sans-serif, system-ui, "PingFang SC", "Noto Sans SC", sans-serif; background: var(--bg); color: var(--text); }
    header { padding: 20px 24px 8px; }
    h1 { margin: 0 0 4px; font-size: 22px; }
    .sub { color: var(--muted); font-size: 13px; }
    main { padding: 8px 24px 40px; display: flex; flex-direction: column; gap: 16px; }
    .kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 12px; }
    .kpi, .card { background: var(--card); border: 1px solid var(--border); border-radius: 10px; padding: 14px 16px; }
    .kpi-top, .card .kpi-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    h3 { margin: 0; font-size: 13px; font-weight: 600; color: var(--muted); }
    .kpi-value { font-size: 28px; font-weight: 650; margin: 8px 0 4px; font-variant-numeric: tabular-nums; }
    .badge { font-size: 11px; border-radius: 999px; padding: 2px 8px; }
    .badge.cert { background: #dcfce7; color: #166534; }
    .badge.raw { background: #fef3c7; color: #92400e; }
    .badge.adhoc { background: #eef2ff; color: #3730a3; }
    .meta { font-size: 11px; color: var(--muted); margin-top: 8px; word-break: break-all; }
    .da-table { border-collapse: collapse; width: 100%; font-size: 12px; }
    .da-table th, .da-table td { border-bottom: 1px solid var(--border); text-align: left; padding: 6px 8px; }
    .story p { line-height: 1.7; margin: 8px 0 0; }
    .flags { color: #b45309; font-size: 12px; }
    svg { max-width: 100%; height: auto; }
    details.q { margin-top: 6px; font-size: 12px; color: var(--muted); }
    details.q pre { margin: 6px 0 0; padding: 8px 10px; border-radius: 6px; background: var(--bg); color: var(--text); white-space: pre-wrap; font-size: 12px; }
    footer { padding: 0 24px 24px; color: var(--muted); font-size: 12px; }
  </style>
</head>
<body>
  <header>
    <h1>${escapeHtml(dashboard.title)}</h1>
    <div class="sub">v${dashboard.version} · 更新于 ${escapeHtml(dashboard.updatedAt ?? '')} · 由 dsh-data 导出，图表数字均来自已存储的查询结果</div>
  </header>
  <main>
    ${warnings ? `<ul class="flags">${warnings}</ul>` : ''}
    <section class="kpis">${kpis || '<p class="sub">没有指标卡</p>'}</section>
    ${charts}
    ${tables}
    ${dashboard.story?.text ? story : ''}
  </main>
  <footer>离线可打开的自包含报告，无外部脚本。打开后数字不会自动刷新；要更新请在 DSH 里对仪表盘执行刷新后再导出。</footer>
  <script>
    document.querySelectorAll('rect, path, circle').forEach((node) => {
      node.addEventListener('click', () => {
        const title = node.querySelector('title')
        if (title) node.setAttribute('data-tip', title.textContent)
      })
    })
  </script>
</body>
</html>
`
}

/* ── Scrolling data story ("scrollyteller") ─────────────────────────────── */

function widgetFor(dashboard, token) {
  const all = [...(dashboard.kpis ?? []), ...(dashboard.charts ?? []), ...(dashboard.tables ?? [])]
  if (token.kind === 'kpi') return all.find((item) => item.id === token.id)
  if (token.kind === 'chart') return all.find((item) => item.id === token.id)
  if (token.kind === 'metric') return all.find((item) => item.metricId === token.id)
  return all.find((item) => item.queryId === token.id)
}

function stageCard(item, theme) {
  const body = item.rows
    ? item.type === 'table' || (!item.type && item.columns)
      ? renderTableHtml(item.columns, item.rows)
      : renderChartSvg(item, item.rows, theme.palette)
    : `<div class="kpi-value">${escapeHtml(displayValue(item.value, item.format))}</div>`
  return `<div class="kpi-top"><h3>${escapeHtml(item.title)}</h3>${badge(item)}</div>${body}${provenance(item)}${queryDetails(item)}`
}

/** One step per story paragraph; the chart/KPI cited in that paragraph is pinned beside it while it is on screen. */
export function buildScrolly(dashboard) {
  const theme = themeOf(dashboard)
  const textParts = String(dashboard.story?.text ?? '').split(/\n{2,}/).map((part) => part.trim()).filter(Boolean)
  const templateParts = String(dashboard.story?.template ?? '').split(/\n{2,}/).map((part) => part.trim()).filter(Boolean)
  const aligned = templateParts.length === textParts.length
  const pool = [...(dashboard.charts ?? []), ...(dashboard.kpis ?? []), ...(dashboard.tables ?? [])]
  const stage = []
  const stageIndex = new Map()
  const stageOf = (item) => {
    if (!stageIndex.has(item)) {
      stageIndex.set(item, stage.length)
      stage.push(item)
    }
    return stageIndex.get(item)
  }
  const steps = textParts.map((paragraph, index) => {
    let item
    if (aligned) {
      for (const token of listTokens(templateParts[index])) {
        item = widgetFor(dashboard, token)
        if (item) break
      }
    }
    if (!item && pool.length) item = pool[Math.min(index, pool.length - 1)]
    return { paragraph, stage: item ? stageOf(item) : -1 }
  })

  const cards = stage.map((item, index) => `<article class="card stage-item${index === 0 ? ' on' : ''}" data-stage="${index}">${stageCard(item, theme)}</article>`).join('')
  const blocks = steps.map((step, index) => `<section class="step${index === 0 ? ' on' : ''}" data-stage="${step.stage}"><p>${escapeHtml(step.paragraph).replaceAll('\n', '<br/>')}</p></section>`).join('')
  const flags = (dashboard.story?.flags ?? []).length ? `<p class="flags">注意：故事里有 ${(dashboard.story.flags).length} 个未绑定查询的数字。</p>` : ''

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1"/>
  <title>${escapeHtml(dashboard.title)} · 数据故事</title>
  <style>
    ${themeCss(theme)}
    body { margin: 0; font-family: ui-sans-serif, system-ui, "PingFang SC", "Noto Sans SC", sans-serif; background: var(--bg); color: var(--text); }
    header { padding: 36px 24px 12px; max-width: 1100px; margin: 0 auto; }
    h1 { margin: 0 0 6px; font-size: 28px; }
    .sub { color: var(--muted); font-size: 13px; }
    .wrap { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr); gap: 32px; max-width: 1100px; margin: 0 auto; padding: 0 24px 80px; }
    .steps .step { min-height: 70vh; display: flex; align-items: center; opacity: .35; transition: opacity .3s; }
    .steps .step.on { opacity: 1; }
    .steps p { font-size: 20px; line-height: 1.8; margin: 0; }
    .stage { position: sticky; top: 0; height: 100vh; display: flex; align-items: center; }
    .stage-item { display: none; width: 100%; box-sizing: border-box; }
    .stage-item.on { display: block; }
    .card { background: var(--card); border: 1px solid var(--border); border-radius: 12px; padding: 18px 20px; }
    .kpi-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    h3 { margin: 0; font-size: 13px; font-weight: 600; color: var(--muted); }
    .kpi-value { font-size: 44px; font-weight: 650; margin: 14px 0 6px; font-variant-numeric: tabular-nums; }
    .badge { font-size: 11px; border-radius: 999px; padding: 2px 8px; }
    .badge.cert { background: #dcfce7; color: #166534; }
    .badge.raw { background: #fef3c7; color: #92400e; }
    .badge.adhoc { background: #eef2ff; color: #3730a3; }
    .meta { font-size: 11px; color: var(--muted); margin-top: 8px; word-break: break-all; }
    .da-table { border-collapse: collapse; width: 100%; font-size: 12px; }
    .da-table th, .da-table td { border-bottom: 1px solid var(--border); text-align: left; padding: 6px 8px; }
    details.q { margin-top: 6px; font-size: 12px; color: var(--muted); }
    details.q pre { margin: 6px 0 0; padding: 8px 10px; border-radius: 6px; background: var(--bg); color: var(--text); white-space: pre-wrap; }
    .flags { color: #b45309; font-size: 12px; }
    svg { max-width: 100%; height: auto; }
    footer { padding: 0 24px 24px; color: var(--muted); font-size: 12px; text-align: center; }
    @media (max-width: 820px) {
      .wrap { grid-template-columns: 1fr; }
      .stage { position: static; height: auto; order: -1; margin-bottom: 16px; }
      .stage-item { display: block; margin-bottom: 12px; }
      .steps .step { min-height: 0; padding: 16px 0; opacity: 1; }
    }
  </style>
</head>
<body>
  <header>
    <h1>${escapeHtml(dashboard.title)}</h1>
    <div class="sub">数据故事 · v${dashboard.version} · 更新于 ${escapeHtml(dashboard.updatedAt ?? '')} · 向下滚动，右侧的图表会随文字切换</div>
    ${flags}
  </header>
  <div class="wrap">
    <div class="steps">${blocks}</div>
    <div class="stage">${cards}</div>
  </div>
  <footer>离线可打开的自包含故事，无外部脚本；每个数字都来自已存储的查询结果。</footer>
  <script>
    (function () {
      var items = document.querySelectorAll('.stage-item');
      var steps = document.querySelectorAll('.step');
      function show(index) {
        steps.forEach(function (step) { step.classList.toggle('on', step.getAttribute('data-stage') === String(index)); });
        if (index < 0) return;
        items.forEach(function (item) { item.classList.toggle('on', item.getAttribute('data-stage') === String(index)); });
      }
      if (!('IntersectionObserver' in window)) { items.forEach(function (item) { item.classList.add('on'); }); return; }
      var observer = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) { if (entry.isIntersecting) show(Number(entry.target.getAttribute('data-stage'))); });
      }, { rootMargin: '-45% 0px -45% 0px' });
      steps.forEach(function (step) { observer.observe(step); });
    })();
  </script>
</body>
</html>
`
}
