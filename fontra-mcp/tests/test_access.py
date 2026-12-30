import json
import os
import pathlib
import shutil
import subprocess
import sys

import pytest
from fontra_mcp import access as accessModule
from fontra_mcp.access import Access, loadAccess, saveAccess
from fontra_mcp.service import FontService, FontServiceError

testFont = (
    pathlib.Path(__file__).resolve().parents[2] / "test-common/fonts/MutatorSans.fontra"
)


@pytest.fixture
def accessPath(tmp_path, monkeypatch):
    path = tmp_path / "settings" / "access.json"
    monkeypatch.setenv("FONTRA_MCP_ACCESS", str(path))
    return path


@pytest.fixture
def folder(tmp_path):
    folder = tmp_path / "fonts"
    shutil.copytree(testFont, folder / "Test.fontra")
    return folder


@pytest.fixture
def service(accessPath, tmp_path, monkeypatch):
    # These are for a server that the person starts: they must not count here
    monkeypatch.setenv("FONTRA_MCP_ALLOW_WRITES", "1")
    monkeypatch.setenv("FONTRA_MCP_ROOT", str(tmp_path))
    return FontService(access=loadAccess, historyRoot=tmp_path / "history")


def test_saveAndLoad(accessPath, folder):
    assert loadAccess() == Access()
    access = Access(isAllowed=True, writesAllowed=True, folders=[str(folder)])
    saveAccess(access)
    assert loadAccess() == access
    assert [path.name for path in accessPath.parent.iterdir()] == ["access.json"]


@pytest.mark.parametrize(
    "text",
    [
        "",
        "{",
        "[]",
        "null",
        '{"isAllowed": true}',
        '{"isAllowed": "yes", "folders": ["/"]}',
        '{"isAllowed": 1, "folders": ["/"]}',
        '{"isAllowed": true, "folders": "/"}',
    ],
)
def test_unclearMeansNotAllowed(accessPath, text):
    accessPath.parent.mkdir()
    accessPath.write_text(text)
    access = loadAccess()
    assert not access.isAllowed or not access.folders
    assert not access.writesAllowed


def test_relativeFoldersDontCount(accessPath):
    accessPath.parent.mkdir()
    accessPath.write_text(json.dumps({"isAllowed": True, "folders": [".", "", 3]}))
    assert loadAccess().folders == []


async def test_choicesCountAtOnce(service, folder, tmp_path):
    with pytest.raises(FontServiceError, match="not allowed AI agents"):
        service.listFonts()
    with pytest.raises(FontServiceError, match="not allowed AI agents"):
        await service.openFont(str(folder / "Test.fontra"))

    saveAccess(Access(isAllowed=True))
    with pytest.raises(FontServiceError, match="not chosen a folder"):
        service.listFonts()

    # A disk that is not there doesn't stop the others
    folders = [str(tmp_path / "missing"), str(folder)]
    saveAccess(Access(isAllowed=True, folders=folders))
    assert service.listFonts()["count"] == 1
    assert (await service.openFont("Test.fontra"))["readOnly"] is True
    spacing = {"A": {"left": 33}}
    with pytest.raises(FontServiceError, match="but not change them"):
        await service.setSpacing("Test.fontra", spacing, dryRun=False)

    # The font is open already: it becomes writable, and read-only again
    saveAccess(Access(isAllowed=True, writesAllowed=True, folders=folders))
    await service.setSpacing("Test.fontra", spacing, dryRun=False)
    glyphPath = folder / "Test.fontra" / "glyphs" / "A^1.json"
    written = glyphPath.read_text()
    assert written != (testFont / "glyphs" / "A^1.json").read_text()

    saveAccess(Access(isAllowed=True, folders=folders))
    with pytest.raises(FontServiceError, match="but not change them"):
        await service.undoChanges("Test.fontra", dryRun=False)

    # Writing without permission to read makes no sense, so it's off
    saveAccess(Access(writesAllowed=True, folders=folders))
    with pytest.raises(FontServiceError):
        await service.setSpacing("Test.fontra", spacing, dryRun=False)
    with pytest.raises(FontServiceError, match="not allowed AI agents"):
        await service.getGlyph("Test.fontra", "A")
    assert glyphPath.read_text() == written
    await service.aclose()


async def test_onlyTheChosenFolders(service, folder, tmp_path):
    saveAccess(Access(isAllowed=True, folders=[str(folder)]))
    other = tmp_path / "other" / "Secret.fontra"
    shutil.copytree(testFont, other)
    with pytest.raises(FontServiceError, match="The person chooses the folders"):
        await service.openFont(str(other))
    with pytest.raises(FontServiceError):
        await service.openFont("../other/Secret.fontra")
    if sys.platform != "win32":
        (folder / "Link.fontra").symlink_to(other)
        with pytest.raises(FontServiceError):
            await service.openFont("Link.fontra")


def test_dataFolder(monkeypatch):
    monkeypatch.setattr(accessModule.sys, "platform", "win32")
    monkeypatch.setenv("LOCALAPPDATA", os.path.join("x", "Local"))
    assert accessModule.userDataFolder() == pathlib.Path("x/Local/fontra-mcp")


def test_program(accessPath, folder):
    """The program that comes with Fontra Pak: only the protocol goes to stdout, and
    it ends when the client leaves"""
    saveAccess(Access(isAllowed=True, folders=[str(folder)]))
    messages = [
        {
            "id": 1,
            "method": "initialize",
            "params": {
                "protocolVersion": "2025-06-18",
                "capabilities": {},
                "clientInfo": {"name": "test", "version": "1"},
            },
        },
        {"method": "notifications/initialized"},
        {
            "id": 2,
            "method": "tools/call",
            "params": {"name": "list_fonts", "arguments": {}},
        },
    ]
    program = pathlib.Path(__file__).parents[2] / "fontra-pak" / "FontraPakMCP.py"
    process = subprocess.Popen(
        [sys.executable, str(program)],
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        stderr=subprocess.DEVNULL,
        encoding="utf-8",
    )
    try:
        for message in messages:
            process.stdin.write(json.dumps({"jsonrpc": "2.0", **message}) + "\n")
        process.stdin.flush()
        answers = [json.loads(process.stdout.readline()) for _ in range(2)]
        process.stdin.close()
        assert process.stdout.read() == ""
        assert process.wait(20) == 0
    finally:
        process.kill()
    assert answers[0]["result"]["serverInfo"]["name"] == "fontra"
    result = answers[1]["result"]
    assert not result.get("isError")
    assert "Test.fontra" in result["content"][0]["text"]
