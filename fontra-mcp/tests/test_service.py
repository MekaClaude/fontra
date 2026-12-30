"""Tests for the fontra-mcp service layer (reads, gated writes, workflow)."""

import os
import pathlib
import shutil

import pytest

from fontra_mcp.service import FontService, FontServiceError

REPO_ROOT = pathlib.Path(__file__).resolve().parents[2]
FONT_PATH = REPO_ROOT / "test-common" / "fonts" / "MutatorSans.fontra"

# asyncio_mode=auto (pyproject) runs async tests automatically; sync tests
# are unaffected, so no pytestmark needed.


@pytest.fixture()
def service():
    return FontService(root=REPO_ROOT / "test-common" / "fonts")


@pytest.fixture()
def writeService(tmp_path):
    dst = tmp_path / "MutatorSans.fontra"
    shutil.copytree(FONT_PATH, dst)
    return FontService(root=tmp_path, writesAllowed=True)


# ----------------------------------------------------------------------
# Discovery / paths
# ----------------------------------------------------------------------


async def test_list_fonts_finds_mutator(service):
    result = service.listFonts()
    assert result["count"] >= 1
    assert any(f["id"] == "MutatorSans.fontra" for f in result["fonts"])


async def test_list_fonts_path_round_trips(service):
    """The `path` returned by list_fonts must be accepted by open_font.

    Regression: list_fonts returned Windows backslash paths while
    _resolveFontPath rejected any path containing a backslash.
    """
    listed = service.listFonts()
    entry = next(f for f in listed["fonts"] if f["id"] == "MutatorSans.fontra")
    summary = await service.openFont(entry["path"])
    assert summary["unitsPerEm"] == 1000


async def test_absolute_path_with_backslashes_accepted(tmp_path):
    """Windows absolute paths must work (they contain backslashes)."""
    dst = tmp_path / "MutatorSans.fontra"
    shutil.copytree(FONT_PATH, dst)
    service = FontService(root=tmp_path)
    # str(tmp_path) on Windows is a backslash path.
    summary = await service.openFont(str(dst))
    assert summary["unitsPerEm"] == 1000


async def test_open_font_summary(service):
    summary = await service.openFont("MutatorSans.fontra")
    assert summary["familyName"] == "MutatorMathTest"
    assert summary["unitsPerEm"] == 1000
    assert summary["glyphCount"] >= 54
    assert summary["readOnly"] is True


async def test_open_font_reports_writable_state(writeService):
    summary = await writeService.openFont("MutatorSans.fontra")
    assert summary["readOnly"] is False
    assert summary["writesAllowed"] is True


async def test_list_glyphs_bounded(service):
    result = await service.listGlyphs("MutatorSans.fontra", maxGlyphs=5)
    assert len(result["codepoints"]) == 5
    assert result["count"] >= 54
    assert result["truncated"] is True


# ----------------------------------------------------------------------
# Glyphs
# ----------------------------------------------------------------------


async def test_get_glyph_summary(service):
    glyph = await service.getGlyph("MutatorSans.fontra", "A")
    assert glyph["name"] == "A"
    assert glyph["layers"], "variable glyph should have layers"
    for layer in glyph["layers"].values():
        assert "xAdvance" in layer
        assert "bounds" in layer


async def test_get_glyph_summary_reports_components(service):
    glyph = await service.getGlyph("MutatorSans.fontra", "Aacute")
    components = glyph["layers"]["light-condensed"]["components"]
    assert [c["name"] for c in components] == ["A", "acute"]
    assert components[1]["transformation"]["translateX"] == 99


async def test_get_glyph_missing_raises(service):
    with pytest.raises(FontServiceError):
        await service.getGlyph("MutatorSans.fontra", "NOT_A_GLYPH")


async def test_get_glyph_full_has_layer_data(service):
    full = await service.getGlyphFull("MutatorSans.fontra", "A")
    assert full["name"] == "A"
    assert full["layers"], "expected layer data in full glyph"
    layer = next(iter(full["layers"].values()))
    assert "glyph" in layer


async def test_get_glyph_full_uses_unpacked_contours(service):
    """get_glyph_full must speak the same representation Fontra stores.

    The .fontra backend writes unpacked contours; returning the packed
    form made a read/write round-trip change the file.
    """
    full = await service.getGlyphFull("MutatorSans.fontra", "A")
    path = full["layers"]["light-condensed"]["glyph"]["path"]
    assert "contours" in path
    assert "pointTypes" not in path
    point = path["contours"][0]["points"][0]
    assert "x" in point and "y" in point


async def test_get_glyph_full_packed_variant(service):
    full = await service.getGlyphFull("MutatorSans.fontra", "A", packed=True)
    path = full["layers"]["light-condensed"]["glyph"]["path"]
    assert "pointTypes" in path
    assert "coordinates" in path


async def test_get_font_info_and_axes(service):
    info = await service.getFontInfo("MutatorSans.fontra")
    assert info["familyName"] == "MutatorMathTest"
    axes = await service.getAxes("MutatorSans.fontra")
    names = [a["name"] for a in axes["axes"]]
    for expected in ("weight", "width"):
        assert expected in names


async def test_get_sources(service):
    sources = await service.getSources("MutatorSans.fontra")
    assert len(sources["sources"]) >= 4


# ----------------------------------------------------------------------
# Kerning
# ----------------------------------------------------------------------


async def test_get_kerning_bounded(service):
    kerning = await service.getKerning("MutatorSans.fontra", maxPairs=3)
    assert kerning["pairsShown"] <= 3
    assert "sources" in kerning


