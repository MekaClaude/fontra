import asyncio
import errno
import pathlib
import shutil
import subprocess
import threading
import time
from contextlib import aclosing
from dataclasses import replace
from types import SimpleNamespace

import pytest

from fontra.backends import getFileSystemBackend, newFileSystemBackend
from fontra.backends.copy import copyFont
from fontra.core import fontversionhandler
from fontra.core.classes import unstructure
from fontra.core.gitstore import GitStore, GitStoreError
from fontra.core.versions import FontVersions, VersionsError, checkFileName
from fontra.filesystem.projectmanager import FileSystemProjectManager

repoDir = pathlib.Path(__file__).resolve().parent.parent
fontraPath = repoDir / "test-common" / "fonts" / "MutatorSans.fontra"
designspaceDir = repoDir / "test-py" / "data" / "mutatorsans"


def listFiles(folder):
    return {
        path.relative_to(folder).as_posix(): path.read_bytes()
        for path in folder.rglob("*")
        if path.is_file()
    }


def copyDesignspace(folder):
    folder.mkdir()
    for path in designspaceDir.iterdir():
        if path.suffix == ".ufo" and "Sans" in path.name:
            shutil.copytree(path, folder / path.name)
        elif path.name in {"MutatorSans.designspace", "MutatorSans_features.fea"}:
            shutil.copy(path, folder / path.name)
    return folder / "MutatorSans.designspace"


@pytest.fixture(params=["fontra", "designspace", "ufo"])
def anyFontPath(request, tmp_path):
    match request.param:
        case "fontra":
            path = tmp_path / "My Föntß.fontra"
            shutil.copytree(fontraPath, path)
        case "designspace":
            path = copyDesignspace(tmp_path / "ds")
        case "ufo":
            path = tmp_path / "Font.ufo"
            shutil.copytree(designspaceDir / "MutatorSansLightCondensed.ufo", path)
    return path


@pytest.fixture
def fontPath(tmp_path):
    path = tmp_path / "Font.fontra"
    shutil.copytree(fontraPath, path)
    return path


async def moveFirstPoint(path, glyphName, dx):
    async with aclosing(getFileSystemBackend(path)) as backend:
        glyph = await backend.getGlyph(glyphName)
        _moveFirstPoint(glyph, dx)
        await backend.putGlyph(
            glyphName, glyph, (await backend.getGlyphMap())[glyphName]
        )


def _moveFirstPoint(glyph, dx):
    layer = next(iter(glyph.layers.values()))
    layer.glyph.path.coordinates[0] += dx


async def getFirstX(path, glyphName):
    async with aclosing(getFileSystemBackend(path)) as backend:
        glyph = await backend.getGlyph(glyphName)
        return next(iter(glyph.layers.values())).glyph.path.coordinates[0]


def git(path, *args):
    result = subprocess.run(
        ["git", "--git-dir", str(path), *args], capture_output=True, encoding="utf-8"
    )
    assert result.returncode == 0, result.stderr
    return result.stdout


async def test_saveChangeRestore(anyFontPath):
    versions = FontVersions(anyFontPath)
    assert FontVersions.isSupported(anyFontPath)
    assert versions.getVersions() == []
    assert not (anyFontPath.parent / "Versions").exists()

    rootPath = versions.rootPath
    before = listFiles(rootPath)
    first = versions.save("  Before\nnew serifs ")
    assert first.name == "Before new serifs"
    assert not first.isAutomatic
    assert versions.compare(first.identifier) == {"glyphNames": [], "others": []}

    await moveFirstPoint(anyFontPath, "A", 10)
    async with aclosing(getFileSystemBackend(anyFontPath)) as backend:
        await backend.deleteGlyph("B")
        await backend.putGlyph("A.alt", await backend.getGlyph("A"), [])
    changed = versions.compare(first.identifier)
    assert changed["glyphNames"] == ["A", "A.alt", "B"]

    second = versions.save(reason="interval")
    assert second.isAutomatic
    assert versions.save(reason="interval") is None  # nothing changed
    assert {v.identifier for v in versions.getVersions()} == {
        first.identifier,
        second.identifier,
    }

    versions.restore(first.identifier)
    after = listFiles(rootPath)
    if not versions.isFolderFormat:
        after = {k: v for k, v in after.items() if not k.startswith("Versions/")}
    assert before == after

    versions.restore(second.identifier)
    assert versions.compare(second.identifier) == {"glyphNames": [], "others": []}
    async with aclosing(getFileSystemBackend(anyFontPath)) as backend:
        glyphMap = await backend.getGlyphMap()
        assert "A.alt" in glyphMap and "B" not in glyphMap


