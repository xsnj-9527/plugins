/**
 * Spreadsheet formula engine: Excel-style syntax (arithmetic, comparison, &,
 * %, strings, booleans, cell/range/cross-sheet references) and ~100 functions
 * with Excel-compatible names, so formulas survive the .xlsx export. Anything
 * unsupported yields a visible Excel-style error (#NAME?, #VALUE!, …) instead
 * of a silently wrong number.
 */
export class FormulaError extends Error {
  constructor(code) {
    super(code)
    this.name = 'FormulaError'
    this.formulaError = code
  }
}

const fail = (code) => {
  throw new FormulaError(code)
}

const MAX_RANGE_CELLS = 20000

// ───────────────────────── tokenizer ─────────────────────────

const REF = String.raw`\$?[A-Za-z]{1,2}\$?[1-9]\d{0,3}`
const RE_QUOTED_REF = new RegExp(String.raw`^'([^']+)'!(${REF})`)
const RE_SHEET_REF = new RegExp(String.raw`^([^\s'!+\-*/^&=<>(),:"%]+)!(${REF})`)
const RE_REF = new RegExp(String.raw`^${REF}(?![A-Za-z0-9_.(])`)

function tokenize(source) {
  const text = String(source)
  const tokens = []
  let index = 0
  while (index < text.length) {
    const rest = text.slice(index)
    let match
    if ((match = /^\s+/.exec(rest))) {
      index += match[0].length
      continue
    }
    if ((match = RE_QUOTED_REF.exec(rest))) {
      tokens.push({ type: 'ref', value: match[2].replaceAll('$', '').toUpperCase(), sheet: match[1] })
    } else if ((match = RE_SHEET_REF.exec(rest))) {
      tokens.push({ type: 'ref', value: match[2].replaceAll('$', '').toUpperCase(), sheet: match[1] })
    } else if ((match = /^(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/.exec(rest))) {
      tokens.push({ type: 'num', value: Number(match[0]) })
    } else if ((match = /^[A-Za-z_][A-Za-z0-9_.]*(?=\s*\()/.exec(rest))) {
      tokens.push({ type: 'func', value: match[0].toUpperCase() })
    } else if ((match = RE_REF.exec(rest))) {
      tokens.push({ type: 'ref', value: match[0].replaceAll('$', '').toUpperCase() })
    } else if ((match = /^(TRUE|FALSE)(?![A-Za-z0-9_])/i.exec(rest))) {
      tokens.push({ type: 'bool', value: match[0].toUpperCase() === 'TRUE' })
    } else if ((match = /^"([^"]|"")*"/.exec(rest))) {
      tokens.push({ type: 'str', value: match[0].slice(1, -1).replaceAll('""', '"') })
    } else if ((match = /^(<>|<=|>=|[=<>])/.exec(rest))) {
      tokens.push({ type: 'cmp', value: match[0] })
    } else if ((match = /^[+\-*/^&%]/.exec(rest))) {
      tokens.push({ type: 'op', value: match[0] })
    } else if ((match = /^[(),:]/.exec(rest))) {
      const ch = match[0]
      tokens.push({ type: ch === ':' ? 'colon' : ch === ',' ? 'comma' : ch === '(' ? 'lparen' : 'rparen', value: ch })
    } else {
      fail('#ERROR!')
    }
    index += match[0].length
  }
  return tokens
}

// ───────────────────────── parser (AST) ─────────────────────────

class Parser {
  constructor(tokens) {
    this.tokens = tokens
    this.pos = 0
  }

  peek() {
    return this.tokens[this.pos]
  }

  take(type) {
    const token = this.peek()
    if (!token || (type && token.type !== type)) fail('#ERROR!')
    this.pos += 1
    return token
  }

  parse() {
    const node = this.comparison()
    if (this.pos !== this.tokens.length) fail('#ERROR!')
    return node
  }

  comparison() {
    let node = this.concat()
    while (this.peek()?.type === 'cmp') {
      const op = this.take('cmp').value
      node = { t: 'cmp', op, a: node, b: this.concat() }
    }
    return node
  }

  concat() {
    let node = this.additive()
    while (this.peek()?.type === 'op' && this.peek().value === '&') {
      this.take('op')
      node = { t: 'cat', a: node, b: this.additive() }
    }
    return node
  }

  additive() {
    let node = this.term()
    while (this.peek()?.type === 'op' && (this.peek().value === '+' || this.peek().value === '-')) {
      const op = this.take('op').value
      node = { t: 'bin', op, a: node, b: this.term() }
    }
    return node
  }

  term() {
    let node = this.power()
    while (this.peek()?.type === 'op' && (this.peek().value === '*' || this.peek().value === '/')) {
      const op = this.take('op').value
      node = { t: 'bin', op, a: node, b: this.power() }
    }
    return node
  }

  power() {
    let node = this.unary()
    while (this.peek()?.type === 'op' && this.peek().value === '^') {
      this.take('op')
      node = { t: 'bin', op: '^', a: node, b: this.unary() }
    }
    return node
  }

  unary() {
    const token = this.peek()
    if (token?.type === 'op' && (token.value === '-' || token.value === '+')) {
      this.take('op')
      const inner = this.unary()
      return token.value === '-' ? { t: 'neg', a: inner } : inner
    }
    return this.postfix()
  }

  postfix() {
    let node = this.primary()
    while (this.peek()?.type === 'op' && this.peek().value === '%') {
      this.take('op')
      node = { t: 'pct', a: node }
    }
    return node
  }

  primary() {
    const token = this.peek()
    if (!token) fail('#ERROR!')
    if (token.type === 'num') return { t: 'lit', v: this.take().value }
    if (token.type === 'str') return { t: 'lit', v: this.take().value }
    if (token.type === 'bool') return { t: 'lit', v: this.take().value }
    if (token.type === 'lparen') {
      this.take('lparen')
      const node = this.comparison()
      this.take('rparen')
      return node
    }
    if (token.type === 'func') {
      this.take('func')
      this.take('lparen')
      const args = []
      if (this.peek()?.type !== 'rparen') {
        for (;;) {
          // An empty argument (e.g. IF(A1,,2)) evaluates to blank.
          if (this.peek()?.type === 'comma' || this.peek()?.type === 'rparen') args.push({ t: 'lit', v: null })
          else args.push(this.comparison())
          if (this.peek()?.type === 'comma') {
            this.take('comma')
            continue
          }
          break
        }
      }
      this.take('rparen')
      return { t: 'call', name: token.value, args }
    }
    if (token.type === 'ref') {
      this.take('ref')
      if (this.peek()?.type === 'colon') {
        this.take('colon')
        const end = this.take('ref')
        const startSheet = token.sheet
        const endSheet = end.sheet ?? startSheet
        if (startSheet && endSheet && startSheet !== endSheet) fail('#REF!')
        return { t: 'range', a: token.value, b: end.value, sheet: startSheet ?? endSheet }
      }
      return { t: 'ref', ref: token.value, sheet: token.sheet }
    }
    return fail('#ERROR!')
  }
}

// ───────────────────────── value helpers ─────────────────────────

const isRange = (value) => value !== null && typeof value === 'object' && value.range === true

function colIndex(letters) {
  let col = 0
  for (const ch of letters) col = col * 26 + (ch.charCodeAt(0) - 64)
  return col - 1
}

function colName(index) {
  let name = ''
  let value = index + 1
  while (value > 0) {
    const rest = (value - 1) % 26
    name = String.fromCharCode(65 + rest) + name
    value = Math.floor((value - 1) / 26)
  }
  return name
}

function parseRef(ref) {
  const match = /^([A-Z]{1,2})([1-9]\d{0,3})$/.exec(ref)
  return match ? { col: colIndex(match[1]), row: Number(match[2]) - 1 } : undefined
}

/** Cell → typed scalar. Numeric strings become numbers; TRUE/FALSE become booleans; blank is null. */
function coerceCell(cell) {
  if (cell.error) fail(cell.error)
  if (cell.blank) return null
  const raw = cell.value
  if (typeof raw === 'number' || typeof raw === 'boolean') return raw
  if (raw === undefined || raw === null) return null
  const text = String(raw)
  if (text.trim() !== '' && Number.isFinite(Number(text))) return Number(text)
  if (/^(true|false)$/i.test(text)) return text.toLowerCase() === 'true'
  return text
}

function toNum(value) {
  if (value === null || value === undefined) return 0
  if (typeof value === 'number') return value
  if (typeof value === 'boolean') return value ? 1 : 0
  if (typeof value === 'string') {
    if (value.trim() === '') return 0
    const number = Number(value)
    if (Number.isFinite(number)) return number
  }
  return fail('#VALUE!')
}

function toStr(value) {
  if (value === null || value === undefined) return ''
  if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE'
  if (typeof value === 'number') return String(Math.round(value * 1e12) / 1e12)
  return String(value)
}

function toBool(value) {
  if (value === null || value === undefined) return false
  if (typeof value === 'boolean') return value
  if (typeof value === 'number') return value !== 0
  const text = String(value).trim().toUpperCase()
  if (text === 'TRUE') return true
  if (text === 'FALSE' || text === '') return false
  return fail('#VALUE!')
}

const typeRank = (value) => (typeof value === 'number' || value === null ? 0 : typeof value === 'string' ? 1 : 2)

function compare(a, b) {
  if (a === null) a = typeof b === 'string' ? '' : typeof b === 'boolean' ? false : 0
  if (b === null) b = typeof a === 'string' ? '' : typeof a === 'boolean' ? false : 0
  const ra = typeRank(a)
  const rb = typeRank(b)
  if (ra !== rb) return ra < rb ? -1 : 1
  if (typeof a === 'string') {
    const x = a.toLowerCase()
    const y = b.toLowerCase()
    return x < y ? -1 : x > y ? 1 : 0
  }
  const x = typeof a === 'boolean' ? Number(a) : a
  const y = typeof b === 'boolean' ? Number(b) : b
  return x < y ? -1 : x > y ? 1 : 0
}

// ───────────────────────── evaluator ─────────────────────────

class Evaluator {
  constructor(resolve) {
    this.resolve = resolve
  }

  scalar(value) {
    if (isRange(value)) {
      const grid = this.grid(value)
      if (grid.length === 1 && grid[0].length === 1) return coerceCell(grid[0][0])
      return fail('#VALUE!')
    }
    return value
  }

  /** 2D array of raw cell results for a range value. */
  grid(range) {
    const a = parseRef(range.a)
    const b = parseRef(range.b)
    if (!a || !b) fail('#REF!')
    const r0 = Math.min(a.row, b.row)
    const r1 = Math.max(a.row, b.row)
    const c0 = Math.min(a.col, b.col)
    const c1 = Math.max(a.col, b.col)
    if ((r1 - r0 + 1) * (c1 - c0 + 1) > MAX_RANGE_CELLS) fail('#REF!')
    const rows = []
    for (let row = r0; row <= r1; row += 1) {
      const line = []
      for (let col = c0; col <= c1; col += 1) line.push(this.resolve(`${colName(col)}${row + 1}`, range.sheet))
      rows.push(line)
    }
    return rows
  }

  /** Typed 2D matrix; errors in cells are kept as { error } so COUNT & friends can skip them. */
  matrix(range) {
    return this.grid(range).map((line) => line.map((cell) => (cell.error ? { error: cell.error } : coerceCell(cell))))
  }

  eval(node) {
    switch (node.t) {
      case 'lit':
        return node.v
      case 'ref':
        return coerceCell(this.resolve(node.ref, node.sheet))
      case 'range':
        return { range: true, a: node.a, b: node.b, sheet: node.sheet }
      case 'neg':
        return -toNum(this.scalar(this.eval(node.a)))
      case 'pct':
        return toNum(this.scalar(this.eval(node.a))) / 100
      case 'cat':
        return toStr(this.scalar(this.eval(node.a))) + toStr(this.scalar(this.eval(node.b)))
      case 'bin': {
        const left = toNum(this.scalar(this.eval(node.a)))
        const right = toNum(this.scalar(this.eval(node.b)))
        if (node.op === '+') return left + right
        if (node.op === '-') return left - right
        if (node.op === '*') return left * right
        if (node.op === '/') return right === 0 ? fail('#DIV/0!') : left / right
        const out = Math.pow(left, right)
        return Number.isFinite(out) ? out : fail('#NUM!')
      }
      case 'cmp': {
        const order = compare(this.scalar(this.eval(node.a)), this.scalar(this.eval(node.b)))
        switch (node.op) {
          case '=': return order === 0
          case '<>': return order !== 0
          case '<': return order < 0
          case '>': return order > 0
          case '<=': return order <= 0
          default: return order >= 0
        }
      }
      case 'call': {
        const def = FUNCTIONS[node.name]
        if (!def) return fail('#NAME?')
        if (def.lazy) return def.fn(node.args, this)
        return def(...node.args.map((arg) => this.eval(arg)), this)
      }
      default:
        return fail('#ERROR!')
    }
  }

  /** Flatten args into typed values. Ranges contribute only non-blank cells; direct args are coerced. */
  values(args, { numbersOnly = true, skipErrors = false } = {}) {
    const out = []
    for (const arg of args) {
      if (isRange(arg)) {
        for (const line of this.matrix(arg)) {
          for (const item of line) {
            if (item !== null && typeof item === 'object') {
              if (skipErrors) continue
              fail(item.error)
            }
            if (item === null) continue
            if (numbersOnly) {
              if (typeof item === 'number') out.push(item)
            } else out.push(item)
          }
        }
      } else if (numbersOnly) {
        if (typeof arg === 'number') out.push(arg)
        else if (typeof arg === 'boolean') out.push(arg ? 1 : 0)
        else if (typeof arg === 'string' && arg.trim() !== '' && Number.isFinite(Number(arg))) out.push(Number(arg))
      } else if (arg !== null) out.push(arg)
    }
    return out
  }
}

// ───────────────────────── criteria (SUMIF & co) ─────────────────────────

function criteriaMatcher(criteria) {
  let op = '='
  let target = criteria
  if (typeof criteria === 'string') {
    const match = /^(<>|<=|>=|=|<|>)?(.*)$/s.exec(criteria)
    op = match[1] ?? '='
    const rest = match[2]
    target = rest.trim() !== '' && Number.isFinite(Number(rest)) ? Number(rest) : /^(true|false)$/i.test(rest) ? rest.toLowerCase() === 'true' : rest
  }
  const wildcard = typeof target === 'string' && /[*?]/.test(target)
  const pattern = wildcard
    ? new RegExp(`^${target.replace(/[.+^${}()|[\]\\]/g, '\\$&').replaceAll('*', '.*').replaceAll('?', '.')}$`, 'i')
    : null
  return (item) => {
    if (item !== null && typeof item === 'object') return false
    if (pattern) {
      const hit = typeof item === 'string' && pattern.test(item)
      return op === '<>' ? !hit : hit
    }
    if (item === null) {
      if (op === '=') return target === '' || target === 0 ? target === '' : false
      if (op === '<>') return target !== ''
      return false
    }
    // Excel only compares like with like for ordering operators.
    if (typeRank(item) !== typeRank(target) && op !== '=' && op !== '<>') return false
    const order = compare(item, target)
    switch (op) {
      case '=': return typeRank(item) === typeRank(target) && order === 0
      case '<>': return !(typeRank(item) === typeRank(target) && order === 0)
      case '<': return order < 0
      case '>': return order > 0
      case '<=': return order <= 0
      default: return order >= 0
    }
  }
}

function flatMatrix(ev, range) {
  if (!isRange(range)) return [[range]]
  return ev.matrix(range)
}

/** Shared engine for *IF/*IFS: pairs of (criteria_range, criteria) + an optional sum/average range. */
function conditional(ev, valueRange, pairs) {
  const matrices = pairs.map(([range]) => {
    if (!isRange(range)) fail('#VALUE!')
    return ev.matrix(range)
  })
  const shape = matrices[0]
  const rows = shape.length
  const cols = shape[0]?.length ?? 0
  for (const m of matrices) if (m.length !== rows || (m[0]?.length ?? 0) !== cols) fail('#VALUE!')
  const matchers = pairs.map(([, criteria]) => criteriaMatcher(criteria))
  const target = valueRange ? ev.matrix(valueRange) : null
  if (target && (target.length !== rows || (target[0]?.length ?? 0) !== cols)) {
    // Excel resizes from the top-left cell; keep the first `rows × cols` cells.
  }
  const picked = []
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      if (matchers.every((match, i) => match(matrices[i][r][c]))) {
        picked.push(target ? target[r]?.[c] ?? null : matrices[0][r][c])
      }
    }
  }
  return picked
}

