/**
 * 零依赖 ZIP 读写,面向 OOXML(.docx)的**保真**需求。
 *
 * 核心设计:读的时候把每个分片的「原始压缩字节」一并留存,写的时候
 *   * 被改动过的分片 → 重新压缩
 *   * 没被碰过的分片 → 原始压缩字节**逐字节透传**
 * 这样除了我们确实修改过的那一个分片,包里其它内容(样式、图片、页眉页脚、
 * 批注、嵌入字体……)在字节层面完全不变 —— 这是「改完 Word/WPS 打开格式不乱」
 * 的根本保证。
 *
 * 用 node:zlib 的 crc32 / deflateRawSync / inflateRawSync 实现,不依赖任何三方库。
 * @module dsh-docx-tool/zip
 */

import { crc32, deflateRawSync, inflateRawSync } from 'node:zlib'

const SIG_LOCAL = 0x04034b50
const SIG_CENTRAL = 0x02014b50
const SIG_EOCD = 0x06054b50

/** 压缩方法:0 = 原样存储,8 = deflate。 */
const METHOD_STORE = 0
const METHOD_DEFLATE = 8

/** 本地文件头/data descriptor 标志位。 */
const FLAG_DATA_DESCRIPTOR = 0x0008
const FLAG_ENCRYPTED = 0x0001

/** 从尾部向前找 EOCD(结尾最多允许 64KB 注释)。 */
function findEocd(buf) {
  const min = Math.max(0, buf.length - 0xffff - 22)
  for (let p = buf.length - 22; p >= min; p--) {
    if (buf.readUInt32LE(p) === SIG_EOCD) return p
  }
  throw new Error('不是有效的 ZIP/DOCX:找不到中央目录结尾记录')
}

/**
 * 解析 ZIP。只读中央目录(它才是权威),逐个定位本地文件头取压缩数据。
 * @param {Buffer} buf 完整文件字节
 * @returns {{ entries: object[], byName: Map<string, object> }}
 */
export function readZip(buf) {
  if (!Buffer.isBuffer(buf)) throw new TypeError('readZip 需要 Buffer')
  const eocd = findEocd(buf)
  const count = buf.readUInt16LE(eocd + 10)
  const cdOffset = buf.readUInt32LE(eocd + 16)
  const cdSize = buf.readUInt32LE(eocd + 12)

  if (count === 0xffff || cdOffset === 0xffffffff || cdSize === 0xffffffff) {
    throw new Error('不支持 ZIP64 格式的 .docx')
  }
  if (cdOffset + cdSize > buf.length) throw new Error('中央目录越界,文件可能已损坏')

  const entries = []
  const byName = new Map()
  let off = cdOffset

  for (let i = 0; i < count; i++) {
    if (buf.readUInt32LE(off) !== SIG_CENTRAL) {
      throw new Error(`中央目录第 ${i} 项签名错误,文件已损坏`)
    }
    const flags = buf.readUInt16LE(off + 8)
    const method = buf.readUInt16LE(off + 10)
    const time = buf.readUInt16LE(off + 12)
    const date = buf.readUInt16LE(off + 14)
    const entryCrc = buf.readUInt32LE(off + 16)
    const csize = buf.readUInt32LE(off + 20)
    const usize = buf.readUInt32LE(off + 24)
    const nameLen = buf.readUInt16LE(off + 28)
    const extraLen = buf.readUInt16LE(off + 30)
    const commentLen = buf.readUInt16LE(off + 32)
    const localOffset = buf.readUInt32LE(off + 42)
    const name = buf.toString('utf8', off + 46, off + 46 + nameLen)

    if (csize === 0xffffffff || usize === 0xffffffff || localOffset === 0xffffffff) {
      throw new Error(`不支持 ZIP64 格式的分片: ${name}`)
    }
    if ((flags & FLAG_ENCRYPTED) !== 0) {
      throw new Error('不支持加密的 .docx')
    }

    if (buf.readUInt32LE(localOffset) !== SIG_LOCAL) {
      throw new Error(`分片 ${name} 的本地文件头损坏`)
    }
    const lNameLen = buf.readUInt16LE(localOffset + 26)
    const lExtraLen = buf.readUInt16LE(localOffset + 28)
    const dataStart = localOffset + 30 + lNameLen + lExtraLen
    if (dataStart + csize > buf.length) throw new Error(`分片 ${name} 的数据越界`)

    const entry = {
      name,
      method,
      flags,
      time,
      date,
      crc: entryCrc >>> 0,
      csize,
      usize,
      /** 原始压缩字节 —— 未改动时原样写回 */
      raw: buf.subarray(dataStart, dataStart + csize),
    }
    entries.push(entry)
    byName.set(name, entry)

    off += 46 + nameLen + extraLen + commentLen
  }

  return { entries, byName }
}

/**
 * 解出一个分片的明文内容。
 * @param {object} entry readZip 返回的分片
 * @returns {Buffer}
 */
export function entryData(entry) {
  if (entry.method === METHOD_STORE) return Buffer.from(entry.raw)
  if (entry.method === METHOD_DEFLATE) {
    const out = inflateRawSync(entry.raw)
    if (out.length !== entry.usize) {
      throw new Error(`分片 ${entry.name} 解压后长度不符(期望 ${entry.usize},实际 ${out.length})`)
    }
    return out
  }
  throw new Error(`分片 ${entry.name} 使用了不支持的压缩方法 ${entry.method}`)
}

/** 按名取分片内容(文本分片解成 utf8 字符串)。 */
export function readEntryText(archive, name) {
  const entry = archive.byName.get(name)
  if (entry === undefined) return undefined
  return entryData(entry).toString('utf8')
}

