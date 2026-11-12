/**
 * Durable storage under $DSH_HOME/dsh-data.
 *
 *   sources/<id>/source.json     metadata
 *   sources/<id>/data.json       cached tabular rows (csv/json/http/ingest)
 *   queries/<id>.json            stored query result (the only allowed number source)
 *   metrics/<id>.json            named metric, optionally certified
 *   dashboards/<id>/dashboard.json
 *   dashboards/<id>/versions/v0001.json
 *   exports/<id>-vN.html
 */
import { mkdir, readFile, readdir, rename, writeFile } from 'node:fs/promises'
import { randomBytes } from 'node:crypto'
import path from 'node:path'
import { MAX_ROWS, SOURCE_TYPES, THEME_NAMES, asString, clampRefreshMinutes, describeSpec, newId, sanitizeQuerySpec } from './model.js'
import { loadHttpJson, loadTabularFile } from './sources.js'
import { runQueryAgainstSource } from './query.js'
import { renderStory } from './story.js'

const MAX_CHANGES = 200

export class DataStore {
  constructor(root) {
    this.root = root
    /** @type {Map<string, Promise<unknown>>} */
    this.queues = new Map()
  }

  sourceDir(id) {
    return path.join(this.root, 'sources', id)
  }

  dashboardDir(id) {
    return path.join(this.root, 'dashboards', id)
  }

  async addSource(input) {
    const type = String(input?.type ?? '')
    if (!SOURCE_TYPES.includes(type)) throw new Error(`unsupported source type: ${input?.type}`)
    const title = asString(input.title ?? type, 200)
    if (title === '') throw new Error('title is required')
    const now = new Date().toISOString()
    const source = {
      schemaVersion: 1,
      id: newId('src'),
      type,
      title,
      createdAt: now,
      updatedAt: now,
      path: typeof input.path === 'string' ? input.path : undefined,
      url: typeof input.url === 'string' ? input.url : undefined,
      provenance: input.provenance && typeof input.provenance === 'object' ? { tool: asString(input.provenance.tool, 80), note: asString(input.provenance.note, 500) } : undefined,
    }
    let payload
    if (type === 'csv' || type === 'json') {
      if (!source.path) throw new Error('path is required for file sources')
      payload = await loadTabularFile(source.path, type)
      source.path = payload.path
      source.bytes = payload.bytes
      source.columns = payload.columns
      source.rowCount = payload.records.length
    } else if (type === 'http') {
      if (!input.url) throw new Error('url is required for http sources')
      payload = await loadHttpJson(input.url)
      source.url = payload.url
      source.bytes = payload.bytes
      source.fetchedAt = payload.fetchedAt
      source.columns = payload.columns
      source.rowCount = payload.records.length
    } else if (type === 'ingest') {
      const rows = Array.isArray(input.rows) ? input.rows.slice(0, MAX_ROWS) : []
      if (rows.length === 0) throw new Error('ingest source requires a non-empty rows array')
      const columns = Array.isArray(input.columns) && input.columns.length > 0 ? input.columns.map((item) => asString(item, 80)).filter(Boolean) : Object.keys(rows[0] ?? {})
      payload = { columns, records: rows.map((row) => {
        const item = {}
        for (const column of columns) item[column] = row?.[column]
        return item
      }) }
      source.columns = columns
      source.rowCount = payload.records.length
      source.provenance = { ...(source.provenance ?? {}), ingestedAt: now }
    } else if (type === 'sqlite') {
      if (!source.path) throw new Error('path is required for sqlite sources')
      const resolved = path.resolve(source.path)
      source.path = resolved
      source.columns = []
      source.rowCount = null
    }
    await mkdir(this.sourceDir(source.id), { recursive: true })
    if (payload?.records) {
      await atomicWrite(path.join(this.sourceDir(source.id), 'data.json'), JSON.stringify({ columns: payload.columns, records: payload.records }))
    }
    await atomicWrite(path.join(this.sourceDir(source.id), 'source.json'), JSON.stringify(source, null, 2))
    return source
  }

