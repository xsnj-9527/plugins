/**
 * Extra OOXML parts for the xlsx writer: cell comments (comments + legacy VML so Excel
 * shows the note marker and hover text) and native DrawingML charts that reference the
 * sheet ranges (bar / line / pie).
 */
import { columnName, parseRef } from './model.js'

const NS_MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
const NS_R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const AUTHOR = 'dsh-sheets'

export function escapeXml(value) {
  return String(value ?? '')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

const quoteSheet = (name) => `'${String(name).replaceAll("'", "''")}'`
const absolute = (col, row) => `$${columnName(col)}$${row + 1}`

/* ── comments ───────────────────────────────────────────────────────────── */

export function sheetComments(sheet) {
  const list = []
  for (const [ref, cell] of Object.entries(sheet.cells ?? {})) {
    if (!cell?.note) continue
    const spot = parseRef(ref)
    if (spot) list.push({ ref, row: spot.row, col: spot.col, text: String(cell.note) })
  }
  return list.sort((a, b) => a.row - b.row || a.col - b.col)
}

export function commentsXml(comments) {
  const items = comments
    .map(
      (item) =>
        `<comment ref="${item.ref}" authorId="0"><text><r><rPr><sz val="9"/><color indexed="81"/><rFont val="Tahoma"/><family val="2"/></rPr><t xml:space="preserve">${escapeXml(item.text)}</t></r></text></comment>`,
    )
    .join('')
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><comments xmlns="${NS_MAIN}"><authors><author>${AUTHOR}</author></authors><commentList>${items}</commentList></comments>`
}

/** Legacy VML drawing: one hidden note shape per comment (this is what Excel actually uses to display them). */
export function vmlXml(comments, sheetIndex) {
  const idBase = (sheetIndex + 1) * 1024
  const shapes = comments
    .map((item, index) => {
      const lines = Math.max(2, Math.min(12, Math.ceil(item.text.length / 16) + (item.text.match(/\n/g)?.length ?? 0)))
      return (
        `<v:shape id="_x0000_s${idBase + index + 1}" type="#_x0000_t202" style="position:absolute;margin-left:80pt;margin-top:${2 + index}pt;width:150pt;height:${lines * 13 + 8}pt;z-index:${index + 1};visibility:hidden" fillcolor="#ffffe1" o:insetmode="auto">` +
        `<v:fill color2="#ffffe1"/><v:shadow on="t" color="black" obscured="t"/><v:path o:connecttype="none"/>` +
        `<v:textbox style="mso-direction-alt:auto"><div style="text-align:left"></div></v:textbox>` +
        `<x:ClientData ObjectType="Note"><x:MoveWithCells/><x:SizeWithCells/>` +
        `<x:Anchor>${item.col + 1}, 15, ${Math.max(0, item.row - 1)}, 10, ${item.col + 4}, 15, ${item.row + lines}, 4</x:Anchor>` +
        `<x:AutoFill>False</x:AutoFill><x:Row>${item.row}</x:Row><x:Column>${item.col}</x:Column></x:ClientData></v:shape>`
      )
    })
    .join('')
  return (
    `<xml xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel">` +
    `<o:shapelayout v:ext="edit"><o:idmap v:ext="edit" data="${sheetIndex + 1}"/></o:shapelayout>` +
    `<v:shapetype id="_x0000_t202" coordsize="21600,21600" o:spt="202" path="m,l,21600r21600,l21600,xe"><v:stroke joinstyle="miter"/><v:path gradientshapeok="t" o:connecttype="rect"/></v:shapetype>` +
    shapes +
    `</xml>`
  )
}

/* ── charts ─────────────────────────────────────────────────────────────── */

/** header row = series names, first column = category labels, remaining columns = series (same model as the panel). */
export function chartModel(sheet, values, chart) {
  const [from, to] = String(chart.range).split(':')
  const first = parseRef(from)
  const last = parseRef(to)
  if (!first || !last || last.row <= first.row || last.col <= first.col) return null
  const valueAt = (col, row) => values[`${columnName(col)}${row + 1}`]
  const categories = []
  for (let row = first.row + 1; row <= last.row; row += 1) categories.push(String(valueAt(first.col, row) ?? ''))
  const series = []
  for (let col = first.col + 1; col <= last.col; col += 1) {
    const data = []
    for (let row = first.row + 1; row <= last.row; row += 1) {
      const n = Number(valueAt(col, row))
      data.push(Number.isFinite(n) && String(valueAt(col, row)).trim() !== '' ? n : null)
    }
    series.push({
      name: String(valueAt(col, first.row) ?? `系列${series.length + 1}`),
      nameRef: `${quoteSheet(sheet.name)}!${absolute(col, first.row)}`,
      catRef: `${quoteSheet(sheet.name)}!${absolute(first.col, first.row + 1)}:${absolute(first.col, last.row)}`,
      valRef: `${quoteSheet(sheet.name)}!${absolute(col, first.row + 1)}:${absolute(col, last.row)}`,
      data,
    })
  }
  return { categories, series: chart.type === 'pie' ? series.slice(0, 1) : series }
}

const PALETTE = ['2563EB', '16A34A', 'D97706', 'DC2626', '7C3AED', '0D9488', 'DB2777', '4B5563']
const solid = (hex) => `<c:spPr><a:solidFill><a:srgbClr val="${hex}"/></a:solidFill></c:spPr>`

