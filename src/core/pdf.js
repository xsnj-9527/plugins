/**
 * PDF 核心:打开、元数据、目录、文本(带版面重建)、扫描件判定、页面渲染。
 *
 * 依赖 pdfjs-dist(Mozilla pdf.js)而不是手写解析器:
 * PDF 是二进制格式(xref/对象流/内容流/字体编码与 CID 映射),中文 PDF 的
 * 文本抽取必须正确处理 CID→Unicode,手写不现实。
 *
 * 两个在 Node 下必须做对、否则会静默出错的点(已实测):
 *
 *  1. 资源路径必须显式给出,而且要用**普通绝对路径**(末尾带 `/`),不能用
 *     `file://` URL —— 用 file:// 时 pdf.js 报 "Unable to load wasm data",
 *     JBIG2 只能退到 JS fallback;用普通路径才能真正加载 wasm。
 *  2. 少了 wasm/cMap/standard_fonts 路径时,渲染**不会报错,而是画出空白页**:
 *     扫描件(JBIG2/JPEG2000)整页全白,矢量的 CJK 文本也会掉字。
 *     这类失败只能靠「统计非白像素比例」这类内容级检查发现,不能靠异常。
 *
 * @module dsh-pdf-tool/pdf
 */

import { readFileSync, statSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'

const requireFromHere = createRequire(import.meta.url)

/** 单份文档的字节上限,防止把超大 PDF 读进内存。 */
export const MAX_PDF_BYTES = 512 * 1024 * 1024
/** 渲染的总像素上限;超出则自动降 scale,避免分配超大画布。 */
export const MAX_RENDER_PIXELS = 40_000_000
/** 默认渲染目标宽度(像素)。与 harness 的图像下采样尺度接近。 */
export const DEFAULT_TARGET_WIDTH = 1600

/** 进程内缓存的 pdfjs 模块与资源目录。 */
let pdfjsPromise

/**
 * 载入 pdf.js 并解析出它的资源目录。
 *
 * 走 createRequire(import.meta.url):pdfjs-dist 是本插件**自己的**依赖,
 * 装在本目录的 node_modules 下,不涉及 profile 软链的解析问题(与
 * @deepseek-ai/* 不同,那些必须锚定到 profile,见 lib/resolve.js)。
 *
 * @returns {Promise<{lib: object, wasmUrl: string, cMapUrl: string, standardFontDataUrl: string, iccUrl: string}>}
 */
export function loadPdfjs() {
  if (pdfjsPromise !== undefined) return pdfjsPromise
  pdfjsPromise = (async () => {
    const lib = await import('pdfjs-dist/legacy/build/pdf.mjs')
    const pkgDir = dirname(requireFromHere.resolve('pdfjs-dist/package.json'))
    // 普通绝对路径 + 末尾 '/',这是让 wasm 真正加载的唯一形式
    const dir = (name) => join(pkgDir, name) + '/'
    return {
      lib,
      wasmUrl: dir('wasm'),
      cMapUrl: dir('cmaps'),
      standardFontDataUrl: dir('standard_fonts'),
      iccUrl: dir('iccs'),
    }
  })()
  return pdfjsPromise
}

/**
 * 渲染 PDF 页面需要 Canvas。@napi-rs/canvas 是预编译原生的,不需要系统依赖。
 * 同时把 pdf.js 期望的几个浏览器全局量补上。
 *
 * @returns {Promise<{createCanvas: Function, canvasFactory: object}>}
 */
let canvasPromise
export function loadCanvas() {
  if (canvasPromise !== undefined) return canvasPromise
  canvasPromise = (async () => {
    const canvas = await import('@napi-rs/canvas')
    const { createCanvas, DOMMatrix, ImageData, Path2D } = canvas
    // pdf.js 在非浏览器环境下会用到这些构造器
    globalThis.DOMMatrix ??= DOMMatrix
    globalThis.ImageData ??= ImageData
    globalThis.Path2D ??= Path2D
    return {
      createCanvas,
      canvasFactory: {
        create(width, height) {
          const c = createCanvas(width, height)
          return { canvas: c, context: c.getContext('2d') }
        },
        reset(cc, width, height) {
          cc.canvas.width = width
          cc.canvas.height = height
        },
        destroy(cc) {
          cc.canvas.width = 0
          cc.canvas.height = 0
        },
      },
    }
  })()
  return canvasPromise
}

/** 去掉大纲标题里夹带的控制字符(真实文档里 \u0000 很常见,pdf.js 会原样带出)。 */
function cleanTitle(raw) {
  if (typeof raw !== 'string') return ''
  // 只保留可见字符与常规空白,顺带把连续空白压成一个空格
  return raw.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').replace(/\s+/g, ' ').trim()
}

/**
 * 把 pdf.js 的文本项重建成「行」。
 *
 * pdf.js 给的是带变换矩阵的文本片段:`transform = [a,b,c,d,e,f]`,其中
 * `e` 是 x、`f` 是基线 y(y 轴向上)。直接拼接会得到一锅粥,表格和双栏
 * 会串行。所以先按 y 分组、组内按 x 排序,再按水平间隙补空格。
 *
 * @param {Array<object>} items - page.getTextContent() 的 items
 * @returns {Array<{text: string, size: number, y: number, x: number}>} 按阅读顺序排列的行
 */
export function buildLines(items) {
  const pieces = []
  for (const item of items) {
    if (item === null || typeof item !== 'object') continue
    if (typeof item.str !== 'string' || item.str.length === 0) continue
    const t = item.transform
    if (!Array.isArray(t) || t.length < 6) continue
    const size = typeof item.height === 'number' && item.height > 0
      ? item.height
      : Math.abs(t[3]) || 1
    pieces.push({
      str: item.str,
      x: t[4],
      y: t[5],
      width: typeof item.width === 'number' ? item.width : 0,
      size,
      eol: item.hasEOL === true,
    })
  }
  if (pieces.length === 0) return []

  // 自上而下:y 大的先出现
  pieces.sort((a, b) => (b.y - a.y) || (a.x - b.x))

  const lines = []
  let current = null
  for (const piece of pieces) {
    // 同一行的判定容差取该行字号的 60%:不同字号混排时也不会被拆开
    const tolerance = Math.max(piece.size, current === null ? piece.size : current.size) * 0.6
    if (current === null || Math.abs(piece.y - current.y) > tolerance) {
      current = { y: piece.y, size: piece.size, pieces: [piece] }
      lines.push(current)
    } else {
      current.pieces.push(piece)
      current.size = Math.max(current.size, piece.size)
      // 同一行的 y 取平均,避免基线抖动导致容差漂移
      current.y = (current.y * (current.pieces.length - 1) + piece.y) / current.pieces.length
    }
    if (piece.eol) current = null
  }

  return lines.map((line) => {
    const parts = line.pieces.slice().sort((a, b) => a.x - b.x)
    let text = ''
    let prev = null
    for (const part of parts) {
      if (prev !== null) {
        const gap = part.x - (prev.x + prev.width)
        // 间隙超过字号的 28% 就补一个空格:表格列之间、以及西文词间靠它还原;
        // CJK 连排的间隙远小于此,不会插入多余空格
        if (gap > line.size * 0.28) text += ' '
      }
      text += part.str
      prev = part
    }
    let right = 0
    for (const part of parts) right = Math.max(right, part.x + part.width)
    return {
      text: text.replace(/\s+$/, ''),
      size: Math.round(line.size * 100) / 100,
      y: line.y,
      x: parts.length > 0 ? parts[0].x : 0,
      right,
    }
  }).filter((line) => line.text.trim().length > 0)
}

/**
 * 把行合并成段落。
 *
 * 阅读模式要的是段落而不是视觉行:pdf.js 每行一个片段,直接给模型会得到
 * 一堆被硬换行切碎的句子,既费 token 又难理解。
 *
 * 判定:上一行的右边界到达版心右缘(说明它是被排版折断的,不是段落结束),
 * 且当前行与上一行左边界接近(同一栏、同一缩进层级)→ 续在同一段里。
 * 标题、空行、以及右边界没到版心的短行都自然成为段落边界。
 *
 * @param {Array<{text: string, size: number, heading: boolean, x: number, right: number}>} lines
 * @returns {Array<{text: string, size: number, heading: boolean, lineCount: number}>}
 */
export function mergeParagraphs(lines) {
  if (lines.length === 0) return []
  // 版心右缘:取所有非标题行的最大右边界,再留 4% 的容差
  const bodyRight = Math.max(...lines.filter((l) => !l.heading).map((l) => l.right), 0)
  const tolerance = bodyRight * 0.04
  const out = []
  for (const line of lines) {
    const prev = out[out.length - 1]
    const continues = prev !== undefined
      && prev.heading === false
      && line.heading === false
      && prev.right >= bodyRight - tolerance
      && Math.abs(line.x - prev.x) <= Math.max(line.size, prev.size) * 1.5
    if (continues) {
      // 西文续行处补空格;CJK 之间不加
      const needsSpace = /[A-Za-z0-9,;.)]$/.test(prev.text) && /^[A-Za-z0-9(]/.test(line.text)
      prev.text = needsSpace ? `${prev.text} ${line.text}` : `${prev.text}${line.text}`
      prev.lineCount++
      // 续行的几何信息必须跟着更新,否则下一轮比较用的还是段首那一行
      prev.right = line.right
      prev.size = Math.max(prev.size, line.size)
    } else {
      out.push({
        text: line.text,
        size: line.size,
        heading: line.heading,
        lineCount: 1,
        x: line.x,
        right: line.right,
      })
    }
  }
  // 几何信息只用于合并判定,不对外暴露
  return out.map(({ text, size, heading, lineCount }) => ({ text, size, heading, lineCount }))
}

/** 取中位数,用于把「比正文明显大」的行判成标题。 */
function median(values) {
  if (values.length === 0) return 0
  const sorted = values.slice().sort((a, b) => a - b)
  const mid = sorted.length >> 1
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid]
}