@pytest.mark.skipif(shutil.which("git") is None, reason="needs git")
async def test_gitCanReadIt(fontPath):
    versions = FontVersions(fontPath)
    first = versions.save("First")
    await moveFirstPoint(fontPath, "A", 10)
    second = versions.save("Zweite Fassung ä")
    versions.rename(first.identifier, "One")
    versions.cleanUp(force=True)
    path = versions.store.path
    assert versions.store.countPacks() == 1
    git(path, "fsck", "--full", "--strict")
    log = git(path, "log", "-1", "--format=%s", f"versions/{second.identifier}")
    assert log == "Zweite Fassung ä\n"
    diff = git(
        path,
        "diff",
        "--name-only",
        f"versions/{first.identifier}",
        f"versions/{second.identifier}",
    )
    assert diff == "glyphs/A^1.json\n"


async def test_renameDeleteCleanUp(fontPath):
    versions = FontVersions(fontPath)
    ids = []
    for i in range(3):
        await moveFirstPoint(fontPath, "A", 1)
        ids.append(versions.save(f"v{i}", timestamp=1_700_000_000 + i).identifier)
    versions.rename(ids[2], "Last")
    versions.delete(ids[1])
    size = versions.getSize()
    versions.cleanUp(force=True)
    assert versions.getSize() < size
    # Read it all again
    versions = FontVersions(fontPath)
    assert [v.name for v in versions.getVersions()] == ["Last", "v0"]
    x = await getFirstX(fontPath, "A")
    versions.restore(ids[0])
    assert await getFirstX(fontPath, "A") == x - 2
    for badID in [ids[1], "nope", "../../x", None]:
        with pytest.raises(VersionsError):
            versions.restore(badID)
    with pytest.raises(VersionsError):
        versions.rename(ids[0], "  ")


async def test_namedReplacesSameAutomatic(fontPath):
    versions = FontVersions(fontPath)
    versions.save(reason="opened")
    versions.save("Mine")
    assert [v.name for v in versions.getVersions()] == ["Mine"]


async def test_thinOut(fontPath):
    versions = FontVersions(fontPath)
    now = time.mktime((2026, 12, 29, 12, 0, 0, 0, 0, -1))
    hour = 3600
    ages = [1, 2, 3]  # today: keep all
    ages += [24 * 5 + i for i in range(5)]  # one day: keep one
    ages += [24 * 90 + i for i in range(5)]  # one day, long ago: keep one
    for age in sorted(ages, reverse=True):
        await moveFirstPoint(fontPath, "A", 1)
        versions.save(reason="interval", timestamp=int(now - age * hour))
    await moveFirstPoint(fontPath, "A", 1)
    versions.save("Mine", timestamp=int(now - (24 * 5 + 2) * hour))
    assert versions.thinOut(now) == 8
    kept = versions.getVersions()
    assert sorted(round((now - v.timestamp) / hour) for v in kept) == [
        *[1, 2, 3, 24 * 5, 24 * 5 + 2, 24 * 90]
    ]


async def test_renamedFontKeepsVersions(fontPath):
    FontVersions(fontPath).save("Mine")
    newPath = fontPath.with_name("Renamed.fontra")
    fontPath.rename(newPath)
    versions = FontVersions(newPath)
    assert [v.name for v in versions.getVersions()] == ["Mine"]
    # Another font does not get them
    otherPath = fontPath.with_name("Other.fontra")
    shutil.copytree(fontPath.with_name("Renamed.fontra"), otherPath)
    assert FontVersions(otherPath).getVersions() == []


