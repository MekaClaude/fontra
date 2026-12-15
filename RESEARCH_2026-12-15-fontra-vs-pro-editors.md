# Fontra fork vs FontLab, Glyphs and RoboFont: what to build next

Dec 15, 2026 · @Cimef

The fork already beats all three on collaboration, variable components, cross-axis mapping and guided learning. It falls short in five areas that a pro uses every hour: scripting, linked metrics, a kerning manager, outline and compatibility checks, and automatic OpenType features. Building those five first closes most of the gap.

## Where the fork already leads

These are worth protecting and marketing, because none of the three pro editors has them all.

- **Runs everywhere and in real time.** Fontra is a web app with a local or remote server, so it runs on macOS, Windows, Linux and in a browser, with live sync across windows. Glyphs and RoboFont are Mac-only; FontLab is Mac and Windows but single-user.
- **Variable components and avar-2 cross-axis mapping** are first-class. Glyphs has smart components, and FontLab 8.4 added visual variable components, but neither edits avar-2 mappings.
- **A built-in learning path.** Type Design School, Fontra Coach, the tutorials (including "coming from Glyphs" and "coming from RoboFont" tours) and the new Guided Studio. No pro editor teaches type design inside the app.
- **An agent API.** `fontra-mcp` already exposes about 60 read and gated write tools (open, analyze, audit, compose, kerning, interpolation) that an AI assistant can drive.
- **Shape-analysis tools the others need plug-ins for:** Common Form (find drifted repeated shapes), Speedpunk-style curvature, curve trajectory and ideal-curve kink checks, Triangle Guardian, Puppet Stroke and the brush tool.
- **A scripted build with a QA gate.** The `fontra-workflow` pipeline runs automation filters, builds with fontmake, and stops on Font Bakery failures. Glyphs and FontLab export without any release check.

## Feature comparison

The fork column comes from reading the local checkout at commit `4e03ed10b`. The others come from each vendor's current release notes: Glyphs 4.1 (August 2026), FontLab 8.4.2 and RoboFont 4.6 (February 2026). Rows are sorted by how big the gap is.

| Area | This fork | Glyphs 4 | FontLab 8 | RoboFont 4.6 | Gap |
| --- | --- | --- | --- | --- | --- |
| Scripting inside the app | None. Python only through the workflow CLI and the MCP server | Scripting window with debugger, breakpoints, Ruff and Pyright, auto-saved macros | Python 3, TypeRig library, batch "action sets" | Scripting is the core: fontParts, Scripting Window, Subscriber and Merz APIs | Large |
| Linked metrics | Interactive and numeric sidebearings; no links between glyphs | Metrics keys (`=n`, `=\|o`, `=H+10`) with auto-update | Metrics expressions, auto-space | Extensions | Large |
| Kerning management | In-canvas kerning tool; group names edited per glyph in Selection Info | Kerning window, exceptions, "Compress" pairs into groups, contextual kerning | Classes panel, exceptions, auto-kern, kerning audit for clashes, Match Kerning across masters | MetricsMachine extension | Large |
| Outline checks and fixes | Kink and curvature checks, Triangle Guardian; no add-extremes, no path-direction fix, no batch audit | Add Extremes, Correct Path Direction, Force Extremes, duplicate-segment marker | FontAudit: finds outline problems and fixes them in batch across masters | Glyph check extensions | Large |
| Interpolation compatibility | Error raised when instancing fails; no view of what does not match | Master compatibility view | Match tools | Prepolator extension | Large |
| Automatic OpenType features | Hand-written feature code; kern and mark generated at build | Generates liga, smcp, c2sc, onum, tnum, frac, ss01, case, locl and more from glyph-name suffixes | Auto features from names | Hand-written | Large |
| Proofing | Text entry and reference-font panel | New Text Preview window with tracking, feature toggles, VF sliders | Preview panel with kerning, underline | Space Center | Medium |
| Batch operations on many glyphs | Copy, paste, delete in the overview; cell view only | Filters on any glyph selection, list view | Batch actions, list view | Batch scripts | Medium |
| Parametric shape tools | Brush, Puppet Stroke; no corner or cap components, no round-corner filter | Corner, cap and segment components; open-path strokes with pen points; Round Corner filter | Smart corners, Power Brush, Skin filter, serif reuse | Extensions | Medium |
| Slanting and italics | Italic angle setting only | Slanter filter (geometric slant, "Cursivy", stem correction) | Slant with corrections | Extensions | Medium |
| Auto-spacing and auto-kerning | Cadence applies a spacing table; its README says it is not an optimiser | No built-in auto-kern | One-click auto-space and auto-kern | Extensions | Medium |
| Hinting | None | TT Instructor, autohint, PS hints | Visual TrueType hinting, autohint, ClearType preview | Via ttfautohint extension | Medium |
| Color fonts | None | COLR/CPAL, SVG, sbix | COLRv0/v1, OpenType-SVG, CBDT, sbix | Extensions | Medium |
| Variable-font export options | fontmake TrueType VF, statics, QA gate | CFF2 VF (new in 4), particles naming, better STAT | VF TT and PS, static-to-variable | Batch extension | Small |
| Plug-in manager | 7 local plug-ins loaded from disk; no install or toggle UI | Plugin Manager, install without restart | Limited | Mechanic, enable/disable (new in 4.6) | Small |
| Autotrace from scans | Background image and Sketch Layer only | Plug-ins | Built-in autotrace, PDF/EPS/SVG import | Extensions | Small |
| Non-linear interpolation | Not built (on the roadmap) | HOI tools refined in 4.1 | Intermediate masters | Extensions | Small |
| Live interpolation, sources, local axes | Yes | Yes | Yes | Through extensions | None |
| Multi-user, cross-platform | Yes | No | No | No | Fork leads |

