import { createHostBridge } from "./bridge.js";
import { createCanvasController, SURFACE_DIMS } from "./canvas.js";
import {
  applyTweaksToDoc,
  renderTweaksPanel,
  updateDirtyButtons,
} from "./tweaks.js";
import { createCommentController } from "./comment.js";

const bridge = createHostBridge();

// DOM 引用
const titleEl = document.getElementById("project-title");
const metaEl = document.getElementById("project-meta");
const recentBtn = document.getElementById("btn-recent");
const controlsEl = document.getElementById("toolbar-controls");
const zoomReadoutEl = document.getElementById("zoom-readout");
const refreshBtn = document.getElementById("btn-refresh");
const commentBtn = document.getElementById("btn-comment");
const commentBadgeEl = document.getElementById("btn-comment-badge");
const sidebarBtn = document.getElementById("btn-sidebar");
const warningsBarEl = document.getElementById("warnings-bar");

const emptyViewEl = document.getElementById("empty-view");
const recentSectionEl = document.getElementById("recent-section");
const recentListEl = document.getElementById("recent-list");
const errorViewEl = document.getElementById("error-view");
const errorListEl = document.getElementById("error-list");
const errorBackBtn = document.getElementById("btn-error-back");
const loadingViewEl = document.getElementById("loading-view");
const loadingTextEl = document.getElementById("loading-text");

const viewportEl = document.getElementById("canvas-viewport");
const stageEl = document.getElementById("canvas-stage");
const panShieldEl = document.getElementById("pan-shield");

// 右侧面板（调节 / 批注双标签）
const sidePanelEl = document.getElementById("side-panel");
const tabTweaksBtn = document.getElementById("tab-tweaks");
const tabCommentsBtn = document.getElementById("tab-comments");
const paneTweaksEl = document.getElementById("pane-tweaks");
const paneCommentsEl = document.getElementById("pane-comments");

const tweaksBodyEl = document.getElementById("tweaks-body");
const tweaksCountEl = document.getElementById("tweaks-count");
const tweaksDirtyEl = document.getElementById("tweaks-dirty");
const tweaksStatusEl = document.getElementById("tweaks-status");
const tweaksResetBtn = document.getElementById("btn-tweaks-reset");
const tweaksSaveBtn = document.getElementById("btn-tweaks-save");

const state = {
  project: null,
  manifest: null,
  screens: [],
  recent: [],
  surface: "app",
  savedValues: {},
  currentValues: {},
  // 右侧栏默认宽度较窄：控件面板先收起，避免挤占画布预览空间。
  sidebarOpen: window.innerWidth >= 900,
  activeTab: "tweaks", // "tweaks" | "comments"
};

function setSidebarOpen(open) {
  state.sidebarOpen = Boolean(open);
  sidebarBtn.setAttribute("aria-pressed", String(state.sidebarOpen));
  sidePanelEl.hidden = !state.sidebarOpen;
}

function setActiveTab(tab) {
  state.activeTab = tab;
  const isTweaks = tab === "tweaks";

  tabTweaksBtn.classList.toggle("is-active", isTweaks);
  tabTweaksBtn.setAttribute("aria-selected", String(isTweaks));
  paneTweaksEl.hidden = !isTweaks;

  tabCommentsBtn.classList.toggle("is-active", !isTweaks);
  tabCommentsBtn.setAttribute("aria-selected", String(!isTweaks));
  paneCommentsEl.hidden = isTweaks;
}

const commentCtrl = createCommentController({
  listEl: document.getElementById("comments-body"),
  countEl: document.getElementById("comments-count"),
  toolbarBadgeEl: commentBadgeEl,
  pickBarEl: document.querySelector(".pick-bar"),
  pickIndicatorEl: document.getElementById("pick-indicator"),
  pickToggleBtn: document.getElementById("btn-pick-toggle"),
  statusEl: document.getElementById("comments-status"),
  clearBtn: document.getElementById("btn-comments-clear"),
  sendBtn: document.getElementById("btn-comments-send"),
  isPanning: () => canvasCtrl.isPanning(),
  onPickStateChange: (picking) => {
    commentBtn.setAttribute("aria-pressed", String(picking));
    canvasCtrl.setCommentMode(picking);
  },
  onSendAnnotations: async (annotations) => {
    return bridge.submitAnnotations(state.project, annotations);
  },
});

const canvasCtrl = createCanvasController({
  viewportEl,
  stageEl,
  panShieldEl,
  bottomClearance: bridge.mode === "mcp-app" ? 96 : 28,
  onTransformChange: ({ scale }) => {
    zoomReadoutEl.textContent = `${Math.round(scale * 100)}%`;
  },
  onIframeReady: (iframe, screen) => {
    try {
      applyTweaksToDoc(iframe.contentDocument, state.manifest?.tweaks || [], state.currentValues);
    } catch {
      // 忽略异常文档
    }
    commentCtrl.attachIframe(iframe, screen);
  },
});

