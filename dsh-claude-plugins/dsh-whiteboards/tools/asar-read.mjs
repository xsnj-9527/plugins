// Minimal ASAR reader: list or extract files from the packaged app without Electron.
// Usage: node asar-read.mjs <asar> list [filter] | cat <path> | extract <path> <out>
import { open } from 'node:fs/promises'

const [archive, command, ...rest] = process.argv.slice(2)
const handle = await open(archive, 'r')
try {
  const head = Buffer.alloc(16)
  await handle.read(head, 0, 16, 0)
  const headerSize = head.readUInt32LE(4)
  const jsonSize = head.readUInt32LE(12)
  const headerBuf = Buffer.alloc(jsonSize)
  await handle.read(headerBuf, 0, jsonSize, 16)
  const header = JSON.parse(headerBuf.toString('utf8'))
  const dataStart = 8 + headerSize

  const walk = (node, prefix, out) => {
    for (const [name, child] of Object.entries(node.files || {})) {
      const full = prefix ? `${prefix}/${name}` : name
      if (child.files) walk(child, full, out)
      else out.push({ path: full, size: child.size, offset: Number(child.offset) })
    }
  }
  const files = []
  walk(header, '', files)

  if (command === 'list') {
    const filter = rest[0] || ''
    for (const file of files.filter((entry) => entry.path.includes(filter))) console.log(file.path, file.size)
  } else if (command === 'cat') {
    const file = files.find((entry) => entry.path === rest[0])
    if (!file) throw new Error(`not found: ${rest[0]}`)
    const buffer = Buffer.alloc(file.size)
    await handle.read(buffer, 0, file.size, dataStart + file.offset)
    process.stdout.write(buffer)
  } else if (command === 'grep') {
    const pattern = new RegExp(rest[0])
    for (const file of files.filter((entry) => entry.path.includes(rest[1] || ''))) {
      const buffer = Buffer.alloc(file.size)
      await handle.read(buffer, 0, file.size, dataStart + file.offset)
      const text = buffer.toString('utf8')
      const index = text.search(pattern)
      if (index >= 0) console.log(file.path, '::', text.slice(Math.max(0, index - 120), index + 200).replace(/\s+/g, ' '))
    }
  }
} finally {
  await handle.close()
}
