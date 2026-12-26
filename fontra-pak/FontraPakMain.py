import asyncio
import errno
import hashlib
import json
import logging
import multiprocessing
import os
import pathlib
import secrets
import signal
import socket
import subprocess
import sys
import tempfile
import threading
import traceback
import webbrowser
from contextlib import aclosing
from datetime import datetime
from importlib.metadata import entry_points
from random import uniform
from urllib.parse import parse_qs, quote, urlencode
from urllib.request import urlopen

import certifi
import psutil
from fontra import __version__ as fontraVersion
from fontra.core.urlfragment import dumpURLFragment
from fontraserver import runFontraServer
from PyQt6.QtCore import (
    QEvent,
    QFileInfo,
    QObject,
    QPointF,
    QRect,
    QRectF,
    QSettings,
    QSize,
    Qt,
    QTimer,
    QUrl,
    pyqtSignal,
)
from PyQt6.QtGui import (
    QAction,
    QFont,
    QIcon,
    QKeySequence,
    QPainter,
    QPalette,
    QPen,
    QPolygonF,
    QShortcut,
)
from PyQt6.QtNetwork import QLocalServer, QLocalSocket
from PyQt6.QtWidgets import (
    QApplication,
    QCheckBox,
    QDialog,
    QFileDialog,
    QFileIconProvider,
    QFormLayout,
    QFrame,
    QHBoxLayout,
    QLabel,
    QLineEdit,
    QListWidget,
    QListWidgetItem,
    QMainWindow,
    QMenu,
    QMessageBox,
    QPlainTextEdit,
    QProgressDialog,
    QPushButton,
    QSizePolicy,
    QStyle,
    QStyledItemDelegate,
    QStyleOptionButton,
    QVBoxLayout,
    QWidget,
)

from appearance import (
    loadAppearance,
    makePalette,
    makeStyleSheet,
    styleNativeTitleBar,
)

# Only the server process, and exporting and creating fonts, need most of Fontra. To
# save memory, this process imports those modules when it needs them.

# The same as in fontra.filesystem.projectmanager
fileExtensions = {
    f".{ep.name}" for ep in entry_points(group="fontra.filesystem.backends")
}

fileTypes = [
    # name, extension
    ("Fontra", "fontra"),
    ("Designspace", "designspace"),
    ("Unified Font Object", "ufo"),
    ("RoboCJK", "rcjk"),
]

fileTypesMapping = {
    f"{name} (*.{extension})": f".{extension}" for name, extension in fileTypes
}

fileTypesMappingForNewFont = {
    key: value for key, value in fileTypesMapping.items() if "rcjk" not in value
}

exportFileTypes = [
    # name, extension
    ("TrueType", "ttf"),
    ("OpenType", "otf"),
    ("Webfont", "woff2"),
] + fileTypes

exportFileTypesMapping = {
    f"{name} (*.{extension})": f".{extension}" for name, extension in exportFileTypes
}

exportExtensionMapping = {v: k for k, v in exportFileTypesMapping.items()}

openFontFilter = f"Fonts ({' '.join(f'*{ext}' for ext in sorted(fileExtensions))})"

changelogURL = "https://fontra.xyz/changelog.html"
docsURL = "https://docs.fontra.xyz"
latestReleasePageURL = "https://github.com/fontra/fontra-pak/releases/latest"


def resourcePath(relativePath):
    # sys._MEIPASS is set inside a PyInstaller bundle
    base = getattr(sys, "_MEIPASS", None)
    base = pathlib.Path(base) if base is not None else pathlib.Path(__file__).parent
    return base / relativePath


def runningAsFlatpak() -> bool:
    # Every Flatpak sandbox bind-mounts this file in, regardless of app ID.
    # More reliable than checking the FLATPAK_ID env var, which can be unset.
    return os.path.exists("/.flatpak-info")


def openURL(url):
    if sys.platform != "linux":
        return webbrowser.open(url)

    # PyInstaller points these at the bundle; xdg-open & co must not see them.
    names = ("LD_LIBRARY_PATH", "QT_PLUGIN_PATH", "QML2_IMPORT_PATH")
    saved = {name: os.environ.pop(name, None) for name in names}
    if saved["LD_LIBRARY_PATH"] is not None and "LD_LIBRARY_PATH_ORIG" in os.environ:
        os.environ["LD_LIBRARY_PATH"] = os.environ["LD_LIBRARY_PATH_ORIG"]
    try:
        return webbrowser.open(url)
    finally:
        for name, value in saved.items():
            if value is None:
                os.environ.pop(name, None)
            else:
                os.environ[name] = value


applicationSettings = QSettings("xyz.fontra", "FontraPak")


# Set by main() if this build includes Qt WebEngine
fontWindowManager = None

# Fontra stores its preferences per origin, and that includes the port. Use a port
# that isn't popular, so our windows are likely to find their preferences again.
fontWindowStartPort = 28470


def shouldOpenFontsInBrowser():
    return applicationSettings.value("openFontsInBrowser", False, type=bool)


def openFontURL(url):
    if fontWindowManager is None or shouldOpenFontsInBrowser():
        openURL(url)
    else:
        fontWindowManager.openURL(url)


class FontraApplication(QApplication):
    fileOpenedSignal = pyqtSignal(str)

    def __init__(self, argv):
        super().__init__(argv)

    def event(self, event):
        """Handle (likely only macOS) FileOpen events."""
        if event.type() == QEvent.Type.FileOpen:
            self.fileOpenedSignal.emit(event.file())
        else:
            return super().event(event)

        return True


def getFontPath(path, fileType, mapping):
    extension = mapping[fileType]
    if not path.endswith(extension):
        path += extension

    return path


def isFontPath(path):
    path = pathlib.Path(path)
    return path.suffix.lower() in fileExtensions and path.exists()


def isFontFolder(info):
    return info.isDir() and isFontPath(info.filePath())


class FontFolderIconProvider(QFileIconProvider):
    """Show font folders as documents rather than as folders"""

    def icon(self, info):
        if isinstance(info, QFileInfo) and isFontFolder(info):
            info = QFileIconProvider.IconType.File
        return super().icon(info)

    def type(self, info):
        return "Font Folder" if isFontFolder(info) else super().type(info)


class OpenFontDialog(QFileDialog):
    # Must outlive the file system models of all Open dialogs
    fontFolderIconProvider = FontFolderIconProvider()

    def __init__(self, parent, folder):
        super().__init__(parent, "Open Font...", folder, openFontFilter)
        if sys.platform != "darwin":
            # The native dialog on macOS can select files and folders. On other
            # platforms, it can select either files or folders, but not both.
            # So we use non-native dialog with a custom icon provider and
            # handle directoryEntered ourselves.
            self.setOption(QFileDialog.Option.DontUseNativeDialog)
            self.setFileMode(QFileDialog.FileMode.ExistingFile)
            self.setIconProvider(self.fontFolderIconProvider)
            self.directoryEntered.connect(self.folderWasEntered)
        self.setOption(QFileDialog.Option.ReadOnly)
        self.fontPaths = []

    def accept(self):
        paths = self.selectedFiles()
        missing = not all(os.path.exists(p) for p in paths)
        onlyFolders = all(os.path.isdir(p) and not isFontPath(p) for p in paths)
        if sys.platform != "darwin" and (missing or onlyFolders):
            super().accept()
        else:
            self.acceptPaths(paths)

    def folderWasEntered(self, path):
        if isFontPath(path):
            self.acceptPaths([path])

    def acceptPaths(self, paths):
        self.fontPaths = paths
        self.done(QDialog.DialogCode.Accepted)


