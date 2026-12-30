import os
import pathlib
import shutil
from contextlib import aclosing

import pytest

from fontra.backends import getFileSystemBackend, newFileSystemBackend
from fontra.backends.copy import copyFont
from fontra.backends.export import (
    cleanUpWorkFolder,
    exportFont,
    safeDestination,
    splitSharedLayers,
)
from fontra.core.classes import (
    FontInfo,
    GlyphSource,
    Layer,
    StaticGlyph,
    VariableGlyph,
    unstructure,
)
from fontra.core.path import PackedPath
from fontra.core.strokeexpand import STROKE_ATTR

dataDir = pathlib.Path(__file__).resolve().parent / "data"


@pytest.fixture
def variableFontPath(tmpdir):
    # Work on a copy, as reading background images may touch the UFOs
    path = pathlib.Path(tmpdir) / "source" / "mutatorsans"
    shutil.copytree(dataDir / "mutatorsans", path)
    return path / "MutatorSans.designspace"


@pytest.fixture
def staticFontPath(tmpdir):
    path = pathlib.Path(tmpdir) / "static-source" / "right-to-left-kerning.ufo"
    shutil.copytree(dataDir / "right-to-left-kerning-ufo" / path.name, path)
    return path


@pytest.fixture
def outFolder(tmpdir):
    path = pathlib.Path(tmpdir) / "out"
    path.mkdir()
    return path


async def getKerningValues(backend):
    # Independent of the order of the sources
    return {
        (kernType, left, right, sourceIdentifier): value
        for kernType, table in (await backend.getKerning()).items()
        for left, rightDict in table.values.items()
        for right, values in rightDict.items()
        for sourceIdentifier, value in zip(table.sourceIdentifiers, values)
        if value is not None
    }


async def getGlyphData(backend, withImageIdentifiers):
    # For each glyph, the shape at each source. Layer names may differ per format.
    glyphs = {}
    for glyphName in await backend.getGlyphMap():
        glyph = await backend.getGlyph(glyphName)
        shapes = []
        for source in glyph.sources:
            layerGlyph = unstructure(glyph.layers[source.layerName].glyph)
            if not withImageIdentifiers and "backgroundImage" in layerGlyph:
                del layerGlyph["backgroundImage"]["identifier"]
            shapes.append(str((source.name, layerGlyph)))
        glyphs[glyphName] = (sorted(shapes), glyph.axes, glyph.customData)
    return glyphs


async def assertSameFont(pathA, pathB, withImageIdentifiers=True):
    backendA = getFileSystemBackend(pathA)
    backendB = getFileSystemBackend(pathB)
    async with aclosing(backendA), aclosing(backendB):
        for name in [
            "UnitsPerEm",
            "Axes",
            "Sources",
            "GlyphMap",
            "GlyphInfos",
            "Features",
            "ConditionalSubstitutions",
        ]:
            dataA = await getattr(backendA, f"get{name}")()
            dataB = await getattr(backendB, f"get{name}")()
            assert dataA == dataB, name
        assert await getKerningValues(backendA) == await getKerningValues(backendB)
        assert await getGlyphData(backendA, withImageIdentifiers) == await getGlyphData(
            backendB, withImageIdentifiers
        )


async def export(sourcePath, destPath):
    async with aclosing(getFileSystemBackend(sourcePath)) as sourceBackend:
        return await exportFont(sourceBackend, destPath)


async def test_variable_font_as_ufo(variableFontPath, outFolder):
    result = await export(variableFontPath, outFolder / "Test.ufo")

    assert result.path == outFolder / "Test UFO"
    assert os.listdir(outFolder) == ["Test UFO"]
    assert len(result.notes) == 2
    assert "5 UFO files" in result.notes[0]
    assert "variable components" in result.notes[1]
    assert len(list(result.path.glob("*.ufo"))) == 5
    await assertSameFont(
        variableFontPath, result.path / "Test.designspace", withImageIdentifiers=False
    )

    # Doing it again doesn't touch the first result
    result = await export(variableFontPath, outFolder / "Test.ufo")
    assert sorted(os.listdir(outFolder)) == ["Test UFO", "Test UFO 1"]


async def test_static_font_as_ufo(staticFontPath, outFolder):
    result = await export(staticFontPath, outFolder / "Test.ufo")
    assert result.path == outFolder / "Test.ufo"
    assert result.notes == []
    assert os.listdir(outFolder) == ["Test.ufo"]
    await assertSameFont(staticFontPath, result.path)


