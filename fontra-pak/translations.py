"""The language of the windows of the application itself.

The editor has a language setting, and tells us what it is (see SHELL_SCRIPT in
fontwindow.py). We follow it, and remember it for the next start. English texts are
their own key: a text without a translation stays English.

The French terms are explained in docs/french-terms.md of the Fontra repository.
"""

from PyQt6.QtCore import QCoreApplication, QLibraryInfo, QLocale, QTranslator
from PyQt6.QtGui import QAction
from PyQt6.QtWidgets import QApplication, QLabel

LANGUAGE_KEY = "language"

# In French, a no-break space precedes ":", "?" and "%"
NBSP = "\u00a0"

FRENCH = {
    # Menus and the title bar
    "&File": "&Fichier",
    "File": "Fichier",
    "New Font...": "Nouvelle police…",
    "Open Font...": "Ouvrir une police…",
    "Open Recent": "Ouvrir une police récente",
    "No recent files": "Aucune police récente",
    "Move Font into a Project Folder...": "Placer une police dans un dossier de projet…",
    "The font was not moved": "La police n’a pas été déplacée",
    "“%0” can’t be moved into a project folder.": (
        "« %0 » ne peut pas être placée dans un dossier de projet."
    ),
    "“%0” already has a project folder.": "« %0 » a déjà un dossier de projet.",
    "There is already a folder named “%0”.": "Il existe déjà un dossier nommé « %0 ».",
    "“%0” uses the same UFO files.": "« %0 » utilise les mêmes fichiers UFO.",
    "The font uses “%0”, which is in another folder.": (
        "La police utilise « %0 », qui se trouve dans un autre dossier."
    ),
    "The font finds “%0” by a path that would be wrong after moving it.": (
        "La police retrouve « %0 » par un chemin qui serait faux après le déplacement."
    ),
    "“%0” is open": "« %0 » est ouverte",
    "Close the font first.": "Fermez d’abord la police.",
    "There is already a font with this name": "Une police porte déjà ce nom",
    "It is in the project folder “%0”.": "Elle est dans le dossier de projet « %0 ».",
    "Give each new font a project folder": (
        "Créer un dossier de projet pour chaque nouvelle police"
    ),
    "A folder with the name of the font, that also has its exports, test prints and large scans.": (
        "Un dossier au nom de la police, qui contient aussi ses exports, ses essais imprimés et les grands scans."
    ),
    "Clear recent files": "Effacer la liste",
    "Close": "Fermer",
    "Preferences...": "Préférences…",
    "AI Agents...": "Agents IA…",
    "Quit": "Quitter",
    "Settings": "Réglages",
    "Appearance...": "Apparence…",
    "&Help": "&Aide",
    "Help": "Aide",
    "Documentation": "Documentation",
    "Changelog": "Nouveautés",
    "Download latest Fontra Pak": "Télécharger la dernière version",
    "Checking for latest release…": "Recherche de la dernière version…",
    "Check for Updates...": "Rechercher des mises à jour…",
    "About Fontra Pak": "À propos de Fontra Pak",
    "&Window": "Fe&nêtre",
    "Move to a tab": "Mettre dans un onglet",
    "Move to a new window": "Mettre dans une nouvelle fenêtre",
    "Close other tabs": "Fermer les autres onglets",
    "Home": "Accueil",
    "New or open font": "Créer ou ouvrir une police",
    "Minimize": "Réduire",
    "Maximize": "Agrandir",
    "Restore": "Restaurer",
    # The home screen
    "&New Font...": "&Nouvelle police…",
    "&Open Font...": "&Ouvrir une police…",
    "‼️ A new version is available ‼️": "‼️ Une nouvelle version est disponible ‼️",
    "Drop font files here": "Déposez vos polices ici",
    "or double-click to browse": "ou double-cliquez pour parcourir",
    "Your fonts stay on your computer, except\nwhat you let AI agents look at.": (
        "Vos polices restent sur votre ordinateur,\nsauf ce que vous laissez consulter aux agents IA."
    ),
    "Your fonts stay on your computer\nand are never uploaded anywhere.": (
        "Vos polices restent sur votre ordinateur\net ne sont jamais envoyées ailleurs."
    ),
    "<b>Read and write:</b> .ufo, .designspace, .fontra, .rcjk<br>"
    "<b>Partial read and write:</b> .glyphs, .glyphspackage<br>"
    "<b>Read only:</b> .ttf, .otf, .woff, .woff2, .ttx": (
        "<b>Lecture et écriture :</b> .ufo, .designspace, .fontra, .rcjk<br>"
        "<b>Lecture et écriture partielles :</b> .glyphs, .glyphspackage<br>"
        "<b>Lecture seule :</b> .ttf, .otf, .woff, .woff2, .ttx"
    ),
    "Open fonts in read-only mode": "Ouvrir les polices en lecture seule",
    "Enter some text to launch into the editor view,\n"
    "or leave empty to launch into the font overview": (
        "Saisissez un texte pour ouvrir la police dans l’éditeur,\n"
        "ou laissez vide pour ouvrir la vue d’ensemble"
    ),
    "Sample text": "Texte d’essai",
    "Recent fonts": "Polices récentes",
    # Opening, creating and closing
    "Font Folder": "Dossier de police",
    "File Folder": "Dossier",
    "%0 File": "Fichier %0",
    "Fonts": "Polices",
    "Untitled": "Sans titre",
    "The new font could not be saved": "La nouvelle police n’a pas pu être enregistrée",
    # Why it could not be saved, see writeerrors.py of Fontra
    "Fontra isn’t allowed to write in the folder “%0”.\n\nCheck the permissions of the folder, or use another one.": (
        "Fontra n’est pas autorisé à écrire dans le dossier « %0 ».\n\nVérifiez les autorisations du dossier ou choisissez-en un autre."
    ),
    "Fontra isn’t allowed to write in the folder “%0”.\n\nYou can allow it in System Settings > Privacy & Security > Files & Folders, or use another folder.": (
        "Fontra n’est pas autorisé à écrire dans le dossier « %0 ».\n\nVous pouvez l’y autoriser dans Réglages Système > Confidentialité et sécurité > Fichiers et dossiers, ou choisir un autre dossier."
    ),
    "Fontra isn’t allowed to write in the folder “%0”.\n\nCheck the permissions of the folder, or use another one. If Windows protects this folder, allow Fontra in Windows Security > Ransomware protection.": (
        "Fontra n’est pas autorisé à écrire dans le dossier « %0 ».\n\nVérifiez les autorisations du dossier ou choisissez-en un autre. Si Windows protège ce dossier, autorisez Fontra dans Sécurité Windows > Protection contre les ransomwares."
    ),
    "The disk with the folder “%0” can only be read.\n\nUse a folder on another disk.": (
        "Le disque qui contient le dossier « %0 » est en lecture seule.\n\nChoisissez un dossier sur un autre disque."
    ),
    "The disk with the folder “%0” is full.\n\nMake some space, and try again.": (
        "Le disque qui contient le dossier « %0 » est plein.\n\nLibérez de l’espace, puis réessayez."
    ),
    "Another program is using “%0”.\n\nClose it there, and try again.": (
        "Un autre logiciel utilise « %0 ».\n\nFermez-le dans ce logiciel, puis réessayez."
    ),
    "The folder “%0” can’t be found.\n\nIt may have been moved or renamed, or its disk may not be connected.": (
        "Le dossier « %0 » est introuvable.\n\nIl a peut-être été déplacé ou renommé, ou son disque n’est pas connecté."
    ),
    "Fontra can’t write in the folder “%0”.\n\n%1": (
        "Fontra ne peut pas écrire dans le dossier « %0 ».\n\n%1"
    ),
    "Cannot open %0": "Impossible d’ouvrir %0",
    "Not a font, or not a supported font format": (
        "Ce n’est pas une police, ou son format n’est pas pris en charge"
    ),
    "There are still open fonts, are you sure you want to quit?": (
        "Des polices sont encore ouvertes. Voulez-vous vraiment quitter ?"
    ),
    "Quitting Fontra Pak will cause open browser tabs to stop working.": (
        "Les onglets ouverts dans le navigateur cesseront de fonctionner."
    ),
    "Save File...": "Enregistrer le fichier…",
    "Fontra Developer Tools": "Outils de développement de Fontra",
    "This page stopped working. Do you want to reload it?": (
        "Cette page ne répond plus. Voulez-vous la recharger ?"
    ),
    "Version: %0": "Version : %0",
    # Export
    "Export font...": "Exporter la police…",
    "Export as %0": "Exporter en %0",
    "Exporting “%0”": "Export de « %0 »",
    "Cancel": "Annuler",
    "Cannot export font": "Export impossible",
    "The destination file cannot be the same as the source file": (
        "Le fichier exporté ne peut pas remplacer le fichier source"
    ),
    "The font could not be exported": "La police n’a pas pu être exportée",
    "The reason is not clear.": "La cause est inconnue.",
    "If this font could be exported before, turn on “%0” in the preferences and "
    "try again.": (
        "Si l’export de cette police fonctionnait auparavant, activez « %0 » dans les "
        "préférences et réessayez."
    ),
    "The font was exported as “%0”": "La police a été exportée sous le nom « %0 »",
    "Only the default was exported for these axes, as a font file can't have axes "
    "with separate steps: %0.": (
        "Pour ces axes, seule la valeur par défaut a été exportée, car un fichier de "
        "police n’accepte pas d’axe discret : %0."
    ),
    # Preferences
    "Fontra Pak Preferences": "Préférences de Fontra Pak",
    "&Choose...": "&Choisir…",
    "No folder selected": "Aucun dossier choisi",
    "Plugins folder:": "Dossier des modules :",
    "Choose a plugin folder...": "Choisir le dossier des modules…",
    "Restart Fontra Pak for changes to take effect.": (
        "Redémarrez Fontra Pak pour appliquer ce changement."
    ),
    "Use the previous export (slower)": "Utiliser l’ancien export (plus lent)",
    "Exports the way Fontra Pak did before exporting became faster. "
    "Turn this on if an exported font is not right.": (
        "Exporte comme avant l’arrivée de l’export rapide. "
        "À activer si une police exportée est incorrecte."
    ),
    "Look for new versions automatically": "Rechercher les mises à jour automatiquement",
    "Once a day, Fontra Pak asks GitHub whether there is a new version. "
    "It is only installed if you choose to.": (
        "Une fois par jour, Fontra Pak demande à GitHub s’il existe une nouvelle "
        "version. Rien n’est installé sans votre accord."
    ),
    "Open fonts in the default web browser": (
        "Ouvrir les polices dans le navigateur par défaut"
    ),
    "Use the title bar of Windows (after a restart)": (
        "Utiliser la barre de titre de Windows (après redémarrage)"
    ),
    # Updates
    "Update to version %0": "Installer la version %0",
    "Could not look for a new version": "La recherche de mises à jour a échoué",
    "Are you connected to the internet?": "Êtes-vous connecté à Internet ?",
    "You have the latest version": "Vous avez la dernière version",
    "A font is still being exported": "Un export est encore en cours",
    "Please install the update when that is finished.": (
        "Installez la mise à jour quand il sera terminé."
    ),
    "Version %0 could not be installed": "La version %0 n’a pas pu être installée",
    "You still have version %0. You can try again, or install it yourself: "
    '<a href="%1">download the new version</a>.': (
        "Vous avez toujours la version %0. Réessayez, ou installez-la vous-même : "
        '<a href="%1">télécharger la nouvelle version</a>.'
    ),
    "Fontra Pak closes, installs the new version, and opens your fonts again.": (
        "Fontra Pak se ferme, installe la nouvelle version, puis rouvre vos polices."
    ),
    "Your system will ask for your password.": (
        "Votre système vous demandera votre mot de passe."
    ),
    "As the app is not registered with Apple, macOS may ask again whether it can "
    "open, or whether it can use your folders.": (
        "L’application n’étant pas enregistrée auprès d’Apple, macOS peut redemander "
        "l’autorisation de l’ouvrir ou d’accéder à vos dossiers."
    ),
    "This copy was not installed, so the installer will open.": (
        "Cette copie n’a pas été installée : le programme d’installation va s’ouvrir."
    ),
    "The disk image will open. Quit Fontra Pak, then drag the new version to your "
    "Applications folder.": (
        "L’image disque va s’ouvrir. Quittez Fontra Pak, puis glissez la nouvelle "
        "version dans votre dossier Applications."
    ),
    "The package will open. Install it, then start Fontra Pak again.": (
        "Le paquet va s’ouvrir. Installez-le, puis relancez Fontra Pak."
    ),
    "Update Fontra Pak": "Mettre à jour Fontra Pak",
    "Version %0 is available": "La version %0 est disponible",
    "This version has no description.": "Cette version n’a pas de description.",
    "Show on GitHub": "Voir sur GitHub",
    "Later": "Plus tard",
    "You have version %0.": "Vous avez la version %0.",
    "Download (%0 MB)": "Télécharger (%0 Mo)",
    "Downloading. You can continue working.": (
        "Téléchargement en cours. Vous pouvez continuer à travailler."
    ),
    "Checking the download…": "Vérification du téléchargement…",
    "Ready.": "Prêt.",
    "Install and restart": "Installer et redémarrer",
    "Open": "Ouvrir",
    "The new version could not be downloaded.": (
        "La nouvelle version n’a pas pu être téléchargée."
    ),
    "Try again": "Réessayer",
    "GitHub has no checksum for this file, so it can't be checked.": (
        "GitHub ne fournit pas de somme de contrôle : le fichier ne peut pas être "
        "vérifié."
    ),
    "The file is not in the place where our releases are.": (
        "Le fichier ne se trouve pas à l’adresse de nos versions."
    ),
    "The download was sent to an address that is not safe.": (
        "Le téléchargement a été renvoyé vers une adresse non sécurisée."
    ),
    "The download is not complete. Please try again.": (
        "Le téléchargement est incomplet. Réessayez."
    ),
    "The download is damaged. Please try again.": (
        "Le fichier téléchargé est endommagé. Réessayez."
    ),
    "The app is missing in the disk image.": (
        "L’application est absente de l’image disque."
    ),
    "The disk image has a different app or version.": (
        "L’image disque contient une autre application ou une autre version."
    ),
}

