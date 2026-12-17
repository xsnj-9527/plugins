export const SURFACE_DIMS = {
  web: { width: 1440, height: 900, label: "网页" },
  app: { width: 1280, height: 800, label: "应用" },
  mobile: { width: 390, height: 844, label: "移动端" },
};

const MIN_SCALE = 0.1;
const MAX_SCALE = 2.0;
const ARTBOARD_GAP = 48;
const ARTBOARD_HEAD_HEIGHT = 26;

function clamp(v, lo, hi) {
  return Math.min(hi, Math.max(lo, v));
}

export function createCanvasController({
  viewportEl,
  stageEl,
  panShieldEl,
  bottomClearance = 96,
  onTransformChange,
  onIframeReady,
}) {
  let tx = 32;
  let ty = 32;
  let scale = 1;
  let autoFit = true;
  let clearance = bottomClearance;
  let currentSurface = "app";
  let artboards = []; // [{ screen, el, frameEl, dimEl, iframe }]
  let spaceHeld = false;
  let dragging = false;
  let dragStartX = 0;
  let dragStartY = 0;
  let dragOriginTx = 0;
  let dragOriginTy = 0;
  let commentMode = false;

  function applyTransform() {
    stageEl.style.transform = `translate(${tx}px, ${ty}px) scale(${scale})`;
    stageEl.style.setProperty("--canvas-scale", String(scale));
    onTransformChange?.({ tx, ty, scale });
  }

  function zoomAt(clientX, clientY, nextScale) {
    autoFit = false;
    const rect = viewportEl.getBoundingClientRect();
    const cx = clientX - rect.left;
    const cy = clientY - rect.top;
    const clamped = clamp(nextScale, MIN_SCALE, MAX_SCALE);
    const worldX = (cx - tx) / scale;
    const worldY = (cy - ty) / scale;
    scale = clamped;
    tx = cx - worldX * scale;
    ty = cy - worldY * scale;
    applyTransform();
  }

  function setZoomPreset(targetScale) {
    autoFit = false;
    const rect = viewportEl.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + Math.max(120, rect.height - clearance) / 2;
    zoomAt(cx, cy, targetScale);
  }

  function fitToView() {
    autoFit = true;
    if (artboards.length === 0) return;
    const rect = viewportEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const dim = SURFACE_DIMS[currentSurface] || SURFACE_DIMS.app;
    const totalWidth =
      artboards.length * dim.width + Math.max(0, artboards.length - 1) * ARTBOARD_GAP;
    const totalHeight = dim.height + ARTBOARD_HEAD_HEIGHT;

    const padX = 40;
    const padTop = 28;
    const availW = Math.max(120, rect.width - padX * 2);
    const availH = Math.max(140, rect.height - clearance - padTop);

    const nextScale = clamp(Math.min(availW / totalWidth, availH / totalHeight), MIN_SCALE, 1.0);
    scale = nextScale;
    tx = Math.round((rect.width - totalWidth * scale) / 2);
    ty = Math.round(padTop + Math.max(0, (availH - totalHeight * scale) / 2));
    applyTransform();
  }

  // 面板最大化或调整分栏宽度时，若尚未手动平移缩放则自动重新适配
  if (typeof ResizeObserver !== "undefined") {
    const ro = new ResizeObserver(() => {
      if (autoFit && artboards.length > 0) {
        fitToView();
      }
    });
    ro.observe(viewportEl);
  }

  function handleWheelEvent(e, clientX, clientY) {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      // 平滑处理鼠标滚轮与触控板捏合
      const factor = Math.exp(-e.deltaY * 0.0025);
      zoomAt(clientX, clientY, scale * factor);
      return;
    }
    // 普通滚轮平移画布
    e.preventDefault();
    autoFit = false;
    tx -= e.deltaX;
    ty -= e.deltaY;
    applyTransform();
  }

  viewportEl.addEventListener(
    "wheel",
    (e) => {
      handleWheelEvent(e, e.clientX, e.clientY);
    },
    { passive: false }
  );

  function startDrag(clientX, clientY) {
    autoFit = false;
    dragging = true;
    dragStartX = clientX;
    dragStartY = clientY;
    dragOriginTx = tx;
    dragOriginTy = ty;
    viewportEl.classList.add("is-panning");
    panShieldEl.hidden = false;
  }

  function stopDrag() {
    if (!dragging) return;
    dragging = false;
    viewportEl.classList.remove("is-panning");
    if (!spaceHeld) {
      panShieldEl.hidden = true;
    }
  }

  function isEditableTarget(el) {
    if (!el || !(el instanceof Element)) return false;
    const tag = el.tagName;
    return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable;
  }

  function setSpaceHeld(held) {
    if (spaceHeld === held) return;
    spaceHeld = held;
    if (held) {
      viewportEl.classList.add("is-panning");
      panShieldEl.hidden = false;
    } else if (!dragging) {
      viewportEl.classList.remove("is-panning");
      panShieldEl.hidden = true;
    }
  }

  window.addEventListener("keydown", (e) => {
    if (e.code === "Space" && !e.repeat && !isEditableTarget(document.activeElement)) {
      e.preventDefault();
      setSpaceHeld(true);
    }
  });

  window.addEventListener("keyup", (e) => {
    if (e.code === "Space") {
      setSpaceHeld(false);
    }
  });

  window.addEventListener("blur", () => {
    setSpaceHeld(false);
    stopDrag();
  });

  function onPointerDown(e) {
    // 中键拖拽始终允许平移
    if (e.button === 1) {
      e.preventDefault();
      startDrag(e.clientX, e.clientY);
      return;
    }
    if (e.button !== 0) return;
    // 空格+拖拽
    if (spaceHeld) {
      e.preventDefault();
      startDrag(e.clientX, e.clientY);
      return;
    }
    // 非评论模式下在空白画布或画板标题上直接左键拖拽平移
    if (!commentMode && !e.target.closest(".comment-popover")) {
      startDrag(e.clientX, e.clientY);
    }
  }

  viewportEl.addEventListener("pointerdown", onPointerDown);
  panShieldEl.addEventListener("pointerdown", (e) => {
    if (e.button === 0 || e.button === 1) {
      e.preventDefault();
      startDrag(e.clientX, e.clientY);
    }
  });

  window.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    tx = dragOriginTx + (e.clientX - dragStartX);
    ty = dragOriginTy + (e.clientY - dragStartY);
    applyTransform();
  });

  window.addEventListener("pointerup", stopDrag);
  window.addEventListener("pointercancel", stopDrag);

  function bindIframeNavigation(iframe) {
    let win;
    try {
      win = iframe.contentWindow;
      if (!win || !iframe.contentDocument) return;
    } catch {
      return;
    }

    // 在 iframe 内按 Ctrl+滚轮时同步以光标为中心缩放画布
    win.addEventListener(
      "wheel",
      (e) => {
        if (e.ctrlKey || e.metaKey) {
          e.preventDefault();
          const rect = iframe.getBoundingClientRect();
          const clientX = rect.left + e.clientX * scale;
          const clientY = rect.top + e.clientY * scale;
          const factor = Math.exp(-e.deltaY * 0.0025);
          zoomAt(clientX, clientY, scale * factor);
        }
      },
      { passive: false }
    );

    // 在 iframe 内按住空格时也能进入画布平移模式
    win.addEventListener("keydown", (e) => {
      const active = iframe.contentDocument?.activeElement;
      const tag = active?.tagName;
      const typing =
        tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || active?.isContentEditable;
      if (e.code === "Space" && !e.repeat && !typing) {
        e.preventDefault();
        setSpaceHeld(true);
      }
    });

    win.addEventListener("keyup", (e) => {
      if (e.code === "Space") {
        setSpaceHeld(false);
      }
    });

    // 中键按下直接从 iframe 切到画布平移
    win.addEventListener("mousedown", (e) => {
      if (e.button === 1) {
        e.preventDefault();
        const rect = iframe.getBoundingClientRect();
        startDrag(rect.left + e.clientX * scale, rect.top + e.clientY * scale);
      }
    });
  }

  function renderScreens(screens, surface, { fit = true } = {}) {
    currentSurface = SURFACE_DIMS[surface] ? surface : "app";
    const dim = SURFACE_DIMS[currentSurface];
    stageEl.innerHTML = "";
    artboards = [];

    for (const screen of screens) {
      const boardEl = document.createElement("div");
      boardEl.className = "artboard";

      const headEl = document.createElement("div");
      headEl.className = "artboard-head";

      const nameEl = document.createElement("span");
      nameEl.className = "artboard-name";
      nameEl.textContent = screen.name;

      const dimEl = document.createElement("span");
      dimEl.className = "artboard-dim";
      dimEl.textContent = `${screen.file} · ${dim.width}×${dim.height}`;

      headEl.append(nameEl, dimEl);

      const frameEl = document.createElement("div");
      frameEl.className = "artboard-frame";
      frameEl.style.width = `${dim.width}px`;
      frameEl.style.height = `${dim.height}px`;

      const iframe = document.createElement("iframe");
      iframe.className = "artboard-iframe";
      iframe.setAttribute("sandbox", "allow-scripts allow-same-origin");
      iframe.title = screen.name;

      const item = { screen, el: boardEl, frameEl, dimEl, iframe };
      iframe.addEventListener("load", () => {
        bindIframeNavigation(iframe);
        onIframeReady?.(iframe, screen);
      });
      iframe.srcdoc = screen.html;

      frameEl.appendChild(iframe);
      boardEl.append(headEl, frameEl);
      stageEl.appendChild(boardEl);
      artboards.push(item);
    }

    if (fit) {
      requestAnimationFrame(() => fitToView());
    } else {
      applyTransform();
    }
  }

  function setSurface(surface) {
    if (!SURFACE_DIMS[surface]) return;
    currentSurface = surface;
    const dim = SURFACE_DIMS[surface];
    for (const item of artboards) {
      item.frameEl.style.width = `${dim.width}px`;
      item.frameEl.style.height = `${dim.height}px`;
      item.dimEl.textContent = `${item.screen.file} · ${dim.width}×${dim.height}`;
    }
    fitToView();
  }

  function setCommentMode(active) {
    commentMode = Boolean(active);
    viewportEl.classList.toggle("is-comment-mode", commentMode);
  }

  function getArtboards() {
    return artboards;
  }

  function getTransform() {
    return { tx, ty, scale };
  }

  function isPanning() {
    return dragging || spaceHeld;
  }

  function setBottomClearance(px) {
    clearance = Number.isFinite(px) ? Math.max(0, px) : 28;
    if (autoFit && artboards.length > 0) {
      fitToView();
    }
  }

  return {
    renderScreens,
    setSurface,
    fitToView,
    setZoomPreset,
    setCommentMode,
    setBottomClearance,
    getArtboards,
    getTransform,
    isPanning,
  };
}
