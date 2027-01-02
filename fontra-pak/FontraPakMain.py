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
import time
import traceback
import webbrowser
from contextlib import aclosing, suppress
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

import updater
from appearance import (
    loadAppearance,
    makePalette,
    makeStyleSheet,
    styleNativeTitleBar,
)
from translations import LANGUAGE_KEY, getLanguage, setLanguage, translate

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

openFontPatterns = " ".join(f"*{ext}" for ext in sorted(fileExtensions))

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


fontsStayText = "Your fonts stay on your computer\nand are never uploaded anywhere."
fontsStayExceptText = (
    "Your fonts stay on your computer, except\nwhat you let AI agents look at."
)

usePreviousExportLabel = "Use the previous export (slower)"


def shouldUsePreviousExport():
    return applicationSettings.value("usePreviousExport", False, type=bool)


projectFolderLabel = "Give each new font a project folder"


def shouldMakeProjectFolder():
    return applicationSettings.value("makeProjectFolder", True, type=bool)


def shouldCheckForUpdates():
    return applicationSettings.value("checkForUpdates", True, type=bool)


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


moveFontLabel = "Move Font into a Project Folder..."

# The keys are from fontra.core.projectfolder
moveFontErrors = {
    "no-project": "“%0” can’t be moved into a project folder.",
    "has-project": "“%0” already has a project folder.",
    "exists": "There is already a folder named “%0”.",
    "shared-ufo": "“%0” uses the same UFO files.",
    "outside": "The font uses “%0”, which is in another folder.",
    "fixed-path": "The font finds “%0” by a path that would be wrong after moving it.",
}


def getFontPath(path, fileType, mapping):
    extension = mapping[fileType]
    if not path.endswith(extension):
        path += extension

    return path


def isFontPath(path):
    path = pathlib.Path(path)
    return path.suffix.lower() in fileExtensions and path.exists()


def findFontInFolder(path):
    """A variable font that was exported as UFO is a folder with UFOs and a Designspace
    file that connects them. Return the latter."""
    path = pathlib.Path(path)
    if isFontPath(path) or not path.is_dir():
        return path
    designspacePaths = list(path.glob("*.designspace"))
    return designspacePaths[0] if len(designspacePaths) == 1 else path


def isFontFolder(info):
    return info.isDir() and isFontPath(info.filePath())


class FontFolderIconProvider(QFileIconProvider):
    """Show font folders as documents rather than as folders"""

    def icon(self, info):
        if isinstance(info, QFileInfo) and isFontFolder(info):
            info = QFileIconProvider.IconType.File
        return super().icon(info)

    def type(self, info):
        if isFontFolder(info):
            return translate("Font Folder")
        # Qt has no translations for these
        name = super().type(info)
        if name == "File Folder":
            return translate("File Folder")
        extension = name.removesuffix(" File")
        return name if extension == name else translate("%0 File", extension)