async def test_damagedVersionLeavesFontAlone(fontPath):
    versions = FontVersions(fontPath)
    version = versions.save("Mine")
    await moveFirstPoint(fontPath, "A", 10)
    before = listFiles(fontPath)
    packPath = next(versions.store.packDir.glob("*.pack"))
    data = bytearray(packPath.read_bytes())
    data[100:-100] = bytes(len(data) - 200)
    packPath.write_bytes(data)
    versions = FontVersions(fontPath)
    with pytest.raises(Exception):
        versions.restore(version.identifier)
    assert listFiles(fontPath) == before


def test_gitStoreFileChangedWhileReading(tmp_path):
    store = GitStore(tmp_path / "store")
    store.create()
    with pytest.raises(GitStoreError):
        store.addCommit(
            {"a": "0" * 40}, lambda p: b"x", timestamp=1, timezone="+0000", message="m"
        )
    assert listFiles(tmp_path).keys() == {"store/HEAD", "store/config"}


async def test_duplicate(anyFontPath):
    versions = FontVersions(anyFontPath)
    version = versions.save("Mine")
    oldX = await getFirstX(anyFontPath, "A")
    await moveFirstPoint(anyFontPath, "A", 10)
    copyPath = versions.duplicate("My copy")
    assert copyPath.stem == "My copy"
    assert await getFirstX(copyPath, "A") == oldX + 10
    oldCopyPath = versions.duplicate(
        "Old copy" + anyFontPath.suffix, version.identifier
    )
    assert oldCopyPath.name == "Old copy" + anyFontPath.suffix
    assert await getFirstX(oldCopyPath, "A") == oldX
    with pytest.raises(VersionsError, match="exists"):
        versions.duplicate("My copy")


@pytest.mark.parametrize(
    "name", ["", " ", "../x", "a/b", "a\\b", "C:x", ".x", "x.", "nul", "Versions", "a?"]
)
def test_checkFileName(name):
    with pytest.raises(VersionsError):
        checkFileName(name)


def test_notSupported(tmp_path):
    assert not FontVersions.isSupported(tmp_path / "Font.ttf")
    assert not FontVersions.isSupported(tmp_path / "Missing.fontra")


# With an open font


class Proxy:
    def __init__(self):
        self.reloads = []

    async def reloadData(self, pattern):
        self.reloads.append(pattern)

    async def externalChange(self, change, isLiveChange):
        pass


class Connection:
    def __init__(self, readOnly=False):
        self.proxy = Proxy()
        self.readOnly = readOnly
        self.clientUUID = "test"


@pytest.fixture(params=["fontra", "designspace"])
async def openFont(request, tmp_path):
    if request.param == "fontra":
        path = tmp_path / "Font.fontra"
        shutil.copytree(fontraPath, path)
    else:
        path = copyDesignspace(tmp_path / "ds")
    manager = FileSystemProjectManager(path.parent)
    handler = await manager.getRemoteSubject(path.name, "")
    connection = Connection()
    handler.connections.add(connection)

    async def command(command, /, **arguments):
        result = await handler.versionCommand(command, arguments, connection=connection)
        assert "error" not in result, result
        return result["result"]

    async def edit(glyphName, dx):
        glyph = await handler.getGlyph(glyphName)
        layerName, layer = next(iter(glyph.layers.items()))
        x = layer.glyph.path.coordinates[0]
        change = {
            "p": ["glyphs", glyphName, "layers", layerName, "glyph", "path"],
            "c": [{"p": ["coordinates"], "f": "=", "a": [0, x + dx]}],
        }
        await handler.editFinal(change, {}, "test", False, connection=connection)
        return x

    async def getX(glyphName):
        glyph = await handler.getGlyph(glyphName)
        return next(iter(glyph.layers.values())).glyph.path.coordinates[0]

    yield SimpleNamespace(
        path=path,
        manager=manager,
        handler=handler,
        connection=connection,
        command=command,
        edit=edit,
        getX=getX,
    )
    await manager.aclose()


