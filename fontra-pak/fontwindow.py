"""Show Fontra in the application's own window, instead of in a web browser.

Every page is a tab of the main window. Small pop-ups, and tabs that the user moves
out of the main window, get a window of their own.

This module only knows about URLs: it doesn't depend on the views themselves,
nor on the rest of Fontra Pak. Import it before creating the QApplication, as
Qt WebEngine requires that.
"""

import base64
import html
import json
import os
import pathlib
import secrets
import sys

import psutil
from PyQt6 import sip
from PyQt6.QtCore import (
    QBuffer,
    QIODevice,
    QPoint,
    QSettings,
    QStandardPaths,
    Qt,
    QTimer,
    QUrl,
    pyqtSignal,
)
from PyQt6.QtGui import QColor, QGuiApplication, QKeySequence, QPalette, QShortcut
from PyQt6.QtNetwork import QTcpSocket
from PyQt6.QtQuickWidgets import QQuickWidget
from PyQt6.QtWebEngineCore import (
    QWebEngineDownloadRequest,
    QWebEngineNewWindowRequest,
    QWebEnginePage,
    QWebEngineProfile,
    QWebEngineScript,
    QWebEngineSettings,
)
from PyQt6.QtWebEngineWidgets import QWebEngineView
from PyQt6.QtWidgets import (
    QFileDialog,
    QMainWindow,
    QMenu,
    QMessageBox,
    QStackedWidget,
    QTabBar,
    QVBoxLayout,
    QWidget,
)

from appearance import (
    Appearance,
    loadAppearance,
    saveAppearance,
    styleNativeTitleBar,
)
from titlebar import TitleBar
from translations import LANGUAGE_KEY, TEXTS, getLanguage, setLanguage, translate

try:
    from PyQt6.QtWebEngineCore import QWebEnginePermission
except ImportError:
    # Qt 6.7 (used for macOS) doesn't ask for permission to use the clipboard if
    # the settings allow it, and denies everything else if we don't respond.
    QWebEnginePermission = None

BACKGROUND_KEY = "fontWindowBackground"
CLOSE_TIMEOUT_MS = 3000
SERVER_RETRY_MS = 100

# Pages that keep nothing the user could lose: they are unloaded when they have been
# in the background for a while, and load again when the user returns to them.
DISCARDABLE_PAGES = {"/featureguide.html", "/applicationsettings.html"}
DISCARD_DELAY_MS = 5 * 60 * 1000

# When pages have been opened or closed, wait this long before giving back the memory
# they don't use anymore: the user can be busy with the next page
TIDY_DELAY_MS = 5 * 1000

# All pages come from our own server, so they don't need to be isolated from each
# other. One shared process uses a lot less memory than one for each font.
CHROMIUM_FLAGS = [
    "--process-per-site",
    "--disable-features=SpareRendererForSitePerProcess",
    # Lets us ask the JavaScript engine to clean up, see FontWindowManager.tidy()
    "--js-flags=--expose-gc-as=fontraPakCollectGarbage",
]

if sys.platform == "darwin":
    # The web engine of Qt 6.7, which we only use for macOS, crashes when a page that
    # has opened a dialog is closed or reloaded: it looks for the data of the dialogs
    # in the document it is deleting. With this, a new document doesn't take over the
    # place of the old one, but gets a place (a "render frame host") of its own.
    CHROMIUM_FLAGS.append("--enable-features=RenderDocument:level/all-frames")

# A browser brings a page to the front if another page asks for it: with
# window.focus(), or by opening a window with a name that is in use. The web engine
# leaves that to us, but doesn't tell us about it.
FOCUS_MESSAGE = f"fontra-pak-focus-{secrets.token_hex(8)}"
FOCUS_SCRIPT = """
(() => {
  const nativeOpen = window.open;
  const nativeFocus = window.focus;
  window.focus = function () {
    nativeFocus.call(window);
    console.debug(%s);
  };
  window.open = function (url, name, features) {
    const opened = nativeOpen.apply(window, arguments);
    if (opened && name && !name.startsWith("_")) {
      opened.focus();
    }
    return opened;
  };
})();
""" % json.dumps(
    FOCUS_MESSAGE
)


# A web page can't take a picture of the window, but we can. The page calls
# window.fontraPak.captureWindow(), and gets a data URL.
CAPTURE_MESSAGE = f"fontra-pak-capture-{secrets.token_hex(8)}"
CAPTURE_SCRIPT = """
(() => {
  let finish = null;
  window.fontraPak = Object.assign(window.fontraPak ?? {}, {
    captureWindow() {
      return new Promise((resolve, reject) => {
        finish?.("");
        finish = (url) => (url ? resolve(url) : reject(new Error("no picture")));
        console.debug(%s);
      });
    },
    windowCaptured(url) {
      finish?.(url);
      finish = null;
    },
  });
})();
""" % json.dumps(
    CAPTURE_MESSAGE
)