class OpenFontDialog(QFileDialog):
    # Must outlive the file system models of all Open dialogs
    fontFolderIconProvider = FontFolderIconProvider()

    def __init__(self, parent, folder):
        super().__init__(
            parent,
            translate("Open Font..."),
            folder,
            f"{translate('Fonts')} ({openFontPatterns})",
        )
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
        painter.setBrush(
            palette.color(roles.Highlight if self.isChecked() else roles.Base)
        )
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
        self.aiAgentsDialog = None
        self.tabs = None
        self.nativeFrame = None

        # Without our own windows, this is the same as the original Fontra Pak: look for
        # its releases. The releases of this fork are for the app with tabs.
        self.canCheckForUpdate = (
            fontWindowManager is None
            and sys.platform in {"darwin", "win32", "linux"}
            and not runningAsFlatpak()
        )
        self.canUpdate = fontWindowManager is not None and updater.canUpdate()
        self.update_ = None
        self.updateDialog = None
        self.updateToInstall = None
        self.isCheckingForUpdate = False
        self.isUpdateRequested = False
        self.runningExports = 0

        menuBar = self.menuBar()

        fileMenu = menuBar.addMenu(translate("&File"))
        fileMenu.addAction(
            translate("New Font..."), QKeySequence.StandardKey.New, self.newFont
        )
        fileMenu.addAction(
            translate("Open Font..."), QKeySequence.StandardKey.Open, self.openFont
        )
        self.recentMenu = fileMenu.addMenu(translate("Open Recent"))
        self.recentMenu.setToolTipsVisible(True)
        self.recentMenu.aboutToShow.connect(self.updateRecentFilesMenu)
        fileMenu.addAction(translate(moveFontLabel), self.moveIntoProjectFolder)
        fileMenu.addSeparator()
        closeAction = fileMenu.addAction(
            translate("Close"),
            QKeySequence.StandardKey.Close,
            self.closeCurrent,
        )
        fileMenu.addSeparator()
        fileMenu.addAction(
            translate("Preferences..."),
            QKeySequence.StandardKey.Preferences,
            self.preferences,
        ).setMenuRole(QAction.MenuRole.PreferencesRole)
        if fontWindowManager is not None and sys.platform == "darwin":
            # Elsewhere, there is a Settings menu
            fileMenu.addAction(translate("AI Agents..."), self.showAIAgents)
        fileMenu.addSeparator()
        fileMenu.addAction(
            translate("Quit"), QKeySequence.StandardKey.Quit, self.quit
        ).setMenuRole(QAction.MenuRole.QuitRole)

        helpMenu = menuBar.addMenu(translate("&Help"))
        helpMenu.addAction(translate("Documentation"), lambda: openURL(docsURL))
        helpMenu.addAction(translate("Changelog"), lambda: openURL(changelogURL))
        helpMenu.addSeparator()
        if self.canCheckForUpdate:
            self.downloadAction = helpMenu.addAction(
                translate("Download latest Fontra Pak"), self.goToLatestDownload
            )
        if self.canUpdate:
            self.updateAction = helpMenu.addAction(
                translate("Check for Updates..."), self.checkForUpdateNow
            )
        helpMenu.addAction(translate("About Fontra Pak"), self.aboutFontra).setMenuRole(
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

        buttonNew = QPushButton(translate("&New Font..."))
        buttonNew.setObjectName("primaryButton")
        buttonNew.setSizePolicy(QSizePolicy.Policy.Fixed, QSizePolicy.Policy.Fixed)
        buttonNew.clicked.connect(self.newFont)

        buttonOpen = QPushButton(translate("&Open Font..."))
        buttonOpen.setSizePolicy(QSizePolicy.Policy.Fixed, QSizePolicy.Policy.Fixed)
        buttonOpen.clicked.connect(self.openFont)

        buttonsLayout = QHBoxLayout()
        buttonsLayout.addWidget(buttonNew)
        buttonsLayout.addWidget(buttonOpen)
        buttonsLayout.addStretch()

        if self.canCheckForUpdate:
            self.downloadButton = QPushButton(
                translate("‼️ A new version is available ‼️")
            )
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

        self.updateButton = QPushButton()
        self.updateButton.setSizePolicy(
            QSizePolicy.Policy.Fixed, QSizePolicy.Policy.Fixed
        )
        self.updateButton.clicked.connect(self.showUpdate)
        self.updateButton.hide()
        buttonsLayout.addWidget(self.updateButton)
        if self.canUpdate and "test-startup" not in sys.argv:
            QTimer.singleShot(3000, self.checkForUpdateRegularly)

        layout.addLayout(buttonsLayout)

        self.dropAreaFrame = DropAreaFrame()
        self.dropAreaFrame.doubleClicked.connect(self.openFont)
        dropAreaLayout = QVBoxLayout(self.dropAreaFrame)
        dropAreaLayout.setAlignment(Qt.AlignmentFlag.AlignCenter)
        dropAreaTexts = [
            translate("Drop font files here"),
            translate("or double-click to browse"),
            translate(fontsStayText),
            translate(
                "<b>Read and write:</b> .ufo, .designspace, .fontra, .rcjk<br>"
                "<b>Partial read and write:</b> .glyphs, .glyphspackage<br>"
                "<b>Read only:</b> .ttf, .otf, .woff, .woff2, .ttx"
            ),
        ]
        dropAreaTextsObjectNames = [
            "dropAreaTitle",
            "dropAreaSubtitle",
            "dropAreaPrivacy",
            None,
        ]
        for text, name in zip(dropAreaTexts, dropAreaTextsObjectNames):
            dropAreaText = QLabel(text)
            dropAreaText.setObjectName(name)
            dropAreaLayout.addWidget(dropAreaText)

        self.updatePrivacyText()

        layout.addWidget(self.dropAreaFrame, 1)

        readOnlyCheckBox = CheckBox(translate("Open fonts in read-only mode"))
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
            translate(
                "Enter some text to launch into the editor view,\n"
                "or leave empty to launch into the font overview"
            )
        )

        self.sampleTextBox.textChanged.connect(
            lambda: applicationSettings.setValue(
                "editorSampleText", self.sampleTextBox.toPlainText()
            )
        )
        sampleTextLabel = QLabel(translate("Sample text"))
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
        self.recentList.setVerticalScrollMode(QListWidget.ScrollMode.ScrollPerPixel)
        self.recentList.setHorizontalScrollBarPolicy(
            Qt.ScrollBarPolicy.ScrollBarAlwaysOff
        )
        self.recentList.setItemDelegate(RecentFontDelegate(self.recentList))
        self.recentList.itemActivated.connect(self.openRecentItem)
        self.recentList.itemClicked.connect(self.openRecentItem)
        recentLayout = QVBoxLayout()
        recentLayout.setContentsMargins(0, 24, 24, 24)
        recentLayout.setSpacing(10)
        recentLabel = QLabel(translate("Recent fonts"))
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
        self.openMenu.addAction(translate("New Font..."), self.newFont)
        self.openMenu.addAction(translate("Open Font..."), self.openFont)
        self.openMenu.addMenu(self.recentMenu)
        self.openMenu.addAction(translate(moveFontLabel), self.moveIntoProjectFolder)
        self.openMenu.addSeparator()
        self.openMenu.addAction(translate("Preferences..."), self.preferences)
        self.openMenu.addAction(translate("AI Agents..."), self.showAIAgents)
        self.tabs.titleBar.openButton.menu = self.openMenu

        # The home screen has our own menus, and so do pages that have no menus
        settingsMenu = QMenu(self)
        settingsMenu.addAction(translate("Appearance..."), self.showAppearanceSettings)
        settingsMenu.addAction(translate("Preferences..."), self.preferences)
        settingsMenu.addAction(translate("AI Agents..."), self.showAIAgents)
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
        fontWindowManager.fontOpened = self.fontOpened
        fontWindowManager.commands = {
            "home": self.goHome,
            "new": self.newFont,
            "open": self.openFont,
            "quit": self.quit,
            "aiAgents": self.showAIAgents,
        }
        if self.canUpdate:
            fontWindowManager.setUpdateCommand(self.checkForUpdateNow)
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

    def fontOpened(self, url):
        """A page opened a font. Pages can do that by themselves, for example with a
        copy of a font, so that it did not go through openFile().
        """
        path = getPathFromURL(url)
        recentFiles = applicationSettings.value("recentFiles", [], type=list)
        if path is not None and str(path) not in recentFiles:
            addRecentFile(path)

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
                translate("There are still open fonts, are you sure you want to quit?"),
                translate(
                    "Quitting Fontra Pak will cause open browser tabs to stop working."
                ),
                buttons=QMessageBox.StandardButton.Close
                | QMessageBox.StandardButton.Cancel,
                defaultButton=QMessageBox.StandardButton.Cancel,
                parent=self,
            )
            if response == QMessageBox.StandardButton.Cancel:
                self.cancelInstall()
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
            translate("New Font..."),
            os.path.join(self.activeFolder, translate("Untitled")),
            ";;".join(fileTypesMappingForNewFont),
        )

        if not fontPath:
            # User cancelled
            return

        fontPath = getFontPath(fontPath, fileType, fileTypesMappingForNewFont)

        applicationSettings.setValue("activeFolder", os.path.dirname(fontPath))

        from fontra.backends.populate import createNewFontAndPopulate
        from fontra.core.projectfolder import getPathInProjectFolder, markProjectFolder

        if shouldMakeProjectFolder():
            fontPath = str(getPathInProjectFolder(fontPath))
            if os.path.exists(fontPath):
                # The file dialog only warned for a font next to the project folder
                showMessageDialog(
                    translate("There is already a font with this name"),
                    translate(
                        "It is in the project folder “%0”.", os.path.dirname(fontPath)
                    ),
                    parent=self,
                )
                return

        # Create a new empty project on disk
        try:
            os.makedirs(os.path.dirname(fontPath), exist_ok=True)
            asyncio.run(createNewFontAndPopulate(fontPath))
            if shouldMakeProjectFolder():
                markProjectFolder(os.path.dirname(fontPath))
        except Exception as e:
            showMessageDialog(
                translate("The new font could not be saved"),
                explainWriteError(e, fontPath),
                parent=self,
            )
            return

        if os.path.exists(fontPath):
            openFile(fontPath, self.port)

    def moveIntoProjectFolder(self):
        """Only if the user asks for it: fonts can be used by other apps"""
        from fontra.core.projectfolder import moveIntoProjectFolder
        from fontra.core.versions import VersionsError

        dialog = OpenFontDialog(self, self.activeFolder)
        dialog.setWindowTitle(translate(moveFontLabel).rstrip(".…"))
        paths = dialog.fontPaths if dialog.exec() else []
        for path in self._filterFontPaths(paths)[:1]:
            path = path.resolve()
            if any(isProjectAtPath(project, path) for project in self.openProjects):
                showMessageDialog(
                    translate("“%0” is open", path.name),
                    translate("Close the font first."),
                    parent=self,
                )
                return
            try:
                newPath = moveIntoProjectFolder(path)
            except (OSError, VersionsError) as e:
                message = moveFontErrors.get(getattr(e, "key", None))
                showMessageDialog(
                    translate("The font was not moved"),
                    (
                        translate(message, *e.arguments)
                        if message
                        else explainWriteError(e, path)
                    ),
                    parent=self,
                )
                return
            recentFiles = applicationSettings.value("recentFiles", [], type=list)
            applicationSettings.setValue(
                "recentFiles",
                [str(newPath) if p == str(path) else p for p in recentFiles],
            )
            openFile(newPath, self.port)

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
        paths = [findFontInFolder(p) for p in paths]
        fontPaths = [pathlib.Path(p) for p in paths if isFontPath(p)]
        notFonts = [f"“{pathlib.Path(p).name}”" for p in paths if not isFontPath(p)]
        if notFonts:
            self.showMainWindow()
            showMessageDialog(
                translate("Cannot open %0", ", ".join(notFonts)),
                translate("Not a font, or not a supported font format"),
                parent=self,
            )
        return fontPaths

    def updateRecentFilesMenu(self):
        self.recentMenu.clear()
        recentFiles = applicationSettings.value("recentFiles", [], type=list)
        recentFiles = [path for path in recentFiles if isFontPath(path)]

        if not recentFiles:
            self.recentMenu.addAction(translate("No recent files")).setEnabled(False)
            return

        for path in recentFiles:
            self.recentMenu.addAction(
                pathlib.Path(path).name,
                lambda checked=False, path=path: openFile(path, self.port),
            ).setToolTip(path)

        self.recentMenu.addSeparator()
        self.recentMenu.addAction(
            translate("Clear recent files"), self.clearRecentFiles
        )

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

        from fontra.core.projectfolder import exportsFolderName, getSubFolder

        try:
            exportsFolder = getSubFolder(sourcePath, exportsFolderName)
        except OSError:
            exportsFolder = None

        destPath, fileType = QFileDialog.getSaveFileName(
            self,
            translate("Export font..."),
            os.path.join(exportsFolder or self.activeFolder, sourcePath.stem),
            exportExtensionMapping["." + fileExtension],
        )

        if not destPath:
            # User cancelled
            if exportsFolder is not None:
                with suppress(OSError):
                    exportsFolder.rmdir()  # only if it is empty
            return

        destPath = getFontPath(destPath, fileType, exportFileTypesMapping)

        if exportsFolder is None:
            applicationSettings.setValue("activeFolder", os.path.dirname(destPath))

        destPath = pathlib.Path(destPath)

        if sourcePath == destPath:
            showMessageDialog(
                translate("Cannot export font"),
                translate("The destination file cannot be the same as the source file"),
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
        usePreviousExport = shouldUsePreviousExport()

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
                usePreviousExport,
            ),
        )

        def cancelExport():
            assert exportProcess.pid is not None
            os.kill(exportProcess.pid, signal.SIGINT)

        progressDialog = QProgressDialog(
            translate("Exporting “%0”", os.path.basename(destPath)),
            translate("Cancel"),
            0,
            0,
            self,
        )
        progressDialog.canceled.connect(cancelExport)
        progressDialog.setWindowTitle(translate("Export as %0", fileExtension))
        progressDialog.show()

        exportProcess.start()
        self.runningExports += 1

        def exportFinished():
            self.runningExports -= 1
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
                        writeError = readExportWriteError(resultFilePath)
                        infoText = writeError or (
                            logLines[-1]
                            if logLines
                            else translate("The reason is not clear.")
                        )
                        if not usePreviousExport and not writeError:
                            infoText += "\n\n" + translate(
                                "If this font could be exported before, turn on “%0” "
                                "in the preferences and try again.",
                                translate(usePreviousExportLabel),
                            )
                        showMessageDialog(
                            translate("The font could not be exported"),
                            infoText,
                            detailedText=logData,
                            parent=self,
                        )
                else:
                    with open(resultFilePath, encoding="utf-8") as resultFile:
                        result = json.load(resultFile)
                    if result["notes"]:
                        response = showMessageDialog(
                            translate("The font was exported as “%0”", result["name"]),
                            formatExportNotes(result["notes"]),
                            icon=QMessageBox.Icon.Information,
                            buttons=QMessageBox.StandardButton.Ok
                            | QMessageBox.StandardButton.Open,
                            defaultButton=QMessageBox.StandardButton.Ok,
                            parent=self,
                        )
                        if response == QMessageBox.StandardButton.Open:
                            self.openFiles([destPath.with_name(result["name"])])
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
            translate("Checking for latest release…")
            if checking
            else translate("Download latest Fontra Pak")
        )
        self.downloadButton.setEnabled(not checking)

    # Updates of the app with tabs, see updater.py

    def checkForUpdateRegularly(self):
        # In a bit more than a day (3_600_000 ms = 1 hour)
        QTimer.singleShot(
            int(uniform(24, 28) * 3_600_000), self.checkForUpdateRegularly
        )
        if shouldCheckForUpdates():
            self.startUpdateCheck(False)

    def checkForUpdateNow(self):
        self.startUpdateCheck(True)

    def startUpdateCheck(self, isRequested):
        # A font tab can ask for it while a regular check is running: show its result
        self.isUpdateRequested = self.isUpdateRequested or isRequested
        if self.isCheckingForUpdate:
            return

        def check():
            update = error = None
            try:
                update = updater.checkForUpdate(fontraVersion)
            except Exception as e:
                print("Failed to check for updates:", repr(e))
                error = e
            callInMainThread(self.updateCheckFinished, update, error)

        self.isCheckingForUpdate = True
        self.updateAction.setEnabled(False)
        threading.Thread(target=check, daemon=True).start()

    def updateCheckFinished(self, update, error):
        isRequested = self.isUpdateRequested
        self.isCheckingForUpdate = self.isUpdateRequested = False
        self.updateAction.setEnabled(True)
        if error is None:
            self.update_ = update
            self.updateButton.setVisible(update is not None)
            if update is not None:
                self.updateButton.setText(
                    translate("Update to version %0", update.version)
                )
        # A regular check doesn't interrupt the user: it only shows the button
        if not isRequested:
            return
        if error is not None:
            showMessageDialog(
                translate("Could not look for a new version"),
                translate("Are you connected to the internet?")
                + f"\n\n{translate(str(error))}",
                parent=self,
            )
        elif update is not None:
            self.showUpdate()
        else:
            showMessageDialog(
                translate("You have the latest version"),
                translate("Version: %0", fontraVersion),
                icon=QMessageBox.Icon.Information,
                parent=self,
            )

    def showAIAgents(self):
        from aiagents import AIAgentsDialog

        if self.aiAgentsDialog is None:
            self.aiAgentsDialog = AIAgentsDialog(
                getLanguage(),
                fontraVersion,
                openURL,
                showInFolder,
                CheckBox,
                firstFolder=self.activeFolder,
                iconPath=resourcePath("icon/FontraIcon.ico"),
                parent=self,
            )
            self.aiAgentsDialog.finished.connect(self.aiAgentsDialogClosed)
            styleNativeTitleBar(self.aiAgentsDialog, fontWindowManager.appearance)
        self.aiAgentsDialog.show()
        self.aiAgentsDialog.raise_()
        self.aiAgentsDialog.activateWindow()

    def aiAgentsDialogClosed(self):
        self.aiAgentsDialog = None
        self.updatePrivacyText()

    def updatePrivacyText(self):
        if fontWindowManager is None:
            return
        from aiagents import loadAccess

        access = loadAccess()
        self.dropAreaFrame.findChild(QLabel, "dropAreaPrivacy").setText(
            translate(
                fontsStayExceptText
                if access.isAllowed and access.folders
                else fontsStayText
            )
        )

    def showUpdate(self):
        from updatedialog import UpdateDialog

        if self.updateDialog is None:
            self.updateDialog = UpdateDialog(
                self.update_, fontraVersion, openURL, self.installUpdate, self
            )
            self.updateDialog.finished.connect(self.updateDialogClosed)
            styleNativeTitleBar(self.updateDialog, fontWindowManager.appearance)
        self.updateDialog.show()
        self.updateDialog.raise_()
        self.updateDialog.activateWindow()

    def updateDialogClosed(self):
        self.updateDialog = None

    def installUpdate(self, prepared):
        if prepared.command is None:
            # We can't replace this copy: the user has to do it
            openURL(prepared.path.as_uri())
            return

        if self.runningExports:
            showMessageDialog(
                translate("A font is still being exported"),
                translate("Please install the update when that is finished."),
                parent=self,
            )
            updater.deleteLeftovers([prepared.folder, *prepared.leftovers])
            return

        paths = [getPathFromURL(view.requestedURL) for view in fontWindowManager.views]
        paths = list(dict.fromkeys(str(path) for path in paths if path is not None))
        applicationSettings.setValue(
            "startedUpdate",
            json.dumps(
                {
                    "version": prepared.version,
                    "folder": str(prepared.folder),
                    "leftovers": prepared.leftovers,
                    "openFonts": paths,
                }
            ),
        )
        applicationSettings.sync()
        # main() launches the installer when everything is closed
        self.updateToInstall = prepared
        self.close()

    def cancelInstall(self):
        if self.updateToInstall is not None:
            prepared, self.updateToInstall = self.updateToInstall, None
            applicationSettings.remove("startedUpdate")
            updater.deleteLeftovers([prepared.folder, *prepared.leftovers])

    def finishUpdate(self):
        """If the previous run started an update: open the fonts again, and tell the
        user if it failed"""
        startedUpdate = applicationSettings.value("startedUpdate", "")
        if not startedUpdate:
            return
        applicationSettings.remove("startedUpdate")
        startedUpdate = json.loads(startedUpdate)
        version, folder = startedUpdate["version"], startedUpdate["folder"]
        log = updater.readLog(folder)
        updater.deleteLeftovers([folder, *startedUpdate["leftovers"]])
        self.openFiles([p for p in startedUpdate["openFonts"] if isFontPath(p)])
        if updater.isNewer(version, fontraVersion):
            showMessageDialog(
                translate("Version %0 could not be installed", version),
                translate(
                    "You still have version %0. You can try again, or install it "
                    'yourself: <a href="%1">download the new version</a>.',
                    fontraVersion,
                    updater.releasesPageURL,
                ),
                detailedText=log or None,
                parent=self,
            )

    def aboutFontra(self):
        showMessageDialog(
            "Fontra",
            translate("Version: %0", fontraVersion),
            icon=QMessageBox.Icon.Information,
            buttons=QMessageBox.StandardButton.Ok,
            defaultButton=QMessageBox.StandardButton.Ok,
            parent=self,
        )