class DropAreaFrame(QFrame):
    doubleClicked = pyqtSignal()

    def mouseDoubleClickEvent(self, event):
        if event.button() == Qt.MouseButton.LeftButton:
            self.doubleClicked.emit()
        super().mouseDoubleClickEvent(event)

    def setDropping(self, dropping):
        self.setProperty("dropping", dropping)
        self.style().unpolish(self)
        self.style().polish(self)
        self.update()


class CheckBox(QCheckBox):
    """The box of the Fusion style almost disappears on a dark background"""

    def paintEvent(self, event):
        painter = QPainter(self)
        painter.setRenderHint(QPainter.RenderHint.Antialiasing)
        palette = self.palette()
        roles = QPalette.ColorRole
        option = QStyleOptionButton()
        self.initStyleOption(option)
        style = self.style()
        elements = QStyle.SubElement
        box = QRectF(
            style.subElementRect(elements.SE_CheckBoxIndicator, option, self)
        ).adjusted(0.5, 0.5, -0.5, -0.5)
        isActive = self.underMouse() or self.hasFocus()
        painter.setPen(palette.color(roles.Highlight if isActive else roles.Dark))
        painter.setBrush(palette.color(roles.Highlight if self.isChecked() else roles.Base))
        painter.drawRoundedRect(box, 3, 3)
        if self.isChecked():
            pen = QPen(palette.color(roles.HighlightedText), box.width() / 8)
            pen.setCapStyle(Qt.PenCapStyle.RoundCap)
            pen.setJoinStyle(Qt.PenJoinStyle.RoundJoin)
            painter.setPen(pen)
            points = [(0.25, 0.52), (0.43, 0.7), (0.76, 0.32)]
            painter.drawPolyline(
                QPolygonF(
                    [
                        QPointF(box.x() + x * box.width(), box.y() + y * box.height())
                        for x, y in points
                    ]
                )
            )
        rect = style.subElementRect(elements.SE_CheckBoxContents, option, self)
        flags = Qt.AlignmentFlag.AlignVCenter | Qt.AlignmentFlag.AlignLeft
        painter.setPen(palette.color(roles.WindowText))
        painter.drawText(rect, flags | Qt.TextFlag.TextShowMnemonic, self.text())


class RecentFontDelegate(QStyledItemDelegate):
    """The name of the font, and below it the folder it is in"""

    def lineHeight(self, option):
        return option.fontMetrics.height()

    def sizeHint(self, option, index):
        return QSize(100, round(self.lineHeight(option) * 3))

    def paint(self, painter, option, index):
        painter.save()
        painter.setRenderHint(QPainter.RenderHint.Antialiasing)
        palette = option.palette
        lineHeight = self.lineHeight(option)
        rect = option.rect.adjusted(2, 1, -2, -1)
        states = QStyle.StateFlag
        if option.state & (states.State_MouseOver | states.State_HasFocus):
            background = palette.color(QPalette.ColorRole.Text)
            background.setAlphaF(0.08)
            painter.setPen(Qt.PenStyle.NoPen)
            painter.setBrush(background)
            painter.drawRoundedRect(rect, 6, 6)
        margin = round(lineHeight * 0.6)
        textRect = rect.adjusted(margin, 0, -margin, 0)
        top = rect.top() + (rect.height() - round(lineHeight * 2.15)) // 2
        folder = index.data(Qt.ItemDataRole.UserRole)
        elide = Qt.TextElideMode
        for text, offset, role, weight, mode in [
            (index.data(), 0, "Text", QFont.Weight.DemiBold, elide.ElideRight),
            (folder, 1.15, "PlaceholderText", QFont.Weight.Normal, elide.ElideMiddle),
        ]:
            font = QFont(option.font)
            font.setWeight(weight)
            painter.setFont(font)
            painter.setPen(palette.color(QPalette.ColorRole[role]))
            text = painter.fontMetrics().elidedText(text or "", mode, textRect.width())
            painter.drawText(
                QRect(
                    textRect.left(),
                    top + round(offset * lineHeight),
                    textRect.width(),
                    lineHeight,
                ),
                Qt.AlignmentFlag.AlignVCenter | Qt.AlignmentFlag.AlignLeft,
                text,
            )
        painter.restore()


