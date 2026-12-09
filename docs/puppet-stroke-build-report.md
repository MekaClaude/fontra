# Puppet Stroke for Fontra — Complete Build Report

**Date:** 2026-12-09 · **Branch:** `code-review-feedback-42427` · **Status:** Phase 0 (POC plugin, retired), Phase 1 (core tool), Phase 2 (skeletonise + per-source persistence), Phase 3 (seeded variants + calt) all shipped and verified in the real editor.

Companion document: `docs/puppet-stroke-handwritten-report.md` (the pre-build evaluation/brainstorm).

---

## 1. Executive summary

Fontra now has a **Puppet Stroke** brush sub-tool that authors handwritten letters as an editable *skeleton* — sparse spine dots with per-dot widths — stored inside the font file (`GlyphSource.customData["com.fontra.puppet.v1"]`, which survives UFO round-trips). The glyph outline is derived from the skeleton on every edit and baked as ordinary Fontra/UFO outlines, so exports stay completely standard.

Delivered, in order:

1. **Phase 0 (POC, retired 2026-12-09):** a `localplugin` prototype proving the interaction (click-click bone dots, drag, Alt+drag/wheel width, live rebuild, Bake). Retired once the core tool superseded it; its geometry code was ported, not carried forward.
2. **Phase 1 (core tool):** 5th brush sub-tool with viz layer, panel section, undoable persist+bake transactions, file persistence.
3. **Phase 2:** outline **skeletonisation** (medial axis → spine dots) for pen-drawn glyphs, closed-loop (counter) stroke support.
4. **Phase 3:** **seeded variant generation** (`N.001`, `N.002`, …) + generated **`calt` cycling feature**.

Evidence: 1,287 core JS tests + 229 plugin tests passing; three in-browser end-to-end drives (plugin bake, core bake, skeletonize+variants) with screenshots and point-count/skeleton-storage probes; UFO lib write verified on disk (test data reverted after each drive).

---

## 2. Research findings

### 2.1 The MyScript image

The artwork on myscript.com/fr shows handwritten letterforms as blue ink expanded around **dotted centreline spines** with **ringed control dots** sampled along each stroke. Deconstruction:

- The fill is a *derived* rendering: spine + width profile ⇒ ink. Stroke width swells/thins continuously.
- The dotted chains are the pen-stroke skeleton; the ringed dots are control points where direction/width changed.
- This illustrates MyScript's "interactive ink" product model (their UX page: handwriting must remain *editable down to individual strokes*).

What was **not** borrowed: MyScript's recognition SDK (ink→text ML) and their text-to-handwriting API (cloud-generated monoline SVG per call). Neither produces fonts; Fontra's answer is deterministic, editable, in-file. Only the visual metaphor (dotted spine + bone dots) and the stroke-as-editable-unit model were adopted. No MyScript assets/code/data are used.

Prior art confirming the UX: Adobe Illustrator variable-width profile points (diamond handles on a stroke centreline), Glyphs' brush tool, After Effects Puppet (rejected as the core model — see §3).

### 2.2 Fontra audit (starting point)

- `brush-engine.js` already implemented the hard half: broad-nib width model, centreline→width-profile→outline pipeline, curvature clamping, cubic fitting, adaptive live preview. A dotted pink centreline was already drawn during strokes.
- **The gap:** at commit, centreline + widths were discarded; only the baked contour survived. Post-commit width edits meant manually pushing two outline edges in opposite directions.
- Brush commit appended the *identical* contour to every master layer (no per-master variation).
- Data model offered homes for a skeleton: `Layer.customData` (JS exists), `PackedPath.pointAttributes`, and — decisively — **`GlyphSource.customData`**, which the designspace backend stores per-layer in the UFO glyph lib (`xyz.fontra.glyph.source.customData`). `Layer.customData` is *not* written to UFO by the backend (verified in `backends/designspace.py` write path). This drove the persistence design.
- OpenType machinery needed no new tech: full `.fea` text is first-class, compiled via fontTools feaLib; `rclt`/`rvrn` conditional substitutions exist; HarfBuzz shaping is in-client.
- Extension precedents: brush sub-tool container (`BrushToolAdvanced`), visualization layers, `editGlyphAndRecordChanges` transactions, `Backend.unionPath`, and localplugins (sketch-layer overlay pattern; fontra-umarks path-class trick for plugin-side baking).

### 2.3 Repo sync & build pipeline findings (adjacent, fixed en route)

