#!/usr/bin/env node
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  registerAppTool,
  registerAppResource,
  RESOURCE_MIME_TYPE,
  getUiCapability,
} from "@modelcontextprotocol/ext-apps/server";
import * as z from "zod";
import {
  loadAndValidateManifest,
  loadProjectBundle,
  saveProjectTweaks,
  loadRecentProjects,
  recordRecentProject,
  saveProjectFeedback,
  readProjectFeedback,
  countPendingFeedback,
} from "./project.mjs";
import { createLoopbackPreviewServer } from "./http-api.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// 打包后脚本位于 dist/server.mjs，插件根目录为其上一级
const PLUGIN_ROOT = path.resolve(__dirname, "..");
const APP_URI = "ui://infinite-canvas/app.html";
const VERSION = "0.2.1";

// 仅放行 ui-studio 七套主题实测用到的外部 origin
const RESOURCE_DOMAINS = [
  "https://fonts.googleapis.com",
  "https://fonts.gstatic.com",
  "https://fontsapi.zeoseven.com",
  "https://unpkg.com",
];

const SURFACE_LABELS = {
  web: "网页",
  app: "应用界面",
  mobile: "移动端",
};

function parseCliArgs(argv) {
  const opts = {
    command: "mcp", // "mcp" | "preview" | "help" | "version"
    projectArg: null,
    dataDir: process.env.INFINITE_CANVAS_DATA_DIR
      ? path.resolve(process.env.INFINITE_CANVAS_DATA_DIR)
      : path.join(os.homedir(), ".infinite-canvas"),
    webMode: "auto", // "auto" | "on" | "off"
    port: 0,
  };

  let i = 0;
  if (argv[0] === "preview") {
    opts.command = "preview";
    i = 1;
  }

  for (; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "-h" || arg === "--help") {
      opts.command = "help";
      return opts;
    }
    if (arg === "-v" || arg === "--version") {
      opts.command = "version";
      return opts;
    }
    if (arg === "--data-dir" && argv[i + 1]) {
      opts.dataDir = path.resolve(argv[++i]);
      continue;
    }
    if (arg.startsWith("--data-dir=")) {
      opts.dataDir = path.resolve(arg.slice("--data-dir=".length));
      continue;
    }
    if (arg === "--web") {
      opts.webMode = "on";
      continue;
    }
    if (arg === "--no-web") {
      opts.webMode = "off";
      continue;
    }
    if (arg === "--port" && argv[i + 1]) {
      const p = Number(argv[++i]);
      if (Number.isInteger(p) && p >= 0 && p <= 65535) opts.port = p;
      continue;
    }
    if (arg.startsWith("--port=")) {
      const p = Number(arg.slice("--port=".length));
      if (Number.isInteger(p) && p >= 0 && p <= 65535) opts.port = p;
      continue;
    }
    if (!arg.startsWith("-") && opts.command === "preview" && !opts.projectArg) {
      opts.projectArg = path.resolve(arg);
    }
  }
  return opts;
}

function getAppHtmlPath() {
  return process.env.INFINITE_CANVAS_APP_HTML
    ? path.resolve(process.env.INFINITE_CANVAS_APP_HTML)
    : path.join(PLUGIN_ROOT, "dist", "app.html");
}

function printHelp() {
  process.stdout.write(
    [
      `Infinite Canvas v${VERSION} — Cross-agent interactive design canvas (MCP App + Local Web Companion)`,
      "",
      "Usage:",
      "  infinite-canvas [options]                     Start MCP stdio server (default)",
      "  infinite-canvas preview [projectDir] [opts]   Start standalone local browser preview server",
      "",
      "Options:",
      "  --data-dir <dir>   Directory for recent.json and feedback.json (default: ~/.infinite-canvas)",
      "  --web              Always start loopback HTTP preview companion alongside MCP",
      "  --no-web           Disable loopback HTTP preview companion (for MCP Apps hosts)",
      "  --port <port>      Loopback HTTP port (default: 0 = random free port)",
      "  -v, --version      Show version",
      "  -h, --help         Show this help",
      "",
    ].join("\n")
  );
}

