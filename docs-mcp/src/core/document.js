/**
 * .docx 文档模型与编辑操作。
 *
 * 保真原则:所有修改都表达成「对 document.xml 的定点字符串手术」,只在必要时
 * 才重写某个 `<w:t>` 文本节点;结构、样式、关系、图片等一律不动。未改动的
 * ZIP 分片在写回时按原始压缩字节透传(见 lib/zip.js)。
 *
 * 文本定位:一个段落的可见文本由若干 `<w:t>` 节点拼接而成(Word 会把一句话
 * 拆成多个 run —— 拼写检查、格式变化都会导致拆分)。替换时建立**字符级映射**,
 * 因此跨 run 的匹配也能做对,并且各 run 原有的格式不会被破坏。
 *
 * 下标约定:**所有操作都针对「原始文档」的段落下标**(1 起)。编辑先累积、
 * 最后统一按偏移从后往前应用,所以一次调用里做多个操作不会互相错位。
 *
 * @module dsh-docx-tool/document
 */

import { buildZip, entryData, readZip, readEntryText, writeZip } from './zip.js'
import { decodeXmlWithMap, encodeXml, scanElements } from './xml.js'

const MAIN_PART_FALLBACK = 'word/document.xml'

/** 段落内的特殊内容(tab / 换行):在可见文本里占一个字符,但不属于任何 `<w:t>`。 */
const SPECIAL_TAGS = ['w:tab', 'w:br', 'w:cr']

/**
 * 解析主文档分片名:`_rels/.rels` 里 officeDocument 关系的 Target。
 *
 * 注意:必须按 **Type 结尾** 判断,不能用子串匹配 —— Word 生成的 .rels 里
 * extended-properties / custom-properties 的 Type 同样含有 "officeDocument"
 * 这段命名空间路径(`.../officeDocument/2006/relationships/extended-properties`),
 * 而它们通常排在前头,子串匹配会把主文档分片错认成 docProps/app.xml。
 */
function resolveMainPart(archive) {
  const rels = readEntryText(archive, '_rels/.rels')
  if (rels !== undefined) {
    for (const m of rels.matchAll(/<Relationship\b[^>]*\/?>/g)) {
      const type = /\bType="([^"]*)"/.exec(m[0])
      if (type === null || !/\/officeDocument$/.test(type[1])) continue
      const target = /\bTarget="([^"]+)"/.exec(m[0])
      if (target !== null) return target[1].replace(/^\/+/, '')
    }
  }
  if (archive.byName.has(MAIN_PART_FALLBACK)) return MAIN_PART_FALLBACK
  throw new Error('不是有效的 .docx:找不到主文档分片(word/document.xml)')
}

/**
 * 把一个 `<w:t>` 节点重写为新文本,按需补 `xml:space="preserve"`。
 * 这一环很实际:文本若以空格开头或结尾,不声明 preserve 会被 Word 吃掉。
 */
function rewriteTextNode(xml, node, newText) {
  const tag = xml.slice(node.start, node.startTagEnd + 1)
  const attrs = tag.slice('<w:t'.length, -1).replace(/\s*xml:space\s*=\s*("[^"]*"|'[^']*')/g, '')
  const preserve = /^\s|\s$/.test(newText) ? ' xml:space="preserve"' : ''
  return `<w:t${attrs}${preserve}>${encodeXml(newText)}</w:t>`
}

/** 把编辑按偏移从后往前应用,避免前面的改动影响后面的偏移。 */
function applyEdits(xml, edits) {
  return [...edits]
    .sort((a, b) => b.start - a.start)
    .reduce((acc, e) => acc.slice(0, e.start) + e.replacement + acc.slice(e.end), xml)
}

/** 在解码映射里,给定原始偏移,返回它落在第几个解码字符上。 */
function charIndexAt(decoded, rawOffset) {
  const { offsets } = decoded
  for (let i = 0; i < offsets.length - 1; i++) {
    if (rawOffset < offsets[i + 1]) return i
  }
  return decoded.text.length
}

/** 找出包含指定偏移的最内层 `<w:tc>`(用于判断段落是否在表格里)。 */
function enclosingCell(offset, cells) {
  let best
  for (const cell of cells) {
    if (cell.start <= offset && offset < cell.end) {
      if (best === undefined || (cell.end - cell.start) < (best.end - best.start)) best = cell
    }
  }
  return best
}

/** 解析一个段落:样式、可见文本,以及「文本字符 → 原始偏移」的映射。 */
function buildParagraph(xml, element, index, inTable) {
  const styleMatch = /<w:pStyle\b[^>]*w:val="([^"]*)"/.exec(xml.slice(element.innerStart, element.innerEnd))

  const events = []
  for (const node of scanElements(xml, 'w:t', element.innerStart, element.innerEnd)) {
    events.push({ kind: 't', at: node.start, node })
  }
  for (const name of SPECIAL_TAGS) {
    for (const node of scanElements(xml, name, element.innerStart, element.innerEnd)) {
      events.push({ kind: 'special', at: node.start, node, name })
    }
  }
  events.sort((a, b) => a.at - b.at)

  let text = ''
  const charMap = []       // 与 text 逐字符对应;特殊字符为 null
  const segments = []      // 参与编辑的 <w:t> 节点,顺序与 seg 下标一致

  for (const ev of events) {
    if (ev.kind === 't') {
      const seg = segments.length
      segments.push(ev.node)
      const raw = xml.slice(ev.node.innerStart, ev.node.innerEnd)
      const { text: decoded, offsets } = decodeXmlWithMap(raw)
      for (let i = 0; i < decoded.length; i++) {
        text += decoded[i]
        charMap.push({ seg, rawStart: ev.node.innerStart + offsets[i], rawEnd: ev.node.innerStart + offsets[i + 1] })
      }
    } else {
      text += ev.name === 'w:tab' ? '\t' : '\n'
      charMap.push(null)
    }
  }

  return {
    index,
    start: element.start,
    end: element.end,
    selfClosing: element.selfClosing,
    innerStart: element.innerStart,
    innerEnd: element.innerEnd,
    style: styleMatch === null ? '' : styleMatch[1],
    inTable,
    text,
    charMap,
    segments,
  }
}

