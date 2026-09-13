/**
 * 原子写入：先写同目录临时文件，再 rename 覆盖。
 * 中途失败不会留下写坏一半的文档。
 *
 * 来源：dsh-docx-tool/lib/fence.js 中的 writeFileAtomic（逐字复用该函数体，
 * 只去掉宿主沙箱策略部分——那一层在 MCP 侧由 --allow-write 围栏替代）。
 */
import { renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

export function writeFileAtomic(absolutePath, bytes) {
  const tmp = join(dirname(absolutePath), `.${Date.now().toString(36)}-${process.pid.toString(36)}.docx.tmp`)
  try {
    writeFileSync(tmp, bytes)
    renameSync(tmp, absolutePath)
  } catch (error) {
    try { unlinkSync(tmp) } catch { /* 清理失败不掩盖原始错误 */ }
    throw error
  }
}
