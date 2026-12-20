import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
} from "@modelcontextprotocol/ext-apps";

const GENRE_FILTERS = [
  { id: "all", label: "All", match: () => true },
  { id: "post-imp", label: "Post-Impressionism", match: (g) => g.includes("后印象派") },
  { id: "imp", label: "Impressionism", match: (g) => g.includes("印象派外光") },
  { id: "romantic", label: "Romanticism", match: (g) => g.includes("浪漫主义") },
  { id: "woodblock", label: "Woodblock", match: (g) => g.includes("浮世绘") || g.includes("新版画") },
];

const state = {
  snapshot: null,
  thumbs: {},
  imageCache: new Map(),
  viewMode: "home", // "home" | "full"
  activeGenre: "all",
  busy: false,
  toastTimer: null,
  opacityTimer: null,
  opacityReqSeq: 0,
};

const app = new App({ name: "Daily Gallery", version: "1.0.0" }, {});

function el(id) {
  return document.getElementById(id);
}

function showToast(text, isError = false) {
  const node = el("toast");
  if (!node) return;
  node.textContent = text;
  node.classList.toggle("is-error", isError);
  node.classList.add("is-visible");
  if (state.toastTimer) clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => node.classList.remove("is-visible"), 2600);
}

function setBusy(busy) {
  state.busy = busy;
  document.querySelectorAll(".btn").forEach((b) => {
    b.disabled = busy;
  });
}

function applyArtAccent(item) {
  if (!item?.seeds) return;
  const root = document.documentElement;
  root.style.setProperty("--art-bg", item.seeds.background);
  root.style.setProperty("--art-primary", item.seeds.primary);
  root.style.setProperty("--art-link", item.seeds.link);
  root.style.setProperty("--art-fg", item.seeds.foreground);
}

function renderFilters() {
  const row = el("filters");
  if (!row) return;
  row.innerHTML = "";
  const items = state.snapshot?.items || [];
  for (const f of GENRE_FILTERS) {
    const count = items.filter((x) => f.match(x.genre)).length;
    if (f.id !== "all" && count === 0) continue;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "filter-tab" + (state.activeGenre === f.id ? " is-active" : "");
    btn.textContent = `${f.label} · ${count}`;
    btn.addEventListener("click", () => {
      state.activeGenre = f.id;
      renderFilters();
      renderGrid();
    });
    row.appendChild(btn);
  }
}

function renderHero() {
  const snap = state.snapshot;
  if (!snap?.current) return;
  const cur = snap.current;
  applyArtAccent(cur);

  el("day-badge").textContent = `#${String(cur.day).padStart(2, "0")} / ${snap.count}`;
  el("mode-badge").textContent = snap.isAutoToday ? "Today · Auto" : `Manual · ${snap.todayDate}`;
  el("hero-title-cn").textContent = cur.title_cn;
  el("hero-title-en").textContent = cur.title_en;
  el("hero-meta").textContent = `${cur.artist} · ${cur.year} · ${cur.genre}`;
  el("hero-source").textContent = `${cur.source} (${cur.license}) · ${cur.width}×${cur.height}`;

  const swatches = [
    { label: "Surface", hex: cur.seeds.background },
    { label: "Accent", hex: cur.seeds.primary },
    { label: "Link", hex: cur.seeds.link },
    { label: "Ink", hex: cur.seeds.foreground },
  ];
  const swWrap = el("swatches");
  swWrap.innerHTML = "";
  for (const s of swatches) {
    const chip = document.createElement("div");
    chip.className = "swatch";
    const dot = document.createElement("span");
    dot.className = "swatch-dot";
    dot.style.background = s.hex;
    const lbl = document.createElement("span");
    lbl.className = "swatch-label";
    lbl.textContent = `${s.label} ${s.hex}`;
    chip.append(dot, lbl);
    swWrap.appendChild(chip);
  }

  const stage = el("hero-stage");
  stage.classList.toggle("is-full", state.viewMode === "full");
  stage.style.backgroundColor = cur.seeds.background;

  el("toggle-home").classList.toggle("is-active", state.viewMode === "home");
  el("toggle-full").classList.toggle("is-active", state.viewMode === "full");

  const img = el("hero-img");
  // 先用缩略图即时占位，再异步换成原画高清图
  const cached = state.imageCache.get(cur.slug);
  if (cached) {
    img.src = cached;
  } else if (state.thumbs[cur.slug]) {
    img.src = state.thumbs[cur.slug];
    void loadHeroFullImage(cur.slug);
  } else {
    void loadHeroFullImage(cur.slug);
  }

  el("btn-reset").disabled = state.busy || snap.isAutoToday;
  syncOpacityControl(snap.chatOpacity);
}