class FontraMainWidget(QMainWindow):
    def __init__(self, port, parentWatchWrite):
        super().__init__()
        self.port = port
        self.parentWatchWrite = parentWatchWrite
        self.openProjects = set()
        self.preferencesWindow = None
        self.tabs = None
        self.nativeFrame = None

        # The latest release of Fontra Pak would replace this app with one that
        # doesn't have its own windows, nor the changes of this fork.
        self.canCheckForUpdate = (
            fontWindowManager is None
            and sys.platform in {"darwin", "win32", "linux"}
            and not runningAsFlatpak()
        )

        menuBar = self.menuBar()

        fileMenu = menuBar.addMenu("&File")
        fileMenu.addAction("New Font...", QKeySequence.StandardKey.New, self.newFont)
        fileMenu.addAction("Open Font...", QKeySequence.StandardKey.Open, self.openFont)
        self.recentMenu = fileMenu.addMenu("Open Recent")
        self.recentMenu.setToolTipsVisible(True)
        self.recentMenu.aboutToShow.connect(self.updateRecentFilesMenu)
        fileMenu.addSeparator()
        closeAction = fileMenu.addAction(
            "Close",
            QKeySequence.StandardKey.Close,
            self.closeCurrent,
        )
        fileMenu.addSeparator()
        fileMenu.addAction(
            "Preferences...", QKeySequence.StandardKey.Preferences, self.preferences
        ).setMenuRole(QAction.MenuRole.PreferencesRole)
        fileMenu.addSeparator()
        fileMenu.addAction(
            "Quit", QKeySequence.StandardKey.Quit, self.quit
        ).setMenuRole(QAction.MenuRole.QuitRole)

        helpMenu = menuBar.addMenu("&Help")
        helpMenu.addAction("Documentation", lambda: openURL(docsURL))
        helpMenu.addAction("Changelog", lambda: openURL(changelogURL))
        helpMenu.addSeparator()
        if self.canCheckForUpdate:
            self.downloadAction = helpMenu.addAction(
                "Download latest Fontra Pak", self.goToLatestDownload
            )
        helpMenu.addAction("About Fontra Pak", self.aboutFontra).setMenuRole(
            QAction.MenuRole.AboutRole
        )

        self.setWindowTitle("Fontra Pak")

        geometry = applicationSettings.value(self.geometryKey)
        if geometry is not None:
            self.restoreGeometry(geometry)
        elif fontWindowManager is not None:
            self.resize(1280, 860)

        self.setAcceptDrops(True)

        centralWidget = QWidget()
        layout = QVBoxLayout(centralWidget)
        layout.setContentsMargins(24, 24, 24, 24)
        layout.setSpacing(12)

        buttonNew = QPushButton("&New Font...")
        buttonNew.setObjectName("primaryButton")
        buttonNew.setSizePolicy(QSizePolicy.Policy.Fixed, QSizePolicy.Policy.Fixed)
        buttonNew.clicked.connect(self.newFont)

        buttonOpen = QPushButton("&Open Font...")
        buttonOpen.setSizePolicy(QSizePolicy.Policy.Fixed, QSizePolicy.Policy.Fixed)
        buttonOpen.clicked.connect(self.openFont)

        buttonsLayout = QHBoxLayout()
        buttonsLayout.addWidget(buttonNew)
        buttonsLayout.addWidget(buttonOpen)
        buttonsLayout.addStretch()

        if self.canCheckForUpdate:
            self.downloadButton = QPushButton("‼️ A new version is available ‼️")
            self.downloadButton.setSizePolicy(
                QSizePolicy.Policy.Fixed, QSizePolicy.Policy.Fixed
            )
            self.downloadButton.clicked.connect(self.goToLatestDownload)
            self.downloadButton.hide()
            buttonsLayout.addWidget(self.downloadButton)
            if "test-startup" not in sys.argv and "dev" not in fontraVersion:
                # Put the button in checking mode early
                # so the user can't trigger it before msDelay
                self._setCheckingForUpdate(True)
                self.checkForUpdate(1500)

        layout.addLayout(buttonsLayout)

        self.dropAreaFrame = DropAreaFrame()
        self.dropAreaFrame.doubleClicked.connect(self.openFont)
        dropAreaLayout = QVBoxLayout(self.dropAreaFrame)
        dropAreaLayout.setAlignment(Qt.AlignmentFlag.AlignCenter)
        dropAreaTexts = [
            "Drop font files here",
            "or double-click to browse",
            "Your fonts stay on your computer\nand are never uploaded anywhere.",
            "<b>Read and write:</b> .ufo, .designspace, .fontra, .rcjk<br>"
            "<b>Partial read and write:</b> .glyphs, .glyphspackage<br>"
            "<b>Read only:</b> .ttf, .otf, .woff, .woff2, .ttx",
        ]
        dropAreaTextsObjectNames = ["dropAreaTitle", "dropAreaSubtitle", None, None]
        for text, name in zip(dropAreaTexts, dropAreaTextsObjectNames):
            dropAreaText = QLabel(text)
            dropAreaText.setObjectName(name)
            dropAreaLayout.addWidget(dropAreaText)

        layout.addWidget(self.dropAreaFrame, 1)

        readOnlyCheckBox = CheckBox("Open fonts in read-only mode")
        readOnlyCheckBox.setChecked(
            applicationSettings.value("openFontsInReadOnlyMode", False, type=bool)
        )
        readOnlyCheckBox.toggled.connect(
            lambda s: applicationSettings.setValue("openFontsInReadOnlyMode", s),
        )
        layout.addWidget(readOnlyCheckBox)

        self.sampleTextBox = QPlainTextEdit(
            applicationSettings.value("editorSampleText", ""), self
        )
        self.sampleTextBox.setTabChangesFocus(True)
        self.sampleTextBox.setFixedHeight(50)
        self.sampleTextBox.setPlaceholderText(
            "Enter some text to launch into the editor view,\n"
            + "or leave empty to launch into the font overview"
        )

        self.sampleTextBox.textChanged.connect(
            lambda: applicationSettings.setValue(
                "editorSampleText", self.sampleTextBox.toPlainText()
            )
        )
        sampleTextLabel = QLabel("Sample text")
        sampleTextLabel.setObjectName("sectionTitle")
        layout.addWidget(sampleTextLabel)
        layout.addWidget(self.sampleTextBox)

        if fontWindowManager is None:
            self.setCentralWidget(centralWidget)
        else:
            self.setupTabs(centralWidget, fileMenu, helpMenu, closeAction)

    @property
    def geometryKey(self):
        # With tabs, the window needs to be a lot larger than without
        return (
            "mainWindowGeometry" if fontWindowManager is None else "tabWindowGeometry"
        )

    def setupTabs(self, launcher, fileMenu, helpMenu, closeAction):
        from fontwindow import PageTabs, addPageShortcuts, makeGPUWindow

        home = QWidget()
        home.setObjectName("home")
        home.setAttribute(Qt.WidgetAttribute.WA_StyledBackground)
        homeLayout = QHBoxLayout(home)
        launcher.setMaximumWidth(760)
        homeLayout.addStretch(1)
        homeLayout.addWidget(launcher, 100)
        self.recentList = QListWidget()
        self.recentList.setObjectName("recentList")
        self.recentList.setMaximumWidth(420)
        self.recentList.setMouseTracking(True)
        self.recentList.setVerticalScrollMode(
            QListWidget.ScrollMode.ScrollPerPixel
        )
        self.recentList.setHorizontalScrollBarPolicy(
            Qt.ScrollBarPolicy.ScrollBarAlwaysOff
        )
        self.recentList.setItemDelegate(RecentFontDelegate(self.recentList))
        self.recentList.itemActivated.connect(self.openRecentItem)
        self.recentList.itemClicked.connect(self.openRecentItem)
        recentLayout = QVBoxLayout()
        recentLayout.setContentsMargins(0, 24, 24, 24)
        recentLayout.setSpacing(10)
        recentLabel = QLabel("Recent fonts")
        recentLabel.setObjectName("sectionTitle")
        recentLayout.addWidget(recentLabel)
        recentLayout.addWidget(self.recentList)
        homeLayout.addLayout(recentLayout, 55)
        homeLayout.addStretch(1)

        makeGPUWindow(self)
        self.tabs = PageTabs(fontWindowManager, home, self.windowIcon(), self)
        self.tabs.currentChanged.connect(self.currentTabChanged)
        self.tabs.pageFullScreenToggled.connect(self.setPageFullScreen)
        self.tabs.folderRequested.connect(lambda view: view.showFontInFolder())

        # The same commands are always available in the "+" menu
        self.openMenu = QMenu(self)
        self.openMenu.addAction("New Font...", self.newFont)
        self.openMenu.addAction("Open Font...", self.openFont)
        self.openMenu.addMenu(self.recentMenu)
        self.openMenu.addSeparator()
        self.openMenu.addAction("Preferences...", self.preferences)
        self.tabs.titleBar.openButton.menu = self.openMenu

        # The home screen has our own menus, and so do pages that have no menus
        settingsMenu = QMenu(self)
        settingsMenu.addAction("Appearance...", self.showAppearanceSettings)
        settingsMenu.addAction("Preferences...", self.preferences)
        if sys.platform != "darwin":
            self.menuBar().hide()
            self.tabs.setHomeMenus(
                [("File", fileMenu), ("Settings", settingsMenu), ("Help", helpMenu)]
            )
            # The shortcuts of a hidden menu bar don't work. These are only for the
            # home screen, as the pages have shortcuts of their own.
            home.addActions(
                [action for action in fileMenu.actions() if action is not closeAction]
            )
        self.addAction(closeAction)

        addPageShortcuts(
            self, lambda: self.tabs.currentView, lambda view: view.requestClose()
        )
        for key, delta in [("Ctrl+Tab", 1), ("Ctrl+Shift+Tab", -1)]:
            shortcut = QShortcut(QKeySequence(key), self)
            shortcut.activated.connect(lambda delta=delta: self.tabs.step(delta))

        self.setCentralWidget(self.tabs)
        fontWindowManager.tabs = self.tabs
        fontWindowManager.openLocalFile = lambda path: self.openFiles([path])
        fontWindowManager.showFontInFolder = self.showFontInFolder
        fontWindowManager.commands = {
            "home": self.goHome,
            "new": self.newFont,
            "open": self.openFont,
            "quit": self.quit,
        }
        self.setupNativeFrame()
        self.updateRecentList()

    def setupNativeFrame(self):
        """Our title bar instead of the one of Windows"""
        if (
            sys.platform != "win32"
            or QApplication.platformName() != "windows"
            or applicationSettings.value("useWindowsTitleBar", False, type=bool)
        ):
            return
        from titlebar import NativeFrame

        self.setWindowFlag(Qt.WindowType.FramelessWindowHint)
        self.nativeFrame = NativeFrame(self, self.tabs.titleBar)

    def nativeEvent(self, eventType, message):
        if self.nativeFrame is not None and eventType == b"windows_generic_MSG":
            result = self.nativeFrame.handle(message)
            if result is not None:
                return result
        return False, 0

    def showEvent(self, event):
        if self.nativeFrame is not None:
            self.nativeFrame.apply()
        super().showEvent(event)

    def changeEvent(self, event):
        super().changeEvent(event)
        if event.type() == QEvent.Type.WindowStateChange and self.tabs is not None:
            self.tabs.titleBar.windowStateChanged()

    def setAppearance(self, appearance):
        if self.tabs is not None:
            self.tabs.titleBar.setAppearance(appearance)
            if self.nativeFrame is None:
                styleNativeTitleBar(self, appearance)
            self.recentList.doItemsLayout()
        self.sampleTextBox.setFixedHeight(appearance.px(52))
        if self.preferencesWindow is not None:
            styleNativeTitleBar(self.preferencesWindow, appearance)

    def goHome(self):
        self.showMainWindow()
        self.tabs.goHome()

    def showAppearanceSettings(self):
        fontWindowManager.openURL(
            f"http://localhost:{self.port}/applicationsettings.html"
            "#theme-settings-panel"
        )

    def showFontInFolder(self, url):
        path = getPathFromURL(url)
        if path is not None:
            showInFolder(path)

    def currentTabChanged(self, index):
        view = self.tabs.currentView
        if view is None:
            self.setWindowTitle("Fontra Pak")
            self.updateRecentList()

    def setPageFullScreen(self, fullScreen):
        self.tabs.titleBar.setVisible(not fullScreen)
        if fullScreen:
            self.setWindowState(self.windowState() | Qt.WindowState.WindowFullScreen)
        else:
            self.setWindowState(self.windowState() & ~Qt.WindowState.WindowFullScreen)

    def updateRecentList(self):
        self.recentList.clear()
        paths = [
            path
            for path in applicationSettings.value("recentFiles", [], type=list)
            if isFontPath(path)
        ]
        for path in paths:
            item = QListWidgetItem(pathlib.Path(path).name)
            item.setData(Qt.ItemDataRole.UserRole, str(pathlib.Path(path).parent))
            item.setToolTip(path)
            self.recentList.addItem(item)

    def openRecentItem(self, item):
        openFile(item.toolTip(), self.port)

    def closeCurrent(self):
        if self.tabs is not None and self.tabs.currentView is not None:
            self.tabs.currentView.requestClose()
        else:
            window = QApplication.focusWindow()
            if window is not None:
                window.close()

    # The question whether to quit was dealt with before the pages were closed. The
    # server may tell us only later that their fonts are closed: don't ask again.
    pagesAreClosed = False

    def closeAfterPages(self):
        self.pagesAreClosed = True
        self.close()

    def closeEvent(self, event):
        if fontWindowManager is not None and fontWindowManager.views:
            openInBrowser = self.openProjects - fontWindowManager.openProjects()
        else:
            openInBrowser = self.openProjects
        if openInBrowser and not self.pagesAreClosed:
            if self.isMinimized():
                self.showMainWindow()
            response = showMessageDialog(
                "There are still open fonts, are you sure you want to quit?",
                "Quitting Fontra Pak will cause open browser tabs to stop working.",
                buttons=QMessageBox.StandardButton.Close
                | QMessageBox.StandardButton.Cancel,
                defaultButton=QMessageBox.StandardButton.Cancel,
                parent=self,
            )
            if response == QMessageBox.StandardButton.Cancel:
                event.ignore()
                return

        applicationSettings.setValue(self.geometryKey, self.saveGeometry())

        if fontWindowManager is not None and fontWindowManager.views:
            # Let the pages finish first. Then we get here again.
            event.ignore()
            fontWindowManager.closeAll(self.closeAfterPages)
            return

        QApplication.closeAllWindows()

    def dragEnterEvent(self, event):
        if event.mimeData().hasUrls():
            event.accept()
            self.dropAreaFrame.setDropping(True)
        else:
            event.ignore()

    def dragLeaveEvent(self, event):
        self.dropAreaFrame.setDropping(False)

    def dropEvent(self, event):
        self.dropAreaFrame.setDropping(False)

        files = [u.toLocalFile() for u in event.mimeData().urls()]
        self.openFiles(files)

        event.acceptProposedAction()

    @property
    def activeFolder(self):
        activeFolder = applicationSettings.value(
            "activeFolder", os.path.expanduser("~")
        )
        if not os.path.isdir(activeFolder):
            activeFolder = os.path.expanduser("~")
        return activeFolder

    def newFont(self):
        fontPath, fileType = QFileDialog.getSaveFileName(
            self,
            "New Font...",
            os.path.join(self.activeFolder, "Untitled"),
            ";;".join(fileTypesMappingForNewFont),
        )

        if not fontPath:
            # User cancelled
            return

        fontPath = getFontPath(fontPath, fileType, fileTypesMappingForNewFont)

        applicationSettings.setValue("activeFolder", os.path.dirname(fontPath))

        from fontra.backends.populate import createNewFontAndPopulate

        # Create a new empty project on disk
        try:
            asyncio.run(createNewFontAndPopulate(fontPath))
        except Exception as e:
            showMessageDialog("The new font could not be saved", repr(e), parent=self)
            return

        if os.path.exists(fontPath):
            openFile(fontPath, self.port)

    def openFont(self):
        dialog = OpenFontDialog(self, self.activeFolder)
        paths = dialog.fontPaths if dialog.exec() else []

        fontPaths = self.openFiles(paths)

        if fontPaths:
            applicationSettings.setValue("activeFolder", str(fontPaths[0].parent))

    def openFiles(self, paths):
        fontPaths = self._filterFontPaths(paths)
        for path in fontPaths:
            openFile(path, self.port)
        return fontPaths

    def _filterFontPaths(self, paths):
        fontPaths = [pathlib.Path(p) for p in paths if isFontPath(p)]
        notFonts = [f"“{pathlib.Path(p).name}”" for p in paths if not isFontPath(p)]
        if notFonts:
            self.showMainWindow()
            showMessageDialog(
                "Cannot open " + ", ".join(notFonts),
                "Not a font, or not a supported font format",
                parent=self,
            )
        return fontPaths

    def updateRecentFilesMenu(self):
        self.recentMenu.clear()
        recentFiles = applicationSettings.value("recentFiles", [], type=list)
        recentFiles = [path for path in recentFiles if isFontPath(path)]

        if not recentFiles:
            self.recentMenu.addAction("No recent files").setEnabled(False)
            return

        for path in recentFiles:
            self.recentMenu.addAction(
                pathlib.Path(path).name,
                lambda checked=False, path=path: openFile(path, self.port),
            ).setToolTip(path)

        self.recentMenu.addSeparator()
        self.recentMenu.addAction("Clear recent files", self.clearRecentFiles)

    def clearRecentFiles(self):
        applicationSettings.remove("recentFiles")
        if self.tabs is not None:
            self.updateRecentList()
        self.updateRecentFilesMenu()

    def preferences(self):
        if self.preferencesWindow is None:
            self.preferencesWindow = PreferencesWindow()
            if fontWindowManager is not None:
                styleNativeTitleBar(
                    self.preferencesWindow, fontWindowManager.appearance
                )
        self.preferencesWindow.showNormal()
        self.preferencesWindow.activateWindow()
        self.preferencesWindow.raise_()

    def quit(self):
        self.close()

    def showMainWindow(self, bringToFront=False):
        self.setWindowState(
            (self.windowState() & ~Qt.WindowState.WindowMinimized)
            | Qt.WindowState.WindowActive
        )
        if bringToFront:
            wFlags = self.windowFlags()
            self.setWindowFlags(wFlags | Qt.WindowType.WindowStaysOnTopHint)
            self.show()
            self.setWindowFlags(wFlags)
        self.show()
        self.raise_()
        self.activateWindow()
        QApplication.processEvents()

    def messageFromServer(self, item):
        action, arguments = item
        handler = getattr(self, action, None)
        if handler is not None:
            handler(*arguments)
        else:
            print("unknown server action:", action)

    def exportAs(self, path, options):
        sourcePath = pathlib.Path(path)
        fileExtension = options["format"]

        self.showMainWindow(True)

        destPath, fileType = QFileDialog.getSaveFileName(
            self,
            "Export font...",
            os.path.join(self.activeFolder, sourcePath.stem),
            exportExtensionMapping["." + fileExtension],
        )

        if not destPath:
            # User cancelled
            return

        destPath = getFontPath(destPath, fileType, exportFileTypesMapping)

        applicationSettings.setValue("activeFolder", os.path.dirname(destPath))

        destPath = pathlib.Path(destPath)

        if sourcePath == destPath:
            showMessageDialog(
                "Cannot export font",
                "The destination file cannot be the same as the source file",
                parent=self,
            )
            return

        self.doExportAs(sourcePath, destPath, fileExtension)

    def doExportAs(self, sourcePath, destPath, fileExtension):
        logFilePath = tempfile.NamedTemporaryFile().name
        resultFilePath = tempfile.NamedTemporaryFile().name
        # The export process writes to this folder first, so an export that fails or
        # is cancelled doesn't leave an incomplete file behind
        workFolder = destPath.parent / f".fontra-export-{secrets.token_hex(4)}"

        exportProcess = multiprocessing.Process(
            target=exportFontToPath,
            args=(
                sourcePath,
                destPath,
                fileExtension,
                logFilePath,
                self.parentWatchWrite,
                workFolder,
                resultFilePath,
            ),
        )

        def cancelExport():
            assert exportProcess.pid is not None
            os.kill(exportProcess.pid, signal.SIGINT)

        progressDialog = QProgressDialog(
            f"Exporting “{os.path.basename(destPath)}”", "Cancel", 0, 0, self
        )
        progressDialog.canceled.connect(cancelExport)
        progressDialog.setWindowTitle(f"Export as {fileExtension}")
        progressDialog.show()

        exportProcess.start()

        def exportFinished():
            try:
                # A cancelled export process can't clean up after itself
                if workFolder.exists():
                    from fontra.backends.export import cleanUpWorkFolder

                    cleanUpWorkFolder(workFolder, destPath)

                if progressDialog.wasCanceled():
                    return

                progressDialog.accept()

                if exportProcess.exitcode:
                    with open(logFilePath, encoding="utf-8") as logFile:
                        logData = logFile.read()
                        logLines = logData.splitlines()
                        infoText = (
                            logLines[-1] if logLines else "The reason is not clear."
                        )
                        showMessageDialog(
                            "The font could not be exported",
                            infoText,
                            detailedText=logData,
                            parent=self,
                        )
                else:
                    with open(resultFilePath, encoding="utf-8") as resultFile:
                        result = json.load(resultFile)
                    if result["notes"]:
                        showMessageDialog(
                            f"The font was exported as “{result['name']}”",
                            "\n\n".join(result["notes"]),
                            icon=QMessageBox.Icon.Information,
                            parent=self,
                        )
            finally:
                pathlib.Path(logFilePath).unlink(True)
                pathlib.Path(resultFilePath).unlink(True)

        def exportProcessJoin():
            exportProcess.join()
            callInMainThread(exportFinished)

        callInNewThread(exportProcessJoin)

    def projectOpened(self, projectIdentifier):
        self.openProjects.add(projectIdentifier)

    def projectClosed(self, projectIdentifier):
        self.openProjects.discard(projectIdentifier)

    def checkForUpdate(self, msDelay):
        QTimer.singleShot(msDelay, lambda: callInNewThread(self._checkForUpdate))

    def _checkForUpdate(self):
        print(f"Checking for update on {datetime.now()}")

        callInMainThread(self._setCheckingForUpdate, True)

        latestVersion, downloadURL = fetchLatestReleaseInfo()
        if downloadURL is not None and latestVersion != fontraVersion:
            callInMainThread(self.downloadButton.show)
        else:
            # Try again in a bit more than a day (3_600_000 ms = 1 hour)
            msDelay = int(uniform(24, 28) * 3_600_000)
            callInMainThread(self.checkForUpdate, msDelay)

        callInMainThread(self._setCheckingForUpdate, False)

    def goToLatestDownload(self):
        QApplication.setOverrideCursor(Qt.CursorShape.BusyCursor)
        self._setCheckingForUpdate(True)
        callInNewThread(self._goToLatestDownload)

    def _goToLatestDownload(self):
        _, downloadURL = fetchLatestReleaseInfo(10)
        callInMainThread(
            openURL,
            downloadURL if downloadURL is not None else latestReleasePageURL,
        )
        callInMainThread(QApplication.restoreOverrideCursor)
        callInMainThread(self._setCheckingForUpdate, False)

    def _setCheckingForUpdate(self, checking):
        self.downloadAction.setEnabled(not checking)
        self.downloadAction.setText(
            "Checking for latest release…" if checking else "Download latest Fontra Pak"
        )
        self.downloadButton.setEnabled(not checking)

    def aboutFontra(self):
        showMessageDialog(
            "Fontra",
            f"Version: {fontraVersion}",
            icon=QMessageBox.Icon.Information,
            buttons=QMessageBox.StandardButton.Ok,
            defaultButton=QMessageBox.StandardButton.Ok,
            parent=self,
        )