async def test_kerning_values_are_lists_per_source(service):
    """Kerning.values is left -> right -> [value per source].

    The summarizer used to report the inner list as if it were a scalar.
    """
    kerning = await service.getKerning("MutatorSans.fontra", maxPairs=500)
    table = next(iter(kerning["sources"].values()))
    sourceCount = len(table["sourceIdentifiers"])
    assert sourceCount >= 1
    checked = 0
    for pair, value in table["values"].items():
        assert isinstance(value, list), f"pair {pair} should map to a list"
        assert len(value) == sourceCount
        checked += 1
    assert checked > 0


# ----------------------------------------------------------------------
# Component lookups
# ----------------------------------------------------------------------


async def test_find_glyphs_using_does_not_crash(service):
    """Regression: FontHandler.findGlyphsThatUseGlyph() needs a connection.

    The backend lookup used to run in a spawned process, which hung
    forever in a host whose __main__ is not spawn-safe.
    """
    import asyncio

    result = await asyncio.wait_for(
        service.findGlyphsUsing("MutatorSans.fontra", "A"), timeout=30
    )
    assert result["supported"] is True
    assert "Aacute" in result["glyphs"]


async def test_get_component_graph(service):
    graph = await service.getComponentGraph("MutatorSans.fontra")
    assert "A" in graph["components"]
    assert "Aacute" in graph["components"]["A"]
    assert any(e["component"] == "acute" for e in graph["glyphs"]["Aacute"])


# ----------------------------------------------------------------------
# Analysis + design guide
# ----------------------------------------------------------------------


async def test_analyze_glyph_returns_analysis(service):
    analysis = await service.analyzeGlyph("MutatorSans.fontra", "A")
    assert analysis["glyphName"] == "A"
    assert analysis["numContours"] >= 0
    assert "verticalStems" in analysis


async def test_design_guide_helpers(service):
    tips = service.getGlyphTips("A")
    assert isinstance(tips, dict)
    phase = service.getDesignPhase("A")
    assert isinstance(phase, dict)
    spacing = service.getSpacingPrinciples()
    assert isinstance(spacing, dict)
    term = service.getTermDefinition("overshoot")
    assert isinstance(term, dict)
    catalog = service.getComponentCatalog()
    assert isinstance(catalog, dict)


async def test_design_guide_extras_are_exposed(service):
    assert "terms" in service.getAllTerms()
    assert "components" in service.getAllComponents()
    assert service.getComponents("n")["components"]
    assert "suggestions" in service.getSuggestions("n")
    assert "cards" in service.getInfoCards("n")
    assert "cards" in service.getCards("n")
    assert "tips" in service.getAccelerationTips("n")
    assert isinstance(service.getCardLayout(), dict)


async def test_design_phases_list_their_glyphs(service):
    """Regression: get_design_phases() returned phases with empty glyph lists."""
    phases = service.getDesignPhases()["phases"]
    assert phases
    assert any(phase["glyphs"] for phase in phases)
    phase1 = next(p for p in phases if p["phase"] == 1)
    assert "n" in phase1["glyphs"]
    assert "o" in phase1["glyphs"]


# ----------------------------------------------------------------------
# Sandbox
# ----------------------------------------------------------------------


async def test_path_traversal_rejected(service):
    with pytest.raises(FontServiceError):
        await service.openFont("../outside.fontra")
    with pytest.raises(FontServiceError):
        service._resolveFontPath("..\\evil.fontra")


async def test_unknown_extension_rejected(service):
    with pytest.raises(FontServiceError):
        await service.openFont("MutatorSans.txt")


# ----------------------------------------------------------------------
# Notes
# ----------------------------------------------------------------------


async def test_get_glyph_notes_reads_existing(service):
    result = await service.getGlyphNotes("MutatorSans.fontra")
    assert {"glyph": "space", "note": "This is a glyph note"} in result["notes"]
    assert result["truncated"] is False


async def test_get_glyph_notes_rejects_negative_limit(service):
    with pytest.raises(FontServiceError):
        await service.getGlyphNotes("MutatorSans.fontra", maxNotes=-1)


async def test_get_glyph_notes_collects_notes(writeService):
    payload = _glyphPayload("NotedGlyph")
    payload["customData"]["fontra.glyph.note"] = "Fix the stem width"
    await writeService.setGlyph(
        "MutatorSans.fontra", "NotedGlyph", payload, dryRun=False
    )
    result = await writeService.getGlyphNotes("MutatorSans.fontra")
    assert {"glyph": "NotedGlyph", "note": "Fix the stem width"} in result["notes"]


# ----------------------------------------------------------------------
# Writes
# ----------------------------------------------------------------------


def _glyphPayload(name="NewGlyph"):
    return {
        "name": name,
        "axes": [],
        "sources": [{"name": "", "layerName": "default", "location": {}}],
        "layers": {
            "default": {
                "glyph": {
                    "path": {
                        "coordinates": [0, 0, 100, 0, 100, 500, 0, 500],
                        "pointTypes": [0, 0, 0, 0],
                        "contourInfo": [{"endPoint": 3, "isClosed": True}],
                    },
                    "xAdvance": 300,
                    "components": [],
                    "anchors": [],
                    "guidelines": [],
                }
            }
        },
        "customData": {},
    }


async def test_set_glyph_dry_run_does_not_write(writeService):
    result = await writeService.setGlyph("MutatorSans.fontra", "NewGlyph", _glyphPayload(), dryRun=True)
    assert result["dryRun"] is True
    assert result["summary"]["name"] == "NewGlyph"
    assert result["summary"]["layers"]["default"]["bounds"] == [0, 0, 100, 500]
    with pytest.raises(FontServiceError):
        await writeService.getGlyph("MutatorSans.fontra", "NewGlyph")


