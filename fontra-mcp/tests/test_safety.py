"""An agent must not be able to damage a font, also while it is open in the app."""

import asyncio
import json
import os
import pathlib
import shutil

import pytest

from fontra_mcp.service import FontService, FontServiceError

REPO_ROOT = pathlib.Path(__file__).resolve().parents[2]
FONTRA_FONT = REPO_ROOT / "test-common" / "fonts" / "MutatorSans.fontra"
DESIGNSPACE_FOLDER = REPO_ROOT / "test-py" / "data" / "mutatorsans"
LAYER = "light-condensed"


@pytest.fixture(params=["MutatorSans.fontra", "MutatorSans.designspace"])
def font(request, tmp_path):
    if request.param.endswith(".fontra"):
        shutil.copytree(FONTRA_FONT, tmp_path / request.param)
    else:
        for path in DESIGNSPACE_FOLDER.glob("*.ufo"):
            shutil.copytree(path, tmp_path / path.name)
        shutil.copy(DESIGNSPACE_FOLDER / request.param, tmp_path)
    return request.param


@pytest.fixture()
def agent(tmp_path, font):
    return FontService(root=tmp_path, writesAllowed=True)


@pytest.fixture()
def app(tmp_path, font):
    """Another program that writes in the same font, as the app does"""
    return FontService(root=tmp_path, writesAllowed=True)


def snapshot(folder: pathlib.Path) -> dict:
    return {p: p.read_bytes() for p in sorted(folder.rglob("*")) if p.is_file()}


async def firstLayer(service, font, glyphName):
    glyph = await service.getGlyph(font, glyphName)
    name = glyph["sources"][0]["layerName"]
    return name, glyph["layers"][name]


async def test_agent_sees_edits_of_the_app(font, agent, app):
    name, before = await firstLayer(agent, font, "H")
    await app.setGlyphLayer(font, "H", name, {"xAdvance": 999}, dryRun=False)
    _, after = await firstLayer(agent, font, "H")
    assert before["xAdvance"] != 999
    assert after["xAdvance"] == 999


async def test_agent_write_keeps_edits_of_the_app(font, agent, app):
    name, _ = await firstLayer(agent, font, "H")
    await app.setGlyphLayer(font, "H", name, {"xAdvance": 999}, dryRun=False)
    await agent.setAnchors(font, "H", [{"name": "top", "x": 1, "y": 2}], dryRun=False)
    _, layer = await firstLayer(app, font, "H")
    assert layer["xAdvance"] == 999
    assert layer["anchors"] == ["top"]


async def test_agent_cannot_write_back_an_old_version(font, agent, app):
    old = await agent.getGlyphFull(font, "H")
    name = old["sources"][0]["layerName"]
    await app.setGlyphLayer(font, "H", name, {"xAdvance": 999}, dryRun=False)
    with pytest.raises(FontServiceError, match="changed by someone else"):
        await agent.setGlyph(font, "H", old, dryRun=False)
    with pytest.raises(FontServiceError, match="changed by someone else"):
        await agent.setGlyphLayer(font, "H", name, {"xAdvance": 5}, dryRun=False)
    assert (await firstLayer(app, font, "H"))[1]["xAdvance"] == 999
    # After reading it again, it can
    new = await agent.getGlyphFull(font, "H")
    assert (await agent.setGlyph(font, "H", new, dryRun=False))["written"]


async def test_kerning_of_the_app_is_kept(font, agent, app):
    await agent.getKerning(font)
    await app.setKerning(font, {"H / H": -77}, dryRun=False)
    await agent.setKerning(font, {"H / O": -5}, dryRun=False)
    kerning = await app.getKerning(font, maxPairs=5000)
    values = next(iter(kerning["sources"].values()))["values"]
    assert -77 in values["H / H"]
    assert -5 in values["H / O"]


async def test_calls_at_the_same_time_dont_lose_each_other(font, agent):
    await asyncio.gather(
        *[
            agent.setAnchors(
                font,
                "H",
                [{"name": f"a{i}", "x": i, "y": 0}],
                replaceExisting=False,
                dryRun=False,
            )
            for i in range(8)
        ]
    )
    _, layer = await firstLayer(agent, font, "H")
    assert sorted(layer["anchors"]) == [f"a{i}" for i in range(8)]


