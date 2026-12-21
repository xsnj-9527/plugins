import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROUTE_PREFIX = "/plugins/dsh-daily-art-gallery";
export const THEME_ID = "dsh-daily-gallery";
export const BOOT_GLOBAL_NAME = "__DSH_DAILY_GALLERY_BOOT__";
export const BOOT_STYLE_ID = "dsh-daily-art-gallery-boot";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PLUGIN_ROOT = path.resolve(__dirname, "..");
const DEFAULT_CHAT_OPACITY = 0.4;
const EPOCH_UTC = Date.UTC(2026, 11, 20); // 2026-12-20 = #01 Starry Night
const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "::1"]);
const MAX_BODY_BYTES = 32 * 1024;
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const SAFE_SLUG_RE = /^[a-z0-9-]+$/;

export function getDefaultStatePath() {
  const dshHome = process.env.DSH_HOME || path.join(os.homedir(), ".dsh");
  return path.join(dshHome, "dsh-daily-art-gallery", "state.json");
}

function httpError(message, status = 400) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function mod(value, length) {
  return ((value % length) + length) % length;
}

function normalizeOpacity(value, fallback = DEFAULT_CHAT_OPACITY) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.round(Math.max(0, Math.min(1, number)) * 100) / 100;
}

function safeHex(value, fallback) {
  return typeof value === "string" && HEX_COLOR_RE.test(value) ? value : fallback;
}

function safeSlug(value) {
  return typeof value === "string" && SAFE_SLUG_RE.test(value) ? value : "";
}

function isLoopbackHostName(rawHost) {
  const raw = String(rawHost || "").trim().toLowerCase();
  if (!raw) return false;
  if (raw.startsWith("[")) {
    const end = raw.indexOf("]");
    return end >= 0 && LOOPBACK_HOSTS.has(raw.slice(1, end));
  }
  return LOOPBACK_HOSTS.has(raw.replace(/:\d+$/, ""));
}

function isAllowedOrigin(originHeader) {
  if (!originHeader || originHeader === "null") return true;
  try {
    const parsed = new URL(originHeader);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;
    return isLoopbackHostName(parsed.host);
  } catch {
    return false;
  }
}

function parsePathname(rawUrl) {
  const value = String(rawUrl || "/");
  const queryIndex = value.indexOf("?");
  return queryIndex >= 0 ? value.slice(0, queryIndex) : value;
}

function sendJson(res, status, payload) {
  res.statusCode = status;
  res.setHeader("content-type", "application/json; charset=utf-8");
  res.setHeader("cache-control", "no-store");
  res.setHeader("x-content-type-options", "nosniff");
  res.end(JSON.stringify(payload));
}

async function readJsonBody(req, limit = MAX_BODY_BYTES) {
  const contentType = String(req.headers?.["content-type"] || "").toLowerCase();
  if (!contentType.includes("application/json")) {
    throw httpError("Content-Type must be application/json.", 415);
  }
  const chunks = [];
  let size = 0;
  let tooLarge = false;
  for await (const chunk of req) {
    size += chunk.byteLength;
    if (size > limit) {
      tooLarge = true;
      continue;
    }
    chunks.push(chunk);
  }
  if (tooLarge) throw httpError("Request body is too large.", 413);
  const text = Buffer.concat(chunks).toString("utf8").trim();
  if (!text) return {};
  try {
    const value = JSON.parse(text);
    if (value === null || typeof value !== "object" || Array.isArray(value)) {
      throw new Error("Expected a JSON object.");
    }
    return value;
  } catch (error) {
    throw httpError(`Invalid JSON body: ${error.message}`, 400);
  }
}

function escapeStyleText(css) {
  return String(css).replace(/<\/style/gi, "<\\/style");
}