async def test_openFont_restore(openFont):
    x = await openFont.edit("A", 5)
    # Includes the edit, although that was not on disk yet
    version = await openFont.command("saveVersion", name="Mine")
    await openFont.edit("A", 50)
    await openFont.edit("B", 50)
    assert await openFont.command(
        "compareVersion", identifier=version["identifier"]
    ) == {"glyphNames": ["A", "B"], "others": []}

    previews = await openFont.command(
        "getPreviews", identifier=version["identifier"], glyphNames=["A", "nope"]
    )
    assert previews["unitsPerEm"] == 1000
    a = previews["glyphs"]["A"]
    assert a["old"]["path"].startswith("M") and a["old"]["path"] != a["new"]["path"]
    assert previews["glyphs"]["nope"] == {
        "old": None,
        "new": None,
        "sourceName": None,
    }

    await openFont.command("restoreVersion", identifier=version["identifier"])
    assert None in openFont.connection.proxy.reloads
    assert await openFont.getX("A") == x + 5
    versions = (await openFont.command("getVersions"))["versions"]
    assert [v["reason"] for v in versions] == ["restore", ""]

    # Editing goes on
    await openFont.edit("A", 1)
    await openFont.handler.finishWriting()
    if hasattr(openFont.handler.backend, "flush"):
        openFont.handler.backend.flush()
    assert await getFirstX(openFont.path, "A") == x + 6
    await openFont.command("restoreVersion", identifier=versions[0]["identifier"])
    assert await openFont.getX("A") == x + 55


async def test_openFont_restoreGlyphs(openFont):
    version = await openFont.command("saveVersion", name="Mine")
    x = await openFont.edit("A", 50)
    xB = await openFont.edit("B", 50)
    await openFont.handler.finishWriting()
    backend = openFont.handler.backend
    await backend.putGlyph("new", await backend.getGlyph("I"), [])
    codePoints = (await backend.getGlyphMap())["Aacute"]
    await backend.deleteGlyph("Aacute")
    await openFont.handler.reloadData(None)
    await openFont.handler.getGlyphMap()

    await openFont.command(
        "restoreGlyphs",
        identifier=version["identifier"],
        glyphNames=["A", "Aacute", "new"],
    )
    assert await openFont.getX("A") == x
    assert await openFont.getX("B") == xB + 50
    glyphMap = await openFont.handler.getGlyphMap()
    assert glyphMap["Aacute"] == codePoints
    assert "new" not in glyphMap
    versions = (await openFont.command("getVersions"))["versions"]
    assert versions[0]["reason"] == "restore-glyphs"


async def test_openFont_automatic(openFont, monkeypatch):
    x = await openFont.edit("A", 5)
    await openFont.handler.finishWriting()
    assert not (openFont.path.parent / "Versions").exists()

    await openFont.command("setAutomatic", isAutomatic=True)
    await openFont.edit("A", 5)
    await openFont.edit("A", 5)
    await openFont.handler.finishWriting()
    versions = (await openFont.command("getVersions"))["versions"]
    assert [v["reason"] for v in versions] == ["opened"]

    monkeypatch.setattr(fontversionhandler, "automaticVersionInterval", 0)
    await openFont.edit("A", 5)
    await openFont.handler.finishWriting()
    versions = (await openFont.command("getVersions"))["versions"]
    assert [v["reason"] for v in versions] == ["interval", "opened"]

    await openFont.command("restoreVersion", identifier=versions[1]["identifier"])
    assert await openFont.getX("A") == x + 5


async def test_openFont_automaticFailureDoesNotBlockEditing(openFont, monkeypatch):
    def fail(*args, **kwargs):
        raise OSError("disk full")

    monkeypatch.setattr(openFont.handler.versionHandler.versions, "save", fail)
    await openFont.command("setAutomatic", isAutomatic=True)
    x = await openFont.edit("A", 5)
    await openFont.handler.finishWriting()
    assert await openFont.getX("A") == x + 5
    result = await openFont.handler.versionCommand(
        "saveVersion", {"name": "x"}, connection=openFont.connection
    )
    assert "error" in result


@pytest.fixture
def messages(openFont, monkeypatch):
    received = []

    async def messageFromServer(headline, message, translation=None):
        received.append((headline, message, translation))

    monkeypatch.setattr(
        openFont.connection.proxy, "messageFromServer", messageFromServer, raising=False
    )
    return received


