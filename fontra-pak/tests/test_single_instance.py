import subprocess
import sys

import pytest

pytest.importorskip("PyQt6")

import FontraPakMain
from PyQt6.QtCore import QCoreApplication

CONNECT = """
import sys
import FontraPakMain
FontraPakMain.singleInstanceName = sys.argv[1]
sys.exit(0 if FontraPakMain.connectToRunningInstance(sys.argv[2:]) else 3)
"""


class MainWindow:
    def __init__(self):
        self.calls = []

    def openFiles(self, paths):
        self.calls.append(paths)

    def showMainWindow(self):
        self.calls.append("show")


@pytest.mark.parametrize("paths", [None, [], ["a.fontra", "b.fontra"]])
def test_start_again_while_quitting(monkeypatch, paths):
    app = QCoreApplication.instance() or QCoreApplication([])  # noqa: F841
    name = "fontra-pak-test-single-instance"
    monkeypatch.setattr(FontraPakMain, "singleInstanceName", name)
    started = []
    monkeypatch.setattr(
        FontraPakMain.subprocess, "Popen", lambda command, env: started.append(command)
    )
    mainWindow = MainWindow()
    server = FontraPakMain.SingleInstanceServer(mainWindow)
    server.startQuitting()
    if paths is not None:
        monkeypatch.undo()
        process = subprocess.Popen([sys.executable, "-c", CONNECT, name, *paths])
        while process.poll() is None:
            server.checkConnections()
        assert process.returncode == 0
        monkeypatch.setattr(
            FontraPakMain.subprocess,
            "Popen",
            lambda command, env: started.append(command),
        )
    server.close()
    assert not server.server.isListening()
    server.reopen()
    assert mainWindow.calls == []  # The window is closing, don't use it
    if paths is None:
        assert started == []
    else:
        assert len(started) == 1
        assert started[0][-len(paths) or len(started[0]) :] == paths