function syncOpacityControl(rawVal) {
  const slider = el("chat-opacity");
  const label = el("chat-opacity-value");
  if (!slider || !label) return;
  const val = Math.max(0, Math.min(1, Number.isFinite(Number(rawVal)) ? Number(rawVal) : 0.4));
  const pct = Math.round(val * 100);
  slider.value = val.toFixed(2);
  slider.style.setProperty("--slider-pct", `${pct}%`);
  label.textContent = pct === 0 ? "Off" : `${pct}%`;
}

async function persistOpacity(val, showFeedback) {
  const reqId = ++state.opacityReqSeq;
  try {
    const res = await app.callServerTool({
      name: "gallery_set_opacity",
      arguments: { chatOpacity: val },
    });
    if (reqId !== state.opacityReqSeq) return;
    if (res?.isError) {
      showToast(res.content?.[0]?.text || "Opacity update failed", true);
      return;
    }
    if (res?.structuredContent) {
      state.snapshot = res.structuredContent;
      syncOpacityControl(state.snapshot.chatOpacity);
      if (showFeedback) {
        const pct = Math.round(state.snapshot.chatOpacity * 100);
        showToast(pct === 0 ? "Chat wallpaper turned off" : `Chat opacity set to ${pct}%`);
      }
    }
  } catch (err) {
    if (reqId === state.opacityReqSeq) {
      showToast(`Error: ${err?.message || err}`, true);
    }
  }
}

async function loadHeroFullImage(slug) {
  if (state.imageCache.has(slug)) return;
  try {
    const res = await app.callServerTool({
      name: "gallery_get_image",
      arguments: { slug },
    });
    const url = res?.structuredContent?.dataUrl;
    if (!url) return;
    // 防止内存无限增长，仅保留最近 6 张原图
    if (state.imageCache.size >= 6) {
      const oldest = state.imageCache.keys().next().value;
      state.imageCache.delete(oldest);
    }
    state.imageCache.set(slug, url);
    if (state.snapshot?.current?.slug === slug) {
      el("hero-img").src = url;
    }
  } catch (err) {
    console.warn("Failed to load full preview:", err);
  }
}

function renderGrid() {
  const grid = el("gallery-grid");
  const snap = state.snapshot;
  if (!grid || !snap?.items) return;

  const activeFilter = GENRE_FILTERS.find((f) => f.id === state.activeGenre) || GENRE_FILTERS[0];
  const visible = snap.items.filter((x) => activeFilter.match(x.genre));

  grid.innerHTML = "";
  for (const item of visible) {
    const isCurrent = item.slug === snap.current.slug;
    const card = document.createElement("button");
    card.type = "button";
    card.className = "art-card" + (isCurrent ? " is-current" : "");
    card.style.setProperty("--card-accent", item.seeds.primary);
    card.title = `${item.title_cn} — ${item.title_en} (${item.artist}, ${item.year})`;

    const frame = document.createElement("div");
    frame.className = "art-frame";
    const img = document.createElement("img");
    img.alt = item.title_en;
    img.loading = "lazy";
    if (state.thumbs[item.slug]) {
      img.src = state.thumbs[item.slug];
    }
    frame.appendChild(img);

    if (isCurrent) {
      const dot = document.createElement("span");
      dot.className = "active-indicator";
      dot.textContent = "ACTIVE";
      frame.appendChild(dot);
    }

    const cap = document.createElement("div");
    cap.className = "art-caption";
    const line1 = document.createElement("div");
    line1.className = "art-line-1";
    const num = document.createElement("span");
    num.className = "art-num";
    num.textContent = `#${String(item.day).padStart(2, "0")}`;
    const cn = document.createElement("span");
    cn.className = "art-cn";
    cn.textContent = item.title_cn;
    line1.append(num, cn);

    const artist = document.createElement("div");
    artist.className = "art-artist";
    artist.textContent = `${item.artist} · ${item.year}`;

    cap.append(line1, artist);
    card.append(frame, cap);

    card.addEventListener("click", () => {
      if (state.busy || isCurrent) return;
      void selectArtwork("pick", item.slug);
    });

    grid.appendChild(card);
  }
}