async def test_openFont_automaticFailureIsReportedOnce(openFont, messages, monkeypatch):
    versions = openFont.handler.versionHandler.versions
    folder = openFont.path.parent

    def refuse(*args, **kwargs):
        raise PermissionError(errno.EACCES, "no", str(folder / "Versions"))

    async def edit():
        await openFont.edit("A", 5)
        await openFont.handler.finishWriting()
        await asyncio.sleep(0.01)

    monkeypatch.setattr(fontversionhandler, "automaticVersionInterval", 0)
    await openFont.command("setAutomatic", isAutomatic=True)
    with monkeypatch.context() as context:
        context.setattr(versions, "save", refuse)
        await edit()
        await edit()
    ((headline, message, translation),) = messages
    assert "versions" in headline
    assert f"write in the folder “{folder}”" in message
    assert translation["headline"] == "write-error.automatic.title"
    assert translation["message"][0][1:] == [str(folder)]

    # After a version could be saved, a new problem is worth a new message
    await edit()
    assert len(messages) == 1
    with monkeypatch.context() as context:
        context.setattr(versions, "save", refuse)
        await edit()
    assert len(messages) == 2


async def test_openFont_editFailureIsExplained(openFont, messages, monkeypatch):
    # One message, not another one about the automatic version
    def refuse(*args, **kwargs):
        raise PermissionError(errno.EACCES, "no", str(openFont.path / "x"))

    async def refuseGlyph(*args, **kwargs):
        refuse()

    await openFont.command("setAutomatic", isAutomatic=True)
    monkeypatch.setattr(openFont.handler.versionHandler.versions, "save", refuse)
    monkeypatch.setattr(openFont.handler.backend, "putGlyph", refuseGlyph)
    x = await openFont.getX("A")
    await openFont.edit("A", 5)
    await openFont.handler.finishWriting()
    await asyncio.sleep(0.01)
    ((headline, message, translation),) = messages
    assert headline == "The edit could not be saved"
    assert f"“{openFont.path.parent}”" in message
    assert await openFont.getX("A") == x

    result = await openFont.handler.versionCommand(
        "saveVersion", {"name": "x"}, connection=openFont.connection
    )
    assert result["errorKey"].startswith("write-error.no-access")
    assert result["errorArguments"] == [str(openFont.path.parent)]


async def test_openFont_duplicate(openFont):
    x = await openFont.edit("A", 5)
    relativePath = await openFont.command("duplicate", name="Second")
    copyPath = openFont.path.parent / relativePath
    assert await getFirstX(copyPath, "A") == x + 5
    async with aclosing(getFileSystemBackend(copyPath)) as backend:
        assert (await backend.getFontInfo()).familyName == "Second"


async def test_openFont_readOnlyConnection(openFont):
    connection = Connection(readOnly=True)
    with pytest.raises(PermissionError):
        await openFont.handler.versionCommand("getVersions", connection=connection)


async def test_rcjk(tmp_path):
    pytest.importorskip("fontra_rcjk")
    path = tmp_path / "Font.rcjk"
    async with (
        aclosing(getFileSystemBackend(fontraPath)) as source,
        aclosing(newFileSystemBackend(path)) as dest,
    ):
        await copyFont(source, dest, glyphNames=["A", "B"])
    versions = FontVersions(path)
    version = versions.save("Mine")
    before = listFiles(path)
    x = await getFirstX(path, "A")
    await moveFirstPoint(path, "A", 5)
    assert versions.compare(version.identifier) == {"glyphNames": ["A"], "others": []}
    assert await getFirstX(versions.duplicate("Two"), "A") == x + 5
    versions.restore(version.identifier)
    assert listFiles(path) == before


def test_compareSourceImages(tmp_path):
    ufoPath = tmp_path / "Font.ufo"
    shutil.copytree(designspaceDir / "MutatorSansLightCondensed.ufo", ufoPath)
    versions = FontVersions(ufoPath)
    version = versions.save("Mine")
    imagePath = ufoPath / "data" / "xyz.fontra.source-images" / "scan.png"
    imagePath.parent.mkdir(parents=True)
    imagePath.write_bytes(b"scan")
    assert versions.compare(version.identifier)["others"] == ["images"]


def _makeSavingSlow(openFont, monkeypatch):
    versions = openFont.handler.versionHandler.versions
    save = versions.save

    def slowSave(*args, **kwargs):
        time.sleep(0.5)
        return save(*args, **kwargs)

    monkeypatch.setattr(versions, "save", slowSave)