/**
 * 在一张已渲染的画布上取样非白像素比例。
 *
 * 先缩到 ~200px 宽再读像素:整页 3120x4500 调 getImageData 要复制 56MB,
 * 而这个比例只用于判断「这是不是一张白纸」,精度要求很低。
 *
 * @param {Function} createCanvas @napi-rs/canvas 的 createCanvas
 * @param {object} canvas 已渲染的源画布
 * @param {number} width 源宽
 * @param {number} height 源高
 * @returns {number} 0..1
 */
function measureInk(createCanvas, canvas, width, height) {
  const probeW = 200
  const probeH = Math.max(1, Math.round((height / width) * probeW))
  const probe = createCanvas(probeW, probeH)
  const pctx = probe.getContext('2d')
  pctx.fillStyle = '#ffffff'
  pctx.fillRect(0, 0, probeW, probeH)
  pctx.drawImage(canvas, 0, 0, width, height, 0, 0, probeW, probeH)
  const data = pctx.getImageData(0, 0, probeW, probeH).data
  let ink = 0
  for (let i = 0; i < data.length; i += 4) {
    if (data[i] < 240 || data[i + 1] < 240 || data[i + 2] < 240) ink++
  }
  return ink / (data.length / 4)
}

/**
 * 一个已打开的 PDF。页面按需解析并缓存,文档本身可重复使用。
 */