class PreferencesWindow(QWidget):
    def __init__(self):
        super().__init__()

        self.setWindowTitle("Fontra Pak Preferences")
        self.setMinimumWidth(450)

        self.initialPluginsFolder = applicationSettings.value("plugins-dir", "")

        askPluginsFolderButton = QPushButton("&Choose...")
        askPluginsFolderButton.clicked.connect(self.askPluginsFolder)

        self.pluginsFolderEdit = QLineEdit()
        self.pluginsFolderEdit.setPlaceholderText("No folder selected")
        self.pluginsFolderEdit.setClearButtonEnabled(True)
        self.pluginsFolderEdit.setText(self.initialPluginsFolder)
        self.pluginsFolderEdit.textChanged.connect(self.onPluginsFolderEdited)

        pluginsFolderLayout = QHBoxLayout()
        pluginsFolderLayout.setContentsMargins(0, 0, 0, 0)
        pluginsFolderLayout.addWidget(self.pluginsFolderEdit, 1)
        pluginsFolderLayout.addWidget(askPluginsFolderButton)

        self.restartNote = QLabel(" ")
        self.restartNote.setEnabled(False)

        formLayout = QFormLayout(self)
        formLayout.setFieldGrowthPolicy(
            QFormLayout.FieldGrowthPolicy.AllNonFixedFieldsGrow
        )
        formLayout.setFormAlignment(Qt.AlignmentFlag.AlignLeft)
        formLayout.setLabelAlignment(Qt.AlignmentFlag.AlignLeft)
        formLayout.setVerticalSpacing(0)
        formLayout.addRow("Plugins folder:", pluginsFolderLayout)
        formLayout.addRow("", self.restartNote)

        if fontWindowManager is not None:
            openInBrowserCheckBox = CheckBox("Open fonts in the default web browser")
            openInBrowserCheckBox.setChecked(shouldOpenFontsInBrowser())
            openInBrowserCheckBox.toggled.connect(
                lambda s: applicationSettings.setValue("openFontsInBrowser", s)
            )
            formLayout.addRow("", openInBrowserCheckBox)

            if sys.platform == "win32":
                titleBarCheckBox = CheckBox(
                    "Use the title bar of Windows (after a restart)"
                )
                titleBarCheckBox.setChecked(
                    applicationSettings.value("useWindowsTitleBar", False, type=bool)
                )
                titleBarCheckBox.toggled.connect(
                    lambda s: applicationSettings.setValue("useWindowsTitleBar", s)
                )
                formLayout.addRow("", titleBarCheckBox)
        formLayout.setVerticalSpacing(6)

        windowWidth = applicationSettings.value("prefs-width", 600, type=int)
        windowHeight = self.sizeHint().height()
        self.resize(windowWidth, windowHeight)
        self.setFixedHeight(windowHeight)

        pos = applicationSettings.value("prefs-pos")
        if pos is not None:
            self.move(pos)

    def askPluginsFolder(self):
        previousPath = applicationSettings.value("plugins-dir", "")
        result = QFileDialog.getExistingDirectory(
            self, "Choose a plugin folder...", previousPath
        )
        if result:
            self.pluginsFolderEdit.setText(result)

    def onPluginsFolderEdited(self):
        path = self.pluginsFolderEdit.text().strip(" \"'")
        applicationSettings.setValue("plugins-dir", path)
        self.restartNote.setText(
            "Restart Fontra Pak for changes to take effect."
            if path != self.initialPluginsFolder
            else " "
        )

    def closeEvent(self, event):
        applicationSettings.setValue("prefs-width", self.width())
        applicationSettings.setValue("prefs-pos", self.pos())