# The menu of a text field in a page. Qt has French for its own widgets, but PyQt
# comes without the translations of the web engine.
FRENCH_WEB_ENGINE = {
    "Back": "Précédent",
    "Forward": "Suivant",
    "Reload": "Recharger",
    "Undo": "Annuler",
    "Redo": "Rétablir",
    "Cut": "Couper",
    "Copy": "Copier",
    "Paste": "Coller",
    "Paste and match style": "Coller sans la mise en forme",
    "Select all": "Tout sélectionner",
    "Unselect": "Désélectionner",
    "Save page": "Enregistrer la page",
    "View page source": "Code source de la page",
    "Follow link": "Ouvrir le lien",
    "Open link in new tab": "Ouvrir le lien dans un nouvel onglet",
    "Open link in new window": "Ouvrir le lien dans une nouvelle fenêtre",
    "Open link in this window": "Ouvrir le lien dans cette fenêtre",
    "Copy link address": "Copier l’adresse du lien",
    "Save link": "Enregistrer le lien",
    "Copy image": "Copier l’image",
    "Copy image address": "Copier l’adresse de l’image",
    "Save image": "Enregistrer l’image",
    "Inspect": "Inspecter",
    "Exit full screen": "Quitter le plein écran",
}


def withNoBreakSpaces(text):
    for mark in ":?!;»":
        text = text.replace(f" {mark}", f"{NBSP}{mark}")
    return text.replace("« ", f"«{NBSP}").replace(" Mo)", f"{NBSP}Mo)")


