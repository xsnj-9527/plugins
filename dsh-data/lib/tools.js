/**
 * Model-facing dashboard tools. Definitions are plain registry objects.
 */
import { THEME_NAMES, displayValue } from './model.js'
import { buildHtml, buildScrolly } from './html.js'

const SUMMARY = {
  type: 'object',
  additionalProperties: false,
  required: ['message'],
  properties: {
    message: { type: 'string' },
    sourceId: { type: 'string' },
    queryId: { type: 'string' },
    metricId: { type: 'string' },
    dashboardId: { type: 'string' },
    version: { type: 'integer' },
    certified: { type: 'boolean' },
    path: { type: 'string' },
    bytes: { type: 'integer' },
  },
}

const QUERY_SPEC = {
  type: 'object',
  additionalProperties: false,
  description: 'Structured query (tabular sources) or { sql } for sqlite. Aggregations: sum/avg/count/min/max.',
  properties: {
    sql: { type: 'string', description: 'Read-only SELECT/WITH for sqlite sources only.' },
    columns: { type: 'array', items: { type: 'string' } },
    aggregations: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['op'],
        properties: {
          field: { type: 'string' },
          op: { type: 'string', enum: ['sum', 'avg', 'count', 'min', 'max'] },
          as: { type: 'string' },
        },
      },
    },
    groupBy: { type: 'array', items: { type: 'string' } },
    filters: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['field', 'op'],
        properties: {
          field: { type: 'string' },
          op: { type: 'string', enum: ['eq', 'ne', 'gt', 'gte', 'lt', 'lte', 'in', 'contains'] },
          value: {},
        },
      },
    },
    orderBy: {
      type: 'object',
      additionalProperties: false,
      required: ['field'],
      properties: { field: { type: 'string' }, dir: { type: 'string', enum: ['asc', 'desc'] } },
    },
    limit: { type: 'integer' },
  },
}

const text = (value) => [{ type: 'text', text: value }]
const active = (exec) => {
  if (exec?.signal?.aborted) throw new Error('data operation cancelled')
}

function renderRows(query, limit = 12) {
  if (!query.rows?.length) return '_（没有行）_'
  const columns = query.columns?.length ? query.columns : Object.keys(query.rows[0])
  const lines = [
    `| ${columns.join(' | ')} |`,
    `| ${columns.map(() => '---').join(' | ')} |`,
  ]
  for (const row of query.rows.slice(0, limit)) {
    lines.push(`| ${columns.map((column) => String(displayValue(row[column]) || '').replaceAll('|', '\\|')).join(' | ')} |`)
  }
  if (query.rows.length > limit) lines.push(`_…共 ${query.rows.length} 行_`)
  return lines.join('\n')
}

function dashboardOutline(dashboard) {
  const lines = [
    `# ${dashboard.title} · v${dashboard.version}`,
    '',
    `更新于 ${dashboard.updatedAt}${dashboard.theme ? ` · 主题 ${dashboard.theme}` : ''}${dashboard.refreshMinutes ? ` · 每 ${dashboard.refreshMinutes} 分钟自动刷新` : ''}`,
    '',
  ]
  if (dashboard.kpis.length) {
    lines.push('## 指标')
    for (const kpi of dashboard.kpis) {
      const badge = kpi.certified ? '已认证' : kpi.metricId ? '未认证' : '即席'
      lines.push(`- ${kpi.title}: ${displayValue(kpi.value, kpi.format)} 〔${badge} · ${kpi.queryId} @ ${kpi.at}〕`)
      if (kpi.queryText) lines.push(`  查询：${kpi.queryText.replaceAll('\n', ' ')}`)
    }
    lines.push('')
  }
  if (dashboard.charts.length) {
    lines.push('## 图表')
    for (const chart of dashboard.charts) {
      const badge = chart.certified ? '已认证' : chart.metricId ? '未认证' : '即席'
      lines.push(`- ${chart.title} (${chart.type}, ${chart.rows.length} 行, ${badge}, ${chart.queryId})`)
      if (chart.queryText) lines.push(`  查询：${chart.queryText.replaceAll('\n', ' ')}`)
    }
    lines.push('')
  }
  if (dashboard.story?.text) {
    lines.push('## 数据故事', '', dashboard.story.text, '')
  }
  return lines.join('\n')
}