def fetchLatestReleaseInfo(timeout=None) -> tuple[str, str | None]:
    try:
        return _fetchLatestReleaseInfo(timeout)
    except Exception:
        print("Failed to fetch release info")
        traceback.print_exc()

    return "0.0.0", None


def _fetchLatestReleaseInfo(timeout=None) -> tuple[str, str | None]:
    url = "https://api.github.com/repos/fontra/fontra-pak/releases/latest"
    response = urlopen(url, timeout=timeout)
    latestRelease = json.loads(response.read().decode("utf-8"))
    latestVersion = latestRelease["tag_name"]

    assetNamePart = None
    match sys.platform:
        case "darwin":
            assetNamePart = "MacOS"
        case "win32":
            assetNamePart = "Windows-Installer"
        case "linux":
            assetNamePart = "Ubuntu"

    if assetNamePart is None:
        return latestVersion, None

    assetInfos = [
        asset for asset in latestRelease["assets"] if assetNamePart in asset["name"]
    ]

    return latestVersion, assetInfos[0]["browser_download_url"] if assetInfos else None


def exportFontToPath(
    sourcePath,
    destPath,
    fileExtension,
    logFilePath,
    parentWatchWrite,
    workFolder,
    resultFilePath,
):
    # Close the inherited write end so EOF isn't blocked if the launcher exits.
    parentWatchWrite.close()
    logFile = open(logFilePath, "w", encoding="utf-8")
    sys.stdout = sys.stderr = logFile

    try:
        resultPath, notes = asyncio.run(
            exportFontToPathAsync(sourcePath, destPath, fileExtension, workFolder)
        )
        with open(resultFilePath, "w", encoding="utf-8") as resultFile:
            json.dump({"name": resultPath.name, "notes": notes}, resultFile)
    finally:
        logFile.flush()


