"""Connects the versions of a font (see versions.py) to an open font."""

from __future__ import annotations

import logging
import os
import pathlib
import time
from contextlib import aclosing
from dataclasses import replace
from typing import TYPE_CHECKING, Any

from fontTools.pens.pointPen import PointToSegmentPen
from fontTools.pens.svgPathPen import SVGPathPen

from ..backends import getFileSystemBackend
from .classes import VariableGlyph
from .instancer import FontInstancer, GlyphInstancer
from .projectfolder import (
    getMissingFeatures,
    getProjectContents,
    getProjectFolder,
    packProject,
)
from .protocols import ReadBackgroundImage, WritableFontBackend, WriteBackgroundImage
from .versions import FontVersions, VersionsError
from .workers import runInWorker
from .writeerrors import WriteErrorDescription, describeWriteError

if TYPE_CHECKING:
    from .fonthandler import FontHandler

logger = logging.getLogger(__name__)


automaticVersionInterval = 30 * 60
maxPreviewGlyphs = 100


class FontVersionHandler:
    fontHandler: FontHandler

    def __init__(self, versions: FontVersions) -> None:
        self.versions = versions
        self.isAutomatic = False  # Until a client asks for it
        self._lastVersionTime: float | None = None
        self._hasEdits = False
        # The user is told once that automatic versions fail, until one is saved again
        self._automaticError: WriteErrorDescription | None = None
        self._isAutomaticErrorReported = False
        self._previewBackends: dict[pathlib.Path, Any] = {}

    @classmethod
    def forFont(cls, fontPath: os.PathLike | str) -> FontVersionHandler | None:
        if not FontVersions.isSupported(fontPath):
            return None
        return cls(FontVersions(fontPath))

    async def aclose(self) -> None:
        await self._closePreviewBackends()
        await runInWorker(self.versions.close)

    async def _closePreviewBackends(self) -> None:
        for backend in self._previewBackends.values():
            await backend.aclose()
        self._previewBackends = {}

    # Automatic versions. These are called by the font handler, in between writes.

    async def beforeEdit(self) -> None:
        self._hasEdits = True
        if self.isAutomatic and self._lastVersionTime is None:
            # The font as it was when it was opened
            await self._saveAutomatically("opened")

    async def afterEdits(self) -> None:
        if (
            self.isAutomatic
            and self._hasEdits
            and self._lastVersionTime is not None
            and time.monotonic() - self._lastVersionTime >= automaticVersionInterval
        ):
            await self._saveAutomatically("interval")
            self._hasEdits = False

    async def _saveAutomatically(self, reason: str) -> None:
        # Whatever goes wrong here must not be in the way of editing the font
        self._lastVersionTime = time.monotonic()
        try:
            self._flush()
            await runInWorker(self._saveAndThinOut, reason)
        except Exception as e:
            logger.exception("can't save an automatic version: %r", e)
            self._automaticError = describeWriteError(e, self.versions.fontPath)
        else:
            self._automaticError = None
            self._isAutomaticErrorReported = False

    def takeAutomaticError(self) -> WriteErrorDescription | None:
        """What to tell the user, or None if there is nothing new"""
        error, self._automaticError = self._automaticError, None
        if error is None or self._isAutomaticErrorReported:
            return None
        self._isAutomaticErrorReported = True
        return error

    def _saveAndThinOut(self, reason: str) -> None:
        self.versions.save(reason=reason)
        self.versions.thinOut()
        self.versions.cleanUp()

    def _flush(self) -> None:
        backend = self.fontHandler.backend
        if hasattr(backend, "flush"):
            backend.flush()

    # Commands from the client

    async def runCommand(self, command: str, arguments: dict[str, Any]) -> Any:
        method = getattr(self, f"command_{command}", None)
        if method is None:
            raise ValueError(f"unknown command: {command!r}")
        try:
            return {"result": await method(**arguments)}
        except VersionsError as e:
            return {"error": str(e), "errorKey": e.key, "errorArguments": e.arguments}
        except OSError as e:
            logger.exception("version command failed: %r", e)
            description = describeWriteError(e, self.versions.fontPath)
            return {
                "error": str(description),
                "errorKey": f"write-error.{description.key}",
                "errorArguments": description.arguments,
            }

    async def command_setAutomatic(self, isAutomatic: bool) -> None:
        self.isAutomatic = bool(isAutomatic)

    async def command_getVersions(self) -> dict[str, Any]:
        versions = await runInWorker(self.versions.getVersions)
        size = await runInWorker(self.versions.getSize)
        return {"versions": [version.asDict() for version in versions], "size": size}

    async def command_saveVersion(self, name: str) -> dict[str, Any]:
        if not name.strip():
            raise VersionsError("A version needs a name.", "no-name")

        async def save():
            version = await runInWorker(self.versions.save, name)
            self._lastVersionTime = time.monotonic()
            self._hasEdits = False
            return version.asDict()

        return await self.fontHandler.runExclusively(save)

    async def command_renameVersion(self, identifier: str, name: str) -> dict[str, Any]:
        return (await runInWorker(self.versions.rename, identifier, name)).asDict()

    async def command_deleteVersion(self, identifier: str) -> None:
        await runInWorker(self.versions.delete, identifier)
        await runInWorker(self.versions.cleanUp, True)

    async def command_compareVersion(self, identifier: str) -> dict[str, Any]:
        async def compare():
            return await runInWorker(self.versions.compare, identifier)

        return await self.fontHandler.runExclusively(compare)

    async def command_getPreviews(
        self, identifier: str, glyphNames: list[str]
    ) -> dict[str, Any]:
        """The outlines of glyphs in a version, and as they are now."""
        glyphNames = glyphNames[:maxPreviewGlyphs]
        oldBackend = await self._getPreviewBackend(identifier)
        oldInstancer = FontInstancer(oldBackend)
        newInstancer = FontInstancer(self.fontHandler.backend)
        return {
            "unitsPerEm": await self.fontHandler.backend.getUnitsPerEm(),
            "glyphs": {
                name: await _getPreview(oldInstancer, newInstancer, name)
                for name in glyphNames
            },
        }

    async def _getPreviewBackend(self, identifier: str):
        path = await runInWorker(self.versions.extract, identifier)
        backend = self._previewBackends.get(path)
        if backend is None:
            await self._closePreviewBackends()
            backend = self._previewBackends[path] = getFileSystemBackend(path)
        return backend

    async def command_restoreVersion(self, identifier: str) -> None:
        async def restore():
            await runInWorker(self.versions.getVersion, identifier)  # does it exist?
            await self._saveBeforeRestore("restore")
            try:
                await runInWorker(self.versions.restore, identifier)
            finally:
                backend = getFileSystemBackend(self.versions.fontPath)
                await self.fontHandler.replaceBackend(backend)

        try:
            await self.fontHandler.runExclusively(restore)
        finally:
            await self.fontHandler.reloadData(None)

    async def command_restoreGlyphs(
        self, identifier: str, glyphNames: list[str]
    ) -> list[str]:
        async def restore():
            oldBackend = await self._getPreviewBackend(identifier)
            await self._saveBeforeRestore("restore-glyphs")
            return await self._restoreGlyphs(oldBackend, glyphNames)

        restored = await self.fontHandler.runExclusively(restore)
        await self.fontHandler.processExternalChanges(
            {"glyphMap": None, "glyphs": dict.fromkeys(restored)}
        )
        return restored

    async def _saveBeforeRestore(self, reason: str) -> None:
        # Not only with automatic versions: this is what makes restoring safe
        await runInWorker(lambda: self.versions.save(reason=reason))
        self._lastVersionTime = time.monotonic()

    async def _restoreGlyphs(self, oldBackend, glyphNames: list[str]) -> list[str]:
        backend = self.fontHandler.writableBackend
        assert backend is not None
        oldGlyphMap = await oldBackend.getGlyphMap()
        glyphMap = await backend.getGlyphMap()
        oldSources = await oldBackend.getSources()
        sources = await backend.getSources()
        usedCodePoints = {cp for codePoints in glyphMap.values() for cp in codePoints}

        todo = list(glyphNames)
        restored: list[str] = []
        while todo:
            glyphName = todo.pop(0)
            if glyphName in restored:
                continue
            glyph = await oldBackend.getGlyph(glyphName)
            if glyph is None:
                if glyphName in glyphNames and glyphName in glyphMap:
                    # The glyph was added later
                    await backend.deleteGlyph(glyphName)
                    restored.append(glyphName)
                continue
            if glyphName in glyphMap:
                codePoints = glyphMap[glyphName]
            else:
                codePoints = [
                    cp for cp in oldGlyphMap[glyphName] if cp not in usedCodePoints
                ]
                usedCodePoints.update(codePoints)
            await self._restoreBackgroundImages(oldBackend, backend, glyph)
            await backend.putGlyph(
                glyphName, _fixLocationBases(glyph, oldSources, sources), codePoints
            )
            restored.append(glyphName)
            # Bring back the components that are gone, but leave the others as they are
            todo.extend(
                sorted(
                    {
                        component.name
                        for layer in glyph.layers.values()
                        for component in layer.glyph.components
                    }
                    - glyphMap.keys()
                )
            )

        if hasattr(backend, "flush"):
            backend.flush()
        for glyphName in restored:
            self.fontHandler.localData.pop(("glyphs", glyphName), None)
        return restored

    async def _restoreBackgroundImages(self, oldBackend, backend, glyph) -> None:
        if not isinstance(oldBackend, ReadBackgroundImage) or not (
            isinstance(backend, ReadBackgroundImage)
            and isinstance(backend, WriteBackgroundImage)
        ):
            return
        for layer in glyph.layers.values():
            if layer.glyph.backgroundImage is None:
                continue
            imageIdentifier = layer.glyph.backgroundImage.identifier
            if await backend.getBackgroundImage(imageIdentifier) is None:
                imageData = await oldBackend.getBackgroundImage(imageIdentifier)
                if imageData is not None:
                    await backend.putBackgroundImage(imageIdentifier, imageData)

    async def command_duplicate(self, name: str, identifier: str | None = None) -> str:
        """Returns the path of the copy, relative to the folder with the font."""

        async def duplicate():
            return await runInWorker(self.versions.duplicate, name, identifier)

        path = await self.fontHandler.runExclusively(duplicate)

        # Two different fonts with the same family name get in each other's way
        async with aclosing(getFileSystemBackend(path)) as backend:
            assert isinstance(backend, WritableFontBackend)
            fontInfo = await backend.getFontInfo()
            fontInfo.familyName = path.stem
            await backend.putFontInfo(fontInfo)

        return path.relative_to(self.versions.fontPath.parent).as_posix()

    # The project folder, see projectfolder.py. This is here because it is about the same
    # files.

    async def command_getProjectInfo(self) -> dict[str, Any]:
        fontPath = self.versions.fontPath
        folder = getProjectFolder(fontPath)
        return {
            "folderName": folder.name if folder is not None else None,
            "contents": await runInWorker(getProjectContents, fontPath),
            "missingFeatures": await runInWorker(getMissingFeatures, fontPath),
        }

    async def command_packProject(
        self, includeVersions: bool = False, includeNotes: bool = True
    ) -> dict[str, Any]:
        async def pack():
            return await packProject(
                self.versions.fontPath,
                includeVersions=bool(includeVersions),
                includeNotes=bool(includeNotes),
            )

        path = await self.fontHandler.runExclusively(pack)
        size = await runInWorker(lambda: path.stat().st_size)
        return {"folder": str(path.parent), "fileName": path.name, "size": size}


