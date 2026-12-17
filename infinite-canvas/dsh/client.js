/**
 * Infinite Canvas — DSH Web / Desktop 浏览器侧栏入口。
 * 在左侧栏注册 Infinite Canvas 图标，并在主区通过全幅 iframe 承载同一份 dist/app.html。
 */
window.__ModuleLoader__.load({
  id: "infinite-canvas",
  factory(require) {
    const React = require("react");
    const h = React.createElement;
    const { useEffect, useState } = React;

    function detectHostTheme() {
      try {
        const root = document.documentElement;
        if (root.classList.contains("dark") || root.dataset.theme === "dark") {
          return "dark";
        }
        if (root.classList.contains("light") || root.dataset.theme === "light") {
          return "light";
        }
        const bg = window.getComputedStyle(document.body).backgroundColor || "";
        const m = bg.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
        if (m) {
          const lum = 0.299 * Number(m[1]) + 0.587 * Number(m[2]) + 0.114 * Number(m[3]);
          return lum < 128 ? "dark" : "light";
        }
      } catch {
        // 忽略探测异常
      }
      return window.matchMedia?.("(prefers-color-scheme: dark)")?.matches ? "dark" : "light";
    }

    function CanvasIcon() {
      return h(
        "svg",
        {
          viewBox: "0 0 18 18",
          width: 16,
          height: 16,
          fill: "none",
          stroke: "currentColor",
          strokeWidth: 1.45,
          strokeLinecap: "round",
          strokeLinejoin: "round",
          "aria-hidden": "true",
        },
        h("rect", { x: 2.2, y: 3, width: 8.6, height: 12, rx: 1.2 }),
        h("rect", { x: 12.6, y: 3, width: 3.2, height: 5.2, rx: 0.9 }),
        h("line", { x1: 12.6, y1: 11.2, x2: 15.8, y2: 11.2 }),
        h("line", { x1: 12.6, y1: 14.2, x2: 15.8, y2: 14.2 })
      );
    }

    function InfiniteCanvasPanel() {
      const [theme, setTheme] = useState(detectHostTheme);

      useEffect(() => {
        const observer = new MutationObserver(() => setTheme(detectHostTheme()));
        observer.observe(document.documentElement, {
          attributes: true,
          attributeFilter: ["class", "data-theme", "style"],
        });
        return () => observer.disconnect();
      }, []);

      const src =
        "/plugins/infinite-canvas/app?apiBase=%2Fplugins%2Finfinite-canvas%2Fapi&theme=" +
        encodeURIComponent(theme);

      return h(
        "div",
        {
          style: {
            width: "100%",
            height: "100%",
            minHeight: 0,
            display: "flex",
            flexDirection: "column",
            background: "var(--dsw-alias-bg-base, #1d1c1a)",
          },
        },
        h("iframe", {
          title: "Infinite Canvas",
          src,
          style: {
            flex: 1,
            width: "100%",
            height: "100%",
            border: 0,
            display: "block",
          },
        })
      );
    }

    return {
      inject: ["slots"],
      apply(ctx) {
        ctx.slots.inject("sidebar.panellist", () =>
          ctx.slots.register(
            {
              name: "sidebar.panellist",
              id: "infinite-canvas",
              order: 24,
              label: () => "Infinite Canvas",
            },
            CanvasIcon
          )
        );
        ctx.slots.inject("main", () =>
          ctx.slots.register(
            { name: "main", key: "infinite-canvas" },
            InfiniteCanvasPanel
          )
        );
      },
    };
  },
});
