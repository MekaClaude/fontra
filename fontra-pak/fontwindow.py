"""Show Fontra in the application's own window, instead of in a web browser.

Every page is a tab of the main window. Small pop-ups, and tabs that the user moves
out of the main window, get a window of their own.

This module only knows about URLs: it doesn't depend on the views themselves,
nor on the rest of Fontra Pak. Import it before creating the QApplication, as
Qt WebEngine requires that.
"""

import base64
import json
import os
import pathlib
import secrets

from PyQt6.QtCore import (
    QBuffer,
    QIODevice,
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
    QTabBar,
    QTabWidget,
    QToolButton,
)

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

# All pages come from our own server, so they don't need to be isolated from each
# other. One shared process uses a lot less memory than one for each font.
CHROMIUM_FLAGS = [
    "--process-per-site",
    "--disable-features=SpareRendererForSitePerProcess",
]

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
""" % json.dumps(FOCUS_MESSAGE)


# A web page can't take a picture of the window, but we can. The page calls
# window.fontraPak.captureWindow(), and gets a data URL.
CAPTURE_MESSAGE = f"fontra-pak-capture-{secrets.token_hex(8)}"
CAPTURE_SCRIPT = """
(() => {
  let finish = null;
  window.fontraPak = {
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
  };
})();
""" % json.dumps(CAPTURE_MESSAGE)


def setChromiumFlags() -> None:
    """Call this before creating the QApplication"""
    name = "QTWEBENGINE_CHROMIUM_FLAGS"
    os.environ[name] = " ".join([os.environ.get(name, ""), *CHROMIUM_FLAGS]).strip()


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
    """Turn "Fontra Font Overview — C:\\Fonts\\My.fontra" into a short title for the
    tab, "My.fontra – Font Overview", and a tool tip."""
    view, separator, path = title.partition(" — ")
    if view != "Fontra":
        view = view.removeprefix("Fontra ")
    if not separator:
        return view, title
    name = path.replace("\\", "/").rstrip("/").rsplit("/", 1)[-1]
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
        self.tabs: PageTabs | None = None
        self.views: list[PageView] = []
        self.popups: list[PopupWindow] = []
        self.allClosedCallback = None

        # A named profile is stored on disk, so that the user's Fontra settings
        # (theme, shortcuts, enabled plug-ins) are remembered between launches.
        self.profile = QWebEngineProfile("FontraPak")
        # The client files can change with every update of the application
        self.profile.setHttpCacheType(QWebEngineProfile.HttpCacheType.MemoryHttpCache)
        self.profile.downloadRequested.connect(self.downloadRequested)

        for sourceCode in [FOCUS_SCRIPT, CAPTURE_SCRIPT]:
            script = QWebEngineScript()
            script.setSourceCode(sourceCode)
            script.setInjectionPoint(QWebEngineScript.InjectionPoint.DocumentCreation)
            script.setWorldId(QWebEngineScript.ScriptWorldId.MainWorld)
            self.profile.scripts().insert(script)

        webSettings = self.profile.settings()
        attributes = QWebEngineSettings.WebAttribute
        for attribute in [
            attributes.JavascriptCanOpenWindows,
            attributes.JavascriptCanAccessClipboard,
            attributes.JavascriptCanPaste,
            attributes.FullScreenSupportEnabled,
        ]:
            webSettings.setAttribute(attribute, True)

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
            window.setWindowState(window.windowState() & ~Qt.WindowState.WindowMinimized)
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
        if not self.views and self.allClosedCallback is not None:
            callback, self.allClosedCallback = self.allClosedCallback, None
            QTimer.singleShot(0, callback)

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
        path, _ = QFileDialog.getSaveFileName(
            parent,
            "Save File...",
            str(pathlib.Path(folder) / download.suggestedFileName()),
            # With a filter, a name typed without extension gets one
            f"*{suffix}" if suffix else "",
        )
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
        else:
            super().javaScriptConsoleMessage(level, message, lineNumber, sourceID)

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

    def __init__(self, manager: FontWindowManager, url: QUrl):
        super().__init__()
        self.manager = manager
        self.initialURL = url
        self.isClosing = False
        self.isClosed = False
        self.reloadWhenShown = False
        self.devToolsView = None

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
        page.loadFinished.connect(self.pageLoaded)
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

    def pageLoaded(self, ok):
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
            view.setWindowTitle("Fontra Developer Tools")
            view.resize(1000, 700)
            self.page().setDevToolsPage(view.page())
            self.devToolsView = view
            view.destroyed.connect(self.devToolsClosed)
            view.show()
        else:
            self.devToolsView.raise_()

    def devToolsClosed(self):
        self.devToolsView = None

    def renderProcessTerminated(self, status, exitCode):
        if status == QWebEnginePage.RenderProcessTerminationStatus.NormalTerminationStatus:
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
            "This page stopped working. Do you want to reload it?",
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
        self.isClosed = True
        self.closeTimer.stop()
        if self.devToolsView is not None:
            self.devToolsView.close()
        self.manager.viewClosed(self)


class PageTabs(QTabWidget):
    """The tabs of the main window. The first tab is the home screen, and can't be
    closed."""

    pageFullScreenToggled = pyqtSignal(bool)

    def __init__(self, manager: FontWindowManager, home, parent):
        super().__init__(parent)
        self.manager = manager
        self.setDocumentMode(True)
        self.setMovable(True)
        self.setTabsClosable(True)
        self.setUsesScrollButtons(True)
        self.setElideMode(Qt.TextElideMode.ElideRight)
        self.addTab(home, "Home")
        for side in [QTabBar.ButtonPosition.LeftSide, QTabBar.ButtonPosition.RightSide]:
            self.tabBar().setTabButton(0, side, None)
        self.home = home
        self.previousWidget = None
        self.lastWidget = home

        self.tabCloseRequested.connect(self.closeTab)
        self.tabBar().tabMoved.connect(self.keepHomeFirst)
        self.tabBar().setContextMenuPolicy(Qt.ContextMenuPolicy.CustomContextMenu)
        self.tabBar().customContextMenuRequested.connect(self.showContextMenu)
        self.currentChanged.connect(self.currentWasChanged)

    def setOpenMenu(self, menu: QMenu):
        button = QToolButton()
        button.setText("+  Font")
        button.setToolTip("New or open font")
        button.setStyleSheet(
            "QToolButton { padding: 3px 10px; }"
            "QToolButton::menu-indicator { image: none; }"
        )
        button.setAutoRaise(True)
        button.setPopupMode(QToolButton.ToolButtonPopupMode.InstantPopup)
        button.setMenu(menu)
        self.setCornerWidget(button)

    def addView(self, view: PageView):
        current = self.currentIndex()
        # Like a browser: next to the tab it was opened from
        index = self.insertTab(current + 1 if current > 0 else self.count(), view, "")
        view.titleChanged.connect(self.titleWasChanged)
        view.fullScreenToggled.connect(self.pageFullScreenToggled)
        self.updateTitle(index)

    def removeView(self, view: PageView):
        index = self.indexOf(view)
        if index < 0:
            return
        if index == self.currentIndex() and self.previousWidget is not None:
            # Return to the tab the user came from
            self.setCurrentWidget(self.previousWidget)
        view.titleChanged.disconnect(self.titleWasChanged)
        view.fullScreenToggled.disconnect(self.pageFullScreenToggled)
        self.removeTab(self.indexOf(view))
        # The view can be deleted from here on: don't hold on to it
        if self.previousWidget is view:
            self.previousWidget = None
        if self.lastWidget is view:
            self.lastWidget = self.currentWidget()

    def titleWasChanged(self):
        self.updateTitle(self.indexOf(self.sender()))

    def updateTitle(self, index):
        view = self.widget(index)
        if view is None or view.isClosing:
            return
        title, toolTip = splitTitle(view.title() or "Fontra")
        self.setTabText(index, title.replace("&", "&&"))
        self.setTabToolTip(index, toolTip)
        if index == self.currentIndex():
            self.window().setWindowTitle(toolTip)

    def currentWasChanged(self, index):
        widget = self.widget(index)
        if widget is not self.lastWidget:
            self.previousWidget, self.lastWidget = self.lastWidget, widget
        if isinstance(widget, PageView):
            widget.setFocus()
            self.updateTitle(index)

    def keepHomeFirst(self):
        index = self.indexOf(self.home)
        if index != 0:
            self.tabBar().moveTab(index, 0)

    @property
    def currentView(self) -> PageView | None:
        widget = self.currentWidget()
        return widget if isinstance(widget, PageView) else None

    def closeTab(self, index):
        widget = self.widget(index)
        if isinstance(widget, PageView):
            widget.requestClose()

    def showContextMenu(self, position):
        view = self.widget(self.tabBar().tabAt(position))
        if not isinstance(view, PageView):
            return
        menu = QMenu(self)
        menu.addAction("Close", view.requestClose)
        menu.addAction("Close other tabs", lambda: self.closeOthers(view))
        menu.addSeparator()
        menu.addAction("Move to a new window", lambda: self.manager.moveToPopup(view))
        menu.exec(self.tabBar().mapToGlobal(position))

    def closeOthers(self, view):
        for index in reversed(range(self.count())):
            if self.widget(index) is not view:
                self.closeTab(index)

    def step(self, delta):
        self.setCurrentIndex((self.currentIndex() + delta) % self.count())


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
        self.setWindowTitle(view.title() or "Fontra")
        view.titleChanged.connect(self.setWindowTitle)
        view.fullScreenToggled.connect(self.setFullScreen)
        view.page().geometryChangeRequested.connect(self.setPageGeometry)
        addPageShortcuts(self, lambda: self.view, lambda view: view.requestClose())
        shortcut = QShortcut(QKeySequence(QKeySequence.StandardKey.Close), self)
        shortcut.activated.connect(self.close)

        if manager.tabs is not None:
            menu = self.menuBar().addMenu("&Window")
            menu.addAction("Move to a tab", lambda: manager.moveToTab(self.view))
            menu.addAction("Close", self.close)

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
        view.titleChanged.disconnect(self.setWindowTitle)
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
