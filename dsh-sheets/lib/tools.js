/**
 * Model-facing spreadsheet tools. Definitions are plain registry objects
 * ({ name, description, parameters, output: { schema, render }, execute }).
 */
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import {
  CF_OPS,
  CHART_TYPES,
  MAX_CELLS,
  MAX_CF_RULES,
  MAX_CHARTS,
  sanitizeChart,
  sanitizeRule,
  MAX_COLUMNS,
  MAX_ROWS,
  MAX_SHEETS,
  createSheet,
  diffSheets,
  expandRange,
  newSheetId,
  parseRef,
  refOf,
  sanitizeCell,
} from './model.js'
import { computeSheet, displayValue } from './formula.js'
import { mergeChanges } from './store.js'
import { buildCsv, buildXlsx } from './xlsx.js'
import { buildHtml } from './html.js'
import { parseCsv, parseXlsx } from './importers.js'

const COUNTS = {
  type: 'object',
  additionalProperties: false,
  required: ['sheets', 'cells'],
  properties: { sheets: { type: 'integer' }, cells: { type: 'integer' } },
}

const SUMMARY = {
  type: 'object',
  additionalProperties: false,
  required: ['sheetDocId', 'version', 'counts', 'message'],
  properties: {
    sheetDocId: { type: 'string' },
    version: { type: 'integer' },
    counts: COUNTS,
    message: { type: 'string' },
  },
}

const STYLE = {
  type: 'object',
  additionalProperties: false,
  properties: {
    bold: { type: 'boolean' },
    italic: { type: 'boolean' },
    align: { type: 'string', enum: ['left', 'center', 'right'] },
    bg: { type: 'string', description: 'Background hex color, e.g. #fff3b8.' },
    fg: { type: 'string' },
    format: { type: 'string', enum: ['number', 'currency', 'percent', 'date'] },
  },
}

const CELL_INPUT = {
  type: 'object',
  additionalProperties: false,
  required: ['ref'],
  properties: {
    ref: { type: 'string', description: 'Cell reference such as B3.' },
    v: { type: 'string', description: 'Literal value (a leading = is not required for formulas in f).' },
    f: { type: 'string', description: 'Formula without the leading =, e.g. SUM(B2:B9).' },
    style: STYLE,
    options: { type: 'array', items: { type: 'string' }, description: 'Dropdown choices for this cell.' },
    note: { type: 'string', description: 'Cell comment shown on hover.' },
    check: { type: 'boolean', description: 'Render the cell as a checkbox (value TRUE/FALSE).' },
  },
}

const text = (value) => [{ type: 'text', text: value }]
const active = (exec) => {
  if (exec?.signal?.aborted) throw new Error('sheet operation cancelled')
}

function summary(document, message) {
  return {
    sheetDocId: document.id,
    version: document.version,
    counts: {
      sheets: document.sheets.length,
      cells: document.sheets.reduce((total, sheet) => total + Object.keys(sheet.cells).length, 0),
    },
    message,
  }
}

function findSheet(document, reference) {
  const key = String(reference ?? '').trim()
  const byId = document.sheets.find((sheet) => sheet.id === key)
  if (byId) return byId
  const byName = document.sheets.find((sheet) => sheet.name === key)
  if (byName) return byName
  if (key === '') return document.sheets[0]
  throw new Error(`sheet not found: ${reference}`)
}

function cellFrom(raw) {
  if (raw === null || raw === undefined) return undefined
  if (typeof raw === 'object') {
    const draft = { ref: raw.ref, v: raw.v ?? raw.value, f: raw.f, style: raw.style, options: raw.options, note: raw.note, check: raw.check }
    const cell = sanitizeCell(draft)
    if (!cell) throw new Error(`cell ${raw.ref} has no value or formula`)
    return cell
  }
  const value = String(raw)
  if (value.startsWith('=')) return sanitizeCell({ f: value.slice(1) })
  return sanitizeCell({ v: value })
}

function writeValues(sheet, startRef, values) {
  const start = parseRef(startRef)
  if (!start) throw new Error(`invalid starting cell: ${startRef}`)
  let written = 0
  const rows = Array.isArray(values) ? values : [values]
  rows.forEach((row, rowOffset) => {
    const cells = Array.isArray(row) ? row : [row]
    cells.forEach((value, colOffset) => {
      const col = start.col + colOffset
      const rowIndex = start.row + rowOffset
      if (col >= MAX_COLUMNS || rowIndex >= MAX_ROWS) return
      if (col >= sheet.columns) sheet.columns = Math.min(MAX_COLUMNS, col + 1)
      if (rowIndex >= sheet.rows) sheet.rows = Math.min(MAX_ROWS, rowIndex + 1)
      const ref = refOf(col, rowIndex)
      const cell = cellFrom(value)
      if (!cell) delete sheet.cells[ref]
      else {
        // Writing a value keeps the cell's existing look, dropdown, comment and checkbox unless the call sets them.
        const old = sheet.cells[ref]
        if (old && value !== null && typeof value !== 'object') {
          for (const key of ['style', 'options', 'note', 'check']) if (old[key] !== undefined && cell[key] === undefined) cell[key] = old[key]
        }
        sheet.cells[ref] = cell
      }
      written += 1
    })
  })
  return written
}

