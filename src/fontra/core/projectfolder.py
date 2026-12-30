"""The project folder of a font: what belongs to a font, but is not in it.

    My Typeface/
        My Typeface.fontra
        Exports/
        Large scans/
        Test prints/
        Versions/

The folders are only made when there is something to put in them. A font doesn't need a
project folder: fonts that were made elsewhere stay where they are.
"""

from __future__ import annotations

import ctypes
import datetime
import logging
import os
import pathlib
import re
import secrets
import shutil
import sys
import tempfile
import zipfile
from contextlib import aclosing, suppress
from typing import NamedTuple
from xml.etree import ElementTree

from ..backends import getFileSystemBackend
from .protocols import WritableFontBackend
from .versions import FontVersions, VersionsError, versionsFolderName
from .workers import runInWorker

logger = logging.getLogger(__name__)


exportsFolderName = "Exports"
scansFolderName = "Large scans"
printsFolderName = "Test prints"
projectFolderNames = {exportsFolderName, scansFolderName, printsFolderName}
markerFileName = ".fontra-project"

# What someone may not want to share: ideas, not the design
glyphNotesKeys = {"fontra.sketch"}
fontNotesKeys = {"fontra.sketches", "fontra.canvasTexts", "fontra.sketchToRelease"}

fontSuffixes = {".fontra", ".designspace", ".ufo", ".rcjk"}
compressedSuffixes = {".png", ".jpg", ".jpeg", ".webp", ".woff", ".woff2", ".zip"}
ignoredFileNames = {"thumbs.db", "desktop.ini"}

_includePattern = re.compile(r"\binclude\s*\(([^)]*)\)")
_commentPattern = re.compile(r"#.*")


def getProjectFolder(fontPath: os.PathLike | str) -> pathlib.Path | None:
    """The project folder of the font, or None if it doesn't have one.

    A folder with a common name in it, such as "Exports", is not enough: that could be
    the documents folder of the user.
    """
    fontPath = pathlib.Path(fontPath)
    folder = fontPath.parent
    if folder == folder.parent or folder == pathlib.Path.home():
        return None
    if (
        folder.name.lower() == fontPath.stem.lower()
        or (folder / markerFileName).is_file()
    ):
        return folder
    return None


def markProjectFolder(folder: os.PathLike | str) -> None:
    """Remember that this is a project folder, also when the font gets another name."""
    path = pathlib.Path(folder) / markerFileName
    with suppress(OSError):  # It is only a help
        with open(path, "x", encoding="utf-8") as file:
            file.write("This folder is the project folder of a font, made by Fontra.\n")
        if sys.platform == "win32":
            ctypes.windll.kernel32.SetFileAttributesW(str(path), 2)  # hidden


def getSubFolder(fontPath: os.PathLike | str, name: str) -> pathlib.Path | None:
    """A folder in the project folder. This makes it, if it isn't there yet."""
    assert name in projectFolderNames
    projectFolder = getProjectFolder(fontPath)
    if projectFolder is None:
        return None
    folder = projectFolder / name
    folder.mkdir(exist_ok=True)
    markProjectFolder(projectFolder)
    return folder


def getPathInProjectFolder(fontPath: os.PathLike | str) -> pathlib.Path:
    """Where the font is if it gets a project folder. This doesn't change anything."""
    fontPath = pathlib.Path(fontPath)
    if fontPath.parent.name.lower() == fontPath.stem.lower():
        return fontPath
    return fontPath.parent / fontPath.stem / fontPath.name


