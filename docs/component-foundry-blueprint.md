# Blueprint — The Part Foundry: a component-first system for building typefaces in Fontra

**Date:** 2026-12-04
**Status:** Design + implementation record (see §12 for what is implemented). Companion to `RESEARCH_2026-12-04-components-for-fonts.md`.
**Branch / HEAD:** `code-review-feedback-42427` @ `94d7e0b0c`.

This document proposes a concrete, buildable tool — the **Part Foundry** — that turns the fork's existing component *mechanics* into a component-first *system* for designing typefaces. It is deliberately an **orchestration + UX** project: every primitive it needs already exists in the fork (data model, designspace variable-component round-trip, instancer, dependency graph, MCP write tools, glyph-DNA knowledge). The only genuinely new artefacts are a **naming/part convention**, a **recipe compiler**, and a **health report**.

---

## 1. The one-sentence idea

> **A font is a program; parts are its functions; the glyph-DNA is the call graph; `add_component` + `set_anchors` is the compiler; fontmake/varLib is the linker; the instancer (and later `VARC`) is the runtime.**

Everything below is an elaboration of that sentence.

---

## 2. Why this is the right move for *this* fork

| Reason | Evidence |
|---|---|
| The data model already stores variable components | `Component.location` (`classes.py`); designspace writes `com.black-foundry.variable-components` (`designspace.py:2535-2549`) |
| The editor already interpolates them live | `instancer.py` `decomposeVarComponents=True` |
| The dependency graph already exists | `glyphdependencies.py`, `getComponentGraph`, `findGlyphsThatUseGlyph` |
| The write primitives already exist | MCP `add_component`, `remove_component`, `copy_glyph`, `set_anchors`, `decompose_glyph` |
| The *knowledge* (recipes) already exists | `glyph-dna.json` `builds_from`/`feeds_into`/`parts_used`/`method` |
| The staged *order* already exists | `workflow-sequences.json` |
| The gap is purely the "system" layer | see RESEARCH §5.7, §6 |

So the Foundry is mostly **glue + naming + a compiler + a report**, not a new geometry engine — consistent with the fork rule "extend, don't rewrite".

---

## 3. Core concepts

### 3.1 Parts (the library)
A **part** is a non-exporting glyph whose name starts with `_part` or `_corner` (Glyphs-compatible prefixes, so files interop). Two flavours:

- **Static part** — an ordinary component glyph (`_part.stem`, `_part.bowl`, `_corner.leftSerif`).
- **Variable part** — a component glyph with multiple sources; a placed component's `location` selects a parameter set (the fork-native equivalent of a Glyphs *Smart Component*). No new data format: it is `Component.location` + the existing variable-component backend.

**Non-exporting** is a naming convention the compiler and exporter honour (leading `_`), matching Glyphs so `.glyphs`/`.designspace` round-trips keep parts out of the final font.

### 3.2 Anchors as the "interface"
Parts expose **connection anchors**; bases expose matching anchors:
- `connect` / `_connect` — horizontal joining (shoulder→stem).
- `top` / `_top`, `bottom` / `_bottom` — diacritic attachment.
- `qtail` / `_qtail`, `ytail` / `_ytail` — base-specific tails.
- `origin` / `left` / `right` — corner-component placement.
- `#exit` / `#entry` — cursive-style daisy-chaining for ligature compounds.

The compiler uses these to compute the component transform so parts *snap* instead of being placed by raw coordinates.

### 3.3 Recipes (the executable DNA)
A **recipe** is a `glyph-dna` record promoted to an ordered list of compiler instructions. Example for `m` (from `glyph-dna.json`: `builds_from n via extend_arch`, `parts_used [arch, right_stem]`):

```yaml
glyph: m
from: n            # copy_glyph n -> m
steps:
  - place: _part.arch        at: connect(anchor=_connect)   # snap to n's connect
  - place: _part.arch        at: connect(anchor=_connect)   # second arch
  - set_anchors: [ [top, ...], [bottom, ...] ]
  - refine: widen advance to 2 stems + 2 counters
```

