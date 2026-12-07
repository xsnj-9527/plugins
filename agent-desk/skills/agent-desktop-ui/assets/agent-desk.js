/* ==========================================================================
   Agent Desk · behaviour helpers (framework-free ES module)
   import { streamText, stickyScroll, bindCollapsibles, commandPalette,
            toast, setSendMode, reduced } from "./agent-desk.js";
   Every helper respects prefers-reduced-motion.
   ========================================================================== */

export const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** 逐词流式。每个词包一层 .w（80ms 淡入，只动 opacity）。
 *  中文按 1–3 字切块，英文按词。返回 Promise，可被 signal 中止。 */
export async function streamText(el, text, { wpm = 900, signal } = {}) {
  const tokens = text.match(/[\u4e00-\u9fff\u3000-\u303f\uff00-\uffef]{1,2}|[^\s\u4e00-\u9fff]+\s*|\s+/g) || [];
  if (reduced()) { el.textContent += text; return; }
  const gap = Math.max(12, 60000 / wpm);
  for (const t of tokens) {
    if (signal?.aborted) return;
    const s = document.createElement("span");
    s.className = "w"; s.textContent = t; el.appendChild(s);
    await sleep(gap);
  }
}

/** 粘底滚动：只有读者停在底部时才跟随；一往上滚就停，显示 Jump to latest。
 *  新一轮开始时把用户消息放到视口顶部附近，露出上一条 64px。 */
export function stickyScroll(viewport, jumpEl) {
  let follow = true;
  const atBottom = () => viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight < 32;
  viewport.addEventListener("scroll", () => {
    follow = atBottom();
    jumpEl && (jumpEl.dataset.show = String(!follow));
  }, { passive: true });
  ["mousedown", "keydown"].forEach((ev) =>
    viewport.addEventListener(ev, () => { if (!atBottom()) follow = false; }));
  const ro = new ResizeObserver(() => { if (follow) viewport.scrollTop = viewport.scrollHeight; });
  ro.observe(viewport.firstElementChild);
  jumpEl?.addEventListener("click", () => {
    viewport.scrollTo({ top: viewport.scrollHeight, behavior: reduced() ? "auto" : "smooth" });
    follow = true; jumpEl.dataset.show = "false";
  });
  return {
    anchor(el) { // 新一轮：锚到顶部附近
      const top = el.offsetTop - 64;
      viewport.scrollTo({ top, behavior: reduced() ? "auto" : "smooth" });
      follow = true;
    },
    get following() { return follow; },
  };
}

/** 折叠块：.trace__head[aria-expanded] 控制最近的 .trace[data-collapsed] */
export function bindCollapsibles(root = document) {
  root.addEventListener("click", (e) => {
    const h = e.target.closest(".trace__head[aria-expanded]");
    if (!h) return;
    const tr = h.closest(".trace");
    const open = h.getAttribute("aria-expanded") !== "true";
    h.setAttribute("aria-expanded", String(open));
    tr.dataset.collapsed = String(!open);
  });
}

/** 发送键原位切换：send ⇄ stop */
export function setSendMode(btn, mode) {
  btn.dataset.mode = mode;
  btn.setAttribute("aria-label", mode === "stop" ? "停止" : "发送");
}

/** ⌘K / Ctrl+K 命令面板。items: [{group,label,kbd,run}] */
export function commandPalette(rootEl, items) {
  const input = rootEl.querySelector("input");
  const list = rootEl.querySelector("[data-list]");
  let sel = 0, shown = items, lastFocus = null;
  const render = () => {
    list.innerHTML = "";
    let g = null;
    shown.forEach((it, i) => {
      if (it.group !== g) { g = it.group; const h = document.createElement("div"); h.className = "cmdk__group"; h.textContent = g; list.appendChild(h); }
      const b = document.createElement("button");
      b.className = "cmdk__item"; b.setAttribute("role", "option"); b.setAttribute("aria-selected", String(i === sel));
      b.innerHTML = `<span>${it.label}</span>${it.kbd ? `<span class="kbd">${it.kbd}</span>` : ""}`;
      b.onclick = () => { close(); it.run?.(); };
      list.appendChild(b);
    });
  };
  const open = () => { lastFocus = document.activeElement; rootEl.dataset.open = "true"; input.value = ""; shown = items; sel = 0; render(); setTimeout(() => input.focus(), 10); };
  const close = () => { rootEl.dataset.open = "false"; lastFocus?.focus?.(); };
  input.addEventListener("input", () => {
    const q = input.value.trim().toLowerCase();
    shown = !q ? items : items
      .map((it) => ({ it, s: it.label.toLowerCase().startsWith(q) ? 2 : it.label.toLowerCase().includes(q) ? 1 : 0 }))
      .filter((x) => x.s).sort((a, b) => b.s - a.s).map((x) => x.it);
    sel = 0; render();
  });
  rootEl.addEventListener("keydown", (e) => {
    if (e.key === "Escape") close();
    if (e.key === "ArrowDown") { sel = Math.min(sel + 1, shown.length - 1); render(); e.preventDefault(); }
    if (e.key === "ArrowUp") { sel = Math.max(sel - 1, 0); render(); e.preventDefault(); }
    if (e.key === "Enter" && shown[sel]) { close(); shown[sel].run?.(); }
  });
  rootEl.addEventListener("click", (e) => { if (e.target === rootEl) close(); });
  addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); rootEl.dataset.open === "true" ? close() : open(); }
  });
  return { open, close };
}

/** 轻提示 */
export function toast(el, text, ms = 2400) {
  el.textContent = text; el.dataset.show = "true";
  clearTimeout(el._t); el._t = setTimeout(() => (el.dataset.show = "false"), ms);
}

/** 计时器：返回 stop() → "12s" / "1m 04s" */
export function stopwatch() {
  const t0 = performance.now();
  return () => {
    const s = Math.round((performance.now() - t0) / 1000);
    return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, "0")}s`;
  };
}

/** 只在超过 1 秒才显示的加载态（避免闪烁） */
export function delayedLoading(showFn, hideFn, threshold = 1000) {
  const t = setTimeout(showFn, threshold);
  return () => { clearTimeout(t); hideFn?.(); };
}
