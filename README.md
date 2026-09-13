# docx-mcp

> 一个 MCP Server，让 AI 编码代理真正读懂和改写 Word 文档——**而不是把二进制倒成一堆字节**。

[![tests](https://img.shields.io/badge/tests-140%20passing-brightgreen)](#测试)
[![deps](https://img.shields.io/badge/runtime%20deps-2-blue)](#设计取舍)
[![license](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

---

## 它解决什么问题

AI 代理读写 `.docx` 时通常走两条烂路：要么把它当纯文本读（丢掉段落结构、样式、表格），
要么用通用库重写整个包（**改一个字，页眉、图片、批注、嵌入字体全乱**）。

`docx-mcp` 走第三条路：**在 OOXML 包内部做最小改写**。

- 读取按 1 起下标返回**段落**，带样式 id 与「是否在表格内」，模型可以直接寻址
- 修改只重写真正被改到的 `<w:t>` 文本节点
- ZIP 里**未被修改的分片按原始压缩字节逐字透传**

因此「改完用 Word / WPS 打开格式不乱」不是一句承诺，是**可测的字节级性质**——
见 [`test/tools.test.mjs`](test/tools.test.mjs) 的「字节级保真」一节：
一次编辑之后，除 `word/document.xml` 外**每一个分片都与原文件逐字节相同**。

---

## 安装与接入

无需安装，任何 MCP 客户端都可以直接拉起：

```jsonc
// Claude Code / Cursor / 其它 MCP 客户端
{
  "mcpServers": {
    "docx": {
      "command": "npx",
      "args": ["-y", "docx-mcp", "--root", "${workspaceFolder}"]
    }
  }
}
```

从源码跑：

```bash
git clone <repo> && cd docx-mcp
npm install
node bin/docx-mcp.js --root /path/to/workspace
```

### 命令行选项

| 选项 | 说明 |
|---|---|
| `--root <dir>` | 相对路径的解析根（默认进程 cwd） |
| `--allow-write <dir>` | 把写入限制在该目录内，可重复。**省略则不做额外限制** |
| `-h, --help` / `-v, --version` | 用法 / 版本 |

---

## 三个工具

### `docx_read` — 按段落下标读取

```
docx_read { path, mode?: "text" | "outline" | "tables", from?, to? }
```

返回段落总数、当前显示区间、是否截断，以及**逐条列出的段落正文**（只给计数等于什么都没读）。
大文档自动分页，截断时提示用 `from=` 续读。

### `docx_edit` — 定点修改并写回

```
docx_edit { path, output_path?, dry_run?, operations: [...] }
```

| 操作 | 作用 |
|---|---|
| `replace_text` | 跨格式 run 替换文本，**保留匹配起点所在 run 的格式**；跨制表符/换行的匹配被明确拒绝 |
| `replace_paragraph` | 整段重写，沿用首 run 格式 |
| `insert_paragraph_after` | 在指定下标后插入，可带样式 id |
| `delete_paragraph` | 删除段落（表格内退化为空段，因为单元格必须留一段） |
| `set_metadata` | 更新文档属性 |

所有 `index` 都指向 **`docx_read` 报告的那份原始文档**——多个操作一次性应用，
前面的操作不会让后面的下标移位。

- `dry_run: true` 只报告会改什么，**一个字节都不写**
- 原地修改时首次自动留一份 `<名字>.orig.docx` 一次性备份
- 写入走「同目录临时文件 + rename」原子落盘，中途失败不会留下写坏一半的文档

### `docx_create` — 从纯文本生成

目标已存在时**直接报错，绝不覆盖**——所以它没有标注 `destructiveHint`。

---

## 设计取舍

**为什么运行时只有两个依赖（`@modelcontextprotocol/sdk` + `zod`）。**
协议层用官方 SDK 而不是手写 JSON-RPC：正确性由参考实现保证，把复杂度留给真正的难点——
OOXML 的保真改写。而 OOXML 那一层（ZIP 容器、XML 扫描、文档模型）**全部自研、零依赖**，
用的是 `node:zlib` 的 `crc32` / `deflateRawSync` / `inflateRawSync`。

**核心与宿主分离。** `src/core/` 是纯 OOXML 库，不认识 MCP、不认识任何宿主框架；
`src/tools/` 是宿主无关的工具实现；`src/server.js` 才把它们接到 MCP 协议上。
同一份核心逻辑因此可以同时服务 MCP 客户端和别的宿主——**不重复实现**。

**错误走 `isError` 而不是抛异常。** 工具级失败返回 `isError: true` 加一句人能读懂的话，
让模型看到「为什么失败」并自行纠正；协议连接保持完好。
[`test/mcp-e2e.test.mjs`](test/mcp-e2e.test.mjs) 专门验证了「连续报错之后连接仍可用」。

**`--allow-write` 是可选的，不是默认强制的。** 它像普通本地 CLI 工具一样默认不设限，
但保留一个开关，让「只想让它改某个目录」成为一条命令行就能表达的事。

---

## 测试

```bash
npm test
```

**140 项，三个套件分工：**

| 套件 | 项数 | 覆盖 |
|---|---|---|
| `test/core.test.mjs` | 45 | 纯 OOXML 核心；含 `unzip -t` 与 **Python `zipfile` + `ElementTree` 独立解析器**交叉验证 |
| `test/tools.test.mjs` | 50 | 三个工具的实现、错误路径、字节级保真、写入围栏、路径解析 |
| `test/mcp-e2e.test.mjs` | 45 | **spawn 真实 stdio 子进程**，用官方 SDK 的 `Client` 连接，验证握手、`tools/list` schema、`tools/call` 往返、错误恢复、围栏、CLI |

协议测试刻意**不使用 in-memory transport 走捷径**——它要证明的正是
「任何标准 MCP 客户端都能挂上」，那就必须真的过一遍 stdio。

---

## 来源与致谢

`src/core/`（ZIP 容器、XML 扫描、文档模型）来自作者另一个项目 **dsh-docx-tool**
的 `lib/` 目录，逐字节复用——那份代码在同一套夹具上已有 45 项回归测试。
本仓库把它从「某个特定宿主的插件」提升为「任何 MCP 客户端可用的独立服务」，
并补上了协议层、围栏层与端到端测试。

## License

MIT
