import pathlib
import subprocess

import pytest
from fontTools.ufoLib import UFOReaderWriter
from fontTools.ufoLib.glifLib import GlyphSet
from test_backends_designspace import fileNamesFromDir

from fontra.backends import UnknownFileType, getFileSystemBackend, newFileSystemBackend
from fontra.backends.copy import copyFont

mutatorDSPath = (
    pathlib.Path(__file__).resolve().parent
    / "data"
    / "mutatorsans"
    / "MutatorSans.designspace"
)


@pytest.mark.parametrize("glyphNames", [None, ["A", "C", "period"]])
async def test_copyFont(tmpdir, glyphNames):
    tmpdir = pathlib.Path(tmpdir)
    destPath = tmpdir / "MutatorCopy.designspace"
    sourceFont = getFileSystemBackend(mutatorDSPath)
    sourceGlyphNames = sorted(await sourceFont.getGlyphMap())
    destFont = newFileSystemBackend(destPath)
    await copyFont(sourceFont, destFont, glyphNames=glyphNames)
    assert [
        "MutatorCopy.designspace",
        "MutatorCopy_BoldCondensed.ufo",
        "MutatorCopy_BoldWide.ufo",
        "MutatorCopy_LightCondensed.ufo",
        "MutatorCopy_LightCondensedItalic.ufo",
        "MutatorCopy_LightWide.ufo",
    ] == fileNamesFromDir(tmpdir)

    reopenedFont = getFileSystemBackend(destPath)
    reopenedGlyphNames = sorted(await reopenedFont.getGlyphMap())
    if glyphNames is None:
        glyphNames = sourceGlyphNames
    assert glyphNames == reopenedGlyphNames


@pytest.mark.parametrize("fail", [False, True])
async def test_copyFont_writes_contents_once(tmpdir, monkeypatch, fail):
    # Writing contents.plist after each glyph makes copying a large font very slow
    destPath = pathlib.Path(tmpdir) / "MutatorCopy.designspace"
    sourceFont = getFileSystemBackend(mutatorDSPath)
    destFont = newFileSystemBackend(destPath)

    writtenGlyphSets = []
    writeContents = GlyphSet.writeContents

    def countingWriteContents(self):
        writtenGlyphSets.append(len(self.contents))
        writeContents(self)

    monkeypatch.setattr(GlyphSet, "writeContents", countingWriteContents)

    glyphNames = sorted(await sourceFont.getGlyphMap())
    if fail:
        getGlyph = sourceFont.getGlyph
        badGlyphName = glyphNames[5]

        async def failingGetGlyph(glyphName):
            if glyphName == badGlyphName:
                raise ValueError("test")
            return await getGlyph(glyphName)

        monkeypatch.setattr(sourceFont, "getGlyph", failingGetGlyph)
        with pytest.raises(ValueError, match="test"):
            await copyFont(sourceFont, destFont)
        glyphNames = glyphNames[:5]
    else:
        await copyFont(sourceFont, destFont)

    assert len([n for n in writtenGlyphSets if n]) <= len(destFont.ufoLayers)

    # What was written must be complete, also after an error
    reopenedFont = getFileSystemBackend(destPath)
    assert glyphNames == sorted(await reopenedFont.getGlyphMap())

    # Outside of a copy, a new glyph must be saved right away
    glyph = await sourceFont.getGlyph("A")
    await destFont.putGlyph("A.new", glyph, [])
    reopenedFont = getFileSystemBackend(destPath)
    assert "A.new" in await reopenedFont.getGlyphMap()


async def test_copyFont_without_batching(tmpdir, monkeypatch):
    tmpdir = pathlib.Path(tmpdir)
    sourceFont = getFileSystemBackend(mutatorDSPath)
    fileContents = []
    numWrites = []
    writeContents = GlyphSet.writeContents

    def countingWriteContents(self):
        numWrites[-1] += 1
        writeContents(self)

    monkeypatch.setattr(GlyphSet, "writeContents", countingWriteContents)

    for canBatch in [True, False]:
        folder = tmpdir / str(canBatch)
        folder.mkdir()
        destFont = newFileSystemBackend(folder / "Copy.designspace")
        monkeypatch.setattr(destFont, "canBatchGlyphWrites", canBatch)
        numWrites.append(0)
        await copyFont(sourceFont, destFont)
        fileContents.append(
            {
                path.relative_to(folder): path.read_bytes()
                for path in folder.rglob("*")
                if path.is_file()
            }
        )

    assert fileContents[0] == fileContents[1]
    assert numWrites[0] < numWrites[1]


async def test_batchGlyphWrites_nested(tmpdir):
    destPath = pathlib.Path(tmpdir) / "MutatorCopy.designspace"
    sourceFont = getFileSystemBackend(mutatorDSPath)
    destFont = newFileSystemBackend(destPath)
    await copyFont(sourceFont, destFont, glyphNames=["A"])
    glyph = await sourceFont.getGlyph("B")
    with destFont.batchGlyphWrites():
        with destFont.batchGlyphWrites():
            await destFont.putGlyph("B", glyph, [66])
        await destFont.putGlyph("B.alt", glyph, [])
    reopenedFont = getFileSystemBackend(destPath)
    assert ["A", "B", "B.alt"] == sorted(await reopenedFont.getGlyphMap())


def test_fontra_copy(tmpdir):
    tmpdir = pathlib.Path(tmpdir)
    destPath = tmpdir / "MutatorCopy.designspace"
    subprocess.run(["fontra-copy", mutatorDSPath, destPath])
    assert [
        "MutatorCopy.designspace",
        "MutatorCopy_BoldCondensed.ufo",
        "MutatorCopy_BoldWide.ufo",
        "MutatorCopy_LightCondensed.ufo",
        "MutatorCopy_LightCondensedItalic.ufo",
        "MutatorCopy_LightWide.ufo",
    ] == fileNamesFromDir(tmpdir)


def test_fontra_copy_missing_source(tmpdir):
    tmpdir = pathlib.Path(tmpdir)
    destPath = tmpdir / "MutatorCopy.designspace"
    result = subprocess.run(
        ["fontra-copy", tmpdir / "Missing.fontra", destPath],
        capture_output=True,
        text=True,
    )
    assert "the source file does not exist" in result.stderr


def test_fontra_copy_source_dest_match(tmpdir):
    tmpdir = pathlib.Path(tmpdir)
    result = subprocess.run(
        ["fontra-copy", mutatorDSPath, mutatorDSPath],
        capture_output=True,
        text=True,
    )
    assert (
        "the destination file must be different from the source file" in result.stderr
    )


def test_newFileSystemBackend_unknown_filetype():
    with pytest.raises(
        UnknownFileType, match="Can't find backend for files with extension"
    ):
        _ = newFileSystemBackend("test.someunknownextension")


def test_fontra_copy_ufo_rtl_kerning(tmpdir):
    # Round-tripping UFO LTR/RTL kerning via Fontra
    sourcePath = (
        pathlib.Path(__file__).resolve().parent
        / "data"
        / "right-to-left-kerning-ufo"
        / "right-to-left-kerning.ufo"
    )

    destPath = tmpdir / sourcePath.name

    result = subprocess.run(
        ["fontra-copy", sourcePath, destPath],
        capture_output=True,
        text=True,
    )

    if result.returncode:
        print(result.stderr)
        print(result.stdout)
        assert 0, f"subprocess error {result.returncode}"

    sourceReader = UFOReaderWriter(sourcePath)
    destReader = UFOReaderWriter(destPath)

    assert sourceReader.readGroups() == destReader.readGroups()
    assert sourceReader.readKerning() == destReader.readKerning()