  async readSource(id) {
    const raw = JSON.parse(await readFile(path.join(this.sourceDir(id), 'source.json'), 'utf8'))
    if (raw.id !== id) throw new Error(`source "${id}" is corrupt: id mismatch`)
    return raw
  }

  async readSourceRows(id) {
    const source = await this.readSource(id)
    if (source.type === 'sqlite') return { source, records: [], columns: source.columns ?? [] }
    try {
      const payload = JSON.parse(await readFile(path.join(this.sourceDir(id), 'data.json'), 'utf8'))
      return { source, records: payload.records ?? [], columns: payload.columns ?? source.columns ?? [] }
    } catch (error) {
      if (error.code === 'ENOENT') return { source, records: [], columns: source.columns ?? [] }
      throw error
    }
  }

  async listSources() {
    const dir = path.join(this.root, 'sources')
    let entries = []
    try {
      entries = await readdir(dir, { withFileTypes: true })
    } catch (error) {
      if (error.code === 'ENOENT') return []
      throw error
    }
    const sources = []
    for (const entry of entries) {
      if (!entry.isDirectory()) continue
      try {
        sources.push(await this.readSource(entry.name))
      } catch {
        // skip a source removed between readdir and read
      }
    }
    return sources.sort((left, right) => String(right.updatedAt).localeCompare(String(left.updatedAt)))
  }

  async refreshSource(id) {
    const source = await this.readSource(id)
    const now = new Date().toISOString()
    if (source.type === 'csv' || source.type === 'json') {
      const payload = await loadTabularFile(source.path, source.type)
      source.columns = payload.columns
      source.rowCount = payload.records.length
      source.bytes = payload.bytes
      source.updatedAt = now
      await atomicWrite(path.join(this.sourceDir(id), 'data.json'), JSON.stringify({ columns: payload.columns, records: payload.records }))
    } else if (source.type === 'http') {
      const payload = await loadHttpJson(source.url)
      source.columns = payload.columns
      source.rowCount = payload.records.length
      source.bytes = payload.bytes
      source.fetchedAt = payload.fetchedAt
      source.updatedAt = now
      await atomicWrite(path.join(this.sourceDir(id), 'data.json'), JSON.stringify({ columns: payload.columns, records: payload.records }))
    } else if (source.type === 'ingest') {
      source.updatedAt = now
      source.refreshNote = 'ingest sources keep the last ingested rows; pass new rows through data_source_add to replace them'
    } else if (source.type === 'sqlite') {
      source.updatedAt = now
      source.refreshNote = 'sqlite queries run live against the file; there is no cached row set'
    }
    await atomicWrite(path.join(this.sourceDir(id), 'source.json'), JSON.stringify(source, null, 2))
    return source
  }

  async runAndStoreQuery({ sourceId, spec, note, reuseFrom }) {
    const clean = sanitizeQuerySpec(spec ?? {})
    const { source, records } = await this.readSourceRows(sourceId)
    const executed = await runQueryAgainstSource(source, records, clean)
    if (reuseFrom) {
      // Refreshing: if the result is identical to the stored one, keep that record instead of writing a copy.
      try {
        const previous = await this.readQuery(reuseFrom)
        if (previous.sourceId === source.id && resultSignature(previous) === resultSignature(executed)) return previous
      } catch {
        // previous query missing or unreadable: store a fresh one
      }
    }
    const now = new Date().toISOString()
    const query = {
      id: newId('qry'),
      sourceId: source.id,
      sourceType: source.type,
      sourceTitle: source.title,
      at: now,
      note: asString(note, 200) || undefined,
      spec: executed.spec,
      columns: executed.columns,
      rows: executed.rows,
      primaryField: executed.primaryField,
      truncated: executed.truncated === true,
      rowCount: executed.rowCount,
      provenance: {
        sourceId: source.id,
        type: source.type,
        path: source.path,
        url: source.url,
        fetchedAt: source.fetchedAt,
        ingestedAt: source.provenance?.ingestedAt,
        tool: source.provenance?.tool,
      },
    }
    await mkdir(path.join(this.root, 'queries'), { recursive: true })
    await atomicWrite(path.join(this.root, 'queries', `${query.id}.json`), JSON.stringify(query, null, 2))
    return query
  }

