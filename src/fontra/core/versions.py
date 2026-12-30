"""Saved versions of a font, and copies of it.

The versions of `My Typeface.fontra` are in `Versions/My Typeface (fontra)`, in the
folder that also has the font. See gitstore.py for what is in there.
"""

from __future__ import annotations

import datetime
import json
import logging
import os
import pathlib
import re
import secrets
import shutil
import tempfile
import threading
import time
from contextlib import suppress
from dataclasses import dataclass

from ..backends.filenames import fileNameToString
from .gitstore import GitStore, objectID, writeFileSafely

logger = logging.getLogger(__name__)


versionsFolderName = "Versions"
folderFormats = {".fontra", ".ufo", ".rcjk"}

keepAllDuration = 24 * 60 * 60
keepDailyDuration = 30 * 24 * 60 * 60
maxPacks = 40

_versionIDPattern = re.compile(r"\d{8}-\d{6}-[0-9a-f]{8}")
_glifNamePattern = re.compile(rb"<glyph\s[^>]*?\bname\s*=\s*(?:\"([^\"]*)\"|'([^']*)')")


class VersionsError(Exception):
    """An error for the user. Clients translate it with the key and the arguments."""

    def __init__(self, message: str, key: str, *arguments: str) -> None:
        super().__init__(message)
        self.key = key
        self.arguments = arguments


@dataclass(kw_only=True, frozen=True)
class Version:
    identifier: str
    timestamp: int
    name: str
    isAutomatic: bool
    reason: str  # "", opened, interval, restore, restore-glyphs
    commit: str
    tree: str

    def asDict(self):
        return {
            "identifier": self.identifier,
            "timestamp": self.timestamp,
            "name": self.name,
            "isAutomatic": self.isAutomatic,
            "reason": self.reason,
        }