- Synced `main` (28 upstream commits) into the feature branch; resolved 2 keep-both conflicts; verified fork customizations (localplugins entry point, figma-theme, senderInfo) survived.
- Windows artefact **v2026.12.09.14** built and verified (`test-export.py` 7/7).
- macOS build saga — three independent failures, all fixed in `fontra-pak`:
  1. Workflow stamped version tuple with `:02d` → `(2026, 12, 09, 14)` is a Python `SyntaxError`. Fixed to plain ints; added a fail-fast "verify stamped version" step.
  2. GitHub's macOS **arm64** runner pool intermittently assigns runners that never come online → jobs cancelled after ~15 min with zero steps (known incident, `actions/runner#4833`). Workaround: `macos-15-intel`; the universal-wheel script was already written for x86 runners.
  3. DMG image hardcoded at 300 MB; the universal2 app is 235.9 MB + overhead → `hdiutil` failure. Build now sizes the image from the app tree and surfaces `hdiutil` errors.
- **404 on launch (fontoverview.html):** the wheel hook regenerates the client on the runner; the fork workflow now copies the *committed* client bundle into the app and asserts entry pages exist.
- **"App is damaged":** that post-build copy invalidated PyInstaller's bundle signature. Workflow now re-signs (`codesign --force --deep --sign -`) and verifies; release notes document right-click→Open / `xattr -cr`.
- Version-control provenance is now recorded inside the app (`FONTRA_BUILD_INFO.txt`: version, `fontra_ref`, both commit SHAs, build time).
- Final macOS artefact: release **v2026.12.09.17**.

---

## 3. Design decisions

| Decision | Choice | Why / trade-off |
|---|---|---|
| Deformation model | **Parametric stroke rebuild** (spine+width ⇒ outline) | Width is a real number; reversible; interpolates across masters by construction. Mesh-warp (AE Puppet) was rejected: fuzzy widths, degrading outlines, broken interpolation. |
| Persistence home | `GlyphSource.customData["com.fontra.puppet.v1"]` | Only per-layer store that survives UFO round-trips (backend lib entry). Verified on disk. |
| Bake semantics | Every persist rebuilds + replaces the editing layers' paths, skeleton + outline in **one undo transaction** | Skeleton is truth, outline is its shadow; no stale divergence. Mid-build guard: a skeleton with zero fittable contours stores the skeleton but keeps the existing outline (see §5.5). |
| Spine interpolation | **Centripetal Catmull-Rom** (Barry–Goldman) | Uniform CR overshoots at corners (measured: spine bulging ~50u outside an L). Centripetal cannot cusp/loop. |
| Width interpolation | Smoothstep between dots | Monotone: profile can never ring past neighbouring dot widths. |
| Outline clamp | Windowed minimum circumradius (triples at i−1..i+1, stride 2, factor 0.7) | Sparse-dot splines peak in curvature *between* samples at corner dots; a single-triple estimate misses it and the inner edge loops. |
| Contour fitting | Reuse `BrushEngine.fitOutlineToContour` | Puppet contours get the same corner-aware cubic quality as brush strokes; polygon fallback retained. |
| Skeletonisation thinning | **Distance-ordered simple-point thinning** | Zhang–Suen (implemented twice, textbook-faithful) eroded diagonal branches on even shapes (proved on a 12×12 square: collapses to 1px). Simple-point deletion in distance order preserves topology *and* endpoints by construction. |
| Closed counters | `closed:true` strokes → outer+inner rings, opposite winding | `o`/`a` loops skeletonize as one closed stroke instead of fragments; corner-junction splitting repaired by cycle merge + self-loop detection. |
| Variants | Seeded jitter (mulberry32) over the base skeleton | Deterministic and reproducible (re-running regenerates in place); no ML, fully editable afterwards. |
| `calt` cycling | One chained-context lookup per base glyph: after any variant, advance to the next | First occurrence stays the base form; steady-state cycles variants so nothing repeats back-to-back. Generated between markers; regeneration is idempotent. |

---

## 4. Architecture & file map