  async readQuery(id) {
    const query = JSON.parse(await readFile(path.join(this.root, 'queries', `${id}.json`), 'utf8'))
    if (query.id !== id) throw new Error(`query "${id}" is corrupt`)
    return query
  }

  async saveMetric(input) {
    const name = asString(input?.name, 120)
    if (name === '') throw new Error('metric name is required')
    const sourceId = asString(input.sourceId, 80)
    if (sourceId === '') throw new Error('sourceId is required')
    const spec = sanitizeQuerySpec(input.query ?? input.spec ?? {})
    const result = await this.runAndStoreQuery({ sourceId, spec, note: `metric:${name}` })
    const now = new Date().toISOString()
    const metric = {
      id: newId('met'),
      name,
      description: asString(input.description, 500) || undefined,
      sourceId,
      spec,
      queryId: result.id,
      format: input.format === 'currency' || input.format === 'percent' || input.format === 'number' ? input.format : undefined,
      certified: false,
      createdAt: now,
      updatedAt: now,
    }
    await mkdir(path.join(this.root, 'metrics'), { recursive: true })
    await atomicWrite(path.join(this.root, 'metrics', `${metric.id}.json`), JSON.stringify(metric, null, 2))
    return { metric, query: result }
  }

  async readMetric(id) {
    const metric = JSON.parse(await readFile(path.join(this.root, 'metrics', `${id}.json`), 'utf8'))
    if (metric.id !== id) throw new Error(`metric "${id}" is corrupt`)
    return metric
  }

  async listMetrics() {
    const dir = path.join(this.root, 'metrics')
    let entries = []
    try {
      entries = await readdir(dir)
    } catch (error) {
      if (error.code === 'ENOENT') return []
      throw error
    }
    const metrics = []
    for (const file of entries.filter((name) => name.endsWith('.json'))) {
      try {
        metrics.push(JSON.parse(await readFile(path.join(dir, file), 'utf8')))
      } catch {
        // skip
      }
    }
    return metrics
  }

  async certifyMetric(id, { certifier, note }) {
    const metric = await this.readMetric(id)
    const now = new Date().toISOString()
    metric.certified = true
    metric.certifier = asString(certifier ?? 'data-team', 80) || 'data-team'
    metric.certifiedAt = now
    metric.certifyNote = asString(note, 200) || undefined
    metric.updatedAt = now
    await atomicWrite(path.join(this.root, 'metrics', `${metric.id}.json`), JSON.stringify(metric, null, 2))
    return metric
  }

  /** Edit a metric. Changing what it measures (source or query) withdraws certification: it must be reviewed again. */
  async updateMetric(id, patch) {
    const metric = await this.readMetric(id)
    const now = new Date().toISOString()
    const changed = []
    if (patch.name !== undefined) {
      const name = asString(patch.name, 120)
      if (name === '') throw new Error('metric name must not be empty')
      if (name !== metric.name) changed.push('name')
      metric.name = name
    }
    if (patch.description !== undefined) metric.description = asString(patch.description, 500) || undefined
    if (patch.format !== undefined) {
      metric.format = patch.format === 'currency' || patch.format === 'percent' || patch.format === 'number' ? patch.format : undefined
    }
    let query
    const redefine = patch.query !== undefined || patch.sourceId !== undefined
    if (redefine) {
      const sourceId = asString(patch.sourceId ?? metric.sourceId, 80)
      const spec = sanitizeQuerySpec(patch.query ?? metric.spec ?? {})
      query = await this.runAndStoreQuery({ sourceId, spec, note: `metric:${metric.name}` })
      metric.sourceId = sourceId
      metric.spec = spec
      metric.queryId = query.id
      changed.push('query')
    }
    let decertified = false
    if (redefine && metric.certified) {
      decertified = true
      metric.certified = false
      metric.decertifiedAt = now
      metric.decertifiedReason = 'definition changed'
      delete metric.certifier
      delete metric.certifiedAt
      delete metric.certifyNote
    }
    metric.updatedAt = now
    await mkdir(path.join(this.root, 'metrics'), { recursive: true })
    await atomicWrite(path.join(this.root, 'metrics', `${metric.id}.json`), JSON.stringify(metric, null, 2))
    return { metric, query, decertified }
  }

