"""The window in which the person allows AI agents to use their fonts, and connects
Claude. The program that the agents use is FontraPakMCP.py."""

import json
import os
import pathlib
import subprocess
import sys
import zipfile
from dataclasses import replace

from PyQt6.QtCore import Qt
from PyQt6.QtGui import QGuiApplication, QPixmap
from PyQt6.QtWidgets import (
    QDialog,
    QFileDialog,
    QHBoxLayout,
    QLabel,
    QListWidget,
    QPushButton,
    QVBoxLayout,
    QWidget,
)

if not getattr(sys, "frozen", False):
    sys.path.append(str(pathlib.Path(__file__).parent.parent / "fontra-mcp" / "src"))

from fontra_mcp.access import loadAccess, saveAccess, userDataFolder
from translations import withNoBreakSpaces

STRINGS = {
    "en": {
        "window-title": "AI Agents",
        "title": "Let an AI work on your fonts",
        "intro": "An AI such as Claude can look at your glyphs, build accented"
        " letters, set the spacing and kerning, and check your font. It can only use"
        " the folders you choose here.",
        "allow": "Allow AI agents",
        "folders": "Folders they can use",
        "no-folder": "No folder yet. Add the one that contains your fonts.",
        "formats": "They can open .fontra, .designspace, .ufo, .ttf, .otf and .woff"
        " fonts. For .glyphs and .rcjk fonts, export a .fontra copy first.",
        "missing-folder": "{folder} (not found)",
        "add": "Add Folder...",
        "remove": "Remove",
        "choose": "Choose a folder with fonts",
        "write": "Let them change the fonts too",
        "write-note": "Otherwise they can only look. Every change can be undone: ask"
        " the agent.",
        "privacy": "What an agent looks at is sent to the company behind it, for"
        " Claude that is Anthropic.",
        "connect-title": "Connect Claude",
        "connect-note": "You only do this once. Claude Desktop opens and asks to"
        " install Fontra: click Install. Then ask Claude: “Which fonts can you see in"
        " Fontra?”",
        "connect": "Add Fontra to Claude",
        "show-file": "Show the File",
        "copy-command": "Copy the Command for Claude Code",
        "if-nothing": "If nothing happens: click “Show the File”, and drag that file"
        " into Claude, under Settings > Extensions.",
        "no-app": "No app opens this file. Install Claude Desktop first, from"
        " claude.com/download. If you have it: click “Show the File”, and drag that"
        " file into Claude, under Settings > Extensions.",
        "file-shown": "Drag the file “{name}” into Claude, under Settings > Extensions.",
        "copied": "Copied. Paste it in a terminal, and press Enter.",
        "move-app": "First drag Fontra Pak to your Applications folder, and open it"
        " from there.",
        "no-server": "This copy of Fontra Pak has no connection for AI agents.",
        "not-saved": "This could not be saved. {error}",
        "close": "Close",
        "description": "Look at your fonts in Fontra, draw, space and kern them, and"
        " check them.",
    },
    "fr": {
        "window-title": "Agents IA",
        "title": "Laisser une IA travailler sur vos polices",
        "intro": "Une IA comme Claude peut examiner vos glyphes, construire les lettres"
        " accentuées, régler les approches et le crénage, et contrôler votre police."
        " Elle n’a accès qu’aux dossiers que vous choisissez ici.",
        "allow": "Autoriser les agents IA",
        "folders": "Dossiers accessibles",
        "no-folder": "Aucun dossier pour l’instant. Ajoutez celui de vos polices.",
        "formats": "Ils peuvent ouvrir les polices .fontra, .designspace, .ufo, .ttf, .otf"
        " et .woff. Pour une police .glyphs ou .rcjk, exportez d’abord une copie .fontra.",
        "missing-folder": "{folder} (introuvable)",
        "add": "Ajouter un dossier…",
        "remove": "Retirer",
        "choose": "Choisir un dossier de polices",
        "write": "Les laisser aussi modifier les polices",
        "write-note": "Sinon, ils peuvent seulement les consulter. Chaque modification"
        " peut être annulée : demandez-le à l’agent.",
        "privacy": "Ce qu’un agent consulte est envoyé à la société qui l’édite :"
        " Anthropic, dans le cas de Claude.",
        "connect-title": "Connecter Claude",
        "connect-note": "À faire une seule fois. Claude Desktop s’ouvre et propose"
        " d’installer Fontra : cliquez sur Installer. Demandez ensuite à Claude :"
        " « Quelles polices vois-tu dans Fontra ? »",
        "connect": "Ajouter Fontra à Claude",
        "show-file": "Afficher le fichier",
        "copy-command": "Copier la commande pour Claude Code",
        "if-nothing": "S’il ne se passe rien : cliquez sur « Afficher le fichier », puis"
        " glissez ce fichier dans Claude, sous Paramètres > Extensions.",
        "no-app": "Aucune application n’ouvre ce fichier. Installez d’abord Claude"
        " Desktop, depuis claude.com/download. Si vous l’avez déjà : cliquez sur"
        " « Afficher le fichier », puis glissez ce fichier dans Claude, sous"
        " Paramètres > Extensions.",
        "file-shown": "Glissez le fichier « {name} » dans Claude, sous Paramètres >"
        " Extensions.",
        "copied": "Copié. Collez la commande dans un terminal, puis appuyez sur"
        " Entrée.",
        "move-app": "Glissez d’abord Fontra Pak dans votre dossier Applications, puis"
        " ouvrez-le depuis ce dossier.",
        "no-server": "Cette copie de Fontra Pak ne permet pas de connecter un agent IA.",
        "not-saved": "L’enregistrement a échoué. {error}",
        "close": "Fermer",
        "description": "Examiner vos polices dans Fontra, les dessiner, régler les"
        " approches et le crénage, et les contrôler.",
    },
}