# What a page can tell us, or ask from us. Only Fontra itself is shown in our pages,
# but we still check everything we get: see Page.handleShellMessage().
SHELL_MESSAGE = f"fontra-pak-shell-{secrets.token_hex(8)}:"
SHELL_SCRIPT = """
(() => {
  const send = (name) => (value) =>
    console.debug(%s + JSON.stringify([name, value ?? null]));
  window.fontraPak = Object.assign(window.fontraPak ?? {}, {
    setAppearance: send("setAppearance"),
    setMenus: send("setMenus"),
    menuChanged: send("menuChanged"),
    setProject: send("setProject"),
    showFontInFolder: send("showFontInFolder"),
    command: send("command"),
    viewSource: send("viewSource"),
  });
  // The language setting of the editor. By now, our side knows the address of the page.
  document.addEventListener("DOMContentLoaded", () => {
    let language = localStorage.getItem("fontra-language-language") ?? "en";
    try {
      language = JSON.parse(language);
    } catch {
      // It is not always JSON
    }
    send("setLanguage")(language);
  });
})();
""" % json.dumps(
    SHELL_MESSAGE
)
# Wait until the page has nothing to do, so the user doesn't notice it
COLLECT_GARBAGE_SCRIPT = """
window.fontraPakCollectGarbage && requestIdleCallback(
  () => window.fontraPakCollectGarbage({ type: "major", execution: "async" })
);
"""
IN_TAB_SCRIPT = (
    "window.fontraPak = Object.assign(window.fontraPak ?? {}, { isInTab: %s });"
)
CAN_UPDATE_SCRIPT = (
    "window.fontraPak = Object.assign(window.fontraPak ?? {}, { canUpdate: true });"
)


def setChromiumFlags() -> None:
    """Call this before creating the QApplication"""
    name = "QTWEBENGINE_CHROMIUM_FLAGS"
    os.environ[name] = " ".join([os.environ.get(name, ""), *CHROMIUM_FLAGS]).strip()


def makeScript(sourceCode: str, name: str = "") -> QWebEngineScript:
    script = QWebEngineScript()
    script.setName(name)
    script.setSourceCode(sourceCode)
    script.setInjectionPoint(QWebEngineScript.InjectionPoint.DocumentCreation)
    script.setWorldId(QWebEngineScript.ScriptWorldId.MainWorld)
    return script


def isSameOrigin(url: QUrl, other: QUrl) -> bool:
    return (url.scheme(), url.host(), url.port()) == (
        other.scheme(),
        other.host(),
        other.port(),
    )


def isSamePage(url: QUrl, other: QUrl) -> bool:
    option = QUrl.UrlFormattingOption.RemoveFragment
    return url.adjusted(option) == other.adjusted(option)


def splitTitle(title: str) -> tuple[str, str]:
    """Turn "Fontra Font Overview — My" into a short title for the tab,
    "My – Font Overview", and the title of the window."""
    view, separator, name = title.partition(" — ")
    if view != "Fontra":
        view = view.removeprefix("Fontra ")
    if not separator:
        return view, title
    return f"{name} – {view}", title


def makeGPUWindow(window: QMainWindow) -> None:
    # A web view adds its GPU surface when it starts loading. If the window is
    # visible by then, Qt has to destroy and recreate it, and it blinks. This
    # makes it a GPU window from the start.
    window.gpuSurface = QQuickWidget(window)
    window.gpuSurface.resize(1, 1)
    window.gpuSurface.lower()