  async refreshMetric(metric) {
    const result = await this.runAndStoreQuery({ sourceId: metric.sourceId, spec: metric.spec, note: `metric-refresh:${metric.name}`, reuseFrom: metric.queryId })
    if (metric.queryId !== result.id) {
      metric.queryId = result.id
      metric.updatedAt = result.at
      await atomicWrite(path.join(this.root, 'metrics', `${metric.id}.json`), JSON.stringify(metric, null, 2))
    }
    return { metric, query: result }
  }

  async createDashboard({ title, kpis, charts, tables, story, strictStory = true, theme, refreshMinutes }) {
    const now = new Date().toISOString()
    const dashboard = {
      schemaVersion: 1,
      id: newId('db'),
      title: asString(title, 200),
      createdAt: now,
      updatedAt: now,
      version: 1,
      kpis: [],
      charts: [],
      tables: [],
      story: { template: '', text: '', flags: [], citations: [] },
      changes: [],
    }
    if (dashboard.title === '') throw new Error('title is required')
    if (theme !== undefined) dashboard.theme = assertTheme(theme)
    const minutes = clampRefreshMinutes(refreshMinutes)
    if (minutes) dashboard.refreshMinutes = minutes
    await this.#hydrate(dashboard, { kpis, charts, tables, story, strictStory })
    await this.#persist(dashboard, 'created')
    return dashboard
  }

  async update(id, mutate) {
    const previous = this.queues.get(id) ?? Promise.resolve()
    const next = previous.then(async () => {
      const dashboard = await this.readDashboard(id)
      const note = await mutate(dashboard)
      if (note === false) return dashboard
      if (note === TOUCH) {
        // Bookkeeping only (e.g. "checked, nothing changed"): save the file, no new version.
        await atomicWrite(path.join(this.dashboardDir(id), 'dashboard.json'), JSON.stringify(dashboard, null, 2))
        return dashboard
      }
      dashboard.version += 1
      dashboard.updatedAt = new Date().toISOString()
      await this.#persist(dashboard, note || 'updated')
      return dashboard
    })
    this.queues.set(id, next.catch(() => {}))
    return next
  }

  async updateDashboard(id, patch) {
    return this.update(id, async (dashboard) => {
      if (typeof patch.title === 'string' && patch.title.trim() !== '') dashboard.title = asString(patch.title, 200)
      let settings = false
      if (patch.theme !== undefined) {
        dashboard.theme = assertTheme(patch.theme)
        settings = true
      }
      if (patch.refreshMinutes !== undefined) {
        const minutes = clampRefreshMinutes(patch.refreshMinutes)
        if (minutes) dashboard.refreshMinutes = minutes
        else delete dashboard.refreshMinutes
        settings = true
      }
      const widgets = [patch.kpis, patch.charts, patch.tables, patch.story].some((item) => item !== undefined)
      await this.#hydrate(dashboard, { kpis: patch.kpis, charts: patch.charts, tables: patch.tables, story: patch.story, strictStory: patch.strictStory !== false, replace: true })
      return widgets ? 'updated widgets' : settings ? 'updated settings' : 'updated'
    })
  }

