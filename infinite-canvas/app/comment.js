const HOVER_BOX_ID = "__ic_hover_box__";
const HOVER_TAG_ID = "__ic_hover_tag__";
const PIN_LAYER_ID = "__ic_pin_layer__";

/**
 * 查找元素所在的最外层 <svg>（避免嵌套 <svg> 选到子画布）。
 */
function findOutermostSvg(el) {
  let svg = el.closest?.("svg");
  if (!svg) return null;
  while (svg.parentElement) {
    const parentSvg = svg.parentElement.closest?.("svg");
    if (!parentSvg) break;
    svg = parentSvg;
  }
  return svg;
}

/**
 * 将鼠标命中的细碎子节点规整为有意义的可选元素（图片 / 代码绘图形 / 标题 / 文字 / 按钮 / 区块）。
 */
function normalizeSelectableTarget(el, doc) {
  if (!el || el.nodeType !== 1) return null;
  if (
    el.id === HOVER_BOX_ID ||
    el.id === HOVER_TAG_ID ||
    el.id === PIN_LAYER_ID ||
    el.closest?.(`#${PIN_LAYER_ID}`)
  ) {
    return null;
  }
  if (el === doc.documentElement || el === doc.body) return null;

  // 按钮或链接内的图标/文本统一归整到交互按钮本身
  const interactive = el.closest?.("button, a");
  if (interactive && interactive !== doc.body) {
    return interactive;
  }

  // 代码绘制的完整视觉容器（<figure data-visual> / [data-visual] / [role="img"]）整体选中
  const visualRoot = el.closest?.("figure[data-visual], [data-visual], [role='img']");
  if (visualRoot && visualRoot !== doc.body && visualRoot !== doc.documentElement) {
    return visualRoot;
  }

  // 任意 SVG 内部节点规整为最外层 <svg>
  const outerSvg = findOutermostSvg(el);
  if (outerSvg && outerSvg !== doc.body) {
    return outerSvg;
  }

  return el;
}

/**
 * 识别元素的语义类别与视觉载体（img / svg / canvas / css / element），便于侧边栏展示并告知 AI。
 */
function classifyElement(el) {
  const tag = el.tagName.toLowerCase();
  if (tag === "img" || tag === "picture" || tag === "video") {
    return { kind: "图片", carrier: "img" };
  }
  if (tag === "svg") {
    return { kind: "图形", carrier: "svg" };
  }
  if (tag === "canvas") {
    return { kind: "图形", carrier: "canvas" };
  }
  if (
    el.hasAttribute?.("data-visual") ||
    el.getAttribute?.("role") === "img"
  ) {
    if (el.querySelector?.("canvas")) return { kind: "图形", carrier: "canvas" };
    if (el.querySelector?.("svg")) return { kind: "图形", carrier: "svg" };
    if (el.querySelector?.("img, picture, video")) return { kind: "图片", carrier: "img" };
    return { kind: "图形", carrier: "css" };
  }
  if (/^h[1-6]$/.test(tag)) {
    return { kind: "标题", carrier: "element" };
  }
  if (tag === "a" || tag === "button") {
    return { kind: "按钮", carrier: "element" };
  }
  if (tag === "input" || tag === "textarea" || tag === "select") {
    return { kind: "输入框", carrier: "element" };
  }
  if (
    tag === "p" ||
    tag === "blockquote" ||
    tag === "span" ||
    tag === "li" ||
    tag === "td" ||
    tag === "th" ||
    tag === "label" ||
    tag === "strong" ||
    tag === "em" ||
    tag === "figcaption"
  ) {
    return { kind: "文字", carrier: "element" };
  }
  return { kind: "区块", carrier: "element" };
}

/**
 * 为选中的 DOM 元素生成简短可读的 CSS 选择器路径（最多 4 层）。
 */
function buildShortSelector(el) {
  const parts = [];
  let cur = el;
  while (cur && cur.nodeType === 1 && parts.length < 4) {
    const tag = cur.tagName.toLowerCase();
    if (tag === "html" || tag === "body") break;

    if (cur.id && /^[a-zA-Z][\w-]*$/.test(cur.id)) {
      parts.unshift(`#${cur.id}`);
      break;
    }

    let seg = tag;
    const classes = Array.from(cur.classList || [])
      .filter((c) => c && !c.startsWith("__ic_") && c !== "is-in")
      .slice(0, 2);
    if (classes.length > 0) {
      seg += "." + classes.join(".");
    } else if (cur.parentElement) {
      const sameTag = Array.from(cur.parentElement.children).filter(
        (c) => c.tagName === cur.tagName
      );
      if (sameTag.length > 1) {
        seg += `:nth-of-type(${sameTag.indexOf(cur) + 1})`;
      }
    }
    parts.unshift(seg);
    cur = cur.parentElement;
  }
  return parts.join(" > ") || el.tagName.toLowerCase();
}