@pytest.mark.parametrize("closeWith", ["manager", "last connection"])
async def test_openFont_closeRightAfterEdit(openFont, monkeypatch, closeWith):
    # The first edits wait until the version is saved, and may not get lost
    _makeSavingSlow(openFont, monkeypatch)
    await openFont.command("setAutomatic", isAutomatic=True)
    await openFont.handler.getGlyphMap()
    glyph = await openFont.handler.getGlyph("A")
    x = await openFont.getX("A")
    layerName = next(iter(glyph.layers))
    path = ["glyphs", "A", "layers", layerName, "glyph", "path", "coordinates"]
    for change in [
        # Code points are written together with the glyph
        {
            "c": [
                {"p": path, "f": "=", "a": [0, x + 5]},
                {"p": ["glyphMap"], "f": "=", "a": ["A", [65, 0xE000]]},
            ]
        },
        {"p": ["customData"], "f": "=", "a": ["test.key", "kept"]},
    ]:
        await openFont.handler.editFinal(
            change, {}, "test", False, connection=openFont.connection
        )

    if closeWith == "manager":
        await openFont.manager.aclose()
    else:
        await openFont.handler.allConnectionsClosedCallback()

    assert await getFirstX(openFont.path, "A") == x + 5
    async with aclosing(getFileSystemBackend(openFont.path)) as backend:
        assert (await backend.getGlyphMap())["A"] == [65, 0xE000]
        assert (await backend.getCustomData())["test.key"] == "kept"
    versions = FontVersions(openFont.path).getVersions()
    assert [v.reason for v in versions] == ["opened"]


async def test_openFont_reopenWhileClosing(openFont, monkeypatch):
    _makeSavingSlow(openFont, monkeypatch)
    await openFont.command("setAutomatic", isAutomatic=True)
    x = await openFont.edit("A", 5)
    closing = asyncio.create_task(openFont.handler.allConnectionsClosedCallback())
    await asyncio.sleep(0)
    handler = await openFont.manager.getRemoteSubject(openFont.path.name, "")
    assert closing.done()
    assert handler is not openFont.handler
    glyph = await handler.getGlyph("A")
    assert next(iter(glyph.layers.values())).glyph.path.coordinates[0] == x + 5


async def test_openFont_exportHasLastEdit(openFont, monkeypatch):
    _makeSavingSlow(openFont, monkeypatch)
    await openFont.command("setAutomatic", isAutomatic=True)
    x = await openFont.edit("A", 5)
    exported = []

    class ExportManager:
        async def exportAs(self, projectIdentifier, options):
            exported.append(await getFirstX(projectIdentifier, "A"))

    openFont.handler.exportManager = ExportManager()
    await openFont.handler.exportAs({}, connection=openFont.connection)
    assert exported == [x + 5]


@pytest.fixture
async def savingVersion(openFont, monkeypatch):
    """An edit that starts a version after the interval, which takes until `release`"""
    await openFont.command("setAutomatic", isAutomatic=True)
    await openFont.edit("A", 5)
    await openFont.handler.finishWriting()
    monkeypatch.setattr(fontversionhandler, "automaticVersionInterval", 0)
    versions = openFont.handler.versionHandler.versions
    save = versions.save
    saving, release = threading.Event(), threading.Event()
    state = SimpleNamespace(release=release, error=None)

    def slowSave(*args, **kwargs):
        saving.set()
        release.wait(20)
        if state.error is not None:
            raise state.error
        return save(*args, **kwargs)

    monkeypatch.setattr(versions, "save", slowSave)
    await openFont.edit("A", 5)
    assert await asyncio.to_thread(saving.wait, 20)
    yield state
    release.set()


@pytest.mark.parametrize("error", [None, OSError("disk full"), PermissionError()])
async def test_openFont_editWhileSavingVersion(openFont, savingVersion, error):
    savingVersion.error = error
    xB = await openFont.edit("B", 5)
    asyncio.get_running_loop().call_later(0.2, savingVersion.release.set)
    await openFont.handler.finishWriting()
    assert await getFirstX(openFont.path, "B") == xB + 5

    # And so are the later ones
    xC = await openFont.edit("C", 5)
    await openFont.handler.finishWriting()
    assert await getFirstX(openFont.path, "C") == xC + 5


