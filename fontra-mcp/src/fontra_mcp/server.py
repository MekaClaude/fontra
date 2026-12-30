"""Fontra MCP server (stdio transport).

Exposes Fontra's backend layer to MCP clients (OpenCode, Claude Code,
Cursor, ...). The server runs over stdio; OpenCode launches it with
`type: local` in `.opencode/opencode.jsonc`.

Reads always work. Writes are gated: the server only exposes the write
tools when it was started with `FONTRA_MCP_ALLOW_WRITES=1`, and even then
every write tool defaults to `dry_run=True`.

The server is built around a *component workflow*: start from a small set
of foundation glyphs (o, n, H, O, ...), build them properly, then derive
the rest of the family by re-using their components.
"""

from __future__ import annotations

import argparse
import json
import os
import pathlib
import sys
from collections.abc import Callable
from typing import TextIO

import anyio
from mcp.server.fastmcp import FastMCP, Image
from mcp.server.stdio import stdio_server
from mcp.types import ToolAnnotations

from .access import Access, loadAccess
from .base import FontServiceError
from .service import FontService
from .workflow import DEFAULT_START_GLYPHS, WorkflowPlanner

INSTRUCTIONS = """
You are connected to a Fontra font project through the Fontra MCP server.

Tools are read-only unless the person allows writing: in Fontra Pak under
the menu item AI Agents, or with FONTRA_MCP_ALLOW_WRITES=1 for a server that
they start themselves. Then the write tools (set_glyph, add_component,
set_anchors, copy_glyph, decompose_glyph, interpolate_glyph, add_source,
set_kerning, component_from_selection, align_component) are also
available. Every write tool defaults to dry_run=True: call it with dry_run=True first to preview the payload,
then dry_run=False to write.

Look at what you draw
- draw_glyphs returns a picture. After each change, draw the glyph in all
  masters next to letters the font already has, look for faults (parts that
  stick out, clogged counters, uneven weight or accents, tight or loose
  spacing), and correct them. Use points=True to see where the points are.
  Never report a shape as good without having looked at it.
- "problems" in a result means something is wrong. Solve it before going on.

Accents, spacing and kerning (all masters in one call)
- build_glyph — a letter with its accents, e.g. base "E", marks ["acute"].
- get_spacing / set_spacing — the sides of glyphs, accents included.
- set_kerning — also adds glyphs to groups; the value null removes a pair.

Working together
- The person can have the font open in the app. What they change there is
  kept: if a write is refused because the glyph changed, read it again.
- list_changes / undo_changes — every write can be undone.

Part Foundry (component-first design)
- A *part* is a non-exporting glyph named `_part.*`, `_corner.*` or
  `_smart.*`. It is reused as a component so a shape is drawn once and
  stays in sync everywhere.
- part_library — read-only list of the font's parts, their connection
  anchors, which glyphs use them, and orphan parts nobody uses.
- part_health — read-only health report: orphan parts, component
  mismatches across masters, mixed path+component layers, missing or
  cyclic components, deep nesting, missing connection anchors.
- plan_recipe — suggest-only component plan for one glyph: DNA parts
  matched to real part glyphs, anchor-snapped transforms, and a diff
  against the glyph's current components. Never writes.
- align_component — snap a placed component to a matching anchor pair
  (gated write, dry_run first). Keeps rotation/scale/skew.
- component_from_selection — draw a shape in a foundation glyph, select
  its contours, and lift them into a new part (dry_run=True first). Run
  on all layers to get a variable "smart part". Add connection anchors
  with set_anchors so later parts snap to it.
- Then build derived glyphs with copy_glyph + add_component + set_anchors,
  and verify sharing with get_component_graph / part_library.

Component workflow (recommended order)
1. plan_workflow — given a starting set (e.g. "n,o,H,O,I"), get the ordered
   build plan: which glyph first, which components each one needs, and
   what it unlocks.
2. list_fonts / open_font — find and open the font project.
3. get_glyph_dna — the DNA of one glyph: its role, the components it is
   built from, the glyphs it feeds.
4. get_glyph_tips, get_optical_corrections, get_common_mistakes,
   get_pro_advice — the fontra-coach knowledge base.
5. set_glyph — write the foundation glyph (structured VariableGlyph JSON,
   the same shape get_glyph_full returns). Use mode="merge" to update a
   single master without dropping the others, or set_glyph_layer to edit
   exactly one layer.
6. Build the next glyph from the previous one: copy_glyph, then
   add_component to place a reused part, then set_anchors so the parts
   line up.
7. find_glyphs_using / get_component_graph — verify components are
   really shared.
8. analyze_glyph — check stems, overshoot and bowls.
9. get_kerning / set_kerning — spacing pairs.

Font IDs: pass the absolute path or the root-relative id returned by
list_fonts / open_font. Outputs are intentionally compact; use
get_glyph_full only when you truly need every contour point.
"""


