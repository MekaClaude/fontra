"""The window that shows a new version, and downloads it. See updater.py."""

import sys
import threading
import traceback

from PyQt6.QtCore import Qt, pyqtSignal
from PyQt6.QtWidgets import (
    QDialog,
    QHBoxLayout,
    QLabel,
    QProgressBar,
    QPushButton,
    QTextBrowser,
    QVBoxLayout,
)

import updater
from translations import translate


def getInstallNote(isAutomatic, platformName=None):
    """What happens after the download, on this system"""
    platformName = platformName or sys.platform
    if isAutomatic:
        note = translate(
            "Fontra Pak closes, installs the new version, and opens your fonts again."
        )
        if platformName == "linux":
            note += " " + translate("Your system will ask for your password.")
        elif platformName == "darwin":
            note += " " + translate(
                "As the app is not registered with Apple, macOS may ask again whether "
                "it can open, or whether it can use your folders."
            )
        return note
    if platformName == "win32":
        return translate("This copy was not installed, so the installer will open.")
    if platformName == "darwin":
        return translate(
            "The disk image will open. Quit Fontra Pak, then drag the new version to"
            " your Applications folder."
        )
    return translate("The package will open. Install it, then start Fontra Pak again.")


class UpdateDialog(QDialog):
    progressSignal = pyqtSignal(int, int)
    preparedSignal = pyqtSignal(object)
    failedSignal = pyqtSignal(str)

    def __init__(self, update, currentVersion, openURL, install, parent=None):
        """`install` is called with the PreparedUpdate"""
        super().__init__(parent)
        self.update_ = update
        self.install = install
        self.prepared = None
        self.cancelled = threading.Event()
        self.isDownloading = False

        self.setWindowTitle(translate("Update Fontra Pak"))
        self.setAttribute(Qt.WidgetAttribute.WA_DeleteOnClose)
        self.resize(620, 480)

        title = QLabel(translate("Version %0 is available", update.version))
        font = title.font()
        font.setPointSizeF(font.pointSizeF() * 1.4)
        title.setFont(font)

        notes = QTextBrowser()
        notes.setOpenLinks(False)
        notes.anchorClicked.connect(lambda url: openURL(url.toString()))
        notes.setMarkdown(update.notes or translate("This version has no description."))

        self.status = QLabel()
        self.status.setWordWrap(True)
        self.progressBar = QProgressBar()
        self.progressBar.setRange(0, 1000)
        self.progressBar.hide()

        pageButton = QPushButton(translate("Show on GitHub"))
        pageButton.clicked.connect(lambda: openURL(update.pageURL))
        self.laterButton = QPushButton(translate("Later"))
        self.laterButton.clicked.connect(self.reject)
        self.mainButton = QPushButton()
        self.mainButton.setObjectName("primaryButton")
        self.mainButton.setDefault(True)
        self.mainButton.clicked.connect(self.mainButtonClicked)

        buttons = QHBoxLayout()
        buttons.addWidget(pageButton)
        buttons.addStretch()
        buttons.addWidget(self.laterButton)
        buttons.addWidget(self.mainButton)

        layout = QVBoxLayout(self)
        layout.setSpacing(12)
        layout.addWidget(title)
        layout.addWidget(QLabel(translate("You have version %0.", currentVersion)))
        layout.addWidget(notes, 1)
        layout.addWidget(self.status)
        layout.addWidget(self.progressBar)
        layout.addLayout(buttons)

        self.progressSignal.connect(self.showProgress)
        self.preparedSignal.connect(self.downloadFinished)
        self.failedSignal.connect(self.downloadFailed)
        self.finished.connect(self.cleanUp)

        self.showDownloadButton(getInstallNote(updater.getInstallation() is not None))

    def showDownloadButton(self, status):
        self.isDownloading = False
        self.progressBar.hide()
        self.status.setText(status)
        self.mainButton.setText(
            translate("Download (%0 MB)", f"{self.update_.size / 1e6:.0f}")
        )
        self.mainButton.setEnabled(True)
        self.laterButton.setText(translate("Later"))

    def mainButtonClicked(self):
        if self.prepared is not None:
            prepared, self.prepared = self.prepared, None
            self.accept()
            self.install(prepared)
        elif not self.isDownloading:
            self.startDownload()

    def startDownload(self):
        self.isDownloading = True
        self.mainButton.setEnabled(False)
        self.laterButton.setText(translate("Cancel"))
        self.status.setText(translate("Downloading. You can continue working."))
        self.progressBar.setValue(0)
        self.progressBar.show()
        # A daemon, so that quitting doesn't have to wait for the network
        threading.Thread(target=self.download, daemon=True).start()

    def download(self):
        # In a thread: no widgets here
        prepared = None
        try:
            prepared = updater.prepareUpdate(
                self.update_, self.progressSignal.emit, self.cancelled.is_set
            )
            if self.cancelled.is_set():
                raise updater.UpdateCancelled()
            self.preparedSignal.emit(prepared)
        except (updater.UpdateCancelled, RuntimeError):
            # RuntimeError: this window was deleted
            if prepared is not None:
                updater.deleteLeftovers([prepared.folder, *prepared.leftovers])
        except Exception as e:
            traceback.print_exc()
            message = (
                translate(str(e)) if isinstance(e, updater.UpdateError) else repr(e)
            )
            try:
                self.failedSignal.emit(message)
            except RuntimeError:
                pass

    def showProgress(self, received, size):
        self.progressBar.setValue(round(1000 * received / size))
        if received >= size:
            self.status.setText(translate("Checking the download…"))

    def downloadFinished(self, prepared):
        self.isDownloading = False
        if self.cancelled.is_set():
            updater.deleteLeftovers([prepared.folder, *prepared.leftovers])
            return
        self.prepared = prepared
        self.progressBar.hide()
        isAutomatic = prepared.command is not None
        self.status.setText(translate("Ready.") + " " + getInstallNote(isAutomatic))
        self.mainButton.setText(
            translate("Install and restart") if isAutomatic else translate("Open")
        )
        self.mainButton.setEnabled(True)
        self.laterButton.setText(translate("Later"))

    def downloadFailed(self, message):
        self.showDownloadButton(
            translate("The new version could not be downloaded.") + f" {message}"
        )
        self.mainButton.setText(translate("Try again"))

    def cleanUp(self):
        self.cancelled.set()
        if self.prepared is not None:
            updater.deleteLeftovers([self.prepared.folder, *self.prepared.leftovers])
            self.prepared = None