function escapeHtmlAttr(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/**
 * Shared CSS generator for both server-side frame-0 `webserver/index-inject`
 * and client-side live updates, ensuring zero visual jump on handoff.
 */
export function buildWallpaperCss(snapshot, { includeBootPalette = false } = {}) {
  if (!snapshot?.themeEnabled || !snapshot?.current) return "";
  const seeds = snapshot.current.seeds || {};
  const background = safeHex(seeds.background, "#16181b");
  const foreground = safeHex(seeds.foreground, "#eae4d8");
  const primary = safeHex(seeds.primary, "#7397c9");
  const sidebar = safeHex(seeds.sidebar, "#111315");
  const card = safeHex(seeds.card, "#1e2124");
  const cardStrong = safeHex(seeds.cardStrong, "#24272b");
  const slug = safeSlug(snapshot.current.slug);
  const opacity = normalizeOpacity(snapshot.chatOpacity);
  const lines = [];

  if (includeBootPalette) {
    lines.push(
      `:root { color-scheme: dark; }`,
      `body, body[data-ds-dark-theme] {`,
      `  --dsw-alias-bg-base: ${background};`,
      `  --dsw-alias-bg-document-preview: ${background};`,
      `  --dsw-alias-bg-layer-1: ${card};`,
      `  --dsw-alias-bg-layer-2: ${cardStrong};`,
      `  --dsw-alias-label-primary: ${foreground};`,
      `  --dsw-alias-brand-primary: ${primary};`,
      `  --dsw-specific-sidebar-fill: ${sidebar};`,
      `  background-color: ${background};`,
      `  color: ${foreground};`,
      `}`,
    );
  }

  if (slug) {
    const imageUrl = `${ROUTE_PREFIX}/art/${encodeURIComponent(slug)}`;
    const imageCss = `url(${JSON.stringify(imageUrl)})`;
    lines.push(
      `div[data-phase="hero"]:has([data-composer-seat]),`,
      `div[data-phase="hero"] {`,
      `  background: linear-gradient(to bottom, transparent 0%, transparent 18%, color-mix(in srgb, ${background} 64%, transparent) 62%, ${background} 90%), ${imageCss} center top / cover no-repeat, ${background} !important;`,
      `}`,
    );
    if (opacity > 0) {
      const veilPercent = Math.round((1 - opacity) * 100);
      const veil = `color-mix(in srgb, ${background} ${veilPercent}%, transparent)`;
      lines.push(
        `div[data-phase="active"],`,
        `div[data-phase="settling"] {`,
        `  background: linear-gradient(${veil}, ${veil}), ${imageCss} center center / cover no-repeat, ${background} !important;`,
        `}`,
        `div[data-phase="active"] [data-composer-seat],`,
        `div[data-phase="settling"] [data-composer-seat] {`,
        `  background: transparent !important;`,
        `}`,
      );
    } else {
      lines.push(
        `div[data-phase="active"],`,
        `div[data-phase="settling"] {`,
        `  background: ${background} !important;`,
        `}`,
      );
    }
  }

  return escapeStyleText(lines.join("\n"));
}

/**
 * Pure DSH Daily Gallery controller.
 * Owns daily date rotation, durable preferences in `$DSH_HOME/dsh-daily-art-gallery/state.json`,
 * frame-0 HTML injections, loopback HTTP/SSE routes, and midnight rollover broadcasting.
 */
export function createDailyGallery({
  pluginRoot = PLUGIN_ROOT,
  statePath = getDefaultStatePath(),
  now = () => new Date(),
} = {}) {
  const catalogPath = path.join(pluginRoot, "assets", "catalog.json");
  const panelCssPath = path.join(pluginRoot, "client", "panel.css");
  const sseClients = new Set();
  let loadedCatalog;
  let lastBroadcastDate = "";
  let midnightTimer = null;

  function assetPath(relativePath) {
    const root = path.resolve(pluginRoot);
    const full = path.resolve(root, relativePath);
    if (full !== root && !full.startsWith(`${root}${path.sep}`)) {
      throw new Error(`Asset escapes plugin root: ${relativePath}`);
    }
    return full;
  }

  function loadCatalog() {
    if (loadedCatalog) return loadedCatalog;
    const rawCatalog = JSON.parse(fs.readFileSync(catalogPath, "utf8"));
    if (!Array.isArray(rawCatalog) || rawCatalog.length === 0) {
      throw new Error("Catalog is empty or invalid.");
    }
    const bySlug = new Map();
    const items = rawCatalog.map((raw) => {
      if (!raw || typeof raw.slug !== "string" || !SAFE_SLUG_RE.test(raw.slug) || typeof raw.file !== "string") {
        throw new Error("Catalog contains an invalid item.");
      }
      if (bySlug.has(raw.slug)) throw new Error(`Duplicate artwork slug: ${raw.slug}`);
      const fullPath = assetPath(raw.file);
      if (!fs.existsSync(fullPath)) throw new Error(`Artwork file missing: ${raw.file}`);
      const item = { ...raw, fullPath };
      bySlug.set(item.slug, item);
      return item;
    });
    loadedCatalog = { items, bySlug };
    return loadedCatalog;
  }

  function readState() {
    try {
      const parsed = JSON.parse(fs.readFileSync(statePath, "utf8"));
      return {
        offset: Number.isInteger(parsed.offset) ? parsed.offset : 0,
        chatOpacity: normalizeOpacity(parsed.chatOpacity, DEFAULT_CHAT_OPACITY),
        themeEnabled: typeof parsed.themeEnabled === "boolean" ? parsed.themeEnabled : true,
      };
    } catch {
      return {
        offset: 0,
        chatOpacity: DEFAULT_CHAT_OPACITY,
        themeEnabled: true,
      };
    }
  }

  function writeState(nextState) {
    const state = {
      offset: Number.isInteger(nextState.offset) ? nextState.offset : 0,
      chatOpacity: normalizeOpacity(nextState.chatOpacity, DEFAULT_CHAT_OPACITY),
      themeEnabled: nextState.themeEnabled !== false,
      updatedAt: now().toISOString(),
    };
    fs.mkdirSync(path.dirname(statePath), { recursive: true });
    const temporary = `${statePath}.${process.pid}.${Date.now()}.tmp`;
    try {
      fs.writeFileSync(temporary, JSON.stringify(state, null, 2), "utf8");
      JSON.parse(fs.readFileSync(temporary, "utf8"));
      try {
        fs.renameSync(temporary, statePath);
      } catch {
        fs.copyFileSync(temporary, statePath);
        fs.rmSync(temporary, { force: true });
      }
    } finally {
      if (fs.existsSync(temporary)) {
        try {
          fs.rmSync(temporary, { force: true });
        } catch {
          // Best-effort temp cleanup.
        }
      }
    }
    return state;
  }

  function dateDetails(date) {
    const todayUtc = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
    const pad = (number) => String(number).padStart(2, "0");
    return {
      baseDays: Math.round((todayUtc - EPOCH_UTC) / 86400000),
      isoDate: `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`,
    };
  }

  function toPublicItem(item) {
    const { fullPath: _fullPath, file: _file, ...metadata } = item;
    const encoded = encodeURIComponent(item.slug);
    return {
      ...metadata,
      imageUrl: `${ROUTE_PREFIX}/art/${encoded}`,
      thumbUrl: `${ROUTE_PREFIX}/thumb/${encoded}`,
    };
  }

  function getSnapshot() {
    const { items } = loadCatalog();
    const { baseDays, isoDate } = dateDetails(now());
    const state = readState();
    const offset = mod(state.offset, items.length);
    const autoIndex = mod(baseDays, items.length);
    const currentIndex = mod(baseDays + offset, items.length);
    const publicItems = items.map(toPublicItem);
    return {
      todayDate: isoDate,
      autoIndex,
      currentIndex,
      offset,
      chatOpacity: state.chatOpacity,
      themeEnabled: state.themeEnabled,
      isAutoToday: offset === 0,
      count: items.length,
      current: publicItems[currentIndex],
      items: publicItems,
    };
  }

  function getBootSnapshot() {
    const snapshot = getSnapshot();
    return {
      todayDate: snapshot.todayDate,
      autoIndex: snapshot.autoIndex,
      currentIndex: snapshot.currentIndex,
      offset: snapshot.offset,
      chatOpacity: snapshot.chatOpacity,
      themeEnabled: snapshot.themeEnabled,
      isAutoToday: snapshot.isAutoToday,
      count: snapshot.count,
      current: snapshot.current,
    };
  }

  /**
   * Produces official `webserver/index-inject` rows so DSH renders today's
   * dark warm palette and painting wallpaper before any client JS finishes loading.
   */
  function buildIndexInjections() {
    const boot = getBootSnapshot();
    const rows = [
      {
        kind: "global",
        name: BOOT_GLOBAL_NAME,
        value: boot,
      },
    ];
    if (boot.themeEnabled && boot.current) {
      const preloadUrl = escapeHtmlAttr(boot.current.imageUrl);
      rows.push({
        kind: "html",
        placement: "head",
        html: `<link rel="preload" as="image" href="${preloadUrl}" fetchpriority="high">`,
      });
      const css = buildWallpaperCss(boot, { includeBootPalette: true });
      if (css) {
        rows.push({
          kind: "html",
          placement: "head",
          html: `<style id="${BOOT_STYLE_ID}" data-plugin="dsh-daily-art-gallery">${css}</style>`,
        });
      }
      rows.push({
        kind: "script",
        placement: "body",
        text: "try{document.documentElement.style.colorScheme='dark';document.body&&document.body.setAttribute('data-ds-dark-theme','');}catch(_){}",
      });
    }
    return rows;
  }

  function writeSseEvent(res, eventName, payload) {
    res.write(`event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`);
  }

  function removeClient(client) {
    if (client.closed) return;
    client.closed = true;
    clearInterval(client.heartbeat);
    sseClients.delete(client);
  }

  function broadcast(eventName, payload) {
    for (const client of [...sseClients]) {
      try {
        writeSseEvent(client.res, eventName, payload);
      } catch {
        removeClient(client);
      }
    }
  }

  function closeAllStreams() {
    for (const client of [...sseClients]) {
      removeClient(client);
      try {
        client.res.end();
      } catch {
        // Stream may already be closed.
      }
    }
  }

  function broadcastSnapshot() {
    const snapshot = getSnapshot();
    lastBroadcastDate = snapshot.todayDate;
    broadcast("snapshot", snapshot);
    return snapshot;
  }

  function checkDateRollover() {
    const { isoDate } = dateDetails(now());
    if (lastBroadcastDate && isoDate !== lastBroadcastDate && sseClients.size > 0) {
      broadcastSnapshot();
      return true;
    }
    lastBroadcastDate = isoDate;
    return false;
  }

  function scheduleNextMidnight() {
    const current = now();
    const next = new Date(
      current.getFullYear(),
      current.getMonth(),
      current.getDate() + 1,
      0,
      0,
      5,
      0,
    );
    const delay = Math.max(1000, Math.min(86400000 + 10000, next.getTime() - current.getTime()));
    midnightTimer = setTimeout(() => {
      midnightTimer = null;
      checkDateRollover();
      scheduleNextMidnight();
    }, delay);
    midnightTimer.unref?.();
  }

  function startMidnightTimer() {
    stopMidnightTimer();
    lastBroadcastDate = dateDetails(now()).isoDate;
    scheduleNextMidnight();
    return stopMidnightTimer;
  }

  function stopMidnightTimer() {
    if (midnightTimer) {
      clearTimeout(midnightTimer);
      midnightTimer = null;
    }
  }

  function selectArtwork(action, slug) {
    const { items } = loadCatalog();
    const state = readState();
    const { baseDays } = dateDetails(now());
    let offset = state.offset;
    if (action === "reset") offset = 0;
    else if (action === "next") offset = mod(offset + 1, items.length);
    else if (action === "prev") offset = mod(offset - 1, items.length);
    else if (action === "pick") {
      const normalized = safeSlug(slug);
      const index = normalized ? items.findIndex((item) => item.slug === normalized) : -1;
      if (index < 0) throw httpError(`Unknown artwork slug: ${slug || ""}`, 400);
      offset = mod(index - baseDays, items.length);
    } else {
      throw httpError(`Unsupported action: ${action || ""}`, 400);
    }
    writeState({ ...state, offset });
    return broadcastSnapshot();
  }

  function setChatOpacity(rawOpacity) {
    if (typeof rawOpacity !== "number" || !Number.isFinite(rawOpacity)) {
      throw httpError("chatOpacity must be a finite number between 0 and 1.", 400);
    }
    const state = readState();
    writeState({ ...state, chatOpacity: normalizeOpacity(rawOpacity) });
    return broadcastSnapshot();
  }

  function setThemeEnabled(enabled) {
    if (typeof enabled !== "boolean") {
      throw httpError("enabled must be a boolean.", 400);
    }
    const state = readState();
    writeState({ ...state, themeEnabled: enabled });
    return broadcastSnapshot();
  }

  function openPanel() {
    broadcast("show-gallery", {});
  }

  function serveImage(req, res, kind, encodedSlug) {
    let slug;
    try {
      slug = decodeURIComponent(encodedSlug);
    } catch {
      throw httpError("Invalid artwork slug.", 400);
    }
    if (!SAFE_SLUG_RE.test(slug)) throw httpError("Invalid artwork slug.", 400);
    const { bySlug } = loadCatalog();
    const item = bySlug.get(slug);
    if (!item) throw httpError("Unknown artwork.", 404);
    const file = kind === "thumb"
      ? assetPath(path.join("assets", "thumbs", `${item.slug}.jpg`))
      : item.fullPath;
    if (!fs.existsSync(file)) throw httpError("Artwork image is missing.", 404);
    const stat = fs.statSync(file);
    res.statusCode = 200;
    res.setHeader("content-type", "image/jpeg");
    res.setHeader("content-length", String(stat.size));
    res.setHeader("cache-control", "public, max-age=31536000, immutable");
    res.setHeader("x-content-type-options", "nosniff");
    if (req.method === "HEAD") {
      res.end();
      return;
    }
    fs.createReadStream(file).pipe(res);
  }

  async function handleRequest(req, res) {
    if (!isLoopbackHostName(req.headers?.host)) {
      sendJson(res, 403, { ok: false, error: "loopback_only" });
      return;
    }
    const secFetchSite = String(req.headers?.["sec-fetch-site"] || "").toLowerCase();
    if (secFetchSite === "cross-site") {
      sendJson(res, 403, { ok: false, error: "cross_site_forbidden" });
      return;
    }
    if (req.method === "POST" && !isAllowedOrigin(req.headers?.origin)) {
      sendJson(res, 403, { ok: false, error: "origin_forbidden" });
      return;
    }

    const pathname = parsePathname(req.url);
    let routePath = pathname;
    if (routePath === ROUTE_PREFIX) routePath = "/";
    else if (routePath.startsWith(`${ROUTE_PREFIX}/`)) routePath = routePath.slice(ROUTE_PREFIX.length);
    else {
      sendJson(res, 404, { ok: false, error: "not_found" });
      return;
    }

    try {
      if ((req.method === "GET" || req.method === "HEAD") && routePath === "/panel.css") {
        const css = fs.readFileSync(panelCssPath, "utf8");
        res.statusCode = 200;
        res.setHeader("content-type", "text/css; charset=utf-8");
        res.setHeader("cache-control", "no-cache");
        res.setHeader("x-content-type-options", "nosniff");
        res.end(req.method === "HEAD" ? undefined : css);
        return;
      }

      const imageMatch = /^\/(art|thumb)\/([^/]+)$/.exec(routePath);
      if ((req.method === "GET" || req.method === "HEAD") && imageMatch) {
        serveImage(req, res, imageMatch[1], imageMatch[2]);
        return;
      }

      if (req.method === "GET" && routePath === "/api/snapshot") {
        sendJson(res, 200, getSnapshot());
        return;
      }

      if (req.method === "GET" && routePath === "/api/events") {
        res.statusCode = 200;
        res.setHeader("content-type", "text/event-stream; charset=utf-8");
        res.setHeader("cache-control", "no-cache, no-transform");
        res.setHeader("connection", "keep-alive");
        res.setHeader("x-accel-buffering", "no");
        res.flushHeaders?.();
        const client = { res, heartbeat: null, closed: false };
        client.heartbeat = setInterval(() => {
          try {
            res.write(": ping\n\n");
          } catch {
            removeClient(client);
          }
        }, 20000);
        client.heartbeat.unref?.();
        sseClients.add(client);
        // Send initial state only to the newly connected client.
        try {
          writeSseEvent(res, "snapshot", getSnapshot());
        } catch {
          removeClient(client);
          return;
        }
        const cleanup = () => removeClient(client);
        req.on("close", cleanup);
        res.on("close", cleanup);
        return;
      }

      if (req.method === "POST" && routePath === "/api/select") {
        const body = await readJsonBody(req);
        const snapshot = selectArtwork(String(body.action || ""), body.slug ? String(body.slug) : undefined);
        sendJson(res, 200, { ok: true, snapshot });
        return;
      }

      if (req.method === "POST" && routePath === "/api/opacity") {
        const body = await readJsonBody(req);
        const snapshot = setChatOpacity(body.chatOpacity);
        sendJson(res, 200, { ok: true, snapshot });
        return;
      }

      if (req.method === "POST" && routePath === "/api/theme") {
        const body = await readJsonBody(req);
        const snapshot = setThemeEnabled(body.enabled);
        sendJson(res, 200, { ok: true, snapshot });
        return;
      }

      if (req.method === "POST" && routePath === "/api/open") {
        openPanel();
        sendJson(res, 200, { ok: true });
        return;
      }

      sendJson(res, 404, { ok: false, error: "not_found" });
    } catch (error) {
      if (!res.headersSent) {
        sendJson(res, error.status || 500, { ok: false, error: String(error?.message || error) });
      } else {
        res.end();
      }
    }
  }

  return {
    getSnapshot,
    getBootSnapshot,
    buildIndexInjections,
    handleRequest,
    selectArtwork,
    setChatOpacity,
    setThemeEnabled,
    openPanel,
    checkDateRollover,
    startMidnightTimer,
    stopMidnightTimer,
    closeAllStreams,
  };
}

const TOOL_PARAMETERS = {
  type: "object",
  additionalProperties: false,
  required: ["action"],
  properties: {
    action: {
      type: "string",
      enum: ["open", "status", "next", "prev", "reset", "pick", "set_opacity", "set_theme"],
      description: "open 打开画廊；status 查看当前作品与状态；next/prev/reset 切换或恢复按日期自动轮换；pick 配合 slug 指定画作；set_opacity 配合 chatOpacity 调节对话壁纸不透明度；set_theme 配合 enabled 启用或暂停画作主题。",
    },
    slug: {
      type: "string",
      description: "pick 时传入画作 slug，例如 01-van-gogh-starry-night。",
    },
    chatOpacity: {
      type: "number",
      minimum: 0,
      maximum: 1,
      description: "对话区壁纸不透明度（0 到 1，0 为关闭）。",
    },
    enabled: {
      type: "boolean",
      description: "set_theme 时为 true 启用 Daily Gallery 主题，为 false 恢复宿主主题。",
    },
  },
};

function formatSnapshot(snapshot) {
  const current = snapshot.current;
  const percent = Math.round(snapshot.chatOpacity * 100);
  const mode = snapshot.isAutoToday ? "按日期自动轮换" : `手动选择（偏移 ${snapshot.offset}）`;
  return (
    `Daily Gallery：当前 #${String(current.day).padStart(2, "0")} / ${snapshot.count} 《${current.title_cn}》（${current.title_en}），` +
    `${current.artist}，${current.year} · ${current.genre}。\n` +
    `来源：${current.source}（${current.license}），${current.width}×${current.height}；` +
    `背景 ${current.seeds.background}，强调色 ${current.seeds.primary}。\n` +
    `状态：${mode}；对话背景不透明度 ${percent === 0 ? "关闭" : `${percent}%`}；主题${snapshot.themeEnabled ? "已启用" : "已暂停"}。`
  );
}

export function createGalleryTool(gallery) {
  return {
    name: "daily_gallery",
    description:
      "Daily Gallery（每日画廊）：打开或控制由 30 幅公有领域名画组成的 DSH 主题画廊。支持查看当前作品与配色、切换上一幅/下一幅、指定画作、恢复按日期自动轮换、调节对话背景不透明度以及启用/暂停画作主题。",
    parameters: TOOL_PARAMETERS,
    output: {
      schema: {
        type: "object",
        additionalProperties: false,
        required: ["ok", "message"],
        properties: {
          ok: { type: "boolean" },
          message: { type: "string" },
        },
      },
      render: (_args, value) => [{ type: "text", text: value.message }],
    },
    async execute(args, exec) {
      if (exec?.signal?.aborted) {
        return { ok: false, message: "daily_gallery operation cancelled" };
      }
      try {
        const action = typeof args?.action === "string" ? args.action : "status";
        if (action === "status") {
          return { ok: true, message: formatSnapshot(gallery.getSnapshot()) };
        }
        if (action === "open") {
          const snapshot = gallery.getSnapshot();
          gallery.openPanel();
          return { ok: true, message: `已打开 Daily Gallery。\n${formatSnapshot(snapshot)}` };
        }
        if (action === "next" || action === "prev" || action === "reset") {
          return { ok: true, message: `已切换画作。\n${formatSnapshot(gallery.selectArtwork(action))}` };
        }
        if (action === "pick") {
          const slug = typeof args?.slug === "string" ? args.slug.trim() : "";
          if (!slug) return { ok: false, message: "pick 需要提供画作 slug。" };
          return { ok: true, message: `已选择指定画作。\n${formatSnapshot(gallery.selectArtwork("pick", slug))}` };
        }
        if (action === "set_opacity") {
          return { ok: true, message: `已更新对话背景不透明度。\n${formatSnapshot(gallery.setChatOpacity(args?.chatOpacity))}` };
        }
        if (action === "set_theme") {
          return { ok: true, message: `已更新主题状态。\n${formatSnapshot(gallery.setThemeEnabled(args?.enabled))}` };
        }
        return { ok: false, message: `不支持的 action：${action}` };
      } catch (error) {
        return { ok: false, message: `Daily Gallery 操作失败：${error?.message || error}` };
      }
    },
  };
}
