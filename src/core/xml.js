/**
 * 轻量 XML 扫描与实体编解码。
 *
 * 刻意不做完整 DOM 解析:目标是**定点手术** —— 只在确有必要的地方改动字节,
 * 其余原样保留。所以这里只提供「定位元素边界」和「实体解码时可回溯到原始偏移」
 * 两件事,由上层(lib/document.js)决定改哪里。
 * @module dsh-docx-tool/xml
 */

/** 找 `<` 开头标签的 `>` 结束位置(跳过引号内的 `>`)。 */
function findTagEnd(xml, from) {
  let quote = 0
  for (let i = from; i < xml.length; i++) {
    const c = xml[i]
    if (quote !== 0) {
      if (c === quote) quote = 0
    } else if (c === '"' || c === "'") {
      quote = c
    } else if (c === '>') {
      return i
    }
  }
  return -1
}

/** 判断某个名字出现的下一个字符是否合法(避免把 `w:p` 匹配到 `w:pPr` / `w:pStyle`)。 */
function isNameBoundary(ch) {
  return ch === '>' || ch === '/' || ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r' || ch === undefined
}

/**
 * 找下一个**真正**的结束标签位置。
 *
 * 这一步不能省:`indexOf('</w:p')` 会命中 `</w:pPr>`、`</w:pStyle>` 之类的前缀,
 * 从而把 `</w:pPr>` 当成段落的结束 —— 段落边界会整体错位。
 */
function indexOfCloseTag(xml, name, from) {
  const close = `</${name}`
  let i = from
  for (;;) {
    const at = xml.indexOf(close, i)
    if (at < 0) return -1
    // 结束标签没有属性,名字后面必须是 `>`(或空白)
    if (isNameBoundary(xml[at + close.length])) return at
    i = at + close.length
  }
}

/**
 * 扫描某个限定名(如 `w:p`)的全部元素,支持同名嵌套(例如表格套表格)。
 * @param {string} xml
 * @param {string} name 限定名,如 `w:p`
 * @param {number} [from] 起始偏移
 * @param {number} [to] 结束偏移
 * @returns {{start:number,end:number,innerStart:number,innerEnd:number,selfClosing:boolean,startTagEnd:number}[]}
 */
export function scanElements(xml, name, from = 0, to = xml.length) {
  const out = []
  const open = `<${name}`
  const close = `</${name}`
  let i = from

  while (i < to) {
    const s = xml.indexOf(open, i)
    if (s < 0 || s >= to) break
    if (!isNameBoundary(xml[s + open.length])) {
      i = s + open.length
      continue
    }
    const tagEnd = findTagEnd(xml, s)
    if (tagEnd < 0) break

    if (xml[tagEnd - 1] === '/') {
      out.push({ start: s, end: tagEnd + 1, innerStart: tagEnd + 1, innerEnd: tagEnd + 1, selfClosing: true, startTagEnd: tagEnd })
      i = tagEnd + 1
      continue
    }

    // 统计同名嵌套深度,找到配对的结束标签
    let depth = 1
    let cursor = tagEnd + 1
    let closeStart = -1
    while (cursor < to) {
      const nextOpen = xml.indexOf(open, cursor)
      const nextClose = indexOfCloseTag(xml, name, cursor)
      if (nextClose < 0) break
      if (nextOpen >= 0 && nextOpen < nextClose) {
        if (isNameBoundary(xml[nextOpen + open.length])) {
          const te = findTagEnd(xml, nextOpen)
          if (te < 0) break
          if (xml[te - 1] !== '/') depth++
          cursor = te + 1
          continue
        }
        cursor = nextOpen + open.length
        continue
      }
      if (depth === 1) { closeStart = nextClose; break }
      depth--
      cursor = nextClose + close.length
    }

    if (closeStart < 0) { i = tagEnd + 1; continue }
    const closeEnd = xml.indexOf('>', closeStart)
    if (closeEnd < 0) break
    out.push({ start: s, end: closeEnd + 1, innerStart: tagEnd + 1, innerEnd: closeStart, selfClosing: false, startTagEnd: tagEnd })
    i = closeEnd + 1
  }

  return out
}

/** 取元素起始标签上某个属性的值(支持单双引号),没有则返回 undefined。 */
export function getAttr(xml, element, name) {
  const tag = xml.slice(element.start, element.startTagEnd)
  const m = new RegExp(`\\s${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*=\\s*("([^"]*)"|'([^']*)')`).exec(tag)
  if (m === null) return undefined
  return m[2] !== undefined ? m[2] : m[3]
}

const NAMED_ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }

/**
 * 解码 XML 实体,并保留「每个解码字符对应原文哪个偏移」的映射。
 *
 * 这个映射是定点替换的关键:算出要改的字符区间后,能精确落到原始字节上,
 * 不会误伤相邻内容。
 *
 * @param {string} raw 原始(未解码)文本
 * @returns {{text: string, offsets: number[]}} offsets[i] 是第 i 个解码字符在 raw 中的起始偏移,长度为 text.length + 1
 */
export function decodeXmlWithMap(raw) {
  const chars = []
  const offsets = []
  let i = 0

  while (i < raw.length) {
    const amp = raw.indexOf('&', i)
    if (amp < 0) {
      for (let k = i; k < raw.length; k++) { chars.push(raw[k]); offsets.push(k) }
      break
    }
    for (let k = i; k < amp; k++) { chars.push(raw[k]); offsets.push(k) }

    const semi = raw.indexOf(';', amp + 1)
    // 实体最长 `&#x10FFFF;`,超过这个长度就不像是实体,按字面量处理
    if (semi < 0 || semi - amp > 12) {
      chars.push('&'); offsets.push(amp); i = amp + 1; continue
    }

    const body = raw.slice(amp + 1, semi)
    let decoded
    if (body.startsWith('#x') || body.startsWith('#X')) {
      const code = Number.parseInt(body.slice(2), 16)
      decoded = Number.isFinite(code) ? String.fromCodePoint(code) : undefined
    } else if (body.startsWith('#')) {
      const code = Number.parseInt(body.slice(1), 10)
      decoded = Number.isFinite(code) ? String.fromCodePoint(code) : undefined
    } else if (Object.hasOwn(NAMED_ENTITIES, body)) {
      decoded = NAMED_ENTITIES[body]
    }

    if (decoded === undefined) {
      chars.push('&'); offsets.push(amp); i = amp + 1; continue
    }
    chars.push(decoded)
    offsets.push(amp)
    i = semi + 1
  }

  offsets.push(raw.length)
  return { text: chars.join(''), offsets }
}

/** 编码为 XML 文本内容。 */
export function encodeXml(text) {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
}