def buildServer(service: FontService) -> FastMCP:
    mcp = FastMCP("fontra", instructions=INSTRUCTIONS)
    planner = WorkflowPlanner()

    # AI clients use these hints to decide when to ask the person. A write can
    # be undone, a deletion too, but they may want to hear about that first.
    readTool = mcp.tool(annotations=ToolAnnotations(readOnlyHint=True))
    writeTool = mcp.tool(
        annotations=ToolAnnotations(readOnlyHint=False, destructiveHint=False)
    )
    destroyTool = mcp.tool(
        annotations=ToolAnnotations(readOnlyHint=False, destructiveHint=True)
    )

    # ------------------------------------------------------------------
    # Fonts
    # ------------------------------------------------------------------

    @readTool
    def list_fonts(subdir: str | None = None) -> dict:
        """List font projects (UFO / .designspace / .fontra / TTF / OTF / ...) under the MCP root."""
        return service.listFonts(subdir=subdir)

    @readTool
    async def open_font(font: str) -> dict:
        """Open a font and return a summary (family, unitsPerEm, glyph count, axes).

        `font` is an absolute path or the root-relative id from list_fonts.
        """
        return await service.openFont(font)

    @readTool
    async def list_glyphs(font: str, max_glyphs: int = 500) -> dict:
        """List glyph names + Unicode codepoints (bounded)."""
        return await service.listGlyphs(font, maxGlyphs=max_glyphs)

    @readTool
    async def get_font_info(font: str) -> dict:
        """Font-level metadata (family, version, designer, ...)."""
        return await service.getFontInfo(font)

    @readTool
    async def get_axes(font: str) -> dict:
        """Variable font axes (name, min, default, max) and cross-axis mappings."""
        return await service.getAxes(font)

    @readTool
    async def get_units_per_em(font: str) -> dict:
        """Units per em for the font."""
        return await service.getUnitsPerEm(font)

    @readTool
    async def get_glyph_infos(font: str) -> dict:
        """Raw glyph infos dictionary exposed by the backend."""
        return await service.getGlyphInfos(font)

    @readTool
    async def get_sources(font: str) -> dict:
        """Font-level sources (masters) with their axis locations."""
        return await service.getSources(font)

    @readTool
    async def get_glyph_notes(font: str, max_notes: int = 500) -> dict:
        """Review notes stored on the font's glyphs, in glyph name order.

        Use this to review or export the notes written in the editor's glyph
        note panel; each entry is {"glyph": ..., "note": ...}.
        """
        return await service.getGlyphNotes(font, maxNotes=max_notes)

    # ------------------------------------------------------------------
    # Glyphs
    # ------------------------------------------------------------------

    @readTool
    async def get_glyph(font: str, glyph_name: str) -> dict:
        """Compact glyph summary: bounds, sides, xAdvance, components, anchors, per-layer contour/point counts."""
        return await service.getGlyph(font, glyph_name)

    @readTool
    async def get_glyph_full(font: str, glyph_name: str, packed: bool = False) -> dict:
        """Full structured glyph: every contour coordinate, point type, component transform, anchor.

        By default the outlines use the unpacked form (`{"contours": [...]}`),
        which is what Fontra stores on disk and what set_glyph writes back.
        Pass `packed=True` for the compact `coordinates/pointTypes` form.
        """
        return await service.getGlyphFull(font, glyph_name, packed=packed)

    @readTool
    async def find_glyphs_using(font: str, glyph_name: str) -> dict:
        """Find glyphs that use the given glyph as a component (if the backend supports it)."""
        return await service.findGlyphsUsing(font, glyph_name)

    @readTool
    async def get_component_graph(font: str) -> dict:
        """Which glyph uses which component — the map of a component-based font."""
        return await service.getComponentGraph(font)

    @readTool
    async def part_library(font: str) -> dict:
        """List the font's part glyphs (`_part.*`, `_corner.*`, `_smart.*`).

        Read-only. For each part reports its kind, masters, connection anchors
        and which glyphs use it — plus orphaned parts nobody uses.
        """
        return await service.partLibrary(font)

    @readTool
    async def part_health(font: str, max_issues: int = 200) -> dict:
        """Read-only health report for the component/part graph.

        Flags orphan parts, component mismatches across masters, unreconciled
        variable-component locations, mixed path+component layers, missing or
        cyclic components, deep nesting, missing connection anchors, and
        DNA-suggested sharing that is not happening. `ok` is False only when
        there are errors; warnings and info do not fail the report.
        """
        return await service.partHealth(font, maxIssues=max_issues)

    @readTool
    async def plan_recipe(font: str, glyph_name: str) -> dict:
        """Suggest-only component plan for one glyph (read-only, never writes).

        Turns the glyph-DNA `builds_from` / `parts_used` / `method` records into
        ordered `copy_glyph` → `add_component` → `set_anchors` steps, matching
        conceptual part names to the font's actual part glyphs and snapping them
        by anchor where possible. Diffs the proposal against the glyph's
        current components. Apply a step with the real tool, `dry_run=True` first.
        """
        return await service.planRecipe(font, glyph_name)

    # ------------------------------------------------------------------
    # Look, space, build, check
    # ------------------------------------------------------------------

    @readTool
    async def draw_glyphs(
        font: str,
        text: str | None = None,
        glyphs: list[str] | None = None,
        masters: list[str] | None = None,
        location: dict | None = None,
        points: bool = False,
        kerning: bool = True,
        size: float | None = None,
    ) -> list:
        """Look at glyphs: returns a picture of them, set as text, one row per master.

        Pass either `text` ("HAMBURG") or `glyphs` (["H", "A", "AE"]). Without
        `masters` all masters are drawn; `location` ({"weight": 500}) draws one
        place in between instead. `points=True` draws the outline points with
        their coordinates, best for one or two glyphs in one master. `kerning`
        applies the font's kerning. `size` is the number of pixels per em. Blue
        dotted lines are the font's line metrics, small blue ticks the glyph
        widths; red boxes are glyphs that do not exist, orange lines are open
        contours.
        """
        png, info = await service.drawGlyphs(
            font,
            text=text,
            glyphs=glyphs,
            masters=masters,
            location=location,
            points=points,
            kerning=kerning,
            size=size,
        )
        return [Image(data=png, format="png"), json.dumps(info, ensure_ascii=False)]

    @readTool
    async def get_spacing(
        font: str, glyphs: list[str], masters: list[str] | None = None
    ) -> dict:
        """Left side, right side and advance width of many glyphs, per master.

        Measured on what is drawn, components included.
        """
        return await service.getSpacing(font, glyphs, masters=masters)

    @writeTool
    async def set_spacing(
        font: str,
        spacing: dict[str, dict],
        update_composites: bool = True,
        dry_run: bool = True,
    ) -> dict:
        """Set the sides of glyphs in one or more masters (gated write).

        `spacing` is `{"E": {"bold": {"left": 30, "right": 25}}}` with a master's
        layer, id or name, or `{"E": {"left": 30}}` for all masters. A side that
        is not given stays. For a glyph without a drawing pass `{"advance": 250}`.
        Accented letters built on a glyph follow it, unless
        `update_composites=False`.
        """
        return await service.setSpacing(
            font, spacing, updateComposites=update_composites, dryRun=dry_run
        )

    @writeTool
    async def build_glyph(
        font: str,
        glyph_name: str,
        base: str,
        marks: list[str | dict],
        codepoints: list[int] | None = None,
        overwrite: bool = False,
        dry_run: bool = True,
    ) -> dict:
        """Build an accented letter from components, in all masters (gated write).

        E.g. glyph_name "Eacute", base "E", marks ["acute"], codepoints [201, 233].
        A mark is placed by its anchor pair (`top` / `_top`) if there is one,
        otherwise centered on the base at its own height. A mark can also be
        `{"name": "acute", "x": 10, "y": {"bold": 20}}` to move it from there, for
        all masters or per master. The result reports the gap in each master.
        """
        return await service.buildGlyph(
            font,
            glyph_name,
            base,
            marks,
            codepoints=codepoints,
            overwrite=overwrite,
            dryRun=dry_run,
        )

    @readTool
    async def check_glyphs(font: str, glyphs: list[str] | None = None) -> dict:
        """Technical problems of some or all glyphs: masters that don't interpolate,
        missing components, overlaps that become holes, open contours, no width."""
        return await service.checkGlyphs(font, glyphs)

    # ------------------------------------------------------------------
    # The way back
    # ------------------------------------------------------------------

    @readTool
    async def list_changes(font: str, max_changes: int = 20) -> dict:
        """The changes made to the font through this server, newest first."""
        return await service.listChanges(font, maxChanges=max_changes)

    @writeTool
    async def undo_changes(
        font: str,
        steps: int = 1,
        change_id: int | None = None,
        dry_run: bool = True,
        overwrite: bool = False,
    ) -> dict:
        """Undo the last changes, or the one with `change_id` (gated write).

        Works after a restart too. If the person changed the same thing since,
        nothing is undone, unless `overwrite=True`: ask them first. To redo, undo
        the undo by its id.
        """
        return await service.undoChanges(
            font, steps=steps, changeId=change_id, dryRun=dry_run, overwrite=overwrite
        )

    # ------------------------------------------------------------------
    # Writes (only usable when the server runs with FONTRA_MCP_ALLOW_WRITES=1)
    # ------------------------------------------------------------------

    @writeTool
    async def set_glyph(
        font: str,
        glyph_name: str,
        glyph_data: dict,
        codepoints: list[int] | None = None,
        dry_run: bool = True,
        mode: str = "replace",
    ) -> dict:
        """Create or replace a whole glyph (gated write).

        Enabled only when the server was started with FONTRA_MCP_ALLOW_WRITES=1.
        `glyph_data` is structured VariableGlyph JSON — the same shape
        `get_glyph_full` returns (use it as a template: fetch an existing
        glyph, edit its coordinates, send it back). `codepoints` defaults
        to the existing glyphMap entry ([] for a brand-new unencoded glyph;
        e.g. [110] for "n").

        `mode="replace"` (default) replaces the whole glyph — layers that
        are not in `glyph_data` are dropped, and the result reports
        `droppedLayers`. Use `mode="merge"` to update only the layers and
        sources you send and keep the other masters.

        With `dry_run=True` (default) the payload is validated and
        summarized but nothing is written.
        """
        return await service.setGlyph(
            font,
            glyph_name,
            glyph_data,
            codepoints=codepoints,
            dryRun=dry_run,
            mode=mode,
        )

    @writeTool
    async def set_glyph_layer(
        font: str,
        glyph_name: str,
        layer_name: str,
        glyph_data: dict,
        dry_run: bool = True,
        mode: str = "patch",
    ) -> dict:
        """Write one layer (master) of a glyph, leaving the other masters intact.

        `glyph_data` is a StaticGlyph object: `{"path": {...}, "xAdvance": 350,
        "components": [...], "anchors": [...]}`.

        `mode="patch"` (default) writes only the fields that are present in
        `glyph_data`, so a payload with just a `path` keeps the layer's
        anchors and components. `mode="replace"` replaces the whole layer.
        """
        return await service.setGlyphLayer(
            font, glyph_name, layer_name, glyph_data, dryRun=dry_run, mode=mode
        )

    @destroyTool
    async def delete_glyph(
        font: str,
        glyph_name: str,
        dry_run: bool = True,
        force: bool = False,
    ) -> dict:
        """Delete a glyph from the font (gated write).

        Use it to clean up a scratch glyph. A glyph that others use as a
        component is only deleted with `force=True`. With `dry_run=True` (default)
        nothing is removed.
        """
        return await service.deleteGlyph(
            font, glyph_name, dryRun=dry_run, force=force
        )

    @writeTool
    async def copy_glyph(
        font: str,
        source_name: str,
        new_name: str,
        codepoints: list[int] | None = None,
        dry_run: bool = True,
    ) -> dict:
        """Copy a glyph (all layers, components, anchors) to a new name.

        The classic component-workflow move: copy a finished glyph, then
        edit the copy and re-use its parts.
        """
        return await service.copyGlyph(
            font, source_name, new_name, codepoints=codepoints, dryRun=dry_run
        )

    @writeTool
    async def component_from_selection(
        font: str,
        glyph_name: str,
        contour_indices: list[int],
        part_name: str | None = None,
        kind: str = "part",
        layer_name: str | None = None,
        anchors: list[dict] | None = None,
        dry_run: bool = True,
    ) -> dict:
        """Lift selected contours into a new part glyph, leaving a component behind.

        The core authoring primitive of the Part Foundry (gated write). The
        chosen contours are moved verbatim into a new non-exporting part glyph
        (`_part.*` by default) and replaced in the source by a component that
        references it. With `layer_name=None` the extraction runs on every
        layer that has the contours, so the part is a variable glyph.

        `anchors` is an optional list of `{"name", "x", "y"}` to give the new
        part connection anchors. `kind` is 'part', 'corner' or 'smart'.
        With `dry_run=True` (default) nothing is written.
        """
        return await service.componentFromSelection(
            font,
            glyph_name,
            contour_indices,
            partName=part_name,
            kind=kind,
            layerName=layer_name,
            anchors=anchors,
            dryRun=dry_run,
        )

    @writeTool
    async def add_component(
        font: str,
        glyph_name: str,
        component_name: str,
        transformation: dict | None = None,
        layer_name: str | None = None,
        location: dict | None = None,
        codepoints: list[int] | None = None,
        create: bool = True,
        dry_run: bool = True,
    ) -> dict:
        """Add a component to a glyph — the core of the component workflow.

        The component glyph must exist in the font. `transformation` is a
        DecomposedTransform object, e.g. `{"translateX": 100, "scaleX": 0.8}`;
        omitted fields default to identity. `location` selects a master of
        a variable component glyph. Without `layer_name` the component is added to
        all masters; a new glyph gets the masters and widths of the component.
        """
        return await service.addComponent(
            font,
            glyph_name,
            component_name,
            transformation=transformation,
            layerName=layer_name,
            location=location,
            codepoints=codepoints,
            create=create,
            dryRun=dry_run,
        )

    @writeTool
    async def remove_component(
        font: str,
        glyph_name: str,
        component_name: str,
        layer_name: str | None = None,
        dry_run: bool = True,
    ) -> dict:
        """Remove every component named `component_name`, from all masters or one layer."""
        return await service.removeComponent(
            font, glyph_name, component_name, layerName=layer_name, dryRun=dry_run
        )

    @writeTool
    async def align_component(
        font: str,
        glyph_name: str,
        component_name: str,
        anchor: str | None = None,
        layer_name: str | None = None,
        component_index: int | None = None,
        dry_run: bool = True,
    ) -> dict:
        """Snap a placed component to a matching anchor pair (gated write).

        `anchor` is the base anchor name (e.g. "connect"); the part anchor is
        the same name prefixed with an underscore ("_connect"). When omitted,
        the first `_X`/`X` pair both glyphs expose is used. The component's
        translation is adjusted; rotation, scale and skew are preserved.
        With `dry_run=True` (default) nothing is written.
        """
        return await service.alignComponent(
            font,
            glyph_name,
            component_name,
            anchor=anchor,
            layerName=layer_name,
            componentIndex=component_index,
            dryRun=dry_run,
        )

    @writeTool
    async def set_anchors(
        font: str,
        glyph_name: str,
        anchors: list[dict],
        layer_name: str | None = None,
        replace: bool = True,
        dry_run: bool = True,
    ) -> dict:
        """Set (or merge) the anchors of a glyph layer.

        `anchors` is a list of `{"name": "top", "x": 100, "y": 700}`.
        Anchors are how components stay aligned when they are re-used.
        """
        return await service.setAnchors(
            font,
            glyph_name,
            anchors,
            layerName=layer_name,
            replaceExisting=replace,
            dryRun=dry_run,
        )

    @writeTool
    async def decompose_glyph(
        font: str,
        glyph_name: str,
        layer_name: str | None = None,
        dry_run: bool = True,
    ) -> dict:
        """Flatten the components of a glyph into outlines.

        Useful to inspect what a component actually looks like once placed,
        or to bake a composite glyph down to plain contours.
        """
        return await service.decomposeGlyph(
            font, glyph_name, layerName=layer_name, dryRun=dry_run
        )

    @writeTool
    async def interpolate_glyph(
        font: str,
        glyph_name: str,
        layer_a: str,
        layer_b: str,
        factor: float,
        new_layer_name: str | None = None,
        location: dict | None = None,
        dry_run: bool = True,
    ) -> dict:
        """Create an interpolated master between two layers.

        `factor` is 0.0 (layer_a) .. 1.0 (layer_b). Both layers must have
        the same point count, point types and component count.
        """
        return await service.interpolateGlyph(
            font,
            glyph_name,
            layer_a,
            layer_b,
            factor,
            newLayerName=new_layer_name,
            location=location,
            dryRun=dry_run,
        )

    @writeTool
    async def add_source(
        font: str,
        glyph_name: str,
        source_name: str,
        location: dict | None = None,
        layer_name: str | None = None,
        base_layer: str | None = None,
        dry_run: bool = True,
    ) -> dict:
        """Add a new master (source + layer) to a glyph.

        A font-level source is created when the font does not have one with
        that name yet, and the axis location is validated against the
        font's axes.
        """
        return await service.addSource(
            font,
            glyph_name,
            source_name,
            location=location,
            layerName=layer_name,
            baseLayer=base_layer,
            dryRun=dry_run,
        )

    @writeTool
    async def set_kerning(
        font: str,
        pairs: dict | list | None = None,
        source_identifier: str | None = None,
        dry_run: bool = True,
        add_to_groups_side1: dict[str, list[str]] | None = None,
        add_to_groups_side2: dict[str, list[str]] | None = None,
    ) -> dict:
        """Set kerning pairs (gated write).

        `pairs` is either `{"A / V": -75}` or a list of
        `{"left": "A", "right": "V", "value": -75}`. Existing pairs are kept; the
        value null removes one. `source_identifier` is the master (id or name).
        A group is written as "@A". `add_to_groups_side1` puts glyphs in the group
        of the left glyph of a pair, `{"A": ["Agrave"]}`, `..._side2` of the right
        one, so accented letters are kerned like their base.
        """
        return await service.setKerning(
            font,
            pairs,
            sourceIdentifier=source_identifier,
            dryRun=dry_run,
            addToGroupsSide1=add_to_groups_side1,
            addToGroupsSide2=add_to_groups_side2,
        )

    @writeTool
    async def export_varc(
        font: str,
        destination: str,
        glyphs: list[str] | None = None,
        dry_run: bool = True,
    ) -> dict:
        """Convert composite glyphs to VARC and write a copy at `destination` (gated write).

        Keeps components instead of flattening them: the VARC table stores each
        component's transform, its own designspace location, and their
        variations (translation variations are converted exactly; glyphs with
        rotation/scale variations are reported in `skipped` and keep their glyf
        entry). The source font is never modified. `dry_run=True` (default)
        reports the conversion without writing.
        """
        return await service.exportVARC(
            font, destination, glyphs=glyphs, dryRun=dry_run
        )

    @readTool
    async def get_kerning(font: str, max_pairs: int = 200) -> dict:
        """Kerning pairs for the font (bounded output)."""
        return await service.getKerning(font, maxPairs=max_pairs)

    # ------------------------------------------------------------------
    # Analysis (fork modules: glyph_analysis + design_guide)
    # ------------------------------------------------------------------

    @readTool
    async def analyze_glyph(
        font: str,
        glyph_name: str,
        metric_lines: dict | None = None,
        layer_name: str | None = None,
    ) -> dict:
        """Geometric analysis: detected stems, curve segments, overshoot vs metric lines.

        `metric_lines` maps line names to y values, e.g. {"baseline": 0, "x-height": 700}.
        `layer_name` is the master, by default the default one. `measured` has the
        real thickness of strokes and counters, components included.
        """
        return await service.analyzeGlyph(
            font, glyph_name, metricLines=metric_lines, layerName=layer_name
        )

    @readTool
    def get_glyph_tips(glyph_name: str) -> dict:
        """Design tips for one glyph from the fontra-coach knowledge base."""
        return service.getGlyphTips(glyph_name)

    @readTool
    def get_design_phase(glyph_name: str) -> dict:
        """Which phase of the design process this glyph belongs to."""
        return service.getDesignPhase(glyph_name)

    @readTool
    def get_design_phases() -> dict:
        """All design phases in the type-design workflow."""
        return service.getDesignPhases()

    @readTool
    def get_pro_advice(glyph_name: str) -> dict:
        """Pro tips for this glyph."""
        return service.getProAdvice(glyph_name)

    @readTool
    def get_optical_corrections(glyph_name: str) -> dict:
        """Known optical corrections for this glyph class (overshoot, joins, ...)."""
        return service.getOpticalCorrections(glyph_name)

    @readTool
    def get_common_mistakes(glyph_name: str) -> dict:
        """Common mistakes when designing this glyph."""
        return service.getCommonMistakes(glyph_name)

    @readTool
    def get_spacing_principles() -> dict:
        """Fontra-coach spacing fundamentals and reference strings."""
        return service.getSpacingPrinciples()

    @readTool
    def get_term_definition(term: str) -> dict:
        """Type-design terminology definition (e.g. 'overshoot', 'counter', 'terminal')."""
        return service.getTermDefinition(term)

    @readTool
    def get_all_terms() -> dict:
        """Every type-design term in the knowledge base."""
        return service.getAllTerms()

    @readTool
    def get_component_catalog() -> dict:
        """Catalog of recommended building-block components per glyph."""
        return service.getComponentCatalog()

    @readTool
    def get_all_components() -> dict:
        """Every component in the knowledge base, with its description."""
        return service.getAllComponents()

    @readTool
    def get_components(glyph_name: str) -> dict:
        """The reusable components one glyph is built from."""
        return service.getComponents(glyph_name)

    @readTool
    def get_suggestions(glyph_name: str) -> dict:
        """Design suggestions for one glyph."""
        return service.getSuggestions(glyph_name)

    @readTool
    def get_info_cards(glyph_name: str) -> dict:
        """Knowledge-base info cards for one glyph."""
        return service.getInfoCards(glyph_name)

    @readTool
    def get_cards(glyph_name: str) -> dict:
        """Design cards for one glyph."""
        return service.getCards(glyph_name)

    @readTool
    def get_acceleration_tips(glyph_name: str) -> dict:
        """Speed-up tips for one glyph (how to avoid rework)."""
        return service.getAccelerationTips(glyph_name)

    @readTool
    def get_card_layout() -> dict:
        """Layout of the knowledge-base cards."""
        return service.getCardLayout()

    @readTool
    def get_related_glyphs(glyph_name: str) -> dict:
        """Glyphs to compare with when designing this one."""
        return service.getRelatedGlyphs(glyph_name)

    # ------------------------------------------------------------------
    # Workflow planning (component workflow)
    # ------------------------------------------------------------------

    @readTool
    def plan_workflow(glyphs: str | None = None) -> dict:
        """Plan an efficient, component-based build order for a set of starting glyphs.

        `glyphs` is a comma-separated list, e.g. "n,o,H,O,I" (default:
        "o,n,H,O"). The plan gives, for every glyph: its role (foundation
        or derived), the components it is built from, the glyphs it is
        built from and the glyphs it unlocks — plus the next glyphs to
        tackle.
        """
        names = (
            [g.strip() for g in glyphs.split(",") if g.strip()]
            if glyphs
            else list(DEFAULT_START_GLYPHS)
        )
        return planner.plan(names)

    @readTool
    def get_glyph_dna(glyph_name: str) -> dict:
        """The DNA of one glyph: role, components, what it is built from, what it unlocks."""
        return planner.glyphDNA(glyph_name)

    # ------------------------------------------------------------------
    # Resources: addressable context for the agent
    # ------------------------------------------------------------------

    @mcp.resource("fontra://fonts")
    def fontsResource() -> str:
        return json.dumps(service.listFonts(), indent=2)

    @mcp.resource("fontra://fonts/{font}/open")
    async def fontOpenResource(font: str) -> str:
        return json.dumps(await service.openFont(font), indent=2)

    @mcp.resource("fontra://fonts/{font}/glyphs/{glyph_name}")
    async def glyphResource(font: str, glyph_name: str) -> str:
        return json.dumps(await service.getGlyph(font, glyph_name), indent=2)

    @mcp.resource("fontra://fonts/{font}/components")
    async def fontComponentsResource(font: str) -> str:
        return json.dumps(await service.getComponentGraph(font), indent=2)

    @mcp.resource("fontra://fonts/{font}/sources")
    async def fontSourcesResource(font: str) -> str:
        return json.dumps(await service.getSources(font), indent=2)

    @mcp.resource("fontra://guide/glyphs/{glyph_name}/tips")
    def glyphTipsResource(glyph_name: str) -> str:
        return json.dumps(service.getGlyphTips(glyph_name), indent=2)

    @mcp.resource("fontra://guide/workflow/{glyphs}")
    def workflowResource(glyphs: str) -> str:
        names = [g.strip() for g in glyphs.split(",") if g.strip()]
        return json.dumps(planner.plan(names or list(DEFAULT_START_GLYPHS)), indent=2)

    # ------------------------------------------------------------------
    # Prompts
    # ------------------------------------------------------------------

    @mcp.prompt()
    def design_glyph(glyph_name: str, goal: str = "design it consistently with the font") -> str:
        """Guided workflow for designing one glyph well."""
        return (
            f"Design the glyph '{glyph_name}' ({goal}).\n"
            f"1. Call get_glyph_dna with glyph_name='{glyph_name}' and read the role,\n"
            "   the components and the glyphs it feeds into.\n"
            "2. Call get_glyph_tips, get_optical_corrections and get_common_mistakes\n"
            "   for this glyph class.\n"
            "3. Call get_related_glyphs to find reference glyphs in the font, and\n"
            "   analyze_glyph on those to measure stem width and overshoot.\n"
            "4. Summarize the key constraints (stems, overshoot, terminals, spacing)\n"
            "   before proposing any shape.\n"
            "5. If the server allows writes: write the glyph with set_glyph\n"
            "   (dry_run=True first), and use add_component + set_anchors when the\n"
            "   glyph should re-use an existing part.\n"
            "6. Look at it with draw_glyphs, next to related letters and in all masters,\n"
            "   and correct what you see.\n"
            "7. End with a checklist the designer can verify in Fontra."
        )

    @mcp.prompt()
    def audit_font(font: str) -> str:
        """Audit a font for consistency issues using the geometric analyzer."""
        return (
            f"Audit the font at '{font}'.\n"
            "1. Call open_font, then list_glyphs to see the glyph set.\n"
            "2. Call get_component_graph to see which glyphs share components.\n"
            "3. For a representative set (a, e, o, n, h, O, S, R, period, space),\n"
            "   call analyze_glyph and compare stem widths and overshoot.\n"
            "4. Call get_kerning to check pair coverage.\n"
            "5. Report: inconsistent stems, overshoot anomalies, missing kerning,\n"
            "   components that are duplicated instead of shared, and which glyphs\n"
            "   to fix first (highest impact first)."
        )

    @mcp.prompt()
    def component_workflow(
        font: str, glyphs: str = "n,o,H,O,I"
    ) -> str:
        """Start a component-based build from a set of foundation glyphs."""
        return (
            f"Start a component-based design in '{font}' from the glyphs {glyphs}.\n"
            "1. Call plan_workflow with those glyphs to get the ordered plan.\n"
            "2. For the first glyph: read its DNA and tips, design it, and write it\n"
            "   with set_glyph (dry_run=True, then dry_run=False). Give it anchors\n"
            "   with set_anchors so later glyphs can align to it.\n"
            "3. For every following glyph: copy_glyph from the closest relative,\n"
            "   add_component to place the re-used parts, adjust with set_glyph_layer,\n"
            "   and set_anchors for the new junctions.\n"
            "4. After each glyph: draw_glyphs in all masters and correct what you see;\n"
            "   analyze_glyph for stem width and overshoot, and compare against the foundation glyphs.\n"
            "5. Use find_glyphs_using / get_component_graph to prove the components\n"
            "   are shared, not redrawn.\n"
            "6. Report the plan status, the shared components, and what is still open."
        )

    return mcp