The compiler turns this into `copy_glyph` → `add_component`×N → `set_anchors` → `set_glyph_layer`. Initially **suggest-only**: it emits the exact tool calls and a dry-run diff; a human (or the guided path) accepts.

---

## 4. Architecture (how it sits in the repo)

```
                 ┌─────────────────────────────────────────────┐
                 │  Part Foundry (new, mostly orchestration)    │
                 │                                              │
  glyph-dna.json │  RecipeCompiler   PartHealth   PartCatalog    │
  workflow-      │      │              │            │           │
  sequences.json │      ▼              ▼            ▼           │
                 │  plan_workflow   getComponent  design_guide  │
                 │  (exists)        Graph (exists) (exists)     │
                 └───────┬──────────────────────────┬──────────┘
                         │  emits MCP write calls    │ reads
                         ▼                           ▼
              ┌────────────────────┐     ┌────────────────────────┐
              │ fontra-mcp service │────▶│ FontHandler / backends  │
              │ add_component,     │     │ designspace (var-comps), │
              │ copy_glyph,        │     │ instancer, glyphdeps     │
              │ set_anchors,       │     └────────────────────────┘
              │ decompose_glyph    │
              └────────────────────┘
                         │ build time
                         ▼
              fontmake / ufo2ft / varLib  (flatten | keep | VARC later)
```

New code is concentrated in `fontra-mcp` (a `foundry.py` module + a few tools) and a small client-side "Component from Selection" action. The instancer, backends, and dependency graph are **reused unchanged**.

---

## 5. Tool surface (what the agent / user calls)

### 5.1 New MCP tools (thin wrappers over existing service methods)

| Tool | Wraps | Purpose |
|---|---|---|
| `part_library(font)` | `getComponentGraph` + glyph-name filter | list all `_part.*`/`_corner.*` parts, their anchors, and dependents |
| `part_health(font)` | `getComponentGraph` + Commonform | **read-only** drift/consistency report (see §6) |
| `plan_recipe(glyph)` | `WorkflowPlanner` + `glyph-dna` | the ordered `add_component` plan for one glyph (suggest-only) |
| `apply_recipe(glyph, dry_run=True)` | `copy_glyph`+`add_component`+`set_anchors` | execute a recipe (dry-run default) |
| `component_from_selection(...)` | new service method | make a part glyph from selected contours (see §7) |
| `align_component(glyph, component, anchor)` | `set_glyph_layer` | snap a placed component to an anchor pair |

All writes stay gated (`FONTRA_MCP_ALLOW_WRITES=1`) and dry-run by default, exactly like the existing write tools.

### 5.2 Client-side (editor) additions (small)
- **Component from Selection** command (context menu) — wraps a new `FontHandler`/backend call that extracts selected contours into a new `_part.*` glyph and replaces them with a component.
- **Part badge** in the glyph list for `_part`/`_corner` glyphs (non-exporting indicator).
- **"Show glyphs that use this part"** already exists (`findGlyphsThatUseGlyph`) — surface it on parts.

### 5.3 CLI
`fontra-cli foundry parts <font>`, `foundry health <font>`, `foundry plan <font> <glyph>`, `foundry apply <font> <glyph> --write`.

---

## 6. The Part Health report (the "clever" safety net)

The single most valuable new artefact, because it makes the component graph *self-checking*. Read-only, built from existing data:

1. **Orphan parts** — `_part.*` glyphs with zero dependents (dead library entries).
2. **Drift** — glyphs that *should* share a part but don't (e.g. `m`, `n`, `h` whose shoulders differ beyond tolerance). Uses Commonform's contour comparison, but *part-aware*: it groups by DNA `parts_used` and compares the corresponding region.
3. **Incompatible interpolation** — components whose `name` sets differ across sources (the `InterpolationError` condition from `instancer.py:173-183`), reported *before* a build fails.
4. **Unreconciled variable parts** — components whose `location` axis sets differ across masters (would be silently defaulted by `_fixComponentLocation`).
5. **Mixed path+component glyphs** — will be decomposed by ufo2ft; flag them so the designer knows flattening will occur.
6. **Deep nesting** — `maxComponentDepth` risk for picky rasterizers; suggest flattening.
7. **Missing connection anchors** — a base that a part expects (`_connect`) but doesn't expose.