export class PdfFile {
  /** @param {object} doc - pdf.js PDFDocumentProxy @param {string} path @param {{size: number, mtimeMs: number}} stat */
  constructor(doc, lib, assets, path, stat) {
    this.doc = doc
    this.lib = lib
    this.assets = assets
    this.path = path
    this.stat = stat
    this.pageCache = new Map()
    this.destroyed = false
  }

  get numPages() {
    return this.doc.numPages
  }

  /** @param {number} pageNo 1 起 */
  async #page(pageNo) {
    const cached = this.pageCache.get(pageNo)
    if (cached !== undefined) return cached
    const page = await this.doc.getPage(pageNo)
    // 只留最近 8 页,避免 400 页文档把内存吃光
    if (this.pageCache.size >= 8) {
      const oldest = this.pageCache.keys().next().value
      this.pageCache.delete(oldest)
    }
    this.pageCache.set(pageNo, page)
    return page
  }

  /** 元数据 + 结构性统计。 */
  async info() {
    const meta = await this.doc.getMetadata().catch(() => ({ info: {} }))
    const info = meta?.info ?? {}
    const scan = await this.detectScanned()
    let outlineCount = 0
    const outline = await this.outline().catch(() => [])
    outlineCount = outline.length
    return {
      path: this.path,
      numPages: this.numPages,
      title: typeof info.Title === 'string' ? cleanTitle(info.Title) : '',
      author: typeof info.Author === 'string' ? cleanTitle(info.Author) : '',
      subject: typeof info.Subject === 'string' ? cleanTitle(info.Subject) : '',
      creator: typeof info.Creator === 'string' ? cleanTitle(info.Creator) : '',
      producer: typeof info.Producer === 'string' ? cleanTitle(info.Producer) : '',
      creationDate: typeof info.CreationDate === 'string' ? info.CreationDate : '',
      encrypted: info.EncryptFilterName !== null && info.EncryptFilterName !== undefined,
      outlineCount,
      ...scan,
    }
  }

  /**
   * 判定是不是扫描件(没有文本层)。
   *
   * 抽 PDF 前、中、后若干页统计字符数:全部为 0 就是纯扫描件,这类文档
   * **只能靠渲染成图让视觉模型看**,文本抽取拿不到任何东西。
   *
   * @returns {Promise<{sampledChars: number, sampledPages: number, hasTextLayer: boolean, scanned: boolean}>}
   */
  async detectScanned() {
    const total = this.numPages
    const picks = new Set([1, 2, Math.ceil(total / 2), Math.max(1, total - 1), total])
    let chars = 0
    let pages = 0
    for (const pageNo of picks) {
      if (pageNo < 1 || pageNo > total) continue
      pages++
      try {
        const page = await this.#page(pageNo)
        const tc = await page.getTextContent()
        chars += tc.items.reduce((sum, it) => sum + (typeof it.str === 'string' ? it.str.trim().length : 0), 0)
      } catch {
        /* 单页解析失败按 0 字符计,不影响整体判定 */
      }
    }
    return {
      sampledChars: chars,
      sampledPages: pages,
      hasTextLayer: chars > 0,
      scanned: chars === 0,
    }
  }

  /**
   * 目录(书签)拉平成带页码的列表。这是「阅读模式」的导航骨架 ——
   * 有了它模型才能按章跳转,而不是线性翻 400 页。
   *
   * @returns {Promise<Array<{title: string, page: number|null, depth: number}>>}
   */
  async outline() {
    const raw = await this.doc.getOutline()
    if (raw === null || raw === undefined) return []
    const out = []

    const resolvePage = async (dest) => {
      try {
        const explicit = typeof dest === 'string' ? await this.doc.getDestination(dest) : dest
        if (!Array.isArray(explicit) || explicit.length === 0) return null
        const ref = explicit[0]
        if (ref === null || ref === undefined) return null
        return (await this.doc.getPageIndex(ref)) + 1
      } catch {
        // 目标无法解析(命名目标缺失、跨文档引用等)——页码留空而不是抛错
        return null
      }
    }

    const walk = async (items, depth) => {
      for (const item of items) {
        if (item === null || typeof item !== 'object') continue
        const title = cleanTitle(item.title)
        const page = await resolvePage(item.dest)
        if (title.length > 0) out.push({ title, page, depth })
        if (Array.isArray(item.items) && item.items.length > 0) await walk(item.items, depth + 1)
      }
    }
    await walk(raw, 1)
    return out
  }

  /**
   * 抽取一页的文本:先按版面重建成行(带字号与疑似标题标记),再合并成段落。
   *
   * @param {number} pageNo 1 起
   * @returns {Promise<{page: number, lines: Array<object>, paragraphs: Array<object>, chars: number, hasText: boolean}>}
   */
  async pageLines(pageNo) {
    const page = await this.#page(pageNo)
    const tc = await page.getTextContent()
    const lines = buildLines(tc.items)
    const bodySize = median(lines.map((l) => l.size))
    const withHeading = lines.map((line) => {
      const trimmed = line.text.trim()
      // 明显大于正文、且不太长 → 判为标题(给模型一个结构感,而不是一锅平文)
      const heading = bodySize > 0
        && line.size >= bodySize * 1.18
        && trimmed.length > 0
        && trimmed.length <= 80
      return {
        text: trimmed,
        size: line.size,
        heading,
        x: line.x,
        right: line.right,
      }
    }).filter((line) => line.text.length > 0)

    const paragraphs = mergeParagraphs(withHeading)
    const chars = withHeading.reduce((sum, l) => sum + l.text.length, 0)
    return {
      page: pageNo,
      lines: withHeading.map(({ text, size, heading }) => ({ text, size, heading })),
      paragraphs,
      chars,
      hasText: chars > 0,
    }
  }

  /** 一页的纯文本(行以 \n 连接)。 */
  async pageText(pageNo) {
    const { lines } = await this.pageLines(pageNo)
    return lines.map((l) => l.text).join('\n')
  }

  /**
   * 把一页渲染成 PNG。
   *
   * `region` 用 0..1 的页面比例坐标(原点在左上),用于放大看某张图或某个
   * 公式 —— 对扫描件这是最有价值的阅读动作。
   *
   * @param {number} pageNo 1 起
   * @param {{scale?: number, region?: {x: number, y: number, w: number, h: number}, targetWidth?: number}} [opts]
   * @returns {Promise<{png: Buffer, width: number, height: number, scale: number, fullWidth: number, fullHeight: number}>}
   */
  async renderPage(pageNo, opts = {}) {
    const { createCanvas, canvasFactory } = await loadCanvas()
    const page = await this.#page(pageNo)
    const base = page.getViewport({ scale: 1 })

    let scale = typeof opts.scale === 'number' && opts.scale > 0
      ? opts.scale
      : Math.min(3, (opts.targetWidth ?? DEFAULT_TARGET_WIDTH) / base.width)
    if (!Number.isFinite(scale) || scale <= 0) scale = 1
    scale = Math.max(0.1, Math.min(8, scale))

    // 像素上限:超了就等比降 scale,而不是分配一个可能 OOM 的画布
    while (base.width * scale * base.height * scale > MAX_RENDER_PIXELS && scale > 0.1) {
      scale = scale * 0.8
    }

    const viewport = page.getViewport({ scale })
    const fullW = Math.ceil(viewport.width)
    const fullH = Math.ceil(viewport.height)
    const canvas = createCanvas(fullW, fullH)
    const context = canvas.getContext('2d')
    // 扫描件的底图是 1-bit 位图,白底比透明底更接近纸面
    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, fullW, fullH)

    await page.render({ canvasContext: context, viewport, canvasFactory }).promise

    // 空白页检测所需的非白像素比例,直接从已画好的画布上取样,
    // 不重新渲染一遍(整页渲染 300–1000ms,不该为一次统计付两遍)。
    const inkRatio = measureInk(createCanvas, canvas, fullW, fullH)

    const region = opts.region
    if (region === undefined || region === null) {
      return {
        png: canvas.toBuffer('image/png'),
        width: fullW,
        height: fullH,
        scale,
        fullWidth: fullW,
        fullHeight: fullH,
        inkRatio,
      }
    }

    const clamp01 = (v) => Math.max(0, Math.min(1, Number(v)))
    const rx = clamp01(region.x ?? 0)
    const ry = clamp01(region.y ?? 0)
    const rw = Math.max(0.01, Math.min(1 - rx, clamp01(region.w ?? 1)))
    const rh = Math.max(0.01, Math.min(1 - ry, clamp01(region.h ?? 1)))
    const sx = Math.round(rx * fullW)
    const sy = Math.round(ry * fullH)
    const sw = Math.max(1, Math.min(fullW - sx, Math.round(rw * fullW)))
    const sh = Math.max(1, Math.min(fullH - sy, Math.round(rh * fullH)))

    const cropped = createCanvas(sw, sh)
    const cctx = cropped.getContext('2d')
    cctx.fillStyle = '#ffffff'
    cctx.fillRect(0, 0, sw, sh)
    cctx.drawImage(canvas, sx, sy, sw, sh, 0, 0, sw, sh)

    return {
      png: cropped.toBuffer('image/png'),
      width: sw,
      height: sh,
      scale,
      fullWidth: fullW,
      fullHeight: fullH,
      inkRatio,
    }
  }

  async close() {
    if (this.destroyed) return
    this.destroyed = true
    this.pageCache.clear()
    try {
      await this.doc.destroy()
    } catch {
      /* 关闭失败不影响调用方,进程退出时会回收 */
    }
  }
}