export class DocxDocument {
  /** @param {Buffer} buffer 完整 .docx 字节 */
  constructor(buffer) {
    this.archive = readZip(buffer)
    this.mainPart = resolveMainPart(this.archive)
    const entry = this.archive.byName.get(this.mainPart)
    if (entry === undefined) throw new Error(`缺少主文档分片: ${this.mainPart}`)
    this.xml = entryData(entry).toString('utf8')
    /** document.xml 的待应用编辑 */
    this.documentEdits = []
    /** 其它分片的整体替换 */
    this.partReplacements = new Map()
    this._paragraphs = null
    this.opCount = 0
  }

  /** 正文段落(含表格单元格内的),按文档顺序,下标 1 起。 */
  paragraphs() {
    if (this._paragraphs !== null) return this._paragraphs
    const cells = scanElements(this.xml, 'w:tc')
    this._paragraphs = scanElements(this.xml, 'w:p')
      .map((el, i) => buildParagraph(this.xml, el, i + 1, enclosingCell(el.start, cells) !== undefined))
    return this._paragraphs
  }

  /** 取段落;越界时给出明确错误(含总段数,便于模型自我纠正)。 */
  _para(index) {
    const list = this.paragraphs()
    if (!Number.isInteger(index) || index < 1 || index > list.length) {
      throw new Error(`段落下标越界: ${index}(共 ${list.length} 段,下标从 1 开始)`)
    }
    return list[index - 1]
  }

  _edit(start, end, replacement) {
    this.documentEdits.push({ start, end, replacement })
  }

  /**
   * 跨 run 的文本替换。只在段落内部匹配,不跨段落。
   *
   * 同一段落内可能有多个匹配落在同一个 `<w:t>` 节点上,所以这里按「节点」累积
   * 待改区间,每个节点最后只重写一次 —— 否则后写的编辑会覆盖先写的。
   *
   * @returns {number} 替换次数
   */
  replaceText(find, replace, all = false) {
    if (find.length === 0) throw new Error('find 不能为空')
    let count = 0

    for (const p of this.paragraphs()) {
      if (p.text.length === 0) continue

      const matches = []
      let from = 0
      for (;;) {
        const at = p.text.indexOf(find, from)
        if (at < 0) break
        matches.push(at)
        from = at + find.length
        if (!all) break
      }
      if (matches.length === 0) continue

      // node.start → { node, decoded, ranges: [{lo, hi, insert}] }
      const pending = new Map()

      for (const at of matches) {
        const covered = p.charMap.slice(at, at + find.length)
        if (covered.some((c) => c === null)) {
          throw new Error(
            `第 ${p.index} 段的匹配范围跨越了制表符或换行,无法做 run 级替换;`
            + '请改用 replace_paragraph 整段替换。',
          )
        }
        const firstSeg = covered[0].seg

        for (const seg of new Set(covered.map((c) => c.seg))) {
          const node = p.segments[seg]
          let slot = pending.get(node.start)
          if (slot === undefined) {
            slot = { node, decoded: decodeXmlWithMap(this.xml.slice(node.innerStart, node.innerEnd)), ranges: [] }
            pending.set(node.start, slot)
          }
          const mine = covered.filter((c) => c.seg === seg)
          const lo = charIndexAt(slot.decoded, mine[0].rawStart - node.innerStart)
          const hi = charIndexAt(slot.decoded, mine[mine.length - 1].rawEnd - node.innerStart)
          // 替换文本只插进「匹配起点所在的 run」,其余 run 只做删除,以保留各自格式
          slot.ranges.push({ lo, hi, insert: seg === firstSeg ? replace : '' })
        }
        count++
      }

      for (const { node, decoded, ranges } of pending.values()) {
        const next = [...ranges]
          .sort((a, b) => b.lo - a.lo)
          .reduce((acc, r) => acc.slice(0, r.lo) + r.insert + acc.slice(r.hi), decoded.text)
        this._edit(node.start, node.end, rewriteTextNode(this.xml, node, next))
      }
    }

    if (count === 0) throw new Error(`文档中找不到要替换的内容: ${JSON.stringify(find)}`)
    this.opCount++
    return count
  }