TEXTS = {
    "fr": {english: withNoBreakSpaces(text) for english, text in FRENCH.items()},
}
WEB_ENGINE_TEXTS = {"fr": FRENCH_WEB_ENGINE}

_language = "en"
_installedTranslators: list[QTranslator] = []


def getLanguage() -> str:
    return _language


def translate(text: str, *args) -> str:
    """Replace %0, %1 and so on by the arguments, after translating the text"""
    text = TEXTS.get(_language, {}).get(text, text)
    for index, arg in enumerate(args):
        text = text.replace(f"%{index}", str(arg))
    return text


class WebEngineTranslator(QTranslator):
    def __init__(self, texts, parent=None):
        super().__init__(parent)
        self.texts = texts

    def isEmpty(self):
        return False

    def translate(self, context, sourceText, disambiguation=None, n=-1):
        if not context or "WebEngine" not in context and "ContextMenu" not in context:
            return None
        return self.texts.get((sourceText or "").replace("&", ""))


def setLanguage(language: str) -> None:
    """Set the language, also for the buttons and dialogs that Qt makes. Call this
    after creating the QApplication."""
    global _language
    if language not in TEXTS:
        language = "en"
    previousTexts = {text: key for key, text in TEXTS.get(_language, {}).items()}
    _language = language

    app = QCoreApplication.instance()
    if app is None:
        return
    while _installedTranslators:
        app.removeTranslator(_installedTranslators.pop())
    if language != "en":
        qtTranslator = QTranslator(app)
        folder = QLibraryInfo.path(QLibraryInfo.LibraryPath.TranslationsPath)
        translators = [WebEngineTranslator(WEB_ENGINE_TEXTS[language], app)]
        if qtTranslator.load(QLocale(language), "qtbase", "_", folder):
            translators.append(qtTranslator)
        for translator in translators:
            app.installTranslator(translator)
            _installedTranslators.append(translator)

    if isinstance(app, QApplication):
        _translateWidgets(previousTexts)


def _translateWidgets(previousTexts):
    """Translate what is on the screen already. Texts that have arguments are not
    found: these are only in windows that don't stay open."""

    def update(item, getterName, setterName):
        getter = getattr(item, getterName, None)
        setter = getattr(item, setterName, None)
        if getter is None or setter is None:
            return
        text = getter()
        translated = translate(previousTexts.get(text, text)) if text else text
        if translated != text:
            setter(translated)

    for widget in QApplication.allWidgets():
        # The text of an input field is the user's
        if isinstance(widget, QLabel) or hasattr(widget, "setCheckable"):
            update(widget, "text", "setText")
        update(widget, "toolTip", "setToolTip")
        update(widget, "accessibleName", "setAccessibleName")
        update(widget, "windowTitle", "setWindowTitle")
        update(widget, "placeholderText", "setPlaceholderText")
        for action in widget.findChildren(QAction):
            update(action, "text", "setText")