  /**
   * Re-run every query. A new version is stored only when the numbers actually changed;
   * otherwise only lastRefreshedAt (and the warnings) are updated on the current version.
   */
  async refreshDashboard(id, { force = true } = {}) {
    return this.update(id, async (dashboard) => {
      if (!force && !dueForRefresh(dashboard)) return false // re-check inside the queue: someone may have refreshed already
      const before = structuredClone({ kpis: dashboard.kpis, charts: dashboard.charts, tables: dashboard.tables, story: dashboard.story })
      const beforeSignature = dashboardSignature(dashboard)
      const sourceIds = new Set()
      for (const item of [...dashboard.kpis, ...dashboard.charts, ...dashboard.tables]) if (item?.sourceId) sourceIds.add(item.sourceId)
      const warnings = new Set()
      for (const sourceId of sourceIds) {
        try {
          await this.refreshSource(sourceId)
        } catch (error) {
          warnings.add(`${sourceId}: ${String(error.message).slice(0, 300)}`)
        }
      }
      await this.#recompute(dashboard)
      dashboard.lastRefreshWarnings = [...warnings].slice(0, MAX_WARNINGS)
      dashboard.lastRefreshedAt = new Date().toISOString()
      if (dashboardSignature(dashboard) === beforeSignature) {
        Object.assign(dashboard, before)
        return TOUCH
      }
      return force ? 'refreshed queries' : 'auto-refreshed queries'
    })
  }

  async rollback(id, version) {
    const target = Number(version)
    if (!Number.isInteger(target) || target < 1) throw new Error('version must be a positive integer')
    return this.update(id, async (dashboard) => {
      if (dashboard.version === target) return false
      const file = path.join(this.dashboardDir(id), 'versions', `v${String(target).padStart(4, '0')}.json`)
      let snapshot
      try {
        snapshot = JSON.parse(await readFile(file, 'utf8'))
      } catch (error) {
        if (error.code === 'ENOENT') throw new Error(`version ${target} not found`)
        throw error
      }
      const past = snapshot.document
      if (!past) throw new Error(`version ${target} is corrupt`)
      dashboard.title = past.title
      dashboard.kpis = past.kpis
      dashboard.charts = past.charts
      dashboard.tables = past.tables
      dashboard.story = past.story
      dashboard.lastRefreshWarnings = past.lastRefreshWarnings
      dashboard.changes = mergeChanges(dashboard.changes, [{ ref: '*', before: `v${dashboard.version}`, after: `restored v${target}` }], 'rollback')
      return `rolled back to v${target}`
    })
  }

  async readDashboard(id) {
    const document = JSON.parse(await readFile(path.join(this.dashboardDir(id), 'dashboard.json'), 'utf8'))
    if (document.id !== id) throw new Error(`dashboard "${id}" is corrupt`)
    await this.#syncWidgets(document)
    return document
  }

  /** Read, and quietly refresh first when the dashboard has a refresh interval that has elapsed. */
  async readDashboardFresh(id) {
    const dashboard = await this.readDashboard(id)
    if (!dueForRefresh(dashboard)) return dashboard
    try {
      return await this.refreshDashboard(id, { force: false })
    } catch {
      return dashboard
    }
  }