| Piece | File |
|---|---|
| Core geometry + skeletonisation + jitter/calt | `src-js/fontra-core/src/puppet-stroke.js` |
| Settingsords (mode, bounds, defaults) | `src-js/fontra-core/src/brush-settings.js` (`BRUSH_MODES.PUPPET`, `puppetWidth`) |
| Tool (drag FSM, persist+bake, skeletonize/variants actions, viz draw) | `src-js/views-editor/src/edit-tools-puppet.js` |
| Registration as brush sub-tool | `src-js/views-editor/src/edit-tools-brush-advanced.js` |
| Panel (Puppet mode, dot-width slider, Skeletonize / Variants+calt buttons) | `src-js/views-editor/src/panel-brush.js` |
| Tool icon | `src-js/fontra-core/assets/images/brush-puppet.svg` |
| Localization (EN; other locales fall back to EN, matching existing brush keys) | `src-js/fontra-core/assets/lang/en.js` |
| Tests | `src-js/fontra-core/tests/test-puppet-stroke.js` |
| (Retired) POC plugin | was `src/fontra/localplugins/puppet-stroke/` — deleted 2026-12-09 |
| Client bundle | `src/fontra/client/` (regenerated via `npm run bundle`, committed with sources) |

**Interaction model:** click empty canvas adds a spine dot to the active stroke; click on the spine inserts a dot at the profile width; drag a bone dot to move it; Alt/Shift+drag changes its width; Delete removes the selected dot; `[`/`]` adjust selected/default width; Escape cancels a drag without persisting. Panel buttons: *Skeletonize outline* and *Variants + calt*.

**Data flow:** working copy in the tool ↔ `GlyphSource.customData` per editing source; outline rebuilt from the skeleton at every persist; viz layer (`fontra.puppet.skeleton`) draws working or stored skeletons per glyph.

---

## 5. Challenges encountered (symptom → root cause → fix)

1. **Plugin illegal-constructor error.** `new PanelClass()` threw *Illegal constructor*. Root cause: browsers only allow `new` on registered custom elements. Fix: `customElements.define(...)` at panel-module bottom (the pattern every localplugin uses).
2. **Stale module cache masquerading as a code bug.** After the define fix, the plugin still failed in my test browser: the pre-fix module was HTTP-cached under the plain URL. Diagnosed by importing with a `?fresh=` query (worked immediately). Lesson recorded: verify serving with a cache-busted fetch before doubting code.
3. **Synthetic canvas events don't reach core tools.** Dispatched `PointerEvent`s never started `handleDrag`. Workaround for verification: drive `tool.handleDrag(fakeStream, fakeEvent)` directly — same code path (hit-testing, preview, persist), bypassing only the DOM dispatcher. Coordinate conversion was separately proved exact.
4. **Glyph-change listener raced its own persist.** Reloading the working copy on every glyph-change event resurrected the pre-edit skeleton mid-sequence. Fix: reload only when the editing glyph *name* actually changed.
5. **Mid-build persist wiped the outline.** Baking a one-dot skeleton produced zero contours and replaced the path with emptiness. Fix: store skeleton always; replace path only when contours exist or the skeleton is truly empty.
6. **`this.fontController` undefined on the tool.** Masked in Phase 1 by a try/catch in `_ensureWorking`; surfaced when skeletonize used it unguarded. Fix: set it in the constructor (CurveTrajectory pattern).
7. **Zhang–Suen erosion.** Textbook implementation (verified with a second, independent implementation) collapses even-sized shapes to a point by eating diagonal arms. Replaced with distance-ordered simple-point thinning.
8. **DT-ridge NMS killed plateaus.** "Local maximum" criteria delete along-ridge neighbours that share the same distance — only 1px survived on a bar. Superseded by the simple-point approach (7).
9. **Closed-loop classification.** Corner pixels get degree 3 from diagonal adjacency, splitting an `o` loop into per-side branches. Fixed by merging pure cycles and marking self-loop branches (start=end junction) closed.
10. **Overshoot from uniform Catmull-Rom.** Spine bulged ~50u outside an L corner. Fixed with centripetal parametrization (also what editors use).
11. **macOS artefact pipeline** — see §2.3 (version-tuple SyntaxError, arm64 runner incident, DMG size, client-bundle 404, signature invalidation). All fixed in `fontra-pak`; final artefact v2026.12.09.17.

---

## 6. Verification evidence

