"""Pictures, spacing, accents and checks."""

import io
import pathlib
import shutil

import pytest
from PIL import Image

from fontra_mcp.service import FontService, FontServiceError

REPO_ROOT = pathlib.Path(__file__).resolve().parents[2]
FONT = "MutatorSans.fontra"
MASTERS = ["light-condensed", "bold-condensed", "light-wide", "bold-wide"]


@pytest.fixture()
def service(tmp_path):
    shutil.copytree(REPO_ROOT / "test-common" / "fonts" / FONT, tmp_path / FONT)
    return FontService(root=tmp_path, writesAllowed=True)


def ink(png) -> int:
    image = Image.open(io.BytesIO(png)).convert("L")
    return sum(image.histogram()[:40])


async def test_draw_text(service):
    png, info = await service.drawGlyphs(FONT, text="HAÜ")
    assert png.startswith(b"\x89PNG")
    assert info["rows"][0] == "LightCondensed"
    assert len(info["rows"]) == 4  # H and A have no italic master
    assert info["charactersWithoutGlyph"] == ["Ü"]


async def test_draw_shows_the_right_master(service):
    light, _ = await service.drawGlyphs(FONT, text="H", masters=["LightWide"], size=300)
    bold, _ = await service.drawGlyphs(FONT, text="H", masters=["bold-wide"], size=300)
    middle, _ = await service.drawGlyphs(
        FONT, text="H", location={"weight": 500, "width": 1000}, size=300
    )
    assert ink(light) < ink(middle) < ink(bold)


async def test_draw_shows_a_hole_where_directions_differ(service):
    def square(points):
        return {"points": [{"x": x, "y": y} for x, y in points], "isClosed": True}

    outer = [(0, 0), (600, 0), (600, 600), (0, 600)]
    inner = [(200, 200), (400, 200), (400, 400), (200, 400)]
    sizes = []
    for inside in (inner, inner[::-1]):
        path = {"contours": [square(outer), square(inside)]}
        await service.setGlyph(
            FONT,
            "test",
            {
                "name": "test",
                "sources": [{"name": "", "layerName": "a"}],
                "layers": {"a": {"glyph": {"xAdvance": 600, "path": path}}},
            },
            dryRun=False,
        )
        png, _ = await service.drawGlyphs(FONT, glyphs=["test"], size=300)
        sizes.append(ink(png))
    assert sizes[1] == pytest.approx(sizes[0] * 8 / 9, rel=0.03)


async def test_draw_points_and_kerning(service):
    png, _ = await service.drawGlyphs(
        FONT, glyphs=["S"], masters=[MASTERS[0]], points=True
    )
    assert Image.open(io.BytesIO(png)).height > 500
    kerned, _ = await service.drawGlyphs(
        FONT, text="TA", masters=["LightWide"], size=200
    )
    loose, _ = await service.drawGlyphs(
        FONT, text="TA", masters=["LightWide"], size=200, kerning=False
    )
    widths = [Image.open(io.BytesIO(p)).width for p in (kerned, loose)]
    assert widths[1] - widths[0] == pytest.approx(43, abs=1)  # 215 units


@pytest.mark.parametrize(
    "args", [{}, {"text": "A", "glyphs": ["A"]}, {"text": "A", "masters": ["x"]}]
)
async def test_draw_bad_arguments(service, args):
    with pytest.raises(FontServiceError):
        await service.drawGlyphs(FONT, **args)


async def test_spacing_counts_components(service):
    spacing = (await service.getSpacing(FONT, ["Q", "O"]))["spacing"]
    assert (
        spacing["Q"]["light-condensed"][0] == spacing["O"]["light-condensed"][0] == 50
    )


async def test_set_spacing_and_accents_follow(service):
    before = (await service.getSpacing(FONT, ["A", "Aacute"], ["light-wide"]))[
        "spacing"
    ]
    aacute = await service.getGlyph(FONT, "Aacute")
    result = await service.setSpacing(
        FONT, {"A": {"LightWide": {"left": 40, "right": 45}}}, dryRun=False
    )
    assert result["after"]["A"]["light-wide"] == [40, 45, 1175]
    assert "Aacute" in result["updatedComposites"]
    after = (await service.getSpacing(FONT, ["A", "Aacute"]))["spacing"]
    assert after["Aacute"]["light-wide"] == [40, 45, 1175]
    assert before["Aacute"]["light-wide"] == [50, 50, 1190]
    # The accent moved with the A
    x = [
        glyph["layers"]["light-wide"]["components"][1]["transformation"]["translateX"]
        for glyph in (aacute, await service.getGlyph(FONT, "Aacute"))
    ]
    assert x[1] - x[0] == -10
    # Undoing takes one step
    await service.undoChanges(FONT, dryRun=False)
    assert (await service.getSpacing(FONT, ["A", "Aacute"], ["light-wide"]))[
        "spacing"
    ] == before