Output is a compact JSON + human summary, capped like other bounded MCP outputs. This is the component analogue of the 2026-12-03 report's "QA gate": it validates the *source* graph, while fontmake/fontBakery validate the *binary*.

---

## 7. "Component from Selection" — the one new authoring primitive

Algorithm (server-side, on a `VariableGlyph` layer):
1. Take the selected contour indices (client passes them).
2. Build a new `StaticGlyph` whose `path` is those contours (re-packed), `xAdvance` = 0 (or a metric key), anchors copied from any selection anchors.
3. Name it `_part.<name>` (or `_corner.<name>`), non-exporting.
4. Replace the selected contours in the source layer with a single `Component(name=…)` at the selection's bounding-box origin (or `origin` anchor).
5. Write both glyphs through `putGlyph`; update `glyphMap`/caches as `_writeGlyph` already does.

This is the fork's missing "Component from Selection" (grep confirms it's absent). It is the seed of the whole library: draw `n`, select the shoulder, *Component from Selection* → `_part.shoulder`, and every future `m`/`h` reuses it.

---

## 8. Worked examples (end-to-end)

### 8.1 Lowercase `m` from `n` (arch family)
```
plan_recipe("m")
  → copy_glyph n -> m (codepoints [U+006D])
  → add_component m, _part.arch   (transform from connect/_connect)
  → add_component m, _part.arch   (second, snapped)
  → set_anchors m, [top, bottom, ...]
  → set_glyph_layer m default (widen advance)
part_health()  → m.shoulder drift vs n: 0.0 (shared)  ✓
```

### 8.2 `Q` = `O` + `_tail.Q` (base-as-component + tail)
```
copy_glyph O -> Q (codepoints [U+0051])
addComponent Q, O               # base is a component
addComponent Q, _tail.Q         # snapped at qtail/_qtail
set_anchors Q, [...]
```

### 8.3 Variable part (smart shoulder) for a weight axis
```
# _part.shoulder has sources Light/Regular/Bold
addComponent m, _part.shoulder, location={wght: 0.0}   # light
addComponent m, _part.shoulder, location={wght: 0.5}   # regular-ish
# instancer interpolates the part live; designspace writes variable components
```

### 8.4 Corner serif (slab) on `n`
```
# _corner.leftSerif: open path + origin/left/right anchors
stamp_corner n, node=bottom-left, part=_corner.leftSerif, align=left
# intermediate layer at 150% width keeps serifs from distorting when scaled
```

### 8.5 Ligature compound `ae` (no anchors)
```
# a.ae (non-exporting, metric key =a, negative RSB)
copy_glyph a -> a.ae ; set non-exporting ; set metric key =a ; trim RSB
copy_glyph (empty) -> ae (codepoints [U+00E6])
addComponent ae, a.ae
addComponent ae, e
```

Each example is a sequence of **existing** MCP calls; the Foundry only supplies the *plan* and the *health check*.

---

## 9. MVP slices (each independently shippable, additive)

**Status:** The Part Foundry (slices A–E), the client hook and the VARC encoding core are implemented (see §12 for the current state).

1. **Slice A — Part naming + library view (read-only).**
   `_part`/`_corner` recognised; `part_library` + client badges; non-exporting honoured. No writes. *Value: the library becomes visible.*
2. **Slice B — Component from Selection.**
   The one new authoring primitive (§7). *Value: users can actually build parts.*
3. **Slice C — Part Health report (read-only).**
   §6 checks 1–7 on top of `getComponentGraph` + Commonform. *Value: drift becomes visible before export.*
4. **Slice D — Recipe planner (suggest-only).**
   `plan_recipe` turns `glyph-dna` into an ordered `add_component` plan with a dry-run diff. *Value: the DNA knowledge becomes executable advice.*
5. **Slice E — Anchor-snapped add.**
   `align_component` computes transforms from anchor pairs. *Value: parts snap, not guess.*
6. **Deferred:** `apply_recipe` auto-write, corner/segment/brush authoring, and a `compile-varc` workflow action (the VARC encoding core exists; see §12).

