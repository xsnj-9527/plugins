import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListResourcesRequestSchema,
  ListToolsRequestSchema,
  ReadResourceRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";

const APP_URI = "ui://daily-gallery/app.html";
const APP_MIME = "text/html;profile=mcp-app";
const EPOCH_YEAR = 2026;
const EPOCH_MONTH = 11; // JS 0-indexed -> December
const EPOCH_DAY = 20;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// 插件根目录：dist/server.mjs 上一级
const pluginRoot = path.resolve(__dirname, "..");
const catalogPath = path.join(pluginRoot, "assets", "catalog.json");
const statePath = path.join(pluginRoot, "assets", "state.json");
const themePath = path.join(pluginRoot, "themes", "daily-gallery.json");
const appHtmlPath = process.env.DAILY_GALLERY_APP_HTML || path.join(__dirname, "app.html");

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function writeJsonAtomic(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const text = JSON.stringify(data, null, 2);
  const tmpPath = `${filePath}.tmp`;
  fs.writeFileSync(tmpPath, text, { encoding: "utf8" });
  // 二次解析校验，防止损坏主题文件
  JSON.parse(fs.readFileSync(tmpPath, "utf8"));
  fs.renameSync(tmpPath, filePath);
}

function getLocalCalendarDayParts(date = new Date()) {
  return {
    year: date.getFullYear(),
    month: date.getMonth(),
    day: date.getDate(),
    isoDate: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`,
  };
}

function getBaseDays() {
  const now = getLocalCalendarDayParts();
  // 用 UTC 日期差值消除夏令时/跨日毫秒误差
  const epochUtc = Date.UTC(EPOCH_YEAR, EPOCH_MONTH, EPOCH_DAY);
  const todayUtc = Date.UTC(now.year, now.month, now.day);
  return {
    baseDays: Math.round((todayUtc - epochUtc) / 86400000),
    isoDate: now.isoDate,
  };
}

function formatLocalIsoOffset(d = new Date()) {
  const pad = (n) => String(Math.abs(Math.floor(n))).padStart(2, "0");
  const tzMin = -d.getTimezoneOffset();
  const sign = tzMin >= 0 ? "+" : "-";
  return (
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` +
    `T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}` +
    `${sign}${pad(tzMin / 60)}:${pad(tzMin % 60)}`
  );
}

function mod(n, m) {
  return ((n % m) + m) % m;
}

function loadCatalog() {
  const catalog = readJson(catalogPath);
  if (!Array.isArray(catalog) || catalog.length === 0) {
    throw new Error("Catalog is empty or invalid.");
  }
  return catalog;
}

const DEFAULT_CHAT_OPACITY = 0.4;

function clampOpacity(val) {
  const num = Number(val);
  if (!Number.isFinite(num)) return DEFAULT_CHAT_OPACITY;
  const clamped = Math.max(0, Math.min(1, num));
  return Math.round(clamped * 100) / 100;
}

function loadState() {
  try {
    const st = readJson(statePath);
    return {
      offset: Number.isInteger(st.offset) ? st.offset : 0,
      chatOpacity:
        st.chatOpacity !== undefined && st.chatOpacity !== null
          ? clampOpacity(st.chatOpacity)
          : DEFAULT_CHAT_OPACITY,
    };
  } catch {
    return { offset: 0, chatOpacity: DEFAULT_CHAT_OPACITY };
  }
}

function buildThemeObject(entry, chatOpacity) {
  const wallpapers = {
    home: {
      src: entry.file,
      rendering: "auto",
      opacity: 1,
    },
  };
  // Antigravity theme schema 要求 opacity ∈ (0, 1]，0 表示关闭 chat 壁纸
  if (chatOpacity > 0) {
    wallpapers.chat = {
      src: entry.file,
      rendering: "auto",
      opacity: chatOpacity,
    };
  }
  return {
    id: "daily-gallery",
    label: "Daily Gallery",
    mode: "dark",
    seeds: entry.seeds,
    syntax: entry.syntax,
    wallpapers,
  };
}

function persistThemeAndState(entry, offset, chatOpacity, targetIdx, isoDate) {
  const imgFull = path.join(pluginRoot, entry.file.replaceAll("/", path.sep));
  if (!fs.existsSync(imgFull)) {
    throw new Error(`Artwork file missing: ${entry.file}`);
  }
  writeJsonAtomic(themePath, buildThemeObject(entry, chatOpacity));
  writeJsonAtomic(statePath, {
    offset,
    chatOpacity,
    lastDate: isoDate,
    currentIdx: targetIdx,
    currentSlug: entry.slug,
    currentName: entry.title_cn,
    artist: entry.artist,
    updatedAt: formatLocalIsoOffset(),
  });
}

