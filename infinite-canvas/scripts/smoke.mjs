import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const serverEntry = path.join(rootDir, "dist", "server.mjs");
const dashboardFixture = path.join(rootDir, "examples", "editorial-dashboard");
const codeArtFixture = path.join(rootDir, "examples", "code-art-editorial");

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "ic-smoke-"));
const dataDir = path.join(tmpRoot, "data");

// 模拟无 MCP Apps UI 能力的通用 MCP 客户端（如 OpenCode / Claude Code CLI / Codex）
const transport = new StdioClientTransport({
  command: process.execPath,
  args: [serverEntry, "--data-dir", dataDir],
});

const client = new Client(
  { name: "infinite-canvas-smoke", version: "0.2.1" },
  { capabilities: {} }
);

try {
  await client.connect(transport);

  // 1. 校验工具清单（5 个：2 模型可见 + 3 app-only）及 _meta 权限配置
  const { tools } = await client.listTools();
  assert.equal(tools.length, 5, `期望 5 个工具，实际为 ${tools.length}`);

  const toolByName = new Map(tools.map((t) => [t.name, t]));
  const openTool = toolByName.get("open_design");
  const feedbackTool = toolByName.get("read_feedback");
  const loadTool = toolByName.get("app_load_project");
  const saveTool = toolByName.get("app_save_tweaks");
  const submitTool = toolByName.get("app_submit_feedback");
  assert.ok(openTool && feedbackTool && loadTool && saveTool && submitTool, "缺少必需工具");

  assert.equal(openTool._meta?.ui?.resourceUri, "ui://infinite-canvas/app.html");
  const entrypoints = openTool._meta?.["com.google.antigravity/ui"]?.entrypoints || [];
  const epTypes = entrypoints.map((e) => e.type).sort();
  assert.deepEqual(epTypes, ["aux_pane", "global"], "open_design 必须声明 aux_pane 与 global 入口");
  assert.ok(
    entrypoints.every((e) => e.title === "Infinite Canvas"),
    "入口标题必须为英文 Infinite Canvas"
  );

  assert.deepEqual(loadTool._meta?.ui?.visibility, ["app"], "app_load_project 必须为 app-only");
  assert.deepEqual(saveTool._meta?.ui?.visibility, ["app"], "app_save_tweaks 必须为 app-only");
  assert.deepEqual(submitTool._meta?.ui?.visibility, ["app"], "app_submit_feedback 必须为 app-only");
  console.log("[PASS] 1. 工具数量、Infinite Canvas 入口与 visibility 校验通过");

  // 2. 校验 resources/read 返回正确的 MCP App MIME、英文标题且无外链脚本
  const resRead = await client.readResource({ uri: "ui://infinite-canvas/app.html" });
  assert.equal(resRead.contents.length, 1);
  assert.equal(resRead.contents[0].mimeType, "text/html;profile=mcp-app");
  const appHtml = resRead.contents[0].text;
  assert.ok(appHtml && appHtml.length > 1000);
  assert.ok(appHtml.includes("<title>Infinite Canvas</title>"), "前端标题应为 Infinite Canvas");
  assert.ok(!/<script[^>]+src=/i.test(appHtml), "单文件 dist/app.html 不应包含外部 script src");
  console.log("[PASS] 2. UI 资源 MIME、英文标题与单文件构建校验通过");

  // 3. 空参数调用 open_design({}) 返回 recent 数组与回环 previewUrl
  const emptyOpen = await client.callTool({ name: "open_design", arguments: {} });
  assert.ok(!emptyOpen.isError, "空参数调用 open_design 不应报错");
  assert.ok(Array.isArray(emptyOpen.structuredContent?.recent), "空参数调用必须返回 recent 数组");
  assert.match(
    String(emptyOpen.structuredContent?.previewUrl || ""),
    /^http:\/\/127\.0\.0\.1:\d+\//,
    "非 MCP Apps 客户端应自动返回本地回环 previewUrl"
  );
  console.log("[PASS] 3. open_design({}) 空状态与自动回环预览 URL 校验通过");

  // 4. 打开中文路径下的示例夹具并实测访问返回的 previewUrl
  const openFixture = await client.callTool({
    name: "open_design",
    arguments: { project: dashboardFixture },
  });
  assert.ok(!openFixture.isError, `打开夹具失败：${openFixture.content?.[0]?.text}`);
  assert.equal(openFixture.structuredContent?.manifest?.title, "订阅数据仪表盘");
  assert.ok(!openFixture.structuredContent?.screens, "open_design 不应携带大段 HTML");
  const previewUrl = openFixture.structuredContent?.previewUrl;
  assert.ok(previewUrl, "非 UI 客户端应返回 previewUrl");
  const httpRes = await fetch(previewUrl);
  assert.equal(httpRes.status, 200, "回环预览 URL 应返回 HTTP 200");
  const httpHtml = await httpRes.text();
  assert.ok(httpHtml.includes("Infinite Canvas"), "回环预览页应返回 Infinite Canvas 前端");
  console.log("[PASS] 4. open_design(中文路径夹具) 与回环 HTTP 预览实测通过");

  // 5. app_load_project 内联本地 PNG 示例与零位图代码绘示例
  const loaded = await client.callTool({
    name: "app_load_project",
    arguments: { project: dashboardFixture },
  });
  assert.ok(!loaded.isError, `加载夹具失败：${loaded.content?.[0]?.text}`);
  const sc = loaded.structuredContent;
  assert.equal(sc.screens.length, 1);
  const html = sc.screens[0].html;
  assert.equal(sc.warnings.length, 0, `示例夹具不应有警告：${sc.warnings.join("; ")}`);
  assert.ok(!/<link[^>]+href=["']\.\//i.test(html), "残留了本地 <link href>");
  assert.ok(!/<script[^>]+src=["']\.\//i.test(html), "残留了本地 <script src>");
  assert.ok(!/<img[^>]+src=["']\.\//i.test(html), "残留了本地 <img src>");
  assert.ok(html.includes("data:image/png;base64,"), "本地图片未内联为 data:image/png");

  const loadedCodeArt = await client.callTool({
    name: "app_load_project",
    arguments: { project: codeArtFixture },
  });
  assert.ok(!loadedCodeArt.isError, `加载代码绘夹具失败：${loadedCodeArt.content?.[0]?.text}`);
  const artSc = loadedCodeArt.structuredContent;
  assert.equal(artSc.warnings.length, 0, `代码绘夹具不应有警告：${artSc.warnings.join("; ")}`);
  assert.ok(artSc.screens[0].html.includes('data-visual="code-svg"'), "缺少内联 SVG 视觉标记");
  assert.ok(artSc.screens[0].html.includes("infinite-canvas:tweaks"), "缺少程序化 Canvas 调参监听");
  assert.ok(!/<script[^>]+src=["']\.\//i.test(artSc.screens[0].html), "程序化脚本未内联");
  console.log("[PASS] 5. PNG 位图与零位图代码绘示例资源内联校验通过");

  // 6. 在夹具副本上测试 app_save_tweaks 与批注提交/读取闭环
  const copyDir = path.join(tmpRoot, "中文副本-dashboard");
  fs.cpSync(dashboardFixture, copyDir, { recursive: true });
  const htmlBefore = fs.readFileSync(path.join(copyDir, "index.html"));

  const saved = await client.callTool({
    name: "app_save_tweaks",
    arguments: {
      project: copyDir,
      values: { radius: 4, gap: "2.25rem", grain: "off", accent: "#9E4428" },
    },
  });
  assert.ok(!saved.isError, `合法保存失败：${saved.content?.[0]?.text}`);
  const savedManifest = JSON.parse(fs.readFileSync(path.join(copyDir, "design.json"), "utf8"));
  assert.equal(savedManifest.tweaks.find((t) => t.id === "radius").value, 4);
  const htmlAfter = fs.readFileSync(path.join(copyDir, "index.html"));
  assert.ok(htmlBefore.equals(htmlAfter), "保存调节项不应改动任何 HTML 字节");

  const rejected = await client.callTool({
    name: "app_save_tweaks",
    arguments: { project: copyDir, values: { radius: 99 } },
  });
  assert.equal(rejected.isError, true, "超出范围的 range 值必须被拒绝");

  const submitted = await client.callTool({
    name: "app_submit_feedback",
    arguments: {
      project: copyDir,
      annotations: [
        {
          screenFile: "index.html",
          screenName: "总览",
          kind: "图形",
          carrier: "svg",
          selector: "figure.visual-frame > svg",
          snippet: "alt: 包豪斯构图",
          comment: "拱门占比放大 15%，橄榄块向右移一点",
        },
      ],
    },
  });
  assert.ok(!submitted.isError, "暂存批注不应报错");

  const readBack = await client.callTool({
    name: "read_feedback",
    arguments: { project: copyDir, clear: true },
  });
  assert.ok(!readBack.isError, "读取批注不应报错");
  assert.equal(readBack.structuredContent?.annotations?.length, 1);
  assert.equal(readBack.structuredContent?.cleared, true);
  assert.ok(
    readBack.content[0].text.includes("图形/svg"),
    "read_feedback 文本应保留代码绘载体标签"
  );

  const readAgain = await client.callTool({
    name: "read_feedback",
    arguments: { project: copyDir },
  });
  assert.equal(readAgain.structuredContent?.annotations?.length, 0, "clear=true 后队列应为空");
  console.log("[PASS] 6. Tweaks 原子保存、越界拒绝与批注暂存/消费闭环通过");

  // 7. 越界引用（../）不得被读取，应进入 warnings
  const escapeDir = path.join(tmpRoot, "escape-project");
  fs.mkdirSync(escapeDir, { recursive: true });
  const secretFile = path.join(tmpRoot, "secret.txt");
  fs.writeFileSync(secretFile, "TOP_SECRET_MARKER", "utf8");
  fs.writeFileSync(
    path.join(escapeDir, "design.json"),
    JSON.stringify({
      title: "越界测试",
      surface: "web",
      theme: "theme-editorial",
      brief: null,
      screens: [{ file: "index.html", name: "测试页" }],
      tweaks: [],
    }),
    "utf8"
  );
  fs.writeFileSync(
    path.join(escapeDir, "index.html"),
    `<!doctype html><html><head><link rel="stylesheet" href="../secret.txt"><script src="../secret.txt"></script></head><body><img src="../secret.txt" alt="x"></body></html>`,
    "utf8"
  );
  const escRes = await client.callTool({
    name: "app_load_project",
    arguments: { project: escapeDir },
  });
  assert.ok(!escRes.isError);
  const escHtml = escRes.structuredContent.screens[0].html;
  const escWarnings = escRes.structuredContent.warnings;
  assert.ok(!escHtml.includes("TOP_SECRET_MARKER"), "安全漏洞：越界文件被读取！");
  assert.ok(escWarnings.length >= 3, `期望至少 3 条越界警告，实际为 ${escWarnings.length}`);
  console.log("[PASS] 7. 越界路径防护与 warnings 校验通过");

  console.log("\nMCP 全部 7 项冒烟断言通过！");
} finally {
  await client.close();
  fs.rmSync(tmpRoot, { recursive: true, force: true });
}