Each slice reuses existing code; none touches the instancer's compatibility rules or the export path.

---

## 10. Risks & open questions

| Risk | Mitigation |
|---|---|
| Scope creep into a full smart-component UI | Keep parameter model = `Component.location` (already shipped); defer any new UI |
| `VARC` immaturity / boring-expansion status | Treat as build-time optimisation; flatten is the safe default (matches 2026-12-03 avar2 decision) |
| Auto-alignment cancelled by stray paths | Health report flags mixed path+component glyphs; "Component from Selection" keeps parts pure |
| Recipe compiler producing wrong transforms | Suggest-only + dry-run diff; human accepts; health report verifies sharing afterwards |
| Non-exporting convention drift vs upstream | Use Glyphs-compatible `_part`/`_corner` prefixes; document in `docs/plugin-structure.md` |
| Commonform is not part-aware | Wrap, don't fork: group by DNA `parts_used`, compare corresponding regions |
| `ExportManager` absent from checkout | Foundry is source-graph-only; binary QA stays a separate (2026-12-03) workstream |

---

## 11. How this composes with the 2026-12-03 guided spine

The Foundry slots into the *design* stage of the guided path (preset → **design** → space → QA → export):
- **Stage 1 (o, n):** draw o + n; *Component from Selection* extracts `_part.bowl`, `_part.arch`, `_part.stem`.
- **Stages 2–5:** `plan_recipe` + `part_health` build a/d/h/m/u/r/b/p/q from parts, with drift kept at zero.
- **Stage 6 (capitals):** same, with `_part.capStem`, `_corner.*` serifs.
- **QA gate:** `part_health` (source) + fontBakery (binary) — two complementary gates.

It also gives the coach something concrete to *do*: instead of prose "reuse the arch of n", it can call `plan_recipe("m")` and `part_health()`.

---

## 12. Implementation status (2026-12-05)

**Slices A–E and the client hook are implemented.** The client bundle has
been rebuilt (production) so the editor command is live.

| Piece | File | Status |
|---|---|---|
| Pure helpers (part naming, contour subsetting, depth/cycle, anchor requirements, part matching, transforms, diffs) | `fontra-mcp/src/fontra_mcp/foundry.py` | ✅ |
| `part_library` (read-only) | `service.py` `partLibrary`, `server.py`, `cli.py` | ✅ |
| `component_from_selection` (gated write) | `service.py` `componentFromSelection`, `server.py`, `cli.py` | ✅ |
| `part_health` (read-only) | `service.py` `partHealth`, `server.py`, `cli.py` | ✅ |
| `plan_recipe` (read-only, suggest-only) | `service.py` `planRecipe`, `server.py`, `cli.py` | ✅ |
| `align_component` (gated write) | `service.py` `alignComponent`, `server.py`, `cli.py` | ✅ |
| Tests (pure helpers + service + tool registration) | `fontra-mcp/tests/test_foundry.py`, `test_service.py` | ✅ 102 passed |
| Client "Component from Selection" command | `src-js/views-editor/src/editor.js` | ✅ |
| Part badges (glyph cells + glyph search) | `src-js/fontra-webcomponents/src/{glyph-cell,glyph-search-list}.js` | ✅ |
| English strings | `src-js/fontra-core/assets/lang/en.js` | ✅ |
| Production bundle rebuild | `src/fontra/client/` (`npm run bundle`) | ✅ |
| Docs | `fontra-mcp/README.md`, `docs/workflow-actions.md`, this blueprint, RESEARCH report | ✅ |

Verified properties of `component_from_selection`:
- the extracted part keeps the original coordinates, so **decomposing the
  modified glyph restores the exact original bounds** (geometrically lossless);
- running with no `layer_name` produces a **variable part** with the same
  masters as the source (the fork-native "smart part");
- the part's leading `_` keeps it non-exporting by convention;
- every write defaults to `dry_run=True` and is gated by
  `FONTRA_MCP_ALLOW_WRITES=1`, exactly like the other write tools.

