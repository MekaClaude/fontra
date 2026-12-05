# Research Report — 2026-12-04: Components as a system for building typefaces

**Research question:** What do primary sources say about *using components (reused glyph parts) to build typefaces* — how they are stored, how they vary, how professional tools expose them, and how a font is compiled from them — and what is the gap between that body of knowledge and this Fontra fork's current component support?

Branch `code-review-feedback-42427`, HEAD `94d7e0b0c1a84a17309b4b296f1988d9892fdb5c` (verified with `git rev-parse HEAD`).

**Method:** primary sources only — the OpenType 1.9.1 specification, the W3C/ISO variation specs, the harfbuzz "boring expansion" specs (the active successors to the 2018 variable-components proposal), the Glyphs Handbook, the fontmake/ufo2ft/fontTools documentation, and files in this clone. Read-only: no builds, tests, installs, or edits to existing files. This report and its companion blueprint (`docs/component-foundry-blueprint.md`) are the only files created.

**Status vocabulary (same as the 2026-12-03 report):** **VERIFIED** = read directly from the cited source; **PARTIAL** = exists but incomplete; **ABSENT** = no primary-source evidence in the clone; **STALE** = a claim contradicted by HEAD; **INFERENCE** = reasoned recommendation, not a source claim.

---

## Executive summary (the findings that matter for a component-first workflow)

1. **Components are the oldest and most portable reuse mechanism in OpenType, and the spec is fully explicit about them.** A composite glyph references other glyphs as components, each with an offset (or point-alignment), an optional affine transform (scale / x-y scale / 2×2 matrix), and flags such as `USE_MY_METRICS` and `OVERLAP_COMPOUND`. Nesting is legal but the spec recommends avoiding it for compatibility. [VERIFIED — OpenType 1.9.1 `glyf`]
2. **"Variable components" — a component that itself varies along the font's axes — is real, specified, and now shipping.** The 2018 Black[Foundry] proposal (`VarC`) was superseded by the harfbuzz boring-expansion specs (`glyf` format 1 → `VARC`), and `VARC` is now part of ISO Open Font Format 5, implemented by default in HarfBuzz ≥ 12.0.0 (Sep 2025), FreeType, and fontTools (≥ 4.52, experimental read/write). This is the standards-based version of Glyphs "Smart Components". [VERIFIED — variable-components-spec, glyf1-varComposites, VARC.md, fontTools/FreeType notes]
3. **Glyphs' component system is a catalogue of *patterns*, not a data format:** Smart Components (`_part.`/`_smart.` + property-named anchors + per-property layers), Corner Components (`_corner.` + `origin`/`left`/`right` anchors + alignment modes), Segment Components, and "component tricks" (Q=O+tail, ligature compounds, `#exit`/`#entry` cursive reuse). All of them reduce to "named part glyph + anchors + transform", which the fork's data model can already represent. [VERIFIED — Glyphs Handbook]
4. **The compile pipeline is well defined and already component-aware:** glyphsLib → designspace+UFO, ufo2ft (cu2qu across masters, decompose *mixed* path+component glyphs, `--flatten-components` for nested), feature writers (kern/mark/mkmk/GDEF), then `fontTools.varLib` merge (fvar/STAT/avar, gvar, HVAR/VVAR/MVAR, rvrn). Components are first-class through the whole chain. [VERIFIED — Simon Cozens, fontmake/ufo2ft docs]
5. **The fork already has most of the *mechanics* but none of the *system*.** It has a variable-component-capable data model (`Component.location`), a designspace backend that round-trips `com.black-foundry.variable-components`, an instancer that interpolates per-component locations and raises `InterpolationError` on incompatible configs, a component dependency graph, and MCP write tools (`add_component`, `remove_component`, `decompose_glyph`, `copy_glyph`). What is **ABSENT** is the *part library* layer: no `_part`/`_corner`/smart naming, no property/parameter concept, no "component from selection", no recipe compiler, no drift/health report. [VERIFIED — see §5]
6. **The clever move is to treat the font as a program:** parts are *functions*, the glyph-DNA `builds_from`/`parts_used` records are the *call graph*, the component graph is the *dependency tree*, `add_component`+`set_anchors` is the *compiler*, fontmake/varLib is the *linker*, and `VARC` is the *runtime*. This maps 1:1 onto primitives the fork already ships, so it is an orchestration project, not a new geometry engine. [INFERENCE — see the blueprint]

