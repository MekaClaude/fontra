"""Show Fontra in the application's own windows, instead of in a web browser.

This module only knows about URLs: it doesn't depend on the views themselves,
nor on the rest of Fontra Pak. Import it before creating the QApplication, as
Qt WebEngine requires that.
"""

import pathlib

from PyQt6.QtCore import QSettings, QStandardPaths, Qt, QTimer, QUrl
from PyQt6.QtGui import QColor, QGuiApplication, QKeySequence, QPalette, QShortcut
from PyQt6.QtNetwork import QTcpSocket
from PyQt6.QtQuickWidgets import QQuickWidget
from PyQt6.QtWebEngineCore import (
    QWebEngineDownloadRequest,
    QWebEnginePage,
    QWebEngineProfile,
    QWebEngineSettings,
)
from PyQt6.QtWebEngineWidgets import QWebEngineView
from PyQt6.QtWidgets import QFileDialog, QMainWindow, QMessageBox

try:
    from PyQt6.QtWebEngineCore import QWebEnginePermission
except ImportError:
    # Qt 6.7 (used for macOS) doesn't ask for permission to use the clipboard if
    # the settings allow it, and denies everything else if we don't respond.
    QWebEnginePermission = None

GEOMETRY_KEY = "fontWindowGeometry"
BACKGROUND_KEY = "fontWindowBackground"
CASCADE_OFFSET = 28
CLOSE_TIMEOUT_MS = 3000
SERVER_RETRY_MS = 100


def isSameOrigin(url: QUrl, other: QUrl) -> bool:
    return (url.scheme(), url.host(), url.port()) == (
        other.scheme(),
        other.host(),
        other.port(),
    )


class FontWindowManager:
    """Opens font windows, and keeps them alive until they are closed."""

    def __init__(self, serverURL: str, settings: QSettings, openExternalURL):
        self.serverURL = QUrl(serverURL)
        self.settings = settings
        self.openExternalURL = openExternalURL
        self.windows: list[FontWindow] = []
        self.serverIsReady = False
        self.pendingLoads: list[tuple[FontWindow, QUrl]] = []
        self.connectToServer()

        # A named profile is stored on disk, so that the user's Fontra settings
        # (theme, shortcuts, enabled plug-ins) are remembered between launches.
        self.profile = QWebEngineProfile("FontraPak")
        # The client files can change with every update of the application
        self.profile.setHttpCacheType(QWebEngineProfile.HttpCacheType.MemoryHttpCache)
        self.profile.downloadRequested.connect(self.downloadRequested)

        webSettings = self.profile.settings()
        attributes = QWebEngineSettings.WebAttribute
        for attribute in [
            attributes.JavascriptCanOpenWindows,
            attributes.JavascriptCanAccessClipboard,
            attributes.JavascriptCanPaste,
            attributes.FullScreenSupportEnabled,
        ]:
            webSettings.setAttribute(attribute, True)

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
        for window, url in self.pendingLoads:
            if window in self.windows:
                window.view.setUrl(url)
        self.pendingLoads = []

    def openURL(self, url: str) -> None:
        window = self.newWindow()
        if self.serverIsReady:
            window.view.setUrl(QUrl(url))
        else:
            self.pendingLoads.append((window, QUrl(url)))

    def newWindow(self) -> "FontWindow":
        window = FontWindow(self)
        self.windows.append(window)
        window.show()
        window.raise_()
        window.activateWindow()
        return window

    def windowClosed(self, window: "FontWindow") -> None:
        if window not in self.windows:
            return
        self.windows.remove(window)
        # We are called from the window's closeEvent(), and we just gave up the last
        # reference: the lambda keeps the window alive until the event is handled.
        QTimer.singleShot(0, lambda: window.deleteLater())

    def downloadRequested(self, download: QWebEngineDownloadRequest) -> None:
        folder = self.settings.value("activeFolder") or (
            QStandardPaths.writableLocation(
                QStandardPaths.StandardLocation.DownloadLocation
            )
        )
        parent = next((w for w in self.windows if w.page is download.page()), None)
        path, _ = QFileDialog.getSaveFileName(
            parent,
            "Save File...",
            str(pathlib.Path(folder) / download.suggestedFileName()),
        )
        if not path:
            download.cancel()
            return
        path = pathlib.Path(path)
        download.setDownloadDirectory(str(path.parent))
        download.setDownloadFileName(path.name)
        download.accept()


class FontPage(QWebEnginePage):
    def __init__(self, manager: FontWindowManager, parent):
        super().__init__(manager.profile, parent)
        self.manager = manager
        self.newWindowRequested.connect(self.openNewWindow)
        if QWebEnginePermission is not None:
            self.permissionRequested.connect(self.handlePermission)
        self.fullScreenRequested.connect(lambda request: request.accept())

    def acceptNavigationRequest(self, url, navigationType, isMainFrame):
        if isMainFrame and not self.manager.isInternalURL(url):
            self.manager.openExternalURL(url.toString())
            return False
        return super().acceptNavigationRequest(url, navigationType, isMainFrame)

    def openNewWindow(self, request):
        url = request.requestedUrl()
        if self.manager.isInternalURL(url):
            request.openIn(self.manager.newWindow().page)
        else:
            self.manager.openExternalURL(url.toString())

    def handlePermission(self, permission):
        if (
            permission.permissionType()
            == QWebEnginePermission.PermissionType.ClipboardReadWrite
            and isSameOrigin(permission.origin(), self.manager.serverURL)
        ):
            permission.grant()
        else:
            permission.deny()


