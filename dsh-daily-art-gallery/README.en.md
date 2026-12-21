<p align="center">
  <img src="./assets/logo.svg" width="96" height="96" alt="Daily Gallery Logo" />
</p>

<h1 align="center">Daily Gallery for DeepSeek Harness</h1>

<p align="center">A daily rotating gallery of 30 public-domain museum artworks delivering an instant-boot dark warm theme, adjustable chat wallpaper, and a bilingual gallery panel for DeepSeek Harness (DSH).</p>

> [简体中文 README](./README.md) · Rebuilt standalone from the Antigravity [daily-art-gallery](https://github.com/xsnj-9527/plugins/tree/main/daily-art-gallery) plugin specifically for DSH Web / Desktop. Zero build step, zero runtime npm dependencies.

## Overview

- **Frame-0 instant wallpaper**: Hooks into DSH's official `webserver/index-inject` event to emit boot state, a high-priority image preload, and the dark editorial stylesheet before client JS runs, paired with `localStorage` fallback and atomic style handoff.
- **No host-theme race conditions**: Uses the plugin's `state.json` as the single source of truth for `themeEnabled`. Because DSH's built-in `ThemeRuntime` only persists `light`/`dark`/`system`, async settings adoption on restart can no longer silently turn Daily Gallery off.
- **Native bilingual panel**: Opened from the left sidebar with **Home Fade / Chat Veil / Full Painting** previews, a live **Chat Opacity** slider (0%–100%, removing the chat image URL at 0%), genre filters, keyboard browsing (`← / →`), and automatic zh/en switching via `ctx.locale`.
- **Midnight auto-rotation**: Cycles through 30 landscape museum artworks (no repeats for a full month) with an internal local-midnight timer and SSE live sync—no OS scheduled tasks and zero token usage.
- **Agent tool (`daily_gallery`)**: Inspect today's painting and palette, step prev/next, pick a slug, reset to auto-today, adjust chat wallpaper opacity, or enable/pause the theme from chat.

## Compatibility

- **DSH**: Web and Desktop (verified on DSH CLI `0.1.1-rc.2` and DSH Desktop `0.3.0-rc.4`; `dsh.engines.dsh: ">=0.1.1-rc.1"`).
- **Node.js**: `>= 20`.
- **Cross-environment**: Standard `dsh.bundle` + `dsh.client` bundle with no Desktop-private API dependencies.

## Install / Uninstall

```sh
# Install into Desktop profile
dsh plugin --profile desktop add ./dsh-daily-art-gallery

# Install into Web profile
dsh plugin --profile web add ./dsh-daily-art-gallery

# Uninstall
dsh plugin --profile desktop remove dsh-daily-art-gallery
```

Refresh the page or restart DSH Desktop after installation. **If you previously installed the older combined `daily-art-gallery` package, remove it first to avoid duplicate sidebar entries or theme collisions.**

## Quick start

1. Open DSH and click **Daily Gallery** in the left sidebar.
2. Switch between **Home Fade**, **Chat Veil**, and **Full Painting** in the preview stage.
3. Drag **Chat Opacity** to tune how strongly the painting shows behind active conversations (saved immediately on pointer-up, blur, or unload).
4. Or ask your assistant: `"Show today's Daily Gallery painting"`, `"Next painting"`, or `"Set chat wallpaper opacity to 0.3"`.

## Configuration

Works out of the box with zero `cordis.patch.yml` edits. Runtime preferences live at `$DSH_HOME/dsh-daily-art-gallery/state.json`:

| Field | Default | Description |
|---|---|---|
| `offset` | `0` | Manual artwork offset (`0` = automatic daily rotation, epoch `2026-12-20` = #01 *The Starry Night*) |
| `chatOpacity` | `0.4` | Active chat wallpaper opacity (`0` to `1`, `0` disables the chat background image) |
| `themeEnabled` | `true` | Whether Daily Gallery's dark theme and wallpaper are enabled |

Delete `state.json` to restore defaults.

## Permissions & data

- **Offline-first**: All 30 artworks, thumbnails, and WCAG AA palettes are bundled locally under `assets/`. No external requests are made at runtime.
- **Local HTTP boundaries**: `/plugins/dsh-daily-art-gallery` accepts loopback `Host` headers only, blocks `sec-fetch-site: cross-site` and non-loopback `Origin`, enforces `Content-Type: application/json` on POST routes, and validates artwork slugs strictly against path traversal.
- **Tool scope**: `daily_gallery` only reads/writes `$DSH_HOME/dsh-daily-art-gallery/state.json` and broadcasts UI events.

## Troubleshooting

- **Host Light/Dark theme shows after restart**: Verify **Apply Theme** isn't paused in the Daily Gallery panel, and make sure the older `daily-art-gallery` bundle is not also active.
- **No wallpaper behind active chat**: Check that **Chat Opacity** is above `0%`. If a future DSH release renames `data-phase="hero" / "active" / "settling"` or `[data-composer-seat]`, update the selectors in `lib/gallery.js` and `client/client.js`.
- **Bundle layer missing**: Run `dsh --profile <name> --dump-config` and verify `# == dsh-daily-art-gallery` is present.

## Development

```sh
npm run check
npm test
```

Pure ESM + host React with no build step. Artwork credits and licenses are listed per piece in [assets/catalog.json](./assets/catalog.json).

## License & security

- **Code**: MIT License, see [LICENSE](./LICENSE).
- **Artworks**: All 30 museum works are Wikimedia Commons Public Domain scans or Cleveland Museum of Art Open Access (CC0), documented in [assets/catalog.json](./assets/catalog.json).
- **Security**: Zero secrets, zero telemetry, zero outbound network calls. Report issues at [GitHub Issues](https://github.com/xsnj-9527/plugins/issues).