function buildCompactCatalog(catalog) {
  return catalog.map((item) => ({
    index: item.index,
    day: item.day,
    slug: item.slug,
    title_cn: item.title_cn,
    title_en: item.title_en,
    artist: item.artist,
    year: item.year,
    genre: item.genre,
    source: item.source,
    license: item.license,
    width: item.width,
    height: item.height,
    size_kb: item.size_kb,
    seeds: {
      background: item.seeds.background,
      foreground: item.seeds.foreground,
      primary: item.seeds.primary,
      link: item.seeds.link,
      codeForeground: item.seeds.codeForeground,
    },
  }));
}

function getGallerySnapshot() {
  const catalog = loadCatalog();
  const { offset, chatOpacity } = loadState();
  const { baseDays, isoDate } = getBaseDays();
  const autoIdx = mod(baseDays, catalog.length);
  const currentIdx = mod(baseDays + offset, catalog.length);

  // 尽量与实际 themes/daily-gallery.json 中的图片对齐显示
  let activeSrc = catalog[currentIdx].file;
  try {
    const curTheme = readJson(themePath);
    if (curTheme?.wallpapers?.home?.src) {
      activeSrc = curTheme.wallpapers.home.src;
    }
  } catch {
    // 忽略读取失败，退回计算的 currentIdx
  }
  const matchedIdx = catalog.findIndex((x) => x.file === activeSrc);
  const resolvedIdx = matchedIdx >= 0 ? matchedIdx : currentIdx;
  const current = catalog[resolvedIdx];

  return {
    todayDate: isoDate,
    autoIndex: autoIdx,
    currentIndex: resolvedIdx,
    offset,
    chatOpacity,
    isAutoToday: resolvedIdx === autoIdx && offset === 0,
    count: catalog.length,
    current: buildCompactCatalog([current])[0],
    items: buildCompactCatalog(catalog),
  };
}

function applyArtworkSelection(action, slug) {
  const catalog = loadCatalog();
  const count = catalog.length;
  const { baseDays, isoDate } = getBaseDays();
  let { offset, chatOpacity } = loadState();

  if (action === "reset") {
    offset = 0;
  } else if (action === "next") {
    offset = mod(offset + 1, count);
  } else if (action === "prev") {
    offset = mod(offset - 1, count);
  } else if (action === "pick") {
    const idx = catalog.findIndex((x) => x.slug === slug);
    if (idx < 0) {
      throw new Error(`Unknown artwork slug: ${slug}`);
    }
    offset = mod(idx - baseDays, count);
  } else {
    throw new Error(`Unsupported action: ${action}`);
  }

  const targetIdx = mod(baseDays + offset, count);
  const entry = catalog[targetIdx];
  persistThemeAndState(entry, offset, chatOpacity, targetIdx, isoDate);
  return getGallerySnapshot();
}

function applyChatOpacity(rawOpacity) {
  const catalog = loadCatalog();
  const { baseDays, isoDate } = getBaseDays();
  const { offset } = loadState();
  const chatOpacity = clampOpacity(rawOpacity);
  const targetIdx = mod(baseDays + offset, catalog.length);
  const entry = catalog[targetIdx];
  persistThemeAndState(entry, offset, chatOpacity, targetIdx, isoDate);
  return getGallerySnapshot();
}

function readDataUrl(filePath) {
  const buf = fs.readFileSync(filePath);
  return `data:image/jpeg;base64,${buf.toString("base64")}`;
}

const server = new Server(
  { name: "daily-gallery", version: "1.0.0" },
  {
    capabilities: {
      tools: {},
      resources: {},
    },
  }
);

server.setRequestHandler(ListResourcesRequestSchema, async () => ({
  resources: [
    {
      uri: APP_URI,
      name: "Daily Gallery",
      description: "Browse and switch the 30 curated public-domain artworks for the Daily Gallery theme.",
      mimeType: APP_MIME,
      _meta: {
        ui: {
          prefersBorder: false,
        },
      },
    },
  ],
}));

