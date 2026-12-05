# Fontra MCP

Bridges **Fontra** (the browser-based font editor) to AI agents over
the [Model Context Protocol](https://modelcontextprotocol.io/).
Agents can inspect fonts, glyphs, kerning and axes, run Fontra's geometric
glyph analysis, read the type-design knowledge base — and, when writes are
enabled, *design* fonts: build a glyph, place components, set anchors, add
masters, interpolate and kern.

This is the "your own AI agent over the font" idea, built on Fontra's own
backend layer: the server opens font files *in-process* through
`fontra.backends.getFileSystemBackend` + `FontHandler`, so agents see
exactly the data the editor sees (UFO, `.designspace`, `.fontra`, TTF/OTF,
TTX, WOFF/WOFF2, workflow YAML).

See [`AUDIT.md`](AUDIT.md) for the review of the previous version and what
was fixed.

## What you get

- **MCP server** (stdio) with 51 tools, 7 resources and 3 prompts.
- **CLI** (`fontra-cli`) over the same service layer — same operations,
  JSON on stdout, scriptable.
- **A component workflow planner** that turns a set of starting glyphs
  (`n`, `o`, `H`, `O`, `I`, …) into an ordered, evidence-based build plan.
- **Sandboxed** to one or more root directories (path-traversal guarded).
- **Bounded outputs**: glyph summaries and kerning are capped so responses
  stay small; `get_glyph_full` is opt-in for raw outlines.
- **Gated writes**: off by default, dry-run by default even when on.

## Install

Use the repo venv (where `fontra` is already installed editable):

```bash
venv/Scripts/python.exe -m pip install -e ./fontra-mcp
```

## Register with OpenCode (this repo)

`.opencode/opencode.jsonc` already points at the venv interpreter:

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "mcp": {
    "servers": {
      "fontra": {
        "type": "local",
        "command": [
          "D:/DEVWEB/MINIMAX AGENT/fontra/fontra/venv/Scripts/python.exe",
          "-m", "fontra_mcp.server"
        ],
        "cwd": ".",
        "environment": {
          "FONTRA_MCP_ROOT": ".;D:/DESIGN",
          "FONTRA_MCP_ALLOW_WRITES": "1"
        }
      }
    }
  }
}
```

Then run `opencode mcp list` — it should show `fontra connected`.
Tools appear as `fontra_<tool>` (Code Mode) or as native tools with
`"codemode": false`.

## The component workflow

This is the workflow the server is built around: start from a small set of
foundation glyphs, build them properly, then derive everything else by
re-using their parts.

```
plan_workflow("n,o,H,O,I")
  → 1. o   [primary_foundation]  components: bowl, counter, overshoot
  → 2. n   [primary_foundation]  components: arch, counter, stem
  → 3. H   [capital_foundation]  components: arch, counter, crossbar, stem
  → 4. O   [capital_foundation]  components: bowl, counter, overshoot
  → 5. I   [secondary]           components: ascender, stem, tittle
```

The plan also reports, per glyph, what it is **built from** and what it
**unlocks** (`n → h, m, u, r`), plus the next glyphs to tackle.

The build loop for each glyph:

```
copy_glyph(n → m, codepoints=[...])  # start from the closest relative
add_component(m, n, {...})   # place the reused arch + stem
set_glyph_layer(m, "default", {...})   # adjust the result
set_anchors(m, [...])        # anchor the new junctions
find_glyphs_using(n)         # prove the component is shared
```

`copy_glyph` has no codepoint to inherit for a brand-new glyph, so pass
`codepoints` explicitly when the copy should be encodable — otherwise
the editor draws it as a missing-glyph placeholder. `delete_glyph` cleans
up scratch glyphs.

### The Part Foundry (component-first authoring)

A *part* is a non-exporting glyph named `_part.*`, `_corner.*` or
`_smart.*` (the Glyphs convention). It is drawn once and reused as a
component everywhere, so a shape stays in sync across the family. The
Foundry adds three tools around the existing component machinery:

```
part_library(font)            # read-only: parts, their anchors, their users, orphans
part_health(font)             # read-only: mismatches, missing/cyclic components,
                              #   mixed layers, deep nesting, missing anchors