async function selectArtwork(action, slug) {
  setBusy(true);
  try {
    const args = slug ? { action, slug } : { action };
    const res = await app.callServerTool({
      name: "gallery_select_artwork",
      arguments: args,
    });
    if (res?.isError) {
      showToast(res.content?.[0]?.text || "Switch failed", true);
      return;
    }
    if (res?.structuredContent) {
      state.snapshot = res.structuredContent;
      renderHero();
      renderGrid();
      const cur = state.snapshot.current;
      showToast(`Applied #${String(cur.day).padStart(2, "0")} ${cur.title_cn} to Home`);
    }
  } catch (err) {
    showToast(`Error: ${err?.message || err}`, true);
  } finally {
    setBusy(false);
  }
}

async function loadAllThumbs() {
  try {
    const res = await app.callServerTool({
      name: "gallery_get_thumbs",
      arguments: {},
    });
    const thumbs = res?.structuredContent?.thumbs;
    if (thumbs) {
      state.thumbs = thumbs;
      renderGrid();
      if (state.snapshot?.current?.slug && !state.imageCache.has(state.snapshot.current.slug)) {
        const curSlug = state.snapshot.current.slug;
        if (thumbs[curSlug]) el("hero-img").src = thumbs[curSlug];
        void loadHeroFullImage(curSlug);
      }
    }
  } catch (err) {
    console.warn("Failed to load thumbnails:", err);
  }
}

function hydrateSnapshot(snap) {
  if (!snap || !snap.items) return;
  state.snapshot = snap;
  el("loading-state").hidden = true;
  el("app-main").hidden = false;
  renderFilters();
  renderHero();
  renderGrid();
  if (Object.keys(state.thumbs).length === 0) {
    void loadAllThumbs();
  }
}

function bindControls() {
  el("btn-prev").addEventListener("click", () => {
    if (!state.busy) void selectArtwork("prev");
  });
  el("btn-next").addEventListener("click", () => {
    if (!state.busy) void selectArtwork("next");
  });
  el("btn-reset").addEventListener("click", () => {
    if (!state.busy) void selectArtwork("reset");
  });
  el("toggle-home").addEventListener("click", () => {
    state.viewMode = "home";
    renderHero();
  });
  el("toggle-full").addEventListener("click", () => {
    state.viewMode = "full";
    renderHero();
  });
  const slider = el("chat-opacity");
  slider.addEventListener("input", () => {
    const val = Number(slider.value);
    syncOpacityControl(val);
    if (state.opacityTimer) clearTimeout(state.opacityTimer);
    state.opacityTimer = setTimeout(() => {
      void persistOpacity(val, false);
    }, 180);
  });
  slider.addEventListener("change", () => {
    if (state.opacityTimer) clearTimeout(state.opacityTimer);
    const val = Number(slider.value);
    syncOpacityControl(val);
    void persistOpacity(val, true);
  });
  window.addEventListener("keydown", (e) => {
    if (state.busy || !state.snapshot) return;
    if (document.activeElement === slider) return;
    if (e.key === "ArrowLeft") void selectArtwork("prev");
    else if (e.key === "ArrowRight") void selectArtwork("next");
  });
}

// 必须在 connect() 之前注册所有处理器
app.ontoolinput = () => {};
app.ontoolresult = (result) => {
  if (result?.structuredContent) {
    hydrateSnapshot(result.structuredContent);
  }
};
app.onhostcontextchanged = (ctx) => {
  if (ctx?.theme) applyDocumentTheme(ctx.theme);
  if (ctx?.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
};

bindControls();

(async () => {
  await app.connect();
  const ctx = app.getHostContext();
  if (ctx?.theme) applyDocumentTheme(ctx.theme);
  if (ctx?.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
})();