def _fixLocationBases(glyph: VariableGlyph, oldSources, sources) -> VariableGlyph:
    """If a source of the font is gone, give the glyph source its own location."""
    glyphSources = [
        (
            replace(
                source,
                locationBase=None,
                name=source.name or oldSources[source.locationBase].name,
                location=oldSources[source.locationBase].location | source.location,
            )
            if source.locationBase
            and source.locationBase not in sources
            and source.locationBase in oldSources
            else source
        )
        for source in glyph.sources
    ]
    return replace(glyph, sources=glyphSources)


async def _getPreview(
    oldInstancer: FontInstancer, newInstancer: FontInstancer, glyphName: str
) -> dict[str, Any]:
    """The outlines at the default location, or if these are equal, those of the first
    source that was changed.
    """
    old = await _getGlyphInstancer(oldInstancer, glyphName)
    new = await _getGlyphInstancer(newInstancer, glyphName)
    glyphInstancer = new or old
    if glyphInstancer is None:
        return {"old": None, "new": None, "sourceName": None}

    first = None
    for source in [None, *glyphInstancer.activeSources]:
        if source is None:
            location = glyphInstancer.defaultSourceLocation
            sourceName = None
        else:
            location = glyphInstancer.getSourceLocation(source)
            sourceName = glyphInstancer.getSourceName(source)
        preview = {
            "old": await _getOutline(old, location),
            "new": await _getOutline(new, location),
            "sourceName": sourceName,
        }
        if preview["old"] != preview["new"]:
            return preview
        first = first or preview
    assert first is not None
    return first


async def _getGlyphInstancer(
    instancer: FontInstancer, glyphName: str
) -> GlyphInstancer | None:
    try:
        return await instancer.getGlyphInstancer(glyphName)
    except Exception as e:
        # Not in this version, or damaged
        logger.info("no preview for %s: %r", glyphName, e)
        return None


async def _getOutline(
    glyphInstancer: GlyphInstancer | None, location: dict[str, float]
) -> dict[str, Any] | None:
    if glyphInstancer is None:
        return None
    try:
        instance = glyphInstancer.instantiate(location)
        glyph = await instance.decomposed()
    except Exception as e:
        # For example: the sources aren't compatible
        logger.info("no preview: %r", e)
        return None
    pen = SVGPathPen(None)
    glyph.path.drawPoints(PointToSegmentPen(pen, outputImpliedClosingLine=True))
    return {"path": pen.getCommands(), "xAdvance": instance.glyph.xAdvance or 0}