async def test_set_glyph_writes_and_reads_back(writeService):
    result = await writeService.setGlyph(
        "MutatorSans.fontra", "NewGlyph", _glyphPayload(), codepoints=[ord("N")], dryRun=False
    )
    assert result["written"] is True
    glyph = await writeService.getGlyph("MutatorSans.fontra", "NewGlyph")
    assert glyph["layers"]["default"]["xAdvance"] == 300
    assert glyph["layers"]["default"]["bounds"] == [0, 0, 100, 500]
    glyphMap = (await writeService.listGlyphs("MutatorSans.fontra"))["codepoints"]
    assert glyphMap["NewGlyph"] == [ord("N")]


async def test_set_glyph_overwrites_existing(writeService):
    await writeService.setGlyph("MutatorSans.fontra", "NewGlyph", _glyphPayload(), dryRun=False)
    payload = _glyphPayload()
    payload["layers"]["default"]["glyph"]["xAdvance"] = 500
    await writeService.setGlyph("MutatorSans.fontra", "NewGlyph", payload, dryRun=False)
    glyph = await writeService.getGlyph("MutatorSans.fontra", "NewGlyph")
    assert glyph["layers"]["default"]["xAdvance"] == 500


async def test_set_glyph_requires_writes_flag(service):
    with pytest.raises(FontServiceError, match="Writes are disabled"):
        await service.setGlyph("MutatorSans.fontra", "NewGlyph", _glyphPayload(), dryRun=False)


async def test_set_glyph_reports_dropped_layers(writeService):
    """Regression: writing a single-layer payload silently dropped the other masters."""
    before = await writeService.getGlyph("MutatorSans.fontra", "A")
    masterCount = len(before["layers"])
    assert masterCount >= 4
    payload = await writeService.getGlyphFull("MutatorSans.fontra", "A")
    oneLayer = {
        "name": "A",
        "sources": payload["sources"][:1],
        "layers": {"light-condensed": payload["layers"]["light-condensed"]},
    }
    result = await writeService.setGlyph("MutatorSans.fontra", "A", oneLayer, dryRun=True)
    assert result["droppedLayers"]
    assert "light-condensed" not in result["droppedLayers"]
    assert "warning" in result


async def test_set_glyph_merge_keeps_other_masters(writeService):
    before = await writeService.getGlyph("MutatorSans.fontra", "A")
    masterCount = len(before["layers"])
    payload = await writeService.getGlyphFull("MutatorSans.fontra", "A")
    oneLayer = {
        "name": "A",
        "sources": payload["sources"][:1],
        "layers": {"light-condensed": payload["layers"]["light-condensed"]},
    }
    result = await writeService.setGlyph(
        "MutatorSans.fontra", "A", oneLayer, dryRun=False, mode="merge"
    )
    assert result["droppedLayers"] == []
    after = await writeService.getGlyph("MutatorSans.fontra", "A")
    assert len(after["layers"]) == masterCount


async def test_set_glyph_layer_only_touches_one_layer(writeService):
    before = await writeService.getGlyph("MutatorSans.fontra", "A")
    masterCount = len(before["layers"])
    boldBefore = before["layers"]["bold-condensed"]["xAdvance"]
    layerData = {
        "xAdvance": 999,
        "path": (await writeService.getGlyphFull("MutatorSans.fontra", "A"))["layers"][
            "bold-condensed"
        ]["glyph"]["path"],
    }
    result = await writeService.setGlyphLayer(
        "MutatorSans.fontra", "A", "bold-condensed", layerData, dryRun=False
    )
    assert result["written"] is True
    after = await writeService.getGlyph("MutatorSans.fontra", "A")
    assert len(after["layers"]) == masterCount
    assert after["layers"]["bold-condensed"]["xAdvance"] == 999
    assert after["layers"]["light-condensed"]["xAdvance"] != 999
    assert before["layers"]["bold-condensed"]["xAdvance"] == boldBefore


async def test_set_glyph_layer_patches_only_the_given_fields(writeService):
    """Regression: a layer payload without anchors silently dropped them."""
    await writeService.setAnchors(
        "MutatorSans.fontra", "A", [{"name": "top", "x": 300, "y": 800}],
        layerName="light-condensed", dryRun=False,
    )
    layerData = {
        "xAdvance": 999,
        "path": (await writeService.getGlyphFull("MutatorSans.fontra", "A"))["layers"][
            "bold-condensed"
        ]["glyph"]["path"],
    }
    result = await writeService.setGlyphLayer(
        "MutatorSans.fontra", "A", "light-condensed", layerData, dryRun=False
    )
    assert result["mode"] == "patch"
    assert set(result["patchedFields"]) == {"xAdvance", "path"}
    glyph = await writeService.getGlyph("MutatorSans.fontra", "A")
    assert glyph["layers"]["light-condensed"]["anchors"] == ["top"]
    assert glyph["layers"]["light-condensed"]["xAdvance"] == 999


async def test_set_glyph_layer_replace_mode_clears_other_fields(writeService):
    await writeService.setAnchors(
        "MutatorSans.fontra", "A", [{"name": "top", "x": 300, "y": 800}],
        layerName="light-condensed", dryRun=False,
    )
    layerData = {
        "path": (await writeService.getGlyphFull("MutatorSans.fontra", "A"))["layers"][
            "light-condensed"
        ]["glyph"]["path"],
    }
    await writeService.setGlyphLayer(
        "MutatorSans.fontra", "A", "light-condensed", layerData,
        dryRun=False, mode="replace",
    )
    glyph = await writeService.getGlyph("MutatorSans.fontra", "A")
    assert glyph["layers"]["light-condensed"]["anchors"] == []


