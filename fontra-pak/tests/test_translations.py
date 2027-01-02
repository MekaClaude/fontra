import ast
import os
import pathlib

import pytest

os.environ.setdefault("QT_QPA_PLATFORM", "offscreen")

import translations

folder = pathlib.Path(__file__).parent.parent


@pytest.fixture
def app():
    from PyQt6.QtWidgets import QApplication

    yield QApplication.instance() or QApplication([])
    translations.setLanguage("en")


def usedTexts():
    """What the code passes to translate(), and the errors of the updater"""
    for name in ["FontraPakMain", "fontwindow", "titlebar", "updatedialog", "updater"]:
        source = (folder / f"{name}.py").read_text(encoding="utf-8")
        for node in ast.walk(ast.parse(source)):
            if (
                isinstance(node, ast.Call)
                and getattr(node.func, "id", "") in {"translate", "UpdateError"}
                and node.args
                and isinstance(node.args[0], ast.Constant)
            ):
                yield node.args[0].value


def test_everyTextHasATranslation():
    from fontra.core.writeerrors import writeErrorTexts

    texts = {*usedTexts(), *writeErrorTexts.values()} - {"%0"}
    missing = {text for text in texts if text not in translations.TEXTS["fr"]}
    assert not missing


def test_argumentsAreKept():
    for english, text in translations.TEXTS["fr"].items():
        for argument in ["%0", "%1"]:
            assert (argument in english) == (argument in text), english


def test_languageChangesWhatIsShown(app):
    from PyQt6.QtWidgets import QLabel, QLineEdit, QMenu, QMessageBox

    label, field, menu = QLabel("Sample text"), QLineEdit("Open"), QMenu()
    action = menu.addAction("Close")
    translations.setLanguage("fr")
    assert (label.text(), field.text()) == ("Texte d’essai", "Open")
    assert action.text() == "Fermer"
    assert translations.translate("Version: %0", 3) == "Version\u00a0: 3"
    box = QMessageBox()
    box.setStandardButtons(QMessageBox.StandardButton.Cancel)
    assert box.buttons()[0].text() == "Annuler"
    assert app.translate("QWebEnginePage", "Select all") == "Tout sélectionner"
    translations.setLanguage("nl")
    assert (label.text(), action.text()) == ("Sample text", "Close")