class FontVersions:
    """The versions of one font. The methods block, so call them in a thread."""

    def __init__(self, fontPath: os.PathLike | str) -> None:
        self.fontPath = pathlib.Path(fontPath)
        self._lock = threading.RLock()
        self._fileCache: dict[str, tuple[tuple[int, int], str]] = {}
        self._extracted: dict[str, tempfile.TemporaryDirectory] = {}
        self._store: GitStore | None = None

    @staticmethod
    def isSupported(fontPath: os.PathLike | str) -> bool:
        fontPath = pathlib.Path(fontPath)
        if fontPath.suffix.lower() in folderFormats:
            return fontPath.is_dir()
        if fontPath.suffix.lower() == ".designspace":
            try:
                ufoPaths = _getUFOPaths(fontPath)
            except Exception:
                return False
            # Only if everything is in the folder of the .designspace file
            return bool(ufoPaths) and all(
                path.is_relative_to(fontPath.parent.resolve()) for path in ufoPaths
            )
        return False

    @property
    def isFolderFormat(self) -> bool:
        return self.fontPath.suffix.lower() in folderFormats

    @property
    def rootPath(self) -> pathlib.Path:
        """The paths of the files in a version are relative to this."""
        return self.fontPath if self.isFolderFormat else self.fontPath.parent

    @property
    def store(self) -> GitStore:
        with self._lock:
            if self._store is None or not self._store.exists():
                self._store = GitStore(self._findHistoryPath())
            return self._store

    def _findHistoryPath(self) -> pathlib.Path:
        versionsPath = self.fontPath.parent / versionsFolderName
        suffix = self.fontPath.suffix.lstrip(".").lower()
        historyPath = versionsPath / f"{self.fontPath.stem} ({suffix})"
        if not historyPath.exists() and versionsPath.is_dir():
            # Was the font renamed? Then there is a history without a font
            files = None
            for otherPath in sorted(versionsPath.glob(f"* ({suffix})")):
                try:
                    info = json.loads((otherPath / "font.json").read_bytes())
                    if (self.fontPath.parent / info["fileName"]).exists():
                        continue
                    if files is None:
                        files = set(self._collectFiles().values())
                    otherStore = GitStore(otherPath)
                    versions = _listVersions(otherStore)
                    if not versions:
                        continue
                    otherFiles = set(otherStore.readTree(versions[0].tree).values())
                    numShared = len(files & otherFiles)
                    if numShared > 0.6 * max(len(files), len(otherFiles)):
                        otherPath.rename(historyPath)
                        self._writeInfo(historyPath)
                        break
                except Exception as e:
                    logger.warning("can't use versions in %s: %r", otherPath, e)
        return historyPath

    def _writeInfo(self, historyPath: pathlib.Path) -> None:
        info = {"fileName": self.fontPath.name}
        writeFileSafely(
            historyPath / "font.json",
            json.dumps(info, ensure_ascii=False).encode("utf-8"),
        )

    # The files of the font

    def iterFilePaths(self):
        if self.isFolderFormat:
            yield from _iterFiles(self.fontPath)
            return
        yield self.fontPath
        for ufoPath in _getUFOPaths(self.fontPath):
            yield from _iterFiles(ufoPath)
        for path in sorted(self.fontPath.parent.glob("*.fea")):
            yield path

    def getUFOPaths(self) -> list[pathlib.Path]:
        return [] if self.isFolderFormat else _getUFOPaths(self.fontPath)

    def _collectFiles(self) -> dict[str, str]:
        """Return the path and the blob ID of each file of the font."""
        rootPath = self.rootPath.resolve()
        files = {}
        cache = {}
        for path in self.iterFilePaths():
            relativePath = path.resolve().relative_to(rootPath).as_posix()
            stat = path.stat()
            key = (stat.st_mtime_ns, stat.st_size)
            cachedKey, sha = self._fileCache.get(relativePath, (None, ""))
            # The clock of a file system can be coarse, so don't trust a recent time
            if cachedKey != key or time.time_ns() - stat.st_mtime_ns < 3_000_000_000:
                sha = objectID("blob", path.read_bytes())
            cache[relativePath] = (key, sha)
            files[relativePath] = sha
        self._fileCache = cache
        return files

    def _readFile(self, relativePath: str) -> bytes:
        return (self.rootPath / relativePath).read_bytes()

    # Versions

    def getVersions(self) -> list[Version]:
        """The newest is the first."""
        with self._lock:
            return _listVersions(self.store)

    def getVersion(self, identifier: str) -> Version:
        if isinstance(identifier, str) and _versionIDPattern.fullmatch(identifier):
            for version in self.getVersions():
                if version.identifier == identifier:
                    return version
        raise VersionsError("This version does not exist anymore.", "no-version")

    def getSize(self) -> int:
        with self._lock:
            return sum(path.stat().st_size for path in _iterFiles(self.store.path))

    def save(
        self, name: str = "", reason: str = "", timestamp: int | None = None
    ) -> Version | None:
        """Save the font as it is on disk.

        Without a name it is an automatic version. That does nothing, and returns
        None, if the font is the same as the newest version.
        """
        name = _cleanName(name)
        isAutomatic = not name
        with self._lock:
            store = self.store
            files = self._collectFiles()
            newest = next(iter(self.getVersions()), None)
            newestIsSame = newest is not None and store.readTree(newest.tree) == files
            if isAutomatic and newestIsSame:
                return None
            isNew = not store.exists()
            if isNew:
                store.create()
                self._writeInfo(store.path)
            if timestamp is None:
                timestamp = int(time.time())
                if newest is not None and 0 <= newest.timestamp - timestamp < 60:
                    # Keep them in order
                    timestamp = newest.timestamp + 1
            moment = datetime.datetime.fromtimestamp(timestamp).astimezone()
            commit = store.addCommit(
                files,
                self._readFile,
                timestamp=timestamp,
                timezone=moment.strftime("%z")[:5] or "+0000",
                message=_formatMessage(name, isAutomatic, reason),
            )
            identifier = moment.strftime("%Y%m%d-%H%M%S-") + secrets.token_hex(4)
            store.setRef(identifier, commit)
            if newest is not None and newestIsSame and newest.isAutomatic:
                # The version with a name takes its place
                store.deleteRef(newest.identifier)
            return self.getVersion(identifier)

    def rename(self, identifier: str, name: str) -> Version:
        name = _cleanName(name)
        if not name:
            raise VersionsError("A version needs a name.", "no-name")
        with self._lock:
            version = self.getVersion(identifier)
            message = _formatMessage(name, False, version.reason)
            newCommit = self.store.replaceMessage(version.commit, message)
            self.store.setRef(identifier, newCommit)
            return self.getVersion(identifier)

    def delete(self, identifier: str) -> None:
        with self._lock:
            version = self.getVersion(identifier)
            self.store.deleteRef(version.identifier)

    def thinOut(self, now: float | None = None) -> int:
        """Drop automatic versions as they get older. Returns how many."""
        if now is None:
            now = time.time()
        with self._lock:
            seen = set()
            numDeleted = 0
            for i, version in enumerate(self.getVersions()):
                if not version.isAutomatic:
                    continue
                age = now - version.timestamp
                if i == 0 or age < keepAllDuration:
                    continue
                date = datetime.datetime.fromtimestamp(version.timestamp).date()
                key = date if age < keepDailyDuration else date.isocalendar()[:2]
                if key in seen:
                    self.store.deleteRef(version.identifier)
                    numDeleted += 1
                seen.add(key)
            return numDeleted

    def cleanUp(self, force: bool = False) -> None:
        with self._lock:
            store = self.store
            if store.exists() and (force or store.countPacks() > maxPacks):
                store.cleanUp()

    # Comparing and restoring

    def compare(self, identifier: str) -> dict:
        """What is different between a version and the font as it is on disk."""
        with self._lock:
            old = self.store.readTree(self.getVersion(identifier).tree)
            new = self._collectFiles()
            glyphNames = set()
            others = set()
            for path in sorted(old.keys() | new.keys()):
                if old.get(path) == new.get(path):
                    continue
                kind, glyphName = self._classifyFile(path, old, new)
                if glyphName is not None:
                    glyphNames.add(glyphName)
                elif kind is not None:
                    others.add(kind)
            return {"glyphNames": sorted(glyphNames), "others": sorted(others)}

    def _classifyFile(self, path, old, new) -> tuple[str | None, str | None]:
        name = path.rsplit("/", 1)[-1]
        if name.endswith(".glif"):
            data = (
                self._readFile(path) if path in new else self.store.readBlob(old[path])
            )
            match = _glifNamePattern.search(data[:4096])
            if match:
                glyphName = (match[1] or match[2] or b"").decode("utf-8")
                return "glyphs", glyphName
        elif path.startswith("glyphs/") and name.endswith(".json"):
            return "glyphs", fileNameToString(name[: -len(".json")])
        if name in {"kerning.csv", "kerning.plist", "groups.plist"}:
            return "kerning", None
        if name.endswith(".fea") or name == "features.txt":
            return "features", None
        if name in {"contents.plist", "layercontents.plist"}:
            # Follows from the glyphs
            return None, None
        if (
            path.startswith(("background-images/", "source-images/"))
            or "/images/" in path
            or "data/xyz.fontra.source-images/" in path  # in a UFO
        ):
            return "images", None
        return "settings", None

    def extract(self, identifier: str) -> pathlib.Path:
        """Write a version to a temporary folder, to look at. Returns the font path."""
        with self._lock:
            version = self.getVersion(identifier)
            if version.tree not in self._extracted:
                while len(self._extracted) > 1:
                    self._extracted.pop(next(iter(self._extracted))).cleanup()
                folder = tempfile.TemporaryDirectory(
                    prefix="fontra-version-", ignore_cleanup_errors=True
                )
                self._writeVersion(version, pathlib.Path(folder.name) / "font")
                self._extracted[version.tree] = folder
            path = pathlib.Path(self._extracted[version.tree].name) / "font"
            return self._fontPathInRoot(path)

    def _fontPathInRoot(self, rootPath: pathlib.Path) -> pathlib.Path:
        if not self.isFolderFormat:
            return rootPath / self.fontPath.name
        path = rootPath.with_suffix(self.fontPath.suffix)
        if not path.exists():
            rootPath.rename(path)
        return path

    def _writeVersion(self, version: Version, rootPath: pathlib.Path) -> None:
        for relativePath, sha in self.store.readTree(version.tree).items():
            path = _joinSafely(rootPath, relativePath)
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(self.store.readBlob(sha))

    def restore(self, identifier: str) -> None:
        """Make the files of the font the same as in a version."""
        with self._lock:
            old = self._collectFiles()
            new = self.store.readTree(self.getVersion(identifier).tree)
            rootPath = self.rootPath
            # Read everything first: if the version is damaged, nothing has changed yet
            newData = {
                path: self.store.readBlob(sha)
                for path, sha in new.items()
                if old.get(path) != sha
            }
            for relativePath, data in newData.items():
                path = _joinSafely(rootPath, relativePath)
                path.parent.mkdir(parents=True, exist_ok=True)
                writeFileSafely(path, data)
            for relativePath in old.keys() - new.keys():
                path = _joinSafely(rootPath, relativePath)
                path.unlink(missing_ok=True)
                while path.parent != rootPath and not any(path.parent.iterdir()):
                    path = path.parent
                    path.rmdir()
            self._fileCache = {}

    # Copies

    def duplicate(self, name: str, identifier: str | None = None) -> pathlib.Path:
        """Copy the font, or a version of it, next to the font. Returns the new path."""
        name = checkFileName(name)
        suffix = self.fontPath.suffix
        if name.lower().endswith(suffix.lower()):
            name = checkFileName(name[: -len(suffix)])
        parent = self.fontPath.parent
        # A .designspace comes with UFOs, so it gets a folder of its own
        destRoot = parent / (name + suffix if self.isFolderFormat else name)
        if destRoot.exists():
            raise VersionsError(
                f"“{destRoot.name}” already exists.", "exists", destRoot.name
            )
        with self._lock:
            tmpRoot = parent / f".fontra-copy-{secrets.token_hex(4)}"
            try:
                if identifier is not None:
                    self._writeVersion(self.getVersion(identifier), tmpRoot)
                else:
                    rootPath = self.rootPath.resolve()
                    for path in self.iterFilePaths():
                        destPath = tmpRoot / path.resolve().relative_to(rootPath)
                        destPath.parent.mkdir(parents=True, exist_ok=True)
                        shutil.copyfile(path, destPath)
                if not self.isFolderFormat:
                    (tmpRoot / self.fontPath.name).rename(tmpRoot / (name + suffix))
                tmpRoot.rename(destRoot)
            finally:
                shutil.rmtree(tmpRoot, ignore_errors=True)
        return destRoot if self.isFolderFormat else destRoot / (name + suffix)

    def close(self) -> None:
        with self._lock:
            for folder in self._extracted.values():
                with suppress(OSError):
                    folder.cleanup()
            self._extracted = {}


