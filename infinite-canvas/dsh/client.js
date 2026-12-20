/**
 * Infinite Canvas — DSH Web / Desktop 客户端入口。
 * 左侧栏图标打开对话右侧的可调宽标签页，画布本体由右侧栏承载。
 */
window.__ModuleLoader__.load({
  id: "infinite-canvas",
  factory(require) {
    const React = require("react");
    const h = React.createElement;
    const { useEffect, useState } = React;
    const TAB_ID = "infinite-canvas";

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
          viewBox: "0 0 24 24",
          width: 16,
          height: 16,
          fill: "none",
          stroke: "currentColor",
          strokeWidth: 1.65,
          strokeLinecap: "round",
          strokeLinejoin: "round",
          "aria-hidden": "true",
        },
        h("path", { d: "M3 7.5V5a2 2 0 0 1 2-2h2.5" }),
        h("path", { d: "M16.5 3H19a2 2 0 0 1 2 2v2.5" }),
        h("path", { d: "M21 16.5V19a2 2 0 0 1-2 2h-2.5" }),
        h("path", { d: "M7.5 21H5a2 2 0 0 1-2-2v-2.5" }),
        h("rect", { x: 7.5, y: 7.5, width: 9, height: 9, rx: 1.6 })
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
      inject: ["slots", "layout", "sidebarRight", "sidebarRightTabs"],
      apply(ctx) {
        ctx.effect(
          () =>
            ctx.sidebarRightTabs.register({
              id: TAB_ID,
              kind: TAB_ID,
              priority: "extension",
              keepMounted: true,
              title: () => "Infinite Canvas",
              guide: [
                {
                  id: TAB_ID,
                  order: 25,
                  title: () => "Infinite Canvas",
                  description: () => "并排预览并调节设计画布",
                  icon: CanvasIcon,
                },
              ],
            }),
          "infinite-canvas: right sidebar tab"
        );
        ctx.slots.inject("sidebar.right.pane.tab", () =>
          ctx.slots.register(
            { name: "sidebar.right.pane.tab", key: TAB_ID },
            InfiniteCanvasPanel
          )
        );
        ctx.slots.inject("sidebar.panellist", () =>
          ctx.slots.register(
            {
              name: "sidebar.panellist",
              id: TAB_ID,
              order: 24,
              label: () => "Infinite Canvas",
            },
            CanvasIcon
          )
        );

        // 左侧入口沿用 DSH 的 main 面板选择器；进入后立即还原对话，并在右侧栏打开画布。
        function OpenCanvasBesideConversation() {
          React.useLayoutEffect(() => {
            const open = () => {
              if (ctx.sidebarRight.mounted.getSnapshot() === undefined) return false;
              ctx.sidebarRight.openTab(TAB_ID);
              return true;
            };
            ctx.layout.selectPanel(null);
            if (open()) return;
            const timer = window.setTimeout(open, 0);
            return () => window.clearTimeout(timer);
          }, []);
          return null;
        }

        ctx.slots.inject("main", () =>
          ctx.slots.register(
            { name: "main", key: TAB_ID },
            OpenCanvasBesideConversation
          )
        );

        // Agent 调用 open_design 时，即使右侧画布曾关闭，也让它在对话旁重新出现。
        ctx.effect(() => {
          if (typeof EventSource === "undefined") return;
          const events = new EventSource("/plugins/infinite-canvas/api/events");
          const showCanvas = () => {
            if (ctx.sidebarRight.mounted.getSnapshot() !== undefined) {
              ctx.sidebarRight.openTab(TAB_ID);
            }
          };
          events.addEventListener("reload", showCanvas);
          return () => events.close();
        }, "infinite-canvas: show beside conversation on design updates");
      },
    };
  },
});