async def test_set_glyph_layer_requires_a_known_field(writeService):
    with pytest.raises(FontServiceError, match="none of the writable layer fields"):
        await writeService.setGlyphLayer(
            "MutatorSans.fontra", "A", "light-condensed", {"nonsense": 1}, dryRun=True
        )


async def test_delete_glyph(writeService):
    await writeService.copyGlyph(
        "MutatorSans.fontra", "A", "Scratch", codepoints=[], dryRun=False
    )
    result = await writeService.deleteGlyph(
        "MutatorSans.fontra", "Scratch", dryRun=False
    )
    assert result["written"] is True
    with pytest.raises(FontServiceError):
        await writeService.getGlyph("MutatorSans.fontra", "Scratch")
    glyphMap = (await writeService.listGlyphs("MutatorSans.fontra"))["codepoints"]
    assert "Scratch" not in glyphMap


async def test_delete_glyph_dry_run_keeps_the_glyph(writeService):
    await writeService.copyGlyph(
        "MutatorSans.fontra", "A", "Scratch", codepoints=[], dryRun=False
    )
    result = await writeService.deleteGlyph(
        "MutatorSans.fontra", "Scratch", dryRun=True
    )
    assert result["dryRun"] is True
    glyph = await writeService.getGlyph("MutatorSans.fontra", "Scratch")
    assert glyph["name"] == "Scratch"


async def test_delete_glyph_requires_writes_flag(service):
    with pytest.raises(FontServiceError, match="Writes are disabled"):
        await service.deleteGlyph("MutatorSans.fontra", "A", dryRun=False)


async def test_copy_glyph(writeService):
    result = await writeService.copyGlyph(
        "MutatorSans.fontra", "A", "A_copy", codepoints=[], dryRun=False
    )
    assert result["written"] is True
    source = await writeService.getGlyph("MutatorSans.fontra", "A")
    copy = await writeService.getGlyph("MutatorSans.fontra", "A_copy")
    assert copy["layers"].keys() == source["layers"].keys()


async def test_set_anchors(writeService):
    result = await writeService.setAnchors(
        "MutatorSans.fontra",
        "A",
        [{"name": "top", "x": 300, "y": 800}],
        layerName="light-condensed",
        dryRun=False,
    )
    assert result["written"] is True
    glyph = await writeService.getGlyph("MutatorSans.fontra", "A")
    assert glyph["layers"]["light-condensed"]["anchors"] == ["top"]


async def test_set_anchors_merge_keeps_other_anchors(writeService):
    await writeService.setAnchors(
        "MutatorSans.fontra", "A", [{"name": "top", "x": 300, "y": 800}],
        layerName="light-condensed", dryRun=False,
    )
    await writeService.setAnchors(
        "MutatorSans.fontra", "A", [{"name": "bottom", "x": 300, "y": 0}],
        layerName="light-condensed", replaceExisting=False, dryRun=False,
    )
    glyph = await writeService.getGlyph("MutatorSans.fontra", "A")
    assert sorted(glyph["layers"]["light-condensed"]["anchors"]) == ["bottom", "top"]


async def test_add_component_and_find_glyphs_using(writeService):
    result = await writeService.addComponent(
        "MutatorSans.fontra",
        "Aacute",
        "A",
        transformation={"translateX": 10},
        layerName="light-condensed",
        dryRun=False,
    )
    assert result["written"] is True
    glyph = await writeService.getGlyph("MutatorSans.fontra", "Aacute")
    components = glyph["layers"]["light-condensed"]["components"]
    assert [c["name"] for c in components] == ["A", "acute", "A"]
    assert components[-1]["transformation"]["translateX"] == 10
    users = await writeService.findGlyphsUsing("MutatorSans.fontra", "A")
    assert "Aacute" in users["glyphs"]


async def test_add_component_rejects_unknown_component(writeService):
    with pytest.raises(FontServiceError, match="Component glyph not found"):
        await writeService.addComponent(
            "MutatorSans.fontra", "Aacute", "NoSuchGlyph", dryRun=True
        )


async def test_remove_component(writeService):
    await writeService.removeComponent(
        "MutatorSans.fontra", "Aacute", "acute", layerName="light-condensed", dryRun=False
    )
    glyph = await writeService.getGlyph("MutatorSans.fontra", "Aacute")
    assert [c["name"] for c in glyph["layers"]["light-condensed"]["components"]] == ["A"]


async def test_decompose_glyph_flattens_components(writeService):
    result = await writeService.decomposeGlyph(
        "MutatorSans.fontra", "Aacute", layerName="light-condensed", dryRun=False
    )
    assert result["decomposed"] is True
    glyph = await writeService.getGlyph("MutatorSans.fontra", "Aacute")
    layer = glyph["layers"]["light-condensed"]
    assert layer["components"] == []
    assert layer["numContours"] > 0


async def test_interpolate_glyph(writeService):
    result = await writeService.interpolateGlyph(
        "MutatorSans.fontra",
        "A",
        "light-condensed",
        "bold-condensed",
        0.5,
        newLayerName="mid",
        dryRun=False,
    )
    assert result["written"] is True
    glyph = await writeService.getGlyph("MutatorSans.fontra", "A")
    assert "mid" in glyph["layers"]
    light = glyph["layers"]["light-condensed"]
    bold = glyph["layers"]["bold-condensed"]
    mid = glyph["layers"]["mid"]
    assert mid["numPoints"] == light["numPoints"] == bold["numPoints"]
    assert mid["xAdvance"] == pytest.approx(
        (light["xAdvance"] + bold["xAdvance"]) / 2
    )


