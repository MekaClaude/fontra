"""The font engine that Qt uses on Windows, which decides how much memory it needs"""

import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

pak = pytest.importorskip("FontraPakMain")


def test_font_engine_on_windows(monkeypatch):
    monkeypatch.delenv("QT_QPA_PLATFORM", raising=False)
    arguments = ["app", "font.fontra"]
    assert pak.getQtArguments(arguments, "win32") == [
        "app",
        "font.fontra",
        "-platform",
        "windows:fontengine=gdi",
    ]
    assert arguments == ["app", "font.fontra"]
    assert pak.getQtArguments(arguments, "darwin") == arguments


def test_chosen_platform_is_kept(monkeypatch):
    monkeypatch.delenv("QT_QPA_PLATFORM", raising=False)
    arguments = ["app", "-platform", "offscreen"]
    assert pak.getQtArguments(arguments, "win32") == arguments
    monkeypatch.setenv("QT_QPA_PLATFORM", "offscreen")
    assert pak.getQtArguments(["app"], "win32") == ["app"]
