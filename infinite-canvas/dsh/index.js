/**
 * Infinite Canvas — DeepSeek Harness (DSH) 原生插件入口（跨环境：web / desktop / tui / headless）。
 * 复用与 MCP Server 同一套核心逻辑与单文件前端 dist/app.html，零外部运行时依赖。
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  loadAndValidateManifest,
  loadRecentProjects,
  recordRecentProject,
  readProjectFeedback,
  countPendingFeedback,
} from "../server/project.mjs";
import {
  createCanvasHttpController,
  createLoopbackPreviewServer,
} from "../server/http-api.mjs";

export const name = "infinite-canvas";
export const inject = ["tools"];

export const ROUTE_PREFIX = "/plugins/infinite-canvas";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PLUGIN_ROOT = path.resolve(__dirname, "..");
const SKILL_DIR = path.join(PLUGIN_ROOT, "skills", "infinite-canvas");

const SURFACE_LABELS = {
  web: "网页",
  app: "应用界面",
  mobile: "移动端",
};

const SKILL_DESCRIPTION =
  "Design, preview, tweak, and iteratively refine web pages, app interfaces, and mobile screens in Infinite Canvas (no external model API). Includes capability-aware visual asset strategy with LLM code-drawn SVG/Canvas illustrations when no image generation tool is connected.";

function getAppHtmlPath() {
  return process.env.INFINITE_CANVAS_APP_HTML
    ? path.resolve(process.env.INFINITE_CANVAS_APP_HTML)
    : path.join(PLUGIN_ROOT, "dist", "app.html");
}

function resolveDataDir() {
  if (process.env.INFINITE_CANVAS_DATA_DIR) {
    return path.resolve(process.env.INFINITE_CANVAS_DATA_DIR);
  }
  const dshHome = process.env.DSH_HOME || path.join(os.homedir(), ".dsh");
  return path.join(dshHome, "infinite-canvas");
}

function asTextBlocks(message) {
  return [{ type: "text", text: String(message || "") }];
}

function assertActive(exec) {
  if (exec?.signal?.aborted) {
    throw new Error("infinite-canvas operation cancelled");
  }
}

export const OPEN_DESIGN_SCHEMA = {
  parameters: {
    type: "object",
    additionalProperties: false,
    properties: {
      project: {
        type: "string",
        description: "设计项目目录的绝对路径（包含 design.json）；省略时返回最近项目列表。",
      },
    },
  },
  output: {
    type: "object",
    additionalProperties: false,
    required: ["ok", "message"],
    properties: {
      ok: { type: "boolean" },
      project: { type: "string" },
      title: { type: "string" },
      previewUrl: { type: "string" },
      pendingFeedbackCount: { type: "integer" },
      message: { type: "string" },
    },
  },
};

export const READ_FEEDBACK_SCHEMA = {
  parameters: {
    type: "object",
    additionalProperties: false,
    required: ["project"],
    properties: {
      project: {
        type: "string",
        description: "设计项目目录的绝对路径（包含 design.json）。",
      },
      clear: {
        type: "boolean",
        description: "读取后是否清空待处理批注队列（默认 true）。",
      },
    },
  },
  output: {
    type: "object",
    additionalProperties: false,
    required: ["ok", "count", "message"],
    properties: {
      ok: { type: "boolean" },
      project: { type: "string" },
      count: { type: "integer" },
      cleared: { type: "boolean" },
      message: { type: "string" },
    },
  },
};

/**
 * 注册模型工具（open_design / read_feedback）、可选的 DSH Web 路由与内置技能。
 */