async def exportFontToPathAsync(sourcePath, destPath, fileExtension, workFolder=None):
    # Return the path that was written, which can be a different one than `destPath`,
    # and a list of things the user should know about the result
    from fontra.backends import getFileSystemBackend
    from fontra.backends.export import exportFont, safeDestination
    from fontra.core.classes import DiscreteFontAxis

    sourcePath = pathlib.Path(sourcePath)
    destPath = pathlib.Path(destPath)
    if fileExtension == "woff2":
        with tempfile.TemporaryDirectory() as tmpDir:
            tmpTtfPath = pathlib.Path(tmpDir) / (destPath.stem + ".ttf")
            _, notes = await exportFontToPathAsync(sourcePath, tmpTtfPath, "ttf")
            from fontTools.ttLib.woff2 import compress as woff2Compress

            with safeDestination(destPath, workFolder) as tmpPath:
                woff2Compress(str(tmpTtfPath), str(tmpPath))
        return destPath, notes

    sourceBackend = getFileSystemBackend(sourcePath)

    if fileExtension in {"ttf", "otf"}:
        from fontra.workflow.workflow import Workflow

        continueOnError = False

        # For now, we drop discrete axes, and only export the default
        axes = await sourceBackend.getAxes()
        discreteAxisNames = [
            axis.name for axis in axes.axes if isinstance(axis, DiscreteFontAxis)
        ]

        dropDiscreteAxes = (
            [dict(filter="subset-axes", dropAxisNames=discreteAxisNames)]
            if discreteAxisNames
            else []
        )

        config = dict(
            steps=dropDiscreteAxes
            + [
                dict(filter="decompose-composites", onlyVariableComposites=True),
                dict(filter="propagate-anchors"),
                dict(filter="drop-unreachable-glyphs"),
                dict(
                    output="compile-fontmake",
                    destination=destPath.name,
                    options={"verbose": "DEBUG", "overlaps-backend": "pathops"},
                ),
            ]
        )

        workflow = Workflow(config=config, parentDir=sourcePath.parent)

        async with workflow.endPoints(sourceBackend) as endPoints:
            assert endPoints.endPoint is not None

            with safeDestination(destPath, workFolder) as tmpPath:
                for output in endPoints.outputs:
                    await output.process(
                        tmpPath.parent, continueOnError=continueOnError
                    )

        notes = (
            [
                "Only the default was exported for these axes, as a font file can't "
                f"have axes with separate steps: {', '.join(discreteAxisNames)}."
            ]
            if discreteAxisNames
            else []
        )
        return destPath, notes

    async with aclosing(sourceBackend):
        result = await exportFont(sourceBackend, destPath, workFolder)
    return result.path, result.notes


