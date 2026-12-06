/**
 * 一键跑全部测试。
 *
 * 三个套件分工：
 *   core.test.mjs     纯 OOXML 核心（ZIP / XML / 文档模型），含独立解析器交叉验证
 *   tools.test.mjs    三个 docx 工具的宿主无关实现 + 写入围栏
 *   pdf.test.mjs      四个 pdf 工具:文本层、扫描件、渲染成图、区域裁剪
 *   mcp-e2e.test.mjs  真 stdio 子进程 + 官方 SDK 客户端，验证协议互操作
 *   realworld.mjs     拿真实 Word / 扫描 PDF / 文本 PDF 跑一遍（找不到文件则跳过）
 */
import { spawnSync } from 'node:child_process'

const suites = [
  'test/core.test.mjs',
  'test/tools.test.mjs',
  'test/pdf.test.mjs',
  'test/mcp-e2e.test.mjs',
  'test/realworld.mjs',
]

let bad = 0
for (const file of suites) {
  const r = spawnSync(process.execPath, [file], { stdio: 'inherit' })
  if (r.status !== 0) bad += 1
}

console.log(bad === 0
  ? '\n全部测试套件通过。'
  : `\n有 ${bad} 个测试套件失败。`)
process.exit(bad === 0 ? 0 : 1)
