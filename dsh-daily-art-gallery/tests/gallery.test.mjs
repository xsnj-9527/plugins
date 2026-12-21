import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import * as entry from "../index.js";
import {
  BOOT_GLOBAL_NAME,
  BOOT_STYLE_ID,
  ROUTE_PREFIX,
  buildWallpaperCss,
  createDailyGallery,
  createGalleryTool,
} from "../lib/gallery.js";

function withTempState(fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dsh-daily-art-gallery-test-"));
  const statePath = path.join(dir, "state.json");
  return Promise.resolve()
    .then(() => fn(statePath))
    .finally(() => fs.rmSync(dir, { recursive: true, force: true }));
}

test("entry exports named Cordis plugin contract without default export", () => {
  assert.equal("default" in entry, false);
  assert.equal(entry.name, "dsh-daily-art-gallery");
  assert.deepEqual(entry.inject, ["tools"]);
  assert.equal(typeof entry.apply, "function");
});

test("daily rotation, persistence, opacity bounds, and theme toggle work cleanly", async () => {
  await withTempState(async (statePath) => {
    let currentTime = new Date(2026, 11, 20, 12, 0, 0);
    const gallery = createDailyGallery({ statePath, now: () => currentTime });

    const day1 = gallery.getSnapshot();
    assert.equal(day1.count, 30);
    assert.equal(day1.todayDate, "2026-12-20");
    assert.equal(day1.current.slug, "01-van-gogh-starry-night");
    assert.equal(day1.chatOpacity, 0.4);
    assert.equal(day1.themeEnabled, true);
    assert.equal(day1.isAutoToday, true);

    const next = gallery.selectArtwork("next");
    assert.equal(next.offset, 1);
    assert.equal(next.current.slug, "02-monet-impression-sunrise");
    assert.equal(next.isAutoToday, false);

    const picked = gallery.selectArtwork("pick", "03-church-aurora-borealis");
    assert.equal(picked.current.slug, "03-church-aurora-borealis");
    assert.throws(() => gallery.selectArtwork("pick", "../etc/passwd"), /Unknown artwork/);

    const rounded = gallery.setChatOpacity(0.256);
    assert.equal(rounded.chatOpacity, 0.26);
    const clamped = gallery.setChatOpacity(1.5);
    assert.equal(clamped.chatOpacity, 1);
    const zero = gallery.setChatOpacity(0);
    assert.equal(zero.chatOpacity, 0);
    assert.throws(() => gallery.setChatOpacity(Number.NaN), /chatOpacity/);

    const paused = gallery.setThemeEnabled(false);
    assert.equal(paused.themeEnabled, false);
    assert.throws(() => gallery.setThemeEnabled("false"), /boolean/);

    const reset = gallery.selectArtwork("reset");
    assert.equal(reset.offset, 0);
    assert.equal(reset.isAutoToday, true);

    // Next calendar day advances automatically.
    currentTime = new Date(2026, 11, 21, 0, 1, 0);
    const day2 = gallery.getSnapshot();
    assert.equal(day2.todayDate, "2026-12-21");
    assert.equal(day2.current.slug, "02-monet-impression-sunrise");

    // Persistence survives reload.
    const reloaded = createDailyGallery({ statePath, now: () => currentTime }).getSnapshot();
    assert.equal(reloaded.chatOpacity, 0);
    assert.equal(reloaded.themeEnabled, false);
  });
});

