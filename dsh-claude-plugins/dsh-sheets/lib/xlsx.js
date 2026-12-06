/**
 * Dependency-free .xlsx and CSV writers.
 *
 * The workbook is a ZIP of OOXML parts written with the store method (no
 * compression) so no archive library is needed; formulas ship with their
 * computed value as the cached result.
 */
import { computeSheet } from './formula.js'
import { columnName } from './model.js'
import { chartModel, chartXml, commentsXml, drawingXml, relsXml, sheetComments, vmlXml } from './xlsx-parts.js'

export function buildCsv(sheet, workbook) {
  const values = computeSheet(sheet, workbook)
  const lastRow = maxRow(sheet)
  const lastCol = maxCol(sheet)
  const lines = []
  for (let row = 0; row < lastRow; row += 1) {
    const cells = []
    for (let col = 0; col < lastCol; col += 1) {
      const ref = `${columnName(col)}${row + 1}`
      const value = values[ref]
      cells.push(csvEscape(value === undefined || value === null ? '' : String(value)))
    }
    lines.push(cells.join(','))
  }
  return `${lines.join('\r\n')}\r\n`
}

function csvEscape(value) {
  const text = String(value ?? '')
  if (/[",\r\n]/.test(text)) return `"${text.replaceAll('"', '""')}"`
  return text
}

export function buildXlsx(document) {
  const styles = createStyleSheet(document)
  const entries = []
  const overrides = []
  let chartCounter = 0
  let drawingCounter = 0
  const sheetEntries = []

  document.sheets.forEach((sheet, index) => {
    const values = computeSheet(sheet, document)
    const rels = []
    const extras = {}

    const comments = sheetComments(sheet)
    if (comments.length > 0) {
      entries.push({ name: `xl/comments${index + 1}.xml`, data: commentsXml(comments) })
      entries.push({ name: `xl/drawings/vmlDrawing${index + 1}.vml`, data: vmlXml(comments, index) })
      overrides.push([`/xl/comments${index + 1}.xml`, 'application/vnd.openxmlformats-officedocument.spreadsheetml.comments+xml'])
      rels.push({ id: 'rId1', type: 'comments', target: `../comments${index + 1}.xml` })
      rels.push({ id: 'rId2', type: 'vmlDrawing', target: `../drawings/vmlDrawing${index + 1}.vml` })
      extras.legacyRid = 'rId2'
    }

    const placed = []
    for (const chart of sheet.charts ?? []) {
      const model = chartModel(sheet, values, chart)
      if (model && model.series.length > 0) placed.push({ chart, model })
    }
    if (placed.length > 0) {
      drawingCounter += 1
      const driveRels = []
      placed.forEach((item, chartIndex) => {
        chartCounter += 1
        entries.push({ name: `xl/charts/chart${chartCounter}.xml`, data: chartXml(item.chart, item.model) })
        overrides.push([`/xl/charts/chart${chartCounter}.xml`, 'application/vnd.openxmlformats-officedocument.drawingml.chart+xml'])
        driveRels.push({ id: `rId${chartIndex + 1}`, type: 'chart', target: `../charts/chart${chartCounter}.xml` })
      })
      entries.push({ name: `xl/drawings/drawing${drawingCounter}.xml`, data: drawingXml(placed, maxCol(sheet) + 1) })
      entries.push({ name: `xl/drawings/_rels/drawing${drawingCounter}.xml.rels`, data: relsXml(driveRels) })
      overrides.push([`/xl/drawings/drawing${drawingCounter}.xml`, 'application/vnd.openxmlformats-officedocument.drawing+xml'])
      const rid = `rId${rels.length + 1}`
      rels.push({ id: rid, type: 'drawing', target: `../drawings/drawing${drawingCounter}.xml` })
      extras.drawingRid = rid
    }

    if (rels.length > 0) entries.push({ name: `xl/worksheets/_rels/sheet${index + 1}.xml.rels`, data: relsXml(rels) })
    sheetEntries.push({ name: `xl/worksheets/sheet${index + 1}.xml`, data: sheetXml(sheet, styles, document, index, extras) })
  })

  entries.unshift(
    { name: '[Content_Types].xml', data: contentTypes(document.sheets.length, overrides) },
    { name: '_rels/.rels', data: rootRels() },
    { name: 'xl/workbook.xml', data: workbookXml(document.sheets) },
    { name: 'xl/_rels/workbook.xml.rels', data: workbookRels(document.sheets.length) },
    { name: 'xl/styles.xml', data: styles.xml },
    ...sheetEntries,
  )
  return zip(entries)
}

/* ── worksheet ──────────────────────────────────────────────────────────── */

function sheetXml(sheet, styles, workbook, sheetIndex = 0, extras = {}) {
  const values = computeSheet(sheet, workbook)
  const lastRow = maxRow(sheet)
  const lastCol = maxCol(sheet)
  const rows = []

  for (let row = 0; row < lastRow; row += 1) {
    const cells = []
    for (let col = 0; col < lastCol; col += 1) {
      const ref = `${columnName(col)}${row + 1}`
      const cell = sheet.cells[ref]
      if (!cell) continue
      const styleIndex = styles.index(cell.style)
      const attrs = [`r="${ref}"`]
      if (styleIndex > 0) attrs.push(`s="${styleIndex}"`)

      if (cell.f) {
        const cached = values[ref]
        const formula = escapeXml(xlfn(cell.f))
        if (typeof cached === 'number' && Number.isFinite(cached)) {
          cells.push(`<c ${attrs.join(' ')}><f>${formula}</f><v>${cached}</v></c>`)
        } else if (typeof cached === 'boolean') {
          cells.push(`<c ${attrs.join(' ')} t="b"><f>${formula}</f><v>${cached ? 1 : 0}</v></c>`)
        } else if (typeof cached === 'string' && /^#[A-Z/0!?]+[!?]?$/.test(cached)) {
          cells.push(`<c ${attrs.join(' ')} t="e"><f>${formula}</f><v>${escapeXml(cached)}</v></c>`)
        } else {
          cells.push(`<c ${attrs.join(' ')} t="str"><f>${formula}</f><v>${escapeXml(String(cached ?? ''))}</v></c>`)
        }
      } else if (typeof cell.v === 'string' && /^(TRUE|FALSE)$/i.test(cell.v)) {
        cells.push(`<c ${attrs.join(' ')} t="b"><v>${cell.v.toUpperCase() === 'TRUE' ? 1 : 0}</v></c>`)
      } else if (typeof cell.v === 'string' && cell.v.trim() !== '' && Number.isFinite(Number(cell.v))) {
        cells.push(`<c ${attrs.join(' ')}><v>${Number(cell.v)}</v></c>`)
      } else if (cell.v !== undefined) {
        cells.push(`<c ${attrs.join(' ')} t="inlineStr"><is><t xml:space="preserve">${escapeXml(cell.v)}</t></is></c>`)
      }
    }
    if (cells.length > 0) rows.push(`<row r="${row + 1}">${cells.join('')}</row>`)
  }

  const columns = []
  for (let col = 0; col < sheet.columns; col += 1) columns.push(`<col min="${col + 1}" max="${col + 1}" width="16" customWidth="1"/>`)

  const validations = []
  for (const [ref, cell] of Object.entries(sheet.cells)) {
    if (!cell.options || cell.options.length === 0) continue
    const list = cell.options.join(',').replaceAll('"', '""')
    validations.push(`<dataValidation type="list" allowBlank="1" showDropDown="0" sqref="${ref}"><formula1>"${escapeXml(list)}"</formula1></dataValidation>`)
  }

  const conditional = (sheet.cf ?? []).map((rule, ruleIndex) => cfXml(rule, ruleIndex, styles.dxfId(sheetIndex, ruleIndex))).join('')

  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
    (columns.length ? `<cols>${columns.join('')}</cols>` : '') +
    `<sheetData>${rows.join('')}</sheetData>` +
    conditional +
    (validations.length ? `<dataValidations count="${validations.length}">${validations.join('')}</dataValidations>` : '') +
    (extras.drawingRid ? `<drawing r:id="${extras.drawingRid}"/>` : '') +
    (extras.legacyRid ? `<legacyDrawing r:id="${extras.legacyRid}"/>` : '') +
    `</worksheet>`
  )
}

/* ── styles ─────────────────────────────────────────────────────────────── */

function createStyleSheet(document) {
  const fonts = [{ bold: false, italic: false }]
  const fills = ['none', 'gray125']
  const xfs = [{ font: 0, fill: 0, align: '', numFmt: 0 }]
  const byKey = new Map([['default', 0]])

  const fontId = (bold, italic) => {
    const index = fonts.findIndex((font) => font.bold === bold && font.italic === italic)
    if (index >= 0) return index
    fonts.push({ bold, italic })
    return fonts.length - 1
  }
  const fillId = (color) => {
    if (!color) return 0
    const index = fills.indexOf(color)
    if (index >= 0) return index
    fills.push(color)
    return fills.length - 1
  }
  const numFmt = (format) => (format === 'percent' ? 9 : format === 'currency' ? 164 : format === 'number' ? 2 : format === 'date' ? 165 : 0)

  const index = (style) => {
    if (!style || Object.keys(style).length === 0) return 0
    const key = JSON.stringify(style)
    if (byKey.has(key)) return byKey.get(key)
    const xf = {
      font: fontId(style.bold === true, style.italic === true),
      fill: fillId(style.bg),
      align: style.align ?? '',
      numFmt: numFmt(style.format),
    }
    xfs.push(xf)
    byKey.set(key, xfs.length - 1)
    return xfs.length - 1
  }

  for (const sheet of document.sheets) {
    for (const cell of Object.values(sheet.cells)) if (cell.style) index(cell.style)
  }

  const dxfs = []
  const dxfIds = new Map()
  document.sheets.forEach((sheet, sheetIndex) => {
    ;(sheet.cf ?? []).forEach((rule, ruleIndex) => {
      const font = rule.bold || rule.fg ? `<font>${rule.bold ? '<b/>' : ''}${rule.fg ? `<color rgb="${normalizeColor(rule.fg)}"/>` : ''}</font>` : ''
      const fill = rule.bg ? `<fill><patternFill><bgColor rgb="${normalizeColor(rule.bg)}"/></patternFill></fill>` : ''
      dxfs.push(`<dxf>${font}${fill}</dxf>`)
      dxfIds.set(`${sheetIndex}:${ruleIndex}`, dxfs.length - 1)
    })
  })

  const fontXml = fonts
    .map((font) => `<font>${font.bold ? '<b/>' : ''}${font.italic ? '<i/>' : ''}<sz val="11"/><name val="Calibri"/></font>`)
    .join('')
  const fillXml = fills
    .map((fill) => {
      if (fill === 'none') return '<fill><patternFill patternType="none"/></fill>'
      if (fill === 'gray125') return '<fill><patternFill patternType="gray125"/></fill>'
      return `<fill><patternFill patternType="solid"><fgColor rgb="${normalizeColor(fill)}"/><bgColor indexed="64"/></patternFill></fill>`
    })
    .join('')
  const xfXml = xfs
    .map((xf) => {
      const alignment = xf.align ? `<alignment horizontal="${xf.align}" vertical="center"/>` : ''
      return `<xf numFmtId="${xf.numFmt}" fontId="${xf.font}" fillId="${xf.fill}" borderId="0" xfId="0" applyFont="1" applyFill="1" applyNumberFormat="1"${alignment ? ` applyAlignment="1"` : ''}>${alignment}</xf>`
    })
    .join('')

  const xml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    `<numFmts count="2"><numFmt numFmtId="164" formatCode="&quot;¥&quot;#,##0.00"/><numFmt numFmtId="165" formatCode="yyyy\-mm\-dd"/></numFmts>` +
    `<fonts count="${fonts.length}">${fontXml}</fonts>` +
    `<fills count="${fills.length}">${fillXml}</fills>` +
    `<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>` +
    `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
    `<cellXfs count="${xfs.length}">${xfXml}</cellXfs>` +
    (dxfs.length ? `<dxfs count="${dxfs.length}">${dxfs.join('')}</dxfs>` : '') +
    `</styleSheet>`

  return { xml, index, dxfId: (sheetIndex, ruleIndex) => dxfIds.get(`${sheetIndex}:${ruleIndex}`) }
}

const XLFN = new Set(['XLOOKUP', 'IFS', 'SWITCH', 'CONCAT', 'TEXTJOIN', 'MAXIFS', 'MINIFS', 'IFNA', 'DAYS', 'STDEV.S', 'STDEV.P', 'VAR.S', 'VAR.P'])

/** Newer Excel functions must carry the _xlfn. prefix in the file format. */
function xlfn(formula) {
  return String(formula)
    .split(/("(?:[^"]|"")*")/)
    .map((part, index) => (index % 2 === 1 ? part : part.replace(/\b([A-Z][A-Z0-9.]*)(?=\()/gi, (name) => (XLFN.has(name.toUpperCase()) ? `_xlfn.${name.toUpperCase()}` : name))))
    .join('')
}

const CF_OPERATORS = { gt: 'greaterThan', gte: 'greaterThanOrEqual', lt: 'lessThan', lte: 'lessThanOrEqual', eq: 'equal', ne: 'notEqual', between: 'between' }

function cfXml(rule, ruleIndex, dxfId) {
  const first = String(rule.range).split(':')[0]
  const quoteIf = (value) => (Number.isFinite(Number(value)) && String(value).trim() !== '' ? String(Number(value)) : `"${escapeXml(String(value).replaceAll('"', '""'))}"`)
  const attrs = `priority="${ruleIndex + 1}" dxfId="${dxfId}"`
  let inner
  if (rule.op === 'contains') {
    inner = `<cfRule type="containsText" ${attrs} operator="containsText" text="${escapeXml(rule.value ?? '')}"><formula>NOT(ISERROR(SEARCH("${escapeXml(String(rule.value ?? '').replaceAll('"', '""'))}",${first})))</formula></cfRule>`
  } else if (rule.op === 'empty') {
    inner = `<cfRule type="containsBlanks" ${attrs}><formula>LEN(TRIM(${first}))=0</formula></cfRule>`
  } else if (rule.op === 'notEmpty') {
    inner = `<cfRule type="notContainsBlanks" ${attrs}><formula>LEN(TRIM(${first}))&gt;0</formula></cfRule>`
  } else {
    inner = `<cfRule type="cellIs" ${attrs} operator="${CF_OPERATORS[rule.op]}"><formula>${quoteIf(rule.value)}</formula>${rule.op === 'between' ? `<formula>${quoteIf(rule.value2)}</formula>` : ''}</cfRule>`
  }
  return `<conditionalFormatting sqref="${escapeXml(String(rule.range).replace(/:/, ':'))}">${inner}</conditionalFormatting>`
}

function normalizeColor(color) {
  const text = String(color).trim()
  const match = /^#?([0-9a-f]{6})$/i.exec(text)
  return match ? `FF${match[1].toUpperCase()}` : 'FFFFFFFF'
}

/* ── package parts ──────────────────────────────────────────────────────── */

function contentTypes(sheetCount, overrides = []) {
  const sheets = Array.from(
    { length: sheetCount },
    (_, index) =>
      `<Override PartName="/xl/worksheets/sheet${index + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
  ).join('')
  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
    `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
    `<Default Extension="xml" ContentType="application/xml"/>` +
    `<Default Extension="vml" ContentType="application/vnd.openxmlformats-officedocument.vmlDrawing"/>` +
    `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
    `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>` +
    sheets +
    overrides.map(([part, type]) => `<Override PartName="${part}" ContentType="${type}"/>`).join('') +
    `</Types>`
  )
}

function rootRels() {
  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>` +
    `</Relationships>`
  )
}

function workbookXml(sheets) {
  const rows = sheets
    .map((sheet, index) => `<sheet name="${escapeXml(sheet.name)}" sheetId="${index + 1}" r:id="rId${index + 1}"/>`)
    .join('')
  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
    `<sheets>${rows}</sheets></workbook>`
  )
}