function applyStyle(sheet, range, patch) {
  const refs = expandRange(range)
  if (!refs) throw new Error(`invalid range: ${range}`)
  for (const ref of refs) {
    const spot = parseRef(ref)
    if (spot.col >= sheet.columns) sheet.columns = Math.min(MAX_COLUMNS, spot.col + 1)
    if (spot.row >= sheet.rows) sheet.rows = Math.min(MAX_ROWS, spot.row + 1)
    const cell = sheet.cells[ref] ?? {}
    if (patch === null || patch === undefined) {
      delete cell.style
    } else {
      const style = { ...(cell.style ?? {}), ...patch }
      for (const [key, value] of Object.entries(style)) {
        if (value === undefined || value === null || value === false) delete style[key]
      }
      if (Object.keys(style).length === 0) delete cell.style
      else cell.style = style
    }
    if (isEmptyCell(cell)) delete sheet.cells[ref]
    else sheet.cells[ref] = cell
  }
  return refs.length
}

function applyOptions(sheet, range, options) {
  const refs = expandRange(range)
  if (!refs) throw new Error(`invalid range: ${range}`)
  for (const ref of refs) {
    const cell = sheet.cells[ref] ?? {}
    if (options === null || options === undefined || options.length === 0) delete cell.options
    else cell.options = options.slice(0, 100)
    if (isEmptyCell(cell)) delete sheet.cells[ref]
    else sheet.cells[ref] = cell
  }
  return refs.length
}

function isEmptyCell(cell) {
  return cell.v === undefined && cell.f === undefined && !cell.style && !cell.options && !cell.note && !cell.check
}

function commit(store, sheetDocId, mutate, note) {
  return store.update(sheetDocId, (document) => {
    const before = JSON.parse(JSON.stringify(document.sheets))
    mutate(document)
    const changes = diffSheets({ sheets: before }, document)
    if (changes.length === 0) return false
    document.changes = mergeChanges(document.changes, changes, 'model')
    return `${note} (${changes.length} cell change(s))`
  })
}

