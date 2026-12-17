import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createCanvasHttpController, createLoopbackPreviewServer } from "../server/http-api.mjs";
import * as dshPlugin from "../dsh/index.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const appHtmlPath = path.join(rootDir, "dist", "app.html");
const codeArtFixture = path.join(rootDir, "examples", "code-art-editorial");

/**
 * 递归校验 JSON Schema：每个 required 字段都必须存在于同级 properties 中（DSH 严格守卫）。
 */
function assertValidJsonSchema(schema, label) {
  if (!schema || typeof schema !== "object") return;
  if (Array.isArray(schema.required)) {
    const props = schema.properties && typeof schema.properties === "object" ? schema.properties : {};
    for (const key of schema.required) {
      assert.ok(
        Object.prototype.hasOwnProperty.call(props, key),
        `${label}: required 字段 "${key}" 不在 properties 中`
      );
    }
  }
  if (schema.properties && typeof schema.properties === "object") {
    for (const [k, v] of Object.entries(schema.properties)) {
      assertValidJsonSchema(v, `${label}.properties.${k}`);
    }
  }
  if (schema.items) {
    assertValidJsonSchema(schema.items, `${label}.items`);
  }
}

function rawHttpRequest({ port, method = "GET", reqPath = "/", headers = {}, body = null }) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      { host: "127.0.0.1", port, method, path: reqPath, headers },
      (res) => {
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => {
          resolve({
            status: res.statusCode,
            headers: res.headers,
            text: Buffer.concat(chunks).toString("utf8"),
          });
        });
      }
    );
    req.on("error", reject);
    if (body) req.write(body);
    req.end();
  });
}

// 1. 清单与仓库规范校验
{
  const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, "package.json"), "utf8"));
  const agy = JSON.parse(fs.readFileSync(path.join(rootDir, ".antigravity-plugin", "plugin.json"), "utf8"));
  const claude = JSON.parse(fs.readFileSync(path.join(rootDir, ".claude-plugin", "plugin.json"), "utf8"));
  const mcpClaude = JSON.parse(fs.readFileSync(path.join(rootDir, ".mcp.json"), "utf8"));
  const mcpAgy = JSON.parse(fs.readFileSync(path.join(rootDir, "mcp_config.json"), "utf8"));

  assert.equal(pkg.name, "infinite-canvas");
  assert.equal(agy.name, "infinite-canvas");
  assert.equal(claude.name, "infinite-canvas");
  assert.equal(agy.displayName, "Infinite Canvas");
  assert.equal(agy.version, pkg.version);
  assert.equal(claude.version, pkg.version);
  assert.ok(mcpClaude.mcpServers?.["infinite-canvas"], "缺少 .mcp.json 配置");
  assert.ok(mcpAgy.mcpServers?.["infinite-canvas"], "缺少 mcp_config.json 配置");
  assert.ok(fs.existsSync(path.join(rootDir, "LICENSE")), "缺少 LICENSE 文件");
  assert.ok(fs.existsSync(path.join(rootDir, "cordis.patch.yml")), "缺少 cordis.patch.yml");
  assert.ok(fs.existsSync(appHtmlPath), "缺少 dist/app.html，请先运行 npm run build");

  const skillText = fs.readFileSync(path.join(rootDir, "skills", "infinite-canvas", "SKILL.md"), "utf8");
  assert.match(skillText, /^---\r?\nname:\s*infinite-canvas\r?\ndescription:\s*.+/m);
  console.log("[PASS] A. 多平台清单、版本号与 SKILL.md frontmatter 校验通过");
}