def findFreeTCPPort(startPort=8000, host="localhost"):
    # The same as in fontra.core.server
    port = startPort
    while True:
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as tcp:
            try:
                tcp.bind((host, port))
                return port
            except OSError as e:
                if e.errno != errno.EADDRINUSE:
                    raise
        port += 1


def openFile(path, port):
    path = pathlib.Path(path).resolve()

    recentFiles = applicationSettings.value("recentFiles", [], type=list)
    recentFiles = [p for p in recentFiles if p != str(path)]
    applicationSettings.setValue("recentFiles", [str(path), *recentFiles][:10])

    assert path.is_absolute()
    assert path.drive or path.root == "/"
    params = {"project": path.as_posix()[1:] if not path.drive else path.as_posix()}

    if applicationSettings.value("openFontsInReadOnlyMode", False, type=bool):
        params["read-only"] = "true"

    sampleText = applicationSettings.value("editorSampleText", "")
    view = "editor" if sampleText else "fontoverview"

    urlParams = urlencode(params, safe="/", quote_via=quote)
    urlFragment = dumpURLFragment({"text": sampleText}) if sampleText else ""
    openFontURL(f"http://localhost:{port}/{view}.html?{urlParams}{urlFragment}")


def getPathFromURL(url):
    """The path of the font that is open in one of our pages, see openFile()"""
    project = parse_qs(url.query(QUrl.ComponentFormattingOption.FullyEncoded)).get(
        "project"
    )
    if not project:
        return None
    path = pathlib.Path(project[0])
    if not path.drive:
        path = pathlib.Path("/" + project[0])
    return path if path.exists() else None


def showInFolder(path):
    if sys.platform == "win32":
        # A path can't contain quotes on Windows
        subprocess.Popen(f'explorer /select,"{path}"')
    elif sys.platform == "darwin":
        subprocess.Popen(["open", "-R", str(path)])
    else:
        openURL(path.parent.as_uri())


def showMessageDialog(
    message,
    infoText,
    detailedText=None,
    icon=QMessageBox.Icon.Warning,
    buttons=None,
    defaultButton=None,
    parent=None,
):
    dialog = QMessageBox(parent)
    dialog.setWindowTitle("Fontra Pak")
    if icon is not None:
        dialog.setIcon(icon)
    dialog.setText(message)
    dialog.setInformativeText(infoText)
    if detailedText is not None:
        dialog.setDetailedText(detailedText)
    if buttons is not None:
        dialog.setStandardButtons(buttons)
    if defaultButton is not None:
        dialog.setDefaultButton(defaultButton)
        # FIXME: The following does *not* make "escape" equivalent to the default button
        dialog.setEscapeButton(defaultButton)

    return dialog.exec()


class CallInMainThreadScheduler(QObject):
    signal = pyqtSignal(str)

    def __init__(self):
        super().__init__()
        self.signal.connect(self.receive)
        self.items = {}

    def receive(self, identifier):
        assert threading.current_thread() is threading.main_thread()
        function, args, kwargs = self.items.pop(identifier)
        function(*args, **kwargs)

    def schedule(self, function, args, kwargs):
        identifier = secrets.token_hex(4)
        self.items[identifier] = function, args, kwargs
        self.signal.emit(identifier)


_callInMainThreadScheduler = CallInMainThreadScheduler()


def callInMainThread(function, *args, **kwargs):
    _callInMainThreadScheduler.schedule(function, args, kwargs)


def callInNewThread(function, *args, **kwargs):
    thread = threading.Thread(target=function, args=args, kwargs=kwargs)
    thread.start()
    return thread


def queueGetter(queue, callback):
    while True:
        item = queue.get()
        if item is None:
            break

        callInMainThread(callback, item)


def getSingleInstanceName():
    # A different copy of the app (another install, a frozen build, a source
    # checkout) gets its own name, so copies never hand files to each other.
    appPath = sys.executable if getattr(sys, "frozen", False) else __file__
    digest = hashlib.sha256(os.path.realpath(appPath).encode("utf-8")).hexdigest()
    return f"xyz.fontra.FontraPak.{digest[:12]}"


singleInstanceName = getSingleInstanceName()


