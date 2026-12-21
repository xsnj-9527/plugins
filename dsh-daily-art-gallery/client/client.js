/**
 * Daily Gallery — DeepSeek Harness (DSH) Web / Desktop Client.
 *
 * Key design choices (solving cold-start flicker & host theme race):
 * 1. Synchronous frame-0 hydration from server `webserver/index-inject` boot global
 *    (`window.__DSH_DAILY_GALLERY_BOOT__`) with `localStorage` fallback.
 * 2. Single wallpaper `<style>` tag managed imperatively in `document.head`
 *    (does not wait for React mount or fetch).
 * 3. `state.json` is the single source of truth for `themeEnabled`. DSH's built-in
 *    `ThemeRuntime` only persists `light`/`dark`/`system`, so async host `adopt()`
 *    never silently disables Daily Gallery on restart.
 * 4. Full zh/en copy via `ctx.locale` (with `navigator.language` fallback).
 */
window.__ModuleLoader__.load({
  id: "dsh-daily-art-gallery",
  factory(require) {
    const React = require("react");
    const h = React.createElement;
    const { useEffect, useSyncExternalStore } = React;

    const PANEL_ID = "dsh-daily-art-gallery";
    const THEME_ID = "dsh-daily-gallery";
    const LOCALE_NS = "dsh-daily-art-gallery";
    const ROUTE_PREFIX = "/plugins/dsh-daily-art-gallery";
    const API = ROUTE_PREFIX + "/api";
    const PANEL_CSS_HREF = ROUTE_PREFIX + "/panel.css";
    const BOOT_GLOBAL_NAME = "__DSH_DAILY_GALLERY_BOOT__";
    const CACHE_KEY = "dsh-daily-art-gallery:cache:v1";
    const STYLE_TAG_ID = "dsh-daily-art-gallery-wallpaper";
    const BOOT_STYLE_TAG_ID = "dsh-daily-art-gallery-boot";
    const HOST_THEME_IDS = ["light", "dark", "system"];
    const APPEARANCE_BUTTON_RE = /^(浅色|深色|跟随系统|Light|Dark|System)$/i;
    const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

    const DICT_ZH = {
      "sidebar.label": "每日画廊",
      "masthead.title": "每日画廊",
      "masthead.sub": "30 幅博物馆公有领域名画 · 暗调主题与壁纸",
      "masthead.note": "每日零点自动轮换 · 支持 ← / → 切换",
      "loading": "正在加载每日画廊…",
      "load.error": "每日画廊暂时无法加载：{error}",
      "retry": "重试",
      "preview.aria": "壁纸预览模式",
      "preview.home": "首页渐隐",
      "preview.chat": "对话底图",
      "preview.full": "完整画作",
      "preview.greeting": "早安",
      "mode.auto": "今日 · 自动轮换",
      "mode.manual": "手动选择 · {date}",
      "swatch.surface": "背景",
      "swatch.accent": "强调",
      "swatch.link": "链接",
      "swatch.ink": "文字",
      "opacity.label": "对话壁纸不透明度",
      "opacity.aria": "对话壁纸不透明度",
      "opacity.off": "已关闭",
      "btn.prev": "← 上一幅",
      "btn.next": "下一幅 →",
      "btn.today": "今日（自动）",
      "btn.pause": "暂停主题",
      "btn.apply": "应用主题",
      "hint.active": "当前已应用每日画廊暗调主题与壁纸；点击“暂停主题”或在设置中切换浅色/深色可恢复宿主外观。",
      "hint.paused": "当前使用宿主主题。点击“应用主题”即可按今日画作渲染配色与壁纸。",
      "section.collection": "馆藏作品",
      "filter.all": "全部",
      "filter.postImp": "后印象派",
      "filter.imp": "印象派",
      "filter.romantic": "浪漫主义",
      "filter.woodblock": "浮世绘与新版画",
      "badge.active": "当前",
      "toast.applied": "已切换为 #{day}《{title}》",
      "toast.opacity": "对话壁纸不透明度已设为 {percent}%",
      "toast.opacityOff": "已关闭对话壁纸",
      "toast.themeOn": "已启用每日画廊主题与壁纸",
      "toast.themeOff": "已暂停主题并恢复宿主外观",
      "toast.error": "操作失败：{error}",
      "toast.saveThemeError": "保存主题偏好失败：{error}",
    };

    const DICT_EN = {
      "sidebar.label": "Daily Gallery",
      "masthead.title": "Daily Gallery",
      "masthead.sub": "30 public-domain museum artworks · Dark theme & wallpaper",
      "masthead.note": "Auto-rotates daily at midnight · Use ← / → to browse",
      "loading": "Loading Daily Gallery…",
      "load.error": "Unable to load Daily Gallery: {error}",
      "retry": "Retry",
      "preview.aria": "Wallpaper preview mode",
      "preview.home": "Home Fade",
      "preview.chat": "Chat Veil",
      "preview.full": "Full Painting",
      "preview.greeting": "Good day",
      "mode.auto": "Today · Auto",
      "mode.manual": "Manual · {date}",
      "swatch.surface": "Surface",
      "swatch.accent": "Accent",
      "swatch.link": "Link",
      "swatch.ink": "Ink",
      "opacity.label": "Chat Opacity",
      "opacity.aria": "Chat wallpaper opacity",
      "opacity.off": "Off",
      "btn.prev": "← Prev",
      "btn.next": "Next →",
      "btn.today": "Today (Auto)",
      "btn.pause": "Pause Theme",
      "btn.apply": "Apply Theme",
      "hint.active": "Daily Gallery dark theme and wallpaper are active. Pause Theme or pick a built-in Light/Dark preset to restore the host look.",
      "hint.paused": "Using your DSH host theme. Click Apply Theme to tint the interface with today's painting.",
      "section.collection": "Collection",
      "filter.all": "All",
      "filter.postImp": "Post-Impressionism",
      "filter.imp": "Impressionism",
      "filter.romantic": "Romanticism",
      "filter.woodblock": "Woodblock",
      "badge.active": "ACTIVE",
      "toast.applied": "Switched to #{day} {title}",
      "toast.opacity": "Chat wallpaper opacity set to {percent}%",
      "toast.opacityOff": "Chat wallpaper turned off",
      "toast.themeOn": "Daily Gallery theme enabled",
      "toast.themeOff": "Paused Daily Gallery and restored host theme",
      "toast.error": "Error: {error}",
      "toast.saveThemeError": "Could not save theme preference: {error}",
    };

    const GENRE_FILTERS = [
      { id: "all", key: "filter.all", match: () => true },
      { id: "post-imp", key: "filter.postImp", match: (g) => g.includes("后印象派") },
      { id: "imp", key: "filter.imp", match: (g) => g.includes("印象派外光") },
      { id: "romantic", key: "filter.romantic", match: (g) => g.includes("浪漫主义") },
      { id: "woodblock", key: "filter.woodblock", match: (g) => g.includes("浮世绘") || g.includes("新版画") },
    ];

    function safeHex(value, fallback) {
      return typeof value === "string" && HEX_COLOR_RE.test(value) ? value : fallback;
    }

    function pad2(number) {
      return String(number).padStart(2, "0");
    }

    function colorMix(color, percent, other) {
      return `color-mix(in srgb, ${color} ${percent}%, ${other})`;
    }

    function interpolate(template, vars) {
      if (!vars) return template;
      return template.replace(/\{(\w+)\}/g, (_match, key) => (
        Object.prototype.hasOwnProperty.call(vars, key) ? String(vars[key]) : ""
      ));
    }

    function detectFallbackLang() {
      const lang = String(typeof navigator !== "undefined" ? navigator.language : "en").toLowerCase();
      return lang.startsWith("zh") ? "zh" : "en";
    }

    let localeService = null;
    let boundTranslate = null;

    function getActiveLang() {
      try {
        const snap = localeService?.getLocale?.() || localeService?.getSnapshot?.();
        const tag = String(snap?.active || snap?.locale || snap?.id || "").toLowerCase();
        if (tag.startsWith("zh")) return "zh";
        if (tag.startsWith("en")) return "en";
      } catch {
        // Fallback to browser language.
      }
      return detectFallbackLang();
    }

    function tr(key, vars) {
      if (boundTranslate) {
        try {
          const text = boundTranslate(key, vars);
          if (typeof text === "string" && text && text !== key) return text;
        } catch {
          // Fall through to local dictionary.
        }
      }
      const dict = getActiveLang() === "zh" ? DICT_ZH : DICT_EN;
      return interpolate(dict[key] || DICT_EN[key] || key, vars);
    }

    function readLocalCache() {
      try {
        const raw = window.localStorage.getItem(CACHE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== "object" || !parsed.current?.slug) return null;
        return parsed;
      } catch {
        return null;
      }
    }

    function writeLocalCache(snapshot) {
      if (!snapshot?.current?.slug) return;
      try {
        window.localStorage.setItem(CACHE_KEY, JSON.stringify({
          todayDate: snapshot.todayDate,
          autoIndex: snapshot.autoIndex,
          currentIndex: snapshot.currentIndex,
          offset: snapshot.offset,
          chatOpacity: snapshot.chatOpacity,
          themeEnabled: snapshot.themeEnabled,
          isAutoToday: snapshot.isAutoToday,
          count: snapshot.count,
          current: snapshot.current,
        }));
      } catch {
        // Storage quota / private mode failures are non-fatal.
      }
    }

    function readInitialSnapshot() {
      const boot = typeof window !== "undefined" ? window[BOOT_GLOBAL_NAME] : null;
      if (boot && typeof boot === "object" && boot.current?.slug) {
        writeLocalCache(boot);
        return boot;
      }
      return typeof window !== "undefined" ? readLocalCache() : null;
    }

    let store = {
      snapshot: null,
      loadError: "",
      viewMode: "home",
      activeGenre: "all",
      busy: false,
      toast: "",
      toastError: false,
      lang: detectFallbackLang(),
    };

    const listeners = new Set();
    let toastTimer = null;
    let opacityTimer = null;
    let pendingOpacity = null;
    let opacityReqSeq = 0;

    function subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    }

    function getStore() {
      return store;
    }

    function setStore(patch) {
      store = { ...store, ...patch };
      for (const listener of [...listeners]) listener();
    }

    function useGalleryStore() {
      return useSyncExternalStore(subscribe, getStore, getStore);
    }

    function showToast(text, isError = false) {
      if (toastTimer) clearTimeout(toastTimer);
      setStore({ toast: text, toastError: isError });
      toastTimer = setTimeout(() => {
        toastTimer = null;
        setStore({ toast: "", toastError: false });
      }, 2800);
    }

    function buildThemeTokens(seeds) {
      const background = safeHex(seeds?.background, "#16181b");
      const foreground = safeHex(seeds?.foreground, "#eae4d8");
      const primary = safeHex(seeds?.primary, "#7397c9");
      const primaryForeground = safeHex(seeds?.primaryForeground, "#171614");
      const sidebar = safeHex(seeds?.sidebar, "#111315");
      const card = safeHex(seeds?.card, "#1e2124");
      const cardStrong = safeHex(seeds?.cardStrong, "#24272b");
      const link = safeHex(seeds?.link, "#cbc58b");
      const success = safeHex(seeds?.success, "#83b991");
      const warning = safeHex(seeds?.warning, "#cfaf77");
      const error = safeHex(seeds?.error, "#cf857d");
      const border = seeds?.border || "rgba(234, 228, 216, 0.10)";
      const borderStrong = seeds?.borderStrong || "rgba(234, 228, 216, 0.19)";
      const cardBorderStrong = seeds?.cardBorderStrong || borderStrong;
      const secondary = colorMix(foreground, 78, background);
      const tertiary = colorMix(foreground, 62, background);
      const caption = colorMix(foreground, 53, background);
      const tokens = {
        "--dsw-alias-bg-base": background,
        "--dsw-alias-bg-document-preview": background,
        "--dsw-alias-bg-layer-1": card,
        "--dsw-alias-bg-layer-2": cardStrong,
        "--dsw-alias-bg-layer-3": cardStrong,
        "--dsw-alias-bg-overlay": cardStrong,
        "--dsw-alias-bg-module-platform": card,
        "--dsw-alias-label-primary": foreground,
        "--dsw-alias-label-primary-dimmed": colorMix(foreground, 90, background),
        "--dsw-alias-label-primary-bluish": foreground,
        "--dsw-alias-label-primary-foreground": primaryForeground,
        "--dsw-alias-label-primary-inverted": primaryForeground,
        "--dsw-alias-label-on-color": primaryForeground,
        "--dsw-alias-label-secondary": secondary,
        "--dsw-alias-label-tertiary": tertiary,
        "--dsw-alias-label-caption": caption,
        "--dsw-alias-label-dimmed": colorMix(foreground, 40, background),
        "--dsw-alias-menu-icon": secondary,
        "--dsw-alias-link": link,
        "--dsw-alias-brand-primary": primary,
        "--dsw-alias-brand-primary-new-colorprimary-new-color": primary,
        "--dsw-alias-state-business-primary": primary,
        "--dsw-alias-state-business-tertiary": colorMix(primary, 22, background),
        "--dsw-alias-state-error-primary": error,
        "--dsw-alias-state-error-secondary": error,
        "--dsw-alias-state-success-primary": success,
        "--dsw-alias-state-warn-primary": warning,
        "--dsw-alias-state-idle-primary": tertiary,
        "--dsw-alias-border-l1": border,
        "--dsw-alias-border-l2": borderStrong,
        "--dsw-alias-border-l3": borderStrong,
        "--dsw-alias-border-l4": cardBorderStrong,
        "--dsw-alias-border-selected": primary,
        "--dsw-alias-interactive-bg-hover": colorMix(foreground, 8, "transparent"),
        "--dsw-alias-interactive-bg-active": colorMix(foreground, 14, "transparent"),
        "--dsw-alias-interactive-bg-hover-solid": cardStrong,
        "--dsw-alias-button-primary-hover": colorMix(primary, 86, "white"),
        "--dsw-alias-button-primary-dimmed": colorMix(primary, 45, background),
        "--dsw-alias-button-ghost-active-fill": cardStrong,
        "--dsw-alias-button-elevated-fill": cardStrong,
        "--dsw-alias-card-fill": card,
        "--dsw-alias-card-fill-hover": cardStrong,
        "--dsw-alias-markdown-code-block": sidebar,
        "--dsw-alias-markdown-inline-code": card,
        "--dsw-alias-markdown-code-block-banner": cardStrong,
        "--dsw-alias-markdown-code-segment-selected": cardStrong,
        "--dsw-alias-markdown-code-segment-unselected": sidebar,
        "--dsw-specific-bubble": cardStrong,
        "--dsw-specific-bubble-highlight": colorMix(primary, 35, cardStrong),
        "--dsw-specific-sidebar-fill": sidebar,
        "--dsw-specific-sidebar-nav-item-active": colorMix(primary, 18, sidebar),
        "--dsw-specific-sidebar-nav-item-active-accent": colorMix(primary, 26, sidebar),
        "--dsw-alias-toast-bg": cardStrong,
        "--dsw-alias-toast-label": foreground,
        "--dsw-alias-toast-action": primary,
        "--dsw-alias-tooltip-bg": cardStrong,
        "--dsw-alias-tooltip-label": foreground,
        "--dsw-alias-menu-group-header-fill": colorMix(cardStrong, 94, "transparent"),
        "--dsw-menu-surface-fill": colorMix(cardStrong, 88, "transparent"),
      };
      const overrides = {};
      for (const [name, value] of Object.entries(tokens)) {
        overrides[name] = { light: value, dark: value };
      }
      return overrides;
    }

    function buildWallpaperCss(snapshot) {
      if (!snapshot?.themeEnabled || !snapshot?.current?.imageUrl) return "";
      const background = safeHex(snapshot.current.seeds?.background, "#16181b");
      const rawOpacity = Number(snapshot.chatOpacity);
      const opacity = Number.isFinite(rawOpacity) ? Math.max(0, Math.min(1, rawOpacity)) : 0.4;
      const imageCss = `url(${JSON.stringify(snapshot.current.imageUrl)})`;
      const lines = [
        `div[data-phase="hero"]:has([data-composer-seat]),`,
        `div[data-phase="hero"] {`,
        `  background: linear-gradient(to bottom, transparent 0%, transparent 18%, color-mix(in srgb, ${background} 64%, transparent) 62%, ${background} 90%), ${imageCss} center top / cover no-repeat, ${background} !important;`,
        `}`,
      ];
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
      return lines.join("\n");
    }

    function removeBootStyleTag() {
      if (typeof document === "undefined") return;
      document.getElementById(BOOT_STYLE_TAG_ID)?.remove();
    }

    function updateWallpaperStyleTag(snapshot) {
      if (typeof document === "undefined") return;
      const css = buildWallpaperCss(snapshot);
      if (!css) {
        document.getElementById(STYLE_TAG_ID)?.remove();
        removeBootStyleTag();
        return;
      }
      let tag = document.getElementById(STYLE_TAG_ID);
      if (!tag) {
        tag = document.createElement("style");
        tag.id = STYLE_TAG_ID;
        tag.dataset.plugin = PANEL_ID;
        document.head.appendChild(tag);
      }
      if (tag.textContent !== css) tag.textContent = css;
      // Atomic handoff: remove the server-injected frame-0 stylesheet once live tag is mounted.
      removeBootStyleTag();
    }

    function removeWallpaperStyleTag() {
      if (typeof document === "undefined") return;
      document.getElementById(STYLE_TAG_ID)?.remove();
      removeBootStyleTag();
    }

    function preloadArtworkImage(url) {
      if (typeof Image === "undefined" || !url) return;
      const img = new Image();
      img.decoding = "async";
      img.src = url;
    }

    async function requestJson(route, options = {}) {
      const headers = { ...(options.headers || {}) };
      if (options.body !== undefined) headers["content-type"] = "application/json";
      const response = await fetch(API + route, {
        ...options,
        cache: "no-store",
        headers,
      });
      const text = await response.text();
      let data = {};
      if (text) {
        try {
          data = JSON.parse(text);
        } catch {
          data = {};
        }
      }
      if (!response.ok || data.ok === false) {
        throw new Error(data.error || `HTTP ${response.status}`);
      }
      return data;
    }

    function postJson(route, body) {
      return requestJson(route, { method: "POST", body: JSON.stringify(body) });
    }

    // Active runtime callback wired by apply(ctx).
    let applySnapshotHook = null;

    function ingestSnapshot(snapshot, extra = {}) {
      if (!snapshot?.current) {
        if (Object.keys(extra).length > 0) setStore(extra);
        return;
      }
      // Preserve full items list if a boot snapshot arrives before full fetch.
      const merged = Array.isArray(snapshot.items) && snapshot.items.length > 0
        ? snapshot
        : (store.snapshot?.items?.length ? { ...snapshot, items: store.snapshot.items } : snapshot);
      writeLocalCache(merged);
      setStore({ ...extra, snapshot: merged });
      applySnapshotHook?.(merged);
    }

    async function refreshSnapshot() {
      setStore({ loadError: "" });
      try {
        const snapshot = await requestJson("/snapshot");
        ingestSnapshot(snapshot, { loadError: "" });
      } catch (error) {
        setStore({ loadError: String(error?.message || error) });
      }
    }

    async function selectArtwork(action, slug) {
      if (store.busy) return;
      setStore({ busy: true });
      try {
        const body = slug ? { action, slug } : { action };
        const data = await postJson("/select", body);
        if (data.snapshot) {
          ingestSnapshot(data.snapshot);
          const current = data.snapshot.current;
          if (current) {
            const title = getActiveLang() === "zh" ? current.title_cn : current.title_en;
            showToast(tr("toast.applied", { day: pad2(current.day), title }));
          }
        }
      } catch (error) {
        showToast(tr("toast.error", { error: error?.message || error }), true);
      } finally {
        setStore({ busy: false });
      }
    }

    async function saveOpacityNow(value, showFeedback) {
      const requestId = ++opacityReqSeq;
      try {
        const data = await postJson("/opacity", { chatOpacity: value });
        if (requestId !== opacityReqSeq) return;
        if (data.snapshot) ingestSnapshot(data.snapshot);
        if (showFeedback && data.snapshot) {
          const percent = Math.round(data.snapshot.chatOpacity * 100);
          showToast(percent === 0 ? tr("toast.opacityOff") : tr("toast.opacity", { percent }));
        }
      } catch (error) {
        if (requestId !== opacityReqSeq) return;
        showToast(tr("toast.error", { error: error?.message || error }), true);
        void refreshSnapshot();
      }
    }

    function flushPendingOpacity(showFeedback = false) {
      if (opacityTimer) {
        clearTimeout(opacityTimer);
        opacityTimer = null;
      }
      if (pendingOpacity === null) return;
      const value = pendingOpacity;
      pendingOpacity = null;
      void saveOpacityNow(value, showFeedback);
    }

    function handleOpacityInput(rawValue) {
      const next = Math.round(Math.max(0, Math.min(1, Number(rawValue))) * 100) / 100;
      if (!store.snapshot) return;
      const optimistic = { ...store.snapshot, chatOpacity: next };
      setStore({ snapshot: optimistic });
      updateWallpaperStyleTag(optimistic);
      writeLocalCache(optimistic);
      pendingOpacity = next;
      if (opacityTimer) clearTimeout(opacityTimer);
      opacityTimer = setTimeout(() => {
        opacityTimer = null;
        const value = pendingOpacity;
        pendingOpacity = null;
        if (value !== null) void saveOpacityNow(value, true);
      }, 180);
    }

    async function setThemePreference(enabled) {
      if (store.busy) return;
      setStore({ busy: true });
      try {
        const data = await postJson("/theme", { enabled });
        if (data.snapshot) ingestSnapshot(data.snapshot);
        showToast(enabled ? tr("toast.themeOn") : tr("toast.themeOff"));
      } catch (error) {
        showToast(tr("toast.error", { error: error?.message || error }), true);
      } finally {
        setStore({ busy: false });
      }
    }

    function GalleryIcon({ size = 16 } = {}) {
      return h(
        "svg",
        {
          viewBox: "0 0 18 18",
          width: size,
          height: size,
          fill: "none",
          stroke: "currentColor",
          strokeWidth: 1.3,
          strokeLinecap: "round",
          strokeLinejoin: "round",
          "aria-hidden": "true",
        },
        h("rect", { x: 2, y: 2.8, width: 14, height: 12.4, rx: 1.8 }),
        h("circle", { cx: 11.7, cy: 6.6, r: 1.45, fill: "currentColor", stroke: "none" }),
        h("path", { d: "M3.2 12.8 L6.6 8.7 L9.2 11 L11.2 9.1 L14.8 12.7" }),
      );
    }

    function LoadingView({ message, canRetry }) {
      return h(
        "div",
        { className: "loading-state", role: "status" },
        h("span", null, message),
        canRetry
          ? h("button", { type: "button", className: "btn", onClick: () => void refreshSnapshot() }, tr("retry"))
          : null,
      );
    }

    function GalleryPanel() {
      const state = useGalleryStore();
      const { snapshot, viewMode, activeGenre, busy, lang } = state;
      const isZh = lang === "zh";

      useEffect(() => {
        if (!snapshot) return undefined;
        const onKeyDown = (event) => {
          if (store.busy || event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
          if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
          const target = event.target;
          if (target && (
            target.tagName === "INPUT" ||
            target.tagName === "TEXTAREA" ||
            target.tagName === "SELECT" ||
            target.isContentEditable
          )) return;
          event.preventDefault();
          void selectArtwork(event.key === "ArrowLeft" ? "prev" : "next");
        };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
      }, [Boolean(snapshot), busy]);

      // Ensure full collection loads if panel opens with only the boot snapshot.
      useEffect(() => {
        if (snapshot && (!Array.isArray(snapshot.items) || snapshot.items.length === 0)) {
          void refreshSnapshot();
        }
      }, [snapshot?.current?.slug]);

      if (!snapshot?.current) {
        return h(
          React.Fragment,
          null,
          h("link", { rel: "stylesheet", href: PANEL_CSS_HREF }),
          h(
            "div",
            { className: "dag-root" },
            h(LoadingView, {
              message: state.loadError
                ? tr("load.error", { error: state.loadError })
                : tr("loading"),
              canRetry: Boolean(state.loadError),
            }),
          ),
        );
      }

      const current = snapshot.current;
      const items = Array.isArray(snapshot.items) && snapshot.items.length > 0 ? snapshot.items : [current];
      const activeFilter = GENRE_FILTERS.find((filter) => filter.id === activeGenre) || GENRE_FILTERS[0];
      const visibleItems = items.filter((item) => activeFilter.match(item.genre || ""));
      const opacity = Number.isFinite(Number(snapshot.chatOpacity)) ? Math.max(0, Math.min(1, Number(snapshot.chatOpacity))) : 0.4;
      const percent = Math.round(opacity * 100);
      const primaryTitle = isZh ? current.title_cn : current.title_en;
      const secondaryTitle = isZh ? current.title_en : current.title_cn;
      const swatches = [
        { label: tr("swatch.surface"), hex: current.seeds.background },
        { label: tr("swatch.accent"), hex: current.seeds.primary },
        { label: tr("swatch.link"), hex: current.seeds.link },
        { label: tr("swatch.ink"), hex: current.seeds.foreground },
      ];
      const stageClass = "hero-stage"
        + (viewMode === "full" ? " is-full" : "")
        + (viewMode === "chat" ? " is-chat" : "");
      const toastClass = "toast" + (state.toast ? " is-visible" : "") + (state.toastError ? " is-error" : "");

      return h(
        React.Fragment,
        null,
        h("link", { rel: "stylesheet", href: PANEL_CSS_HREF }),
        h(
          "div",
          {
            className: "dag-root",
            style: {
              "--art-bg": current.seeds.background,
              "--art-primary": current.seeds.primary,
              "--art-link": current.seeds.link,
              "--art-fg": current.seeds.foreground,
              "--preview-chat-opacity": String(opacity),
            },
          },
          h(
            "main",
            { className: "shell" },
            h(
              "header",
              { className: "masthead" },
              h(
                "div",
                { className: "masthead-left" },
                h("h1", { className: "masthead-title" }, tr("masthead.title")),
                h("span", { className: "masthead-sub" }, tr("masthead.sub")),
              ),
              h("div", { className: "masthead-note" }, tr("masthead.note")),
            ),
            h(
              "section",
              { className: "hero" },
              h(
                "div",
                { className: stageClass, style: { backgroundColor: current.seeds.background } },
                h("img", {
                  className: "hero-img",
                  src: current.imageUrl,
                  alt: `${current.title_en} — ${current.title_cn}`,
                  width: current.width,
                  height: current.height,
                  draggable: false,
                }),
                h(
                  "div",
                  { className: "hero-stage-chrome", "aria-hidden": "true" },
                  h("div", { className: "chrome-pill" }, tr("preview.greeting")),
                  h("div", { className: "chrome-composer" }),
                ),
                h(
                  "div",
                  { className: "stage-switch", role: "group", "aria-label": tr("preview.aria") },
                  [
                    { id: "home", label: tr("preview.home") },
                    { id: "chat", label: tr("preview.chat") },
                    { id: "full", label: tr("preview.full") },
                  ].map((mode) => h(
                    "button",
                    {
                      key: mode.id,
                      type: "button",
                      className: "switch-btn" + (viewMode === mode.id ? " is-active" : ""),
                      "aria-pressed": viewMode === mode.id,
                      onClick: () => setStore({ viewMode: mode.id }),
                    },
                    mode.label,
                  )),
                ),
              ),
              h(
                "div",
                { className: "hero-info" },
                h(
                  "div",
                  null,
                  h(
                    "div",
                    { className: "badge-row" },
                    h("span", null, `#${pad2(current.day)} / ${snapshot.count}`),
                    h(
                      "span",
                      { className: "mode-badge" },
                      snapshot.isAutoToday ? tr("mode.auto") : tr("mode.manual", { date: snapshot.todayDate }),
                    ),
                  ),
                  h("h2", { className: "hero-title-primary" }, primaryTitle),
                  h("p", { className: "hero-title-secondary" }, secondaryTitle),
                  h("p", { className: "hero-meta" }, `${current.artist} · ${current.year} · ${current.genre}`),
                  h("p", { className: "hero-source" }, `${current.source} (${current.license}) · ${current.width}×${current.height}`),
                ),
                h(
                  "div",
                  null,
                  h(
                    "div",
                    { className: "swatches" },
                    swatches.map((swatch) => h(
                      "div",
                      { className: "swatch", key: swatch.label },
                      h("span", { className: "swatch-dot", style: { background: swatch.hex } }),
                      h("span", { className: "swatch-label" }, `${swatch.label} ${swatch.hex}`),
                    )),
                  ),
                  h(
                    "div",
                    { className: "opacity-control" },
                    h(
                      "div",
                      { className: "opacity-header" },
                      h("label", { htmlFor: "dag-chat-opacity", className: "opacity-label" }, tr("opacity.label")),
                      h("span", { id: "dag-chat-opacity-value", className: "opacity-value" }, percent === 0 ? tr("opacity.off") : `${percent}%`),
                    ),
                    h("input", {
                      id: "dag-chat-opacity",
                      className: "opacity-slider",
                      type: "range",
                      min: "0",
                      max: "1",
                      step: "0.02",
                      value: String(opacity),
                      "aria-label": tr("opacity.aria"),
                      style: { "--slider-pct": `${percent}%` },
                      onChange: (event) => handleOpacityInput(event.target.value),
                      onPointerUp: () => flushPendingOpacity(true),
                      onBlur: () => flushPendingOpacity(false),
                    }),
                  ),
                  h(
                    "div",
                    { className: "actions" },
                    h("button", { type: "button", className: "btn", disabled: busy, onClick: () => void selectArtwork("prev") }, tr("btn.prev")),
                    h("button", { type: "button", className: "btn btn-primary", disabled: busy, onClick: () => void selectArtwork("next") }, tr("btn.next")),
                    h("button", { type: "button", className: "btn", disabled: busy || snapshot.isAutoToday, onClick: () => void selectArtwork("reset") }, tr("btn.today")),
                    h(
                      "button",
                      { type: "button", className: "btn", disabled: busy, onClick: () => void setThemePreference(!snapshot.themeEnabled) },
                      snapshot.themeEnabled ? tr("btn.pause") : tr("btn.apply"),
                    ),
                  ),
                  h("p", { className: "apply-hint" }, snapshot.themeEnabled ? tr("hint.active") : tr("hint.paused")),
                ),
              ),
            ),
            h(
              "section",
              null,
              h(
                "div",
                { className: "section-bar" },
                h("h3", { className: "section-title" }, tr("section.collection")),
                h(
                  "div",
                  { className: "filters" },
                  GENRE_FILTERS.map((filter) => {
                    const count = items.filter((item) => filter.match(item.genre || "")).length;
                    if (filter.id !== "all" && count === 0) return null;
                    return h(
                      "button",
                      {
                        key: filter.id,
                        type: "button",
                        className: "filter-tab" + (activeGenre === filter.id ? " is-active" : ""),
                        "aria-pressed": activeGenre === filter.id,
                        onClick: () => setStore({ activeGenre: filter.id }),
                      },
                      `${tr(filter.key)} · ${count}`,
                    );
                  }),
                ),
              ),
              h(
                "div",
                { className: "gallery-grid" },
                visibleItems.map((item) => {
                  const isCurrent = item.slug === current.slug;
                  const cardTitle = isZh ? item.title_cn : item.title_en;
                  return h(
                    "button",
                    {
                      key: item.slug,
                      type: "button",
                      className: "art-card" + (isCurrent ? " is-current" : ""),
                      style: { "--card-accent": item.seeds.primary },
                      title: `${item.title_cn} — ${item.title_en} (${item.artist}, ${item.year})`,
                      "aria-current": isCurrent ? "true" : undefined,
                      disabled: busy,
                      onClick: () => {
                        if (store.busy || isCurrent) return;
                        void selectArtwork("pick", item.slug);
                      },
                    },
                    h(
                      "div",
                      { className: "art-frame" },
                      h("img", {
                        src: item.thumbUrl,
                        alt: isZh ? item.title_cn : item.title_en,
                        width: 320,
                        height: 200,
                        loading: "lazy",
                        draggable: false,
                      }),
                      isCurrent ? h("span", { className: "active-indicator" }, tr("badge.active")) : null,
                    ),
                    h(
                      "div",
                      { className: "art-caption" },
                      h(
                        "div",
                        { className: "art-line-1" },
                        h("span", { className: "art-num" }, `#${pad2(item.day)}`),
                        h("span", { className: "art-title" }, cardTitle),
                      ),
                      h("div", { className: "art-artist" }, `${item.artist} · ${item.year}`),
                    ),
                  );
                }),
              ),
            ),
          ),
          h("div", { className: toastClass, role: "status", "aria-live": "polite" }, state.toast),
        ),
      );
    }

    let lastAppearanceClickAt = 0;

    function recordAppearanceGesture(event) {
      const target = event?.target;
      if (!target || typeof target.closest !== "function") return;
      if (target.closest(".dag-root")) return;
      const button = target.closest("button");
      if (!button || !button.hasAttribute("aria-pressed")) return;
      const label = String(button.textContent || "").trim();
      if (APPEARANCE_BUTTON_RE.test(label)) {
        lastAppearanceClickAt = Date.now();
      }
    }

    function isRecentUserAppearanceAction() {
      return Date.now() - lastAppearanceClickAt < 1200;
    }

    return {
      inject: ["slots", "theme", "layout"],
      apply(ctx) {
        let overrideDispose = null;
        let themeRegistered = false;
        let applyDisposed = false;
        let enabled = false;
        let lastAppliedSlug = "";
        let lastHostPreference = "dark";
        let enforcingTheme = false;

        // Optional locale service integration (never blocks loading on minimal profiles).
        localeService = typeof ctx.get === "function" ? ctx.get("locale") : null;
        if (localeService?.register && localeService?.bind) {
          ctx.effect(() => {
            const disposeLocale = localeService.register(LOCALE_NS, { zh: DICT_ZH, en: DICT_EN });
            boundTranslate = localeService.bind(LOCALE_NS);
            setStore({ lang: getActiveLang() });
            const unsub = typeof localeService.subscribe === "function"
              ? localeService.subscribe(() => setStore({ lang: getActiveLang() }))
              : null;
            return () => {
              unsub?.();
              boundTranslate = null;
              disposeLocale?.();
            };
          }, "dsh-daily-art-gallery: locale");
        } else {
          setStore({ lang: detectFallbackLang() });
        }

        function currentPreference() {
          return ctx.theme.getTheme().preference;
        }

        function removeOverride() {
          if (!overrideDispose) return;
          try {
            overrideDispose();
          } catch {
            // Layer may already be cleared on teardown.
          }
          overrideDispose = null;
        }

        function rememberHostPreference(preference) {
          if (HOST_THEME_IDS.includes(preference)) lastHostPreference = preference;
        }

        function syncRuntime(snapshot) {
          if (applyDisposed || !snapshot?.current) return;
          preloadArtworkImage(snapshot.current.imageUrl);
          updateWallpaperStyleTag(snapshot);

          const shouldEnable = Boolean(snapshot.themeEnabled);
          if (!shouldEnable) {
            if (enabled) {
              enabled = false;
              lastAppliedSlug = "";
              removeOverride();
              if (currentPreference() === THEME_ID) {
                enforcingTheme = true;
                try {
                  ctx.theme.setTheme(lastHostPreference || "dark");
                } finally {
                  enforcingTheme = false;
                }
              }
            }
            return;
          }

          if (!themeRegistered) return;
          const slug = snapshot.current.slug;
          if (!enabled || lastAppliedSlug !== slug) {
            const before = currentPreference();
            if (before !== THEME_ID) rememberHostPreference(before);
            removeOverride();
            overrideDispose = ctx.theme.overrideTokens(THEME_ID, buildThemeTokens(snapshot.current.seeds || {}));
            enabled = true;
            lastAppliedSlug = slug;
          }
          if (currentPreference() !== THEME_ID) {
            enforcingTheme = true;
            try {
              ctx.theme.setTheme(THEME_ID);
            } finally {
              enforcingTheme = false;
            }
          }
        }

        applySnapshotHook = syncRuntime;

        // 1. Register theme synchronously before hydrating.
        ctx.effect(() => {
          themeRegistered = true;
          const dispose = ctx.theme.register({
            id: THEME_ID,
            colorScheme: "dark",
            tokens: {},
          });
          return () => {
            applyDisposed = true;
            themeRegistered = false;
            applySnapshotHook = null;
            dispose();
          };
        }, "dsh-daily-art-gallery: register theme");

        rememberHostPreference(currentPreference());

        // 2. Hydrate synchronously from boot global or localStorage on frame 0.
        const initialSnapshot = readInitialSnapshot();
        if (initialSnapshot) {
          ingestSnapshot(initialSnapshot, { loadError: "" });
        }

        ctx.effect(() => {
          const onPointerDown = (event) => recordAppearanceGesture(event);
          const onKeyDown = (event) => {
            if (event.key === "Enter" || event.key === " ") recordAppearanceGesture(event);
          };
          document.addEventListener("pointerdown", onPointerDown, true);
          document.addEventListener("keydown", onKeyDown, true);
          return () => {
            document.removeEventListener("pointerdown", onPointerDown, true);
            document.removeEventListener("keydown", onKeyDown, true);
          };
        }, "dsh-daily-art-gallery: appearance gesture guard");

        // 3. Guard against async host `adopt()` overwriting Daily Gallery on restart.
        //    DSH only persists built-in `light`/`dark`/`system`, never third-party theme ids.
        ctx.on("theme/change", (themeSnapshot) => {
          if (!themeRegistered || applyDisposed || enforcingTheme) return;
          if (themeSnapshot.preference === THEME_ID) return;
          if (!themeSnapshot.themes?.some((t) => t.id === THEME_ID)) return;

          rememberHostPreference(themeSnapshot.preference);
          const activeSnapshot = store.snapshot;
          if (!activeSnapshot?.themeEnabled) return;

          if (isRecentUserAppearanceAction()) {
            lastAppearanceClickAt = 0;
            // Genuine user click in Settings > Appearance: pause Daily Gallery durably.
            enabled = false;
            lastAppliedSlug = "";
            removeOverride();
            const paused = { ...activeSnapshot, themeEnabled: false };
            ingestSnapshot(paused);
            void postJson("/theme", { enabled: false }).catch((error) => {
              showToast(tr("toast.saveThemeError", { error: error?.message || error }), true);
            });
            return;
          }

          // Otherwise this is DSH's async settings adoption or host fallback on boot.
          // Re-assert Daily Gallery so restarts always show the wallpaper immediately.
          enforcingTheme = true;
          try {
            ctx.theme.setTheme(THEME_ID);
          } finally {
            enforcingTheme = false;
          }
        });

        // 4. Fetch authoritative snapshot + subscribe to live SSE updates.
        ctx.effect(() => {
          let disposed = false;
          const abort = new AbortController();

          const onBeforeUnload = () => flushPendingOpacity(false);
          const onVisibilityChange = () => {
            if (document.visibilityState === "visible") {
              void refreshSnapshot();
            } else {
              flushPendingOpacity(false);
            }
          };
          window.addEventListener("beforeunload", onBeforeUnload);
          document.addEventListener("visibilitychange", onVisibilityChange);

          requestJson("/snapshot", { signal: abort.signal })
            .then((snapshot) => {
              if (disposed) return;
              ingestSnapshot(snapshot, { loadError: "" });
            })
            .catch((error) => {
              if (disposed || error?.name === "AbortError") return;
              if (!store.snapshot) setStore({ loadError: String(error?.message || error) });
            });

          let events;
          try {
            events = new EventSource(API + "/events");
            events.addEventListener("snapshot", (event) => {
              if (disposed) return;
              try {
                const snapshot = JSON.parse(event.data);
                ingestSnapshot(snapshot, { loadError: "" });
              } catch {
                // Ignore malformed frames; EventSource reconnects automatically.
              }
            });
            events.addEventListener("show-gallery", () => {
              if (typeof ctx.layout?.selectPanel === "function") ctx.layout.selectPanel(PANEL_ID);
            });
          } catch {
            events = undefined;
          }

          return () => {
            disposed = true;
            abort.abort();
            events?.close();
            window.removeEventListener("beforeunload", onBeforeUnload);
            document.removeEventListener("visibilitychange", onVisibilityChange);
            flushPendingOpacity(false);
            if (enabled) {
              enabled = false;
              lastAppliedSlug = "";
            }
            removeOverride();
            removeWallpaperStyleTag();
          };
        }, "dsh-daily-art-gallery: sync");

        // 5. Register main gallery panel and sidebar navigation entry.
        ctx.slots.inject("main", () => ctx.slots.register(
          { name: "main", key: PANEL_ID },
          GalleryPanel,
        ));
        ctx.slots.inject("sidebar.panellist", () => ctx.slots.register(
          { name: "sidebar.panellist", id: PANEL_ID, order: 23, label: () => tr("sidebar.label") },
          GalleryIcon,
        ));
      },
    };
  },
});
