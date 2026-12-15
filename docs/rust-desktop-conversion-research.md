# Converting Fontra (this fork) to Rust + a full desktop app

**Date:** 2026-11-27
**Repo:** `D:\DEVWEB\MINIMAX AGENT\fontra\fontra` (branch with fork changes)
**Status:** Research / decision input. No code changes.
**Companion docs:** `docs/desktop-architecture-2026.md` (shell decision), `docs/plugin-structure.md` (plugin APIs), `PLUGIN_AUDIT_2026-11-17.md`.

This document answers the specific asks:

1. Can Fontra be converted to Rust and shipped as a **full desktop app** (not a browser tab)?
2. Can it be **more robust and fully featured** (Glyphs-class)?
3. Can the **plugin system stay**?
4. What happens to the **build tool**?
5. Can editing happen in a **desktop view instead of the browser**?

Short answer: **yes to all five, but not as a single big rewrite.** The evidence (this repo's own `desktop-architecture-2026.md`, plus the independent `forma` project that is doing exactly this) says: ship a native *shell* around the existing web UI first (weeks), move hot geometry into a Rust core second (months), and only consider a native canvas/UI if hard performance gates still fail after that (years). A full Rust rewrite of the 83k-line client is 3–5 person-years and is not justified by the data.

---

## 1. What Fontra is today (measured)

| Component | Size / shape |
|---|---|
| Client (JS/TS) | ~83,200 LOC across 7 workspaces (`src-js/`) |
| Python server/core | ~13,900 LOC (`src/fontra/`) |
| Production JS bundle | ~1.9 MB / 17 files |
| Rendering | HTML5 Canvas 2D + `Path2D` caching |
| Shaping | HarfBuzz compiled to WASM (`harfbuzzjs`) |
| Boolean ops | Python + `skia-pathops`, round-tripped over WebSocket |
| Transport | WebSocket (JSON) editing session + HTTP `/api/{fn}` |
| Backends | UFO, designspace, OTF/TTF/TTX/WOFF, RCJK, custom Python backends |
| Tests | 654 pytest + 171 local-plugin tests + Mocha |
| Desktop packaging | PyInstaller (`fontra-pak`): starts aiohttp server, opens **system browser** |
| License | **GPLv3** |
| Plugins | Python entry-points (`fontra.projectmanagers`, `fontra.views`, `fontra.filesystem.backends`, `fontra.webcontent`) + 6 local JS plugins |

The hot path is already local-first (drag sends throttled `editIncremental`, commits with `editFinal`; rendering/hit-testing/selection/undo/interpolation are client-side). So "going desktop" is mostly an *integration and distribution* project, not a latency project — unless profiling says otherwise.

## 2. The five options, scored

From `docs/desktop-architecture-2026.md` (weights: perf 20%, velocity 25%, stability 20%, cross 10%, ecosystem 10%, cost 15%):

| Option | 12-month weighted | 3-year weighted | Notes |
|---|---|---|---|
| A. Browser, hardened | 4.00 | 4.00 | Baseline; keeps collaboration/remote |
| **B. Embedded webview (pywebview → Tauri)** | **4.25** | 4.03 | **Best short-term value** |
| C. Python + HTMX | 2.35 | 2.15 | No — state/rendering shape is wrong for an editor |
| D. Rust native (full rewrite) | 2.70 | 3.70 | Right language, wrong layer, wrong time |
| E. Hybrid: native shell + web UI + Rust core | 3.85 | **4.30** | **Best long-term risk-adjusted** |
| F. Per-platform native (Swift/WinUI) | 2.83 | 3.25 | Only if macOS-premium + funded team |

**Reading:** B wins the next 12 months; E wins the 3-year window. They are compatible — **B is phase 1 of E.**

## 3. Recommended architecture: "Rust core + desktop shell + (eventually) native canvas"

### 3.1 Shell (desktop view, not browser)

Replace `webbrowser.open()` with an embedded WebView window. Two realistic choices:

- **pywebview** (recommended first step): same Python process as the existing server; WebView2 (Chromium) on Windows, WKWebView on macOS, GTK/WebKit on Linux. Effort: days for a prototype, 2–6 weeks polished. Gives native menus, file dialogs, drag-and-drop, single instance, recent files, lifecycle control (autosave/recovery).
- **Tauri v2** (upgrade if installer/updater/native depth justify): Rust shell + system webview; ~1 MB shell vs Electron's ~100 MB; good updater/signing. Python becomes a sidecar (PyInstaller/Nuitka). Cost: 1–3 months.

What a shell **fixes**: native menus/shortcuts, file dialogs, drag-and-drop, single instance, window state, dock identity, controlled lifecycle, autosave/crash recovery, no "which browser?" support burden.

What a shell **does not fix**: Canvas/geometry performance, feature depth, the Python round-trip for boolean ops, large-font memory. Those need Phase 2.

### 3.2 Rust core (one crate, two targets)

Move hot geometry behind a stable JS API, module by module, behind benchmarks:

| Module (ROI order) | Replaces |
|---|---|
| Boolean ops / path ops | Python `skia-pathops` round trip |
| Interpolation / var model | JS `var-model.js` hot loops |
| Bounds / extrema / hit testing | JS geometry helpers |
| Curve fitting / offsetting | JS `bezier-js` (brush/pen) |
| Glyph-grid thumbnails | DOM/canvas per-cell work |
| Font compilation | `ufo2ft` (optional, via `fontc`) |

Delivery: one Rust crate compiled to **WASM** (browser) and **cdylib/PyO3** (desktop host). Same test corpus on both targets. Feature-flagged migration: each module ships behind a benchmark gate; if it is not faster, it does not land. The UI never notices which side of the boundary a function lives on.

### 3.3 Native canvas (only if gates fail)

Only start if all of: (1) scorecard still misses interaction targets after Phases 2–3, (2) profiling shows remaining cost is in the UI toolkit/rendering not geometry/I/O, (3) funded team for 2+ years, (4) business requires OS integration the webview cannot provide. Otherwise do not start.

If that day comes, the precedent is `forma` (below): Qt 6.12 + `cxx-qt` + a Rust-owned canvas (`forma-canvas`) with `vello_cpu` for headless previews. But note `forma` is MIT/Apache and has **no GUI yet** (Milestone 8 pending) — it proves the core, not the UI.

## 4. Can the plugin system stay? — Yes, with a defined migration path

### 4.1 What the plugin system is today

- **Python entry-points** (see `docs/plugin-structure.md` and `pyproject.toml`):
  - `fontra.projectmanagers` — e.g. `filesystem` (and `rcjk` from `fontra-rcjk`)
  - `fontra.views` — web asset bundles (`editor`, `fontoverview`, `fontinfo`, `applicationsettings`)
  - `fontra.filesystem.backends` — format backends by extension (`designspace`, `ufo`, `ttf`, `otf`, `ttx`, `woff`, `woff2`, `fontra`, `yaml`)
  - `fontra.webcontent` — static asset folders (`localplugins`)
- **6 local JS plugins** under `src/fontra/localplugins/` (cadence-spacer, commonform, fontra-tutorials, fontra-umarks, sketch-layer, triangle-guardian), loaded by the client via `plugin-manager.js` with `plugin.json` metadata.

### 4.2 Strategy: keep it, don't port it on day one

**Principle: the plugin boundary is a Python boundary first, a JS boundary second. Never make plugins depend on the Rust core directly.**

Phase 1 (shell MVP, 4–8 weeks):
- Keep the aiohttp server + Python entry-point loader exactly as-is. The webview just points at `http://localhost:PORT/`. Plugins, backends, project managers, webcontent all keep working unchanged. **Zero plugin work.**

Phase 2 (performance, 3–6 months):
- Rust core is called from JS via WASM; Python backends stay. Plugin JS still runs in the webview. No change to plugin APIs.

Phase 3 (productize shell, 3–6 months):
- If moving to Tauri, Python becomes a sidecar; entry-point discovery moves into the sidecar process (unchanged code, just a different launcher). JS plugins still load in the webview. **Still no plugin API change.**

Phase 4+ (only if native canvas):
- This is the only point where plugins are at risk. Options:
  1. **Keep a webview panel for plugins** inside the native app (hybrid): native canvas for editing, webview for plugin UI. Plugins keep working; cost is two rendering stacks.
  2. **Port the plugin API to Rust** as a first-class plugin host: define a stable Rust trait + (optionally) a scripting layer (Python via PyO3, or a WASM plugin ABI). This is what `forma` plans for Milestone 7 ("Python scripting and plugins") — explicitly last.
  3. **Embed CPython in the Rust host (PyO3)** so existing Python backends/project managers keep running in-process; JS plugins become a problem only if the web UI is removed.

Recommendation: **do not remove the web UI until Phase 4**, and when you do, keep Python backends via PyO3 and expose plugin UI through a retained webview. That keeps the ecosystem alive while the native plugin API matures.

### 4.3 What must be cleaned up regardless (from `PLUGIN_AUDIT_2026-11-17.md`)

These are pre-existing bugs that a migration would otherwise carry:

- `hook-fontra.py` is dead code (PyInstaller never sees it); plugins reach the exe only as a side effect of `collect_all("fontra")`. Fix before relying on plugins in a shipped desktop app.
- Static allowlist has no `png`/`jpg`/`gif` → plugin image assets 404; umarks inlined screenshots as base64 to work around it.
- No `Cache-Control` (Last-Modified = server start).
- Loader: `fetchJSON` ignores `response.ok`; draw callbacks run outside try/catch; no timeout; no enable/disable UI; no version pinning.
- `plugin.json` schema drift across the 6 plugins (missing `identifier`/`version`/`author`/`license`).
- Loader convention drift: `init.js/init` (tutorials, umarks) vs `start.js/registerPlugin` (other four).
- Vendored provenance (tutorials = adapted Fontra Hive tours; umarks = forked) undocumented.

A desktop migration is the right moment to fix these — they become support liabilities once the app is shipped as a product.

## 5. Build tool — what changes, what stays

### 5.1 Keep the JS build as-is initially

`webpack.config.cjs` + `npm run bundle` produces `src/fontra/client/`. The Python hatch build hook (`scripts/bundler_build_hook.py`) bundles it into the wheel. This keeps working in a webview shell. Do not touch it in Phase 1.

### 5.2 Add a Rust workspace (cargo) for the core

Mirror `forma`'s layout:

```
core/                      # new
  crates/
    fontra-geom            # kurbo-based path math, bounds, hit testing
    fontra-interp          # var model hot loops
    fontra-pathops          # boolean ops (trait PathOps; linesweeper then skia-safe)
    fontra-model            # (later) shared data model types
  Cargo.toml               # workspace
  rust-toolchain.toml
```

Build targets: `wasm32-unknown-unknown` (via `wasm-bindgen`) for the web client, and `cdylib` (or PyO3) for the desktop host. CI runs `cargo test` on macOS/Windows/Linux.

### 5.3 Packaging

| Stage | Tooling |
|---|---|
| Phase 1 (pywebview) | PyInstaller as today (`fontra-pak`); add the webview dependency; keep `collect_all("fontra")`. Fix `hook-fontra.py`. |
| Phase 2 (Rust/WASM) | Add `wasm-pack`/`wasm-bindgen` step to `npm run bundle`; ship `.wasm` in the wheel artifacts. |
| Phase 3 (Tauri) | Tauri bundler (dmg/MSI/NSIS/deb/rpm/AppImage/Flatpak) + updater; Python sidecar built with PyInstaller or Nuitka; signing/notarization. |
| Phase 4+ (native canvas) | `cargo` for the app shell (Qt/Slint) + `macdeployqt`/`windeployqt`; no Python sidecar if fully ported (unlikely for years). |

### 5.4 Recommended build pipeline (end state, phased)

1. `cargo test` (Rust core) — gate.
2. `wasm-pack build core/crates/...` → `src-js/.../pkg/`.
3. `npm run bundle` (webpack) → `src/fontra/client/`.
4. `python -m build` / hatch (wheel with client artifacts + Rust cdylib if applicable).
5. PyInstaller (or Tauri bundler) → installer.

Keep the browser mode behind `--browser` so the same build serves both web and desktop.

## 6. License — the biggest non-technical constraint

Fontra is **GPLv3**. Consequences for a desktop product:

- A distributed desktop app that reuses this code must comply with GPLv3 (source availability, etc.). An open-source desktop product is fine.
- A **proprietary** desktop product would require a clean-room rewrite or a different licensing strategy — a business decision that outweighs most technical ones. (Not legal advice; consult a lawyer.)
- The independent `forma` project chose **MIT OR Apache-2.0** and explicitly bans GPL dependencies for that reason. If you ever want to reuse `forma`'s code or contribute back, the licenses are incompatible. Decide the product's licensing posture before investing in a Rust port that might want to borrow from MIT/Apache ecosystems.

Also: GPL plugins (e.g. vendored fontra-tutorials, fontra-umarks) inside an MIT host are fine (notices travel with files); the reverse is not.

## 7. Performance scorecard (exit gates)

Measure on a corpus: 200-glyph Latin, 3k text face, 20k CJK, 65k CJK, 5-axis/9-master variable, pathological (20k-point glyph, 500 components). Targets:

| Metric | Target |
|---|---|
| Cold start → interactive (desktop) | < 2.0 s |
| Cold start → interactive (browser) | < 3.0 s |
| Glyph switch, first view | < 50 ms p95 |
| Glyph switch, cached | < 16 ms p95 |
| Drag, 2k-point glyph | 60 fps p95 |
| Drag, 20k-point glyph | 30 fps p95 |
| Text preview, 500 visible glyphs | 60 fps p95 |
| Glyph grid scroll, 65k glyphs | 60 fps p95 |
| Boolean op, medium path | < 50 ms p95 |
| Undo/redo | < 16 ms p95 |
| Save (UFO, 3k glyphs) | < 1 s, non-blocking |
| Memory, 65k-glyph font | < 1.0 GB |
| Long tasks during interaction | none > 50 ms |
| Crash-free sessions | > 99.5% |
| Session recovery after crash | < 30 s, no data loss |

Do not choose an architecture before Phase 0 (measurement) produces numbers. "Go desktop" alone will not make Fontra feel like Glyphs; it will make it *feel like an app*.

## 8. Phased roadmap (with exit gates)

### Phase 0 — Measure (2–4 weeks)
Build benchmark corpus + perf HUD (frame time p50/p95, long tasks, glyph fetch, cache hit, memory). Capture traces for cold open, glyph switch, drag, text preview, grid scroll, boolean op, save. Publish baseline scorecard.
**Exit gate:** top 5 bottlenecks named with numbers.

### Phase 1 — Native shell MVP (4–8 weeks)
Replace `webbrowser.open()` with pywebview. Native menu bar, file dialogs, drag-and-drop, recent files, single instance. Autosave + session restore + crash dialog. Keep browser mode behind `--browser`. Package with PyInstaller.
**Exit gate:** launch → open font → edit → close → reopen without a browser. No test regressions.

### Phase 2 — Interaction performance (3–6 months)
Binary/compact glyph encoding (measure JSON share first). Prefetch neighbors; LRU for parsed glyphs; stream glyph map. Move boolean ops + heavy geometry to Web Worker + WASM (Rust pilot). GPU glyph grid/text atlas only if scorecard shows Canvas 2D is the ceiling. Background save + atomic writes.
**Exit gate:** scorecard targets met, or written explanation of which are platform-blocked.

### Phase 3 — Productize the shell (3–6 months, parallel)
Migrate to Tauri if updater/installer/native depth justify; else keep pywebview. Code signing, notarization, auto-update, crash reporting. Native integrations: font install/preview, file associations, `fontra://` links. Keep web build as supported target (collaboration, remote, zero-install).

### Phase 4 — Decide on native UI (18+ months, only if gates fail)
Start only if all four conditions in §3.3 hold. Otherwise the hybrid path is the correct architecture, not a consolation prize.

## 9. Concrete Rust conversion sketch (if/when core work starts)

Use `forma` as the structural precedent (Rust workspace, edition 2024, crates per concern), but keep Fontra's own data model and plugin ecosystem:

```
core/
  crates/
    fontra-geom/        # kurbo; bounds, extrema, hit-testing, snapping
    fontra-pathops/     # trait PathOps: linesweeper -> skia-safe
    fontra-interp/      # var model hot loops
    fontra-canvas/      # (later, only if native UI) scene + tools + display list
  Cargo.toml
  rust-toolchain.toml
src-js/.../rust-bridge/ # thin JS adapter over wasm-bindgen exports
```

Dependencies to evaluate (all MIT/Apache, per `forma`'s research): `kurbo`, `read-fonts`/`skrifa`/`write-fonts` (fontations), `harfrust`, `norad`, `fontc`, `vello_cpu`, `rmcp` (if porting MCP to Rust later), `rusqlite`. Boolean ops: `linesweeper` first, `skia-safe` as fallback behind a trait.

**Important:** do not copy code from `forma` (or any other project) blindly — Fontra is GPL, `forma` is MIT/Apache; mixing directions have license implications. Treat `forma` as a *reference architecture*, not a code source. Also respect `forma`'s clean-room policy spirit and Fontra's own (no decompilation of Glyphs/FontLab).

## 10. What would change my mind

- Profiling shows >40% of frame time in JS geometry **and** a Rust/WASM pilot does not fix it → native UI becomes credible.
- Product requirement becomes macOS-only, premium, deep OS integration (font install, system services, Apple Pencil) → Swift/AppKit deserves serious consideration.
- Engine consistency becomes a support nightmare → Electron (not Tauri) is the pragmatic shell.
- Team grows to 6+ engineers with native experience and a 3-year runway → calculus for a native rewrite changes.

## 11. Bottom line for your three questions

- **"Full desktop app, not browser?"** Yes — Phase 1 puts the existing UI in a native window in 4–8 weeks, with no rewrite. That is the single highest-ROI change.
- **"More robust and fully featured?"** Robustness comes from lifecycle control (autosave, crash recovery, atomic writes, single instance) in Phase 1; features are product work that a native shell does not shortcut. Rust core (Phase 2) closes the geometry gap. Feature depth (hinting, color fonts, smart components, OT-layout UI) is years of work regardless of stack.
- **"Plugin system stays?"** Yes through Phase 3 with zero API changes, because the web UI and Python server stay. Risk only appears in Phase 4 (native canvas), where you either keep a webview for plugins or port the plugin host to Rust (PyO3 + a Rust plugin trait). Fix the plugin packaging/loader bugs (§4.3) before shipping a desktop product.
- **"Build tool?"** Keep webpack + hatch + PyInstaller through Phase 1–2; add a cargo workspace for the Rust core in Phase 2; move packaging to Tauri/cargo in Phase 3. Never break the browser build.
- **"Editing in a desktop view, not the browser?"** Phase 1 gives you a desktop window running the same editor. A truly native canvas is Phase 4 and is only justified by measured failure of the webview approach.

**Recommended next action:** do Phase 0 (measurement) before committing to anything. The repo already has the machinery (`docs/desktop-architecture-2026.md` §13 scorecard); what is missing is the actual benchmark run and a published baseline. That is a 2–4 week task and it is the only thing that can legitimately decide between "webview forever" and "native canvas eventually."