// 2. 回环 HTTP 安全守卫 + API + SSE 热刷新实测
{
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "ic-http-"));
  const copyDir = path.join(tmpDir, "code-art-copy");
  fs.cpSync(codeArtFixture, copyDir, { recursive: true });
  const srv = createLoopbackPreviewServer({
    dataDir: path.join(tmpDir, "data"),
    getAppHtmlPath: () => appHtmlPath,
    preferredPort: 0,
  });

  try {
    const started = await srv.ensureStarted();
    const port = started.port;

    // 2.1 拒绝非回环 Host（防 DNS 重绑定）
    const evil = await rawHttpRequest({
      port,
      reqPath: "/api/state",
      headers: { host: "evil.example.com" },
    });
    assert.equal(evil.status, 403, "非回环 Host 头必须返回 403");

    // 2.2 加载代码绘项目 + 保存 Tweaks + 提交批注
    const loadRes = await rawHttpRequest({
      port,
      method: "POST",
      reqPath: "/api/load",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ project: copyDir }),
    });
    assert.equal(loadRes.status, 200);
    const loadJson = JSON.parse(loadRes.text);
    assert.equal(loadJson.manifest.title, "纸上几何 · 无生图代码绘示例");
    assert.equal(loadJson.warnings.length, 0);

    const tweakRes = await rawHttpRequest({
      port,
      method: "POST",
      reqPath: "/api/tweaks",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ project: copyDir, values: { density: 16, accent: "#43596B" } }),
    });
    assert.equal(tweakRes.status, 200);
    const savedManifest = JSON.parse(fs.readFileSync(path.join(copyDir, "design.json"), "utf8"));
    assert.equal(savedManifest.tweaks.find((t) => t.id === "density").value, 16);

    const fbRes = await rawHttpRequest({
      port,
      method: "POST",
      reqPath: "/api/feedback",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        project: copyDir,
        annotations: [
          {
            screenFile: "index.html",
            kind: "图形",
            carrier: "canvas",
            selector: "#art-canvas",
            snippet: "alt: 程序化调色刀",
            comment: "笔触色块稍微集中到中景区域",
          },
        ],
      }),
    });
    assert.equal(fbRes.status, 200);
    const fbJson = JSON.parse(fbRes.text);
    assert.equal(fbJson.submitted, 1);
    assert.ok(fbJson.text.includes("图形/canvas"));

    // 2.3 SSE 推送 reload 事件
    const sseReceived = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("SSE reload 超时")), 4000);
      const req = http.get({ host: "127.0.0.1", port, path: "/api/events" }, (res) => {
        let buf = "";
        res.on("data", (chunk) => {
          buf += chunk.toString("utf8");
          if (buf.includes("event: connected") && !buf.includes("event: reload")) {
            srv.notifyProjectUpdated(copyDir, loadJson.manifest);
          }
          if (buf.includes("event: reload")) {
            clearTimeout(timer);
            req.destroy();
            resolve(buf);
          }
        });
      });
      req.on("error", (err) => {
        if (err.code !== "ECONNRESET") {
          clearTimeout(timer);
          reject(err);
        }
      });
    });
    assert.ok(sseReceived.includes("event: reload"));
    console.log("[PASS] B. 回环 Host 守卫、HTTP API 与 SSE 热刷新测试通过");
  } finally {
    await srv.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

// 3. DSH 插件导出守卫、Schema 校验与双环境运行测试（web + headless）
{
  assert.equal("default" in dshPlugin, false, "DSH 插件入口禁止 default 导出");
  assert.equal(dshPlugin.name, "infinite-canvas");
  assert.deepEqual(dshPlugin.inject, ["tools"]);
  assert.equal(typeof dshPlugin.apply, "function");

  assertValidJsonSchema(dshPlugin.OPEN_DESIGN_SCHEMA.parameters, "open_design.parameters");
  assertValidJsonSchema(dshPlugin.OPEN_DESIGN_SCHEMA.output, "open_design.output");
  assertValidJsonSchema(dshPlugin.READ_FEEDBACK_SCHEMA.parameters, "read_feedback.parameters");
  assertValidJsonSchema(dshPlugin.READ_FEEDBACK_SCHEMA.output, "read_feedback.output");

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "ic-dsh-unit-"));
  const prevEnv = process.env.INFINITE_CANVAS_DATA_DIR;
  process.env.INFINITE_CANVAS_DATA_DIR = path.join(tmpDir, "dsh-data");

  try {
    // 3.1 模拟 DSH Web profile（模拟真实 Cordis Proxy：未 inject 的属性直读即抛错）
    const tools = new Map();
    const routes = [];
    const skillsRegistered = [];
    const disposers = [];
    const webServerImpl = {
      register: (r) => {
        routes.push(r);
        return () => {};
      },
    };
    const webCtx = new Proxy(
      {
        tools: { register: (def) => tools.set(def.name, def) },
        get: (svc) => {
          if (svc === "webServer") return webServerImpl;
          if (svc === "skills") return { register: (s) => skillsRegistered.push(s) };
          return undefined;
        },
        effect: (fn) => {
          const d = fn();
          if (typeof d === "function") disposers.push(d);
        },
      },
      {
        get(target, prop) {
          if (prop === "webServer" || prop === "skills") {
            throw new Error(`cannot get property "${String(prop)}" without inject`);
          }
          return target[prop];
        },
      }
    );
    dshPlugin.apply(webCtx);
    assert.equal(tools.size, 2);
    assert.equal(routes.length, 1);
    assert.equal(routes[0].path, "/plugins/infinite-canvas");
    assert.equal(skillsRegistered.length, 1);
    assert.equal(skillsRegistered[0].name, "infinite-canvas");

    const openOut = await tools.get("open_design").execute({ project: codeArtFixture }, {});
    assert.equal(openOut.ok, true);
    assert.ok(openOut.message.includes("右侧栏"));
    const rendered = tools.get("open_design").output.render({}, openOut);
    assert.equal(rendered[0].type, "text");

    // 验证 DSH 路由前缀能正确返回 app HTML
    const fakeReq = { method: "GET", url: "/plugins/infinite-canvas/app", headers: { host: "127.0.0.1:3000" } };
    let capturedStatus = 0;
    let capturedBody = "";
    const fakeRes = {
      setHeader() {},
      end(body) {
        capturedStatus = this.statusCode;
        capturedBody = String(body || "");
      },
    };
    await routes[0].handler(fakeReq, fakeRes);
    assert.equal(capturedStatus, 200);
    assert.ok(capturedBody.includes("Infinite Canvas"));
    for (const d of disposers) await d();

    // 3.2 模拟 DSH TUI/Headless profile（无 webServer）自动回退回环 URL
    const tuiTools = new Map();
    const tuiDisposers = [];
    const tuiCtx = {
      tools: { register: (def) => tuiTools.set(def.name, def) },
      get: () => undefined,
      effect: (fn) => {
        const d = fn();
        if (typeof d === "function") tuiDisposers.push(d);
      },
    };
    dshPlugin.apply(tuiCtx);
    const tuiOut = await tuiTools.get("open_design").execute({ project: codeArtFixture }, {});
    assert.equal(tuiOut.ok, true);
    assert.match(tuiOut.previewUrl || "", /^http:\/\/127\.0\.0\.1:\d+\//);
    for (const d of tuiDisposers) await d();

    // 3.3 确认 dsh/client.js 语法合法且使用官方 ModuleLoader 槽位注册
    const clientCode = fs.readFileSync(path.join(rootDir, "dsh", "client.js"), "utf8");
    assert.ok(
      clientCode.includes("sidebar.panellist") &&
      clientCode.includes("sidebar.right.pane.tab") &&
      clientCode.includes("sidebarRightTabs.register") &&
      clientCode.includes("window.__ModuleLoader__.load")
    );
    console.log("[PASS] C. DSH 导出守卫、Schema 校验、Web/TUI 双环境运行与清理通过");
  } finally {
    if (prevEnv === undefined) delete process.env.INFINITE_CANVAS_DATA_DIR;
    else process.env.INFINITE_CANVAS_DATA_DIR = prevEnv;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

// 4. 串联运行完整 MCP stdio 冒烟测试 + CLI --version
{
  const ver = spawnSync(process.execPath, [path.join(rootDir, "dist", "server.mjs"), "--version"], {
    encoding: "utf8",
  });
  assert.equal(ver.status, 0);
  assert.equal(ver.stdout.trim(), "0.2.1");

  const smoke = spawnSync(process.execPath, [path.join(rootDir, "scripts", "smoke.mjs")], {
    stdio: "inherit",
  });
  assert.equal(smoke.status, 0, "scripts/smoke.mjs 失败");
  console.log("[PASS] D. CLI 与 MCP stdio 冒烟测试全部通过");
}
