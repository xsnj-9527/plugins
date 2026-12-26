# UI Studio rule

When a task involves designing, building, or restyling any web, desktop, or mobile application interface (app, workspace, dashboard, landing page, portfolio, component):
1. If the project contains a `DESIGN.md`, treat its tokens and component rules as the single source of truth instead of overriding them with a theme.
2. Otherwise, load the `ui-studio` skill first and follow its dual-track routing: pick exactly one isolated theme (`theme-apple` or `theme-material` first for apps, desktop/mobile UIs, and tool dashboards; `theme-editorial`, `theme-terminal`, or `theme-toon` for editorial, engineering, or 3D web pages), load that theme's skill, and never mix layout, surface materials, fonts, or motion across themes (for example, never add `backdrop-filter` blur to `theme-material`, and never mix M3 pills or wavy progress into `theme-apple`).
3. Keep interfaces domain-clean and free of engineering annotation filler or rigid full-bleed bottom bars; for dense desktop/web workspaces or documentation pages, skip marketing heroes and relaxed copy limits while keeping the chosen theme's surface hierarchy, typography, and restraint.