  /** 用新文本替换整段(保留该段首个 run 的格式)。 */
  replaceParagraph(index, text) {
    const p = this._para(index)
    if (p.selfClosing || p.segments.length === 0) {
      // 空段落:补一个最小 run 进去
      const preserve = /^\s|\s$/.test(text) ? ' xml:space="preserve"' : ''
      this._edit(p.innerStart, p.innerEnd, `<w:r><w:t${preserve}>${encodeXml(text)}</w:t></w:r>`)
    } else {
      this._edit(p.segments[0].start, p.segments[0].end, rewriteTextNode(this.xml, p.segments[0], text))
      for (let i = 1; i < p.segments.length; i++) {
        const node = p.segments[i]
        this._edit(node.start, node.end, rewriteTextNode(this.xml, node, ''))
      }
    }
    this.opCount++
  }

  /** 在指定段落之后插入新段落(index 为 0 表示插到正文最前)。 */
  insertParagraphAfter(index, text, style) {
    const list = this.paragraphs()
    const pPr = style === undefined || style === '' ? '' : `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>`
    const preserve = /^\s|\s$/.test(text) ? ' xml:space="preserve"' : ''
    const para = `<w:p>${pPr}<w:r><w:t${preserve}>${encodeXml(text)}</w:t></w:r></w:p>`

    let at
    if (index === 0) {
      at = list.length > 0 ? list[0].start : this.xml.indexOf('<w:body>') + '<w:body>'.length
    } else {
      at = this._para(index).end
    }
    this._edit(at, at, para)
    this.opCount++
  }

  /** 删除整段。表格单元格内改为替换成空段落 —— 单元格必须至少留一个段落。 */
  deleteParagraph(index) {
    const p = this._para(index)
    this._edit(p.start, p.end, p.inTable ? '<w:p/>' : '')
    this.opCount++
  }