export function registerTools(ctx, store) {
  ctx.tools.register({
    name: 'sheets_create',
    description:
      'Create a spreadsheet from one sentence: multiple sheets, starting values, formulas, styles and dropdowns. Values are written row by row from A1; a string starting with = becomes a formula. Returns the sheetDocId used by every other tool.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['title', 'sheets'],
      properties: {
        title: { type: 'string' },
        sheets: {
          type: 'array',
          items: {
            type: 'object',
            additionalProperties: false,
            required: ['name'],
            properties: {
              name: { type: 'string' },
              columns: { type: 'integer', description: 'Visible columns, A.. (default 6).' },
              rows: { type: 'integer' },
              values: {
                type: 'array',
                description: 'Rows of values starting at startRef.',
                items: { type: 'array', items: { type: 'string' } },
              },
              startRef: { type: 'string', description: 'Top-left cell for values (default A1).' },
              cells: { type: 'array', items: CELL_INPUT },
            },
          },
        },
      },
    },
    output: { schema: SUMMARY, render: (_args, value) => text(value.message) },
    async execute(args, exec) {
      active(exec)
      const title = String(args.title ?? '').trim()
      if (title === '') throw new Error('title is required')
      const input = Array.isArray(args.sheets) ? args.sheets.slice(0, MAX_SHEETS) : []
      if (input.length === 0) throw new Error('at least one sheet is required')
      const document = await store.create({
        title,
        build(current) {
          for (const raw of input) {
            const name = String(raw?.name ?? '').trim()
            if (name === '') throw new Error('every sheet needs a name')
            const sheet = createSheet(name, raw.columns, raw.rows)
            sheet.id = newSheetId(current.sheets)
            if (Array.isArray(raw.values) && raw.values.length > 0) writeValues(sheet, raw.startRef ?? 'A1', raw.values)
            for (const item of raw.cells ?? []) {
              if (!item?.ref) continue
              const cell = cellFrom(item)
              if (cell) sheet.cells[String(item.ref).toUpperCase()] = cell
            }
            current.sheets.push(sheet)
          }
        },
      })
      return summary(document, `Created "${document.title}" with ${document.sheets.length} sheet(s).\n` + outline(document))
    },
  })

  ctx.tools.register({
    name: 'sheets_add_sheet',
    description: 'Add a new worksheet to an existing spreadsheet.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['sheetDocId', 'name'],
      properties: {
        sheetDocId: { type: 'string' },
        name: { type: 'string' },
        columns: { type: 'integer' },
        rows: { type: 'integer' },
      },
    },
    output: { schema: SUMMARY, render: (_args, value) => text(value.message) },
    async execute(args, exec) {
      active(exec)
      const id = String(args.sheetDocId ?? '')
      let created
      const document = await commit(store, id, (current) => {
        if (current.sheets.length >= MAX_SHEETS) throw new Error(`at most ${MAX_SHEETS} sheets`)
        const sheet = createSheet(String(args.name ?? '').trim(), args.columns, args.rows)
        sheet.id = newSheetId(current.sheets)
        current.sheets.push(sheet)
        created = sheet
      }, `added sheet "${args.name}"`)
      return summary(document, `Added sheet "${created.name}" (${created.id}).\n` + outline(document))
    },
  })

  ctx.tools.register({
    name: 'sheets_write',
    description:
      'Write cells or a rectangular block. Use values for row-by-row data starting at range/ref, or cells for explicit references. A leading = makes a formula; passing null clears a cell. Every change is recorded for history.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['sheetDocId'],
      properties: {
        sheetDocId: { type: 'string' },
        sheet: { type: 'string', description: 'Sheet name or id; defaults to the first sheet.' },
        ref: { type: 'string', description: 'Top-left cell for values (default A1).' },
        values: { type: 'array', items: { type: 'array', items: { type: 'string' } } },
        cells: { type: 'array', items: CELL_INPUT },
        clear: { type: 'array', items: { type: 'string' }, description: 'Refs or ranges to clear.' },
      },
    },
    output: { schema: SUMMARY, render: (_args, value) => text(value.message) },
    async execute(args, exec) {
      active(exec)
      const id = String(args.sheetDocId ?? '')
      let written = 0
      const document = await commit(store, id, (current) => {
        const sheet = findSheet(current, args.sheet)
        if (Array.isArray(args.values) && args.values.length > 0) {
          written += writeValues(sheet, args.ref ?? 'A1', args.values)
        }
        for (const item of args.cells ?? []) {
          if (!item?.ref) continue
          const cell = cellFrom(item)
          const spot = parseRef(item.ref)
          if (!spot) throw new Error(`invalid cell reference: ${item.ref}`)
          if (spot.col >= sheet.columns) sheet.columns = Math.min(MAX_COLUMNS, spot.col + 1)
          if (spot.row >= sheet.rows) sheet.rows = Math.min(MAX_ROWS, spot.row + 1)
          if (!cell) delete sheet.cells[refOf(spot.col, spot.row)]
          else sheet.cells[refOf(spot.col, spot.row)] = cell
          written += 1
        }
        for (const range of args.clear ?? []) {
          const refs = expandRange(range)
          if (!refs) throw new Error(`invalid range: ${range}`)
          for (const ref of refs) delete sheet.cells[ref]
          written += refs.length
        }
      }, `wrote ${written} cell(s)`)
      return summary(document, `Updated ${document.title}: ${written} cell(s).\n` + outline(document))
    },
  })

  ctx.tools.register({
    name: 'sheets_read',
    description:
      'Read a spreadsheet as a computed Markdown table plus the formulas behind it and recent tracked changes. Use it before editing so formulas and dropdowns stay consistent.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['sheetDocId'],
      properties: {
        sheetDocId: { type: 'string' },
        sheet: { type: 'string' },
        range: { type: 'string', description: 'Optional range such as A1:D20, or "selection" for the cells the user drag-selected in the panel.' },
      },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        required: ['sheetDocId', 'version', 'markdown'],
        properties: {
          sheetDocId: { type: 'string' },
          version: { type: 'integer' },
          markdown: { type: 'string' },
          changes: { type: 'integer' },
        },
      },
      render: (_args, value) => text(value.markdown),
    },
    async execute(args, exec) {
      active(exec)
      const document = await store.read(String(args.sheetDocId ?? ''))
      let range = args.range
      let sheetRef = args.sheet
      let prefix = ''
      if (String(range ?? '').toLowerCase() === 'selection') {
        const picked = await store.readSelection(document.id)
        if (!picked) throw new Error('no range is selected in the sheet panel; ask the user to drag-select cells first')
        range = picked.range
        sheetRef = picked.sheet
        prefix = `> The user selected ${picked.sheet}!${picked.range} in the panel (${picked.at}).\n\n`
      }
      const sheet = findSheet(document, sheetRef)
      return {
        sheetDocId: document.id,
        version: document.version,
        markdown: prefix + renderSheet(document, sheet, range),
        changes: document.changes?.length ?? 0,
      }
    },
  })

  ctx.tools.register({
    name: 'sheets_format',
    description: 'Apply bold/italic/alignment/background/number format to a range. The style is merged per cell; pass style null to clear it.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['sheetDocId', 'range'],
      properties: {
        sheetDocId: { type: 'string' },
        sheet: { type: 'string' },
        range: { type: 'string' },
        style: { anyOf: [STYLE, { type: 'null' }], description: 'Style patch, or null to clear formatting.' },
      },
    },
    output: { schema: SUMMARY, render: (_args, value) => text(value.message) },
    async execute(args, exec) {
      active(exec)
      let count = 0
      const document = await commit(store, String(args.sheetDocId ?? ''), (current) => {
        count = applyStyle(findSheet(current, args.sheet), args.range, args.style ?? null)
      }, `styled ${args.range}`)
      return summary(document, `Applied style to ${count} cell(s) in ${args.range}.`)
    },
  })

  ctx.tools.register({
    name: 'sheets_validate',
    description: 'Attach a dropdown list to a range, so users pick instead of typing. Pass options [] to remove it.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['sheetDocId', 'range', 'options'],
      properties: {
        sheetDocId: { type: 'string' },
        sheet: { type: 'string' },
        range: { type: 'string' },
        options: { type: 'array', items: { type: 'string' } },
      },
    },
    output: { schema: SUMMARY, render: (_args, value) => text(value.message) },
    async execute(args, exec) {
      active(exec)
      const options = Array.isArray(args.options) ? args.options : []
      let count = 0
      const document = await commit(store, String(args.sheetDocId ?? ''), (current) => {
        count = applyOptions(findSheet(current, args.sheet), args.range, options)
      }, options.length ? `dropdown on ${args.range}` : `cleared dropdown on ${args.range}`)
      return summary(document, options.length ? `Dropdown (${options.length} options) on ${count} cell(s).` : `Removed dropdown from ${count} cell(s).`)
    },
  })

  ctx.tools.register({
    name: 'sheets_history',
    description: 'Show recent tracked changes: which cells changed, from what, to what, and when.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['sheetDocId'],
      properties: { sheetDocId: { type: 'string' }, limit: { type: 'integer' } },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        required: ['sheetDocId', 'version', 'markdown'],
        properties: { sheetDocId: { type: 'string' }, version: { type: 'integer' }, markdown: { type: 'string' } },
      },
      render: (_args, value) => text(value.markdown),
    },
    async execute(args, exec) {
      active(exec)
      const document = await store.read(String(args.sheetDocId ?? ''))
      const limit = Math.min(20, Math.max(1, Number(args.limit) || 5))
      const lines = [`# ${document.title} · v${document.version}`, '']
      const batches = (document.changes ?? []).slice(0, limit)
      if (batches.length === 0) lines.push('No tracked changes yet.')
      for (const batch of batches) {
        lines.push(`## ${batch.at} · ${batch.source} · ${batch.count} change(s)`)
        for (const cell of batch.cells.slice(0, 40)) {
          lines.push(`- ${cell.sheet}!${cell.ref}: ${cell.before || '(empty)'} → ${cell.after || '(empty)'}`)
        }
        lines.push('')
      }
      return { sheetDocId: document.id, version: document.version, markdown: lines.join('\n') }
    },
  })

  ctx.tools.register({
    name: 'sheets_rollback',
    description:
      'Restore a prior version snapshot as a new version. The current state stays in the history, so you can roll forward again. Use sheets_history or the version list to pick a version number.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['sheetDocId', 'version'],
      properties: {
        sheetDocId: { type: 'string' },
        version: { type: 'integer', description: 'The snapshot version to restore, e.g. 1.' },
      },
    },
    output: { schema: SUMMARY, render: (_args, value) => text(value.message) },
    async execute(args, exec) {
      active(exec)
      const id = String(args.sheetDocId ?? '')
      const version = Number(args.version)
      const before = await store.read(id)
      const document = await store.rollback(id, version)
      const restored = document.version === before.version
        ? `Already at v${version}; nothing to restore.`
        : `Rolled back "${document.title}" to v${version}; now at v${document.version}.`
      return summary(document, `${restored}\n` + outline(document))
    },
  })

  ctx.tools.register({
    name: 'sheets_export',
    description: 'Export the workbook as .xlsx (all sheets, formulas, styles, dropdowns, conditional formats), one sheet as CSV, or a self-contained .html report with charts.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['sheetDocId', 'format'],
      properties: {
        sheetDocId: { type: 'string' },
        format: { type: 'string', enum: ['xlsx', 'csv', 'html'] },
        sheet: { type: 'string', description: 'CSV target sheet; defaults to the first.' },
      },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        required: ['sheetDocId', 'version', 'format', 'path', 'bytes', 'message'],
        properties: {
          sheetDocId: { type: 'string' },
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
      active(exec)
      const document = await store.read(String(args.sheetDocId ?? ''))
      const format = String(args.format ?? '')
      let content
      let extension
      if (format === 'xlsx') {
        content = buildXlsx(document)
        extension = 'xlsx'
      } else if (format === 'csv') {
        content = buildCsv(findSheet(document, args.sheet), document)
        extension = 'csv'
      } else if (format === 'html') {
        content = buildHtml(document)
        extension = 'html'
      } else {
        throw new Error('format must be xlsx, csv or html')
      }
      const written = await store.writeExport(document.id, document.version, extension, content)
      return {
        sheetDocId: document.id,
        version: document.version,
        format,
        path: written.path,
        bytes: written.bytes,
        message: `Exported ${format} (v${document.version}) to:\n${written.path}`,
      }
    },
  })

  ctx.tools.register({
    name: 'sheets_list',
    description: 'List spreadsheets in this profile with their version and size.',
    parameters: { type: 'object', additionalProperties: false, properties: {} },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        required: ['documents'],
        properties: {
          documents: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['sheetDocId', 'title', 'version', 'counts'],
              properties: {
                sheetDocId: { type: 'string' },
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
          value.documents.length === 0
            ? 'No spreadsheets yet. Use sheets_create.'
            : value.documents
                .map((item) => `- ${item.sheetDocId} v${item.version} "${item.title}" (${item.counts.sheets} sheets, ${item.counts.cells} cells)`)
                .join('\n'),
        ),
    },
    async execute(_args, exec) {
      active(exec)
      const documents = await store.list()
      return {
        documents: documents.map((item) => ({ sheetDocId: item.sheetId, title: item.title, version: item.version, counts: item.counts })),
      }
    },
  })

  /* ── v0.2 tools: import, checkbox, comment, conditional format, chart, sort ── */

  ctx.tools.register({
    name: 'sheets_import',
    description:
      'Import data into a spreadsheet from a CSV/TSV/.xlsx file on this computer (path) or from pasted CSV text (csv). With sheetDocId it adds the data as new sheet(s) to that workbook; otherwise it creates a new workbook. xlsx formulas, dates and percent formats are kept. For a Google Sheet, download it as .xlsx or .csv first.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        path: { type: 'string', description: 'Absolute path of a .csv, .tsv, .txt or .xlsx file.' },
        csv: { type: 'string', description: 'Pasted CSV text (comma, tab or semicolon separated) instead of a file.' },
        title: { type: 'string', description: 'Workbook title when creating a new one.' },
        sheetDocId: { type: 'string', description: 'Existing workbook to add the imported sheet(s) to.' },
        sheetName: { type: 'string', description: 'Name for the imported sheet (CSV) or prefix (xlsx sheets keep their own names).' },
      },
    },
    output: { schema: SUMMARY, render: (_args, value) => text(value.message) },
    async execute(args, exec) {
      active(exec)
      let imports
      let label = 'pasted data'
      if (typeof args.path === 'string' && args.path.trim() !== '') {
        const file = path.resolve(args.path.trim())
        label = path.basename(file)
        const buffer = await readFile(file)
        if (buffer.length > 12 * 1024 * 1024) throw new Error('file is larger than 12 MB')
        imports = /\.xlsx$/i.test(file) ? parseXlsx(buffer) : [parseCsv(buffer.toString('utf8'), /\.tsv$/i.test(file) ? '\t' : undefined)]
      } else if (typeof args.csv === 'string' && args.csv.trim() !== '') {
        imports = [parseCsv(args.csv)]
      } else {
        throw new Error('provide path or csv')
      }
      if (typeof args.sheetName === 'string' && args.sheetName.trim() && imports.length === 1) imports[0].name = args.sheetName.trim()
      else if (imports.length === 1 && label !== 'pasted data') imports[0].name = label.replace(/\.[^.]+$/, '').slice(0, 80) || 'Sheet1'
      const notes = []
      const build = (document) => {
        for (const imported of imports.slice(0, MAX_SHEETS - document.sheets.length)) {
          const { sheet, truncated } = sheetFromImport(imported, document.sheets)
          document.sheets.push(sheet)
          if (truncated) notes.push(`${sheet.name}: truncated to ${sheet.rows} rows × ${sheet.columns} columns`)
        }
      }
      let document
      if (typeof args.sheetDocId === 'string' && args.sheetDocId.trim() !== '') {
        document = await store.update(args.sheetDocId.trim(), (current) => {
          const before = JSON.parse(JSON.stringify(current.sheets))
          build(current)
          current.changes = mergeChanges(current.changes, diffSheets({ sheets: before }, current), 'model')
          return `imported ${label}`
        })
      } else {
        const title = String(args.title ?? '').trim() || label.replace(/\.[^.]+$/, '') || 'Imported data'
        document = await store.create({ title, build: async (draft) => build(draft) })
      }
      return summary(document, `Imported ${label} as ${imports.length} sheet(s) into "${document.title}".${notes.length ? `\n${notes.join('\n')}` : ''}\n${outline(document)}`)
    },
  })

  ctx.tools.register({
    name: 'sheets_checkbox',
    description: 'Turn the cells in a range into checkboxes (value TRUE/FALSE, usable in formulas like IF(B2,"done","todo")). Pass enabled=false to turn them back into plain cells.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['sheetDocId', 'range'],
      properties: {
        sheetDocId: { type: 'string' },
        sheet: { type: 'string' },
        range: { type: 'string' },
        enabled: { type: 'boolean', description: 'Default true.' },
        checked: { type: 'boolean', description: 'Initial state for empty cells (default false).' },
      },
    },
    output: { schema: SUMMARY, render: (_args, value) => text(value.message) },
    async execute(args, exec) {
      active(exec)
      const enabled = args.enabled !== false
      let count = 0
      const document = await commit(store, String(args.sheetDocId ?? ''), (current) => {
        const sheet = findSheet(current, args.sheet)
        const refs = expandRange(args.range)
        if (!refs) throw new Error(`invalid range: ${args.range}`)
        for (const ref of refs) {
          const spot = parseRef(ref)
          if (spot.col >= sheet.columns) sheet.columns = Math.min(MAX_COLUMNS, spot.col + 1)
          if (spot.row >= sheet.rows) sheet.rows = Math.min(MAX_ROWS, spot.row + 1)
          const cell = sheet.cells[ref] ?? {}
          if (enabled) {
            cell.check = true
            if (cell.f === undefined && !/^(true|false)$/i.test(String(cell.v ?? ''))) cell.v = args.checked === true ? 'TRUE' : 'FALSE'
          } else delete cell.check
          if (isEmptyCell(cell)) delete sheet.cells[ref]
          else sheet.cells[ref] = cell
          count += 1
        }
      }, enabled ? `checkboxes on ${args.range}` : `removed checkboxes on ${args.range}`)
      return summary(document, enabled ? `Checkboxes on ${count} cell(s) in ${args.range}.` : `Removed checkboxes from ${count} cell(s).`)
    },
  })

  ctx.tools.register({
    name: 'sheets_comment',
    description: 'Add, replace or remove cell comments (shown as a marker with hover text and read back by sheets_read). Use an empty text to remove a comment.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['sheetDocId', 'comments'],
      properties: {
        sheetDocId: { type: 'string' },
        sheet: { type: 'string' },
        comments: {
          type: 'array',
          items: {
            type: 'object',
            additionalProperties: false,
            required: ['ref', 'text'],
            properties: { ref: { type: 'string', description: 'Cell such as C4.' }, text: { type: 'string', description: 'Comment text; empty removes it.' } },
          },
        },
      },
    },
    output: { schema: SUMMARY, render: (_args, value) => text(value.message) },
    async execute(args, exec) {
      active(exec)
      const list = Array.isArray(args.comments) ? args.comments.slice(0, 200) : []
      if (list.length === 0) throw new Error('comments must not be empty')
      const document = await commit(store, String(args.sheetDocId ?? ''), (current) => {
        const sheet = findSheet(current, args.sheet)
        for (const item of list) {
          const spot = parseRef(item?.ref)
          if (!spot) throw new Error(`invalid cell: ${item?.ref}`)
          const ref = refOf(spot.col, spot.row)
          if (spot.col >= sheet.columns) sheet.columns = Math.min(MAX_COLUMNS, spot.col + 1)
          if (spot.row >= sheet.rows) sheet.rows = Math.min(MAX_ROWS, spot.row + 1)
          const cell = sheet.cells[ref] ?? {}
          const note = String(item.text ?? '').trim()
          if (note) cell.note = note.slice(0, 1000)
          else delete cell.note
          if (isEmptyCell(cell)) delete sheet.cells[ref]
          else sheet.cells[ref] = cell
        }
      }, `commented ${list.length} cell(s)`)
      return summary(document, `Updated ${list.length} comment(s).`)
    },
  })

  const RULE_PROPS = {
    range: { type: 'string', description: 'Range such as C2:C50.' },
    op: { type: 'string', enum: CF_OPS, description: 'gt/gte/lt/lte/eq/ne compare against value; between uses value and value2; contains matches text; empty/notEmpty need no value.' },
    value: { type: 'string' },
    value2: { type: 'string' },
    bg: { type: 'string', description: 'Background hex color.' },
    fg: { type: 'string', description: 'Text hex color.' },
    bold: { type: 'boolean' },
  }

  ctx.tools.register({
    name: 'sheets_conditional_format',
    description: 'Add a conditional-formatting rule (cells matching the condition get a background/text color, e.g. overdue amounts in red) or clear rules. Rules are evaluated live on computed values and exported to .xlsx.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['sheetDocId', 'action'],
      properties: {
        sheetDocId: { type: 'string' },
        sheet: { type: 'string' },
        action: { type: 'string', enum: ['add', 'clear'] },
        rule: { type: 'object', additionalProperties: false, required: ['range', 'op'], properties: RULE_PROPS },
        range: { type: 'string', description: 'For clear: only remove rules on this range (default all rules).' },
      },
    },
    output: { schema: SUMMARY, render: (_args, value) => text(value.message) },
    async execute(args, exec) {
      active(exec)
      let message = ''
      const document = await store.update(String(args.sheetDocId ?? ''), (current) => {
        const sheet = findSheet(current, args.sheet)
        if (args.action === 'clear') {
          const target = args.range ? String(args.range).toUpperCase() : null
          const before = sheet.cf?.length ?? 0
          sheet.cf = (sheet.cf ?? []).filter((rule) => target !== null && rule.range !== target)
          if (sheet.cf.length === 0) delete sheet.cf
          message = `Removed ${before - (sheet.cf?.length ?? 0)} rule(s).`
        } else if (args.action === 'add') {
          const rule = sanitizeRule(args.rule)
          if (!rule) throw new Error('invalid rule: need range, op and (unless empty/notEmpty) value; between needs value2')
          if ((sheet.cf?.length ?? 0) >= MAX_CF_RULES) throw new Error(`at most ${MAX_CF_RULES} rules per sheet`)
          sheet.cf = [...(sheet.cf ?? []), rule]
          message = `Added rule on ${rule.range}: ${rule.op}${rule.value !== undefined ? ` ${rule.value}` : ''}.`
        } else throw new Error('action must be add or clear')
        return `conditional format ${args.action}`
      })
      return summary(document, message)
    },
  })

  ctx.tools.register({
    name: 'sheets_chart',
    description:
      'Add or remove a chart (bar, line or pie) drawn from a block of cells: the first row is the header (series names), the first column the category labels, the other columns the series. Charts are drawn under the grid in the panel and in the html export.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['sheetDocId', 'action'],
      properties: {
        sheetDocId: { type: 'string' },
        sheet: { type: 'string' },
        action: { type: 'string', enum: ['add', 'remove'] },
        type: { type: 'string', enum: CHART_TYPES },
        title: { type: 'string' },
        range: { type: 'string', description: 'Header + data block, e.g. A1:C7.' },
        chartId: { type: 'string', description: 'For remove: the chart id such as c1.' },
      },
    },
    output: { schema: SUMMARY, render: (_args, value) => text(value.message) },
    async execute(args, exec) {
      active(exec)
      let message = ''
      const document = await store.update(String(args.sheetDocId ?? ''), (current) => {
        const sheet = findSheet(current, args.sheet)
        if (args.action === 'add') {
          if ((sheet.charts?.length ?? 0) >= MAX_CHARTS) throw new Error(`at most ${MAX_CHARTS} charts per sheet`)
          const chart = sanitizeChart({ type: args.type, title: args.title, range: args.range }, sheet.charts ?? [])
          if (!chart) throw new Error('invalid chart: need type (bar/line/pie) and a range like A1:C7')
          sheet.charts = [...(sheet.charts ?? []), chart]
          message = `Added ${chart.type} chart ${chart.id} over ${chart.range}.`
        } else if (args.action === 'remove') {
          const before = sheet.charts?.length ?? 0
          sheet.charts = (sheet.charts ?? []).filter((chart) => chart.id !== args.chartId)
          if (sheet.charts.length === before) throw new Error(`chart not found: ${args.chartId}`)
          if (sheet.charts.length === 0) delete sheet.charts
          message = `Removed chart ${args.chartId}.`
        } else throw new Error('action must be add or remove')
        return `chart ${args.action}`
      })
      return summary(document, message)
    },
  })

  ctx.tools.register({
    name: 'sheets_sort',
    description: 'Sort the rows of a range by one column (ascending or descending). Rows move as a whole including styles; the range must not contain formulas (sort values first, then add formulas).',
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['sheetDocId', 'range', 'by'],
      properties: {
        sheetDocId: { type: 'string' },
        sheet: { type: 'string' },
        range: { type: 'string', description: 'Block to sort, e.g. A1:D20 (include the header row when hasHeader is true).' },
        by: { type: 'string', description: 'Column letter inside the range, e.g. B.' },
        order: { type: 'string', enum: ['asc', 'desc'] },
        hasHeader: { type: 'boolean', description: 'First row of the range is a header and stays put (default true).' },
      },
    },
    output: { schema: SUMMARY, render: (_args, value) => text(value.message) },
    async execute(args, exec) {
      active(exec)
      let moved = 0
      const document = await commit(store, String(args.sheetDocId ?? ''), (current) => {
        const sheet = findSheet(current, args.sheet)
        const refs = expandRange(args.range)
        if (!refs) throw new Error(`invalid range: ${args.range}`)
        const box = boundsOf(refs)
        const key = parseRef(`${String(args.by).toUpperCase()}1`)
        if (!key || key.col < box.minCol || key.col > box.maxCol) throw new Error(`column ${args.by} is outside ${args.range}`)
        const start = box.minRow + (args.hasHeader === false ? 0 : 1)
        const rows = []
        for (let row = start; row <= box.maxRow; row += 1) {
          const line = {}
          for (let col = box.minCol; col <= box.maxCol; col += 1) {
            const cell = sheet.cells[refOf(col, row)]
            if (cell?.f) throw new Error(`${refOf(col, row)} contains a formula; sorting would break its references`)
            if (cell) line[col] = cell
          }
          rows.push({ row, line })
        }
        const keyOf = (item) => item.line[key.col]?.v
        const factor = args.order === 'desc' ? -1 : 1
        const sorted = [...rows].sort((left, right) => {
          const a = keyOf(left)
          const b = keyOf(right)
          if (a === undefined && b === undefined) return 0
          if (a === undefined) return 1
          if (b === undefined) return -1
          const na = Number(a)
          const nb = Number(b)
          if (a.trim?.() !== '' && b.trim?.() !== '' && Number.isFinite(na) && Number.isFinite(nb)) return (na - nb) * factor
          return String(a).localeCompare(String(b), 'zh') * factor
        })
        sorted.forEach((item, index) => {
          const row = start + index
          for (let col = box.minCol; col <= box.maxCol; col += 1) {
            const cell = item.line[col]
            if (cell) sheet.cells[refOf(col, row)] = cell
            else delete sheet.cells[refOf(col, row)]
          }
          if (item.row !== row) moved += 1
        })
      }, `sorted ${args.range} by ${args.by}`)
      return summary(document, `Sorted ${args.range} by ${String(args.by).toUpperCase()} ${args.order === 'desc' ? 'descending' : 'ascending'} (${moved} row(s) moved).`)
    },
  })

}

