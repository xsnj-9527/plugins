// Built from src/client/index.js for DeepSeek Harness ModuleLoader (do not edit manually).
window.__ModuleLoader__.load({
  id: "dsh-swarm",
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/client/index.js
var index_exports = {};
__export(index_exports, {
  apply: () => apply,
  inject: () => inject
});
module.exports = __toCommonJS(index_exports);
var import_react4 = __toESM(require("react"), 1);

// src/client/icons.jsx
var import_react = __toESM(require("react"), 1);
var import_jsx_runtime = require("react/jsx-runtime");
var PALETTES = [
  { key: "celadon", bg: "var(--sw-pigment-celadon-bg)", fg: "var(--sw-celadon)", accent: "var(--sw-ivory)" },
  { key: "sprout", bg: "var(--sw-pigment-sprout-bg)", fg: "var(--sw-sprout)", accent: "var(--sw-ivory)" },
  { key: "ochre", bg: "var(--sw-pigment-ochre-bg)", fg: "var(--sw-ochre)", accent: "var(--sw-ivory)" },
  { key: "coral", bg: "var(--sw-pigment-coral-bg)", fg: "var(--sw-coral)", accent: "var(--sw-ivory)" },
  { key: "sage", bg: "var(--sw-pigment-sage-bg)", fg: "var(--sw-sage)", accent: "var(--sw-ivory)" }
];
function hashName(name) {
  const s = String(name || "worker");
  let h = 2166136261;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}
function BauhausAvatar({ name = "worker", role = "worker", size = 26, status = "waiting" }) {
  const isCoord = role === "coordinator" || name === "coordinator";
  const isUser = name === "user";
  const isSystem = name === "monitor" || name === "system";
  const h = hashName(name);
  const pal = isCoord ? PALETTES[0] : isUser ? PALETTES[2] : isSystem ? PALETTES[3] : PALETTES[h % PALETTES.length];
  const variant = h % 8;
  const dotClass = status === "working" ? "sw-dot-working" : status === "done" ? "sw-dot-done" : status === "error" ? "sw-dot-error" : status === "killed" ? "sw-dot-killed" : "sw-dot-waiting";
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "sw-avatar-wrap", style: { width: size, height: size }, "aria-hidden": "true", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", { viewBox: "0 0 28 28", width: size, height: size, fill: "none", className: "sw-avatar-svg", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("rect", { x: "0.75", y: "0.75", width: "26.5", height: "26.5", rx: "7.5", fill: pal.bg, stroke: pal.fg, strokeOpacity: "0.28", strokeWidth: "1" }),
      isCoord ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", { cx: "14", cy: "14", r: "8.2", stroke: pal.fg, strokeWidth: "1.5" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M14 5.8 A8.2 8.2 0 0 1 22.2 14 L14 14 Z", fill: pal.fg, fillOpacity: "0.32" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", { cx: "14", cy: "14", r: "3", fill: pal.fg }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", { cx: "14", cy: "14", r: "1.2", fill: pal.accent })
      ] }) : isUser ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", { cx: "14", cy: "10.5", r: "3.4", fill: pal.fg }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M7.5 21.5 A6.5 6.5 0 0 1 20.5 21.5 Z", fill: pal.fg, fillOpacity: "0.45" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("line", { x1: "7.5", y1: "21.5", x2: "20.5", y2: "21.5", stroke: pal.fg, strokeWidth: "1.4", strokeLinecap: "round" })
      ] }) : isSystem ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("polygon", { points: "14,5.5 22,19.5 6,19.5", stroke: pal.fg, strokeWidth: "1.5", fill: pal.fg, fillOpacity: "0.18" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", { cx: "14", cy: "15.2", r: "2.2", fill: pal.fg })
      ] }) : renderWorkerGlyph(variant, pal)
    ] }),
    status && status !== "none" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: `sw-status-dot ${dotClass}` }) : null
  ] });
}
function renderWorkerGlyph(variant, pal) {
  switch (variant) {
    case 0:
      return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M14 6.2 A7.8 7.8 0 0 0 14 21.8 Z", fill: pal.fg }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", { cx: "18.6", cy: "10.5", r: "2.6", fill: pal.fg, fillOpacity: "0.4" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("line", { x1: "14", y1: "6.2", x2: "14", y2: "21.8", stroke: pal.accent, strokeWidth: "1.1" })
      ] });
    case 1:
      return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("polygon", { points: "14,5.8 22.2,14 14,22.2 5.8,14", stroke: pal.fg, strokeWidth: "1.45", fill: pal.fg, fillOpacity: "0.16" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("polygon", { points: "14,9.8 18.2,14 14,18.2 9.8,14", fill: pal.fg }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("line", { x1: "6.5", y1: "14", x2: "21.5", y2: "14", stroke: pal.accent, strokeWidth: "1", strokeOpacity: "0.7" })
      ] });
    case 2:
      return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M14 6 A8 8 0 0 1 22 14 L14 14 Z", fill: pal.fg }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M14 22 A8 8 0 0 1 6 14 L14 14 Z", fill: pal.fg, fillOpacity: "0.42" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", { cx: "10.2", cy: "10.2", r: "2.1", stroke: pal.fg, strokeWidth: "1.4" })
      ] });
    case 3:
      return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("rect", { x: "7.5", y: "6.8", width: "4.4", height: "14.4", rx: "1.2", fill: pal.fg }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", { cx: "17.3", cy: "14", r: "4.5", stroke: pal.fg, strokeWidth: "1.5", fill: pal.fg, fillOpacity: "0.2" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", { cx: "17.3", cy: "14", r: "1.6", fill: pal.fg })
      ] });
    case 4:
      return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("polygon", { points: "7,7 21,7 7,21", fill: pal.fg, fillOpacity: "0.82" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("rect", { x: "7", y: "7", width: "14", height: "14", rx: "1.5", stroke: pal.fg, strokeWidth: "1.3" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", { cx: "17.5", cy: "17.5", r: "2.3", fill: pal.fg })
      ] });
    case 5:
      return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M6.8 17.5 A7.2 7.2 0 0 1 21.2 17.5", stroke: pal.fg, strokeWidth: "1.7", strokeLinecap: "round" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M10.2 17.5 A3.8 3.8 0 0 1 17.8 17.5", fill: pal.fg, fillOpacity: "0.38" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", { cx: "14", cy: "18.2", r: "2.2", fill: pal.fg })
      ] });
    case 6:
      return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M7.2 16.5 A6.8 6.8 0 0 1 20.8 16.5 Z", fill: pal.fg, fillOpacity: "0.82" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("line", { x1: "6.5", y1: "19.8", x2: "21.5", y2: "19.8", stroke: pal.fg, strokeWidth: "1.6", strokeLinecap: "round" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", { cx: "14", cy: "8.2", r: "1.7", fill: pal.fg, fillOpacity: "0.45" })
      ] });
    default:
      return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("rect", { x: "6.8", y: "6.8", width: "6.2", height: "6.2", rx: "1", fill: pal.fg }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", { cx: "18", cy: "9.9", r: "3.1", fill: pal.fg, fillOpacity: "0.38" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("rect", { x: "6.8", y: "15.2", width: "14.4", height: "5.6", rx: "1.2", stroke: pal.fg, strokeWidth: "1.4", fill: pal.fg, fillOpacity: "0.16" })
      ] });
  }
}
function SwarmGlyph({ size = 15, className = "" }) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
    "svg",
    {
      viewBox: "0 0 18 18",
      width: size,
      height: size,
      fill: "none",
      stroke: "currentColor",
      strokeWidth: "1.45",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      className,
      "aria-hidden": "true",
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", { cx: "9", cy: "9", r: "6.2", strokeOpacity: "0.85" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", { cx: "9", cy: "9", r: "2.1", fill: "currentColor", stroke: "none" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", { cx: "13.8", cy: "4.8", r: "1.4", fill: "currentColor", stroke: "none" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", { cx: "4.2", cy: "13.2", r: "1.4", fill: "currentColor", stroke: "none" })
      ]
    }
  );
}
function IconExternal({ size = 13 }) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", { viewBox: "0 0 16 16", width: size, height: size, fill: "none", stroke: "currentColor", strokeWidth: "1.5", strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M6.5 3.5H3.5A1.5 1.5 0 0 0 2 5v7.5A1.5 1.5 0 0 0 3.5 14H11a1.5 1.5 0 0 0 1.5-1.5v-3" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M9.5 2H14v4.5" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M14 2L7.5 8.5" })
  ] });
}
function IconStop({ size = 13 }) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("svg", { viewBox: "0 0 16 16", width: size, height: size, fill: "none", stroke: "currentColor", strokeWidth: "1.5", "aria-hidden": "true", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("rect", { x: "4", y: "4", width: "8", height: "8", rx: "1.6", fill: "currentColor", stroke: "none" }) });
}
function IconSend({ size = 13 }) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", { viewBox: "0 0 16 16", width: size, height: size, fill: "none", stroke: "currentColor", strokeWidth: "1.55", strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M8 13V3.2" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M4.2 6.8L8 3l3.8 3.8" })
  ] });
}
function IconBranch({ size = 12 }) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", { viewBox: "0 0 16 16", width: size, height: size, fill: "none", stroke: "currentColor", strokeWidth: "1.45", strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", { cx: "5", cy: "4", r: "1.8" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", { cx: "11.5", cy: "6", r: "1.8" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", { cx: "5", cy: "12", r: "1.8" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M5 5.8v4.4M11.5 7.8c0 2.4-2.5 2.7-6.5 2.7" })
  ] });
}
function IconClose({ size = 14 }) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("svg", { viewBox: "0 0 16 16", width: size, height: size, fill: "none", stroke: "currentColor", strokeWidth: "1.6", strokeLinecap: "round", "aria-hidden": "true", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M4 4l8 8M12 4l-8 8" }) });
}

// src/client/SessionIsland.jsx
var import_react3 = __toESM(require("react"), 1);

// src/client/store.js
var hubs = /* @__PURE__ */ new Map();
var focusListeners = /* @__PURE__ */ new Set();
var onActivatedCallback = null;
function setOnSwarmActivated(fn) {
  onActivatedCallback = typeof fn === "function" ? fn : null;
}
function requestFocusMember(sessionId, memberName) {
  for (const fn of focusListeners) {
    try {
      fn(sessionId, memberName);
    } catch {
    }
  }
}
function subscribeFocusMember(fn) {
  focusListeners.add(fn);
  return () => {
    focusListeners.delete(fn);
  };
}
async function apiJson(url, opts = {}) {
  const res = await fetch(url, {
    cache: "no-store",
    headers: { "Content-Type": "application/json", ...opts.headers || {} },
    ...opts
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.ok) {
    throw new Error(data?.error || `HTTP ${res.status}`);
  }
  return data;
}
async function postHumanBoard(sessionId, message) {
  return apiJson("/dsh-swarm/api/post", {
    method: "POST",
    body: JSON.stringify({ sessionId, message })
  });
}
async function switchMemberModel(sessionId, name, model) {
  return apiJson("/dsh-swarm/api/model", {
    method: "POST",
    body: JSON.stringify({ sessionId, name, model })
  });
}
async function sendSwarmAction(payload) {
  return apiJson("/dsh-swarm/api/action", {
    method: "POST",
    body: JSON.stringify(payload)
  });
}
async function fetchAvailableModels() {
  const data = await apiJson("/dsh-swarm/api/models");
  return Array.isArray(data.models) ? data.models : [];
}
async function fetchMemberDetail(sessionId, name) {
  return apiJson(
    `/dsh-swarm/api/member?sessionId=${encodeURIComponent(sessionId)}&name=${encodeURIComponent(name)}`
  );
}
function getSessionHub(sessionId) {
  let hub = hubs.get(sessionId);
  if (hub) return hub;
  hub = {
    sessionId,
    swarm: null,
    viewingMember: null,
    armed: false,
    loaded: false,
    liveByMember: {},
    streamByMember: {},
    listeners: /* @__PURE__ */ new Set(),
    es: null,
    retryTimer: null,
    refs: 0,
    notify() {
      for (const fn of this.listeners) {
        try {
          fn();
        } catch {
        }
      }
    },
    applySnapshot(nextSwarm, viewingMember, armed, fromSse = false) {
      const prevActive = Boolean(this.swarm?.active);
      const nextActive = Boolean(nextSwarm?.active);
      const wasLoaded = this.loaded;
      this.loaded = true;
      this.swarm = nextSwarm ?? null;
      if (viewingMember !== void 0) this.viewingMember = viewingMember ?? null;
      if (armed !== void 0) this.armed = Boolean(armed);
      else if (nextActive) this.armed = false;
      if (this.swarm && Array.isArray(this.swarm.members)) {
        const names = /* @__PURE__ */ new Set();
        for (const m of this.swarm.members) {
          names.add(m.name);
          if (m.live) this.liveByMember[m.name] = m.live;
          if (m.status !== "working") delete this.streamByMember[m.name];
        }
        for (const k of Object.keys(this.streamByMember)) {
          if (!names.has(k)) delete this.streamByMember[k];
        }
      } else {
        this.streamByMember = {};
      }
      if (fromSse && wasLoaded && !prevActive && nextActive && onActivatedCallback) {
        try {
          onActivatedCallback(this.sessionId);
        } catch {
        }
      }
      this.notify();
    },
    applyTelemetry(payload) {
      const name = payload?.memberName;
      if (!name) return;
      if (payload.live) this.liveByMember[name] = payload.live;
      this.streamByMember[name] = payload.streaming ?? null;
      this.notify();
    },
    start() {
      if (this.es || typeof fetch !== "function") return;
      void fetch(`/dsh-swarm/api/state?sessionId=${encodeURIComponent(this.sessionId)}`, { cache: "no-store" }).then((r) => r.ok ? r.json() : null).then((data) => {
        if (this.refs > 0 && data?.ok && !this.loaded) {
          this.applySnapshot(data.swarm, data.viewingMember, data.armed, false);
        }
      }).catch(() => {
      });
      const connect = () => {
        if (this.refs <= 0 || typeof EventSource === "undefined") return;
        const es = new EventSource(`/dsh-swarm/api/events?sessionId=${encodeURIComponent(this.sessionId)}`);
        this.es = es;
        es.onmessage = (ev) => {
          if (this.refs <= 0) return;
          try {
            const msg = JSON.parse(ev.data);
            if (msg.type === "telemetry") {
              this.applyTelemetry(msg);
            } else if (msg.type === "arm") {
              this.armed = Boolean(msg.armed);
              this.notify();
            } else {
              this.applySnapshot(msg.swarm, msg.viewingMember, msg.armed, true);
            }
          } catch {
          }
        };
        es.onerror = () => {
          if (this.es === es) {
            es.close();
            this.es = null;
          }
          if (this.refs > 0 && !this.retryTimer) {
            this.retryTimer = setTimeout(() => {
              this.retryTimer = null;
              connect();
            }, 2500);
          }
        };
      };
      connect();
    },
    stop() {
      if (this.retryTimer) {
        clearTimeout(this.retryTimer);
        this.retryTimer = null;
      }
      if (this.es) {
        this.es.close();
        this.es = null;
      }
    },
    subscribe(listener) {
      this.listeners.add(listener);
      this.refs += 1;
      if (this.refs === 1) {
        hubs.set(this.sessionId, this);
        this.start();
      }
      return () => {
        this.listeners.delete(listener);
        this.refs = Math.max(0, this.refs - 1);
        if (this.refs === 0) {
          this.stop();
          if (hubs.get(this.sessionId) === this) hubs.delete(this.sessionId);
        }
      };
    }
  };
  hubs.set(sessionId, hub);
  return hub;
}
function disposeAllHubs() {
  for (const hub of hubs.values()) hub.stop();
  hubs.clear();
}

// src/client/SwarmPane.jsx
var import_react2 = __toESM(require("react"), 1);
var import_jsx_runtime2 = require("react/jsx-runtime");
function formatTokens(n) {
  if (!Number.isFinite(n) || n <= 0) return "";
  if (n < 1e3) return `${n} tok`;
  if (n < 1e6) return `${(n / 1e3).toFixed(1)}k tok`;
  return `${(n / 1e6).toFixed(2)}M tok`;
}
function formatDuration(ms) {
  if (!Number.isFinite(ms) || ms < 1e3) return "";
  const sec = Math.floor(ms / 1e3);
  if (sec < 60) return `${sec}s`;
  const min = Math.floor(sec / 60);
  return `${min}m ${sec % 60}s`;
}
function formatClock(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}
function resolveMemberVisual(member, live) {
  if (member.status === "killed") return { dot: "killed", label: "已终止", tone: "" };
  if (live?.phase === "error" || live?.lastError) return { dot: "error", label: "异常", tone: "coral" };
  if (member.status === "working") {
    if (live?.activeTools?.length > 0) {
      return { dot: "working", label: `工具 · ${live.activeTools[0].name}`, tone: "celadon" };
    }
    if (live?.phase === "responding") return { dot: "working", label: "回复中", tone: "celadon" };
    return { dot: "working", label: "思考中", tone: "ochre" };
  }
  if (member.donePostId) return { dot: "done", label: "已完成", tone: "sprout" };
  return { dot: "waiting", label: "休眠", tone: "" };
}
function renderFormattedBody(text) {
  const parts = String(text || "").split(/(@[a-z0-9][a-z0-9_-]*)/gi);
  return parts.map(
    (part, i) => part.startsWith("@") ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "sw-mention-tag", children: part }, i) : /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_react2.default.Fragment, { children: part }, i)
  );
}
function SwarmPane({
  sessionId,
  openNativeChat,
  canOpenNativeChat,
  useDocumentPortal,
  previewState = null
}) {
  const DocumentPortal = typeof useDocumentPortal === "function" ? useDocumentPortal() : null;
  const [, setTick] = (0, import_react2.useState)(0);
  const [hub, setHub] = (0, import_react2.useState)(null);
  const [tab, setTab] = (0, import_react2.useState)(previewState?.initialTab || "overview");
  const [selectedName, setSelectedName] = (0, import_react2.useState)(previewState?.initialMember || "coordinator");
  const [memberDetail, setMemberDetail] = (0, import_react2.useState)(previewState?.memberDetail || null);
  const [models, setModels] = (0, import_react2.useState)(previewState?.models || []);
  const [boardFilter, setBoardFilter] = (0, import_react2.useState)("all");
  const [boardDraft, setBoardDraft] = (0, import_react2.useState)("");
  const [nudgeDraft, setNudgeDraft] = (0, import_react2.useState)("");
  const [busy, setBusy] = (0, import_react2.useState)(false);
  const [error, setError] = (0, import_react2.useState)("");
  const [confirmKill, setConfirmKill] = (0, import_react2.useState)(null);
  const [showKilled, setShowKilled] = (0, import_react2.useState)(false);
  const [lightbox, setLightbox] = (0, import_react2.useState)(null);
  const [now, setNow] = (0, import_react2.useState)(() => Date.now());
  (0, import_react2.useEffect)(() => {
    if (previewState || !sessionId) return void 0;
    const h = getSessionHub(sessionId);
    setHub(h);
    const unsub = h.subscribe(() => setTick((v) => v + 1));
    const unsubFocus = subscribeFocusMember((sid, name) => {
      if (sid === sessionId && name) {
        setSelectedName(name);
        setTab("inspector");
      }
    });
    return () => {
      unsub();
      unsubFocus();
    };
  }, [sessionId, previewState]);
  const swarm = previewState ? previewState.swarm : hub?.swarm ?? null;
  const armed = previewState ? Boolean(previewState.armed) : Boolean(hub?.armed);
  const liveByMember = previewState ? previewState.liveByMember || {} : hub?.liveByMember || {};
  const streamByMember = previewState ? previewState.streamByMember || {} : hub?.streamByMember || {};
  const members = (0, import_react2.useMemo)(() => Array.isArray(swarm?.members) ? swarm.members : [], [swarm]);
  const liveMembers = (0, import_react2.useMemo)(() => members.filter((m) => m.status !== "killed"), [members]);
  const killedMembers = (0, import_react2.useMemo)(() => members.filter((m) => m.status === "killed"), [members]);
  const workingCount = (0, import_react2.useMemo)(() => liveMembers.filter((m) => m.status === "working").length, [liveMembers]);
  const workers = (0, import_react2.useMemo)(() => liveMembers.filter((m) => m.role === "worker"), [liveMembers]);
  const doneWorkers = (0, import_react2.useMemo)(() => workers.filter((w) => Boolean(w.donePostId)).length, [workers]);
  (0, import_react2.useEffect)(() => {
    if (previewState || workingCount === 0) return void 0;
    const id = setInterval(() => setNow(Date.now()), 1e3);
    return () => clearInterval(id);
  }, [workingCount, previewState]);
  (0, import_react2.useEffect)(() => {
    if (previewState || tab !== "inspector" || !sessionId || !swarm) return;
    let cancelled = false;
    void fetchMemberDetail(sessionId, selectedName).then((d) => {
      if (!cancelled) setMemberDetail(d);
    }).catch(() => {
    });
    if (models.length === 0) {
      void fetchAvailableModels().then((list) => {
        if (!cancelled) setModels(list);
      }).catch(() => {
      });
    }
    return () => {
      cancelled = true;
    };
  }, [tab, selectedName, sessionId, swarm?.updatedAt, previewState]);
  (0, import_react2.useEffect)(() => {
    if (!lightbox) return void 0;
    const onKey = (e) => {
      if (e.key === "Escape") setLightbox(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lightbox]);
  const inspectMember = (name) => {
    setSelectedName(name);
    setConfirmKill(null);
    setTab("inspector");
  };
  const runAction = async (fn) => {
    if (previewState) return;
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };
  const handleToggleArm = () => runAction(() => sendSwarmAction({ sessionId, action: "arm", armed: !armed }));
  const handleStopSwarm = () => runAction(() => sendSwarmAction({ sessionId, action: "stop" }));
  const handleSendBoard = async () => {
    const text = boardDraft.trim();
    if (!text) return;
    await runAction(async () => {
      await postHumanBoard(sessionId, text);
      setBoardDraft("");
    });
  };
  const handleNudge = async (memberName) => {
    const text = nudgeDraft.trim();
    if (!text) return;
    const payload = text.includes(`@${memberName}`) ? text : `@${memberName} ${text}`;
    await runAction(async () => {
      await postHumanBoard(sessionId, payload);
      setNudgeDraft("");
    });
  };
  if (!swarm) {
    return /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "sw-root", children: /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "sw-empty", children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(BauhausAvatar, { name: "coordinator", role: "coordinator", size: 44, status: armed ? "working" : "none" }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "sw-empty-title", children: "多智能体蜂群协作" }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "sw-empty-desc", children: [
        "在对话中输入 ",
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("code", { children: "/swarm <任务目标>" }),
        "，或点击下方开启蜂群武装态，下一条消息将自动拆分并调度并行子代理协作。"
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
        "button",
        {
          type: "button",
          className: `sw-btn ${armed ? "sw-btn-primary" : ""}`,
          disabled: busy,
          onClick: handleToggleArm,
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(SwarmGlyph, { size: 13 }),
            armed ? "已武装 · 下条消息启动蜂群" : "为下条消息开启蜂群"
          ]
        }
      )
    ] }) });
  }
  const posts = Array.isArray(swarm.board) ? swarm.board : [];
  const shots = Array.isArray(swarm.screenshots) ? swarm.screenshots : [];
  const taskLabelMap = new Map((swarm.plan?.tasks || []).map((t) => [t.name, t.label]));
  const threads = Array.isArray(swarm.plan?.threads) ? swarm.plan.threads : [];
  const groupedNames = new Set(threads.flatMap((th) => th.tasks || []));
  const ungroupedMembers = liveMembers.filter((m) => !groupedNames.has(m.name));
  const selectedMember = members.find((m) => m.name === selectedName) || members[0] || null;
  const renderMemberRow = (m) => {
    const lv = liveByMember[m.name] ?? m.live;
    const vis = resolveMemberVisual(m, lv);
    const taskLabel = taskLabelMap.get(m.name);
    const previewText = lv?.thinkingPreview || lv?.lastAction || m.doneSummary || taskLabel || m.brief || (m.role === "coordinator" ? "统筹拆解与结果验收" : "");
    const elapsed = lv?.turnStartedAt ? formatDuration(now - lv.turnStartedAt) : formatDuration(lv?.totalActiveMs);
    const tok = formatTokens(lv?.tokens?.total);
    const route = m.model || "";
    return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
      "button",
      {
        type: "button",
        className: "sw-group-item",
        onClick: () => inspectMember(m.name),
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(BauhausAvatar, { name: m.name, role: m.role, size: 28, status: vis.dot }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "sw-member-body", children: [
            /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "sw-member-top", children: [
              /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { className: "sw-member-name-wrap", children: [
                /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { className: "sw-member-name", children: [
                  "@",
                  m.name
                ] }),
                m.role === "coordinator" ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "sw-badge", children: "协调者" }) : null
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "sw-member-phase", "data-tone": vis.tone, children: vis.label })
            ] }),
            previewText ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "sw-member-preview", children: previewText }) : null,
            /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "sw-member-foot", children: [
              route ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: route }) : null,
              m.branchName ? /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { className: "sw-branch-tag", title: m.branchName, children: [
                /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(IconBranch, { size: 11 }),
                m.branchName.split("/").pop()
              ] }) : null,
              tok ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: tok }) : null,
              elapsed ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: elapsed }) : null
            ] })
          ] })
        ]
      },
      m.name
    );
  };
  const renderOverview = () => {
    const pct = workers.length > 0 ? Math.round(doneWorkers / workers.length * 100) : swarm.completed ? 100 : 0;
    const planTitle = swarm.plan?.goalTitle || "";
    const showPlanTitle = Boolean(planTitle && planTitle !== swarm.title);
    const goalDesc = swarm.plan?.goalLine || swarm.goal || "";
    return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "sw-scroll", children: [
      goalDesc || showPlanTitle || workers.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "sw-goal-box", children: [
        showPlanTitle ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "sw-goal-title", children: planTitle }) : null,
        goalDesc ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "sw-goal-line", children: goalDesc }) : null,
        workers.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "sw-progress-track", "aria-label": `进度 ${doneWorkers}/${workers.length}`, children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "sw-progress-fill", style: { width: `${pct}%` } }) }) : null
      ] }) : null,
      threads.map((th) => {
        const thMembers = (th.tasks || []).map((name) => liveMembers.find((m) => m.name === name)).filter(Boolean);
        if (thMembers.length === 0) return null;
        return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "sw-section", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "sw-section-head", children: [
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: th.title }),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { children: [
              thMembers.filter((m) => m.donePostId).length,
              "/",
              thMembers.length
            ] })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "sw-group", children: thMembers.map(renderMemberRow) })
        ] }, th.id || th.title);
      }),
      ungroupedMembers.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "sw-section", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "sw-section-head", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: threads.length > 0 ? "协调与未分组" : "成员名册" }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { children: [
            workingCount,
            " 活跃 / ",
            liveMembers.length,
            " 在线"
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "sw-group", children: ungroupedMembers.map(renderMemberRow) })
      ] }) : null,
      shots.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "sw-section", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "sw-section-head", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: "视觉进度时间线" }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { children: [
            shots.length,
            " 帧"
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "sw-shots-grid", children: shots.slice(-8).reverse().map((s) => {
          const src = s.previewDataUrl || `/dsh-swarm/api/screenshot?sessionId=${encodeURIComponent(sessionId)}&id=${encodeURIComponent(s.id)}`;
          return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
            "button",
            {
              type: "button",
              className: "sw-shot-card",
              onClick: () => setLightbox({ src, caption: `${s.caption} · @${s.author}` }),
              children: [
                /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("img", { className: "sw-shot-img", src, alt: s.caption }),
                /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "sw-shot-cap", children: s.caption })
              ]
            },
            s.id
          );
        }) })
      ] }) : null,
      killedMembers.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "sw-section", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
          "button",
          {
            type: "button",
            className: "sw-btn sw-btn-ghost",
            onClick: () => setShowKilled((v) => !v),
            children: [
              showKilled ? "收起" : "查看",
              "已终止成员 (",
              killedMembers.length,
              ")"
            ]
          }
        ),
        showKilled ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "sw-group", children: killedMembers.map(renderMemberRow) }) : null
      ] }) : null
    ] });
  };
  const renderInspector = () => {
    if (!selectedMember) return null;
    const lv = liveByMember[selectedMember.name] ?? selectedMember.live;
    const stream = streamByMember[selectedMember.name] ?? memberDetail?.streaming;
    const trace = memberDetail?.trace || [];
    const vis = resolveMemberVisual(selectedMember, lv);
    const currentRoute = selectedMember.provider && selectedMember.model ? `${selectedMember.provider}/${selectedMember.model}` : selectedMember.model || "";
    return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(import_jsx_runtime2.Fragment, { children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "sw-pill-strip", role: "listbox", "aria-label": "选择成员", children: members.map((m) => {
        const mv = resolveMemberVisual(m, liveByMember[m.name] ?? m.live);
        return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
          "button",
          {
            type: "button",
            className: "sw-member-chip",
            "aria-pressed": m.name === selectedMember.name ? "true" : "false",
            onClick: () => inspectMember(m.name),
            children: [
              /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(BauhausAvatar, { name: m.name, role: m.role, size: 20, status: mv.dot }),
              /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { children: [
                "@",
                m.name
              ] })
            ]
          },
          m.name
        );
      }) }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "sw-scroll", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "sw-insp-controls", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "sw-insp-row", children: [
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "sw-insp-label", children: "模型" }),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
              "select",
              {
                className: "sw-select",
                "aria-label": "切换模型",
                value: currentRoute,
                disabled: busy || selectedMember.status === "killed",
                onChange: (e) => {
                  const nextModel = e.target.value;
                  if (!nextModel || nextModel === currentRoute) return;
                  void runAction(() => switchMemberModel(sessionId, selectedMember.name, nextModel));
                },
                children: [
                  currentRoute && !models.some((x) => x.id === currentRoute) ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("option", { value: currentRoute, children: currentRoute }) : null,
                  models.map((item) => /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("option", { value: item.id, children: item.id }, item.id)),
                  models.length === 0 && !currentRoute ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("option", { value: "", children: "继承默认模型" }) : null
                ]
              }
            )
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "sw-insp-row", children: [
            selectedMember.role === "worker" && canOpenNativeChat?.() ? /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
              "button",
              {
                type: "button",
                className: "sw-btn",
                onClick: () => openNativeChat?.(selectedMember.parentSessionId || swarm.rootSessionId, selectedMember.sessionId),
                children: [
                  /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(IconExternal, { size: 12 }),
                  "原生子会话"
                ]
              }
            ) : null,
            /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "sw-insp-actions-right", children: [
              selectedMember.status === "working" ? /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
                "button",
                {
                  type: "button",
                  className: "sw-btn",
                  disabled: busy,
                  onClick: () => runAction(() => sendSwarmAction({ sessionId, action: "interrupt", name: selectedMember.name })),
                  children: [
                    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(IconStop, { size: 12 }),
                    "中断"
                  ]
                }
              ) : null,
              selectedMember.role === "worker" && selectedMember.status !== "killed" ? confirmKill === selectedMember.name ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
                "button",
                {
                  type: "button",
                  className: "sw-btn sw-btn-danger",
                  disabled: busy,
                  onClick: () => runAction(async () => {
                    await sendSwarmAction({ sessionId, action: "kill", name: selectedMember.name });
                    setConfirmKill(null);
                  }),
                  children: "确认终止"
                }
              ) : /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
                "button",
                {
                  type: "button",
                  className: "sw-btn sw-btn-danger",
                  disabled: busy,
                  onClick: () => setConfirmKill(selectedMember.name),
                  children: "终止"
                }
              ) : null
            ] })
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "sw-insp-meta", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "sw-member-phase", "data-tone": vis.tone, children: vis.label }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { children: [
            "步数 ",
            lv?.step ?? 0
          ] }),
          lv?.tokens?.total ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: formatTokens(lv.tokens.total) }) : null,
          lv?.speed?.tps ? /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { children: [
            "~",
            lv.speed.tps,
            " t/s"
          ] }) : null,
          selectedMember.branchName ? /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { className: "sw-branch-tag", title: selectedMember.branchName, children: [
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(IconBranch, { size: 11 }),
            selectedMember.branchName.split("/").pop()
          ] }) : null
        ] }),
        stream?.active && stream.thinking ? /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "sw-section", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "sw-section-head", children: [
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: "实时思考流" }),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: "Streaming" })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "sw-stream-box", "data-kind": "thinking", children: stream.thinking })
        ] }) : null,
        stream?.active && stream.text ? /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "sw-section", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "sw-section-head", children: [
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: "实时回复流" }),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: "Streaming" })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "sw-stream-box", "data-kind": "reply", children: stream.text })
        ] }) : null,
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "sw-section", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "sw-section-head", children: [
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: "执行轨迹" }),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { children: [
              trace.length,
              " 条"
            ] })
          ] }),
          trace.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "sw-group", style: { padding: "14px 12px", color: "var(--sw-text-3)", fontSize: 12 }, children: "暂无已提交的思考或工具记录。" }) : /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "sw-group", children: trace.slice(-30).reverse().map((item) => /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "sw-trace-item sw-group-row", children: [
            /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "sw-trace-head", children: [
              item.kind === "tool" ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "sw-trace-tool", children: item.name }) : /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: `sw-badge ${item.kind === "error" ? "sw-badge-error" : item.kind === "thinking" ? "sw-badge-warn" : "sw-badge-active"}`, children: item.kind === "thinking" ? "思考" : item.kind === "reply" ? "回复" : "异常" }),
              /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { className: "sw-post-id", children: [
                item.durationMs ? `${item.durationMs}ms · ` : "",
                formatClock(item.timestamp)
              ] })
            ] }),
            item.input ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("pre", { className: "sw-trace-pre", children: item.input }) : null,
            item.output ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("pre", { className: "sw-trace-pre", children: item.output }) : null,
            item.text ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("pre", { className: "sw-trace-pre", children: item.text }) : null
          ] }, item.id)) })
        ] })
      ] }),
      selectedMember.status !== "killed" ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "sw-footer", children: /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "sw-input-row", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
          "textarea",
          {
            className: "sw-textarea",
            rows: 1,
            placeholder: `定向提醒 @${selectedMember.name}…`,
            value: nudgeDraft,
            onChange: (e) => setNudgeDraft(e.target.value),
            onKeyDown: (e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void handleNudge(selectedMember.name);
              }
            }
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
          "button",
          {
            type: "button",
            className: "sw-btn sw-btn-primary",
            disabled: busy || !nudgeDraft.trim(),
            onClick: () => void handleNudge(selectedMember.name),
            "aria-label": "发送提醒",
            children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(IconSend, { size: 13 })
          }
        )
      ] }) }) : null
    ] });
  };
  const renderBoard = () => {
    const visiblePosts = boardFilter === "all" ? posts : posts.filter((p) => p.author === boardFilter || (p.mentions || []).includes(boardFilter));
    return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(import_jsx_runtime2.Fragment, { children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "sw-pill-strip", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
          "button",
          {
            type: "button",
            className: "sw-member-chip",
            "aria-pressed": boardFilter === "all" ? "true" : "false",
            onClick: () => setBoardFilter("all"),
            children: [
              "全部 (",
              posts.length,
              ")"
            ]
          }
        ),
        liveMembers.map((m) => /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
          "button",
          {
            type: "button",
            className: "sw-member-chip",
            "aria-pressed": boardFilter === m.name ? "true" : "false",
            onClick: () => setBoardFilter(m.name),
            children: [
              "@",
              m.name
            ]
          },
          m.name
        ))
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "sw-scroll", children: visiblePosts.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "sw-group", style: { padding: "16px 12px", color: "var(--sw-text-3)", fontSize: 12 }, children: "留言板暂无记录。" }) : /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "sw-group", children: visiblePosts.map((p) => {
        const authorObj = members.find((m) => m.name === p.author);
        return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "sw-post sw-group-row", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(BauhausAvatar, { name: p.author, role: authorObj?.role || p.author, size: 24, status: "none" }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "sw-post-content", children: [
            /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "sw-post-head", children: [
              /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { className: "sw-member-name", children: [
                "@",
                p.author
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { className: "sw-post-id", children: [
                "#",
                p.id
              ] }),
              p.isDone ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "sw-badge sw-badge-done", children: "done" }) : null,
              p.kind === "stall" ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "sw-badge sw-badge-error", children: "stall" }) : null,
              p.kind === "error" ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "sw-badge sw-badge-error", children: "error" }) : null,
              /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "sw-post-id", style: { marginLeft: "auto" }, children: formatClock(p.timestamp) })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "sw-post-text", children: renderFormattedBody(p.body) })
          ] })
        ] }, p.id);
      }) }) }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "sw-footer", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "sw-quick-mentions", children: liveMembers.map((m) => /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
          "button",
          {
            type: "button",
            className: "sw-quick-chip",
            onClick: () => setBoardDraft((prev) => prev ? `${prev} @${m.name} ` : `@${m.name} `),
            children: [
              "@",
              m.name
            ]
          },
          m.name
        )) }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "sw-input-row", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
            "textarea",
            {
              className: "sw-textarea",
              rows: 1,
              placeholder: "输入 @member 发言并唤醒成员…",
              value: boardDraft,
              onChange: (e) => setBoardDraft(e.target.value),
              onKeyDown: (e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void handleSendBoard();
                }
              }
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
            "button",
            {
              type: "button",
              className: "sw-btn sw-btn-primary",
              disabled: busy || !boardDraft.trim(),
              onClick: () => void handleSendBoard(),
              "aria-label": "发帖",
              children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(IconSend, { size: 13 })
            }
          )
        ] })
      ] })
    ] });
  };
  const statusBadgeClass = swarm.completed ? "sw-badge sw-badge-done" : swarm.active ? "sw-badge sw-badge-active" : "sw-badge";
  const statusBadgeLabel = swarm.completed ? "已完成" : swarm.active ? "进行中" : "已停止";
  const lightboxNode = lightbox ? /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "sw-lightbox", role: "dialog", "aria-modal": "true", onClick: () => setLightbox(null), children: [
    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("img", { src: lightbox.src, alt: lightbox.caption, onClick: (e) => e.stopPropagation() }),
    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "sw-lightbox-cap", children: lightbox.caption })
  ] }) : null;
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "sw-root", children: [
    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "sw-header", children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(BauhausAvatar, { name: "coordinator", role: "coordinator", size: 26, status: workingCount > 0 ? "working" : swarm.completed ? "done" : "waiting" }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "sw-header-title-wrap", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "sw-header-row", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "sw-header-title", title: swarm.title, children: swarm.title }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: statusBadgeClass, children: statusBadgeLabel })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "sw-header-meta", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { children: [
            workingCount,
            " 活跃 · ",
            liveMembers.length,
            " 成员"
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: "·" }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { children: [
            posts.length,
            " 帖子"
          ] })
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "sw-header-actions", children: swarm.active ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { type: "button", className: "sw-btn sw-btn-ghost", disabled: busy, onClick: handleStopSwarm, title: "停止蜂群", children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(IconStop, { size: 13 }) }) : null })
    ] }),
    error ? /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "sw-error-banner", role: "alert", children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: error }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { type: "button", className: "sw-btn sw-btn-ghost", onClick: () => setError(""), "aria-label": "关闭错误", children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(IconClose, { size: 12 }) })
    ] }) : null,
    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "sw-seg-wrap", children: /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "sw-seg", role: "tablist", "aria-label": "蜂群视图切换", children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("button", { type: "button", role: "tab", className: "sw-seg-btn", "aria-selected": tab === "overview", onClick: () => setTab("overview"), children: [
        "总览 ",
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { className: "sw-seg-count", children: [
          doneWorkers,
          "/",
          workers.length
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { type: "button", role: "tab", className: "sw-seg-btn", "aria-selected": tab === "inspector", onClick: () => setTab("inspector"), children: "追踪" }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("button", { type: "button", role: "tab", className: "sw-seg-btn", "aria-selected": tab === "board", onClick: () => setTab("board"), children: [
        "留言板 ",
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "sw-seg-count", children: posts.length })
      ] })
    ] }) }),
    tab === "overview" ? renderOverview() : tab === "inspector" ? renderInspector() : renderBoard(),
    lightboxNode ? DocumentPortal ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(DocumentPortal, { children: lightboxNode }) : lightboxNode : null
  ] });
}