## Prioritized roadmap

Order is by how often a working designer hits the gap, then by effort. Effort: S is days, M is one to three weeks, L is a month or more for one developer. Each item names where it fits in the existing code so it builds on what is there.

### Tier 1: the daily-work gaps

1. **Scripting panel (M).** An editor panel with a Python console that runs on the server against the open font, plus a small fontParts-style wrapper (`font`, `glyph`, `layer`, `contour`). Reuse the `FontHandler` service that `fontra-mcp` already wraps, and record edits through the normal change system so undo works. Add a JS console for in-browser macros. Both are open items on Fontra's own roadmap.
2. **Metrics keys (M).** Let a sidebearing or width be a formula such as `=n`, `=|o` (mirror of o) or `=H+10`. Store it in the glyph's custom data, show it in Selection Info, and add "Update metrics" for one glyph, the selection and the whole font. Cadence can then space only the key glyphs and let the keys carry the rest.
3. **Kerning manager (M).** A font-level panel listing pairs and groups, with filters, exceptions shown as such, delete, and "compress" (turn glyph pairs into group pairs). Add a group editor where glyphs are dragged between groups. `kerning-controller.js` already has `editGroupSide1/2` and pair lookups.
4. **Outline checker with fixes (M).** A visualization layer marking missing extremes, wrong contour direction, tiny segments, near-miss alignments and open contours, like Glyphs' path markers and FontLab's FontAudit. Add the fixes as actions: Add Extremes, Correct Path Direction, Remove Tiny Segments. Run the same checks in the QA gate and show a badge per glyph in the overview.
5. **Interpolation compatibility view (M).** For each glyph, compare point count, contour order, start points and component setup across sources. Badge broken glyphs in the overview, highlight the mismatch in the editor, and offer "Match start points" and "Match contour order". `instancer.py` already detects the error; this makes it visible before export.

### Tier 2: features that save hours per family

