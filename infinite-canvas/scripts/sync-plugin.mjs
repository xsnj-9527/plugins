import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const targetDir = path.join(os.homedir(), ".gemini", "config", "plugins", "infinite-canvas");

const entries = [
  ".antigravity-plugin",
  "assets",
  "dist",
  "skills",
  "mcp_config.json",
  "README.md",
  "LICENSE",
];

fs.mkdirSync(targetDir, { recursive: true });
for (const rel of entries) {
  const src = path.join(rootDir, rel);
  const dst = path.join(targetDir, rel);
  if (!fs.existsSync(src)) continue;
  fs.cpSync(src, dst, { recursive: true, force: true });
}

console.log(`[infinite-canvas] 已同步运行时文件到 ${targetDir}`);