export function registerTools(ctx, store) {
  ctx.tools.register({
    name: 'data_source_add',
    description:
      'Connect a data source: csv or json file (path), sqlite file (read-only SELECT later), http GET JSON URL, or ingest (rows the model already fetched from another tool/MCP, with provenance). Returns a sourceId used by queries and dashboards. Sample CSV ships at examples/sample-sales.csv in this package.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['type', 'title'],
      properties: {
        type: { type: 'string', enum: ['csv', 'json', 'sqlite', 'http', 'ingest'] },
        title: { type: 'string' },
        path: { type: 'string', description: 'Filesystem path for csv, json, or sqlite.' },
        url: { type: 'string', description: 'http(s) URL for type=http.' },
        rows: { type: 'array', items: { type: 'object' }, description: 'Row objects for type=ingest.' },
        columns: { type: 'array', items: { type: 'string' } },
        provenance: {
          type: 'object',
          additionalProperties: false,
          properties: {
            tool: { type: 'string', description: 'Name of the MCP/tool the rows came from.' },
            note: { type: 'string' },
          },
        },
      },
    },
    output: { schema: SUMMARY, render: (_args, value) => text(value.message) },
    async execute(args, exec) {
      active(exec)
      const source = await store.addSource(args)
      const extra = source.type === 'sqlite' ? '用 data_query 并提供只读 SELECT。' : `列：${(source.columns ?? []).join(', ') || '（未知）'}；${source.rowCount ?? 0} 行。`
      return {
        message: `已连接数据源 ${source.id}（${source.type}）${source.title ? '「' + source.title + '」' : ''}。${extra}`,
        sourceId: source.id,
      }
    },
  })

  ctx.tools.register({
    name: 'data_source_list',
    description: 'List connected data sources in this profile.',
    parameters: { type: 'object', additionalProperties: false, properties: {} },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        required: ['sources', 'message'],
        properties: { sources: { type: 'array', items: { type: 'object' } }, message: { type: 'string' } },
      },
      render: (_args, value) => text(value.message),
    },
    async execute(_args, exec) {
      active(exec)
      const sources = await store.listSources()
      const message = sources.length === 0
        ? '还没有数据源。用 data_source_add 连接 CSV/JSON/SQLite/HTTP，或 ingest 已查询到的行。'
        : sources.map((item) => `- ${item.id} (${item.type}) ${item.title}${item.rowCount != null ? ' · ' + item.rowCount + ' 行' : ''}`).join('\n')
      return { sources: sources.map((item) => ({ sourceId: item.id, type: item.type, title: item.title, rowCount: item.rowCount, path: item.path, url: item.url })), message }
    },
  })

  ctx.tools.register({
    name: 'data_query',
    description:
      'Run a query or aggregation against a source and persist the result. Every later number (KPI, chart, story) must cite the returned queryId. For sqlite, pass spec.sql as a single SELECT. For tabular sources, use aggregations/groupBy/filters.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['sourceId'],
      properties: {
        sourceId: { type: 'string' },
        spec: QUERY_SPEC,
        note: { type: 'string' },
      },
    },
    output: { schema: { type: 'object', additionalProperties: true, required: ['queryId', 'message'], properties: { queryId: { type: 'string' }, sourceId: { type: 'string' }, at: { type: 'string' }, columns: { type: 'array', items: { type: 'string' } }, rowCount: { type: 'integer' }, message: { type: 'string' } } }, render: (_args, value) => text(value.message) },
    async execute(args, exec) {
      active(exec)
      const query = await store.runAndStoreQuery({ sourceId: args.sourceId, spec: args.spec ?? {}, note: args.note })
      return {
        queryId: query.id,
        sourceId: query.sourceId,
        at: query.at,
        columns: query.columns,
        rowCount: query.rowCount,
        message: `查询 ${query.id} 已存储（${query.at}，${query.rowCount} 行，来源 ${query.sourceId}）。\n\n${renderRows(query)}`,
      }
    },
  })

  ctx.tools.register({
    name: 'data_metric_define',
    description:
      'Define a named metric (source + query/aggregation). Defining it does not certify it; call data_metric_certify after a human/data-team review. The metric is run immediately and returns a queryId.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['name', 'sourceId', 'query'],
      properties: {
        name: { type: 'string' },
        sourceId: { type: 'string' },
        query: QUERY_SPEC,
        description: { type: 'string' },
        format: { type: 'string', enum: ['number', 'currency', 'percent'] },
      },
    },
    output: { schema: SUMMARY, render: (_args, value) => text(value.message) },
    async execute(args, exec) {
      active(exec)
      const { metric, query } = await store.saveMetric({ name: args.name, sourceId: args.sourceId, query: args.query, description: args.description, format: args.format })
      const value = query.rows[0]?.[query.primaryField]
      return {
        message: `已定义指标 ${metric.id}「${metric.name}」= ${displayValue(value, metric.format)}（query ${query.id}，尚未认证）。用 data_metric_certify 标记为可信后再放进对外仪表盘。`,
        metricId: metric.id,
        queryId: query.id,
        certified: false,
      }
    },
  })

  ctx.tools.register({
    name: 'data_metric_certify',
    description: 'Mark a defined metric as certified. Charts and KPI cards that use it show an "已认证" badge. Record who certified it and when.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['metricId'],
      properties: {
        metricId: { type: 'string' },
        certifier: { type: 'string', description: 'Person or team name, default data-team.' },
        note: { type: 'string' },
      },
    },
    output: { schema: SUMMARY, render: (_args, value) => text(value.message) },
    async execute(args, exec) {
      active(exec)
      const metric = await store.certifyMetric(args.metricId, { certifier: args.certifier, note: args.note })
      return {
        message: `指标 ${metric.id}「${metric.name}」已由 ${metric.certifier} 于 ${metric.certifiedAt} 认证。`,
        metricId: metric.id,
        certified: true,
      }
    },
  })

  ctx.tools.register({
    name: 'data_metric_update',
    description:
      'Edit a defined metric (name, description, format, or its source/query). Changing the source or query withdraws certification (certified=false): dashboards using it show 未认证 until data_metric_certify is called again after review. Re-runs the query when it changed.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['metricId'],
      properties: {
        metricId: { type: 'string' },
        name: { type: 'string' },
        description: { type: 'string' },
        sourceId: { type: 'string' },
        query: QUERY_SPEC,
        format: { type: 'string', enum: ['number', 'currency', 'percent'] },
      },
    },
    output: { schema: SUMMARY, render: (_args, value) => text(value.message) },
    async execute(args, exec) {
      active(exec)
      const { metric, query, decertified } = await store.updateMetric(args.metricId, args)
      const value = query ? query.rows[0]?.[query.primaryField] : undefined
      return {
        message:
          `已更新指标 ${metric.id}「${metric.name}」` +
          (query ? `，新值 ${displayValue(value, metric.format)}（query ${query.id}）` : '') +
          (decertified ? '。⚠️ 口径已改，认证已撤销，需要重新审核后再 data_metric_certify。' : metric.certified ? '（认证保持）。' : '。'),
        metricId: metric.id,
        queryId: query?.id ?? metric.queryId,
        certified: metric.certified === true,
      }
    },
  })

  const widgetKpi = {
    type: 'object',
    additionalProperties: false,
    properties: {
      title: { type: 'string' },
      metricId: { type: 'string' },
      sourceId: { type: 'string' },
      queryId: { type: 'string' },
      query: QUERY_SPEC,
      field: { type: 'string' },
      format: { type: 'string', enum: ['number', 'currency', 'percent'] },
    },
  }
  const widgetChart = {
    type: 'object',
    additionalProperties: false,
    required: ['type'],
    properties: {
      type: { type: 'string', enum: ['bar', 'line', 'pie', 'table'] },
      title: { type: 'string' },
      metricId: { type: 'string' },
      sourceId: { type: 'string' },
      queryId: { type: 'string' },
      query: QUERY_SPEC,
      x: { type: 'string' },
      y: { type: 'string' },
      format: { type: 'string', enum: ['number', 'currency', 'percent'] },
    },
  }

  ctx.tools.register({
    name: 'data_dashboard_create',
    description:
      'Create a dashboard from KPIs, charts (bar/line/pie/table), optional tables, and a data story. Story text must use {{metric:id}}, {{kpi:id}}, {{query:id.field}} or {{chart:id.field}} for every number; bare numbers are rejected. Prefer certified metrics for anything shown to a user as a source of truth.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['title'],
      properties: {
        title: { type: 'string' },
        kpis: { type: 'array', items: widgetKpi },
        charts: { type: 'array', items: widgetChart },
        tables: { type: 'array', items: { type: 'object', additionalProperties: true } },
        story: { type: 'string', description: 'Template using {{metric:id}} / {{kpi:id}} / {{query:id.field}} tokens. Separate paragraphs with a blank line; each paragraph becomes one step of the scrolling story export.' },
        theme: { type: 'string', enum: THEME_NAMES, description: 'Visual theme: light (default), dark, ocean, sunset.' },
        refreshMinutes: { type: 'integer', description: 'Re-run all queries automatically when the dashboard is opened and this many minutes have passed since the last refresh. 0 = manual only.' },
      },
    },
    output: { schema: SUMMARY, render: (_args, value) => text(value.message) },
    async execute(args, exec) {
      active(exec)
      const dashboard = await store.createDashboard({
        title: args.title,
        kpis: args.kpis,
        charts: args.charts,
        tables: args.tables,
        story: args.story,
        strictStory: true,
        theme: args.theme,
        refreshMinutes: args.refreshMinutes,
      })
      return {
        message: `已创建仪表盘 ${dashboard.id}（v${dashboard.version}）。\n\n${dashboardOutline(dashboard)}`,
        dashboardId: dashboard.id,
        version: dashboard.version,
      }
    },
  })

  ctx.tools.register({
    name: 'data_dashboard_update',
    description: 'Replace the widgets and/or story of an existing dashboard, or just change its theme / auto-refresh interval (creates a new version). Widget arrays you pass replace that kind of widget; omit them to keep what is there. Same sourcing rules as create.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['dashboardId'],
      properties: {
        dashboardId: { type: 'string' },
        title: { type: 'string' },
        kpis: { type: 'array', items: widgetKpi },
        charts: { type: 'array', items: widgetChart },
        tables: { type: 'array', items: { type: 'object', additionalProperties: true } },
        story: { type: 'string' },
        theme: { type: 'string', enum: THEME_NAMES, description: 'Visual theme: light (default), dark, ocean, sunset.' },
        refreshMinutes: { type: 'integer', description: 'Re-run all queries automatically when the dashboard is opened and this many minutes have passed since the last refresh. 0 = manual only.' },
      },
    },
    output: { schema: SUMMARY, render: (_args, value) => text(value.message) },
    async execute(args, exec) {
      active(exec)
      const dashboard = await store.updateDashboard(args.dashboardId, args)
      return {
        message: `已更新仪表盘 ${dashboard.id}（现在 v${dashboard.version}）。\n\n${dashboardOutline(dashboard)}`,
        dashboardId: dashboard.id,
        version: dashboard.version,
      }
    },
  })

  ctx.tools.register({
    name: 'data_dashboard_read',
    description: 'Read a dashboard as markdown: KPI values with badges, chart summaries, the sourced story, and query ids.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['dashboardId'],
      properties: { dashboardId: { type: 'string' } },
    },
    output: { schema: { type: 'object', additionalProperties: true, required: ['dashboardId', 'version', 'markdown'], properties: { dashboardId: { type: 'string' }, version: { type: 'integer' }, markdown: { type: 'string' } } }, render: (_args, value) => text(value.markdown) },
    async execute(args, exec) {
      active(exec)
      const dashboard = await store.readDashboardFresh(args.dashboardId)
      return { dashboardId: dashboard.id, version: dashboard.version, markdown: dashboardOutline(dashboard) }
    },
  })

  ctx.tools.register({
    name: 'data_dashboard_refresh',
    description:
      'Re-run every query on the dashboard against its sources (re-read CSV/JSON, re-fetch HTTP, re-run SQLite, keep last ingest rows), then store a new version ONLY if the numbers changed (otherwise just record the check time). Use this when the user asks to refresh or when a source file changed in the same session.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['dashboardId'],
      properties: { dashboardId: { type: 'string' } },
    },
    output: { schema: SUMMARY, render: (_args, value) => text(value.message) },
    async execute(args, exec) {
      active(exec)
      const previous = await store.readDashboard(args.dashboardId)
      const dashboard = await store.refreshDashboard(args.dashboardId)
      const warn = dashboard.lastRefreshWarnings?.length ? `\n警告：${dashboard.lastRefreshWarnings.join('；')}` : ''
      const head = dashboard.version === previous.version
        ? `已重新查询仪表盘 ${dashboard.id}：数据没有变化，保持 v${dashboard.version}（未新增版本）。`
        : `已刷新仪表盘 ${dashboard.id}，数据有变化，现在 v${dashboard.version}。`
      return {
        message: `${head}${warn}\n\n${dashboardOutline(dashboard)}`,
        dashboardId: dashboard.id,
        version: dashboard.version,
      }
    },
  })

  ctx.tools.register({
    name: 'data_dashboard_rollback',
    description: 'Restore a prior dashboard version snapshot as a new version. The current state stays in history.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['dashboardId', 'version'],
      properties: { dashboardId: { type: 'string' }, version: { type: 'integer' } },
    },
    output: { schema: SUMMARY, render: (_args, value) => text(value.message) },
    async execute(args, exec) {
      active(exec)
      const before = await store.readDashboard(args.dashboardId)
      const dashboard = await store.rollback(args.dashboardId, args.version)
      const restored = dashboard.version === before.version
        ? `已经是 v${args.version}，无需回滚。`
        : `已回滚到 v${args.version}，现在是 v${dashboard.version}。`
      return {
        message: `${restored}\n\n${dashboardOutline(dashboard)}`,
        dashboardId: dashboard.id,
        version: dashboard.version,
      }
    },
  })

  ctx.tools.register({
    name: 'data_dashboard_list',
    description: 'List saved dashboards in this profile.',
    parameters: { type: 'object', additionalProperties: false, properties: {} },
    output: {
      schema: { type: 'object', additionalProperties: true, required: ['dashboards', 'message'], properties: { dashboards: { type: 'array', items: { type: 'object' } }, message: { type: 'string' } } },
      render: (_args, value) => text(value.message),
    },
    async execute(_args, exec) {
      active(exec)
      const dashboards = await store.listDashboards()
      const message = dashboards.length === 0
        ? '还没有仪表盘。先 data_source_add，再 data_dashboard_create。'
        : dashboards.map((item) => `- ${item.dashboardId} v${item.version} 「${item.title}」`).join('\n')
      return { dashboards, message }
    },
  })

  ctx.tools.register({
    name: 'data_export',
    description: 'Export a dashboard as a self-contained local HTML file (no CDN): the full report, or format=story for a scrolling data story. Returns an absolute file path you can share. The file will not auto-refresh after export.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['dashboardId'],
      properties: {
        dashboardId: { type: 'string' },
        format: { type: 'string', enum: ['html', 'story'], description: 'html = dashboard report (default). story = a scrolling data story: each paragraph of the story is a step and the chart/KPI it cites stays pinned beside it.' },
      },
    },
    output: { schema: SUMMARY, render: (_args, value) => text(value.message) },
    async execute(args, exec) {
      active(exec)
      const format = args.format ?? 'html'
      if (format !== 'html' && format !== 'story') throw new Error('format must be html or story')
      const dashboard = await store.readDashboard(args.dashboardId)
      if (format === 'story' && !dashboard.story?.text) throw new Error('this dashboard has no data story yet: add one with data_dashboard_update story=...')
      const written = format === 'story'
        ? await store.writeExport(dashboard.id, dashboard.version, 'story.html', buildScrolly(dashboard))
        : await store.writeExport(dashboard.id, dashboard.version, 'html', buildHtml(dashboard))
      return {
        message: format === 'story'
          ? `已导出滚动数据故事（v${dashboard.version}）：\n${written.path}\n每一段文字对应一张固定在右侧的图表/指标卡，向下滚动即可切换。`
          : `已导出 HTML 报告（v${dashboard.version}）：\n${written.path}`,
        dashboardId: dashboard.id,
        version: dashboard.version,
        path: written.path,
        bytes: written.bytes,
      }
    },
  })
}
