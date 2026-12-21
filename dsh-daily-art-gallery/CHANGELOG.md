# Changelog

All notable changes to `dsh-daily-art-gallery` are documented in this file.

## [1.0.0] - 2026-12-21

### Added
- Standalone DeepSeek Harness (DSH) bundle (`dsh.bundle` + `dsh.client`) with zero runtime npm dependencies and no build step required.
- Frame-0 instant-boot wallpaper & dark warm palette injection via DSH `webserver/index-inject` (`__DSH_DAILY_GALLERY_BOOT__`, high-priority image preload, and removable boot stylesheet) plus `localStorage` fallback.
- Durable `themeEnabled` single source of truth in `$DSH_HOME/dsh-daily-art-gallery/state.json`, preventing DSH's async built-in settings adoption from overwriting the gallery theme on restart.
- Automatic local-midnight rollover timer (`00:00:05`) broadcasting updates over SSE.
- Native sidebar gallery panel with Home Fade / Chat Veil / Full Painting previews, live Chat Opacity slider (0%–100%, flushed on pointer-up/blur/unload), genre filters, keyboard navigation (`← / →`), and automatic zh/en bilingual switching via `ctx.locale`.
- `daily_gallery` agent tool supporting `open`, `status`, `next`, `prev`, `reset`, `pick`, `set_opacity`, and `set_theme`.
- 30 curated Public Domain / CC0 museum artworks with WCAG AA warm charcoal dark palettes.
- Security hardening: loopback `Host` check, `Origin` & `Sec-Fetch-Site` CSRF checks, strict `application/json` validation on POST routes, and safe slug/hex validation.
- Node built-in test suite (`tests/gallery.test.mjs`).