async def test_interpolate_glyph_rejects_incompatible_layers(writeService):
    with pytest.raises(FontServiceError):
        await writeService.interpolateGlyph(
            "MutatorSans.fontra", "A", "light-condensed", "bold-condensed", 1.5,
            newLayerName="bad",
        )


async def test_add_source(writeService):
    result = await writeService.addSource(
        "MutatorSans.fontra",
        "A",
        "medium",
        location={"weight": 500, "width": 100},
        layerName="medium",
        baseLayer="light-condensed",
        dryRun=False,
    )
    assert result["written"] is True
    glyph = await writeService.getGlyph("MutatorSans.fontra", "A")
    assert "medium" in glyph["layers"]
    assert any(s["layerName"] == "medium" for s in glyph["sources"])


async def test_add_source_validates_axis_location(writeService):
    with pytest.raises(FontServiceError, match="Unknown axis"):
        await writeService.addSource(
            "MutatorSans.fontra", "A", "bogus", location={"nope": 1}, dryRun=True
        )
    with pytest.raises(FontServiceError, match="outside"):
        await writeService.addSource(
            "MutatorSans.fontra", "A", "bogus", location={"weight": 100000}, dryRun=True
        )


async def test_set_kerning(writeService):
    result = await writeService.setKerning(
        "MutatorSans.fontra",
        {"T / Q": -30},
        sourceIdentifier="light-condensed",
        dryRun=False,
    )
    assert result["written"] is True
    kerning = await writeService.getKerning("MutatorSans.fontra", maxPairs=5000)
    table = next(iter(kerning["sources"].values()))
    assert "T / Q" in table["values"]
    index = table["sourceIdentifiers"].index("light-condensed")
    assert table["values"]["T / Q"][index] == -30


async def test_set_kerning_accepts_pair_objects(writeService):
    result = await writeService.setKerning(
        "MutatorSans.fontra",
        [{"left": "T", "right": "Q", "value": -42}],
        sourceIdentifier="light-condensed",
        dryRun=False,
    )
    assert result["written"] is True
    kerning = await writeService.getKerning("MutatorSans.fontra", maxPairs=5000)
    table = next(iter(kerning["sources"].values()))
    index = table["sourceIdentifiers"].index("light-condensed")
    assert table["values"]["T / Q"][index] == -42


# ----------------------------------------------------------------------
# Part Foundry (component-from-selection + read-only part library)
# ----------------------------------------------------------------------


async def test_component_from_selection_creates_part_and_replaces_contours(writeService):
    """The source keeps its advance; the chosen contours become a part glyph."""
    before = await writeService.getGlyph("MutatorSans.fontra", "A")
    sourceBefore = before["layers"]["light-condensed"]
    assert sourceBefore["numContours"] == 4
    assert sourceBefore["components"] == []

    result = await writeService.componentFromSelection(
        "MutatorSans.fontra",
        "A",
        contourIndices=[0],
        layerName="light-condensed",
        dryRun=False,
    )
    assert result["written"] is True
    assert result["part"] == "_part.A"
    assert result["layers"] == ["light-condensed"]

    part = await writeService.getGlyph("MutatorSans.fontra", "_part.A")
    assert part["layers"]["light-condensed"]["numContours"] == 1
    assert part["layers"]["light-condensed"]["components"] == []

    source = await writeService.getGlyph("MutatorSans.fontra", "A")
    layer = source["layers"]["light-condensed"]
    assert layer["numContours"] == 3
    assert [c["name"] for c in layer["components"]] == ["_part.A"]
    assert layer["xAdvance"] == sourceBefore["xAdvance"]

    users = await writeService.findGlyphsUsing("MutatorSans.fontra", "_part.A")
    assert "A" in users["glyphs"]


async def test_component_from_selection_dry_run_does_not_write(writeService):
    result = await writeService.componentFromSelection(
        "MutatorSans.fontra", "A", [0], layerName="light-condensed", dryRun=True
    )
    assert result["dryRun"] is True
    assert "written" not in result
    glyphMap = await writeService._getHandler("MutatorSans.fontra").getGlyphMap()
    assert "_part.A" not in glyphMap


async def test_component_from_selection_all_layers_is_variable(writeService):
    """With no layer given, every layer that has the contours gets the part."""
    result = await writeService.componentFromSelection(
        "MutatorSans.fontra", "A", [0], dryRun=False
    )
    assert result["written"] is True
    part = await writeService.getGlyph("MutatorSans.fontra", "_part.A")
    # A has 4 contours in 4 masters + a 0-contour support layer, which is skipped
    assert set(part["layers"]) == {
        "light-condensed",
        "light-wide",
        "bold-condensed",
        "bold-wide",
    }
    assert len(part["sources"]) >= 4


async def test_component_from_selection_accepts_connection_anchors(writeService):
    await writeService.componentFromSelection(
        "MutatorSans.fontra",
        "A",
        [0],
        layerName="light-condensed",
        anchors=[{"name": "connect", "x": 100, "y": 0}],
        dryRun=False,
    )
    part = await writeService.getGlyph("MutatorSans.fontra", "_part.A")
    assert part["layers"]["light-condensed"]["anchors"] == ["connect"]


async def test_component_from_selection_requires_writes(service):
    with pytest.raises(FontServiceError, match="Writes are disabled"):
        await service.componentFromSelection("MutatorSans.fontra", "A", [0])