- **Unit tests:** 1,287 core (mocha) incl. 15 puppet tests — geometry simplicity at L/arch/hairpin bends, monotone widths, contour fitting, customData round-trip, skeletonise bar/L/donut, closed-contour winding, jitter determinism/bounds, calt builder/upsert idempotence. 229 plugin tests (POC plugin's 11 retired with it).
- **Browser drive 1 (plugin POC):** dots placed on `N`; Bake grew the glyph 12 → 75 points across 4 layers; UFO write-through observed.
- **Browser drive 2 (core tool):** 4 synthetic drags → outline rebuilt 12 → 81 points; skeleton present in the editing source's customData; screenshot shows spine/bone-dots/width-ticks over the baked arch. Bugs 5.4/5.5 above were found and fixed by this drive.
- **Browser drive 3 (Phase 2+3):** Skeletonize on `N` → 5 strokes / 52 dots stored; Variants → `N.001`/`N.002` created and features contain the cycling lookup (`sub N [N N.001 N.002]' by N.001;` …). UFO lib key `com.fontra.puppet.v1` confirmed on disk.
- All test-font mutations from drives were reverted (`git checkout` + clean of generated glyph files); the dev server was stopped afterwards.

---

## 7. Current limitations (honest list)

1. **One skeleton shape shared by all editing layers** in a session; per-master divergence happens only implicitly (edit at different designspace locations). No ghost/overlay of other masters' skeletons.
2. **Bake topology is not locked across masters.** Contours are cubic-fitted per layer; point counts *can* diverge, so variable interpolation compatibility is best-effort, not guaranteed. (Fix path in §8.1.)
3. **Skeletonise quality:** derived dots are denser than hand-placed ones (pixel staircase survives simplification at ε=6); convex corners produce medial-axis diagonal branches that need pruning/manual cleanup; stroke *order/grouping* of joined cursive forms is unrecoverable from outlines — skeleton-first authoring remains the intended path.
4. **Closed-loop seams:** closed strokes bake as two rings (good), but skeletonised loops may still need dot corrections at corners.
5. **Variants inherit the base glyph's advance and anchors** — no re-spacing, no kerning for variants yet; `calt` keeps the first occurrence as the base form.
6. **Interaction gaps vs. the plugin:** no wheel-over-dot width (plugin-only), no perpendicular width handles, no multi-select/lasso of dots, no numeric width field for the selected dot.
7. **No brush→puppet bridge:** drawing with the calligraphic brush still discards its centreline at commit instead of creating a puppet stroke.
8. **Localization:** EN only for new keys (consistent with existing brush keys; FR users see English labels).

---

## 8. Improvements & roadmap

### P1 — next, highest value
1. **Topology-locked bake** for variable fonts: generate contours with a fixed parameterization (fixed sample count per dot-segment, corner anchors pinned at dots) so every master gets identical point structure. Verify by instantiating at axis extremes (eval row exists in the original report §9.6).
2. **Skeleton dot reduction:** a "Simplify skeleton" action (decimate dots to tolerance, preserving widths by resampling) — directly addresses limitation 3 and shrinks baked point counts (600-point variants from dense skeletons).
3. **Brush→skeleton import:** when a brush stroke commits, also create/append a puppet stroke from its centreline + computed widths. This is the single biggest workflow unlock: draw naturally, then puppeteer.

### P2 — depth
4. Per-master working copies in one session + ghost display of neighbouring masters' spines.
5. Perpendicular width handles (Illustrator-style) and wheel-over-dot width; multi-select dots (shift-click/lasso) with group move/width.
6. Variant finishing: advance from jittered bounds, group kerning for variants, `init`/`medial`/`final` joining forms for cursive faces, `ss01`–`ss03` style sets, `salt` swashes.
7. Prune tuning for skeletonise: prune threshold relative to local stem width (distance at junction) rather than a fixed glyph-unit length.
8. Numeric selected-dot width field + keyboard nudging of dots (arrow keys), for accessibility.

### P3 — polish
9. FR (and other) localization for the new keys.
10. User documentation page (workflow with screenshots) in the tutorials plugin.
11. Performance pass for very large glyphs (preview rebuild budgeting already follows the brush adaptive-cap pattern; bake of 600-point variants suggests dot reduction first).

---

## 9. How to use it (quick reference)

1. Open a glyph for editing; select the **Puppet** mode in the Brush panel (brush flyout → Puppet Stroke).
2. Click the canvas to place spine dots; drag dots to move; Alt+drag a dot (or `[`/`]`) for width; Delete removes the selected dot. The outline rebuilds on mouse release — one undo step per gesture.
3. **Skeletonize outline** derives a starter skeleton from an existing pen-drawn glyph.
4. **Variants + calt** generates seeded variants (`x.001`…) and upserts the cycling `calt` feature into the font's OpenType code.
5. Skeletons persist in the font file (`GlyphSource.customData` → UFO lib), so reopening the project keeps letters puppeteable.

**Tests:** `npm test` (core mocha + plugin node tests). **Bundle after JS changes:** `npm run bundle`, commit `src/fontra/client/` with sources.
