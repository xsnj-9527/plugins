import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import {
  loadProjectBundle,
  saveProjectTweaks,
  loadRecentProjects,
  recordRecentProject,
  saveProjectFeedback,
  countPendingFeedback,
} from "./project.mjs";

const MAX_BODY_BYTES = 1024 * 1024;
const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "::1"]);

function isLoopbackHostHeader(hostHeader) {
  const raw = String(hostHeader || "")
    .trim()
    .toLowerCase();
  if (!raw) return false;
  // IPv6 bracketed host [::1]:port
  if (raw.startsWith("[")) {
    const end = raw.indexOf("]");
    if (end < 0) return false;
    return LOOPBACK_HOSTS.has(raw.slice(1, end));
  }
  const host = raw.replace(/:\d+$/, "");
  return LOOPBACK_HOSTS.has(host);
}

function parsePathnameAndQuery(rawUrl) {
  const str = String(rawUrl || "/");
  const qIdx = str.indexOf("?");
  const pathname = qIdx >= 0 ? str.slice(0, qIdx) : str;
  const query = new URLSearchParams(qIdx >= 0 ? str.slice(qIdx + 1) : "");
  return { pathname, query };
}

function sendJson(res, status, payload) {
  res.statusCode = status;
  res.setHeader("content-type", "application/json; charset=utf-8");
  res.setHeader("cache-control", "no-store");
  res.end(JSON.stringify(payload));
}

function readJsonBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    let size = 0;
    let settled = false;

    req.on("data", (chunk) => {
      if (settled) return;
      size += chunk.byteLength;
      if (size > MAX_BODY_BYTES) {
        settled = true;
        req.resume();
        resolve({ ok: false, status: 413, error: "请求体过大" });
        return;
      }
      chunks.push(chunk);
    });

    req.on("end", () => {
      if (settled) return;
      settled = true;
      const text = Buffer.concat(chunks, size).toString("utf8").trim();
      if (!text) {
        resolve({ ok: true, data: {} });
        return;
      }
      try {
        resolve({ ok: true, data: JSON.parse(text) });
      } catch {
        resolve({ ok: false, status: 400, error: "JSON 格式错误" });
      }
    });

    req.on("error", () => {
      if (settled) return;
      settled = true;
      resolve({ ok: false, status: 400, error: "读取请求体失败" });
    });
  });
}

/**
 * 创建跨宿主复用的 Infinite Canvas 本地回环 HTTP + SSE 控制器。
 * 同时用于：
 * 1) MCP Server 的按需本地浏览器伴随预览（OpenCode / Claude Code CLI / Codex 等）
 * 2) DSH Web / Desktop 插件挂载到 ctx.webServer 的 /plugins/infinite-canvas 路由
 */
