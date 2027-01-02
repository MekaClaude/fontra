"""New fonts, exports and older fonts: which folder do they go in?

The dialogs are replaced by their answers, and the settings by a file of our own.
"""

import errno
import os
import sys
from pathlib import Path
from types import SimpleNamespace

import pytest

os.environ.setdefault("QT_QPA_PLATFORM", "offscreen")
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

pak = pytest.importorskip("FontraPakMain")

from PyQt6.QtCore import QSettings  # noqa: E402

Main = pak.FontraMainWidget


@pytest.fixture
def app(tmp_path, monkeypatch):
    settings = QSettings(str(tmp_path / "settings.ini"), QSettings.Format.IniFormat)
    monkeypatch.setattr(pak, "applicationSettings", settings)
    app = SimpleNamespace(
        port=1, opened=[], messages=[], exported=[], openProjects=set(), answer=None
    )
    app.activeFolder = str(tmp_path)
    app.settings = settings
    app.showMainWindow = lambda *args: None
    app._filterFontPaths = lambda paths: [Path(p) for p in paths]
    app.doExportAs = lambda source, dest, extension: app.exported.append(dest)
    monkeypatch.setattr(pak, "openFile", lambda path, port: app.opened.append(path))
    monkeypatch.setattr(
        pak, "showMessageDialog", lambda *args, **kwargs: app.messages.append(args)
    )

    def getSaveFileName(parent, title, path, filters):
        app.suggested = Path(path)
        return app.answer or path, filters.split(";;")[0]

    monkeypatch.setattr(pak.QFileDialog, "getSaveFileName", getSaveFileName)

    class FakeOpenDialog:
        def __init__(self, parent, folder):
            self.fontPaths = [app.answer]

        def setWindowTitle(self, title):
            pass

        def exec(self):
            return True

    monkeypatch.setattr(pak, "OpenFontDialog", FakeOpenDialog)
    return app


def test_newFont(app, tmp_path):
    app.answer = str(tmp_path / "My Typeface")
    Main.newFont(app)
    folder = tmp_path / "My Typeface"
    (fontPath,) = folder.glob("My Typeface.*")
    assert fontPath.stem == "My Typeface"
    assert app.opened == [str(fontPath)]
    # The next one goes next to this one, not in it
    assert app.settings.value("activeFolder") == str(tmp_path)

    # Never write over the first one
    before = fontPath.stat().st_mtime_ns
    Main.newFont(app)
    assert len(app.opened) == 1
    assert len(app.messages) == 1
    assert fontPath.stat().st_mtime_ns == before


def test_newFont_refused(app, tmp_path, monkeypatch):
    def refuse(path, *args, **kwargs):
        raise PermissionError(errno.EACCES, "Permission denied", str(path))

    app.answer = str(tmp_path / "My Typeface")
    monkeypatch.setattr(pak.os, "makedirs", refuse)
    Main.newFont(app)
    assert not app.opened
    ((title, text),) = app.messages
    assert title == "The new font could not be saved"
    assert f"write in the folder “{tmp_path}”" in text
    assert "Permission denied" not in text


def test_newFont_withoutProjectFolder(app, tmp_path):
    app.settings.setValue("makeProjectFolder", False)
    app.answer = str(tmp_path / "My Typeface")
    Main.newFont(app)
    (path,) = app.opened
    assert Path(path).parent == tmp_path


def test_export(app, tmp_path):
    app.answer = str(tmp_path / "A")
    Main.newFont(app)
    fontPath = Path(app.opened[0])
    app.answer = None
    Main.exportAs(app, str(fontPath), {"format": "ttf"})
    assert app.suggested == tmp_path / "A" / "Exports" / "A"
    assert app.exported == [tmp_path / "A" / "Exports" / "A.ttf"]
    # A font without a project folder is exported as before
    app.answer = None
    Main.exportAs(app, str(tmp_path / "Other.fontra"), {"format": "ttf"})
    assert app.suggested == tmp_path / "Other"
    assert not (tmp_path / "Exports").exists()


def test_moveIntoProjectFolder(app, tmp_path):
    app.settings.setValue("makeProjectFolder", False)
    app.answer = str(tmp_path / "A")
    Main.newFont(app)
    path = Path(app.opened.pop())
    app.settings.setValue("recentFiles", ["/x.fontra", str(path)])
    app.answer = str(path)

    app.openProjects = {path.as_posix().removeprefix("/")}
    Main.moveIntoProjectFolder(app)
    assert path.exists()
    assert len(app.messages) == 1

    app.openProjects = set()
    Main.moveIntoProjectFolder(app)
    newPath = tmp_path / "A" / path.name
    assert not path.exists()
    assert app.opened == [newPath]
    assert app.settings.value("recentFiles") == ["/x.fontra", str(newPath)]