function showView(mode) {
  emptyViewEl.hidden = mode !== "empty";
  errorViewEl.hidden = mode !== "error";
  loadingViewEl.hidden = mode !== "loading";
  viewportEl.hidden = mode !== "canvas";
  controlsEl.hidden = mode !== "canvas";
  recentBtn.hidden = mode === "empty" && state.recent.length === 0;
  sidePanelEl.hidden = mode !== "canvas" || !state.sidebarOpen;
  if (mode !== "canvas") {
    warningsBarEl.hidden = true;
  }
}

function renderWarnings(warnings) {
  if (!warnings || warnings.length === 0) {
    warningsBarEl.hidden = true;
    warningsBarEl.innerHTML = "";
    return;
  }
  warningsBarEl.hidden = false;
  warningsBarEl.innerHTML = "";
  const msg = document.createElement("span");
  msg.textContent = `内联提示（${warnings.length}）：${warnings.join("；")}`;
  const close = document.createElement("button");
  close.type = "button";
  close.className = "icon-btn";
  close.textContent = "×";
  close.setAttribute("aria-label", "关闭提示");
  close.addEventListener("click", () => {
    warningsBarEl.hidden = true;
  });
  warningsBarEl.append(msg, close);
}

function updateSurfaceButtons() {
  controlsEl.querySelectorAll("[data-surface]").forEach((btn) => {
    btn.classList.toggle("is-active", btn.dataset.surface === state.surface);
  });
}

function renderRecent(recentList) {
  if (Array.isArray(recentList)) {
    state.recent = recentList;
  }
  titleEl.textContent = "Infinite Canvas";
  metaEl.hidden = true;
  recentListEl.innerHTML = "";

  if (state.recent.length === 0) {
    recentSectionEl.hidden = true;
  } else {
    recentSectionEl.hidden = false;
    for (const item of state.recent) {
      const li = document.createElement("li");
      li.className = "recent-item";

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "recent-btn";

      const name = document.createElement("span");
      name.className = "recent-name";
      name.textContent = item.title || item.project;
      name.title = item.project;

      const surfaceLabel = SURFACE_DIMS[item.surface]?.label || item.surface || "";
      const sub = document.createElement("span");
      sub.className = "recent-sub";
      sub.textContent = [surfaceLabel, item.theme].filter(Boolean).join(" · ");

      btn.append(name, sub);
      btn.addEventListener("click", () => loadProject(item.project, { fit: true }));
      li.appendChild(btn);
      recentListEl.appendChild(li);
    }
  }
  showView("empty");
}

function showErrors(errors) {
  errorListEl.innerHTML = "";
  for (const err of errors) {
    const li = document.createElement("li");
    li.textContent = err;
    errorListEl.appendChild(li);
  }
  showView("error");
}

function applyAllTweaks() {
  const tweaks = state.manifest?.tweaks || [];
  for (const item of canvasCtrl.getArtboards()) {
    try {
      applyTweaksToDoc(item.iframe.contentDocument, tweaks, state.currentValues);
    } catch {
      // 忽略尚未加载的 iframe
    }
  }
}

function rebuildTweaksPanel() {
  const tweaks = state.manifest?.tweaks || [];
  renderTweaksPanel({
    bodyEl: tweaksBodyEl,
    countEl: tweaksCountEl,
    dirtyEl: tweaksDirtyEl,
    resetBtn: tweaksResetBtn,
    saveBtn: tweaksSaveBtn,
    tweaks,
    savedValues: state.savedValues,
    currentValues: state.currentValues,
    onChange: (id, value) => {
      state.currentValues[id] = value;
      applyAllTweaks();
      tweaksStatusEl.textContent = "";
      tweaksStatusEl.classList.remove("is-error");
      updateDirtyButtons({
        dirtyEl: tweaksDirtyEl,
        resetBtn: tweaksResetBtn,
        saveBtn: tweaksSaveBtn,
        tweaks,
        savedValues: state.savedValues,
        currentValues: state.currentValues,
      });
    },
  });
}

async function loadProject(projectPath, { fit = true } = {}) {
  const sameProject = state.project === projectPath;
  if (!sameProject) {
    loadingTextEl.textContent = "正在加载设计项目…";
    showView("loading");
  }

  let res;
  try {
    res = await bridge.loadProject(projectPath);
  } catch (err) {
    showErrors([`调用服务端失败：${err?.message || String(err)}`]);
    return;
  }

  if (!res.ok || !res.manifest) {
    showErrors(res.errors || ["未知错误"]);
    return;
  }

  state.project = res.project;
  state.manifest = res.manifest;
  state.screens = res.screens || [];
  if (!sameProject) {
    state.surface = res.manifest.surface || "app";
  }

  const saved = {};
  for (const tw of res.manifest.tweaks || []) {
    saved[tw.id] = tw.value;
  }
  state.savedValues = { ...saved };
  state.currentValues = { ...saved };

  titleEl.textContent = res.manifest.title;
  const metaParts = [res.manifest.theme];
  if (res.manifest.brief) metaParts.push(`brief: ${res.manifest.brief}`);
  metaEl.textContent = metaParts.join(" · ");
  metaEl.hidden = false;

  updateSurfaceButtons();
  commentCtrl.clearAll();
  commentCtrl.setPicking(false);

  tweaksStatusEl.textContent = "";
  tweaksStatusEl.classList.remove("is-error");
  rebuildTweaksPanel();

  showView("canvas");
  setSidebarOpen(state.sidebarOpen);
  renderWarnings(res.warnings);
  canvasCtrl.renderScreens(state.screens, state.surface, { fit: !sameProject || fit });
}

