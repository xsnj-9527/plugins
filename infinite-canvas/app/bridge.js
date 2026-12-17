import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
} from "@modelcontextprotocol/ext-apps";

/**
 * 复制文本到剪贴板（优先 Clipboard API，受限 iframe 内降级到离屏 textarea）。
 */
async function copyTextToClipboard(text) {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // 降级到 execCommand
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.left = "-9999px";
    ta.style.top = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return Boolean(ok);
  } catch {
    return false;
  }
}

/**
 * 格式化多条设计批注为统一的 [设计评论] 文本。
 */
export function formatAnnotationsText(projectPath, annotations) {
  const lines = annotations.map((item, idx) => {
    const screenFile = item.screenFile || item.screen?.file || "index.html";
    const carrier = item.carrier && item.carrier !== "element" ? `/${item.carrier}` : "";
    const snippetPart = item.snippet ? `（"${item.snippet}"）` : "";
    return `${idx + 1}. [屏幕 ${screenFile} · ${item.kind}${carrier} ${item.selector}${snippetPart}]：${item.comment}`;
  });
  return `[设计评论] 项目 ${projectPath} · 共 ${annotations.length} 条修改意见：\n${lines.join("\n")}`;
}

function detectRuntimeMode() {
  const params = new URLSearchParams(window.location.search || "");
  const explicitApiBase = params.get("apiBase");
  if (explicitApiBase) {
    return {
      mode: "http",
      apiBase: explicitApiBase.replace(/\/+$/, ""),
      initialProject: params.get("project"),
      explicitTheme: params.get("theme"),
    };
  }
  const isHttp = window.location.protocol === "http:" || window.location.protocol === "https:";
  if (isHttp && window.parent === window) {
    return {
      mode: "http",
      apiBase: "/api",
      initialProject: params.get("project"),
      explicitTheme: params.get("theme"),
    };
  }
  return {
    mode: "mcp-app",
    apiBase: null,
    initialProject: null,
    explicitTheme: null,
  };
}

function applyStandaloneTheme(explicitTheme) {
  const apply = (theme) => {
    document.documentElement.dataset.theme = theme === "light" ? "light" : "dark";
  };
  if (explicitTheme === "light" || explicitTheme === "dark") {
    apply(explicitTheme);
    return;
  }
  const mq = window.matchMedia?.("(prefers-color-scheme: light)");
  apply(mq?.matches ? "light" : "dark");
  mq?.addEventListener?.("change", (e) => apply(e.matches ? "light" : "dark"));
}

/**
 * 统一双模式通信桥：
 * - mcp-app 模式：在 Antigravity / Cursor / 支持 MCP Apps 的宿主内经 ext-apps 通信
 * - http 模式：在独立浏览器（OpenCode / Claude Code CLI / Codex）或 DSH Web 面板中经回环 API + SSE 通信
 */