class FontWindowManager:
    """Opens pages, and keeps them alive until they are closed."""

    def __init__(self, serverURL: str, settings: QSettings, openExternalURL):
        self.serverURL = QUrl(serverURL)
        self.settings = settings
        self.openExternalURL = openExternalURL
        self.openLocalFile = None
        self.showFontInFolder = lambda url: None
        self.fontOpened = lambda url: None
        self.tabs: PageTabs | None = None
        self.views: list[PageView] = []
        self.popups: list[PopupWindow] = []
        self.allClosedCallback = None
        # What a page can ask for: name -> function
        self.commands = {}
        self.appearance: Appearance = loadAppearance(settings)
        self.appearanceCallback = None

        # A named profile is stored on disk, so that the user's Fontra settings
        # (theme, shortcuts, enabled plug-ins) are remembered between launches.
        self.profile = QWebEngineProfile("FontraPak")
        # The client files can change with every update of the application
        self.profile.setHttpCacheType(QWebEngineProfile.HttpCacheType.MemoryHttpCache)
        self.profile.downloadRequested.connect(self.downloadRequested)

        for sourceCode in [FOCUS_SCRIPT, CAPTURE_SCRIPT, SHELL_SCRIPT]:
            self.profile.scripts().insert(makeScript(sourceCode))

        webSettings = self.profile.settings()
        attributes = QWebEngineSettings.WebAttribute
        for attribute in [
            attributes.JavascriptCanOpenWindows,
            attributes.JavascriptCanAccessClipboard,
            attributes.JavascriptCanPaste,
            attributes.FullScreenSupportEnabled,
            # Scroll smoothly with the mouse wheel, like browsers do. Without this,
            # pages jump with every step of the wheel.
            attributes.ScrollAnimatorEnabled,
        ]:
            webSettings.setAttribute(attribute, True)

        # The processes that have shown our pages
        self.pageProcesses: dict[int, psutil.Process] = {}
        self.tidyTimer = QTimer()
        self.tidyTimer.setSingleShot(True)
        self.tidyTimer.setInterval(TIDY_DELAY_MS)
        self.tidyTimer.timeout.connect(self.tidy)

        self.serverIsReady = False
        self.pendingLoads: list[tuple[PageView, QUrl]] = []
        self.connectToServer()

    @property
    def backgroundColor(self) -> QColor:
        """The color to show until a page has something to show. The theme is a
        setting of the page, so we remember what it was the last time."""
        scheme = QGuiApplication.styleHints().colorScheme()
        default = "#333333" if scheme == Qt.ColorScheme.Dark else "#f6f6f6"
        color = QColor(self.settings.value(f"{BACKGROUND_KEY}-{scheme.name}", default))
        return color if color.isValid() else QColor(default)

    def rememberBackgroundColor(self, cssColor) -> None:
        # The value looks like "rgb(51, 51, 51)"
        parts = str(cssColor).removeprefix("rgb(").removesuffix(")").split(",")
        if len(parts) == 3 and all(part.strip().isdigit() for part in parts):
            scheme = QGuiApplication.styleHints().colorScheme()
            color = QColor(*[int(part) for part in parts])
            self.settings.setValue(f"{BACKGROUND_KEY}-{scheme.name}", color.name())

    def setAppearance(self, appearance: Appearance) -> None:
        if appearance == self.appearance:
            return
        self.appearance = appearance
        saveAppearance(self.settings, appearance)
        self.appearanceWasChanged()

    def setLanguage(self, language: str) -> None:
        if language not in ("en", *TEXTS):
            language = "en"
        self.settings.setValue(LANGUAGE_KEY, language)
        if language != getLanguage():
            setLanguage(language)
            if self.tabs is not None:
                self.tabs.updateTitleBar()

    def colorSchemeChanged(self) -> None:
        self.appearance = loadAppearance(self.settings)
        self.appearanceWasChanged()

    def appearanceWasChanged(self) -> None:
        for view in self.views:
            view.updateZoom()
        for popup in self.popups:
            styleNativeTitleBar(popup, self.appearance)
        if self.appearanceCallback is not None:
            self.appearanceCallback()

    def setUpdateCommand(self, command) -> None:
        """Let pages offer to look for a new version. Not every app can be updated,
        so call this before opening pages, and only if this one can."""
        self.commands["checkForUpdates"] = command
        self.profile.scripts().insert(makeScript(CAN_UPDATE_SCRIPT, "canUpdate"))

    def runCommand(self, name: str) -> None:
        command = self.commands.get(name)
        if command is not None:
            # Commands can show a dialog: let the page continue first
            QTimer.singleShot(0, command)

    def isInternalURL(self, url: QUrl) -> bool:
        if url.isEmpty() or url.scheme() in {"about", "blob", "data"}:
            return True
        return isSameOrigin(url, self.serverURL)

    def connectToServer(self) -> None:
        """The server starts at the same time as we do. If we were launched with a
        font, we get here before the server can respond."""
        self.socket = QTcpSocket()
        self.socket.connected.connect(self.serverResponded)
        self.socket.errorOccurred.connect(
            lambda error: QTimer.singleShot(SERVER_RETRY_MS, self.connectToServer)
        )
        self.socket.connectToHost(self.serverURL.host(), self.serverURL.port())

    def serverResponded(self) -> None:
        if self.serverIsReady:
            return
        self.serverIsReady = True
        self.socket.errorOccurred.disconnect()
        self.socket.disconnectFromHost()
        for view, url in self.pendingLoads:
            if view in self.views:
                view.setUrl(url)
        self.pendingLoads = []

    def openURL(self, url: str) -> None:
        url = QUrl(url)
        for view in self.views:
            if isSamePage(view.requestedURL, url) and not view.isClosing:
                self.showView(view)
                return
        view = self.newView(url)
        if self.serverIsReady:
            view.setUrl(url)
        else:
            self.pendingLoads.append((view, url))

    def newView(self, url: QUrl, inPopup: bool = False) -> "PageView":
        view = PageView(self, url)
        self.views.append(view)
        if inPopup or self.tabs is None:
            self.showInPopup(view)
        else:
            self.tabs.addView(view)
        self.showView(view)
        return view

    def showView(self, view: "PageView") -> None:
        window = view.window()
        if self.tabs is not None and self.tabs.indexOf(view) >= 0:
            self.tabs.setCurrentWidget(view)
        if window.isMinimized():
            window.setWindowState(
                window.windowState() & ~Qt.WindowState.WindowMinimized
            )
        window.show()
        window.raise_()
        window.activateWindow()
        view.setFocus()

    def showInPopup(self, view: "PageView") -> None:
        popup = PopupWindow(self, view)
        self.popups.append(popup)
        popup.show()

    def moveToPopup(self, view: "PageView") -> None:
        self.tabs.removeView(view)
        self.showInPopup(view)

    def moveToTab(self, view: "PageView") -> None:
        popup = view.window()
        popup.releaseView()
        self.tabs.addView(view)
        self.showView(view)

    def viewClosed(self, view: "PageView") -> None:
        if view not in self.views:
            return
        self.views.remove(view)
        if self.tabs is not None:
            self.tabs.removeView(view)
        for popup in list(self.popups):
            if popup.view is view:
                popup.releaseView()
        # We are called by a signal of the view, and we just gave up the last
        # reference: the lambda keeps the view alive until the signal is handled.
        QTimer.singleShot(0, lambda: view.deleteLater())
        self.tidyTimer.start()
        if not self.views and self.allClosedCallback is not None:
            callback, self.allClosedCallback = self.allClosedCallback, None
            QTimer.singleShot(0, callback)

    def rememberProcess(self, page: QWebEnginePage) -> None:
        pid = page.renderProcessPid()
        if pid <= 0:
            return  # The page has no process, and 0 is a process of the system
        try:
            self.pageProcesses[pid] = psutil.Process(pid)
        except psutil.Error:
            pass  # It has just ended
        self.tidyTimer.start()

    def tidy(self) -> None:
        """Give back memory that pages don't use anymore"""
        pages = [page for view in self.views for page in view.allPages()]
        if any(page.isLoading() for page in pages):
            # We can't be sure yet which process it will use
            self.tidyTimer.start()
            return
        pagesByProcess = {page.renderProcessPid(): page for page in pages}

        # The web engine doesn't always end the process of pages that were closed,
        # and that process then keeps all their memory
        for pid in set(self.pageProcesses) - set(pagesByProcess):
            process = self.pageProcesses.pop(pid)
            try:
                # This also checks that it is still the same process: the number of a
                # process that has ended can be given to another program
                process.terminate()
            except psutil.Error:
                pass  # It has already ended

        # A process that is still in use holds on to what it had loaded for pages that
        # were closed. The JavaScript engine only cleans up when it needs the space.
        for pid, page in pagesByProcess.items():
            if pid in self.pageProcesses:
                page.runJavaScript(COLLECT_GARBAGE_SCRIPT)

    def closeAll(self, callback) -> None:
        """Close all pages, then call the callback"""
        if not self.views:
            callback()
            return
        self.allClosedCallback = callback
        for view in list(self.views):
            view.requestClose()

    def openProjects(self) -> set[str]:
        """The identifiers of the fonts that are open in our own pages"""
        from urllib.parse import parse_qs

        projects = set()
        for view in self.views:
            query = view.requestedURL.query(QUrl.ComponentFormattingOption.FullyEncoded)
            projects.update(parse_qs(query).get("project", []))
        return projects

    def downloadRequested(self, download: QWebEngineDownloadRequest) -> None:
        folder = self.settings.value("activeFolder") or (
            QStandardPaths.writableLocation(
                QStandardPaths.StandardLocation.DownloadLocation
            )
        )
        parent = next((v for v in self.views if v.page() is download.page()), None)
        suffix = pathlib.Path(download.suggestedFileName()).suffix
        if parent is not None:
            parent.openDialogs += 1
        try:
            path, _ = QFileDialog.getSaveFileName(
                parent,
                translate("Save File..."),
                str(pathlib.Path(folder) / download.suggestedFileName()),
                # With a filter, a name typed without extension gets one
                f"*{suffix}" if suffix else "",
            )
        finally:
            if parent is not None:
                parent.dialogClosed()
        if sip.isdeleted(download):
            return  # The page was closed in the meantime
        if not path:
            download.cancel()
            return
        path = pathlib.Path(path)
        download.setDownloadDirectory(str(path.parent))
        download.setDownloadFileName(path.name)
        download.accept()