def checkFileName(name: str) -> str:
    name = " ".join(str(name).split())
    if (
        not name
        or len(name) > 120
        or name[0] == "."
        or name[-1] == "."
        or re.search(r'[\\/:*?"<>|\x00-\x1f]', name)
        or re.fullmatch(r"(?i)(con|prn|aux|nul|com\d|lpt\d)(\..*)?", name)
        or name.lower() == versionsFolderName.lower()
    ):
        raise VersionsError(
            f"“{name}” can’t be used as the name of a file.", "bad-file-name", name
        )
    return name


def _listVersions(store: GitStore) -> list[Version]:
    versions = []
    for identifier, sha in store.getRefs().items():
        if not _versionIDPattern.fullmatch(identifier):
            continue
        try:
            commit = store.readCommit(sha)
        except Exception as e:
            logger.warning("can't read version %s: %r", identifier, e)
            continue
        name, isAutomatic, reason = _parseMessage(commit.message)
        versions.append(
            Version(
                identifier=identifier,
                timestamp=commit.timestamp,
                name=name,
                isAutomatic=isAutomatic,
                reason=reason,
                commit=sha,
                tree=commit.tree,
            )
        )
    versions.sort(key=lambda v: (v.timestamp, v.identifier), reverse=True)
    return versions


def _cleanName(name: str) -> str:
    return " ".join(str(name).split())[:200]