export function createHostBridge() {
  const env = detectRuntimeMode();
  let app = null;
  let eventSource = null;
  let canDirectSend = false;

  async function httpJson(url, options = {}) {
    const res = await fetch(url, {
      cache: "no-store",
      ...options,
      headers: {
        "content-type": "application/json",
        ...(options.headers || {}),
      },
    });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, data };
  }

  async function connect({ onToolInput, onProjectChange, onRecent, onErrors }) {
    if (env.mode === "http") {
      applyStandaloneTheme(env.explicitTheme);
      canDirectSend = false;

      // 建立 SSE 热刷新监听：Agent 再次调用 open_design 时自动刷新画布
      try {
        eventSource = new EventSource(`${env.apiBase}/events`);
        eventSource.addEventListener("reload", (ev) => {
          try {
            const payload = JSON.parse(ev.data || "{}");
            if (payload.project) {
              onProjectChange?.(payload.project, { fromReload: true });
            }
          } catch {
            // 忽略异常事件
          }
        });
      } catch {
        // SSE 不可用时仍可通过刷新按钮手动拉取
      }

      // 初始拉取服务端状态与最近项目
      const stateUrl = env.initialProject
        ? `${env.apiBase}/state?project=${encodeURIComponent(env.initialProject)}`
        : `${env.apiBase}/state`;
      try {
        const res = await fetch(stateUrl, { cache: "no-store" });
        const data = await res.json();
        if (data.project) {
          onProjectChange?.(data.project, { fromReload: false, recent: data.recent || [] });
        } else {
          onRecent?.(data.recent || []);
        }
      } catch (err) {
        onErrors?.([`无法连接到 Infinite Canvas 本地服务：${err?.message || String(err)}`]);
      }

      return { mode: "http", canDirectSend: false };
    }

    // MCP App 宿主模式
    app = new App({ name: "Infinite Canvas", version: "0.2.1" }, {});

    app.ontoolinput = ({ arguments: args } = {}) => {
      onToolInput?.(args);
    };

    app.ontoolresult = (result) => {
      const sc = result?.structuredContent || {};
      if (result?.isError && Array.isArray(sc.errors)) {
        onErrors?.(sc.errors);
        return;
      }
      if (sc.project) {
        onProjectChange?.(sc.project, { fromReload: true });
        return;
      }
      onRecent?.(sc.recent || []);
    };

    app.ontoolcancelled = () => {
      onRecent?.(null);
    };

    app.onhostcontextchanged = (ctx) => {
      if (ctx?.theme) applyDocumentTheme(ctx.theme);
      if (ctx?.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
    };

    await app.connect();

    const hostCtx = app.getHostContext();
    if (hostCtx?.theme) applyDocumentTheme(hostCtx.theme);
    if (hostCtx?.styles?.variables) applyHostStyleVariables(hostCtx.styles.variables);

    const caps = app.getHostCapabilities();
    canDirectSend = Boolean(caps?.message);
    return { mode: "mcp-app", canDirectSend };
  }

  async function loadProject(projectPath) {
    if (env.mode === "http") {
      const { ok, data } = await httpJson(`${env.apiBase}/load`, {
        method: "POST",
        body: JSON.stringify({ project: projectPath }),
      });
      if (!ok || !data.manifest) {
        return { ok: false, errors: data.errors || ["加载项目失败"] };
      }
      return {
        ok: true,
        project: data.project,
        manifest: data.manifest,
        screens: data.screens || [],
        warnings: data.warnings || [],
      };
    }

    const res = await app.callServerTool({
      name: "app_load_project",
      arguments: { project: projectPath },
    });
    const sc = res?.structuredContent || {};
    if (res?.isError || !sc.manifest) {
      return {
        ok: false,
        errors: sc.errors || [res?.content?.[0]?.text || "未知错误"],
      };
    }
    return {
      ok: true,
      project: sc.project,
      manifest: sc.manifest,
      screens: sc.screens || [],
      warnings: sc.warnings || [],
    };
  }

  async function saveTweaks(projectPath, values) {
    if (env.mode === "http") {
      const { ok, data } = await httpJson(`${env.apiBase}/tweaks`, {
        method: "POST",
        body: JSON.stringify({ project: projectPath, values }),
      });
      if (!ok || !data.manifest) {
        return { ok: false, errors: data.errors || ["保存失败"] };
      }
      return { ok: true, project: data.project, manifest: data.manifest };
    }

    const res = await app.callServerTool({
      name: "app_save_tweaks",
      arguments: { project: projectPath, values },
    });
    const sc = res?.structuredContent || {};
    if (res?.isError || !sc.manifest) {
      return {
        ok: false,
        errors: sc.errors || [res?.content?.[0]?.text || "保存失败"],
      };
    }
    return { ok: true, project: sc.project, manifest: sc.manifest };
  }

  async function submitAnnotations(projectPath, annotations) {
    const payload = annotations.map((it) => ({
      screenFile: it.screen.file,
      screenName: it.screen.name,
      kind: it.kind,
      carrier: it.carrier || "element",
      selector: it.selector,
      snippet: it.snippet || "",
      comment: it.comment,
    }));
    const formatted = formatAnnotationsText(projectPath, payload);

    // 1. 支持直发对话的 MCP App 宿主（如 Antigravity）
    if (env.mode === "mcp-app" && canDirectSend) {
      const res = await app.sendMessage({
        role: "user",
        content: [{ type: "text", text: formatted }],
      });
      if (res?.isError) {
        throw new Error("宿主未接受消息");
      }
      return { delivered: "direct", copied: false, count: payload.length };
    }

    // 2. 其他宿主（独立浏览器 / DSH / 不支持 sendMessage 的 MCP App）：暂存服务端 + 复制剪贴板
    let queued = false;
    if (env.mode === "http") {
      const { ok, data } = await httpJson(`${env.apiBase}/feedback`, {
        method: "POST",
        body: JSON.stringify({ project: projectPath, annotations: payload }),
      });
      if (!ok) {
        throw new Error(data.errors?.[0] || "暂存批注失败");
      }
      queued = true;
    } else if (app) {
      const res = await app.callServerTool({
        name: "app_submit_feedback",
        arguments: { project: projectPath, annotations: payload },
      });
      if (res?.isError) {
        throw new Error(res?.structuredContent?.errors?.[0] || "暂存批注失败");
      }
      queued = true;
    }

    const copied = await copyTextToClipboard(formatted);
    return { delivered: queued ? "queued" : "copied", copied, count: payload.length };
  }

  return {
    mode: env.mode,
    connect,
    loadProject,
    saveTweaks,
    submitAnnotations,
    isDirectSend: () => canDirectSend,
  };
}