async def test_variable_font_as_rcjk(variableFontPath, outFolder):
    pytest.importorskip("fontra_rcjk")
    result = await export(variableFontPath, outFolder / "Test.rcjk")
    assert os.listdir(outFolder) == ["Test.rcjk"]
    [note] = result.notes
    assert "kerning" in note
    assert "glyph swaps along an axis" in note
    await assertSameFont(variableFontPath, result.path)

    source = getFileSystemBackend(variableFontPath)
    written = getFileSystemBackend(result.path)
    async with aclosing(source), aclosing(written):
        glyph = await source.getGlyph("C")
        identifiers = [
            layer.glyph.backgroundImage.identifier
            for layer in glyph.layers.values()
            if layer.glyph.backgroundImage
        ]
        assert identifiers
        for identifier in identifiers:
            image = await source.getBackgroundImage(identifier)
            assert image is not None
            assert image == await written.getBackgroundImage(identifier)


async def test_static_font_as_rcjk_keeps_kerning(staticFontPath, outFolder):
    pytest.importorskip("fontra_rcjk")
    result = await export(staticFontPath, outFolder / "Test.rcjk")
    async with aclosing(getFileSystemBackend(result.path)) as backend:
        assert await getKerningValues(backend)
    await assertSameFont(staticFontPath, result.path)


async def test_rcjk_edit_glyph_keeps_the_rest(variableFontPath, outFolder):
    pytest.importorskip("fontra_rcjk")
    result = await export(variableFontPath, outFolder / "Test.rcjk")
    async with aclosing(getFileSystemBackend(result.path)) as backend:
        glyphMap = await backend.getGlyphMap()
        glyph = await backend.getGlyph("varcotest1")
        await backend.putGlyph("varcotest1", glyph, glyphMap["varcotest1"])
        await backend.putFontInfo(FontInfo(familyName="Changed"))
    await assertSameFont(variableFontPath, result.path)


async def test_designspace_keeps_font_info(staticFontPath, outFolder):
    result = await export(staticFontPath, outFolder / "Test.designspace")
    async with aclosing(getFileSystemBackend(result.path)) as backend:
        fontInfo = await backend.getFontInfo()
    assert fontInfo.customData["openTypeOS2WeightClass"] == 400


async def test_designspace_keeps_existing_ufos(variableFontPath, outFolder):
    result = await export(variableFontPath, outFolder / "Test.designspace")
    marker = outFolder / "Test_LightCondensed.ufo" / "marker.txt"
    marker.write_text("mine")

    result = await export(variableFontPath, outFolder / "Test.designspace")
    assert marker.read_text() == "mine"
    assert (outFolder / "Test_LightCondensed#1.ufo").is_dir()
    text = result.path.read_text(encoding="utf-8")
    assert 'filename="Test_LightCondensed#1.ufo"' in text
    assert 'filename="Test_LightCondensed.ufo"' not in text
    await assertSameFont(variableFontPath, result.path, withImageIdentifiers=False)


@pytest.mark.parametrize("extension", ["ufo", "designspace", "fontra", "rcjk"])
async def test_failed_export_leaves_nothing(
    variableFontPath, outFolder, extension, monkeypatch
):
    if extension == "rcjk":
        pytest.importorskip("fontra_rcjk")

    async with aclosing(getFileSystemBackend(variableFontPath)) as sourceBackend:
        getGlyph = sourceBackend.getGlyph

        async def failingGetGlyph(glyphName):
            if glyphName == "S":
                raise ValueError("broken glyph")
            return await getGlyph(glyphName)

        monkeypatch.setattr(sourceBackend, "getGlyph", failingGetGlyph)

        destPath = outFolder / f"Test.{extension}"
        with pytest.raises(ValueError, match="broken glyph"):
            await exportFont(sourceBackend, destPath)
        assert os.listdir(outFolder) == []

        destPath.mkdir()
        (destPath / "previous.txt").write_text("previous export")
        with pytest.raises(ValueError, match="broken glyph"):
            await exportFont(sourceBackend, destPath)
        assert os.listdir(outFolder) == [destPath.name]
        assert (destPath / "previous.txt").read_text() == "previous export"


async def test_missing_data_is_reported(variableFontPath, outFolder, monkeypatch):
    from fontra.backends.designspace import DesignspaceBackend

    async def dropKerning(self, kerning):
        pass

    monkeypatch.setattr(DesignspaceBackend, "putKerning", dropKerning)
    result = await export(variableFontPath, outFolder / "Test.designspace")
    assert "kerning pairs" in result.notes[-1]