class FontWindow(QMainWindow):
    def __init__(self, manager: FontWindowManager):
        super().__init__()
        self.manager = manager
        self.pageIsClosed = False
        self.devToolsView = None

        # If the page doesn't respond, close the window anyway
        self.closeTimer = QTimer(self)
        self.closeTimer.setSingleShot(True)
        self.closeTimer.setInterval(CLOSE_TIMEOUT_MS)
        self.closeTimer.timeout.connect(self.pageClosed)

        self.view = QWebEngineView(self)
        self.page = FontPage(manager, self.view)
        self.view.setPage(self.page)
        self.setCentralWidget(self.view)

        # Without this, new windows flash white, and resizing shows black edges
        backgroundColor = manager.backgroundColor
        self.page.setBackgroundColor(backgroundColor)
        palette = self.palette()
        palette.setColor(QPalette.ColorRole.Window, backgroundColor)
        self.setPalette(palette)
        self.page.loadFinished.connect(self.pageLoaded)

        # The web view adds its GPU surface when it starts loading. If the window is
        # visible by then, Qt has to destroy and recreate it, and it blinks. This
        # makes it a GPU window from the start.
        self.gpuSurface = QQuickWidget(self)
        self.gpuSurface.resize(1, 1)
        self.gpuSurface.lower()

        self.setWindowTitle("Fontra")
        self.page.titleChanged.connect(lambda title: self.setWindowTitle(title))
        self.page.windowCloseRequested.connect(self.unloadPage)
        self.page.fullScreenRequested.connect(
            lambda request: self.setFullScreen(request.toggleOn())
        )
        self.page.renderProcessTerminated.connect(self.renderProcessTerminated)

        for key, callback in [
            (QKeySequence("F11"), lambda: self.setFullScreen(not self.isFullScreen())),
            (QKeySequence("F5"), self.view.reload),
            (QKeySequence("F12"), self.showDevTools),
            (QKeySequence(QKeySequence.StandardKey.Close), self.close),
        ]:
            QShortcut(key, self).activated.connect(callback)

        self.restoreWindowGeometry()

    def pageLoaded(self, ok):
        if ok and isSameOrigin(self.page.url(), self.manager.serverURL):
            self.page.runJavaScript(
                "getComputedStyle(document.body).backgroundColor",
                self.manager.rememberBackgroundColor,
            )

    def restoreWindowGeometry(self):
        geometry = self.manager.settings.value(GEOMETRY_KEY)
        if geometry is None or not self.restoreGeometry(geometry):
            self.resize(1280, 860)
        openWindows = [w for w in self.manager.windows if w.isVisible()]
        if openWindows and not self.isMaximized():
            # Don't cover the previous window completely
            position = openWindows[-1].pos()
            self.move(position.x() + CASCADE_OFFSET, position.y() + CASCADE_OFFSET)

    def setFullScreen(self, fullScreen):
        if fullScreen:
            self.setWindowState(self.windowState() | Qt.WindowState.WindowFullScreen)
        else:
            self.setWindowState(self.windowState() & ~Qt.WindowState.WindowFullScreen)

    def showDevTools(self):
        if self.devToolsView is None:
            view = QWebEngineView()
            view.setAttribute(Qt.WidgetAttribute.WA_DeleteOnClose)
            view.setWindowTitle("Fontra Developer Tools")
            view.resize(1000, 700)
            self.page.setDevToolsPage(view.page())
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
        response = QMessageBox.warning(
            self,
            "Fontra",
            "This window stopped working. Do you want to reload it?",
            QMessageBox.StandardButton.Yes | QMessageBox.StandardButton.No,
            QMessageBox.StandardButton.Yes,
        )
        if response == QMessageBox.StandardButton.Yes:
            self.view.reload()

    def closeEvent(self, event):
        if not self.pageIsClosed:
            # Let the page finish first, as a browser does when closing a tab
            event.ignore()
            self.page.triggerAction(QWebEnginePage.WebAction.RequestClose)
            self.closeTimer.start()
            return

        if not self.isFullScreen():
            self.manager.settings.setValue(GEOMETRY_KEY, self.saveGeometry())
        if self.devToolsView is not None:
            self.devToolsView.close()
        self.manager.windowClosed(self)
        event.accept()

    def unloadPage(self):
        # Deleting a page doesn't close its connection to the server: that stays open
        # until we quit, and the server would think the font is still being edited.
        # Leaving the page does close the connection.
        self.page.loadFinished.connect(self.pageClosed)
        self.page.setUrl(QUrl("about:blank"))

    def pageClosed(self):
        if not self.pageIsClosed:
            self.pageIsClosed = True
            self.close()