def _parseArgs(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(prog="fontra-mcp", description="Fontra MCP server (stdio)")
    parser.add_argument(
        "--root",
        default=os.environ.get("FONTRA_MCP_ROOT") or os.getcwd(),
        help="Sandbox root for font files (default: %(default)s)",
    )
    parser.add_argument(
        "--fontra-pak",
        action="store_true",
        help="Use the folders and the permissions that were chosen in Fontra Pak",
    )
    return parser.parse_args(argv)


def _makeAccessOfFontraPak() -> Callable[[], Access]:
    program = pathlib.Path(sys.executable)

    def getSignature():
        try:
            stat = program.stat()
        except OSError:
            return None
        return stat.st_ino, stat.st_mtime_ns, stat.st_size

    startSignature = getSignature()

    def access() -> Access:
        # We load parts of ourselves when we need them, so an update mixes versions
        if getSignature() != startSignature:
            raise FontServiceError(
                "Fontra Pak was updated or removed while you were connected. Ask the "
                "person to quit and restart the app you run in, then try again."
            )
        return loadAccess()

    return access


def _takeStandardStreams() -> tuple[TextIO, TextIO]:
    """Keep stdin and stdout for the conversation with the AI client.

    A library that prints something, or another program that we start and that
    waits for input, would disturb it. They get stderr, and an empty input.
    """
    sys.stdout.flush()
    stdin = os.fdopen(os.dup(0), encoding="utf-8", errors="replace")
    stdout = os.fdopen(os.dup(1), "w", encoding="utf-8", newline="\n")
    empty = os.open(os.devnull, os.O_RDONLY)
    os.dup2(empty, 0)
    os.close(empty)
    os.dup2(2, 1)
    return stdin, stdout


async def _serve(mcp: FastMCP, stdin: TextIO, stdout: TextIO) -> None:
    streams = anyio.wrap_file(stdin), anyio.wrap_file(stdout)
    async with stdio_server(*streams) as (reader, writer):
        # What FastMCP.run_stdio_async() does, but with our streams
        server = mcp._mcp_server
        await server.run(reader, writer, server.create_initialization_options())


def main(argv: list[str] | None = None) -> None:
    args = _parseArgs(argv)
    streams = _takeStandardStreams()
    service = (
        FontService(access=_makeAccessOfFontraPak())
        if args.fontra_pak
        else FontService(root=args.root)
    )
    mcp = buildServer(service)
    try:
        anyio.run(_serve, mcp, *streams)
    finally:
        # Best-effort cleanup of backend handles.
        try:
            import asyncio

            asyncio.run(service.aclose())
        except RuntimeError:
            pass


if __name__ == "__main__":
    main(sys.argv[1:])
