"""See test_fontwindow.py. Usage: fontwindow_scenario.py FONT RESULT_JSON"""

import json
import multiprocessing
import pathlib
import sys
import time

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent))


def main():
    fontPath, resultPath = [pathlib.Path(arg) for arg in sys.argv[1:3]]

    from PyQt6.QtCore import QEventLoop, QSettings, QStandardPaths, Qt, QTimer
    from PyQt6.QtTest import QTest
    from PyQt6.QtWidgets import QApplication

    import FontraPakMain as pak

    QStandardPaths.setTestModeEnabled(True)
    pak.applicationSettings = QSettings(
        str(resultPath.with_name("settings.ini")), QSettings.Format.IniFormat
    )
    openedInBrowser = []
    pak.openURL = openedInBrowser.append
    sys.argv = [sys.argv[0], "--new-instance", str(fontPath)]

    results = {}

    def wait(ms):
        loop = QEventLoop()
        QTimer.singleShot(ms, loop.quit)
        loop.exec()

    def waitFor(condition, timeout=15):
        end = time.monotonic() + timeout
        while time.monotonic() < end:
            value = condition()
            if value:
                return value
            wait(50)
        return None

    def js(window, code, timeout=10):
        """Run async code in the page, return the JSON result"""
        answer = []
        name = f"_result{time.monotonic_ns()}"
        window.page.runJavaScript(
            f"(async () => {{ {code} }})().then("
            f"v => window.{name} = JSON.stringify([v ?? null]),"
            f"e => window.{name} = JSON.stringify(['ERROR ' + e + e?.stack]));0"
        )
        end = time.monotonic() + timeout
        while time.monotonic() < end:
            answer.clear()
            window.page.runJavaScript(f"window.{name}", answer.append)
            waitFor(lambda: answer, 2)
            if answer and answer[0]:
                return json.loads(answer[0])[0]
            wait(50)
        return "TIMEOUT"

    def check(name, function):
        start = time.monotonic()
        try:
            value = function()
        except Exception as e:
            value = repr(e)
        results[name] = value
        print(f"{name}: {value} ({time.monotonic() - start:.1f}s)", flush=True)

    def mainWindow():
        return next(
            w
            for w in QApplication.topLevelWidgets()
            if isinstance(w, pak.FontraMainWidget)
        )

    def scenario():
        manager = pak.fontWindowManager
        windows = manager.windows

        def overviewOpens():
            waitFor(lambda: windows)
            return bool(
                waitFor(
                    lambda: js(
                        windows[0],
                        "return !!document.querySelector('glyph-cell')"
                        " || !!document.querySelector('glyph-cell-view')",
                    )
                    is True,
                    40,
                )
            )

        check("opens the font overview", overviewOpens)
        overview = windows[0]
        check(
            "shows the font name in the title",
            lambda: overview.windowTitle().endswith("Test.fontra")
            or overview.windowTitle(),
        )

        def openGlyph():
            js(
                overview,
                "window.open(location.href.replace('fontoverview', 'editor')"
                " .replace(/#.*/, ''))",
            )
            if not waitFor(lambda: len(windows) == 2):
                return "no window"
            editor = windows[1]
            waitFor(lambda: js(editor, "return !!window.editorController") is True)
            js(
                editor,
                """const c = window.editorController;
                const model = c.sceneController.sceneModel;
                c.sceneSettings.text = "A";
                while (!model.positionedLines?.[0]?.glyphs?.length)
                  await new Promise(r => setTimeout(r, 50));
                c.sceneSettings.selectedGlyph =
                  {lineIndex: 0, glyphIndex: 0, isEditing: true};
                while (model.getSelectedGlyphName() !== "A")
                  await new Promise(r => setTimeout(r, 50));
                await new Promise(r => setTimeout(r, 500));""",
            )
            state = js(
                editor,
                "return [editorController.sceneController.sceneModel"
                ".getSelectedGlyphName(),"
                " editorController.sceneSettings.selectedGlyph?.isEditing]",
            )
            return state == ["A", True] or state

        check("opens a glyph in a second window", openGlyph)
        editor = windows[1]

        def selection():
            return js(editor, "return [...editorController.sceneController.selection]")

        def press(key, modifiers=Qt.KeyboardModifier.NoModifier):
            editor.activateWindow()
            editor.view.setFocus()
            QTest.keyClick(editor.view.focusProxy(), key, modifiers)
            wait(300)

        control = Qt.KeyboardModifier.ControlModifier

        def keyboard():
            # QTest sends US key codes, whatever the keyboard layout of this computer
            js(
                editor,
                """const layout = new Map(
                  [..."abcdefghijklmnopqrstuvwxyz"].map(
                    c => ["Key" + c.toUpperCase(), c]));
                Object.defineProperty(navigator, "keyboard",
                  {value: {getLayoutMap: async () => layout}});
                // The welcome dialog appears on first use
                await new Promise(r => setTimeout(r, 1500));""",
            )
            press(Qt.Key.Key_Escape)
            js(editor, "document.querySelector('#edit-canvas').focus()")
            # The first key makes Fontra fetch the layout
            press(Qt.Key.Key_Shift)
            press(Qt.Key.Key_A, control)
            selected = selection()
            return len(selected) > 3 or selected

        check("handles keyboard input", keyboard)

        glyphPath = fontPath / "glyphs" / "A^1.json"

        def savesEdit():
            before = glyphPath.read_text(encoding="utf-8")
            press(Qt.Key.Key_Right)
            changed = waitFor(lambda: glyphPath.read_text(encoding="utf-8") != before)
            return bool(changed) or "file didn't change"

        check("saves an edit to disk", savesEdit)

        def copyPaste():
            press(Qt.Key.Key_C, control)
            wait(700)
            text = js(editor, "return await navigator.clipboard.readText()")
            if not text or text.startswith(("ERROR", "TIMEOUT")):
                return f"copy: {text!r}"
            count = (
                "const g = await editorController.sceneController.sceneModel"
                ".getSelectedStaticGlyphController(); return g.instance.path.numPoints"
            )
            before = js(editor, count)
            js(editor, "editorController.sceneController.selection = new Set()")
            press(Qt.Key.Key_V, control)
            if waitFor(lambda: js(editor, count) == before * 2, 5):
                return True
            dialogText = "return document.querySelector('modal-dialog')?.innerText"
            return [before, js(editor, count), js(editor, dialogText)]

        check("copies and pastes", copyPaste)

        def namedWindows():
            for _ in range(2):
                js(
                    editor,
                    "window.open('/applicationsettings.html#theme-settings-panel',"
                    " 'fontra.applicationsettings')",
                )
                wait(1500)
            return len(windows) == 3 or len(windows)

        check("reuses named windows", namedWindows)

        def proofWindow():
            count = len(windows)
            js(
                editor,
                "const w = window.open('', '_blank'); w.document.write("
                "'<title>Proof</title>ok'); w.document.close();",
            )
            waitFor(lambda: len(windows) > count, 3)
            wait(500)
            return windows[-1].windowTitle() == "Proof" or windows[-1].windowTitle()

        check("opens a proof window", proofWindow)

        def website():
            count = len(windows)
            js(editor, "window.open('https://docs.fontra.xyz', 'fontra.documentation')")
            wait(500)
            return (
                openedInBrowser == ["https://docs.fontra.xyz/"]
                and len(windows) == count
            ) or openedInBrowser

        check("opens websites in the browser", website)

        def settingsPersist():
            js(editor, "localStorage.setItem('test', 'yes')")
            return (
                not manager.profile.isOffTheRecord()
                and js(overview, "return localStorage.getItem('test')") == "yes"
            )

        check("remembers client settings", settingsPersist)

        def closes():
            count = len(windows)
            editor.close()
            return bool(waitFor(lambda: len(windows) == count - 1, 5))

        check("closes a window", closes)

        def allClosed():
            for window in list(windows):
                window.close()
            waitFor(lambda: not windows, 5)
            if waitFor(lambda: not mainWindow().openProjects, 10):
                return True
            return [len(windows), list(mainWindow().openProjects)]

        check("server knows the font was closed", allClosed)

        resultPath.write_text(json.dumps(results), encoding="utf-8")
        mainWindow().openProjects.clear()
        mainWindow().close()

    class ScenarioApplication(pak.FontraApplication):
        def exec(self):
            # A timer only works once there is an application
            QTimer.singleShot(0, scenario)
            return super().exec()

    pak.FontraApplication = ScenarioApplication
    pak.main()


if __name__ == "__main__":
    multiprocessing.freeze_support()
    main()