async def test_undo_brings_glyphs_back(font, agent, tmp_path):
    before = {n: await agent.getGlyphFull(font, n) for n in ("H", "O", "acute")}
    name = before["H"]["sources"][0]["layerName"]
    await agent.setGlyphLayer(font, "H", name, {"xAdvance": 5}, dryRun=False)
    await agent.deleteGlyph(font, "acute", dryRun=False, force=True)
    await agent.copyGlyph(font, "O", "O.new", codepoints=[0x2B55], dryRun=False)
    listed = await agent.listChanges(font)
    assert [c["changed"] for c in listed["changes"]] == [["O.new"], ["acute"], ["H"]]

    # Another server, for example after a restart
    later = FontService(root=tmp_path, writesAllowed=True)
    preview = await later.undoChanges(font, steps=3)
    assert preview["dryRun"] and "written" not in preview
    assert (await later.undoChanges(font, steps=3, dryRun=False))["written"]
    fresh = FontService(root=tmp_path)
    for glyphName, glyph in before.items():
        assert await fresh.getGlyphFull(font, glyphName) == glyph
    listing = (await fresh.listGlyphs(font))["codepoints"]
    assert "O.new" not in listing
    assert listing["acute"] == [0xB4]
    with pytest.raises(FontServiceError, match="nothing to undo"):
        await later.undoChanges(font)


async def test_undo_brings_kerning_back(font, agent):
    before = await agent.getKerning(font, maxPairs=5000)
    await agent.setKerning(
        font,
        {"H / H": -7, "T / A": None},
        addToGroupsSide1={"Hs": ["H", "N"]},
        dryRun=False,
    )
    assert await agent.getKerning(font, maxPairs=5000) != before
    await agent.undoChanges(font, dryRun=False)
    assert await agent.getKerning(font, maxPairs=5000) == before


async def test_undo_the_undo(font, agent):
    name, _ = await firstLayer(agent, font, "H")
    await agent.setGlyphLayer(font, "H", name, {"xAdvance": 5}, dryRun=False)
    undo = await agent.undoChanges(font, dryRun=False)
    assert (await firstLayer(agent, font, "H"))[1]["xAdvance"] != 5
    await agent.undoChanges(font, changeId=undo["changeId"], dryRun=False)
    assert (await firstLayer(agent, font, "H"))[1]["xAdvance"] == 5
    # And the first change can be undone again
    await agent.undoChanges(font, dryRun=False)
    assert (await firstLayer(agent, font, "H"))[1]["xAdvance"] != 5


async def test_undo_keeps_later_edits_of_the_app(font, agent, app):
    name, _ = await firstLayer(agent, font, "H")
    await agent.setGlyphLayer(font, "H", name, {"xAdvance": 5}, dryRun=False)
    await app.setGlyphLayer(font, "H", name, {"xAdvance": 999}, dryRun=False)
    assert (await agent.undoChanges(font, changeId=1))["conflicts"] == ["H"]
    with pytest.raises(FontServiceError, match="Nothing was undone"):
        await agent.undoChanges(font, changeId=1, dryRun=False)
    assert (await firstLayer(app, font, "H"))[1]["xAdvance"] == 999


async def test_undo_a_new_master(tmp_path):
    shutil.copytree(FONTRA_FONT, tmp_path / "Font.fontra")
    agent = FontService(root=tmp_path, writesAllowed=True)
    before = await agent.getSources("Font.fontra")
    await agent.addSource(
        "Font.fontra", "H", "Middle", location={"weight": 500}, dryRun=False
    )
    assert await agent.getSources("Font.fontra") != before
    await agent.undoChanges("Font.fontra", dryRun=False)
    assert await agent.getSources("Font.fontra") == before


async def test_no_write_without_history(tmp_path):
    shutil.copytree(FONTRA_FONT, tmp_path / "Font.fontra")
    blocked = tmp_path / "history"
    blocked.write_text("a file, so no folder can be made here")
    agent = FontService(root=tmp_path, writesAllowed=True, historyRoot=blocked)
    before = snapshot(tmp_path / "Font.fontra")
    with pytest.raises(OSError):
        await agent.setAnchors("Font.fontra", "H", [], dryRun=False)
    assert snapshot(tmp_path / "Font.fontra") == before


async def test_reading_and_previews_change_no_file(font, agent, tmp_path):
    before = snapshot(tmp_path)
    await agent.drawGlyphs(font, text="HAMBURG")
    await agent.getSpacing(font, ["H", "O"])
    await agent.setSpacing(font, {"H": {"left": 1}})
    await agent.buildGlyph(font, "Oacute", "O", ["acute"])
    await agent.setKerning(font, {"H / H": -7})
    await agent.deleteGlyph(font, "Aacute")
    await agent.checkGlyphs(font)
    await agent.partHealth(font)
    assert snapshot(tmp_path) == before


