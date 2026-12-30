import pathlib
import shutil
import zipfile
from contextlib import aclosing

import pytest

from fontra.backends import getFileSystemBackend, newFileSystemBackend
from fontra.backends.copy import copyFont
from fontra.core.projectfolder import (
    getMissingFeatures,
    getPathInProjectFolder,
    getProjectFolder,
    getSubFolder,
    moveIntoProjectFolder,
    getProjectContents,
    packProject,
)
from fontra.core.versions import FontVersions, VersionsError

repoDir = pathlib.Path(__file__).resolve().parent.parent
fontraPath = repoDir / "test-common" / "fonts" / "MutatorSans.fontra"

ufoPath = repoDir / "test-py/data/mutatorsans/MutatorSansLightCondensed.ufo"

sketch = {"version": 1, "strokes": [{"color": "#FF5470", "width": 24, "points": "0,0"}]}


async def makeFont(path):
    """A small font with sketches, a text and grid settings"""
    if path.suffix == ".ufo":
        shutil.copytree(ufoPath, path)
    else:
        async with aclosing(getFileSystemBackend(fontraPath)) as source:
            async with aclosing(newFileSystemBackend(path)) as font:
                await copyFont(source, font, glyphNames=["A", "B"])
    async with aclosing(getFileSystemBackend(path)) as font:
        await font.putCustomData(
            {
                "fontra.sketches": {"version": 1, "glyphs": {"Q": sketch}},
                "fontra.canvasTexts": {
                    "version": 1,
                    "pieces": {"5": {"x": 0, "y": 0, "text": "Hé"}},
                },
                "fontra.controlGrid": {"version": 1, "columnLines": 9},
            }
        )
        glyph = await font.getGlyph("A")
        glyph.customData["fontra.sketch"] = sketch
        glyph.customData["other"] = 1
        await font.putGlyph("A", glyph, [65])


@pytest.fixture(params=["fontra", "designspace", "ufo", "rcjk"])
async def fontPath(request, tmp_path):
    if request.param == "rcjk":
        pytest.importorskip("fontra_rcjk")
    folder = tmp_path / "fonts"
    folder.mkdir()
    path = folder / f"Été.{request.param}"
    await makeFont(path)
    return path


async def readFont(path):
    async with aclosing(getFileSystemBackend(path)) as font:
        return await font.getCustomData(), (await font.getGlyph("A")).customData


def listFolder(folder):
    return sorted(path.name for path in folder.iterdir())


def unpack(path, folder):
    with zipfile.ZipFile(path) as zipFile:
        assert zipFile.testzip() is None
        zipFile.extractall(folder)
    (root,) = folder.iterdir()
    return root


async def test_customDataSurvives(fontPath):
    # Opened again: this is what is on disk
    fontData, glyphData = await readFont(fontPath)
    assert glyphData["fontra.sketch"] == sketch
    assert glyphData["other"] == 1
    assert fontData["fontra.sketches"]["glyphs"] == {"Q": sketch}
    assert fontData["fontra.canvasTexts"]["pieces"]["5"]["text"] == "Hé"
    async with aclosing(getFileSystemBackend(fontPath)) as font:
        assert font.canStoreCustomData


async def test_versionsAndDuplicateHaveSketches(fontPath):
    versions = FontVersions(fontPath)
    version = versions.save("one")
    async with aclosing(getFileSystemBackend(fontPath)) as font:
        glyph = await font.getGlyph("A")
        del glyph.customData["fontra.sketch"]
        await font.putGlyph("A", glyph, [65])
        await font.putCustomData({})
    assert "fontra.sketch" not in (await readFont(fontPath))[1]
    copyPath = versions.duplicate("Copy", version.identifier)
    versions.restore(version.identifier)
    for path in [fontPath, copyPath]:
        fontData, glyphData = await readFont(path)
        assert glyphData["fontra.sketch"] == sketch
        assert "fontra.canvasTexts" in fontData


def test_getProjectFolder(tmp_path):
    assert getProjectFolder(tmp_path / "Font.fontra") is None
    assert getSubFolder(tmp_path / "Font.fontra", "Exports") is None
    newPath = getPathInProjectFolder(tmp_path / "Font.fontra")
    assert newPath == tmp_path / "Font" / "Font.fontra"
    assert getPathInProjectFolder(newPath) == newPath
    newPath.parent.mkdir()
    assert getProjectFolder(newPath) == newPath.parent
    assert getSubFolder(newPath, "Exports").is_dir()
    # A font that was renamed is still in its project folder
    assert (newPath.parent / ".fontra-project").exists()
    assert getProjectFolder(newPath.parent / "New name.fontra") == newPath.parent
    assert getProjectFolder(pathlib.Path.home() / "Font.fontra") is None
    # Any folder can have a folder with such a name
    (tmp_path / "Exports").mkdir()
    assert getProjectFolder(tmp_path / "Font.fontra") is None