test("frame-0 index injection emits boot global, preload, and removable boot style", async () => {
  await withTempState(async (statePath) => {
    const gallery = createDailyGallery({ statePath, now: () => new Date(2026, 11, 20, 9, 0, 0) });
    const rows = gallery.buildIndexInjections();
    assert.equal(rows.some((row) => row.kind === "global" && row.name === BOOT_GLOBAL_NAME), true);
    const preload = rows.find((row) => row.kind === "html" && row.html.includes('rel="preload"'));
    assert.ok(preload);
    const styleRow = rows.find((row) => row.kind === "html" && row.html.includes(`id="${BOOT_STYLE_ID}"`));
    assert.ok(styleRow);
    assert.match(styleRow.html, /data-phase="hero"/);
    assert.match(styleRow.html, /data-phase="active"/);
    assert.match(styleRow.html, /data-phase="settling"/);
    assert.equal((styleRow.html.match(/<\/style>/gi) || []).length, 1);
    assert.equal(styleRow.html.endsWith("</style>"), true);

    // When chatOpacity is 0, active chat rule does not embed background image url().
    gallery.setChatOpacity(0);
    const cssZero = buildWallpaperCss(gallery.getBootSnapshot());
    const activeBlock = cssZero.slice(cssZero.indexOf('div[data-phase="active"]'));
    assert.doesNotMatch(activeBlock, /url\(/);

    // When themeEnabled is false, only the boot global is injected (respect host theme).
    gallery.setThemeEnabled(false);
    const pausedRows = gallery.buildIndexInjections();
    assert.equal(pausedRows.length, 1);
    assert.equal(pausedRows[0].kind, "global");
    assert.equal(pausedRows[0].value.themeEnabled, false);
  });
});

test("HTTP routes enforce loopback, origin, content-type, safe slugs, and serve SSE/assets", async () => {
  await withTempState(async (statePath) => {
    const gallery = createDailyGallery({ statePath, now: () => new Date(2026, 11, 20, 12, 0, 0) });
    const server = http.createServer((req, res) => {
      void gallery.handleRequest(req, res);
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const port = server.address().port;
    const base = `http://127.0.0.1:${port}${ROUTE_PREFIX}`;

    try {
      // Cross-site Origin and Sec-Fetch-Site rejected.
      const badOrigin = await fetch(`${base}/api/select`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "https://evil.example",
        },
        body: JSON.stringify({ action: "next" }),
      });
      assert.equal(badOrigin.status, 403);

      const badFetchSite = await fetch(`${base}/api/snapshot`, {
        headers: { "sec-fetch-site": "cross-site" },
      });
      assert.equal(badFetchSite.status, 403);

      // Non-JSON POST rejected.
      const badContentType = await fetch(`${base}/api/select`, {
        method: "POST",
        headers: { "content-type": "text/plain" },
        body: '{"action":"next"}',
      });
      assert.equal(badContentType.status, 415);

      // Non-loopback Host rejected.
      const badHostStatus = await new Promise((resolve, reject) => {
        const req = http.request({
          hostname: "127.0.0.1",
          port,
          path: `${ROUTE_PREFIX}/api/snapshot`,
          headers: { Host: "evil.example" },
        }, (res) => {
          res.resume();
          resolve(res.statusCode);
        });
        req.on("error", reject);
        req.end();
      });
      assert.equal(badHostStatus, 403);

      // Valid snapshot & image & CSS.
      const snap = await fetch(`${base}/api/snapshot`).then((r) => r.json());
      assert.equal(snap.count, 30);
      const art = await fetch(`http://127.0.0.1:${port}${snap.current.imageUrl}`);
      assert.equal(art.status, 200);
      assert.equal(art.headers.get("content-type"), "image/jpeg");
      assert.ok((await art.arrayBuffer()).byteLength > 10000);

      const thumb = await fetch(`http://127.0.0.1:${port}${snap.current.thumbUrl}`);
      assert.equal(thumb.status, 200);
      assert.equal(thumb.headers.get("content-type"), "image/jpeg");

      const traversal = await fetch(`${base}/art/..%2Fcatalog.json`);
      assert.equal(traversal.status, 400);

      const css = await fetch(`${base}/panel.css`).then((r) => r.text());
      assert.match(css, /\.dag-root \.hero/);
      assert.match(css, /prefers-reduced-motion/);
      assert.match(css, /:focus-visible/);

      // Electron-like Origin: null allowed on loopback POST.
      const nullOriginRes = await fetch(`${base}/api/select`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "null",
        },
        body: JSON.stringify({ action: "next" }),
      }).then((r) => r.json());
      assert.equal(nullOriginRes.ok, true);
      assert.equal(nullOriginRes.snapshot.current.slug, "02-monet-impression-sunrise");

      // Agent tool integration.
      const tool = createGalleryTool(gallery);
      const status = await tool.execute({ action: "status" }, {});
      assert.equal(status.ok, true);
      assert.match(status.message, /#02/);
      const cancelled = await tool.execute({ action: "next" }, { signal: { aborted: true } });
      assert.equal(cancelled.ok, false);

      // SSE delivers initial snapshot only to the newly connected client.
      const stream1 = new AbortController();
      const res1 = await fetch(`${base}/api/events`, { signal: stream1.signal });
      const reader1 = res1.body.getReader();
      const decoder = new TextDecoder();
      const firstChunk = decoder.decode((await reader1.read()).value);
      assert.match(firstChunk, /event: snapshot/);

      let extraOnClient1 = false;
      const watchClient1 = reader1.read().then(({ value }) => {
        if (value && decoder.decode(value).includes("event: snapshot")) extraOnClient1 = true;
      }).catch(() => {});

      const stream2 = new AbortController();
      const res2 = await fetch(`${base}/api/events`, { signal: stream2.signal });
      const reader2 = res2.body.getReader();
      const secondChunk = decoder.decode((await reader2.read()).value);
      assert.match(secondChunk, /event: snapshot/);

      await new Promise((resolve) => setTimeout(resolve, 60));
      assert.equal(extraOnClient1, false);

      stream1.abort();
      stream2.abort();
      gallery.closeAllStreams();
      await Promise.race([watchClient1, new Promise((resolve) => setTimeout(resolve, 100))]);
    } finally {
      gallery.closeAllStreams();
      await new Promise((resolve) => server.close(resolve));
    }
  });
});

test("midnight rollover helper only broadcasts when date changes", async () => {
  await withTempState(async (statePath) => {
    let currentTime = new Date(2026, 11, 20, 23, 59, 50);
    const gallery = createDailyGallery({ statePath, now: () => currentTime });
    const dispose = gallery.startMidnightTimer();
    try {
      assert.equal(gallery.checkDateRollover(), false);
      currentTime = new Date(2026, 11, 21, 0, 0, 6);
      // No SSE clients connected, so rollover does not broadcast.
      assert.equal(gallery.checkDateRollover(), false);
      assert.equal(gallery.getSnapshot().current.slug, "02-monet-impression-sunrise");
    } finally {
      dispose();
    }
  });
});
