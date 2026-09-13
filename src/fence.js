/**
 * 写入围栏。
 *
 * 在 dsh-docx-tool 里，这一层读的是宿主注入的 sandboxPolicy（mode / workspaceRoot /
 * writableRoots）。MCP Server 没有宿主，所以这里换成由命令行参数驱动的等价实现：
 *
 *   --root <dir>         相对路径的解析根（默认进程 cwd）
 *   --allow-write <dir>  可重复；给出后，写入被限制在这些根之内（--root 始终允许）
 *
 * 未给 --allow-write 时不做额外限制——与一个普通的本地 CLI 工具行为一致，
 * 但保留这个开关，让「只想让它改某个目录」成为一条命令行就能表达的事。
 */
import { existsSync, realpathSync } from 'node:fs'
import { dirname, isAbsolute, join, resolve, sep } from 'node:path'

/**
 * 规范化到真实路径。目标不存在时，向下找到最深的已存在祖先做 realpath，
 * 再把剩下的片段接回去——这样对待创建的文件也能得到稳定的判定结果。
 */
export function canonicalPath(target) {
  const abs = isAbsolute(target) ? target : resolve(target)
  if (existsSync(abs)) return realpathSync(abs)

  const parts = []
  let head = abs
  for (;;) {
    const parent = dirname(head)
    if (parent === head) return abs // 到根了还没有存在的祖先
    parts.unshift(head.slice(parent.length + (parent.endsWith(sep) ? 0 : 1)))
    head = parent
    if (existsSync(head)) return join(realpathSync(head), ...parts)
  }
}

function isContained(target, root) {
  return target === root || target.startsWith(root.endsWith(sep) ? root : root + sep)
}

export function makeFence({ root, allowWrite } = {}) {
  const resolvedRoot = canonicalPath(root ?? process.cwd())
  const roots = (allowWrite ?? []).map((r) => canonicalPath(resolve(resolvedRoot, r)))

  return {
    /** 相对路径的解析根 */
    root: resolvedRoot,

    /** 把用户给的路径解析成绝对路径 */
    resolvePath(raw) {
      if (typeof raw !== 'string' || raw.trim().length === 0) {
        throw new Error('path 不能为空')
      }
      return isAbsolute(raw) ? raw : resolve(resolvedRoot, raw)
    },

    /** 不允许写时抛出带指引的错误 */
    assertWritable(absolutePath) {
      if (roots.length === 0) return // 未开启限制
      const target = canonicalPath(absolutePath)
      if (roots.some((r) => isContained(target, r))) return
      throw new Error(
        `目标不在允许写入的范围内：${absolutePath}\n`
        + `允许的根：${roots.join(', ')}\n`
        + '（由 --allow-write 指定；去掉该参数即不做限制）',
      )
    },
  }
}