class Page(QWebEnginePage):
    focusRequested = pyqtSignal()
    captureRequested = pyqtSignal()
    menusReceived = pyqtSignal(list)
    openMenuReceived = pyqtSignal(int)
    projectReceived = pyqtSignal(dict)
    folderRequested = pyqtSignal()
    sourceRequested = pyqtSignal()

    def __init__(self, manager: FontWindowManager, parent):
        super().__init__(manager.profile, parent)
        self.manager = manager
        self.newWindowRequested.connect(self.openNewWindow)
        if QWebEnginePermission is not None:
            self.permissionRequested.connect(self.handlePermission)
        self.fullScreenRequested.connect(lambda request: request.accept())

    def javaScriptConsoleMessage(self, level, message, lineNumber, sourceID):
        if message == FOCUS_MESSAGE:
            self.focusRequested.emit()
        elif message == CAPTURE_MESSAGE:
            self.captureRequested.emit()
        elif message.startswith(SHELL_MESSAGE):
            self.handleShellMessage(message.removeprefix(SHELL_MESSAGE))
        else:
            super().javaScriptConsoleMessage(level, message, lineNumber, sourceID)

    def handleShellMessage(self, message):
        if not isSameOrigin(self.url(), self.manager.serverURL):
            return
        try:
            name, value = json.loads(message)
        except (TypeError, ValueError):
            return
        if name == "setAppearance":
            appearance = Appearance.fromDict(value)
            if appearance is not None:
                self.manager.setAppearance(appearance)
        elif name == "setLanguage" and isinstance(value, str):
            self.manager.setLanguage(value)
        elif name == "setMenus" and isinstance(value, list):
            self.menusReceived.emit([str(title) for title in value])
        elif name == "menuChanged" and isinstance(value, int):
            self.openMenuReceived.emit(value)
        elif name == "setProject" and isinstance(value, dict):
            self.projectReceived.emit(
                {
                    "title": str(value.get("title", "")),
                    "isReadOnly": value.get("isReadOnly") is True,
                }
            )
        elif name == "showFontInFolder":
            self.folderRequested.emit()
        elif name == "viewSource":
            self.sourceRequested.emit()
        elif name == "command" and isinstance(value, str):
            self.manager.runCommand(value)

    def acceptNavigationRequest(self, url, navigationType, isMainFrame):
        if isMainFrame and not self.manager.isInternalURL(url):
            self.openOutside(url)
            return False
        return super().acceptNavigationRequest(url, navigationType, isMainFrame)

    def openOutside(self, url):
        if url.isLocalFile() and self.manager.openLocalFile is not None:
            # A file that was dropped on the page, and that the page didn't handle
            path = url.toLocalFile()
            QTimer.singleShot(0, lambda: self.manager.openLocalFile(path))
        else:
            self.manager.openExternalURL(url.toString())

    def openNewWindow(self, request):
        url = request.requestedUrl()
        if self.manager.isInternalURL(url):
            inPopup = (
                request.destination()
                == QWebEngineNewWindowRequest.DestinationType.InNewDialog
            )
            request.openIn(self.manager.newView(url, inPopup).page())
        else:
            self.openOutside(url)

    def handlePermission(self, permission):
        if (
            permission.permissionType()
            == QWebEnginePermission.PermissionType.ClipboardReadWrite
            and isSameOrigin(permission.origin(), self.manager.serverURL)
        ):
            permission.grant()
        else:
            permission.deny()