// src/client/SessionIsland.jsx
var import_jsx_runtime3 = require("react/jsx-runtime");
function SwarmTabTitle({ useTabInfo }) {
  const info = typeof useTabInfo === "function" ? useTabInfo() : null;
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { style: { display: "inline-flex", alignItems: "center", gap: 5 }, children: [
    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(SwarmGlyph, { size: 14 }),
    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: info?.tab?.title || "蜂群" })
  ] });
}
function SwarmComposerToggle({ sessionId, openSwarmTab, useSession }) {
  const isSubagent = typeof useSession === "function" ? Boolean(useSession((s) => s?.subagent)) : false;
  const isRemoved = typeof useSession === "function" ? Boolean(useSession((s) => s?.removed)) : false;
  const [, setTick] = (0, import_react3.useState)(0);
  const [hub, setHub] = (0, import_react3.useState)(null);
  const [busy, setBusy] = (0, import_react3.useState)(false);
  (0, import_react3.useEffect)(() => {
    if (!sessionId || isSubagent || isRemoved) {
      setHub(null);
      return void 0;
    }
    const h = getSessionHub(sessionId);
    setHub(h);
    return h.subscribe(() => setTick((v) => v + 1));
  }, [sessionId, isSubagent, isRemoved]);
  if (!sessionId || isSubagent || isRemoved) return null;
  const active = Boolean(hub?.swarm?.active);
  const armed = Boolean(hub?.armed);
  const engaged = active || armed;
  const handleClick = async () => {
    if (active) {
      openSwarmTab?.(sessionId);
      return;
    }
    setBusy(true);
    try {
      await sendSwarmAction({ sessionId, action: "arm", armed: !armed });
      if (!armed) openSwarmTab?.(sessionId);
    } catch {
    } finally {
      setBusy(false);
    }
  };
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(
    "button",
    {
      type: "button",
      className: "sw-composer-pill",
      "data-engaged": engaged ? "true" : "false",
      disabled: busy,
      onClick: () => void handleClick(),
      title: active ? "打开蜂群侧栏面板" : armed ? "已开启蜂群武装态（点击取消）" : "为下条消息开启多智能体蜂群",
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(SwarmGlyph, { size: 13 }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: active ? "蜂群进行中" : armed ? "蜂群就绪" : "蜂群" })
      ]
    }
  );
}
function registerSessionIsland(ctx, openSwarmTab) {
  const disposers = [];
  if (typeof ctx.inject === "function") {
    ctx.inject(["sessionPanelActivities"], (spCtx) => {
      spCtx.effect(
        () => spCtx.sessionPanelActivities.register({
          id: "dsh-swarm-workers",
          order: 185,
          showOnIsland: true,
          title: () => "蜂群成员",
          observe: (sessionId) => {
            const hub = getSessionHub(sessionId);
            const actionCache = /* @__PURE__ */ new Map();
            const actionFor = (name) => {
              if (!actionCache.has(name)) {
                actionCache.set(name, {
                  kind: "goto",
                  onClick: () => {
                    openSwarmTab?.(sessionId);
                    requestFocusMember(sessionId, name);
                  }
                });
              }
              return actionCache.get(name);
            };
            const compute = () => {
              const sw = hub.swarm;
              if (!sw?.active || !Array.isArray(sw.members)) return [];
              return sw.members.filter((m) => m.role === "worker" && m.status !== "killed").map((m) => {
                const lv = hub.liveByMember[m.name] ?? m.live;
                const vis = resolveMemberVisual(m, lv);
                const status = vis.dot === "working" ? "running" : vis.dot === "error" ? "failed" : vis.dot === "done" ? "done" : "waiting";
                return {
                  id: `dsh-swarm:${m.name}`,
                  status,
                  text: `@${m.name} · ${vis.label}`,
                  time: Number.isFinite(lv?.turnStartedAt) ? lv.turnStartedAt : null,
                  action: actionFor(m.name),
                  details: {
                    title: `@${m.name}`,
                    statusText: vis.label,
                    description: [lv?.thinkingPreview || lv?.lastAction || m.brief || ""].filter(Boolean),
                    usage: lv?.tokens?.total > 0 ? { tokens: lv.tokens.total, durationMs: lv.totalActiveMs || void 0 } : void 0
                  }
                };
              });
            };
            let cached = compute();
            return {
              getSnapshot: () => cached,
              subscribe: (listener) => {
                const unsub = hub.subscribe(() => {
                  cached = compute();
                  listener();
                });
                cached = compute();
                return unsub;
              }
            };
          }
        }),
        "dsh-swarm: session panel activity"
      );
    });
  }
  if (ctx.slots?.inject) {
    disposers.push(
      ctx.slots.inject(
        "conversation.session.panel.activity.icon",
        () => ctx.slots.register(
          { name: "conversation.session.panel.activity.icon", key: "dsh-swarm-workers" },
          () => /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(SwarmGlyph, { size: 15 })
        )
      )
    );
  }
  return () => {
    for (const d of disposers) {
      try {
        d();
      } catch {
      }
    }
  };
}