  /** 修改 docProps/core.xml 里的元数据。 */
  setMetadata(fields) {
    const entry = this.archive.byName.get('docProps/core.xml')
    let xml = entry === undefined
      ? '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
        + '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties"'
        + ' xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/"'
        + ' xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">'
        + '</cp:coreProperties>'
      : entryData(entry).toString('utf8')

    const mapping = {
      title: 'dc:title',
      subject: 'dc:subject',
      creator: 'dc:creator',
      keywords: 'cp:keywords',
      description: 'dc:description',
      lastModifiedBy: 'cp:lastModifiedBy',
    }

    for (const [field, tag] of Object.entries(mapping)) {
      const value = fields[field]
      if (value === undefined) continue
      const re = new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?</${tag}>|<${tag}\\b[^>]*/>`)
      const node = `<${tag}>${encodeXml(value)}</${tag}>`
      xml = re.test(xml)
        ? xml.replace(re, node)
        : xml.replace('</cp:coreProperties>', `${node}</cp:coreProperties>`)
    }

    const stamp = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z')
    const modified = `<dcterms:modified xsi:type="dcterms:W3CDTF">${stamp}</dcterms:modified>`
    const reMod = /<dcterms:modified\b[^>]*>[\s\S]*?<\/dcterms:modified>/
    xml = reMod.test(xml)
      ? xml.replace(reMod, modified)
      : xml.replace('</cp:coreProperties>', `${modified}</cp:coreProperties>`)

    if (entry === undefined) this._ensureCorePart()
    this.partReplacements.set('docProps/core.xml', Buffer.from(xml, 'utf8'))
    this.opCount++
  }

  /** 原本没有 core.xml 时,补上内容类型声明与包级关系,否则 Word 可能不认。 */
  _ensureCorePart() {
    if (this._corePartAdded === true) return
    this._corePartAdded = true

    const contentTypes = readEntryText(this.archive, '[Content_Types].xml')
    if (contentTypes !== undefined && !contentTypes.includes('core-properties+xml')) {
      this.partReplacements.set('[Content_Types].xml', Buffer.from(contentTypes.replace(
        '</Types>',
        '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>',
      ), 'utf8'))
    }
    const rels = readEntryText(this.archive, '_rels/.rels')
    if (rels !== undefined && !rels.includes('metadata/core-properties')) {
      this.partReplacements.set('_rels/.rels', Buffer.from(rels.replace(
        '</Relationships>',
        '<Relationship Id="rIdCore" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>',
      ), 'utf8'))
    }
  }

  /** 把累积的编辑落到字节上,返回完整 .docx。 */
  toBuffer() {
    const replacements = new Map()
    const additions = new Map()
    for (const [name, data] of this.partReplacements) {
      // 原本不存在的分片必须用 additions 走「新增」路径,否则写不进去
      if (this.archive.byName.has(name)) replacements.set(name, data)
      else additions.set(name, data)
    }
    if (this.documentEdits.length > 0) {
      replacements.set(this.mainPart, Buffer.from(applyEdits(this.xml, this.documentEdits), 'utf8'))
    }
    return writeZip(this.archive.entries, replacements, additions)
  }

  /** 报告「改了哪些分片」以及**编辑后**的真实段落数(dry_run 与结果回执都用它)。 */
  summary() {
    const parts = new Set(this.partReplacements.keys())
    if (this.documentEdits.length > 0) parts.add(this.mainPart)
    const finalXml = this.documentEdits.length > 0 ? applyEdits(this.xml, this.documentEdits) : this.xml
    return {
      documentEdits: this.documentEdits.length,
      touchedParts: [...parts],
      paragraphCount: scanElements(finalXml, 'w:p').length,
    }
  }
}

/** 建立最小可用的 .docx(OXML 包),供 docx_create 使用。 */
export function createDocument({ title, paragraphs }) {
  const now = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z')
  const body = paragraphs
    .map((p) => {
      const text = typeof p === 'string' ? p : p.text
      const style = typeof p === 'string' ? undefined : p.style
      const pPr = style === undefined || style === '' ? '' : `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>`
      const preserve = /^\s|\s$/.test(text) ? ' xml:space="preserve"' : ''
      return `<w:p>${pPr}<w:r><w:t${preserve}>${encodeXml(text)}</w:t></w:r></w:p>`
    })
    .join('')

  return buildZip([
    {
      name: '[Content_Types].xml',
      data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
        + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
        + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
        + '<Default Extension="xml" ContentType="application/xml"/>'
        + '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>'
        + '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>'
        + '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>'
        + '<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>',
    },
    {
      name: '_rels/.rels',
      data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
        + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
        + '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>'
        + '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>'
        + '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>'
        + '</Relationships>',
    },
    {
      name: 'word/_rels/document.xml.rels',
      data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
        + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
        + '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>'
        + '</Relationships>',
    },
    {
      name: 'word/styles.xml',
      data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
        + '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
        + '<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="宋体"/><w:sz w:val="22"/></w:rPr></w:rPrDefault>'
        + '<w:pPrDefault><w:pPr><w:spacing w:after="160" w:line="259" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>'
        + '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>'
        + '<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/>'
        + '<w:pPr><w:keepNext/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:sz w:val="32"/></w:rPr></w:style>'
        + '<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/>'
        + '<w:pPr><w:keepNext/><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/><w:sz w:val="26"/></w:rPr></w:style>'
        + '<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/>'
        + '<w:rPr><w:b/><w:sz w:val="52"/></w:rPr></w:style></w:styles>',
    },
    {
      name: 'word/document.xml',
      data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
        + '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'
        + body
        + '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr>'
        + '</w:body></w:document>',
    },
    {
      name: 'docProps/core.xml',
      data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
        + '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties"'
        + ' xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/"'
        + ' xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">'
        + `<dc:title>${encodeXml(title ?? '')}</dc:title><dc:creator>DSH</dc:creator><cp:lastModifiedBy>DSH</cp:lastModifiedBy>`
        + `<dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created>`
        + `<dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified></cp:coreProperties>`,
    },
    {
      name: 'docProps/app.xml',
      data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
        + '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties">'
        + '<Application>DSH dsh-docx-tool</Application></Properties>',
    },
  ])
}