class PageView(QWebEngineView):
    fullScreenToggled = pyqtSignal(bool)
    menusChanged = pyqtSignal()
    openMenuChanged = pyqtSignal(int)

    def __init__(self, manager: FontWindowManager, url: QUrl):
        super().__init__()
        self.manager = manager
        self.initialURL = url
        self.isClosing = False
        self.isClosed = False
        # Dialogs that belong to this page, and whether it has to close after them
        self.openDialogs = 0
        self.closeAfterDialogs = False
        self.reloadWhenShown = False
        self.devToolsView = None
        self.sourceView = None
        self.menus: list[str] = []
        self.project: dict | None = None
        self.hasNewMenus = False

        # If the page doesn't respond, close it anyway
        self.closeTimer = QTimer(self)
        self.closeTimer.setSingleShot(True)
        self.closeTimer.setInterval(CLOSE_TIMEOUT_MS)
        self.closeTimer.timeout.connect(self.pageClosed)

        self.discardTimer = QTimer(self)
        self.discardTimer.setSingleShot(True)
        self.discardTimer.setInterval(DISCARD_DELAY_MS)
        self.discardTimer.timeout.connect(self.discard)

        page = Page(manager, self)
        self.setPage(page)
        # Without this, new pages flash white
        page.setBackgroundColor(manager.backgroundColor)
        page.loadStarted.connect(self.pageStarted)
        page.loadFinished.connect(self.pageLoaded)
        page.menusReceived.connect(self.setMenus)
        page.openMenuReceived.connect(self.openMenuChanged)
        page.projectReceived.connect(self.setProject)
        page.folderRequested.connect(self.showFontInFolder)
        page.sourceRequested.connect(self.showSource)
        # Chromium has its own idea of zooming, for example with Ctrl and the mouse
        # wheel. The interface size is ours.
        if hasattr(page, "zoomFactorChanged"):
            page.zoomFactorChanged.connect(
                lambda factor: QTimer.singleShot(0, self.updateZoom)
            )
        self.updateZoom()
        page.focusRequested.connect(lambda: manager.showView(self))
        page.captureRequested.connect(self.captureWindow)
        page.windowCloseRequested.connect(self.unloadPage)
        page.fullScreenRequested.connect(
            lambda request: self.fullScreenToggled.emit(request.toggleOn())
        )
        page.renderProcessTerminated.connect(self.renderProcessTerminated)

    @property
    def requestedURL(self) -> QUrl:
        url = self.page().url()
        return self.initialURL if url.isEmpty() else url

    def updateZoom(self):
        zoom = self.manager.appearance.scale
        if not self.isClosed and abs(self.zoomFactor() - zoom) > 0.001:
            self.setZoomFactor(zoom)

    def allPages(self) -> list[QWebEnginePage]:
        """Our page, and the pages of the windows that belong to it"""
        views = [self, self.devToolsView, self.sourceView]
        return [view.page() for view in views if view is not None]

    def callShell(self, name, *args):
        """Call a function that the page gave us"""
        arguments = ", ".join(json.dumps(arg) for arg in args)
        self.page().runJavaScript(f"window.fontraPak?.{name}?.({arguments})")

    def setInTab(self, isInTab: bool):
        """In a tab, the title bar of the window has the menus of the page"""
        scripts = self.page().scripts()
        for script in scripts.find("inTab"):
            scripts.remove(script)
        value = json.dumps(isInTab)
        scripts.insert(makeScript(IN_TAB_SCRIPT % value, "inTab"))
        self.page().runJavaScript(
            f"if (window.fontraPak) {{ window.fontraPak.isInTab = {value};"
            f" document.documentElement.classList.toggle('in-tab', {value});"
            f" window.fontraPak.onInTabChange?.({value}); }}"
        )

    def setMenus(self, menus):
        self.hasNewMenus = True
        if menus != self.menus:
            self.menus = menus
            self.menusChanged.emit()

    def setProject(self, project):
        self.project = project
        self.menusChanged.emit()
        self.manager.fontOpened(self.requestedURL)

    def showFontInFolder(self):
        self.manager.showFontInFolder(self.requestedURL)

    def pageStarted(self):
        self.hasNewMenus = False
        self.openMenuChanged.emit(-1)

    @property
    def pageTitle(self) -> str:
        title = self.title()
        # Until a page has a title, the web engine uses its address, which contains
        # the path of the font
        if title.startswith((self.manager.serverURL.authority(), "http://")):
            title = ""
        return title or "Fontra"

    def pageLoaded(self, ok):
        self.updateZoom()
        self.manager.rememberProcess(self.page())
        if not self.hasNewMenus and (self.menus or self.project):
            # Another page than before, without menus
            self.menus = []
            self.project = None
            self.menusChanged.emit()
        if ok and isSameOrigin(self.page().url(), self.manager.serverURL):
            self.page().runJavaScript(
                "getComputedStyle(document.body).backgroundColor",
                self.manager.rememberBackgroundColor,
            )

    def captureWindow(self):
        """Give the page a picture of the window it is in"""
        buffer = QBuffer()
        buffer.open(QIODevice.OpenModeFlag.WriteOnly)
        url = ""
        if self.isVisible() and self.window().grab().save(buffer, "PNG"):
            data = base64.b64encode(buffer.data().data()).decode("ascii")
            url = f"data:image/png;base64,{data}"
        self.page().runJavaScript(f"window.fontraPak.windowCaptured({json.dumps(url)})")

    def showEvent(self, event):
        self.discardTimer.stop()
        super().showEvent(event)
        if self.reloadWhenShown:
            self.reloadWhenShown = False
            self.reload()

    def hideEvent(self, event):
        super().hideEvent(event)
        if self.page().url().path() in DISCARDABLE_PAGES:
            self.discardTimer.start()

    def discard(self):
        # The page becomes active again by itself when it's shown
        if not self.isVisible() and not self.isClosing and self.devToolsView is None:
            self.page().setLifecycleState(QWebEnginePage.LifecycleState.Discarded)

    def showDevTools(self):
        if self.devToolsView is None:
            view = QWebEngineView()
            view.setAttribute(Qt.WidgetAttribute.WA_DeleteOnClose)
            view.setWindowTitle(translate("Fontra Developer Tools"))
            view.resize(1000, 700)
            self.page().setDevToolsPage(view.page())
            self.devToolsView = view
            view.destroyed.connect(self.devToolsClosed)
            view.show()
        else:
            self.devToolsView.raise_()

    def devToolsClosed(self):
        self.devToolsView = None

    def showSource(self):
        if self.sourceView is None:
            view = SourceView(self.manager, self.requestedURL)
            view.setAttribute(Qt.WidgetAttribute.WA_DeleteOnClose)
            view.setWindowTitle(f"Page Source — {self.pageTitle}")
            view.resize(1000, 700)
            self.sourceView = view
            view.destroyed.connect(self.sourceClosed)
            view.show()
        else:
            self.sourceView.raise_()
            self.sourceView.activateWindow()

    def sourceClosed(self):
        self.sourceView = None

    def contextMenuEvent(self, event):
        """We only get here if the page doesn't show a menu of its own"""
        showTextMenu(self, event)

    def renderProcessTerminated(self, status, exitCode):
        if (
            status
            == QWebEnginePage.RenderProcessTerminationStatus.NormalTerminationStatus
        ):
            return
        if self.isClosing:
            self.pageClosed()
            return
        if not self.isVisible():
            # All pages share a process: only ask about the ones the user can see
            self.reloadWhenShown = True
            return
        response = QMessageBox.warning(
            self,
            "Fontra",
            translate("This page stopped working. Do you want to reload it?"),
            QMessageBox.StandardButton.Yes | QMessageBox.StandardButton.No,
            QMessageBox.StandardButton.Yes,
        )
        if response == QMessageBox.StandardButton.Yes:
            self.reload()

    def requestClose(self):
        """Let the page finish first, as a browser does when closing a tab"""
        if self.isClosing:
            return
        self.isClosing = True
        self.closeTimer.start()
        if self.page().lifecycleState() == QWebEnginePage.LifecycleState.Discarded:
            self.pageClosed()
        else:
            self.page().triggerAction(QWebEnginePage.WebAction.RequestClose)

    def unloadPage(self):
        # Deleting a page doesn't close its connection to the server: that stays open
        # until we quit, and the server would think the font is still being edited.
        # Leaving the page does close the connection.
        self.isClosing = True
        self.closeTimer.start()
        self.page().loadFinished.connect(self.pageClosed)
        self.page().setUrl(QUrl("about:blank"))

    def pageClosed(self):
        if self.isClosed:
            return
        if self.openDialogs:
            # Deleting the page would delete the dialog while it is still running
            self.closeAfterDialogs = True
            return
        self.isClosed = True
        self.closeTimer.stop()
        if self.devToolsView is not None:
            self.devToolsView.close()
        if self.sourceView is not None:
            self.sourceView.close()
        self.manager.viewClosed(self)

    def dialogClosed(self):
        self.openDialogs -= 1
        if self.closeAfterDialogs and not self.openDialogs:
            # Not now: the answer of the dialog still has to be handled
            QTimer.singleShot(0, self.pageClosed)


