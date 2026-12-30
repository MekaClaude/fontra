import json
import os
import pathlib
import sys
import zipfile

import pytest

pytest.importorskip("PyQt6.QtWidgets")
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent))

import aiagents
from fontra_mcp.access import Access, loadAccess, saveAccess

VERSION = "2026.12.30.01"


@pytest.fixture(scope="module")
def app():
    os.environ.setdefault("QT_QPA_PLATFORM", "offscreen")
    from PyQt6.QtWidgets import QApplication

    yield QApplication.instance() or QApplication([])


@pytest.fixture
def makeDialog(app, monkeypatch, tmp_path):
    from PyQt6.QtWidgets import QCheckBox

    monkeypatch.setenv("FONTRA_MCP_ACCESS", str(tmp_path / "data" / "access.json"))
    monkeypatch.setattr(aiagents, "userDataFolder", lambda: tmp_path / "data")
    opened, shown = [], []
    monkeypatch.setattr(
        aiagents, "openWithItsApp", lambda path, openURL: opened.append(path) or True
    )

    def makeDialog(language="en"):
        dialog = aiagents.AIAgentsDialog(
            language, VERSION, None, shown.append, QCheckBox
        )
        dialog.show()
        dialog.opened, dialog.shown = opened, shown
        return dialog

    return makeDialog


def test_offUntilAllowed(makeDialog, tmp_path):
    dialog = makeDialog()
    assert not dialog.allowCheckBox.isChecked()
    assert not dialog.writeCheckBox.isChecked()
    assert not dialog.addButton.isEnabled()
    assert not dialog.connectButton.isEnabled()
    # Looking at the window doesn't change anything
    assert not (tmp_path / "data").exists()


def test_choices(makeDialog, tmp_path):
    dialog = makeDialog()
    dialog.allowCheckBox.click()
    assert loadAccess() == Access(isAllowed=True)
    assert not dialog.connectButton.isEnabled()  # no folder yet

    dialog.addFolder(str(tmp_path))
    dialog.addFolder(str(tmp_path))
    dialog.addFolder(str(tmp_path / "missing"))
    folders = [str(tmp_path), str(tmp_path / "missing")]
    assert loadAccess() == Access(isAllowed=True, folders=folders)
    assert dialog.connectButton.isEnabled()
    assert dialog.folderList.item(1).text().endswith("(not found)")

    dialog.writeCheckBox.click()
    assert loadAccess().writesAllowed

    dialog.folderList.setCurrentRow(0)
    dialog.removeButton.click()
    assert loadAccess().folders == folders[1:]
    dialog.close()

    dialog = makeDialog()
    assert dialog.allowCheckBox.isChecked() and dialog.writeCheckBox.isChecked()
    assert dialog.folderList.count() == 1
    dialog.allowCheckBox.click()
    assert not loadAccess().isAllowed
    assert not dialog.connectButton.isEnabled()


def test_showWhatCountsWhenSavingFails(makeDialog, monkeypatch):
    dialog = makeDialog()

    def fail(access):
        raise PermissionError(13, "Permission denied")

    monkeypatch.setattr(aiagents, "saveAccess", fail)
    dialog.allowCheckBox.click()
    assert not dialog.allowCheckBox.isChecked()
    assert "Permission denied" in dialog.status.text()


def test_connect(makeDialog, monkeypatch, tmp_path):
    from PyQt6.QtGui import QGuiApplication

    saveAccess(Access(isAllowed=True, folders=[str(tmp_path)]))
    dialog = makeDialog()
    dialog.connectButton.click()
    (path,) = dialog.opened
    assert "If nothing happens" in dialog.status.text()
    with zipfile.ZipFile(path) as file:
        manifest = json.loads(file.read("manifest.json"))
        assert manifest["server"]["entry_point"] in file.namelist()
    config = manifest["server"]["mcp_config"]
    assert [config["command"], *config["args"]] == aiagents.getServerCommand()
    # Python itself, and FontraPakMCP.py next to aiagents.py
    assert all(os.path.isfile(part) for part in aiagents.getServerCommand())
    assert manifest["version"] == "2026.12.3001"
    assert manifest["compatibility"] == {"platforms": [sys.platform]}

    dialog.fileButton.click()
    assert dialog.shown == [path]
    dialog.commandButton.click()
    assert QGuiApplication.clipboard().text().startswith("claude mcp add --scope user")

    monkeypatch.setattr(aiagents, "openWithItsApp", lambda *args: False)
    dialog.connectButton.click()
    assert "claude.com/download" in dialog.status.text()


def test_problems(makeDialog, monkeypatch, tmp_path):
    saveAccess(Access(isAllowed=True, folders=[str(tmp_path)]))
    monkeypatch.setattr(aiagents, "isTemporaryPlace", lambda path: True)
    dialog = makeDialog()
    assert not dialog.connectButton.isEnabled()
    assert "Applications" in dialog.status.text()
    monkeypatch.setattr(aiagents, "getServerCommand", lambda: None)
    assert not makeDialog().connectButton.isEnabled()


@pytest.mark.parametrize(
    "path, platformName, expected",
    [
        ("/Applications/Fontra Pak Desktop.app/Contents/MacOS/x", "darwin", False),
        ("/Volumes/Fontra Pak Desktop/Fontra Pak Desktop.app/x", "darwin", True),
        ("/private/var/folders/a/AppTranslocation/B/d/F.app/x", "darwin", True),
        ("/Volumes/x", "linux", False),
    ],
)
def test_isTemporaryPlace(path, platformName, expected):
    assert aiagents.isTemporaryPlace(path, platformName) == expected


@pytest.mark.parametrize("suffix", ["", ".exe"])
def test_getServerCommand(tmp_path, suffix):
    app = tmp_path / f"Fontra Pak Desktop{suffix}"
    assert aiagents.getServerCommand(app, isFrozen=True) is None
    server = tmp_path / f"Fontra Pak MCP{suffix}"
    server.touch()
    assert aiagents.getServerCommand(app, isFrozen=True) == [str(server)]


@pytest.mark.parametrize(
    "version, expected",
    [
        ("2026.12.29.01", "2026.12.2901"),
        ("2026.12.1", "2026.12.100"),
        ("2027.01.02.13", "2027.1.213"),
        ("0+unknown", "1.0.0"),
    ],
)
def test_getExtensionVersion(version, expected):
    assert aiagents.getExtensionVersion(version) == expected


def test_translations(makeDialog):
    english, french = aiagents.STRINGS["en"], aiagents.STRINGS["fr"]
    assert english.keys() == french.keys()
    for key, text in english.items():
        assert ("{" in text) == ("{" in french[key]), key
    assert makeDialog("fr").allowCheckBox.text() == "Autoriser les agents IA"