// 工具栏事件绑定
controlsEl.querySelectorAll("[data-surface]").forEach((btn) => {
  btn.addEventListener("click", () => {
    state.surface = btn.dataset.surface;
    updateSurfaceButtons();
    canvasCtrl.setSurface(state.surface);
    requestAnimationFrame(() => commentCtrl.syncAllPins());
  });
});

controlsEl.querySelectorAll("[data-zoom]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const mode = btn.dataset.zoom;
    if (mode === "fit") {
      canvasCtrl.fitToView();
    } else {
      canvasCtrl.setZoomPreset(Number(mode));
    }
  });
});

refreshBtn.addEventListener("click", () => {
  if (state.project) {
    loadProject(state.project, { fit: false });
  }
});

commentBtn.addEventListener("click", () => {
  const nextPicking = !commentCtrl.isPicking();
  if (nextPicking) {
    setSidebarOpen(true);
    setActiveTab("comments");
  }
  commentCtrl.setPicking(nextPicking);
});

sidebarBtn.addEventListener("click", () => {
  setSidebarOpen(!state.sidebarOpen);
});

tabTweaksBtn.addEventListener("click", () => {
  setActiveTab("tweaks");
  if (commentCtrl.isPicking()) {
    commentCtrl.setPicking(false);
  }
});

tabCommentsBtn.addEventListener("click", () => {
  setActiveTab("comments");
  if (!commentCtrl.isPicking()) {
    commentCtrl.setPicking(true);
  }
});

recentBtn.addEventListener("click", () => {
  commentCtrl.setPicking(false);
  renderRecent(state.recent);
});

errorBackBtn.addEventListener("click", () => {
  renderRecent(state.recent);
});

tweaksResetBtn.addEventListener("click", () => {
  state.currentValues = { ...state.savedValues };
  applyAllTweaks();
  rebuildTweaksPanel();
  tweaksStatusEl.textContent = "已恢复上次保存的参数";
  tweaksStatusEl.classList.remove("is-error");
});

tweaksSaveBtn.addEventListener("click", async () => {
  if (!state.project) return;
  tweaksSaveBtn.disabled = true;
  tweaksStatusEl.textContent = "保存中…";
  tweaksStatusEl.classList.remove("is-error");

  try {
    const res = await bridge.saveTweaks(state.project, state.currentValues);
    if (!res.ok || !res.manifest) {
      tweaksStatusEl.textContent = res.errors?.[0] || "保存失败";
      tweaksStatusEl.classList.add("is-error");
      tweaksSaveBtn.disabled = false;
      return;
    }
    state.manifest = res.manifest;
    const saved = {};
    for (const tw of res.manifest.tweaks || []) {
      saved[tw.id] = tw.value;
    }
    state.savedValues = { ...saved };
    state.currentValues = { ...saved };
    updateDirtyButtons({
      dirtyEl: tweaksDirtyEl,
      resetBtn: tweaksResetBtn,
      saveBtn: tweaksSaveBtn,
      tweaks: res.manifest.tweaks || [],
      savedValues: state.savedValues,
      currentValues: state.currentValues,
    });
    tweaksStatusEl.textContent = "已保存到 design.json";
  } catch (err) {
    tweaksStatusEl.textContent = `保存出错：${err?.message || String(err)}`;
    tweaksStatusEl.classList.add("is-error");
    tweaksSaveBtn.disabled = false;
  }
});

const conn = await bridge.connect({
  onToolInput: (args) => {
    if (args?.project) {
      loadingTextEl.textContent = "正在校验设计项目…";
      showView("loading");
    }
  },
  onProjectChange: (projectPath, opts = {}) => {
    if (Array.isArray(opts.recent)) {
      state.recent = opts.recent;
    }
    loadProject(projectPath, { fit: state.project !== projectPath });
  },
  onRecent: (recent) => {
    if (recent === null) {
      if (!state.project) renderRecent(state.recent);
      return;
    }
    renderRecent(recent);
  },
  onErrors: (errors) => {
    showErrors(errors);
  },
});

canvasCtrl.setBottomClearance(conn.mode === "mcp-app" ? 96 : 28);
commentCtrl.setDirectSend(conn.canDirectSend);