---

## 1. How components work in the binary (OpenType `glyf`)

A glyph is either **simple** (its own control points) or **composite** (`numberOfContours < 0`, recommended `-1`). A composite is a sequence of **component records**; the parent is the composite, each referenced glyph is a *child*. [VERIFIED — [OpenType 1.9.1 `glyf`](https://learn.microsoft.com/en-us/typography/opentype/spec/glyf)]

Each component record carries:

| Field | Meaning |
|---|---|
| `flags` | component flags (below) |
| `glyphIndex` | the child glyph |
| `argument1`, `argument2` | either an `(x,y)` offset **or** a pair of point numbers for point-alignment |
| optional transform | one of: a single `F2DOT14` scale, an x/y scale pair, or a 2×2 matrix |

Component flags (the ones that matter for a reuse system):

| Mask | Name | Why it matters |
|---|---|---|
| `0x0002` | `ARGS_ARE_XY_VALUES` | offset vs. point-alignment; **must be set on the first component** |
| `0x0004` | `ROUND_XY_TO_GRID` | snap the offset to the pixel grid |
| `0x0008` / `0x0040` / `0x0080` | `WE_HAVE_A_SCALE` / `…_X_AND_Y_SCALE` / `…_TWO_BY_TWO` | **mutually exclusive**; scale is `F2DOT14` (range ≈ −2…+2) |
| `0x0200` | `USE_MY_METRICS` | force the composite's advance/lsb/rsb from one component (e.g. dotless-i for `i`); **undefined for rotated components** |
| `0x0400` | `OVERLAP_COMPOUND` | components may overlap (must be on the first component's flag word) |
| `0x0800` / `0x1000` | `SCALED_` / `UNSCALED_COMPONENT_OFFSET` | whether the offset is scaled by the component transform |

Key constraints a reuse tool must respect:

- **Nesting is a directed acyclic graph** ending in simple glyphs; `maxp.maxComponentDepth` records the depth. The spec notes some PostScript devices mis-render nested composites and recommends flattening for the widest compatibility. [VERIFIED]
- **A child can be positioned by aligning one of its points (or phantom points) to a parent point** — this is the binary form of "snap this part to that anchor". The first component cannot use point alignment (nothing to align to yet). [VERIFIED]
- **In variable fonts, `gvar` can vary the component *offset*, but not the scale/matrix values.** That single fact is the reason the variable-components specs introduce a separate table. [VERIFIED — `glyf` + variable-components-spec rationale]

---

## 2. Variable components: from `VarC` to `VARC`

### 2.1 The 2018 proposal (`variable-components-spec`)

Black[Foundry] (Just van Rossum, Jérémie Hornus) proposed a `VarC` table that lets a component carry **its own designspace location** plus a **transformation** (Rotation, ScaleX/Y, SkewX/Y, TCenterX/Y) and **variations** of both. The insight: a base glyph can have a *local* design space (its own axes, flagged `INTERNAL_AXIS` `0x0002` so users never see them), and each component picks a location in it. This is exactly "one part, many parameterised instances". The document explicitly cites Glyphs **Smart Components** as prior art and CJK radicals as the motivating case. [VERIFIED — [variable-components-spec.md](https://github.com/googlefonts/variable-components-spec/blob/main/variable-components-spec.md)]

It was **superseded in 2023** by the harfbuzz boring-expansion specs. [VERIFIED — header note in the spec]

### 2.2 `glyf` format 1 — Variable Composites

`glyf` format 1 (stored in `head.glyphDataFormat`) adds a new composite type, `VariableComposite`, marked by `numberOfContours == -2`. Each variable-component record stores `numAxes`, `axisIndices[]`, `axisValues[]` (`F2DOT14`), and optional transform fields, with a `RESET_UNSPECIFIED_AXES` bit controlling whether unspecified axes inherit the parent's location or reset to default. [VERIFIED — [glyf1-varComposites.md](https://github.com/harfbuzz/boring-expansion-spec/blob/main/glyf1-varComposites.md)]

### 2.3 `VARC` — the current standard (ISO Open Font Format 5)

`VARC` is the modern, compressed encoding, combinable with `glyf`/`gvar` **or** `CFF2`. It introduces `uint32var`, `CFF2IndexOf`, `TupleValues`, and a `MultiItemVariationStore` (a hybrid of `ItemVariationStore` and `TupleVariationStore`) to store variations of *tuples* (location + transform) efficiently — important for CJK fonts with many axes. A component can even be **conditional** (`HAVE_CONDITION` + a `ConditionList`), so a part can appear only in some masters. [VERIFIED — [VARC.md](https://github.com/harfbuzz/boring-expansion-spec/blob/main/VARC.md)]

**Support status (VERIFIED):**
- **HarfBuzz** — enabled by default since **12.0.0 (Sep 2025)**.
- **FreeType** — implemented (commit "Add VARC (Variable Composites) table support", part of ISO OTF 5).
- **fontTools** — `VARC` table support since **4.52.0 (2024-05-24)**, experimental read/write; `varLib.instancer` can only pin axes *not* referenced by component coordinates / the VARC variation store.
- The spec is aligned with **ISO/IEC 14496-22 (Open Font Format)**; the standard is the authoritative reference.

**Design takeaway:** a "part that varies" is no longer a hack — it is a portable, spec'd construct. But it is still a *boring expansion* (not in the frozen OpenType 1.9.1 core), so a "works in absolutely any app" target should treat `VARC` as an *optimisation*, with flattening to static outlines as the always-safe fallback. This is consistent with the 2026-12-03 report's decision to keep avar2 out of the first increment.

---

## 3. How Glyphs exposes components (the pro reference)

Glyphs is the agreed "pro-grade" reference. Its component system is a set of **naming + anchor conventions** layered over ordinary component glyphs. [VERIFIED — Glyphs Handbook]

### 3.1 Smart Components (`_part.` / `_smart.`)
- A glyph whose name starts with `_part` (or `_smart`) is a *smart glyph*; the leading underscore makes it **non-exporting** by default.
- **Properties** (e.g. `shoulderWidth` with limits `0…100`, `crotchDepth` `-100…0`) are declared in the glyph's info; **layers** are mapped to property-value combinations (Regular = `crotchDepth 0, shoulderWidth 100`; NarrowShoulder = `… 0`; LowCrotch = `-100, 100`).
- **Anchors named exactly like a property** become draggable *smart handles*; `Height`/`Width` properties (capitalised) drive the bounding-box knobs.
- **Automatic alignment only works if *all* parts of the glyph are components** — a single regular path cancels it.
- CJK radicals are treated as smart glyphs too. [VERIFIED — [smart components](https://glyphsapp.com/learn/smart-components)]

### 3.2 Corner Components (`_corner.`)
- A `_corner.*` glyph is a **non-exporting open path** (counter-clockwise) with three anchors: `origin` (the host corner, x=0/y=0 at the baseline/sidebearing), `left`, `right`.
- Placed on a corner node via *Add Corner Component*; **alignment modes** (left arrow / right arrow / double arrow / ×) decide which segment slants into a diagonal stem; the `left`/`right` anchor position controls the amount of optical correction.
- **Scale** is done properly by adding an *intermediate layer* (e.g. 150% width) so the part interpolates instead of distorting.
- Works on **extra nodes** (predicted path intersections), enabling **inktraps without removing overlaps**.
- *Decompose Corner Component* flattens when a part must be customised. [VERIFIED — [corner components](https://glyphsapp.com/learn/reusing-shapes-corner-components)]

### 3.3 Component tricks (the clever patterns)
- **Q = O + `_tail.Q`**, **y = v + `_tail.y`**: base glyph as a component plus a tail part, joined by matching anchors (`qtail`/`_qtail`, `ytail`/`_ytail`). The underscore-prefixed anchor links to the base anchor.
- **Ligature compounds**: build `a.ae` (non-exporting, with `=a` metric key so its LSB is reused and a negative RSB) then `ae = a.ae + e` as components — no anchors needed.
- **Cursive-attachment reuse**: `#exit`/`#entry` anchors (non-letter prefix so no `curs` feature is generated) let you daisy-chain Latin parts exactly like Arabic cursive attachment, inheriting first-part LSB and last-part RSB. [VERIFIED — [component tricks](https://glyphsapp.com/learn/reusing-shapes-component-tricks)]

**Anatomy common to all of them:** `named part glyph (non-exporting) + anchors + transform (+ optional per-property layers)`. Every one of those is representable in the fork's model (§5).

---

## 4. The compile pipeline (how parts become a font)

The open-source chain is well documented and component-aware end to end. [VERIFIED — [Simon Cozens, "What happens when you compile a variable font"](http://simoncozens.github.io/compiling-variable-fonts); fontmake/ufo2ft docs]

1. **glyphsLib** — Glyphs → designspace + UFO (handles brace/bracket layers, axis mapping, anchor propagation).
2. **ufo2ft preprocessing** —
   - cubic → **quadratic** via `cu2qu` **across all masters at once** (so every master gets the same number of split points and the font still interpolates);
   - **mixed path+component glyphs are decomposed** (a TTF glyph cannot be both);
   - `--flatten-components` (recommended) collapses **nested** components to a single level.
3. **ufo2ft table build** + **feature writers** — `KernFeatureWriter` (kern/dist), `MarkFeatureWriter` (mark/mkmk), `GdefFeatureWriter` (GDEF classes) turn implicit anchors/kerning into explicit FEA.
4. **fontTools.varLib merge** — builds `fvar`/`STAT`/`avar`, `gvar`, `HVAR`/`VVAR`/`MVAR`, `cvar`, and an `rvrn` feature from designspace feature substitutions; turns per-master GPOS differences into a `GDEF` variation store.
5. **Post-process** — production glyph names (`uniXXXX`).

**Implication for a component tool:** the *source* format (UFO/designspace) keeps components; the *binary* may keep, flatten, or (with VARC) vary them. A design tool should therefore optimise for a clean, flat, anchor-consistent component graph, and treat flattening as a build-time concern — exactly what the fork's `decompose_glyph` and a future export step can do.

---

## 5. What the fork already has (verified against the clone)

### 5.1 Data model — already variable-component-capable

`src/fontra/core/classes.py`:

```python
@dataclass(kw_only=True)
class Component:
    name: str
    transformation: DecomposedTransform = field(default_factory=DecomposedTransform)
    location: Location = field(default_factory=dict)     # per-component designspace location
    customData: CustomData = field(default_factory=dict)

@dataclass(kw_only=True)
class StaticGlyph:
    path: PackedPath | Path
    components: list[Component]
    xAdvance / yAdvance / verticalOrigin
    anchors: list[Anchor]
    guidelines: list[Guideline]
    backgroundImage
```

`DecomposedTransform` (fontTools) fields: `translateX, translateY, rotation, scaleX, scaleY, skewX, skewY, tCenterX, tCenterY` — **a superset of the `VARC`/variable-component transform fields** (which are exactly Rotation, ScaleX/Y, SkewX/Y, TCenterX/Y + the glyf offset). So the fork's transform model already matches the spec's. [VERIFIED — `classes.py`; `fontTools.misc.transform`]

### 5.2 Backends — variable components round-trip

`src/fontra/backends/designspace.py`:

```python
VARIABLE_COMPONENTS_LIB_KEY = "com.black-foundry.variable-components"
GLYPH_DESIGNSPACE_LIB_KEY = "com.black-foundry.glyph-designspace"
...
for component in staticGlyph.components:
    if component.location or forceVariableComponents:
        varCoDict = {"base": component.name, "location": component.location}
        if component.transformation != DecomposedTransform():
            varCoDict["transformation"] = asdict(component.transformation)
        variableComponents.append(varCoDict)
    else:
        pen.addComponent(component.name, cleanupTransform(component.transformation.toTransform()))
```

So a component with a `location` is written as a **variable component** into the UFO lib, and read back (`opentype.py` `unpackVariableComponent`). The plumbing for "a part that varies" exists. [VERIFIED — `designspace.py:86-87, 2535-2549`; `opentype.py:866-871`]

### 5.3 Instancer — interpolates per-component locations, guards compatibility

`src/fontra/core/instancer.py`:
- `_ensureComponentLocationCompatibility` collects `componentConfigs` (the tuple of component names per layer); if the configs differ across sources it raises `InterpolationError` (or logs) — "components are not interpolatable".
- `_areComponentLocationsCompatible` / `_fixComponentLocation` reconcile per-component axis sets across masters, filling defaults.
- `GlyphInstancer.drawPoints(..., decomposeComponents=False, decomposeVarComponents=True)` — the live text preview already interpolates variable components.

This is the runtime that makes variable parts work in the editor today. [VERIFIED — `instancer.py:162-269, 277-295`]

### 5.4 Dependency graph + "find glyphs that use"

- `src/fontra/core/glyphdependencies.py` — `GlyphDependencies.usedBy` / `.madeOf`, updated on every glyph write.
- `backends/fontra.py:findGlyphsThatUseGlyph`, `backends/designspace.py:findGlyphsThatUseGlyph`, surfaced through `FontHandler` and the editor's *Find Glyphs That Use Glyph*.
- MCP `getComponentGraph(font)` returns, per component, the sorted list of glyphs that use it, plus per-glyph component entries with layer/location/transformation. [VERIFIED — `glyphdependencies.py`; `service.py:549-579`]

### 5.5 MCP write tools — the compiler primitives exist

`fontra-mcp` exposes (gated, dry-run by default): `set_glyph`, `set_glyph_layer`, `copy_glyph`, `delete_glyph`, `add_component`, `remove_component`, `set_anchors`, `decompose_glyph`, `interpolate_glyph`, `add_source`, `set_kerning`; reads include `get_glyph`, `get_glyph_full`, `find_glyphs_using`, `get_component_graph`, `analyze_glyph`; workflow: `plan_workflow`, `get_glyph_dna`; knowledge: `get_component_catalog`, `get_components`, `get_all_components`, `get_glyph_tips`, … [VERIFIED — `fontra-mcp/README.md`, `service.py`]

`addComponent` already: validates the component glyph exists, defaults the layer, builds a `Component` with a `DecomposedTransform` and optional `location`, appends it, and writes through `putGlyph` — i.e. it is the "place a part" instruction. [VERIFIED — `service.py:964-1037`]

### 5.6 Knowledge base — descriptive, not executable

- `src/fontra/client/data/type-design-knowledge.json` → `components` catalog is **prose** (`stem`, `arch`, `bowl`, `counter`, `overshoot`, `diagonal`, `terminal`, `crossbar`, `ascender`, `tittle`, `spine`, `loop`, `ear`, `aperture`, `sidebearing`). It tells you what a stem *is*, not where the stem glyph lives. [VERIFIED]
- `fontra-coach/knowledge/v1/glyph-dna.json` → per glyph `builds_from` / `feeds_into` with a `method` enum (`extend_arch`, `add_ascender`, `bowl_plus_stem`, `truncate_arch`, `extract_stem`, `mirror_horizontal`, `open_right`, `add_crossbar`, …) and `parts_used`. This is a **recipe/call graph**, but nothing executes it. [VERIFIED — `glyph-dna.json`; `schema/glyph-dna.schema.json`]
- `fontra-coach/knowledge/v1/workflow-sequences.json` → staged build order (o+n → reading method → arch family → bowl family → diagonals → capitals → figures) with `completion_criteria` and `unlocks`. [VERIFIED]

### 5.7 What is ABSENT

- No `_part` / `_corner` / `_smart` naming convention or non-exporting-by-default logic. [VERIFIED — grep across `src-js` and `src/fontra` finds no such handling; only a tutorial prose mention of "smart components" in `fontra-tutorials/tours/from-glyphs.js:15`]
- No "Component from Selection" action. [VERIFIED — grep for `componentFromSelection|Component from Selection|createComponent` in `src-js` returns nothing]
- No property/parameter model for parts (the "smart" layer above variable components).
- No recipe compiler that turns `glyph-dna` `builds_from`+`parts_used`+`method` into an actual component stack.
- No part-health / drift report (beyond Commonform's shape-drift engine, which is close but not part-aware).
- No `VARC` / `glyf`-format-1 export path (consistent with the 2026-12-03 decision to defer it).

---

## 6. Gap analysis (target vs. fork)

| Capability a component-first workflow needs | Fork state | Evidence |
|---|---|---|
| Reusable part = a glyph referenced as a component | **PARTIAL** — mechanics yes, conventions no | `Component`, `add_component`; no `_part` convention |
| Part that varies along axes (smart component) | **PARTIAL** — data model + backend + instancer yes; authoring UX no | `Component.location`, `VARIABLE_COMPONENTS_LIB_KEY`, `instancer` |
| Anchor-linked placement (snap part to base anchor) | **PARTIAL** — anchors exist; no auto-alignment | `Anchor`; no align-on-add |
| Corner / segment / brush parts | **ABSENT** | no `_corner`, no segment/brush |
| Part library / catalog of real part glyphs | **ABSENT** (only prose catalog) | `type-design-knowledge.json` `components` |
| Recipe → component stack compiler | **ABSENT** (DNA is descriptive) | `glyph-dna.json` unused by code |
| "Component from selection" | **ABSENT** | grep |
| Dependency graph / find-glyphs-using | **VERIFIED present** | `glyphdependencies.py`, `getComponentGraph` |
| Drift detection between "should-be-identical" parts | **PARTIAL** (Commonform, not part-aware) | `commonform/` |
| Variable-component interpolation in editor | **VERIFIED present** | `instancer.py` |
| Export that keeps / flattens / varies components | **PARTIAL** — `decompose_glyph` yes; fontmake/VARC no | `service.py:decomposeGlyph`; no exporter in checkout |
| Spec-compliant variable-composite binary (`VARC`) | **ABSENT** (deferred) | — |

**Conclusion:** the fork has the *engine* (data model, backend, instancer, dependency graph, write tools) but not the *system* (part conventions, parameter model, recipe compiler, health report). The gap is orchestration and UX, not geometry. [INFERENCE — synthesis of §1–§5]

---

## 7. A menu of clever component techniques (the reusable patterns)

These are the concrete "clever ways" the sources describe, restated as building blocks a tool can offer. [INFERENCE, each grounded in §1–§4]

1. **Anchor-linked parts** — give every part a `connect`/`_connect` (or `qtail`/`_qtail`) anchor pair; the base and the part snap at those anchors, so moving the base keeps the part attached. (Glyphs smart/corner; OpenType point-alignment is the binary analogue.)
2. **One part, many parameters** — a part glyph with per-property layers (or, in the fork, a *variable* part with `location`) covers narrow↔wide, low↔high, etc. Replaces N static parts with 1 variable part.
3. **Corner injection** — `_corner.*` open path + `origin`/`left`/`right` anchors stamped on corner nodes; alignment mode chooses which segment bends; intermediate layers keep serifs from distorting when scaled.
4. **Inktraps on extra nodes** — attach corner parts to *predicted intersections* so traps stay aligned while the crossbar moves, without removing overlaps.
5. **Ligature compounds** — build a non-exporting `a.ae` with a `=a` metric key and a negative RSB, then `ae = a.ae + e`. No anchors; metrics do the joining.
6. **Cursive reuse for Latin** — `#exit`/`#entry` anchors daisy-chain parts and inherit first-LSB / last-RSB, without emitting a `curs` feature.
7. **Base-as-component** — `Q = O + tail`, `y = v + tail`, `ae = a-part + e`, `w = vv`, `thorn = p + stem`. The base glyph *is* a component, so it stays in sync.
8. **Metric keys** — `=`-prefixed metric references so a part inherits LSB/RSB from a canonical glyph.
9. **Flatten at build, not in source** — keep the source as a clean component graph; let ufo2ft `--flatten-components` / `decompose_glyph` produce flat binaries for picky rasterizers.
10. **Variable composites for size** — where VARC is supported, keep parts as variable components in the binary (CJK especially) instead of flattening.

---

## 8. The big idea (summary — full design in the blueprint)

**Treat the font as a program and components as its functions.** Concretely:

- **Parts** = non-exporting glyphs (`_part.*`, `_corner.*`) that are often *variable* (their `location` selects a parameter set).
- **Recipes** = the existing `glyph-dna` `builds_from` + `parts_used` + `method` records, promoted from prose to *executable* instructions.
- **Compiler** = `copy_glyph` (start from the nearest relative) → `add_component` (place each part with a computed transform) → `set_anchors` (wire the junctions) → `set_glyph_layer` (refine).
- **Dependency tree** = `get_component_graph` / `find_glyphs_using` — change a part, every dependent updates; the graph *proves* the sharing.
- **Linker** = fontmake/ufo2ft/varLib (flatten or keep components; emit VARC later).
- **Runtime** = the instancer (already interpolates variable components live) and, in the binary, `VARC`.

The single new artefact is a **Part Foundry**: a library of parameterised parts + a compiler that turns DNA recipes into component stacks + a health report that catches drift. Everything it needs already exists in the fork; the work is wiring and UX. [INFERENCE]

See **`docs/component-foundry-blueprint.md`** for the architecture, tool surface, worked examples, MVP slices, and risks.

---

## 9. Pitfalls a component tool must handle (verified / reported)

| Pitfall | Source |
|---|---|
| Component configs (names) must match across all sources, else `InterpolationError` | `instancer.py:173-183` |
| Per-component axis sets must be reconcilable; defaults are filled, not guessed | `instancer.py:234-269` |
| `gvar` varies component **offset** only, not scale/matrix → use variable components for varying transforms | variable-components-spec rationale; `glyf` |
| `USE_MY_METRICS` is **undefined for rotated** components | `glyf` |
| Scale/matrix are `F2DOT14` (range ≈ −2…+2); larger ranges need `VARC`'s `Scale16`/`F6DOT10` | `glyf`; `VARC.md` |
| Nesting is legal but some PostScript devices mis-render it → flatten for compatibility | `glyf` |
| A TTF glyph cannot mix paths **and** components → ufo2ft decomposes mixed glyphs | Cozens; ufo2ft |
| Nested components should be flattened (`--flatten-components`) for broad support | Cozens; ufo2ft |
| Smart/corner auto-alignment is cancelled by any non-component path | Glyphs smart components |
| `VARC` is a boring expansion (not frozen OT 1.9.1); instancing is limited on VARC axes | VARC.md; fontTools instancer notes |
| `SmartComposeGlyphs` collapses variable glyphs to one `default` layer (2026-12-03 report) | `composition.py:433-461` |

---

## 10. First-increment boundary (INFERENCE, consistent with 2026-12-03)

A component-first increment should be **additive and orchestration-only**, reusing existing primitives:

- **In scope:** part naming + non-exporting convention; "Component from Selection"; anchor-linked add; a *read-only* Part Health / drift report built on `get_component_graph` + Commonform; a *suggest-only* recipe compiler (`plan_workflow` + `glyph-dna` → proposed `add_component` calls, human-accepted); docs.
- **Deferred (explicitly out):** `VARC`/`glyf`-format-1 export, a full smart-component parameter UI, corner/segment/brush authoring UX, any change to the instancer's compatibility rules, generative synthesis.

This keeps the increment inside the fork's "extend, don't rewrite" rule and the 2026-12-03 decision to defer avar2/VARC/hinting.

---

## Sources

**Specifications**
- [OpenType 1.9.1 — `glyf` (simple & composite glyphs, component flags)](https://learn.microsoft.com/en-us/typography/opentype/spec/glyf)
- [Variable Components proposal (Black[Foundry], 2018; superseded 2023)](https://github.com/googlefonts/variable-components-spec/blob/main/variable-components-spec.md)
- [`glyf` format 1 — Variable Composites (boring expansion)](https://github.com/harfbuzz/boring-expansion-spec/blob/main/glyf1-varComposites.md)
- [`VARC` table — Variable Composites (current; ISO OTF 5)](https://github.com/harfbuzz/boring-expansion-spec/blob/main/VARC.md)
- [fontTools `VARC` table docs](https://fonttools.readthedocs.io/en/latest/ttLib/tables/V_A_R_C_.html)
- [FreeType — VARC support commit (ISO OTF 5)](https://gitlab.freedesktop.org/freetype/freetype/-/commit/d939d15557ecd6309d19b6ac18be329adbced45d)

**Glyphs official documentation**
- [Reusing shapes: smart components](https://glyphsapp.com/learn/smart-components)
- [Reusing shapes: corner components](https://glyphsapp.com/learn/reusing-shapes-corner-components)
- [Reusing shapes: component tricks](https://glyphsapp.com/learn/reusing-shapes-component-tricks)

**Toolchain**
- [Simon Cozens — What happens when you compile a variable font](http://simoncozens.github.io/compiling-variable-fonts)
- [fontmake USAGE](https://github.com/googlefonts/fontmake/blob/main/USAGE.md), [ufo2ft](https://github.com/googlefonts/ufo2ft), [glyphsLib](https://github.com/googlefonts/glyphsLib)

**Local clone (primary for fork facts)**
- `src/fontra/core/classes.py` (`Component`, `StaticGlyph`, `Anchor`), `src/fontra/core/instancer.py` (`_ensureComponentLocationCompatibility`, `_areComponentLocationsCompatible`, `_fixComponentLocation`), `src/fontra/core/glyphdependencies.py`, `src/fontra/core/design_guide.py`
- `src/fontra/backends/designspace.py` (`VARIABLE_COMPONENTS_LIB_KEY`, variable-component write), `src/fontra/backends/opentype.py` (`unpackVariableComponent`), `src/fontra/backends/fontra.py` (`findGlyphsThatUseGlyph`)
- `src/fontra/workflow/actions/composition.py` (`smart-compose-glyphs`, `suggest-components`)
- `fontra-mcp/src/fontra_mcp/service.py` (`getComponentGraph`, `addComponent`, `removeComponent`, `decomposeGlyph`), `fontra-mcp/src/fontra_mcp/workflow.py` (`WorkflowPlanner`), `fontra-mcp/README.md`
- `fontra-coach/knowledge/v1/glyph-dna.json`, `workflow-sequences.json`, `schema/glyph-dna.schema.json`
- `src/fontra/client/data/type-design-knowledge.json` (`components` catalog)

**Unavailable / unverified:** the concrete `ExportManager` (injected at runtime; absent from this checkout and `fontra-pak/`), upstream `docs.fontra.xyz` tutorial targets. No claim above depends on those.