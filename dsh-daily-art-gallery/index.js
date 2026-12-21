import { createDailyGallery, createGalleryTool, ROUTE_PREFIX } from "./lib/gallery.js";

export const name = "dsh-daily-art-gallery";
export const inject = ["tools"];
export { ROUTE_PREFIX, createDailyGallery, createGalleryTool };

/**
 * Cordis host entry for Daily Gallery.
 * - Registers the `daily_gallery` agent tool unconditionally.
 * - When `webServer` is composed (web / desktop), mounts loopback HTTP/SSE routes
 *   and injects boot-time palette/wallpaper rows via `webserver/index-inject`
 *   so restarts render today's painting on frame 0 without flashing.
 * - Schedules a lightweight local-midnight rollover timer so long-running sessions
 *   advance automatically at 00:00:05.
 */
export function apply(ctx) {
  const gallery = createDailyGallery();

  if (typeof ctx.effect === "function") {
    ctx.effect(() => {
      const disposeMidnight = gallery.startMidnightTimer();
      return () => {
        disposeMidnight();
        gallery.closeAllStreams();
      };
    }, "dsh-daily-art-gallery: midnight rollover timer");
  }

  if (typeof ctx.inject === "function") {
    ctx.inject(["webServer"], (webCtx) => {
      const webServer = webCtx.webServer;
      if (!webServer || typeof webServer.register !== "function") return;
      webCtx.effect(() => {
        const disposeRoute = webServer.register({
          kind: "prefix",
          path: ROUTE_PREFIX,
          handler: gallery.handleRequest,
        });
        return () => {
          gallery.closeAllStreams();
          if (typeof disposeRoute === "function") disposeRoute();
        };
      }, "dsh-daily-art-gallery: web routes");
    });
  }

  if (typeof ctx.on === "function") {
    ctx.on("webserver/index-inject", (table) => {
      if (!Array.isArray(table)) return;
      const rows = gallery.buildIndexInjections();
      for (const row of rows) table.push(row);
    });
  }

  ctx.effect(() => {
    const disposeTool = ctx.tools.register(createGalleryTool(gallery));
    return typeof disposeTool === "function" ? disposeTool : undefined;
  }, "dsh-daily-art-gallery: agent tool");

  console.log("[dsh-daily-art-gallery] plugin ready");
}