/** Convert an importer sheet into a model sheet within the cell/row/column limits. */
function sheetFromImport(imported, sheets) {
  const maxCols = Math.max(1, ...imported.rows.map((row) => row.length))
  const columns = Math.min(MAX_COLUMNS, maxCols)
  const rows = Math.min(MAX_ROWS, Math.max(1, imported.rows.length))
  const truncated = maxCols > MAX_COLUMNS || imported.rows.length > MAX_ROWS
  const sheet = createSheet(String(imported.name || `Sheet${sheets.length + 1}`).slice(0, 80), columns, rows)
  sheet.id = newSheetId(sheets)
  let count = 0
  for (let r = 0; r < rows && count < MAX_CELLS; r += 1) {
    for (let c = 0; c < columns && count < MAX_CELLS; c += 1) {
      const ref = refOf(c, r)
      const raw = imported.rows[r]?.[c]
      const formula = imported.formulas?.[ref]
      if ((raw === undefined || raw === '') && !formula) continue
      const draft = {}
      if (formula) draft.f = formula
      else draft.v = raw
      if (imported.dates?.has(ref)) draft.style = { format: 'date' }
      else if (imported.percents?.has(ref)) draft.style = { format: 'percent' }
      if (!formula && /^(true|false)$/i.test(String(raw))) draft.v = String(raw).toUpperCase()
      const cell = sanitizeCell(draft)
      if (cell) {
        sheet.cells[ref] = cell
        count += 1
      }
    }
  }
  return { sheet, truncated }
}