async def test_openFont_commandWhileSavingVersion(openFont, savingVersion):
    xB = await openFont.edit("B", 5)
    command = asyncio.create_task(openFont.command("saveVersion", name="Mine"))
    await asyncio.sleep(0.1)
    savingVersion.release.set()
    version = await asyncio.wait_for(command, 20)
    assert version["name"] == "Mine"
    versions = FontVersions(openFont.path)
    path = versions.extract(version["identifier"])
    assert await getFirstX(path, "B") == xB + 5
    versions.close()


async def test_openFont_closeWhileSavingVersion(openFont, savingVersion):
    xB = await openFont.edit("B", 5)
    asyncio.get_running_loop().call_later(0.2, savingVersion.release.set)
    await openFont.manager.aclose()
    assert await getFirstX(openFont.path, "B") == xB + 5


async def test_openFont_writeErrorDoesNotLoseOtherEdits(openFont, monkeypatch):
    # The page that made the edits can be gone already
    async def fail(*args):
        raise OSError("disk full")

    async def connectionIsClosed(*args):
        raise ConnectionError()

    monkeypatch.setattr(
        openFont.connection.proxy, "messageFromServer", connectionIsClosed, raising=False
    )
    with monkeypatch.context() as context:
        context.setattr(openFont.handler.backend, "putGlyph", fail)
        await openFont.edit("A", 5)
    xB = await openFont.edit("B", 5)
    await openFont.handler.finishWriting()
    assert await getFirstX(openFont.path, "B") == xB + 5


@pytest.mark.parametrize("reloadPattern", [None, {"glyphs": {"A": None, "B": None}}])
async def test_openFont_externalChangeWhileSavingVersion(
    openFont, monkeypatch, reloadPattern
):
    _makeSavingSlow(openFont, monkeypatch)
    await openFont.command("setAutomatic", isAutomatic=True)
    x = await openFont.edit("A", 5)
    await openFont.handler.processExternalChanges(reloadPattern)
    assert await openFont.getX("A") == x + 5
    await openFont.edit("A", 1)
    await openFont.handler.finishWriting()
    assert await getFirstX(openFont.path, "A") == x + 6


async def test_openFont_otherProgramWhileSavingVersion(openFont, monkeypatch):
    _makeSavingSlow(openFont, monkeypatch)
    await openFont.command("setAutomatic", isAutomatic=True)
    xB = await openFont.getX("B")
    x = await openFont.edit("A", 5)
    await moveFirstPoint(openFont.path, "B", 7)
    for _ in range(100):
        await asyncio.sleep(0.1)
        if await openFont.getX("B") == xB + 7:
            break
    assert await openFont.getX("B") == xB + 7
    assert await openFont.getX("A") == x + 5
    await openFont.handler.finishWriting()
    assert await getFirstX(openFont.path, "A") == x + 5


@pytest.mark.parametrize("isAutomatic", [False, True])
@pytest.mark.parametrize("action", ["add", "delete", "rename"])
async def test_openFont_changeSourcesThenEdit(openFont, isAutomatic, action):
    # The designspace backend reports a change of its own while it writes the sources
    await openFont.command("setAutomatic", isAutomatic=isAutomatic)
    sources = await openFont.handler.getSources()
    identifier = list(sources)[-1]
    match action:
        case "add":
            source = replace(sources[identifier], name="New", location={"weight": 333})
            change = {"f": "=", "a": ["new", unstructure(source)]}
        case "delete":
            change = {"f": "d", "a": [identifier]}
        case "rename":
            change = {"p": [identifier], "f": "=", "a": ["name", "New"]}
    change["p"] = ["sources", *change.get("p", [])]
    await openFont.handler.editFinal(
        change, {}, "test", False, connection=openFont.connection
    )
    await asyncio.wait_for(openFont.handler.finishWriting(), 20)
    x = await openFont.edit("A", 5)
    await asyncio.wait_for(openFont.manager.aclose(), 20)
    assert await getFirstX(openFont.path, "A") == x + 5