6. **Automatic OpenType features (M).** Generate liga, dlig, smcp, c2sc, onum, lnum, tnum, pnum, frac, numr, dnom, sups, subs, ordn, case, salt and ss01 to ss20 from glyph-name suffixes (`.sc`, `.osf`, `.tf`, `f_i`, `.ss01`), the way Glyphs does. Add it as a workflow filter and a "Generate" button in the feature-code panel, keeping hand-written code above an `# Automatic Code` marker. Nothing like this exists in the fork today.
7. **Proofing view (S to M).** Waterfall, spacing strings (`HOHOH`, `nonon`), kerning strings built from groups, adhesion text, variable-font sliders, feature toggles and print to PDF. Glyphs 4's new Text Preview window is the model.
8. **Batch operations and a list view in the overview (M).** Apply transformations, remove overlap, decompose, add extremes, update metrics or set export flags on the selected glyphs. A list view with Unicode, category, widths and compatibility status is also on Fontra's roadmap.
9. **Corner and cap components plus a Round Corner filter (L).** Build on variable components and anchors: a corner glyph is placed on a node and follows its angle; a round-corner filter runs at export. These are the parametric tools Glyphs and FontLab users miss most.
10. **Spacing and kerning assist (L).** Turn Cadence into an optimiser using the area method that HT Letterspacer uses, then add a kerning audit that finds clashes and over-tight pairs across masters. Keep every result as a proposal the designer accepts, as Cadence does now.

### Tier 3: completeness for release

11. **Slanter (M).** Make an oblique from upright sources with stem-thickness correction, like Glyphs 4's new filter. Uses the transformation code that already exists.
12. **Autohinting in the workflow (S).** A `ttfautohint` step for static TTFs and `otfautohint` for CFF. Skip manual hinting.
13. **CFF2 variable export (S).** Pass fontmake's `variable-cff2` output option from the export step.
14. **Color fonts (L).** Color layers and a palette panel, exported as COLRv0/v1 through ufo2ft's color-layer support.
15. **Plug-in manager (M).** Install plug-ins from a URL or a curated list, and enable or disable them without deleting, like Mechanic.
16. **Review comments (M).** Pinned notes on glyphs and points, built on Fontra's server. This is on Fontra's roadmap and none of the three pro editors has it, so it widens the lead in collaboration.
17. **Autotrace and non-linear interpolation (L).** Lower priority: autotrace of a background image (potrace in WebAssembly), and built-in non-linear interpolation.

## What not to chase

- **Manual TrueType hinting.** FontLab's visual hinting took decades; modern screens and the web need autohinting at most.
- **Legacy formats:** Type 1, EOT, and Mac suitcases. FontLab keeps them for old clients only.
- **Bitmap color formats** (sbix, CBDT) before COLR. They are large and mostly for emoji.
- **Copying Glyphs' file model.** The fork's designspace and UFO base is what RoboFont users rely on; reading and writing `.glyphs` through fontra-glyphs is enough.
- **Direct editing of compiled TTF/OTF.** Fontra's own roadmap rules this out, and the export step is already the right place.

## Sources

- [Glyphs 4 announcement](https://glyphsapp.com/news/glyphs-4-create-love-the-process)
- [Glyphs 4.1 release notes](https://updates.glyphsapp.com/Glyphs4.1-4100.html)
- [Glyphs 3.4 release notes](https://glyphsapp.com/news/glyphs-3-4-released)
- [FontLab 8 release notes index](https://help.fontlab.com/fontlab/8/whats-new/release-notes)
- [FontLab 8.4.0 release notes](https://help.fontlab.com/fontlab/8/whats-new/release-notes/8.4.0.8858)
- [FontLab 8.4.2 release notes](https://help.fontlab.com/fontlab/8/whats-new/release-notes/8.4.2.8950)
- [FontLab 8 feature overview (Toolfarm)](https://www.toolfarm.com/?p=21355)
- [RoboFont 4.6 announcement](https://www.robofont.com/announcements/RoboFont-4.6/)
- [Fontra roadmap (fontra/fontra README)](https://github.com/fontra/fontra)
- Local checkout of the fork in `FONTRA` (branch `code-review-feedback-42427`), including `RESEARCH_2026-12-03-pro-grade-fontra.md` and `IMPROVEMENT_REPORT_2026-12-15.md`

Glyphs and RoboFont features that come from long-standing core behaviour (metrics keys, corner components, Space Center, fontParts) are from their handbooks and general knowledge, not from the release notes above.

Online version: https://claude.ai/artifact/7BWvxM4bcqxn1hUhCZ7ETi