/* ── rendering ──────────────────────────────────────────────────────────── */

function outline(document) {
  return document.sheets.map((sheet) => `- ${sheet.id} ${sheet.name} (${Object.keys(sheet.cells).length} cells)`).join('\n')
}

function renderSheet(document, sheet, range) {
  const values = computeSheet(sheet, document)
  const refs = range ? expandRange(range) : undefined
  const bounds = refs
    ? boundsOf(refs)
    : { minCol: 0, maxCol: Math.max(0, sheet.columns - 1), minRow: 0, maxRow: Math.max(0, sheet.rows - 1) }
  const lines = [`# ${document.title} · ${sheet.name} · v${document.version}`, '']
  const header = []
  for (let col = bounds.minCol; col <= bounds.maxCol; col += 1) header.push(columnNameOf(col))
  lines.push(`| | ${header.join(' | ')} |`)
  lines.push(`| --- | ${header.map(() => '---').join(' | ')} |`)
  for (let row = bounds.minRow; row <= bounds.maxRow; row += 1) {
    const cells = []
    for (let col = bounds.minCol; col <= bounds.maxCol; col += 1) {
      const ref = refOf(col, row)
      const cell = sheet.cells[ref]
      const value = values[ref]
      cells.push(`${displayValue(value, cell?.style) || ''}`.replaceAll('|', '\\|'))
    }
    if (cells.every((value) => value === '')) continue
    lines.push(`| ${row + 1} | ${cells.join(' | ')} |`)
  }
  const formulas = Object.entries(sheet.cells).filter(([, cell]) => cell.f)
  if (formulas.length > 0) {
    lines.push('', '## Formulas', '')
    for (const [ref, cell] of formulas.slice(0, 50)) lines.push(`- ${ref}: =${cell.f} → ${values[ref] ?? ''}`)
  }
  const dropdowns = Object.entries(sheet.cells).filter(([, cell]) => cell.options?.length)
  if (dropdowns.length > 0) {
    lines.push('', `## Dropdowns (${dropdowns.length} cells)`, '')
    for (const [ref, cell] of dropdowns.slice(0, 20)) lines.push(`- ${ref}: ${cell.options.join(' / ')}`)
  }
  const notes = Object.entries(sheet.cells).filter(([, cell]) => cell.note)
  if (notes.length > 0) {
    lines.push('', `## Comments (${notes.length})`, '')
    for (const [ref, cell] of notes.slice(0, 30)) lines.push(`- ${ref}: ${cell.note}`)
  }
  const checks = Object.entries(sheet.cells).filter(([, cell]) => cell.check)
  if (checks.length > 0) lines.push('', `## Checkboxes: ${checks.map(([ref]) => ref).slice(0, 40).join(', ')}`)
  if (sheet.cf?.length) {
    lines.push('', '## Conditional formats', '')
    for (const rule of sheet.cf) lines.push(`- ${rule.range}: ${rule.op}${rule.value !== undefined ? ` ${rule.value}` : ''}${rule.value2 !== undefined ? ` .. ${rule.value2}` : ''} → ${[rule.bg && `bg ${rule.bg}`, rule.fg && `text ${rule.fg}`, rule.bold && 'bold'].filter(Boolean).join(', ')}`)
  }
  if (sheet.charts?.length) {
    lines.push('', '## Charts', '')
    for (const chart of sheet.charts) lines.push(`- ${chart.id}: ${chart.type} "${chart.title}" over ${chart.range}`)
  }
  return lines.join('\n')
}

function boundsOf(refs) {
  let minCol = Infinity
  let maxCol = -1
  let minRow = Infinity
  let maxRow = -1
  for (const ref of refs) {
    const spot = parseRef(ref)
    minCol = Math.min(minCol, spot.col)
    maxCol = Math.max(maxCol, spot.col)
    minRow = Math.min(minRow, spot.row)
    maxRow = Math.max(maxRow, spot.row)
  }
  return { minCol, maxCol, minRow, maxRow }
}

function columnNameOf(index) {
  let value = index + 1
  let name = ''
  while (value > 0) {
    const rest = (value - 1) % 26
    name = String.fromCharCode(65 + rest) + name
    value = Math.floor((value - 1) / 26)
  }
  return name
}