class SourceView(QWebEngineView):
    """A window with the HTML of a page, for developers"""

    def __init__(self, manager: FontWindowManager, url: QUrl):
        super().__init__()
        page = QWebEnginePage(manager.profile, self)
        self.setPage(page)
        self.setUrl(
            QUrl(
                "view-source:"
                + url.toString(QUrl.ComponentFormattingOption.FullyEncoded)
            )
        )

    def contextMenuEvent(self, event):
        showTextMenu(self, event)


def showTextMenu(view: QWebEngineView, event) -> None:
    """The menu of a web browser has commands that make no sense in an app, such as
    "Back" and "Save page". Only offer what can be done with text."""
    action = QWebEnginePage.WebAction
    request = view.lastContextMenuRequest()
    if request is None:
        return
    if request.isContentEditable():
        actions = [
            action.Undo,
            action.Redo,
            None,
            action.Cut,
            action.Copy,
            action.Paste,
            None,
            action.SelectAll,
        ]
    elif request.selectedText():
        actions = [action.Copy]
    else:
        return
    menu = QMenu(view)
    menu.setAttribute(Qt.WidgetAttribute.WA_DeleteOnClose)
    for item in actions:
        if item is None:
            menu.addSeparator()
        else:
            menu.addAction(view.pageAction(item))
    menu.popup(event.globalPos())