/**
 * 提取元素的内容摘要（图片/图形读 alt、aria-label、SVG <title> 或 <figcaption>，文本读前 40 字）。
 */
function extractSnippet(el, kind) {
  if (kind === "图片" || kind === "图形") {
    const svgTitle = el.querySelector?.("title")?.textContent?.trim() || "";
    const figcap = el.querySelector?.("figcaption")?.textContent?.trim() || "";
    const childAlt = el.querySelector?.("img")?.getAttribute?.("alt")?.trim() || "";
    const alt = (
      el.getAttribute?.("alt") ||
      el.getAttribute?.("aria-label") ||
      svgTitle ||
      childAlt ||
      figcap ||
      ""
    )
      .replace(/\s+/g, " ")
      .trim();
    if (alt) return alt.length > 40 ? `alt: ${alt.slice(0, 40)}…` : `alt: ${alt}`;
    const visualKind = el.getAttribute?.("data-visual")?.trim();
    return visualKind || el.tagName.toLowerCase();
  }
  const raw = (el.innerText || el.textContent || el.getAttribute?.("aria-label") || "")
    .replace(/\s+/g, " ")
    .trim();
  if (!raw) return "";
  return raw.length > 40 ? `${raw.slice(0, 40)}…` : raw;
}

export function createCommentController({
  listEl,
  countEl,
  toolbarBadgeEl,
  pickBarEl,
  pickIndicatorEl,
  pickToggleBtn,
  statusEl,
  clearBtn,
  sendBtn,
  isPanning,
  onPickStateChange,
  onSendAnnotations,
}) {
  let picking = false;
  let directSend = true;
  let nextId = 1;
  let hoveredItemId = null;
  // items: [{ id, iframe, screen, el, kind, carrier, selector, snippet, note }]
  let items = [];
  const cleanups = new Map(); // iframe -> () => void

  function ensureHoverElements(doc) {
    let box = doc.getElementById(HOVER_BOX_ID);
    if (!box) {
      box = doc.createElement("div");
      box.id = HOVER_BOX_ID;
      Object.assign(box.style, {
        position: "fixed",
        pointerEvents: "none",
        zIndex: "2147483647",
        border: "1.5px solid #C96442",
        background: "rgba(201, 100, 66, 0.08)",
        borderRadius: "2px",
        display: "none",
        boxSizing: "border-box",
      });
      doc.body?.appendChild(box);
    }
    let tag = doc.getElementById(HOVER_TAG_ID);
    if (!tag) {
      tag = doc.createElement("div");
      tag.id = HOVER_TAG_ID;
      Object.assign(tag.style, {
        position: "fixed",
        pointerEvents: "none",
        zIndex: "2147483647",
        background: "#1F1E1C",
        color: "#FAF7F1",
        fontFamily: "system-ui, -apple-system, sans-serif",
        fontSize: "11px",
        lineHeight: "1.2",
        padding: "2px 6px",
        borderRadius: "2px",
        whiteSpace: "nowrap",
        display: "none",
      });
      doc.body?.appendChild(tag);
    }
    return { box, tag };
  }

  function hideHover(doc) {
    const box = doc?.getElementById(HOVER_BOX_ID);
    const tag = doc?.getElementById(HOVER_TAG_ID);
    if (box) box.style.display = "none";
    if (tag) tag.style.display = "none";
  }

  function showHover(doc, el) {
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 && rect.height <= 0) return;
    const { box, tag } = ensureHoverElements(doc);
    box.style.display = "block";
    box.style.left = `${rect.left}px`;
    box.style.top = `${rect.top}px`;
    box.style.width = `${rect.width}px`;
    box.style.height = `${rect.height}px`;

    const { kind, carrier } = classifyElement(el);
    const carrierHint = carrier !== "element" ? carrier : el.tagName.toLowerCase();
    tag.textContent = `${kind} · ${carrierHint}`;
    tag.style.display = "block";
    tag.style.left = `${Math.max(4, rect.left)}px`;
    tag.style.top = `${rect.top > 24 ? rect.top - 22 : rect.bottom + 4}px`;
  }

  function ensurePinLayer(doc) {
    let layer = doc.getElementById(PIN_LAYER_ID);
    if (!layer) {
      layer = doc.createElement("div");
      layer.id = PIN_LAYER_ID;
      Object.assign(layer.style, {
        position: "fixed",
        inset: "0",
        pointerEvents: "none",
        zIndex: "2147483646",
        overflow: "hidden",
      });
      doc.body?.appendChild(layer);
    }
    return layer;
  }

  /**
   * 同步每个 iframe 内已选中区域的编号角标与虚线框。
   */
  function syncPinsForIframe(iframe) {
    let doc;
    try {
      doc = iframe.contentDocument;
      if (!doc || !doc.body) return;
    } catch {
      return;
    }

    const layer = ensurePinLayer(doc);
    layer.innerHTML = "";

    items.forEach((item, index) => {
      if (item.iframe !== iframe || !item.el.isConnected) return;
      const rect = item.el.getBoundingClientRect();
      if (rect.width <= 0 && rect.height <= 0) return;

      const isActive = item.id === hoveredItemId;
      const outline = doc.createElement("div");
      Object.assign(outline.style, {
        position: "fixed",
        left: `${rect.left}px`,
        top: `${rect.top}px`,
        width: `${rect.width}px`,
        height: `${rect.height}px`,
        border: isActive ? "2px solid #C96442" : "1px dashed #C96442",
        background: isActive ? "rgba(201, 100, 66, 0.14)" : "rgba(201, 100, 66, 0.05)",
        borderRadius: "2px",
        boxSizing: "border-box",
        pointerEvents: "none",
      });

      const badge = doc.createElement("div");
      badge.textContent = String(index + 1);
      Object.assign(badge.style, {
        position: "fixed",
        left: `${Math.max(2, rect.left - 2)}px`,
        top: `${Math.max(2, rect.top - 10)}px`,
        minWidth: "18px",
        height: "18px",
        padding: "0 4px",
        background: "#C96442",
        color: "#FAF7F1",
        fontFamily: "ui-monospace, Consolas, monospace",
        fontSize: "11px",
        fontWeight: "600",
        lineHeight: "18px",
        textAlign: "center",
        borderRadius: "2px",
        pointerEvents: "none",
      });

      layer.append(outline, badge);
    });
  }

  function syncAllPins() {
    const seen = new Set();
    for (const iframe of cleanups.keys()) {
      if (!seen.has(iframe)) {
        seen.add(iframe);
        syncPinsForIframe(iframe);
      }
    }
  }

  function updateSummaryControls() {
    const total = items.length;
    const filled = items.filter((it) => it.note.trim().length > 0).length;

    countEl.textContent = String(total);
    toolbarBadgeEl.textContent = String(total);
    toolbarBadgeEl.hidden = total === 0;

    clearBtn.disabled = total === 0;
    sendBtn.disabled = filled === 0;
    const baseLabel = directSend ? "发送给 AI" : "提交并复制";
    sendBtn.textContent = filled > 0 ? `${baseLabel}（${filled}）` : baseLabel;
  }

  function renderSidebarList(focusId = null) {
    listEl.innerHTML = "";

    if (items.length === 0) {
      const empty = document.createElement("p");
      empty.className = "comments-empty";
      empty.textContent = picking
        ? "点选模式已开启：直接点击画布中的任意图片、标题或文字，可一次选中多个区域。"
        : "点上方「开始点选」，再点击画布中的图片、标题或文字，即可在此列出并批量发给 AI 修改。";
      listEl.appendChild(empty);
      updateSummaryControls();
      return;
    }

    items.forEach((item, index) => {
      const card = document.createElement("div");
      card.className = "comment-item";
      card.dataset.itemId = String(item.id);

      const head = document.createElement("div");
      head.className = "comment-head";

      const num = document.createElement("span");
      num.className = "comment-num";
      num.textContent = String(index + 1);

      const kind = document.createElement("span");
      kind.className = "comment-kind";
      kind.textContent =
        item.carrier && item.carrier !== "element"
          ? `${item.kind}·${item.carrier}`
          : item.kind;

      const sel = document.createElement("span");
      sel.className = "comment-selector";
      sel.textContent = `${item.screen.name} · ${item.selector}`;
      sel.title = `${item.screen.file} · ${item.selector}`;

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "icon-btn";
      delBtn.setAttribute("aria-label", `移除第 ${index + 1} 条批注`);
      delBtn.title = "移除此条";
      delBtn.innerHTML =
        '<svg viewBox="0 0 16 16" width="11" height="11" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" stroke-linecap="round"/></svg>';
      delBtn.addEventListener("click", () => {
        items = items.filter((it) => it.id !== item.id);
        if (hoveredItemId === item.id) hoveredItemId = null;
        statusEl.textContent = "";
        statusEl.classList.remove("is-error");
        renderSidebarList();
        syncAllPins();
      });

      head.append(num, kind, sel, delBtn);
      card.appendChild(head);

      if (item.snippet) {
        const snip = document.createElement("div");
        snip.className = "comment-snippet";
        snip.textContent = item.snippet;
        snip.title = item.snippet;
        card.appendChild(snip);
      }

      const textarea = document.createElement("textarea");
      textarea.className = "comment-input";
      textarea.rows = 2;
      textarea.placeholder = `描述对这处${item.kind}的修改要求…`;
      textarea.value = item.note;
      textarea.setAttribute("aria-label", `第 ${index + 1} 条批注内容`);

      textarea.addEventListener("input", () => {
        item.note = textarea.value;
        statusEl.textContent = "";
        statusEl.classList.remove("is-error");
        updateSummaryControls();
      });

      textarea.addEventListener("focus", () => {
        hoveredItemId = item.id;
        card.classList.add("is-focused");
        try {
          item.el.scrollIntoView({ behavior: "smooth", block: "nearest" });
        } catch {
          // 忽略
        }
        syncPinsForIframe(item.iframe);
      });

      textarea.addEventListener("blur", () => {
        card.classList.remove("is-focused");
        if (hoveredItemId === item.id) {
          hoveredItemId = null;
          syncPinsForIframe(item.iframe);
        }
      });

      textarea.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
          e.preventDefault();
          handleSendAll();
        }
      });

      card.addEventListener("mouseenter", () => {
        hoveredItemId = item.id;
        syncPinsForIframe(item.iframe);
      });

      card.addEventListener("mouseleave", () => {
        if (document.activeElement !== textarea && hoveredItemId === item.id) {
          hoveredItemId = null;
          syncPinsForIframe(item.iframe);
        }
      });

      card.appendChild(textarea);
      listEl.appendChild(card);

      if (focusId === item.id) {
        requestAnimationFrame(() => {
          textarea.focus();
          card.scrollIntoView({ block: "nearest" });
        });
      }
    });

    updateSummaryControls();
  }

  function addOrFocusElement(iframe, screen, el) {
    // 若该元素已在批注列表中，直接聚焦其输入框避免重复编号
    const existing = items.find((it) => it.iframe === iframe && it.el === el);
    if (existing) {
      renderSidebarList(existing.id);
      syncPinsForIframe(iframe);
      return;
    }

    const { kind, carrier } = classifyElement(el);
    const selector = buildShortSelector(el);
    const snippet = extractSnippet(el, kind);
    const newItem = {
      id: nextId++,
      iframe,
      screen,
      el,
      kind,
      carrier,
      selector,
      snippet,
      note: "",
    };
    items.push(newItem);
    statusEl.textContent = "";
    statusEl.classList.remove("is-error");
    renderSidebarList(newItem.id);
    syncPinsForIframe(iframe);
  }

  function detachIframe(iframe) {
    const fn = cleanups.get(iframe);
    if (fn) {
      fn();
      cleanups.delete(iframe);
    }
  }

  function attachIframe(iframe, screen) {
    detachIframe(iframe);
    let doc;
    try {
      doc = iframe.contentDocument;
      if (!doc) return;
    } catch {
      return;
    }

    const onMouseMove = (e) => {
      if (!picking || isPanning()) return;
      const target = normalizeSelectableTarget(e.target, doc);
      if (!target) {
        hideHover(doc);
        return;
      }
      showHover(doc, target);
    };

    const onMouseLeave = () => {
      hideHover(doc);
    };

    const onClick = (e) => {
      if (!picking || isPanning()) return;
      const target = normalizeSelectableTarget(e.target, doc);
      if (!target) return;
      e.preventDefault();
      e.stopPropagation();
      hideHover(doc);
      addOrFocusElement(iframe, screen, target);
    };

    const onScrollOrResize = () => {
      syncPinsForIframe(iframe);
    };

    doc.addEventListener("mousemove", onMouseMove, true);
    doc.addEventListener("mouseleave", onMouseLeave, true);
    doc.addEventListener("click", onClick, true);
    iframe.contentWindow?.addEventListener("scroll", onScrollOrResize, { passive: true });
    iframe.contentWindow?.addEventListener("resize", onScrollOrResize, { passive: true });

    cleanups.set(iframe, () => {
      try {
        doc.removeEventListener("mousemove", onMouseMove, true);
        doc.removeEventListener("mouseleave", onMouseLeave, true);
        doc.removeEventListener("click", onClick, true);
        iframe.contentWindow?.removeEventListener("scroll", onScrollOrResize);
        iframe.contentWindow?.removeEventListener("resize", onScrollOrResize);
        hideHover(doc);
        const layer = doc.getElementById(PIN_LAYER_ID);
        if (layer) layer.remove();
      } catch {
        // 忽略已卸载文档
      }
    });

    syncPinsForIframe(iframe);
  }

  function setPicking(nextPicking) {
    picking = Boolean(nextPicking);
    pickBarEl.classList.toggle("is-picking", picking);
    pickToggleBtn.setAttribute("aria-pressed", String(picking));
    pickToggleBtn.textContent = picking ? "停止点选" : "开始点选";
    pickIndicatorEl.textContent = picking
      ? "正在点选：直接点击画布中的图片、标题或文字"
      : "点选已暂停，可正常操作画布内元素";

    if (!picking) {
      for (const iframe of cleanups.keys()) {
        try {
          hideHover(iframe.contentDocument);
        } catch {
          // 忽略
        }
      }
    }
    renderSidebarList();
    onPickStateChange?.(picking);
  }

  async function handleSendAll() {
    const ready = items.filter((it) => it.note.trim().length > 0);
    if (ready.length === 0) {
      statusEl.textContent = "请至少为一条选中的区域填写问题";
      statusEl.classList.add("is-error");
      return;
    }

    sendBtn.disabled = true;
    clearBtn.disabled = true;
    statusEl.textContent = directSend ? "正在发送给 AI…" : "正在提交批注…";
    statusEl.classList.remove("is-error");

    try {
      const outcome = await onSendAnnotations(
        ready.map((it) => ({
          screen: it.screen,
          kind: it.kind,
          carrier: it.carrier,
          selector: it.selector,
          snippet: it.snippet,
          comment: it.note.trim(),
        }))
      );
      // 保留尚未填写内容的草稿项，已发送项清空
      const sentIds = new Set(ready.map((it) => it.id));
      items = items.filter((it) => !sentIds.has(it.id));
      hoveredItemId = null;
      syncAllPins();
      renderSidebarList();
      if (outcome?.delivered === "direct") {
        statusEl.textContent = `已发送 ${ready.length} 条批注给 AI`;
      } else if (outcome?.copied) {
        statusEl.textContent = `已暂存并复制 ${ready.length} 条批注，可粘贴到对话或让 AI 读取`;
      } else {
        statusEl.textContent = `已暂存 ${ready.length} 条批注，请让 AI 调用 read_feedback 读取`;
      }
    } catch (err) {
      statusEl.textContent = `提交失败：${err?.message || "宿主未接受"}`;
      statusEl.classList.add("is-error");
      updateSummaryControls();
    }
  }

  pickToggleBtn.addEventListener("click", () => {
    setPicking(!picking);
  });

  clearBtn.addEventListener("click", () => {
    items = [];
    hoveredItemId = null;
    statusEl.textContent = "";
    statusEl.classList.remove("is-error");
    syncAllPins();
    renderSidebarList();
  });

  sendBtn.addEventListener("click", handleSendAll);

  function clearAll() {
    items = [];
    hoveredItemId = null;
    for (const fn of cleanups.values()) {
      fn();
    }
    cleanups.clear();
    statusEl.textContent = "";
    statusEl.classList.remove("is-error");
    renderSidebarList();
  }

  function setDirectSend(flag) {
    directSend = Boolean(flag);
    updateSummaryControls();
  }

  renderSidebarList();

  return {
    attachIframe,
    setPicking,
    setDirectSend,
    syncAllPins,
    clearAll,
    isPicking: () => picking,
    getCount: () => items.length,
  };
}