function workbookRels(sheetCount) {
  const worksheets = Array.from(
    { length: sheetCount },
    (_, index) =>
      `<Relationship Id="rId${index + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${index + 1}.xml"/>`,
  ).join('')
  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    worksheets +
    `<Relationship Id="rId${sheetCount + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
    `</Relationships>`
  )
}

/* ── zip ────────────────────────────────────────────────────────────────── */

let CRC_TABLE

function crc32(buffer) {
  if (!CRC_TABLE) {
    CRC_TABLE = new Uint32Array(256)
    for (let index = 0; index < 256; index += 1) {
      let value = index
      for (let bit = 0; bit < 8; bit += 1) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1
      CRC_TABLE[index] = value >>> 0
    }
  }
  let crc = 0xffffffff
  for (const byte of buffer) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

function zip(entries) {
  const chunks = []
  const central = []
  let offset = 0
  const { time, date } = dosStamp(new Date())

  for (const entry of entries) {
    const name = Buffer.from(entry.name, 'utf8')
    const data = Buffer.isBuffer(entry.data) ? entry.data : Buffer.from(entry.data, 'utf8')
    const crc = crc32(data)
    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(20, 4)
    local.writeUInt16LE(0x0800, 6)
    local.writeUInt16LE(0, 8)
    local.writeUInt16LE(time, 10)
    local.writeUInt16LE(date, 12)
    local.writeUInt32LE(crc, 14)
    local.writeUInt32LE(data.length, 18)
    local.writeUInt32LE(data.length, 22)
    local.writeUInt16LE(name.length, 26)
    local.writeUInt16LE(0, 28)
    chunks.push(local, name, data)

    const directory = Buffer.alloc(46)
    directory.writeUInt32LE(0x02014b50, 0)
    directory.writeUInt16LE(20, 4)
    directory.writeUInt16LE(20, 6)
    directory.writeUInt16LE(0x0800, 8)
    directory.writeUInt16LE(0, 10)
    directory.writeUInt16LE(time, 12)
    directory.writeUInt16LE(date, 14)
    directory.writeUInt32LE(crc, 16)
    directory.writeUInt32LE(data.length, 20)
    directory.writeUInt32LE(data.length, 24)
    directory.writeUInt16LE(name.length, 28)
    directory.writeUInt16LE(0, 30)
    directory.writeUInt16LE(0, 32)
    directory.writeUInt16LE(0, 34)
    directory.writeUInt16LE(0, 36)
    directory.writeUInt32LE(0, 38)
    directory.writeUInt32LE(offset, 42)
    central.push(directory, name)
    offset += local.length + name.length + data.length
  }

  const centralBuffer = Buffer.concat(central)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(0, 4)
  end.writeUInt16LE(0, 6)
  end.writeUInt16LE(entries.length, 8)
  end.writeUInt16LE(entries.length, 10)
  end.writeUInt32LE(centralBuffer.length, 12)
  end.writeUInt32LE(offset, 16)
  end.writeUInt16LE(0, 20)

  return Buffer.concat([...chunks, centralBuffer, end])
}

function dosStamp(date) {
  const time = (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2)
  const stamp = ((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate()
  return { time, date: stamp }
}

function escapeXml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

function maxRow(sheet) {
  let max = 0
  for (const ref of Object.keys(sheet.cells)) {
    const row = Number(/[1-9]\d{0,3}$/.exec(ref)?.[0] ?? 0)
    max = Math.max(max, row)
  }
  return Math.max(max, Math.min(sheet.rows, 30))
}

function maxCol(sheet) {
  let max = 0
  for (const ref of Object.keys(sheet.cells)) {
    const letters = /^([A-Z]+)/.exec(ref)?.[1] ?? 'A'
    let value = 0
    for (const ch of letters) value = value * 26 + (ch.charCodeAt(0) - 64)
    max = Math.max(max, value)
  }
  return Math.max(max, Math.min(sheet.columns, 6))
}