async def test_component_from_selection_rejects_duplicate_name(writeService):
    await writeService.componentFromSelection(
        "MutatorSans.fontra", "A", [0], layerName="light-condensed", dryRun=False
    )
    with pytest.raises(FontServiceError, match="already exists"):
        await writeService.componentFromSelection(
            "MutatorSans.fontra", "A", [1], layerName="light-condensed", dryRun=False
        )


async def test_part_library_lists_parts_and_dependents(service, writeService):
    # On the pristine read-only font there are no parts yet.
    empty = await service.partLibrary("MutatorSans.fontra")
    assert empty["count"] == 0

    await writeService.componentFromSelection(
        "MutatorSans.fontra", "A", [0], layerName="light-condensed", dryRun=False
    )
    lib = await writeService.partLibrary("MutatorSans.fontra")
    assert lib["count"] == 1
    part = lib["parts"][0]
    assert part["name"] == "_part.A"
    assert part["kind"] == "part"
    assert part["nonExporting"] is True
    assert "A" in part["usedBy"]
    assert part["orphan"] is False
    assert lib["summary"]["part"] == 1
    assert lib["summary"]["orphans"] == 0


async def test_part_library_flags_orphans(service, writeService):
    """A part nobody uses is reported as an orphan."""
    # Create a scratch part with no dependents via component-from-selection,
    # then delete the source glyph that was using it.
    await writeService.componentFromSelection(
        "MutatorSans.fontra", "acute", [0], layerName="light-condensed", dryRun=False
    )
    await writeService.deleteGlyph("MutatorSans.fontra", "acute", dryRun=False, force=True)
    lib = await writeService.partLibrary("MutatorSans.fontra")
    part = next(p for p in lib["parts"] if p["name"] == "_part.acute")
    assert part["usedBy"] == []
    assert part["orphan"] is True
    assert lib["summary"]["orphans"] >= 1


# ----------------------------------------------------------------------
# Part health report (read-only)
# ----------------------------------------------------------------------


async def test_part_health_baseline_is_structured(service):
    health = await service.partHealth("MutatorSans.fontra")
    assert health["ok"] is True
    assert health["counts"]["error"] == 0
    # The baseline font exercises several checks.
    assert "deep-nesting" in health["checks"]
    assert "mixed-path-and-components" in health["checks"]
    assert "unreconciled-location" in health["checks"]


async def test_part_health_reports_component_mismatch(writeService):
    await writeService.addComponent(
        "MutatorSans.fontra", "Aacute", "A", layerName="light-condensed", dryRun=False
    )
    health = await writeService.partHealth("MutatorSans.fontra")
    assert health["ok"] is False
    issue = next(
        i for i in health["issues"]
        if i["check"] == "component-mismatch" and i["glyph"] == "Aacute"
    )
    assert "light-condensed" in issue["layers"]


async def test_part_health_reports_mixed_path_and_components(writeService):
    await writeService.addComponent(
        "MutatorSans.fontra", "A", "acute", layerName="light-condensed", dryRun=False
    )
    health = await writeService.partHealth("MutatorSans.fontra")
    assert any(
        i["check"] == "mixed-path-and-components" and i["glyph"] == "A"
        for i in health["issues"]
    )


async def test_part_health_reports_missing_component(writeService):
    await writeService.deleteGlyph("MutatorSans.fontra", "acute", dryRun=False, force=True)
    health = await writeService.partHealth("MutatorSans.fontra")
    assert health["ok"] is False
    assert any(
        i["check"] == "missing-component" and i.get("component") == "acute"
        for i in health["issues"]
    )


async def test_part_health_reports_orphan_part(writeService):
    await writeService.componentFromSelection(
        "MutatorSans.fontra", "acute", [0], layerName="light-condensed", dryRun=False
    )
    await writeService.deleteGlyph("MutatorSans.fontra", "acute", dryRun=False, force=True)
    health = await writeService.partHealth("MutatorSans.fontra")
    assert any(
        i["check"] == "orphan-part" and i["glyph"] == "_part.acute"
        for i in health["issues"]
    )


async def test_part_health_reports_missing_connection_anchor(writeService):
    await writeService.componentFromSelection(
        "MutatorSans.fontra",
        "A",
        [0],
        layerName="light-condensed",
        anchors=[{"name": "_connect", "x": 50, "y": 0}],
        dryRun=False,
    )
    health = await writeService.partHealth("MutatorSans.fontra")
    issue = next(
        i for i in health["issues"]
        if i["check"] == "missing-connection-anchor" and i["glyph"] == "A"
    )
    assert issue["missing"] == ["connect"]


# ----------------------------------------------------------------------
# Recipe planner (suggest-only)
# ----------------------------------------------------------------------


async def test_plan_recipe_is_suggest_only(service):
    plan = await service.planRecipe("MutatorSans.fontra", "A")
    assert plan["writes"] is False
    assert "written" not in plan
    assert plan["found"] is True
    assert plan["existsInFont"] is True
    assert plan["source"]["glyph"] == "V"
    assert plan["source"]["inFont"] is True
    assert plan["steps"]
    for step in plan["steps"]:
        assert {"action", "args", "reason"} <= set(step)


async def test_plan_recipe_reports_missing_parts(service):
    plan = await service.planRecipe("MutatorSans.fontra", "A")
    assert plan["missingParts"] == ["diagonals"]
    assert any(
        s["action"] == "component_from_selection"
        and s["args"]["part_name"] == "_part.diagonals"
        for s in plan["steps"]
    )