  /** Certification and the readable query live on the metric/spec, so show their current state. */
  async #syncWidgets(dashboard) {
    const metrics = new Map()
    for (const item of [...(dashboard.kpis ?? []), ...(dashboard.charts ?? []), ...(dashboard.tables ?? [])]) {
      if (item.spec && !item.queryText) item.queryText = describeSpec(item.spec, item.sourceId)
      if (!item.metricId) continue
      if (!metrics.has(item.metricId)) {
        try {
          metrics.set(item.metricId, await this.readMetric(item.metricId))
        } catch {
          metrics.set(item.metricId, null)
        }
      }
      const metric = metrics.get(item.metricId)
      if (!metric) continue
      item.certified = metric.certified === true
      item.certifier = metric.certified === true ? metric.certifier : undefined
      item.certifiedAt = metric.certified === true ? metric.certifiedAt : undefined
    }
  }

  async listDashboards() {
    const dir = path.join(this.root, 'dashboards')
    let entries = []
    try {
      entries = await readdir(dir, { withFileTypes: true })
    } catch (error) {
      if (error.code === 'ENOENT') return []
      throw error
    }
    const documents = []
    for (const entry of entries) {
      if (!entry.isDirectory()) continue
      try {
        const dashboard = await this.readDashboard(entry.name)
        documents.push({
          dashboardId: dashboard.id,
          title: dashboard.title,
          version: dashboard.version,
          updatedAt: dashboard.updatedAt,
          counts: { kpis: dashboard.kpis.length, charts: dashboard.charts.length, tables: dashboard.tables.length },
        })
      } catch {
        // skip
      }
    }
    return documents.sort((left, right) => String(right.updatedAt).localeCompare(String(left.updatedAt)))
  }

  async versions(id) {
    const dir = path.join(this.dashboardDir(id), 'versions')
    const files = (await readdir(dir)).filter((name) => /^v\d+\.json$/.test(name)).sort().reverse()
    const history = []
    for (const file of files) {
      const snapshot = JSON.parse(await readFile(path.join(dir, file), 'utf8'))
      history.push({ version: snapshot.version, at: snapshot.at, note: snapshot.note })
    }
    return history
  }

  async writeExport(id, version, extension, content) {
    const target = path.join(this.root, 'exports', `${id}-v${version}.${extension}`)
    await mkdir(path.dirname(target), { recursive: true })
    if (Buffer.isBuffer(content)) await atomicWrite(target, content)
    else await atomicWrite(target, content)
    return { path: target, bytes: Buffer.byteLength(content) }
  }

  async #hydrate(dashboard, { kpis, charts, tables, story, strictStory = true, replace = false }) {
    if (Array.isArray(kpis)) dashboard.kpis = replace ? [] : dashboard.kpis
    if (Array.isArray(kpis)) {
      for (const raw of kpis) dashboard.kpis.push(await this.#buildKpi(raw))
    }
    if (Array.isArray(charts)) dashboard.charts = replace ? [] : dashboard.charts
    if (Array.isArray(charts)) {
      for (const raw of charts) dashboard.charts.push(await this.#buildChart(raw))
    }
    if (Array.isArray(tables)) dashboard.tables = replace ? [] : dashboard.tables
    if (Array.isArray(tables)) {
      for (const raw of tables) dashboard.tables.push(await this.#buildTable(raw))
    }
    if (story !== undefined) dashboard.story = await this.#buildStory(dashboard, story, strictStory)
  }

  async #recompute(dashboard) {
    const nextKpis = []
    for (const kpi of dashboard.kpis) nextKpis.push(await this.#buildKpi({ ...kpi, refreshing: true }))
    dashboard.kpis = nextKpis
    const nextCharts = []
    for (const chart of dashboard.charts) nextCharts.push(await this.#buildChart({ ...chart, refreshing: true }))
    dashboard.charts = nextCharts
    const nextTables = []
    for (const table of dashboard.tables) nextTables.push(await this.#buildTable({ ...table, refreshing: true }))
    dashboard.tables = nextTables
    if (dashboard.story?.template) dashboard.story = await this.#buildStory(dashboard, dashboard.story.template, false)
  }

  async #resolveWidgetQuery(raw) {
    if (raw.metricId) {
      let metric = await this.readMetric(raw.metricId)
      if (raw.refreshing) {
        const refreshed = await this.refreshMetric(metric)
        metric = refreshed.metric
      }
      const query = await this.readQuery(metric.queryId)
      return { metric, query, sourceId: metric.sourceId, spec: metric.spec, queryId: query.id, previousQueryId: raw.queryId }
    }
    if (raw.queryId && !raw.query && !raw.spec && !raw.sourceId) {
      const query = await this.readQuery(raw.queryId)
      return { metric: undefined, query, sourceId: query.sourceId, spec: query.spec, queryId: query.id }
    }
    const sourceId = asString(raw.sourceId ?? raw.spec?.sourceId, 80)
    if (sourceId === '') throw new Error('widget is missing sourceId, queryId, or metricId')
    const query = await this.runAndStoreQuery({ sourceId, spec: raw.query ?? raw.spec ?? {}, note: raw.title, reuseFrom: raw.refreshing ? raw.queryId : undefined })
    return { metric: undefined, query, sourceId, spec: query.spec, queryId: query.id, previousQueryId: raw.queryId }
  }

  async #buildKpi(raw) {
    const resolved = await this.#resolveWidgetQuery(raw)
    const field = raw.field || resolved.query.primaryField
    const row = resolved.query.rows[0] ?? {}
    const value = field ? row[field] : row[resolved.query.primaryField]
    if (typeof value !== 'number' && value !== undefined && raw.requireNumber !== false) {
      // allow non-number only when explicitly a label KPI; still record the value
    }
    return {
      id: raw.id && String(raw.id).startsWith('kpi-') ? raw.id : newId('kpi'),
      title: asString(raw.title ?? resolved.metric?.name ?? field ?? '指标', 80),
      field,
      format: raw.format ?? resolved.metric?.format,
      sourceId: resolved.sourceId,
      spec: resolved.spec,
      queryText: describeSpec(resolved.spec, resolved.sourceId),
      queryId: resolved.queryId,
      previousQueryId: resolved.previousQueryId && resolved.previousQueryId !== resolved.queryId ? resolved.previousQueryId : undefined,
      metricId: resolved.metric?.id,
      certified: resolved.metric?.certified === true,
      certifier: resolved.metric?.certifier,
      certifiedAt: resolved.metric?.certifiedAt,
      value,
      at: resolved.query.at,
      provenance: resolved.query.provenance,
    }
  }

  async #buildChart(raw) {
    const type = raw.type === 'line' || raw.type === 'pie' || raw.type === 'table' || raw.type === 'bar' ? raw.type : 'bar'
    const resolved = await this.#resolveWidgetQuery(raw)
    const columns = resolved.query.columns
    const x = asString(raw.x ?? columns[0], 80)
    const y = raw.y ? (Array.isArray(raw.y) ? raw.y.map((item) => asString(item, 80)) : [asString(raw.y, 80)]) : [columns.find((column) => column !== x) ?? columns[0]]
    return {
      id: raw.id && String(raw.id).startsWith('cht-') ? raw.id : newId('cht'),
      type,
      title: asString(raw.title ?? '图表', 80),
      x,
      y,
      format: raw.format ?? resolved.metric?.format,
      sourceId: resolved.sourceId,
      spec: resolved.spec,
      queryText: describeSpec(resolved.spec, resolved.sourceId),
      queryId: resolved.queryId,
      previousQueryId: resolved.previousQueryId && resolved.previousQueryId !== resolved.queryId ? resolved.previousQueryId : undefined,
      metricId: resolved.metric?.id,
      certified: resolved.metric?.certified === true,
      certifier: resolved.metric?.certifier,
      certifiedAt: resolved.metric?.certifiedAt,
      columns,
      rows: resolved.query.rows,
      at: resolved.query.at,
      provenance: resolved.query.provenance,
    }
  }

  async #buildTable(raw) {
    const resolved = await this.#resolveWidgetQuery(raw)
    return {
      id: raw.id && String(raw.id).startsWith('tbl-') ? raw.id : newId('tbl'),
      title: asString(raw.title ?? '表格', 80),
      sourceId: resolved.sourceId,
      spec: resolved.spec,
      queryText: describeSpec(resolved.spec, resolved.sourceId),
      queryId: resolved.queryId,
      previousQueryId: resolved.previousQueryId && resolved.previousQueryId !== resolved.queryId ? resolved.previousQueryId : undefined,
      metricId: resolved.metric?.id,
      certified: resolved.metric?.certified === true,
      columns: resolved.query.columns,
      rows: resolved.query.rows,
      at: resolved.query.at,
      provenance: resolved.query.provenance,
    }
  }

  async #buildStory(dashboard, story, strict) {
    const template = typeof story === 'string' ? story : String(story?.template ?? story?.text ?? '')
    const context = await this.#storyContext(dashboard)
    return renderStory(template, context, { strict })
  }

  async #storyContext(dashboard) {
    const results = {}
    const metrics = {}
    const remember = async (queryId, metricId) => {
      if (queryId && !results[queryId]) results[queryId] = await this.readQuery(queryId)
      if (metricId && !metrics[metricId]) {
        const metric = await this.readMetric(metricId)
        metrics[metricId] = metric
        if (metric.queryId && !results[metric.queryId]) results[metric.queryId] = await this.readQuery(metric.queryId)
      }
    }
    const kpis = {}
    const charts = {}
    for (const item of dashboard.kpis ?? []) {
      kpis[item.id] = item
      await remember(item.queryId, item.metricId)
      if (item.previousQueryId && results[item.queryId]) results[item.previousQueryId] = results[item.queryId]
    }
    for (const item of dashboard.charts ?? []) {
      charts[item.id] = item
      await remember(item.queryId, item.metricId)
      if (item.previousQueryId && results[item.queryId]) results[item.previousQueryId] = results[item.queryId]
    }
    for (const item of dashboard.tables ?? []) {
      await remember(item.queryId, item.metricId)
      if (item.previousQueryId && results[item.queryId]) results[item.previousQueryId] = results[item.queryId]
    }
    return { results, metrics, kpis, charts }
  }

  async #persist(dashboard, note) {
    const dir = this.dashboardDir(dashboard.id)
    const versionsDir = path.join(dir, 'versions')
    await mkdir(versionsDir, { recursive: true })
    const snapshot = JSON.stringify({ version: dashboard.version, at: dashboard.updatedAt, note, document: dashboard }, null, 2)
    await atomicWrite(path.join(versionsDir, `v${String(dashboard.version).padStart(4, '0')}.json`), snapshot)
    await atomicWrite(path.join(dir, 'dashboard.json'), JSON.stringify(dashboard, null, 2))
  }
}