const cli = parseCliArgs(process.argv.slice(2));

if (cli.command === "help") {
  printHelp();
  process.exit(0);
}
if (cli.command === "version") {
  process.stdout.write(`${VERSION}\n`);
  process.exit(0);
}

const previewServer = createLoopbackPreviewServer({
  dataDir: cli.dataDir,
  getAppHtmlPath,
  preferredPort: cli.port,
});

// 独立命令行预览模式：适合手动在浏览器中预览任意 design.json 项目
if (cli.command === "preview") {
  if (cli.projectArg) {
    const checked = loadAndValidateManifest(cli.projectArg);
    if (!checked.ok) {
      process.stderr.write(`项目校验失败：\n${checked.errors.map((e) => `- ${e}`).join("\n")}\n`);
      process.exit(1);
    }
    recordRecentProject(cli.dataDir, checked.projectDir, checked.manifest);
    previewServer.notifyProjectUpdated(checked.projectDir, checked.manifest);
  }
  const started = await previewServer.ensureStarted();
  const url = previewServer.buildUrl(cli.projectArg);
  process.stdout.write(`Infinite Canvas preview listening at ${url || started.url}\n`);
  const shutdown = async () => {
    await previewServer.close();
    process.exit(0);
  };
  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
} else {
  const server = new McpServer({
    name: "infinite-canvas",
    version: VERSION,
  });

  function shouldRunWebCompanion() {
    if (cli.webMode === "off") return false;
    if (cli.webMode === "on") return true;
    // 自动探测客户端是否支持 MCP Apps (ui://)；不支持时自动开启回环浏览器预览
    try {
      const caps = server.server?.getClientCapabilities?.();
      const uiCap = getUiCapability(caps);
      return !uiCap;
    } catch {
      return true;
    }
  }

  // 1. open_design：模型与宿主入口共同可见的主工具
  registerAppTool(
    server,
    "open_design",
    {
      title: "Infinite Canvas",
      description:
        "在 Infinite Canvas 中打开或刷新设计项目；未传 project 时返回最近项目列表。在支持 MCP Apps 的宿主中直接渲染侧边画布，其他宿主自动返回本地回环预览地址。",
      inputSchema: z.object({
        project: z
          .string()
          .optional()
          .describe("设计项目目录的绝对路径（包含 design.json）"),
      }),
      _meta: {
        ui: { resourceUri: APP_URI },
        "com.google.antigravity/ui": {
          entrypoints: [
            { type: "aux_pane", title: "Infinite Canvas" },
            { type: "global", title: "Infinite Canvas" },
          ],
        },
      },
    },
    async ({ project } = {}) => {
      const useWeb = shouldRunWebCompanion();

      // 无参数启动：返回最近项目列表
      if (!project || !project.trim()) {
        const recent = loadRecentProjects(cli.dataDir);
        let previewUrl = null;
        if (useWeb) {
          const started = await previewServer.ensureStarted();
          previewUrl = started.url;
        }
        const urlPart = previewUrl ? ` 本地预览地址：${previewUrl}` : "";
        return {
          content: [
            {
              type: "text",
              text:
                (recent.length > 0
                  ? `已打开 Infinite Canvas，当前有 ${recent.length} 个最近项目。`
                  : "已打开 Infinite Canvas，目前暂无最近项目。") + urlPart,
            },
          ],
          structuredContent: {
            project: null,
            recent,
            ...(previewUrl ? { previewUrl } : {}),
          },
        };
      }

      const checked = loadAndValidateManifest(project);
      if (!checked.ok) {
        const errLines = checked.errors.map((e) => `- ${e}`).join("\n");
        return {
          isError: true,
          content: [
            {
              type: "text",
              text: `打开设计项目失败，请修复 design.json 中的以下问题：\n${errLines}`,
            },
          ],
          structuredContent: {
            project: path.resolve(project),
            errors: checked.errors,
          },
        };
      }

      const { projectDir, manifest } = checked;
      recordRecentProject(cli.dataDir, projectDir, manifest);
      previewServer.notifyProjectUpdated(projectDir, manifest);

      let previewUrl = null;
      if (useWeb) {
        await previewServer.ensureStarted();
        previewUrl = previewServer.buildUrl(projectDir);
      }

      const pendingFeedbackCount = countPendingFeedback(cli.dataDir, projectDir);
      const surfaceName = SURFACE_LABELS[manifest.surface] || manifest.surface;
      const lines = [
        `已在 Infinite Canvas 打开「${manifest.title}」（${surfaceName} · ${manifest.theme}，共 ${manifest.screens.length} 块屏幕，${manifest.tweaks.length} 个调节项）。`,
      ];
      if (previewUrl) {
        lines.push(`本地预览地址（保存修改后自动热刷新）：${previewUrl}`);
      }
      if (pendingFeedbackCount > 0) {
        lines.push(`提示：该项目当前有 ${pendingFeedbackCount} 条待处理的画布批注，可调用 read_feedback 读取。`);
      }

      // 不在 open_design 返回大段 HTML，避免占满轨迹预算；附带 revision 强制宿主刷新
      return {
        content: [{ type: "text", text: lines.join("\n") }],
        structuredContent: {
          project: projectDir,
          manifest,
          revision: Date.now(),
          pendingFeedbackCount,
          ...(previewUrl ? { previewUrl } : {}),
        },
      };
    }
  );

  // 2. read_feedback：读取用户在画布提交的元素批注与已保存 Tweaks（全宿主通用）
  server.registerTool(
    "read_feedback",
    {
      title: "读取画布批注与参数",
      description:
        "读取用户在 Infinite Canvas 中提交的元素批注与当前已保存的 design.json 调节参数；适用于 OpenCode、DSH、Claude Code CLI 等不支持界面直发对话消息的宿主。",
      inputSchema: z.object({
        project: z.string().describe("设计项目目录的绝对路径"),
        clear: z
          .boolean()
          .optional()
          .describe("读取后是否清空待处理批注队列（默认 true）"),
      }),
    },
    async ({ project, clear = true }) => {
      const res = readProjectFeedback(cli.dataDir, project, { clear });
      if (!res.ok) {
        return {
          isError: true,
          content: [{ type: "text", text: `读取画布批注失败：\n${res.errors.map((e) => `- ${e}`).join("\n")}` }],
          structuredContent: { errors: res.errors },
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
        content: [{ type: "text", text: parts.join("\n\n") }],
        structuredContent: {
          project: res.project,
          title: res.manifest.title,
          updated: res.updated,
          annotations: res.annotations,
          tweaks: res.manifest.tweaks,
          cleared: Boolean(clear && res.annotations.length > 0),
        },
      };
    }
  );

  // 3. app_load_project：仅供画布前端调用，读取并内联所有屏幕资源
  registerAppTool(
    server,
    "app_load_project",
    {
      title: "加载设计项目内容",
      description: "仅供 Infinite Canvas 界面内部调用：校验 design.json 并返回内联资源后的屏幕 HTML。",
      inputSchema: z.object({
        project: z.string().describe("设计项目目录的绝对路径"),
      }),
      _meta: {
        ui: {
          visibility: ["app"],
        },
      },
    },
    async ({ project }) => {
      const bundle = loadProjectBundle(project);
      if (!bundle.ok) {
        const errLines = bundle.errors.map((e) => `- ${e}`).join("\n");
        return {
          isError: true,
          content: [{ type: "text", text: `加载项目失败：\n${errLines}` }],
          structuredContent: {
            errors: bundle.errors,
          },
        };
      }

      recordRecentProject(cli.dataDir, bundle.project, bundle.manifest);
      return {
        content: [
          {
            type: "text",
            text: `已加载「${bundle.manifest.title}」（${bundle.screens.length} 块屏幕）`,
          },
        ],
        structuredContent: {
          project: bundle.project,
          manifest: bundle.manifest,
          screens: bundle.screens,
          warnings: bundle.warnings,
          pendingFeedback: countPendingFeedback(cli.dataDir, bundle.project),
        },
      };
    }
  );

  // 4. app_save_tweaks：仅供画布前端调用，原子写回 design.json 中的调节项 value
  registerAppTool(
    server,
    "app_save_tweaks",
    {
      title: "保存画布调节参数",
      description: "仅供 Infinite Canvas 界面内部调用：校验并将调节项新值原子写回 design.json。",
      inputSchema: z.object({
        project: z.string().describe("设计项目目录的绝对路径"),
        values: z
          .record(z.string(), z.union([z.string(), z.number()]))
          .describe("调节项 id 到新值的映射"),
      }),
      _meta: {
        ui: {
          visibility: ["app"],
        },
      },
    },
    async ({ project, values }) => {
      const saved = saveProjectTweaks(project, values);
      if (!saved.ok) {
        const errLines = saved.errors.map((e) => `- ${e}`).join("\n");
        return {
          isError: true,
          content: [{ type: "text", text: `保存调节参数失败：\n${errLines}` }],
          structuredContent: {
            errors: saved.errors,
          },
        };
      }

      return {
        content: [{ type: "text", text: `已保存「${saved.manifest.title}」的调节参数。` }],
        structuredContent: {
          project: saved.project,
          manifest: saved.manifest,
        },
      };
    }
  );

  // 5. app_submit_feedback：仅供不支持 sendMessage 的 MCP App 宿主前端暂存批注
  registerAppTool(
    server,
    "app_submit_feedback",
    {
      title: "暂存画布批注",
      description: "仅供 Infinite Canvas 界面内部调用：在不支持直发对话消息的宿主中暂存批注供 read_feedback 读取。",
      inputSchema: z.object({
        project: z.string().describe("设计项目目录的绝对路径"),
        annotations: z.array(
          z.object({
            screenFile: z.string().optional(),
            screenName: z.string().optional(),
            kind: z.string().optional(),
            carrier: z.string().optional(),
            selector: z.string().optional(),
            snippet: z.string().optional(),
            comment: z.string(),
          })
        ),
      }),
      _meta: {
        ui: {
          visibility: ["app"],
        },
      },
    },
    async ({ project, annotations }) => {
      const saved = saveProjectFeedback(cli.dataDir, project, annotations);
      if (!saved.ok) {
        const errLines = saved.errors.map((e) => `- ${e}`).join("\n");
        return {
          isError: true,
          content: [{ type: "text", text: `提交批注失败：\n${errLines}` }],
          structuredContent: { errors: saved.errors },
        };
      }
      return {
        content: [{ type: "text", text: `已暂存 ${saved.submitted} 条批注。` }],
        structuredContent: {
          project: saved.project,
          count: saved.count,
          submitted: saved.submitted,
          updated: saved.updated,
          text: saved.text,
        },
      };
    }
  );

  // 注册单文件 UI 资源
  registerAppResource(
    server,
    "Infinite Canvas",
    APP_URI,
    {
      description: "Infinite Canvas interactive design workbench",
      _meta: {
        ui: {
          prefersBorder: false,
          csp: {
            resourceDomains: RESOURCE_DOMAINS,
          },
        },
      },
    },
    async () => {
      const text = fs.readFileSync(getAppHtmlPath(), "utf8");
      return {
        contents: [
          {
            uri: APP_URI,
            mimeType: RESOURCE_MIME_TYPE,
            text,
            _meta: {
              ui: {
                prefersBorder: false,
                csp: {
                  resourceDomains: RESOURCE_DOMAINS,
                },
              },
            },
          },
        ],
      };
    }
  );

  const cleanup = async () => {
    await previewServer.close();
  };
  process.once("SIGINT", async () => {
    await cleanup();
    process.exit(0);
  });
  process.once("SIGTERM", async () => {
    await cleanup();
    process.exit(0);
  });
  process.stdin.once("end", () => {
    cleanup().catch(() => {});
  });

  const transport = new StdioServerTransport();
  await server.connect(transport);
}