async def test_set_spacing_of_the_space(service):
    await service.setSpacing(FONT, {"space": {"advance": 222}}, dryRun=False)
    spacing = (await service.getSpacing(FONT, ["space"]))["spacing"]["space"]
    assert {tuple(v) for v in spacing.values()} == {(None, None, 222)}
    with pytest.raises(FontServiceError, match="has no sides"):
        await service.setSpacing(FONT, {"space": {"left": 10}})


async def test_build_glyph_in_all_masters(service):
    result = await service.buildGlyph(
        FONT, "Eacute", "E", ["acute"], codepoints=[0xC9], dryRun=False
    )
    assert "problems" not in result
    glyph = await service.getGlyph(FONT, "Eacute")
    # Without the in-between master of E: it only shapes E itself
    assert sorted(glyph["layers"]) == sorted(MASTERS)
    base = await service.getGlyph(FONT, "E")
    for name in MASTERS:
        assert glyph["layers"][name]["xAdvance"] == base["layers"][name]["xAdvance"]
        [info] = result["placement"][name]
        assert info["placedBy"] == "center"
        assert info["gap"] == 30
    with pytest.raises(FontServiceError, match="exists already"):
        await service.buildGlyph(FONT, "Eacute", "E", ["acute"])


async def test_build_glyph_with_anchors_and_offsets(service):
    await service.setAnchors(
        FONT,
        "acute",
        [{"name": "_top", "x": 100, "y": 700}],
        layerName="light-condensed",
        dryRun=False,
    )
    mark = {"name": "acute", "x": 5, "y": {"light-condensed": 7}}
    result = await service.buildGlyph(FONT, "Eacute", "E", [mark])
    info = result["placement"]["light-condensed"][0]
    # E has "top" at 207, 746
    assert (info["x"], info["y"], info["placedBy"]) == (112, 53, "anchor top")
    assert result["placement"]["bold-wide"][0]["placedBy"] == "center"


async def test_decompose_takes_each_master_from_itself(service):
    before = (await service.getSpacing(FONT, ["Aacute"]))["spacing"]
    await service.decomposeGlyph(FONT, "Aacute", dryRun=False)
    glyph = await service.getGlyph(FONT, "Aacute")
    assert all(not layer["components"] for layer in glyph["layers"].values())
    assert (await service.getSpacing(FONT, ["Aacute"]))["spacing"] == before


async def test_add_component_in_all_masters(service):
    result = await service.addComponent(FONT, "A.new", "A", dryRun=False)
    assert "problems" not in result
    glyph = await service.getGlyph(FONT, "A.new")
    original = await service.getGlyph(FONT, "A")
    for name in MASTERS:
        assert len(glyph["layers"][name]["components"]) == 1
        assert glyph["layers"][name]["xAdvance"] == original["layers"][name]["xAdvance"]
    await service.removeComponent(FONT, "A.new", "A", dryRun=False)
    glyph = await service.getGlyph(FONT, "A.new")
    assert not any(layer["components"] for layer in glyph["layers"].values())


async def test_problems_are_reported(service):
    glyph = await service.getGlyphFull(FONT, "H")
    glyph["layers"]["bold-wide"]["glyph"]["path"]["contours"].pop()
    result = await service.setGlyph(FONT, "H", glyph)
    assert "don't interpolate" in result["problems"][0]

    glyph = await service.getGlyphFull(FONT, "H")
    for layer in glyph["layers"].values():
        layer["glyph"]["path"]["contours"][0]["points"].reverse()
    result = await service.setGlyph(FONT, "H", glyph, codepoints=[ord("A")])
    assert any("different directions" in p for p in result["problems"])
    assert any("also assigned to A" in p for p in result["problems"])


async def test_check_glyphs(service):
    # The italic master of the period has another number of points, which is fine:
    # italic is an on/off axis
    result = await service.checkGlyphs(FONT)
    assert result["problems"] == {}
    assert result["checked"] == 54


async def test_analyze_measures_the_chosen_master(service):
    light = await service.analyzeGlyph(FONT, "H")
    bold = await service.analyzeGlyph(FONT, "H", layerName="BoldCondensed")
    assert light["layer"] == "light-condensed"
    assert bold["layer"] == "bold-condensed"

    def firstStem(analysis):
        start, end = analysis["measured"]["horizontal"][1]["ink"][0]
        return end - start

    assert firstStem(light) == 40
    assert firstStem(bold) > 200


async def test_tools_say_what_they_do(service):
    from fontra_mcp.server import buildServer

    tools = {t.name: t.annotations for t in await buildServer(service).list_tools()}
    assert tools["draw_glyphs"].readOnlyHint
    assert not tools["set_spacing"].readOnlyHint
    assert not tools["set_spacing"].destructiveHint
    assert tools["delete_glyph"].destructiveHint


async def test_draw_tool_returns_an_image(service):
    from fontra_mcp.server import buildServer

    result = await buildServer(service).call_tool(
        "draw_glyphs", {"font": FONT, "text": "HA"}
    )
    content = result[0] if isinstance(result, tuple) else result
    assert [c.type for c in content] == ["image", "text"]