def test_safeDestination_replaces(tmpdir):
    tmpdir = pathlib.Path(tmpdir)
    filePath = tmpdir / "font.ttf"
    folderPath = tmpdir / "font.ufo"
    for content in ["one", "two"]:
        with safeDestination(filePath) as tmpPath:
            tmpPath.write_text(content)
        with safeDestination(folderPath) as tmpPath:
            tmpPath.mkdir()
            (tmpPath / content).write_text(content)
    assert filePath.read_text() == "two"
    assert os.listdir(folderPath) == ["two"]
    assert sorted(os.listdir(tmpdir)) == ["font.ttf", "font.ufo"]


def test_cleanUpWorkFolder_restores_previous(tmpdir):
    # The export process got killed between moving the old folder away and moving the
    # new one into place
    tmpdir = pathlib.Path(tmpdir)
    workFolder = tmpdir / "work"
    previousPath = workFolder / "previous" / "font.ufo"
    previousPath.mkdir(parents=True)
    (previousPath / "old").write_text("old")
    cleanUpWorkFolder(workFolder, tmpdir / "font.ufo")
    assert os.listdir(tmpdir) == ["font.ufo"]
    assert os.listdir(tmpdir / "font.ufo") == ["old"]
    cleanUpWorkFolder(workFolder, tmpdir / "font.ufo")  # nothing to do


def test_splitSharedLayers():
    glyph = VariableGlyph(
        name="A",
        sources=[
            GlyphSource(name="a", layerName="a"),
            GlyphSource(name="b", layerName="b", location={"wght": 1}),
            GlyphSource(name="c", layerName="b", location={"wght": 2}),
        ],
        layers={
            "a": Layer(glyph=StaticGlyph(xAdvance=1)),
            "b": Layer(glyph=StaticGlyph(xAdvance=2)),
        },
    )
    newGlyph = splitSharedLayers(glyph)
    assert [source.layerName for source in newGlyph.sources] == ["a", "b", "b#1"]
    assert newGlyph.layers["b#1"] == newGlyph.layers["b"]
    assert len(glyph.layers) == 2


async def test_copyFont_is_unchanged_without_notes(variableFontPath, outFolder):
    path = outFolder / "Test.fontra"
    source = getFileSystemBackend(variableFontPath)
    async with aclosing(source), aclosing(newFileSystemBackend(path)) as dest:
        await copyFont(source, dest)
    await assertSameFont(variableFontPath, path)


async def addStrokes(path):
    # Turn the I of all sources into a line with a weight
    async with aclosing(getFileSystemBackend(path)) as backend:
        glyph = await backend.getGlyph("I")
        for i, source in enumerate(glyph.sources):
            attrs = {STROKE_ATTR: {"weight": 50 + 20 * i}}
            glyph.layers[source.layerName].glyph.path = PackedPath.fromUnpackedContours(
                [
                    {
                        "points": [
                            {"x": 100, "y": 0, "attrs": attrs},
                            {"x": 100, "y": 700, "attrs": attrs},
                        ],
                        "isClosed": False,
                    }
                ]
            )
        await backend.putGlyph("I", glyph, [ord("I")])


@pytest.mark.parametrize("extension", ["ufo", "designspace", "rcjk", "fontra"])
async def test_strokes_become_shapes(variableFontPath, outFolder, extension):
    await addStrokes(variableFontPath)
    async with aclosing(getFileSystemBackend(variableFontPath)) as sourceBackend:
        result = await exportFont(sourceBackend, outFolder / f"Test.{extension}")
        # The source font still has the lines
        sourceGlyph = await sourceBackend.getGlyph("I")

    path = result.path
    if extension == "ufo":
        path = path / "Test.designspace"
    async with aclosing(getFileSystemBackend(path)) as backend:
        glyph = await backend.getGlyph("I")

    def getContours(glyph):
        return [
            glyph.layers[source.layerName].glyph.path.unpackedContours()
            for source in glyph.sources
        ]

    strokeNotes = [note for note in result.notes if "stroke weight" in note]
    if extension == "fontra":
        assert strokeNotes == []
        assert getContours(glyph) == getContours(sourceGlyph)
        return

    assert len(strokeNotes) == 1
    assert "1 line with a stroke weight" in strokeNotes[0]
    widths = set()
    for [contour] in getContours(glyph):
        assert contour["isClosed"]
        assert len(contour["points"]) == 4
        assert not any("attrs" in point for point in contour["points"])
        xs = [point["x"] for point in contour["points"]]
        widths.add(max(xs) - min(xs))
    assert widths == {50 + 20 * i for i in range(len(sourceGlyph.sources))}