function serXml(type, series, index, categories) {
  const strCache = (items) => `<c:strCache><c:ptCount val="${items.length}"/>${items.map((item, i) => `<c:pt idx="${i}"><c:v>${escapeXml(item)}</c:v></c:pt>`).join('')}</c:strCache>`
  const numCache = (items) =>
    `<c:numCache><c:formatCode>General</c:formatCode><c:ptCount val="${items.length}"/>${items.map((item, i) => (item === null ? '' : `<c:pt idx="${i}"><c:v>${item}</c:v></c:pt>`)).join('')}</c:numCache>`
  let look = ''
  if (type === 'pie') {
    look = categories.map((_, i) => `<c:dPt><c:idx val="${i}"/><c:bubble3D val="0"/>${solid(PALETTE[i % PALETTE.length])}</c:dPt>`).join('')
  } else if (type === 'line') {
    look = `<c:spPr><a:ln w="28575" cap="rnd"><a:solidFill><a:srgbClr val="${PALETTE[index % PALETTE.length]}"/></a:solidFill><a:round/></a:ln></c:spPr><c:marker><c:symbol val="circle"/><c:size val="5"/></c:marker>`
  } else {
    look = solid(PALETTE[index % PALETTE.length])
  }
  const smooth = type === 'line' ? '<c:smooth val="0"/>' : ''
  return (
    `<c:ser><c:idx val="${index}"/><c:order val="${index}"/>` +
    `<c:tx><c:strRef><c:f>${escapeXml(series.nameRef)}</c:f>${strCache([series.name])}</c:strRef></c:tx>` +
    look +
    `<c:cat><c:strRef><c:f>${escapeXml(series.catRef)}</c:f>${strCache(categories)}</c:strRef></c:cat>` +
    `<c:val><c:numRef><c:f>${escapeXml(series.valRef)}</c:f>${numCache(series.data)}</c:numRef></c:val>` +
    smooth +
    `</c:ser>`
  )
}

export function chartXml(chart, model) {
  const type = chart.type
  const sers = model.series.map((series, index) => serXml(type, series, index, model.categories)).join('')
  let plot
  if (type === 'pie') {
    plot = `<c:pieChart><c:varyColors val="1"/>${sers}<c:dLbls><c:showLegendKey val="0"/><c:showVal val="0"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="1"/><c:showBubbleSize val="0"/><c:showLeaderLines val="1"/></c:dLbls><c:firstSliceAng val="0"/></c:pieChart>`
  } else {
    const body =
      type === 'line'
        ? `<c:lineChart><c:grouping val="standard"/><c:varyColors val="0"/>${sers}<c:marker val="1"/><c:axId val="111111111"/><c:axId val="222222222"/></c:lineChart>`
        : `<c:barChart><c:barDir val="col"/><c:grouping val="clustered"/><c:varyColors val="0"/>${sers}<c:gapWidth val="80"/><c:axId val="111111111"/><c:axId val="222222222"/></c:barChart>`
    plot =
      body +
      `<c:catAx><c:axId val="111111111"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="b"/><c:numFmt formatCode="General" sourceLinked="0"/><c:majorTickMark val="out"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:crossAx val="222222222"/><c:crosses val="autoZero"/><c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/><c:noMultiLvlLbl val="0"/></c:catAx>` +
      `<c:valAx><c:axId val="222222222"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="l"/><c:majorGridlines/><c:numFmt formatCode="General" sourceLinked="1"/><c:majorTickMark val="out"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:crossAx val="111111111"/><c:crosses val="autoZero"/><c:crossBetween val="between"/></c:valAx>`
  }
  const title = chart.title
    ? `<c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="1200" b="1"/></a:pPr><a:r><a:rPr lang="zh-CN" sz="1200" b="1"/><a:t>${escapeXml(chart.title)}</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/></c:title><c:autoTitleDeleted val="0"/>`
    : `<c:autoTitleDeleted val="1"/>`
  const legend = type === 'pie' || model.series.length > 1 ? `<c:legend><c:legendPos val="r"/><c:overlay val="0"/></c:legend>` : ''
  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="${NS_R}">` +
    `<c:roundedCorners val="0"/><c:chart>${title}<c:plotArea><c:layout/>${plot}</c:plotArea>${legend}<c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart></c:chartSpace>`
  )
}

/** Charts are placed to the right of the data, stacked every 16 rows. */
export function drawingXml(placed, firstFreeCol) {
  const anchors = placed
    .map((item, index) => {
      const row = index * 17
      return (
        `<xdr:twoCellAnchor><xdr:from><xdr:col>${firstFreeCol}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${row}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from>` +
        `<xdr:to><xdr:col>${firstFreeCol + 8}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${row + 16}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to>` +
        `<xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="${index + 2}" name="${escapeXml(item.chart.title || `图表 ${index + 1}`)}"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr>` +
        `<xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm>` +
        `<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" r:id="rId${index + 1}"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor>`
      )
    })
    .join('')
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="${NS_R}">${anchors}</xdr:wsDr>`
}

export function relsXml(items) {
  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    items.map((item) => `<Relationship Id="${item.id}" Type="${NS_R}/${item.type}" Target="${item.target}"/>`).join('') +
    `</Relationships>`
  )
}