def getPathsFromArguments(args):
    return [
        str(pathlib.Path(arg).resolve())
        for arg in args
        if not arg.startswith("-") and arg != "test-startup"
    ]


def connectToRunningInstance(paths):
    """Return True if another instance of this app is running. Send it the
    paths, if there are any."""
    socket = QLocalSocket()
    socket.connectToServer(singleInstanceName)
    if not socket.waitForConnected(500):
        return False
    # Allow the running instance to bring its window or the browser to the
    # foreground on Windows when opening files or raising an existing instance.
    if sys.platform == "win32":
        import ctypes

        ctypes.windll.user32.AllowSetForegroundWindow(-1)  # -1 = ASFW_ANY
    socket.write(json.dumps(paths).encode("utf-8"))
    socket.flush()
    socket.waitForBytesWritten(1000)
    socket.disconnectFromServer()
    if socket.state() != QLocalSocket.LocalSocketState.UnconnectedState:
        socket.waitForDisconnected(1000)
    return True


class SingleInstanceServer(QObject):
    """Receive font paths from later launches of the app."""

    def __init__(self, mainWindow):
        super().__init__()
        self.mainWindow = mainWindow
        self.server = QLocalServer(self)
        self.server.newConnection.connect(self.newConnection)
        self.server.setSocketOptions(QLocalServer.SocketOption.UserAccessOption)
        # We only get here if no running instance answered, so an existing
        # socket file is stale.
        QLocalServer.removeServer(singleInstanceName)
        if not self.server.listen(singleInstanceName):
            print("single instance server failed:", self.server.errorString())

    def newConnection(self):
        socket = self.server.nextPendingConnection()
        socket.disconnected.connect(socket.deleteLater)
        socket.readyRead.connect(lambda: self.readPaths(socket))
        if socket.bytesAvailable():
            self.readPaths(socket)

    def readPaths(self, socket):
        data = bytes(socket.readAll())
        if not data:
            return
        try:
            paths = json.loads(data.decode("utf-8"))
        except ValueError:
            return
        if not isinstance(paths, list):
            return
        socket.disconnectFromServer()
        if paths:
            self.mainWindow.openFiles([p for p in paths if isinstance(p, str)])
        else:
            self.mainWindow.showMainWindow()


def importFontWindowManager():
    # Qt WebEngine is optional: without it, fonts open in the web browser.
    # This is not imported at the top of the file, because the server process and
    # the export processes don't need it.
    try:
        from fontwindow import FontWindowManager, setChromiumFlags
    except ImportError as e:
        print("Qt WebEngine is not available, using the web browser:", e)
        return None
    setChromiumFlags()
    return FontWindowManager


def logException(*exceptionInfo):
    # By default, PyQt ends the application if there is an error in a callback. All
    # open fonts are in our window, so it's better to continue.
    logging.error("Unexpected error", exc_info=exceptionInfo)


def main():
    global fontWindowManager

    sys.excepthook = logException

    os.environ["SSL_CERT_FILE"] = certifi.where()

    # macOS already hands files to the running instance itself
    singleInstance = (
        sys.platform != "darwin"
        and "--new-instance" not in sys.argv
        and "test-startup" not in sys.argv
    )
    paths = getPathsFromArguments(sys.argv[1:])
    instanceRunning = singleInstance and connectToRunningInstance(paths)

    if instanceRunning:
        sys.exit(0)

    queue = multiprocessing.Queue()
    parentWatchRead, parentWatchWrite = multiprocessing.Pipe(duplex=False)
    host = "localhost"
    FontWindowManager = importFontWindowManager()
    if FontWindowManager is None or shouldOpenFontsInBrowser():
        port = findFreeTCPPort(host=host)
    else:
        port = findFreeTCPPort(fontWindowStartPort, host=host)
    serverProcess = multiprocessing.Process(
        target=runFontraServer,
        args=(
            host,
            port,
            applicationSettings.value("plugins-dir") or None,
            queue,
            [typ for (_name, typ) in exportFileTypes],
            parentWatchRead,
            parentWatchWrite,
        ),
    )
    serverProcess.start()
    # The server has its own copy of the read end
    # so we close the parent's one.
    parentWatchRead.close()

    app = FontraApplication(sys.argv)
    app.setWindowIcon(QIcon(str(resourcePath("icon/FontraIcon.ico"))))

    def cleanup():
        parentWatchWrite.close()
        queue.put(None)
        thread.join()
        # Give the server a moment to shutdown gracefully before forcing termination.
        serverProcess.join(timeout=5)
        if serverProcess.is_alive():
            process = psutil.Process(serverProcess.pid)
            for p in [process] + process.children(recursive=True):
                if sys.platform != "win32":
                    p.send_signal(signal.SIGINT)
                else:
                    p.terminate()
            serverProcess.join()

    app.aboutToQuit.connect(cleanup)

    if FontWindowManager is not None:
        fontWindowManager = FontWindowManager(
            f"http://{host}:{port}/", applicationSettings, openURL
        )

    mainWindow = FontraMainWidget(port, parentWatchWrite)
    app.fileOpenedSignal.connect(lambda path: mainWindow.openFiles([path]))

    if singleInstance:
        singleInstanceServer = SingleInstanceServer(mainWindow)  # noqa: F841

    # The native styles only partly follow our colors
    app.setStyle("Fusion")
    styleSheet = resourcePath("style/style.qss").read_text(encoding="utf-8")
    baseFont = app.font()

    def applyAppearance():
        appearance = (
            loadAppearance(applicationSettings)
            if fontWindowManager is None
            else fontWindowManager.appearance
        )
        font = QFont(baseFont)
        font.setPointSizeF(baseFont.pointSizeF() * appearance.scale)
        app.setFont(font)
        app.setPalette(makePalette(appearance))
        app.setStyleSheet(makeStyleSheet(styleSheet, appearance))
        mainWindow.setAppearance(appearance)

    if fontWindowManager is None:
        colorSchemeChanged = applyAppearance
    else:
        fontWindowManager.appearanceCallback = applyAppearance
        colorSchemeChanged = fontWindowManager.colorSchemeChanged
    applyAppearance()
    app.styleHints().colorSchemeChanged.connect(
        # Delay slightly so Windows finishes updating its system palette first
        lambda: QTimer.singleShot(50, colorSchemeChanged)
    )

    thread = callInNewThread(queueGetter, queue, mainWindow.messageFromServer)

    mainWindow.show()

    # app.arguments()[0] is the program name; Qt has already removed its own options
    initialPaths = getPathsFromArguments(app.arguments()[1:])
    if initialPaths:
        QTimer.singleShot(0, lambda: mainWindow.openFiles(initialPaths))

    if "test-startup" in sys.argv:

        def delayedQuit():
            print("test-startup")
            app.quit()

        QTimer.singleShot(1500, delayedQuit)

    sys.exit(app.exec())


if __name__ == "__main__":
    multiprocessing.freeze_support()
    main()