class PageTabs(QWidget):
    """The contents of the main window: the title bar with the tabs, and the page of
    the current tab. The first one is the home screen, which has no tab: the icon in
    the title bar leads to it."""

    currentChanged = pyqtSignal(int)
    pageFullScreenToggled = pyqtSignal(bool)
    folderRequested = pyqtSignal(PageView)

    def __init__(self, manager: FontWindowManager, home, appIcon, parent):
        super().__init__(parent)
        self.manager = manager
        self.home = home
        self.homeMenus = []
        self.views: list[PageView] = []  # in the order of the tabs
        self.previousWidget = None
        self.lastWidget = home

        self.titleBar = TitleBar(appIcon)
        self.stack = QStackedWidget()
        self.stack.addWidget(home)
        layout = QVBoxLayout(self)
        layout.setContentsMargins(0, 0, 0, 0)
        layout.setSpacing(0)
        layout.addWidget(self.titleBar)
        layout.addWidget(self.stack, 1)

        bar = self.tabBar()
        bar.setAtHome(True)
        bar.tabMoved.connect(lambda a, b: self.views.insert(b, self.views.pop(a)))
        bar.tabCloseRequested.connect(lambda index: self.closeTab(index + 1))
        bar.currentChanged.connect(self.tabWasSelected)
        # At home, the current tab of the tab bar isn't open, but can be clicked
        bar.tabBarClicked.connect(self.tabWasSelected)
        bar.setContextMenuPolicy(Qt.ContextMenuPolicy.CustomContextMenu)
        bar.customContextMenuRequested.connect(self.showContextMenu)
        self.titleBar.homeButton.clicked.connect(self.goHome)
        self.titleBar.folderButton.clicked.connect(self.requestFolder)
        self.titleBar.menuRequested.connect(self.openPageMenu)
        self.titleBar.menuDismissed.connect(self.closePageMenu)
        self.titleBar.homeButton.isSelected = True

    # The same methods as QTabWidget has, and these count the home screen, too

    def tabBar(self) -> QTabBar:
        return self.titleBar.tabs

    def count(self) -> int:
        return len(self.views) + 1

    def widget(self, index) -> QWidget | None:
        widgets = [self.home, *self.views]
        return widgets[index] if 0 <= index < len(widgets) else None

    def indexOf(self, widget) -> int:
        widgets = [self.home, *self.views]
        return widgets.index(widget) if widget in widgets else -1

    def currentWidget(self) -> QWidget:
        return self.stack.currentWidget()

    def currentIndex(self) -> int:
        return self.indexOf(self.currentWidget())

    def setCurrentIndex(self, index: int):
        widget = self.widget(index)
        if widget is not None:
            self.setCurrentWidget(widget)

    def tabText(self, index: int) -> str:
        return self.tabBar().tabText(index - 1) if index > 0 else translate("Home")

    def setCurrentWidget(self, widget):
        index = self.indexOf(widget)
        if index < 0:
            return
        bar = self.tabBar()
        if index > 0 and bar.currentIndex() != index - 1:
            blocked = bar.blockSignals(True)
            bar.setCurrentIndex(index - 1)
            bar.blockSignals(blocked)
        isChanged = widget is not self.currentWidget()
        if isChanged:
            self.closePageMenu()
            self.stack.setCurrentWidget(widget)
        bar.setAtHome(index == 0)
        self.titleBar.homeButton.isSelected = index == 0
        self.titleBar.homeButton.update()
        if not isChanged:
            return
        if widget is not self.lastWidget:
            self.previousWidget, self.lastWidget = self.lastWidget, widget
        self.updateTitleBar()
        if index > 0:
            widget.setFocus()
            self.updateTitle(index)
        self.currentChanged.emit(index)

    def tabWasSelected(self, index: int):
        if 0 <= index < len(self.views):
            self.setCurrentIndex(index + 1)

    def goHome(self):
        self.setCurrentIndex(0)

    @property
    def currentView(self) -> PageView | None:
        widget = self.currentWidget()
        return widget if isinstance(widget, PageView) else None

    # Tabs

    def addView(self, view: PageView):
        current = self.currentIndex()
        # Like a browser: next to the tab it was opened from
        index = current + 1 if current > 0 else self.count()
        self.views.insert(index - 1, view)
        self.stack.addWidget(view)
        bar = self.tabBar()
        blocked = bar.blockSignals(True)
        bar.insertTab(index - 1, "")
        bar.blockSignals(blocked)
        view.setInTab(True)
        view.titleChanged.connect(self.titleWasChanged)
        view.fullScreenToggled.connect(self.pageFullScreenToggled)
        view.menusChanged.connect(self.updateTitleBar)
        view.openMenuChanged.connect(self.pageMenuChanged)
        self.updateTitle(index)

    def removeView(self, view: PageView):
        index = self.indexOf(view)
        if index < 0:
            return
        if view is self.currentWidget():
            # Return to the tab the user came from
            target = self.previousWidget
            if self.indexOf(target) < 0:
                target = self.widget(index + 1) or self.widget(index - 1)
            self.setCurrentWidget(target)
        view.titleChanged.disconnect(self.titleWasChanged)
        view.fullScreenToggled.disconnect(self.pageFullScreenToggled)
        view.menusChanged.disconnect(self.updateTitleBar)
        view.openMenuChanged.disconnect(self.pageMenuChanged)
        bar = self.tabBar()
        blocked = bar.blockSignals(True)
        self.views.remove(view)
        bar.removeTab(index - 1)
        if self.currentView is not None:
            bar.setCurrentIndex(self.currentIndex() - 1)
        bar.blockSignals(blocked)
        self.stack.removeWidget(view)
        view.setInTab(False)
        # The view can be deleted from here on: don't hold on to it
        if self.previousWidget is view:
            self.previousWidget = None

    def titleWasChanged(self):
        self.updateTitle(self.indexOf(self.sender()))

    def updateTitle(self, index):
        view = self.widget(index)
        if not isinstance(view, PageView) or view.isClosing:
            return
        title, toolTip = splitTitle(view.pageTitle)
        self.tabBar().setTabText(index - 1, title.replace("&", "&&"))
        self.tabBar().setTabToolTip(index - 1, html.escape(toolTip))
        if index == self.currentIndex():
            self.window().setWindowTitle(toolTip)

    def closeTab(self, index):
        widget = self.widget(index)
        if isinstance(widget, PageView):
            widget.requestClose()

    def showContextMenu(self, position):
        view = self.widget(self.tabBar().tabAt(position) + 1)
        if not isinstance(view, PageView):
            return
        menu = QMenu(self)
        menu.addAction(translate("Close"), view.requestClose)
        menu.addAction(translate("Close other tabs"), lambda: self.closeOthers(view))
        menu.addSeparator()
        menu.addAction(
            translate("Move to a new window"), lambda: self.manager.moveToPopup(view)
        )
        menu.exec(self.tabBar().mapToGlobal(position))

    def closeOthers(self, view):
        for other in reversed(self.views):
            if other is not view:
                other.requestClose()

    def step(self, delta):
        self.setCurrentIndex((self.currentIndex() + delta) % self.count())

    # What the title bar shows depends on the page

    def setHomeMenus(self, menus):
        """Our own menus, as (title, QMenu), for the home screen and for pages that
        don't have menus"""
        self.homeMenus = menus
        self.updateTitleBar()

    def updateTitleBar(self):
        view = self.currentView
        self.titleBar.setMenus(
            (view.menus if view else None)
            or [(translate(title), menu) for title, menu in self.homeMenus]
        )
        button = self.titleBar.folderButton
        project = view.project if view else None
        button.setVisible(project is not None)
        if project is not None:
            button.setShape("lockedFolder" if project["isReadOnly"] else "folder")
            button.setAccessibleName(project["title"])
            button.setToolTip(html.escape(project["title"]).replace("\n", "<br>"))

    def requestFolder(self):
        if self.currentView is not None:
            self.folderRequested.emit(self.currentView)

    def openPageMenu(self, index: int):
        view = self.currentView
        if view is None:
            return
        zoom = view.zoomFactor()
        positions = [
            (button.mapTo(self, QPoint()).x() - view.mapTo(self, QPoint()).x()) / zoom
            for button in self.titleBar.menuButtons
        ]
        view.setFocus()
        view.callShell("openMenu", index, positions)

    def closePageMenu(self):
        if self.currentView is not None and self.titleBar.openMenuIndex >= 0:
            self.currentView.callShell("closeMenu")

    def pageMenuChanged(self, index: int):
        if self.sender() is self.currentView:
            self.titleBar.menuChanged(index)