def moveIntoProjectFolder(fontPath: os.PathLike | str) -> pathlib.Path:
    """Move a font, with its saved versions, into a new project folder. The font must not
    be open. Either everything is moved, or nothing.
    """
    fontPath = pathlib.Path(fontPath)
    versions = FontVersions(fontPath)
    if not FontVersions.isSupported(fontPath):
        raise VersionsError(
            f"“{fontPath.name}” can’t be moved into a project folder.",
            "no-project",
            fontPath.name,
        )
    if getProjectFolder(fontPath) is not None:
        raise VersionsError(
            f"“{fontPath.name}” already has a project folder.",
            "has-project",
            fontPath.name,
        )
    newFontPath = getPathInProjectFolder(fontPath)
    projectFolder = newFontPath.parent
    if projectFolder.exists():
        raise VersionsError(
            f"There is already a folder named “{projectFolder.name}”.",
            "exists",
            projectFolder.name,
        )

    folder = fontPath.parent.resolve()
    ufoPaths = _getUFOPaths(versions)
    _checkOtherFonts(fontPath, ufoPaths)
    includes = _getIncludedFeatures(ufoPaths)
    references = list(includes)
    if fontPath.suffix.lower() == ".designspace":
        references += _getUFOReferences(fontPath)
    for reference in references:
        path = reference.path
        if not path.is_relative_to(folder):
            raise VersionsError(
                f"The font uses “{path.name}”, which is in another folder.",
                "outside",
                path.name,
            )
        if not reference.survives(folder):
            raise VersionsError(
                f"The font finds “{path.name}” by a path that would be wrong after "
                "moving it.",
                "fixed-path",
                path.name,
            )
    includePaths = sorted({reference.path for reference in includes})

    # Only what belongs to this font, at the same place in the new folder. A folder with
    # UFOs can also have those of another font.
    paths = {fontPath.resolve(), *ufoPaths}
    moves = [(path, projectFolder / path.relative_to(folder)) for path in sorted(paths)]
    historyPath = versions.store.path
    if historyPath.is_dir():
        moves.append(
            (historyPath, projectFolder / versionsFolderName / historyPath.name)
        )

    done = []
    try:
        # Other fonts can include the same feature code, so this is copied. It is the
        # first step: if it fails, nothing has been moved.
        for path in includePaths:
            dest = projectFolder / path.relative_to(folder)
            dest.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(path, dest)
        for source, dest in moves:
            dest.parent.mkdir(parents=True, exist_ok=True)
            source.rename(dest)
            done.append((source, dest))
    except OSError:
        for source, dest in reversed(done):
            dest.rename(source)
        for path in includePaths:
            with suppress(OSError):
                (projectFolder / path.relative_to(folder)).unlink()
        _removeEmptyFolders(projectFolder)
        raise
    for source, _ in moves:
        parent = source.parent
        while parent != folder and parent.is_relative_to(folder):
            with suppress(OSError):
                parent.rmdir()  # only if it is empty
            parent = parent.parent
    if historyPath.is_relative_to(fontPath.parent):
        with suppress(OSError):
            historyPath.parent.rmdir()
    markProjectFolder(projectFolder)
    return newFontPath


def _getUFOPaths(versions: FontVersions) -> list[pathlib.Path]:
    if versions.fontPath.suffix.lower() == ".ufo":
        return [versions.fontPath.resolve()]
    return versions.getUFOPaths()


class _Reference(NamedTuple):
    """A file or folder of the font that another one mentions"""

    path: pathlib.Path
    folder: pathlib.Path  # that the written path is relative to
    writtenPath: str

    def survives(self, root: pathlib.Path) -> bool:
        """Is the written path still right when everything in `root` goes to another
        folder? Not if it is absolute, or if it goes up and comes back by name."""
        written = self.writtenPath.replace("\\", "/")
        if (
            not self.path.is_relative_to(root)
            or not self.folder.is_relative_to(root)
            or pathlib.PureWindowsPath(written).anchor
            or pathlib.PurePosixPath(written).is_absolute()
        ):
            return False
        # Never above the root, not even halfway
        depth = lowest = len(self.folder.relative_to(root).parts)
        for part in pathlib.PurePosixPath(written).parts:
            depth += -1 if part == ".." else 1
            lowest = min(lowest, depth)
        newPath = os.path.normpath(self.folder.relative_to(root) / written)
        return lowest >= 0 and os.path.normcase(newPath) == os.path.normcase(
            self.path.relative_to(root)
        )