/**
 * 重新打包 ZIP。
 *
 * 未出现在 replacements 里的分片,其**原始压缩字节原样透传**;
 * additions 用于补出原本不存在的分片(例如给老文档补 docProps/core.xml)。
 *
 * @param {object[]} entries readZip 返回的分片列表(顺序即写出的顺序)
 * @param {Map<string, Buffer|string>} [replacements] 分片名 → 新内容
 * @param {Map<string, Buffer|string>} [additions] 新增分片(已存在的同名分片会被忽略)
 * @returns {Buffer} 完整 ZIP 字节
 */
export function writeZip(entries, replacements, additions) {
  const localChunks = []
  const centralChunks = []
  let offset = 0
  let count = 0

  /** 写出一个分片,返回是否写出。 */
  const emit = (name, method, raw, outCrc, csize, usize, time, date, flags) => {
    const nameBuf = Buffer.from(name, 'utf8')

    const lh = Buffer.alloc(30)
    lh.writeUInt32LE(SIG_LOCAL, 0)
    lh.writeUInt16LE(20, 4)            // 需要解压的版本
    lh.writeUInt16LE(flags, 6)
    lh.writeUInt16LE(method, 8)
    lh.writeUInt16LE(time, 10)
    lh.writeUInt16LE(date, 12)
    lh.writeUInt32LE(outCrc, 14)
    lh.writeUInt32LE(csize, 18)
    lh.writeUInt32LE(usize, 22)
    lh.writeUInt16LE(nameBuf.length, 26)
    lh.writeUInt16LE(0, 28)            // 不写本地 extra 字段
    localChunks.push(lh, nameBuf, raw)

    const ch = Buffer.alloc(46)
    ch.writeUInt32LE(SIG_CENTRAL, 0)
    ch.writeUInt16LE(20, 4)            // 创建版本
    ch.writeUInt16LE(20, 6)            // 需要版本
    ch.writeUInt16LE(flags, 8)
    ch.writeUInt16LE(method, 10)
    ch.writeUInt16LE(time, 12)
    ch.writeUInt16LE(date, 14)
    ch.writeUInt32LE(outCrc, 16)
    ch.writeUInt32LE(csize, 20)
    ch.writeUInt32LE(usize, 24)
    ch.writeUInt16LE(nameBuf.length, 28)
    ch.writeUInt16LE(0, 30)            // extra
    ch.writeUInt16LE(0, 32)            // comment
    ch.writeUInt16LE(0, 34)            // 起始磁盘
    ch.writeUInt16LE(0, 36)            // 内部属性
    ch.writeUInt32LE(0, 38)            // 外部属性
    ch.writeUInt32LE(offset, 42)
    centralChunks.push(ch, nameBuf)

    offset += lh.length + nameBuf.length + raw.length
    count++
  }

  /** 压缩一段明文,选更小的存法。 */
  const compress = (plain) => {
    const deflated = deflateRawSync(plain, { level: 9 })
    return deflated.length < plain.length
      ? { method: METHOD_DEFLATE, raw: deflated }
      : { method: METHOD_STORE, raw: plain }
  }

  for (const entry of entries) {
    const replacement = replacements?.get(entry.name)
    // 重写时清掉 data descriptor 标志:尺寸直接写在本地头里
    const flags = entry.flags & ~FLAG_DATA_DESCRIPTOR

    if (replacement === undefined) {
      emit(entry.name, entry.method, entry.raw, entry.crc, entry.csize, entry.usize, entry.time, entry.date, flags)
      continue
    }
    const plain = Buffer.isBuffer(replacement) ? replacement : Buffer.from(replacement, 'utf8')
    const { method, raw } = compress(plain)
    emit(entry.name, method, raw, crc32(plain) >>> 0, raw.length, plain.length, entry.time, entry.date, flags)
  }

  if (additions !== undefined) {
    const existing = new Set(entries.map((e) => e.name))
    for (const [name, data] of additions) {
      if (existing.has(name)) continue
      const plain = Buffer.isBuffer(data) ? data : Buffer.from(data, 'utf8')
      const { method, raw } = compress(plain)
      emit(name, method, raw, crc32(plain) >>> 0, raw.length, plain.length, 0, 0x21, 0)
    }
  }

  const central = Buffer.concat(centralChunks)
  const eocd = Buffer.alloc(22)
  eocd.writeUInt32LE(SIG_EOCD, 0)
  eocd.writeUInt16LE(0, 4)             // 本磁盘号
  eocd.writeUInt16LE(0, 6)             // 中央目录起始磁盘
  eocd.writeUInt16LE(count, 8)
  eocd.writeUInt16LE(count, 10)
  eocd.writeUInt32LE(central.length, 12)
  eocd.writeUInt32LE(offset, 16)
  eocd.writeUInt16LE(0, 20)            // 注释长度

  return Buffer.concat([...localChunks, central, eocd])
}

/**
 * 从零构造一个 ZIP(用于 docx_create)。
 * @param {{name: string, data: Buffer|string}[]} files
 * @returns {Buffer}
 */
export function buildZip(files) {
  const entries = files.map((f) => ({
    name: f.name,
    method: METHOD_DEFLATE,
    flags: 0,
    time: 0,
    date: 0x21,          // 1980-01-01,占位值即可
    crc: 0,
    csize: 0,
    usize: 0,
    raw: Buffer.alloc(0),
  }))
  const replacements = new Map(files.map((f) => [f.name, Buffer.isBuffer(f.data) ? f.data : Buffer.from(f.data, 'utf8')]))
  return writeZip(entries, replacements)
}