`part_health` checks (each issue is `{check, severity, glyph, message, ...}`):
`orphan-part`, `component-mismatch` (error), `unreconciled-location`,
`mixed-path-and-components`, `missing-component` (error), `component-cycle`
(error), `deep-nesting` (depth ≥ 2), `missing-connection-anchor`, and
`suggested-sharing` (info, from the glyph DNA). `ok` is false only on errors.

`plan_recipe` is suggest-only (`"writes": false`) and works on a read-only
server: it emits ordered `{action, args, reason}` steps, matches DNA part
tokens to real part glyphs (exact → prefix → containment), computes an
anchor-snapped translation for the default master, and diffs the proposal
against the glyph's current components.

`align_component` is the executable form of that suggestion: it adjusts the
component's translation so `_X` lands on `X` (rotation/scale/skew preserved),
reports the delta and the resulting transform, and is gated + dry-run by
default like every other write.

### Parameter UI for variable parts

**Already provided upstream** in `src-js/views-editor/src/panel-selection-info.js`
(verified, no change needed): when a component is selected, the panel lists
every axis of the component glyph as an `edit-number-slider` keyed on
`components/<index>/location/<axis>`, with a checkbox for global axes (to
inherit the scene location), a reset-axis-values button, and an options menu.
Part instances are covered because the component glyph *is* the part, so its
own axes appear. The one documented gap is a TODO at lines 458-461: axes of
*nested* components are not offered (they would need "add a value to
component.location" support).

### VARC export

`fontra.core.varc` now encodes VARC from a TrueType font:

- `convertCompositesToVARC(font)` moves classic composite component offsets
  (and their `gvar` translation deltas) into VARC records +
  `MultiItemVariationStore`, empties the converted `glyf` entries and drops
  their `gvar` data. Static transforms (scale, 2×2 matrices) are preserved.
- `drawVarCompositeGlyph(font, name, pen, location)` expands VARC (including
  the varStore and internal axes) for validation/preview.
- The `export_varc` MCP/CLI tool applies it to a TTF and writes a copy;
  `test-py/test_varc.py` proves the expanded outlines match the original at
  five locations (including an intermediate one) and that the reference
  `MutatorSans-VARC.ttf` expands correctly.

Still out of reach in this checkout: a `compile-varc` workflow output action,
which first needs a source→TTF compiler (the absent ExportManager). The core
above is the piece that action should call after fontmake. Rotation/scale
variations (where `gvar` interpolates the raw matrix but VARC interpolates
decomposed fields) are reported as `skipped`, never converted approximately.

### Next step
Run the editor against the rebuilt bundle to exercise the context menu by
hand, and wire `compile-varc` into the export pipeline when ExportManager is
available.

---

## 13. Editor UI improvements (2026-12-05)

Three UI changes shipped with the rebuilt client bundle:

| Change | Where | What |
|---|---|---|
| Viewport-anchored toolbar | `views-editor/assets/editor.css`, `editor.js` | The editor page is locked to the viewport (`html, body { height: 100%; overflow: hidden }`); the bottom tools toolbar uses a fixed gutter (`bottom: 0.75em`) inside the viewport-bound overlay instead of a stale fraction of its own height, and wraps rather than overflowing narrow windows. |
| Sidebar rail | `views-editor/src/sidebar.js`, `editor.js`, `editor.css` | The tab rail scrolls when crowded (thin scrollbar), uses denser tabs, inserts a divider before the first extension tab (`data-origin="core"/"plugin"`), and scrolls the selected tab into view. |
| Feature Guide | `views-editor/src/featureguide.js`, `feature-guide-data.js`, `featureguide.html`; `webpack.config.cjs`; `fontra-menus.js` | A searchable page (`/featureguide.html`, Help → Feature Guide) listing every feature with summary, how-to, intention, usefulness, UI locations and related entries. A What's New section shows `status: "new"` entries. |

**Convention:** when a feature is added, add an entry to
`feature-guide-data.js` (and bump `FEATURE_GUIDE_VERSION`). This is the
single inventory that keeps new work explained and prevents duplicate
features.

The packaged Windows artefact (`fontra-pak/dist/Fontra-Pak-v2026.12.05.09`)
was built before these UI changes; rebuild it to see them in the desktop app.