def _formatMessage(name: str, isAutomatic: bool, reason: str) -> str:
    message = f"{name or 'Automatic version'}\n\nFontra-Automatic: {int(isAutomatic)}"
    return message + (f"\nFontra-Reason: {reason}" if reason else "")


def _parseMessage(message: str) -> tuple[str, bool, str]:
    name, _, rest = message.partition("\n\n")
    fields = dict(line.split(": ", 1) for line in rest.splitlines() if ": " in line)
    isAutomatic = fields.get("Fontra-Automatic") == "1"
    return "" if isAutomatic else name, isAutomatic, fields.get("Fontra-Reason", "")


def _iterFiles(folder: pathlib.Path):
    for dirPath, dirNames, fileNames in os.walk(folder):
        dirNames[:] = sorted(name for name in dirNames if not name.startswith("."))
        for name in sorted(fileNames):
            if not name.startswith(".") and not name.endswith(".tmp"):
                yield pathlib.Path(dirPath, name)


def _getUFOPaths(designspacePath: pathlib.Path) -> list[pathlib.Path]:
    from fontTools.designspaceLib import DesignSpaceDocument

    dsDoc = DesignSpaceDocument.fromfile(designspacePath)
    paths = {
        pathlib.Path(source.path).resolve() for source in dsDoc.sources if source.path
    }
    return sorted(path for path in paths if path.is_dir())


def _joinSafely(rootPath: pathlib.Path, relativePath: str) -> pathlib.Path:
    parts = relativePath.split("/")
    if any(p in ("", ".", "..") or "\\" in p or ":" in p for p in parts):
        raise VersionsError(
            f"A version has an unexpected file name: {relativePath}",
            "bad-file-name",
            relativePath,
        )
    return rootPath.joinpath(*parts)