plan_recipe(font, glyph)      # read-only: DNA parts -> real parts, anchor-snapped
                              #   transforms, ordered steps + a component diff
component_from_selection(font, glyph, [0,2], layer_name=None,
                          part_name="_part.shoulder", kind="part",
                          anchors=[{"name":"connect","x":50,"y":0}])   # dry-run first
align_component(font, glyph, "_part.shoulder", anchor="connect")      # dry-run first
```

`part_health` reports each issue with a severity: **errors** (component
mismatches across masters, missing or cyclic components) set `ok` to false;
**warnings** (mixed path+component layers, deep nesting, unreconciled
variable-component locations, missing connection anchors) are quality or
portability risks; **info** items are DNA-based suggestions.

`component_from_selection` lifts the chosen contours *verbatim* into a new
part glyph and leaves a component in their place, so the glyph renders
identically. With `layer_name=None` it runs on **every** layer that has
those contours, producing a variable "smart part" with the same masters as
the source. Give the part connection anchors with `set_anchors` (or the
`anchors` argument) so later parts snap to it. The part's leading
underscore keeps it out of the exported font.

A typical loop:

```
# draw and extract a part from a foundation glyph
component_from_selection(font, "n", [0], part_name="_part.shoulder",
                         anchors=[{"name":"connect","x":120,"y":0}], dry_run=False)
# build the next glyph by copying + reusing that part
copy_glyph(font, "n", "m", codepoints=[109])
add_component(font, "m", "_part.shoulder", transformation={...})
set_anchors(font, "m", [...])
part_library(font)            # confirm the part is shared, not redrawn
```

See `RESEARCH_2026-12-04-components-for-fonts.md` (root) and
`docs/component-foundry-blueprint.md` for the full design and the
standards background. The editor-side "Component from Selection" command
and part badges are planned (Slice A+B server tools are implemented here;
the client bundle is intentionally left unchanged).

## Usage

```bash
# MCP server over stdio (OpenCode launches this)
venv/Scripts/python.exe -m fontra_mcp.server --root .

# CLI equivalents
fontra-cli --root test-common fonts
fontra-cli --root test-common font open MutatorSans.fontra
fontra-cli --root test-common glyph get MutatorSans.fontra A
fontra-cli --root test-common glyph analyze MutatorSans.fontra A
fontra-cli --root test-common/fonts --compact font parts MutatorSans.fontra
fontra-cli --root test-common/fonts --compact font health MutatorSans.fontra
fontra-cli --root test-common/fonts --compact workflow recipe MutatorSans.fontra A
fontra-cli --root test-common/fonts --compact glyph component-from-selection MutatorSans.fontra A 0 --part-name _part.A --write
fontra-cli --root test-py/data/mutatorsans --compact font export-varc MutatorSans.ttf --destination out.ttf --write
fontra-cli workflow plan n,o,H,O,I
fontra-cli guide dna n
fontra-cli serve          # start the MCP server
```

### Tools

**Fonts** — `list_fonts`, `open_font`, `list_glyphs`, `get_font_info`,
`get_axes`, `get_units_per_em`, `get_glyph_infos`, `get_sources`,
`get_kerning`

**Glyphs** — `get_glyph`, `get_glyph_full`, `find_glyphs_using`,
`get_component_graph`, `analyze_glyph`

**Part Foundry** — `part_library` (read-only list of `_part.*`/`_corner.*`/
`_smart.*` glyphs, their anchors and dependents), `part_health` (read-only
component/part health report), `plan_recipe` (read-only, suggest-only
component plan for one glyph), `component_from_selection` (gated write: lift
selected contours into a new part glyph), `align_component` (gated write:
snap a placed component to an anchor pair), `export_varc` (gated write:
convert composite glyphs to a VARC table and save a TTF copy).

**Writes** (need `FONTRA_MCP_ALLOW_WRITES=1`, dry-run by default) —
`set_glyph`, `set_glyph_layer`, `copy_glyph`, `delete_glyph`,
`add_component`, `remove_component`, `set_anchors`, `decompose_glyph`,
`interpolate_glyph`, `add_source`, `set_kerning`, `component_from_selection`

**Design knowledge** — `get_glyph_tips`, `get_design_phase`,
`get_design_phases`, `get_pro_advice`, `get_optical_corrections`,
`get_common_mistakes`, `get_spacing_principles`, `get_term_definition`,
`get_all_terms`, `get_component_catalog`, `get_all_components`,
`get_components`, `get_suggestions`, `get_info_cards`, `get_cards`,
`get_acceleration_tips`, `get_card_layout`, `get_related_glyphs`

**Workflow** — `plan_workflow`, `get_glyph_dna`

Resources: `fontra://fonts`, `fontra://fonts/{font}/open`,
`fontra://fonts/{font}/glyphs/{glyph_name}`,
`fontra://fonts/{font}/components`, `fontra://fonts/{font}/sources`,
`fontra://guide/glyphs/{glyph_name}/tips`,
`fontra://guide/workflow/{glyphs}`.