async def test_plan_recipe_matches_part_and_snaps_by_anchor(writeService):
    await writeService.componentFromSelection(
        "MutatorSans.fontra",
        "V",
        [0],
        partName="_part.diagonals",
        layerName="light-condensed",
        anchors=[{"name": "_connect", "x": 10, "y": 5}],
        dryRun=False,
    )
    await writeService.setAnchors(
        "MutatorSans.fontra",
        "V",
        [{"name": "connect", "x": 110, "y": 45}],
        layerName="light-condensed",
        dryRun=False,
    )
    plan = await writeService.planRecipe("MutatorSans.fontra", "A")
    match = next(m for m in plan["partMatches"] if m["token"] == "diagonals")
    assert match["part"] == "_part.diagonals"
    assert match["snap"]["partAnchor"] == "_connect"
    assert match["snap"]["baseAnchor"] == "connect"
    assert match["snap"]["suggestedTransformation"] == {
        "translateX": 100,
        "translateY": 40,
    }
    step = next(s for s in plan["steps"] if s["action"] == "add_component")
    assert step["args"]["component_name"] == "_part.diagonals"
    assert step["args"]["transformation"] == {"translateX": 100, "translateY": 40}
    assert "_part.diagonals" in plan["diff"]["missing"]


async def test_plan_recipe_new_glyph_without_source_in_font(service):
    plan = await service.planRecipe("MutatorSans.fontra", "m")
    assert plan["existsInFont"] is False
    assert plan["source"]["inFont"] is False
    assert plan["steps"][0]["action"] == "set_glyph"
    # The missing part is extracted from the glyph being built, not a phantom source.
    step = next(s for s in plan["steps"] if s["action"] == "component_from_selection")
    assert step["args"]["glyph_name"] == "m"


# ----------------------------------------------------------------------
# Align component (anchor snapping, gated write)
# ----------------------------------------------------------------------


async def _connectPartOnV(writeService):
    """Create _part.diagonals with _connect(10,5); put connect(110,45) on A."""
    await writeService.componentFromSelection(
        "MutatorSans.fontra",
        "V",
        [0],
        partName="_part.diagonals",
        layerName="light-condensed",
        anchors=[{"name": "_connect", "x": 10, "y": 5}],
        dryRun=False,
    )
    await writeService.setAnchors(
        "MutatorSans.fontra",
        "A",
        [{"name": "connect", "x": 110, "y": 45}],
        layerName="light-condensed",
        dryRun=False,
    )


async def test_align_component_snaps_to_anchor(writeService):
    await _connectPartOnV(writeService)
    await writeService.addComponent(
        "MutatorSans.fontra", "A", "_part.diagonals",
        layerName="light-condensed", dryRun=False,
    )
    result = await writeService.alignComponent(
        "MutatorSans.fontra", "A", "_part.diagonals",
        anchor="connect", layerName="light-condensed", dryRun=False,
    )
    assert result["written"] is True
    assert result["anchors"] == {"part": "_connect", "base": "connect"}
    assert result["delta"] == {"translateX": 100.0, "translateY": 40.0}
    glyph = await writeService.getGlyph("MutatorSans.fontra", "A")
    component = next(
        c for c in glyph["layers"]["light-condensed"]["components"]
        if c["name"] == "_part.diagonals"
    )
    assert component["transformation"]["translateX"] == 100.0
    assert component["transformation"]["translateY"] == 40.0


async def test_align_component_dry_run_does_not_write(writeService):
    await _connectPartOnV(writeService)
    await writeService.addComponent(
        "MutatorSans.fontra", "A", "_part.diagonals",
        layerName="light-condensed", dryRun=False,
    )
    # anchor=None auto-picks the first _X / X pair.
    result = await writeService.alignComponent(
        "MutatorSans.fontra", "A", "_part.diagonals",
        layerName="light-condensed", dryRun=True,
    )
    assert result["dryRun"] is True
    assert result["anchors"] == {"part": "_connect", "base": "connect"}
    glyph = await writeService.getGlyph("MutatorSans.fontra", "A")
    component = next(
        c for c in glyph["layers"]["light-condensed"]["components"]
        if c["name"] == "_part.diagonals"
    )
    assert component["transformation"].get("translateX", 0) == 0


async def test_align_component_rejects_missing_anchor(writeService):
    await writeService.addComponent(
        "MutatorSans.fontra", "A", "acute",
        layerName="light-condensed", dryRun=False,
    )
    with pytest.raises(FontServiceError, match="_connect"):
        await writeService.alignComponent(
            "MutatorSans.fontra", "A", "acute",
            anchor="connect", layerName="light-condensed",
        )


async def test_align_component_requires_writes(service):
    with pytest.raises(FontServiceError, match="Writes are disabled"):
        await service.alignComponent("MutatorSans.fontra", "A", "acute")


# ----------------------------------------------------------------------
# VARC export
# ----------------------------------------------------------------------

TTF_PATH = REPO_ROOT / "test-py" / "data" / "mutatorsans" / "MutatorSans.ttf"


@pytest.fixture()
def ttfService(tmp_path):
    shutil.copy(TTF_PATH, tmp_path / "MutatorSans.ttf")
    return FontService(root=tmp_path, writesAllowed=True)


async def test_export_varc_dry_run_does_not_write(ttfService):
    result = await ttfService.exportVARC(
        "MutatorSans.ttf", "out.ttf", dryRun=True
    )
    assert result["dryRun"] is True
    assert result["converted"]
    assert result["hasVariations"] is True
    assert not (ttfService.root / "out.ttf").exists()