/** 打开文档的选项,统一在这里构造,保证资源路径永远一致。 */
async function documentOptions(bytes) {
  const { lib, ...assets } = await loadPdfjs()
  return {
    lib,
    assets,
    params: {
      data: bytes,
      // 资源路径错了不会报错,只会画出空白页 —— 所以必须每次都显式给全
      ...assets,
      useSystemFonts: false,
      isEvalSupported: false,
      // 静音 pdf.js 的 console 警告(损坏对象、缺失字体等),由调用方按内容判断
      verbosity: lib.VerbosityLevel?.ERRORS ?? 0,
    },
  }
}

/** 文档缓存:同一路径在同一进程内只解析一次,按 mtime+size 失效。 */
const docCache = new Map()
const DOC_CACHE_MAX = 4

/**
 * 打开一个 PDF 文件(带进程内缓存)。
 *
 * @param {string} absolutePath
 * @returns {Promise<PdfFile>}
 */
export async function openPdf(absolutePath) {
  const stat = statSync(absolutePath)
  if (stat.size > MAX_PDF_BYTES) {
    throw new Error(`PDF 过大(${stat.size} 字节,上限 ${MAX_PDF_BYTES})`)
  }
  const cached = docCache.get(absolutePath)
  if (cached !== undefined && cached.stat.size === stat.size && cached.stat.mtimeMs === stat.mtimeMs) {
    return cached.file
  }
  if (cached !== undefined) {
    docCache.delete(absolutePath)
    await cached.file.close()
  }

  const bytes = new Uint8Array(readFileSync(absolutePath))
  const { lib, assets, params } = await documentOptions(bytes)
  let doc
  try {
    doc = await lib.getDocument(params).promise
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    if (/password/i.test(message)) {
      throw new Error(`该 PDF 已加密,需要密码才能打开: ${absolutePath}`)
    }
    throw new Error(`无法解析 PDF(${message}): ${absolutePath}`)
  }

  const file = new PdfFile(doc, lib, assets, absolutePath, { size: stat.size, mtimeMs: stat.mtimeMs })
  if (docCache.size >= DOC_CACHE_MAX) {
    const oldestKey = docCache.keys().next().value
    const oldest = docCache.get(oldestKey)
    docCache.delete(oldestKey)
    await oldest.file.close()
  }
  docCache.set(absolutePath, { stat: { size: stat.size, mtimeMs: stat.mtimeMs }, file })
  return file
}

/** 关闭并清除所有缓存文档(插件卸载时调用)。 */
export async function closeAllPdfs() {
  const files = [...docCache.values()].map((e) => e.file)
  docCache.clear()
  await Promise.all(files.map((f) => f.close().catch(() => {})))
}
