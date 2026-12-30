import os
import pathlib
import sys
import threading
import time

import pytest

pytest.importorskip("PyQt6.QtWidgets")
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent))

import updater


@pytest.fixture(scope="module")
def app():
    os.environ.setdefault("QT_QPA_PLATFORM", "offscreen")
    from PyQt6.QtWidgets import QApplication

    yield QApplication.instance() or QApplication([])


@pytest.fixture
def makeDialog(app, monkeypatch, tmp_path):
    from updatedialog import UpdateDialog

    folder = tmp_path / "fontra-pak-update-1"
    folder.mkdir()
    update = updater.Update(
        "2026.12.30.01", "# News", "https://x/page", "f", "https://x/f", 5_000_000, None
    )
    monkeypatch.setattr(updater, "getInstallation", lambda: tmp_path)

    def makeDialog(prepare=None, command=("x",)):
        prepared = updater.PreparedUpdate(update.version, folder, folder / "f", command)
        monkeypatch.setattr(updater, "prepareUpdate", prepare or (lambda *a: prepared))
        installed, opened = [], []
        dialog = UpdateDialog(update, "1", opened.append, installed.append)
        dialog.show()
        return dialog, prepared, installed

    return makeDialog


def waitFor(app, condition):
    end = time.monotonic() + 5
    while not condition() and time.monotonic() < end:
        app.processEvents()
        time.sleep(0.01)
    assert condition()


@pytest.mark.parametrize(
    "command, text", [(["x"], "Install and restart"), (None, "Open")]
)
def test_install(app, makeDialog, command, text):
    dialog, prepared, installed = makeDialog(command=command)
    assert dialog.mainButton.text() == "Download (5 MB)"
    dialog.mainButton.click()
    waitFor(app, lambda: dialog.mainButton.text() == text)
    assert not installed
    dialog.mainButton.click()
    assert installed == [prepared]
    assert prepared.folder.exists()


def test_later(app, makeDialog):
    dialog, prepared, installed = makeDialog()
    dialog.mainButton.click()
    waitFor(app, lambda: dialog.prepared is not None)
    dialog.laterButton.click()
    assert not installed
    assert not prepared.folder.exists()


def test_failure(app, makeDialog):
    def prepare(*args):
        raise updater.UpdateError("The download is damaged.")

    dialog, _, installed = makeDialog(prepare)
    dialog.mainButton.click()
    waitFor(app, lambda: dialog.mainButton.text() == "Try again")
    assert "damaged" in dialog.status.text()
    assert dialog.mainButton.isEnabled() and not installed


def test_cancel(app, makeDialog):
    ended = threading.Event()

    def prepare(update, progress, isCancelled):
        progress(1, 2)
        while not isCancelled():
            time.sleep(0.01)
        ended.set()
        raise updater.UpdateCancelled()

    dialog, _, installed = makeDialog(prepare)
    dialog.mainButton.click()
    waitFor(app, lambda: dialog.progressBar.value() == 500)
    dialog.laterButton.click()
    assert ended.wait(5) and not installed