Prompts: `design_glyph`, `audit_font`, `component_workflow`.

## Glyph payload format

`get_glyph_full` returns — and `set_glyph` accepts — a `VariableGlyph`:

```json
{
  "name": "n",
  "axes": [],
  "sources": [{ "name": "", "layerName": "default", "location": {} }],
  "layers": {
    "default": {
      "glyph": {
        "path": {
          "contours": [
            { "points": [{ "x": 24, "y": 0 }, { "x": 186, "y": 456, "type": "quad" }],
              "isClosed": true }
          ]
        },
        "xAdvance": 350,
        "components": [],
        "anchors": [],
        "guidelines": []
      }
    }
  },
  "customData": {}
}
```

Outlines use the **unpacked** form (`contours`), which is what Fontra
stores on disk and what a write puts back — a read/write round-trip is
stable. The compact packed form (`coordinates` / `pointTypes` /
`contourInfo`) is also accepted on write, and `get_glyph_full(packed=True)`
returns it.

`set_glyph` has two modes:

* `mode="replace"` (default) replaces the whole glyph. The result reports
  `droppedLayers` when masters were removed.
* `mode="merge"` merges the payload into the existing glyph and keeps the
  other masters.

`set_glyph_layer` writes exactly one layer and never touches the others.
It has two modes of its own:

* `mode="patch"` (default) writes only the fields that are *present* in
  the payload, so a payload with just a `path` keeps the layer's anchors
  and components.
* `mode="replace"` replaces the whole layer.

The result reports `patchedFields` either way.

## Security model

- Writes are gated: the server starts read-only. Set
  `FONTRA_MCP_ALLOW_WRITES=1` in the MCP server environment (or
  `FontService(root, writesAllowed=True)`) to enable the write tools. Even
  when enabled, every write tool defaults to `dry_run=True`, which
  validates and summarizes without writing.
- Filesystem sandbox: every font path must resolve inside one of the
  configured roots (same guard style as the server's
  `staticContentHandler`); `..` escapes and null-byte inputs are rejected.
  `FONTRA_MCP_ROOT` may hold several roots separated by the OS path
  separator (`;` on Windows). Windows paths (`D:\DESIGN\My Font.fontra`)
  work.
- Stdio transport only (local processes); no network listener.

```bash
# MCP server over stdio (OpenCode launches this)
venv/Scripts/python.exe -m fontra_mcp.server --root ".;D:/DESIGN"
```

## CLI

```bash
fontra-cli --root "D:/DESIGN" fonts
fontra-cli --root "D:/DESIGN" font open experiment.fontra
fontra-cli --root "D:/DESIGN" glyph get experiment.fontra n
fontra-cli --root "D:/DESIGN" glyph full experiment.fontra n
fontra-cli --root "D:/DESIGN" glyph set experiment.fontra n --from-file n.json
FONTRA_MCP_ALLOW_WRITES=1 fontra-cli --root "D:/DESIGN" glyph set experiment.fontra n --from-file n.json --write
fontra-cli --root "D:/DESIGN" workflow plan n,o,H,O,I
fontra-cli --root "D:/DESIGN" guide dna n
fontra-cli serve          # start the MCP server
```

## Tests

```bash
$env:PYTHONPATH="fontra-mcp\src"
venv/Scripts/python.exe -m pytest fontra-mcp/tests -q
```