async def test_moveIntoProjectFolder(fontPath):
    FontVersions(fontPath).save("one")
    folder = fontPath.parent
    (folder / "Other.txt").write_text("other")
    expected = await readFont(fontPath)
    newPath = moveIntoProjectFolder(fontPath)
    assert newPath == folder / "Été" / fontPath.name
    assert listFolder(folder) == ["Other.txt", "Été"]
    assert await readFont(newPath) == expected
    assert [version.name for version in FontVersions(newPath).getVersions()] == ["one"]
    with pytest.raises(VersionsError, match="already has a project folder"):
        moveIntoProjectFolder(newPath)


async def test_moveIntoProjectFolder_failure(fontPath, monkeypatch):
    FontVersions(fontPath).save("one")
    folder = fontPath.parent
    before = listFolder(folder)
    rename = pathlib.Path.rename

    def failingRename(self, target):
        if self.parent.name == "Versions" and "Été/" in pathlib.Path(target).as_posix():
            raise OSError("in use")
        return rename(self, target)

    monkeypatch.setattr(pathlib.Path, "rename", failingRename)
    with pytest.raises(OSError, match="in use"):
        moveIntoProjectFolder(fontPath)
    assert listFolder(folder) == before
    assert len(FontVersions(fontPath).getVersions()) == 1

    (folder / "Été").mkdir()
    with pytest.raises(VersionsError, match="already a folder"):
        moveIntoProjectFolder(fontPath)


async def test_packProject(fontPath, tmp_path):
    FontVersions(fontPath).save("one")
    (fontPath.parent / "Private.txt").write_text("not in the project")
    expected = await readFont(fontPath)

    # Without a project folder: only the font
    root = unpack(await packProject(fontPath), tmp_path / "a")
    assert root.name == "Été"
    names = listFolder(root)
    assert "Versions" not in names and "Private.txt" not in names
    assert await readFont(root / fontPath.name) == expected
    zipPath = await packProject(fontPath, includeVersions=True)
    assert zipPath.name.endswith(" (2).zip")
    root = unpack(zipPath, tmp_path / "b")
    assert len(FontVersions(root / fontPath.name).getVersions()) == 1

    # With a project folder: everything, except for the versions
    newPath = moveIntoProjectFolder(fontPath)
    (getSubFolder(newPath, "Large scans") / "Page 1.jpg").write_bytes(b"scan")
    (newPath.parent / ".DS_Store").write_bytes(b"x")
    zipPath = await packProject(newPath)
    assert zipPath.parent == fontPath.parent
    root = unpack(zipPath, tmp_path / "c")
    assert (root / "Large scans" / "Page 1.jpg").read_bytes() == b"scan"
    assert {"Versions", ".DS_Store"}.isdisjoint(listFolder(root))
    assert await readFont(root / fontPath.name) == expected
    assert not list(fontPath.parent.glob(".fontra-*"))


async def test_packProject_withoutNotes(fontPath, tmp_path):
    fontPath = moveIntoProjectFolder(fontPath)
    FontVersions(fontPath).save("one")
    older = getSubFolder(fontPath, "Exports") / "Older"
    shutil.copytree(
        fontPath.parent, older, ignore=shutil.ignore_patterns("Exports", ".*")
    )
    before = await readFont(fontPath)
    zipPath = await packProject(fontPath, includeVersions=True, includeNotes=False)
    root = unpack(zipPath, tmp_path / "a")
    assert not (root / "Versions").exists()
    assert not list(root.glob("*/*/Versions/*"))
    for path in [root / fontPath.name, root / "Exports" / "Older" / fontPath.name]:
        fontData, glyphData = await readFont(path)
        assert "fontra.controlGrid" in fontData
        assert glyphData.get("other") == 1
        assert "fontra.sketch" not in glyphData
    for path in root.rglob("*"):
        if path.is_file():
            data = path.read_bytes()
            assert b"fontra.sketch" not in data and b"canvasTexts" not in data
    assert await readFont(fontPath) == before