class PreferencesWindow(QWidget):
    def __init__(self):
        super().__init__()

        self.setWindowTitle(translate("Fontra Pak Preferences"))
        self.setMinimumWidth(450)

        self.initialPluginsFolder = applicationSettings.value("plugins-dir", "")

        askPluginsFolderButton = QPushButton(translate("&Choose..."))
        askPluginsFolderButton.clicked.connect(self.askPluginsFolder)

        self.pluginsFolderEdit = QLineEdit()
        self.pluginsFolderEdit.setPlaceholderText(translate("No folder selected"))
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
        formLayout.addRow(translate("Plugins folder:"), pluginsFolderLayout)
        formLayout.addRow("", self.restartNote)

        projectFolderCheckBox = CheckBox(translate(projectFolderLabel))
        projectFolderCheckBox.setToolTip(
            translate(
                "A folder with the name of the font, that also has its exports, test "
                "prints and large scans."
            )
        )
        projectFolderCheckBox.setChecked(shouldMakeProjectFolder())
        projectFolderCheckBox.toggled.connect(
            lambda s: applicationSettings.setValue("makeProjectFolder", s)
        )
        formLayout.addRow("", projectFolderCheckBox)

        previousExportCheckBox = CheckBox(translate(usePreviousExportLabel))
        previousExportCheckBox.setToolTip(
            translate(
                "Exports the way Fontra Pak did before exporting became faster. "
                "Turn this on if an exported font is not right."
            )
        )
        previousExportCheckBox.setChecked(shouldUsePreviousExport())
        previousExportCheckBox.toggled.connect(
            lambda s: applicationSettings.setValue("usePreviousExport", s)
        )
        formLayout.addRow("", previousExportCheckBox)

        if fontWindowManager is not None and updater.canUpdate():
            updatesCheckBox = CheckBox(translate("Look for new versions automatically"))
            updatesCheckBox.setToolTip(
                translate(
                    "Once a day, Fontra Pak asks GitHub whether there is a new version. "
                    "It is only installed if you choose to."
                )
            )
            updatesCheckBox.setChecked(shouldCheckForUpdates())
            updatesCheckBox.toggled.connect(
                lambda s: applicationSettings.setValue("checkForUpdates", s)
            )
            formLayout.addRow("", updatesCheckBox)

        if fontWindowManager is not None:
            openInBrowserCheckBox = CheckBox(
                translate("Open fonts in the default web browser")
            )
            openInBrowserCheckBox.setChecked(shouldOpenFontsInBrowser())
            openInBrowserCheckBox.toggled.connect(
                lambda s: applicationSettings.setValue("openFontsInBrowser", s)
            )
            formLayout.addRow("", openInBrowserCheckBox)

            if sys.platform == "win32":
                titleBarCheckBox = CheckBox(
                    translate("Use the title bar of Windows (after a restart)")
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
            self, translate("Choose a plugin folder..."), previousPath
        )
        if result:
            self.pluginsFolderEdit.setText(result)

    def onPluginsFolderEdited(self):
        path = self.pluginsFolderEdit.text().strip(" \"'")
        applicationSettings.setValue("plugins-dir", path)
        self.restartNote.setText(
            translate("Restart Fontra Pak for changes to take effect.")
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


def explainWriteError(error, fontPath):
    """Which folder it is about, and what to do"""
    from fontra.core.writeerrors import describeWriteError, writeErrorTexts

    description = describeWriteError(error, fontPath)
    return translate(writeErrorTexts[description.key], *description.arguments)


def readExportWriteError(resultFilePath):
    """The explanation if the export failed because of a file or folder, or None"""
    from fontra.core.writeerrors import writeErrorTexts

    try:
        with open(resultFilePath, encoding="utf-8") as resultFile:
            key, *arguments = json.load(resultFile)["error"]
    except (OSError, ValueError, KeyError):
        return None  # It failed for another reason
    return translate(writeErrorTexts[key], *arguments)


def formatExportNotes(notes):
    # A note is a text, or a text with its arguments
    return "\n\n".join(
        translate(note) if isinstance(note, str) else translate(*note) for note in notes
    )


def exportFontToPath(
    sourcePath,
    destPath,
    fileExtension,
    logFilePath,
    parentWatchWrite,
    workFolder,
    resultFilePath,
    usePreviousExport=False,
):
    # Close the inherited write end so EOF isn't blocked if the launcher exits.
    parentWatchWrite.close()
    logFile = open(logFilePath, "w", encoding="utf-8")
    sys.stdout = sys.stderr = logFile

    try:
        if usePreviousExport:
            from fontra.backends.designspace import DesignspaceBackend

            # This process only does this export, so this affects nothing else
            DesignspaceBackend.canBatchGlyphWrites = False

        resultPath, notes = asyncio.run(
            exportFontToPathAsync(
                sourcePath, destPath, fileExtension, workFolder, usePreviousExport
            )
        )
        with open(resultFilePath, "w", encoding="utf-8") as resultFile:
            json.dump({"name": resultPath.name, "notes": notes}, resultFile)
    except OSError as e:
        from fontra.core.writeerrors import describeWriteError

        # For the message to the user. The log has the details.
        description = describeWriteError(e, destPath)
        with open(resultFilePath, "w", encoding="utf-8") as resultFile:
            json.dump({"error": [description.key, *description.arguments]}, resultFile)
        raise
    finally:
        logFile.flush()


async def exportFontToPathAsync(
    sourcePath, destPath, fileExtension, workFolder=None, usePreviousExport=False
):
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
            _, notes = await exportFontToPathAsync(
                sourcePath, tmpTtfPath, "ttf", usePreviousExport=usePreviousExport
            )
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

        # The last filter and the output both read all glyphs. Keep them in memory, so
        # they are computed once.
        keepGlyphs = [] if usePreviousExport else [dict(filter="memory-cache")]

        config = dict(
            # Lines with a stroke weight become shapes first, while the weight of each
            # source is still there. This has to stay before `keepGlyphs`.
            steps=[dict(filter="convert-strokes-to-shapes")]
            + dropDiscreteAxes
            + [
                dict(filter="decompose-composites", onlyVariableComposites=True),
                dict(filter="propagate-anchors"),
            ]
            + keepGlyphs
            + [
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
                # A text with its argument, for translate()
                (
                    translate(
                        "Only the default was exported for these axes, as a font file "
                        "can't have axes with separate steps: %0."
                    ),
                    ", ".join(discreteAxisNames),
                )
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


def addRecentFile(path):
    recentFiles = applicationSettings.value("recentFiles", [], type=list)
    recentFiles = [p for p in recentFiles if p != str(path)]
    applicationSettings.setValue("recentFiles", [str(path), *recentFiles][:10])


def openFile(path, port):
    path = pathlib.Path(path).resolve()

    addRecentFile(path)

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


def isProjectAtPath(projectIdentifier, path):
    projectPath = pathlib.Path(projectIdentifier)
    if not projectPath.drive:
        projectPath = pathlib.Path("/" + projectIdentifier)
    return projectPath.resolve() == path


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
        self.pathsToReopen = None  # A list when we are quitting
        self.mustReopen = False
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
        if socket is None:
            return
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
        paths = [p for p in paths if isinstance(p, str)]
        if self.pathsToReopen is not None:
            self.pathsToReopen.extend(paths)
            self.mustReopen = True
        elif paths:
            self.mainWindow.openFiles(paths)
        else:
            self.mainWindow.showMainWindow()

    # While we are quitting, the last edits may still have to be written. If the app is
    # started again in the meantime, that has to wait: the font on disk is not complete.
    # So we remember it, and start the app when we are done.

    def startQuitting(self):
        self.pathsToReopen = []
        self.server.newConnection.disconnect(self.newConnection)

    def checkConnections(self):
        """There is no event loop anymore, so ask"""
        while (
            self.server.hasPendingConnections()
            or self.server.waitForNewConnection(0)[0]
        ):
            socket = self.server.nextPendingConnection()
            if socket is None:
                break
            if socket.bytesAvailable() or socket.waitForReadyRead(1000):
                self.readPaths(socket)

    def close(self):
        self.checkConnections()
        self.server.close()

    def reopen(self):
        if not self.mustReopen:
            return
        command = [sys.executable, *self.pathsToReopen]
        if not getattr(sys, "frozen", False):
            command.insert(1, os.path.abspath(__file__))
        # Tell PyInstaller that this is not one of our own helper processes
        environment = {**os.environ, "PYINSTALLER_RESET_ENVIRONMENT": "1"}
        subprocess.Popen(command, env=environment)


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


def getQtArguments(arguments, platform=sys.platform):
    # The default font engine of Qt on Windows keeps data of all installed fonts in
    # memory: 50 to 60 MB with a few thousand fonts. The web pages don't use it.
    # This is not an environment variable, because other programs would inherit it.
    if (
        platform != "win32"
        or "QT_QPA_PLATFORM" in os.environ
        or "-platform" in arguments
    ):
        return list(arguments)
    return [*arguments, "-platform", "windows:fontengine=gdi"]


def logException(*exceptionInfo):
    # By default, PyQt ends the application if there is an error in a callback. All
    # open fonts are in our window, so it's better to continue.
    logging.error("Unexpected error", exc_info=exceptionInfo)


def waitForFonts(serverProcess, fontsAreSaved, timeout=180, whileWaiting=None):
    """Wait until the server has written all edits. The timeout is only for a server
    that hangs: it is far longer than saving the largest fonts takes."""
    endTime = time.monotonic() + timeout
    while serverProcess.is_alive() and time.monotonic() < endTime:
        if whileWaiting is not None:
            whileWaiting()
        if fontsAreSaved.wait(0.1):
            return True
    return fontsAreSaved.is_set()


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
    fontsAreSaved = multiprocessing.Event()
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
            fontsAreSaved,
        ),
    )
    serverProcess.start()
    # The server has its own copy of the read end
    # so we close the parent's one.
    parentWatchRead.close()

    app = FontraApplication(getQtArguments(sys.argv))
    app.setWindowIcon(QIcon(str(resourcePath("icon/FontraIcon.ico"))))
    setLanguage(applicationSettings.value(LANGUAGE_KEY, "en"))

    def cleanup():
        parentWatchWrite.close()
        queue.put(None)
        thread.join()
        # The last edits can still be waiting, while a version of a large font is saved.
        # Never end the server before they are written.
        if singleInstanceServer is not None:
            singleInstanceServer.startQuitting()
        waitForFonts(
            serverProcess,
            fontsAreSaved,
            whileWaiting=singleInstanceServer and singleInstanceServer.checkConnections,
        )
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
        if singleInstanceServer is not None:
            singleInstanceServer.close()
        if mainWindow.updateToInstall is not None:
            updater.launchInstaller(mainWindow.updateToInstall)
        elif singleInstanceServer is not None:
            singleInstanceServer.reopen()

    app.aboutToQuit.connect(cleanup)

    if FontWindowManager is not None:
        fontWindowManager = FontWindowManager(
            f"http://{host}:{port}/", applicationSettings, openURL
        )

    mainWindow = FontraMainWidget(port, parentWatchWrite)
    app.fileOpenedSignal.connect(lambda path: mainWindow.openFiles([path]))

    singleInstanceServer = SingleInstanceServer(mainWindow) if singleInstance else None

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

    if mainWindow.canUpdate:
        QTimer.singleShot(0, mainWindow.finishUpdate)

    if "test-startup" in sys.argv:

        def delayedQuit():
            print("test-startup")
            app.quit()

        QTimer.singleShot(1500, delayedQuit)

    sys.exit(app.exec())


if __name__ == "__main__":
    multiprocessing.freeze_support()
    main()