// src/client/styles.js
var STYLE_ID = "dsh-swarm-macos-almond-v1";
var SWARM_CSS = `
.sw-root,
.sw-composer-pill {
  /* 浅色模式《杏花》青瓷压深色盘（满足 WCAG AA 对比度） */
  --sw-celadon: #2B7A82;
  --sw-sprout: #387A52;
  --sw-ochre: #956E2D;
  --sw-coral: #B34C44;
  --sw-sage: #5E7338;
  --sw-ivory: #3D3830;

  --sw-celadon-soft: color-mix(in srgb, var(--sw-celadon) 12%, transparent);
  --sw-sprout-soft: color-mix(in srgb, var(--sw-sprout) 13%, transparent);
  --sw-ochre-soft: color-mix(in srgb, var(--sw-ochre) 13%, transparent);
  --sw-coral-soft: color-mix(in srgb, var(--sw-coral) 13%, transparent);

  --sw-pigment-celadon-bg: color-mix(in srgb, var(--sw-celadon) 13%, transparent);
  --sw-pigment-sprout-bg: color-mix(in srgb, var(--sw-sprout) 13%, transparent);
  --sw-pigment-ochre-bg: color-mix(in srgb, var(--sw-ochre) 14%, transparent);
  --sw-pigment-coral-bg: color-mix(in srgb, var(--sw-coral) 13%, transparent);
  --sw-pigment-sage-bg: color-mix(in srgb, var(--sw-sage) 14%, transparent);

  --sw-surface: var(--dsw-alias-bg-base, transparent);
  --sw-group-bg: var(--dsw-alias-bg-layer-1, rgba(128, 128, 128, 0.055));
  --sw-well-bg: var(--dsw-alias-bg-layer-2, rgba(128, 128, 128, 0.09));
  --sw-hover-bg: var(--dsw-alias-bg-layer-2, rgba(128, 128, 128, 0.08));
  --sw-hairline: var(--dsw-alias-border-l3, rgba(128, 128, 128, 0.16));
  --sw-hairline-strong: var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.26));
  --sw-text-1: var(--dsw-alias-label-primary, #1D1F20);
  --sw-text-2: var(--dsw-alias-label-secondary, #52575A);
  --sw-text-3: var(--dsw-alias-label-tertiary, #7C8285);
}

html.dark .sw-root,
html[data-theme="dark"] .sw-root,
body.dark .sw-root,
[data-theme="dark"] .sw-root,
html.dark .sw-composer-pill,
html[data-theme="dark"] .sw-composer-pill,
body.dark .sw-composer-pill,
[data-theme="dark"] .sw-composer-pill {
  /* 精确映射用户 daily-gallery.json 《杏花》暗色五色素 */
  --sw-celadon: #73C2C9;
  --sw-sprout: #83B991;
  --sw-ochre: #CFAF77;
  --sw-coral: #CF857D;
  --sw-sage: #BBCB8B;
  --sw-ivory: #EAE4D8;

  --sw-celadon-soft: rgba(115, 194, 201, 0.14);
  --sw-sprout-soft: rgba(131, 185, 145, 0.15);
  --sw-ochre-soft: rgba(207, 175, 119, 0.15);
  --sw-coral-soft: rgba(207, 133, 125, 0.15);

  --sw-pigment-celadon-bg: rgba(115, 194, 201, 0.13);
  --sw-pigment-sprout-bg: rgba(131, 185, 145, 0.13);
  --sw-pigment-ochre-bg: rgba(207, 175, 119, 0.14);
  --sw-pigment-coral-bg: rgba(207, 133, 125, 0.13);
  --sw-pigment-sage-bg: rgba(187, 203, 139, 0.13);

  --sw-group-bg: var(--dsw-alias-bg-layer-1, rgba(234, 228, 216, 0.04));
  --sw-well-bg: var(--dsw-alias-bg-layer-2, rgba(234, 228, 216, 0.07));
  --sw-hover-bg: var(--dsw-alias-bg-layer-2, rgba(234, 228, 216, 0.075));
  --sw-hairline: var(--dsw-alias-border-l3, rgba(234, 228, 216, 0.10));
  --sw-hairline-strong: var(--dsw-alias-border-l2, rgba(234, 228, 216, 0.18));
  --sw-text-1: var(--dsw-alias-label-primary, #EAE4D8);
  --sw-text-2: var(--dsw-alias-label-secondary, #B5B1A7);
  --sw-text-3: var(--dsw-alias-label-tertiary, #809293);
}

.sw-root {
  box-sizing: border-box;
  height: 100%;
  min-height: 0;
  width: 100%;
  display: flex;
  flex-direction: column;
  background: var(--sw-surface);
  color: var(--sw-text-1);
  font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", "Segoe UI", system-ui, sans-serif;
  font-size: 13px;
  line-height: 1.45;
  -webkit-font-smoothing: antialiased;
  overflow: hidden;
}

.sw-root *,
.sw-root *::before,
.sw-root *::after {
  box-sizing: border-box;
}

.sw-root button:focus-visible,
.sw-root select:focus-visible,
.sw-root textarea:focus-visible,
.sw-root input:focus-visible,
.sw-composer-pill:focus-visible {
  outline: 2px solid var(--sw-celadon);
  outline-offset: 1px;
}

/* ── 顶部标题栏 ── */
.sw-header {
  flex: none;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 11px 14px 9px;
  border-bottom: 0.5px solid var(--sw-hairline);
}

.sw-header-title-wrap {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.sw-header-row {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
}

.sw-header-title {
  font-size: 13.5px;
  font-weight: 550;
  letter-spacing: -0.01em;
  color: var(--sw-text-1);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.sw-header-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 11.5px;
  color: var(--sw-text-3);
  font-variant-numeric: tabular-nums;
}

.sw-badge {
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 18px;
  padding: 0 7px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  background: var(--sw-well-bg);
  color: var(--sw-text-2);
}

.sw-badge-active { background: var(--sw-celadon-soft); color: var(--sw-celadon); }
.sw-badge-done { background: var(--sw-sprout-soft); color: var(--sw-sprout); }
.sw-badge-warn { background: var(--sw-ochre-soft); color: var(--sw-ochre); }
.sw-badge-error { background: var(--sw-coral-soft); color: var(--sw-coral); }

.sw-header-actions {
  flex: none;
  display: flex;
  align-items: center;
  gap: 4px;
}

/* ── macOS 分段控制器（Segmented Control） ── */
.sw-seg-wrap {
  flex: none;
  padding: 8px 14px;
  border-bottom: 0.5px solid var(--sw-hairline);
}

.sw-seg {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 2px;
  padding: 2px;
  border-radius: 8px;
  background: var(--sw-well-bg);
  border: 0.5px solid var(--sw-hairline);
}

.sw-seg-btn {
  appearance: none;
  border: 0.5px solid transparent;
  background: transparent;
  color: var(--sw-text-2);
  height: 25px;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  transition: background-color 140ms ease, color 140ms ease, border-color 140ms ease;
}

.sw-seg-btn:hover {
  color: var(--sw-text-1);
}

.sw-seg-btn[aria-selected="true"] {
  background: var(--sw-surface);
  color: var(--sw-text-1);
  border-color: var(--sw-hairline-strong);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.08), inset 0 0.5px 0 rgba(255, 255, 255, 0.12);
}

.sw-seg-count {
  font-size: 10.5px;
  font-variant-numeric: tabular-nums;
  color: var(--sw-text-3);
}

.sw-seg-btn[aria-selected="true"] .sw-seg-count {
  color: var(--sw-celadon);
}

/* ── 滚动内容区 & macOS Inset Grouped 列表 ── */
.sw-scroll {
  flex: 1 1 0;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 12px 14px 18px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.sw-section {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.sw-section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 4px;
  font-size: 11px;
  font-weight: 550;
  letter-spacing: 0.03em;
  color: var(--sw-text-3);
}

.sw-group {
  border-radius: 10px;
  background: var(--sw-group-bg);
  border: 0.5px solid var(--sw-hairline);
  overflow: hidden;
}

.sw-group-item {
  width: 100%;
  appearance: none;
  border: 0;
  background: transparent;
  color: inherit;
  text-align: left;
  padding: 9px 11px;
  display: flex;
  align-items: flex-start;
  gap: 10px;
  cursor: pointer;
  transition: background-color 120ms ease;
}

.sw-group-item + .sw-group-item,
.sw-group-row + .sw-group-row {
  border-top: 0.5px solid var(--sw-hairline);
}

.sw-group-item:hover {
  background: var(--sw-hover-bg);
}

/* ── 目标摘要区 ── */
.sw-goal-box {
  padding: 10px 12px;
  border-radius: 10px;
  background: var(--sw-group-bg);
  border: 0.5px solid var(--sw-hairline);
  border-left: 2.5px solid var(--sw-celadon);
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.sw-goal-title {
  font-size: 13px;
  font-weight: 550;
  color: var(--sw-text-1);
}

.sw-goal-line {
  font-size: 12px;
  color: var(--sw-text-2);
}

.sw-progress-track {
  margin-top: 4px;
  height: 3px;
  border-radius: 999px;
  background: var(--sw-well-bg);
  overflow: hidden;
}

.sw-progress-fill {
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, var(--sw-celadon), var(--sw-sprout));
  transition: width 260ms ease;
}

/* ── 包豪斯头像与状态呼吸点 ── */
.sw-avatar-wrap {
  position: relative;
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.sw-avatar-svg {
  display: block;
}

.sw-status-dot {
  position: absolute;
  right: -2px;
  bottom: -2px;
  width: 8px;
  height: 8px;
  border-radius: 999px;
  border: 1.5px solid var(--sw-surface);
}

.sw-dot-working {
  background: var(--sw-celadon);
  animation: sw-breathe 1.8s ease-in-out infinite;
}
.sw-dot-done { background: var(--sw-sprout); }
.sw-dot-error { background: var(--sw-coral); }
.sw-dot-waiting { background: var(--sw-text-3); opacity: 0.72; }
.sw-dot-killed { background: var(--sw-text-3); opacity: 0.35; }

@keyframes sw-breathe {
  0%, 100% { opacity: 1; transform: scale(1); }
  50% { opacity: 0.5; transform: scale(0.86); }
}

@media (prefers-reduced-motion: reduce) {
  .sw-dot-working { animation: none; }
  .sw-progress-fill, .sw-seg-btn, .sw-group-item { transition: none; }
}

/* ── 成员行主体 ── */
.sw-member-body {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.sw-member-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.sw-member-name-wrap {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.sw-member-name {
  font-size: 13px;
  font-weight: 550;
  color: var(--sw-text-1);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.sw-member-phase {
  flex: none;
  font-size: 11px;
  font-weight: 500;
  color: var(--sw-text-3);
}
.sw-member-phase[data-tone="celadon"] { color: var(--sw-celadon); }
.sw-member-phase[data-tone="ochre"] { color: var(--sw-ochre); }
.sw-member-phase[data-tone="sprout"] { color: var(--sw-sprout); }
.sw-member-phase[data-tone="coral"] { color: var(--sw-coral); }

.sw-member-preview {
  font-size: 12px;
  color: var(--sw-text-2);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  word-break: break-word;
}

.sw-member-foot {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  font-size: 11px;
  color: var(--sw-text-3);
  font-variant-numeric: tabular-nums;
}

.sw-branch-tag {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  max-width: 170px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  font-family: ui-monospace, SFMono-Regular, "SF Mono", Consolas, monospace;
  font-size: 10.5px;
}

/* ── 截图时间线 ── */
.sw-shots-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.sw-shot-card {
  appearance: none;
  padding: 0;
  border-radius: 9px;
  overflow: hidden;
  background: var(--sw-group-bg);
  border: 0.5px solid var(--sw-hairline);
  cursor: pointer;
  text-align: left;
  display: flex;
  flex-direction: column;
}

.sw-shot-card:hover {
  border-color: var(--sw-celadon);
}

.sw-shot-img {
  width: 100%;
  height: 82px;
  object-fit: cover;
  display: block;
  background: var(--sw-well-bg);
}

.sw-shot-cap {
  padding: 6px 8px;
  font-size: 11px;
  color: var(--sw-text-2);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* ── 思考追踪（Inspector） ── */
.sw-pill-strip {
  flex: none;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 14px;
  overflow-x: auto;
  scrollbar-width: none;
  border-bottom: 0.5px solid var(--sw-hairline);
  -webkit-mask-image: linear-gradient(90deg, #000 0%, #000 calc(100% - 22px), transparent 100%);
  mask-image: linear-gradient(90deg, #000 0%, #000 calc(100% - 22px), transparent 100%);
}
.sw-pill-strip::-webkit-scrollbar { display: none; }

.sw-member-chip {
  flex: none;
  appearance: none;
  border: 0.5px solid var(--sw-hairline);
  background: var(--sw-group-bg);
  color: var(--sw-text-2);
  border-radius: 999px;
  padding: 3px 9px 3px 4px;
  font-size: 12px;
  font-weight: 500;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
}

.sw-member-chip[aria-pressed="true"] {
  border-color: var(--sw-celadon);
  background: var(--sw-celadon-soft);
  color: var(--sw-text-1);
}

.sw-insp-controls {
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding: 9px 11px;
  border-radius: 10px;
  background: var(--sw-group-bg);
  border: 0.5px solid var(--sw-hairline);
}

.sw-insp-row {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.sw-insp-label {
  flex: none;
  font-size: 11px;
  color: var(--sw-text-3);
}

.sw-insp-actions-right {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.sw-insp-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px 10px;
  padding: 0 4px;
  font-size: 11.5px;
  color: var(--sw-text-3);
  font-variant-numeric: tabular-nums;
}

.sw-insp-meta > span {
  white-space: nowrap;
}

.sw-select {
  flex: 1 1 0;
  min-width: 0;
  height: 26px;
  padding: 0 8px;
  border-radius: 6px;
  border: 0.5px solid var(--sw-hairline-strong);
  background: var(--sw-surface);
  color: var(--sw-text-1);
  font-size: 11.5px;
}

.sw-btn {
  appearance: none;
  height: 26px;
  padding: 0 9px;
  border-radius: 6px;
  border: 0.5px solid var(--sw-hairline-strong);
  background: var(--sw-surface);
  color: var(--sw-text-1);
  font-size: 11.5px;
  font-weight: 500;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  cursor: pointer;
}

.sw-btn:hover:not(:disabled) {
  background: var(--sw-hover-bg);
}

.sw-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.sw-btn-primary {
  background: var(--sw-celadon);
  border-color: var(--sw-celadon);
  color: #131819;
}

html:not(.dark) .sw-btn-primary {
  color: #FFFFFF;
}

.sw-btn-danger {
  color: var(--sw-coral);
  border-color: color-mix(in srgb, var(--sw-coral) 40%, transparent);
}

.sw-btn-ghost {
  background: transparent;
  border-color: transparent;
  color: var(--sw-text-2);
  padding: 0 6px;
}

.sw-stream-box {
  padding: 10px 12px;
  border-radius: 9px;
  background: var(--sw-group-bg);
  border: 0.5px solid var(--sw-hairline);
  border-left: 2.5px solid var(--sw-ochre);
  font-size: 12px;
  white-space: pre-wrap;
  word-break: break-word;
  color: var(--sw-text-2);
}

.sw-stream-box[data-kind="reply"] {
  border-left-color: var(--sw-celadon);
  color: var(--sw-text-1);
}

.sw-trace-item {
  padding: 8px 11px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.sw-trace-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 11.5px;
}

.sw-trace-tool {
  font-family: ui-monospace, SFMono-Regular, "SF Mono", Consolas, monospace;
  font-size: 11.5px;
  font-weight: 550;
  color: var(--sw-celadon);
}

.sw-trace-pre {
  margin: 0;
  font-family: ui-monospace, SFMono-Regular, "SF Mono", Consolas, monospace;
  font-size: 11px;
  line-height: 1.4;
  color: var(--sw-text-2);
  white-space: pre-wrap;
  word-break: break-word;
}

/* ── 留言板 ── */
.sw-post {
  padding: 10px 12px;
  display: flex;
  gap: 10px;
}

.sw-post-content {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.sw-post-head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  font-size: 11.5px;
}

.sw-post-id {
  font-family: ui-monospace, SFMono-Regular, "SF Mono", Consolas, monospace;
  color: var(--sw-text-3);
  font-size: 11px;
}

.sw-post-text {
  font-size: 12.5px;
  color: var(--sw-text-1);
  white-space: pre-wrap;
  word-break: break-word;
}

.sw-mention-tag {
  color: var(--sw-celadon);
  font-weight: 500;
}

/* ── 底部输入框 ── */
.sw-footer {
  flex: none;
  padding: 9px 12px 10px;
  border-top: 0.5px solid var(--sw-hairline);
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.sw-quick-mentions {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.sw-quick-chip {
  appearance: none;
  border: 0.5px solid var(--sw-hairline);
  background: var(--sw-group-bg);
  color: var(--sw-text-2);
  border-radius: 999px;
  padding: 1px 7px;
  font-size: 11px;
  cursor: pointer;
}

.sw-quick-chip:hover {
  border-color: var(--sw-celadon);
  color: var(--sw-celadon);
}

.sw-input-row {
  display: flex;
  align-items: flex-end;
  gap: 6px;
}

.sw-textarea {
  flex: 1;
  min-height: 32px;
  max-height: 92px;
  resize: none;
  overflow-y: auto;
  padding: 6px 10px;
  border-radius: 8px;
  border: 0.5px solid var(--sw-hairline-strong);
  background: var(--sw-group-bg);
  color: var(--sw-text-1);
  font: inherit;
  font-size: 12px;
  line-height: 1.45;
}

/* ── 空态与错误横幅 ── */
.sw-empty {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  padding: 28px 20px;
  gap: 10px;
}

.sw-empty-title {
  font-size: 14px;
  font-weight: 550;
  color: var(--sw-text-1);
}

.sw-empty-desc {
  max-width: 260px;
  font-size: 12px;
  color: var(--sw-text-2);
  line-height: 1.55;
}

.sw-error-banner {
  margin: 8px 14px 0;
  padding: 7px 10px;
  border-radius: 8px;
  background: var(--sw-coral-soft);
  color: var(--sw-coral);
  font-size: 12px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

/* ── 截图灯箱 ── */
.sw-lightbox {
  position: fixed;
  inset: 0;
  z-index: 9999;
  background: rgba(14, 17, 18, 0.82);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 24px;
  gap: 12px;
}

.sw-lightbox img {
  max-width: min(92vw, 1080px);
  max-height: 82vh;
  border-radius: 10px;
  border: 0.5px solid rgba(234, 228, 216, 0.2);
}

.sw-lightbox-cap {
  color: #EAE4D8;
  font-size: 13px;
}

/* ── 输入框左侧 Swarm 快捷开关 ── */
.sw-composer-pill {
  appearance: none;
  height: 26px;
  padding: 0 9px;
  border-radius: 999px;
  border: 0.5px solid var(--sw-hairline-strong);
  background: transparent;
  color: var(--sw-text-2);
  font-size: 12px;
  font-weight: 500;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  cursor: pointer;
  transition: background-color 140ms ease, color 140ms ease, border-color 140ms ease;
}

.sw-composer-pill:hover {
  background: var(--sw-hover-bg);
  color: var(--sw-text-1);
}

.sw-composer-pill[data-engaged="true"] {
  background: var(--sw-celadon-soft);
  border-color: var(--sw-celadon);
  color: var(--sw-celadon);
}
`;
function mountSwarmStyles() {
  if (typeof document === "undefined") return () => {
  };
  const existing = document.querySelector(`style[data-dsh-swarm="${STYLE_ID}"]`);
  if (existing) existing.remove();
  const tag = document.createElement("style");
  tag.dataset.dshSwarm = STYLE_ID;
  tag.textContent = SWARM_CSS;
  document.head.appendChild(tag);
  return () => {
    try {
      tag.remove();
    } catch {
    }
  };
}

