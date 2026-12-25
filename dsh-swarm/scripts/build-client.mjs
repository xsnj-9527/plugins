// @ts-check
/**
 * 客户端开发期打包脚本：将 src/client/index.js 打包为 DSH Web Client 所需的
 * `window.__ModuleLoader__.load({ id: "dsh-swarm", factory: (require) => ... })` 单文件产物 `lib/client.js`。
 * 运行时零外部依赖，React 与 react/jsx-runtime 由宿主 ModuleLoader 提供。
 */

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const entryFile = path.join(rootDir, 'src', 'client', 'index.js');
const outFile = path.join(rootDir, 'lib', 'client.js');

async function loadEsbuild() {
  const candidates = [
    path.join(rootDir, 'node_modules', 'esbuild', 'lib', 'main.js'),
    path.join(process.env.USERPROFILE || '', 'dsh-plugin-sources', 'plugins', 'infinite-canvas', 'node_modules', 'esbuild', 'lib', 'main.js'),
  ];
  try {
    return await import('esbuild');
  } catch {}
  const req = createRequire(import.meta.url);
  for (const c of candidates) {
    if (c && fs.existsSync(c)) {
      return req(c);
    }
  }
  throw new Error('Could not locate esbuild. Install esbuild as a devDependency or set NODE_PATH.');
}

async function main() {
  const esbuild = await loadEsbuild();
  const result = await esbuild.build({
    entryPoints: [entryFile],
    bundle: true,
    write: false,
    format: 'cjs',
    platform: 'browser',
    target: ['es2022'],
    jsx: 'automatic',
    jsxImportSource: 'react',
    loader: { '.js': 'jsx' },
    external: ['react', 'react/jsx-runtime'],
    minify: false,
    charset: 'utf8',
    legalComments: 'none',
  });

  const bundled = result.outputFiles[0].text;
  const wrapped = [
    '// Built from src/client/index.js for DeepSeek Harness ModuleLoader (do not edit manually).',
    'window.__ModuleLoader__.load({',
    '  id: "dsh-swarm",',
    '  factory: (require) => {',
    '    var module = { exports: {} };',
    '    var exports = module.exports;',
    bundled,
    '    return module.exports;',
    '  }',
    '});',
    '',
  ].join('\n');

  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, wrapped, 'utf8');
  console.log(`[build-client] wrote ${path.relative(rootDir, outFile)} (${Buffer.byteLength(wrapped, 'utf8')} bytes)`);
}

main().catch((err) => {
  console.error('[build-client] failed:', err);
  process.exit(1);
});