STRINGS["fr"] = {key: withNoBreakSpaces(text) for key, text in STRINGS["fr"].items()}


def getServerCommand(executable=None, isFrozen=None) -> list[str] | None:
    """What an AI client has to run. None if this copy doesn't have it."""
    executable = pathlib.Path(executable or sys.executable)
    if isFrozen is None:
        isFrozen = getattr(sys, "frozen", False)
    if not isFrozen:
        return [
            str(executable),
            str(pathlib.Path(__file__).with_name("FontraPakMCP.py")),
        ]
    server = executable.with_name("Fontra Pak MCP" + executable.suffix)
    return [str(server)] if server.is_file() else None


def isTemporaryPlace(path, platformName=None) -> bool:
    """True if the app runs from a disk image, or from the random place where macOS
    puts an app that was not moved after the download."""
    return (platformName or sys.platform) == "darwin" and (
        "/AppTranslocation/" in str(path) or str(path).startswith("/Volumes/")
    )


def getExtensionVersion(version: str) -> str:
    """Claude wants three numbers without leading zeros: 2026.12.29.01 is 2026.12.2901"""
    numbers = [int(part) for part in version.split(".") if part.isdigit()][:4]
    if len(numbers) < 3:
        return "1.0.0"
    year, month, day, build = (*numbers, 0)[:4]
    return f"{year}.{month}.{day * 100 + build}"


def writeClaudeExtension(path, command, version, description, icon=None) -> None:
    """Write a "desktop extension": a file that Claude Desktop installs. It only
    says where our program is, so it stays right when Fontra Pak is updated.
    See https://github.com/modelcontextprotocol/mcpb/blob/main/MANIFEST.md
    """
    manifest = {
        "manifest_version": "0.3",
        "name": "fontra-pak",
        "display_name": "Fontra",
        "version": getExtensionVersion(version),
        "description": description,
        "author": {"name": "Fontra Pak"},
        "license": "GPL-3.0",
        "server": {
            "type": "binary",
            # Our program is not in this file, but there has to be something
            "entry_point": "server/about.txt",
            "mcp_config": {"command": command[0], "args": command[1:], "env": {}},
        },
        "tools_generated": True,
        "compatibility": {"platforms": [sys.platform]},
    }
    path.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as file:
        if icon is not None:
            manifest["icon"] = "icon.png"
            file.writestr("icon.png", icon)
        file.writestr("manifest.json", json.dumps(manifest, indent=2))
        file.writestr(
            "server/about.txt",
            f"This extension uses a program that comes with Fontra Pak:\n{command[0]}\n",
        )


def openWithItsApp(path, openURL) -> bool:
    """Return False if no app can open this file, as far as the system tells us"""
    if sys.platform == "darwin":
        return subprocess.run(["open", str(path)]).returncode == 0
    if sys.platform == "win32":
        try:
            os.startfile(path)
        except OSError:
            return False
        return True
    return openURL(path.as_uri()) is not False


def getClaudeCodeCommand(command) -> str:
    # The quotes are the same for every shell. None of these characters can be in the
    # name of a file on Windows, and they are rare elsewhere.
    parts = [f'"{part}"' for part in command]
    return " ".join(["claude", "mcp", "add", "--scope", "user", "fontra", *parts])