def addPageShortcuts(window: QMainWindow, getView, closeView):
    """The keys that work on the page in the window, if there is one"""

    def withView(function):
        def callback():
            view = getView()
            if view is not None:
                function(view)

        return callback

    def toggleFullScreen():
        window.setWindowState(window.windowState() ^ Qt.WindowState.WindowFullScreen)

    for key, callback in [
        ("F11", toggleFullScreen),
        ("F5", withView(lambda view: view.reload())),
        ("F12", withView(lambda view: view.showDevTools())),
        ("Ctrl+W", withView(closeView)),
    ]:
        QShortcut(QKeySequence(key), window).activated.connect(callback)


class PopupWindow(QMainWindow):
    """A window with a single page"""

    def __init__(self, manager: FontWindowManager, view: PageView):
        super().__init__()
        self.manager = manager
        self.view = view
        makeGPUWindow(self)
        # Without this, resizing shows black edges
        palette = self.palette()
        palette.setColor(QPalette.ColorRole.Window, manager.backgroundColor)
        self.setPalette(palette)
        self.resize(1100, 760)
        self.setCentralWidget(view)
        view.show()
        self.updateTitle()
        styleNativeTitleBar(self, manager.appearance)
        view.titleChanged.connect(self.updateTitle)
        view.fullScreenToggled.connect(self.setFullScreen)
        view.page().geometryChangeRequested.connect(self.setPageGeometry)
        addPageShortcuts(self, lambda: self.view, lambda view: view.requestClose())
        shortcut = QShortcut(QKeySequence(QKeySequence.StandardKey.Close), self)
        shortcut.activated.connect(self.close)

        if manager.tabs is not None:
            menu = self.menuBar().addMenu(translate("&Window"))
            menu.addAction(
                translate("Move to a tab"), lambda: manager.moveToTab(self.view)
            )
            menu.addAction(translate("Close"), self.close)

    def updateTitle(self):
        self.setWindowTitle(self.view.pageTitle)

    def setPageGeometry(self, geometry):
        if geometry.width() > 100 and geometry.height() > 100:
            self.resize(geometry.size())

    def setFullScreen(self, fullScreen):
        self.menuBar().setVisible(not fullScreen)
        if fullScreen:
            self.setWindowState(self.windowState() | Qt.WindowState.WindowFullScreen)
        else:
            self.setWindowState(self.windowState() & ~Qt.WindowState.WindowFullScreen)

    def releaseView(self):
        """Give up the page, and close"""
        view, self.view = self.view, None
        if view is None:
            return
        view.titleChanged.disconnect(self.updateTitle)
        view.fullScreenToggled.disconnect(self.setFullScreen)
        view.page().geometryChangeRequested.disconnect(self.setPageGeometry)
        self.takeCentralWidget()
        view.setParent(None)
        self.manager.popups.remove(self)
        self.hide()
        QTimer.singleShot(0, lambda: self.deleteLater())

    def closeEvent(self, event):
        if self.view is not None:
            event.ignore()
            self.view.requestClose()