def _getUFOReferences(designspacePath: pathlib.Path) -> list[_Reference]:
    folder = designspacePath.parent.resolve()
    root = ElementTree.fromstring(designspacePath.read_bytes())
    return [
        _Reference((folder / name).resolve(), folder, name)
        for source in root.iterfind("sources/source")
        if (name := source.get("filename")) and (folder / name).is_dir()
    ]


def _getIncludedFeatures(ufoPaths: list[pathlib.Path]) -> list[_Reference]:
    """The .fea files that the UFOs include, and those that these files include."""
    references: dict[tuple, _Reference] = {}
    todo = [(path / "features.fea", path.parent) for path in ufoPaths]
    while todo:
        path, folder = todo.pop()
        try:
            code = path.read_text(encoding="utf-8", errors="replace")
        except OSError:
            continue
        for name in _includePattern.findall(_commentPattern.sub("", code)):
            name = name.strip()
            for base in [folder, path.parent]:
                includedPath = (base / name).resolve()
                if includedPath.is_file():
                    reference = _Reference(includedPath, base, name)
                    if reference not in references and not any(
                        includedPath.is_relative_to(ufoPath) for ufoPath in ufoPaths
                    ):
                        references[reference] = reference
                        todo.append((includedPath, folder))
                    break
    return sorted(references)


def _checkOtherFonts(fontPath: pathlib.Path, ufoPaths: list[pathlib.Path]) -> None:
    """Raise an error if another .designspace file needs one of the UFOs."""
    if not ufoPaths:
        return
    folder = fontPath.parent.resolve()
    otherPaths = {
        path.resolve()
        for pattern in ["*.designspace", "*/*.designspace", "../*.designspace"]
        for path in folder.glob(pattern)
    }
    for ufoPath in ufoPaths:
        parent = ufoPath.parent
        while parent != folder and parent.is_relative_to(folder):
            otherPaths.update(parent.glob("*.designspace"))
            parent = parent.parent
    for path in sorted(otherPaths - {fontPath.resolve()}):
        try:
            isUsed = bool(set(FontVersions(path).getUFOPaths()) & set(ufoPaths))
        except Exception:
            # It can't be read. Maybe another app can.
            data = path.read_bytes()
            isUsed = any(ufoPath.name.encode("utf-8") in data for ufoPath in ufoPaths)
        if isUsed:
            raise VersionsError(
                f"“{path.name}” uses the same UFO files.", "shared-ufo", path.name
            )


def _removeEmptyFolders(folder: pathlib.Path) -> None:
    for dirPath, _, _ in os.walk(folder, topdown=False):
        with suppress(OSError):
            os.rmdir(dirPath)


def _collectProjectFiles(
    fontPath: pathlib.Path, includeVersions: bool
) -> dict[str, pathlib.Path]:
    """The files of the project, by their path in the zip file. Only what we know: the
    font, its versions and our own folders. Other files can be private."""
    versions = FontVersions(fontPath)
    folder = fontPath.parent.resolve()
    ufoPaths = _getUFOPaths(versions)
    for path in ufoPaths:
        if not path.is_relative_to(folder):
            raise VersionsError(
                f"The font uses “{path.name}”, which is in another folder.",
                "outside",
                path.name,
            )
    includePaths = {reference.path for reference in _getIncludedFeatures(ufoPaths)}
    paths = [
        path
        for path in map(pathlib.Path.resolve, versions.iterFilePaths())
        # iterFilePaths() gives all feature files that are next to a .designspace
        if path.parent != folder or path.suffix.lower() != ".fea" or path in includePaths
    ]
    files = {
        path.relative_to(folder).as_posix(): path
        for path in [*paths, *sorted(includePaths)]
        if path.is_relative_to(folder)
    }
    subFolders = []
    if getProjectFolder(fontPath) is not None:
        subFolders = [(name, folder / name) for name in sorted(projectFolderNames)]
    historyPath = versions.store.path
    if includeVersions:
        subFolders.append((f"{versionsFolderName}/{historyPath.name}", historyPath))
    for name, subFolder in subFolders:
        if subFolder.is_dir() and not subFolder.is_symlink():
            for path, value in _iterProjectFiles(subFolder, includeVersions):
                files[f"{name}/{path}"] = value
    return files


