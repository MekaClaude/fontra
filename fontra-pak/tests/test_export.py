"""Export through the function that the export process of the app runs."""

import asyncio
import json
import multiprocessing
import os
import pathlib
import shutil
import time
from contextlib import aclosing

import pytest
from FontraPakMain import exportFontToPath, formatExportNotes, readExportWriteError
from fontTools.pens.boundsPen import BoundsPen
from fontTools.ttLib import TTFont

from fontra.backends import getFileSystemBackend
from fontra.backends.export import cleanUpWorkFolder
from fontra.core.classes import Component
from fontra.core.path import PackedPath

fontsDir = pathlib.Path(__file__).resolve().parents[2] / "test-py" / "data"


@pytest.fixture
def sourcePath(tmp_path):
    shutil.copytree(fontsDir / "mutatorsans", tmp_path / "source")
    return tmp_path / "source" / "MutatorSans.designspace"


def makeCompatible(folder):
    # The masters of the test font have different numbers of points in the O, which is
    # fine for source formats, but not for font files
    for name in ["LightCondensed", "LightCondensedItalic"]:
        shutil.copy(
            folder / "MutatorSansBoldCondensed.ufo" / "glyphs" / "O_.glif",
            folder / f"MutatorSans{name}.ufo" / "glyphs" / "O_.glif",
        )


def startExport(sourcePath, destPath, usePreviousExport=False):
    folder = sourcePath.parent
    # The app holds the other end of this pipe; the export process closes its own
    _, writeEnd = multiprocessing.Pipe(duplex=False)
    process = multiprocessing.get_context("spawn").Process(
        target=exportFontToPath,
        args=(
            sourcePath,
            destPath,
            destPath.suffix[1:],
            folder / "log.txt",
            writeEnd,
            destPath.parent / "work",
            folder / "result.json",
            usePreviousExport,
        ),
    )
    process.start()
    return process


@pytest.mark.parametrize("usePreviousExport", [False, True])
@pytest.mark.parametrize("extension", ["ttf", "otf", "woff2"])
def test_export_font_file(tmp_path, sourcePath, extension, usePreviousExport):
    makeCompatible(sourcePath.parent)
    destPath = tmp_path / "out" / f"Test.{extension}"
    destPath.parent.mkdir()
    process = startExport(sourcePath, destPath, usePreviousExport)
    process.join()
    log = (sourcePath.parent / "log.txt").read_text(encoding="utf-8")
    assert process.exitcode == 0, log
    assert os.listdir(destPath.parent) == [destPath.name]
    result = json.loads((sourcePath.parent / "result.json").read_text("utf-8"))
    assert result["name"] == destPath.name
    assert "italic" in formatExportNotes(result["notes"])


async def addStrokes(sourcePath):
    # Turn the I of all sources into a line with a weight. The J has an I as component.
    async with aclosing(getFileSystemBackend(sourcePath)) as backend:
        fontSources = await backend.getSources()
        for glyphName in ["I", "J"]:
            glyph = await backend.getGlyph(glyphName)
            for source in glyph.sources:
                location = fontSources[source.locationBase].location
                weight = 200 if location.get("weight") == 850 else 40
                attrs = {"fontra.stroke": {"weight": weight}}
                line = [{"x": 150, "y": y, "attrs": attrs} for y in (0, 700)]
                layerGlyph = glyph.layers[source.layerName].glyph
                contours = [{"points": line, "isClosed": False}]
                if glyphName == "J":
                    contours = []
                    layerGlyph.components = [Component(name="I")]
                layerGlyph.path = PackedPath.fromUnpackedContours(contours)
            await backend.putGlyph(glyphName, glyph, [ord(glyphName)])


@pytest.mark.parametrize("usePreviousExport", [False, True])
@pytest.mark.parametrize("extension", ["ttf", "otf", "woff2"])
def test_export_strokes_as_shapes(tmp_path, sourcePath, extension, usePreviousExport):
    makeCompatible(sourcePath.parent)
    asyncio.run(addStrokes(sourcePath))
    destPath = tmp_path / "out" / f"Test.{extension}"
    destPath.parent.mkdir()
    process = startExport(sourcePath, destPath, usePreviousExport)
    process.join()
    log = (sourcePath.parent / "log.txt").read_text(encoding="utf-8")
    assert process.exitcode == 0, log

    font = TTFont(destPath)
    for weight, expectedWidth in [(100, 40), (500, 120), (900, 200)]:
        glyphSet = font.getGlyphSet(location={"wght": weight})
        for glyphName in ["I", "J"]:
            pen = BoundsPen(glyphSet)
            glyphSet[glyphName].draw(pen)
            xMin, yMin, xMax, yMax = pen.bounds
            assert abs(xMax - xMin - expectedWidth) <= 1
            assert (yMin, yMax) == (0, 700)


@pytest.mark.parametrize("usePreviousExport", [False, True])
def test_export_variable_ufo(tmp_path, sourcePath, usePreviousExport):
    destPath = tmp_path / "out" / "Test.ufo"
    destPath.parent.mkdir()
    process = startExport(sourcePath, destPath, usePreviousExport)
    process.join()
    assert process.exitcode == 0
    assert os.listdir(destPath.parent) == ["Test UFO"]
    result = json.loads((sourcePath.parent / "result.json").read_text("utf-8"))
    assert result["name"] == "Test UFO"
    # The text of a note, and not only its first letter
    assert all(note in formatExportNotes(result["notes"]) for note in result["notes"])
    assert "separate steps: a, b." in formatExportNotes([["separate steps: %0.", "a, b"]])


def test_failed_export(tmp_path, sourcePath):
    destPath = tmp_path / "out" / "Test.ttf"
    destPath.parent.mkdir()
    glifPath = sourcePath.parent / "MutatorSansLightCondensed.ufo/glyphs/S_.glif"
    glifPath.write_text("not a glyph")
    process = startExport(sourcePath, destPath)
    process.join()
    assert process.exitcode
    assert os.listdir(destPath.parent) == []
    # Not a problem with a file or folder, so the message shows the end of the log
    assert readExportWriteError(sourcePath.parent / "result.json") is None


def test_export_explains_what_is_wrong_with_the_folder(tmp_path, sourcePath):
    (tmp_path / "out").write_text("not a folder")
    process = startExport(sourcePath, tmp_path / "out" / "Test.ufo")
    process.join()
    assert process.exitcode
    explanation = readExportWriteError(sourcePath.parent / "result.json")
    assert f"in the folder “{tmp_path}”" in explanation


def test_cancelled_export(tmp_path, sourcePath):
    destPath = tmp_path / "out" / "Test.rcjk"
    destPath.mkdir(parents=True)
    (destPath / "previous.txt").write_text("previous export")
    workFolder = destPath.parent / "work"
    process = startExport(sourcePath, destPath)
    while not list(workFolder.glob("new/*/characterGlyph/*.glif")):
        assert process.is_alive()
        time.sleep(0.01)
    process.terminate()  # what cancelling amounts to on Windows
    process.join()
    assert workFolder.exists()
    cleanUpWorkFolder(workFolder, destPath)
    assert os.listdir(destPath.parent) == ["Test.rcjk"]
    assert os.listdir(destPath) == ["previous.txt"]