server.setRequestHandler(ReadResourceRequestSchema, async (request) => {
  if (request.params.uri !== APP_URI) {
    throw new Error(`Unknown resource URI: ${request.params.uri}`);
  }
  const html = fs.readFileSync(appHtmlPath, "utf8");
  return {
    contents: [
      {
        uri: APP_URI,
        mimeType: APP_MIME,
        text: html,
        _meta: {
          ui: {
            prefersBorder: false,
          },
        },
      },
    ],
  };
});

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    {
      name: "open_daily_gallery",
      title: "Daily Gallery",
      description: "Open the Daily Gallery viewer to browse today's painting and switch among the 30 curated artworks.",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      _meta: {
        ui: { resourceUri: APP_URI },
        "com.google.antigravity/ui": {
          entrypoints: [
            { type: "global", title: "Daily Gallery" },
            { type: "aux_pane", title: "Daily Gallery" },
          ],
        },
      },
    },
    {
      name: "gallery_get_thumbs",
      title: "Get gallery thumbnails",
      description: "App-only: returns base64 thumbnails for all 30 curated artworks.",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      _meta: {
        ui: { visibility: ["app"] },
      },
    },
    {
      name: "gallery_get_image",
      title: "Get artwork preview image",
      description: "App-only: returns the full-resolution Home wallpaper JPEG as a data URL.",
      inputSchema: {
        type: "object",
        properties: {
          slug: { type: "string" },
        },
        required: ["slug"],
        additionalProperties: false,
      },
      _meta: {
        ui: { visibility: ["app"] },
      },
    },
    {
      name: "gallery_select_artwork",
      title: "Select Daily Gallery artwork",
      description: "App-only: switch the active Daily Gallery Home wallpaper and accent palette atomically.",
      inputSchema: {
        type: "object",
        properties: {
          action: {
            type: "string",
            enum: ["pick", "next", "prev", "reset"],
          },
          slug: { type: "string" },
        },
        required: ["action"],
        additionalProperties: false,
      },
      _meta: {
        ui: { visibility: ["app"] },
      },
    },
    {
      name: "gallery_set_opacity",
      title: "Set chat wallpaper opacity",
      description: "App-only: persist and apply the chat wallpaper opacity (0 disables chat wallpaper).",
      inputSchema: {
        type: "object",
        properties: {
          chatOpacity: {
            type: "number",
            minimum: 0,
            maximum: 1,
          },
        },
        required: ["chatOpacity"],
        additionalProperties: false,
      },
      _meta: {
        ui: { visibility: ["app"] },
      },
    },
  ],
}));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args = {} } = request.params;

  if (name === "open_daily_gallery") {
    const snap = getGallerySnapshot();
    const cur = snap.current;
    return {
      content: [
        {
          type: "text",
          text: `Daily Gallery opened. Active (#${cur.day}/${snap.count}): ${cur.title_cn} (${cur.title_en}) by ${cur.artist}, ${cur.year}.`,
        },
      ],
      structuredContent: snap,
    };
  }

  if (name === "gallery_get_thumbs") {
    const catalog = loadCatalog();
    const thumbs = {};
    for (const item of catalog) {
      const thumbPath = path.join(pluginRoot, "assets", "thumbs", `${item.slug}.jpg`);
      if (fs.existsSync(thumbPath)) {
        thumbs[item.slug] = readDataUrl(thumbPath);
      }
    }
    return {
      content: [{ type: "text", text: `Loaded ${Object.keys(thumbs).length} thumbnails.` }],
      structuredContent: { thumbs },
    };
  }

  if (name === "gallery_get_image") {
    const slug = String(args.slug || "");
    const catalog = loadCatalog();
    const item = catalog.find((x) => x.slug === slug);
    if (!item) {
      return {
        isError: true,
        content: [{ type: "text", text: `Unknown artwork slug: ${slug}` }],
      };
    }
    const imgPath = path.join(pluginRoot, item.file.replaceAll("/", path.sep));
    const dataUrl = readDataUrl(imgPath);
    return {
      content: [{ type: "text", text: `Loaded image for ${item.title_en}.` }],
      structuredContent: { slug: item.slug, dataUrl },
    };
  }

  if (name === "gallery_select_artwork") {
    const action = String(args.action || "");
    const slug = args.slug ? String(args.slug) : undefined;
    try {
      const snap = applyArtworkSelection(action, slug);
      const cur = snap.current;
      return {
        content: [
          {
            type: "text",
            text: `Switched Daily Gallery to #${cur.day}/${snap.count}: ${cur.title_cn} (${cur.title_en}) by ${cur.artist}.`,
          },
        ],
        structuredContent: snap,
      };
    } catch (err) {
      return {
        isError: true,
        content: [{ type: "text", text: String(err?.message || err) }],
      };
    }
  }

  if (name === "gallery_set_opacity") {
    try {
      const snap = applyChatOpacity(args.chatOpacity);
      const label = snap.chatOpacity <= 0 ? "off" : `${Math.round(snap.chatOpacity * 100)}%`;
      return {
        content: [{ type: "text", text: `Updated chat wallpaper opacity to ${label}.` }],
        structuredContent: snap,
      };
    } catch (err) {
      return {
        isError: true,
        content: [{ type: "text", text: String(err?.message || err) }],
      };
    }
  }

  throw new Error(`Unknown tool: ${name}`);
});

const transport = new StdioServerTransport();
await server.connect(transport);