class AIAgentsDialog(QDialog):
    def __init__(
        self,
        language,
        version,
        openURL,
        showInFolder,
        makeCheckBox,
        firstFolder="",
        iconPath=None,
        parent=None,
    ):
        """`firstFolder` is where the folder dialog starts"""
        super().__init__(parent)
        self.strings = STRINGS[language]
        self.version = version
        self.openURL = openURL
        self.showInFolder = showInFolder
        self.firstFolder = firstFolder
        self.iconPath = iconPath
        self.access = loadAccess()
        self.command = getServerCommand()
        tr = self.strings.__getitem__

        self.setWindowTitle(tr("window-title"))
        self.setAttribute(Qt.WidgetAttribute.WA_DeleteOnClose)

        self.allowCheckBox = makeCheckBox(tr("allow"))
        self.allowCheckBox.setChecked(self.access.isAllowed)

        self.folderList = QListWidget()
        self.folderList.setObjectName("folderList")
        self.folderList.setTextElideMode(Qt.TextElideMode.ElideMiddle)
        self.folderList.setHorizontalScrollBarPolicy(
            Qt.ScrollBarPolicy.ScrollBarAlwaysOff
        )
        self.folderList.setAccessibleName(tr("folders"))
        self.noFolderLabel = self.makeNote(tr("no-folder"))
        self.addButton = QPushButton(tr("add"))
        self.removeButton = QPushButton(tr("remove"))
        folderButtons = QHBoxLayout()
        folderButtons.addWidget(self.addButton)
        folderButtons.addWidget(self.removeButton)
        folderButtons.addStretch()

        self.writeCheckBox = makeCheckBox(tr("write"))
        self.writeCheckBox.setChecked(self.access.writesAllowed)

        self.connectButton = QPushButton(tr("connect"))
        self.connectButton.setObjectName("primaryButton")
        self.fileButton = QPushButton(tr("show-file"))
        self.commandButton = QPushButton(tr("copy-command"))
        connectButtons = QHBoxLayout()
        connectButtons.addWidget(self.connectButton)
        connectButtons.addWidget(self.fileButton)
        connectButtons.addWidget(self.commandButton)
        connectButtons.addStretch()
        self.status = self.makeNote(tr("if-nothing"))

        closeButton = QPushButton(tr("close"))
        closeButton.clicked.connect(self.accept)
        closeButtons = QHBoxLayout()
        closeButtons.addStretch()
        closeButtons.addWidget(closeButton)

        # What only matters when agents are allowed
        self.details = QWidget()
        detailsLayout = QVBoxLayout(self.details)
        detailsLayout.setContentsMargins(0, 0, 0, 0)
        detailsLayout.setSpacing(8)
        detailsLayout.addWidget(self.makeSectionTitle(tr("folders")))
        detailsLayout.addWidget(self.folderList)
        detailsLayout.addWidget(self.noFolderLabel)
        detailsLayout.addWidget(self.makeNote(tr("formats")))
        detailsLayout.addLayout(folderButtons)
        detailsLayout.addSpacing(8)
        detailsLayout.addWidget(self.writeCheckBox)
        detailsLayout.addWidget(self.makeNote(tr("write-note")))
        detailsLayout.addSpacing(12)
        detailsLayout.addWidget(self.makeSectionTitle(tr("connect-title")))
        detailsLayout.addWidget(self.makeNote(tr("connect-note")))
        detailsLayout.addLayout(connectButtons)
        detailsLayout.addWidget(self.status)

        title = QLabel(tr("title"))
        font = title.font()
        font.setPointSizeF(font.pointSizeF() * 1.4)
        title.setFont(font)

        layout = QVBoxLayout(self)
        layout.setSpacing(10)
        layout.addWidget(title)
        layout.addWidget(self.makeNote(tr("intro")))
        layout.addWidget(self.makeNote(tr("privacy")))
        layout.addSpacing(6)
        layout.addWidget(self.allowCheckBox)
        layout.addSpacing(6)
        layout.addWidget(self.details, 1)
        layout.addLayout(closeButtons)

        # Only one button gets the accent color, and Enter doesn't press any
        for button in self.findChildren(QPushButton):
            button.setAutoDefault(False)

        self.updateFolders()
        self.update_()

        self.allowCheckBox.toggled.connect(self.choicesChanged)
        self.writeCheckBox.toggled.connect(self.choicesChanged)
        self.addButton.clicked.connect(self.askFolder)
        self.removeButton.clicked.connect(self.removeFolder)
        self.folderList.currentRowChanged.connect(self.update_)
        self.connectButton.clicked.connect(self.connectClaude)
        self.fileButton.clicked.connect(self.showExtension)
        self.commandButton.clicked.connect(self.copyCommand)

        self.resize(620, self.sizeHint().height())
        self.fitHeight()

    def makeNote(self, text):
        label = QLabel(text)
        label.setWordWrap(True)
        return label

    def makeSectionTitle(self, text):
        label = QLabel(text)
        label.setObjectName("sectionTitle")
        return label

    def update_(self):
        self.details.setEnabled(self.access.isAllowed)
        self.removeButton.setEnabled(self.folderList.currentRow() >= 0)
        for button in [self.connectButton, self.fileButton, self.commandButton]:
            button.setEnabled(bool(self.access.folders) and self.problem is None)
        if self.problem is not None:
            self.status.setText(self.strings[self.problem])

    @property
    def problem(self) -> str | None:
        if self.command is None:
            return "no-server"
        return "move-app" if isTemporaryPlace(self.command[0]) else None

    def updateFolders(self):
        self.folderList.clear()
        for folder in self.access.folders:
            text = str(pathlib.Path(folder))
            if not os.path.isdir(folder):
                text = self.strings["missing-folder"].format(folder=text)
            self.folderList.addItem(text)
            self.folderList.item(self.folderList.count() - 1).setToolTip(folder)
        rowHeight = self.folderList.sizeHintForRow(0)
        rows = min(5, max(2, len(self.access.folders)))
        self.folderList.setFixedHeight(max(rowHeight, 20) * rows + 16)
        self.folderList.setVisible(bool(self.access.folders))
        self.noFolderLabel.setVisible(not self.access.folders)
        self.fitHeight()

    def fitHeight(self):
        """Make room for more folders. The texts wrap, so Qt doesn't do it."""
        self.layout().activate()
        height = self.layout().totalHeightForWidth(self.width())
        if height > self.height():
            self.resize(self.width(), height)

    def setAccess(self, **changes) -> bool:
        access = replace(self.access, **changes)
        try:
            saveAccess(access)
        except OSError as e:
            self.status.setText(self.strings["not-saved"].format(error=e.strerror))
            return False
        self.access = access
        return True

    def choicesChanged(self):
        isSaved = self.setAccess(
            isAllowed=self.allowCheckBox.isChecked(),
            writesAllowed=self.writeCheckBox.isChecked(),
        )
        if not isSaved:
            # Never show something else than what counts
            for checkBox, value in [
                (self.allowCheckBox, self.access.isAllowed),
                (self.writeCheckBox, self.access.writesAllowed),
            ]:
                checkBox.blockSignals(True)
                checkBox.setChecked(value)
                checkBox.blockSignals(False)
        self.update_()

    def askFolder(self):
        folder = QFileDialog.getExistingDirectory(
            self, self.strings["choose"], self.firstFolder
        )
        if folder:
            self.addFolder(folder)

    def addFolder(self, folder):
        folder = str(pathlib.Path(folder))
        if folder not in self.access.folders:
            self.setAccess(folders=[*self.access.folders, folder])
            self.updateFolders()
        self.update_()

    def removeFolder(self):
        row = self.folderList.currentRow()
        folders = self.access.folders
        self.setAccess(folders=folders[:row] + folders[row + 1 :])
        self.updateFolders()
        self.update_()

    def writeExtension(self) -> pathlib.Path | None:
        path = userDataFolder() / "Fontra.mcpb"
        icon = None
        if self.iconPath is not None:
            icon = getIconData(self.iconPath)
        try:
            writeClaudeExtension(
                path, self.command, self.version, self.strings["description"], icon
            )
        except OSError as e:
            self.status.setText(self.strings["not-saved"].format(error=e.strerror))
            return None
        return path

    def connectClaude(self):
        path = self.writeExtension()
        if path is not None:
            isOpened = openWithItsApp(path, self.openURL)
            self.status.setText(self.strings["if-nothing" if isOpened else "no-app"])

    def showExtension(self):
        path = self.writeExtension()
        if path is not None:
            self.showInFolder(path)
            self.status.setText(self.strings["file-shown"].format(name=path.name))

    def copyCommand(self):
        QGuiApplication.clipboard().setText(getClaudeCodeCommand(self.command))
        self.status.setText(self.strings["copied"])


def getIconData(path) -> bytes:
    from PyQt6.QtCore import QBuffer, QIODevice

    pixmap = QPixmap(str(path)).scaled(
        256,
        256,
        Qt.AspectRatioMode.KeepAspectRatio,
        Qt.TransformationMode.SmoothTransformation,
    )
    buffer = QBuffer()
    buffer.open(QIODevice.OpenModeFlag.WriteOnly)
    pixmap.save(buffer, "PNG")
    return buffer.data().data()
