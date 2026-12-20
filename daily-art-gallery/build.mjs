import fs from "node:fs";
import path from "node:path";
import * as esbuild from "esbuild";

const root = process.cwd();
const outDir = path.join(root, "dist");
fs.mkdirSync(outDir, { recursive: true });

// 1. Bundle MCP server as single self-contained ESM file
await esbuild.build({
  entryPoints: ["src/server.mjs"],
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node20",
  outfile: "dist/server.mjs",
  banner: {
    js: 'import { createRequire as __cr } from "node:module"; const require = __cr(import.meta.url);',
  },
  logLevel: "info",
});

// 2. Bundle frontend app (with official @modelcontextprotocol/ext-apps SDK) as inline JS
const jsResult = await esbuild.build({
  entryPoints: ["src/app.mjs"],
  bundle: true,
  platform: "browser",
  format: "esm",
  target: "es2022",
  minify: true,
  write: false,
  logLevel: "info",
});
const bundledJs = jsResult.outputFiles[0].text;
const css = fs.readFileSync("src/app.css", "utf8");
const template = fs.readFileSync("src/index.html", "utf8");

// 使用函数替换避免 JS 里出现 $& 等特殊 replacement token
const html = template
  .replace("/*__INLINE_CSS__*/", () => css)
  .replace("/*__INLINE_JS__*/", () => bundledJs);

const outHtml = path.join(outDir, "app.html");
fs.writeFileSync(outHtml, html, "utf8");
console.log(`Built dist/app.html (${(Buffer.byteLength(html, "utf8") / 1024).toFixed(1)} KiB)`);