async def test_delete_a_glyph_that_is_used(font, agent):
    with pytest.raises(FontServiceError, match="used as a component by Aacute"):
        await agent.deleteGlyph(font, "acute", dryRun=False)


async def test_numbers_must_be_finite(font, agent):
    name, _ = await firstLayer(agent, font, "H")
    with pytest.raises(FontServiceError, match="finite"):
        await agent.setGlyphLayer(
            font, "H", name, {"xAdvance": float("nan")}, dryRun=False
        )


@pytest.mark.parametrize("pair", ["H / nope", "@nope / H"])
async def test_kerning_of_unknown_glyphs(font, agent, pair):
    with pytest.raises(FontServiceError, match="not in the font"):
        await agent.setKerning(font, {pair: -10}, dryRun=False)


async def test_kerning_value_must_be_reasonable(font, agent):
    with pytest.raises(FontServiceError, match="not a kerning value"):
        await agent.setKerning(font, {"H / H": -5000}, dryRun=False)


# ----------------------------------------------------------------------
# Folders
# ----------------------------------------------------------------------


def makeRoot(tmp_path):
    root = tmp_path / "root"
    outside = tmp_path / "outside"
    root.mkdir()
    outside.mkdir()
    return root, outside


async def test_link_out_of_the_root(tmp_path):
    root, outside = makeRoot(tmp_path)
    shutil.copytree(FONTRA_FONT, outside / "Font.fontra")
    try:
        os.symlink(outside / "Font.fontra", root / "Font.fontra")
    except OSError:
        pytest.skip("can't make links here")
    for path in ("Font.fontra", str(root / "Font.fontra")):
        with pytest.raises(FontServiceError, match="escapes"):
            await FontService(root=root).openFont(path)


async def test_designspace_with_sources_outside_the_root(tmp_path):
    root, outside = makeRoot(tmp_path)
    for path in DESIGNSPACE_FOLDER.glob("*.ufo"):
        shutil.copytree(path, outside / path.name)
    text = (DESIGNSPACE_FOLDER / "MutatorSans.designspace").read_text()
    text = text.replace('filename="', 'filename="../outside/')
    (root / "Font.designspace").write_text(text)
    with pytest.raises(FontServiceError, match="outside the MCP roots"):
        await FontService(root=root).openFont("Font.designspace")


async def test_workflow_with_input_outside_the_root(tmp_path):
    root, outside = makeRoot(tmp_path)
    shutil.copytree(FONTRA_FONT, outside / "Font.fontra")
    (root / "flow.yaml").write_text(
        "steps:\n- input: fontra-read\n  source: ../outside/Font.fontra\n"
    )
    with pytest.raises(FontServiceError, match="outside the MCP roots"):
        await FontService(root=root).openFont("flow.yaml")


async def test_export_varc_does_not_overwrite(tmp_path):
    shutil.copy(DESIGNSPACE_FOLDER / "MutatorSans.ttf", tmp_path)
    (tmp_path / "mine.ttf").write_text("important")
    agent = FontService(root=tmp_path, writesAllowed=True)
    with pytest.raises(FontServiceError, match="exists already"):
        await agent.exportVARC("MutatorSans.ttf", "mine.ttf", dryRun=False)
    assert (tmp_path / "mine.ttf").read_text() == "important"


async def test_file_that_is_still_being_written(tmp_path):
    """The app writes a file in pieces; wait until it is complete"""
    shutil.copytree(FONTRA_FONT, tmp_path / "Font.fontra")
    agent = FontService(root=tmp_path, writesAllowed=True)
    await agent.getGlyph("Font.fontra", "H")
    path = next((tmp_path / "Font.fontra" / "glyphs").glob("H^*.json"))
    data = json.loads(path.read_text())
    data["layers"][LAYER]["glyph"]["xAdvance"] = 999
    text = json.dumps(data)

    async def write():
        path.write_text(text[:200])
        await asyncio.sleep(0.05)
        path.write_text(text)

    task = asyncio.create_task(write())
    await asyncio.sleep(0.01)
    glyph = await agent.getGlyph("Font.fontra", "H")
    await task
    assert glyph["layers"][LAYER]["xAdvance"] == 999