export function apply(ctx) {
  const dataDir = resolveDataDir();
  const httpController = createCanvasHttpController({
    dataDir,
    getAppHtmlPath,
    prefix: ROUTE_PREFIX,
  });

  let webRouteActive = false;
  let fallbackServer = null;

  function attachWebServer(webServer, scopeCtx) {
    if (!webServer || typeof webServer.register !== "function" || webRouteActive) return;
    webRouteActive = true;
    scopeCtx.effect(() => {
      const disposeRoute = webServer.register({
        kind: "prefix",
        path: ROUTE_PREFIX,
        handler: httpController.handleRequest,
      });
      return () => {
        webRouteActive = false;
        httpController.closeAllStreams();
        if (typeof disposeRoute === "function") disposeRoute();
      };
    }, "infinite-canvas: web route");
  }

  // 支持同步已就绪与 Cordis 异步就绪两种 webServer 场景，且不阻塞 tui/headless profile
  // 注意：Cordis Proxy 禁止直接读取未进顶层 inject 的属性，必须通过 ctx.get() 或嵌套 ctx.inject()
  const immediateWeb = typeof ctx.get === "function" ? ctx.get("webServer") : undefined;
  if (immediateWeb) {
    attachWebServer(immediateWeb, ctx);
  } else if (typeof ctx.inject === "function") {
    ctx.inject(["webServer"], (wctx) => {
      attachWebServer(wctx.webServer, wctx);
    });
  }

  function ensureFallbackServer() {
    if (!fallbackServer) {
      fallbackServer = createLoopbackPreviewServer({
        dataDir,
        getAppHtmlPath,
        preferredPort: 0,
      });
    }
    return fallbackServer;
  }

  ctx.effect(() => {
    return async () => {
      httpController.closeAllStreams();
      if (fallbackServer) {
        const srv = fallbackServer;
        fallbackServer = null;
        await srv.close();
      }
    };
  }, "infinite-canvas: cleanup");

  // 工具 1：open_design
  ctx.tools.register({
    name: "open_design",
    description:
      "在 Infinite Canvas 中打开或刷新设计项目；未传 project 时返回最近项目列表。在 DSH Web/Desktop 中会在对话右侧打开或刷新 Infinite Canvas 面板；在 TUI/Headless 中返回本地回环预览地址。",
    parameters: OPEN_DESIGN_SCHEMA.parameters,
    output: {
      schema: OPEN_DESIGN_SCHEMA.output,
      render: (_args, value) => asTextBlocks(value.message),
    },
    async execute(args, exec) {
      assertActive(exec);
      const project = typeof args?.project === "string" ? args.project.trim() : "";

      if (!project) {
        const recent = loadRecentProjects(dataDir);
        let previewUrl = "";
        if (!webRouteActive) {
          const started = await ensureFallbackServer().ensureStarted();
          previewUrl = started.url || "";
        }
        const summary =
          recent.length > 0
            ? `已打开 Infinite Canvas，当前有 ${recent.length} 个最近项目：` +
              recent.map((r) => `${r.title} (${r.project})`).join("；")
            : "已打开 Infinite Canvas，目前暂无最近项目。";
        const hint = webRouteActive
          ? " 请在左侧栏点击 Infinite Canvas，在对话右侧查看。"
          : previewUrl
            ? ` 本地预览地址：${previewUrl}`
            : "";
        return {
          ok: true,
          ...(previewUrl ? { previewUrl } : {}),
          message: `${summary}${hint}`,
        };
      }

      const checked = loadAndValidateManifest(project);
      if (!checked.ok) {
        const errLines = checked.errors.map((e) => `- ${e}`).join("\n");
        return {
          ok: false,
          project: path.resolve(project),
          message: `打开设计项目失败，请修复 design.json 中的以下问题：\n${errLines}`,
        };
      }

      const { projectDir, manifest } = checked;
      recordRecentProject(dataDir, projectDir, manifest);
      const pendingFeedbackCount = countPendingFeedback(dataDir, projectDir);
      let previewUrl = "";

      if (webRouteActive) {
        httpController.notifyProjectUpdated(projectDir, manifest);
      } else {
        const srv = ensureFallbackServer();
        srv.notifyProjectUpdated(projectDir, manifest);
        await srv.ensureStarted();
        previewUrl = srv.buildUrl(projectDir) || "";
      }

      const surfaceName = SURFACE_LABELS[manifest.surface] || manifest.surface;
      const lines = [
        `已在 Infinite Canvas 打开「${manifest.title}」（${surfaceName} · ${manifest.theme}，共 ${manifest.screens.length} 块屏幕，${manifest.tweaks.length} 个调节项）。`,
      ];
      if (webRouteActive) {
        lines.push("DSH 右侧栏「Infinite Canvas」面板已同步刷新。");
      } else if (previewUrl) {
        lines.push(`本地预览地址（修改后自动热刷新）：${previewUrl}`);
      }
      if (pendingFeedbackCount > 0) {
        lines.push(`提示：该项目有 ${pendingFeedbackCount} 条待处理的画布批注，可调用 read_feedback 读取。`);
      }

      return {
        ok: true,
        project: projectDir,
        title: manifest.title,
        ...(previewUrl ? { previewUrl } : {}),
        pendingFeedbackCount,
        message: lines.join("\n"),
      };
    },
  });

  // 工具 2：read_feedback
  ctx.tools.register({
    name: "read_feedback",
    description:
      "读取用户在 Infinite Canvas 侧边栏提交的元素批注与当前已保存的 design.json 调节参数。",
    parameters: READ_FEEDBACK_SCHEMA.parameters,
    output: {
      schema: READ_FEEDBACK_SCHEMA.output,
      render: (_args, value) => asTextBlocks(value.message),
    },
    async execute(args, exec) {
      assertActive(exec);
      const project = typeof args?.project === "string" ? args.project.trim() : "";
      const clear = args?.clear !== false;
      const res = readProjectFeedback(dataDir, project, { clear });
      if (!res.ok) {
        return {
          ok: false,
          count: 0,
          message: `读取画布批注失败：\n${res.errors.map((e) => `- ${e}`).join("\n")}`,
        };
      }

      const tweaksSummary = (res.manifest.tweaks || [])
        .map((t) => `${t.label}(${t.id})=${t.value}${t.unit || ""}`)
        .join("，");

      const parts = [];
      if (res.annotations.length > 0) {
        parts.push(res.text);
      } else {
        parts.push(`项目「${res.manifest.title}」当前暂无新的待处理画布批注。`);
      }
      if (tweaksSummary) {
        parts.push(`当前已保存调节项：${tweaksSummary}`);
      }

      return {
        ok: true,
        project: res.project,
        count: res.annotations.length,
        cleared: Boolean(clear && res.annotations.length > 0),
        message: parts.join("\n\n"),
      };
    },
  });

  // 若当前 profile 提供 skills 服务，自动注册内置工作流技能（兼容同步与异步就绪）
  const immediateSkills = typeof ctx.get === "function" ? ctx.get("skills") : undefined;
  if (immediateSkills) {
    registerBundledSkill(ctx, immediateSkills);
  } else if (typeof ctx.inject === "function") {
    ctx.inject(["skills"], (sctx) => registerBundledSkill(sctx, sctx.skills));
  }

  // 启动标记：供 dsh-plugin-developer/scripts/test.mjs 验证 apply 真实执行
  console.log("[infinite-canvas] plugin ready");
}

function registerBundledSkill(ctx, skills) {
  if (!skills || typeof skills.register !== "function") return;
  let content;
  try {
    content = fs.readFileSync(path.join(SKILL_DIR, "SKILL.md"), "utf8");
  } catch (err) {
    ctx.logger?.warn?.(`[infinite-canvas] bundled skill not loaded: ${err.message}`);
    return;
  }
  try {
    skills.register({
      name: "infinite-canvas",
      description: SKILL_DESCRIPTION,
      content,
      resourceBase: { kind: "directory", path: SKILL_DIR },
    });
  } catch (err) {
    ctx.logger?.warn?.(`[infinite-canvas] skill registration failed: ${err.message}`);
  }
}