const numericOnly = (list) => list.filter((item) => typeof item === 'number')

// ───────────────────────── dates ─────────────────────────

const EPOCH = Date.UTC(1899, 11, 30)
const DAY_MS = 86400000
const toSerial = (date) => Math.floor((date.getTime() - EPOCH) / DAY_MS)
const fromSerial = (serial) => new Date(EPOCH + Math.floor(serial) * DAY_MS)

function toDateSerial(value) {
  if (typeof value === 'number') return value
  if (typeof value === 'string') {
    const match = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(value.trim())
    if (match) return toSerial(new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))))
  }
  return fail('#VALUE!')
}

export function serialToIso(serial) {
  return fromSerial(serial).toISOString().slice(0, 10)
}

function pad(value, size = 2) {
  return String(value).padStart(size, '0')
}

function formatText(value, format) {
  const fmt = toStr(format)
  if (/[ymd]/i.test(fmt) && !/^[0#,.%]+$/.test(fmt)) {
    const date = fromSerial(toDateSerial(value))
    return fmt
      .replace(/yyyy/gi, String(date.getUTCFullYear()))
      .replace(/yy/gi, pad(date.getUTCFullYear() % 100))
      .replace(/mm/gi, pad(date.getUTCMonth() + 1))
      .replace(/dd/gi, pad(date.getUTCDate()))
      .replace(/(?<![a-z])m(?![a-z])/gi, String(date.getUTCMonth() + 1))
      .replace(/(?<![a-z])d(?![a-z])/gi, String(date.getUTCDate()))
  }
  const number = toNum(value)
  const percent = fmt.includes('%')
  const decimals = (/\.([0#]+)/.exec(fmt)?.[1] ?? '').length
  const scaled = percent ? number * 100 : number
  let body = Math.abs(scaled).toFixed(decimals)
  if (fmt.includes(',')) {
    const [whole, frac] = body.split('.')
    body = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (frac ? `.${frac}` : '')
  }
  const minWidth = (/^[^.]*?(0+)/.exec(fmt.replace(/[#,]/g, ''))?.[1] ?? '').length
  if (minWidth > 1 && !fmt.includes(',')) {
    const [whole, frac] = body.split('.')
    body = whole.padStart(minWidth, '0') + (frac ? `.${frac}` : '')
  }
  const prefix = /^[^0#.,]*/.exec(fmt)?.[0].replace('%', '') ?? ''
  return `${scaled < 0 ? '-' : ''}${prefix}${body}${percent ? '%' : ''}`
}

// ───────────────────────── functions ─────────────────────────

const round = (value, digits) => {
  const factor = 10 ** digits
  const scaled = Math.abs(value) * factor
  const r = Math.round(scaled + Number.EPSILON * scaled)
  return (Math.sign(value) * r) / factor
}
const num = (value) => toNum(value)
const txt = (value) => toStr(value)
const intArg = (value, fallback) => (value === null || value === undefined ? fallback : Math.trunc(toNum(value)))

function lookupColumn(ev, table, index) {
  if (!isRange(table)) fail('#VALUE!')
  const m = ev.matrix(table)
  if (index < 1 || index > (m[0]?.length ?? 0)) fail('#REF!')
  return m
}

const FUNCTIONS = {
  // — aggregation
  SUM: (...a) => CURRENT.values(a).reduce((s, x) => s + x, 0),
  AVERAGE: (...a) => {
    const list = CURRENT.values(a)
    return list.length === 0 ? fail('#DIV/0!') : list.reduce((s, x) => s + x, 0) / list.length
  },
  COUNT: (...a) => CURRENT.values(a, { skipErrors: true }).length,
  COUNTA: (...a) => CURRENT.values(a, { numbersOnly: false, skipErrors: true }).length,
  COUNTBLANK: (...a) => {
    const e = CURRENT
    let n = 0
    for (const arg of a) {
      if (isRange(arg)) for (const line of e.matrix(arg)) for (const item of line) if (item === null || item === '') n += 1
    }
    return n
  },
  MIN: (...a) => {
    const list = CURRENT.values(a)
    return list.length ? Math.min(...list) : 0
  },
  MAX: (...a) => {
    const list = CURRENT.values(a)
    return list.length ? Math.max(...list) : 0
  },
  PRODUCT: (...a) => CURRENT.values(a).reduce((s, x) => s * x, 1),
  MEDIAN: (...a) => {
    const list = CURRENT.values(a).sort((x, y) => x - y)
    if (!list.length) return fail('#NUM!')
    const mid = Math.floor(list.length / 2)
    return list.length % 2 ? list[mid] : (list[mid - 1] + list[mid]) / 2
  },
  MODE: (...a) => {
    const list = CURRENT.values(a)
    const counts = new Map()
    for (const x of list) counts.set(x, (counts.get(x) ?? 0) + 1)
    let best
    let bestCount = 1
    for (const [x, n] of counts) if (n > bestCount) { best = x; bestCount = n }
    return best === undefined ? fail('#N/A') : best
  },
  'STDEV.S': (...a) => stdev(CURRENT.values(a), true),
  STDEV: (...a) => stdev(CURRENT.values(a), true),
  'STDEV.P': (...a) => stdev(CURRENT.values(a), false),
  'VAR.S': (...a) => variance(CURRENT.values(a), true),
  VAR: (...a) => variance(CURRENT.values(a), true),
  'VAR.P': (...a) => variance(CURRENT.values(a), false),
  LARGE: (range, k) => {
    const e = CURRENT
    const list = e.values([range]).sort((x, y) => y - x)
    const n = intArg(k, 1)
    return n >= 1 && n <= list.length ? list[n - 1] : fail('#NUM!')
  },
  SMALL: (range, k) => {
    const e = CURRENT
    const list = e.values([range]).sort((x, y) => x - y)
    const n = intArg(k, 1)
    return n >= 1 && n <= list.length ? list[n - 1] : fail('#NUM!')
  },
  RANK: (value, range, order) => {
    const e = CURRENT
    const x = num(value)
    const list = e.values([range])
    if (!list.includes(x)) return fail('#N/A')
    const ascending = order !== null && toBool(order)
    return 1 + list.filter((item) => (ascending ? item < x : item > x)).length
  },
  SUMPRODUCT: (...a) => {
    const e = CURRENT
    const mats = a.map((arg) => flatMatrix(e, arg).flat().map((item) => (typeof item === 'number' ? item : 0)))
    if (!mats.length || mats.some((m) => m.length !== mats[0].length)) return fail('#VALUE!')
    return mats[0].reduce((sum, _, i) => sum + mats.reduce((p, m) => p * m[i], 1), 0)
  },
  SUMIF: (range, criteria, sumRange) => numericOnly(conditional(CURRENT, sumRange ?? range, [[range, criteria]])).reduce((s, x) => s + x, 0),
  SUMIFS: (...a) => {
    const e = CURRENT
    const [sumRange, ...rest] = a
    return numericOnly(conditional(e, sumRange, pairsOf(rest))).reduce((s, x) => s + x, 0)
  },
  COUNTIF: (range, criteria) => conditional(CURRENT, null, [[range, criteria]]).length,
  COUNTIFS: (...a) => conditional(CURRENT, null, pairsOf(a)).length,
  AVERAGEIF: (range, criteria, avgRange) => {
    const e = CURRENT
    const list = numericOnly(conditional(e, avgRange ?? range, [[range, criteria]]))
    return list.length ? list.reduce((s, x) => s + x, 0) / list.length : fail('#DIV/0!')
  },
  AVERAGEIFS: (...a) => {
    const [avgRange, ...rest] = a
    const list = numericOnly(conditional(CURRENT, avgRange, pairsOf(rest)))
    return list.length ? list.reduce((s, x) => s + x, 0) / list.length : fail('#DIV/0!')
  },
  MAXIFS: (...a) => {
    const [target, ...rest] = a
    const list = numericOnly(conditional(CURRENT, target, pairsOf(rest)))
    return list.length ? Math.max(...list) : 0
  },
  MINIFS: (...a) => {
    const [target, ...rest] = a
    const list = numericOnly(conditional(CURRENT, target, pairsOf(rest)))
    return list.length ? Math.min(...list) : 0
  },

  // — math
  ABS: (x) => Math.abs(num(x)),
  ROUND: (x, d) => round(num(x), intArg(d, 0)),
  ROUNDUP: (x, d) => {
    const f = 10 ** intArg(d, 0)
    return (Math.sign(num(x)) * Math.ceil(Math.abs(num(x)) * f - 1e-9)) / f
  },
  ROUNDDOWN: (x, d) => {
    const f = 10 ** intArg(d, 0)
    return (Math.sign(num(x)) * Math.floor(Math.abs(num(x)) * f + 1e-9)) / f
  },
  TRUNC: (x, d) => {
    const f = 10 ** intArg(d, 0)
    return Math.trunc(num(x) * f) / f
  },
  INT: (x) => Math.floor(num(x)),
  MOD: (x, y) => {
    const d = num(y)
    if (d === 0) return fail('#DIV/0!')
    return num(x) - d * Math.floor(num(x) / d)
  },
  POWER: (x, y) => {
    const out = Math.pow(num(x), num(y))
    return Number.isFinite(out) ? out : fail('#NUM!')
  },
  SQRT: (x) => (num(x) < 0 ? fail('#NUM!') : Math.sqrt(num(x))),
  EXP: (x) => Math.exp(num(x)),
  LN: (x) => (num(x) <= 0 ? fail('#NUM!') : Math.log(num(x))),
  LOG: (x, b) => (num(x) <= 0 ? fail('#NUM!') : Math.log(num(x)) / Math.log(b === null || b === undefined ? 10 : num(b))),
  LOG10: (x) => (num(x) <= 0 ? fail('#NUM!') : Math.log10(num(x))),
  SIGN: (x) => Math.sign(num(x)),
  CEILING: (x, s) => {
    const step = s === null || s === undefined ? 1 : num(s)
    return step === 0 ? 0 : Math.ceil(num(x) / step - 1e-12) * step
  },
  FLOOR: (x, s) => {
    const step = s === null || s === undefined ? 1 : num(s)
    return step === 0 ? 0 : Math.floor(num(x) / step + 1e-12) * step
  },
  PI: () => Math.PI,
  EVEN: (x) => Math.sign(num(x)) * Math.ceil(Math.abs(num(x)) / 2) * 2,
  ODD: (x) => Math.sign(num(x)) * (Math.ceil((Math.abs(num(x)) - 1) / 2) * 2 + 1),
  ISEVEN: (x) => Math.floor(Math.abs(num(x))) % 2 === 0,
  ISODD: (x) => Math.floor(Math.abs(num(x))) % 2 === 1,

  // — logic
  IF: lazy((args, e) => {
    const cond = toBool(e.scalar(e.eval(args[0])))
    if (cond) return args[1] ? e.scalar(e.eval(args[1])) : true
    return args[2] ? e.scalar(e.eval(args[2])) : false
  }),
  IFS: lazy((args, e) => {
    for (let i = 0; i + 1 < args.length; i += 2) if (toBool(e.scalar(e.eval(args[i])))) return e.scalar(e.eval(args[i + 1]))
    return fail('#N/A')
  }),
  IFERROR: lazy((args, e) => {
    try {
      return e.scalar(e.eval(args[0]))
    } catch (error) {
      if (!(error instanceof FormulaError)) throw error
      return args[1] ? e.scalar(e.eval(args[1])) : ''
    }
  }),
  IFNA: lazy((args, e) => {
    try {
      return e.scalar(e.eval(args[0]))
    } catch (error) {
      if (error instanceof FormulaError && error.formulaError === '#N/A') return args[1] ? e.scalar(e.eval(args[1])) : ''
      throw error
    }
  }),
  SWITCH: lazy((args, e) => {
    const subject = e.scalar(e.eval(args[0]))
    let i = 1
    for (; i + 1 < args.length; i += 2) if (compare(subject, e.scalar(e.eval(args[i]))) === 0) return e.scalar(e.eval(args[i + 1]))
    return i < args.length ? e.scalar(e.eval(args[i])) : fail('#N/A')
  }),
  CHOOSE: lazy((args, e) => {
    const n = Math.trunc(num(e.scalar(e.eval(args[0]))))
    return n >= 1 && n < args.length ? e.scalar(e.eval(args[n])) : fail('#VALUE!')
  }),
  AND: (...a) => logical(a, (list) => list.every(Boolean)),
  OR: (...a) => logical(a, (list) => list.some(Boolean)),
  XOR: (...a) => logical(a, (list) => list.filter(Boolean).length % 2 === 1),
  NOT: (x) => !toBool(x),
  TRUE: () => true,
  FALSE: () => false,
  ISBLANK: (x) => x === null,
  ISNUMBER: (x) => typeof x === 'number',
  ISTEXT: (x) => typeof x === 'string',
  ISLOGICAL: (x) => typeof x === 'boolean',
  ISERROR: lazy((args, e) => {
    try {
      e.scalar(e.eval(args[0]))
      return false
    } catch (error) {
      if (error instanceof FormulaError) return true
      throw error
    }
  }),
  ISNA: lazy((args, e) => {
    try {
      e.scalar(e.eval(args[0]))
      return false
    } catch (error) {
      if (error instanceof FormulaError) return error.formulaError === '#N/A'
      throw error
    }
  }),
  NA: () => fail('#N/A'),

  // — text
  CONCAT: (...a) => joinText(CURRENT, a, ''),
  CONCATENATE: (...a) => joinText(CURRENT, a, ''),
  TEXTJOIN: (delim, ignoreEmpty, ...rest) => joinText(CURRENT, rest, txt(delim), toBool(ignoreEmpty)),
  LEN: (x) => txt(x).length,
  LEFT: (x, n) => txt(x).slice(0, Math.max(0, intArg(n, 1))),
  RIGHT: (x, n) => {
    const count = Math.max(0, intArg(n, 1))
    return count === 0 ? '' : txt(x).slice(-count)
  },
  MID: (x, start, n) => txt(x).slice(Math.max(0, intArg(start, 1) - 1), Math.max(0, intArg(start, 1) - 1) + Math.max(0, intArg(n, 0))),
  UPPER: (x) => txt(x).toUpperCase(),
  LOWER: (x) => txt(x).toLowerCase(),
  PROPER: (x) => txt(x).toLowerCase().replace(/(^|[^a-z])([a-z])/g, (_, p, c) => p + c.toUpperCase()),
  TRIM: (x) => txt(x).trim().replace(/\s+/g, ' '),
  REPT: (x, n) => txt(x).repeat(Math.max(0, Math.min(1000, intArg(n, 0)))),
  EXACT: (x, y) => txt(x) === txt(y),
  CHAR: (n) => String.fromCharCode(intArg(n, 65)),
  CODE: (x) => txt(x).charCodeAt(0) || fail('#VALUE!'),
  T: (x) => (typeof x === 'string' ? x : ''),
  N: (x) => (typeof x === 'number' ? x : typeof x === 'boolean' ? Number(x) : 0),
  VALUE: (x) => {
    if (typeof x === 'number') return x
    const cleaned = txt(x).replace(/[,¥$\s]/g, '')
    const percent = cleaned.endsWith('%')
    const number = Number(percent ? cleaned.slice(0, -1) : cleaned)
    return Number.isFinite(number) && cleaned !== '' ? (percent ? number / 100 : number) : fail('#VALUE!')
  },
  SUBSTITUTE: (x, oldText, newText, which) => {
    const source = txt(x)
    const find = txt(oldText)
    if (find === '') return source
    if (which === null || which === undefined) return source.split(find).join(txt(newText))
    let count = 0
    const target = intArg(which, 1)
    let index = 0
    let out = ''
    for (;;) {
      const at = source.indexOf(find, index)
      if (at < 0) return out + source.slice(index)
      count += 1
      out += source.slice(index, at) + (count === target ? txt(newText) : find)
      index = at + find.length
    }
  },
  REPLACE: (x, start, n, text) => {
    const source = txt(x)
    const from = Math.max(0, intArg(start, 1) - 1)
    return source.slice(0, from) + txt(text) + source.slice(from + Math.max(0, intArg(n, 0)))
  },
  FIND: (needle, hay, start) => {
    const at = txt(hay).indexOf(txt(needle), Math.max(0, intArg(start, 1) - 1))
    return at < 0 ? fail('#VALUE!') : at + 1
  },
  SEARCH: (needle, hay, start) => {
    const at = txt(hay).toLowerCase().indexOf(txt(needle).toLowerCase(), Math.max(0, intArg(start, 1) - 1))
    return at < 0 ? fail('#VALUE!') : at + 1
  },
  TEXT: (x, fmt) => formatText(x, fmt),

  // — lookup & reference
  VLOOKUP: (key, table, index, approx) => {
    const e = CURRENT
    const col = intArg(index, 1)
    const m = lookupColumn(e, table, col)
    const exact = approx !== null && approx !== undefined && !toBool(approx)
    const at = findRow(m.map((row) => row[0]), key, exact)
    return at < 0 ? fail('#N/A') : pick(m[at][col - 1])
  },
  HLOOKUP: (key, table, index, approx) => {
    const e = CURRENT
    if (!isRange(table)) return fail('#VALUE!')
    const m = e.matrix(table)
    const row = intArg(index, 1)
    if (row < 1 || row > m.length) return fail('#REF!')
    const exact = approx !== null && approx !== undefined && !toBool(approx)
    const at = findRow(m[0], key, exact)
    return at < 0 ? fail('#N/A') : pick(m[row - 1][at])
  },
  XLOOKUP: (key, lookup, result, notFound) => {
    const e = CURRENT
    const keys = flatMatrix(e, lookup).flat()
    const values = flatMatrix(e, result).flat()
    const at = findRow(keys, key, true)
    if (at >= 0) return pick(values[at] ?? null)
    return notFound === undefined || notFound === null ? fail('#N/A') : e.scalar(notFound)
  },
  MATCH: (key, range, type) => {
    const e = CURRENT
    const list = flatMatrix(e, range).flat()
    const mode = type === null || type === undefined ? 1 : intArg(type, 1)
    if (mode === 0) {
      const at = findRow(list, key, true)
      return at < 0 ? fail('#N/A') : at + 1
    }
    let best = -1
    for (let i = 0; i < list.length; i += 1) {
      if (list[i] === null || (typeof list[i] === 'object')) continue
      const order = compare(list[i], key)
      if (mode > 0 ? order <= 0 : order >= 0) best = i
    }
    return best < 0 ? fail('#N/A') : best + 1
  },
  INDEX: (range, row, col) => {
    const e = CURRENT
    const m = flatMatrix(e, range)
    let r = intArg(row, 1)
    let c = intArg(col, 1)
    if (m.length === 1 && col === undefined) { c = r; r = 1 }
    if (r < 1 || c < 1 || r > m.length || c > m[0].length) return fail('#REF!')
    return pick(m[r - 1][c - 1])
  },
  ROWS: (range) => (isRange(range) ? CURRENT.matrix(range).length : 1),
  COLUMNS: (range) => (isRange(range) ? (CURRENT.matrix(range)[0]?.length ?? 0) : 1),

  // — dates (Excel serial numbers; cells may also hold YYYY-MM-DD text)
  TODAY: () => toSerial(new Date()),
  NOW: () => Date.now() / DAY_MS + 25569,
  DATE: (y, m, d) => toSerial(new Date(Date.UTC(intArg(y, 1900), intArg(m, 1) - 1, intArg(d, 1)))),
  DATEVALUE: (x) => toDateSerial(x),
  YEAR: (x) => fromSerial(toDateSerial(x)).getUTCFullYear(),
  MONTH: (x) => fromSerial(toDateSerial(x)).getUTCMonth() + 1,
  DAY: (x) => fromSerial(toDateSerial(x)).getUTCDate(),
  WEEKDAY: (x, type) => {
    const dow = fromSerial(toDateSerial(x)).getUTCDay()
    return intArg(type, 1) === 2 ? ((dow + 6) % 7) + 1 : dow + 1
  },
  DAYS: (end, start) => toDateSerial(end) - toDateSerial(start),
  EDATE: (x, months) => {
    const d = fromSerial(toDateSerial(x))
    return toSerial(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + intArg(months, 0), d.getUTCDate())))
  },
  EOMONTH: (x, months) => {
    const d = fromSerial(toDateSerial(x))
    return toSerial(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + intArg(months, 0) + 1, 0)))
  },
  DATEDIF: (start, end, unit) => {
    const a = fromSerial(toDateSerial(start))
    const b = fromSerial(toDateSerial(end))
    if (b < a) return fail('#NUM!')
    const months = (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + b.getUTCMonth() - a.getUTCMonth() - (b.getUTCDate() < a.getUTCDate() ? 1 : 0)
    switch (txt(unit).toUpperCase()) {
      case 'D': return toSerial(b) - toSerial(a)
      case 'M': return months
      case 'Y': return Math.floor(months / 12)
      default: return fail('#NUM!')
    }
  },
}

function lazy(fn) {
  return { lazy: true, fn }
}

/** The evaluator driving the eager function currently running (set by the wrapper below). */
let CURRENT = null

function pairsOf(list) {
  const pairs = []
  for (let i = 0; i + 1 < list.length; i += 2) pairs.push([list[i], list[i + 1]])
  if (pairs.length === 0) fail('#VALUE!')
  return pairs
}

function logical(args, reduce) {
  const e = CURRENT
  const list = []
  for (const arg of args) {
    if (isRange(arg)) {
      for (const line of e.matrix(arg)) for (const item of line) if (typeof item === 'boolean' || typeof item === 'number') list.push(Boolean(item))
    } else if (arg !== null) list.push(toBool(arg))
  }
  if (list.length === 0) fail('#VALUE!')
  return reduce(list)
}

function joinText(e, args, delimiter, ignoreEmpty = false) {
  const parts = []
  for (const arg of args) {
    if (isRange(arg)) {
      for (const line of e.matrix(arg)) {
        for (const item of line) {
          if (item !== null && typeof item === 'object') fail(item.error)
          if (ignoreEmpty && (item === null || item === '')) continue
          parts.push(txt(item))
        }
      }
    } else if (!(ignoreEmpty && (arg === null || arg === ''))) parts.push(txt(arg))
  }
  return parts.join(delimiter)
}

function stdev(list, sample) {
  return Math.sqrt(variance(list, sample))
}

function variance(list, sample) {
  const n = list.length
  if (n < (sample ? 2 : 1)) return fail('#DIV/0!')
  const mean = list.reduce((s, x) => s + x, 0) / n
  return list.reduce((s, x) => s + (x - mean) ** 2, 0) / (sample ? n - 1 : n)
}

function findRow(list, key, exact) {
  if (exact) {
    for (let i = 0; i < list.length; i += 1) {
      const item = list[i]
      if (item === null || typeof item === 'object') continue
      if (typeRank(item) === typeRank(key) && compare(item, key) === 0) return i
    }
    return -1
  }
  // Approximate match: the largest value <= key in an ascending list.
  let best = -1
  for (let i = 0; i < list.length; i += 1) {
    const item = list[i]
    if (item === null || typeof item === 'object') continue
    if (typeRank(item) === typeRank(key) && compare(item, key) <= 0) best = i
  }
  return best
}

function pick(item) {
  if (item !== null && typeof item === 'object') return fail(item.error)
  return item
}

export const FUNCTION_NAMES = Object.keys(FUNCTIONS).sort()

// Wrap every eager function: expose the evaluator through CURRENT, and collapse
// single-cell ranges to scalars for functions that only take plain values.
const SCALAR_ARGS = new Set([
  'ABS', 'ROUND', 'ROUNDUP', 'ROUNDDOWN', 'TRUNC', 'INT', 'MOD', 'POWER', 'SQRT', 'EXP', 'LN', 'LOG', 'LOG10', 'SIGN',
  'CEILING', 'FLOOR', 'EVEN', 'ODD', 'ISEVEN', 'ISODD', 'NOT', 'ISBLANK', 'ISNUMBER', 'ISTEXT', 'ISLOGICAL',
  'LEN', 'LEFT', 'RIGHT', 'MID', 'UPPER', 'LOWER', 'PROPER', 'TRIM', 'REPT', 'EXACT', 'CHAR', 'CODE', 'T', 'N', 'VALUE',
  'SUBSTITUTE', 'REPLACE', 'FIND', 'SEARCH', 'TEXT', 'DATE', 'DATEVALUE', 'YEAR', 'MONTH', 'DAY', 'WEEKDAY', 'DAYS', 'EDATE',
  'EOMONTH', 'DATEDIF', 'VLOOKUP_KEY',
])

for (const [name, def] of Object.entries(FUNCTIONS)) {
  if (typeof def !== 'function') continue
  FUNCTIONS[name] = (...args) => {
    const e = args[args.length - 1]
    const rest = args.slice(0, -1)
    const prepared = SCALAR_ARGS.has(name) ? rest.map((arg) => (isRange(arg) ? e.scalar(arg) : arg)) : rest
    const previous = CURRENT
    CURRENT = e
    try {
      const value = def(...prepared)
      return typeof value === 'number' && !Number.isFinite(value) ? fail('#NUM!') : value
    } finally {
      CURRENT = previous
    }
  }
}

// ───────────────────────── public API ─────────────────────────

/** Evaluate one cell's formula text (without the leading =). */
export function evaluateFormula(source, resolve) {
  const ast = new Parser(tokenize(source)).parse()
  const evaluator = new Evaluator(resolve)
  const value = evaluator.scalar(evaluator.eval(ast))
  return value === undefined ? null : value
}

function findSheet(workbook, name, fallback) {
  if (!name) return fallback
  const key = String(name)
  const sheets = workbook?.sheets ?? (fallback ? [fallback] : [])
  return sheets.find((item) => item.name === key || item.id === key)
    ?? sheets.find((item) => item.name.toLowerCase() === key.toLowerCase())
}

function evaluateSheet(sheet, workbook, cache, visiting) {
  const valueOf = (ref, sheetName) => {
    const target = findSheet(workbook, sheetName, sheet)
    if (!target) return { error: '#REF!' }
    const key = `${target.id}!${String(ref).toUpperCase()}`
    if (cache.has(key)) return cache.get(key)
    const cell = target.cells[String(ref).toUpperCase()]
    if (!cell) return { value: '', blank: true }
    if (!cell.f) return { value: cell.v ?? '', blank: cell.v === undefined || cell.v === '' }
    if (visiting.has(key)) return { error: '#CYCLE!' }
    visiting.add(key)
    let result
    try {
      const value = evaluateFormula(cell.f, (cellRef, otherSheet) => valueOf(cellRef, otherSheet ?? sheetName ?? target.name))
      result = value === null ? { value: '', blank: true, computed: true } : { value }
    } catch (error) {
      result = { error: error?.formulaError ?? (error instanceof FormulaError ? error.formulaError : '#ERROR!') }
    }
    visiting.delete(key)
    cache.set(key, result)
    return result
  }

  const values = {}
  for (const ref of Object.keys(sheet.cells)) {
    const result = valueOf(ref)
    values[ref] = result.error ?? result.value
  }
  return values
}

/**
 * Evaluate every formula cell in a sheet and return display values by ref.
 * Pass the workbook when formulas may reference other sheets (`预算!C4`).
 * Errors stay visible as their Excel-style code instead of hiding the cell.
 */
export function computeSheet(sheet, workbook) {
  return evaluateSheet(sheet, workbook ?? { sheets: [sheet] }, new Map(), new Set())
}

/** Evaluate every sheet, sharing a cache so cross-sheet cycles are detected. */
export function computeWorkbook(document) {
  const cache = new Map()
  const visiting = new Set()
  const values = {}
  for (const sheet of document.sheets) {
    values[sheet.id] = evaluateSheet(sheet, document, cache, visiting)
  }
  return values
}

/** Human display for one computed value under an optional cell style. */
export function displayValue(value, style) {
  if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE'
  const format = style?.format
  if (format === 'date' && (typeof value === 'number' || (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))))) {
    return serialToIso(Number(value))
  }
  if (typeof value !== 'number') return value === undefined || value === null ? '' : String(value)
  if (format === 'percent') return `${(value * 100).toFixed(1)}%`
  if (format === 'currency') return `¥${value.toFixed(2)}`
  if (format === 'number') return value.toFixed(2)
  if (Number.isInteger(value)) return String(value)
  return String(Math.round(value * 1e6) / 1e6)
}