const TOUCH = Symbol('touch')
const MAX_WARNINGS = 10

/** Stable fingerprint of a query result (ignores timestamps and provenance). */
export function resultSignature(result) {
  return JSON.stringify([result.columns ?? [], result.rows ?? [], result.rowCount ?? 0, result.truncated === true, result.primaryField ?? ''])
}

/** What a viewer sees: the numbers behind every widget plus the rendered story. */
export function dashboardSignature(dashboard) {
  const widget = (item) => [item.id, item.title, item.metricId ?? '', item.queryId, item.certified === true, item.value ?? null, item.columns ?? null, item.rows ?? null]
  return JSON.stringify([
    (dashboard.kpis ?? []).map(widget),
    (dashboard.charts ?? []).map(widget),
    (dashboard.tables ?? []).map(widget),
    dashboard.story?.text ?? '',
  ])
}

function assertTheme(value) {
  const theme = String(value ?? '').toLowerCase()
  if (!THEME_NAMES.includes(theme)) throw new Error(`theme must be one of ${THEME_NAMES.join(', ')}`)
  return theme
}

export function dueForRefresh(dashboard, now = Date.now()) {
  const minutes = Number(dashboard?.refreshMinutes)
  if (!Number.isFinite(minutes) || minutes <= 0) return false
  const last = Date.parse(dashboard.lastRefreshedAt ?? dashboard.updatedAt ?? '')
  return !Number.isFinite(last) || now - last >= minutes * 60000
}

function mergeChanges(existing, changes, source) {
  if (!changes?.length) return existing ?? []
  const record = { at: new Date().toISOString(), source, count: changes.length, cells: changes }
  return [record, ...(existing ?? [])].slice(0, MAX_CHANGES)
}

export async function atomicWrite(target, content) {
  const temp = `${target}.${randomBytes(4).toString('hex')}.tmp`
  if (Buffer.isBuffer(content)) await writeFile(temp, content)
  else await writeFile(temp, content, 'utf8')
  await rename(temp, target)
}
