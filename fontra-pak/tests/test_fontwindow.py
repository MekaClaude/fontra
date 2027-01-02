"""Drive the real application: launcher, server process, and font tabs.

The scenario runs in a process of its own, because a QApplication can only be
created once, and needs to be created after importing Qt WebEngine. It doesn't
touch the settings, the clipboard or the screen of the user.
"""

import json
import os
import pathlib
import shutil
import subprocess
import sys

import pytest

pytest.importorskip("PyQt6.QtWebEngineWidgets")

pakRoot = pathlib.Path(__file__).resolve().parent.parent
testFont = pathlib.Path(
    os.environ.get("FONTRA_TEST_FONT")
    or pakRoot.parent / "test-common" / "fonts" / "MutatorSans.fontra"
).resolve()

if not testFont.exists():
    pytest.skip("the Fontra test fonts are not available", allow_module_level=True)


@pytest.fixture(scope="module")
def results(tmp_path_factory):
    tmpPath = tmp_path_factory.mktemp("fontwindow")
    fontPath = tmpPath / "Test.fontra"
    shutil.copytree(testFont, fontPath)
    resultPath = tmpPath / "result.json"
    try:
        process = subprocess.run(
            [
                sys.executable,
                pathlib.Path(__file__).parent / "fontwindow_scenario.py",
                fontPath,
                resultPath,
            ],
            env=os.environ
            | {
                "QT_QPA_PLATFORM": "offscreen",
                "QTWEBENGINE_CHROMIUM_FLAGS": "--disable-gpu",
            },
            capture_output=True,
            encoding="utf-8",
            errors="replace",
            timeout=120,
        )
    except subprocess.TimeoutExpired as error:
        # Say where it stopped, as that is cut off in the message of the exception
        output = [
            text.decode(errors="replace") if isinstance(text, bytes) else text or ""
            for text in (error.stdout, error.stderr)
        ]
        pytest.fail(f"no end after 120 seconds:\n{output[0]}\n{output[1][-4000:]}")
    print(process.stdout)
    print(process.stderr)
    assert resultPath.exists(), "the scenario didn't finish"
    return json.loads(resultPath.read_text(encoding="utf-8"))


@pytest.mark.parametrize(
    "check",
    [
        "opens the font overview",
        "shows the font name in the title",
        "opens a glyph in a second tab",
        "calls the glyph page Type Design",
        "uses one window",
        "handles keyboard input",
        "saves an edit to disk",
        "copies and pastes",
        "takes a picture of the window",
        "shows the menus of the page in the title bar",
        "only shows a menu for text",
        "shows the source of a page",
        "shows the font in its folder",
        "follows the appearance settings",
        "switches to the tab of a named window",
        "a page can switch to the tab that opened it",
        "switches to the tab of an open font",
        "moves a tab to a window and back",
        "opens a pop-up in a window of its own",
        "keeps the home tab",
        "opens a proof sheet",
        "opens websites in the browser",
        "remembers client settings",
        "uses the language that was chosen in Fontra",
        "reloads a page that had a dialog",
        "opens a copy of the font",
        "closes a tab that is asking where to save",
        "closes a tab",
        "can ask a page to clean up its memory",
        "server knows the font was closed",
        "ends the processes of closed pages",
        "quits with open tabs",
    ],
)
def test_fontwindow(results, check):
    assert results.get(check) is True, results