def getProjectContents(fontPath: os.PathLike | str) -> list[dict]:
    """What packProject() puts in the zip file, to show it before: the names of the files
    and folders, and their sizes."""
    sizes: dict[str, int] = {}
    files = _collectProjectFiles(pathlib.Path(fontPath), True)
    for relativePath, path in files.items():
        name = relativePath.split("/")[0]
        sizes[name] = sizes.get(name, 0) + path.stat().st_size
    return [
        {"name": name, "size": size, "isVersions": name == versionsFolderName}
        for name, size in sizes.items()
    ]


def getMissingFeatures(fontPath: os.PathLike | str) -> list[str]:
    """The included feature files that can't be found from a packed copy of the font, as
    they are written in the font."""
    fontPath = pathlib.Path(fontPath)
    folder = fontPath.parent.resolve()
    return sorted(
        {
            reference.writtenPath
            for reference in _getIncludedFeatures(_getUFOPaths(FontVersions(fontPath)))
            if not reference.survives(folder)
        }
    )


def _correctUFOPaths(
    fontPath: pathlib.Path, files: dict[str, pathlib.Path], tmpFolder: pathlib.Path
) -> None:
    """A .designspace can have paths to its UFOs that only work on this computer. Write
    a copy with better ones. The font itself stays as it is."""
    if fontPath.suffix.lower() != ".designspace":
        return
    folder = fontPath.parent.resolve()
    newPaths = {
        reference.writtenPath: reference.path.relative_to(folder).as_posix()
        for reference in _getUFOReferences(fontPath)
        if not reference.survives(folder)
    }
    if not newPaths:
        return
    root = ElementTree.fromstring(fontPath.read_bytes())
    for source in root.iterfind("sources/source"):
        name = source.get("filename")
        if name in newPaths:
            source.set("filename", newPaths[name])
    path = tmpFolder / fontPath.name
    path.write_bytes(ElementTree.tostring(root, encoding="UTF-8", xml_declaration=True))
    files[fontPath.resolve().relative_to(folder).as_posix()] = path


async def packProject(
    fontPath: os.PathLike | str,
    *,
    includeVersions: bool = False,
    includeNotes: bool = True,
) -> pathlib.Path:
    """Make a zip file with the font and what we put in its project folder, if it has one.
    It is put next to that. Return its path.

    `includeNotes` is about the sketches, the pieces of text on the canvas and the
    checklist. The saved versions have these too.
    """
    fontPath = pathlib.Path(fontPath)
    projectFolder = getProjectFolder(fontPath)
    includeVersions = includeVersions and includeNotes
    name = projectFolder.name if projectFolder is not None else fontPath.stem
    destFolder = projectFolder.parent if projectFolder is not None else fontPath.parent

    files = await runInWorker(_collectProjectFiles, fontPath, includeVersions)
    with (
        tempfile.TemporaryDirectory(prefix="fontra-pack-") as tmpFolder,
        tempfile.TemporaryDirectory(prefix="fontra-pack-") as designspaceFolder,
    ):
        await runInWorker(
            _correctUFOPaths, fontPath, files, pathlib.Path(designspaceFolder)
        )
        if not includeNotes:
            await _replaceFonts(files, pathlib.Path(tmpFolder))
        return await runInWorker(_writeZipFile, destFolder, name, files)


def _iterProjectFiles(folder: pathlib.Path, includeVersions: bool = True):
    for dirPath, dirNames, fileNames in os.walk(folder):
        # There can be more fonts with versions, also in folders in this folder
        isVersionsFolder = pathlib.Path(dirPath).name == versionsFolderName
        dirNames[:] = sorted(
            name
            for name in dirNames
            if not name.startswith(".")
            and (
                includeVersions
                or not isVersionsFolder
                or not pathlib.Path(dirPath, name, "font.json").exists()
            )
        )
        for fileName in sorted(fileNames):
            path = pathlib.Path(dirPath, fileName)
            if (
                fileName.startswith(".")
                or fileName.lower() in ignoredFileNames
                or path.is_symlink()  # can be a link to anything
            ):
                continue
            yield path.relative_to(folder).as_posix(), path


