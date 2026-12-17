import { build as esbuild } from "esbuild";
import { build as viteBuild } from "vite";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

// 打包前端单文件，Vite 默认输出到 dist/index.html，再重命名为 dist/app.html
await viteBuild({
  configFile: path.join(rootDir, "vite.config.mjs"),
});

const builtIndex = path.join(rootDir, "dist", "index.html");
const targetApp = path.join(rootDir, "dist", "app.html");
if (fs.existsSync(builtIndex)) {
  if (fs.existsSync(targetApp)) fs.unlinkSync(targetApp);
  fs.renameSync(builtIndex, targetApp);
}

// 打包 MCP server 为零依赖单文件到 dist/server.mjs
// 使用 CJS banner 兼容打包进来的部分 CommonJS 依赖里的 require/dirname
await esbuild({
  entryPoints: [path.join(rootDir, "server", "index.mjs")],
  bundle: true,
  platform: "node",
  target: "node20",
  format: "esm",
  outfile: path.join(rootDir, "dist", "server.mjs"),
  banner: {
    js: 'import { createRequire as __createRequire } from "node:module"; const require = __createRequire(import.meta.url);',
  },
});

console.log("[infinite-canvas] 构建完成：dist/app.html 与 dist/server.mjs");