async def test_export_varc_writes_a_readable_varc_font(ttfService):
    from fontTools.ttLib import TTFont

    result = await ttfService.exportVARC(
        "MutatorSans.ttf", "out.ttf", glyphs=["Aacute", "colon"], dryRun=False
    )
    assert result["written"] is True
    assert result["converted"] == ["Aacute", "colon"]
    outPath = ttfService.root / "out.ttf"
    assert outPath.exists()
    exported = TTFont(outPath)
    assert "VARC" in exported
    assert list(exported["VARC"].table.Coverage.glyphs) == ["Aacute", "colon"]
    # The source font is untouched.
    assert "VARC" not in TTFont(ttfService.root / "MutatorSans.ttf")
    # And Fontra can open the result.
    summary = await ttfService.openFont("out.ttf")
    assert summary["glyphCount"] > 0


async def test_export_varc_rejects_non_ttf(ttfService):
    shutil.copy(
        REPO_ROOT / "test-py" / "data" / "sourcesans" / "SourceSans3-Regular.subset.otf",
        ttfService.root / "SourceSans.otf",
    )
    with pytest.raises(FontServiceError, match=".ttf"):
        await ttfService.exportVARC("SourceSans.otf", "out.ttf", dryRun=True)


async def test_export_varc_rejects_escaping_destination(ttfService):
    with pytest.raises(FontServiceError, match="destination"):
        await ttfService.exportVARC(
            "MutatorSans.ttf", "../../escape.ttf", dryRun=True
        )


async def test_export_varc_rejects_existing_varc(ttfService):
    shutil.copy(
        REPO_ROOT / "test-py" / "data" / "mutatorsans" / "MutatorSans-VARC.ttf",
        ttfService.root / "HasVARC.ttf",
    )
    with pytest.raises(FontServiceError, match="already has a VARC"):
        await ttfService.exportVARC("HasVARC.ttf", "out.ttf", dryRun=True)


async def test_export_varc_requires_writes(tmp_path):
    shutil.copy(TTF_PATH, tmp_path / "MutatorSans.ttf")
    service = FontService(root=tmp_path)
    with pytest.raises(FontServiceError, match="Writes are disabled"):
        await service.exportVARC("MutatorSans.ttf", "out.ttf", dryRun=True)


# ----------------------------------------------------------------------
# Multi-root + CLI + server
# ----------------------------------------------------------------------


def test_multi_root_resolution(tmp_path):
    rootA = tmp_path / "a"
    rootB = tmp_path / "b"
    rootA.mkdir()
    rootB.mkdir()
    shutil.copytree(FONT_PATH, rootB / "MutatorSans.fontra")
    service = FontService(root=f"{rootA}{os.pathsep}{rootB}")
    import asyncio

    result = asyncio.run(service.openFont("MutatorSans.fontra"))
    assert result["unitsPerEm"] == 1000
    listed = service.listFonts()
    assert listed["count"] == 1 and listed["roots"] == [str(rootA), str(rootB)]


def test_resolve_dir_tries_every_root(tmp_path):
    """Regression: a relative dir that was missing from root A aborted the search."""
    rootA = tmp_path / "a"
    rootB = tmp_path / "b"
    rootA.mkdir()
    (rootB / "sub").mkdir(parents=True)
    service = FontService(root=f"{rootA}{os.pathsep}{rootB}")
    resolved = service._resolveDir("sub")
    assert resolved == (rootB / "sub").resolve()


def test_service_has_a_single_set_glyph():
    """Regression: setGlyph was defined twice; the first copy was dead code."""
    import inspect

    from fontra_mcp.service import FontService

    source = inspect.getsource(FontService)
    assert source.count("async def setGlyph(") == 1


def test_cli_glyph_set_without_payload_reports_error():
    """Regression: `glyph set` without --data/--from-file raised a TypeError."""
    from fontra_mcp.cli import main

    with pytest.raises(SystemExit) as excinfo:
        main(["glyph", "set", "some.fontra", "A"])
    assert excinfo.value.code != 0


def test_cli_glyph_set_without_payload_prints_json_error(capsys):
    from fontra_mcp.cli import main

    with pytest.raises(SystemExit):
        main(["glyph", "set", "some.fontra", "A"])
    captured = capsys.readouterr()
    assert "error" in captured.err


def test_mcp_server_lists_tools():
    from fontra_mcp.server import buildServer

    service = FontService(root=REPO_ROOT / "test-common" / "fonts")
    mcp = buildServer(service)
    import asyncio

    tool_names = asyncio.run(mcp.list_tools())
    names = {t.name for t in tool_names}
    for expected in (
        "list_fonts",
        "open_font",
        "get_glyph",
        "get_glyph_full",
        "analyze_glyph",
        "get_design_phase",
        "get_pro_advice",
        "plan_workflow",
        "get_glyph_dna",
        "add_component",
        "set_anchors",
        "copy_glyph",
        "decompose_glyph",
        "interpolate_glyph",
        "add_source",
        "set_kerning",
        "set_glyph_layer",
        "part_library",
        "part_health",
        "plan_recipe",
        "component_from_selection",
        "align_component",
        "export_varc",
    ):
        assert expected in names
    assert len(names) == len(tool_names), "duplicate tool name registered"


def test_mcp_server_prompts_and_resources():
    from fontra_mcp.server import buildServer

    service = FontService(root=REPO_ROOT / "test-common" / "fonts")
    mcp = buildServer(service)
    import asyncio

    prompts = asyncio.run(mcp.list_prompts())
    resources = asyncio.run(mcp.list_resources())
    assert any(p.name == "design_glyph" for p in prompts)
    assert any(p.name == "audit_font" for p in prompts)
    assert any(p.name == "component_workflow" for p in prompts)
    assert any(str(r.uri).startswith("fontra://") for r in resources)