async def test_packProject_onlyKnownFiles(fontPath, tmp_path):
    folder = fontPath.parent
    (folder / "Exports").mkdir()
    (folder / "Exports" / "Letter.pdf").write_bytes(b"private")
    (folder / "Taxes.txt").write_text("private")
    (folder / "private.fea").write_text("# private")
    names = {item["name"] for item in getProjectContents(fontPath)}
    root = unpack(await packProject(fontPath, includeVersions=True), tmp_path / "a")
    assert set(listFolder(root)) == names
    assert {"Exports", "Taxes.txt", "private.fea"}.isdisjoint(names)

    # In a project folder: only our own folders
    shutil.rmtree(folder / "Exports")
    newPath = moveIntoProjectFolder(fontPath)
    FontVersions(newPath).save("one")
    getSubFolder(newPath, "Exports").joinpath("Font.ttf").write_bytes(b"font")
    (newPath.parent / "Contract.pdf").write_bytes(b"private")
    (newPath.parent / "Clients").mkdir()
    (newPath.parent / "Clients" / "List.txt").write_text("private")
    contents = getProjectContents(newPath)
    names = {item["name"] for item in contents}
    assert {"Exports", "Versions"} <= names
    assert [item["name"] for item in contents if item["isVersions"]] == ["Versions"]
    assert {"Contract.pdf", "Clients"}.isdisjoint(names)
    root = unpack(await packProject(newPath, includeVersions=True), tmp_path / "b")
    assert set(listFolder(root)) == names


def makeDesignspace(path, *ufoNames):
    sources = "".join(
        f'<source filename="{name}" name="{i}"><location>'
        f'<dimension name="Weight" xvalue="{i}"/></location></source>'
        for i, name in enumerate(ufoNames)
    )
    path.write_text(
        '<?xml version="1.0" encoding="UTF-8"?><designspace format="4.1"><axes>'
        '<axis tag="wght" name="Weight" minimum="0" maximum="1" default="0"/></axes>'
        f"<sources>{sources}</sources></designspace>",
        encoding="utf-8",
    )


@pytest.fixture
def familyFolder(tmp_path):
    """Two fonts, with their UFOs in one folder"""
    folder = tmp_path / "Family"
    for name in ["Regular", "Italic"]:
        path = folder / "sources" / f"{name}.ufo"
        shutil.copytree(ufoPath, path)
        (path / "features.fea").write_text(
            "include(../shared.fea);\n# include(no.fea);\n"
        )
        makeDesignspace(folder / f"{name}.designspace", f"sources/{name}.ufo")
    (folder / "shared.fea").write_text("include(sources/more.fea);")
    (folder / "sources" / "more.fea").write_text("# more")
    (folder / "sources" / "Notes.txt").write_text("not of a font")
    return folder


def listFiles(folder):
    return {
        path.relative_to(folder).as_posix(): path.read_bytes()
        for path in folder.rglob("*")
        if path.is_file()
    }


async def test_moveIntoProjectFolder_otherFontInTheSameFolder(familyFolder):
    before = listFiles(familyFolder)
    newPath = moveIntoProjectFolder(familyFolder / "Regular.designspace")
    newFolder = familyFolder / "Regular"
    assert set(listFiles(newFolder / "sources")) == {"more.fea"} | {
        path.removeprefix("sources/")
        for path in before
        if path.startswith("sources/Regular.ufo/")
    }
    assert (newFolder / "shared.fea").exists()
    # Everything else is as it was
    assert {k: v for k, v in listFiles(familyFolder).items() if "Regular" not in k} == {
        k: v for k, v in before.items() if "Regular" not in k
    }
    for path in [newPath, familyFolder / "Italic.designspace"]:
        async with aclosing(getFileSystemBackend(path)) as font:
            assert await font.getGlyph("A") is not None
            assert len(await font.getSources()) == 1


@pytest.mark.parametrize("place", ["", "sources/", "other/", "../"])
def test_moveIntoProjectFolder_sharedUFO(familyFolder, place):
    otherPath = familyFolder / f"{place}Other.designspace"
    otherPath.parent.mkdir(exist_ok=True)
    prefix = {"": "", "sources/": "../", "other/": "../", "../": "Family/"}[place]
    makeDesignspace(otherPath, f"{prefix}sources/Regular.ufo")
    before = listFiles(familyFolder.parent)
    with pytest.raises(VersionsError, match="Other.designspace” uses the same"):
        moveIntoProjectFolder(familyFolder / "Regular.designspace")
    assert listFiles(familyFolder.parent) == before


