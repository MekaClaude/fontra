"""Export through the function that the export process of the app runs."""

import json
import multiprocessing
import os
import pathlib
import shutil
import time

import pytest
from fontra.backends.export import cleanUpWorkFolder
from FontraPakMain import exportFontToPath

fontsDir = pathlib.Path(__file__).resolve().parents[2] / "test-py" / "data"


@pytest.fixture
def sourcePath(tmp_path):
    shutil.copytree(fontsDir / "mutatorsans", tmp_path / "source")
    return tmp_path / "source" / "MutatorSans.designspace"


def startExport(sourcePath, destPath):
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
        ),
    )
    process.start()
    return process


@pytest.mark.parametrize("extension", ["ttf", "otf", "woff2"])
def test_export_font_file(tmp_path, sourcePath, extension):
    # The masters of the test font have different numbers of points in the O, which is
    # fine for source formats, but not for font files
    folder = sourcePath.parent
    for name in ["LightCondensed", "LightCondensedItalic"]:
        shutil.copy(
            folder / "MutatorSansBoldCondensed.ufo" / "glyphs" / "O_.glif",
            folder / f"MutatorSans{name}.ufo" / "glyphs" / "O_.glif",
        )

    destPath = tmp_path / "out" / f"Test.{extension}"
    destPath.parent.mkdir()
    process = startExport(sourcePath, destPath)
    process.join()
    log = (sourcePath.parent / "log.txt").read_text(encoding="utf-8")
    assert process.exitcode == 0, log
    assert os.listdir(destPath.parent) == [destPath.name]
    result = json.loads((sourcePath.parent / "result.json").read_text("utf-8"))
    assert result["name"] == destPath.name
    assert "italic" in result["notes"][0]


def test_export_variable_ufo(tmp_path, sourcePath):
    destPath = tmp_path / "out" / "Test.ufo"
    destPath.parent.mkdir()
    process = startExport(sourcePath, destPath)
    process.join()
    assert process.exitcode == 0
    assert os.listdir(destPath.parent) == ["Test UFO"]
    result = json.loads((sourcePath.parent / "result.json").read_text("utf-8"))
    assert result["name"] == "Test UFO"


def test_failed_export(tmp_path, sourcePath):
    destPath = tmp_path / "out" / "Test.ttf"
    destPath.parent.mkdir()
    glifPath = sourcePath.parent / "MutatorSansLightCondensed.ufo/glyphs/S_.glif"
    glifPath.write_text("not a glyph")
    process = startExport(sourcePath, destPath)
    process.join()
    assert process.exitcode
    assert os.listdir(destPath.parent) == []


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