async def _replaceFonts(
    files: dict[str, pathlib.Path], tmpFolder: pathlib.Path
) -> None:
    """Replace the files of the fonts that have notes by files without."""

    def copyFiles():
        for relativePath, path in files.items():
            if pathlib.PurePosixPath(relativePath).suffix.lower() != ".zip":
                destPath = tmpFolder / relativePath
                destPath.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(path, destPath)

    fontPaths = sorted(
        {
            "/".join(parts[: i + 1])
            for parts in (path.split("/") for path in files)
            for i, part in enumerate(parts)
            if pathlib.PurePosixPath(part).suffix.lower() in fontSuffixes
        },
        # The UFOs that belong to a .designspace file have nothing left after that
        key=lambda path: (not path.lower().endswith(".designspace"), path),
    )
    keys = [key.encode("ascii") for key in glyphNotesKeys | fontNotesKeys]

    def hasNotes() -> bool:
        return any(
            any(key in filePath.read_bytes() for key in keys)
            for relativePath, filePath in files.items()
            if any(
                relativePath == path or relativePath.startswith(path + "/")
                for path in fontPaths
            )
        )

    if not await runInWorker(hasNotes):
        return
    await runInWorker(copyFiles)
    for path in fontPaths:
        await _removeNotes(tmpFolder / path)

    def updateFiles():
        for relativePath in list(files):
            path = tmpFolder / relativePath
            if path.exists():
                files[relativePath] = path
            elif pathlib.PurePosixPath(relativePath).suffix.lower() != ".zip":
                del files[relativePath]

    await runInWorker(updateFiles)
    if await runInWorker(hasNotes):
        raise VersionsError("Can’t leave out all sketches and notes.", "notes-remain")


async def _removeNotes(path: pathlib.Path) -> None:
    async with aclosing(getFileSystemBackend(path)) as backend:
        assert isinstance(backend, WritableFontBackend)
        customData = await backend.getCustomData()
        if fontNotesKeys & customData.keys():
            await backend.putCustomData(
                {k: v for k, v in customData.items() if k not in fontNotesKeys}
            )
        for glyphName, codePoints in (await backend.getGlyphMap()).items():
            try:
                glyph = await backend.getGlyph(glyphName)
            except Exception as e:
                # A damaged glyph is only a problem if it has notes: see hasNotes()
                logger.warning("can't read glyph %r: %r", glyphName, e)
                continue
            if glyph is not None and glyphNotesKeys & glyph.customData.keys():
                for key in glyphNotesKeys:
                    glyph.customData.pop(key, None)
                await backend.putGlyph(glyphName, glyph, codePoints)


def _writeZipFile(
    destFolder: pathlib.Path, name: str, files: dict[str, pathlib.Path]
) -> pathlib.Path:
    date = datetime.date.today().isoformat()
    destPath = destFolder / f"{name} {date}.zip"
    counter = 1
    while destPath.exists():
        counter += 1
        destPath = destFolder / f"{name} {date} ({counter}).zip"

    tmpPath = destFolder / f".fontra-pack-{secrets.token_hex(4)}.tmp"
    try:
        # Not strict: some file systems have times that a zip file can't have
        with zipfile.ZipFile(
            tmpPath, "x", zipfile.ZIP_DEFLATED, strict_timestamps=False
        ) as zipFile:
            for relativePath, path in files.items():
                isCompressed = path.suffix.lower() in compressedSuffixes
                zipFile.write(
                    path,
                    f"{name}/{relativePath}",
                    zipfile.ZIP_STORED if isCompressed else None,
                )
        tmpPath.rename(destPath)
    finally:
        tmpPath.unlink(missing_ok=True)
    return destPath