def test_moveIntoProjectFolder_UFOofDesignspace(familyFolder):
    before = listFiles(familyFolder)
    with pytest.raises(VersionsError, match="uses the same UFO files"):
        moveIntoProjectFolder(familyFolder / "sources" / "Regular.ufo")
    assert listFiles(familyFolder) == before


def test_moveIntoProjectFolder_outside(familyFolder):
    folder = familyFolder / "designspaces"
    folder.mkdir()
    makeDesignspace(folder / "Bold.designspace", "../sources/Regular.ufo")
    before = listFiles(familyFolder)
    with pytest.raises(VersionsError, match="can’t be moved"):
        moveIntoProjectFolder(folder / "Bold.designspace")
    assert listFiles(familyFolder) == before

    # A UFO that nothing else uses, but with feature code from another folder
    path = shutil.copytree(familyFolder / "sources" / "Regular.ufo", folder / "A.ufo")
    (path / "features.fea").write_text("include(../sources/more.fea);")
    before = listFiles(familyFolder)
    with pytest.raises(VersionsError, match="“more.fea”, which is in another folder"):
        moveIntoProjectFolder(path)
    assert listFiles(familyFolder) == before


def test_moveIntoProjectFolder_copyFails(familyFolder, monkeypatch):
    before = listFiles(familyFolder)

    def failingCopy(source, dest):
        if source.name == "more.fea":
            raise OSError("disk full")
        pathlib.Path(dest).write_bytes(source.read_bytes())

    monkeypatch.setattr(shutil, "copyfile", failingCopy)
    path = familyFolder / "Regular.designspace"
    with pytest.raises(OSError, match="disk full"):
        moveIntoProjectFolder(path)
    # It says that the font was not moved, so that must be true
    assert path.exists()
    assert listFiles(familyFolder) == before
    assert not (familyFolder / "Regular").exists()


@pytest.fixture(params=["absolute", "up", "inside", "include", "include-absolute"])
def fixedPathFont(request, familyFolder):
    """Everything is in one folder, but a path has the name of that folder in it"""
    folder = familyFolder
    fontPath = folder / "Regular.designspace"
    name = {
        "absolute": (folder / "sources" / "Regular.ufo").as_posix(),
        "up": "../Family/sources/Regular.ufo",
        "inside": "sources/../../Family/sources/Regular.ufo",
    }.get(request.param)
    if name:
        makeDesignspace(fontPath, name)
    else:
        name = {
            "include": "../../Family/shared.fea",
            "include-absolute": (folder / "shared.fea").as_posix(),
        }[request.param]
        featuresPath = folder / "sources" / "Regular.ufo" / "features.fea"
        featuresPath.write_text(f"include({name});")
    return fontPath, request.param


async def test_fixedPaths(fixedPathFont, tmp_path):
    fontPath, kind = fixedPathFont
    before = listFiles(fontPath.parent)
    with pytest.raises(VersionsError, match="would be wrong after"):
        moveIntoProjectFolder(fontPath)
    assert listFiles(fontPath.parent) == before
    assert len(getMissingFeatures(fontPath)) == kind.startswith("include")

    zipPath = await packProject(fontPath)
    root = unpack(zipPath, tmp_path / "unpacked")
    zipPath.unlink()
    assert listFiles(fontPath.parent) == before
    # The original is not there on another computer
    fontPath.parent.rename(tmp_path / "Elsewhere")
    async with aclosing(getFileSystemBackend(root / fontPath.name)) as font:
        assert await font.getGlyph("A") is not None
        assert len(await font.getSources()) == 1


def test_goodPaths(familyFolder):
    # Up and back, but always inside the folder
    makeDesignspace(
        familyFolder / "Regular.designspace", "./sources/../sources/Regular.ufo"
    )
    assert getMissingFeatures(familyFolder / "Regular.designspace") == []
    newPath = moveIntoProjectFolder(familyFolder / "Regular.designspace")
    assert FontVersions(newPath).getUFOPaths()


def test_missingFeatures(familyFolder):
    (familyFolder.parent / "common.fea").write_text("# common")
    path = familyFolder / "sources" / "Regular.ufo" / "features.fea"
    path.write_text("include(../../common.fea);")
    fontPath = familyFolder / "Regular.designspace"
    assert getMissingFeatures(fontPath) == ["../../common.fea"]
    assert "common.fea" not in {item["name"] for item in getProjectContents(fontPath)}
