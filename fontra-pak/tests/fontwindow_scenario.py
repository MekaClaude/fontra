"""See test_fontwindow.py. Usage: fontwindow_scenario.py FONT RESULT_JSON"""

import faulthandler
import json
import multiprocessing
import pathlib
import sys
import time

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent))


def main():
    faulthandler.dump_traceback_later(110)  # shows where it hangs
    fontPath, resultPath = [pathlib.Path(arg) for arg in sys.argv[1:3]]

    from PyQt6.QtCore import QEventLoop, QPoint, QSettings, QStandardPaths, Qt, QTimer
    from PyQt6.QtGui import QContextMenuEvent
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

    def js(view, code, timeout=10):
        """Run async code in the page, return the JSON result"""
        answer = []
        name = f"_result{time.monotonic_ns()}"
        view.page().runJavaScript(
            f"(async () => {{ {code} }})().then("
            f"v => window.{name} = JSON.stringify([v ?? null]),"
            f"e => window.{name} = JSON.stringify(['ERROR ' + e + e?.stack]));0"
        )
        end = time.monotonic() + timeout
        while time.monotonic() < end:
            answer.clear()
            view.page().runJavaScript(f"window.{name}", answer.append)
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
        views = manager.views
        tabs = manager.tabs

        def overviewOpens():
            waitFor(lambda: views)
            return bool(
                waitFor(
                    lambda: js(
                        views[0],
                        "return !!document.querySelector('glyph-cell')"
                        " || !!document.querySelector('glyph-cell-view')",
                    )
                    is True,
                    40,
                )
            )

        check("opens the font overview", overviewOpens)
        overview = views[0]
        check(
            "shows the font name in the title",
            lambda: (
                tabs.tabText(1) == "Test – Font Overview"
                and mainWindow().windowTitle() == "Fontra Font Overview — Test"
            )
            or [tabs.tabText(1), mainWindow().windowTitle()],
        )

        def openGlyph():
            js(
                overview,
                "window.open(location.href.replace('fontoverview', 'editor')"
                " .replace(/#.*/, ''))",
            )
            if not waitFor(lambda: len(views) == 2):
                return "no tab"
            editor = views[1]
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

        check("opens a glyph in a second tab", openGlyph)
        editor = views[1]

        check(
            "calls the glyph page Type Design",
            lambda: (
                tabs.tabText(2) == "Test – Type Design"
                and mainWindow().windowTitle() == "Type Design — Test"
            )
            or [tabs.tabText(2), mainWindow().windowTitle()],
        )

        def visibleWindows():
            return [w for w in QApplication.topLevelWidgets() if w.isVisible()]

        check(
            "uses one window",
            lambda: (visibleWindows() == [mainWindow()] and tabs.count() == 3)
            or [str(visibleWindows()), tabs.count()],
        )

        def selection():
            return js(editor, "return [...editorController.sceneController.selection]")

        def press(key, modifiers=Qt.KeyboardModifier.NoModifier):
            editor.window().activateWindow()
            editor.setFocus()
            QTest.keyClick(editor.focusProxy(), key, modifiers)
            wait(300)

        control = (
            Qt.KeyboardModifier.MetaModifier
            if sys.platform == "darwin"
            else Qt.KeyboardModifier.ControlModifier
        )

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

        def capturesWindow():
            # The picture must show the page, and not only the tabs above it
            js(
                editor,
                """window.testCover = document.createElement("div");
                testCover.style =
                  "position:fixed; inset:0; z-index:9999; background:rgb(10,200,30)";
                document.body.append(testCover);
                await new Promise(r => setTimeout(r, 300));""",
            )
            size = editor.window().size()
            result = js(
                editor,
                """const image = new Image();
                image.src = await window.fontraPak.captureWindow();
                await image.decode();
                testCover.remove();
                const canvas = document.createElement("canvas");
                canvas.width = image.width;
                canvas.height = image.height;
                const context = canvas.getContext("2d");
                context.drawImage(image, 0, 0);
                const x = image.width / 2;
                const y = image.height / 2;
                return [image.width / devicePixelRatio, image.height / devicePixelRatio,
                  ...context.getImageData(x, y, 1, 1).data];""",
            )
            return result == [size.width(), size.height(), 10, 200, 30, 255] or result

        check("takes a picture of the window", capturesWindow)

        def titleBar():
            tabs.setCurrentWidget(editor)
            bar = tabs.titleBar
            if "Glyph" not in [button.text() for button in bar.menuButtons]:
                return [button.text() for button in bar.menuButtons]
            QTest.mouseClick(bar.menuButtons[0], Qt.MouseButton.LeftButton)
            if not waitFor(lambda: bar.openMenuIndex == 0, 3):
                return "the menu didn't open"
            QTest.mouseClick(bar.menuButtons[0], Qt.MouseButton.LeftButton)
            if not waitFor(lambda: bar.openMenuIndex == -1, 3):
                return "the menu didn't close"
            if bar.folderButton.isHidden() or "Test.fontra" not in (
                bar.folderButton.toolTip()
            ):
                return "no folder button"
            QTest.mouseClick(bar.homeButton, Qt.MouseButton.LeftButton)
            if tabs.currentIndex() != 0:
                return "the icon doesn't lead to the home screen"
            titles = [button.text() for button in bar.menuButtons]
            tabs.setCurrentWidget(editor)
            isMac = sys.platform == "darwin"
            expected = [] if isMac else ["File", "Settings", "Help"]
            return titles == expected or ["home menus", *titles]

        check("shows the menus of the page in the title bar", titleBar)

        def textMenus():
            def getMenu(prepare):
                js(
                    editor,
                    """document.querySelector("#test-menu")?.remove();
                    const div = document.createElement("div");
                    div.id = "test-menu";
                    div.style =
                      "position:fixed; inset:0; z-index:9999; background:white";
                    div.innerHTML = "<input value='text'>"
                      + "<p style='font-size:60px; margin:0'>text</p>";
                    document.body.append(div);
                    const [input, text] = div.children;
                    input.style = "width:300px; height:60px";
                    window.getSelection().removeAllRanges();
                    """
                    + prepare,
                )
                wait(300)
                position = QPoint(20, 100 if "text;" in prepare else 20)
                target = editor.focusProxy()
                QTest.mouseClick(
                    target,
                    Qt.MouseButton.RightButton,
                    Qt.KeyboardModifier.NoModifier,
                    position,
                )
                event = QContextMenuEvent(
                    QContextMenuEvent.Reason.Mouse,
                    position,
                    target.mapToGlobal(position),
                )
                QApplication.sendEvent(target, event)
                menu = waitFor(QApplication.activePopupWidget, 1.5)
                if not menu:
                    return []
                titles = [a.text() for a in menu.actions() if not a.isSeparator()]
                menu.close()
                return [title.replace("&", "") for title in titles]

            inField = getMenu("input.focus();")
            onText = getMenu("getSelection().selectAllChildren(text); text;")
            elsewhere = getMenu("text;")
            js(editor, "document.querySelector('#test-menu').remove()")
            return (
                {"Cut", "Copy", "Paste"} <= set(inField)
                and not {"Back", "Reload"} & set(inField)
                and onText == ["Copy"]
                and elsewhere == []
            ) or [inField, onText, elsewhere]

        check("only shows a menu for text", textMenus)

        def showsSource():
            js(editor, "window.fontraPak.viewSource()")
            view = waitFor(lambda: editor.sourceView, 3)
            if not view:
                return "no window"

            def getText():
                answer = []
                view.page().toPlainText(answer.append)
                waitFor(lambda: answer, 2)
                return answer[0] if answer else ""

            found = waitFor(lambda: "<!doctype html>" in getText().lower(), 5)
            result = found or [view.url().toString(), getText()[:200]]
            view.close()
            return result

        check("shows the source of a page", showsSource)

        def showsFolder():
            shown = []
            pak.showInFolder = shown.append
            js(editor, "window.fontraPak.showFontInFolder()")
            waitFor(lambda: shown, 3)
            return shown == [fontPath] or str(shown)

        check("shows the font in its folder", showsFolder)

        def appearance():
            def setSize(size):
                js(
                    editor,
                    """window.fontraPak.setAppearance({isDark: true, corners: "round",
                      interfaceSize: %s, colors: {accent: "#123456", bar: "nonsense"}});
                    """
                    % size,
                )

            setSize(130)
            if not waitFor(lambda: abs(overview.zoomFactor() - 1.3) < 0.01, 3):
                return overview.zoomFactor()
            colors = manager.appearance.colors
            if colors["accent"] != "#123456" or colors["bar"] != "#3c3c3c":
                return colors
            if pak.loadAppearance(pak.applicationSettings) != manager.appearance:
                return "not saved"
            setSize(100)
            return bool(waitFor(lambda: abs(overview.zoomFactor() - 1) < 0.01, 3))

        check("follows the appearance settings", appearance)

        def namedWindows():
            for _ in range(2):
                js(
                    editor,
                    "window.open('/applicationsettings.html#theme-settings-panel',"
                    " 'fontra.applicationsettings')",
                )
                wait(1500)
                settings = tabs.currentView
                if settings is editor:
                    return "didn't switch to the tab"
                tabs.setCurrentWidget(editor)
            return len(views) == 3 or len(views)

        check("switches to the tab of a named window", namedWindows)

        def focusOpener():
            guide = next(v for v in views if v not in (overview, editor))
            tabs.setCurrentWidget(guide)
            js(guide, "window.opener.focus()")
            return bool(waitFor(lambda: tabs.currentView is editor, 3))

        check("a page can switch to the tab that opened it", focusOpener)

        def sameFontAgain():
            count = len(views)
            tabs.setCurrentIndex(0)
            mainWindow().openFiles([str(fontPath)])
            wait(300)
            return (tabs.currentView is overview and len(views) == count) or len(views)

        check("switches to the tab of an open font", sameFontAgain)

        def moveOutAndBack():
            tabs.setCurrentWidget(editor)
            count = tabs.count()
            js(editor, "window.stillHere = 1")
            manager.moveToPopup(editor)
            wait(500)
            if not (editor.isVisible() and editor.window() is not mainWindow()):
                return "not in a window"
            if tabs.count() != count - 1:
                return "still in a tab"
            manager.moveToTab(editor)
            wait(500)
            if tabs.currentView is not editor or manager.popups:
                return "not in a tab"
            return js(editor, "return window.stillHere") == 1 or "page was reloaded"

        check("moves a tab to a window and back", moveOutAndBack)

        def dialogWindow():
            js(editor, "window.open('/', 'small', 'popup,width=400,height=300')")
            wait(700)
            if len(manager.popups) != 1:
                return len(manager.popups)
            manager.popups[0].close()
            return bool(waitFor(lambda: not manager.popups, 5))

        check("opens a pop-up in a window of its own", dialogWindow)

        def homeStays():
            tabs.closeTab(0)
            tabs.tabBar().moveTab(0, 2)
            wait(100)
            return tabs.indexOf(tabs.home) == 0

        check("keeps the home tab", homeStays)

        def proofWindow():
            count = len(views)
            js(
                editor,
                "const w = window.open('', '_blank'); w.document.write("
                "'<title>Proof</title>ok'); w.document.close();",
            )
            waitFor(lambda: len(views) > count, 3)
            wait(500)
            return views[-1].title() == "Proof" or views[-1].title()

        check("opens a proof sheet", proofWindow)

        def website():
            count = len(views)
            js(editor, "window.open('https://docs.fontra.xyz', 'fontra.documentation')")
            wait(500)
            return (
                openedInBrowser == ["https://docs.fontra.xyz/"]
                and len(views) == count
            ) or openedInBrowser

        check("opens websites in the browser", website)

        def settingsPersist():
            js(editor, "localStorage.setItem('test', 'yes')")
            return (
                not manager.profile.isOffTheRecord()
                and js(overview, "return localStorage.getItem('test')") == "yes"
            )

        check("remembers client settings", settingsPersist)

        def followsLanguage():
            from translations import getLanguage

            key = "fontra-language-language"
            chosen = []
            for language in ["fr", "en"]:
                js(editor, f"localStorage.setItem('{key}', '{language}')")
                editor.reload()
                waitFor(lambda: getLanguage() == language, 15)
                chosen.append(getLanguage())
            js(editor, f"localStorage.removeItem('{key}')")
            # What comes next needs the editor
            waitFor(
                lambda: js(
                    editor,
                    "return !!globalThis.editorController?.fontController.canHaveVersions",
                )
                is True,
                20,
            )
            return chosen == ["fr", "en"] or chosen

        check("uses the language that was chosen in Fontra", followsLanguage)

        def reloadsAfterDialog():
            # With Qt 6.7, leaving a page that had opened a dialog crashed the app
            js(
                overview,
                "const d = document.createElement('dialog'); document.body.append(d);"
                "d.showModal(); d.close(); d.remove();",
            )
            wait(500)
            js(overview, "window.beforeReload = true; location.reload()")
            waitFor(lambda: js(overview, "return !window.beforeReload"), 10)
            wait(1000)
            return overview in views

        check("reloads a page that had a dialog", reloadsAfterDialog)

        def duplicates():
            count = len(views)
            result = js(
                editor,
                """const find = (root, test) => {
                  for (const element of root.querySelectorAll("*")) {
                    const found = test(element) ? element
                      : element.shadowRoot && find(element.shadowRoot, test);
                    if (found) return found;
                  }
                };
                const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
                editorController.fontController.versionCommand("saveVersion", {name: "x"});
                const bar = find(document, (e) => e.localName === "menu-bar");
                bar.toggleMenuAt(1, {});
                await sleep(300);
                const item = find(document, (e) => !e.children.length
                  && e.textContent.startsWith("Duplicate font"));
                for (const type of ["mousedown", "mouseup"]) {
                  item.dispatchEvent(new MouseEvent(type, {bubbles: true}));
                }
                await sleep(500);
                const dialog = document.querySelector("modal-dialog");
                dialog.defaultButton.click();""",
            )
            if not waitFor(lambda: len(views) == count + 1, 10):
                return f"no new tab ({result})"
            copyPath = fontPath.with_name("Test copy.fontra")
            recentFiles = waitFor(
                lambda: (
                    paths := pak.applicationSettings.value("recentFiles", [], type=list)
                )
                and str(copyPath) in paths
                and paths,
                10,
            )
            if not recentFiles:
                return "not in the recent fonts"
            views[-1].requestClose()
            waitFor(lambda: len(views) == count, 5)
            return (
                copyPath.exists() and fontPath.with_name("Versions").exists()
            ) or "no files"

        check("opens a copy of the font", duplicates)

        def closesWhileSaving():
            """Close a tab while its Save dialog asks about replacing a file"""
            from PyQt6.QtWidgets import QDialogButtonBox, QFileDialog, QMessageBox

            count = len(views)
            js(overview, "window.open(location.href)")
            if not waitFor(lambda: len(views) == count + 1):
                return "no tab"
            view = views[-1]
            waitFor(lambda: js(view, "return !!window.fontOverviewController") is True)
            existing = resultPath.with_name("existing.txt")
            existing.write_text("before")
            pak.applicationSettings.setValue("activeFolder", str(existing.parent))
            steps = []

            # The dialogs have event loops of their own, so we work with a timer. It
            # is a new one each time: a timer doesn't go off during its own function.
            def step():
                if "answered" in steps:
                    return
                QTimer.singleShot(100, step)
                widgets = QApplication.topLevelWidgets()
                dialog = next((w for w in widgets if isinstance(w, QFileDialog)), None)
                boxes = [w for w in widgets if isinstance(w, QMessageBox)]
                question = next((w for w in boxes if w.isVisible()), None)
                if not steps and dialog is not None and dialog.isVisible():
                    steps.append("dialog")
                    # accept() is not allowed on Linux. Returns after the question.
                    buttons = dialog.findChild(QDialogButtonBox)
                    buttons.button(QDialogButtonBox.StandardButton.Save).click()
                elif steps == ["dialog"] and question is not None:
                    steps.append("question")
                    view.requestClose()
                    # Longer than the page gets to close by itself
                    QTimer.singleShot(5000, lambda: steps.append("waited"))
                elif steps[-1:] == ["waited"]:
                    steps.append("answered")
                    if question is not None:
                        question.button(QMessageBox.StandardButton.Yes).click()

            step()
            js(
                view,
                """const link = document.createElement("a");
                link.href = URL.createObjectURL(new Blob(["after"]));
                link.download = "existing.txt";
                link.click();""",
            )
            waitFor(lambda: "answered" in steps, 15)
            closed = bool(waitFor(lambda: len(views) == count, 8))
            expected = ["dialog", "question", "waited", "answered"]
            return (closed and steps == expected) or [closed, steps]

        check("closes a tab that is asking where to save", closesWhileSaving)

        def closes():
            count = len(views)
            tabs.setCurrentWidget(editor)
            mainWindow().closeCurrent()
            return bool(waitFor(lambda: len(views) == count - 1, 5))

        check("closes a tab", closes)

        def canCleanUp():
            return (
                js(overview, "return typeof window.fontraPakCollectGarbage")
                == "function"
            )

        check("can ask a page to clean up its memory", canCleanUp)

        pageProcesses = list(manager.pageProcesses.values())

        def allClosed():
            for view in list(views):
                view.requestClose()
            waitFor(lambda: not views, 5)
            if tabs.currentIndex() != 0:
                return "not on the home tab"
            if waitFor(lambda: not mainWindow().openProjects, 10):
                return True
            return [len(views), list(mainWindow().openProjects)]

        check("server knows the font was closed", allClosed)

        def endsProcesses():
            if not pageProcesses:
                return "no processes"
            return bool(
                waitFor(lambda: not any(p.is_running() for p in pageProcesses), 20)
            )

        check("ends the processes of closed pages", endsProcesses)

        def quits():
            window = mainWindow()
            window.openFiles([str(fontPath)])
            waitFor(lambda: window.openProjects, 20)
            wait(1000)
            # This would wait for an answer if there was a question
            window.close()
            return bool(waitFor(lambda: not window.isVisible(), 8)) and not views

        check("quits with open tabs", quits)

        resultPath.write_text(json.dumps(results), encoding="utf-8")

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