export function createCanvasHttpController({
  dataDir,
  getAppHtmlPath,
  prefix = "",
}) {
  const normPrefix = prefix.endsWith("/") ? prefix.slice(0, -1) : prefix;
  const sseClients = new Set();
  let activeProject = null;
  let activeRevision = Date.now();

  function broadcast(eventName, payload) {
    const frame = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
    for (const res of sseClients) {
      try {
        res.write(frame);
      } catch {
        sseClients.delete(res);
      }
    }
  }

  function notifyProjectUpdated(projectDir, manifest) {
    activeProject = projectDir || null;
    activeRevision = Date.now();
    broadcast("reload", {
      project: activeProject,
      title: manifest?.title || null,
      revision: activeRevision,
    });
  }

  function closeAllStreams() {
    for (const res of sseClients) {
      try {
        res.end();
      } catch {
        // 忽略已关闭连接
      }
    }
    sseClients.clear();
  }

  async function handleRequest(req, res) {
    if (!isLoopbackHostHeader(req.headers?.host)) {
      sendJson(res, 403, { error: "loopback_only" });
      return;
    }

    const { pathname, query } = parsePathnameAndQuery(req.url);
    let routePath = pathname;
    if (normPrefix) {
      if (routePath === normPrefix) {
        routePath = "/";
      } else if (routePath.startsWith(`${normPrefix}/`)) {
        routePath = routePath.slice(normPrefix.length);
      } else {
        sendJson(res, 404, { error: "not_found" });
        return;
      }
    }

    // 1. 前端单文件 HTML 页面（/ 或 /app）
    if (req.method === "GET" && (routePath === "/" || routePath === "/app" || routePath === "/index.html")) {
      const htmlPath = getAppHtmlPath();
      if (!fs.existsSync(htmlPath)) {
        res.statusCode = 500;
        res.setHeader("content-type", "text/plain; charset=utf-8");
        res.end("Infinite Canvas UI bundle (dist/app.html) not found. Run npm run build first.");
        return;
      }
      const html = fs.readFileSync(htmlPath, "utf8");
      res.statusCode = 200;
      res.setHeader("content-type", "text/html; charset=utf-8");
      res.setHeader("cache-control", "no-store");
      res.end(html);
      return;
    }

    // 2. 当前状态（活跃项目 + 最近列表）
    if (req.method === "GET" && routePath === "/api/state") {
      const recent = loadRecentProjects(dataDir);
      const requested = query.get("project");
      const current = requested ? path.resolve(requested) : activeProject;
      sendJson(res, 200, {
        project: current,
        revision: activeRevision,
        pendingFeedback: current ? countPendingFeedback(dataDir, current) : 0,
        recent,
      });
      return;
    }

    // 3. SSE 自动刷新流
    if (req.method === "GET" && routePath === "/api/events") {
      res.statusCode = 200;
      res.setHeader("content-type", "text/event-stream; charset=utf-8");
      res.setHeader("cache-control", "no-store");
      res.setHeader("connection", "keep-alive");
      res.flushHeaders?.();
      res.write(
        `event: connected\ndata: ${JSON.stringify({ project: activeProject, revision: activeRevision })}\n\n`
      );
      sseClients.add(res);
      const heartbeat = setInterval(() => {
        try {
          res.write(": ping\n\n");
        } catch {
          clearInterval(heartbeat);
          sseClients.delete(res);
        }
      }, 25000);
      heartbeat.unref?.();
      req.on("close", () => {
        clearInterval(heartbeat);
        sseClients.delete(res);
      });
      return;
    }

    // 4. 加载并内联项目所有屏幕
    if (req.method === "POST" && routePath === "/api/load") {
      const body = await readJsonBody(req);
      if (!body.ok) {
        sendJson(res, body.status, { errors: [body.error] });
        return;
      }
      const project = body.data?.project;
      const bundle = loadProjectBundle(project);
      if (!bundle.ok) {
        sendJson(res, 400, { errors: bundle.errors });
        return;
      }
      activeProject = bundle.project;
      recordRecentProject(dataDir, bundle.project, bundle.manifest);
      sendJson(res, 200, {
        project: bundle.project,
        manifest: bundle.manifest,
        screens: bundle.screens,
        warnings: bundle.warnings,
        pendingFeedback: countPendingFeedback(dataDir, bundle.project),
      });
      return;
    }

    // 5. 原子保存 Tweaks 回写 design.json
    if (req.method === "POST" && routePath === "/api/tweaks") {
      const body = await readJsonBody(req);
      if (!body.ok) {
        sendJson(res, body.status, { errors: [body.error] });
        return;
      }
      const saved = saveProjectTweaks(body.data?.project, body.data?.values);
      if (!saved.ok) {
        sendJson(res, 400, { errors: saved.errors });
        return;
      }
      sendJson(res, 200, {
        project: saved.project,
        manifest: saved.manifest,
      });
      return;
    }

    // 6. 暂存用户在画布侧边栏提交的批注
    if (req.method === "POST" && routePath === "/api/feedback") {
      const body = await readJsonBody(req);
      if (!body.ok) {
        sendJson(res, body.status, { errors: [body.error] });
        return;
      }
      const saved = saveProjectFeedback(dataDir, body.data?.project, body.data?.annotations);
      if (!saved.ok) {
        sendJson(res, 400, { errors: saved.errors });
        return;
      }
      sendJson(res, 200, {
        project: saved.project,
        count: saved.count,
        submitted: saved.submitted,
        updated: saved.updated,
        text: saved.text,
      });
      return;
    }

    sendJson(res, 404, { error: "not_found" });
  }

  return {
    handleRequest,
    notifyProjectUpdated,
    closeAllStreams,
    getActiveProject: () => activeProject,
  };
}

/**
 * 按需启动仅绑定 127.0.0.1 的伴随预览 HTTP 服务（默认随机空闲端口）。
 */
export function createLoopbackPreviewServer({
  dataDir,
  getAppHtmlPath,
  preferredPort = 0,
}) {
  const controller = createCanvasHttpController({
    dataDir,
    getAppHtmlPath,
    prefix: "",
  });

  let server = null;
  let port = null;
  let startPromise = null;

  const LOOPBACK_SCHEME = "http";

  function buildUrl(projectDir) {
    if (!port) return null;
    const base = `${LOOPBACK_SCHEME}://127.0.0.1:${port}/`;
    if (!projectDir) return base;
    return `${base}?project=${encodeURIComponent(projectDir)}`;
  }

  async function ensureStarted() {
    if (server && port) {
      return { port, url: buildUrl(controller.getActiveProject()) };
    }
    if (startPromise) return startPromise;

    startPromise = new Promise((resolve, reject) => {
      const srv = http.createServer((req, res) => {
        controller.handleRequest(req, res).catch((err) => {
          if (!res.headersSent) {
            sendJson(res, 500, { errors: [err?.message || "internal_error"] });
          }
        });
      });

      srv.once("error", (err) => {
        startPromise = null;
        reject(err);
      });

      srv.listen(preferredPort, "127.0.0.1", () => {
        const addr = srv.address();
        port = typeof addr === "object" && addr ? addr.port : preferredPort;
        server = srv;
        resolve({ port, url: buildUrl(controller.getActiveProject()) });
      });
    });

    return startPromise;
  }

  async function close() {
    controller.closeAllStreams();
    if (!server) return;
    const srv = server;
    server = null;
    port = null;
    startPromise = null;
    await new Promise((resolve) => srv.close(() => resolve()));
  }

  return {
    ensureStarted,
    close,
    buildUrl,
    notifyProjectUpdated: controller.notifyProjectUpdated,
    getPort: () => port,
  };
}