// src/client/index.js
var PLUGIN_ID = "dsh-swarm";
var TAB_KIND = "dsh-swarm";
var inject = ["slots", "sidebarRightTabs"];
function apply(ctx) {
  ctx.effect(() => mountSwarmStyles(), "dsh-swarm: styles");
  ctx.effect(() => () => disposeAllHubs(), "dsh-swarm: session hubs");
  let sidebarRightSvc = ctx.get?.("sidebarRight") || null;
  if (typeof ctx.inject === "function") {
    ctx.inject(["sidebarRight"], (srCtx) => {
      sidebarRightSvc = srCtx.sidebarRight;
      srCtx.effect(() => () => {
        if (sidebarRightSvc === srCtx.sidebarRight) sidebarRightSvc = null;
      }, "dsh-swarm: sidebarRight ref");
    });
  }
  const openSwarmTab = (sessionId) => {
    if (!sidebarRightSvc) return;
    try {
      const mounted = sidebarRightSvc.mounted?.getSnapshot?.();
      if (typeof sidebarRightSvc.openTabIn === "function" && sessionId && mounted && mounted !== sessionId) {
        sidebarRightSvc.openTabIn(sessionId, TAB_KIND);
      } else if (typeof sidebarRightSvc.openTab === "function") {
        sidebarRightSvc.openTab(TAB_KIND);
      }
    } catch {
    }
  };
  const canOpenNativeChat = () => {
    if (!sidebarRightSvc?.openResource) return false;
    if (typeof ctx.sidebarRightTabs?.get === "function") {
      return Boolean(ctx.sidebarRightTabs.get("subagentchat"));
    }
    return true;
  };
  const openNativeChat = (parentSessionId, workerSessionId) => {
    if (!sidebarRightSvc?.openResource || !parentSessionId || !workerSessionId) return;
    const query = new URLSearchParams({ parent: parentSessionId, mode: "continuable" });
    const addr = `dsh-resource://subagentchat/session/${encodeURIComponent(workerSessionId)}?${query}`;
    sidebarRightSvc.openResource(addr, { kind: "subagentchat", preferNewPane: true });
  };
  ctx.effect(() => {
    setOnSwarmActivated((sid) => openSwarmTab(sid));
    return () => setOnSwarmActivated(null);
  }, "dsh-swarm: auto-open on activation");
  ctx.effect(
    () => ctx.sidebarRightTabs.register({
      id: PLUGIN_ID,
      kind: TAB_KIND,
      priority: "extension",
      title: () => "蜂群",
      guide: [
        {
          id: "overview",
          order: 20,
          title: () => "蜂群协作",
          description: () => "多智能体总览、流式思考追踪与共享留言板",
          icon: () => import_react4.default.createElement(SwarmGlyph, { size: 16 })
        }
      ]
    }),
    "dsh-swarm: right sidebar tab"
  );
  ctx.effect(
    () => ctx.slots.inject(
      "sidebar.right.pane.tab",
      () => ctx.slots.register(
        {
          name: "sidebar.right.pane.tab",
          key: PLUGIN_ID,
          inject: () => ({ openNativeChat, canOpenNativeChat })
        },
        SwarmPane
      )
    ),
    "dsh-swarm: right sidebar body"
  );
  ctx.effect(
    () => ctx.slots.inject(
      "sidebar.right.pane.tab.title",
      () => ctx.slots.register(
        { name: "sidebar.right.pane.tab.title", key: PLUGIN_ID },
        SwarmTabTitle
      )
    ),
    "dsh-swarm: right sidebar title"
  );
  ctx.effect(
    () => ctx.slots.inject(
      "conversation.input.left",
      () => ctx.slots.register(
        {
          name: "conversation.input.left",
          id: PLUGIN_ID,
          inject: () => ({ openSwarmTab })
        },
        SwarmComposerToggle
      )
    ),
    "dsh-swarm: composer toggle"
  );
  ctx.effect(() => registerSessionIsland(ctx, openSwarmTab), "dsh-swarm: session island");
}

    return module.exports;
  }
});
